import {state as s,$,gym,exercise,icon,esc,button,ib,submit,footer,thumb,credits,nothing,
  count,todayDay,format,modal,closeModal,uid,save,toast,dateLabel,gymName,flushed} from './core.js'
import {field} from './plans.js'
import {volume} from './stats.js'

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
  if(!s.data?.active||!$('#timer'))return
  const secs=elapsed()
  $('#timer').textContent=[Math.floor(secs/3600),Math.floor(secs%3600/60),secs%60].map(x=>String(x).padStart(2,'0')).join(':')
}
function series(ex,i){
  return `<article class="card active-card">
  <div class="active-head">${thumb(ex.id)}
    <div class="identity"><b>${esc(exercise(ex.id).name)}</b><small>${ex.unilateral?'Unilateral · carga e reps por lado':'Bilateral'} · ${count(ex.sets.length,'série')}</small></div>
    ${ib('gif','Ver execução','circle-play',ex.id)}</div>
  ${ex.sets.map((set,j)=>`<div class="set ${set.done?'done':''}" data-i="${i}" data-j="${j}">
    <span>${j+1}ª série</span>${field('kg',set.kg,'Carga (kg)')}${field('reps',set.reps,'Reps')}
    <button type="button" data-action="checkSet" aria-label="Marcar ${j+1}ª série" aria-pressed="${set.done}" class="tick">${icon('check',20)}</button></div>`).join('')}
  <div class="series-foot">${ex.sets.length<30?button('moreSets','Adicionar série','plus','text',i):''}${ex.sets.length>1?ib('lessSets','Remover última série','minus',i):''}</div>
  </article>`
}
export function activePage(){
  const p=s.data.active
  if(!p) return nothing('dumbbell','Sem treino em andamento','Inicie o treino do dia na tela inicial.',button('home','Voltar ao início'))
  return `<section class="runner"><div class="card active-bar">
    <div><b>${esc(p.name)}</b><small>${esc(gymName(p.gymId))} · ${dateLabel(p.date)}</small></div>
    <span class="timer">${icon('timer',18)} <b id="timer"></b></span>
    ${button('finish','Finalizar treino','check')}
    <div class="meter"><span id="active-progress"></span></div><small id="counter"></small>
  </div>
  <form id="series">${p.exercises.map(series).join('')}</form>
  <div class="between">${button('discard','Descartar treino','trash-2','text red')+button('finish','Finalizar treino','check')}</div></section>`
}

export function updateCounter(){
  if(!$('#counter'))return
  const count=document.querySelectorAll('.set').length,done=document.querySelectorAll('.set.done').length
  $('#counter').textContent=done+' de '+count+' séries concluídas'
  $('#active-progress').style.width=(done/count*100)+'%'
}
function snapshot(){
  const form=$('#series')
  if(!form.reportValidity())return null
  const current=structuredClone(s.data.active)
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
export async function resizeSets(id,delta){
  const current=snapshot()
  if(!current)return
  const sets=current.exercises[id].sets
  if(delta>0 && sets.length<30)sets.push({...sets.at(-1),done:false})
  if(delta<0 && sets.length>1)sets.pop()
  await save(d=>d.active=current)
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
  modal('Finalizar treino?',`<p>Você concluiu ${done} de ${sets.length} séries. Só as séries marcadas entram no histórico e no ranking.</p>
    ${plan?`<label class="check-label"><input type="checkbox" id="update-load">Usar a carga e as reps da última série concluída no próximo treino deste dia e academia</label>`:''}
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
        const last=session.exercises.find(a=>a.id===x.id)?.sets.at(-1)
        if(last)Object.assign(x,last)
      }
    }
    d.sessions.push(session)
    if(p.date===s.today) d.selected={date:s.today,gymId:p.gymId}
    d.active=null
  })
  s.exercise=session.exercises[0].id
  closeModal()
  toast('Treino salvo · '+format(volume(session))+' kg de volume')
}

export function sessionInfo(id){
  const p=s.data.sessions.find(x=>x.id===id)
  if(!p)return
  modal(esc(p.name),`<p>${esc(gymName(p.gymId))} · ${dateLabel(p.date)} · ${p.duration<60?p.duration+' s':Math.round(p.duration/60)+' min'}</p>
  <div class="summary">${count(p.exercises.length,'exercício')} · ${count(p.exercises.flatMap(x=>x.sets).length,'série')} · ${format(volume(p))} kg de volume</div>
  ${p.exercises.map(x=>`<div class="list-item">${thumb(x.id)}<div class="identity"><b>${esc(exercise(x.id).name)}</b>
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
