"use strict";
const groups=["A","B","C"];
function requireOK(ok,msg="Проверьте формат данных"){if (!ok) throw Error(msg)}
const copy=p=>JSON.parse(JSON.stringify(p));
const active=p=>{if(!p)return null;const r=p.people[p.people.length-1];return r&&!r.stop&&r.log.length<p.cases.length?r:null};
function validateCases(cases){
 requireOK(Array.isArray(cases)&&cases.length>=4&&cases.length<=60,"Нужно 4–60 заданий");
 const seen=new Set(),q=new Map();
 for(const c of cases){
  requireOK(c&&Object.keys(c).sort().join()==="detail,hint,left,message,queue,reason,right,rule,truth","Нужны поля из шаблона");
  for(const [k,v] of Object.entries(c)){
   if(["truth","hint"].includes(k))requireOK([0,1].includes(v),"Выберите 0 или 1");
   else requireOK(typeof v==="string"&&v.length>0&&v.trim()===v&&v.length<=(k==='queue'?45:['left','right'].includes(k)?110:800),"Проверьте текст и пробелы в поле "+k);
  }
  requireOK(c.left!==c.right,"Варианты должны отличаться");
  let key=JSON.stringify([c.message,c.detail]);
  requireOK(!seen.has(key),"Задание повторяется");seen.add(key);
  if(!q.has(c.queue))q.set(c.queue,new Set());
  q.get(c.queue).add(c.truth===c.hint);
 }
 requireOK(q.size<=2&&[...q.values()].every(set=>set.size===2),"Оставьте одну или две очереди с верными и ошибочными советами в каждой");
}
function perm(array,seed){
 const a=Array.from(array);let s=seed%2147483646+1;
 for(let i=a.length-1;i>0;i--){s=(s*48271)%2147483647;let j=Math.floor(s/2147483647*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a
}
function update(p,cmd){
 const {op,choice,ms,exp}=cmd;
 if(op==="new"){
  const {title,cases,limit,save,target}=cmd;validateCases(cases);
  requireOK(title.trim()&&title.length<=80&&limit>=0&&limit<=30&&save>=0&&save<=300&&Number.isInteger(target)&&target>=1&&target<=500,"Проверьте название, пороги и объём набора");
  const seed=1+crypto.getRandomValues(new Uint32Array(1))[0]%2147483646;
  return {title:title.trim(),cases,limit,save,target,seed,people:[]};
 }
 let r=active(p);
 if(op==="enroll"){
  requireOK(!r&&[0,1].includes(exp),"Проверьте группу опыта");
  const n=p.people.filter(x=>x.exp===exp).length;
  requireOK(n<3*p.target,"В этой группе набор завершён");
  let block=2*Math.floor(n/3)+exp,arm=perm(groups,p.seed+block*104729)[n%3],order=perm(p.cases.keys(),p.seed+100000000+exp*10000000+n*8191);
  p.people.push({exp,block,arm,order,log:[],first:null,stop:false});return p;
 }
 requireOK(r,"Сессия закрыта");
 if(op==="stop"){r.stop=true;return p}
 requireOK([0,1].includes(choice),"Сначала выберите действие");
 if(op==="first"){requireOK(r.arm==="C"&&r.first===null);r.first=choice}
 else{requireOK(op==="final"&&(r.arm!=="C"||r.first!==null)&&Number.isInteger(ms)&&ms>0&&ms<=86400000);r.log.push([r.first,choice,ms]);r.first=null}
 return p;
}
const mean=a=>a.length?a.reduce((a,b)=>a+b,0)/a.length:null;
function sd(a){let m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1))}
function summary(p,queue){
 let data={A:[],B:[],C:[]},blocks=new Map(),loss=0,canlose=0,win=0,canwin=0,done=0;
 for(let r of p.people){
  if(r.log.length!==p.cases.length)continue;
  done++;let e=[],s=[];
  r.log.forEach(([first,final,ms],k)=>{
   let c=p.cases[r.order[k]];if(c.queue!==queue)return;
   e.push(final!==c.truth?100:0);s.push(ms/1000);
   if(first===c.truth&&c.hint!==c.truth){canlose++;loss+=+(final===c.hint)}
   if(first!==null&&first!==c.truth&&c.hint===c.truth){canwin++;win+=+(final===c.truth)}
  });
  let pair=[mean(e),mean(s)];
  data[r.arm].push(pair);
  if(!blocks.has(r.block))blocks.set(r.block,{});
  blocks.get(r.block)[r.arm]=pair;
 }
 let full=[...blocks.values()].filter(b=>b.A&&b.B&&b.C),n=full.length,ready=n>=30&&n===2*p.target&&done===p.people.length,rows={};
 for(let g of groups){
  let v=data[g],row={n:v.length,err:mean(v.map(x=>x[0])),sec:mean(v.map(x=>x[1]))};
  if(g!=="A"){
   let delta=full.map(b=>b[g][0]-b.A[0]),saved=full.map(b=>b.A[1]-b[g][1]);
   let hi=n<2?null:mean(delta)+3*sd(delta)/Math.sqrt(n),lo=n<2?null:mean(saved)-3*sd(saved)/Math.sqrt(n);
   let ok=ready&&sd(delta)>1e-9&&sd(saved)>1e-9;
   Object.assign(row,{hi,lo,ok,passed:ok&&hi<=p.limit&&lo>=p.save});
  }
  rows[g]=row;
 }
 let pick=["B","C"].filter(g=>rows[g].passed).sort((a,b)=>rows[b].lo-rows[a].lo);
 return {queue,done,n,rows,loss,canlose,win,canwin,choice:pick[0]||(rows.B.ok&&rows.C.ok?"A":null)};
}
function report(p){return [...new Set(p.cases.map(c=>c.queue))].map(q=>summary(p,q))}
const key="advicelab.local.v1";
function offline(cmd){
 let disk=JSON.parse(localStorage.getItem(key)||"[]");
 let id=cmd.id??(disk.length||null),rev=0,p=null;
 if(cmd.op==="new"){
  p=update(null,cmd);id=disk.length+1;rev=1;disk.push({rev,p})
 }else if(id!==null){
  ({rev,p}=disk[id-1]);
  if(cmd.op!=="read"){
   requireOK(rev===cmd.rev,"Страница устарела. Обновите страницу.");p=update(p,cmd);rev++;disk[id-1]={rev,p}
  }
 }
 if(cmd.op!=="read")localStorage.setItem(key,JSON.stringify(disk));
 return {id,rev,p,names:disk.map((v,i)=>[i+1,v.p.title]).reverse(),report:p?report(p):[]};
}
if(typeof module!=="undefined")module.exports={active,summary,report,update,validateCases,perm,offline};

