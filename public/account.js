import {state as s,esc,icon,button,ib,modal,api,$,submit,toast,alertError} from './core.js'

export const logo=`<a class="brand" href="#inicio"><img width="42" height="40" src="/assets/liftly.svg" alt="">EvoLift</a>`
const initials=name=>name.split(' ').filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join('')
export function avatar(){
  const image=s.photo
  return image?`<img class="avatar" data-self-avatar src="${esc(image)}" alt="">`:
    `<span class="avatar" data-self-avatar>${esc(initials(s.user.name))}</span>`
}
export const athleteIcon=name=>`<span class="avatar">${esc(initials(name))}</span>`
function updatePhoto(photo){
  s.photo=photo
  document.querySelectorAll('[data-self-avatar]').forEach(el=>el.outerHTML=avatar())
  const remove=$('[data-action=removePhoto]')
  if(remove)remove.hidden=!photo
}
let photoVersion=0
export async function loadPhoto(){
  const user=s.user, version=++photoVersion
  if(!user)return
  try{
    const result=await api('avatar')
    if(version===photoVersion&&s.user===user)updatePhoto(result.photo)
  }catch(e) {
    if(s.user!==user)return
    if(e.status===401)alertError(e)
    else toast('Não foi possível carregar a foto agora.',true)
  }
}
export async function savePhoto(photo){
  const user=s.user
  ++photoVersion
  if(!user)return
  await api('avatar',{userId:user.id,photo},'PUT')
  if(s.user!==user)return
  updatePhoto(photo)
  profile()
}

export function profile(){
  modal('Minha conta',`<div class="profile-row account-info">${avatar()}<div class="identity"><b>${esc(s.user.name)}</b><small>${esc(s.user.email)}</small></div></div>
  <div class="photo-options">
    <input type="file" id="photoInput" hidden accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif">
    ${button('pickPhoto','Alterar foto','pencil','soft')}
    ${button('removePhoto','Remover','trash-2','text red','',s.photo?'':'hidden')}
  </div>
  <div class="form">
    <p>Sua foto, seu nome e suas marcas aparecem nos rankings. O e-mail e o peso corporal ficam privados.</p>
    ${button('logout','Sair da conta','log-out','outline')}
  </div>`)
}
export function auth(mode,theme){
  const signup=mode==='register'
  document.title=(signup?'Criar conta':'Entrar')+' • EvoLift'
  return `<main class="access ${signup?'signup':''}">
    <div class="access-cover">
      <div class="brand"><img width="42" height="40" src="/assets/liftly.svg" alt="">EvoLift</div>
      <div class="access-phrase">Cada série<br><span>conta.</span></div>
    </div>
    ${theme}
    <section class="access-panel" aria-labelledby="access-title">
      <div class="access-body">
        <h1 id="access-title">${signup?'Crie sua conta':'Acesse sua conta'}</h1>
        <p>${signup?'Monte sua ficha e comece a registrar seus treinos.':'Entre para acompanhar seus treinos e sua evolução.'}</p>
        <form id="auth" class="form" data-mode="${mode}">
          ${signup?'<label>Nome de exibição<input type="text" name="name" maxlength="80" placeholder="Como quer aparecer no ranking?" required pattern="[^&lt;&gt;]*" autocomplete="nickname"></label>':''}
          <label>E-mail<input name="email" required type="email" maxlength="254" placeholder="seu@email.com" autocapitalize="none" spellcheck="false" autocomplete="username"></label>
          <label for="access-password">Senha</label>
          <div class="password"><input type="password" id="access-password" name="password" minlength="8" maxlength="256" placeholder="${signup?'Pelo menos 8 caracteres':'Digite sua senha'}" autocomplete="${signup?'new-password':'current-password'}" required>${ib('password','Mostrar senha','eye')}</div>
          ${signup?'<p class="privacy">Seu nome e sua foto aparecem nos rankings. Seu e-mail e peso corporal ficam privados.</p>':''}
          <div class="error" role="alert"></div>
          ${submit((signup?'Criar conta':'Entrar')+icon('arrow-right',19))}
        </form>
        <div class="access-alternative"><span>${signup?'Já tem uma conta?':'Ainda não tem conta?'}</span></div>
        ${signup?button('login','Entrar','','outline full'):button('register','Criar conta','','outline full')}
      </div>
    </section>
  </main>`
}
