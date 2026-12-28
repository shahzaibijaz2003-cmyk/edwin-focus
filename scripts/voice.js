'use strict';
// Hosted build only. A transcript can preview a command, never run it.
// Navigation is allowlisted. Changes always go through EDWIN's existing editors.
function voice({edit,screen,toast,icon}={}) {
  const max=400;
  const number=new Map([
    ['five',5],['ten',10],['fifteen',15],['twenty',20],['twenty five',25],['thirty',30],['fifty',50],['sixty',60],
    ['paanch',5],['das',10],['pandrah',15],['bees',20],['pachees',25],['tees',30],['pachaas',50],['saath',60],
    ['پانچ',5],['دس',10],['پندرہ',15],['بیس',20],['پچیس',25],['تیس',30],['پچاس',50],['ساٹھ',60]
  ]);
  const digits=s=>s.replace(/[۰-۹٠-٩]/g,d=>'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(d)%10);
  const amount=s=>number.get(s.toLowerCase().replace('-',' ')) ||
    (/^\d+$/.test(digits(s))?Number(digits(s)):NaN);
  function parse(raw){
    if(typeof raw!=='string' || raw.length>max || /[\r\n]/.test(raw)) return null;
    const s=raw.trim().replace(/\s+/g,' ').replace(/^(?:(?:hey )?edwin|ایڈون)[,،]? /i,'').replace(/[.!?۔؟]+$/,'').trim();
    if(/^(?:(?:open|show) )?(?:planner|calendar|mansooba|پلانر)(?: kholo| khol do| کھولو)?$/i.test(s))return {kind:'planner'};
    if(/^(?:(?:open|show)(?: my)? )?(?:progress|taraqqi|ترقی|پروگریس)(?: dikhao| kholo| دکھاؤ| دکھاو)?$/i.test(s))return {kind:'progress'};
    if(/^(?:(?:open|show)(?: my)? )?(?:habits|aadatein|عادتیں)(?: dikhao| دکھاؤ)?$/i.test(s))return {kind:'habits'};
    if(/^(?:(?:open|show)(?: my)? )?(?:reminders?|yaad dehani|ریمائنڈر)(?: dikhao| kholo| دکھاؤ)?$/i.test(s))return {kind:'reminders'};
    if(/^(?:open |show )?(?:shift planner|shifts|meri shift|meri shifts)(?: dikhao| kholo)?$/i.test(s))return {kind:'shifts'};
    const revise=digits(s).match(/^(?:replan(?: my day)?|plan badlo|din ka plan badlo|mere paas|meray paas|i have|i['’]ve got)(?: (?:for )?(\d{1,4}) (?:minutes?|mins?|منٹ)(?: (?:left|hain|hain baqi|bachay hain|bache hain))?)?$/i);
    if(revise){
      if(!revise[1]&&!/^(replan|plan badlo|din ka plan badlo)/i.test(s))return null;
      const minutes=revise[1]?Number(revise[1]):null;
      if(minutes!==null&&(!minutes||minutes>1440))return null;
      return {kind:'replan',minutes,text:s};
    }
    const plan=s.match(/^(?:plan banao|plan|mansooba banao|پلان بناؤ|منصوبہ بناؤ) (.+)$/i);
    if(plan)return {kind:'plan',text:digits(plan[1]).replace(/^(\d+) منٹ /,'$1 minutes ').replace(/ اور /g,', ')};
    const task=s.match(/^(?:add (?:a )?task|new task|kaam (?:banao|likho|joro)|کام (?:بناؤ|لکھو))[,،:]? (.+)$/i);
    if(task){
      let title=task[1],extra={};
      const project=title.match(/\s+#([^#\n]{1,40})$/);
      if(project){extra.project=project[1].trim();title=title.slice(0,project.index);}
      const day=title.match(/^(today|tomorrow|aaj|kal)\s+|\s+(?:due )?(today|tomorrow|aaj|kal)$/i);
      if(day){extra.offset=/tomorrow|kal/i.test(day[0])?1:0;title=title.replace(day[0],'');}
      const parts=title.match(/^(.+?)(?: for)? ([^ ]+|twenty[ -]five) (?:mins?|minutes?|منٹ)$/i);
      const text=parts?parts[1]:title, minutes=parts?amount(parts[2]):null;
      if(!text.trim()||text.length>140 || (parts && (!Number.isInteger(minutes)||minutes<1||minutes>1440)))return null;
      return {kind:'task',text,minutes,...extra};
    }
    const rem=s.match(/^(?:remind me in|yaad dilao|یاد دلاؤ) (.+?) (?:mins?|minutes?|منٹ)(?: to| baad| بعد)?[,،:]? (.+)$/i);
    if(rem){
      const minutes=amount(rem[1]);
      if(Number.isInteger(minutes)&&minutes>0&&minutes<=43200&&rem[2].length<=140)
        return {kind:'reminder',minutes,text:rem[2]};
    }
    // Send only plausible reminder notes to the date parser. Ambiguous dates
    // are clarified in the editable reminder dialog before any permission prompt.
    if(!rem && s.length<=300 && /\b(?:tomorrow|today|kal|aaj|roz|rozana|har|every|daily|weekly|monthly|weekdays|remind me|yaad dilao|yaad dilana)\b/i.test(s) &&
      /(?:\d+\s*(?:am|pm|baje|bajay|ghantay|hours?|hrs?|minutes?|mins?)\b|\d{1,2}:\d\d)/i.test(digits(s)))
      return {kind:'phrase',text:digits(s)};
    return null;
  }
  if(typeof document==='undefined')return {parse};
  const $=id=>document.getElementById(id);
  const el=(tag,id,cls='')=>{
    const n=document.createElement(tag);
    if(id)n.id='voice-'+id;
    n.className=cls;
    if(tag==='button')n.type='button';
    return n;
  };
  const t=(en,ur)=>document.documentElement.lang==='ur-Latn'?ur:en;
  const style=el('style');
  style.textContent=[
    '#voice-open{gap:5px;padding:4px 8px;min-height:40px;color:var(--leaf);background:var(--wash);font-size:13px;border-radius:20px}',
    '#voice-open svg{width:17px;height:17px}',
    '#rt-short:has(#voice-open){flex-wrap:wrap;row-gap:0}',
    '#voice-panel .row{flex-wrap:nowrap}#voice-panel h2{font-size:23px}',
    '#voice-panel p{font-size:14px;line-height:1.45;margin:10px 0;color:var(--muted);overflow-wrap:anywhere}',
    '#voice-panel #voice-preview{color:var(--ink);font-weight:550}',
    '#voice-examples{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}',
    '#voice-examples button{font-size:13px;border-radius:10px;text-align:left;background:var(--wash);color:var(--leaf);padding:7px 10px;min-height:36px}',
    '#voice-panel #voice-privacy{font-size:13px;border-top:1px solid var(--line);padding-top:13px}',
    '#voice-panel #voice-listen{width:100%}#voice-panel #voice-listen[aria-pressed=true]{color:var(--t-urgent, #ac422e);background:#fff3ec}',
    '#voice-panel input{font-size:16px}',
    '@media(max-width:385px){#rt-short #voice-open{min-width:40px}#rt-short #voice-open span{display:none}}'
  ].join('\n');
  document.head.append(style);
  const shortcut=el('button','open','mini'),caption=el('span'),panel=el('dialog','panel');
  shortcut.setAttribute('aria-haspopup','dialog');
  shortcut.append(icon('mic'),caption);
  $('desk').querySelector('.panes').after(shortcut);
  panel.setAttribute('aria-labelledby','voice-heading');
  const top=el('div','','row'),heading=el('h2','heading'),close=el('button','close','icon');
  close.append(icon('x'));top.append(heading,close);
  const label=el('label'),prompt=el('span'),input=el('input','input');
  input.maxLength=max;input.autocomplete='off';input.spellcheck=false;input.dir='auto';
  label.append(prompt,input);
  const examples=el('div','examples'),preview=el('p','preview'),apply=el('button','apply','dark wide');
  const privacy=el('p','privacy'),listen=el('button','listen','outline'),status=el('p','status');
  listen.setAttribute('aria-describedby',privacy.id);
  preview.setAttribute('role','status');
  status.setAttribute('role','status');
  panel.append(top,label,examples,preview,apply,privacy,listen,status);
  document.body.append(panel);
  const Engine=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
  let active=null,expiry;
  function show(){
    const a=parse(input.value);
    const titles={
      planner:t('Open Planner','Mansooba kholein'),progress:t('Show progress','Taraqqi dekhein'),
      habits:t('Show habits','Aadatein dekhein'),reminders:t('Show reminders','Yaad dehaniyan dekhein'),
      task:t('Review task','Kaam dekhein'),reminder:t('Review reminder','Yaad dehani dekhein'),
      replan:t('Replan my day','Din ka plan badlein'),shifts:t('Open shifts','Shifts kholein'),phrase:t('Review reminder','Yaad dehani dekhein'),
      plan:t('Review plan','Mansooba dekhein')
    };
    apply.hidden=!a;
    apply.disabled=!!active;
    apply.textContent=a?titles[a.kind]:'';
    preview.textContent=a?.text ? a.text+(a.minutes?' · '+a.minutes+' min':'')+' — '+
      t('Review before saving.','Save karne se pehle jaanch lein.') :
      !a&&input.value.trim()?t('Try one of the examples above.','Upar di gayi misaal aazmaayein.'):'';
  }
  function toggle(){
    listen.replaceChildren(icon('mic'),active?t('Stop listening','Sunna band karein'):t('Speak in English','Urdu mein bolein'));
    listen.setAttribute('aria-pressed',String(!!active));
    input.readOnly=!!active;
    for(const b of examples.children)b.disabled=!!active;
    show();
  }
  function stop(message=''){
    const engine=active;
    active=null;
    clearTimeout(expiry);
    try{engine?.abort();}catch{}
    status.textContent=message;
    toggle();
  }
  function translate(){
    caption.textContent=t('Commands','Hukm');
    const name=t('Voice and text commands','Bol kar ya likh kar hukm dein');
    shortcut.title=heading.textContent=name;
    shortcut.setAttribute('aria-label',name);
    close.setAttribute('aria-label',t('Close','Band karein'));
    prompt.textContent=t('Type a command or choose an example','Hukm likhein ya misaal chunein');
    const commands=[
      t('Add task Read for 25 minutes','Kaam banao Parhai 25 minute'),
      t('Remind me in 5 minutes to call home','Yaad dilao 5 minute baad ghar phone karna'),
      t('Every Friday at 9 pm call home','Har Jumma raat 9 baje Ammi ko call'),
      t('Replan my day for 40 minutes','Mere paas 40 minute hain'),
      t('Open shifts','Meri shifts dikhao'),
      t('Show progress','Taraqqi dikhao'),t('Show habits','Aadatein dikhao'),
      t('Open planner','Mansooba kholo'),t('Show reminders','Yaad dehani dikhao'),
      t('Plan 45 minutes for revision and writing','Mansooba banao 45 minute parhai aur likhai')
    ];
    input.placeholder=commands[0];
    examples.replaceChildren(...commands.map(value=>{
      const btn=el('button');btn.textContent=value;
      btn.onclick=()=>{input.value=value;status.textContent='';show();};
      return btn;
    }));
    listen.hidden=!Engine;
    privacy.textContent=Engine?
      t('Voice is optional. Your browser may send audio to its speech service. EDWIN does not store audio. Check the text before continuing.',
        'Bolna aap ki marzi hai. Browser aap ki awaaz apni speech service ko bhej sakta hai. EDWIN awaaz save nahi karta. Aagay barhne se pehle alfaaz dekh lein.'):
      t('Voice is unavailable in this browser. You can type instead.','Is browser mein awaaz ki sahulat nahi. Aap hukm likh sakte hain.');
    toggle();
  }
  input.oninput=()=>{status.textContent='';show();};
  shortcut.onclick=()=>{stop();input.value='';show();panel.showModal();panel.scrollTop=0;};
  close.onclick=()=>{stop();panel.close();};
  panel.onclose=()=>{if(!panel.open){input.value='';stop();}};
  const exit=()=>{if(active)stop();};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)exit();});
  globalThis.addEventListener('pagehide',exit);
  listen.onclick=()=>{
    if(active)return stop();
    if(!Engine||!panel.open)return;
    const fallback=t('Voice unavailable. Type a command instead.','Awaaz se hukm nahi mila. Likh kar koshish karein.');
    try{
      const engine=active=new Engine();
      engine.continuous=false;
      engine.interimResults=false;
      engine.lang=t('en-GB','ur-PK');
      status.textContent=t('Listening…','Sun raha hoon…');
      toggle();
      const failed=()=>{if(active===engine)stop(fallback);};
      engine.onend=engine.onerror=engine.onnomatch=failed;
      engine.onresult=e=>{
        if(active!==engine||!panel.open)return;
        const transcript=e.results?.[0]?.[0]?.transcript?.trim();
        if(!transcript||transcript.length>max)return failed();
        input.value=transcript;
        stop(t('Check the text above.','Upar likhe alfaaz dekh lein.'));
        input.scrollIntoView({block:'nearest'});
      };
      expiry=setTimeout(failed,15000);
      engine.start();
    }catch{stop(fallback);}
  };
  apply.onclick=()=>{
    const a=parse(input.value);
    if(!a||active||!panel.open)return;
    if(a.kind==='plan'){
      const draft=$('smart-input');
      if(!draft || (draft.maxLength>0 && a.text.length>draft.maxLength)){
        preview.textContent=t('Try a shorter plan in Planner.','Planner mein chhota mansooba likhein.');
        return;
      }
      if(draft.value.trim() && draft.value.trim()!==a.text &&
        !confirm(t('Replace your current planning draft?','Pehle se likha mansooba badal dein?')))return;
    }
    panel.close();
    if(a.kind==='planner')return screen(1);
    if(a.kind==='phrase')return globalThis.EdwinReminders.natural(a.text);
    if(a.kind==='replan'||a.kind==='shifts'){
      screen(1);
      const section=$(a.kind==='replan'?'ag-panel':'shift-details');
      section.open=true;
      if(a.minutes){
        const d=Math.ceil(Date.now()/60000)*60000;
        const wall=ms=>new Date(ms-new Date(ms).getTimezoneOffset()*60000).toISOString().slice(0,16);
        $('ag-from').value=wall(d);$('ag-to').value=wall(d+a.minutes*60000);
        $('ag-from').dispatchEvent(new Event('input',{bubbles:true}));
        if(!$('ag-preview').disabled)$('ag-preview').click();
      }
      section.scrollIntoView({block:'start'});return;
    }
    if(a.kind==='progress'||a.kind==='habits'){
      screen(2);
      if(a.kind==='habits')$('rt-habits')?.scrollIntoView({block:'start'});
      return;
    }
    if(a.kind==='plan'){
      screen(1);
      $('smart').open=true;
      const draft=$('smart-input');
      draft.value=a.text;
      draft.dispatchEvent(new Event('input',{bubbles:true}));
      draft.focus();
      return;
    }
    if(a.kind==='task'){
      edit();
      if(!$('editor').open)return;
      $('title').value=a.text;
      if(a.offset!==undefined){
        const d=new Date();d.setDate(d.getDate()+a.offset);
        $('task-due').value=new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
      }
      if(a.project){$('task-project').value=a.project;$('task-project').dispatchEvent(new Event('input'));}
      if(a.minutes)$('minutes').value=a.minutes;
      return;
    }
    if(a.kind==='reminders')return $('rem-open').click();
    if(a.kind==='reminder'){
      $('rem-open').click();
      if(!$('rem-dialog').open)return;
      const d=new Date(Date.now()+a.minutes*60000);
      $('rem-title').value=a.text;
      $('rem-at').value=new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
      $('rem-at').dispatchEvent(new Event('input',{bubbles:true}));
    }
  };
  return Object.freeze({translate,shortcut,parse});
}
module.exports={voice};
