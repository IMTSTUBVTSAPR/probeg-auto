export function today(d=new Date()){
  return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
export function demo(){
  return {rev:0,sample:true,car:{brand:'Mazda',model:'CX-5',year:2020,km:68420},records:[],tasks:[]}
}
function check(ok,msg='Проверьте заполнение полей'){
  if(!ok) throw Error(msg)
}
const str=x=>typeof x==='string' && x.trim() && x.length<=500
const num=x=>Number.isInteger(x)&&x>=0&&x<=9999999
export function validate({car:c,records,tasks,sample}){
  check(typeof sample==='boolean'&&Array.isArray(records)&&Array.isArray(tasks))
  check(str(c.brand)&&str(c.model)&&num(c.year)&&c.year>=1886&&c.year<=new Date().getFullYear()+1&&num(c.km))
}
