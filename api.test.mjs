import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import fs from 'node:fs'

test('Сохранение при перезапуске и защита от устаревшей версии',async()=>{
  fs.mkdirSync('data',{recursive:true})
  const dir=fs.mkdtempSync('data/test-')
  let child
  async function start(){
    child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0',HOST:'127.0.0.1',DATA_DIR:dir}})
    const [port]=await once(child.stdout,'data')
    return 'http://127.0.0.1:'+String(port).trim()+'/api'
  }
  async function stop(){
    if(child.exitCode===null&&child.signalCode===null){
      const ended=once(child,'exit')
      child.kill()
      await ended
    }
  }
  try{
    const url=await start()
    const state=await (await fetch(url)).json()
    const put=()=>fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(state)})
    state.car.km=-1
    assert.equal((await put()).status,400)
    state.car.km=70000
    assert.equal((await put()).status,200)
    assert.equal((await put()).status,409)
    await stop()
    const saved=await (await fetch(await start())).json()
    assert.deepEqual(saved,{...state,rev:1})
  }finally{
    await stop()
    fs.rmSync(dir,{recursive:true})
  }
})
