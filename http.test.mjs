import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import fs from 'node:fs'
import {demo} from './model.mjs'

let child,base,dir
before(async()=>{
  fs.mkdirSync('data',{recursive:true})
  dir=fs.mkdtempSync('data/http-')
  child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0',HOST:'127.0.0.1',DATA_DIR:dir}})
  const [port]=await once(child.stdout,'data')
  base='http://127.0.0.1:'+String(port).trim()
})
after(async()=>{
  if(child.exitCode===null&&child.signalCode===null){
    const exit=once(child,'exit')
    child.kill()
    await exit
  }
  fs.rmSync(dir,{recursive:true})
})
const request=(path='/api',options)=>fetch(base+path,options)
const put=(body,headers={})=>request('/api',{method:'PUT',body,headers:{'Content-Type':'application/json',...headers}})

test("Убедиться, что прямые запросы к файлам данных и Git закрыты",async()=>{
  for(const path of ['/data/journal.json','/.git/config','/server.mjs','/README.md']){
    assert.equal((await request(path)).status,404)
  }
})

test("Разрешить параметры версии у статических файлов из белого списка",async()=>{
  const res=await request('/style.css?v=2')
  assert.match(res.headers.get('content-type'),/text\/css/)
  assert.equal(res.status,200)
})

test("Поддержать проверку размера страницы без загрузки тела",async()=>{
  const res=await request('/',{method:'HEAD'})
  assert.equal(res.status,200)
  assert.ok(+res.headers.get('content-length')>0)
  assert.equal(await res.text(),'')
})

test("Сообщать разрешённые методы API при запросах на удаление",async()=>{
  const res=await request('/api',{method:'DELETE'})
  assert.equal(res.status,405)
  assert.equal(res.headers.get('allow'),'GET, PUT')
})

test("Принимать явный UTF-8 в JSON и отклонять текстовые формы",async()=>{
  assert.equal((await put('{}',{'Content-Type':'text/plain'})).status,415)
  assert.equal((await put('{}',{'Content-Type':'application/json; charset=UTF-8'})).status,400)
})

test("Возвращать понятную ошибку синтаксиса JSON без фрагментов ввода",async()=>{
  const res=await put('secret')
  assert.equal(res.status,400)
  assert.equal(await res.json(),'Не удалось прочитать JSON')
})

test("Ограничить размер запроса ещё до накопления тела в памяти",async()=>{
  const res=await put('x'.repeat(8000001))
  assert.equal(res.status,413)
})

test("Проверить ограничение длины журнала для многобайтного текста",async()=>{
  assert.equal((await put('я'.repeat(2000001))).status,413)
})

test("Зафиксировать MIME для браузерных модулей и JSON",async()=>{
  for(const path of ['/model.mjs','/api']){
    const res=await request(path)
    assert.equal(res.headers.get('x-content-type-options'),'nosniff')
    assert.match(res.headers.get('content-type'),/javascript|json/)
  }
})

test("Ограничить передачу сведений о локальном журнале другим сайтам",async()=>{
  const res=await request()
  assert.equal(res.headers.get('cross-origin-resource-policy'),'same-origin')
  assert.equal(res.headers.get('referrer-policy'),'no-referrer')
})

test("Отклонять сохранение со стороннего источника",async()=>{
  const res=await put(JSON.stringify(demo()),{Origin:'https://example.org'})
  assert.equal(res.status,403)
})

test("Проверить отсутствие кэширования журнала после закрытия страницы",async()=>{
  for(const path of ['/','/api']){
    assert.equal((await request(path)).headers.get('cache-control'),'no-store')
  }
})

test("Проверить одновременную отправку двух правок одной версии",async()=>{
  const state=await (await request()).json()
  const responses=await Promise.all([71000,72000].map(km=>put(JSON.stringify({...state,car:{...state.car,km}}))))
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409])
  const winner=await responses.find(r=>r.ok).json()
  assert.deepEqual(await (await request()).json(),winner)
})

test("Хранить предыдущую версию журнала перед атомарной заменой",async()=>{
  const state=await (await request()).json()
  const res=await put(JSON.stringify(state))
  assert.ok(res.ok)
  assert.deepEqual(JSON.parse(fs.readFileSync(dir+'/journal.json.bak')),state)
})

test("Исключить потерю резервной копии при отклонении неверных данных",async()=>{
  const snapshot=()=>['journal.json','journal.json.bak'].map(name=>fs.readFileSync(dir+'/'+name,'utf8'))
  const prev=snapshot()
  assert.equal((await put('null')).status,400)
  assert.deepEqual(snapshot(),prev)
})

test("Не выдавать повреждённый файл как исправную сервисную книжку",async()=>{
  const path=dir+'/journal.json'
  const original=fs.readFileSync(path)
  try{
    fs.writeFileSync(path,'{}')
    assert.equal((await request()).status,500)
    assert.equal((await put(JSON.stringify(demo()))).status,500)
    assert.equal(fs.readFileSync(path,'utf8'),'{}')
  }finally{fs.writeFileSync(path,original)}
})

test("Сообщать о сбое записи без потери действующей версии",async()=>{
  const dirLock=dir+'/journal.json.tmp'
  const state=await (await request()).json()
  fs.mkdirSync(dirLock)
  try{
    const res=await put(JSON.stringify(state))
    assert.equal(res.status,500)
    assert.match(await res.json(),/свободное место/)
    assert.deepEqual(await (await request()).json(),state)
  }finally{fs.rmdirSync(dirLock)}
})
