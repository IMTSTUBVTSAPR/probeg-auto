import {test} from 'node:test'
import assert from 'node:assert/strict'
import {demo,validate} from './model.mjs'

test("Проверять структуру карточки до чтения её свойств",()=>{
  const s=demo()
  s.car=null
  assert.throws(()=>validate(s),/карточка/)
})

test("Защитить счётчик версий от переполнения и строковых значений",()=>{
  const s=demo()
  s.rev=Number.MAX_SAFE_INTEGER
  assert.throws(()=>validate(s),/версия/)
})

test("Отклонять неполные строки архива ремонта",()=>{
  const s=demo()
  s.records.push(null)
  assert.throws(()=>validate(s),/запись ремонта/)
})

test("Отлавливать повреждённые элементы списка ТО",()=>{
  const s=demo()
  s.tasks.push(null)
  assert.throws(()=>validate(s),/напоминание/)
})

test("Пояснять допустимые границы года выпуска с учётом модельного года",()=>{
  const s=demo()
  s.car.year=new Date().getFullYear()+2
  assert.throws(()=>validate(s),/Год выпуска/)
})

test("Указать минимальный пробег по истории при исправлении одометра",()=>{
  const s=demo()
  s.car.km=100
  assert.throws(()=>validate(s),/68420/)
})

test("Проверять стоимость работ в целых рублях с понятной ошибкой",()=>{
  const s=demo()
  s.records[0].labor=5.5
  assert.throws(()=>validate(s),/Цена работ/)
})

test("Сообщать о некорректной сумме запчастей отдельно от работ",()=>{
  const s=demo()
  s.records[0].cost='100'
  assert.throws(()=>validate(s),/Цена запчастей/)
})

test("Различать невозможную дату ремонта и будущую запись",()=>{
  const s=demo()
  s.records[0].date='2100-02-29'
  assert.throws(()=>validate(s),/Несуществующая/)
})

test("Проверять календарный интервал ТО независимо от километража",()=>{
  const s=demo()
  s.tasks[0].days=36501
  assert.throws(()=>validate(s),/в днях/)
})

test("Различать неверный шаг по пробегу и отсутствие интервалов",()=>{
  const s=demo()
  s.tasks[0].distance=-1
  assert.throws(()=>validate(s),/в километрах/)
})

test("Текст из архива нельзя незаметно обрезать в однострочной форме",()=>{
  const s=demo()
  s.records[0].parts='фильтр\nмасло'
  assert.throws(()=>validate(s))
})

test("Пробельная причина не считается заполненной",()=>{
  const s=demo()
  s.records[0].issue='   '
  assert.throws(()=>validate(s),/причину/)
})
