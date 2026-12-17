export function today(d=new Date()){
  return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
export function demo(){
  const ago=n=>{const d=new Date();d.setDate(d.getDate()-n);return today(d)}
  const records=[
    {date:ago(0),km:68420,issue:'Скрип при торможении',work:'Замена передних колодок',parts:'Комплект колодок',labor:2400,cost:5600},
    {date:ago(32),km:67000,issue:'Плановое ТО',work:'Замена масла и фильтра',parts:'Масло 5W-30, фильтр',labor:1500,cost:6200},
    {date:ago(120),km:61200,issue:'Слабый обдув',work:'Замена салонного фильтра',parts:'Угольный фильтр',labor:600,cost:1400}]
  return {rev:0,sample:true,car:{brand:'Mazda',model:'CX-5',year:2020,km:68420},records,tasks:[{name:'Перестановка шин',date:ago(80),km:63600,days:90,distance:5000},{name:'Замена масла',date:ago(32),km:67000,days:365,distance:10000}]}
}
function check(ok,msg='Проверьте заполнение полей'){
  if(!ok) throw Error(msg)
}
const clean=x=>typeof x==='string' && x.length<=500 && !/[\x00-\x1f\x7f]/.test(x)
const str=x=>clean(x)&&x.trim().length>0
const num=x=>Number.isInteger(x)&&x>=0&&x<=9999999
export function validate(state){
  check(state && typeof state==='object' && !Array.isArray(state),'Ожидался объект журнала')
  const {car:c,records,tasks,sample}=state
  check(typeof sample==='boolean'&&Array.isArray(records)&&Array.isArray(tasks))
  check(c&&typeof c==='object'&&!Array.isArray(c),'Отсутствует карточка машины')
  check(Number.isSafeInteger(state.rev)&&state.rev>=0&&state.rev<Number.MAX_SAFE_INTEGER-1,'Некорректная версия журнала')
  check(num(c.year)&&c.year>=1886&&c.year<=new Date().getFullYear()+1,'Год выпуска от 1886 до '+(new Date().getFullYear()+1))
  const floor=[...records,...tasks].reduce((max,row)=>num(row?.km)?Math.max(max,row.km):max,0)
  check(num(c.km)&&c.km>=floor,'Пробег машины должен быть целым числом от '+floor+' до 9999999 км')
  check(str(c.brand)&&str(c.model),'Укажите марку и модель машины')
  for(const t of tasks){
    check(t && typeof t==='object'&&!Array.isArray(t),'Повреждено напоминание')
    check(num(t.days)&&t.days<=36500,'Интервал ТО в днях должен быть от 0 до 36500')
    check(num(t.distance),'Интервал ТО в километрах должен быть целым от 0 до 9999999')
    check(str(t.name)&&num(t.km)&&t.km<=c.km&&dateOK(t.date)&&t.date<=today(),'Проверьте исходную дату и пробег ТО')
    check(t.days||t.distance,'Укажите хотя бы один интервал')
  }
  for(const r of records){
    check(r && typeof r==='object'&&!Array.isArray(r),'Повреждена запись ремонта')
    check(r.shop===undefined||clean(r.shop),'Мастерская: до 500 символов')
    check(r.invoice===undefined||clean(r.invoice),'Номер заказ-наряда: до 500 символов')
    check(r.partNo===undefined||clean(r.partNo),'Артикул детали: до 500 символов')
    check(r.note===undefined||clean(r.note),'Заметка о ремонте: до 500 символов')
    check(r.warranty===undefined||r.warranty===''||(dateOK(r.warranty)&&r.warranty>=r.date),'Проверьте срок гарантии')
    check(num(r.labor),'Цена работ должна быть целым числом от 0 до 9999999 ₽')
    check(num(r.cost),'Цена запчастей должна быть целым числом от 0 до 9999999 ₽')
    check(dateOK(r.date),'Несуществующая дата ремонта')
    check(r.date<=today(),'Ремонт не может быть в будущем')
    check(num(r.km),'Пробег ремонта должен быть целым от 0 до 9999999 км')
    check(str(r.issue)&&str(r.work)&&clean(r.parts),'Проверьте причину, работы и запчасти (до 500 символов)')
  }
}
function dateOK(x){
  return typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().startsWith(x)
}
export function expenses(records,day=today()){
  return [7,4,0].map(n=>records.reduce((sum,r)=>sum+(r.date.startsWith(day.slice(0,n))?r.labor+r.cost:0),0))
}

export function schedule({tasks,car},day=today()){
  return tasks.map((t,i)=>{
    const target=new Date(Date.parse(t.date)+t.days*86400000)
    const days=t.days?(target-Date.parse(day))/86400000:Infinity
    const km=t.distance?t.km+t.distance-car.km:Infinity
    const rank=Math.min(days/t.days,km/t.distance)
    return {i,t,days,km,rank,date:target.toISOString().slice(0,10)}
  }).sort((a,b)=>a.rank-b.rank)
}

export function matches(r,f={}){
  if((f.from&&r.date<f.from)||(f.to&&r.date>f.to))return false
  if((f.low&&r.km<+f.low)||(f.high&&r.km>+f.high))return false
  if((f.min&&r.cost+r.labor<+f.min)||(f.max&&r.cost+r.labor>+f.max))return false
  if(f.paid&&(f.paid==='yes')!==Boolean(r.cost+r.labor))return false
  if(f.parts&&(f.parts==='yes')!==Boolean(r.parts.trim()||r.cost))return false
  if(f.guarantee&&f.guarantee!==(!r.warranty?'none':r.warranty>=today()?'active':'expired'))return false
  if(f.paper&&(f.paper==='has')!==Boolean(r.invoice))return false
  if(f.kind&&f.kind!==(r.labor&&r.cost?'both':r.labor?'work':r.cost?'parts':'free'))return false
  const text=[r.issue,r.work,r.parts,r.date.slice(0,7).split('-').reverse().join('.'),r.cost+r.labor,r.note,r.partNo,r.invoice,r.shop,r.date,r.date.split('-').reverse().join('.'),r.km].join(' ').toLowerCase()
  const normalize=s=>s.normalize('NFC').toLowerCase().replaceAll('ё','е')
  const haystack=normalize(text)
  return normalize(f.q||'').trim().split(/\s+/).every(word=>haystack.includes(word))
}

export function order(a,b,key){
  const latest=b.date.localeCompare(a.date)||b.km-a.km||b.i-a.i
  if(key==='old')return -latest
  if(key==='expensive')return b.cost+b.labor-a.cost-a.labor||latest
  if(key==='km')return b.km-a.km||latest
  if(key==='cheap')return a.cost+a.labor-b.cost-b.labor||latest
  if(key==='partsFirst')return b.cost-a.cost||latest
  if(key==='laborFirst')return b.labor-a.labor||latest
  if(key==='expires')return (a.warranty||'9999').localeCompare(b.warranty||'9999')||latest
  return latest
}

export function report(rows){
  const totals={labor:0,parts:0}
  for(const r of rows){
    totals.labor+=r.labor
    totals.parts+=r.cost
  }
  totals.mean=rows.length?Math.round((totals.labor+totals.parts)/rows.length):0
  const prices=rows.map(r=>r.cost+r.labor).sort((a,b)=>a-b)
  const mid=Math.floor(prices.length/2)
  totals.median=prices.length%2?prices[mid]:prices.length?(prices[mid-1]+prices[mid])/2:0
  totals.peak=rows.reduce((best,r)=>!best||best.labor+best.cost<r.labor+r.cost?r:best,null)
  totals.share=Math.round(100*totals.parts/(totals.labor+totals.parts||1))
  const dates=[...new Set(rows.map(r=>r.date))].sort()
  totals.visits=dates.length
  totals.gap=dates.length<2?null:Math.round((Date.parse(dates.at(-1))-Date.parse(dates[0]))/86400000/(dates.length-1))
  let min=Infinity,max=0
  for(const r of rows){
    min=Math.min(min,r.km)
    max=Math.max(max,r.km)
  }
  totals.span=rows.length?max-min:0
  totals.perThousand=totals.span?Math.round(1000*(totals.parts+totals.labor)/totals.span):null
  totals.range=dates.length?[dates[0],dates.at(-1)]:[]
  const month=d=>Number(d.slice(0,4))*12+Number(d.slice(5,7))
  totals.monthly=dates.length?Math.round((totals.labor+totals.parts)/(month(dates.at(-1))-month(dates[0])+1)):0
  return totals
}

export function periods(rows,width=7){
  const groups=new Map()
  for(const r of rows){
    const key=r.date.slice(0,width)
    groups.set(key,(groups.get(key)||0)+r.labor+r.cost)
  }
  return [...groups].sort(([a],[b])=>b.localeCompare(a))
}

export function restore(raw,rev){
  let data
  try{data=JSON.parse(raw.replace(/^\uFEFF/,''))}catch{throw Error('Не удалось прочитать JSON')}
  validate(data)
  const result={...data,rev}
  if(JSON.stringify(result).length>2000000)throw Error('Копия превышает допустимый размер журнала')
  return result
}

export function csv(rows){
  const quote=value=>{
    const text=String(value)
    const prefix=typeof value==='string'&&/^\s*[=+@-]/.test(text)?"'":''
    return '"'+prefix+text.replaceAll('"','""')+'"'
  }
  return '\uFEFF'+rows.map(row=>row.map(quote).join(';')).join('\r\n')
}
export function repairsCsv(rows){
  return csv([['Дата','Пробег, км','Причина','Мастерская','Заказ-наряд','Артикул','Гарантия до','Заметка','Работы','Цена работ','Запчасти','Цена деталей','Итого'],
    ...rows.map(r=>[r.date,r.km,r.issue,r.shop||'',r.invoice||'',r.partNo||'',r.warranty||'',r.note||'',r.work,r.labor,r.parts,r.cost,r.cost+r.labor])])
}

export function tasksCsv(state){
  return csv([['ТО','База','Пробег','Дней','Километров','Срок','Целевой пробег'],
    ...schedule(state).map(({t,date})=>[t.name,t.date,t.km,t.days,t.distance,t.days?date:'',t.distance?t.km+t.distance:''])])
}

export function shopTotals(rows){
  const groups=new Map()
  for(const r of rows){
    const key=r.shop||'Без мастерской'
    groups.set(key,(groups.get(key)||0)+r.labor+r.cost)
  }
  return [...groups].sort((a,b)=>b[1]-a[1])
}

export function rangeFor(mode,day=today()){
  if(mode==='week'){
    const offset=(new Date(day).getUTCDay()+6)%7
    return [new Date(Date.parse(day)-offset*86400000).toISOString().slice(0,10),day]
  }
  if(mode==='rolling')return [new Date(Date.parse(day)-29*86400000).toISOString().slice(0,10),day]
  if(mode==='quarter')return [day.slice(0,5)+String(Math.floor((Number(day.slice(5,7))-1)/3)*3+1).padStart(2,'0')+'-01',day]
  if(mode==='all')return ['','']
  const start=day.slice(0,7)+'-01'
  if(mode==='month')return [start,day]
  if(mode==='year')return [day.slice(0,4)+'-01-01',day]
  const end=new Date(Date.parse(start)-86400000).toISOString().slice(0,10)
  return [end.slice(0,7)+'-01',end]
}
