import {state as s,esc,icon,button,ib,modal,api,$,submit,nameInput,toast,alertError} from './core.js'

export const logo=`<a class="brand" href="#inicio"><img width="42" height="40" src="/assets/liftly.svg" alt="">TREIMOC</a>`
const initials=name=>name.split(' ').filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join('')
export function avatar(){
  const image=s.photo||(!s.user?'/assets/perfil.jpg':'')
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
  modal('Minha conta',`<div class="profile-row account-info">${avatar()}<div class="identity"><b>${esc(s.user?.name||'Lucas Martins')}</b><small>${esc(s.user?.email||'Perfil de demonstração')}</small></div></div>
  ${s.user?`<div class="photo-options">
    <input type="file" id="photoInput" hidden accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif">
    ${button('pickPhoto','Alterar foto','pencil','soft')}
    ${button('removePhoto','Remover','trash-2','text red','',s.photo?'':'hidden')}
  </div>`:''}
  <div class="form">${s.user?
    `<p>Sua foto, seu nome e suas marcas aparecem nos rankings. O e-mail e o peso corporal ficam privados.</p>${button('logout','Sair da conta','log-out','outline')}`:
    `<p>Os dados de exemplo ficam neste navegador. Crie sua conta para começar com uma ficha em branco e participar do ranking real.</p>
      ${button('register','Criar conta','user-plus')+button('login','Entrar','log-in','outline')+button('reset','Restaurar demonstração','rotate-ccw','text')}`}
  </div>`)
}
export function auth(mode){
  const signup=mode==='register'
  modal(signup?'Criar conta':'Entrar no TREIMOC',`<form id="auth" class="form" data-mode="${mode}">
    ${signup?nameInput('Nome de exibição','','Como quer aparecer no ranking?'):''}
    <label>E-mail<input name="email" required type="email" maxlength="254" placeholder="seu@email.com" autocomplete="email"></label>
    <label>Senha<div class="password"><input type="password" name="password" minlength="8" maxlength="256" placeholder="Pelo menos 8 caracteres" autocomplete="${signup?'new-password':'current-password'}" required>${ib('password','Mostrar senha','eye')}</div></label>
    ${signup?'<p>Seu nome e sua foto aparecem nos rankings de exercícios em comum e de frequência semanal. Seu e-mail e seu peso corporal ficam privados.</p>':''}
    ${submit(signup?'Criar conta':'Entrar')}
    <p class="center">${signup?'Já tem conta?':'Ainda não tem conta?'} <button class="link" type="button" data-action="${signup?'login':'register'}">${signup?'Entrar':'Criar conta'}</button></p>
  </form>`)
}
