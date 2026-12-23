// Execute com node scripts/fluxo.cjs e Playwright disponível no NODE_PATH.
// O servidor e as duas contas duram apenas até o fim deste processo.
const { chromium } = require('playwright')
const { once } = require('node:events')
const { join } = require('node:path')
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
    const desktop = { width: 1440, height: 960 }
    const context = await browser.newContext({ viewport: desktop, locale: 'pt-BR', colorScheme: 'light' })
    page = await context.newPage()
    await page.clock.install()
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
      return response
    }
    async function profile() {
      const response = await page.request.get(origin + '/api/me')
      assert.equal(response.status(), 200)
      return response.json()
    }
    async function sharedRankings(request) {
      const response = await request.get(origin + '/api/shared-rankings')
      assert.equal(response.status(), 200)
      return (await response.json()).groups
    }
    async function photoAt(selector) {
      const image = find(selector + ' img.avatar')
      await image.waitFor()
      const src = await image.evaluate(async img => {
        await img.decode()
        return img.currentSrc
      })
      assert.ok(src.startsWith('data:image/jpeg;base64,'), 'Falta a foto JPEG em ' + selector)
      return src
    }
    async function checkBrand(tab, title) {
      assert.equal(await tab.title(), title + ' • EvoLift')
      assert.equal((await tab.locator('.brand:visible').innerText()).trim(), 'EvoLift')
    }
    async function signedOut(tab, mode = 'login') {
      const form = tab.locator(`#auth[data-mode="${mode}"]`)
      await form.waitFor()
      await form.locator('[name=email]').waitFor()
      await form.locator('[name=password]').waitFor()
      await checkBrand(tab, mode === 'login' ? 'Entrar' : 'Criar conta')
      const alternate = mode === 'login' ? 'register' : 'login'
      await tab.locator(`[data-action="${alternate}"]:visible`).first().waitFor()
      assert.equal(await tab.locator('.visitor, .hero, #standings, .runner, .session-row, [data-action=profile]').count(), 0,
        'A tela de acesso não pode manter o painel atrás do formulário')
      assert.doesNotMatch(await tab.locator('body').innerText(), /Lucas Martins|Olá, Lucas|demonstração|Ana Fluxo|Treino Centro/i)
    }
    async function authenticate(mode) {
      if (await find('#auth').getAttribute('data-mode') !== mode) await action(mode).click()
      await signedOut(page, mode)
      if (mode === 'register') await find('#auth [name=name]').fill('Ana Fluxo')
      await find('#auth [name=email]').fill('ana@example.org')
      await find('#auth [name=password]').fill('Senha-ficticia-192')
      await commit(submit('auth'), mode)
      await find('#auth').waitFor({ state: 'hidden' })
      await checkBrand(page, 'Início')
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
      const unilateral = find('#exercise option').filter({ hasText: /supino.*unilateral/i })
      if (await unilateral.count()) await find('#exercise').selectOption(await unilateral.getAttribute('value'))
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
    const checks = find('[data-action=checkSet]')
    const restTime = find('#restTime')
    async function seconds() {
      const text = (await restTime.innerText()).trim()
      assert.match(text, /^\d{2}:[0-5]\d$/)
      const [m, s] = text.split(':').map(Number)
      return m * 60 + s
    }
    async function workProgress(expected) {
      await checks.first().waitFor()
      assert.equal(await checks.count(), 2)
      assert.deepEqual(await checks.evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-pressed') === 'true')), expected)
      assert.equal(await find('.active-card.completed').count(), expected.every(Boolean) ? 1 : 0)
      const { data } = await profile()
      assert.equal(data.sessions.length, 0, 'Somente a confirmação manual deve finalizar o treino')
      assert.equal(data.active.exercises.length, 1)
      assert.deepEqual(data.active.exercises[0].sets.map(set => set.done), expected)
    }
    async function restInterval(reload = false) {
      assert.equal(await seconds(), 0)
      await action('restToggle').click()
      await page.clock.fastForward(4500)
      const first = await seconds()
      assert.ok(first >= 3, 'O cronômetro deve avançar')
      if (reload) {
        await page.reload()
        await restTime.waitFor()
        await page.clock.fastForward(3500)
        assert.ok(await seconds() >= first + 2, 'O tempo deve continuar após recarregar')
      }
      await action('restToggle').click()
      const paused = await seconds()
      await page.clock.fastForward(3100)
      assert.equal(await seconds(), paused, 'O cronômetro pausado deve manter o tempo')
      await action('restReset').click()
      assert.equal(await seconds(), 0)
    }

    step = 'abrir o login e alternar entre entrar e criar conta no celular'
    await page.goto(origin)
    await signedOut(page)
    await mobile()
    await action('register').click()
    await signedOut(page, 'register')
    await mobile()
    await action('login').click()
    await signedOut(page)
    await page.keyboard.press('Escape')
    await signedOut(page)
    await page.setViewportSize(desktop)
    step = 'abrir um link direto e mudar de rota sem sessão'
    const guest = await context.newPage()
    guest.setDefaultTimeout(5500)
    guest.on('pageerror', error => errors.push(error.message))
    await guest.goto(origin + '/#ranking')
    await signedOut(guest)
    await guest.evaluate(() => new Promise(resolve => {
      window.addEventListener('hashchange', () => resolve(), { once: true })
      location.hash = 'treino'
    }))
    await signedOut(guest)
    await guest.close()
    step = 'cadastrar e salvar duas fichas para o mesmo dia'
    await authenticate('register')
    await plan('Centro', 42.5, 9, true)
    step = 'escolher, enquadrar e salvar a foto de perfil'
    await action('profile').click()
    await find('#photoInput').setInputFiles(join(__dirname, '../public/assets/perfil.jpg'))
    const uploaded = await commit(action('savePhoto'), 'avatar')
    assert.equal(uploaded.request().method(), 'PUT')
    await find('#modal #photoInput').waitFor({ state: 'attached' })
    const photo = await photoAt('#modal')
    await action('close', '#modal').click()
    assert.ok(await photoAt('.tools') === photo, 'O cabeçalho deve atualizar a foto salva')
    await page.reload()
    assert.ok(await photoAt('.tools') === photo, 'A foto deve persistir após recarregar')
    step = 'salvar a segunda ficha de treino'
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
    step = 'alternar o tema no computador e persistir a escolha'
    await action('theme').click()
    await find('html[data-theme=dark]').waitFor()
    await page.reload()
    await restTime.waitFor()
    assert.equal(await find('html').getAttribute('data-theme'), 'dark')
    step = 'cronometrar duas pausas de aquecimento sem registrar séries'
    await workProgress([false, false])
    await restInterval(true)
    await workProgress([false, false])
    await mobile()
    await action('theme').click()
    await find('html:not([data-theme=dark])').waitFor()
    await action('theme').click()
    await find('html[data-theme=dark]').waitFor()
    await restInterval()
    await workProgress([false, false])
    step = 'concluir o exercício somente após o segundo check de trabalho'
    await commit(checks.nth(0))
    await workProgress([true, false])
    await restInterval()
    await workProgress([true, false])
    await commit(checks.nth(1))
    await workProgress([true, true])
    await commit(checks.nth(0))
    await workProgress([false, true])
    await commit(checks.nth(0))
    await page.reload()
    await workProgress([true, true])
    await mobile()
    await restInterval()
    await workProgress([true, true])
    step = 'finalizar manualmente apenas as séries de trabalho e registrar peso corporal'
    await page.setViewportSize(desktop)
    await action('finish').click()
    await commit(action('confirmFinish'))
    const finished = (await profile()).data
    assert.equal(finished.active, null)
    assert.equal(finished.sessions.length, 1)
    assert.deepEqual(finished.sessions[0].exercises, [{
      id: 'supino-reto', unilateral: true, sets: [{ kg: 42.5, reps: 9 }, { kg: 42.5, reps: 9 }]
    }])
    await go('inicio')
    await action('weight').click()
    await find('#weightForm [name=kg]').fill('71.3')
    await commit(submit('weightForm'))
    await charts()

    step = 'ocultar o ranking de um exercício presente em apenas uma conta'
    assert.deepEqual(await sharedRankings(page.request), [])
    step = 'comparar a mesma modalidade de supino mesmo em outros dias e academias'
    const peer = await browser.newContext({ baseURL: origin })
    const registration = await peer.request.post('/api/register', {
      data: { name: 'Bia Atleta', email: 'bia@example.org', password: 'Senha-ficticia-294' }
    })
    assert.equal(registration.status(), 200)
    const other = await registration.json()
    const otherDay = (weekday + 1) % 7
    const curl = { id: 'rosca-direta', kg: 18, reps: 8, sets: 1, unilateral: false }
    const bench = { id: 'supino-reto', kg: 55, reps: 8, sets: 1, unilateral: true }
    const otherPlan = { name: 'Treino B', exercises: [bench, curl] }
    other.data.gyms.push(
      { id: 'atual', name: 'Academia atual', plans: { [weekday]: { name: 'Braços', exercises: [curl] } } },
      { id: 'outra', name: 'Academia alternativa', plans: { [otherDay]: otherPlan } }
    )
    other.data.selected = { date: today, gymId: 'atual' }
    other.data.sessions.push({
      id: 'bilateral', date: today, gymId: 'outra', name: 'Treino anterior', duration: 900,
      exercises: [{ id: bench.id, unilateral: false, sets: [{ kg: 140, reps: 6 }] }]
    }, {
      id: 'sessao', date: today, gymId: 'outra', name: 'Treino B', duration: 900,
      exercises: [bench, curl].map(({ id, kg, reps, unilateral }) => ({ id, unilateral, sets: [{ kg, reps }] }))
    })
    async function savePeer() {
      const saved = await peer.request.put('/api/data', { data: other })
      assert.equal(saved.status(), 200, await saved.text())
      other.revision = (await saved.json()).revision
    }
    await savePeer()
    const groups = await sharedRankings(peer.request)
    assert.deepEqual(groups.map(group => [group.exercise, group.unilateral]), [['supino-reto', true]])
    assert.deepEqual(groups[0].athletes.map(row => [row.name, row.kg]), [['Bia Atleta', 55], ['Ana Fluxo', 42.5]])
    assert.deepEqual(await sharedRankings(page.request), groups, 'As duas contas devem ver a mesma classificação')
    const athlete = groups[0].athletes.find(row => row.name === 'Ana Fluxo')
    assert.ok(athlete, 'A outra conta deve encontrar Ana no ranking')
    const visibility = await peer.request.get('/api/rank-photos?ids=' + encodeURIComponent(athlete.id))
    assert.equal(visibility.status(), 200)
    assert.ok((await visibility.json()).photos[athlete.id] === photo, 'A segunda conta deve receber a foto pelo ID público')
    await go('ranking')
    await page.getByText('Bia Atleta', { exact: true }).first().waitFor()
    await mobile()
    await find('#rankExercise').selectOption('Peito')
    assert.equal(await find('.rank-row.own').count(), 1)
    assert.equal(await find('.ranking').count(), 2)
    assert.match(await find('.ranking').filter({hasText:'Bilateral'}).innerText(), /140\s*kg/)
    assert.doesNotMatch(await find('.ranking').filter({hasText:'Unilateral'}).innerText(), /140\s*kg/)
    assert.ok(await photoAt('.rank-row.own') === photo, 'Foto no ranking de carga')
    await find('#rankExercise').selectOption('Bíceps')
    assert.equal(await find('.rank-row').count(), 1)
    assert.match(await find('.rank-row').innerText(), /Rosca direta com barra/)
    await find('#rankExercise').selectOption('Pernas')
    await find('.empty-rank').waitFor()
    await find('#rankExercise').selectOption('')
    assert.equal(await find('.ranking').count(), 3)
    await page.setViewportSize(desktop)
    await find('[data-action=rankType][data-id=weekly]').click()
    await page.getByText('Bia Atleta', { exact: true }).first().waitFor()
    assert.ok(await photoAt('.rank-row.own') === photo, 'Foto no ranking semanal')
    const results = await page.request.get(origin + '/api/weekly?date=' + today)
    const { weekly } = await results.json()
    assert.deepEqual(weekly.map(user => user.days), [1, 1])

    step = 'sair também na segunda aba, entrar de novo e conferir histórico no celular'
    const tab = await page.context().newPage()
    tab.setDefaultTimeout(5500)
    await tab.goto(origin + '/#historico')
    await tab.locator('.session-row').filter({ hasText: 'Treino Centro' }).first().waitFor()
    await action('profile').click()
    await commit(action('logout'), 'logout')
    await signedOut(page)
    await signedOut(tab)
    await tab.close()
    assert.equal((await profile()).user, null)
    await page.goBack()
    await signedOut(page)
    await authenticate('login')
    await page.reload()
    await charts()
    assert.ok(await photoAt('.tools') === photo, 'A foto deve persistir após entrar de novo')
    await mobile()
    await find('a[href="#historico"]:visible').last().click()
    await find('#historyGym').waitFor()
    await mobile()
    const rows = find('.session-row')
    assert.equal(await rows.count(), 1)
    assert.match(await rows.first().innerText(), /Treino Centro/)
    step = 'retirar o supino do plano de Bia e ocultar o grupo mesmo mantendo o histórico'
    otherPlan.exercises = [curl]
    await savePeer()
    assert.deepEqual(await sharedRankings(page.request), [])
    assert.deepEqual(await sharedRankings(peer.request), [])
    await peer.close()
    assert.deepEqual(errors, [])
    console.log('Verificados login, cadastro, rotas sem sessão, saída entre abas, foto de perfil, tema, cronômetro, aquecimento, séries, gráficos e ranking em desktop e celular com duas contas e duas academias.')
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
