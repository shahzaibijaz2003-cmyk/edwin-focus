/* Local task dates are civil days. Only the user's explicit Done action
   schedules another occurrence. No background job or device alert is created. */
(function () {
  'use strict';
  const labels = {
    priority: ['Priority','Ahmiyat'], normal: ['Normal','Aam'], high: ['High','Zaroori'], low: ['Low','Kam'],
    repeat: ['Repeat','Dohraayein'], once: ['Never','Nahi'], daily: ['Daily','Rozana'],
    weekdays: ['Mon to Fri','Peer se Jumma'], weekly: ['Weekly','Har haftay'],
    due: ['Due date','Aakhri tareekh'], today: ['Today','Aaj'], tomorrow: ['Tomorrow','Kal'],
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
  function finish(state,today=localDay()) {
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
      state.tasks.push({...task,due});
    }
    state.done.push(state.tasks.shift());
    return true;
  }
  function undo(state,index) {
    const [item] = state.done.splice(index,1);
    if (item.series) {
      // An untouched next occurrence can be rolled back in place, keeping
      // any in-progress timer. A later edit owns its own recurrence.
      const hasNewer = state.done.slice(index).some(t=>t.series===item.series);
      const slot = state.tasks.findIndex(t=>t.series===item.series &&
        t.title===item.title && t.step===item.step && t.minutes===item.minutes &&
        t.priority===item.priority && t.repeat===item.repeat);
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
    if (query && !(task.title+' '+task.step).toLowerCase().includes(query.trim().toLowerCase())) return false;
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
  function open(task,lang) {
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
    root.append(shortcuts,hint);
    due.oninput=repeat.onchange=update;
    $('kind').addEventListener('change',update);
    $('editor').addEventListener('close',()=>$('kind').removeEventListener('change',update),{once:true});
    update();
  }
  function read(item) {
    if(item.kind!=='task') return;
    const priority=$('task-priority').value, due=$('task-due').value, repeat=$('task-repeat').value;
    if (!$('task-due').checkValidity()) return words(document.documentElement.lang==='ur-Latn'?'ur':'en')('invalid');
    if(priority!=='normal') item.priority=priority;
    if(due) item.due=due;
    if(repeat!=='once') item.repeat=repeat;
  }
  function decorate(row,task,t,today) {
    const title=row.querySelector('.title');
    if (!title) return;
    title.querySelector('.task-meta')?.remove();
    if (!task.priority && !task.due && !task.repeat) return;
    const box=el('span','task-meta');
    box.dir='ltr';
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
  function refresh(state) {
    const t=words(state.lang), root=$('taskTools'), today=localDay();
    const rows=Array.from($('pending').children);
    if(!state.tasks.length) {
      root.hidden=true;
      root.replaceChildren();
      return;
    }
    state.tasks.forEach((task,i)=>{ if(rows[i])decorate(rows[i],task,t,today); });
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
      root.hidden=!filtering && state.tasks.length<4 && !state.tasks.some(x=>x.priority||x.due||x.repeat);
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
