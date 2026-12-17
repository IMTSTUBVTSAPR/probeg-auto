import test from 'node:test'
import assert from 'node:assert/strict'
import * as server from './model.mjs'
import * as demo from './docs/model.mjs'

for(const m of [server,demo])test('Добавить фильтр «Эта неделя» · '+(m===server?'сервер':'демо'),()=>{
  assert.deepEqual(m.rangeFor('week','2025-01-05'),['2024-12-30','2025-01-05'])
  assert.deepEqual(m.rangeFor('week','2025-01-06'),['2025-01-06','2025-01-06'])
})
