import {test} from 'node:test'
import assert from 'node:assert/strict'
import {stopwatch,restLabel} from './public/rest.js'

function memory(){
  const map=new Map()
  return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
}
test('cronômetro mantém o tempo sem callbacks e ao reabrir o treino',()=>{
  const storage=memory()
  const watch=stopwatch(storage,'A')
  assert.equal(watch.elapsed(123),0)
  watch.act('toggle',1000)
  assert.equal(watch.running,true)
  const again=stopwatch(storage,'A')
  assert.equal(restLabel(again.elapsed(91123)),'01:30')
  assert.equal(restLabel(again.elapsed(3662000)),'01:01:01')
  assert.equal(stopwatch(storage,'B').elapsed(90000),0)
})
test('pausar, retomar e zerar não dependem de séries',()=>{
  const storage=memory(), watch=stopwatch(storage,'A')
  watch.act('toggle',5000)
  watch.act('toggle',13500)
  assert.equal(watch.elapsed(50000),8500)
  assert.equal(stopwatch(storage,'A').running,false)
  watch.act('toggle',60000)
  assert.equal(watch.elapsed(61500),10000)
  watch.act('reset',62000)
  assert.equal(watch.running,false)
  assert.equal(restLabel(stopwatch(storage,'A').elapsed(92000)),'00:00')
})
test('aquecimentos podem se repetir mesmo com armazenamento indisponível',()=>{
  const watch=stopwatch(null,'X')
  for(const t of [1100,45000]){
    watch.act('toggle',t)
    assert.equal(watch.elapsed(t-100),0)
    assert.equal(watch.elapsed(t+1500),1500)
    watch.act('reset',t+1800)
    assert.equal(watch.elapsed(t+3000),0)
  }
})
