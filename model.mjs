export function today(d=new Date()){
  return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
export function demo(){
  const ago=n=>{const d=new Date();d.setDate(d.getDate()-n);return today(d)}
  const records=[
    {date:ago(0),km:68420,issue:'Скрип при торможении',work:'Замена передних колодок',parts:'Комплект колодок',labor:2400,cost:5600},
    {date:ago(32),km:67000,issue:'Плановое ТО',work:'Замена масла и фильтра',parts:'Масло 5W-30, фильтр',labor:1500,cost:6200},
    {date:ago(120),km:61200,issue:'Слабый обдув',work:'Замена салонного фильтра',parts:'Угольный фильтр',labor:600,cost:1400}]
  return {rev:0,sample:true,car:{brand:'Mazda',model:'CX-5',year:2020,km:68420},records,tasks:[]}
}
function check(ok,msg='Проверьте заполнение полей'){
  if(!ok) throw Error(msg)
}
const str=x=>typeof x==='string' && x.trim() && x.length<=500
const num=x=>Number.isInteger(x)&&x>=0&&x<=9999999
export function validate({car:c,records,tasks,sample}){
  check(typeof sample==='boolean'&&Array.isArray(records)&&Array.isArray(tasks))
  check(str(c.brand)&&str(c.model)&&num(c.year)&&c.year>=1886&&c.year<=new Date().getFullYear()+1&&num(c.km))
  for(const r of records){
    check(dateOK(r.date)&&r.date<=today()&&num(r.km)&&r.km<=c.km,'Проверьте дату и пробег ремонта')
    check(str(r.issue)&&str(r.work)&&typeof r.parts==='string'&&r.parts.length<=500&&num(r.labor)&&num(r.cost))
  }
}
function dateOK(x){
  return typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().startsWith(x)
}
export function expenses(records,day=today()){
  return [7,4,0].map(n=>records.reduce((sum,r)=>sum+(r.date.startsWith(day.slice(0,n))?r.labor+r.cost:0),0))
}
