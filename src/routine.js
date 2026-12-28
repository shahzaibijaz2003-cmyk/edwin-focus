/* A civil calendar. Every key is a local date, never a timestamp. */
(function(){
  'use strict';
  const empty=()=>({habits:[],notes:[]});
  const check=ok=>{ if(!ok) throw new TypeError('Invalid routine'); };
  const date=d=>typeof d==='string' && /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  function shape(obj,keys){
    check(obj && [Object.prototype,null].includes(Object.getPrototypeOf(obj)) &&
      Reflect.ownKeys(obj).length===keys.length);
    for(const key of keys){
      const prop=Object.getOwnPropertyDescriptor(obj,key);
      check(prop?.enumerable && Object.hasOwn(prop,'value'));
    }
  }
  function list(rows,limit){
    check(Array.isArray(rows) && rows.length<=limit && Object.getPrototypeOf(rows)===Array.prototype &&
      Reflect.ownKeys(rows).length===rows.length+1);
    for(let i=0;i<rows.length;i++){
      const prop=Object.getOwnPropertyDescriptor(rows,i);
      check(prop?.enumerable && Object.hasOwn(prop,'value'));
    }
    return rows;
  }
  function validate(raw){
    shape(raw,['habits','notes']);
    const unique=new Set();
    const habits=list(raw.habits,20).map(h=>{
      shape(h,['name','days']);
      check(typeof h.name==='string' && h.name.length<=60 && h.name.trim() && !unique.has(h.name.trim().toLowerCase()));
      unique.add(h.name.trim().toLowerCase());
      const days=list(h.days,366).map((d,i)=>{check(date(d) && (!i||d>h.days[i-1]));return d;});
      return {name:h.name.trim(),days};
    });
    const notes=list(raw.notes,30).map((n,i)=>{
      shape(n,['date','am','pm']);
      check(date(n.date) && (!i||n.date>raw.notes[i-1].date));
      for(const field of [n.am,n.pm])check(typeof field==='string'&&field.length<=240);
      return {date:n.date,am:n.am,pm:n.pm};
    });
    return {habits,notes};
  }
  function shift(day,n){
    const d=new Date(day);
    d.setUTCDate(d.getUTCDate()+n);
    return d.toISOString().slice(0,10);
  }
  function week(day,tasks){
    const start=(new Date(day).getUTCDay()+6)%7;
    return Array.from({length:7},(_,i)=>{
      const key=shift(day,i-start);
      return {date:key,due:tasks.filter(item=>item.kind==='task'&&item.due===key)};
    });
  }
  function mark(h,day,today){
    if(!date(day)||day>today) return;
    if(h.days.includes(day)) h.days=h.days.filter(d=>d!==day);
    else h.days=[...h.days,day].sort().slice(-366);
  }
  function putNote(data,day,part,text){
    check(date(day)&&['am','pm'].includes(part)&&typeof text==='string'&&text.length<=240);
    const note=data.notes.find(n=>n.date===day)||{date:day,am:'',pm:''};
    note[part]=text;
    data.notes=data.notes.filter(n=>n.date!==day);
    if(note.am||note.pm)data.notes.push(note);
    data.notes.sort((a,b)=>a.date.localeCompare(b.date));
    data.notes=data.notes.slice(-30);
  }
  const $=id=>document.getElementById(id);
  const el=(tag,cls='',value='')=>{
    const item=document.createElement(tag);
    item.className=cls;
    item.textContent=value;
    return item;
  };
  function button(value,cls,fn,label){
    const b=el('button',cls,value);
    b.type='button';
    if(label)b.setAttribute('aria-label',label);
    b.onclick=fn;
    return b;
  }
  const short=d=>new Date(d).toLocaleDateString('en-GB',{month:'short',day:'numeric',timeZone:'UTC'});
  const dir=n=>{n.dir='auto';return n;};
  let prior,last,selected,mode;
  function render(state,save){
    const now=new Date(), today=globalThis.EdwinTasks.localDay(now);
    const changed=state!==prior, evening=now.getHours()>=17;
    if(changed||last!==today){selected=today;mode=evening?'pm':'am';}
    prior=state;last=today;
    const t=(en,ur)=>state.lang==='ur'?ur:en;
    const weekday=d=>t(['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],['Itw','Peer','Mng','Budh','Jmr','Jum','Hft'])[new Date(d).getUTCDay()];
    const data=state.routine||empty();
    const saveData=()=>{state.routine=data;save();};
    const completed=data.habits.filter(h=>h.days.includes(today)).length;
    const tasks=state.tasks.filter(item=>item.kind==='task');
    const due=tasks.filter(item=>item.due===today);
    const late=tasks.filter(item=>item.due&&item.due<today);
    const am=t('Morning briefing','Subha ka jaiza'),pm=t('Evening review','Shaam ka jaiza');
    const habitTitle=t('Habits','Aadatein');
    const count=completed+' / '+data.habits.length;
    const todayLabel=t('Today','Aaj');
    const fast=$('rt-short')||el('div','rt-short');
    if(!fast.id){fast.id='rt-short';$('todayStats').after(fast);}
    function jump(id){
      mode=evening?'pm':'am';
      $('progressTab').click();
      $(id).focus({preventScroll:true});
      $(id).scrollIntoView({block:'start'});
    }
    fast.replaceChildren(button((evening?pm:am)+'  ›','mini',()=>jump('rt-digest')),
      button(habitTitle+(data.habits.length?'  '+count:'')+'  ›','mini',()=>jump('rt-habits')));
    if(globalThis.EdwinVoice?.shortcut)fast.append(globalThis.EdwinVoice.shortcut);
    function taskLine(item){
      const b=button('','rt-task',()=>{
        const index=state.tasks.indexOf(item);
        $('pending').children[index]?.querySelector('.title')?.click();
      });
      b.append(dir(el('span','',item.title)),el('small','',item.minutes+' min'));
      return b;
    }
    const panel=$('rt-week')||el('section','rt-card');
    if(!panel.id){panel.id='rt-week';$('planning').querySelector('.intro').after(panel);}
    function calendar(){
      const days=week(selected,tasks);
      const top=el('div','row'),controls=el('div','rt-controls');
      const period=short(days[0].date)+' – '+short(days[6].date)+' '+days[6].date.slice(0,4);
      top.append(el('h2','',t('Weekly calendar','Haftay ka calendar')),controls);
      function move(key,i){
        selected=key;
        calendar();
        panel.querySelector('.rt-controls').children[i].focus({preventScroll:true});
      }
      controls.append(button('‹','',()=>move(shift(selected,-7),0),t('Previous calendar week','Pichhla hafta')),
        button(todayLabel,'',()=>move(today,1)),
        button('›','',()=>move(shift(selected,7),2),t('Next calendar week','Agla hafta')));
      const grid=el('div','rt-grid'),detail=el('div','rt-detail');
      detail.setAttribute('aria-live','polite');
      function choose(day){
        selected=day.date;
        days.forEach((value,i)=>grid.children[i].setAttribute('aria-pressed',String(value===day)));
        const line=el('div','row');
        const n=day.due.length;
        line.append(el('strong','',short(selected)+' · '+n+t(' due',' kaam')),
          button(t('+ Add task','+ Kaam jorein'),'mini',()=>{
            $('add').click();
            if($('editor').open&&$('task-due')){
              $('task-due').value=selected;
              $('task-due').dispatchEvent(new Event('input'));
            }
          }));
        detail.replaceChildren(line);
        if(n)detail.append(...day.due.map(taskLine));
      }
      for(const day of days){
        const b=button('','rt-day',()=>choose(day),weekday(day.date)+' '+short(day.date)+', '+day.due.length+t(' due',' kaam'));
        if(day.date===today)b.setAttribute('aria-current','date');
        b.append(el('span','',weekday(day.date)),el('strong','',String(Number(day.date.slice(-2)))),el('small','',day.due.length||'·'));
        grid.append(b);
      }
      panel.replaceChildren(top,el('p','rt-meta',period),grid,detail);
      choose(days.find(day=>day.date===selected));
    }
    if(!$('planning').hidden)calendar();
    else if(changed)panel.replaceChildren();
    const deck=$('rt-deck')||el('div','rt-deck');
    if(!deck.id){deck.id='rt-deck';$('daily').after(deck);}
    deck.hidden=$('daily').hidden;
    globalThis.EdwinInsights?.render(state,save);
    if(deck.hidden){
      if(changed)deck.replaceChildren();
      return;
    }
    const draft=changed?'':$('rt-name')?.value||'';
    const active=document.activeElement, focus=deck.contains(active)?active.id:null;
    const caret=focus==='rt-reflect'||focus==='rt-name'?[active.selectionStart,active.selectionEnd]:null;
    const habits=el('section','rt-card'),digest=el('section','rt-card');
    habits.tabIndex=digest.tabIndex=-1;
    habits.id='rt-habits';digest.id='rt-digest';
    function briefing(){
      const review=mode==='pm';
      const tabs=el('div','rt-modes');
      for(const part of ['am','pm']){
        const b=button(part==='am'?am:pm,'',()=>{
          mode=part;briefing();
          digest.querySelector('[aria-pressed=true]').focus({preventScroll:true});
        });
        b.setAttribute('aria-pressed',String(part===mode));
        tabs.append(b);
      }
      const minutes=globalThis.EdwinDaily.summary(state,now).today.minutes;
      const tomorrow=tasks.filter(item=>item.due===shift(today,1));
      const next=review?tomorrow:[...late,...due,...tasks.filter(item=>!item.due&&item.priority==='high')];
      const info=review?minutes+' min '+t('focused','focus')+(data.habits.length?' · '+count+' '+habitTitle.toLowerCase():''):
        due.length+t(' due today',' kaam aaj')+' · '+late.length+t(' overdue',' baqi reh gaye');
      const section=el('div','rt-agenda');
      if(next.length){
        section.append(el('strong','',review?t('Due tomorrow','Kal ke kaam'):t('First up','Pehle yeh')),
          ...next.slice(0,3).map(taskLine));
      }else section.append(el('p','rt-meta',review?t('No deadlines tomorrow.','Kal kisi kaam ki aakhri tareekh nahi.'):
         t('No urgent tasks today.','Aaj koi zaroori kaam nahi.')));
      const label=el('label','rt-prompt');
      const field=dir(el('textarea'));field.id='rt-reflect';field.maxLength=240;field.rows=2;
      const note=data.notes.find(note=>note.date===today);
      field.value=note?.[mode]||'';
      field.oninput=()=>{putNote(data,today,mode,field.value);saveData();};
      label.append(el('span','',review?t('What went well? What can wait?','Kya achha hua? Kya kal ho sakta hai?'):
        t('What matters most today?','Aaj sab se zaroori kya hai?')),field);
      digest.replaceChildren(tabs,el('p','rt-summary',info));
      if(review&&note?.am)digest.append(dir(el('p','rt-context',am+' · '+note.am)));
      digest.append(section,label);
      const log=el('details','rt-history');
      log.append(el('summary','',t('Daily notes · last 30 entries','Roz ki likhai · pichhli 30 tareekhein')));
      log.ontoggle=()=>{
        if(!log.open)return;
        log.replaceChildren(log.firstChild);
        if(!data.notes.length)log.append(el('p','rt-meta',t('Your notes will appear here.','Aap ki likhai yahan nazar aayegi.')));
        for(const entry of [...data.notes].reverse()){
          log.append(el('strong','',short(entry.date)+' '+entry.date.slice(0,4)));
          if(entry.am)log.append(dir(el('p','',am+' · '+entry.am)));
          if(entry.pm)log.append(dir(el('p','',pm+' · '+entry.pm)));
        }
      };
      digest.append(log);
    }
    function tracker(){
      const head=el('div','row');
      head.append(el('h2','',habitTitle));
      if(data.habits.length)head.append(el('strong','rt-count',todayLabel+'  '+count));
      habits.append(head,el('p','rt-meta',data.habits.length?
        t('Tap a day to check in or undo.','Nishaan lagane ya hatane ke liye din par tap karein.'):
        t('Add something you want to do every day.','Koi aisa kaam likhein jo aap roz karna chahein.')));
      const days=Array.from({length:7},(_,i)=>shift(today,i-6));
      const form=el('form','rt-form'),input=dir(el('input')),error=el('p','error');
      error.setAttribute('role','alert');input.id='rt-name';input.maxLength=60;input.required=true;
      input.placeholder=t('e.g. Read 10 pages','Maslan 10 safhay parhna');
      input.setAttribute('aria-label',t('Habit name','Aadat ka naam'));input.value=draft;
      const submit=el('button','dark',t('Add habit','Aadat jorein'));
      submit.type='submit';form.append(input,submit);
      function redraw(id){
        saveData();render(state,save);$(id)?.focus({preventScroll:true});
      }
      form.onsubmit=e=>{
        e.preventDefault();
        const name=input.value.trim();
        if(!name||data.habits.some(h=>h.name.toLowerCase()===name.toLowerCase()))
          return error.textContent=t('Choose a new habit name.','Aadat ka naya naam likhein.');
        if(data.habits.length>=20)return;
        input.value='';
        data.habits.push({name,days:[]});
        redraw('rt-check-'+(data.habits.length-1)+'-6');
      };
      if(data.habits.length<20)habits.append(form,error);
      else habits.append(el('p','rt-meta',t('20 habit limit reached.','20 aadatein poori ho gayi hain.')));
      data.habits.forEach((h,index)=>{
        const title=el('div','row rt-hname'),grid=el('div','rt-grid');
        const remove=button('×','risk',()=>{
          if(!window.confirm(t('Remove this habit and its check-ins?','Yeh aadat aur iska record hata dein?')+'\n'+h.name))return;
          data.habits.splice(index,1);redraw('rt-name');
        },t('Remove habit','Aadat hataayein')+' · '+h.name);
        title.append(dir(el('strong','',h.name)),el('span','rt-meta',days.filter(d=>h.days.includes(d)).length+' / 7'),remove);
        days.forEach((d,i)=>{
          const on=h.days.includes(d);
          const b=button('','rt-check',()=>{mark(h,d,today);redraw(b.id);},h.name+' · '+short(d));
          b.id='rt-check-'+index+'-'+i;
          b.setAttribute('aria-pressed',String(on));
          if(i===6)b.setAttribute('aria-current','date');
          b.append(el('span','',weekday(d)),el('b','',on?'✓':Number(d.slice(-2))));
          grid.append(b);
        });
        habits.append(title,grid);
      });
    }
    briefing();tracker();
    deck.replaceChildren(digest,habits);
    if(focus&&$(focus)){
      $(focus).focus({preventScroll:true});
      if(caret)$(focus).setSelectionRange(...caret);
    }
  }
  const api=Object.freeze({render,validate,week,mark,putNote});
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else globalThis.EdwinRoutine=api;
})();
