import test from 'node:test'
import assert from 'node:assert/strict'
import * as server from './model.mjs'
import * as demo from './docs/model.mjs'

for(const m of [server,demo])test('Объединять расходы мастерской с разным написанием названия · '+(m===server?'сервер':'демо'),()=>{
  const a={shop:'Мой Сервис',cost:50,labor:10}
  const b={...a,shop:' мой  сервис '}
  assert.deepEqual(m.shopTotals([a,b]),[['Мой Сервис',120]])
  assert.equal(b.shop,' мой  сервис ')
})
