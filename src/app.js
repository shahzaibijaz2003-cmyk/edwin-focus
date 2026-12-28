/* EDWIN Focus. Keep user strings in textContent or native form controls. */
(function () {
  'use strict';
  const C = globalThis.EdwinCore;
  const P = globalThis.EdwinPlan;
  const $ = id => document.getElementById(id);
  const all = selector => document.querySelectorAll(selector);
  const key = 'edwin-focus-v1', oldKey = 'edwin-focus-local-v2';
  const fresh = () => ({version:1,lang:'en',tasks:[],done:[],ideas:[],note:'',timer:C.timer()});
  let state = fresh(), lastSaved = null, warning = '', previous = null;
  let editAt = -1, ideaAt = -1, rows = null, toastTimer;
  const word = name => globalThis.EdwinWords[name][state.lang === 'ur' ? 1 : 0];
  const text = (id,value) => { $(id).textContent = value; };
  const path = {
    focus:'M9 3H4a1 1 0 0 0-1 1v5m12-6h5a1 1 0 0 1 1 1v5M3 15v5a1 1 0 0 0 1 1h5m12-6v5a1 1 0 0 1-1 1h-5M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
    plan:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 14h2m4 0h2m-8 3h2',
    globe:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m0 0h18M12 3q-8 9 0 18 8-9 0-18',
    gear:'M4 6h7m4 0h5M4 12h2m4 0h10M4 18h10m4 0h2M11 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0m8 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    lock:'M6 10h12q1 0 1 1v9q0 1-1 1H6q-1 0-1-1v-9q0-1 1-1M8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
    edit:'M4 16 16 4q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4',
    plus:'M12 5v14M5 12h14',play:'M6 4v16l13-8z',pause:'M8 5v14m8-14v14',
    check:'M4 12l5 5L20 6',reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
    x:'M6 6l12 12M6 18 18 6',up:'M12 20V4m-7 7 7-7 7 7',
    down:'M12 4v16m-7-7 7 7 7-7',tick:'M4 7l2 2 3-4m3 2h8M4 16l2 2 3-4m3 2h8',
    bulb:'M9 17c0-5-4-4-4-9a7 7 0 0 1 14 0c0 5-4 4-4 9zM10 21h4m-2-4v-5l-2-2m2 2 2-2',
    note:'M6 3h12q2 0 2 2v10l-6 6H6q-2 0-2-2V5q0-2 2-2M14 21v-6h6M8 8h8m-8 4h5',
    save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    open:'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
    trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15m-9 4v7m4-7v7',
    back:'M9 6l-6 6 6 6M3 12h13q5 0 5 6'
  };
  const ns = 'http://www.w3.org/2000/svg';
  function icon(name) {
    const svg = document.createElementNS(ns,'svg'), p = document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    p.setAttribute('fill',name === 'play' ? 'currentColor' : 'none');
    p.setAttribute('stroke','currentColor');
    p.setAttribute('stroke-width',name === 'pause' ? '3.7' : '1.8');
    p.setAttribute('stroke-linecap','round');
    p.setAttribute('stroke-linejoin','round');
    p.setAttribute('d',path[name]);
    svg.append(p);
    return svg;
  }
  for (let i=0; i<60; i++) {
    const mark = document.createElementNS(ns,'path');
    mark.setAttribute('d','M105 17v' + (i % 5 ? 3 : 7));
    mark.setAttribute('transform','rotate(' + i*6 + ' 105 105)');
    $('ticks').append(mark);
  }
  function node(tag,cls,content='') {
    const n = document.createElement(tag);
    n.className = cls;
    n.textContent = content;
    return n;
  }
  function label(button,value) {
    button.setAttribute('aria-label',value);
    button.title = value;
  }
  function action(symbol,key,click,detail='') {
    const button = node('button','icon');
    button.type = 'button';
    button.append(icon(symbol));
    label(button,word(key)+(detail?' · '+detail:''));
    button.onclick = click;
    return button;
  }
  function button(id,symbol,key) {
    $(id).replaceChildren(icon(symbol),word(key));
  }
  function toast(message) {
    clearTimeout(toastTimer);
    text('toast',message);
    toastTimer = setTimeout(()=>text('toast',''),3600);
  }
  function storageStatus() {
    $('warning').hidden = !warning;
    text('warning',warning ? word(warning) : '');
    $('local').replaceChildren(icon('lock'),word(warning ? 'privateMode':'local'));
    text('chars',state.note.length+' / 10000');
    $('chars').previousElementSibling.textContent = word(warning ? 'privateMode':'auto');
  }
  // Refuse to overwrite malformed data or work from a second tab.
  try {
    lastSaved = localStorage.getItem(key);
    previous = localStorage.getItem(oldKey);
    if (lastSaved !== null) {
      try { state = C.validate(JSON.parse(lastSaved)); }
      catch { warning = 'invalid'; }
    }
  } catch { warning = 'blocked'; }
  function save() {
    if (!warning) {
      try {
        if (localStorage.getItem(key) !== lastSaved) warning = 'conflict';
        else {
          const value = JSON.stringify(state);
          localStorage.setItem(key,value);
          lastSaved = value;
        }
      } catch { warning = 'blocked'; }
    }
    storageStatus();
  }
  window.addEventListener('storage',e=>{
    if ((e.key === key || e.key === null) && e.newValue !== lastSaved) {
      warning = 'conflict';
      storageStatus();
    }
  });
  function dateLabel() {
    const now = new Date();
    if (state.lang === 'ur') {
      const days = ['Itwaar','Peer','Mangal','Budh','Jumeraat','Jumma','Hafta'];
      text('date',days[now.getDay()]+' '+now.toLocaleDateString('en-GB',{day:'numeric',month:'short'}));
    } else text('date',now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'}));
  }
  function translate() {
    document.documentElement.lang = state.lang === 'ur' ? 'ur-Latn' : 'en';
    all('[data-t]').forEach(n=>{ n.textContent = word(n.dataset.t); });
    all('[data-icon]').forEach(n=>{
      if (!n.dataset.t) n.replaceChildren();
      n.prepend(icon(n.dataset.icon));
    });
    all('[data-label]').forEach(n=>label(n,word(n.dataset.label)));
    $('idea').placeholder = word('idea');
    $('note').placeholder = word('noteHint');
    $('list').placeholder = samples().map(t=>t.title).join('\n');
    dateLabel();
    storageStatus();
  }
  function samples() {
    return [25,15,20].map((minutes,i)=>({title:word('sample'+(i+1)),step:word('step'+(i+1)),minutes,kind:'task'}));
  }
  function empty(id,which,symbol) {
    const box = node('p','empty',word(which));
    box.prepend(icon(symbol));
    $(id).replaceChildren(box);
  }
  function freshTimer() {
    state.timer = C.timer(state.tasks[0]?.minutes || 25);
  }
  function confirmReset() {
    return (!state.timer.end && state.timer.left === state.timer.duration) ||
      !C.remaining(state.timer,Date.now()) || window.confirm(word('resetAsk'));
  }
  const pad = x => String(x).padStart(2,'0');
  function tick() {
    const now = Date.now(), settled = C.settle(state.timer,now);
    if (settled !== state.timer) {
      state.timer = settled;
      save();
      toast(word('ended'));
      hero();
      return;
    }
    const ms = C.remaining(state.timer,now);
    const seconds = Math.ceil(ms/1000);
    const digits = pad(Math.floor(seconds/60))+':'+pad(seconds%60);
    text('digits',digits);
    $('digits').classList.toggle('long',digits.length>5);
    $('arc').setAttribute('stroke-dashoffset',100*(1-ms/state.timer.duration));
    text('status',word(!ms?'expired':state.timer.end?'active':ms===state.timer.duration?'ready':'paused'));
    document.title = (state.timer.end ? digits+' · ' : !ms ? word('expired')+' · ' : '') + 'EDWIN Focus';
  }
  function hero() {
    const task = state.tasks[0], done = state.done.length, rest = task?.kind === 'break';
    text('mode',word(!task?'welcome':rest?'rest':'now'));
    text('headline',task ? task.title : word(done?'allDone':'question'));
    text('step',task ? task.step : word(done?'allInfo':'help'));
    $('step').hidden = !!task && !task.step;
    $('edit').hidden = !task;
    $('short').parentElement.style.visibility = task ? 'visible':'hidden';
    $('short').disabled = $('reset').disabled = !task;
    if (!task) {
      button('start','plus','first');
      button('finish','play','example');
    } else {
      const t = state.timer;
      button('start',t.end?'pause':'play',t.end?'pause':!t.left?'again':t.left<t.duration?'resume':'start');
      button('finish','check',rest?'endRest':'finish');
    }
    tick();
  }
  function canAdd(n=1) { return state.tasks.length + state.done.length + n <= 500; }
  function draw() {
    const total = state.tasks.length + state.done.length;
    $('count').parentElement.hidden = !total;
    text('count',state.done.length+' / '+ total+' '+word('complete'));
    $('fill').style.width = (total ? 100*state.done.length/total : 0)+'%';
    $('pending').replaceChildren();
    if (!state.tasks.length) empty('pending',total ? 'emptyDone':'emptyTasks','tick');
    state.tasks.forEach((task,i)=>{
      const row = node('div','item');
      const num = node('span','seq'+(i?'':' active'),i ? pad(i+1) : '');
      if (!i) num.append(icon('focus'));
      const title = node('button','title',task.title);
      title.dir = 'auto';
      title.onclick = ()=>edit(i);
      label(title,word('edit')+' · '+task.title);
      row.append(num,title,node('span','duration',task.minutes+' min'));
      if (i) row.append(action('up','next',()=>{
        if (!confirmReset()) return;
        state.tasks.unshift(state.tasks.splice(i,1)[0]);
        freshTimer();
        commit();
      },task.title));
      else if (state.tasks.length>1) row.append(action('down','later',()=>{
        if (!confirmReset()) return;
        state.tasks.push(state.tasks.shift());
        freshTimer();
        commit();
      },task.title));
      else row.append(action('edit','edit',()=>edit(i),task.title));
      $('pending').append(row);
    });
    $('history').hidden = !state.done.length;
    text('historyTitle',word('completed')+' ('+state.done.length+')');
    $('completed').replaceChildren();
    state.done.forEach((task,i)=>{
      const row = node('div','item completed');
      const name = node('span','title',task.title);
      name.dir = 'auto';
      row.append(icon('check'),name,action('back','undo',()=>{
        state.tasks.push(state.done.splice(i,1)[0]);
        if (state.tasks.length===1) freshTimer();
        commit();
      },task.title));
      $('completed').prepend(row);
    });
    $('ideas').replaceChildren();
    if (!state.ideas.length) empty('ideas','emptyIdeas','bulb');
    state.ideas.forEach((idea,i)=>{
      const row = node('div','item'), name = node('span','idea',idea);
      name.dir = 'auto';
      row.append(name,action('plus','promote',()=>edit(-1,i),idea),action('x','drop',()=>{
        if (!window.confirm(word('deleteAsk'))) return;
        state.ideas.splice(i,1);
        commit();
      },idea));
      $('ideas').append(row);
    });
    if ($('note').value !== state.note) $('note').value = state.note;
    hero();
    storageStatus();
  }
  function commit() { save(); draw(); }
  $('start').onclick = ()=>{
    if (!state.tasks.length) return edit();
    const now = Date.now();
    // A click on a stale Pause button must not restart an elapsed timer.
    if (state.timer.end && !C.remaining(state.timer,now)) return tick();
    state.timer = C.toggle(state.timer,now);
    save();
    hero();
  };
  $('finish').onclick = ()=>{
    if (!state.tasks.length) {
      const examples = samples();
      if (!canAdd(examples.length)) return toast(word('full'));
      state.tasks = examples;
    } else state.done.push(state.tasks.shift());
    freshTimer();
    commit();
  };
  $('reset').onclick = ()=>{ if (confirmReset()) { freshTimer(); commit(); } };
  $('short').onclick = ()=>{ if (confirmReset()) { state.timer=C.timer(5); commit(); } };
  $('clearDone').onclick = ()=>{
    if (!window.confirm(word('clearAsk'))) return;
    state.done = [];
    commit();
  };
  function edit(i=-1,fromIdea=-1) {
    if (i<0 && !canAdd()) return toast(word('full'));
    editAt = i;
    ideaAt = fromIdea;
    const task = state.tasks[i], idea = state.ideas[fromIdea] || '';
    text('taskError','');
    text('formTitle',word(task ? 'edit':'add'));
    $('title').value = task?.title ?? (idea.length<=140 ? idea : '');
    $('next').value = task?.step ?? (idea.length>140 ? idea : '');
    $('minutes').value = task?.minutes ?? 25;
    $('kind').value = task?.kind ?? 'task';
    $('delete').hidden = !task;
    $('editor').showModal();
    $('title').focus();
  }
  $('edit').onclick = ()=>edit(0);
  $('add').onclick = ()=>edit();
  $('delete').onclick = ()=>{
    if (editAt<0 || !window.confirm(word('deleteAsk'))) return;
    state.tasks.splice(editAt,1);
    if (editAt===0) freshTimer();
    $('editor').close();
    commit();
  };
  $('taskForm').onsubmit = e=>{
    e.preventDefault();
    const item = {title:$('title').value.trim(),step:$('next').value.trim(),
      minutes:Number($('minutes').value),kind:$('kind').value};
    if (!item.title) return text('taskError',word('titleError'));
    const resets = editAt===0 && state.tasks[0].minutes!==item.minutes;
    if (resets && !confirmReset()) return;
    if (editAt<0) {
      state.tasks.push(item);
      if (ideaAt>=0) state.ideas.splice(ideaAt,1);
      if (state.tasks.length===1) freshTimer();
    } else {
      state.tasks[editAt] = item;
      if (resets) freshTimer();
    }
    $('editor').close();
    commit();
  };
  $('park').onsubmit = e=>{
    e.preventDefault();
    const v = $('idea').value.trim();
    if (!v) return;
    if (state.ideas.length>=300) return toast(word('full'));
    state.ideas.push(v);
    $('idea').value = '';
    commit();
  };
  $('note').oninput = ()=>{ state.note = $('note').value; save(); };
  function tabs(second,left,right,firstPane,secondPane) {
    $(left).setAttribute('aria-pressed',String(!second));
    $(right).setAttribute('aria-pressed',String(second));
    $(firstPane).hidden = second;
    $(secondPane).hidden = !second;
  }
  $('ideasTab').onclick = ()=>tabs(false,'ideasTab','notesTab','ideasPane','notePane');
  $('notesTab').onclick = ()=>tabs(true,'ideasTab','notesTab','ideasPane','notePane');
  $('home').onclick = ()=>tabs(false,'home','plan','desk','planning');
  $('plan').onclick = ()=>tabs(true,'home','plan','desk','planning');
  $('lang').onclick = ()=>{
    state.lang = state.lang==='en'?'ur':'en';
    translate();
    renderPlan();
    commit();
  };

  function localDate(d=new Date()) {
    return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  }
  function newPlan() {
    const now = new Date();
    $('day').value = localDate(now);
    $('from').value = pad(now.getHours())+':'+pad(now.getMinutes());
    $('list').value = '';
    $('total').value = 120;
    $('gap').value = 5;
    rows = null;
    renderPlan();
  }
  function renderPlan(failed=false) {
    $('usePlan').hidden = !rows;
    if (!rows) {
      empty('output',failed?'invalidPlan':'emptyPlan','plan');
      if (failed) $('output').firstChild.classList.add('error');
      return;
    }
    $('output').replaceChildren();
    for (const row of rows) {
      const slot = node('div',row.rest?'slot rest':'slot');
      const name = node('b','',row.rest?word('break'):row.name);
      name.dir='auto';
      slot.append(node('span','',P.clockLabel(row.from)),name,node('span','',row.minutes+' min'));
      $('output').append(slot);
    }
    $('output').append(node('p','hint',P.clockLabel(rows[0].from)+' – '+
      P.clockLabel(rows.at(-1).to)+'  ·  '+$('total').value+' min'));
  }
  $('build').oninput = ()=>{ rows=null; renderPlan(); };
  $('build').onsubmit = e=>{
    e.preventDefault();
    const tasks = $('list').value.split('\n').map(s=>s.trim()).filter(Boolean);
    try {
      rows = P.createPlan($('from').value,Number($('total').value),Number($('gap').value),tasks);
      renderPlan();
    } catch { rows = null; renderPlan(true); }
  };
  function loadNames(tasks) {
    if (!tasks.length || tasks.length>12) return toast(word('noCopy'));
    if ($('list').value.trim() && !window.confirm(word('replaceList'))) return;
    $('list').value = tasks.map(t=>t.title.replace(/[\r\n]/g,' ')).join('\n');
    rows = null;
    renderPlan();
  }
  $('pull').onclick = ()=>loadNames(state.tasks.filter(t=>t.kind==='task'));
  $('samplePlan').onclick = ()=>loadNames(samples());
  $('append').onclick = ()=>{
    if (!rows) return;
    if (!canAdd(rows.length)) return toast(word('full'));
    const idle = !state.tasks.length;
    state.tasks.push(...rows.map(row=>({title:row.rest ? word('break') : row.name,step:'',
      kind:row.rest?'break':'task',minutes:row.minutes})));
    if (idle) freshTimer();
    commit();
    $('home').click();
    $('start').focus();
    toast(word('savedPlan'));
  };
  function download(name,type,content) {
    const a = node('a','');
    const url = URL.createObjectURL(new Blob([content],{type}));
    a.download = name;
    a.href = url;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  $('calendar').onclick = ()=>{
    if (!rows) return;
    const localized = rows.map(r=>r.rest ? {...r,name:word('break')} : r);
    download('EDWIN-'+$('day').value+'.ics','text/calendar;charset=utf-8',P.toIcs(localized,$('day').value));
  };
  all('[data-close]').forEach(n=>{ n.onclick=()=>n.closest('dialog').close(); });
  $('settings').onclick = $('data').onclick = ()=>{
    text('dataError','');
    $('old').hidden = previous===null;
    $('wipe').hidden = !!warning;
    $('vault').showModal();
  };
  $('backup').onclick = ()=>download('EDWIN-backup-'+localDate()+'.json','application/json',JSON.stringify(state,null,2));
  $('restore').onclick = ()=>$('file').click();
  function replace(next) {
    state = next;
    $('vault').close();
    $('idea').value = '';
    $('history').open = false;
    translate();
    newPlan();
    commit();
    $('home').click();
    $('ideasTab').click();
  }
  function restore(raw,legacy=false) {
    const parsed = JSON.parse(raw);
    const next = legacy ? C.legacy(parsed,Date.now()) : C.validate(parsed);
    if (!window.confirm(word('restoreAsk')+'\n'+next.tasks.length+' '+word('queue')+
       ' · '+next.ideas.length+' '+word('ideas'))) return;
    next.timer = C.settle(next.timer,Date.now());
    replace(next);
    toast(word('restored'));
  }
  $('file').onchange = async ()=>{
    const file = $('file').files[0];
    $('file').value = '';
    if (!file) return;
    text('dataError','');
    try {
      if (file.size>2000000) throw new RangeError();
      const raw = await file.text();
      if ($('vault').open) restore(raw);
    } catch { text('dataError',word('dataBad')); }
  };
  $('old').onclick = ()=>{
    try { restore(previous,true); }
    catch { text('dataError',word('dataBad')); }
  };
  $('wipe').onclick = ()=>{
    if (!window.confirm(word('wipeAsk'))) return;
    replace({...fresh(),lang:state.lang});
  };
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) { tick(); dateLabel(); } });
  if (!warning) {
    // Check an actual write before claiming that local saving is available.
    try {
      const probe = key+'-probe-'+Date.now();
      localStorage.setItem(probe,'1');
      localStorage.removeItem(probe);
    } catch { warning = 'blocked'; }
  }
  translate();
  newPlan();
  draw();
  setInterval(tick,500);
  setInterval(dateLabel,60000);
})();
