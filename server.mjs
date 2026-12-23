import { createServer } from 'node:http'
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { createReadStream, mkdirSync } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { extname, join, relative, isAbsolute, dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import catalog from './public/catalog.json' with { type: 'json' }

const publicDir = join(import.meta.dirname, 'public')
const muscleMap = JSON.stringify(Object.fromEntries(catalog.map(x => [x.id, x.muscle])))
const defaultDB = join(import.meta.dirname, 'data', 'app.sqlite')
const day = 86_400_000
const lifetime = 30 * day
const cookieName = 'treino_sid'
const derive = promisify(scrypt)
const hash = (password, salt) => derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 })
const digest = token => createHash('sha256').update(token).digest('hex')
const isoDate = ms => new Date(ms).toISOString().slice(0, 10)

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function check(ok, message, status = 400) {
  if (!ok) throw new HttpError(status, message)
}

function object(value) {
  check(value && typeof value === 'object' && !Array.isArray(value), 'Objeto inválido.')
  return value
}

function name(value) {
  check(typeof value === 'string' && value.trim() && value.trim().length <= 80 &&
    !/[<>\x00-\x1F\x7F]/.test(value), 'Use um nome de 1 a 80 caracteres, sem < ou >.')
  return value.trim()
}

function id(value) {
  check(typeof value === 'string' && /^[a-z0-9_-]{1,128}$/i.test(value), 'Identificador inválido.')
  return value
}

function date(value) {
  const ms = typeof value === 'string' ? Date.parse(value) : NaN
  // A última data civil já iniciada no mundo inclui os usuários em UTC+14.
  check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(ms) && isoDate(ms) === value && ms <= Date.now() + 14 * 3600_000,
    'Informe uma data válida até hoje.')
  return value
}

function send(res, status, result) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(result))
}

async function readJSON(req, limit = 4096) {
  check(req.headers['content-type']?.split(';')[0].trim().toLowerCase() === 'application/json',
    'Use o formato JSON.', 415)
  const tooLarge = 'O conteúdo excede o limite de tamanho.'
  check(Number(req.headers['content-length'] ?? 0) <= limit, tooLarge, 413)
  const chunks = []
  let length = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length
    check(length <= limit, tooLarge, 413)
    chunks.push(chunk)
  }
  let result
  try {
    result = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'JSON inválido.')
  }
  return object(result)
}

function number(value, min, max, label, integer = false) {
  check(Number.isFinite(value) && (!integer || Number.isInteger(value)) && value >= min && value <= max,
    `${label} deve estar entre ${min} e ${max}.`)
  return value
}

function boolean(value) {
  check(typeof value === 'boolean', 'Marcação inválida.')
  return value
}

const jpegPrefix = 'data:image/jpeg;base64,'
const avatarURL = bytes => bytes ? jpegPrefix + Buffer.from(bytes).toString('base64') : null

function avatarBytes(photo) {
  if (photo === null) return null
  const invalid = 'Envie uma foto JPEG válida de até 256 KiB.'
  check(typeof photo === 'string' && photo.length <= 350000 && photo.startsWith(jpegPrefix), invalid)
  const bytes = Buffer.from(photo.slice(jpegPrefix.length), 'base64')
  check(bytes.length >= 32 && bytes.length <= 262144 && avatarURL(bytes) === photo &&
    bytes.readUIntBE(0, 3) === 0xffd8ff && bytes.includes(Buffer.from([0xff, 0xda])) &&
    bytes.readUInt16BE(bytes.length - 2) === 0xffd9, invalid)
  return bytes
}

function items(values, min, max, label, transform, unique) {
  check(Array.isArray(values) && values.length >= min && values.length <= max,
    `Informe de ${min} a ${max} ${label}.`)
  const list = values.map(value => transform(object(value)))
  if (unique) check(new Set(list.map(value => value[unique])).size === list.length,
    `Há registros repetidos em ${label}.`)
  return list
}

function loadAndReps(set) {
  return {
    kg: number(set.kg, 0, 2000, 'A carga'),
    reps: number(set.reps, 1, 999, 'O número de repetições', true)
  }
}

function workout(value, type) {
  const w = object(value)
  const result = {
    name: name(w.name),
    exercises: items(w.exercises, 1, 60, 'exercícios', ex => {
      const base = { id: id(ex.id), unilateral: boolean(ex.unilateral) }
      if (type === 'plan') {
        return { ...base, ...loadAndReps(ex), sets: number(ex.sets, 1, 30, 'O número de séries', true) }
      }
      const sets = items(ex.sets, 1, 30, 'séries', set => {
        const entry = loadAndReps(set)
        if (type === 'active') entry.done = boolean(set.done)
        return entry
      })
      return { ...base, sets }
    }, 'id')
  }
  if (type !== 'plan') {
    result.id = id(w.id)
    result.date = date(w.date)
    result.gymId = id(w.gymId)
    if (type === 'active') result.startedAt = number(w.startedAt, 0, Number.MAX_SAFE_INTEGER, 'O início', true)
    else result.duration = number(w.duration, 0, 604800, 'A duração', true)
  }
  return result
}

// Recriar cada objeto impede que campos extras do cliente cheguem ao banco ou ao ranking.
function validate(value) {
  const d = object(value)
  const gyms = items(d.gyms, 0, 100, 'academias', gym => {
    const plans = {}
    for (const [weekday, plan] of Object.entries(object(gym.plans))) {
      check(/^[0-6]$/.test(weekday), 'Dia da semana inválido.')
      plans[weekday] = workout(plan, 'plan')
    }
    return { id: id(gym.id), name: name(gym.name), plans }
  }, 'id')
  const weights = items(d.weights, 0, 10000, 'pesagens', w => ({
    date: date(w.date), kg: number(w.kg, 1, 600, 'O peso corporal')
  }), 'date')
  const sessions = items(d.sessions, 0, 10000, 'treinos realizados', w => workout(w, 'session'), 'id')
  const active = d.active === null ? null : workout(d.active, 'active')
  let selected = null
  if (d.selected !== null) {
    object(d.selected)
    selected = { date: date(d.selected.date), gymId: id(d.selected.gymId) }
    check(gyms.some(g => g.id === selected.gymId), 'A academia selecionada não existe.')
  }
  return { gyms, weights, sessions, active, selected }
}

function storage(filename) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true })
  const db = new DatabaseSync(filename)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
      salt BLOB NOT NULL, password_hash BLOB NOT NULL,
      data TEXT NOT NULL DEFAULT '{"gyms":[],"weights":[],"sessions":[],"active":null,"selected":null}',
      revision INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE TABLE IF NOT EXISTS logins (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS avatars (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      jpeg BLOB NOT NULL CHECK (length(jpeg) BETWEEN 32 AND 262144)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS login_expiry ON logins(expires);
    CREATE TABLE IF NOT EXISTS training_days (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      date TEXT NOT NULL, PRIMARY KEY(user_id, date)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS days_by_date ON training_days(date);
  `)
  const query = sql => db.prepare(sql)
  const insertUser = query('INSERT INTO users (name,email,salt,password_hash) VALUES (?,?,?,?) ON CONFLICT(email) DO NOTHING')
  const findUser = query('SELECT id,salt,password_hash FROM users WHERE email = ?')
  const getUser = query('SELECT id,name,email,data,revision FROM users WHERE id = ?')
  const setToken = query('INSERT INTO logins VALUES (?,?,?)')
  const removeToken = query('DELETE FROM logins WHERE token_hash = ?')
  const removeExpired = query('DELETE FROM logins WHERE expires <= ?')
  const findToken = query('SELECT user_id FROM logins WHERE token_hash = ? AND expires > ?')
  const update = query('UPDATE users SET data = ?, revision = revision + 1 WHERE id = ? AND revision = ?')
  const clearDays = query('DELETE FROM training_days WHERE user_id = ?')
  const getPhoto = query('SELECT jpeg FROM avatars WHERE user_id = ?')
  const putPhoto = query('INSERT INTO avatars VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET jpeg=excluded.jpeg')
  const removePhoto = query('DELETE FROM avatars WHERE user_id = ?')
  // Deduplicar antes de contar impede que a segunda academia de uma pessoa
  // conte como um segundo atleta. Modalidades diferentes formam grupos distintos.
  const shared = `
    WITH planned AS (
      SELECT DISTINCT u.id, u.name, ex.value ->> 'id' AS exercise, ex.value ->> 'unilateral' AS unilateral
      FROM users u, json_each(u.data, '$.gyms') gym, json_each(gym.value, '$.plans') plan,
        json_each(plan.value, '$.exercises') ex
    ), common AS (
      SELECT exercise, unilateral FROM planned GROUP BY exercise, unilateral
      HAVING COUNT(*) > 1 AND MAX(id = ?)
    ), members AS (
      SELECT p.* FROM planned p JOIN common USING(exercise, unilateral)
    )`
  const sharedLoads = query(shared + `,
    peaks AS (
      SELECT u.id, ex.value ->> 'id' AS exercise, ex.value ->> 'unilateral' AS unilateral,
        MAX(series.value ->> 'kg') AS kg
      FROM users u, json_each(u.data, '$.sessions') w, json_each(w.value, '$.exercises') ex,
        json_each(ex.value, '$.sets') series
      WHERE u.id IN (SELECT id FROM members)
      GROUP BY u.id, exercise, unilateral
    )
    SELECT m.id, m.name, m.exercise, m.unilateral, p.kg
    FROM members m LEFT JOIN peaks p USING(id, exercise, unilateral)
    ORDER BY m.exercise, m.unilateral, p.kg DESC NULLS LAST, m.name, m.id`)
  const muscleRecords = query(`
    WITH peaks AS (
      SELECT u.id, u.name, c.value AS muscle, c.key AS exercise,
        ex.value ->> 'unilateral' AS unilateral, MAX(series.value ->> 'kg') AS kg
      FROM users u, json_each(u.data, '$.sessions') w, json_each(w.value, '$.exercises') ex,
        json_each(ex.value, '$.sets') series
      JOIN json_each(?) c ON c.key = (ex.value ->> 'id')
      GROUP BY u.id, c.key, unilateral
    ), records AS (
      SELECT *, ROW_NUMBER() OVER (PARTITION BY muscle, unilateral, id ORDER BY kg DESC, exercise) AS n
      FROM peaks
    )
    SELECT id, name, muscle, exercise, unilateral, kg FROM records
    WHERE n = 1 ORDER BY muscle, unilateral, kg DESC, id`)
  const rankPhotos = query(shared + `
    SELECT user_id, jpeg FROM avatars a WHERE a.user_id IN (SELECT value FROM json_each(?))
    AND (EXISTS (SELECT 1 FROM training_days d WHERE d.user_id = a.user_id)
      OR a.user_id IN (SELECT id FROM members))`)
  const addDay = query('INSERT INTO training_days VALUES (?,?)')
  const byDays = query(`
    SELECT u.id, u.name, COUNT(*) AS days FROM training_days d JOIN users u ON u.id = d.user_id
    WHERE d.date >= ? AND d.date < ? GROUP BY u.id ORDER BY days DESC, u.id`)
  function week(today) {
    const offset = (new Date(today).getUTCDay() + 6) % 7
    const monday = Date.parse(today) - offset * day
    return byDays.all(isoDate(monday), isoDate(monday + 7 * day))
  }

  return {
    close: () => db.close(),
    create(username, email, salt, passwordHash) {
      const result = insertUser.run(username, email, salt, passwordHash)
      check(result.changes, 'Este e-mail já está cadastrado. Entre com sua senha.', 409)
      return result.lastInsertRowid
    },
    credentials: email => findUser.get(email),
    identify: key => findToken.get(key, Date.now())?.user_id,
    issue(key, userId) {
      removeExpired.run(Date.now())
      setToken.run(key, userId, Date.now() + lifetime)
    },
    revoke: key => removeToken.run(key),
    avatar(userId) {
      return { photo: avatarURL(getPhoto.get(userId)?.jpeg) }
    },
    setAvatar(userId, photo) {
      const bytes = avatarBytes(photo)
      if (bytes) putPhoto.run(userId, bytes)
      else removePhoto.run(userId)
      return { photo }
    },
    rankPhotos(userId, ids) {
      const rows = rankPhotos.all(userId, JSON.stringify(ids))
      return { photos: Object.fromEntries(rows.map(row => [row.user_id, avatarURL(row.jpeg)])) }
    },
    muscleRankings() {
      return { records: muscleRecords.all(muscleMap).map(r => ({ ...r, unilateral: Boolean(r.unilateral) })) }
    },
    sharedRankings(userId) {
      const groups = []
      for (const { exercise, unilateral, id, name, kg } of sharedLoads.all(userId)) {
        const last = groups.at(-1)
        if (last?.exercise !== exercise || last.unilateral !== Boolean(unilateral)) {
          groups.push({ exercise, unilateral: Boolean(unilateral), athletes: [] })
        }
        groups.at(-1).athletes.push({ id, name, kg })
      }
      return { groups }
    },
    profile(userId) {
      if (!userId) return { user: null }
      const { id, name, email, data, revision } = getUser.get(userId)
      return { user: { id, name, email }, data: JSON.parse(data), revision }
    },
    save(userId, revision, data) {
      // Apenas séries concluídas contam. Um mesmo dia em duas academias vale um dia.
      const days = new Set(data.sessions.map(session => session.date))
      const json = JSON.stringify(data)
      db.exec('BEGIN IMMEDIATE')
      try {
        check(update.run(json, userId, revision).changes,
          'Os dados foram alterados em outra aba ou dispositivo. Recarregue a página antes de continuar.', 409)
        clearDays.run(userId)
        for (const date of days) addDay.run(userId, date)
        db.exec('COMMIT')
        return { revision: revision + 1 }
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    weekly: today => ({ weekly: week(today) })
  }
}

function authHandler(db) {
  const attempts = new Map()
  const dummySalt = randomBytes(16)
  let busy = 0
  return async (body, register, address) => {
    const { password } = body
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    check(email.length <= 254 && /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(email), 'Informe um e-mail válido.')
    check(typeof password === 'string' && password.length >= 8 && password.length <= 256,
      'A senha deve ter de 8 a 256 caracteres.')
    const username = register ? name(body.name) : null

    const now = Date.now()
    for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key)
    const entry = attempts.get(address) ?? { count: 0, until: now + 15 * 60_000 }
    check(entry.count < 20, 'Muitas tentativas. Aguarde alguns minutos e tente novamente.', 429)
    check(busy < 4, 'Muitas solicitações de acesso. Tente novamente em instantes.', 429)
    entry.count++
    attempts.set(address, entry)
    busy++
    try {
      const existing = register ? null : db.credentials(email)
      const salt = register ? randomBytes(16) : existing?.salt ?? dummySalt
      const passwordHash = await hash(password, salt)
      if (register) return db.create(username, email, salt, passwordHash)
      check(existing && timingSafeEqual(existing.password_hash, passwordHash), 'E-mail ou senha incorretos.', 401)
      entry.count--
      return existing.id
    } finally {
      busy--
    }
  }
}

function cookie(token, secure) {
  return `${cookieName}=${token}; Max-Age=${token ? lifetime / 1000 : 0}; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`
}

function apiHandler(db, secure) {
  const authenticate = authHandler(db)
  return async (req, res, url) => {
    const route = req.method + ' ' + url.pathname
    const token = req.headers.cookie?.split(';').map(c => c.trim()).find(c => c.startsWith(cookieName + '='))
    const key = digest(token?.slice(cookieName.length + 1) || '')
    if (route === 'GET /api/me') return send(res, 200, db.profile(db.identify(key)))

    if (route === 'POST /api/register' || route === 'POST /api/login') {
      const body = await readJSON(req)
      const userId = await authenticate(body, route === 'POST /api/register', req.socket.remoteAddress)
      const newToken = randomBytes(32).toString('hex')
      db.revoke(key)
      db.issue(digest(newToken), userId)
      res.setHeader('Set-Cookie', cookie(newToken, secure))
      return send(res, 200, db.profile(userId))
    }
    if (route === 'POST /api/logout') {
      db.revoke(key)
      res.setHeader('Set-Cookie', cookie('', secure))
      return send(res, 200, { user: null })
    }

    const userId = db.identify(key)
    check(userId, 'Entre novamente para continuar.', 401)
    if (route === 'GET /api/avatar') return send(res, 200, db.avatar(userId))
    if (route === 'PUT /api/avatar') {
      const { userId: owner, photo } = await readJSON(req, 351000)
      check(db.identify(key) === userId, 'Entre novamente para continuar.', 401)
      check(owner === userId, 'Conta alterada. Recarregue a página para continuar.', 409)
      return send(res, 200, db.setAvatar(userId, photo))
    }
    if (route === 'GET /api/rank-photos') {
      const value = url.searchParams.get('ids')
      const ids = value ? value.split(',') : []
      check(ids.length <= 20 && ids.every(x => /^[1-9]\d*$/.test(x) && Number.isSafeInteger(Number(x))),
        'Consulte até 20 identificadores válidos de atletas por vez.')
      return send(res, 200, db.rankPhotos(userId, ids.map(Number)))
    }
    if (route === 'GET /api/shared-rankings') return send(res, 200, db.sharedRankings(userId))
    if (route === 'GET /api/muscle-rankings') return send(res, 200, db.muscleRankings())
    if (route === 'GET /api/weekly') return send(res, 200, db.weekly(date(url.searchParams.get('date'))))
    if (route === 'PUT /api/data') {
      const { userId: owner, revision, data } = await readJSON(req, 8 * 1024 ** 2)
      check(owner === undefined || owner === userId,
        'Você trocou de conta em outra aba. Recarregue a página para continuar.', 409)
      check(Number.isSafeInteger(revision) && revision >= 0, 'Versão inválida.')
      check(db.identify(key) === userId, 'Entre novamente para continuar.', 401)
      return send(res, 200, db.save(userId, revision, validate(data)))
    }
    throw new HttpError(404, 'Rota não encontrada.')
  }
}

const mime = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.gif': 'image/gif', '.ico': 'image/x-icon', '.avif': 'image/avif',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.wav': 'audio/wav', '.mp3': 'audio/mpeg'
}))

async function serve(req, res, url) {
  check(req.method === 'GET' || req.method === 'HEAD', 'Método não permitido.', 405)
  const missing = 'Arquivo não encontrado.'
  let path
  try {
    path = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)
  } catch {
    throw new HttpError(400, 'Endereço inválido.')
  }
  const type = mime.get(extname(path).toLowerCase())
  check(type && !/[\\:\x00-\x1F]/.test(path) && !path.split('/').some(p => p.startsWith('.')), missing, 404)
  const filename = await realpath(join(publicDir, path)).catch(() => null)
  check(filename, missing, 404)
  const local = relative(publicDir, filename)
  check(!local.startsWith('..') && !isAbsolute(local), missing, 404)
  const file = await stat(filename)
  check(file.isFile(), missing, 404)
  const etag = `W/"${file.size}-${file.mtimeMs}"`
  res.setHeader('ETag', etag)
  res.setHeader('Cache-Control', /^(image|font|audio|video)\//.test(type) ? 'public, max-age=86400' : 'no-cache')
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304)
    return res.end()
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': file.size })
  if (req.method === 'HEAD') return res.end()
  const stream = createReadStream(filename)
  stream.on('error', () => res.destroy())
  res.on('close', () => stream.destroy())
  stream.pipe(res)
}

export function createApp({ filename = process.env.DB_PATH || defaultDB, secure = process.env.COOKIE_SECURE === '1' } = {}) {
  const db = storage(filename)
  const api = apiHandler(db, secure)
  const server = createServer({ requestTimeout: 45_000 }, async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', [
      "default-src 'self'", "base-uri 'none'", "object-src 'none'", "form-action 'self'",
      "frame-ancestors 'none'", "style-src 'self' 'unsafe-inline' https:", "font-src 'self' data: https:",
      "img-src 'self' data: blob: https:", "media-src 'self' blob: https:"
    ].join('; '))
    try {
      check(req.url.startsWith('/') && !req.url.startsWith('//'), 'Endereço inválido.')
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname.startsWith('/api/')) {
        const { origin, host } = req.headers
        check(!origin || origin === 'http://' + host || origin === 'https://' + host,
          'Origem não autorizada.', 403)
        check(req.headers['sec-fetch-site'] !== 'cross-site', 'Origem não autorizada.', 403)
        await api(req, res, url)
      } else {
        await serve(req, res, url)
      }
    } catch (error) {
      if (res.headersSent || res.destroyed) return
      if (error instanceof HttpError) send(res, error.status, { error: error.message })
      else {
        console.error(error)
        send(res, 500, { error: 'Não foi possível concluir a operação. Tente novamente.' })
      }
    }
  })
  server.on('close', () => db.close())
  return server
}

if (import.meta.main) {
  const host = process.env.HOST || '127.0.0.1'
  const port = Number(process.env.PORT || 4173)
  const app = createApp()
  app.listen(port, host, () => console.log(`Aplicativo em http://${host}:${app.address().port}/`))
}
