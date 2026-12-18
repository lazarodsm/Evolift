import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dateKey, shiftDate, weekDates, weeklyDays, volume, metrics } from './public/stats.js'

test('dateKey usa a data local tanto de madrugada quanto à noite', () => {
  assert.equal(dateKey(new Date(2026, 1, 9, 0, 1)), '2026-02-09')
  assert.equal(dateKey(new Date(2026, 1, 9, 23, 59)), '2026-02-09')
})

test('deslocamento respeita o ano bissexto e as semanas de segunda a domingo', () => {
  assert.equal(shiftDate('2024-03-01', -1), '2024-02-29')
  assert.equal(shiftDate('2024-02-29', 1), '2024-03-01')
  const week = ['2025-12-29', '2025-12-30', '2025-12-31', '2026-01-01',
    '2026-01-02', '2026-01-03', '2026-01-04']
  for (const day of week) assert.deepEqual(weekDates(day), week)
})

test('a frequência semanal conta cada dia uma única vez em todas as academias', () => {
  const sessions = [
    { date: '2026-01-04', gymId: 'A' },
    { date: '2025-12-28', gymId: 'B' },
    { date: '2025-12-29', gymId: 'A' },
    { date: '2025-12-29', gymId: 'B' },
    { date: '2026-01-05', gymId: 'A' }
  ]
  assert.deepEqual(weeklyDays({ sessions }, '2026-01-04'), ['2025-12-29', '2026-01-04'])
  assert.deepEqual(weeklyDays({ sessions }, '2026-01-05'), ['2026-01-05'])
})

test('volume leva em conta cada série e os dois lados de um exercício unilateral', () => {
  const exercises = [
    { unilateral: false, sets: [{ kg: 50, reps: 8 }, { kg: 60, reps: 5 }] },
    { unilateral: true, sets: [{ kg: 7.5, reps: 10 }] }
  ]
  assert.equal(volume({ exercises }), 850)
})

const session = (date, gymId, id, ...sets) => ({
  date, gymId, exercises: [{ id, unilateral: true, sets: sets.map(([kg, reps]) => ({ kg, reps })) }]
})
const data = {
  sessions: [
    session('2026-01-03', 'A', 'remada', [10, 12], [15, 8]),
    session('2026-01-01', 'A', 'remada', [0, 9]),
    session('2026-01-02', 'A', 'supino', [70, 25]),
    session('2026-01-03', 'A', 'remada', [17.5, 7]),
    session('2026-01-03', 'B', 'remada', [20, 4]),
    session('2026-01-04', 'A', 'remada', [22, 5]),
    session('2025-12-31', 'A', 'remada', [13, 6])
  ],
  weights: [
    { date: '2026-01-02', kg: 71.2 }, { date: '2026-01-01', kg: 71.1 },
    { date: '2026-01-04', kg: 71.3 }, { date: '2025-12-31', kg: 71 }
  ]
}

test('gráficos isolam academia e exercício e agregam por dia no intervalo inclusivo', () => {
  const snapshot = structuredClone(data)
  assert.deepEqual(metrics(data, 'A', 'remada', '2026-01-03', 3), {
    load: [{ date: '2026-01-01', value: 0 }, { date: '2026-01-03', value: 17.5 }],
    reps: [{ date: '2026-01-01', value: 9 }, { date: '2026-01-03', value: 12 }],
    body: [{ date: '2026-01-01', value: 71.1 }, { date: '2026-01-02', value: 71.2 }]
  })
  assert.deepEqual(data, snapshot)
})

test('todas as academias combinam máximos independentes, sem somar as repetições', () => {
  assert.deepEqual(metrics(data, null, 'remada', '2026-01-03', 1), {
    load: [{ date: '2026-01-03', value: 20 }],
    reps: [{ date: '2026-01-03', value: 12 }],
    body: []
  })
})

test('carga e repetições separam remada unilateral da bilateral no mesmo dia', () => {
  const day = '2026-01-04'
  const bilateral = session(day, 'A', 'remada', [140, 6])
  bilateral.exercises[0].unilateral = false
  const records = { sessions: [bilateral, session(day, 'A', 'remada', [50, 10])], weights: [] }
  for (const [oneSide, kg, reps] of [[true, 50, 10], [false, 140, 6]]) {
    const result = metrics(records, 'A', 'remada', day, 1, oneSide)
    assert.equal(result.load[0].value, kg)
    assert.equal(result.reps[0].value, reps)
  }
})

test('sem treinos, o peso corporal continua visível mesmo sem academia correspondente', () => {
  assert.deepEqual(metrics(data, 'C', 'remada', '2026-01-02', 1), {
    load: [], reps: [], body: [{ date: '2026-01-02', value: 71.2 }]
  })
  assert.deepEqual(metrics({ sessions: [], weights: [] }, null, null, '2026-01-01', 30),
    { load: [], reps: [], body: [] })
})
