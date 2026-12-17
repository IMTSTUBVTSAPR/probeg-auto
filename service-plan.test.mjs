import test from 'node:test'
import assert from 'node:assert/strict'
import * as server from './model.mjs'
import * as demo from './docs/model.mjs'

for(const m of [server,demo])test('Добавить остаток дней и километров в выгрузку плана ТО · '+(m===server?'сервер':'демо'),()=>{
  const s=m.demo()
  s.tasks=[{name:'ТО',date:m.today(),km:68000,distance:400,days:0}]
  const line=m.tasksCsv(s).split('\r\n')[1]
  assert.equal(line.split(';')[6],'"-20"')
  assert.ok(!line.includes('Infinity'))
})
