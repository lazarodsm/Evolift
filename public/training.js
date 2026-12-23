import {state as s,$,gym,exercise,icon,esc,button,ib,submit,footer,thumb,credits,nothing,
  count,todayDay,format,modal,closeModal,uid,save,toast,dateLabel,gymName,flushed} from './core.js'
import {field} from './plans.js'
import {displayId} from './search.js'
import {volume,variation} from './stats.js'
import {stopwatch,restLabel} from './rest.js'

let rest
const restBar=()=>`<section aria-label="Cronômetro de descanso" class="rest-bar">
  <div class="rest-title">${icon('timer',24)}<span>Descanso</span></div>
  <output id="restTime" role="timer" aria-label="Tempo de descanso" aria-live="off">00:00</output>
  <div class="rest-controls">
    ${button('restToggle','Iniciar','play','rest-toggle')}
    ${ib('restReset','Zerar cronômetro','rotate-ccw','','rest-reset')}
  </div>
</section>`
function paintRest(){
  const btn=$('[data-action="restToggle"]')
  if(!btn||!rest)return
  const label=rest.running?'Pausar':rest.elapsed()?'Retomar':'Iniciar'
  btn.innerHTML=icon(rest.running?'pause':'play',16)+label
  btn.setAttribute('aria-label',label+' cronômetro de descanso')
  btn.closest('.rest-bar').classList.toggle('running',rest.running)
  updateClock()
}
export function initRest(){
  const id=s.data.active?.id
  if(!id)return
  if(rest?.sessionId!==id){
    let storage
    try {storage=localStorage} catch {}
    rest=stopwatch(storage,id)
  }
  paintRest()
}
window.addEventListener('storage',e=>{
  if(rest&&e.key===rest.key) {rest.read();paintRest()}
})
export function actRest(action){
  rest?.act(action)
  paintRest()
}
export function clearRest(){
  rest?.act('reset')
  rest=null
}

export async function start(){
  closeModal()
  if(s.data.active) return
  const g=gym(), p=g?.plans[todayDay()]
  if(!p) throw new Error('Escolha a academia e monte o treino de hoje.')
  await save(d=>d.active={id:uid(),gymId:g.id,date:s.today,startedAt:Date.now(),name:p.name,
    exercises:p.exercises.map(x=>({id:x.id,unilateral:x.unilateral,sets:Array.from({length:x.sets},()=>({kg:x.kg,reps:x.reps,done:false}))}))
  })
}

function elapsed(){
  return Math.max(0,Math.min(604800,Math.floor((Date.now()-s.data.active.startedAt)/1000)))
}
export function updateClock(){
  if(s.page!=='treino'||!s.data?.active||!$('#timer'))return
  const secs=elapsed()
  const label=[Math.floor(secs/3600),Math.floor(secs%3600/60),secs%60].map(x=>String(x).padStart(2,'0')).join(':')
  if($('#timer').textContent!==label)$('#timer').textContent=label
  const shown=restLabel(rest?.elapsed()||0)
  if($('#restTime').textContent!==shown)$('#restTime').textContent=shown
}
function series(ex,i){
  const name=esc(exercise(ex.id).name)
  const total=ex.sets.length
  return `<article class="card active-card" data-idx="${i}" aria-label="${name}">
  <div class="active-head">${thumb(displayId(s.catalog,ex))}
    <div class="identity"><b>${name}</b><small>${ex.unilateral?'Unilateral · carga e reps por lado':'Bilateral'}</small></div>
    ${ib('gif','Ver execução','circle-play',displayId(s.catalog,ex))}</div>
  <div class="work-counter">
    <div><b>Séries de trabalho</b><span class="exercise-status" role="status"></span></div>
    <div class="series-stepper">
      ${ib('lessSets','Diminuir séries de trabalho','minus',i)}
      <select aria-label="Séries de trabalho de ${name}" name="workSets" data-i="${i}">${Array.from({length:30},(_,n)=>`<option ${n+1===total?'selected':''}>${n+1}</option>`).join('')}</select>
      ${ib('moreSets','Aumentar séries de trabalho','plus',i)}
    </div>
  </div>
  <div class="set-labels" aria-hidden="true"><span>Série</span><span>Carga (kg)</span><span>Reps</span><span>Feita</span></div>
  ${ex.sets.map((set,j)=>`<div class="set ${set.done?'done':''}" data-i="${i}" data-j="${j}">
    <span>${j+1}ª</span>${field('kg',set.kg,`<span class="sr-only">Carga em kg da ${j+1}ª série</span>`)}${field('reps',set.reps,`<span class="sr-only">Repetições da ${j+1}ª série</span>`)}
    <button type="button" data-action="checkSet" aria-label="${j+1}ª série de trabalho de ${name}" aria-pressed="${set.done}" class="tick">${icon('check',22)}</button></div>`).join('')}
  </article>`
}
export function activePage(){
  const p=s.data.active
  if(!p) return nothing('dumbbell','Sem treino em andamento','Inicie o treino do dia na tela inicial.',button('home','Voltar ao início'))
  return `<section class="runner"><div class="card active-bar">
    <div><b>${esc(p.name)}</b><small>${esc(gymName(p.gymId))} · ${dateLabel(p.date)}</small></div>
    <span class="timer" aria-label="Tempo total de treino">${icon('clock-3',17)} <b id="timer"></b></span>
    ${button('finish','Finalizar','check')}
    <div class="meter"><span id="active-progress"></span></div><small id="counter" aria-live="polite"></small>
  </div>
  ${restBar()}
  <p class="warmup">${icon('info',16)}<span>No aquecimento, use só o cronômetro. Marque as séries de trabalho abaixo.</span></p>
  <form id="series">${p.exercises.map(series).join('')}</form>
  <div class="between">${button('discard','Descartar treino','trash-2','text red')+button('finish','Finalizar treino','check')}</div></section>`
}

export function updateCounter(){
  if(!$('#counter'))return
  let finished=0,total=0,done=0
  const cards=document.querySelectorAll('#series .active-card')
  cards.forEach(card=>{
    const sets=card.querySelectorAll('.set').length,marked=card.querySelectorAll('.set.done').length
    const completed=marked===sets&&sets>0
    card.classList.toggle('completed',completed)
    const status=card.querySelector('.exercise-status')
    const title=completed?'Exercício concluído':marked+' de '+sets+(sets===1?' concluída':' concluídas')
    if(status.textContent!==title)status.innerHTML=(completed?icon('circle-check',15):'')+title
    card.querySelector('[data-action=lessSets]').disabled=sets<=1
    card.querySelector('[data-action=moreSets]').disabled=sets>=30
    if(completed)finished++
    total+=sets
    done+=marked
  })
  $('#counter').textContent=finished+'/'+count(cards.length,'exercício')+' · '+done+'/'+count(total,'série')
  $('#active-progress').style.width=(done/total*100)+'%'
}
function snapshot(){
  const form=$('#series')
  if(!form.reportValidity())return null
  const current=structuredClone(s.data.active)
  current.exercises.forEach(x=>x.sets=[])
  form.querySelectorAll('.set').forEach(el=>{
    current.exercises[el.dataset.i].sets[el.dataset.j]={
      kg:el.querySelector('[name=kg]').valueAsNumber,
      reps:el.querySelector('[name=reps]').valueAsNumber, done:el.classList.contains('done')
    }
  })
  return current
}
export async function recordSeries(check) {
  if(!$('#series').reportValidity()) return
  if(check){
    check.closest('.set').classList.toggle('done')
    check.setAttribute('aria-pressed',check.closest('.set').classList.contains('done'))
    updateCounter()
  }
  const active=snapshot()
  if(active)await save(d=>{ if(d.active?.id===active.id)d.active=active })
}
export async function resizeSets(id,delta,select){
  const card=$('.active-card[data-idx="'+id+'"]')
  const previous=card.querySelectorAll('.set').length
  const amount=select?Number(select.value):previous+delta
  if(select)select.value=String(previous)
  if(amount<1||amount>30||amount===previous)return
  const current=snapshot()
  if(!current)return
  const ex=current.exercises[id],sets=ex.sets
  if(sets.slice(amount).some(x=>x.done))return toast('Desmarque a série concluída antes de removê-la.',true)
  while(sets.length<amount)sets.push({...sets.at(-1),done:false})
  sets.length=amount
  card.outerHTML=series(ex,id)
  updateCounter()
  await save(d=>{if(d.active?.id===current.id)d.active=current})
}
export async function finishDialog(){
  const active=snapshot()
  if(!active)return
  await flushed()
  const sets=active.exercises.flatMap(x=>x.sets), done=sets.filter(x=>x.done).length
  if(!done) {
    toast('Marque pelo menos uma série concluída.',true)
    return
  }
  const plan=s.data.gyms.find(g=>g.id===active.gymId)?.plans[new Date(active.date).getUTCDay()]
  const completed=active.exercises.filter(x=>x.sets.every(y=>y.done)).length
  modal('Finalizar treino?',`<p>Você concluiu ${completed} de ${count(active.exercises.length,'exercício')} e ${done} de ${count(sets.length,'série')} de trabalho. Só as séries marcadas entram no histórico e no ranking.</p>
    ${plan?`<label class="check-label"><input type="checkbox" id="update-load">Atualizar a ficha deste dia e academia com o número de séries de trabalho e a carga e as reps da última série concluída.</label>`:''}
    ${footer(button('close','Continuar','','outline')+button('confirmFinish','Salvar treino','check'))}`)
}
export async function finish(){
  const p=snapshot()
  const update=$('#update-load')?.checked
  if(!p)return
  const session={id:p.id,name:p.name,gymId:p.gymId,date:p.date,duration:elapsed(),
    exercises:p.exercises.map(x=>({...x,sets:x.sets.filter(set=>set.done).map(({kg,reps})=>({kg,reps}))})).filter(x=>x.sets.length)}
  await save(d=>{
    if(d.active?.id!==p.id)throw new Error('Treino já finalizado.')
    if(update){
      const plan=d.gyms.find(g=>g.id===p.gymId)?.plans[new Date(p.date).getUTCDay()]
      for(const x of plan?.exercises||[]) {
        const last=session.exercises.find(a=>variation(a)===variation(x))?.sets.at(-1)
        const planned=p.exercises.find(a=>variation(a)===variation(x))
        if(last&&planned)Object.assign(x,last,{sets:planned.sets.length})
      }
    }
    d.sessions.push(session)
    if(p.date===s.today) d.selected={date:s.today,gymId:p.gymId}
    d.active=null
  })
  clearRest()
  s.exercise=variation(session.exercises[0])
  closeModal()
  toast('Treino salvo · '+format(volume(session))+' kg de volume')
}

export function sessionInfo(id){
  const p=s.data.sessions.find(x=>x.id===id)
  if(!p)return
  modal(esc(p.name),`<p>${esc(gymName(p.gymId))} · ${dateLabel(p.date)} · ${p.duration<60?p.duration+' s':Math.round(p.duration/60)+' min'}</p>
  <div class="summary">${count(p.exercises.length,'exercício')} · ${count(p.exercises.flatMap(x=>x.sets).length,'série')} · ${format(volume(p))} kg de volume</div>
  ${p.exercises.map(x=>`<div class="list-item">${thumb(displayId(s.catalog,x))}<div class="identity"><b>${esc(exercise(x.id).name)}</b>
    <small>${x.unilateral?'Por lado · ':''}${x.sets.map(y=>format(y.kg)+' kg × '+y.reps).join(' / ')}</small></div></div>`).join('')}
    ${footer(button('removeSession','Excluir registro','trash-2','text red',id)+button('close','Fechar','','outline'))}`,'wide')
}

export function weightDialog(date=s.today){
  const weights=[...s.data.weights].sort((a,b)=>b.date.localeCompare(a.date))
  const existing=weights.find(x=>x.date===date)
  modal('Peso corporal',`<form class="form" id="weightForm">
    <div class="weight-fields">
      <label>Peso (kg)<input name="kg" type="number" inputmode="decimal" min="1" max="600" step="0.01" required placeholder="Ex. 75,5" value="${existing?.kg??''}"></label>
      <label>Data<input name="date" type="date" required value="${date}" max="${s.today}"></label>
    </div>
    <p id="weight-hint">${existing?'Já existe uma pesagem nesse dia. Salvar substitui o valor.':'O peso corporal vale para todas as academias.'}</p>
    ${submit('Salvar peso')}
    </form>
    ${weights.length?`<h3 class="sub">Pesagens</h3><div class="measure-list">${weights.map(w=>`<div class="list-item"><span>${dateLabel(w.date)}</span><b>${format(w.kg)} kg</b>${ib('weight','Editar pesagem','pencil',w.date)}${ib('deleteWeight','Excluir pesagem','trash-2',w.date)}</div>`).join('')}</div>`:''}`)
}
export async function saveWeight(form){
  const f=new FormData(form),kg=+f.get('kg'),date=f.get('date')
  if(date>s.today) throw new Error('Escolha uma data até hoje.')
  await save(d=>{
    d.weights=d.weights.filter(x=>x.date!==date)
    d.weights.push({date,kg})
  })
  closeModal()
  toast('Peso corporal atualizado')
}
