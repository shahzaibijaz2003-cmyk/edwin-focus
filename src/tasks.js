/* Local task dates are civil days. Only the user's explicit Done action
   schedules another occurrence. No background job or device alert is created. */
(function () {
  'use strict';
  const Daily=typeof module!=='undefined' && module.exports ? require('./daily.js') : globalThis.EdwinDaily;
  const labels = {
    priority: ['Priority','Ahmiyat'], normal: ['Normal','Aam'], high: ['High','Zaroori'], low: ['Low','Kam'],
    repeat: ['Repeat','Dohraayein'], once: ['Never','Nahi'], daily: ['Daily','Rozana'],
    weekdays: ['Mon to Fri','Peer se Jumma'], weekly: ['Weekly','Har haftay'],
    due: ['Due date','Aakhri tareekh'], today: ['Today','Aaj'], tomorrow: ['Tomorrow','Kal'],
    checks: ['Checklist','Chhotay kaam'], addCheck: ['Add a step','Naya qadam'],
    step: ['Step','Qadam'], drop: ['Remove step','Qadam hataayein'],
    tick: ['Completed step','Mukammal qadam'],
    overdue: ['Overdue','Der ho gayi'], clear: ['Clear','Hataayein'],
    hint: ['Due dates don’t send alerts.','Sirf tareekh lagane se alert nahi aata.'],
    repeatHint: ['Finishing this task adds its next date to the queue. Alerts are separate.',
                 'Kaam mukammal karne par agli tareekh ka kaam jud jaayega. Alert alag se lagaayein.'],
    invalid: ['Choose a valid due date.','Durust tareekh chunein.'],
    find: ['Search tasks','Kaam dhoondein'], filter: ['Filter tasks','Kaam chhaantein'],
    all: ['All tasks','Sab kaam'], important: ['High priority','Zaroori kaam'],
    upcoming: ['Upcoming','Aanay waale'], repeatOnly: ['Repeating','Baar baar'],
    noMatch: ['No tasks match this filter.','Aisa koi kaam nahi mila.']
  };
  const words = lang => name => labels[name][lang === 'ur' ? 1 : 0];
  const pad = n => String(n).padStart(2,'0');
  function localDay(date = new Date()) {
    return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate());
  }
  // Step by calendar days using UTC arithmetic even across a local DST change.
  function shift(day, n) {
    const d = new Date(day);
    d.setUTCDate(d.getUTCDate()+n);
    return d.getUTCFullYear()>9999 ? null : d.toISOString().slice(0,10);
  }
  function nextDate(item, today) {
    if (!item.repeat) return null;
    const base = item.due && item.due>today ? item.due : today;
    let days = 1;
    if (item.repeat === 'weekly') {
      const anchor = new Date(item.due || today).getUTCDay();
      days = (anchor-new Date(base).getUTCDay()+7)%7 || 7;
    } else if (item.repeat === 'weekdays') {
      const weekday = new Date(base).getUTCDay();
      days = weekday === 5 ? 3 : weekday === 6 ? 2 : 1;
    }
    return shift(base,days);
  }
  function finish(state,today=localDay(),now=Date.now()) {
    const task = state.tasks[0];
    if (!task) return false;
    const due = nextDate(task,today);
    if (due) {
      if (state.done.length+state.tasks.length >= 500) return false;
      if (!task.series) {
        const used = new Set([...state.tasks,...state.done].map(t=>t.series));
        let id = 1;
        while (used.has(id)) id++;
        task.series = id;
      }
      const next={...task,due};
      delete next.uid;
      delete next.focusedSec;
      if (task.checks) next.checks=task.checks.map(({label})=>({label,done:false}));
      state.tasks.push(next);
    }
    Daily.partial(state,now);
    if(task.kind==='task')task.finishedOn=today;
    state.done.push(state.tasks.shift());
    return true;
  }
  function undo(state,index) {
    const [item] = state.done.splice(index,1);
    delete item.finishedOn;
    if (item.series) {
      // An untouched next occurrence can be rolled back in place, keeping
      // any in-progress timer. A later edit owns its own recurrence.
      const hasNewer = state.done.slice(index).some(t=>t.series===item.series);
      const slot = state.tasks.findIndex(t=>t.series===item.series &&
        t.title===item.title && t.step===item.step && t.minutes===item.minutes &&
        t.project===item.project && !t.focusedSec && t.priority===item.priority && t.repeat===item.repeat &&
        (t.checks?.length||0)===(item.checks?.length||0) &&
        (!t.checks || t.checks.every((step,i)=>!step.done && step.label===item.checks[i].label)));
      if (!hasNewer && slot>=0) {
        state.tasks[slot] = item;
        return;
      }
      delete item.series;
      delete item.repeat;
    }
    state.tasks.push(item);
  }
  function matches(task,query,filter,today) {
    if (query && ![task.title,task.step,task.project||'',...(task.checks||[]).map(c=>c.label)].join(' ').toLowerCase().includes(query.trim().toLowerCase())) return false;
    switch(filter) {
      case 'important': return task.priority==='high';
      case 'today': return task.due===today;
      case 'overdue': return !!task.due && task.due<today;
      case 'upcoming': return !!task.due && task.due>today;
      case 'repeatOnly': return !!task.repeat;
      default: return true;
    }
  }

  const $ = id => document.getElementById(id);
  const el = (tag,cls,content='') => {
    const element = document.createElement(tag);
    element.className = cls;
    element.textContent = content;
    return element;
  };
  function options(select,keys,t,value) {
    select.replaceChildren(...keys.map(k=>new Option(t(k),k)));
    select.value = value;
  }
  function editChecks(task,t) {
    const box=el('details','task-check-edit'), legend=el('summary','',t('checks'));
    const rows=el('div',''), add=el('button','mini','+ '+t('addCheck'));
    rows.id='task-checks';
    add.type='button';
    box.append(legend,rows,add);
    function number() {
      Array.from(rows.children).forEach(({children:[tick,label,drop]},i)=>{
        label.placeholder=t('step')+' '+(i+1);
        label.setAttribute('aria-label',label.placeholder);
        tick.setAttribute('aria-label',t('tick')+' '+(i+1));
        drop.setAttribute('aria-label',t('drop')+' '+(i+1));
      });
      add.disabled=rows.children.length>=12;
    }
    function append(step) {
      if (rows.children.length>=12) return;
      const line=el('div','task-check-line'), tick=el('input',''), label=el('input',''), drop=el('button','','×');
      tick.type='checkbox';
      tick.checked=!!step?.done;
      label.type='text';
      label.maxLength=100;
      label.dir='auto';
      label.value=step?.label||'';
      label.onkeydown=e=>{
        if (e.key!=='Enter' || e.isComposing) return;
        e.preventDefault();
        if (label.value.trim()) append();
      };
      drop.type='button';
      drop.onclick=()=>{
        const target=line.nextElementSibling || line.previousElementSibling;
        line.remove();
        number();
        (target?.children[1]||add).focus();
      };
      line.append(tick,label,drop);
      rows.append(line);
      number();
      if (!step) label.focus();
    }
    add.onclick=()=>append();
    if (task?.checks) {
      task.checks.forEach(append);
      box.open=true;
    } else box.ontoggle=()=>{
      if (box.open && !rows.children.length && box.isConnected) append();
    };
    return box;
  }
  function open(task,lang,state) {
    const t = words(lang), root = $('taskExtras');
    function field(name,keys,value) {
      const label = el('label','task-'+name), control = el(keys?'select':'input','');
      control.id='task-'+name;
      if (keys) options(control,keys,t,value);
      else {
        control.type='date'; control.min='0001-01-01'; control.max='9999-12-31';
        control.value=value;
      }
      label.append(el('span','',t(name)),control);
      root.append(label);
      return control;
    }
    root.replaceChildren();
    globalThis.EdwinInsights?.projectField(root,task,state);
    field('priority',['normal','high','low'],task?.priority||'normal');
    const repeat=field('repeat',['once','daily','weekdays','weekly'],task?.repeat||'once');
    const due=field('due',null,task?.due||'');
    const shortcuts=el('div','task-dates'), hint=el('p','task-hint');
    const update=()=>{
      root.hidden=$('kind').value!=='task';
      due.disabled=root.hidden;
      hint.textContent=t(repeat.value==='once'?'hint':'repeatHint');
      for(const b of shortcuts.children) {
        if (b.name==='clear') b.disabled=!due.value;
        else b.setAttribute('aria-pressed',String(due.value===shift(localDay(),b.name==='today'?0:1)));
      }
    };
    for(const name of ['today','tomorrow','clear']) {
      const b=el('button','',t(name));
      b.type='button'; b.name=name;
      b.onclick=()=>{ due.value=name==='clear'?'':shift(localDay(),name==='today'?0:1);update(); };
      shortcuts.append(b);
    }
    root.append(shortcuts,hint,editChecks(task,t));
    due.oninput=repeat.onchange=update;
    $('kind').addEventListener('change',update);
    $('editor').addEventListener('close',()=>$('kind').removeEventListener('change',update),{once:true});
    update();
  }
  function read(item) {
    if(item.kind!=='task') return;
    const priority=$('task-priority').value, due=$('task-due').value, repeat=$('task-repeat').value;
    if (!$('task-due').checkValidity()) return words(document.documentElement.lang==='ur-Latn'?'ur':'en')('invalid');
    const project=$('task-project')?.value.trim();
    if(project)item.project=project;
    if(priority!=='normal') item.priority=priority;
    if(due) item.due=due;
    if(repeat!=='once') item.repeat=repeat;
    const checks=Array.from($('task-checks').children,({children:[tick,field]})=>
      ({label:field.value.trim(),done:tick.checked})).filter(step=>step.label);
    if (checks.length) item.checks=checks;
  }
  function decorate(row,task,t,today) {
    const title=row.querySelector('.title');
    if (!title) return;
    title.querySelector('.task-meta')?.remove();
    if (!task.priority && !task.due && !task.repeat && !task.project) return;
    const box=el('span','task-meta');
    box.dir='ltr';
    if (task.project) box.append(el('span','task-project-tag',task.project));
    if (task.priority) box.append(el('span','task-'+task.priority,t(task.priority)));
    if (task.due) {
      const d=new Date(task.due);
      const date=d.toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',
        ...(task.due.slice(0,4)!==today.slice(0,4)?{year:'numeric'}:{})});
      const when=task.due<today ? t('overdue')+' · '+date : task.due===today ? t('today') :
        task.due===shift(today,1) ? t('tomorrow') : date;
      box.append(el('span',task.due<today?'task-late':'',when));
    }
    if (task.repeat) box.append(el('span','task-loop','↻ '+t(task.repeat)));
    const desc=Array.from(box.children,tag=>tag.textContent).join(', ');
    title.setAttribute('aria-label',(title.title||task.title)+', '+desc);
    title.append(box);
  }
  function showChecks(row,task,t,save,first) {
    const prev=row.querySelector('.task-check-view');
    const box=el('details','task-check-view'), legend=el('summary','');
    const amount=()=>{legend.textContent=t('checks')+' · '+task.checks.filter(step=>step.done).length+' / '+task.checks.length;};
    amount();
    box.open=prev ? prev.open : first;
    box.append(legend);
    for (const step of task.checks) {
      const line=el('label',''), tick=el('input',''), name=el('span','',step.label);
      name.dir='auto';
      tick.type='checkbox';
      tick.checked=step.done;
      tick.onchange=()=>{
        step.done=tick.checked;
        amount();
        save();
      };
      line.append(tick,name);
      box.append(line);
    }
    if (prev) prev.replaceWith(box);
    else row.append(box);
  }
  function refresh(state,save) {
    const t=words(state.lang), root=$('taskTools'), today=localDay();
    const rows=Array.from($('pending').children);
    if(!state.tasks.length) {
      root.hidden=true;
      root.replaceChildren();
      return;
    }
    state.tasks.forEach((task,i)=>{
      if(!rows[i]) return;
      decorate(rows[i],task,t,today);
      if(task.checks) showChecks(rows[i],task,t,save,i===0);
    });
    let search=$('task-search'), filter=$('task-filter'), reset=$('task-clear'), info=$('task-status');
    if(!search) {
      search=el('input','');search.id='task-search';search.type='search';search.maxLength=140;search.dir='auto';
      filter=el('select','');filter.id='task-filter';
      reset=el('button','');reset.id='task-clear';reset.type='button';
      info=el('div','');info.id='task-status';info.setAttribute('role','status');
      root.replaceChildren(search,filter,info,reset);
    }
    search.placeholder=t('find');
    search.setAttribute('aria-label',t('find'));
    filter.setAttribute('aria-label',t('filter'));
    if(root.dataset.language!==state.lang || !filter.options.length) {
      options(filter,['all','today','overdue','upcoming','important','repeatOnly'],t,filter.value||'all');
      root.dataset.language=state.lang;
    }
    reset.textContent=t('clear');
    function apply() {
      const filtering=!!search.value.trim()||filter.value!=='all';
      root.hidden=!filtering && state.tasks.length<4 && !state.tasks.some(x=>x.priority||x.due||x.repeat||x.project);
      let shown=0;
      state.tasks.forEach((task,i)=>{
        if (!rows[i]) return;
        rows[i].hidden=!matches(task,search.value,filter.value,today);
        if (!rows[i].hidden) shown++;
      });
      info.textContent=shown ? shown+' / '+state.tasks.length : t('noMatch');
      info.hidden=reset.hidden=!filtering;
    }
    search.oninput=filter.onchange=apply;
    reset.onclick=()=>{search.value='';filter.value='all';apply();if(!root.hidden) search.focus();};
    apply();
  }
  const api = Object.freeze({open,read,refresh,finish,undo,localDay,nextDate,matches});
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else globalThis.EdwinTasks=api;
})();
