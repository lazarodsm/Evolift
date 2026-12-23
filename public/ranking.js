import {state as s,esc,icon,button,selector,option,nothing,format,count,dateLabel,api,$,exercise,alertError} from './core.js'
import {avatar,athleteIcon} from './account.js'
import {weekDates} from './stats.js'

let groups=[],weekly=[],filter='',observer,expanded=new Set(),generation=0
const mode=unilateral=>unilateral?'Unilateral':'Bilateral'
const muscles=()=>[...new Set(s.catalog.map(x=>x.muscle))].sort((a,b)=>a.localeCompare(b,'pt-BR'))
function groupRecords(records){
  const boards=new Map()
  for(const r of records){
    const key=r.muscle+'-'+Number(r.unilateral)
    if(!boards.has(key))boards.set(key,{muscle:r.muscle,unilateral:r.unilateral,athletes:[]})
    boards.get(key).athletes.push(r)
  }
  return [...boards.values()].sort((a,b)=>a.muscle.localeCompare(b.muscle,'pt-BR')||a.unilateral-b.unilateral)
}
const photoCache=new Map()

export function stopRanking(){
  generation++
  groups=[]
  weekly=[]
  expanded.clear()
  filter=''
  photoCache.clear()
  observer?.disconnect()
}
export function rankingPage(){
  const strength=s.rankType==='weight',dates=weekDates(s.today)
  return `<div class="rank-tools">
    <div class="segmented">${button('rankType','Maior carga','dumbbell',strength?'current':'','weight')+button('rankType','Constância semanal','flame',!strength?'current':'','weekly')}</div>
    ${strength?'<div id="rankFilter"></div>':`<span class="rank-period">${icon('calendar-days',17)} ${dateLabel(dates[0],false)} a ${dateLabel(dates[6])}</span>`}
  </div>
  <p class="rank-explainer">${strength?'Vale a maior carga de cada atleta em qualquer exercício do grupo. Contam as séries concluídas em todas as academias, desde o primeiro treino.':'Cada dia com um ou mais treinos concluídos vale um ponto, de segunda a domingo.'}</p>
  <section id="standings" aria-live="polite"><p>Carregando ranking…</p></section>
  ${strength?'<p class="note">As cargas são informadas pelos atletas. O esforço pode variar entre exercícios e máquinas.</p>':''}`
}
function table(list,id,group){
  const more=list.length>4,open=expanded.has(id)
  let position=0,prev=null
  const rows=list.map((r,i)=>{
    const n=group?r.kg:r.days
    if(n!==prev)position=i+1
    prev=n
    const own=r.id===s.user.id
    if(!open&&more&&i>=3&&!own)return ''
    return `<div class="rank-row ${own?'own':''}">
      <span class="place p${position}">${(position<4?icon('trophy',16):'')+position+'º'}</span>
      <div class="athlete"><span class="photo-slot" ${own?'':`data-athlete="${esc(r.id)}"`}>${own?avatar():athleteIcon(r.name)}</span>
      <div class="identity"><b><span>${esc(r.name)}</span>${own?'<small>Você</small>':''}</b>
      ${group?'<small class="record-exercise">'+esc(exercise(r.exercise).name)+'</small>':''}</div></div>
      <strong>${group?format(r.kg)+' kg':count(r.days,'dia')}</strong></div>`
  })
  return `<section class="card ranking">
    ${group?`<div class="rank-title"><span class="tile">${icon('dumbbell',18)}</span><div class="identity"><h3>${esc(group.muscle)}</h3>
       <small>${mode(group.unilateral)} · ${group.unilateral?'kg por lado':'carga total'} · ${count(list.length,'atleta')}</small></div></div>`:
      '<div class="rank-title"><span class="tile">'+icon('flame',20)+'</span><h3>Frequência da semana</h3></div>'}
    ${rows.join('')}
    ${more?button('expandRank',open?'Mostrar menos':'Ver todos os '+list.length+' atletas',open?'chevron-up':'chevron-down','text full',id):''}
  </section>`
}
function putPhoto(node,photo){
  if(!photo)return
  const img=new Image()
  img.className='avatar'
  img.alt=''
  img.src=photo
  node.replaceChildren(img)
}
function observePhotos(){
  observer?.disconnect()
  if(!s.user)return
  const pending=new Set(),stamp=generation
  const slots=[...document.querySelectorAll('#standings [data-athlete]')]
  let busy=false
  async function flush(){
    if(busy)return
    busy=true
    try{
      while(pending.size&&stamp===generation){
        const ids=[...pending].slice(0,20)
        ids.forEach(id=>pending.delete(id))
        const {photos}=await api('rank-photos?ids='+encodeURIComponent(ids.join(',')))
        if(stamp!==generation)return
        for(const id of ids)photoCache.set(id,photos[id]||null)
        slots.forEach(node=>{
          if(ids.includes(node.dataset.athlete))putPhoto(node,photoCache.get(node.dataset.athlete))
        })
      }
    }catch(e){
      if(e.status===401)alertError(e)
    }finally{busy=false}
  }
  observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!isIntersecting)continue
      observer?.unobserve(target)
      const id=target.dataset.athlete
      if(photoCache.has(id))putPhoto(target,photoCache.get(id))
      else pending.add(id)
    }
    flush()
  },{rootMargin:'180px'})
  slots.forEach(node=>observer.observe(node))
}
export function showRanks(value=filter,id){
  const el=$('#standings')
  if(!el)return
  if(id) {
    const wasOpen=expanded.has(id)
    if(wasOpen)expanded.delete(id)
    else expanded.add(id)
  }
  filter=value
  const strength=s.rankType==='weight'
  el.className=strength?'grouped-ranks':''
  el.innerHTML=strength?groups.map((g,i)=>value===''||g.muscle===value?table(g.athletes,String(i),g):'').join(''):
    weekly.length?table(weekly,'weekly'):''
  if(!el.children.length)el.innerHTML=`<div class="card empty-rank">${nothing('trophy',strength?'Ainda não há marcas'+(value?' de '+esc(value):''):'A semana está começando',strength?'O ranking aparece assim que alguém finaliza um treino com uma série deste grupo.':'Conclua um treino para aparecer na classificação.')}</div>`
  observePhotos()
}
export async function loadRanking(){
  const el=$('#standings'),stamp=generation
  if(!el)return
  try{
    const strength=s.rankType==='weight'
    const result=await api(strength?'muscle-rankings':'weekly?date='+s.today)
    if(stamp!==generation||!el.isConnected)return
    if(strength) {
      groups=groupRecords(result.records)
      $('#rankFilter').innerHTML=selector('rankExercise','Grupo muscular',
        option('','Todos os grupos musculares',filter)+muscles().map(m=>option(m,m,filter)).join(''),'list-filter')
    }else weekly=result.weekly
    showRanks()
  }catch(e){
    if(!el.isConnected)return
    el.innerHTML=nothing('trophy','Não foi possível consultar o ranking','',button('retryRanking','Tentar de novo'))
    alertError(e)
  }
}
