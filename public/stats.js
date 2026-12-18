export function dateKey(d = new Date()) {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

// No calendário, use UTC sobre a data civil já escolhida pelo usuário. Assim
// uma mudança de fuso ou horário de verão não desloca a data de um treino.
export function shiftDate(iso, days) {
  const date = new Date(iso)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function weekDates(iso) {
  const offset = (new Date(iso).getUTCDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => shiftDate(iso, i - offset))
}

export function weeklyDays(data, isoToday) {
  const trained = new Set(data.sessions.map(session => session.date))
  return weekDates(isoToday).filter(date => trained.has(date))
}

export function volume(session) {
  let kg = 0
  for (const exercise of session.exercises) {
    const sides = exercise.unilateral ? 2 : 1
    for (const set of exercise.sets) kg += set.kg * set.reps * sides
  }
  return kg
}

export const variation=ex=>ex.id+'|'+(ex.unilateral?'1':'0')
export function metrics(data, gymId, exerciseId, isoToday, periodDays, unilateral) {
  const start = shiftDate(isoToday, 1 - periodDays)
  const inRange = date => date >= start && date <= isoToday
  const peaks = new Map()
  for (const { date, gymId: gym, exercises } of data.sessions) {
    if (!inRange(date) || (gymId != null && gymId !== gym)) continue
    const exercise = exercises.find(item => item.id === exerciseId && (unilateral===undefined||item.unilateral===unilateral))
    if (!exercise) continue
    // A série mais pesada pode ser diferente da série com mais repetições.
    const peak = peaks.get(date) ?? { kg: 0, reps: 0 }
    for (const set of exercise.sets) {
      peak.kg = Math.max(peak.kg, set.kg)
      peak.reps = Math.max(peak.reps, set.reps)
    }
    peaks.set(date, peak)
  }
  const dates = [...peaks.keys()].sort()
  return {
    load: dates.map(date => ({ date, value: peaks.get(date).kg })),
    reps: dates.map(date => ({ date, value: peaks.get(date).reps })),
    body: data.weights
      .filter(weight => inRange(weight.date))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(({ date, kg }) => ({ date, value: kg }))
  }
}
