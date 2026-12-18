// Execute com node scripts/fluxo.cjs e Playwright disponível no NODE_PATH.
// O servidor e as duas contas duram apenas até o fim deste processo.
const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')

async function run() {
  const { createApp } = await import('../server.mjs')
  const server = createApp({ filename: ':memory:' })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  let browser, page
  let step = 'abrir aplicativo'
  const errors = []
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      headless: true
    })
    page = await browser.newPage({ viewport: { width: 1440, height: 960 }, locale: 'pt-BR' })
    page.setDefaultTimeout(8000)
    page.on('pageerror', error => errors.push(error.message))
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
    })
    const find = selector => page.locator(selector)
    const action = (name, scope = '') => find(`${scope} [data-action="${name}"]:visible`).first()
    const go = hash => find(`a[href="#${hash}"]:visible`).first().click()
    const submit = id => find(`#${id} button[type=submit]`)
    async function commit(button, route = 'data') {
      const [response] = await Promise.all([
        page.waitForResponse(origin + '/api/' + route),
        button.click()
      ])
      assert.equal(response.status(), 200, await response.text())
    }
    async function profile() {
      const response = await page.request.get(origin + '/api/me')
      assert.equal(response.status(), 200)
      return response.json()
    }
    async function authenticate(mode) {
      if (!await find('#auth').isVisible()) await action(mode).click()
      if (mode === 'register') await find('#auth [name=name]').fill('Ana Fluxo')
      await find('#auth [name=email]').fill('ana@example.org')
      await find('#auth [name=password]').fill('Senha-ficticia-192')
      await commit(submit('auth'), mode)
      await find('#auth').waitFor({ state: 'hidden' })
    }
    async function plan(gym, kg, reps, unilateral) {
      await find('#gymForm [name=name]').fill(gym)
      await commit(submit('gymForm'))
      await find('[data-action=editPlan]:visible, [data-action=addExercise]:visible').first().waitFor()
      if (!(await action('addExercise').isVisible())) await action('editPlan').click()
      await action('addExercise').click()
      await find('#modal [data-action=toggleExercise][data-id=supino-reto]').click()
      await action('applyExercises').click()
      await find('#planForm [name=name]').fill('Treino ' + gym)
      await find('#planForm [name=kg]').fill(String(kg))
      await find('#planForm [name=reps]').fill(String(reps))
      await find('#planForm [name=sets]').fill('2')
      if (unilateral) await find('#planForm [name=unilateral]').check()
      await commit(submit('planForm'))
      await action('start').waitFor()
    }
    async function charts() {
      await find('.metric.body .dot').first().waitFor()
      for (const [key, expected] of Object.entries({ load: '42,5', reps: '9', body: '71,3' })) {
        const card = find('.metric.' + key)
        assert.equal(await card.locator('.reading strong').innerText(), expected, key)
        assert.equal(await card.locator('.dot').count(), 1)
      }
      assert.equal(await find('.week-circles .trained').count(), 1)
    }
    async function mobile() {
      await page.setViewportSize({ width: 375, height: 812 })
      const overflow = await page.evaluate(async () => {
        await document.fonts.ready
        return document.documentElement.scrollWidth - window.innerWidth
      })
      assert.ok(overflow <= 1, 'Largura excedente no celular em ' + page.url() + ' = ' + overflow)
    }

    await page.goto(origin)
    step = 'cadastrar e salvar duas fichas para o mesmo dia'
    await authenticate('register')
    await plan('Centro', 42.5, 9, true)
    await go('academias')
    await action('newGym').click()
    await plan('Praia', 28, 12, false)
    const { data } = await profile()
    const today = data.selected.date
    const weekday = new Date(today).getUTCDay()
    assert.equal(data.gyms.length, 2)
    for (const [gym, kg, reps, unilateral] of [['Centro', 42.5, 9, true], ['Praia', 28, 12, false]]) {
      const training = data.gyms.find(g => g.name === gym).plans[weekday]
      assert.deepEqual(training.exercises, [{ id: 'supino-reto', kg, reps, unilateral, sets: 2 }])
    }
    step = 'trocar de academia e iniciar o treino correto'
    await go('inicio')
    await find('.hero h2').filter({ hasText: 'Treino Praia' }).waitFor()
    await action('gyms').click()
    await commit(find('#modal [data-action=selectGym]').filter({ hasText: 'Centro' }))
    await find('.hero h2').filter({ hasText: 'Treino Centro' }).waitFor()
    await commit(action('start'))
    const active = (await profile()).data.active
    assert.equal(active.gymId, data.gyms.find(g => g.name === 'Centro').id)
    assert.equal(active.exercises[0].sets[0].kg, 42.5)
    step = 'concluir as séries e registrar peso corporal'
    const checks = find('[data-action=checkSet]')
    await commit(checks.nth(0))
    await commit(checks.nth(1))
    await action('finish').click()
    await commit(action('confirmFinish'))
    await go('inicio')
    await action('weight').click()
    await find('#weightForm [name=kg]').fill('71.3')
    await commit(submit('weightForm'))
    await charts()

    step = 'verificar ranking compartilhado com outra conta'
    const peer = await browser.newContext({ baseURL: origin })
    const registration = await peer.request.post('/api/register', {
      data: { name: 'Bia Atleta', email: 'bia@example.org', password: 'Senha-ficticia-294' }
    })
    assert.equal(registration.status(), 200)
    const other = await registration.json()
    other.data.sessions.push({
      id: 'sessao', date: today, gymId: 'outra', name: 'Treino B', duration: 900,
      exercises: [{ id: 'supino-reto', unilateral: false, sets: [{ kg: 55, reps: 8 }] }]
    })
    const saved = await peer.request.put('/api/data', { data: other })
    assert.equal(saved.status(), 200, await saved.text())
    await peer.close()
    await go('ranking')
    await page.getByText('Bia Atleta', { exact: true }).first().waitFor()
    await find('[data-action=rankType][data-id=weekly]').click()
    await page.getByText('Bia Atleta', { exact: true }).first().waitFor()
    const results = await page.request.get(origin + '/api/ranking?exercise=supino-reto&date=' + today)
    const { weight, weekly } = await results.json()
    assert.deepEqual(weight.map(user => user.kg), [55, 42.5])
    assert.deepEqual(weekly.map(user => user.days), [1, 1])

    step = 'sair, entrar de novo e conferir histórico no celular'
    await action('profile').click()
    await commit(action('logout'), 'logout')
    assert.equal((await profile()).user, null)
    await authenticate('login')
    await page.reload()
    await charts()
    await mobile()
    await find('a[href="#historico"]:visible').last().click()
    await find('#historyGym').waitFor()
    await mobile()
    const rows = find('.session-row')
    assert.equal(await rows.count(), 1)
    assert.match(await rows.first().innerText(), /Treino Centro/)
    assert.deepEqual(errors, [])
    console.log('Fluxo verificado em desktop e celular com duas contas e duas academias.')
  } catch (error) {
    console.error('Falha ao ' + step, errors)
    if (page && !page.isClosed()) console.error(await page.locator('body').innerText().catch(() => ''))
    throw error
  } finally {
    try { await browser?.close() }
    finally { await new Promise(resolve => server.close(resolve)) }
  }
}

run().catch(error => { console.error(error); process.exitCode = 1 })
