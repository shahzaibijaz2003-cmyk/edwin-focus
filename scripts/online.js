'use strict';
// Hosted edition only. The portable HTML is built first and never imports this code.
const origin = 'https://edwin-focus-intake.gloriousotter3.chatgpt.site';

const style = `
#ef-feedback{color:var(--leaf)}
#ef-banner, .ef-choices, .ef-heading, .ef-stars, .ef-foot{display:flex;align-items:center}
#ef-banner{background:#e8efe7;border:1px solid #d5dfd4;margin:18px 0 0;padding:14px 18px;gap:8px 18px;border-radius:17px;font-size:14px;flex-wrap:wrap}
#ef-banner p{flex:1 1 415px}
#ef-banner b{font-weight:650}
.ef-choices{gap:9px;flex-wrap:wrap}
.ef-choices button{flex:1;background:var(--card);border:1px solid #98b3a5;white-space:nowrap;min-height:42px}
.ef-choices button:hover:not(:disabled){background:#d6e5d9}
#ef-banner .mini{display:inline;padding:0;min-height:0;font-size:14px;text-decoration:underline}
.ef-foot{gap:3px 20px;flex-wrap:wrap}
.ef-heading{justify-content:space-between;margin-bottom:16px;gap:8px}
.ef-heading .icon{font-size:23px}
.ef-dialog .hint{font-size:14px;margin:12px 0}
.ef-dialog button{font-size:14px}
.ef-dialog p,.ef-dialog legend{overflow-wrap:anywhere}
.ef-dialog .ef-state{background:#e8f0e7;border-radius:12px;padding:12px 14px;font-size:14px;margin:16px 0}
.ef-dialog fieldset{margin:0 0 16px;padding:0;border:none;min-width:0}
.ef-dialog legend{font-size:14px;font-weight:600;padding:0}
.ef-stars{gap:4px;flex-wrap:wrap;margin-top:8px}
.ef-stars button[data-score]{min-height:42px;width:42px;padding:0;border:1px solid var(--line);font-size:24px;color:var(--muted)}
.ef-stars button.filled{background:#ffdfb5;border-color:#dea760;color:#884711}
.ef-stars .mini{margin-left:6px}
.ef-dialog .ef-state:empty{display:none}
#ef-note{min-height:86px}
@media(max-width:850px){nav button{padding-inline:7px;gap:5px}}
@media(max-width:760px){.bar{flex-wrap:wrap;padding:13px 0 9px;gap:8px}nav{order:3;flex:0 0 100%;gap:3px}nav button{flex:1;padding:7px 4px;min-height:40px;font-size:14px}#ef-banner{padding:13px 14px;margin-top:12px}.ef-choices{width:100%}}
@media(max-width:420px){nav button svg{display:none}.ef-foot{gap:2px 12px}.ef-dialog{padding:17px}.ef-stars button[data-score]{width:38px}}
`;
const words = {
  feedback:['Feedback','Raaye'],
  privacy:['Privacy','Raazdaari'],
  caption:['Share usage stats?','Istemaal ki maloomat bhejein?'],
  summary:['With your permission, EDWIN counts page views and focus timer starts and finishes by language, device type and approximate country. A random browser ID lasts up to 90 days. Usage stats exclude tasks and notes.',
    'Aap ki ijazat se EDWIN page khulne aur focus timer shuru aur khatam hone ki ginati rakhega. Is mein zabaan, device ki qisam, mulk ka andaza aur 90 din tak ek random browser ID shaamil hain. Kaam aur notes in aankron mein nahi honge.'],
  details:['Details','Tafseel'],
  yes:['Allow','Ijazat dein'],no:['No thanks','Nahi, shukriya'],close:['Close','Band karein'],
  privacyTitle:['Your privacy','Aap ki raazdaari'],
  more:['The owner uses these counts to improve EDWIN. The server estimates your country from your network when possible. Hosting providers can see connection details such as IP addresses. Reports cover the latest 90 days and exclude task names, ideas and notes.',
    'Maalik in aankron ki madad se EDWIN behtar banata hai. Mumkin ho to server aap ke network se mulk ka andaza lagata hai. Hosting ki companies IP address jaisi maloomat dekh sakti hain. Reports mein pichhle 90 din ki ginati hoti hai. Kaam, khayalat aur notes shaamil nahi hote.'],
  choice:['This browser remembers your choice for up to 90 days. Switch sharing off here to delete this browser’s usage records. The private feedback inbox covers the latest 180 days. Older records drop out of both views as they expire. The service deletes them from storage on its next use.',
    'Yeh browser aap ka faisla 90 din tak yaad rakhega. Sharing band kar ke is browser ke records mitayein. Niji inbox mein pichhle 180 din ki raaye nazar aati hai. Muddat guzarte hi purane records report aur inbox se hat jaate hain. Agli baar service chalne par woh storage se bhi mit jaate hain.'],
  on:['Usage sharing is on.','Maloomat bheji ja rahi hai.'],
  off:['Usage sharing is off.','Maloomat nahi bheji ja rahi.'],
  stop:['Stop sharing and delete usage','Sharing band kar ke records mitayein'],
  done:['Done','Theek hai'],
  erasing:['Sharing off. Deleting usage records…','Sharing band hai. Records mit rahe hain…'],
  pending:['Sharing off. Deletion could not be confirmed. Reconnect and retry.','Sharing band hai. Records mitne ki tasdeeq nahi hui. Internet par dobara koshish karein.'],
  retry:['Retry deletion','Dobara mitayein'],
  unavailable:['Usage sharing is unavailable in this browser. You can still use the planner.','Is browser mein sharing mumkin nahi. Aap mansooba phir bhi bana sakte hain.'],
  formTitle:['Private feedback','Niji raaye'],
  topic:['What would you like to share?','Kya batana chahein ge?'],
  general:['Feedback or rating','Raaye ya rating'],bug:['Report a bug','Kharabi batayein'],idea:['Suggest an idea','Tajweez dein'],
  stars:['Rating (optional)','Rating (marzi se)'],clear:['Clear','Hatayein'],outOf:['out of 5','/ 5'],
  message:['Your message','Aap ka paigham'],
  generalHint:['What helped or got in your way?','Kya acha laga ya kahan mushkil hui?'],
  bugHint:['What happened? What did you expect?','Kya hua aur kya hona chahiye tha?'],
  ideaHint:['What would make EDWIN more useful?','Kis tabdeeli se EDWIN behtar hoga?'],
  notice:['Your feedback goes to the owner’s private inbox. Your selection, message and app language appear there for up to 180 days, separate from usage stats. Expired entries are deleted on the service’s next use. Hosts can see connection details. Please leave out names and private information.',
    'Aap ki raaye maalik ke niji inbox mein jaati hai. Aap ka intikhab, paigham aur app ki zabaan istemaal ke records se alag 180 din tak nazar aate hain. Is ke baad agli baar service chalne par yeh mit jaate hain. Host connection ki tafseel dekh sakta hai. Naam ya zaati maloomat na likhein.'],
  send:['Send privately','Niji taur par bhejein'],sending:['Sending…','Bhej rahe hain…'],
  invalid:['Choose a rating or write a message.','Rating dein ya paigham likhein.'],
  required:['Please add a message.','Paigham zaroor likhein.'],
  failed:['Delivery unconfirmed. Check your connection and try again.','Bhejne ki tasdeeq nahi hui. Internet check kar ke dobara koshish karein.'],
  busy:['Too many attempts. Please wait and try again.','Kuch dair baad dobara koshish karein.'],
  thanks:['Thank you. Your feedback was sent privately.','Shukriya. Aap ki raaye niji taur par bhej di gayi.']
};
const controls = `<div class="ef-choices"><button type="button" data-choice="no" data-copy="no"></button><button type="button" data-choice="yes" data-copy="yes"></button></div>`;
const banner = `
<aside id="ef-banner" hidden aria-labelledby="ef-caption">
 <p><b id="ef-caption" data-copy="caption"></b> <span data-copy="summary"></span> <button type="button" class="mini" data-privacy data-copy="details"></button></p>
 ${controls}
</aside>`;
const heading = (id,name) => `<div class="ef-heading"><h2 id="${id}" data-copy="${name}"></h2><button class="icon" type="button" data-close data-access="close">×</button></div>`;
const privacy = `<button class="mini" type="button" data-privacy data-copy="privacy"></button>`;
const dialogs = `
<dialog id="ef-policy" aria-labelledby="ef-p-title" class="ef-dialog">
 ${heading('ef-p-title','privacyTitle')}
 <p data-copy="summary"></p><p class="hint" data-copy="more"></p><p class="hint" data-copy="choice"></p>
 <p class="ef-state" id="ef-sharing" role="status"></p>
 ${controls}
 <button type="button" class="outline wide" id="ef-stop" hidden></button>
</dialog>
<dialog id="ef-panel" aria-labelledby="ef-f-title" class="ef-dialog">
 ${heading('ef-f-title','formTitle')}
 <form id="ef-form" autocomplete="off">
  <label><span data-copy="topic"></span>
   <select id="ef-kind"><option value="feedback" data-copy="general"></option><option value="bug" data-copy="bug"></option><option value="idea" data-copy="idea"></option></select>
  </label>
  <fieldset>
   <legend data-copy="stars"></legend>
   <div class="ef-stars">${[1,2,3,4,5].map(n=>`<button type="button" data-score="${n}" aria-pressed="false">☆</button>`).join('')}
   <button id="ef-clear" class="mini" type="button" data-copy="clear" hidden></button></div>
  </fieldset>
  <label><span data-copy="message"></span><textarea rows="4" id="ef-note" dir="auto" maxlength="1500" aria-describedby="ef-disclosure"></textarea></label>
  <p class="hint" id="ef-disclosure" data-copy="notice"></p>
  <p id="ef-error" class="error" role="alert"></p>
  <button class="dark wide" id="ef-send" type="submit" data-copy="send"></button>
 </form>
 <div id="ef-sent" hidden><p role="status" class="ef-state" data-copy="thanks"></p><button class="dark wide" type="button" data-copy="done" data-close></button></div>
</dialog>`;

// Isolate the measurement lifecycle from the planner. The only task inputs
// are whether this is a focus interval, its timer transition and its deadline.
function sharing(store, post, uuid, context, now) {
  const key = 'edwin-sharing-v1', marker = key+'-run', life = 90 * 86400000;
  const valid = id=>typeof id==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
  const inflight = new Set();
  let measured = false, blocked = false;
  function read() {
    try {
      if (!store || !uuid || blocked) return {mode:'unavailable'};
      const saved = JSON.parse(store.getItem(key));
      if (!saved) return {mode:'ask'};
      const age = now()-saved.at;
      if (Number.isSafeInteger(saved.at) && age>=0 && age<life) {
        if (saved.mode==='off') return {mode:'off'};
        if (['on','pending'].includes(saved.mode) && valid(saved.visitor)) return saved;
      }
      store.removeItem(key);
      store.removeItem(marker);
      return {mode:'ask'};
    } catch { return {mode:'unavailable'}; }
  }
  function save(value) {
    try {
      store.setItem(key,JSON.stringify(value));
      store.removeItem(marker);
      return true;
    } catch {
      blocked = true;
      try { store.removeItem(key); } catch {}
      return false;
    }
  }
  function record(type, event) {
    const {mode,visitor} = read();
    if (mode!=='on') return;
    const {lang,device}=context();
    const job=post('event',{type,visitor,event,lang,device}).catch(()=>{});
    inflight.add(job);
    job.finally(()=>inflight.delete(job));
  }
  function view() {
    if (!measured && read().mode==='on') {
      measured=true;
      record('view',uuid());
    }
  }
  function choose(ok) {
    if (!['ask','off'].includes(read().mode)) return;
    if (ok) {
      if (save({mode:'on',at:now(),visitor:uuid()})) view();
    } else save({mode:'off',at:now()});
  }
  async function stop() {
    const state=read();
    if (!['pending','on'].includes(state.mode)) return;
    const {visitor}=state;
    measured=false;
    save({...state,mode:'pending'});
    await Promise.allSettled([...inflight]);
    try {
      await post('forget',{visitor});
      if (read().visitor===visitor) save({mode:'off',at:now()});
    } catch { /* Sharing is off. Keep the deletion token for a manual retry. */ }
  }
  function toggle(focus,previous,next) {
    try {
      if (!focus || read().mode!=='on') return;
      if (!previous.end && (!previous.left || previous.left===previous.duration)) {
        const run = {end:next.end, event:uuid()};
        store.setItem(marker,JSON.stringify(run));
        record('start',uuid());
      } else {
        const run=JSON.parse(store.getItem(marker));
        if (run && run.end===previous.end) store.setItem(marker,JSON.stringify({...run,end:next.end}));
      }
    } catch { /* No telemetry on a storage failure. */ }
  }
  function finish(focus,end) {
    try {
      if (!focus || !end || read().mode!=='on') return;
      const run=JSON.parse(store.getItem(marker));
      if (!run || run.end!==end || !valid(run.event)) return;
      store.removeItem(marker);
      // A concurrent tab uses the same event ID. The intake deduplicates it.
      record('complete',run.event);
    } catch {}
  }
  return {read,view,choose,stop,toggle,finish,key};
}

function mount(endpoint,translations,sharing) {
  'use strict';
  const api=endpoint==='self'?new URL(location.href).origin:endpoint;
  const el=id=>document.getElementById('ef-'+id);
  const all=selector=>document.querySelectorAll(selector);
  const lang=()=>document.documentElement.lang==='ur-Latn'?'ur':'en';
  const t=k=>translations[k][lang()==='ur'?1:0];
  const uuid=globalThis.crypto?.randomUUID ? ()=>crypto.randomUUID() : null;
  let store;
  try { store=localStorage; } catch {}
  async function post(name,body) {
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),12000);
    try {
      const result=await fetch(api+'/v1/'+name,{
        method:'POST',credentials:endpoint==='self'?'same-origin':'omit',referrerPolicy:'no-referrer',redirect:'error',
        signal:controller.signal,headers:{'Content-Type':'application/json'},
        keepalive:true,body:JSON.stringify(body)
      });
      if (!result.ok) throw new Error(String(result.status));
      const receipt=await result.json();
      if (receipt?.ok!==true) throw new Error('Missing receipt');
    } finally { clearTimeout(timeout); }
  }
  const metrics=sharing(store,post,uuid,()=>({
    lang:lang(),device:matchMedia('(pointer:coarse)').matches ?
      (matchMedia('(max-width:640px)').matches?'mobile':'tablet'):'desktop'
  }),()=>Date.now());
  let deleting=false;
  function update() {
    const {mode}=metrics.read();
    el('banner').hidden=mode!=='ask';
    el('sharing').textContent=t(deleting?'erasing':mode==='ask'?'off':mode);
    el('policy').querySelector('.ef-choices').hidden=!['ask','off'].includes(mode);
    el('stop').hidden=!['pending','on'].includes(mode);
    el('stop').textContent=t(mode==='pending'?'retry':'stop');
    el('stop').disabled=deleting;
  }
  for(const button of all('[data-choice]')) button.onclick=()=>{
    metrics.choose(button.dataset.choice==='yes');
    update();
    if (el('policy').open && metrics.read().mode!=='unavailable') el('policy').close();
  };
  for(const button of all('[data-privacy]')) button.onclick=()=>{
    button.closest('dialog')?.close();
    update();
    el('policy').showModal();
  };
  el('stop').onclick=async()=>{
    deleting=true;
    const finished=metrics.stop();
    update();
    await finished;
    deleting=false;
    update();
  };
  window.addEventListener('storage',e=>{ if (!e.key || e.key===metrics.key) update(); });
  let score=null, attempt=null;
  function rate(n) {
    score=n;
    el('clear').hidden=!n;
    for(const button of all('[data-score]')) {
      const value=Number(button.dataset.score);
      button.setAttribute('aria-label',value+' '+t('outOf'));
      button.setAttribute('aria-pressed',String(value===n));
      button.classList.toggle('filled',value<=n);
      button.textContent=value<=n?'★':'☆';
    }
  }
  for(const button of all('[data-score]')) button.onclick=()=>rate(Number(button.dataset.score));
  el('clear').onclick=()=>rate(null);
  el('kind').onchange=()=>{
    const kind=el('kind').value;
    el('note').placeholder=t((kind==='feedback'?'general':kind)+'Hint');
    el('note').required=kind!=='feedback';
    el('error').textContent='';
  };
  el('feedback').onclick=()=>{
    if (el('sent').hidden===false) {
      el('sent').hidden=true;
      el('form').hidden=false;
    }
    el('panel').showModal();
  };
  el('form').onsubmit=async e=>{
    e.preventDefault();
    if (el('send').disabled) return;
    const kind=el('kind').value,message=el('note').value.trim();
    if (!message && (kind!=='feedback' || !score)) {
      el('error').textContent=t(kind==='feedback'?'invalid':'required');
      return;
    }
    const fields={kind,rating:score,message,lang:lang()};
    const signature=JSON.stringify(fields);
    const lock=busy=>{
      for(const field of el('form').elements) field.disabled=busy;
      el('send').textContent=t(busy?'sending':'send');
    };
    lock(true);
    el('error').textContent='';
    try {
      if (attempt?.signature!==signature) attempt={signature,id:uuid()};
      await post('feedback',{id:attempt.id,...fields});
      attempt=null;
      el('form').reset();
      el('kind').onchange();
      rate(null);
      el('sent').hidden=false;
      el('form').hidden=true;
      if (el('panel').open) el('sent').querySelector('button').focus();
    } catch (error) {
      el('error').textContent=t(error.message==='429'?'busy':'failed');
    } finally { lock(false); }
  };
  function translate(){
    for(const node of all('[data-copy]')) node.textContent=t(node.dataset.copy);
    for(const node of all('[data-access]')) node.setAttribute('aria-label',t(node.dataset.access));
    el('kind').onchange();
    rate(score);
    update();
    metrics.view();
  }
  return {translate,toggle:metrics.toggle,finish:metrics.finish};
}

function hosted(input,endpoint=origin) {
  if (endpoint!=='self' && (new URL(endpoint).origin!==endpoint || !endpoint.startsWith('https://'))) {
    throw new Error('Expected self or an HTTPS origin');
  }
  const script = 'globalThis.EdwinSharing=('+mount.toString()+')('+JSON.stringify(endpoint)+','+
    JSON.stringify(words)+','+sharing.toString()+');';
  if (/<\/script/i.test(script)) throw new Error('Invalid sharing module');
  function patch(token,replacement) {
    if (input.split(token).length!==2) throw new Error('Hosted edition expected one '+token);
    input=input.replace(token,()=>replacement);
  }
  patch("connect-src 'none'",'connect-src '+(endpoint==='self'?"'self'":endpoint));
  patch('v0.8.0','v0.8.0 · Web');
  patch('/* online:google */', "globalThis.EdwinGoogle?.render(rows, $('day').value, state.lang);");
  const extra="globalThis.EdwinGoogle=("+require('./google.js').calendar.toString()+")();\n";
  const remote=endpoint==='self'?'location.origin':JSON.stringify(endpoint);
  const plugins=extra+"globalThis.EdwinVoice=("+require('./voice.js').voice.toString()+")({edit,screen,toast,icon});\n"+
    "globalThis.EdwinSync=("+require('./device-sync.js').deviceSync.toString()+")().mount({origin:"+remote+",getState:()=>state,replace,canWrite:()=>!warning});";
  if(/<\/script/i.test(plugins))throw Error('Invalid planner module');
  patch('/* online:features */',plugins);
  patch('/* online:agenda-alerts */','alerts:globalThis.EdwinReminders,');
  patch('/* online:language */','globalThis.EdwinVoice?.translate(); globalThis.EdwinSync?.translate();');
  patch('</style>',style+'\n</style>');
  patch('</nav>',`  <button type="button" id="ef-feedback" aria-haspopup="dialog"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 9h10M7 13h6"/></svg><span data-copy="feedback"></span></button>\n    </nav>`);
  patch('<footer>',banner+'\n  <footer>');
  patch('<button class="mini" id="data"', '<div class="ef-foot">'+privacy+'<button class="mini" id="data"');
  patch('</footer>','</div></footer>');
  patch('<button class="risk" id="wipe"',privacy+'<button class="risk" id="wipe"');
  patch('<div id="toast"',dialogs+'\n<div id="toast"');
  patch('<script>\n/* EDWIN Focus.', '<script>\n'+script+'\n</script>\n<script>\n/* EDWIN Focus.');
  patch("document.documentElement.lang = state.lang === 'ur' ? 'ur-Latn' : 'en';",
    "document.documentElement.lang = state.lang === 'ur' ? 'ur-Latn' : 'en';\n    globalThis.EdwinSharing?.translate();");
  patch('state.timer = settled;\n      save();',`const deadline = state.timer.end;
      state.timer = settled;
      save();
      if (!warning) globalThis.EdwinSharing?.finish(state.tasks[0]?.kind==='task',deadline);`);
  patch('state.timer = C.toggle(state.timer,now);\n    save();',`const prior = state.timer;
    state.timer = C.toggle(state.timer,now);
    save();
    if (!warning) globalThis.EdwinSharing?.toggle(state.tasks[0]?.kind==='task',prior,state.timer);`);
  patch("img-src data:", "img-src 'self' data:; worker-src 'self'; manifest-src 'self'");
  patch('</head>', `<link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png">
<link rel="manifest" href="./manifest.webmanifest">
<link rel="icon" type="image/png" sizes="192x192" href="./edwin-192.png">
<link rel="icon" type="image/svg+xml" href="./edwin.svg">
</head>`);
  return require('./reminders.js').addReminders(input,endpoint);
}
module.exports={hosted,sharing,words,origin};
