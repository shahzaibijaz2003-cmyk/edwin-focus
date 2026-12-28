/* Replan a single, bounded day. Queue entries keep their identity.
   All scheduling uses epoch minutes, including across daylight saving changes. */
(function(){
  'use strict';
  const M=60000, uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
  const need=ok=>{if(!ok)throw new TypeError('Invalid day plan');};
  function shape(obj,keys){
    need(obj&&Object.getPrototypeOf(obj)===Object.prototype&&Reflect.ownKeys(obj).length===keys.length&&
      keys.every(k=>Object.getOwnPropertyDescriptor(obj,k)?.enumerable&&Object.hasOwn(Object.getOwnPropertyDescriptor(obj,k),'value')));
  }
  function validate(raw){
    shape(raw,['slots','shifts']);
    need(Array.isArray(raw.slots)&&raw.slots.length<=99&&Reflect.ownKeys(raw.slots).length===raw.slots.length+1);
    need(Object.getPrototypeOf(raw.slots)===Array.prototype);
    for(let i=0;i<raw.slots.length;i++){
      const d=Object.getOwnPropertyDescriptor(raw.slots,i);
      need(d?.enumerable&&Object.hasOwn(d,'value'));
    }
    const used=new Set();
    let last=0;
    const slots=raw.slots.map(slot=>{
      shape(slot,['uid','start','end']);
      const {uid,start,end}=slot;
      need(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=last&&end>start&&
        start%M===0&&end%M===0&&end<=253402300799999&&end-start<=1440*M);
      need(uid===null||(typeof uid==='string'&&uuid.test(uid)&&!used.has(uid)));
      if(uid)used.add(uid);
      last=end;
      return {uid,start,end};
    });
    const shifts=(globalThis.EdwinShifts||require('./shifts.js')).validate(raw.shifts);
    return {slots,shifts};
  }
  // Clip and merge before filling the free intervals. A real gap (including
  // a shift) can satisfy the break requirement between focus blocks.
  function free(start,end,busy){
    const windows=[];
    let cursor=start;
    for(const block of [...busy].sort((a,b)=>a.start-b.start)){
      const until=Math.min(end,Math.floor(block.start/M)*M);
      if(until>cursor)windows.push({start:cursor,end:until});
      cursor=Math.max(cursor,Math.ceil(block.end/M)*M);
      if(cursor>=end)break;
    }
    if(cursor<end)windows.push({start:cursor,end});
    return windows;
  }
  function propose({tasks,day,start,end,gap,busy=[],skip=[],pin=0}){
    need(Number.isSafeInteger(start)&&start%M===0&&Number.isSafeInteger(end)&&end%M===0&&end>start&&
      end-start<=1440*M&&Number.isInteger(gap)&&gap>=0&&gap<=60&&Number.isInteger(pin)&&pin>=0);
    const score=t=>(t.due&&t.due<day?6:t.due===day?3:0)+({high:2,low:0}[t.priority]??1);
    const candidates=tasks.map((task,i)=>({i,task,n:!i&&pin?pin:task.minutes}))
      .filter(x=>(x.task.kind==='task'||(!x.i&&pin))&&!skip.includes(x.i))
      .sort((a,b)=>(pin&&(!a.i||!b.i)?a.i-b.i:0)||score(b.task)-score(a.task)||
        (a.task.due||'9999').localeCompare(b.task.due||'9999')||a.i-b.i);
    const slots=[],windows=free(start,end,busy);
    let last=null,count=0;
    for(const w of windows){
      let cursor=w.start;
      while(candidates.length&&count<50){
        const from=last===null?cursor:Math.max(cursor,last+gap*M);
        const j=candidates.findIndex(x=>from+x.n*M<=w.end);
        if(j===-1||(!count&&pin&&candidates[j].i!==0))break;
        const x=candidates.splice(j,1)[0];
        if(last===cursor&&from>cursor)slots.push({i:null,start:cursor,end:from});
        last=from+x.n*M;
        slots.push({i:x.i,start:from,end:last});
        count++;cursor=last;
      }
    }
    return {slots,deferred:candidates.map(x=>x.i),windows};
  }
  function moves(slots,tasks,alerts){
    const result=[];
    for(const slot of slots){
      if(slot.i===null)continue;
      const task=tasks[slot.i];
      if(!task.uid)continue;
      const matches=alerts.filter(r=>r.taskUid===task.uid&&!r.seriesId);
      if(matches.length===1&&matches[0].at!==slot.start)
        result.push({id:matches[0].id,from:matches[0].at,at:slot.start,title:matches[0].title});
    }
    return result;
  }
  function use(state,slots,id){
    const chosen=new Set();
    const placed=slots.map(({i,start,end})=>{
      if(i===null)return {uid:null,start,end};
      need(state.tasks[i]&&!chosen.has(i));
      chosen.add(i);
      const task=state.tasks[i];
      task.uid??=id();
      return {uid:task.uid,start,end};
    });
    need(chosen.size);
    const head=[...chosen].map(i=>state.tasks[i]);
    state.tasks=head.concat(state.tasks.filter((_,i)=>!chosen.has(i)));
    state.agenda.slots=placed;
  }
  function newId(){
    if(globalThis.crypto?.randomUUID)return crypto.randomUUID();
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    bytes[6]=bytes[6]&15|64;bytes[8]=bytes[8]&63|128;
    const hex=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
    return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
  }
  function mount({getState,save,commit,localDate,freshTimer,screen,edit,icon,download,canWrite,alerts}){
    const $=id=>document.getElementById(id);
    const t=(a,b)=>getState().lang==='ur'?b:a;
    const S=globalThis.EdwinShifts;
    const init=()=>getState().agenda??={shifts:[],slots:[]};
    const make=(tag,cls='',str='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=str;return el;};
    const put=(el,id)=>{el.id='ag-'+id;return el;};
    const button=(id,cls='outline')=>{const b=put(make('button',cls),id);b.type='button';return b;};
    const field=(id,type,area)=>{
      const label=make('label'),caption=make('span'),box=put(make('input'),id);
      box.type=type;box.required=true;label.append(caption,box);area.append(label);return box;
    };
    const hh=ms=>new Date(ms).toTimeString().slice(0,5);
    const dateTime=ms=>localDate(new Date(ms))+'T'+hh(ms);
    const stamp=ms=>new Date(ms).toLocaleDateString('en-GB',{day:'numeric',month:'short'})+' · '+hh(ms);
    const now=()=>Math.ceil(Date.now()/M)*M;
    const btnNext=$('agendaNext'),host=$('agenda');
    const box=put(make('details'),'panel'),summary=make('summary'),intro=make('p','hint');
    const grid=make('div','ag-grid'),from=field('from','datetime-local',grid),to=field('to','datetime-local',grid),gap=field('gap','number',grid);
    from.min=to.min='2000-01-01T00:00';from.max=to.max='9999-12-29T23:59';gap.min=0;gap.max=60;gap.value=5;
    const quick=make('div','ag-actions'),startNow=button('now','add');
    quick.append(startNow);
    for(const n of [15,30,45,60]){
      const b=button('plus'+n);b.textContent=n+' min';
      b.onclick=()=>{from.value=dateTime(now());to.value=dateTime(now()+n*M);invalidate();};quick.append(b);
    }
    const pick=make('details','ag-select'),choose=make('summary'),choices=make('div'),form=make('form');
    const preview=button('preview','dark'),add=button('add','mini'),bar=make('div','ag-actions');
    const output=put(make('div'),'preview-list'),status=put(make('p','hint'),'status'),apply=button('apply','dark'),undo=button('undo'),exportBtn=button('export'),clear=button('clear','mini');
    const saved=put(make('div'),'saved'),bottom=make('div','ag-actions');
    status.setAttribute('role','status');preview.type='submit';apply.hidden=true;
    bar.append(preview,add);pick.append(choose,choices);form.append(grid,quick,pick,bar);
    bottom.append(apply,undo,exportBtn,clear);
    box.append(summary,intro,form,output,status,bottom,saved);host.append(box);
    let draft=null,previous=null,pending=false,priorLang,priorChoices='',current,stamp0='',lastShift='';
    const fingerprint=()=>{const s=getState();return JSON.stringify([s.tasks,s.timer,s.agenda]);};
    const announce=msg=>{status.textContent=msg;};
    function invalidate(){
      draft=null;apply.hidden=true;output.replaceChildren();announce('');
    }
    function reset(){
      init();previous=null;priorChoices='';lastShift='';stamp0='';current=null;
      from.value=dateTime(now());to.value=dateTime(now()+60*M);gap.value=5;
      box.open=pick.open=false;invalidate();
    }
    reset();
    const shifts=S.mount({getState,save,localDate,changed:()=>{
      previous=null;invalidate();render();
    }});
    const message=t=>{announce(t);status.scrollIntoView({block:'nearest'});};
    const timerPinned=s=>!!(s.tasks.length&&(s.timer.end||s.timer.left!==s.timer.duration));
    const tasks=()=>getState().tasks;
    const title=(i)=>i===null?t('Break','Waqfa'):tasks()[i].title;
    function options(){
      const pinned=timerPinned(getState());
      const key=JSON.stringify([getState().lang,tasks(),pinned]);
      if(key===priorChoices)return;
      priorChoices=key;
      choices.replaceChildren();
      tasks().forEach((item,i)=>{
        if(item.kind!=='task'&&!(i===0&&pinned))return;
        const line=make('label','ag-check'),check=make('input');
        check.type='checkbox';check.checked=true;check.value=i;check.disabled=(!i&&pinned);
        const name=make('span','',item.title+' · '+item.minutes+' min');name.dir='auto';
        line.append(check,name);choices.append(line);
      });
      pick.hidden=!choices.children.length;
      choose.textContent=t('Choose tasks','Kaam chunein')+' ('+choices.children.length+')';
      preview.disabled=pick.hidden;
    }
    function live(){
      const map=new Map(tasks().map((q,i)=>[q.uid,i]));
      const slots=init().slots.flatMap(s=>s.uid===null?[{...s,i:null}]:map.has(s.uid)?[{...s,i:map.get(s.uid)}]:[]);
      return slots.filter((s,i)=>s.i!==null||(slots[i-1]?.end===s.start&&slots[i+1]?.start===s.end));
    }
    function next(){
      const item=live().find(s=>s.end>Date.now()&&s.i!==null);
      btnNext.hidden=!item;
      if(item){
        const name=make('span','',title(item.i));name.dir='auto';
        btnNext.replaceChildren(icon('plan'),make('b','',stamp(item.start)),name,icon('right'));
      }
    }
    btnNext.onclick=()=>{screen(1);box.open=true;saved.scrollIntoView({block:'center'});};
    function line(parent,row,label,cls=''){
      const block=make('div','ag-row '+cls);
      block.append(make('b','',hh(row.start)+' – '+hh(row.end)+(localDate(new Date(row.start))!==localDate(new Date(row.end))?' +1':'')),
        make('span','',label),make('small','',Math.round((row.end-row.start)/M)+' min'));
      parent.append(block);
    }
    function showSaved(){
      const slots=live();
      saved.replaceChildren();exportBtn.hidden=!slots.length;clear.hidden=!init().slots.length;
      if(!slots.length)return;
      saved.append(make('h3','',t('Saved schedule','Mehfooz auqaat')+' · '+stamp(slots[0].start)));
      const busy=S.busy(init().shifts,slots[0].start,slots.at(-1).end);
      if(slots.some(s=>busy.some(w=>w.start<s.end&&w.end>s.start)))saved.append(make('p','error',t('A busy period now overlaps this plan. Preview again.','Naya masroof waqt plan mein aa gaya hai. Dobara dekhein.')));
      for(const row of slots)line(saved,row,title(row.i),row.i===null?'ag-rest':'');
      saved.append(make('p','hint',t('Start each timer yourself. Breaks here are time reserved between tasks.','Har timer khud shuru karein. Darmiyan mein waqfa rakha gaya hai.')));
    }
    function render(){
      const s=getState();init();
      if(current!==s){reset();current=s;}
      if(priorLang!==s.lang||stamp0!==fingerprint())invalidate();
      stamp0=fingerprint();
      if(previous&&previous.after!==stamp0)previous=null;
      undo.hidden=!previous;
      summary.textContent=t('Replan my day','Din ka plan badlein');
      intro.textContent=t('Fit existing tasks around your shifts and calendar. Urgent work goes first. Anything that won’t fit stays in your queue.',
        'Shift aur calendar ke darmiyan zaroori kaam pehle rakhein. Jo waqt mein na aa sake woh fehrist mein rahega.');
      from.previousSibling.textContent=t('Start','Shuru');to.previousSibling.textContent=t('Finish by','Kab tak');gap.previousSibling.textContent=t('Break (min)','Waqfa (minute)');
      startNow.textContent=t('Start now','Ab se');preview.textContent=t('Preview changes','Tabdeeliyan dekhein');add.textContent=t('+ Add task','+ Kaam jorein');
      apply.textContent=t('Apply plan','Plan lagayein');undo.textContent=t('Undo replan','Pehla plan wapas');clear.textContent=t('Clear schedule','Auqaat hatayein');
      exportBtn.textContent=t('Save calendar (.ics)','Calendar save karein (.ics)');
      options();showSaved();next();
      const ss=JSON.stringify(init().shifts);
      if(priorLang!==s.lang||lastShift!==ss){lastShift=ss;shifts.render();}
      priorLang=s.lang;
    }
    startNow.onclick=()=>{from.value=dateTime(now());if(+new Date(to.value)<=now())to.value=dateTime(now()+60*M);invalidate();};
    add.onclick=()=>edit();
    form.oninput=invalidate;
    box.ontoggle=()=>{if(box.open){options();if(+new Date(from.value)<now()-M)startNow.click();}};
    function checkSlot(id){
      const epoch=+new Date(id.value);
      need(Number.isSafeInteger(epoch)&&id.value===dateTime(epoch));return epoch;
    }
    function previewPlan(){
      invalidate();if(pending)return;
      const state=getState(),start=checkSlot(from),end=checkSlot(to);
      const pause=Number(gap.value);
      if(start<now()-M||end<=start||end-start>1440*M)throw Error();
      const pin=timerPinned(state);
      if(pin&&(state.timer.end||!state.timer.left))return message(t('Pause the running timer or finish the elapsed task first.','Pehle timer rokein ya waqt poora hone par kaam mukammal karein.'));
      const busy=S.busy(state.agenda.shifts,start,end);
      const skip=Array.from(choices.querySelectorAll('input:not(:checked)'),b=>Number(b.value));
      const {slots,deferred,windows}=propose({tasks:tasks(),day:localDate(new Date(start)),start,end,gap:pause,busy,skip,pin:pin?Math.ceil(state.timer.left/M):0});
      const available=windows.reduce((n,w)=>n+(w.end-w.start)/M,0);
      output.append(make('h3','',stamp(start)+' · '+available+t(' min free',' minute khaali')));
      if(pin)output.append(make('p','hint',t('Your paused timer stays first, with its remaining time.','Ruka hua timer apne baaqi waqt ke saath pehle rahega.')));
      const merged=busy.map(r=>({...r,start:Math.max(start,r.start),end:Math.min(end,r.end),busy:true})).concat(slots).sort((a,b)=>a.start-b.start);
      for(const row of merged){
        line(output,row,row.busy?(row.title==='Busy'?t('Calendar busy','Calendar mein masroof'):t('Busy · ','Masroof · ')+row.title):title(row.i),row.busy?'ag-busy':row.i===null?'ag-rest':'');
      }
      const left=deferred.concat(skip);
      if(left.length)output.append(make('p','hint',t('Still in queue · ','Fehrist mein baaqi · ')+left.slice(0,5).map(title).join(', ')+(left.length>5?' +'+(left.length-5):'')));
      if(!slots.length)return message(t('No task fits. Try a longer window or add a shorter task.','Koi kaam nahi aa raha. Waqt barhayein ya chhota kaam jorein.'));
      const links=moves(slots,tasks(),alerts?.snapshot?.()||[]);
      const checks=[];
      if(alerts){
        output.append(make('p','hint',t('Only selected, single alerts linked to these tasks will move. All other alerts and calendar events keep their original times.',
          'Sirf chuni hui, kaam se judi aik martaba ki yaad dehani badlegi. Baqi alerts aur calendar ke auqaat wahi rahenge.')));
        for(const m of links){
          const check=make('input'),label=make('label','ag-check');
          check.type='checkbox';check.disabled=m.at<Date.now()+M||m.at>Date.now()+30*1440*M;
          label.append(check,make('span','',m.title+' · '+stamp(m.from)+' → '+stamp(m.at)+(check.disabled?t(' (outside alert window)',' (alert ki muddat se bahar)'):'')));
          checks.push(check);output.append(label);
        }
      }
      output.append(make('p','hint',t('This replaces the saved schedule and moves these tasks to the front. Other tasks keep their order.','Naye auqaat save honge aur ye kaam pehle aa jayenge. Baqi kaam apni tarteeb mein rahenge.')));
      draft={slots,checks,links,before:fingerprint()};apply.hidden=false;
      output.scrollIntoView({block:'nearest'});
    }
    form.onsubmit=e=>{e.preventDefault();try{previewPlan();}catch{message(t('Choose a start from now and finish within 24 hours. Check the local times.','Ab se agle 24 ghanton ka sahi waqt chunein.'));}};

    function setPending(value){
      pending=value;
      for(const field of [apply,undo,clear,preview])field.disabled=value;
      if(!value)preview.disabled=pick.hidden;
    }
    const changedMsg=()=>t('Your tasks or time changed. Preview again.','Kaam ya waqt badal gaya. Dobara dekhein.');
    const failedMove=()=>t('Alert changes unconfirmed. Check Reminders before relying on them.','Alerts badalne ki tasdeeq nahi hui. Yaad dehani zaroor check karein.');
    const reverse=batch=>batch.map(({id,from,at})=>({id,from:at,at:from}));
    const savedMsg=()=>t('Plan saved. Your timers start manually.','Plan save ho gaya. Timer khud shuru karein.');
    apply.onclick=async()=>{
      if(!draft||pending)return;
      if(draft.before!==fingerprint()||draft.slots[0].start<now()-M){
        invalidate();return message(changedMsg());
      }
      const state=getState(),{slots,links,checks}=draft;
      const batch=links.filter((_,i)=>checks[i].checked).map(({id,from,at})=>({id,from,at}));
      if(!canWrite())return message(t('Saving is blocked. Back up this tab first.','Pehle is tab ka backup lein. Save nahi ho raha.'));
      // Keep undo in memory, scoped to this task order and clock.
      const copy=JSON.parse(JSON.stringify({tasks:tasks(),slots:state.agenda.slots,timer:state.timer}));
      const old=state.tasks[0];
      use(state,slots,newId);
      if(old!==state.tasks[0])freshTimer();
      const checkpoint=previous={copy,after:fingerprint(),batch:[]};
      invalidate();commit();
      if(!canWrite())return message(t('Plan changed in this tab only. Back up before leaving.','Sirf is tab mein plan badla hai. Backup lein.'));
      if(!batch.length)return message(savedMsg());
      setPending(true);announce(t('Updating selected alerts…','Alerts badal rahe hain…'));
      try{
        await alerts.move(batch);
        checkpoint.batch=batch;
        if(current===state)message(t('Plan and selected alerts updated.','Plan aur chune huay alerts badal gaye.'));
      }catch{if(current===state)message(savedMsg()+' '+failedMove());}
      finally{setPending(false);}
    };
    undo.onclick=async()=>{
      if(pending||!previous)return;
      if(previous.after!==fingerprint()||!canWrite())return message(changedMsg());
      const state=getState(),{copy,batch}=previous;
      previous=null;
      state.tasks=copy.tasks;state.agenda.slots=copy.slots;state.timer=copy.timer;
      invalidate();commit();
      const restored=t('Previous schedule restored.','Pehla plan wapas aa gaya.');
      if(!batch.length)return message(restored);
      setPending(true);
      try{
        await alerts.move(reverse(batch));
        if(current===state)message(restored);
      }catch{if(current===state)message(restored+' '+failedMove());}
      finally{setPending(false);}
    };
    clear.onclick=()=>{
      if(!confirm(t('Remove the saved schedule? Tasks and reminders will stay.','Auqaat hatayein? Kaam aur yaad dehaniyan rahengi.')))return;
      previous=null;init().slots=[];save();render();
    };
    exportBtn.onclick=()=>{
      const rows=live();
      if(!rows.length)return;
      const first=new Date(rows[0].start).toISOString().slice(0,10);
      const n=ms=>(ms-Date.parse(first))/M;
      const events=rows.map(r=>({name:title(r.i).replace(/[\r\n]/g,' '),from:n(r.start),to:n(r.end)}));
      try{
        const data=globalThis.EdwinPlan.toIcs(events,first).replace(/^(DTSTART|DTEND):(\d{8}T\d{6})\r$/gm,'$1:$2Z\r');
        download('EDWIN-plan-'+first+'.ics','text/calendar;charset=utf-8',data);
      }catch{message(t('Check the task names and time range.','Kaam ke naam aur auqaat check karein.'));}
    };
    return {render,reset,next};
  }
  const api={validate,free,propose,moves,use,mount};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else globalThis.EdwinAgenda=api;
})();
