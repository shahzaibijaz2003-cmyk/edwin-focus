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

// Compute from absolute times so a suspended phone never accumulates drift.
function nextReminder(items,now,lang){
 const pending=items.filter(row=>Number.isSafeInteger(row?.at)&&row.at>now&&row.at<=8640000000000000);
 if(!pending.length)return null;
 const item=pending.reduce((a,b)=>a.at<=b.at?a:b);
 const ms=item.at-now,minutes=Math.ceil(ms/60000),ur=lang==='ur';
 const days=Math.floor(minutes/1440),hours=Math.floor(minutes/60)%24,mins=minutes%60;
 const parts=[];
 if(ms<60000)parts.push(Math.ceil(ms/1000)+' sec');
 else{
  if(days)parts.push(days+(ur?' din':days===1?' day':' days'));
  if(hours)parts.push(hours+(ur?(hours===1?' ghanta':' ghante'):' hr'));
  if(mins&&!days)parts.push(mins+' min');
 }
 const value=parts.join(' ');
 return {item,count:pending.length,label:ur?value+' baad':'In '+value};
}

// Pure reminder rules. Day offsets are civil days, not 24-hour increments.
// A repeated local time uses the first occurrence. A skipped time needs review.
function repeatRules(){
 const day=86400000;
 const fmt=date=>new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
 const local=value=>{
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))throw Error('invalid');
  const d=new Date(value);
  if(!Number.isFinite(+d))throw Error('invalid');
  if(fmt(d)!==value)throw Error('gap');
  return d;
 };
 const nextDay=(date,n)=>new Date(Date.parse(date+'T00:00Z')+day*n).toISOString().slice(0,10);
 // An unavailable date (the 31st in April, for example) is skipped, never
 // silently shifted to another day. Dates can be exported beyond push's limit.
 function expand({value,repeat='once',days=[],until,title,lang},now=Date.now()){
  const first=local(value),start=value.slice(0,10),time=value.slice(10);
  if(!title||title.length>140||!['once','daily','weekdays','weekly','monthly'].includes(repeat))throw Error('invalid');
  if(+first<=now)throw Error('past');
  if(repeat==='once')until=start;
  if(!/^\d{4}-\d\d-\d\d$/.test(until)||until<start||until>nextDay(start,365)||nextDay(until,0)!==until)throw Error('endDate');
  if(repeat==='weekly'&&(!days.length||days.some(d=>!Number.isInteger(d)||d<0||d>6)))throw Error('weekDay');
  const all=[];
  for(let n=0;n<=365;n++){
   const date=nextDay(start,n);
   if(date>until)break;
   const weekday=new Date(date+'T00:00Z').getUTCDay();
   if(repeat==='weekdays'&&(weekday===6||weekday===0))continue;
   if(repeat==='weekly'&&!days.includes(weekday))continue;
   if(repeat==='monthly'&&date.slice(-2)!==start.slice(-2))continue;
   const at=+local(date+time);
   all.push({at,title,lang});
  }
  if(!all.length)throw Error('weekDay');
  return {all,device:all.filter(item=>item.at<=now+30*day)};
 }
 function parse(raw,now=Date.now()){
  let line=String(raw).replace(/\s+/g,' ').trim().replace(/^(?:hey\s+)?edwin[, ]+/i,'')
   .replace(/\b(?:monday to friday|mon to fri)\b/i,'weekdays');
  const tidy=()=>{
   const title=line.trim().replace(/^(?:please\s+)?(?:remind me(?:\s+to)?|yaad dila(?:na|o)|mujh(?:e|ay) yaad dila(?:na|o))\b[\s,:-]*/i,'')
    .replace(/^[\s,.:!-]+|[\s,.:!-]+$/g,'').replace(/\s+/g,' ');
   if(!title||title.length>140)throw Error('parseHelp');
   return title;
  };
  if(line.length>300)throw Error('parseHelp');
  const relative=line.match(/\bin\s+(\d{1,4})\s*(min(?:ute)?s?|hours?|hrs?)\b|\b(\d{1,4})\s*(min(?:ute)?s?|ghant[ae]y?)\s+baad\b/i);
  if(relative){
   line=line.replace(relative[0],' ');
   const minutes=Number(relative[1]||relative[3])*(/^[hg]/i.test(relative[2]||relative[4])?60:1);
   if(!minutes||/\b(?:har|roz|every|daily|weekly|monthly|today|tomorrow|kal|aaj)\b/i.test(line))throw Error('parseHelp');
   return {title:tidy(),value:fmt(new Date(Math.ceil(now/60000)*60000+minutes*60000)),repeat:'once',days:[]};
  }
  let ordinal=0,repeat='once',offset=0,explicit=false,days=[];
  const monthly=line.match(/\b(?:on\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+of\s+every\s+month\b|\b(?:every month(?: on)?(?: the)?|har mahin(?:a|e|ay)(?: ki)?)\s+(\d{1,2})(?:st|nd|rd|th|\s+tar(?:ee|i)kh)?(?:\s+ko)?\b/i);
  if(monthly){
   ordinal=Number(monthly[1]||monthly[2]);
   if(ordinal<1||ordinal>31)throw Error('parseHelp');
   repeat='monthly';line=line.replace(monthly[0],' ');
  }
  const times=[...line.matchAll(/\b(?:at\s+)?(?:(subah|shaam|sham|raat|rat|dopahar|dopehar)\s+)?(\d{1,2})(?::(\d\d))?\s*(am|pm|baj(?:ay|e))?\b/gi)]
   .filter(m=>m[1]||m[3]||m[4]||/^at /i.test(m[0]));
  if(times.length!==1)throw Error('parseHelp');
  const [time]=times;
  const period=time[1]?.toLowerCase(),suffix=time[4]?.toLowerCase();
  let hour=Number(time[2]),minute=Number(time[3]||0);
  const am=period==='subah'||suffix==='am',pm=period&&period!=='subah'||suffix==='pm';
  if(minute>59||hour>23||((am||pm)&&(hour<1||hour>12))||(am&&pm))throw Error('parseHelp');
  if(!am&&!pm&&hour>=1&&hour<=12&&(!time[3]||(/^baj/.test(suffix||'')&&time[2][0]!=='0')))throw Error('ambiguous');
  if(pm||am)hour=hour%12+(pm?12:0);
  if(period&&/^(raat|rat)$/.test(period)&&(+time[2]===12||+time[2]<5)&&!/^[ap]m$/.test(suffix||''))hour%=12;
  line=line.replace(time[0],' ');
  const weekdayNames=['sun|sunday|itwar|aitwar','mon|monday|peer|pir','tue|tuesday|mangal','wed|wednesday|budh','thu|thursday|jumeraat|jumerat','fri|friday|jumma|juma|jummah','sat|saturday|hafta'];
  const dayPattern=new RegExp('\\b(?:(every|har|each|on)\\s+)?('+weekdayNames.join('|')+')(?:\\s+ko)?\\b','i');
  const named=line.match(dayPattern);
  if(named){
   if(monthly)throw Error('parseHelp');
   days=[weekdayNames.findIndex(names=>names.split('|').includes(named[2].toLowerCase()))];
   if(named[1]&&!/^on$/i.test(named[1]))repeat='weekly';
   line=line.replace(named[0],' ');
  }
  for(const [key,re] of [
   ['weekdays',/\b(?:every weekday|weekdays|monday to friday|har weekday)\b/i],
   ['daily',/\b(?:daily|every day|each day|roz(?:ana)?|har (?:roz|din))\b/i],
   ['weekly',/\b(?:weekly|every week|har haft(?:a|e|ay))\b/i],
   ['monthly',/\b(?:monthly|every month|har mahin(?:a|e|ay))\b/i]
  ]){
   if(!re.test(line))continue;
   if(repeat!=='once'||(days.length&&key!=='weekly'))throw Error('parseHelp');
   line=line.replace(re,' ');repeat=key;
  }
  const when=line.match(/\b(today|tomorrow|aaj|kal)\b/i);
  if(when){
   if(days.length||ordinal)throw Error('parseHelp');
   offset=/tomorrow|kal/i.test(when[0])?1:0;explicit=true;
   line=line.replace(when[0],' ');
  }
  if(/\b(?:daily|weekly|monthly|weekdays|every|har|today|tomorrow|kal|aaj|baj(?:ay|e))\b|\d+:\d\d/i.test(line)||dayPattern.test(line))throw Error('parseHelp');
  const today=fmt(new Date(now)).slice(0,10);
  for(;offset<=75;offset++){
   const date=nextDay(today,offset),weekday=new Date(date+'T00:00Z').getUTCDay();
   if((days.length&&!days.includes(weekday))||(repeat==='weekdays'&&(weekday===6||weekday===0))||(ordinal&&Number(date.slice(-2))!==ordinal))continue;
   const value=date+'T'+String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0');
   if(+local(value)<=now){
    if(explicit)throw Error('past');
    continue;
   }
   if(repeat==='weekly'&&!days.length)days=[weekday];
   return {title:tidy(),value,repeat,days};
  }
  throw Error('parseHelp');
 }
 // Reuse the planner's UTF-8 folding and escaping for every occurrence.
 function toCalendar(alerts,planner){
  if(!alerts?.length)throw Error('invalid');
  const pieces=alerts.map(({at,title})=>{
   const value=fmt(new Date(at));
   const one=planner.toIcs(planner.createPlan(value.slice(11),1,0,[title]),value.slice(0,10));
   return one.slice(one.indexOf('BEGIN:VEVENT'),one.indexOf('END:VCALENDAR'));
  });
  return 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//EDWIN//Focus//EN\r\nCALSCALE:GREGORIAN\r\n'+pieces.join('')+'END:VCALENDAR\r\n';
 }
 return {expand,parse,toCalendar,nextDay};
}

const bell='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7M10 20a2.3 2.3 0 0 0 4 0M12 2V1"/></svg>';
const style=`
#rem-repeat,#rem-until,#rem-phrase{font-size:16px;min-height:46px;appearance:auto}
#rem-until{appearance:none}
#rem-days>div{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;padding-block:6px}
#rem-days button{min-height:40px;padding:4px 1px;background:var(--wash);color:var(--leaf);font-size:13px;border-radius:9px}
#rem-days button[aria-pressed=true]{color:var(--card);background:var(--leaf)}
#rem-preview{background:var(--wash);padding:12px 14px;border:1px solid var(--line);border-radius:12px;line-height:1.55;font-size:14px}
#rem-preview small{display:block;color:var(--muted);font-size:13px;margin-top:3px}
#rem-preview details{margin:0;max-height:160px;overflow:auto}
#rem-preview summary{font-size:14px}
#rem-dialog #rem-natural{background:var(--wash);border-radius:12px;padding:0 12px;margin:0 0 16px}
#rem-natural summary{font-size:14px;color:var(--leaf)}
#rem-natural label{margin-bottom:5px}
#rem-natural button{margin:2px 0 12px}
#rem-natural p:empty{display:none}
#rem-dialog .series-remove{display:block;padding:4px 0;font-size:13px;text-align:left}
#rem-dialog .series-tag{font-size:12px;color:var(--muted)}
@media(max-width:390px){#rem-single .duo{grid-template-columns:minmax(0,1fr)}#rem-days button{font-size:11px}}

#rem-next{display:flex;align-items:center;text-align:left;width:100%;margin:0 0 14px;padding:13px 18px;gap:14px;border:1px solid var(--line);border-radius:16px;background:var(--card);color:var(--ink);box-shadow:0 2px 6px #143b2c04}
#rem-next:hover{border-color:var(--leaf)}
#rem-next .rem-mark{display:grid;place-items:center;flex:none;width:38px;height:38px;border-radius:12px;background:var(--wash);color:var(--leaf)}
#rem-next .rem-mark svg{width:21px;height:21px}
.rem-caption{display:flex;gap:3px;flex-direction:column;flex:1;min-width:0}
.rem-caption small{font-size:12px;font-weight:400;color:var(--muted)}
#rem-next-title{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:16px}
.rem-timing{display:grid;gap:4px;text-align:right;font-size:12px;font-weight:400;color:var(--muted);font-variant-numeric:tabular-nums}
#rem-left{font-weight:700;font-size:15px;color:var(--leaf)}
#rem-next .rem-jump{flex:none;color:var(--leaf);width:16px;height:16px}
#rem-count{margin-left:5px;font-weight:700;color:var(--leaf)}
#rem-list-head{scroll-margin:20px}
@media(max-width:600px){
 #rem-next{padding:11px 12px;gap:9px;margin-bottom:12px;border-radius:14px}
 #rem-next-title{font-size:14px}
 #rem-left{font-size:13px}
 .rem-timing,.rem-caption small{font-size:11px}
 #rem-next .rem-mark{height:33px;width:33px}
 #rem-next .rem-jump{display:none}
}
@media(max-width:360px){#rem-next .rem-mark{display:none}}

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
#rem-quick{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:-4px 0 14px}
#rem-quick button,#rem-retry{background:var(--wash,#edf5f1);border:1px solid var(--line);color:var(--leaf);font-size:13px;border-radius:10px;min-height:38px;padding:7px 10px}
#rem-quick button:hover:not(:disabled),#rem-retry:hover:not(:disabled){border-color:var(--leaf)}
#rem-quick button[aria-pressed=true]{background:var(--leaf);color:var(--card);border-color:var(--leaf)}
#rem-retry{display:flex;margin-top:-3px}
#pending .task-bell{color:var(--muted)}
#pending .task-bell:hover{color:var(--leaf);background:var(--wash)}
#pending .task-bell svg{width:17px;height:17px}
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
[data-theme=dark] #rem-open,[data-theme=dark] #rem-availability,[data-theme=dark] #rem-message:not(:empty){background:var(--wash,#1e403a);color:var(--leaf,#95e1cc)}
[data-theme=dark] #rem-message[data-error="true"]:not(:empty){background:#43291d;color:#ffbe97}
[data-theme=dark] .rem-item button{color:#ffb29c}
@media(max-width:600px){
 #desk>.meta{flex-wrap:wrap;gap:5px}
 .rem-meta{gap:7px;flex:1 1 auto;justify-content:flex-end}
 #rem-open{padding:6px 9px;gap:6px}
 #rem-dialog{padding:17px}
 #rem-quick{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
 #rem-quick button{padding:6px;min-height:40px}
}
@media(max-width:455px){.rem-meta{flex-basis:100%;justify-content:space-between}#desk>.meta{gap:9px}}
#rem-dialog>.row{position:sticky;top:-24px;z-index:2;background:var(--card);padding-block:12px}
#rem-list-head{scroll-margin:78px}
#rem-dialog .rem-item{flex-wrap:wrap;row-gap:6px;padding:12px 0}
#rem-dialog .rem-item .rem-snooze{display:flex;flex:0 0 100%;gap:6px;align-items:center;flex-wrap:wrap}
#rem-dialog .rem-snooze span{font-size:13px;color:var(--muted);margin-right:auto}
#rem-dialog .rem-snooze button,#rem-dialog .rem-ack{color:var(--leaf);background:var(--wash);padding:7px 10px;border-radius:10px;font-size:13px;min-height:40px}
#rem-dialog .rem-snooze button:hover,#rem-dialog .rem-ack:hover{box-shadow:inset 0 0 0 1px var(--leaf)}
#rem-dialog .rem-seen{font-size:13px;color:var(--muted)}
#rem-clear-history{margin-top:12px}
@media(max-width:600px){#rem-dialog>.row{top:-17px}}
@media(max-width:390px){#rem-dialog .rem-snooze button{padding:7px;font-size:12px}}
`;
const dashboard=`
    <button id="rem-next" type="button" aria-haspopup="dialog" hidden>
      <span class="rem-mark">${bell}</span>
      <span class="rem-caption"><small><span data-rem="next"></span><span id="rem-count"></span></small><b dir="auto" id="rem-next-title"></b></span>
      <span class="rem-timing"><b id="rem-left"></b><time id="rem-due"></time></span>
      <svg class="rem-jump" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
    </button>`;
const dialog=`
<dialog id="rem-dialog" aria-labelledby="rem-head">
  <div class="row"><h2 id="rem-head" data-rem="heading"></h2><button id="rem-close" type="button" class="icon">×</button></div>
  <div id="rem-single">
    <details id="rem-natural">
      <summary data-rem="quickType"></summary>
      <label><span data-rem="phrase"></span><input id="rem-phrase" maxlength="300" autocomplete="off" dir="auto"></label>
      <button type="button" class="outline" id="rem-read" data-rem="read"></button>
      <p class="hint" role="status" id="rem-parse-result"></p>
    </details>
    <label><span data-rem="title"></span><input id="rem-title" autocomplete="off" dir="auto" maxlength="140" required></label>
    <label><span data-rem="time"></span><input type="datetime-local" step="60" id="rem-at" required></label>
    <div id="rem-quick">
      <button type="button" id="rem-five" data-rem="five"></button>
      <button type="button" id="rem-fifteen" data-rem="fifteen"></button>
      <button type="button" id="rem-hour" data-rem="hour"></button>
      <button type="button" id="rem-tomorrow" data-rem="tomorrow"></button>
    </div>
    <div class="duo">
      <label><span data-rem="repeat"></span><select id="rem-repeat">
        <option value="once" data-rem="once"></option>
        <option value="daily" data-rem="daily"></option>
        <option value="weekdays" data-rem="weekdays"></option>
        <option value="weekly" data-rem="weekly"></option>
        <option value="monthly" data-rem="monthly"></option>
      </select></label>
      <label id="rem-through" hidden><span data-rem="through"></span><input id="rem-until" type="date"></label>
    </div>
    <div id="rem-days" role="group" aria-labelledby="rem-repeat-label" hidden>
      <span class="hint" id="rem-repeat-label" data-rem="chooseDays"></span>
      <div>${[1,2,3,4,5,6,0].map(d=>'<button type="button" aria-pressed="false" id="rem-day'+d+'" data-rem="day'+d+'"></button>').join('')}</div>
    </div>
    <div id="rem-preview" role="status" hidden></div>
  </div>
  <div id="rem-many" hidden><p data-rem="planHint"></p><div id="rem-agenda"></div></div>
  <p id="rem-availability" role="status"></p>
  <button type="button" id="rem-retry" data-rem="retry" hidden></button>
  <p class="hint" id="rem-linked" data-rem="linked" hidden></p>
  <p class="hint" data-rem="notice"></p>
  <button class="dark wide" id="rem-push" type="button" disabled>${bell}<span id="rem-send" data-rem="send"></span></button>
  <button class="outline wide" id="rem-calendar" type="button" data-rem="calendar"></button>
  <p id="rem-message" role="status" aria-live="polite"></p>
  <details><summary data-rem="help"></summary>
    <p class="hint" data-rem="apple"></p>
    <p class="hint" data-rem="sound"></p>
    <p class="hint" data-rem="guide"></p>
  </details>
  <div class="rem-group"><h3 id="rem-list-head" tabindex="-1" data-rem="upcoming"></h3>
    <p class="hint" data-rem="independent"></p>
    <div id="rem-existing"></div>
    <button class="risk outline" id="rem-all" type="button" data-rem="clear" hidden></button>
  </div>
  <div id="rem-past" class="rem-group" hidden>
    <h3 data-rem="recent"></h3>
    <p class="hint" data-rem="recentInfo"></p>
    <div id="rem-past-list"></div>
    <button class="outline" type="button" id="rem-clear-history" data-rem="erase"></button>
  </div>
</dialog>`;

const copy={
 quickType:['Write a reminder in one line','Ek jumlay mein yaad dehani likhein'],
 phrase:['English or Roman Urdu','English ya Roman Urdu'],
 sample:['Call Mum every Friday at 9 pm','Har Jumma raat 9 baje Ammi ko call'],
 read:['Preview details','Pehle dekh lein'],
 parsed:['Check the title, local time and dates below. Nothing saved yet.','Neeche naam, waqt aur tareekhein check karein. Abhi save nahi hua.'],
 parseHelp:['Include a task and one clear time, e.g. “Call Mum every Friday at 9 pm”.','Kaam aur aik waqt likhein, jaisay “Har Jumma raat 9 baje Ammi ko call”.'],
 ambiguous:['Add am, pm or a 24-hour time like 21:00.','Subah, shaam ya raat bhi likhein, ya 21:00 jaisa waqt dein.'],
 repeat:['Repeat','Dohraayein'],once:['Once','Aik baar'],daily:['Daily','Rozana'],weekdays:['Mon to Fri','Peer se Jumma'],
 weekly:['Weekly','Har haftay'],monthly:['Monthly','Har mahinay'],through:['Through date','Aakhri tareekh'],
 chooseDays:['Repeat on','Din chunein'],
 day1:['Mon','Peer'],day2:['Tue','Man'],day3:['Wed','Budh'],day4:['Thu','Jumr'],day5:['Fri','Jum'],day6:['Sat','Haf'],day0:['Sun','Itw'],
 weekDay:['Choose at least one weekday within these dates.','In tareekhon mein kam az kam aik din chunein.'],
 endDate:['Choose an end date within 365 days of the start.','Pehli tareekh se 365 din ke andar aakhri tareekh chunein.'],
 deviceCount:['Device alerts','Device alerts'],
 viewDates:['Preview all dates','Saari tareekhein dekhein'],
 finite:['Device alerts cover only the next 30 days and stop at the date shown. Download the calendar for the full series.','Device alerts sirf aglay 30 din tak lagtay hain aur dikhai gayi tareekh par ruk jate hain. Puri series ke liye calendar file lein.'],
 skipMonth:['Months without this date are skipped.','Jis mahinay mein yeh tareekh nahi hogi, us mein alert nahi aayega.'],
 singleCancel:['Cancel one','Aik hatayein'],seriesCancel:['Cancel series','Puri series hatayein'],
 confirmSeries:['Cancel the remaining device alerts in this series? Imported calendar events stay in your calendar.','Is series ke baqi device alerts hata dein? Calendar mein import kiye alerts alag rahenge.'],
 overlap:['An alert with this name and time already exists. Review the list or change your dates.','Is waqt aur naam ka alert pehle se hai. Fehrist dekhein ya tareekhein badlein.'],
 independentRepeat:['Repeating reminders keep their own dates, even if a task changes.','Agar kaam ki tareekh badlay to bhi series ki tareekhein nahi badlein gi.'],

 recent:['Recent reminders','Guzri hui yaad dehaniyan'],
 recentInfo:['Last 7 days, up to 50. These are scheduled times. Delivery is unconfirmed.','Pichlay 7 din ke 50 tak muqarrar auqaat. Alert milne ki tasdeeq nahi hui.'],
 seen:['Seen','Dekh liya'],mark:['Mark seen','Dekh liya'],
 snooze:['Snooze','Dobara'],delay:['Delay','Aagay karein'],
 postponed:['Reminder rescheduled.','Yaad dehani ka waqt badal gaya.'],
 erase:['Clear history','Record saaf karein'],
 eraseAsk:['Clear past reminders on this device? Upcoming alerts stay scheduled.','Is device par guzri yaad dehaniyan hata dein? Aanay walay alerts barqarar rahenge.'],
 updated:['Linked reminders updated.','Juri yaad dehaniyan badal di gayi hain.'],
 syncFail:['Task saved. Check linked alerts in Reminders. The update failed.','Kaam save ho gaya. Yaad dehani nahi badli. Alerts check karein.'],
 linked:['This alert follows the task name and due date. A custom alert name stays as written.','Yeh alert kaam ke naam aur tareekh ke saath badlay ga. Agar alag naam likhen to woh barqarar rahay ga.'],
 sound:['For sound, turn off Silent Mode and check Settings → Notifications → EDWIN Focus → Sounds. Focus modes can silence alerts.','Awaaz ke liye Silent Mode band karein aur Settings → Notifications → EDWIN Focus → Sounds check karein. Focus mode se bhi awaaz band ho sakti hai.'],

 next:['Next reminder','Agli yaad dehani'],today:['Today','Aaj'],tomorrowLabel:['Tomorrow','Kal'],
 heading:['Reminders','Yaad dehani'],
 plan:['Remind me of tasks','Kaam yaad dilayein'],
 planHint:['Upcoming tasks only, in local time. Breaks and past start times are skipped.','Sirf aanay walay kaam, aap ke maqami waqt par. Waqfay aur guzray huay auqaat shaamil nahi.'],
 title:['Reminder title','Yaad dehani ka naam'],
 example:['Focus time','Kaam ka waqt'],
 time:['Local date and time','Maqami tareekh aur waqt'],
 five:['+5 min','+5 min'],fifteen:['+15 min','+15 min'],hour:['+1 hour','+1 ghanta'],
 tomorrow:['Tomorrow 9 am','Kal subah 9 bajay'],
 retry:['Retry availability','Dobara check karein'],
 close:['Close reminders','Band karein'],
 send:['Set device reminders','Device par yaad dehani lagayein'],
 calendar:['Download calendar alerts (.ics)','Calendar alerts lein (.ics)'],
 notice:['Device alerts share your browser’s push address and due times with EDWIN for up to 30 days. Titles stay here, appear in 7-day history and may show on the lock screen. Alerts can arrive late.',
   'Device alerts ke liye browser ka push pata aur waqt 30 din tak EDWIN ke paas rehte hain. Naam isi device par 7 din ke record mein rehte hain aur lock screen par nazar aa sakte hain. Alert der se aa sakta hai.'],
 help:['iPhone and calendar setup','iPhone aur calendar ki madad'],
 apple:['On iPhone, open EDWIN in Safari, tap Share, choose Add to Home Screen and open the new icon. Set a device reminder there and allow notifications.',
   'iPhone par Safari mein EDWIN kholein. Share mein Add to Home Screen dabayein. Naye icon se EDWIN khol kar yaad dehani lagayein aur notifications ki ijazat dein.'],
 guide:['Import the .ics file once in your calendar. Check local times and turn on alerts. Calendar files include titles and may sync to your calendar account. Skip duplicate imports.',
   'Calendar mein .ics file aik baar import karein. Maqami waqt check karein aur alerts on karein. File mein naam bhi hote hain jo calendar account par sync ho sakte hain.'],
 upcoming:['Device reminders','Device ki yaad dehaniyan'],
 independent:['One-off task reminders follow changes to the task name and due date. Cancel alerts separately here and in your calendar.',
   'Kaam ki ghanti se aik baar ke alerts naam aur tareekh ke saath badalte hain. Alerts yahan aur calendar mein alag se hatayein.'],
 cancel:['Cancel','Hatayein'],clear:['Cancel all device alerts','Saari yaad dehaniyan hatayein'],
 confirm:['Cancel all EDWIN reminders on this browser?','Is browser par EDWIN ki saari yaad dehaniyan hata dein?'],
 checking:['Checking device alerts…','Device check ho raha hai…'],
 ready:['Set up to 50 reminders in the next 30 days. Allow notifications when prompted.','Aglay 30 din mein 50 tak yaad dehaniyan laga sakte hain. Poochne par notifications ki ijazat dein.'],
 inactive:['Device reminders are temporarily unavailable. Try again in a minute or use calendar alerts.','Device alerts filhaal dastiyab nahi. Aik minute baad dobara check karein ya Calendar alerts lein.'],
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

function controls(endpoint,reminderClient,calendarAlerts,upcomingReminders,copy,compute=nextReminder,rules=repeatRules()){
 const el=id=>document.getElementById('rem-'+id), dialog=el('dialog');
 const lang=()=>document.documentElement.lang.startsWith('ur')?'ur':'en';
 const t=k=>copy[k][lang()==='ur'?1:0];
 const P=globalThis.EdwinPlan;
 let linkedTask=null,client,plan=null,busy=false,ready=false,checked=0,opened=0,submitted=false;
 try{client=reminderClient(endpoint)}catch{client=null}
 // This panel only reads existing local alarms. It never requests push permission.
 let saved=[],refreshId=0,timerId=null;
 function paint(){
  if(timerId!==null)clearTimeout(timerId);
  timerId=null;
  const now=Date.now(),next=compute(saved,now,lang());
  el('next').hidden=!next;
  if(!next){el('next-title').textContent='';return}
  const {item,label,count}=next;
  const at=new Date(item.at),today=new Date(now),tomorrow=new Date(now);
  tomorrow.setDate(today.getDate()+1);
  const day=at.toDateString()===today.toDateString()?t('today'):
    at.toDateString()===tomorrow.toDateString()?t('tomorrowLabel'):
    at.toLocaleDateString('en-GB',{day:'numeric',month:'short'});
  const write=(id,value)=>{if(el(id).textContent!==value)el(id).textContent=value};
  write('next-title',item.title);
  write('count',count>1?'+'+(count-1):'');
  write('left',label);
  write('due',day+' · '+at.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',hour12:true}));
  el('due').dateTime=at.toISOString();
  if(document.hidden)return;
  const ms=item.at-now,unit=ms<=60000?1000:60000;
  timerId=setTimeout(()=>{
   if(Date.now()>=item.at && dialog.open && !busy)list(el('existing'),saved.filter(row=>row.at>Date.now()),true);
   paint();
  },ms%unit||unit);
 }
 function remember(rows){
  refreshId++;
  saved=rows;
  paint()
 }
 async function refresh(){
  if(!client||busy||document.hidden)return;
  const id=++refreshId;
  try{
   const records=await client.list();
   if(id!==refreshId||busy)return;
   remember(records);
   if(dialog.open)list(el('existing'),records,true)
  }catch{if(id===refreshId)remember([])}
 }
 function translate(){
  document.querySelectorAll('[data-rem]').forEach(n=>n.textContent=t(n.dataset.rem));
  el('phrase').placeholder=t('sample');
  el('close').setAttribute('aria-label',t('close'));
  paint();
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
  if(cancel){el('all').hidden=!items.length;showHistory()}
  if(!items.length){addText(box,'p',t(cancel?'empty':'noPlan')).className='hint';return}
  const displayed=new Set();
  for(const item of items.slice().sort((a,b)=>a.at-b.at)){
   const row=addText(box,'div','');row.className='rem-item';
   const col=addText(row,'div','');
   addText(col,'b',item.title).dir='auto';
   const d=new Date(item.at);
   addText(col,'time',d.toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})).dateTime=d.toISOString();
   if(cancel){
    const grouped=!!item.seriesId;
    if(grouped){
     addText(col,'span',t(item.repeat)).className='series-tag';
     if(!displayed.has(item.seriesId)){
      displayed.add(item.seriesId);
      const n=items.filter(v=>v.seriesId===item.seriesId).length;
      const remove=addText(col,'button',t('seriesCancel')+' ('+n+')');
      remove.className='series-remove';
      remove.type='button';
      remove.onclick=()=>{if(confirm(t('confirmSeries')))return change({seriesId:item.seriesId})};
     }
    }
    const button=addText(row,'button',t(grouped?'singleCancel':'cancel'));
    button.setAttribute('aria-label',t(grouped?'singleCancel':'cancel')+' · '+item.title+' · '+fmtAt(item.at));
    button.onclick=()=>change(item.id);
    snoozeButtons(row,item,false)
   }
  }
 }
 function snoozeButtons(row,item,past){
  const tools=addText(row,'div','');
  tools.className='rem-snooze';
  addText(tools,'span',t(past?'snooze':'delay'));
  for(const minutes of [5,10,15]){
   const b=addText(tools,'button',(past?'':'+')+minutes+' min');
   b.type='button';
   b.dataset.schedule='yes';
   b.setAttribute('aria-label',t(past?'snooze':'delay')+' '+minutes+' min · '+item.title);
   b.onclick=()=>journalAction('snooze',item,minutes)
  }
 }
 let historyVersion=0;
 async function showHistory(){
  if(!client?.history)return;
  const version=++historyVersion;
  try{
   const recent=await client.history();
   if(version!==historyVersion)return;
   const box=el('past-list');
   box.replaceChildren();
   el('past').hidden=!recent.length;
   for(const item of recent){
    const row=addText(box,'div','');
    row.className='rem-item';
    const col=addText(row,'div','');
    addText(col,'b',item.title).dir='auto';
    const d=new Date(item.at);
    addText(col,'time',d.toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})).dateTime=d.toISOString();
    if(item.seen)addText(row,'span',t('seen')).className='rem-seen';
    else{
     const read=addText(row,'button',t('mark'));
     read.className='rem-ack';
     read.type='button';
     read.setAttribute('aria-label',t('mark')+' · '+item.title);
     read.onclick=()=>journalAction('ack',item);
     snoozeButtons(row,item,true);
    }
   }
   update();
  }catch{if(version===historyVersion)say('listFail',true)}
 }
 async function journalAction(action,item,minutes){
  if(busy||!client)return;
  try{
   busy=true;update();say('saving');
   if(action==='snooze'){
    const rows=await client.snooze(item,minutes);
    remember(rows);list(el('existing'),rows,true);
    say('postponed');
   }else{
    if(action==='ack')await client.acknowledge(item.id);
    else await client.clearHistory();
    await showHistory();say('');
   }
  }catch(e){fail(e)}
  finally{busy=false;update()}
 }
 el('clear-history').onclick=()=>{if(confirm(t('eraseAsk')))journalAction('clear')};
 async function edited(previous,item,toast){
  if(!client?.revise||!previous?.uid||item.kind!=='task'||
     (previous.title===item.title&&previous.due===item.due))return;
  try{
   const rows=await client.revise(previous,item);
   if(rows){remember(rows);toast(t('updated'))}
  }catch{toast(t('syncFail'));refresh()}
 }
 function update(){
  let invalid=false;
  if(repeat()!=='once')try{invalid=!series().device.length}catch{invalid=true}
  el('push').disabled=!ready||busy||submitted||invalid||pendingPhrase;
  el('calendar').disabled=busy||pendingPhrase;
  el('all').disabled=busy;
  el('retry').disabled=busy;
  el('clear-history').disabled=busy;
  dialog.querySelectorAll('.rem-item button,input,select,#rem-read,#rem-days button,#rem-quick button').forEach(n=>n.disabled=busy||(!ready&&n.dataset.schedule==='yes'))
 }
 function availability(state){
  ready=state==='ready';
  el('retry').hidden=state!=='inactive' && state!=='offline';
  el('availability').textContent=t(state==='install'?'apple':state);
  update()
 }
 function retry(){
  const check=++checked;
  availability('checking');
  Promise.resolve().then(()=>client?client.status():{state:'unsupported'}).catch(()=>({state:'offline'})).then(result=>{
   if(check!==checked)return;
   availability(['ready','install','denied','unsupported','offline','inactive'].includes(result?.state)?result.state:'unsupported')
  })
 }
 el('retry').onclick=()=>{if(!busy){say('');retry()}};
 const days=[0,1,2,3,4,5,6];
 let selectedDays=[],customUntil=false,pendingPhrase=false;
 const repeat=()=>plan?'once':el('repeat').value||'once';
 const fmtAt=at=>new Date(at).toLocaleString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
 function series(){
  return rules.expand({value:el('at').value,repeat:repeat(),days:selectedDays,
   until:el('until').value,title:el('title').value.trim(),lang:lang()});
 }
 function preview(){
  const mode=repeat(),box=el('preview');
  box.hidden=mode==='once';box.replaceChildren();
  el('through').hidden=mode==='once';
  el('days').hidden=mode!=='weekly';
  el('linked').hidden=!linkedTask||mode!=='once';
  el('send').textContent=t('send');
  el('calendar').textContent=t('calendar');
  if(mode==='once')return;
  for(const d of days)el('day'+d).setAttribute('aria-pressed',String(selectedDays.includes(d)));
  try{
   const {all,device}=series();
   const count=group=>group.length?' · '+group.length:' · 0';
   addText(box,'b',t('deviceCount')+count(device));
   if(device.length){
    addText(box,'div',fmtAt(device[0].at));
    if(device.length>1)addText(box,'div','→ '+fmtAt(device.at(-1).at));
   }
   if(all.length!==device.length)addText(box,'small',t('finite'));
   if(mode==='monthly')addText(box,'small',t('skipMonth'));
   if(linkedTask)addText(box,'small',t('independentRepeat'));
   const details=addText(box,'details','');
   addText(details,'summary',t('viewDates')+count(all));
   details.ontoggle=()=>{
    if(!details.open||details.childElementCount>1)return;
    for(const row of all)addText(details,'div',fmtAt(row.at));
   };
   el('send').textContent=t('send')+count(device);
   el('calendar').textContent=t('calendar')+count(all);
  }catch(e){addText(box,'span',t(['weekDay','endDate','gap','past'].includes(e.message)?e.message:'invalid'))}
 }
 function defaults(weekday=true){
  const value=el('at').value;
  if(value&&Number.isFinite(+new Date(value))){
   if(weekday)selectedDays=[new Date(value).getDay()];
   const start=value.slice(0,10),today=wallTime(new Date(Date.now())).slice(0,10);
   el('until').min=start;
   el('until').max=rules.nextDay(start,365);
   if(!customUntil)el('until').value=repeat()==='monthly'?rules.nextDay(start,364):
    start>rules.nextDay(today,29)?rules.nextDay(start,29):rules.nextDay(today,29);
  }
  preview();
 }
 function readPhrase(){
  if(plan||busy)return;
  try{
   const parsed=rules.parse(el('phrase').value);
   el('title').value=parsed.title;el('at').value=parsed.value;
   el('repeat').value=parsed.repeat;selectedDays=parsed.days;
   customUntil=false;pendingPhrase=false;submitted=false;
   selectShortcut(null);defaults(false);update();say('');
   el('parse-result').textContent=t('parsed');
  }catch(e){
   pendingPhrase=true;update();
   el('parse-result').textContent=t(['ambiguous','past','gap'].includes(e.message)?e.message:'parseHelp');
  }
 }
 el('read').onclick=readPhrase;
 el('phrase').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();readPhrase()}};
 el('phrase').oninput=()=>{
  pendingPhrase=!!el('phrase').value.trim();el('parse-result').textContent='';update()
 };
 el('natural').ontoggle=()=>{
  if(!el('natural').open&&pendingPhrase){
   pendingPhrase=false;el('phrase').value='';el('parse-result').textContent='';update();
  }
 };
 el('repeat').onchange=()=>{
  customUntil=false;defaults();submitted=false;update();say('')
 };
 el('until').onchange=()=>{customUntil=true;preview();submitted=false;update();say('')};
 for(const d of days)el('day'+d).onclick=()=>{
  selectedDays=selectedDays.includes(d)?selectedDays.filter(x=>x!==d):selectedDays.concat(d);
  submitted=false;preview();update();say('')
 };

 function selection(){
  if(repeat()!=='once'){
   const {device,all}=series();
   return {date:el('at').value.slice(0,10),alerts:device,all};
  }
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
  say(['denied','inactive','offline','unsupported','invalid','gap','full','past','noPlan','overlap','endDate','weekDay'].includes(key)?key:'failed',true)
 }
 async function change(id){
  if(busy||!client)return;
  try{
   busy=true;update();say('saving');
   // add runs synchronously up to its own permission request in the click task.
   const opts={keep:true};
   if(repeat()!=='once')opts.repeat=repeat();
   else if(linkedTask){
    opts.taskUid=linkedTask.uid;
    opts.linkedDay=linkedTask.due||'';
    opts.followTitle=linkedTask.title===el('title').value.trim();
   }
   const alerts=id===undefined?selection().alerts:null;
   const next=await (alerts?client.add(alerts,opts):client.remove(id));
   remember(next);list(el('existing'),next,true);submitted=id===undefined;
   say(submitted?'saved':'removed');
   if(submitted&&opts.repeat){
    el('message').textContent+=' '+t('deviceCount')+' · '+alerts.length+' → '+fmtAt(alerts.at(-1).at);
   }
  }catch(error){
   if(['inactive','offline','denied'].includes(error?.message))availability(error.message);
   fail(error)
  }
  finally{busy=false;update()}
 }
 el('push').onclick=()=>change();
 el('all').onclick=()=>{if(confirm(t('confirm')))change('all')};
 el('calendar').onclick=()=>{
  try{
   const {date,tasks,all}=selection();
   const body=calendarAlerts(all?rules.toCalendar(all,P):P.toIcs(tasks,date));
   const a=document.createElement('a');
   const url=URL.createObjectURL(new Blob([body],{type:'text/calendar;charset=utf-8'}));
   a.href=url;a.download='EDWIN-alerts-'+date+'.ics';document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);say('guide')
  }catch(e){fail(e)}
 };
 const shortcuts={five:5,fifteen:15,hour:60,tomorrow:null};
 function selectShortcut(selected){
  for(const name of Object.keys(shortcuts))el(name).setAttribute('aria-pressed',String(name===selected))
 }
 function wallTime(d){
  return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)
 }
 function changeTime(selected){
  selectShortcut(selected);defaults(selected!==null||selectedDays.length<=1);
  submitted=false;update();say('')
 }
 for(const [name,minutes] of Object.entries(shortcuts))el(name).onclick=()=>{
  if(plan||busy)return;
  const now=new Date(Date.now());
  const when=minutes===null?new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,9):new Date(+now+minutes*60000);
  el('at').value=wallTime(when);
  changeTime(name)
 };
 el('single').oninput=event=>{
  if(el('natural').contains?.(event?.target))return;
  if(event?.target===el('at'))changeTime(null);
  else if(event?.target===el('title')){preview();submitted=false;update();say('')}
  else {submitted=false;update();say('')}
 };
 el('close').onclick=()=>dialog.close();
 function open(task,schedule,showList=false){
  translate();plan=schedule||null;ready=false;submitted=false;say('');
  linkedTask=!plan&&task?.kind==='task'&&task.uid?task:null;
  el('natural').open=false;el('phrase').value='';el('parse-result').textContent='';
  customUntil=false;pendingPhrase=false;el('repeat').value='once';
  el('linked').hidden=!linkedTask;
  el('past').hidden=true;
  el('many').hidden=!plan;el('single').hidden=!!plan;
  if(plan){
   el('agenda').replaceChildren();
   try{selection()}catch(e){fail(e)}
  }else{
   el('title').value=task?.kind==='task'?task.title:t('example');
   const now=Date.now(),today=wallTime(new Date(now)).slice(0,10);
   el('at').value=task?.kind==='task'&&task.due>today?task.due+'T09:00':wallTime(new Date(now+10*60000));
   selectShortcut(null);defaults()
  }
  el('existing').replaceChildren();el('all').hidden=true;
  retry();dialog.showModal();dialog.scrollTop=0;
  const current=++opened;
  if(showList){
   list(el('existing'),saved.filter(r=>r.at>Date.now()),true);
   el('list-head').focus({preventScroll:true});
   el('list-head').scrollIntoView({block:'start'})
  }
  if(client)Promise.resolve().then(()=>client.list()).then(records=>{
   if(current===opened&&!busy&&!submitted){remember(records);list(el('existing'),records,true);update()}
  }).catch(()=>{if(current===opened&&!busy&&!submitted)el('existing').textContent=t('listFail')})
 }
 el('next').onclick=()=>open(null,null,true);
 document.addEventListener?.('visibilitychange',()=>{
  if(document.hidden){if(timerId!==null)clearTimeout(timerId);timerId=null}
  else {paint();refresh()}
 });
 globalThis.addEventListener?.('pageshow',event=>{if(event.persisted)refresh()});
 globalThis.addEventListener?.('focus',refresh);
 refresh();
 // Expire old titles on the next visit, even if the reminder panel stays closed.
 if(client?.history)client.history().catch(()=>{});
 // Public planner hooks never expose push addresses, token or subscription.
 function snapshot(){
  return saved.filter(r=>r.at>Date.now()).map(({id,at,title,taskUid,seriesId})=>({id,at,title,taskUid,seriesId}));
 }
 async function current(){
  if(!client)return [];
  const version=++refreshId;
  const rows=await client.list();
  if(version===refreshId&&!busy)remember(rows);
  return snapshot();
 }
 async function move(batch){
  if(!client?.move||busy)throw Error('offline');
  busy=true;
  try{
   const rows=await client.move(batch);remember(rows);
   if(dialog.open)list(el('existing'),rows,true);
   return snapshot();
  }finally{busy=false;update()}
 }
 function draft(task,at){
  open(task);
  if(Number.isFinite(at)){
   el('at').value=wallTime(new Date(at));defaults()
  }
 }
 function natural(text){
  open();el('natural').open=true;el('phrase').value=String(text);readPhrase();
 }
 return {open,translate,edited,snapshot,list:current,move,draft,natural,parse:rules.parse}
}

function addReminders(input,endpoint) {
 const {reminderClient}=require('./reminder-client.js');
 function patch(token,replacement){
  if(input.split(token).length!==2)throw Error('Expected one reminder anchor: '+token);
  input=input.replace(token,()=>replacement)
 }
 const script='globalThis.EdwinReminders=('+controls.toString()+')('+[JSON.stringify(endpoint),reminderClient.toString(),calendarAlerts.toString(),upcomingReminders.toString(),JSON.stringify(copy),nextReminder.toString(),'('+repeatRules.toString()+')()'].join(',')+');';
 if(/<\/script/i.test(script))throw Error('Invalid reminder module');
 patch('</style>',style+'\n</style>');
 patch('<section class="view" aria-labelledby="headline">',dashboard+'\n    <section class="view" aria-labelledby="headline">');
 patch('<span id="local"></span>','<div class="rem-meta"><span id="local"></span><button type="button" id="rem-open" aria-haspopup="dialog">'+bell+'<span data-rem="heading"></span></button></div>');
 patch('<button class="outline" id="calendar"', '<button class="outline" type="button" id="rem-plan" aria-haspopup="dialog">'+bell+'<span data-rem="plan"></span></button>\n            <button class="outline" id="calendar"');
 patch('<div id="toast"',dialog+'\n<div id="toast"');
 patch('<script>\n/* EDWIN Focus.', '<script>\n'+script+'\n</script>\n<script>\n/* EDWIN Focus.');
 patch('globalThis.EdwinSharing?.translate();','globalThis.EdwinSharing?.translate();\n    globalThis.EdwinReminders?.translate();');
 patch('/* online:linked-edit */',`if(original?.uid&&!warning)globalThis.EdwinReminders.edited(original,item,toast);`);
 patch('/* online:linked-init */',`function linkForReminder(task){
    if (!task.uid && !warning && globalThis.crypto?.randomUUID) {
      task.uid=crypto.randomUUID();
      save();
      if(warning)delete task.uid;
    }
  }`);
 patch('/* online:task-bell */',`if(task.kind==='task'){
        const bellButton=document.createElement('button');
        bellButton.type='button';
        bellButton.className='icon task-bell';
        bellButton.setAttribute('aria-haspopup','dialog');
        bellButton.append(icon('bell'));
        label(bellButton,(state.lang==='ur'?'Yaad dehani lagaayein':'Set reminder')+' · '+task.title);
        bellButton.addEventListener('click',()=>linkForReminder(task));
        bellButton.onclick=()=>globalThis.EdwinReminders.open(task);
        row.append(bellButton);
      }`);
 patch("$('calendar').onclick = ()=>{",`$('rem-open').onclick=()=>globalThis.EdwinReminders?.open(state.tasks[0]&&{...state.tasks[0],uid:undefined});
  $('rem-plan').onclick=()=>{if(rows)globalThis.EdwinReminders?.open(null,{date:$('day').value,rows})};
  $('calendar').onclick = ()=>{`);
 return input
}
module.exports={addReminders,upcomingReminders,nextReminder,repeatRules};
