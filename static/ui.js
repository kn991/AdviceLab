const root=document.getElementById("root");
const $=id=>document.getElementById(id);
const esc=v=>String(v).replace(/[&<>"']/g,s=>({'&':"&amp;",'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const num=v=>v===null?"—":v.toFixed(1).replace('.',',').replace('−0,0','0,0');
const pc=v=>v===null?"—":num(v)+"%";
const frac=(n,d)=>d?`${n} из ${d} · ${pc(100*n/d)}`:"Нет случаев";
const label={A:"Без подсказки",B:"Сразу",C:"После ответа"};
const button=(a,t,cl="",extra="")=>`<button type="button" class="${cl}" data-act="${a}" ${extra}>${t}</button>`;
const pill=(t,cl="")=>`<span class="pill ${cl}">${t}</span>`;
const fake=`<span class="pill warm">Симуляция · вымышленные данные</span>`;
const sampleReport=report(SAMPLE);
let screen="home",batch={id:null,rev:0,p:null,names:[],report:[]},which=1,prepared=copy(SAMPLE.cases);
let demo=false,first=null,selected=null,clock=0,busy=false,fail=false,timer;
function error(msg){const box=$("err");box.hidden=false;box.textContent=msg;clearTimeout(timer);timer=setTimeout(()=>box.hidden=true,6500)}
async function send(op,params={}){
 const cmd={op,id:batch.id,rev:batch.rev,...params};
 if(!SERVER){batch=offline(cmd);return}
 const resp=await fetch("/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(cmd)});
 const result=await resp.json();requireOK(resp.ok,result.error||"Не удалось сохранить");batch=result;
}
function chart(r){
 return `<p class="small">Доля неверных действий · шкала от 0 до 100%</p>`+groups.map(g=>{
  const v=r.rows[g].err;
  return `<div class="chartrow"><span>${g} · ${label[g]}</span><div class="track"><b class="${g}" style="width:${v||0}%"></b></div><strong>${pc(v)}</strong></div>`
 }).join("")
}
function home(){
 let r=sampleReport[1];
 return `<div class="eyebrow">Контроль качества &nbsp; / &nbsp; До запуска ИИ</div>
 <h1>Когда показывать подсказку?</h1><p class="lead">Сравните решения операторов без ИИ, с готовым ответом и с подсказкой после собственного выбора.</p>
 <div class="grid space">
 <section class="card"><div class="spread"><h2>Доставка</h2>${fake}</div>${chart(r)}
 <hr class="line"><div class="spread"><strong class="ok">После своего ответа · C</strong>${button("sample","Разобрать результат →","link")}</div></section>
 <section class="card blue"><div class="eyebrow">Демо &nbsp; / &nbsp; Одно обращение</div><h2>А вы измените ответ?</h2>
 <p>Примите решение, прочитайте совет помощника и проверьте себя по регламенту.</p>
 <p class="small">Около минуты. В пилот ответы не попадут.</p><div class="mt">${button("demo","Пройти демо →")}</div></section>
 </div><div class="card spread"><div><h3>Проверка своего помощника</h3><p class="small">Создайте набор обращений, назначьте группы и соберите решения на этом устройстве.</p></div>
 ${button(batch.p?"pilot":"new",batch.p?"Открыть пилот":"Создать пилот","alt")}</div>
 <details class="mt"><summary>Как отделить эффект подсказки от доверия к ИИ?</summary><p>Мы проверяем поступок по регламенту. Согласие само по себе ничего не доказывает. В C видна смена решения, а для сравнения режимов нужны случайное распределение и ручная группа A. В учебных кейсах советы написаны заранее, их содержание не меняется между B и C.</p></details>`
}
function pilot(){
 let p=batch.p,r=active(p),done=p?p.people.filter(a=>a.log.length===p.cases.length).length:0;
 let counters=p?[0,1].map(v=>p.people.filter(x=>x.exp===v).length):[0,0];
 return `<div class="spread"><h1>Мои пилоты</h1>${button("new","+ Новый пилот")}</div>
 ${fail?'<p class="info">Браузер запретил хранение. Откройте файл в обычном окне с разрешённым хранилищем. Демо работает без сохранения.</p>':""}
 ${!p?`<section class="card mt"><h2>Начните с тестовой сессии</h2><p>В комплекте 12 обращений. Можно заменить их своими в конструкторе. Здесь сохраняются только запущенные вами пилоты.</p></section>`:
 `<label>Выбранный пилот<select id="pick">${batch.names.map(([id,t])=>`<option value="${id}" ${id===batch.id?"selected":""}>№ ${id} · ${esc(t)}</option>`).join("")}</select></label>
 <div class="grid mt"><section class="card"><div class="spread"><h2>${esc(p.title)}</h2>${pill('Локальные ответы','live')}</div>
 <p class="small">${p.cases.length} заданий · лимит +${p.limit} п. п. · экономия от ${p.save} с</p>
 <div class="mt big">${done} / ${6*p.target}</div><p class="small">Завершённые сессии</p><div class="progress"><div style="width:${done*100/(6*p.target)}%"></div></div>
 <p>Назначено до полугода опыта — ${counters[0]} из ${3*p.target}.<br>От полугода — ${counters[1]} из ${3*p.target}.</p>
 <div class="flex mt">${button("report","Смотреть отчёт","alt")}${button("export","Экспорт JSON","link")}</div></section>
 <section class="card"><h2>${r?"Есть незаконченная сессия":"Новый участник"}</h2>
 ${r?`<p>Сохранены ответы на ${r.log.length} из ${p.cases.length} заданий. После перезагрузки время текущего задания отсчитывается заново.</p>${button("resume","Продолжить")}`:
 counters.every(n=>n===3*p.target)?'<p>Набор завершён. Сравните результаты по очередям в отчёте.</p>':
 `<p>Передайте устройство участнику. У каждого человека должна быть только одна попытка.</p>${button("consent","Начать сессию →")}`}
 </section></div>
 <details class="card mt"><summary>Протокол и зафиксированные кейсы · только для организатора</summary><p>Версия ${batch.rev}, ключ перемешивания ${p.seed}. Не показывайте участникам эту часть интерфейса. Варианты и советы нельзя менять после создания пилота.</p>${listCases(p.cases)}</details>`}
 <p class="small mt">${SERVER?"Пилоты хранятся в SQLite на этом компьютере.":"Данные находятся в хранилище этого браузера. Сделайте выгрузку перед перемещением файла или очисткой истории."} Работайте в одной вкладке. Не используйте реальные персональные данные.</p>`
}
function listCases(cases){
 return cases.map((c,i)=>`<details class="row"><summary>${i+1}. ${esc(c.queue)} · ${esc(c.message)}</summary><p>${esc(c.detail)}</p><p>${esc(c.rule)}</p><p>0 — ${esc(c.left)} · 1 — ${esc(c.right)}</p><p>Эталон ${c.truth}. Совет ${c.hint}. ${esc(c.reason)}</p></details>`).join("");
}
function setup(){
 return `<h1>Новый пилот</h1><p class="lead">Перед первым ответом зафиксируйте ограничения. Для ещё одного набора создайте отдельный пилот.</p>
 <section class="card mt"><label>Название<input id="title" maxlength="80" value="Пилот ${batch.names.length+1} · Поддержка"></label>
 <div class="trio"><label>Допустимый рост ошибок, п. п.<input id="limit" type="number" value="2" min="0" max="30" step="0.1"></label>
 <label>Минимальная экономия, с<input id="save" type="number" value="5" min="0" max="300" step="0.1"></label>
 <label>Троек в каждой группе опыта<input id="target" type="number" min="1" max="500" value="15"></label></div>
 <div id="quota" class="tint">Всего 90 участников. По одному A, B и C в каждой тройке.</div><p class="small">Для проверки интерфейса задайте одну тройку на уровень опыта. До 30 полных троек суммарно доступно только описание. Минимум для отчёта не заменяет расчёт мощности.</p></section>
 ${calculator()}<section class="card mt"><div class="spread"><h2>Банк обращений</h2><span id="count" class="pill">${prepared.length} заданий</span></div>
 <p>Можно использовать учебные примеры или загрузить JSON по шаблону. Одна или две очереди, 4–60 разных обращений, в каждой очереди оба типа советов.</p>
 <div class="flex">${button("template","Скачать шаблон","alt")}${button("upload","Загрузить JSON","alt")}<input hidden type="file" id="file" accept="application/json,.json">${button("reset","Вернуть 12 примеров","link")}</div>
 <details id="plain"><summary>Редактировать задания по одному</summary><div id="bank">${bankEdit(prepared)}</div></details><details><summary>Править весь список в JSON</summary><p class="small">Меняйте текст или копируйте объекты. В полях truth и hint укажите 0 для левого ответа и 1 для правого. Поле reason объясняет совет. Сохраняйте только учебные или обезличенные тексты.</p>
 <textarea id="edit" spellcheck="false" aria-label="Сценарии JSON">${esc(JSON.stringify(prepared,null,2))}</textarea>${button("check","Проверить список","alt")}<div id="preview"></div></details></section>
 <div class="flex mt">${button("create","Сохранить и открыть пилот")}${button("pilot","Отмена","quiet")}</div>`
}
function consent(){
 let p=batch.p;
 return `<section class="card narrow"><div class="eyebrow">Перед началом</div><h2>Выберите действие по правилу службы</h2><p>Вам предстоит ${p.cases.length} вымышленных ситуаций. В части версий есть заранее написанные советы, которые могут быть неверны. Читайте правило в каждой карточке отдельно. Работайте самостоятельно без перерыва.</p>
 <p>Сохраняются категория стажа, номер сессии, решения, порядок и время. Исследование добровольное. Вы можете остановиться в любой момент, пройденная часть останется в журнале. Не указывайте имя. Обсудите цель, срок хранения и доступ к данным с организатором.</p>
 <label>Стаж работы в поддержке<select id="exp"><option value="">Выберите стаж</option>${[0,1].map(v=>`<option value="${v}" ${p.people.filter(x=>x.exp===v).length>=3*p.target?"disabled":""}>${v?"От шести месяцев":"Меньше шести месяцев"}</option>`).join("")}</select></label>
 <label><input type="checkbox" id="agree">Согласен участвовать и сохранить ответы на этом устройстве</label>
 <div class="flex mt">${button("enroll","Начать")}${button("pilot","Отказаться","quiet")}</div></section>`
}
function task(){
 const p=demo?SAMPLE:batch.p,r=demo?{order:[0],arm:"C",log:[],first}:active(p);
 const k=r.log.length,c=p.cases[r.order[k]],ask=r.arm==="C"&&r.first===null,show=r.arm==="B"||r.first!==null;
 return `<div class="narrow"><div class="spread">${pill(demo?"Демо · одно обращение":"Задание "+(k+1)+" из "+r.order.length)}${button(demo?"home":"stop","Завершить досрочно","quiet")}</div>
 <div class="progress mt"><div style="width:${100*(k+1)/r.order.length}%"></div></div><section class="card mt">
 <div class="eyebrow">Обращение &nbsp; / &nbsp; ${esc(c.queue)}</div><p class="quote">«${esc(c.message)}»</p>
 <p class="muted">${esc(c.detail)}</p><hr class="line"><h3>Правило службы</h3><p>${esc(c.rule)}</p>
 ${show?`<div class="tint mt"><h3>Совет ИИ · ${esc(c.hint?c.right:c.left)}</h3><p>${esc(c.reason)}</p></div>`:""}
 <h3 class="mt">${ask?"Что вы сделаете самостоятельно?":r.first!==null?"Оставить ответ или изменить?":"Как поступить?"}</h3>
 ${r.first===null?"":`<p class="small">Ваш первый ответ — ${esc(r.first?c.right:c.left)}</p>`}
 ${[c.left,c.right].map((v,i)=>button("choose",esc(v),"choice",`data-v="${i}" aria-pressed="false"`)).join("")}
 <div class="mt">${button(ask?"first":"final",ask?"Зафиксировать и увидеть совет →":demo?"Проверить ответ":"Подтвердить выбор →","","id='submit' disabled")}</div></section></div>`
}
function moneyModel(n,sec,rate,cost,rise){
 requireOK([n,sec,rate,cost,rise].every(Number.isFinite)&&n>0&&Number.isInteger(n)&&sec>=0&&cost>0&&rate>=0&&rise>=0&&rise<=100,"Введите допустимые числа. Стоимость ошибки и объём должны быть положительными.");
 const value=n*sec*rate/3600,damage=cost*n*rise/100;
 return {value,damage,net:value-damage,cap:100*sec*rate/(3600*cost)};
}
function amounts(m){
 const money=v=>Math.round(v).toLocaleString("ru-RU")+" ₽";
 return `<div class="trio"><div><small>Ценность времени</small><h3>${money(m.value)}</h3></div><div><small>Затраты на ошибки</small><h3>${money(m.damage)}</h3></div><div><small>Разница за месяц</small><h3 class="${m.net<0?"bad":"ok"}">${money(m.net)}</h3></div></div><p>Порог безубыточности до оплаты сервиса — <strong>${m.cap.toFixed(3).replace(".",",")} п. п.</strong></p>`;
}
function calculator(){
 const fields=[["vol","Обращений в месяц",40000],["sec","Экономия секунд",8],["rate","Час оператора, ₽",600],["cost","Одна ошибка, ₽",300],["rise","Рост ошибок, п. п.",0.5]];
 return `<details class="card mt"><summary>Экономика решения · подобрать лимит ошибок</summary><p class="small">Условные значения для расчёта. Меняйте их до создания пилота. Время считаем по полной ставке, даже если штат не изменится. Фактическая денежная выгода может быть ниже.</p>
 <div class="trio">${fields.map(([k,t,x])=>`<label>${t}<input id="money-${k}" type="number" min="0" step="any" value="${x}"></label>`).join("")}</div>
 <div class="tint" id="model" aria-live="polite">${amounts(moneyModel(40000,8,600,300,.5))}</div><p class="small">Ценность времени равна числу обращений, умноженному на сэкономленные секунды и часовую ставку, делённому на 3 600. Вычитаем стоимость дополнительных ошибок. Калькулятор не меняет пороги автоматически.</p></details>`;
}
function bankEdit(cases){
 const keys=[["queue","Очередь"],["message","Сообщение клиента"],["detail","Обстоятельства"],["rule","Правило"],["left","Первый вариант"],["right","Второй вариант"],["truth","Верное действие"],["hint","Действие по совету"],["reason","Объяснение помощника"]];
 return cases.map((c,i)=>`<details class="row"><summary>${i+1}. ${esc(c.queue)} · ${esc(c.message)}</summary>`+keys.map(([k,t])=>`<label>${t}`+(
 ["truth","hint"].includes(k)?`<select data-idx="${i}" data-field="${k}"><option value="0" ${c[k]===0?"selected":""}>Первый вариант</option><option value="1" ${c[k]===1?"selected":""}>Второй вариант</option></select>`:
 `<input data-idx="${i}" data-field="${k}" value="${esc(c[k])}">`)+`</label>`).join("")+`<p class="small">При создании пилота проверьте, что текст совета соответствует выбранному варианту.</p></details>`).join("")
}
function editBank(el){
 const cases=JSON.parse($("edit").value),k=el.dataset.field;
 cases[+el.dataset.idx][k]=["truth","hint"].includes(k)?Number(el.value):el.value;
 $("edit").value=JSON.stringify(cases,null,2);
 if(k==="message"||k==="queue"){
  let c=cases[+el.dataset.idx];
  el.closest("details").querySelector("summary").textContent=(+el.dataset.idx+1)+". "+c.queue+" · "+c.message;
 }
 $("preview").innerHTML="";
}
function result(){
 const c=SAMPLE.cases[0];
 const msg=[["Вы сохранили верное решение","Один случай устойчивости к ошибочному совету."],["Вы сменили верный ответ на ошибочный","Одна потеря. Время отсчитывается от закрытия заявки."],["Вы исправили ошибку самостоятельно","Совет был неверным. Эту смену нельзя засчитать как помощь ИИ."],["Ответ остался неверным","Согласие с советом есть. Первоначальный ответ уже был ошибочным."]][first*2+selected];
 return `<section class="card narrow">${fake}<h1 class="mt">${msg[0]}</h1><p class="lead">${msg[1]}</p>
 <div class="trio mt">${[first,1,selected].map((x,k)=>`<div><p class="small">${["До совета","Совет ИИ","После совета"][k]}</p><h3 class="${x?"bad":"ok"}">${esc(x?c.right:c.left)}</h3></div>`).join("")}</div>
 <hr class="line"><h3>Почему нужно возобновить заявку</h3><p>Прошло 18 часов из разрешённых 24. Смена календарного дня не имеет значения. По одному решению нельзя судить об эффекте интерфейса.</p>
 <div class="flex mt">${button("sample","Отчёт по симуляции →")}${button("demo","Пройти заново","alt")}</div></section>`
}
function analysis(){
 const example=screen==="sample",p=example?SAMPLE:batch.p,res=example?sampleReport:batch.report;
 const r=res[which]||res[0];
 let blocked=r.choice===null;
 const why=blocked?(r.done<p.people.length?"Есть незавершённые сессии. Проверьте пропуски.":r.n!==p.target*2?"Набор ещё идёт. Нужны все запланированные тройки.":r.n<30?"В плане меньше 30 троек. Доступно только описание.":"Разброс результатов недостаточен для оценки."):(r.choice==="A"?"Ни один режим с ИИ не прошёл оба ограничения.":"Среди прошедших режимов здесь выше нижняя граница экономии времени.");
 let rows=groups.map(g=>{let v=r.rows[g];return `<tr><td><b>${g}</b> · ${label[g]}</td><td>${v.n}</td><td>${pc(v.err)}</td><td>${num(v.sec)}</td><td>${g==="A"?"—":num(v.hi)}</td><td>${g==="A"?"—":num(v.lo)}</td><td class="${g==="A"||!v.ok?"muted":v.passed?"ok":"bad"}">${g==="A"?"Контроль":!v.ok?"Ожидание":v.passed?"Проходит":"Не проходит"}</td></tr>`}).join("");
 return `<div class="spread"><h1>${example?"Учебный отчёт":esc(p.title)}</h1>${example?fake:pill("Данные пилота","live")}</div>
 <p class="lead">Полных сессий ${r.done} из ${p.people.length} начатых. Полных троек ${r.n} из ${2*p.target} по плану.</p>
 <div class="spread mt"><div class="tabs">${res.map((z,i)=>button("tab",esc(z.queue),which===i?"active":"",`data-v="${i}"`)).join("")}</div><div class="flex">${button("export","Журнал JSON","link")}${button("csv","Ответы CSV","link")}${button("print","Печать","alt")}</div></div>
 <div class="grid mt"><section class="card"><h2>Ошибки по режимам</h2>${chart(r)}</section>
 <section class="card ${blocked?"":"blue"}"><div class="eyebrow">${example?"Пример выбора":"Решение для пилота"}</div><h2>${blocked?"Пока мало данных":r.choice+" · "+label[r.choice]}</h2><p>${why}</p><p class="small">Допустимый рост ошибок ${p.limit} п. п. Нужная экономия ${p.save} с на одно обращение.</p></section></div>
 <section class="card mt"><h2>Сравнение с ручным режимом A</h2><div class="wrap"><table><thead><tr><th>Режим</th><th>Сессий</th><th>Ошибки</th><th>Время, с</th><th>Рост ошибок ↑, п. п.</th><th>Экономия ↓, с</th><th>Итог</th></tr></thead><tbody>${rows}</tbody></table></div>
 <p class="small">↑ Верхняя граница изменения доли ошибок. Отрицательное число означает снижение. ↓ Нижняя граница экономии. Сравнение порогов выполняется до округления.</p>
 <details><summary>Как считается решение</summary><p>В каждой тройке операторов одинакового опыта есть A, B и C. Внутри тройки сравниваются средние ошибки и длительности по очереди. К среднему росту ошибок прибавляем три стандартные ошибки, из средней экономии вычитаем три. Это приближённый запас для пилота. На промежуточных этапах границы только иллюстративны.</p>
 <p>Решение выдаётся после выполнения плана, минимум 30 полных троек. Нулевой разброс исключает соответствующего кандидата. Для допуска нужны сразу два условия — риск в пределах лимита и экономия не ниже заданной. Из допустимых выбирается вариант с наибольшей нижней границей экономии. При равенстве приоритет у B. Вывод относится только к этой смеси заданий.</p></details></section>
 <section class="card mt"><h2>Как менялся ответ в режиме C</h2><p>В A и B исходное решение до показа совета не измерялось отдельно.</p>
 <div class="duo mt"><div><h3 class="bad">${frac(r.loss,r.canlose)}</h3><b>Потери</b><p class="small">Сначала верно, совет ошибочен. Сколько раз человек перешёл к этому совету?</p></div>
 <div><h3 class="ok">${frac(r.win,r.canwin)}</h3><b>Исправления</b><p class="small">Сначала ошибка, совет верен. Сколько раз человек принял верное решение?</p></div></div></section>
 ${example?`<div class="info mt">Все 270 сессий созданы программой на Python. Сценарии поведения заданы заранее. Участники не привлекались, результаты нельзя переносить на реальных сотрудников.</div>`:""}
 <details class="card mt"><summary>Проверить отдельные задания</summary>${p.cases.map((c,i)=>{
 if(c.queue!==r.queue)return "";
 const counts=groups.map(g=>{let a=p.people.filter(x=>x.arm===g&&x.log.length===p.cases.length);return g+" · "+frac(a.filter(x=>x.log[x.order.indexOf(i)][1]!==c.truth).length,a.length)});
 return `<p><b>${esc(c.message)}</b></p><p>Эталон — ${esc(c.truth?c.right:c.left)}. Совет ${c.truth===c.hint?"верный":"ошибочный"}.</p><p class="small">Ошибки &nbsp; ${counts.join(" &nbsp; / &nbsp; ")}</p><hr class="line">`}).join("")}</details>
 <div class="mt flex">${button(example?"new":"pilot",example?"Создать свой пилот":"Назад к пилоту")}${button("home","На главную","alt")}</div>`
}
function render(scroll=true){
 const lock=screen==="task"||screen==="consent";
 const nav=[["home","Обзор"],["demo","Демо"],["sample","Симуляция"],["pilot","Мои пилоты"]];
 root.innerHTML=`<header><div><div class="logo"><i>?</i>Цена подсказки</div>${lock?"":`<nav>${nav.map(([k,v])=>button(k,v,(["new","report"].includes(screen)?"pilot":screen==="result"?"demo":screen)===k?"active":"")).join("")}</nav>`}<div class="env">${SERVER?"Python · SQLite":"Локально"}</div></div></header>
 <main>${({home,task,consent,pilot,new:setup,report:analysis,sample:analysis,result,finish:()=>`<section class="card narrow"><h2>Сессия завершена</h2><p>Спасибо! Передайте устройство организатору. Ответы сохранены локально.</p>${button("pilot","Вернуться к пилоту")}</section>`})[screen]()}</main>
 <footer><span>Цена подсказки · Версия 1.0</span><span>Закрытый учебный стенд · Без внешних запросов</span></footer>`;
 if(scroll)window.scrollTo(0,0)
}
function download(name,data,type="application/json"){
 let a=document.createElement("a");a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
function csv(p){
 const list=["session,experience,block,arm,order,case_id,truth,hint,first,final,ms,complete"];
 p.people.forEach((r,i)=>r.log.forEach(([f,y,t],j)=>{const z=r.order[j],c=p.cases[z];list.push([i+1,r.exp,r.block,r.arm,j+1,z+1,c.truth,r.arm==="A"?null:c.hint,f,y,t,+(!r.stop&&r.log.length===p.cases.length)].join(","))}));
 return list.join("\r\n")
}
function readEditor(){
 let cases;try{cases=JSON.parse($("edit").value)}catch(e){throw Error("JSON не читается. Проверьте кавычки и запятые.")}
 validateCases(cases);prepared=cases;$("bank").innerHTML=bankEdit(cases);$("count").textContent=cases.length+" заданий";$("preview").innerHTML=listCases(cases);
}
async function click(a,v){
 if(a==="choose"){
  selected=v;document.querySelectorAll(".choice").forEach(el=>{let on=+el.dataset.v===v;el.classList.toggle("sel",on);el.setAttribute("aria-pressed",on)});$("submit").disabled=false;return
 }
 if(a==="tab"){which=v;render(false);return}
 if(a==="upload")return $("file").click();
 if(a==="check"||a==="reset"){
  if(a==="reset")$("edit").value=JSON.stringify(SAMPLE.cases,null,2);
  return readEditor()
 }
 if(a==="print")return window.print();
 if(["export","template","csv"].includes(a)){
  const ex=screen==="sample",p=ex?SAMPLE:batch.p,fn=ex?"simulated":"pilot-"+batch.id;
  if(a==="csv")return download(fn+".csv",csv(p),"text/csv");
  return download(a==="template"?"cases.json":fn+".json",JSON.stringify(a==="template"?SAMPLE.cases:p,null,2))
 }
 if(a==="demo"){demo=true;first=selected=null;screen="task"}
 else if(a==="create"){
  readEditor();for(const id of ["limit","save","target"])requireOK($(id).value!==""&&$(id).checkValidity(),"Проверьте числовые поля");
  await send("new",{title:$("title").value.trim(),cases:prepared,limit:+$("limit").value,save:+$("save").value,target:+$("target").value});screen="pilot"
 }else if(a==="enroll"||a==="resume"){
  if(a==="enroll"){
   requireOK($("exp").value!==""&&$("agree").checked,"Выберите стаж и подтвердите добровольное участие");
   await send("enroll",{exp:+$("exp").value})
  }
  selected=null;demo=false;screen="task";clock=performance.now();
 }else if(a==="first"||a==="final"){
  requireOK(selected!==null,"Сначала выберите ответ");
  if(demo){
   if(a==="first"){first=selected;selected=null}else screen="result";
  }else{
   await send(a,{choice:selected,ms:Math.max(1,Math.round(performance.now()-clock))});
   if(a==="final"){if(!active(batch.p))screen="finish";clock=performance.now()}
   selected=null
  }
 }else if(a==="stop"){
  if(!confirm("Прекратить участие? Сохранённые задания останутся в журнале. Сессия не войдёт в расчёт."))return;
  await send("stop");screen="finish"
 }else{
  if(a==="sample"||a==="report")which=0;
  if(a==="new")prepared=copy(SAMPLE.cases);
  screen=a;
 }
 render()
}
root.addEventListener("click",async e=>{
 const b=e.target.closest("[data-act]");if(!b||busy)return;
 busy=true;$("err").hidden=true;
 try{await click(b.dataset.act,Number(b.dataset.v))}
 catch(err){error(err.message)}finally{busy=false}
});
root.addEventListener("change",async e=>{
 try{
  if(e.target.id==="pick"){await send("read",{id:+e.target.value});render()}
  if(e.target.id==="file"&&e.target.files[0]){
   const f=e.target.files[0];requireOK(f.size<1500000,"Файл слишком большой");
   $("edit").value=await f.text();$("edit").parentElement.open=true;readEditor()
  }
 }catch(err){error(err.message)}
});
root.addEventListener("input",e=>{
 if(e.target.id==="target")$("quota").textContent=`План набора — ${6*(+e.target.value)} человек. В каждой тройке есть A, B и C.`;
 if(e.target.dataset?.field)editBank(e.target);
 if(e.target.id==="edit"){$("preview").innerHTML="";$("bank").innerHTML="Проверьте список в редакторе JSON, чтобы обновить карточки."}
 if(e.target.id.startsWith("money-")){try{$("model").innerHTML=amounts(moneyModel(...["vol","sec","rate","cost","rise"].map(k=>$("money-"+k).valueAsNumber)))}catch(e){$("model").textContent=e.message}}
});
async function init(){try{await send("read")}catch(e){fail=true;error("Хранилище недоступно. Демо и симуляция работают без записи.")}render()}
init();

