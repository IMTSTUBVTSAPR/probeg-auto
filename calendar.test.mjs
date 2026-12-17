import test from 'node:test'
import assert from 'node:assert/strict'
import * as server from './model.mjs'
import * as demo from './docs/model.mjs'

for(const m of [server,demo])test('Отклонять нулевой год в датах журнала · '+(m===server?'сервер':'демо'),()=>{
  const s=m.demo()
  s.records[0].date='0000-01-01'
  assert.throws(()=>m.restore(JSON.stringify(s),0),/дата ремонта/)
  s.records[0].date='2000-02-29'
  m.validate(s)
})
