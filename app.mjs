import {validate,rangeFor,today,expenses,schedule,matches,order,report,shopTotals,periods,restore,repairsCsv,tasksCsv,csv} from './model.mjs'
const $=q=>document.querySelector(q)
const main=$('main'), dialog=$('dialog'), form=$('dialog form')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const n=v=>v.toLocaleString('ru-RU')
const rub=v=>n(v)+' ₽'
const date=s=>s.split('-').reverse().join('.')
const btn=(a,label,cls='',context='')=>`<button aria-label="${esc((label+' '+context).trim())}" data-action="${a}" class="${cls}">${label}</button>`
let state,save
async function api(data){
  let res
  try{res=await fetch('/api',{signal:AbortSignal.timeout(20000),...(data?{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})})}
  catch{throw Error('Нет соединения с сервером. Проверьте запуск «Пробега» и повторите попытку.')}
  let result
  try{result=await res.json()}catch{throw Error('Сервер вернул ответ в неизвестном формате. Проверьте адрес журнала.')}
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
  if($('#history').dataset.order!==filters.sort){
    const entries=new Map(items.map(item=>[item,entry(item)]))
    items.sort((a,b)=>order(entries.get(a),entries.get(b),filters.sort))
    $('#history').append(...items)
    $('#history').dataset.order=filters.sort
  }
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
  const groups=$('#period').value==='shop'?shopTotals(visible):periods(visible,+$('#period').value)
  $('#summaryCsv').onclick=()=>download('expenses-'+today()+'.csv',csv([[$('#period').value==='shop'?'Мастерская':'Период','Расходы, ₽'],...groups]),'text/csv;charset=utf-8')
  const max=Math.max(1,...groups.map(g=>g[1]))
  $('#chart').innerHTML=groups.map(([k,v])=>`<label class="bar">${esc(k)}<meter max="${max}" value="${v}"></meter>${rub(v)}</label>`).join('')
  $('#report').hidden=!found
  $('#empty').hidden=!state.records.length||found>0
}
const crestaArt=`<svg class="cresta-art" viewBox="0 0 1000 330" role="img" aria-label="Toyota Cresta X90 в профиль, серый металлик Тайфун">
  <defs>
    <linearGradient id="typhoon" x2="0" y2="1">
      <stop stop-color="#e3e6e7"/><stop offset=".053" stop-color="#a7b9c9"/>
      <stop offset=".34" stop-color="#8097ac"/><stop offset=".425" stop-color="#c0d0dd"/>
      <stop offset=".463" stop-color="#a3b6c8"/><stop offset=".55" stop-color="#8299af"/>
      <stop offset=".77" stop-color="#566e84"/><stop offset=".8" stop-color="#8ca0b2"/>
      <stop offset=".95" stop-color="#52687b"/><stop offset="1" stop-color="#252d34"/>
    </linearGradient>
    <linearGradient id="glass" x2=".28" y2="1">
      <stop stop-color="#667681"/><stop offset=".52" stop-color="#2a3a47"/><stop offset="1" stop-color="#101c26"/>
    </linearGradient>
    <linearGradient id="chrome" x2=".43" y2="1">
      <stop stop-color="#fafafa"/><stop offset=".37" stop-color="#969fa8"/><stop offset=".64" stop-color="#515965"/><stop offset="1" stop-color="#d3d8dc"/>
    </linearGradient>
    <radialGradient id="rubber">
      <stop offset=".62" stop-color="#030609"/><stop offset=".76" stop-color="#202328"/><stop offset=".94" stop-color="#0e1114"/><stop offset="1" stop-color="#05080a"/>
    </radialGradient>
    <radialGradient id="shadow"><stop stop-color="#030b10"/><stop offset="1" stop-color="#030b10" stop-opacity="0"/></radialGradient>
    <path id="spoke" d="M-5-7l-4-31 6-2 4 25 6-24 5 2-6 31Z" fill="url(#chrome)" stroke="#424c55" stroke-width=".8"/>
    <g id="wheel">
      <circle r="63" fill="url(#rubber)"/><circle r="56" fill="none" stroke="#262930"/>
      <circle r="44" fill="url(#chrome)" stroke="#07090b" stroke-width="2"/>
      <circle r="39" fill="#12171e" stroke="#fff" stroke-width="1.2"/>
      <circle r="31" fill="#465057" stroke="#2d333b" stroke-width="3"/>
      <path d="M18-19Q35-16 32 9L22 14Z" fill="#949ca0"/>
      <use href="#spoke" transform="rotate(0)"/><use href="#spoke" transform="rotate(36)"/><use href="#spoke" transform="rotate(72)"/><use href="#spoke" transform="rotate(108)"/><use href="#spoke" transform="rotate(144)"/><use href="#spoke" transform="rotate(180)"/><use href="#spoke" transform="rotate(216)"/><use href="#spoke" transform="rotate(252)"/><use href="#spoke" transform="rotate(288)"/><use href="#spoke" transform="rotate(324)"/>
      <circle r="13" fill="url(#chrome)" stroke="#353c42"/>
      <circle cy="-9" r="2" fill="#20282e" transform="rotate(0)"/><circle cy="-9" r="2" fill="#20282e" transform="rotate(72)"/><circle cy="-9" r="2" fill="#20282e" transform="rotate(144)"/><circle cy="-9" r="2" fill="#20282e" transform="rotate(216)"/><circle cy="-9" r="2" fill="#20282e" transform="rotate(288)"/>
      <circle r="5" fill="#38424c" stroke="#d1d6d7"/>
    </g>
  </defs>
  <ellipse cx="505" cy="295" rx="490" ry="32" fill="url(#shadow)"/>
  <path d="M75 224L891 214 864 268 163 267Z" fill="#060c12"/>
  <path d="M48 241H82V250H48Z" fill="url(#chrome)"/>
  <path fill="url(#typhoon)" stroke="#1b252e" stroke-width="2" d="M31 178L36 129Q39 119 58 118L168 112Q187 111 209 98L307 46Q332 32 364 30Q455 21 531 33Q558 36 585 54L706 132Q856 137 945 160Q963 165 968 178L970 205Q981 213 972 242L963 258L863 264Q860 224 848 205C820 160 744 164 727 218L719 266L316 265Q312 217 296 199C257 157 183 177 177 233L173 260L55 247Q29 244 27 226L25 191Z"/>
  <path d="M39 130L179 124 236 120 704 133Q880 141 955 169L698 148 176 135 36 143" fill="#bec3c5" opacity=".45"/>
  <path d="M178 115L311 45Q334 34 365 31L334 41 221 116Z" fill="#43505a"/>
  <path d="M194 112L309 49 270 78 222 111Z" fill="#a2afb3"/>
  <path d="M228 122L315 54Q335 40 371 38Q464 30 529 40Q553 43 578 59L691 135Z" fill="#111a21" stroke="url(#chrome)" stroke-width="4"/>
  <path d="M250 115L321 59Q340 46 371 45L422 43 418 120Z M448 43Q518 41 546 53Q568 62 660 127L443 121Z" fill="url(#glass)"/>
  <path fill="#899ca8" opacity=".16" d="M255 115L338 51 387 45 314 117ZM363 119L416 58 413 120ZM450 45L526 49 461 122H444Z"/>
  <path d="M310 66L298 118M432 41L428 122M545 50L660 128" fill="none" stroke="#151e25" stroke-width="5"/>
  <path d="M229 124L689 137" stroke="#f4f6f7" stroke-width="2"/>
  <path d="M312 57Q244 114 242 126L238 163Q307 182 328 250L634 251Q652 223 651 149L657 136M431 40L428 122Q419 145 426 250M651 147L958 171M35 147L240 144 650 150" fill="none" stroke="#303b44" stroke-width="1.7"/>
  <path d="M40 151L645 153 951 174" fill="none" stroke="#dfe4e6" stroke-width="1.6" opacity=".7"/>
  <path d="M30 193L181 199M311 205L722 211M854 213L971 212" stroke="#333940" stroke-width="10"/>
  <path d="M30 191L181 197M311 203L722 209M854 211L971 210" stroke="url(#chrome)" stroke-width="4"/>
  <path d="M322 256L714 257M41 237L166 250M868 256L961 251" stroke="#b6bcc0" stroke-width="2"/>
  <path d="M175 232C185 152 300 148 315 230M720 233C732 152 847 152 862 233" stroke="#b0b5b8" stroke-width="2.7" fill="none"/>
  <path d="M32 139L95 140 87 169 31 172Z" fill="#741d28" stroke="#35242a" stroke-width="2"/>
  <path d="M35 142H91L88 150H34Z" fill="#ea4b3b"/><path d="M33 154H88L87 158H33Z" fill="#fcb177"/>
  <path d="M894 169L964 176 968 199 910 194Z" fill="#dbe3e6" stroke="#34404b" stroke-width="2"/>
  <path d="M895 170L922 173 931 195 910 193Z" fill="#d99442"/>
  <path d="M901 175L960 181" stroke="white" stroke-width="3"/>
  <path d="M920 231L971 226 965 239 922 241Z" fill="#303941"/><path d="M926 232L946 231 944 238H927Z" fill="#d8dfe0"/>
  <rect x="686" y="169" width="17" height="6" rx="3" fill="#ffb356" stroke="#54575b"/>
  <rect x="123" y="153" width="35" height="28" rx="5" fill="none" stroke="#505962"/>
  <path d="M647 135L602 130Q594 128 598 116Q618 107 637 119L644 128Z" fill="url(#typhoon)" stroke="#1b252e" stroke-width="2"/>
  <path d="M602 119Q618 114 633 121" stroke="#d0d5d9" stroke-width="2" fill="none"/>
  <g fill="url(#chrome)" stroke="#41474e" stroke-width="2">
    <rect x="263" y="152" width="36" height="9" rx="4"/><rect x="450" y="157" width="36" height="9" rx="4"/>
  </g>
  <use href="#wheel" x="245" y="242"/><use href="#wheel" x="791" y="242"/>
</svg>`

function render(){
  const grouping=$('#period')?.value||'7'
  const reportOpen=$('#report')?.open||false
  const selectedUrgency=$('#urgency')?.value||''
  const previous=$('#filters')?new FormData($('#filters')):[]
  const {car:c,records,sample}=state
  const personalDemo=sample&&c.brand==='Mazda'&&c.model==='CX-5'&&c.year===2020
  const isCresta=personalDemo||(/^toyota$/i.test(c.brand)&&/^cresta[ -]?x90$/i.test(c.model))
  const queue=schedule(state)
  main.innerHTML=`
    ${sample?'<aside>История, расходы и план ТО — примеры. При создании журнала они будут удалены. '+btn('fresh','Начать свой журнал')+'</aside>':''}
    <div class="row"><h1>Моя машина</h1>${btn('repair','＋ Добавить запись','primary')}</div>
    <div class="grid">${isCresta?`<section class="car cresta">
        <div class="crestTop"><h2>Toyota Cresta <span>X90</span></h2></div>
        <div class="motor">Свап · 2,0 л BEAMS</div>
        ${crestaArt}
        <div class="crestFoot">
          <div><small>ТАЙФУН · 616</small><div>${personalDemo?'Год и пробег не указаны':c.year+' · '+n(c.km)+' км'}</div></div>
          ${personalDemo?btn('fresh','Указать данные'):btn('car','Изменить карточку')}
        </div></section>`:`<section class="car">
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
      <small>${c.year} ГОД</small><h2>${esc(c.brand)} ${esc(c.model)}</h2><b>${n(c.km)} км</b><br>${btn('car','Изменить карточку')}</section>`}
      <section><h2>Ближайшее ТО</h2>${queue.length?task(queue[0],true):btn('task','Создать напоминание')}</section></div>
    <div class="stats">${expenses(records).map((v,i)=>`<section><span>${['За месяц','За год','За всё время'][i]}</span><b>${rub(v)}</b></section>`).join('')}</div>
    <div id="tools"><button id="print">Печать</button>
<button id="plan">План ТО CSV</button>
<button id="backup">Скачать копию JSON</button><button id="restore">Загрузить копию</button><input id="file" type="file" accept=".json" hidden><span id="fileError" role="alert"></span></div>
    <section id="history" tabindex="-1"><h2>История ремонта · ${records.length}</h2>
    <form id="filters"><input name="q" id="search" type="search" aria-label="Поиск по истории" placeholder="Поиск по работам, запчастям и датам">
    <div id="ranges"><button type="button" value="week">Эта неделя</button><button type="button" value="all">Любые даты</button><button type="button" value="quarter">Этот квартал</button><button type="button" value="rolling">30 дней</button><button type="button" value="month">Этот месяц</button><button type="button" value="previous">Прошлый месяц</button><button type="button" value="year">Этот год</button></div>
    <div class="filters"><label>С даты<input type="date" name="from"></label><label>По дату<input type="date" name="to"></label>
    
<label>От, км<input type="number" min="0" name="low"></label><label>До, км<input type="number" min="0" name="high"></label>
    
<label>От, ₽<input type="number" min="0" name="min"></label><label>До, ₽<input type="number" min="0" name="max"></label>
    
<label>Оплата<select name="paid"><option value="">Любая</option><option value="yes">С расходами</option><option value="no">Без затрат</option></select></label>
    
<label>Запчасти<select name="parts"><option value="">Все визиты</option><option value="yes">С деталями</option><option value="no">Без деталей</option></select></label>
    
<label>Гарантия<select name="guarantee"><option value="">Все</option><option value="active">Действует</option><option value="expired">Истекла</option><option value="none">Нет срока</option></select></label>
<label>Документы<select name="paper"><option value="">Все</option><option value="has">Есть заказ-наряд</option><option value="missing">Нет номера</option></select></label>
<label>Тип затрат<select name="kind"><option value="">Все</option><option value="work">Только работы</option><option value="parts">Только детали</option><option value="both">Оба вида</option></select></label>
<label>Порядок<select name="sort"><option value="">Сначала новые</option><option value="old">Сначала старые</option><option value="expensive">Сначала дорогие</option>
<option value="cheap">Сначала недорогие</option>
<option value="partsFirst">Дорогие детали</option>
<option value="laborFirst">Дорогие работы</option>
<option value="expires">Конец гарантии</option>
<option value="km">По пробегу</option>
</select></label>
<button type="reset">Сбросить фильтры</button>
</div></form>
    <button id="csv">Скачать выборку CSV</button>
    <div id="found" role="status"></div>
    <details id="report"><summary>Статистика выборки</summary><dl></dl><label>Сгруппировать<select id="period"><option value="7">По месяцам</option><option value="4">По годам</option><option value="shop">По мастерским</option></select></label><button id="summaryCsv">Итоги CSV</button>
<div id="chart"></div></details>
    <p id="empty" hidden>Ничего не найдено</p>
    ${records.map((r,i)=>({...r,i})).map(r=>`
      <article data-index="${r.i}"><div>${date(r.date)}　·　${n(r.km)} км<h3>${esc(r.issue)}</h3>
      ${r.shop?'Мастерская: '+esc(r.shop)+'<br>':''}
      ${r.invoice?'Номер заказ-наряда: '+esc(r.invoice)+'<br>':''}
      ${r.partNo?'Артикул детали: '+esc(r.partNo)+'<br>':''}
      ${r.note?'Заметка о ремонте: '+esc(r.note)+'<br>':''}
      ${r.warranty?'Гарантия до '+date(r.warranty)+(r.warranty<today()?' (истекла)':'')+'<br>':''}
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
      const version=state.rev
      const data=restore(await file.text(),version)
      if(state.rev!==version)throw Error('Журнал изменился. Выберите копию повторно.')
      const description=[data.car.brand+' '+data.car.model+' · '+data.car.year,
        n(data.car.km)+' км','Ремонтов: '+data.records.length+', напоминаний: '+data.tasks.length,
        data.sample?'Демонстрационные данные':'Личный журнал',
        'Заменить текущий журнал? Несохранённые в копии записи будут потеряны.']
      if(!confirm(description.join('\n')))return
      state=await api(data)
      render()
      notify('Журнал восстановлен из копии')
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
  $('#report').open=reportOpen
  $('#period').value=grouping
  $('#period').onchange=filterHistory
  $('#ranges').onclick=e=>{
    if(e.target.tagName!=='BUTTON')return
    const [from,to]=rangeFor(e.target.value)
    $('#filters').elements.from.value=from
    $('#filters').elements.to.value=to
    filterHistory()
  }
  $('#filters').oninput=filterHistory
  $('#filters').onreset=()=>setTimeout(filterHistory,0)
  $('#filters').onsubmit=e=>e.preventDefault()
  filterHistory()
}
const number=(key,label)=>[key,label,'number']
const base=[['date','Дата','date'],number('km','Пробег, км')]
const optional=['warranty','note','partNo','invoice','shop','parts']
const fields={
  car:[['brand','Марка'],['model','Модель'],number('year','Год выпуска'),number('km','Пробег, км')],
  repair:[...base,['warranty','Гарантия до (если есть)','date'],['note','Заметка о ремонте (необязательно)'],['partNo','Артикул детали (необязательно)'],['invoice','Номер заказ-наряда (необязательно)'],['shop','Мастерская (необязательно)'],['issue','Неисправность или причина'],['work','Выполненные работы'],number('labor','Цена работ, ₽'),['parts','Запчасти (если были)'],number('cost','Цена запчастей, ₽')],
  task:[['name','Название ТО'],...base,number('days','Интервал, дней'),number('distance','Интервал, км')]
}
main.onclick=e=>{
  if(!e.target.dataset.action)return
  const [a,id]=e.target.dataset.action.split(':')
  const source=structuredClone(state)
  const group=a==='fresh'?'car':a==='done'?'task':a==='repeat'?'repair':a
  const key=group==='task'?'tasks':'records'
  const initial={date:today(),km:source.car.km,cost:0,labor:0,days:0,distance:0}
  const obj=a==='fresh'?{brand:'Toyota',model:'Cresta X90'}:group==='car'?source.car:id===undefined?initial:{...source[key][id]}
  if(a==='repeat')Object.assign(obj,{date:today(),km:source.car.km,invoice:'',note:'',warranty:''})
  if(a==='done')Object.assign(obj,{date:today(),km:source.car.km})
  $('dialog h2').textContent=({car:'Карточка машины',fresh:'Начать свой журнал',repeat:'Повторить ремонт',repair:'Запись о ремонте',task:'Напоминание',done:'Отметить ТО',remove:'Удалить напоминание?',erase:'Удалить запись о ремонте?'})[a]
  $('dialog section').innerHTML=a==='erase'?esc(source.records[id].issue)+' · '+date(source.records[id].date)+' · '+rub(source.records[id].labor+source.records[id].cost)+'<p>Запись исчезнет из истории и расчёта расходов. Показание одометра сохранится.</p>':a==='remove'?esc(source.tasks[id].name)+'<p>Будущие сроки для этого ТО больше не появятся. История ремонтов останется.</p>':
    (group==='task'?'Укажите дату и пробег последнего ТО. Ноль отключает один из интервалов.':a==='fresh'?'После сохранения будут удалены ремонты ('+source.records.length+', '+rub(expenses(source.records)[2])+') и напоминания ('+source.tasks.length+').':'')+
    fields[group].map(([key,label,type='text'])=>`<label>${label}<input name="${key}" type="${type}" value="${esc(obj[key]??'')}" ${optional.includes(key)?'':'required'} ${type==='number'?'min="0" max="9999999"':key==='warranty'?'':type==='date'?'max="'+today()+'"':'maxlength="500"'}></label>`).join('')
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
    const shop=form.elements.namedItem('shop')
    const choices=document.createElement('datalist')
    choices.id='shops'
    for(const name of new Set(source.records.map(r=>r.shop).filter(Boolean)))choices.append(new Option(name,name))
    shop.setAttribute('list','shops')
    shop.after(choices)
    const invoice=form.elements.namedItem('invoice')
    const hint=document.createElement('span')
    invoice.after(hint)
    invoice.oninput=()=>{
      hint.textContent=source.records.some((r,i)=>i!==Number(id)&&r.invoice&&r.invoice===invoice.value.trim())?'Такой номер уже есть в истории':''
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
async function loadJournal(){
  main.textContent='Загрузка…'
  try{state=await api();render()}catch(err){
    const retry=document.createElement('button')
    retry.textContent='Повторить загрузку'
    retry.onclick=loadJournal
    main.textContent=err.message
    main.append(retry)
  }
}
loadJournal()
let renderedDay=today()
setInterval(()=>{
  if(!dialog.open&&state&&renderedDay!==today()){
    renderedDay=today()
    render()
  }
},60000)


