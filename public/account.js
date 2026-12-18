import {state as s,esc,icon,button,ib,option,selector,modal,nothing,format,count,dateLabel,api,$,submit,nameInput,alertError} from './core.js'
import {sampleRanking} from './sample.js'
import {weekDates} from './stats.js'

export const logo=`<a class="brand" href="#inicio"><img width="42" height="40" src="/assets/liftly.svg" alt="">Liftly</a>`
export const avatar=()=>s.user?`<span class="avatar">${esc(s.user.name.split(' ').filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join(''))}</span>`:'<img class="avatar" src="/assets/perfil.jpg" alt="">'

export function profile(){
  modal('Minha conta',`<div class="profile-row">${avatar()}<div class="identity"><b>${esc(s.user?.name||'Lucas Martins')}</b><small>${esc(s.user?.email||'Perfil de demonstração')}</small></div></div>
  <div class="form">${s.user?
    `<p>Suas fichas, pesagens e sessões ficam salvas nesta conta. Outros atletas veem apenas seu nome de exibição e seus resultados no ranking.</p>${button('logout','Sair da conta','log-out','outline')}`:
    `<p>Os dados de exemplo ficam neste navegador. Crie sua conta para começar com uma ficha em branco e participar do ranking real.</p>
      ${button('register','Criar conta','user-plus')+button('login','Entrar','log-in','outline')+button('reset','Restaurar demonstração','rotate-ccw','text')}`}
  </div>`)
}
export function auth(mode){
  const signup=mode==='register'
  modal(signup?'Criar conta':'Entrar no Liftly',`<form id="auth" class="form" data-mode="${mode}">
    ${signup?nameInput('Nome de exibição','','Como quer aparecer no ranking?'):''}
    <label>E-mail<input name="email" required type="email" maxlength="254" placeholder="seu@email.com" autocomplete="email"></label>
    <label>Senha<div class="password"><input type="password" name="password" minlength="8" maxlength="256" placeholder="Pelo menos 8 caracteres" autocomplete="${signup?'new-password':'current-password'}" required>${ib('password','Mostrar senha','eye')}</div></label>
    ${signup?'<p>Ao treinar, seu nome de exibição, maiores cargas e dias de treino na semana aparecem no ranking. Seu peso corporal é privado.</p>':''}
    ${submit(signup?'Criar conta':'Entrar')}
    <p class="center">${signup?'Já tem conta?':'Ainda não tem conta?'} <button class="link" type="button" data-action="${signup?'login':'register'}">${signup?'Entrar':'Criar conta'}</button></p>
  </form>`)
}

export function rankingPage(){
  const strength=s.rankType==='weight', dates=weekDates(s.today)
  return `<div class="rank-tools">
    <div class="segmented">${button('rankType','Maior carga','dumbbell',strength?'current':'','weight')+button('rankType','Constância semanal','flame',!strength?'current':'','weekly')}</div>
    ${strength?selector('rankExercise','Exercício do ranking',[...s.catalog].sort((a,b)=>a.name.localeCompare(b.name)).map(x=>option(x.id,x.name,s.rankExercise)).join(''),'dumbbell'):
      `<span class="rank-period">${icon('calendar-days',17)} ${dateLabel(dates[0],false)} a ${dateLabel(dates[6])}</span>`}
  </div>
  <section class="card ranking" id="standings"><p>Carregando ranking…</p></section>
  <p class="note">${strength?'Maior carga informada em uma única série concluída, em qualquer academia. Nos unilaterais, vale a carga por lado. As máquinas podem variar entre academias.':'Cada dia com pelo menos um treino concluído vale um ponto, de segunda a domingo. Treinos em academias diferentes no mesmo dia contam uma vez.'}</p>
  ${s.user?'':`<p class="note">Ranking de demonstração. ${button('login','Entrar','','text')} para ver a classificação dos usuários.</p>`}`
}
export async function loadRanking(){
  const el=$('#standings')
  if(!el)return
  try {
    const {weight,weekly}=s.user?await api('ranking?exercise='+encodeURIComponent(s.rankExercise)+'&date='+s.today):sampleRanking(s.data,s.rankExercise,s.today)
    const strength=s.rankType==='weight'
    const list=strength?weight:weekly
    let position=0, prev=null
    el.innerHTML=list.length?`<div class="rank-row rank-head"><span>Posição</span><span>Atleta</span><span>${strength?'Carga máxima':'Dias de treino'}</span></div>`+
      list.map((r,i)=>{
        const n=strength?r.kg:r.days
        if(n!==prev)position=i+1
        prev=n
        const own=r.id===(s.user?.id??0)
        return `<div class="rank-row ${own?'own':''}">
        <span class="place p${position}">${position<4?icon('trophy',18):''} ${position}º</span>
        <div class="row"><b>${esc(r.name)}</b> ${own?'<span class="tag">Você</span>':''}</div>
        <strong>${strength?format(r.kg)+' kg':count(r.days,'dia')}</strong></div>`
      }).join(''):nothing('trophy','O ranking está aberto',strength?'Ainda não há séries registradas para este exercício.':'Ainda não há treinos registrados nesta semana.')
  }catch(e) {
    el.innerHTML=nothing('trophy','Não foi possível consultar o ranking','',button('retryRanking','Tentar de novo'))
    alertError(e)
  }
}
