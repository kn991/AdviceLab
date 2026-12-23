// Node 18+. Execute the bundled scripts with a small in-memory DOM stand-in.
const fs=require("node:fs"), path=require("node:path"),vm=require("node:vm"),assert=require("node:assert/strict");
const dir=path.resolve(__dirname,"..");
const file=process.argv[2]||path.join(dir,"AdviceLab.html");
const source=fs.readFileSync(file,"utf8").match(/<script>([\s\S]*)<\/script>/)[1];
const elems={},disk=new Map();
const sandbox={
 console,assert,crypto:require('node:crypto').webcrypto,performance,setTimeout,clearTimeout,
 localStorage:{getItem:k=>disk.get(k),setItem:(k,v)=>disk.set(k,v)},
 document:{getElementById:k=>elems[k]??=( {innerHTML:"",value:"",addEventListener(){},checkValidity(){return true}} ),
 querySelectorAll:()=>[]},
 window:{scrollTo(){}},confirm:()=>true,
 expected:JSON.parse(fs.readFileSync(path.join(dir,"examples/summary.json"),"utf8")),
 snapshot(name){if(process.argv[3])fs.writeFileSync(path.join(process.argv[3],name+".html"),elems.root.innerHTML)},
 exportLog(value){if(process.argv[3])fs.writeFileSync(path.join(process.argv[3],"session.json"),JSON.stringify(value))}
};
vm.createContext(sandbox);
vm.runInContext(source,sandbox);
async function run(){
 await new Promise(done=>setImmediate(done));
 await vm.runInContext('('+test.toString()+')()',sandbox)
}
async function test(){
 assert(root.innerHTML.includes("Когда показывать"));snapshot("home");
 for(let i=0;i<2;i++){
  let a=sampleReport[i],b=expected[i];
  for(let k of ["n","loss","canlose","win","canwin","choice"])assert.equal(a[k],b[k]);
  for(let g of groups)for(let k in b.rows[g]){
   let left=a.rows[g][k],right=b.rows[g][k];
   if(typeof left==="number")assert(Math.abs(left-right)<1e-9);else assert.equal(left,right)
  }
 }
 for(let f of [0,1])for(let y of [0,1]){
  await click("demo");snapshot("first");await click("choose",f);await click("first");
  assert(root.innerHTML.includes("Совет ИИ"));
  if(f===0)snapshot("advice");
  await click("choose",y);await click("final");assert(root.innerHTML.includes("Почему нужно"));
  if(f===0&&y===1)snapshot("loss")
 }
 await click("sample");await click("tab",1);snapshot("report");
 assert.equal(csv(SAMPLE).split("\r\n").length,3241);
 await click("new");snapshot("setup");
 const costs=moneyModel(40000,8,600,300,0.5);
 assert.equal(Math.round(costs.value),53333);
 assert.equal(costs.damage,60000);
 assert.equal(Math.round(costs.net),-6667);
 assert(Math.abs(costs.cap-4/9)<1e-9);
 assert.throws(()=>moneyModel(40000,8,600,0,0.5));
 $("edit").value=JSON.stringify(SAMPLE.cases);
 editBank({dataset:{idx:"1",field:"rule"},value:"Новая версия"});
 assert.equal(JSON.parse($("edit").value)[1].rule,"Новая версия");
 assert.notEqual(SAMPLE.cases[1].rule,"Новая версия");
 $("edit").value=JSON.stringify(SAMPLE.cases);$("limit").value="2";$("save").value="5";$("title").value="Тест";$("target").value="1";await click("create");snapshot("pilot");
 await click("consent");await assert.rejects(click("enroll"));
 for(let i=0;i<6;i++){
  await click("consent");$("agree").checked=true;$("exp").value=String(i%2);await click("enroll");
  for(let j=0;j<12;j++){
   let r=active(batch.p),truth=batch.p.cases[r.order[j]].truth;
   if(r.arm==="C"){await click("choose",1-truth);await click("first");await assert.rejects(send("first",{choice:0}));await send("read")}
   await click("choose",truth);await click("final");
  }
  assert.equal(screen,"finish");
 }
 exportLog(batch.p);
 await click("report");assert.equal(batch.report[0].done,6);assert.equal(batch.report[0].choice,null);
 for(let g of groups)assert.equal(batch.report[1].rows[g].err,0);
 console.log("PASS · Four demo outcomes, 72 pilot decisions, consent, persistence, JSON/CSV, parity for all sample metrics.")
}
run().catch(e=>{console.error(e);process.exitCode=1});
