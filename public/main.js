import {state as s, $, icon, ib, button, esc, gym, credits, exercise, todayDay, longDate, uid, toast, alertError,
  api, setAccount, resetDemo, closeModal, confirmDialog, modal, save, flushed, mobile} from './core.js'
import {dateKey} from './stats.js'
import {dashboard, historyPage, progress, sessionRows} from './dashboard.js'
import {logo, avatar, profile, auth, loadPhoto, savePhoto} from './account.js'
import {openCrop,croppedPhoto} from './crop.js'
import {rankingPage,loadRanking,showRanks,stopRanking} from './ranking.js'
import * as plans from './plans.js'
import * as runner from './training.js'

const routes={
  inicio:['Início','house',dashboard],
  treinos:['Meus treinos','dumbbell',plans.planPage,'Organize sua semana por academia.'],
  exercicios:['Exercícios','book-open',plans.libraryPage,'Explore os movimentos e adicione exercícios ao treino.'],
  academias:['Academias','building-2',plans.gymsPage,'Gerencie os locais onde você treina.'],
  ranking:['Ranking','trophy',rankingPage,'Veja sua posição entre os atletas do TREIMOC.'],
  historico:['Histórico','history',historyPage,'Consulte os treinos concluídos e as pesagens.'],
  treino:['Treino em andamento','timer',runner.activePage,'Marque somente as séries de trabalho.']
}
function accountButtons() {
  return s.user?`<button class="profile-row" data-action="profile">${avatar()}<span class="identity"><b>${esc(s.user.name)}</b><small>Minha conta</small></span>${icon('chevrons-up-down',16)}</button>`:
    `<div class="visitor">
      <button data-action="profile"><span></span> Modo demonstração</button>
      ${button('login','Entrar','log-in','primary full')}
      ${button('register','Criar conta','','text full')}
    </div>`
}
function navigation(){
  return `<aside>${logo}<div class="menu-label">MENU</div>
    <nav aria-label="Principal">${Object.entries(routes).filter(([k])=>k!=='treino').map(([k,[label,ico]])=>
     `<a href="#${k}" class="${s.page===k?'selected':''}" ${s.page===k?'aria-current="page"':''}>${icon(ico,21)}<span>${label}</span></a>`).join('')}</nav>
    <div class="aside-footer">${accountButtons()}</div></aside>`
}
function themeButton(){
  const dark=document.documentElement.dataset.theme==='dark'
  return `<button class="theme-switch" type="button" data-action="theme" aria-label="Modo escuro" aria-pressed="${dark}" title="Ativar modo ${dark?'claro':'escuro'}">
    ${icon('moon',19)}
    <svg class="ic i-sun" width="20" height="20" aria-hidden="true" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>
    </svg></button>`
}
function header(){
  const home=s.page==='inicio',route=routes[s.page]
  const title=home?`Olá, ${esc(s.user?.name.split(' ')[0]||'Lucas')}! <span class="wave">👋</span>`:route[0]
  return `<div class="mobile-top">${logo}<div class="row">${s.user?'':button('login','Entrar','','text')+button('register','Criar conta','','soft')}${themeButton()}
    <button class="user-button" data-action="profile" aria-label="Minha conta">${avatar()}</button></div></div>
  <header><div class="title"><h1>${title}</h1><p>${home?longDate(s.today):route[3]}</p></div>
    <div class="tools">
    ${s.page==='treino'?'':`<button class="gym-select" data-action="gyms" aria-label="Selecionar academia">
      ${icon('map-pin',18)}<b>${esc(gym()?.name||'Escolher academia')}</b>${icon('chevron-down',16)}</button>`}
    ${themeButton()}<button class="user-button" data-action="profile" aria-label="Minha conta">${avatar()}${icon('chevron-down',16)}</button>
    </div></header>`
}
function render(){
  stopRanking()
  const route=routes[s.page]
  document.title=route[0]+' • TREIMOC'
  $('#app').innerHTML=navigation()+`<main><div class="content">${header()}
    ${s.data.active&&!['treino','inicio'].includes(s.page)?`<a class="continue" href="#treino">${icon('timer')} Continuar treino · ${esc(s.data.active.name)} ${icon('arrow-right',18)}</a>`:''}
    <div id="page">${route[2]()}</div></div></main>`
  if(s.page==='ranking')loadRanking()
  if(s.page==='treino'){runner.initRest();runner.updateClock();runner.updateCounter()}
}
function go(page,replace=false){
  if(!Object.hasOwn(routes,page))page='inicio'
  closeModal()
  if(page!=='treinos')s.draft=null
  if(s.page!==page&&page==='exercicios') s.filter=s.muscle=''
  s.page=page
  if(location.hash!=='#'+page)history[replace?'replaceState':'pushState'](null,'','#'+page)
  render()
  window.scrollTo(0,0)
}
function promptGym(){
  if(!gym()&&!s.data.active&&s.user)plans.gymPicker()
}
const refreshPlan=()=>$('#page').innerHTML=plans.planPage()
function gif(id){
  const x=exercise(id), d=document.createElement('dialog')
  d.setAttribute('aria-label',x.name)
  d.className='gif-modal'
  d.innerHTML=`<div class="modal-head"><h2>${esc(x.name)}</h2>${ib('closeGif','Fechar','x')}</div>
    <div class="modal-content"><img src="${x.gif}" alt="Execução de ${esc(x.name)}">
      <p>${esc(x.muscle)} · ${esc(x.equipment)}${x.unilateral?' · Unilateral':''}</p>${credits}
    </div>`
  document.body.append(d)
  d.addEventListener('close',()=>d.remove(),{once:true})
  d.addEventListener('click',e=>{if(e.target===d)d.close()})
  d.showModal()
}
function dayInfo(date){
  const sessions=s.data.sessions.filter(x=>x.date===date)
  if(!sessions.length) {
    s.day=new Date(date).getUTCDay()
    return go('treinos')
  }
  modal(longDate(date),sessionRows(sessions),'wide')
}

async function act(action,id,el) {
  switch(action) {
    case 'reload':return location.reload()
    case 'home':return go('inicio')
    case 'close':return closeModal()
    case 'closeGif':return el.closest('dialog').close()
    case 'gif':return gif(id)
    case 'profile':return profile()
    case 'pickPhoto':return $('#photoInput').click()
    case 'savePhoto':return savePhoto(croppedPhoto())
    case 'removePhoto':return confirmDialog('Remover foto?','Sua foto deixará de aparecer na conta e nos rankings.','confirmRemovePhoto','Remover','',true)
    case 'confirmRemovePhoto':return savePhoto(null)
    case 'login':case 'register':return auth(action)
    case 'password':{
      const input=$('#auth [name=password]')
      const show=input.type==='password'
      input.type=show?'text':'password'
      el.innerHTML=icon(show?'eye-off':'eye',18)
      el.title=show?'Ocultar senha':'Mostrar senha'
      el.setAttribute('aria-label',el.title)
      return
    }
    case 'logout':{
      await flushed()
      const result=await api('logout',{})
      setAccount({user:null})
      accountChanged()
      go('inicio',true)
      auth('login')
      if(result.offline)$('#modal .error').textContent='O acesso local foi encerrado. Sem conexão para confirmar a revogação no servidor.'
      return
    }
    case 'reset':return confirmDialog('Restaurar demonstração?','Suas alterações nos dados de exemplo serão removidas.','confirmReset','Restaurar','',true)
    case 'confirmReset':resetDemo();return go('inicio')
    case 'newGym':case 'renameGym':return plans.gymForm(id)
    case 'gyms':return plans.gymPicker()
    case 'selectGym':case 'planGym':
      await plans.selectGym(id)
      if(action==='planGym')return go('treinos')
      if(s.page==='academias')return go('inicio')
      render();return toast('Academia selecionada')
    case 'removeGym':return confirmDialog('Remover academia?','Os treinos planejados desta academia serão apagados. As sessões concluídas continuarão no histórico sem o nome da academia.','deleteGym','Remover',id,true)
    case 'deleteGym':await plans.removeGym(id);return render()
    case 'preview':return plans.previewPlan()
    case 'editToday':
      s.day=todayDay()
      plans.beginDraft()
      return go('treinos')
    case 'planDay':
      if(s.draft&&s.day!==+id)return confirmDialog('Sair da edição?','As alterações que ainda não foram salvas serão perdidas.','changeDay','Trocar de dia',id)
      if(s.day===+id)return
      return act('changeDay',id)
    case 'changeDay':closeModal();s.day=+id;s.draft=null;return refreshPlan()
    case 'editPlan':plans.beginDraft();return refreshPlan()
    case 'cancelEdit':s.draft=null;return refreshPlan()
    case 'copyPlan':return plans.copyDialog()
    case 'removePlan':return confirmDialog('Excluir treino da semana?','O dia ficará livre nesta academia. Os registros anteriores serão mantidos.','deletePlan','Excluir','',true)
    case 'deletePlan':{
      const gymId=gym().id,day=s.day
      await save(d=>delete d.gyms.find(g=>g.id===gymId).plans[day])
      closeModal()
      return refreshPlan()
    }
    case 'addExercise':return plans.picker()
    case 'toggleExercise':return plans.togglePick(el)
    case 'applyExercises':plans.applyExercises();return refreshPlan()
    case 'addFromLibrary':return plans.addFromLibrary(id)
    case 'removeExercise':case 'moveUp':{
      plans.readDraft()
      const list=s.draft.exercises, [x]=list.splice(+id,1)
      if(action==='moveUp')list.splice(+id-1,0,x)
      return refreshPlan()
    }
    case 'start':case 'resume':await runner.start();return go('treino')
    case 'restToggle':return runner.actRest('toggle')
    case 'restReset':return runner.actRest('reset')
    case 'checkSet':return runner.recordSeries(el)
    case 'moreSets':case 'lessSets':return runner.resizeSets(+id,action==='moreSets'?1:-1)
    case 'planPlus':case 'planMinus':return plans.stepCount(el,action==='planPlus'?1:-1)
    case 'discard':return confirmDialog('Descartar treino?','As séries deste treino em andamento serão apagadas.','discardConfirmed','Descartar','',true)
    case 'discardConfirmed':await save(d=>d.active=null);runner.clearRest();return go('inicio')
    case 'finish':return runner.finishDialog()
    case 'confirmFinish':await runner.finish();return go('inicio')
    case 'session':return runner.sessionInfo(id)
    case 'dayInfo':return dayInfo(id)
    case 'removeSession':return confirmDialog('Excluir registro?','O treino será removido do histórico, dos gráficos e do ranking.','deleteSession','Excluir',id,true)
    case 'deleteSession':
      await save(d=>d.sessions=d.sessions.filter(x=>x.id!==id))
      closeModal();render();return toast('Registro excluído')
    case 'weight':return runner.weightDialog(id||s.today)
    case 'deleteWeight':return confirmDialog('Excluir pesagem?','A medida deste dia será removida do gráfico.','confirmDeleteWeight','Excluir',id,true)
    case 'confirmDeleteWeight':
      await save(d=>d.weights=d.weights.filter(x=>x.date!==id))
      closeModal();render();return toast('Pesagem removida')
    case 'moreHistory':s.historyLimit+=15;return render()
    case 'rankType':s.rankType=id;return render()
    case 'expandRank':return showRanks(undefined,id)
    case 'retryRanking':return loadRanking()
  }
}
async function handleForm(form) {
  const fields=Object.fromEntries(new FormData(form))
  switch(form.id){
    case 'auth':{
      const registration=form.dataset.mode==='register'
      const result=await api(form.dataset.mode,fields)
      if(result.confirmation){
        modal('Confira seu e-mail','<p>Abra o link de confirmação e depois entre com sua senha.</p>'+button('login','Entrar','log-in','primary full'))
        return
      }
      setAccount(result)
      accountChanged()
      go('inicio',true)
      loadPhoto()
      promptGym()
      if(!registration&&gym())toast('Sessão iniciada')
      break
    }
    case 'gymForm':await plans.saveGym(form);if(form.dataset.id)render();else go('treinos');break
    case 'planForm':await plans.savePlan();render();window.scrollTo(0,0);break
    case 'weightForm':await runner.saveWeight(form);render();break
    case 'copyForm':plans.copyPlan(fields.copy);refreshPlan();break
    case 'addForm':plans.insertExercise(form.dataset.id,+fields.day);go('treinos');break
  }
}
function filterResults(){
  const picker=$('#modal[open] #results')
  ;(picker||$('#results')).innerHTML=plans.libraryResults(!!picker)
}

document.addEventListener('submit',e=>{
  e.preventDefault()
  const el=e.target.querySelector('[type=submit]')
  if(!el||el.disabled)return
  el.disabled=true
  handleForm(e.target).catch(alertError).finally(()=>el.disabled=false)
})
document.addEventListener('input',e=>{
  if(e.target.id==='search'){s.filter=e.target.value;filterResults()}
})
document.addEventListener('change',e=>{
  const el=e.target
  if(el.id==='photoInput'&&el.files[0]){
    const file=el.files[0]
    el.value=''
    openCrop(file).catch(alertError)
  }
  if(el.id==='exercise'){s.exercise=el.value;$('#progress').innerHTML=progress()}
  if(el.id==='period'){s.period=+el.value;$('#progress').innerHTML=progress()}
  if(el.id==='muscle'){s.muscle=el.value;filterResults()}
  if(el.id==='rankExercise')showRanks(el.value)
  if(el.id==='historyGym'){s.historyGym=el.value;s.historyLimit=15;render()}
  if(el.closest('#series')&&el.name==='workSets') runner.resizeSets(+el.dataset.i,0,el).catch(alertError)
  else if(el.closest('#series'))runner.recordSeries().catch(alertError)
  if(el.closest('#weightForm')&&el.name==='date'){
    const existing=s.data.weights.find(w=>w.date===el.value)
    $('#weight-hint').textContent=existing?'Já existe uma pesagem nesse dia. Salvar substitui o valor.':'O peso corporal vale para todas as academias.'
    if(existing)$('#weightForm input[name=kg]').value=existing.kg
  }
})
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-action]')
  const link=e.target.closest('a[href^="#"]')
  if(link&&!e.ctrlKey&&!e.metaKey){
    e.preventDefault()
    const page=link.hash.slice(1)
    if(page==='treinos'&&s.page!=='treinos')s.day=todayDay()
    if(s.page!==page)go(page)
    return
  }
  if(!el||el.dataset.waiting)return
  el.dataset.waiting='1'
  act(el.dataset.action,el.dataset.id,el).catch(alertError).finally(()=>delete el.dataset.waiting)
})
$('#modal').addEventListener('click',e=>{if(e.target===$('#modal'))closeModal()})
$('#modal').addEventListener('close',()=>{
  if(s.page==='treinos'&&s.draft&&!$('#planForm')&&!$('#modal').open)s.draft=null
  if(!$('#modal').open)$('#modal').replaceChildren()
})
// A troca de conta invalida também as telas abertas nas outras abas, sem
// transmitir fotos, tokens, credenciais ou dados pessoais no evento.
const accountKey='treimoc.account-change'
function accountChanged(){
  try {localStorage.setItem(accountKey,uid())}catch{}
}
function clearPrivateView(){
  document.querySelectorAll('dialog[open]').forEach(el=>el.close())
  $('#app').replaceChildren()
  stopRanking()
}
window.addEventListener('storage',e=>{
  if(e.key!==accountKey&&e.key!==null)return
  clearPrivateView()
  location.reload()
})
window.addEventListener('pageshow',e=>{
  if(e.persisted){clearPrivateView();location.reload()}
})
window.addEventListener('session-expired',()=>{
  clearPrivateView()
  setAccount({user:null})
  accountChanged()
  go('inicio',true)
  auth('login')
  $('#modal .error').textContent='Sua sessão expirou. Entre novamente.'
})
window.addEventListener('hashchange',()=>{if(s.data)go(location.hash.slice(1),true)})
function checkDay(){
  const today=dateKey()
  if(!s.data||s.today===today||$('#modal').open||s.draft)return
  s.today=today
  s.day=todayDay()
  render()
  if(!s.data.active)plans.gymPicker()
}
async function boot(){
  const [catalog,account]=await Promise.all([fetch('/catalog.json').then(r=>r.json()),api('me')])
  s.catalog=catalog
  s.index=new Map(catalog.map(x=>[x.id,x]))
  setAccount(account)
  go(location.hash.slice(1)||'inicio',true)
  loadPhoto()
  promptGym()
  if(!account.user && (account.confirmed || account.confirmationError)) {
    auth('login')
    $('#auth').insertAdjacentHTML('afterbegin',account.confirmed?'<p>E-mail confirmado. Entre com sua senha.</p>':'<p>Link inválido ou expirado. Confira seu e-mail.</p>')
  }
  setInterval(runner.updateClock,250)
  setInterval(checkDay,15000)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkDay();runner.updateClock()}})
}
boot().catch(e=>{
  console.error(e)
  $('#app').innerHTML=`<div class="loading">${logo}<strong>Não foi possível abrir o aplicativo.</strong>${button('reload','Tentar de novo','refresh-ccw')}</div>`
})
