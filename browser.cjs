const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const tests=[]
function scenario(name,fn){tests.push({name,fn})}
async function run(){
  const m=await import('./model.mjs')
  const browser=await chromium.launch({channel:'chrome'})
  try{
    for(const {name,fn} of tests){
      const p=await browser.newPage()
      const errors=[]
      p.on('pageerror',err=>errors.push(err))
      p.setDefaultTimeout(4000)
      let state=m.demo()
      if(['ограничение пробега по выполненным работам','срочность после обновления пробега'].includes(name))state.sample=false
      const initial=structuredClone(state)
      let failure=0
      await p.route('**/api',route=>{
        if(route.request().method()==='PUT'){
          if(failure)return route.fulfill({status:failure,json:'Ошибка теста'})
          const data=route.request().postDataJSON()
          m.validate(data)
          state=data
          state.rev++
        }
        return route.fulfill({json:state})
      })
      const open=a=>p.click('[data-action="'+a+'"]')
      const field=k=>p.locator('dialog [name="'+k+'"]')
      const fill=async values=>{for(const [k,v] of Object.entries(values))await field(k).fill(String(v))}
      const submit=async()=>{
        await p.click('dialog .primary')
        await p.waitForSelector('dialog',{state:'hidden'})
      }
      try{
        await p.goto(process.env.TEST_URL||'http://127.0.0.1:3087/')
        await p.waitForSelector('.car')
        await fn({p,open,field,fill,submit,initial,get:()=>state,fail:n=>failure=n})
        assert.deepEqual(errors,[])
      }catch(e){console.error(name);throw e}
      finally{await p.close()}
    }
    console.log(tests.length+' browser scenarios OK')
  }finally{await browser.close()}
}
setImmediate(()=>run().catch(e=>{console.error(e);process.exitCode=1}))

scenario("пустые показания при переходе от примера к Cresta",async({open,field})=>{
  await open('fresh')
  assert.equal(await field('year').inputValue(),'')
  assert.equal(await field('km').inputValue(),'')
  assert.equal(await field('model').inputValue(),'Cresta X90')
})

scenario("сохранение рисунка после создания личного журнала",async({p,open,fill,submit,get})=>{
  await open('fresh')
  await fill({year:1994,km:45000})
  await submit()
  await p.reload()
  await p.waitForSelector('.cresta-art')
  assert.equal(get().records.length,0)
  assert.equal(get().sample,false)
})

scenario("замена машины убирает рисунок и подпись двигателя",async({p,open,fill,submit})=>{
  await open('fresh')
  await fill({brand:'Test',model:'Sedan',year:1999,km:1})
  await submit()
  assert.equal(await p.locator('.cresta-art').count(),0)
  assert.ok(!(await p.innerText('.car')).includes('BEAMS'))
})

scenario("отмена удаления с клавиатуры",async({p,open,initial,get})=>{
  await open('erase:0')
  await p.keyboard.press('Escape')
  await p.waitForSelector('dialog',{state:'hidden'})
  assert.deepEqual(get(),initial)
})

scenario("возврат фокуса после редактирования",async({p,open,fill,submit})=>{
  await open('repair:1')
  await fill({labor:555})
  await submit()
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.action),'repair:1')
})

scenario("ограничение пробега по выполненным работам",async({open,field,fill,initial,get})=>{
  await open('car')
  await fill({km:1})
  assert.ok(await field('km').evaluate(x=>x.validity.rangeUnderflow))
  assert.deepEqual(get(),initial)
})

scenario("итог до сохранения ремонта",async({p,open,fill,initial,get})=>{
  await open('repair')
  await fill({cost:50,labor:100})
  assert.match(await p.innerText('dialog output'),/150/)
  assert.deepEqual(get(),initial)
})

scenario("блокировка пробельной причины",async({open,field,fill})=>{
  await open('repair:0')
  await fill({issue:'   '})
  assert.ok(await field('issue').evaluate(x=>x.validity.customError))
})

scenario("сохранение ввода при отказе сервера",async({p,open,field,fill,initial,get,fail})=>{
  fail(500)
  await open('repair:0')
  await fill({work:'Проверка'})
  await p.click('dialog .primary')
  await p.waitForSelector('dialog [role=alert]')
  assert.equal(await field('work').inputValue(),'Проверка')
  assert.deepEqual(get(),initial)
})

scenario("повтор после сбоя без двойной записи",async({p,open,submit,get,fail})=>{
  fail(409)
  await open('repeat:0')
  await p.click('dialog .primary')
  await p.waitForSelector('dialog [role=alert]')
  fail(0)
  await submit()
  assert.equal(get().records.length,4)
})

scenario("вывод пользовательского текста без HTML-разметки",async({p,open,fill,submit})=>{
  await open('repair:1')
  await fill({issue:'<em>ТО</em>',note:'<img src=x>'})
  await submit()
  assert.equal(await p.locator('#history em,#history img').count(),0)
  assert.ok((await p.innerText('#history')).includes('<em>ТО</em>'))
})

scenario("заказ-наряд не переносится при повторе",async({open,field,fill,submit})=>{
  await open('repair:0')
  await fill({invoice:'АБ',shop:'Центр'})
  await submit()
  await open('repeat:0')
  assert.equal(await field('invoice').inputValue(),'')
  assert.equal(await field('shop').inputValue(),'Центр')
})

scenario("предупреждение о совпадении документов",async({p,open,fill,submit})=>{
  await open('repair:0')
  await fill({invoice:'121'})
  await submit()
  await open('repair:1')
  await fill({invoice:'121'})
  assert.match(await p.innerText('dialog'),/номер уже/)
})

scenario("проверка гарантии до отправки",async({p,open,fill,initial,get})=>{
  await open('repair:0')
  await fill({warranty:'2001-01-01'})
  await p.click('dialog .primary')
  await p.waitForSelector('dialog [role=alert]')
  assert.match(await p.innerText('dialog'),/гарантии/)
  assert.deepEqual(get(),initial)
})

scenario("проверка нулевых интервалов ТО",async({open,field,fill})=>{
  await open('task:0')
  await fill({days:0,distance:0})
  assert.ok(await field('days').evaluate(x=>!x.checkValidity()))
  await fill({distance:1})
  assert.ok(await field('days').evaluate(x=>x.checkValidity()))
})

scenario("предварительный срок только по пробегу",async({p,open,fill})=>{
  await open('task')
  await fill({distance:80})
  assert.match((await p.innerText('dialog output')).replace(/\s/g,''),/68500км/)
})

scenario("сохранение обслуживания с чеком",async({p,open,fill,submit,initial,get})=>{
  await open('done:0')
  await p.check('#logDone')
  await p.fill('#serviceCost','450')
  await p.fill('#serviceLabor','300')
  await submit()
  assert.equal(get().records.at(-1).cost,450)
  assert.equal(get().records.at(-1).labor,300)
  assert.equal(get().tasks[0].km,initial.car.km)
})

scenario("отметка ТО без дополнительных расходов",async({open,submit,initial,get})=>{
  await open('done:1')
  await submit()
  assert.deepEqual(get().records,initial.records)
  assert.equal(get().tasks[1].km,initial.car.km)
})

scenario("настройка интервала готовой кнопкой",async({p,open,field})=>{
  await open('task')
  await p.locator('dialog button').filter({hasText:'365'}).click()
  assert.equal(await field('days').inputValue(),'365')
  assert.equal(await field('distance').inputValue(),'10000')
})

scenario("срочность после обновления пробега",async({p,open,fill,submit})=>{
  await open('car')
  await fill({km:69000})
  await submit()
  await p.selectOption('#urgency','due')
  assert.equal(await p.locator('#tasks article:visible').count(),1)
})

scenario("сохранение выбранной срочности после ТО",async({p,open,submit})=>{
  await p.selectOption('#urgency','near')
  await open('done:0')
  await submit()
  assert.equal(await p.inputValue('#urgency'),'near')
  await p.waitForSelector('#noTasks')
})

scenario("сброс комбинации условий поиска",async({p,fill})=>{
  await p.fill('#search','нет совпадений')
  await p.selectOption('[name=paid]','no')
  await p.click('[type=reset]')
  await p.waitForSelector('#history article:visible')
  assert.equal(await p.locator('#history article:visible').count(),3)
})

scenario("обратный диапазон цен",async({p,fill})=>{
  await p.fill('[name=min]','500')
  await p.fill('[name=max]','100')
  assert.match(await p.innerText('#found'),/диапазона/)
  assert.ok(await p.isDisabled('#csv'))
})

scenario("изменение нужной строки после сортировки",async({p,fill,submit,initial,get})=>{
  await p.selectOption('[name=sort]','old')
  await p.locator('#history article').first().locator('button').first().click()
  await fill({labor:9})
  await submit()
  assert.equal(get().records[2].labor,9)
  assert.deepEqual(get().records[0],initial.records[0])
})

scenario("пересчёт диаграммы при поиске",async({p,fill})=>{
  await p.click('#report summary')
  await p.fill('#search','скрип')
  assert.equal(await p.locator('#chart meter').count(),1)
  assert.equal(await p.getAttribute('#chart meter','value'),'8000')
})

scenario("название мастерской в сводке как обычный текст",async({p,open,fill,submit})=>{
  await open('repair:0')
  await fill({shop:'<b>Сервис</b>'})
  await submit()
  await p.click('#report summary')
  await p.selectOption('#period','shop')
  assert.ok((await p.innerText('#chart')).includes('<b>Сервис</b>'))
})

scenario("неверный файл не заменяет журнал",async({p,initial,get})=>{
  await p.setInputFiles('#file',{name:'bad.json',mimeType:'application/json',buffer:Buffer.from('bad')})
  await p.waitForSelector('#fileError')
  assert.match(await p.innerText('#fileError'),/JSON/)
  assert.deepEqual(get(),initial)
})

scenario("отмена импорта после предпросмотра",async({p,initial,get})=>{
  p.once('dialog',d=>d.dismiss())
  const event=p.waitForEvent('dialog')
  await p.setInputFiles('#file',{name:'copy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(initial))})
  await event
  assert.deepEqual(get(),initial)
})

scenario("восстановление личной копии со старой версией",async({p,initial,get})=>{
  p.once('dialog',d=>d.accept())
  const copy={...initial,rev:100,sample:false}
  await p.setInputFiles('#file',{name:'copy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))})
  await p.waitForSelector('aside',{state:'hidden'})
  assert.equal(get().rev,1)
  assert.equal(get().sample,false)
})

scenario("содержимое полной резервной копии",async({p,initial})=>{
  const pending=p.waitForEvent('download')
  await p.click('#backup')
  const file=await pending
  assert.deepEqual(JSON.parse(require('fs').readFileSync(await file.path())),initial)
})
