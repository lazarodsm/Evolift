import {dateKey, shiftDate, weekDates} from './stats.js'

function plan(name, rows) {
  return {name, exercises: rows.map(([id,kg,reps=10,sets=3,unilateral=false])=>({id,kg,reps,sets,unilateral}))}
}

export function sampleData(today = dateKey()) {
  const chest = plan('Peito e tríceps', [
    ['supino-reto',80,12,4], ['supino-inclinado',26,10,4], ['crucifixo',16,12],
    ['crossover',15,12], ['triceps-corda',28,12], ['triceps-testa',20,10]
  ])
  const back = plan('Costas e bíceps', [
    ['puxada-alta',65,10,4], ['remada-baixa',55,12], ['remada-unilateral',30,10,3,true],
    ['rosca-direta',28,10,4], ['rosca-martelo',14,12,3,true]
  ])
  const legs = plan('Pernas e glúteos', [
    ['agachamento-livre',90,8,4], ['leg-press',160,12,4], ['extensora',45,12],
    ['flexora',35,10], ['panturrilha',60,15,4]
  ])
  const shoulders = plan('Ombros e abdômen', [
    ['desenvolvimento',24,10,4], ['elevacao-lateral',12,12], ['abdominal',0,20,4]
  ])
  const day = new Date(today+'T12:00:00').getDay()
  const plans = {1:chest,2:back,3:legs,5:chest,6:shoulders}
  if (day !== 1 && day !== 5) {
    if (plans[day]) plans[5] = plans[day]
    else delete plans[5]
    plans[day] = chest
  }
  const other = structuredClone(plans)
  for (const p of Object.values(other)) {
    for (const x of p.exercises) x.kg = Math.round(x.kg * 0.8)
  }
  other[day] = plan('Peito e ombros', [
    ['supino-reto',65,8,4], ['peck-deck',50,12], ['desenvolvimento',20,10], ['elevacao-lateral',8,12]
  ])
  const gyms = [{name:'Smart Fit Centro',id:'centro',plans}, {name:'Bluefit Paulista',id:'paulista',plans:other}]
  const sessions = [], weights = []
  function addSession(date, gymId, p, duration, kg, reps) {
    sessions.push({ id:date+gymId, date, gymId, name:p.name, duration,
      exercises:p.exercises.map((e,i)=>({
        id:e.id, unilateral:e.unilateral,
        sets:Array.from({length:e.sets},(_,j)=>({
          kg:i===0 && kg!=null ? kg : e.kg,
          reps:Math.max(1,(i===0 && reps ? reps : e.reps) - Math.max(0,j-1))
        }))
      }))
    })
  }
  const loads = [60,64,63,68,70,69,74,72.5,75,77.5,80]
  const reps =  [8,9,8,10,9,11,10,10,12,11,12]
  const body = [80,79.6,79.9,79.3,79.4,78.7,78.9,78.4,78.7,78.1,78.4]
  for(let i=0;i<11;i++) {
    const date=shiftDate(today,-29 + Math.round(i*2.6))
    addSession(date,'centro',chest,(45+i%7)*60,loads[i],reps[i])
    weights.push({date:shiftDate(today,-29+Math.round(i*2.9)),kg:body[i]})
  }
  for(let i=0;i<10;i++) {
    const date=shiftDate(today,-70+4*i)
    addSession(date,'centro',chest,2700+i*30,50+i,6+i%3)
    weights.push({date,kg:81.6-i*0.12})
  }
  for (let i=1; i<31; i++) {
    const date=shiftDate(today,-i)
    if (sessions.some(s=>s.date===date)||i===3||i%7===0) continue
    if (i%6===0) addSession(date,'paulista',other[day],2760,65-Math.floor(i/6)*2,9+i%5)
    else addSession(date,'centro',[shoulders,back,legs][i%3],(i%2 ? 52 : 48)*60)
  }
  return {gyms, sessions:sessions.sort((a,b)=>a.date.localeCompare(b.date)), weights,
    selected:{date:today,gymId:'centro'},active:null}
}

export function sampleRanking(data,today){
  const dates=weekDates(today)
  const people=['Bruno Rocha','Marina Lima','Felipe Souza','Rafa Dias','Ana Costa','Gustavo Alves']
  const weekly=people.map((name,i)=>({id:i+1,name,days:Math.min(dates.indexOf(today)+1,[4,5,3,2,4,2][i])}))
  const me={id:0,name:'Lucas Martins'}
  const count=new Set(data.sessions.filter(s=>dates.includes(s.date)).map(s=>s.date)).size
  if(count)weekly.push({...me,days:count})
  const peers=[['supino-reto',false,[95,55,85,70,60,80]],['remada-unilateral',true,[36,20,32]],['leg-press',false,[180,145,160,140,110,200]],['rosca-direta',false,[28,18,32,25]]]
  const plans=data.gyms.flatMap(g=>Object.values(g.plans).flatMap(p=>p.exercises))
  const groups=peers.filter(([id,mode])=>plans.some(x=>x.id===id&&x.unilateral===mode)).map(([exercise,unilateral,loads])=>{
    const personal=data.sessions.flatMap(s=>s.exercises.filter(x=>x.id===exercise&&x.unilateral===unilateral).flatMap(x=>x.sets.map(y=>y.kg)))
    const athletes=loads.map((kg,i)=>({id:i+1,name:people[i],kg}))
    athletes.push({...me,kg:personal.length?Math.max(...personal):null})
    return {exercise,unilateral,athletes:athletes.sort((a,b)=>(b.kg??-1)-(a.kg??-1))}
  })
  return {groups,weekly:weekly.sort((a,b)=>b.days-a.days)}
}
