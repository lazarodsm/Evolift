import {state as s,gym,exercise,esc,icon,ib,button,option,selector,nothing,todayDay,format,count,shortDate,dateLabel,longDate,gymName,weekdays} from './core.js'
import {weekDates,weeklyDays,volume,metrics,shiftDate,variation} from './stats.js'

const points = (d)=>d.exercises.reduce((sum,x)=>sum+(Array.isArray(x.sets)?x.sets.length:x.sets),0)
function todayCard(){
  const g=gym(), active=s.data.active, p=active||g?.plans[todayDay()]
  const done=!active && g && s.data.sessions.findLast(x=>x.gymId===g.id&&x.date===s.today)
  const heading=active?'Treino em andamento':done?'Treino concluído':'Treino de hoje'
  const empty=!s.data.gyms.length?'Cadastre sua academia':!g?'Onde vai treinar?':'Dia livre'
  const action=!s.data.gyms.length?'newGym':!g?'gyms':'editToday'
  const text=!s.data.gyms.length?'Adicionar academia':!g?'Escolher academia':'Montar treino'
  const minutes= p && Math.round(points(p)*2.5/5)*5
  const description=active?esc(gymName(active.gymId)):p?(done? 'Concluído hoje':'~'+minutes+' min'):!g?'Escolha uma academia para começar.':'Nenhum treino programado para hoje.'
  return `<section class="hero">
    <div class="hero-photo"></div><div class="hero-shade"></div>
    <div class="hero-copy">
      <div class="kicker">${icon(done?'circle-check':'zap',16)} ${heading}</div>
      <h2>${esc(p?.name||empty)}</h2>
      <div class="hero-meta">${p?`${icon('dumbbell',17)} ${count(p.exercises.length,'exercício')} <i></i> ${icon(active?'map-pin':done?'circle-check':'clock-3',16)}`:''} ${description}</div>
      <div class="hero-buttons">${p?
        button(active?'resume':done?'session':'start',active?'Continuar treino':done?'Ver resultado':'Iniciar treino',done?'check':'play','primary',done?.id)
        +(!active? `<button class="hero-link" data-action="preview">Ver treino ${icon('chevron-right',16)}</button>`:''):
        button(action,text,'plus','primary')}</div>
    </div>
  </section>`
}

function frequency(){
  const dates=weekDates(s.today), days=weeklyDays(s.data,s.today)
  const target=Object.keys(gym()?.plans||{}).length
  const pct=Math.round(days.length/(target||7)*100)
  return `<section class="card frequency">
    <div class="between"><h3>Frequência semanal</h3><span class="fire">${icon('flame',21)}</span></div>
    <div class="progress-count"><strong>${days.length}</strong><span>${target?'de '+count(target,'dia'):'de 7 dias'}</span><b>${Math.min(100,pct)}%</b></div>
    <div class="meter" title="Dias treinados em todas as academias. A meta considera os dias de treino da academia selecionada."><span style="width:${Math.min(100,pct)}%"></span></div>
    <div class="week-circles">${dates.map(d=>{
      const done=days.includes(d),today=d===s.today
      const weekday=weekdays[new Date(d).getUTCDay()]
      return `<button type="button" data-action="dayInfo" data-id="${d}" title="${weekday}, ${dateLabel(d,false)}${done?' · Concluído':''}" class="${done?'trained ':''}${today?'today':''}"><span>${weekday.slice(0,3)}</span><b>${done?icon('check',16):Number(d.slice(-2))}</b></button>`
    }).join('')}</div>
  </section>`
}

function chart(points,color,unit) {
  if(!points.length) return `<div class="no-chart">${icon('chart-line',25)}<span>${color==='body'?'Registre seu peso para acompanhar a evolução.':'Sem séries neste período.'}</span></div>`
  const values=points.map(p=>p.value), min=Math.min(...values),max=Math.max(...values)
  const raw=(max-min)/4||1, ten=10**Math.floor(Math.log10(raw))
  const step=Math.max(color==='reps'?1:0.1,([1,2,2.5,5,10].find(v=>v*ten>=raw)||10)*ten)
  const low=Math.max(0,Math.floor(min/step)*step-(max===min?step:0)), high=Math.max(low+3*step,Math.ceil(max/step)*step)
  const lines=Math.max(3,Math.round((high-low)/step))
  const start=shiftDate(s.today,1-s.period)
  const x=d=>Number((((Date.parse(d)-Date.parse(start))/86400000)/(s.period-1)*300).toFixed(2))
  const y=v=>Number((100*(high-v)/(high-low)).toFixed(2))
  const pts=points.map(({date,value})=>[x(date),y(value)])
  let path='M'+pts[0].join(' ')
  for(let i=1;i<pts.length;i++){
    const [ax,ay]=pts[i-1],[bx,by]=pts[i], k=(bx-ax)*0.34
    path+=` C${ax+k} ${ay},${bx-k} ${by},${bx} ${by}`
  }
  const labels=Array.from({length:lines+1},(_,i)=>`<div style="top:${i*100/lines}%"><span>${format(high-i*step)}</span></div>`).join('')
  const ticks=Array.from({length:4},(_,i)=>`<span>${shortDate(shiftDate(start,Math.round(i*(s.period-1)/3)))}</span>`).join('')
  return `<div class="chart" role="group" aria-label="Evolução em ${unit}">
    <div class="plot">
      <div class="gridlines">${labels}</div>
      <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="fade-${color}" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="currentColor" stop-opacity=".22"/><stop offset="100%" stop-color="currentColor" stop-opacity=".015"/>
        </linearGradient></defs>
        <path d="${path} V100 H${pts[0][0]} Z" fill="url(#fade-${color})"/>
        <path d="${path}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
      </svg>
      ${pts.map(([left,top],i)=>{
        const tip=shortDate(points[i].date)+' · '+ format(points[i].value)+' '+unit
        return `<button class="dot ${i===pts.length-1?'last':''}" aria-label="${tip}" style="left:${left/3}%;top:${top}%;--offset:${left>246?'-90%':left<48?'-15%':'-50%'}"><span>${tip}</span></button>`
      }).join('')}
    </div>
    <div class="ticks">${ticks}</div></div>`
}
function metricCard(k,title,ico,data,unit) {
  const first=data[0]?.value,end=data.at(-1)?.value, delta=end-first
  const trend=delta<0?'down':delta>0?'up':'flat'
  const ratio=first?Math.abs(delta/first*100):0
  const growth=data.length>1&&first?`<span class="growth ${trend}" title="Variação desde a primeira medida do período">${delta?icon(trend==='up'?'trending-up':'trending-down',15):''}${delta>0?'+':delta<0?'−':''}${format(ratio,1)}%</span>`:''
  return `<article class="card metric ${k}">
    <div class="metric-head"><span class="tile">${icon(ico,18)}</span><h3 title="${k==='body'?'Último peso registrado':'Maior valor em uma série no último dia treinado'}">${title}</h3>${k==='body'?ib('weight','Registrar peso corporal','plus','','add-weight'):''}</div>
    <div class="reading"><strong>${end==null?'—':format(end)}</strong> <span>${unit}</span>${growth}</div>
    ${chart(data,k,unit)}
  </article>`
}
export function progress(){
  const g=gym()
  const list=[...new Set([
    ...s.data.sessions.filter(p=>p.gymId===g?.id).reverse().flatMap(p=>p.exercises.map(variation)),
    ...Object.values(g?.plans||{}).flatMap(p=>p.exercises.map(variation))
  ])]
  if(!list.includes(s.exercise)) s.exercise=list.find(v=>v.startsWith('supino-reto|'))||list[0]
  const label=v=>{
    const [id,mode]=v.split('|')
    const both=list.includes(id+'|'+(mode==='1'?'0':'1'))
    return exercise(id).name+(mode==='1'?' · Unilateral':both?' · Bilateral':'')
  }
  list.sort((a,b)=>label(a).localeCompare(label(b)))
  const [id,mode]=s.exercise?.split('|')||[]
  const m=metrics(s.data,g?.id||'none',id,s.today,s.period,mode==='1')
  return `<div class="section-heading"><h2>Meu progresso</h2>
    <div class="filters">
    ${list.length?selector('exercise','Exercício',list.map(v=>option(v,label(v),s.exercise)).join(''),'dumbbell','exercise-filter'):''}
    ${selector('period','Período',[7,30,90,180,365].map(v=>option(v,'Últimos '+v+' dias',s.period)).join(''),'calendar-days')}
    </div></div>
    <div class="charts">
      ${metricCard('load','Carga máxima','dumbbell',m.load,'kg')}
      ${metricCard('reps','Repetições','repeat-2',m.reps,'reps')}
      ${metricCard('body','Peso corporal','scale',m.body,'kg')}
    </div>`
}

export function sessionRows(list){
  return list.length?`<div class="card rows">${list.map(x=>`
    <button class="session-row" type="button" data-action="session" data-id="${x.id}">
      <span class="tile">${icon('dumbbell',19)}</span>
      <span class="identity"><b>${esc(x.name)}</b><small>${esc(gymName(x.gymId))}</small></span>
      <span>${icon('calendar-days',16)} ${x.date===s.today?'Hoje':x.date===shiftDate(s.today,-1)?'Ontem':dateLabel(x.date)}</span>
      <span>${icon('clock',16)} ${x.duration<60?x.duration+' s':Math.round(x.duration/60)+' min'}</span>
      <span>${icon('weight',16)} ${format(volume(x))} kg</span>
      ${icon('chevron-right',18)}
    </button>`).join('')}</div>`:`<div class="card">${nothing('history','Nenhum treino registrado','Os treinos concluídos aparecem aqui.')}</div>`
}
export function historyPage(){
  const list=[...s.data.sessions].reverse().sort((a,b)=>b.date.localeCompare(a.date)).filter(item=>!s.historyGym||item.gymId===s.historyGym)
  return `<div class="section-heading"><h2>${count(list.length,'treino')}</h2>
    <div class="filters">${selector('historyGym','Filtrar academia',option('','Todas as academias',s.historyGym)+s.data.gyms.map(g=>option(g.id,g.name,s.historyGym)).join(''),'map-pin')}
    ${button('weight','Peso corporal','scale','outline')}</div></div>
    ${sessionRows(list.slice(0,s.historyLimit))}
    ${list.length>s.historyLimit?button('moreHistory','Mostrar mais','chevron-down','outline centered'):''}`
}
export function dashboard(){
  const recent=[...s.data.sessions].reverse().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3)
  return `<div class="overview">${todayCard()}${frequency()}</div>
    <section id="progress">${progress()}</section>
    <section class="recent"><div class="section-heading"><h2>Treinos recentes</h2>
    <a class="link" href="#historico">Ver histórico ${icon('arrow-right',16)}</a></div>
    ${sessionRows(recent)}</section>`
}
