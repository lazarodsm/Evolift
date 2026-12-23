import {state as s,$,gym,exercise,icon,esc,button,ib,selector,option,submit,footer,thumb,credits,nothing,
  nameInput,weekdays,week,normalized,count,todayDay,format,modal,closeModal,confirmDialog,uid,save,toast} from './core.js'

import {searchExercises,displayId} from './search.js'
const gymById=id=>s.data.gyms.find(g=>g.id===id)
const duplicateOptions=()=>option('','Começar sem treinos','')+s.data.gyms.map(g=>option(g.id,g.name)).join('')
const selectGymRow=g=>`<button type="button" class="list-item ${g.id===gym()?.id?'chosen':''}" data-action="selectGym" data-id="${g.id}">
  <span class="tile">${icon('building-2')}</span><span class="identity"><b>${esc(g.name)}</b>
  <small>${esc(g.plans[todayDay()]?.name||'Sem treino para hoje')}</small></span>
  ${icon(g.id===gym()?.id?'circle-check':'chevron-right',20)}</button>`

export function gymPicker(){
  if(!s.data.gyms.length) return gymForm()
  modal('Onde vai treinar hoje?',`
    <p>Escolha a academia para carregar os exercícios e as cargas de hoje.</p>
    <div class="gym-list">${s.data.gyms.map(selectGymRow).join('')}</div>
    ${button('newGym','Adicionar academia','plus','soft full')}`)
}

export function gymForm(id) {
  const g = gymById(id)
  modal(g?'Editar academia':'Adicionar academia',`
    <form class="form" id="gymForm" data-id="${g?.id||''}">
      ${nameInput('Nome da academia',g?.name,'Ex. Smart Fit Centro')}
      ${g||!s.data.gyms.length?'':`<label>Copiar treinos de<select name="copy">${duplicateOptions()}</select></label>`}
      <p>${g?'O histórico fica vinculado a esta academia.':'Cada academia tem seu próprio plano semanal, com exercícios e cargas independentes.'}</p>
      ${footer(button('close','Cancelar','','outline')+submit(g?'Salvar':'Adicionar academia'))}
    </form>`)
}
export async function saveGym(form) {
  const f=new FormData(form),name=f.get('name').trim(),id=form.dataset.id
  if(!name) throw new Error('Informe o nome da academia.')
  if(s.data.gyms.some(g=>g.id!==id&&normalized(g.name)===normalized(name))) throw new Error('Esta academia já está cadastrada.')
  await save(d=>{
    if(id) d.gyms.find(g=>g.id===id).name=name
    else {
      const gymId=uid()
      d.gyms.push({id:gymId,name,plans:structuredClone(gymById(f.get('copy'))?.plans||{})})
      d.selected={date:s.today,gymId}
    }
  })
  if(!id){s.day=todayDay(); s.exercise=null; s.draft=null}
  closeModal()
  toast(id?'Academia atualizada':'Academia adicionada')
}
export async function selectGym(id) {
  await save(d=>d.selected={date:s.today,gymId:id})
  s.exercise=null
  s.day=todayDay()
  s.draft=null
  closeModal()
}
export function gymsPage() {
  return `<div class="section-heading"><h2>Minhas academias</h2>${button('newGym','Adicionar academia','plus')}</div>
  <div class="gym-grid">${s.data.gyms.map(g=>`<article class="card gym-card">
    <div class="between"><span class="tile">${icon('building-2',24)}</span>
    <div class="row">${ib('renameGym','Editar academia','pencil',g.id)}${ib('removeGym','Remover academia','trash-2',g.id)}</div></div>
    <h2>${esc(g.name)}</h2><p>${count(Object.keys(g.plans).length,'treino')} na semana</p>
    <div class="stack"><small>HOJE</small><strong>${esc(g.plans[todayDay()]?.name||'Sem treino programado')}</strong></div>
    <div class="row">${g.id===gym()?.id?`<span class="tag">${icon('circle-check',16)} Selecionada</span>`:button('selectGym','Treinar aqui','map-pin','soft',g.id)}
    ${button('planGym','Ver treinos','calendar-days','outline',g.id)}</div></article>`).join('')}</div>
  ${s.data.gyms.length?'':nothing('building-2','Cadastre sua primeira academia','Depois, defina o treino de cada dia da semana.')}`
}
export async function removeGym(id) {
  if(s.data.active?.gymId===id) throw new Error('Antes de remover a academia, finalize ou descarte o treino em andamento.')
  await save(d=>{
    d.gyms=d.gyms.filter(g=>g.id!==id)
    if(d.selected?.gymId===id)d.selected=null
  })
  s.historyGym=''
  s.draft=null
  closeModal()
  toast('Academia removida. O histórico foi mantido.')
}

const planRow=(x,i)=>`<div class="plan-row">
  ${thumb(displayId(s.catalog,x))}
  <div class="identity"><b>${esc(exercise(x.id).name)}</b>
  <small>${exercise(x.id).muscle} · ${x.unilateral?'Unilateral':'Bilateral'}</small></div>
  <span>${count(x.sets,'série')} × ${x.reps} reps${x.unilateral?' por lado':''}</span><strong>${format(x.kg)} kg</strong>
  ${ib('gif','Ver movimento','circle-play',displayId(s.catalog,x))}</div>`
export function previewPlan(){
  const p=gym()?.plans[todayDay()]
  if(!p) return
  modal(esc(p.name),`<p>${esc(gym().name)} · ${weekdays[todayDay()]} · Séries de trabalho</p>
    <div class="plan-view">${p.exercises.map(planRow).join('')}</div>
    ${footer(button('editToday','Editar','pencil','outline')+button('start','Iniciar treino','play'))}`,'wide')
}

function selectDayBar(g){
  return `<div class="day-tabs">${week.map(i=>`<button type="button" data-action="planDay" data-id="${i}" aria-pressed="${s.day===i}" class="${s.day===i?'current':''}">
    <b>${weekdays[i].split('-')[0]}</b><span>${esc(g.plans[i]?.name||'Livre')}</span>
    ${i===todayDay()?'<em>Hoje</em>':''}</button>`).join('')}</div>`
}
export const field=(fieldName,value,label)=>{
  const kg=fieldName==='kg', max=kg?2000:fieldName==='sets'?30:999
  return `<label>${label}<input name="${fieldName}" required type="number" inputmode="${kg?'decimal':'numeric'}" min="${kg?0:1}" max="${max}" step="${kg?'0.01':'1'}" value="${esc(value)}"></label>`
}
export function beginDraft(){
  s.draft=structuredClone(gym().plans[s.day]||{name:'',exercises:[]})
}
export function stepCount(el,delta){
  const input=el.closest('.series-stepper').querySelector('input')
  input.value=Math.max(1,Math.min(30,(input.valueAsNumber||0)+delta))
}
export function draftRow(x,i){
  return `<div class="edit-row" data-exercise="${x.id}">
    ${thumb(displayId(s.catalog,x))}
    <div class="identity"><b>${esc(exercise(x.id).name)}</b><small>${exercise(x.id).equipment}</small></div>
    <div class="fields">
      <div class="plan-quantity">
        <label for="series-${i}">Séries de trabalho</label>
        <div class="series-stepper">
          ${ib('planMinus','Diminuir séries de trabalho','minus',i)}
          <input id="series-${i}" type="number" inputmode="numeric" name="sets" min="1" max="30" step="1" required value="${esc(x.sets)}">
          ${ib('planPlus','Aumentar séries de trabalho','plus',i)}
        </div>
      </div>${field('reps',x.reps,'Reps')}${field('kg',x.kg,'Carga (kg)')}
      <label class="toggle"><input name="unilateral" type="checkbox" ${x.unilateral?'checked':''}><span></span>Unilateral</label>
    </div>
    <div class="row">${i?ib('moveUp','Mover para cima','arrow-up',i):''}${ib('removeExercise','Remover exercício','trash-2',i)}</div></div>`
}
export function updatePreview(input){
  const row=input.closest('.edit-row')
  const id=displayId(s.catalog,{id:row.dataset.exercise,unilateral:input.checked})
  row.querySelector('.thumb').outerHTML=thumb(id)
}
export function readDraft(){
  const form=$('#planForm')
  if(!s.draft||!form) return
  s.draft.name=form.elements.name.value
  s.draft.exercises=[...form.querySelectorAll('.edit-row')].map(row=>{
    const value=f=>row.querySelector('[name="'+f+'"]')
    return {id:row.dataset.exercise,sets:value('sets').value,reps:value('reps').value,kg:value('kg').value,unilateral:value('unilateral').checked}
  })
}
export function planPage(){
  const g=gym()
  if(!g) return `<div class="card">${nothing('building-2','Onde vai treinar?','Selecione a academia para montar a semana.',button('gyms',s.data.gyms.length?'Escolher academia':'Adicionar academia','plus'))}</div>`
  const plan=g.plans[s.day]
  const dup=s.data.gyms.some(gym=>Object.keys(gym.plans).some(d=>gym.id!==g.id||+d!==s.day))?
    button('copyPlan','Copiar treino','copy','outline'):''
  const top=selectDayBar(g)
  if(s.draft) return top+`<form id="planForm" class="card plan-card">
    <div class="between"><h2>${weekdays[s.day]}</h2>${button('cancelEdit','Cancelar','','outline')}</div>
    <div class="plan-name">${nameInput('Nome do treino',s.draft.name,'Ex. Peito e tríceps')}</div>
    <p>Inclua apenas as séries de trabalho. Para o aquecimento, use o cronômetro durante o treino. Nos unilaterais, informe a carga e as repetições por lado.</p>
    ${s.draft.exercises.map(draftRow).join('')}
    ${footer(button('addExercise','Adicionar exercício','plus','soft')+submit('Salvar treino'))}
    </form>`
  if(!plan) return top+`<div class="card plan-card">${nothing('calendar-plus','Monte o treino de '+weekdays[s.day].toLowerCase(),
    'Escolha os exercícios e defina as séries de trabalho, as repetições e as cargas.',`<div class="row">${dup}${button('addExercise','Adicionar exercício','plus')}</div>`)}</div>`
  return top+`<div class="card plan-card"><div class="between wrap"><div><h2>${esc(plan.name)}</h2>
    <p>${weekdays[s.day]} · ${count(plan.exercises.length,'exercício')}</p></div>
    <div class="row">${button('editPlan','Editar treino','pencil','outline')}${s.day===todayDay()?button('start',s.data.active?'Continuar treino':'Iniciar treino','play'):''}</div></div>
    <div class="plan-view">${plan.exercises.map(planRow).join('')}</div>
    ${footer(ib('removePlan','Excluir treino','trash-2')+dup+button('addExercise','Adicionar exercício','plus','soft'))}
  </div>`
}
export async function savePlan() {
  readDraft()
  const name=s.draft.name.trim()
  if(!name) throw new Error('Dê um nome ao treino.')
  if(!s.draft.exercises.length) throw new Error('Adicione pelo menos um exercício.')
  const exercises=s.draft.exercises.map(x=>({...x,sets:+x.sets,reps:+x.reps,kg:+x.kg}))
  const id=gym().id, day=s.day
  await save(d=>d.gyms.find(g=>g.id===id).plans[day]={name,exercises})
  s.draft=null
  toast('Treino salvo para '+weekdays[day].toLowerCase())
}
export function copyDialog(){
  const options=s.data.gyms.flatMap(g=>week.filter(i=>g.plans[i]&&(i!==s.day||g.id!==gym().id))
    .map(i=>option(g.id+'|'+i,g.name+' · '+weekdays[i]+' · '+g.plans[i].name)))
  modal('Copiar treino',`<form id="copyForm" class="form">
    <label>Treino de origem<select name="copy">${options.join('')}</select></label>
    <p>Confira as cargas da cópia antes de salvar em ${esc(gym().name)} para ${weekdays[s.day].toLowerCase()}.</p>
    ${footer(submit('Revisar cópia'))}</form>`)
}
export function copyPlan(value){
  const [id,d]=value.split('|')
  s.draft=structuredClone(gymById(id).plans[d])
  closeModal()
}

let picked
const displayOptions=()=>[...new Set(s.catalog.map(x=>x.muscle))].map(x=>option(x,x,s.muscle)).join('')
export function filters(){
  return `<div class="library-tools"><label class="search">${icon('search',18)}<input id="search" type="search" aria-label="Buscar exercício" placeholder="Buscar exercício ou equipamento" value="${esc(s.filter)}"></label>
    ${selector('muscle','Grupo muscular',option('','Todos os grupos',s.muscle)+displayOptions(),'list-filter')}</div>`
}
export function libraryResults(selecting=false) {
  const results=searchExercises(s.catalog,s.filter,s.muscle)
  if(!results.length) return nothing('search','Nenhum exercício encontrado','Experimente outro termo ou grupo muscular.')
  return `<div class="result-count">${count(results.length,'exercício')}</div>`+
    (selecting?results.map(x=>`<button type="button" class="list-item" data-action="toggleExercise" data-id="${x.id}" aria-pressed="${picked.has(x.id)}">
      <img class="thumb" loading="lazy" src="${x.gif}" alt=""><span class="identity"><b>${esc(x.name)}</b><small>${x.muscle} · ${x.equipment}</small></span><span class="tick">${icon('check',16)}</span></button>`).join(''):
    `<div class="library-grid">${results.map(x=>`<article class="card exercise-card">
      ${thumb(x.id)}<span>${x.muscle} · ${x.equipment}</span><h3>${esc(x.name)}</h3>
      ${button('addFromLibrary','Adicionar ao treino','plus','soft',x.id)}</article>`).join('')}</div>`)
}
export function libraryPage() {
  return `${filters()}<div id="results">${libraryResults()}</div>${credits}`
}
export function picker(){
  readDraft()
  if(!s.draft) beginDraft()
  picked=new Set(s.draft.exercises.map(x=>displayId(s.catalog,x)))
  s.filter=s.muscle=''
  modal('Selecionar exercícios',`${filters()}<div id="results">${libraryResults(true)}</div>
    <div class="picker-footer">${credits}${button('applyExercises','Confirmar ('+picked.size+')','check')}</div>`,'picker')
}
export function togglePick(el){
  const id=el.dataset.id
  if(picked.has(id)) picked.delete(id)
  else {
    const other=[...picked].find(key=>baseId(key)===baseId(id))
    if(other){
      picked.delete(other)
      $('#modal [data-action=toggleExercise][data-id="'+other+'"]')?.setAttribute('aria-pressed','false')
    }
    picked.add(id)
  }
  el.setAttribute('aria-pressed',picked.has(id))
  $('#modal [data-action=applyExercises]').lastChild.textContent='Confirmar ('+picked.size+')'
}
const baseId=id=>exercise(id).variantOf||id
const newExercise=id=>({id:baseId(id),kg:0,reps:10,sets:3,unilateral:exercise(id).unilateral})
function configured(id){
  const existing=s.draft.exercises.find(x=>x.id===baseId(id))
  if(!existing)return newExercise(id)
  if(displayId(s.catalog,existing)===id)return existing
  return {...existing,unilateral:exercise(id).unilateral}
}
export function applyExercises(){
  if(picked.size>60) throw new Error('Selecione até 60 exercícios por treino.')
  s.draft.exercises=[...picked].map(configured)
  closeModal()
}
export function addFromLibrary(id){
  if(!gym())return gymPicker()
  modal('Adicionar ao treino',`<form class="form" id="addForm" data-id="${id}"><div class="list-item">${thumb(id)}<div class="identity"><b>${esc(exercise(id).name)}</b><small>${esc(gym().name)}</small></div></div>
    <label>Dia da semana<select name="day">${week.map(d=>option(d,weekdays[d]+' · '+(gym().plans[d]?.name||'Novo treino'),todayDay())).join('')}</select></label>
    ${footer(submit('Configurar exercício'))}</form>`)
}
export function insertExercise(id,day){
  s.day=day
  beginDraft()
  const index=s.draft.exercises.findIndex(x=>x.id===baseId(id))
  if(index<0) s.draft.exercises.push(newExercise(id))
  else if(displayId(s.catalog,s.draft.exercises[index])!==id) s.draft.exercises[index]=configured(id)
  else toast('Este exercício já faz parte do treino.')
  closeModal()
}
