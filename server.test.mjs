import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { createApp } from './server.mjs'

const ana = { name: 'Ana', email: 'ana@example.org', password: 'senha-de-teste' }
const bia = { ...ana, name: 'Bia', email: 'bia@example.org' }
const empty = { gyms: [], weights: [], sessions: [], active: null, selected: null }
const ranking = '/api/ranking?exercise=supino&date=2024-03-03'

async function setup(t) {
  const app = createApp({ filename: ':memory:' })
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => new Promise(resolve => app.close(resolve)))
  const url = 'http://127.0.0.1:' + app.address().port
  const client = () => {
    let cookie = ''
    async function request(path, data, status = 200) {
      const res = await fetch(url + path, {
        method: data == null ? 'GET' : path === '/api/data' ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: data == null ? undefined : JSON.stringify(data)
      })
      const body = await res.json()
      assert.equal(res.status, status, path + ' ' + JSON.stringify(body))
      assert.equal(res.headers.get('cache-control'), 'no-store')
      if (status >= 400) assert.equal(typeof body.error, 'string')
      if (res.headers.has('set-cookie')) {
        const value = res.headers.get('set-cookie')
        assert.match(value, /HttpOnly; SameSite=Lax/)
        cookie = value.split(';')[0]
      }
      return body
    }
    return {
      request,
      get cookie() { return cookie },
      register: credentials => request('/api/register', credentials),
      save: (data, revision = 0, status) => request('/api/data', { data, revision }, status)
    }
  }
  return { url, client }
}

function session(id, date, kg, reps = 10, exercise = 'supino') {
  return {
    id, date, gymId: 'g1', name: 'Treino A', duration: 100,
    exercises: [{ id: exercise, unilateral: false, sets: [{ kg: 10, reps: 12 }, { kg, reps }] }]
  }
}

function fixture() {
  const ex = { id: 'supino', kg: 62.5, reps: 8, sets: 3, unilateral: false }
  const active = session('a1', '2024-02-29', 66)
  delete active.duration
  active.startedAt = Date.parse('2024-02-29T10:00:00Z')
  active.exercises[0].sets[0].done = true
  active.exercises[0].sets[1].done = false
  return {
    gyms: [
      { id: 'g1', name: 'Centro', plans: { 4: { name: 'Treino A', exercises: [ex] } } },
      { id: 'g2', name: 'Praia', plans: { 4: { name: 'Treino B', exercises: [{ ...ex, unilateral: true, kg: 20 }] } } }
    ],
    weights: [{ date: '2024-02-29', kg: 66.2 }],
    sessions: [session('s1', '2024-02-26', 25.5)],
    active, selected: { date: '2024-02-29', gymId: 'g1' }
  }
}

test('cadastro, autenticação, revogação de sessão e proteção de dados', async t => {
  const { url, client } = await setup(t)
  const a = client()
  assert.deepEqual(await a.request('/api/me'), { user: null })
  await a.request(ranking, null, 401)
  await a.save(empty, 0, 401)
  await a.request('/api/register', { ...ana, password: 'curta' }, 400)
  await a.request('/api/register', { ...ana, email: 'sem-arroba' }, 400)
  const profile = await a.register({ ...ana, email: ' ANA@Example.org ' })
  assert.deepEqual(profile, { user: { id: 1, name: ana.name, email: ana.email }, data: empty, revision: 0 })
  const second = client()
  await second.request('/api/register', ana, 409)
  await second.request('/api/login', { ...ana, password: 'outra-senha' }, 401)
  await second.request('/api/login', bia, 401)
  assert.deepEqual(await second.request('/api/me'), { user: null })
  const original = a.cookie
  await a.request('/api/logout', {})
  const old = await fetch(url + '/api/me', { headers: { cookie: original } })
  assert.deepEqual(await old.json(), { user: null })
  assert.deepEqual(await second.request('/api/login', ana), profile)
  assert.notEqual(second.cookie, original)
  const crossSite = await fetch(url + '/api/logout', {
    method: 'POST', headers: { cookie: second.cookie, origin: 'https://example.org' }
  })
  assert.equal(crossSite.status, 403)
  assert.deepEqual(await second.request('/api/me'), profile)
})

test('separação das academias e das contas, retomada do treino e conflito de versões', async t => {
  const { client } = await setup(t)
  const a = client()
  const b = client()
  const { user } = await a.register(ana)
  await b.register(bia)
  const data = fixture()
  // Uma aba que ainda mostra a conta A não pode gravar na conta B após trocar de sessão.
  const update = { userId: user.id, revision: 0, data }
  await b.request('/api/data', update, 409)
  assert.deepEqual(await a.request('/api/data', update), { revision: 1 })
  await a.save(empty, 0, 409)
  const profile = await a.request('/api/me')
  assert.equal(profile.revision, 1)
  assert.deepEqual(profile.data, data)
  assert.deepEqual((await b.request('/api/me')).data, empty)
  await a.request('/api/logout', {})
  assert.deepEqual(await a.request('/api/login', ana), profile)
  const archive = { ...empty, sessions: data.sessions }
  assert.deepEqual(await a.save(archive, 1), { revision: 2 })
  assert.deepEqual((await a.request('/api/me')).data, archive)
})

test('ranking por melhor série histórica e dias únicos de segunda a domingo', async t => {
  const { client } = await setup(t)
  const a = client()
  const b = client()
  await a.register(ana)
  await b.register(bia)
  assert.deepEqual(await a.request(ranking), { weight: [], weekly: [] })
  const data = fixture()
  data.sessions.push(
    session('s2', '2024-02-26', 10), // Mesmo dia que s1.
    session('s3', '2024-02-25', 48), // Domingo da semana anterior.
    session('s4', '2024-03-03', 20),
    session('s5', '2024-03-04', 50, 8, 'remada') // Segunda da próxima semana.
  )
  await a.save(data)
  await b.save({ ...empty, sessions: [session('other', '2024-02-29', 50.5)] })
  const expected = {
    weight: [{ id: 2, name: 'Bia', kg: 50.5 }, { id: 1, name: 'Ana', kg: 48 }],
    weekly: [{ id: 1, name: 'Ana', days: 2 }, { id: 2, name: 'Bia', days: 1 }]
  }
  assert.deepEqual(await a.request(ranking), expected)
  assert.deepEqual(await b.request(ranking.replace('2024-03-03', '2024-02-26')), expected)
  assert.deepEqual(await a.request('/api/ranking?exercise=remada&date=2024-03-04'), {
    weight: [{ id: 1, name: 'Ana', kg: 50 }], weekly: [{ id: 1, name: 'Ana', days: 1 }]
  })
  await a.save(empty, 1)
  assert.deepEqual(await b.request(ranking), {
    weight: [{ id: 2, name: 'Bia', kg: 50.5 }], weekly: [{ id: 2, name: 'Bia', days: 1 }]
  })
})

test('rejeita dados inconsistentes sem alterar o perfil ou o ranking', async t => {
  const { client } = await setup(t)
  const a = client()
  await a.register(ana)
  for (const invalidate of [
    d => { d.selected.gymId = 'inexistente' },
    d => { d.weights[0].kg = 601 },
    d => { d.weights[0].date = '2024-02-31' },
    d => { d.weights[0].date = '9999-12-31' },
    d => { d.gyms[0].plans[7] = d.gyms[0].plans[4] },
    d => { d.gyms[0].plans[4].exercises[0].sets = 31 },
    d => { d.gyms[0].plans[4].exercises[0].unilateral = 'false' },
    d => { d.active.exercises[0].sets[0].done = 1 },
    d => { d.sessions[0].exercises[0].sets[0].kg = 2001 },
    d => { d.sessions[0].exercises[0].sets[0].reps = 1.5 },
    d => { d.sessions.push(d.sessions[0]) },
    d => { d.sessions[0].exercises.push(d.sessions[0].exercises[0]) }
  ]) {
    const data = fixture()
    invalidate(data)
    await a.save(data, 0, 400)
  }
  assert.deepEqual((await a.request('/api/me')).data, empty)
  assert.deepEqual(await a.request(ranking), { weight: [], weekly: [] })
})

test('arquivos estáticos e isolamento da pasta pública', async t => {
  const { url } = await setup(t)
  const asset = url + '/assets/Inter.woff2'
  const font = await fetch(asset)
  assert.equal(font.status, 200)
  assert.equal(font.headers.get('content-type'), 'font/woff2')
  assert.ok((await font.arrayBuffer()).byteLength > 0)
  const check = await fetch(asset, { headers: { 'if-none-match': font.headers.get('etag') } })
  assert.equal(check.status, 304)
  for (const path of ['/server.mjs', '/data/app.sqlite', '/..%2fserver.mjs', '/%2e%2e%5cserver.mjs']) {
    assert.equal((await fetch(url + path)).status, 404)
  }
})

test('validação do formato e tamanho das requisições', async t => {
  const { url } = await setup(t)
  for (const [type, body, status] of [
    ['text/plain', '{}', 415],
    ['application/json', '{', 400],
    ['application/json', '[]', 400],
    ['application/json', JSON.stringify({ name: 'a'.repeat(4096) }), 413]
  ]) {
    const response = await fetch(url + '/api/register', {
      method: 'POST', headers: { 'Content-Type': type }, body
    })
    assert.equal(response.status, status)
    assert.equal(typeof (await response.json()).error, 'string')
  }
})
