import {validate,today,expenses,schedule,matches,order,report,periods,restore,repairsCsv,tasksCsv,csv} from './model.mjs'
const $=q=>document.querySelector(q)
const main=$('main'), dialog=$('dialog'), form=$('dialog form')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const n=v=>v.toLocaleString('ru-RU')
const rub=v=>n(v)+' ₽'
const date=s=>s.split('-').reverse().join('.')
const btn=(a,label,cls='',context='')=>`<button aria-label="${esc((label+' '+context).trim())}" data-action="${a}" class="${cls}">${label}</button>`
let state,save
async function api(data){
  const res=await fetch('/api',data?{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
  const result=await res.json()
  if(!res.ok) throw Error(result)
  return result
}
function task({t,i,days,km,date:d,rank},compact=false){
  const remaining=(amount,unit)=>amount===0?'срок наступил':
    (amount<0?'просрочено на ':'осталось ')+n(Math.abs(amount))+' '+unit
  const left=[t.days&&date(d)+' ('+remaining(days,'дн.')+')',t.distance&&n(t.km+t.distance)+' км ('+remaining(km,'км')+')'].filter(Boolean)
  const steps=[t.days&&n(t.days)+' дн.',t.distance&&n(t.distance)+' км'].filter(Boolean)
  return `<article data-rank="${rank}"><div><small class="${rank<=0?'red':''}">${rank<=0?'Пора пройти ТО':rank<=0.15?'Скоро':'По плану'}</small>
    <h3>${esc(t.name)}</h3>${compact?'':'<p>Последнее ТО: '+date(t.date)+' · '+n(t.km)+' км<br>Интервал: '+steps.join(' или ')+'</p>'}${left.join('<br>')}<progress aria-label="Пройденная доля интервала" max="100" value="${Math.round(100*(1-Math.max(0,rank)))}"></progress></div>
    ${compact?'<a href="#tasks">Все ТО ↓</a>':'<div>'+btn('task:'+i,'Изменить','',t.name)+btn('done:'+i,'Выполнено','',t.name)+btn('remove:'+i,'Удалить','',t.name)+'</div>'}</article>`
}
let noticeTimer
function notify(message){
  $('#notice').textContent=message
  clearTimeout(noticeTimer)
  noticeTimer=setTimeout(()=>$('#notice').textContent='',3500)
}
function download(name,text,type){
  const url=URL.createObjectURL(new Blob([text],{type}))
  const link=document.createElement('a')
  link.download=name
  link.href=url
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function filterHistory(){
  const filters=Object.fromEntries(new FormData($('#filters')))
  const invalid=(filters.from&&filters.to&&filters.from>filters.to)||
    [['low','high'],['min','max']].some(([lo,hi])=>filters[lo]&&filters[hi]&&+filters[lo]>+filters[hi])
  const items=Array.from(document.querySelectorAll('#history article'))
  const entry=item=>({...state.records[item.dataset.index],i:+item.dataset.index})
  items.sort((a,b)=>order(entry(a),entry(b),filters.sort))
  $('#history').append(...items)
  const visible=[]
  for(const item of items){
    item.hidden=!matches(state.records[item.dataset.index],filters)
    if(!item.hidden)visible.push(state.records[item.dataset.index])
  }
  $('#csv').disabled=!visible.length
  $('#csv').onclick=()=>download('repairs-'+today()+'.csv',repairsCsv(visible),'text/csv;charset=utf-8')
  const found=visible.length
  $('#found').textContent=invalid?'Начало диапазона больше конца':'Найдено: '+found+' из '+state.records.length+' · '+rub(expenses(visible)[2])
  const stats=report(visible)
  const metrics=[
    ['Работы',rub(stats.labor)],['Запчасти',rub(stats.parts)]
    ,['Средний чек',rub(stats.mean)]
    ,['Медиана',rub(stats.median)]
    ,['Самый дорогой визит',stats.peak?rub(stats.peak.labor+stats.peak.cost)+' · '+date(stats.peak.date):'—']
    ,['Доля запчастей',stats.share+' %']
    ,['Дней с работами',n(stats.visits)]
    ,['Между визитами',stats.gap===null?'—':stats.gap+' дн.']
    ,['Разница пробега',n(stats.span)+' км']
    ,['На 1 000 км выборки',stats.perThousand===null?'—':rub(stats.perThousand)]
    ,['Период',stats.range.map(date).join(' — ')]
    ,['В месяц за период',rub(stats.monthly)]
  ]
  $('#report dl').innerHTML=metrics.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')
  const groups=periods(visible,+$('#period').value)
  $('#summaryCsv').onclick=()=>download('expenses-'+today()+'.csv',csv([['Период','Расходы, ₽'],...groups]),'text/csv;charset=utf-8')
  const max=Math.max(1,...groups.map(g=>g[1]))
  $('#chart').innerHTML=groups.map(([k,v])=>`<label class="bar">${k}<meter max="${max}" value="${v}"></meter>${rub(v)}</label>`).join('')
  $('#report').hidden=!found
  $('#empty').hidden=!state.records.length||found>0
}
function render(){
  const selectedUrgency=$('#urgency')?.value||''
  const previous=$('#filters')?new FormData($('#filters')):[]
  const {car:c,records,sample}=state
  const queue=schedule(state)
  main.innerHTML=`
    ${sample?'<aside>Вымышленные данные. При переходе на свою машину примеры будут удалены. '+btn('fresh','Начать свой журнал')+'</aside>':''}
    <div class="row"><h1>Моя машина</h1>${btn('repair','＋ Добавить запись','primary')}</div>
    <div class="grid"><section class="car">
      <svg viewBox="0 0 400 180" aria-hidden="true">
      <path fill="#385359" d="M0 140L115 50 150 85 245 12 400 127V180H0Z"/>
      <path fill="#547171" d="M0 160L160 85 203 112 315 47 400 97V180H0Z"/>
      <ellipse cx="215" cy="152" rx="175" ry="10" fill="#19232b"/>
      <path fill="#d3e2e0" d="M42 129L48 87 69 84 100 54Q165 43 219 54L285 91Q369 98 377 118L380 140H43Z"/>
      <path fill="#24333c" d="M72 88L106 60H151V89ZM160 60H215L265 91 160 89Z"/>
      <path stroke="#84969f" fill="none" d="M52 104H366M154 94V130H269V95"/>
      <path stroke="#ec6541" stroke-width="9" d="M47 98H80"/>
      <path stroke="#efffa2" stroke-width="8" d="M335 106L373 113"/>
      ${[107,310].map(x=>`<circle cx="${x}" cy="134" r="26" fill="#14202b"/><circle cx="${x}" cy="134" r="14" fill="#82929c" stroke="#fff" stroke-width="3"/>`).join('')}
      </svg>
      <small>${c.year} ГОД</small><h2>${esc(c.brand)} ${esc(c.model)}</h2><b>${n(c.km)} км</b><br>${btn('car','Изменить карточку')}</section>
      <section><h2>Ближайшее ТО</h2>${queue.length?task(queue[0],true):btn('task','Создать напоминание')}</section></div>
    <div class="stats">${expenses(records).map((v,i)=>`<section><span>${['За месяц','За год','За всё время'][i]}</span><b>${rub(v)}</b></section>`).join('')}</div>
    <div id="tools"><button id="print">Печать</button>
<button id="plan">План ТО CSV</button>
<button id="backup">Скачать копию JSON</button><button id="restore">Загрузить копию</button><input id="file" type="file" accept=".json" hidden><span id="fileError" role="alert"></span></div>
    <section id="history" tabindex="-1"><h2>История ремонта · ${records.length}</h2>
    <form id="filters"><input name="q" id="search" type="search" aria-label="Поиск по истории" placeholder="Поиск по работам, запчастям и датам">
    <div class="filters"><label>С даты<input type="date" name="from"></label><label>По дату<input type="date" name="to"></label>
    
<label>От, км<input type="number" min="0" name="low"></label><label>До, км<input type="number" min="0" name="high"></label>
    
<label>От, ₽<input type="number" min="0" name="min"></label><label>До, ₽<input type="number" min="0" name="max"></label>
    
<label>Оплата<select name="paid"><option value="">Любая</option><option value="yes">С расходами</option><option value="no">Без затрат</option></select></label>
    
<label>Запчасти<select name="parts"><option value="">Все визиты</option><option value="yes">С деталями</option><option value="no">Без деталей</option></select></label>
    
<label>Порядок<select name="sort"><option value="">Сначала новые</option><option value="old">Сначала старые</option><option value="expensive">Сначала дорогие</option>
<option value="km">По пробегу</option>
</select></label>
<button type="reset">Сбросить фильтры</button>
</div></form>
    <button id="csv">Скачать выборку CSV</button>
    <div id="found" role="status"></div>
    <details id="report"><summary>Статистика выборки</summary><dl></dl><label>Сгруппировать<select id="period"><option value="7">По месяцам</option><option value="4">По годам</option></select></label><button id="summaryCsv">Итоги CSV</button>
<div id="chart"></div></details>
    <p id="empty" hidden>Ничего не найдено</p>
    ${records.map((r,i)=>({...r,i})).map(r=>`
      <article data-index="${r.i}"><div>${date(r.date)}　·　${n(r.km)} км<h3>${esc(r.issue)}</h3>
      Работы — ${esc(r.work)} · ${rub(r.labor)}<br>Запчасти — ${esc(r.parts||'нет')} · ${rub(r.cost)}</div>
      <div><b>${rub(r.labor+r.cost)}</b>${btn('repair:'+r.i,'Изменить','',r.issue+' '+date(r.date))+btn('repeat:'+r.i,'Повторить','',r.issue)+btn('erase:'+r.i,'Удалить','',r.issue+' '+date(r.date))}</div></article>`).join('')||'<p>Добавьте первый ремонт, чтобы начать учитывать расходы.</p>'+btn('repair','Записать ремонт')}</section>
    <section id="tasks" tabindex="-1"><div class="row"><h2>Обслуживание · ${queue.length}</h2>${btn('task','＋ Напоминание')}</div>
    <p>Пора пройти: ${queue.filter(x=>x.rank<=0).length} · Скоро: ${queue.filter(x=>x.rank>0&&x.rank<=0.15).length}</p>
    Срок наступит по первому из двух условий. В скобках указан остаток.
    <label>Показать<select id="urgency"><option value="">Все напоминания</option><option value="due">Пора пройти</option><option value="near">В пределах 15% интервала</option></select></label>
    <p id="noTasks" hidden>По этому условию напоминаний нет.</p>
    ${queue.map(x=>task(x)).join('')||'<p>Напоминаний пока нет. Добавьте первое ТО, чтобы увидеть его срок.</p>'}</section>`
  for(const [k,v] of previous)$('#filters').elements.namedItem(k).value=v
  $('#print').onclick=()=>window.print()
  $('#plan').onclick=()=>download('plan-'+today()+'.csv',tasksCsv(state),'text/csv;charset=utf-8')
  $('#backup').onclick=()=>download('journal-'+today()+'.json',JSON.stringify(state,null,2),'application/json')
  $('#restore').onclick=()=>$('#file').click()
  $('#file').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    e.target.value=''
    try{
      $('#fileError').textContent=''
      if(file.size>12000000)throw Error('Файл превышает 12 МБ')
      const data=restore(await file.text(),state.rev)
      const description=[data.car.brand+' '+data.car.model+' · '+data.car.year,
        n(data.car.km)+' км','Ремонтов: '+data.records.length+', напоминаний: '+data.tasks.length,
        data.sample?'Демонстрационные данные':'Личный журнал',
        'Заменить текущий журнал? Несохранённые в копии записи будут потеряны.']
      if(!confirm(description.join('\n')))return
      state=await api(data)
      render()
    }catch(error){$('#fileError').textContent=error.message}
  }
  $('#urgency').onchange=()=>{
    const mode=$('#urgency').value
    let visible=0
    for(const node of main.querySelectorAll('#tasks article')){
      node.hidden=mode==='due'?node.dataset.rank>0:mode==='near'?node.dataset.rank>0.15:false
      if(!node.hidden)visible++
    }
    $('#noTasks').hidden=visible>0||!queue.length
  }
  $('#urgency').value=selectedUrgency
  $('#urgency').onchange()
  $('#period').onchange=filterHistory
  $('#filters').oninput=filterHistory
  $('#filters').onreset=()=>queueMicrotask(filterHistory)
  $('#filters').onsubmit=e=>e.preventDefault()
  filterHistory()
}
const number=(key,label)=>[key,label,'number']
const base=[['date','Дата','date'],number('km','Пробег, км')]
const fields={
  car:[['brand','Марка'],['model','Модель'],number('year','Год выпуска'),number('km','Пробег, км')],
  repair:[...base,['issue','Неисправность или причина'],['work','Выполненные работы'],number('labor','Цена работ, ₽'),['parts','Запчасти (если были)'],number('cost','Цена запчастей, ₽')],
  task:[['name','Название ТО'],...base,number('days','Интервал, дней'),number('distance','Интервал, км')]
}
main.onclick=e=>{
  if(!e.target.dataset.action)return
  const [a,id]=e.target.dataset.action.split(':')
  const source=structuredClone(state)
  const group=a==='fresh'?'car':a==='done'?'task':a==='repeat'?'repair':a
  const key=group==='task'?'tasks':'records'
  const initial={date:today(),km:source.car.km,cost:0,labor:0,days:0,distance:0}
  const obj=a==='fresh'?{}:group==='car'?source.car:id===undefined?initial:{...source[key][id]}
  if(a==='repeat')Object.assign(obj,{date:today(),km:source.car.km})
  if(a==='done')Object.assign(obj,{date:today(),km:source.car.km})
  $('dialog h2').textContent=({car:'Карточка машины',fresh:'Начать свой журнал',repeat:'Повторить ремонт',repair:'Запись о ремонте',task:'Напоминание',done:'Отметить ТО',remove:'Удалить напоминание?',erase:'Удалить запись о ремонте?'})[a]
  $('dialog section').innerHTML=a==='erase'?esc(source.records[id].issue)+' · '+date(source.records[id].date)+' · '+rub(source.records[id].labor+source.records[id].cost)+'<p>Запись исчезнет из истории и расчёта расходов. Показание одометра сохранится.</p>':a==='remove'?esc(source.tasks[id].name)+'<p>Будущие сроки для этого ТО больше не появятся. История ремонтов останется.</p>':
    (group==='task'?'Укажите дату и пробег последнего ТО. Ноль отключает один из интервалов.':a==='fresh'?'После сохранения все демозаписи будут удалены.':'')+
    fields[group].map(([key,label,type='text'])=>`<label>${label}<input name="${key}" type="${type}" value="${esc(obj[key]??'')}" ${key==='parts'?'':'required'} ${type==='number'?'min="0" max="9999999"':type==='date'?'max="'+today()+'"':'maxlength="500"'}></label>`).join('')
  const destructive=['remove','erase'].includes(a)
  $('dialog .primary').textContent=destructive?'Удалить':a==='done'?'Подтвердить ТО':'Сохранить'
  $('dialog .primary').classList.toggle('danger',destructive)
  save=()=>{
    const s=structuredClone(source), c=s.car, list=s[key]
    if(a==='erase'||a==='remove'){
      const key=a==='erase'?'records':'tasks'
      s[key]=state[key].filter((_,i)=>i!==Number(id))
    }
    else{
      for(const field of form.querySelectorAll('input[name]'))obj[field.name]=field.type==='number'?field.valueAsNumber:field.value.trim()
      if(a==='car') s.car=obj
      else if(a==='fresh') Object.assign(s,{sample:false,car:obj,tasks:[],records:[]})
      else if(group!=='car'){
        list[a==='repeat'?list.length:id??list.length]=obj
        if(a==='done'&&$('#logDone').checked){
          s.records.push({date:obj.date,km:obj.km,issue:'Плановое ТО',work:obj.name,parts:$('#serviceParts').value.trim(),cost:+$('#serviceCost').value,labor:+$('#serviceLabor').value})
        }
        c.km=Math.max(c.km,obj.km)
      }
    }
    return s
  }
  $('dialog [role=alert]').textContent=''
  const year=form.elements.namedItem('year')
  if(year){
    year.min='1886'
    year.max=String(new Date().getFullYear()+1)
  }
  if(a==='car'){
    const floor=[...source.tasks,...source.records].reduce((v,r)=>Math.max(v,r.km),0)
    form.elements.namedItem('km').min=String(floor)
    form.elements.namedItem('km').after('Минимум по записям: '+n(floor)+' км')
  }
  if(group==='task'){
    const presets=document.createElement('div')
    presets.textContent='Быстрый выбор: '
    for(const [days,km] of [[180,0],[365,10000],[0,15000]]){
      const button=document.createElement('button')
      button.type='button'
      button.textContent=[days&&days+' дн.',km&&n(km)+' км'].filter(Boolean).join(' / ')
      button.onclick=()=>{
        form.elements.namedItem('days').value=days
        form.elements.namedItem('distance').value=km
        form.elements.namedItem('days').dispatchEvent(new Event('input'))
      }
      presets.append(button)
    }
    $('dialog section').append(presets)
    const preview=document.createElement('output')
    $('dialog section').append(preview)
    const updateDeadline=()=>{
      const values=Object.fromEntries(new FormData(form))
      const task={date:values.date,days:+values.days,distance:+values.distance,km:+values.km}
      preview.textContent=''
      if(!task.date||task.date.length!==10||task.days>36500||task.days<0||!Number.isFinite(task.days)||!(task.days||task.distance))return
      const [next]=schedule({tasks:[task],car:source.car})
      preview.textContent='Следующее ТО: '+[task.days&&date(next.date),task.distance&&n(task.km+task.distance)+' км'].filter(Boolean).join(' или ')
    }
    for(const field of form.querySelectorAll('input'))field.addEventListener('input',updateDeadline)
    updateDeadline()
  }
  if(group==='task'){
    const days=form.elements.namedItem('days')
    const km=form.elements.namedItem('distance')
    days.max='36500'
    const update=()=>days.setCustomValidity(days.valueAsNumber||km.valueAsNumber?'':'Задайте интервал в днях или километрах')
    days.oninput=km.oninput=update
    update()
  }
  if(a==='done'){
    const label=document.createElement('label')
    label.innerHTML='<input type="checkbox" id="logDone"> Записать выполненное ТО в историю'
    const invoice=document.createElement('div')
    invoice.hidden=true
    invoice.innerHTML='<label>Работы, ₽<input type="number" min="0" max="9999999" value="0" id="serviceLabor"></label><label>Запчасти<input id="serviceParts" maxlength="500"></label><label>Детали, ₽<input id="serviceCost" type="number" min="0" max="9999999" value="0"></label>'
    $('dialog section').append(label,invoice)
    $('#logDone').onchange=()=>{
      invoice.hidden=!$('#logDone').checked
      for(const field of invoice.querySelectorAll('input'))field.disabled=invoice.hidden
    }
  }
  if(group==='repair'){
    const output=document.createElement('output')
    $('dialog section').append(output)
    const update=()=>{
      const amount=['labor','cost'].reduce((sum,name)=>sum+(form.elements.namedItem(name).valueAsNumber||0),0)
      output.textContent='Итого: '+rub(amount)
    }
    for(const name of ['labor','cost'])form.elements.namedItem(name).oninput=update
    update()
  }
  if(group==='repair'||group==='task'){
    const reading=form.elements.namedItem('km')
    const hint=document.createElement('span')
    reading.after(hint)
    reading.oninput=()=>{
      hint.textContent=reading.valueAsNumber>source.car.km?'Одометр машины обновится при сохранении':''
    }
    reading.oninput()
  }
  for(const field of form.querySelectorAll('input[type=text][required]')){
    field.oninput=()=>field.setCustomValidity(field.value&&!field.value.trim()?'Поле состоит из пробелов':'')
  }
  for(const field of form.querySelectorAll('input[type=number]')){
    field.inputMode='numeric'
    field.onfocus=()=>{if(field.value==='0')field.select()}
  }
  dialog.dataset.origin=e.target.dataset.action
  dialog.showModal()
  const focus=form.querySelector('input')||$('#cancel')
  focus.focus()
}
$('#cancel').onclick=()=>dialog.close()
form.onsubmit=async e=>{
  e.preventDefault()
  const previousAction=dialog.dataset.origin
  const submit=$('form .primary')
  if(submit.disabled)return
  submit.disabled=true
  $('#cancel').disabled=true
  form.setAttribute('aria-busy','true')
  dialog.oncancel=event=>event.preventDefault()
  try{
    const next=save()
    validate(next)
    state=await api(next)
    dialog.close()
    render()
    notify('Изменения сохранены')
    const target=Array.from(main.querySelectorAll('button')).find(b=>b.dataset.action===previousAction)
    const fallback=previousAction.startsWith('erase')?'repair':'task'
    ;(target||main.querySelector('[data-action="'+fallback+'"]'))?.focus({preventScroll:true})}
  catch(err){
    const alert=$('dialog [role=alert]')
    alert.textContent=err.message
    alert.focus()
  }
  finally{
    dialog.oncancel=null
    submit.disabled=false
    $('#cancel').disabled=false
    form.removeAttribute('aria-busy')
  }
}
try{state=await api();render()}catch(err){main.textContent=err.message}
let renderedDay=today()
setInterval(()=>{
  if(!dialog.open&&state&&renderedDay!==today()){
    renderedDay=today()
    render()
  }
},60000)


