// Um cronômetro por treino no dispositivo. O tempo vem do relógio, e não
// da quantidade de callbacks que o navegador executou em segundo plano.
const initial=()=>({accumulated:0,since:null})
export function elapsedRest(state,now) {
  return state.accumulated+(state.since===null?0:Math.max(0,now-state.since))
}
export function transition(state,action,now) {
  if(action==='reset') return initial()
  if(action==='toggle') return state.since===null?
    {...state,since:now}:{accumulated:elapsedRest(state,now),since:null}
  return state
}
export function restLabel(ms) {
  const secs=Math.floor(ms/1000), two=n=>String(n).padStart(2,'0')
  return (secs>=3600?two(Math.floor(secs/3600))+':':'')+two(Math.floor(secs/60)%60)+':'+two(secs%60)
}
export function stopwatch(storage,sessionId) {
  const key='liftly.rest.v1.'+sessionId
  let value=initial()
  function read() {
    try {
      const saved=JSON.parse(storage.getItem(key))
      if(!saved) value=initial()
      else if(Number.isFinite(saved.accumulated)&&saved.accumulated>=0&&
        (saved.since===null||Number.isFinite(saved.since))) value=saved
    } catch {}
  }
  read()
  return {
    key,read,sessionId,
    get running(){return value.since!==null},
    elapsed(now=Date.now()){return elapsedRest(value,now)},
    act(action,now=Date.now()){
      value=transition(value,action,now)
      try{
        if(action==='reset')storage.removeItem(key)
        else storage.setItem(key,JSON.stringify(value))
      }catch{}
    }
  }
}
