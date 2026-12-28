import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {displayId,searchExercises} from './public/search.js'
import catalog from './public/catalog.json' with {type:'json'}

const searches=[
  ['Supino reto maq regular','supino-maquina'],
  ['Puxada frontal triang','puxada-triangulo'],
  ['paralelas','paralelas-peito'],
  ['T bar','remada-cavalinho'],
  ['Rosca 45 sentado com halter','rosca-inclinada'],
  ['Triceps frances','triceps-frances'],
  ['Mesa flexora','flexora'],
  ['LegPress 45 unilateral maquina','leg-press-unilateral'],
  ['Posterior lateral em pé maquina','flexora-unilateral'],
  ['Cadeira extensora','extensora'],
  ['Panturrilha em pé máquina','panturrilha-em-pe'],
  ['Elevacao Lateral na polia','elevacao-lateral-smith'],
  ['Supino reto máquina sentado','supino-maquina-sentado'],
  ['remada baixa máquina sentado com apoio no peito','remada-maquina-apoio'],
  ['Voador braço abertos','voador-aberto'],
  ['Rosca scott','rosca-scott'],
  ['Tríceps barra costa pra polia (smith)','triceps-barra-costas'],
  ['Agachamento hack','hack'],
  ['Cadeira flexora','cadeira-flexora'],
  ['Fechamento pernas (não sei o nome)','adutora'],
  ['abertura pernas sentado (não sei o nome)','abdutora'],
  ['Panturrilha sentado leg press','panturrilha-leg-sentado'],
  ['Elevacao Lateral halters','elevacao-lateral']
]
test('busca por apelidos, acentos, abreviações e ordem das palavras',()=>{
  for(const [query,id] of searches){
    assert.equal(searchExercises(catalog,query)[0]?.id,id,query)
  }
  for(const q of ['tríceps barra costa','triceps reto de costas','triceps costas pra polia']){
    assert.deepEqual(searchExercises(catalog,q).map(x=>x.id),['triceps-barra-costas'])
  }
  assert.equal(searchExercises(catalog,'triceps frances barra polia')[0].id,'triceps-frances-polia-barra')
  assert.equal(searchExercises(catalog,'T-bar','Peito').length,0)
  assert.equal(searchExercises(catalog,'Tbar','Costas').length,1)
  assert.equal(searchExercises(catalog,'').length,catalog.length)
})
test('variações compartilham o ID da ficha sem perder a modalidade',()=>{
  for(const unilateral of [true,false]){
    const entry={id:'leg-press',unilateral}
    const picked=catalog.find(x=>x.id===displayId(catalog,entry))
    assert.equal(picked.unilateral,unilateral)
    assert.equal(picked.variantOf||picked.id,entry.id)
  }
})
test('a elevação lateral na polia mantém a referência das fichas existentes',()=>{
  const saved = { id: 'elevacao-lateral-smith', unilateral: true }
  const entry = catalog.find(x=>x.id===displayId(catalog,saved))
  assert.equal(entry.name,'Elevação lateral na polia')
  assert.equal(entry.equipment,'Polia')
  assert.equal(entry.muscle,'Ombros')
  assert.equal(entry.unilateral,saved.unilateral)
})
test('o Supabase e o catálogo classificam os exercícios nos mesmos grupos',()=>{
  const sql=readFileSync(new URL('./scripts/muscle-rankings.sql',import.meta.url),'utf8')
  assert.deepEqual(JSON.parse(sql.split('$catalog$')[1]),Object.fromEntries(catalog.map(x=>[x.id,x.muscle])))
})
test('cada exercício tem um identificador único e um GIF local',()=>{
  assert.equal(new Set(catalog.map(x=>x.id)).size,catalog.length)
  for(const x of catalog){
    assert.match(x.id,/^[a-z0-9-]+$/)
    assert.equal(x.gif,'/exercises/'+x.id+'.gif')
    const gif=readFileSync(new URL('./public'+x.gif,import.meta.url))
    assert.equal(gif.toString('ascii',0,3),'GIF')
    assert.ok(gif.includes('NETSCAPE2.0'),x.id)
  }
})
