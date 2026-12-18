import {state as s,esc,icon,button,selector,option,nothing,format,count,dateLabel,api,$,exercise,alertError} from './core.js'
import {avatar,athleteIcon} from './account.js'
import {sampleRanking} from './sample.js'
import {weekDates} from './stats.js'

let groups=[],weekly=[],filter='',observer,expanded=new Set(),generation=0
const mode=unilateral=>unilateral?'Unilateral':'Bilateral'
const label=g=>exercise(g.exercise).name+' · '+mode(g.unilateral)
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
  <p class="rank-explainer">${strength?'Só aparecem exercícios em comum com outro atleta na mesma modalidade. A carga unilateral vale por lado e a bilateral vale pelo total.':'Cada dia com um ou mais treinos concluídos vale um ponto, de segunda a domingo.'}</p>
  ${s.user?'':`<p class="demo-rank">Dados de demonstração. ${button('login','Entrar','','text')} para ver o ranking real.</p>`}
  <section id="standings"><p>Carregando ranking…</p></section>
  ${strength?'<p class="note">As marcas consideram a maior carga declarada em uma série concluída. Os pesos das máquinas podem variar entre academias.</p>':''}`
}
function table(list,id,group){
  const more=list.length>4,open=expanded.has(id)
  let position=0,prev=null
  const rows=list.map((r,i)=>{
    const n=group?r.kg:r.days
    if(n!==prev)position=i+1
    prev=n
    const own=r.id===(s.user?.id??0)
    if(!open&&more&&i>=3&&!own)return ''
    return `<div class="rank-row ${own?'own':''}">
      <span class="place p${n==null?0:position}">${n==null?'—':(position<4?icon('trophy',16):'')+position+'º'}</span>
      <div class="athlete"><span class="photo-slot" ${own?'':`data-athlete="${esc(r.id)}"`}>${own?avatar():athleteIcon(r.name)}</span>
      <b>${esc(r.name)}${own?'<small>Você</small>':''}</b></div>
      ${n==null?'<small>Sem marca</small>':`<strong>${group?format(r.kg)+' kg':count(r.days,'dia')}</strong>`}</div>`
  })
  return `<section class="card ranking">
    ${group?`<div class="rank-title"><span class="tile">${icon('dumbbell',18)}</span><div class="identity"><h3>${esc(exercise(group.exercise).name)}</h3>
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
  el.innerHTML=strength?groups.map((g,i)=>value===''||String(i)===value?table(g.athletes,String(i),g):'').join(''):
    weekly.length?table(weekly,'weekly'):''
  if(!el.children.length)el.innerHTML=`<div class="card empty-rank">${nothing('trophy',strength?'Ainda não há exercícios em comum':'A semana está começando',strength?'Quando outro atleta incluir o mesmo exercício na ficha semanal, o ranking aparecerá para vocês dois.':'Conclua um treino para aparecer na classificação.')}</div>`
  observePhotos()
}
export async function loadRanking(){
  const el=$('#standings'),stamp=generation
  if(!el)return
  try{
    const strength=s.rankType==='weight'
    const result=s.user?await api(strength?'shared-rankings':'weekly?date='+s.today):sampleRanking(s.data,s.today)
    if(stamp!==generation||!el.isConnected)return
    if(strength) {
      groups=result.groups.filter(g=>g.athletes.length>1).sort((a,b)=>label(a).localeCompare(label(b),'pt-BR'))
      if(groups.length>1)$('#rankFilter').innerHTML=selector('rankExercise','Exercício e modalidade',
        option('','Todos os exercícios ('+groups.length+')','')+groups.map((g,i)=>option(i,label(g))).join(''),'list-filter')
    }else weekly=result.weekly
    showRanks()
  }catch(e){
    if(!el.isConnected)return
    el.innerHTML=nothing('trophy','Não foi possível consultar o ranking','',button('retryRanking','Tentar de novo'))
    alertError(e)
  }
}
