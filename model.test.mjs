import test from 'node:test'
import assert from 'node:assert/strict'
import {demo,validate,expenses,schedule} from './model.mjs'

test('Границы месяца и года, обе составляющие цены',()=>{
  const rows=['2024-12-31','2025-01-31','2025-02-01'].map(date=>({date,labor:151,cost:10}))
  assert.deepEqual(expenses(rows,'2025-02-15'),[161,322,483])
  assert.deepEqual(expenses([]),[0,0,0])
})
test('Отказ при некорректных данных',()=>{
  validate(demo())
  for(const change of [
    s=>s.car.km=0,s=>s.car.brand=' ',s=>s.records[0].cost=-1,
    s=>s.records[0].date='2025-02-29',s=>s.tasks[0].days=s.tasks[0].distance=0
  ]){
    const s=demo()
    change(s)
    assert.throws(()=>validate(s))
  }
})
test('ТО по одному из условий, високосный февраль, просрочка',()=>{
  const base={name:'ТО',date:'2024-02-28',km:100,days:2,distance:0}
  const tasks=[base,{...base,days:0,distance:10},{...base,distance:11}]
  const queue=schedule({tasks,car:{km:111}},'2024-02-29')
  assert.deepEqual(queue.map(x=>x.i),[1,2,0])
  assert.equal(queue[0].km,-1)
  assert.equal(queue[1].rank,0)
  assert.equal(queue[2].date,'2024-03-01')
  assert.equal(queue[2].days,1)
})
