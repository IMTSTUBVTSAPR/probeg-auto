import test from 'node:test'
import assert from 'node:assert/strict'
import * as m from './model.mjs'
const row={issue:'ТО',work:'Ремонт',parts:'',km:2000,date:'2024-01-01',cost:1200,labor:300}

test("Добавить поле «Мастерская» в ремонт и полнотекстовый поиск",()=>{
  const s=m.demo();s.records[0].shop='Маяк'
  m.validate(s)
  assert.ok(m.matches(s.records[0],{q:'маяк'}))
  s.records[0].shop=42
  assert.throws(()=>m.validate(s))
})

test("Добавить поле «Номер заказ-наряда» в ремонт и полнотекстовый поиск",()=>{
  const s=m.demo();s.records[0].invoice='Маяк'
  m.validate(s)
  assert.ok(m.matches(s.records[0],{q:'маяк'}))
  s.records[0].invoice=42
  assert.throws(()=>m.validate(s))
})

test("Добавить поле «Артикул детали» в ремонт и полнотекстовый поиск",()=>{
  const s=m.demo();s.records[0].partNo='Маяк'
  m.validate(s)
  assert.ok(m.matches(s.records[0],{q:'маяк'}))
  s.records[0].partNo=42
  assert.throws(()=>m.validate(s))
})

test("Добавить поле «Заметка о ремонте» в ремонт и полнотекстовый поиск",()=>{
  const s=m.demo();s.records[0].note='Маяк'
  m.validate(s)
  assert.ok(m.matches(s.records[0],{q:'маяк'}))
  s.records[0].note=42
  assert.throws(()=>m.validate(s))
})

test("Учитывать срок гарантии с проверкой даты ремонта",()=>{
  const s=m.demo();s.records[0].warranty='2000-01-01'
  assert.throws(()=>m.validate(s),/гарантии/)
})

test("Включить документы и гарантию в выгрузку ремонта",()=>{
  assert.match(m.repairsCsv([{...row,invoice:'А-01',shop:'Гараж'}]),/Гараж.*А-01/)
})

test("Отбирать действующие и истёкшие гарантии",()=>{
  assert.ok(m.matches({...row,warranty:m.today()},{guarantee:'active'}))
  assert.ok(m.matches(row,{guarantee:'none'}))
})

test("Находить ремонты без номера документа",()=>{
  assert.ok(!m.matches(row,{paper:'has'}))
  assert.ok(m.matches({...row,invoice:'1'},{paper:'has'}))
})

test("Различать покупки деталей и визиты с оплатой работы",()=>{
  assert.ok(m.matches(row,{kind:'both'}))
  assert.ok(!m.matches({...row,labor:0,cost:0},{kind:'parts'}))
})

test("Сортировка ремонтов — сначала недорогие",()=>{
  assert.ok(m.order({...row,cost:0},row,'cheap')<0)
})

test("Сортировка ремонтов — дорогие детали",()=>{
  assert.ok(m.order({...row,cost:1500,labor:0},row,'partsFirst')<0)
})

test("Сортировка ремонтов — дорогие работы",()=>{
  assert.ok(m.order({...row,labor:500,cost:0},row,'laborFirst')<0)
})

test("Сортировка ремонтов — конец гарантии",()=>{
  assert.ok(m.order({...row,warranty:'2025-01-01'},row,'expires')<0)
})

test("Сравнивать расходы по мастерским в диаграмме и CSV",()=>{
  assert.deepEqual(m.shopTotals([row,{...row,shop:'А'},{...row,shop:'А'}]),[['А',3000],['Без мастерской',1500]])
})

test("Быстрый выбор календарного месяца и года в истории",()=>{
  assert.deepEqual(m.rangeFor('previous','2024-03-01'),['2024-02-01','2024-02-29'])
  assert.deepEqual(m.rangeFor('previous','2024-01-01'),['2023-12-01','2023-12-31'])
})

test("Показать последние 30 дней с учётом сегодняшнего дня",()=>{
  assert.deepEqual(m.rangeFor('rolling','2025-01-03'),['2024-12-05','2025-01-03'])
})

test("Добавить накопительный отчёт за текущий квартал",()=>{
  assert.deepEqual(m.rangeFor('quarter','2025-12-11'),['2025-10-01','2025-12-11'])
})

test("Снять ограничения дат с сохранением остальных условий поиска",()=>{
  const [from,to]=m.rangeFor('all')
  assert.ok(m.matches(row,{from,to,q:'ремонт'}))
})

test("Искать текст из копий с разным представлением составных букв",()=>{
  assert.ok(m.matches({...row,work:'Ручной'},{q:'ручнои\u0306'}))
})

test("Добавить поиск по сумме чека и месяцу в русском формате",()=>{
  assert.ok(m.matches(row,{q:'01.2024 1500'}))
})

test("Рассчитывать размах больших выборок без переполнения стека",()=>{
  assert.equal(m.report([...Array(150000).fill(row),{...row,km:2400}]).span,400)
})

test("Отклонять неподходящий размер архива до подтверждения замены",()=>{
  assert.throws(()=>m.restore(JSON.stringify({...m.demo(),note:'x'.repeat(2000001)}),1),/размер/)
})

test("восстановление полного профиля Cresta с документами",()=>{
  const state=m.demo()
  state.car={brand:'Toyota',model:'Cresta X90',year:1994,km:100000}
  state.sample=false
  state.records=[{...row,invoice:'А-3',shop:'Авто',warranty:'2025-01-01',partNo:'В-4',note:'Тест'}]
  assert.deepEqual(m.restore(JSON.stringify(state),5),{...state,rev:5})
})

test("даты обслуживания через границу года при отключённом одометре",()=>{
  const s=m.demo()
  s.tasks=[{date:'2024-12-31',days:1,distance:0,km:0}]
  const [next]=m.schedule(s,'2025-01-01')
  assert.equal(next.date,'2025-01-01')
  assert.equal(next.rank,0)
  assert.equal(next.km,Infinity)
})

test("приоритет просрочки по доле каждого интервала",()=>{
  const state={car:{km:1200},tasks:[
    {date:'2024-01-01',days:10,km:0,distance:2000},
    {date:'2024-01-01',days:30,km:0,distance:1000}
  ]}
  const queue=m.schedule(state,'2024-01-12')
  assert.deepEqual(queue.map(x=>x.i),[1,0])
  assert.deepEqual(queue.map(x=>x.rank),[-0.2,-0.1])
})

test("календарный день на границе часового пояса",()=>{
  const local=new Date(2024,0,1,0,1)
  assert.equal(m.today(local),'2024-01-01')
  local.setMinutes(-1)
  assert.equal(m.today(local),'2023-12-31')
})

test("повторные ремонты с одинаковой датой и пробегом",()=>{
  const rows=[1,3,2].map(i=>({...row,i}))
  rows.sort((a,b)=>m.order(a,b,'expensive'))
  assert.deepEqual(rows.map(r=>r.i),[3,2,1])
  assert.equal(m.report(rows).visits,1)
  assert.equal(m.expenses(rows,row.date)[0],4500)
})

test("формулы под видом реквизитов мастерской в CSV",()=>{
  for(const prefix of ['=','+','-','@']){
    const text=m.repairsCsv([{...row,shop:'  '+prefix+'ABC'}])
    assert.ok(text.includes("'  "+prefix+'ABC'))
  }
})

test("выгрузка напоминания только по километражу",()=>{
  const state=m.demo()
  state.tasks=[{name:'ТО',km:2500,date:'2023-04-04',distance:500,days:0}]
  assert.ok(m.tasksCsv(state).endsWith(';"";"3000"'))
})

test("совместное применение фильтров оплаты, гарантии и пробега",()=>{
  const filters={paid:'yes',guarantee:'active',low:'1500',min:'1000',q:'ТО'}
  const active={...row,warranty:m.today()}
  const rows=[active,row,{...active,km:1400},{...active,cost:0}]
  assert.deepEqual(rows.filter(r=>m.matches(r,filters)),[active])
})

test("неизменность исходной истории при вычислении статистики",()=>{
  const s=m.demo()
  const original=structuredClone(s)
  m.report(s.records)
  m.periods(s.records)
  m.schedule(s)
  m.repairsCsv(s.records)
  assert.deepEqual(s,original)
})

test("недопустимая дата внутри копии не исправляется автоматически",()=>{
  const s=m.demo()
  s.tasks[0].date='2024-04-31'
  assert.throws(()=>m.restore(JSON.stringify(s),2),/дату/)
  s.tasks[0].date='2024-04-30'
  assert.equal(m.restore(JSON.stringify(s),2).rev,2)
})
