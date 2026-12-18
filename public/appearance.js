// Aplicar antes dos estilos evita um clarão ao abrir a tela no escuro.
(() => {
  const key='liftly.theme'
  const system=window.matchMedia('(prefers-color-scheme: dark)')
  let preference
  try { preference=localStorage.getItem(key) } catch {}
  function apply() {
    const dark=preference==='dark'||(preference!=='light'&&system.matches)
    document.documentElement.dataset.theme=dark?'dark':'light'
    const meta=document.querySelector('meta[name=theme-color]')
    if(meta) meta.content=dark?'#11131d':'#f7f8fc'
    document.querySelectorAll('[data-action="theme"]').forEach(btn=>{
      btn.setAttribute('aria-pressed',String(dark))
      btn.title=dark?'Ativar modo claro':'Ativar modo escuro'
    })
  }
  apply()
  document.addEventListener('click',e=>{
    if(!e.target.closest('[data-action="theme"]'))return
    preference=document.documentElement.dataset.theme==='dark'?'light':'dark'
    try {localStorage.setItem(key,preference)} catch {}
    apply()
  })
  system.addEventListener('change',apply)
  window.addEventListener('storage',e=>{
    if(e.key===key) {preference=e.newValue; apply()}
  })
})()
