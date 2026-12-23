import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createApp } from './server.mjs'

const ana = { name: 'Ana', email: 'ana@example.org', password: 'senha-de-teste' }
const bia = { ...ana, name: 'Bia', email: 'bia@example.org' }
const empty = { gyms: [], weights: [], sessions: [], active: null, selected: null }
const weekly = '/api/weekly?date=2024-03-03'
const groups = '/api/shared-rankings'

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
        method: data == null ? 'GET' : ['/api/data', '/api/avatar'].includes(path) ? 'PUT' : 'POST',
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
  await a.request(weekly, null, 401)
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

test('ranking global por grupo, sem ficha compartilhada e com modalidades independentes', async t => {
  const { client } = await setup(t)
  const a = client(), b = client(), reader = client()
  const url = '/api/muscle-rankings'
  await reader.request(url, null, 401)
  await reader.register({ ...ana, email: 'leitor@example.org', name: 'Leitor' })
  await a.register(ana)
  await b.register(bia)
  const entry = (id,kg,ex) => session(id,'2024-02-26',kg,8,ex)
  const side = entry('side',120,'leg-press')
  side.exercises[0].unilateral = true
  await a.save({...empty,sessions:[entry('a',400,'leg-press'),entry('b',100,'hack'),side,entry('c',70,'supino-reto')]})
  await b.save({...empty,sessions:[entry('d',500,'agachamento-livre'),entry('e',70,'supino-maquina'),entry('f',800,'desconhecido')]})
  const {records} = await reader.request(url)
  assert.equal(records.length,5)
  assert.deepEqual(records.filter(x=>x.muscle==='Pernas').map(x=>[x.name,x.exercise,x.kg,x.unilateral]),[
    ['Bia','agachamento-livre',500,false],['Ana','leg-press',400,false],['Ana','leg-press',120,true]
  ])
  assert.deepEqual(records.filter(x=>x.muscle==='Peito').map(x=>x.kg),[70,70])
  assert.deepEqual(Object.keys(records[0]).sort(),['exercise','id','kg','muscle','name','unilateral'])
  await b.save(empty,1)
  assert.equal((await a.request(url)).records.length,3)
})

test('ranking por melhor série histórica e dias únicos de segunda a domingo', async t => {
  const { client } = await setup(t)
  const a = client()
  const b = client()
  await a.register(ana)
  await b.register(bia)
  await a.request('/api/ranking?exercise=supino&date=2024-03-03', null, 404)
  assert.deepEqual(await a.request(weekly), { weekly: [] })
  assert.deepEqual(await a.request(groups), { groups: [] })
  const data = fixture()
  data.sessions.push(
    session('s2', '2024-02-26', 10), // Mesmo dia que s1.
    session('s3', '2024-02-25', 48), // Domingo da semana anterior.
    session('s4', '2024-03-03', 20),
    session('s5', '2024-03-04', 50, 8, 'remada') // Segunda da próxima semana.
  )
  await a.save(data)
  await b.save(planned([false],[session('other', '2024-02-29', 50.5)]))
  assert.deepEqual(await a.request(groups), { groups: [{
    exercise: 'supino', unilateral: false,
    athletes: [{ id: 2, name: 'Bia', kg: 50.5 }, { id: 1, name: 'Ana', kg: 48 }]
  }] })
  const expected = { weekly: [{ id: 1, name: 'Ana', days: 2 }, { id: 2, name: 'Bia', days: 1 }] }
  assert.deepEqual(await a.request(weekly), expected)
  assert.deepEqual(await b.request('/api/weekly?date=2024-02-26'), expected)
  assert.deepEqual(await a.request('/api/weekly?date=2024-03-04'), {
    weekly: [{ id: 1, name: 'Ana', days: 1 }]
  })
  await a.save(empty, 1)
  assert.deepEqual(await b.request(weekly), { weekly: [{ id: 2, name: 'Bia', days: 1 }] })
  assert.deepEqual(await b.request(groups), { groups: [] })
})

const photo = 'data:image/jpeg;base64,' + readFileSync(new URL('./public/assets/perfil.jpg', import.meta.url)).toString('base64')
const photos = '/api/rank-photos?ids=1,2'

test('foto privada, JPEG canônico, conta correta e exibição no ranking', async t => {
  const { client } = await setup(t)
  const a = client()
  const b = client()
  for (const path of ['/api/avatar', photos, groups, weekly]) await a.request(path, null, 401)
  await a.request('/api/avatar', { userId: 1, photo }, 401)
  const original = await a.register(ana)
  await b.register(bia)
  assert.deepEqual(await a.request('/api/avatar'), { photo: null })
  for (const invalid of [
    undefined, '', 1, 'data:image/svg+xml;base64,QUJD', 'data:image/jpeg;base64,QUJD',
    photo + '\n', photo + '!', 'data:image/jpeg;base64,' + 'A'.repeat(349536)
  ]) await a.request('/api/avatar', { userId: 1, photo: invalid }, 400)
  assert.deepEqual(await a.request('/api/avatar', { userId: 1, photo }), { photo })
  await b.request('/api/avatar', { userId: 1, photo: null }, 409)
  await b.request('/api/avatar', { userId: 1, photo }, 409)
  assert.deepEqual(await b.request('/api/avatar'), { photo: null })
  assert.deepEqual(await b.request(photos), { photos: {} })
  assert.deepEqual(await a.request('/api/me'), original)
  await a.request('/api/logout', {})
  await a.request('/api/login', ana)
  assert.deepEqual(await a.request('/api/avatar'), { photo })
  await a.save(fixture())
  assert.deepEqual(await b.request(photos), { photos: { 1: photo } })
  assert.ok(!JSON.stringify(await b.request(weekly)).includes('data:image'))
  await b.request('/api/rank-photos?ids=' + Array(21).fill(1).join(','), null, 400)
  await b.request('/api/rank-photos?ids=1,abc', null, 400)
  await a.save(empty, 1)
  assert.deepEqual(await b.request(photos), { photos: {} })
  assert.deepEqual(await a.request('/api/avatar', { userId: 1, photo: null }), { photo: null })
  assert.deepEqual(await a.request('/api/avatar'), { photo: null })
})

function planned(modes, sessions = [], exclusive = 'remada') {
  const gyms = ['g1','g2'].map(id => ({
    id, name: 'Academia ' + id, plans: Object.fromEntries(modes.map((unilateral, day) => [day, {
      name: 'Treino privado', exercises: ['supino',exclusive].map(exercise => ({
        id: exercise, unilateral, sets: 3, kg: 100, reps: 15
      }))
    }]))
  }))
  return { ...empty, gyms, sessions }
}

function lift(id, kg, unilateral) {
  const s = session(id, '2024-03-03', kg)
  s.exercises[0].unilateral = unilateral
  return s
}

test('grupos recíprocos por exercício e modalidade nas fichas atuais, mesmo sem histórico', async t => {
  const { client } = await setup(t)
  const a = client(), b = client(), c = client()
  await a.register(ana)
  await b.register(bia)
  await c.register({ ...ana, name: 'Caio', email: 'caio@example.org' })
  const kgA = kg => ({ id: 1, name: 'Ana', kg })
  const kgB = kg => ({ id: 2, name: 'Bia', kg })
  const group = (unilateral, ...athletes) => ({ exercise: 'supino', unilateral, athletes })
  const none = { groups: [] }
  await a.save(planned([false,false], [lift('a1',50,false)]))
  await b.save(planned([true,true], [lift('b1',50,true)], 'agachamento'))
  assert.deepEqual(await a.request(groups), none)
  assert.deepEqual(await b.request(groups), none)
  await a.save(planned([false,true], [lift('a2',99,false),lift('a3',33,true)]), 1)
  const onlyOne = { groups: [group(true,kgB(50),kgA(33))] }
  assert.deepEqual(await a.request(groups), onlyOne)
  assert.deepEqual(await b.request(groups), onlyOne)
  assert.deepEqual(await c.request(groups), none)
  await b.save(planned([true,false], [lift('b1',50,true)], 'agachamento'), 1)
  const both = { groups: [group(false,kgA(99),kgB(null)),group(true,kgB(50),kgA(33))] }
  assert.deepEqual(await a.request(groups), both)
  assert.deepEqual(await b.request(groups), both)
  await b.save(planned([true], [], 'agachamento'), 2)
  await b.request('/api/avatar', { userId: 2, photo })
  assert.deepEqual(await a.request(photos), { photos: { 2: photo } })
  assert.deepEqual(await c.request(photos), { photos: {} })
  await a.save(planned([false], [lift('a2',99,false),lift('a3',33,true)]), 2)
  assert.deepEqual(await a.request(photos), { photos: {} })
  assert.deepEqual(await b.request(groups), none)
  await a.save(planned([true]), 3)
  assert.deepEqual(await b.request(groups), { groups: [group(true,kgA(null),kgB(null))] })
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
  assert.deepEqual(await a.request(weekly), { weekly: [] })
  assert.deepEqual(await a.request(groups), { groups: [] })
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
