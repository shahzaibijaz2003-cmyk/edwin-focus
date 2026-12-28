'use strict';

const {calendarAlerts}=require('./calendar-alerts.js');

// Convert wall-clock times in the browser's own time zone. The calendar export
// receives the original offsets, including midnight rollovers, without UTC shifts.
function upcomingReminders(date, rows, lang, now=Date.now()) {
  const midnight=Date.parse(date+'T00:00:00Z');
  if (!Number.isFinite(midnight)||new Date(midnight).toISOString().slice(0,10)!==date) throw Error('invalid');
  const tasks=[], alerts=[];
  for(const row of rows){
    if(row.rest)continue;
    const time=new Date(midnight+row.from*60000).toISOString().slice(0,16);
    const local=new Date(time);
    if(!Number.isFinite(+local))throw Error('invalid');
    if(+local<=now)continue;
    const parts=[local.getFullYear(),local.getMonth()+1,local.getDate(),local.getHours(),local.getMinutes()];
    if(time.split(/[-T:]/).some((n,i)=>+n!==parts[i]))throw Error('gap');
    tasks.push(row);
    alerts.push({at:+local,title:row.name,lang});
  }
  return {date,tasks,alerts};
}

const bell='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7M10 20a2.3 2.3 0 0 0 4 0M12 2V1"/></svg>';
const style=`
.rem-meta{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
#rem-open{background:#e2ece4;color:#195544;min-height:40px;padding:8px 13px}
#rem-open:hover{background:#d6e5d8}
#rem-dialog{width:min(535px,95vw);padding:24px;overflow:auto;overscroll-behavior:contain}
#rem-dialog .row{margin-bottom:15px}
#rem-dialog h3{margin:0;font:normal 23px/1.2 var(--serif)}
#rem-dialog p,#rem-dialog b{overflow-wrap:anywhere}
#rem-dialog .hint{font-size:14px;margin:10px 0}
#rem-dialog summary{padding:9px 0}
#rem-dialog details{margin:0 0 5px;padding:0;border:0}
#rem-title,#rem-at{font-size:16px;min-height:46px}
#rem-at{appearance:none}
#rem-close{font-size:24px}
#rem-availability,#rem-message:not(:empty){font-size:14px;color:#234c40;background:#e8f0e7;border-radius:12px;padding:12px 14px;margin:12px 0}
#rem-message[data-error="true"]:not(:empty){background:#fff1df;color:#77340f}
#rem-dialog .rem-group{border-top:1px solid var(--line);padding-top:17px;margin-top:18px}
.rem-item{border-bottom:1px solid var(--line);padding:9px 0;font-size:15px;display:flex;gap:12px;align-items:center}
.rem-item div{min-width:0;flex:1}
.rem-item time{display:block;color:var(--muted);font-size:14px}
.rem-item button{flex:none;color:#983b28;padding:8px 4px;min-height:40px}
#rem-calendar{margin-top:8px}
#rem-all{margin-top:12px}
#rem-agenda{max-height:180px;overflow-y:auto}
@media(max-width:600px){
 #desk>.meta{flex-wrap:wrap;gap:5px}
 .rem-meta{gap:7px;flex:1 1 auto;justify-content:flex-end}
 #rem-open{padding:6px 9px;gap:6px}
 #rem-dialog{padding:17px}
}
@media(max-width:455px){.rem-meta{flex-basis:100%;justify-content:space-between}#desk>.meta{gap:9px}}
`;
const dialog=`
<dialog id="rem-dialog" aria-labelledby="rem-head">
  <div class="row"><h2 id="rem-head" data-rem="heading"></h2><button id="rem-close" type="button" class="icon">×</button></div>
  <div id="rem-single">
    <label><span data-rem="title"></span><input id="rem-title" autocomplete="off" dir="auto" maxlength="140" required></label>
    <label><span data-rem="time"></span><input type="datetime-local" step="60" id="rem-at" required></label>
  </div>
  <div id="rem-many" hidden><p data-rem="planHint"></p><div id="rem-agenda"></div></div>
  <p id="rem-availability" role="status"></p>
  <p class="hint" data-rem="notice"></p>
  <button class="dark wide" id="rem-push" type="button" disabled>${bell}<span data-rem="send"></span></button>
  <button class="outline wide" id="rem-calendar" type="button" data-rem="calendar"></button>
  <p id="rem-message" role="status" aria-live="polite"></p>
  <details><summary data-rem="help"></summary>
    <p class="hint" data-rem="apple"></p>
    <p class="hint" data-rem="guide"></p>
  </details>
  <div class="rem-group"><h3 data-rem="upcoming"></h3>
    <p class="hint" data-rem="independent"></p>
    <div id="rem-existing"></div>
    <button class="risk outline" id="rem-all" type="button" data-rem="clear" hidden></button>
  </div>
</dialog>`;

const copy={
 heading:['Reminders','Yaad dehani'],
 plan:['Remind me of tasks','Kaam yaad dilayein'],
 planHint:['Upcoming tasks only, in local time. Breaks and past start times are skipped.','Sirf aanay walay kaam, aap ke maqami waqt par. Waqfay aur guzray huay auqaat shaamil nahi.'],
 title:['Reminder title','Yaad dehani ka naam'],
 example:['Focus time','Kaam ka waqt'],
 time:['Local date and time','Maqami tareekh aur waqt'],
 close:['Close reminders','Band karein'],
 send:['Set device reminders','Device par yaad dehani lagayein'],
 calendar:['Download calendar alerts (.ics)','Calendar alerts lein (.ics)'],
 notice:['Device alerts share your browser’s push address and due times with EDWIN for up to 30 days. Titles stay on this device and may appear on the lock screen. Alerts can arrive late.',
   'Device alerts ke liye browser ka push pata aur waqt 30 din tak EDWIN ke paas rehte hain. Naam isi device par rehte hain aur lock screen par nazar aa sakte hain. Alert der se aa sakta hai.'],
 help:['iPhone and calendar setup','iPhone aur calendar ki madad'],
 apple:['On iPhone, open EDWIN in Safari, tap Share, choose Add to Home Screen and open the new icon. Set a device reminder there and allow notifications.',
   'iPhone par Safari mein EDWIN kholein. Share mein Add to Home Screen dabayein. Naye icon se EDWIN khol kar yaad dehani lagayein aur notifications ki ijazat dein.'],
 guide:['Import the .ics file once in your calendar. Check local times and turn on alerts. Calendar files include titles and may sync to your calendar account. Skip duplicate imports.',
   'Calendar mein .ics file aik baar import karein. Maqami waqt check karein aur alerts on karein. File mein naam bhi hote hain jo calendar account par sync ho sakte hain.'],
 upcoming:['Device reminders','Device ki yaad dehaniyan'],
 independent:['Changing a task or plan does not cancel alerts. Cancel device alerts here and imported events in your calendar.',
   'Kaam ya mansooba badalne se alerts band nahi hote. Device alerts yahan se aur calendar ke alerts apne calendar se hatayein.'],
 cancel:['Cancel','Hatayein'],clear:['Cancel all device alerts','Saari yaad dehaniyan hatayein'],
 confirm:['Cancel all EDWIN reminders on this browser?','Is browser par EDWIN ki saari yaad dehaniyan hata dein?'],
 checking:['Checking device alerts…','Device check ho raha hai…'],
 ready:['Set up to 50 reminders in the next 30 days. Allow notifications when prompted.','Aglay 30 din mein 50 tak yaad dehaniyan laga sakte hain. Poochne par notifications ki ijazat dein.'],
 inactive:['Automatic EDWIN alerts are not active yet. Use a calendar alert instead.','EDWIN ke khudkaar alerts abhi chaalu nahi. Calendar alerts istemaal karein.'],
 unsupported:['This browser does not support device alerts. Use calendar alerts.','Is browser par device alerts mumkin nahi. Calendar alerts lein.'],
 offline:['Device alerts need a connection. Reopen when online, or download calendar alerts.','Device alerts ke liye internet chahiye. Dobara online kholein ya calendar alerts lein.'],
 denied:['Notifications are blocked. Allow them in device or browser settings, then reopen. Calendar alerts are available too.',
   'Notifications band hain. Device ya browser ki settings se ijazat de kar dobara kholein. Calendar alerts bhi le sakte hain.'],
 invalid:['Check the title and time. Device alerts must be within 30 days.','Naam aur waqt check karein. Device alerts aglay 30 din ke andar hone chahiye.'],
 gap:['This local time does not exist when the clock changes. Choose another time.','Ghadi badalne ki wajah se yeh waqt mumkin nahi. Doosra waqt chunein.'],
 full:['Only 50 device reminders can be active. Cancel some or use calendar alerts.','Sirf 50 device alerts lag sakte hain. Kuch hatayein ya calendar alerts lein.'],
 past:['Choose a future time.','Aanay wala waqt chunein.'],
 noPlan:['No future starts. Change your plan and build it again.','Koi aisa kaam nahi jo baad mein shuru ho. Waqt badal kar mansooba dobara banayein.'],
 empty:['No upcoming device alerts.','Koi yaad dehani baqi nahi.'],
 listFail:['Could not check existing device alerts.','Pehle se lagay alerts check nahi ho sakay.'],
 saving:['Saving…','Save ho raha hai…'],saved:['Device reminders set.','Yaad dehani laga di gayi.'],
 removed:['Device alert cancelled.','Yaad dehani hata di gayi.'],
 failed:['Could not confirm the change. Check your connection and reopen reminders.','Tabdeeli ki tasdeeq nahi hui. Internet check kar ke dobara kholein.']
};

function controls(endpoint,reminderClient,calendarAlerts,upcomingReminders,copy){
 const el=id=>document.getElementById('rem-'+id), dialog=el('dialog');
 const lang=()=>document.documentElement.lang.startsWith('ur')?'ur':'en';
 const t=k=>copy[k][lang()==='ur'?1:0];
 const P=globalThis.EdwinPlan;
 let client,plan=null,busy=false,ready=false,checked=0,submitted=false;
 try{client=reminderClient(endpoint)}catch{client=null}
 function translate(){
  document.querySelectorAll('[data-rem]').forEach(n=>n.textContent=t(n.dataset.rem));
  el('close').setAttribute('aria-label',t('close'));
 }
 const say=(key,error=false)=>{
  el('message').textContent=key?t(key):'';
  el('message').dataset.error=String(error)
 };
 const addText=(to,tag,text)=>{
  const n=document.createElement(tag); n.textContent=text; to.append(n);return n
 };
 function list(box,items,cancel=false){
  box.replaceChildren();
  if(cancel)el('all').hidden=!items.length;
  if(!items.length){addText(box,'p',t(cancel?'empty':'noPlan')).className='hint';return}
  for(const item of items.slice().sort((a,b)=>a.at-b.at)){
   const row=addText(box,'div','');row.className='rem-item';
   const col=addText(row,'div','');
   addText(col,'b',item.title).dir='auto';
   const d=new Date(item.at);
   addText(col,'time',d.toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})).dateTime=d.toISOString();
   if(cancel){
    const button=addText(row,'button',t('cancel'));
    button.setAttribute('aria-label',t('cancel')+' · '+item.title);
    button.onclick=()=>change(item.id)
   }
  }
 }
 function update(){
  el('push').disabled=!ready||busy||submitted;
  el('all').disabled=busy;
  dialog.querySelectorAll('.rem-item button,input').forEach(n=>n.disabled=busy)
 }
 function selection(){
  let date,rows;
  if(plan)({date,rows}=plan);
  else{
   const value=el('at').value,title=el('title').value.trim();
   if(!title||title.length>140||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))throw Error('invalid');
   date=value.slice(0,10);
   rows=P.createPlan(value.slice(11),1,0,[title])
  }
  const result=upcomingReminders(date,rows,lang());
  if(plan)list(el('agenda'),result.alerts);
  if(!result.alerts.length)throw Error(plan?'noPlan':'past');
  return result
 }
 function fail(error){
  const key=error?.message;
  say(['denied','inactive','offline','unsupported','invalid','gap','full','past','noPlan'].includes(key)?key:'failed',true)
 }
 async function change(id){
  if(busy||!client)return;
  try{
   busy=true;update();say('saving');
   // add runs synchronously up to its own permission request in the click task.
   const next=await (id===undefined?client.add(selection().alerts):client.remove(id));
   list(el('existing'),next,true);submitted=id===undefined;
   say(submitted?'saved':'removed')
  }catch(error){fail(error)}
  finally{busy=false;update()}
 }
 el('push').onclick=()=>change();
 el('all').onclick=()=>{if(confirm(t('confirm')))change('all')};
 el('calendar').onclick=()=>{
  try{
   const {date,tasks}=selection();
   const body=calendarAlerts(P.toIcs(tasks,date));
   const a=document.createElement('a');
   const url=URL.createObjectURL(new Blob([body],{type:'text/calendar;charset=utf-8'}));
   a.href=url;a.download='EDWIN-alerts-'+date+'.ics';document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);say('guide')
  }catch(e){fail(e)}
 };
 el('single').oninput=()=>{submitted=false;update();say('')};
 el('close').onclick=()=>dialog.close();
 function open(task,schedule){
  translate();plan=schedule||null;ready=false;submitted=false;say('');
  el('many').hidden=!plan;el('single').hidden=!!plan;
  if(plan){
   el('agenda').replaceChildren();
   try{selection()}catch(e){fail(e)}
  }else{
   el('title').value=task?.kind==='task'?task.title:t('example');
   const d=new Date(Date.now()+10*60000);
   el('at').value=new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)
  }
  el('availability').textContent=t('checking');
  el('existing').replaceChildren();el('all').hidden=true;
  update();dialog.showModal();dialog.scrollTop=0;
  const check=++checked;
  Promise.resolve().then(()=>client?client.status():{state:'unsupported'}).catch(()=>({state:'offline'})).then(result=>{
   if(check!==checked)return;
   const state=['ready','install','denied','unsupported','offline','inactive'].includes(result?.state)?result.state:'unsupported';
   ready=state==='ready';el('availability').textContent=t(state==='install'?'apple':state);update()
  });
  if(client)Promise.resolve().then(()=>client.list()).then(records=>{
   if(check===checked&&!busy&&!submitted){list(el('existing'),records,true);update()}
  }).catch(()=>{if(check===checked&&!busy&&!submitted)el('existing').textContent=t('listFail')})
 }
 return {open,translate}
}

function addReminders(input,endpoint) {
 const {reminderClient}=require('./reminder-client.js');
 function patch(token,replacement){
  if(input.split(token).length!==2)throw Error('Expected one reminder anchor: '+token);
  input=input.replace(token,()=>replacement)
 }
 const script='globalThis.EdwinReminders=('+controls.toString()+')('+[JSON.stringify(endpoint),reminderClient.toString(),calendarAlerts.toString(),upcomingReminders.toString(),JSON.stringify(copy)].join(',')+');';
 if(/<\/script/i.test(script))throw Error('Invalid reminder module');
 patch('</style>',style+'\n</style>');
 patch('<span id="local"></span>','<div class="rem-meta"><span id="local"></span><button type="button" id="rem-open" aria-haspopup="dialog">'+bell+'<span data-rem="heading"></span></button></div>');
 patch('<button class="outline" id="calendar"', '<button class="outline" type="button" id="rem-plan" aria-haspopup="dialog">'+bell+'<span data-rem="plan"></span></button>\n            <button class="outline" id="calendar"');
 patch('<div id="toast"',dialog+'\n<div id="toast"');
 patch('<script>\n/* EDWIN Focus.', '<script>\n'+script+'\n</script>\n<script>\n/* EDWIN Focus.');
 patch('globalThis.EdwinSharing?.translate();','globalThis.EdwinSharing?.translate();\n    globalThis.EdwinReminders?.translate();');
 patch("$('calendar').onclick = ()=>{",`$('rem-open').onclick=()=>globalThis.EdwinReminders?.open(state.tasks[0]);
  $('rem-plan').onclick=()=>{if(rows)globalThis.EdwinReminders?.open(null,{date:$('day').value,rows})};
  $('calendar').onclick = ()=>{`);
 return input
}
module.exports={addReminders,upcomingReminders};
