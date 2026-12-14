import test from 'node:test'
import assert from 'node:assert/strict'
import * as history from './model.mjs'
const row={date:'2024-02-29',km:1200,issue:'Колёса',work:'Смена шин',parts:'Вентиль',cost:120,labor:280}
const other={...row,date:'2023-01-01',km:500,issue:'ТО',cost:0,labor:0,parts:''}

test("Искать по данным ремонта без совпадений с названиями кнопок",()=>{
  assert.ok(!history.matches(row,{q:'Изменить'}))
  assert.ok(history.matches(row,{q:'29.02.2024'}))
})

test("Считать Е и Ё равнозначными в поиске",()=>{
  assert.ok(history.matches(row,{q:'КОЛЕСА'}))
})

test("Находить ремонт по нескольким словам в разных полях",()=>{
  assert.ok(history.matches(row,{q:'вентиль  колеса'}))
  assert.ok(!history.matches(row,{q:'шины бампер'}))
})

test("Отбирать ремонты по включительным границам дат",()=>{
  assert.ok(history.matches(row,{from:row.date,to:row.date}))
  assert.ok(!history.matches(other,{from:row.date}))
})

test("Ограничивать выборку показаниями одометра",()=>{
  assert.ok(history.matches(other,{low:'500',high:'500'}))
  assert.ok(!history.matches(row,{high:'0'}))
})

test("Задавать диапазон общей стоимости визита",()=>{
  assert.ok(history.matches(row,{min:'400'}))
  assert.ok(!history.matches(row,{max:'399'}))
})

test("Выделять бесплатные визиты и оплаченные ремонты",()=>{
  assert.ok(history.matches(other,{paid:'no'}))
  assert.ok(!history.matches(row,{paid:'no'}))
})

test("Находить визиты с запчастями даже при нулевой цене",()=>{
  assert.ok(history.matches({...row,cost:0},{parts:'yes'}))
  assert.ok(history.matches(other,{parts:'no'}))
})

test("Переключать направление хронологии с сохранением индексов записей",()=>{
  assert.ok(history.order(row,other,'old')>0)
  assert.ok(history.order(row,other)<0)
})

test("Сортировать визиты по убыванию цены",()=>{
  assert.ok(history.order(other,row,'expensive')>0)
})

test("Упорядочивать ремонты по показанию одометра независимо от даты",()=>{
  assert.ok(history.order({...other,km:2000},row,'km')<0)
})

test("Разделить расходы выборки на работу и детали",()=>{
  const s=history.report([row,other])
  assert.equal(s.parts,120)
  assert.equal(s.labor,280)
})

test("Показывать средний чек с учётом бесплатных визитов",()=>{
  assert.equal(history.report([row,other]).mean,200)
  assert.equal(history.report([]).mean,0)
})

test("Вычислять медианную стоимость без искажения крупными тратами",()=>{
  assert.equal(history.report([row,other,{...row,cost:50000}]).median,400)
  assert.equal(history.report([row,other]).median,200)
})

test("Связать максимальные расходы с датой визита",()=>{
  assert.equal(history.report([other,row]).peak,row)
  assert.equal(history.report([]).peak,null)
})

test("Оценивать долю деталей в бюджете ремонта",()=>{
  assert.equal(history.report([row]).share,30)
  assert.equal(history.report([other]).share,0)
})

test("Считать уникальные дни обращения независимо от количества работ",()=>{
  assert.equal(history.report([row,row,other]).visits,2)
})

test("Оценивать средний промежуток между днями ремонта",()=>{
  assert.equal(history.report([row,{...row,date:'2024-03-01'}]).gap,1)
  assert.equal(history.report([row]).gap,null)
})

test("Показывать размах показаний одометра в выборке",()=>{
  assert.equal(history.report([other,row]).span,700)
  assert.equal(history.report([]).span,0)
})

test("Оценивать затраты на тысячу километров между крайними показаниями",()=>{
  assert.equal(history.report([row,other]).perThousand,571)
  assert.equal(history.report([row,row]).perThousand,null)
})

test("Выводить фактические границы периода в статистике",()=>{
  assert.deepEqual(history.report([row,other]).range,[other.date,row.date])
})

test("Рассчитать средние расходы за календарный месяц включая месяцы без ремонтов",()=>{
  assert.equal(history.report([row,other]).monthly,29)
})

test("Построить диаграмму расходов по месяцам с текстовыми суммами",()=>{
  assert.deepEqual(history.periods([other,row,row]),[['2024-02',800],['2023-01',0]])
})

test("Сравнивать расходы по годам без смены фильтров",()=>{
  assert.deepEqual(history.periods([row,{...row,date:'2024-04-04'}],4),[['2024',800]])
})

test("Восстанавливать проверенную копию с текущей версией для защиты от конфликтов",()=>{
  const data=history.demo()
  assert.equal(history.restore(JSON.stringify(data),12).rev,12)
  assert.throws(()=>history.restore('!',0),/JSON/)
})

test("Читать архивы с меткой UTF-8 и отсекать слишком большие файлы до чтения",()=>{
  assert.equal(history.restore('\uFEFF'+JSON.stringify(history.demo()),1).rev,1)
})

test("Экспортировать видимые ремонты в CSV с экранированием формул и кавычек",()=>{
  const text=history.repairsCsv([{...row,issue:'=1+1',parts:'А;"Б"'}])
  assert.ok(text.includes("'=1+1"))
  assert.ok(text.includes('А;""Б""'))
  assert.ok(text.endsWith('"400"'))
})

test("Экспортировать график ТО с пустыми отключёнными сроками",()=>{
  const state=history.demo()
  state.tasks[0].distance=0
  assert.ok(history.tasksCsv(state).split('\r\n').some(line=>line.endsWith(';""')))
})

test("Выгружать сгруппированные расходы без персональных подробностей",()=>{
  const out=history.csv(history.periods([row,row]))
  assert.ok(out.endsWith('"2024-02";"800"'))
  assert.ok(!out.includes(row.issue))
})
