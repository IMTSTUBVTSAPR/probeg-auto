const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
 const p=await b.newPage()
 p.setDefaultTimeout(3500)
 p.on('pageerror',console.error)
 const url=process.env.TEST_URL||'http://127.0.0.1:3087/'
 let state=(await import('./model.mjs')).demo()
 await p.route('**/api',route=>{
   if(route.request().method()==='PUT')state=route.request().postDataJSON()
   return route.fulfill({json:state})
 })
 await p.goto(url)
 await p.waitForSelector('.car')
 for(const width of [1280,390,320]){
   await p.setViewportSize({width,height:800})
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
 }
 async function edit(action,fields){
   await p.click('[data-action="'+action+'"]')
   for(const [key,value] of Object.entries(fields))await p.fill('input[name="'+key+'"]',String(value))
   await p.click('dialog .primary')
   await p.waitForSelector('dialog',{state:'hidden'})
 }
 await edit('fresh',{brand:'Lada',model:'Vesta',km:1000,year:2021})
 await edit('repair',{issue:'ТО',work:'Масло',labor:500,cost:3000,parts:'Фильтр',km:1200})
 assert.equal(state.car.km,1200)
 await edit('task',{name:'Осмотр',distance:100})
 await edit('car',{km:1300})
 await p.waitForSelector('.red')
 await edit('done:0',{})
 await p.reload()
 await p.waitForSelector('#tasks article')
 assert.equal(state.tasks[0].km,1300)
 await edit('remove:0',{})
 assert.equal(state.tasks.length,0)
 await p.fill('#search','свечи')
 await p.waitForSelector('#empty')
 await p.fill('#search','фильтр')
 await p.waitForSelector('#history article')
 await edit('erase:0',{})
 assert.equal(state.records.length,0)
 console.log('Chrome OK')
 }finally{await b.close()}
})()

