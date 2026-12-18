import { SUPABASE_URL, SUPABASE_KEY } from './config.js'

const base = SUPABASE_URL.replace(/\/+$/, '')
const key = 'liftly.auth.v1:' + base
const expired = 'Sua sessão expirou. Entre novamente.'
const invalidData = 'Confira os dados do treino, as séries e as datas.'
const failure = (status, message) => Object.assign(new Error(message), { status })

// A confirmação do e-mail ocorre no Supabase. Não adote uma sessão fornecida
// por um link externo, que poderia pertencer a outra pessoa.
function confirmationLink() {
  const url = new URL(location.href)
  const hash = new URLSearchParams(url.hash.slice(1))
  const fields = ['access_token','refresh_token','token_hash','expires_at','expires_in',
    'token_type','type','code','error','error_code','error_description']
  const has = field => hash.has(field) || url.searchParams.has(field)
  if (!fields.some(has)) return {}
  const error = has('error') || has('error_code')
  const confirmed = !error && has('access_token') && hash.get('type') === 'signup'
  for (const field of fields) url.searchParams.delete(field)
  history.replaceState(null, '', url.pathname + url.search + '#inicio')
  return confirmed ? { confirmed:true } : { confirmationError:true }
}
const callback = base ? confirmationLink() : {}

const authErrors = {
  invalid_credentials:'E-mail ou senha incorretos.',
  email_not_confirmed:'Confirme seu e-mail pelo link recebido antes de entrar.',
  user_already_exists:'Este e-mail já está cadastrado. Entre com sua senha.',
  email_exists:'Este e-mail já está cadastrado. Entre com sua senha.',
  email_address_invalid:'Informe um e-mail válido.',
  email_address_not_authorized:'O envio de confirmação para este e-mail ainda não está configurado.',
  weak_password:'Use uma senha mais forte, com no mínimo 8 caracteres.',
  signup_disabled:'O cadastro está temporariamente desativado.',
  over_email_send_rate_limit:'Limite de e-mails atingido. Aguarde antes de tentar novamente.'
}

async function post(path, body, token) {
  const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  const response = await fetch(base + path, {
    method:'POST', headers, body:JSON.stringify(body), credentials:'omit',
    cache:'no-store', redirect:'error', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(30000)
  })
  if (response.status === 204) return null
  const result = await response.json().catch(() => null)
  if (response.ok && result != null) return result
  const status = response.status
  const code = result?.error_code || result?.code
  if (status === 429) throw failure(status,'Muitas tentativas. Aguarde alguns minutos.')
  if (path.startsWith('/auth/')) {
    throw failure(status, authErrors[code] || 'Não foi possível validar sua conta. Confira seus dados e tente novamente.')
  }
  if (status === 401) throw failure(status,expired)
  if (status === 409) throw failure(status,'Conta ou versão alterada. Recarregue a página para continuar.')
  if (status === 400) throw failure(status,code === 'PT400' ? result.message : invalidData)
  throw failure(status,'Não foi possível acessar os dados da sua conta. Tente novamente.')
}

// O bloqueio vale também para outras abas. Cada refresh token só deve ser
// trocado uma vez. Em navegadores antigos, serializamos ao menos a aba atual.
let queue = Promise.resolve()
function locked(task) {
  if (navigator.locks) return navigator.locks.request(key,task)
  const result = queue.then(task)
  queue = result.catch(() => {})
  return result
}
function current() {
  let session
  try { session = JSON.parse(localStorage.getItem(key)) } catch { return null }
  return session?.access && session.refresh && Number.isFinite(session.until) ? session : null
}
function persist(tokens) {
  if (!tokens?.access_token || !tokens.refresh_token) throw failure(401,expired)
  const session = {
    access:tokens.access_token, refresh:tokens.refresh_token,
    until:Date.now() + (Number(tokens.expires_in) || 3600) * 1000
  }
  localStorage.setItem(key,JSON.stringify(session))
  return session
}
async function refresh(session) {
  try {
    const tokens = await post('/auth/v1/token?grant_type=refresh_token',{ refresh_token:session.refresh })
    if (current()?.refresh !== session.refresh) throw failure(401,expired)
    return persist(tokens)
  } catch (e) {
    if ([400,401,403,422].includes(e.status)) {
      if (current()?.refresh === session.refresh) localStorage.removeItem(key)
      throw failure(401,expired)
    }
    throw e
  }
}
async function rpc(name, args = {}) {
  let session = current()
  if (!session) throw failure(401,expired)
  // Renove sob demanda, inclusive ao voltar de uma aba suspensa ou de um dia sem uso.
  if (session.until < Date.now()+60_000) session = await refresh(session)
  const path = '/rest/v1/rpc/liftly_' + name
  try {
    return await post(path,args,session.access)
  } catch (e) {
    if (e.status !== 401) throw e
    const fresh = await refresh(session)
    return post(path,args,fresh.access)
  }
}

async function account(body, signup) {
  const email = body.email.trim().toLowerCase()
  const password = body.password
  if (password.length < 8 || password.length > 256) throw failure(400,'Use uma senha com 8 a 256 caracteres.')
  const name = body.name?.trim()
  if (signup && (!name || name.length > 80 || /[<>\x00-\x1f\x7f]/.test(name))) {
    throw failure(400,'Use um nome de exibição de 1 a 80 caracteres, sem < ou >.')
  }
  const tokens = signup
    ? await post('/auth/v1/signup?redirect_to='+encodeURIComponent(location.origin+'/'),{ email,password,data:{name} })
    : await post('/auth/v1/token?grant_type=password',{ email,password })
  if (signup && !tokens.access_token) return { confirmation:true }
  persist(tokens)
  return rpc('me')
}

export async function cloudApi(path, body, method = body ? 'POST' : 'GET') {
  if (!/^https:\/\/[a-zA-Z0-9.-]+$/.test(base) || !SUPABASE_KEY.startsWith('sb_publishable_')) {
    throw failure(503,'A conexão com o Supabase ainda não está configurada.')
  }
  return locked(async () => {
    const [route, search] = path.split('?')
    switch (method + ' ' + route) {
      case 'GET me':
        if (current()) {
          try { return await rpc('me') }
          catch (e) { if (e.status !== 401) throw e }
        }
        return { user:null, ...callback }
      case 'POST register': return account(body,true)
      case 'POST login': return account(body,false)
      case 'POST logout': {
        let session = current()
        if (!session) return { user:null }
        try {
          if (session.until < Date.now()+60_000) session = await refresh(session)
          await post('/auth/v1/logout?scope=local',{},session.access)
        } catch {
          return { user:null, offline:true }
        } finally {
          if (current()?.refresh === session.refresh) localStorage.removeItem(key)
        }
        return { user:null }
      }
      case 'PUT data':
        return rpc('save',{ p_user_id:body.userId, p_revision:body.revision, p_data:body.data })
      case 'GET avatar':
        return rpc('avatar_get')
      case 'PUT avatar':
        return rpc('avatar_set',{ p_user_id:body.userId, p_photo:body.photo })
      case 'GET shared-rankings':
        return rpc('shared_rankings')
      case 'GET weekly':
        return rpc('weekly',{ p_date:new URLSearchParams(search).get('date') })
      case 'GET rank-photos': {
        const ids = new URLSearchParams(search).get('ids')
        const athletes = ids ? ids.split(',') : []
        if (athletes.length > 20 || athletes.some(id => !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))) {
          throw failure(400,'Consulte até 20 identificadores válidos de atletas por vez.')
        }
        return rpc('rank_photos',{ p_athletes:athletes })
      }
      default: throw failure(404,'Operação desconhecida.')
    }
  })
}
