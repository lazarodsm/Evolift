import {dateKey} from './stats.js'
import {sampleData} from './sample.js'
import {localMode} from './config.js'
import {cloudApi} from './cloud.js'

export const state = {
  user:null, revision:0, data:null, today:dateKey(), catalog:[], index:new Map(), page:'inicio',
  exercise:null, period:30, photo:null, rankType:'weight', day:new Date().getDay(),
  filter:'', muscle:'', draft:null, historyGym:'', historyLimit:15
}
const sampleKey = 'liftly-sample-v1'
export const isDemo=()=>!state.user
export const gym=()=>state.data.gyms.find(g=>g.id===state.data.selected?.gymId && state.data.selected.date===state.today)
export const gymName=id=>state.data.gyms.find(g=>g.id===id)?.name||'Academia removida'
export const exercise=id=>state.index.get(id)||{id,name:id,muscle:'',equipment:''}
export const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')
export const weekdays=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado']
export const week=[1,2,3,4,5,6,0]
export const todayDay=()=>new Date(state.today).getUTCDay()
export const count=(n,s,p=s+'s')=>n+' '+(n===1?s:p)
export const format=(n,digits=2)=>n.toLocaleString('pt-BR',{maximumFractionDigits:digits})
export const dateLabel=(iso,year=true)=>iso.split('-').slice(year?0:1).reverse().join('/')
export const shortDate=iso=>new Date(iso+'T12:00:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}).replace(' de ',' ').replace('.','')
export const cap=s=>s.slice(0,1).toUpperCase()+s.slice(1)
export const longDate=iso=>cap(new Date(iso+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',month:'long',day:'numeric',year:'numeric'}))
export const normalized=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
export const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
export const $=s=>document.querySelector(s)
export const icon=(name,size=20)=>`<svg aria-hidden="true" class="ic i-${name}" width="${size}" height="${size}" viewBox="0 0 24 24"><use href="/assets/icons.svg#${name}"></use></svg>`
export const button=(action,label,ico='',style='primary',id='',extra='')=>`<button type="button" class="btn ${style}" data-action="${action}" data-id="${esc(id)}" ${extra}>${ico?icon(ico,17):''}${label}</button>`
export const ib=(action,label,ico,id='',style='')=>`<button type="button" data-action="${action}" data-id="${esc(id)}" class="square ${style}" aria-label="${esc(label)}" title="${esc(label)}">${icon(ico,18)}</button>`
export const option=(value,label,current)=>`<option value="${esc(value)}" ${value===current?'selected':''}>${esc(label)}</option>`
export const selector=(id,label,options,ico='',cls='')=>`<div class="select ${cls}">${ico?icon(ico,17):''}<select id="${id}" aria-label="${esc(label)}">${options}</select>${icon('chevron-down',15)}</div>`
export const thumb=(id,cls='')=>`<button type="button" data-action="gif" data-id="${id}" class="thumb ${cls}" aria-label="Ver execução de ${esc(exercise(id).name)}"><img loading="lazy" src="${exercise(id).gif}" alt=""></button>`
export const nothing=(ico,title,text='',actions='')=>`<div class="nothing"><span class="tile">${icon(ico,24)}</span><h3>${title}</h3><p>${text}</p>${actions}</div>`
export const credits=`<a href="/exercises/creditos.html" class="link credits" target="_blank" rel="noopener">Créditos das animações ${icon('arrow-up-right',14)}</a>`
export const submit=label=>`<button class="btn primary" type="submit">${label}</button>`
export const footer=items=>`<div class="form-foot">${items}</div>`
export const nameInput=(label,value,placeholder)=>`<label>${label}<input type="text" name="name" value="${esc(value)}" maxlength="80" placeholder="${esc(placeholder)}" required pattern="[^&lt;&gt;]*" autocomplete="off"></label>`
export const mobile=()=>matchMedia('(max-width: 760px)').matches

export async function api(path,body,method=body?'POST':'GET') {
  if(!localMode) return cloudApi(path,body,method)
  const r=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined})
  const value=await r.json()
  if(!r.ok) {
    const e=new Error(value.error||'Falha ao salvar os dados.')
    e.status=r.status
    throw e
  }
  return value
}
export function setAccount({user,data,revision}) {
  state.user=user
  state.revision=revision
  if(!user) {
    try { data=JSON.parse(localStorage.getItem(sampleKey)) } catch {}
    if(!data) data=sampleData()
  }
  state.data=data
  state.day=todayDay()
  state.exercise=null
  state.photo=null
  state.rankType='weight'
  state.draft=null
  state.historyGym=''
  state.historyLimit=15
  state.period=30
}

// Serialize both edits and autosaves. Use a fresh copy so a failed request
// cannot replace the last committed data in the rest of the interface.
let queue=Promise.resolve()
export function save(edit) {
  const owner=state.user
  const task=queue.then(async ()=>{
    if(owner!==state.user) throw new Error('A conta mudou. Entre novamente.')
    const data=structuredClone(state.data)
    edit(data)
    if(state.user) {
      const r=await api('data',{userId:state.user.id,revision:state.revision,data},'PUT')
      if(owner!==state.user)throw new Error('A conta mudou. Entre novamente.')
      state.revision=r.revision
    } else localStorage.setItem(sampleKey,JSON.stringify(data))
    state.data=data
  })
  queue=task.catch(()=>{})
  return task
}
export const flushed=()=>queue
export function resetDemo() {localStorage.removeItem(sampleKey);setAccount({user:null})}
export function alertError(e) {
  console.error(e)
  if(state.user && e.status===401) {
    window.dispatchEvent(new Event('session-expired'))
    return
  }
  if(state.user && e.status===409) {
    modal('Sincronizar conta',`<p>${esc(e.message)} A última alteração não foi salva.</p>${footer(button('reload','Recarregar','refresh-ccw'))}`)
    return
  }
  let message=e.message
  if (e instanceof TypeError) message='Falha na conexão com o servidor. Tente novamente.'
  const inline=$('#modal[open] .error')
  if (inline) inline.textContent=message
  else toast(message,true)
}
let notice
export function toast(message,error=false) {
  const el=$('#toast')
  el.innerHTML=icon(error?'circle-alert':'circle-check',18)+esc(message)
  el.className=error?'show error-toast':'show'
  clearTimeout(notice)
  notice=setTimeout(()=>el.className='',error?5300:3000)
}
export function modal(title,body,cls='',back='') {
  const d=$('#modal')
  d.className=cls
  d.innerHTML=`<div class="modal-head">${back?ib(back,'Voltar','arrow-left'):''}<h2 id="modal-title">${title}</h2>${ib('close','Fechar','x')}</div><div class="modal-content">${body}<div class="error" role="alert"></div></div>`
  if(!d.open) d.showModal()
  d.scrollTop=0
}
export const closeModal=()=>$('#modal').close()
export function confirmDialog(title,body,action,label,id='',danger=false) {
  modal(title,`<p>${body}</p>${footer(button('close','Cancelar','','outline')+button(action,label,'',danger?'danger':'primary',id))}`)
}
