import http from 'node:http'
import fs from 'node:fs'
import { demo, validate } from './model.mjs'

const dir = process.env.DATA_DIR || 'data'
fs.mkdirSync(dir,{recursive:true})
const file = dir+'/journal.json'
function save(state){
  fs.writeFileSync(file+'.tmp',JSON.stringify(state),{flush:true})
  if(fs.existsSync(file)){
    fs.copyFileSync(file,file+'.bak.tmp')
    fs.renameSync(file+'.bak.tmp',file+'.bak')
  }
  fs.renameSync(file+'.tmp',file)
}
if(!fs.existsSync(file)) save(demo())
const pages={'/':['index.html','text/html'],'/app.mjs':['app.mjs','text/javascript'],'/model.mjs':['model.mjs','text/javascript'],'/style.css':['style.css','text/css']}
http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'")
  function send(status,data){
    res.writeHead(status,{'Content-Type':'application/json'})
    res.end(JSON.stringify(data))
  }
  try{
    const path=req.url.split('?')[0]
    if(path!='/api'){
      const page=Object.hasOwn(pages,path)?pages[path]:null
      if(!page || !['GET','HEAD'].includes(req.method)) return send(404,'Нет страницы')
      const body=fs.readFileSync(page[0])
      res.writeHead(200,{'Content-Length':body.length,'Content-Type':page[1]+'; charset=utf-8'})
      return res.end(body)
    }
    const read=()=>{
      const current=JSON.parse(fs.readFileSync(file,'utf8'))
      validate(current)
      return current
    }
    if(req.method=='GET') return send(200,read())
    if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)
      return send(403,'Сохранение разрешено только из журнала')
    if(req.method!='PUT'){
      res.setHeader('Allow','GET, PUT')
      return send(405,'Метод не поддерживается')
    }
    if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||''))return send(415,'Ожидался JSON')
    if(+req.headers['content-length']>8000000)return send(413,'Запрос превышает 8 МБ')
    let raw=''
    req.setEncoding('utf8')
    for await(const part of req){
      raw+=part
      if(raw.length>2000000) return send(413,'Журнал слишком большой')
    }
    let data
    try{data=JSON.parse(raw)}catch{return send(400,'Не удалось прочитать JSON')}
    try{validate(data)}catch(e){return send(400,e.message)}
    if(data.rev!==read().rev) return send(409,'Данные изменились. Обновите страницу.')
    data.rev++
    save(data)
    send(200,data)
  }catch(e){console.error(e);send(500,'Не удалось прочитать или сохранить журнал. Проверьте файл данных, права и свободное место.')}
}).listen(Number(process.env.PORT||3087),process.env.HOST||'127.0.0.1',function(){console.log(this.address().port)})
