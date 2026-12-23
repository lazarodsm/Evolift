// Apelidos e termos fora de ordem também funcionam no seletor de treinos.
function words(value) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/\bnao sei o nome\b/g,'').replace(/\blegpress\b/g,'leg press')
    .split(/[^a-z0-9]+/).filter(w=>w&&!/^(a|o|as|os|e|de|da|das|do|dos|em|no|na|nos|nas|com|para|pra)$/.test(w))
}
export function searchExercises(catalog,filter,muscle='') {
  const query=words(filter)
  return catalog.filter(x=>{
    if(muscle&&x.muscle!==muscle)return false
    if(!query.length)return true
    const terms=words([x.name,x.equipment,x.muscle,x.aliases].join(' '))
    return query.every(q=>terms.some(term=>term===q||q.length>1&&term.startsWith(q)))
  })
}

// A ficha e o ranking continuam usando o mesmo ID e a modalidade por separado.
export function displayId(catalog,entry) {
  return entry.unilateral ? catalog.find(x=>x.variantOf===entry.id)?.id||entry.id : entry.id
}
