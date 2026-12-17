import test from 'node:test'
import assert from 'node:assert/strict'
import * as server from './model.mjs'
import * as demo from './docs/model.mjs'

for(const m of [server,demo])test('Учитывать варианты дефиса при поиске артикула · '+(m===server?'сервер':'демо'),()=>{
  const r={...m.demo().records[0],partNo:'A‑123'}
  assert.ok(m.matches(r,{q:'a-123'}))
  assert.ok(!m.matches(r,{q:'a-124'}))
})
