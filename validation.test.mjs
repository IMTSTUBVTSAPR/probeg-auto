import {test} from 'node:test'
import assert from 'node:assert/strict'
import {demo,validate} from './model.mjs'

test("Проверять структуру карточки до чтения её свойств",()=>{
  const s=demo()
  s.car=null
  assert.throws(()=>validate(s),/карточка/)
})
