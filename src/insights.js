/* Private planning feedback. Times come from the same clock as Daily.
   Summary values are derived, never imported from a backup. */
(function(){
  'use strict';
  const daily=()=>globalThis.EdwinDaily||require('./daily.js');
  const reasons={
    phone:['Phone','Phone','Put your phone out of reach for one session.','Ek daur ke liye phone apni pohanch se door rakhein.'],
    people:['Interruption','Kisi ne bulaya','Reserve ten quiet minutes and let others know when you’ll return.','Das minute alag rakhein aur bata dein ke kab wapas aayenge.'],
    noise:['Noise','Shor','Try a quieter time or place for your next session.','Agla kaam kisi pur-sukoon waqt ya jagah par karein.'],
    tired:['Low energy','Thakan','Take a break, then try a short session.','Waqfa lein aur phir chhote daur se shuru karein.'],
    mind:['Wandering thoughts','Khayalat','Write the thought in Ideas before returning to work.','Khayaal ko Ideas mein likh kar kaam par lautein.'],
    other:['Other','Kuch aur','Pick one small step before starting the timer.','Timer se pehle ek chhota qadam chunein.']
  };
  const maxJournal=200;
  function validate(input){
    function check(ok){if(!ok)throw new TypeError('Invalid insights');}
    function field(o,k){
      const desc=Object.getOwnPropertyDescriptor(o,k);
      check(desc?.enumerable&&Object.hasOwn(desc,'value'));
      return desc.value;
    }
    function object(o,size){
      check(o&&typeof o==='object'&&!Array.isArray(o)&&[null,Object.prototype].includes(Object.getPrototypeOf(o))&&Reflect.ownKeys(o).length===size);
    }
    object(input,1);
    const raw=field(input,'journal');
    check(Array.isArray(raw)&&Object.getPrototypeOf(raw)===Array.prototype&&raw.length<=maxJournal&&Reflect.ownKeys(raw).length===raw.length+1);
    const journal=[];
    for(let i=0;i<raw.length;i++){
      const row=field(raw,i);object(row,3);
      const at=field(row,'at'),reason=field(row,'reason'),note=field(row,'note');
      check(Number.isSafeInteger(at)&&at>=0&&at<=253402214399999);
      check(typeof reason==='string'&&Object.hasOwn(reasons,reason));
      check(typeof note==='string'&&note.length<=180);
      journal.push({at,reason,note});
    }
    return {journal};
  }
  function log(state,reason,note='',at=Date.now()){
    const journal=[...(state.insights?.journal||[]),{at,reason,note}].slice(-maxJournal);
    state.insights=validate({journal});
  }
  const key=name=>(name||'').trim().toLowerCase();
  // Use the last 9 completed, timed tasks in the same project. An untimed
  // completion is unknown, not zero. Median limits the impact of an outlier.
  function typical(entries){
    const sample=entries.filter(task=>task.focusedSec).slice(-9).map(task=>task.focusedSec).sort((a,b)=>a-b);
    if(!sample.length)return null;
    const i=Math.floor(sample.length/2);
    const seconds=sample.length%2?sample[i]:(sample[i-1]+sample[i])/2;
    return {minutes:Math.max(1,Math.min(1440,Math.ceil(seconds/60))),samples:sample.length};
  }
  function projects(state){
    const byName=new Map();
    function add(item,done){
      if(item.kind!=='task')return;
      const id=key(item.project);
      const row=byName.get(id)||{name:item.project||'',pending:[],done:[],planned:0,tracked:0};
      row[done?'done':'pending'].push(item);
      row.planned+=item.minutes;
      row.tracked+=item.focusedSec||0;
      byName.set(id,row);
    }
    state.tasks.forEach(t=>add(t,false));
    state.done.forEach(t=>add(t,true));
    return [...byName.values()].sort((a,b)=>Number(!a.name)-Number(!b.name)||b.tracked-a.tracked);
  }
  function suggest(state,name,title){
    const project=key(name),target=key(title);
    const pool=state.done.filter(task=>task.kind==='task'&&key(task.project)===project);
    const same=target&&typical(pool.filter(task=>key(task.title)===target));
    if(same)return {...same,same:true};
    return project?typical(pool):null;
  }
  function review(state,now=new Date()){
    const data=daily().summary(state,now),prev=daily().summary(state,now,1);
    const exact=r=>r.minutes*60+(r.partialSec||0)%60;
    const [start,end]=[data.week[0].date,data.week[6].date];
    const active=data.week.filter(row=>exact(row)>0).length;
    const met=data.week.filter(row=>exact(row)>=data.goal*60).length;
    const best=data.week.reduce((a,b)=>exact(a)>exact(b)?a:b);
    const count=new Map();
    const first=+new Date(start+'T00:00:00');
    let interruptions=0;
    for(const entry of state.insights?.journal||[]){
      if(entry.at<first||entry.at>+now)continue;
      interruptions++;
      count.set(entry.reason,(count.get(entry.reason)||0)+1);
    }
    const [reason,frequency]=[...count].sort((a,b)=>b[1]-a[1])[0]||[];
    const done=state.done.filter(task=>task.finishedOn>=start&&task.finishedOn<=end&&task.kind==='task').length;
    return {start,end,done,active,met,seconds:exact(data),previous:exact(prev),goal:data.goal,best:exact(best)?best.date:null,interruptions,reason,frequency};
  }
  function milestones(state){
    const days=state.daily?.days||[];
    const seconds=days.reduce((x,row)=>x+row.minutes*60+(row.partialSec||0),0);
    const sessions=days.reduce((n,row)=>n+row.sessions,0);
    let streak=0,previous=0,best=0;
    for(const row of days){
      if(!row.sessions)continue;
      const at=Date.parse(row.date);
      streak=at-previous===86400000?streak+1:1;
      previous=at;best=Math.max(streak,best);
    }
    return [
      {name:['First session','Pehla daur'],value:sessions,goal:1,unit:['session','daur']},
      {name:['One hour','Ek ghanta'],value:Math.floor(seconds/60),goal:60,unit:['min','min']},
      {name:['Three in a row','Lagataar teen din'],value:best,goal:3,unit:['days','din']},
      {name:['Deep practice','Musalsal mashq'],value:sessions,goal:25,unit:['sessions','daur']}
    ];
  }
  const $=id=>document.getElementById(id);
  const el=(tag,cls='',copy='')=>{
    const e=document.createElement(tag);e.className=cls;e.textContent=copy;return e;
  };
  const btn=(copy,cls,fn,id)=>{
    const b=el('button',cls,copy);b.type='button';b.onclick=fn;if(id)b.id=id;return b;
  };
  const time=seconds=>[seconds>=60?Math.floor(seconds/60)+' min':'',seconds%60?(seconds%60)+' sec':''].filter(Boolean).join(' ')||'0 min';
  const short=iso=>new Date(iso+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
  const localized=state=>(en,ur)=>state.lang==='ur'?ur:en;
  function projectField(root,task,state){
    if(!state)return;
    const t=localized(state),line=el('div','ix-field'),label=el('label'),input=el('input');
    const list=el('datalist'),suggestion=btn('','mini',null,'ix-use-time');
    input.type='text';input.id='task-project';input.dir='auto';input.maxLength=40;
    input.autocomplete='off';input.value=task?.project||'';
    input.placeholder=t('e.g. Study, writing, work','Maslan parhai, likhai, naukri');
    list.id='ix-names';input.setAttribute('list',list.id);
    for(const {name} of projects(state))if(name)list.append(new Option(name,name));
    label.append(el('span','',t('Project (optional)','Project (marzi se)')),input);
    line.append(label,list,suggestion);root.append(line);
    function update(){
      const result=suggest(state,input.value,$('title').value);
      suggestion.hidden=!result;
      if(!result)return;
      const source=result.same?t('Same task','Yahi kaam'):t('This project','Yeh project');
      suggestion.textContent=source+' · '+result.samples+t(' timed',' ka waqt')+' · '+t('Use ','Waqt rakhein ')+result.minutes+' min';
      suggestion.onclick=()=>{
        $('minutes').value=result.minutes;
        $('minutes').dispatchEvent(new Event('input',{bubbles:true}));
        $('minutes').focus();
      };
    }
    input.oninput=update;
    $('title').addEventListener('input',update);
    $('editor').addEventListener('close',()=>$('title').removeEventListener('input',update),{once:true});
    update();
  }
  let previous,tab='week';
  function render(state,save){
    const t=localized(state),changed=previous!==state;
    if(changed){
      previous=state;tab='week';$('ix-log')?.remove();
    }
    const index=state.lang==='ur'?1:0;
    const focusQuick=$('ix-quick')||btn('','',null,'ix-quick');
    if(!focusQuick.isConnected)$('activeTools').append(focusQuick);
    focusQuick.textContent=t('Distracted?','Dhyaan bata?');
    focusQuick.setAttribute('aria-label',t('Log a distraction','Dhyaan batne ki wajah likhein'));
    focusQuick.hidden=state.tasks[0]?.kind!=='task';
    focusQuick.onclick=showJournal;
    const root=$('ix-deck')||el('section','rt-card');
    if(!root.id){root.id='ix-deck';$('rt-deck').before(root);}
    root.hidden=$('daily').hidden;
    if(root.hidden){
      if(changed)root.replaceChildren();
      return;
    }
    const active=root.contains(document.activeElement)?document.activeElement.id:'';
    const group=el('div','ix-options'),body=el('div','ix-content');
    body.id='ix-content';group.setAttribute('role','group');group.setAttribute('aria-label',t('Progress tools','Taraqqi ka jaiza'));
    const panes=[
      ['week',t('Weekly review','Haftay ka jaiza'),weekly],
      ['projects',t('Projects','Projects'),tracking],
      ['rewards',t('Rewards','Inaamaat'),rewards],
      ['journal',t('Distractions','Tawajjoh'),journal]
    ];
    function select(id,focus){
      tab=id;
      panes.forEach(([key],i)=>group.children[i].setAttribute('aria-pressed',String(key===tab)));
      body.replaceChildren();
      panes.find(([key])=>key===tab)[2]();
      if(focus)$('ix-'+id).focus({preventScroll:true});
    }
    for(const [key,name] of panes){
      const b=btn(name,'',()=>select(key,true),'ix-'+key);b.setAttribute('aria-controls',body.id);group.append(b);
    }
    function heading(title,secondary){
      const row=el('div','row');row.append(el('h2','',title));
      if(secondary)row.append(secondary);
      body.append(row);
    }
    function metrics(items){
      const grid=el('div','ix-grid');
      for(const [title,value] of items){
        const box=el('div');box.append(el('span','',title),el('strong','',value));grid.append(box);
      }
      body.append(grid);
    }
    function newTask(project='',title='',minutes){
      $('add').click();
      if(!$('editor').open)return;
      $('title').value=title;
      $('task-project').value=project;
      $('task-project').dispatchEvent(new Event('input'));
      if(minutes)$('minutes').value=minutes;
      $('title').focus();
    }
    function weekly(){
      const data=review(state),diff=data.seconds-data.previous;
      heading(t('Weekly review','Haftay ka jaiza'),el('span','rt-meta',short(data.start)+' – '+short(data.end)));
      metrics([[t('Focus','Focus'),time(data.seconds)],[t('Active days','Kaam ke din'),data.active+' / 7'],
        [t('Tasks done','Kaam poore'),String(data.done)],[t('Distractions','Tawajjoh bati'),String(data.interruptions)]]);
      const change=(diff>0?'+':diff<0?'−':'')+time(Math.abs(diff));
      body.append(el('p','rt-meta',change+t(' vs previous 7 days',' pichhle 7 din ke muqable mein')+
        (data.best?' · '+t('Best day ','Behtareen din ')+short(data.best):'')+
        ' · '+data.met+t(' days at your current goal',' din maujooda hadaf poora hua')));
      const advice=el('div','ix-advice');
      let tip=data.reason?reasons[data.reason][index+2]:!data.active?t('Try a five-minute start. Pick a task small enough to finish in one sitting.','Paanch minute se shuru karein. Aisa kaam chunein jo ek baar mein ho jaaye.'):
        t('Reserve a quiet block at the start of your next workday.','Agla din kisi pur-sukoon kaam se shuru karein.');
      if(data.reason)tip=reasons[data.reason][index]+' × '+data.frequency+' · '+tip;
      const minutes=data.reason==='tired'||!data.active?5:Math.max(5,Math.min(data.goal,25,Math.round(data.seconds/60/data.active)));
      advice.append(el('strong','',t('Try next','Agla qadam')),el('p','',tip),
        btn(t('+ Plan ','+ Waqt rakhein ')+minutes+' min','mini',()=>newTask('','',minutes),'ix-plan'));
      body.append(advice);
    }
    function tracking(){
      heading(t('Project tracking','Project ka jaiza'),btn(t('+ Add task','+ Kaam jorein'),'mini',()=>newTask(),'ix-add'));
      const groups=projects(state);
      body.append(el('p','rt-meta',t('Set Project on any task. Times include full timers and early finishes. Clearing completed tasks removes their project records.','Kaam mein project ka naam likhein. Poore timer aur jaldi khatam hue kaam ka waqt gina jaata hai. Poore kaam hataane se un ka project record bhi hat jaayega.')));
      for(const project of groups){
        const section=el('details','ix-project'),title=el('summary'),name=el('b','',project.name||t('No project','Bina project'));
        name.dir='auto';
        const all=project.done.length+project.pending.length;
        title.append(name,el('span','',project.done.length+' / '+all+t(' done',' poore')));
        const info=el('p','ix-time',project.planned+t(' min planned',' min ka plan')+' · '+time(project.tracked)+t(' tracked',' darj'));
        section.append(title,info);
        const estimate=typical(project.done);
        if(estimate&&project.name){
          section.append(el('p','rt-meta',t('Typical time ','Aam waqt ')+estimate.minutes+' min · '+t('Median of last ','Pichhle ')+estimate.samples+
            t(' timed completions, rounded up to a minute.',' kaam ka darmiyani waqt, agle minute tak.')));
        }
        const list=el('div','ix-list');
        for(const [tasks,done] of [[project.pending,false],[project.done.slice().reverse(),true]]){
          for(const task of tasks){
            const row=el('div','ix-task');
            const title=el('span','',(done?'✓ ':'')+task.title);
            title.dir='auto';
            const value=task.focusedSec?time(task.focusedSec):'—';
            row.append(title,el('small','',task.minutes+' min → '+value));list.append(row);
          }
        }
        section.append(list,btn(t('+ Add task here','+ Yahan kaam jorein'),'mini',()=>newTask(project.name)));
        if(groups.length===1)section.open=true;
        body.append(section);
      }
    }
    function rewards(){
      const list=milestones(state);
      const count=list.filter(item=>item.value>=item.goal).length;
      heading(t('Focus rewards','Focus ke inaamaat'),el('strong','ix-count',count+' / '+list.length));
      const grid=el('div','ix-badges');
      list.forEach(item=>{
        const earned=item.value>=item.goal;
        const badge=el('div',earned?'earned':'');
        const medallion=el('span','ix-medal',earned?'★':'☆');
        medallion.setAttribute('aria-hidden','true');
        badge.append(medallion,el('strong','',item.name[index]),
          el('span','',earned?t('Earned','Mil gaya'):item.value+' / '+item.goal+' '+item.unit[index]));
        grid.append(badge);
      });
      body.append(grid,el('p','rt-meta',t('Based on the last 366 active days. Finish a timer to earn a session. Early finishes count towards the hour.','Pichhle 366 kaam ke din ka record. Sirf poora timer ek daur hai. Jaldi khatam kiya kaam bhi ghante mein gina jaata hai.')));
    }
    function showJournal(){
      if($('ix-log')?.open)return;
      const box=el('dialog'),form=el('form'),top=el('div','row'),heading=el('h2','',t('What distracted you?','Dhyaan kyun bata?'));
      heading.id='ix-question';box.id='ix-log';box.setAttribute('aria-labelledby',heading.id);
      const close=btn('×','icon',()=>box.close());close.setAttribute('aria-label',t('Close','Band karein'));
      top.append(heading,close);
      const field=el('label'),select=el('select');select.id='ix-reason';select.required=true;
      for(const [code,words] of Object.entries(reasons))select.append(new Option(words[index],code));
      field.append(el('span','',t('Reason','Wajah')),select);
      const label=el('label'),note=el('input');note.type='text';note.maxLength=180;note.id='ix-note';note.dir='auto';
      label.append(el('span','',t('Note (optional)','Tafseel (marzi se)')),note);
      const submit=el('button','dark wide',t('Log distraction','Wajah likhein'));submit.id='ix-save';submit.type='submit';
      form.append(top,field,label,submit,el('p','rt-meta',t('Keeps the last 200 entries in your workspace, including backups. Your timer keeps its current state.','Aakhri 200 wajahain workspace aur backup mein rehti hain. Timer apni haalat mein rehta hai.')));
      form.onsubmit=e=>{
        e.preventDefault();
        log(state,select.value,note.value.trim());save();box.close();
        if(!$('daily').hidden){
          render(state,save);$('ix-start-log')?.focus({preventScroll:true});
        }else{
          focusQuick.textContent=t('Logged ✓','Darj hua ✓');
          setTimeout(()=>{if(previous===state)focusQuick.textContent=t('Distracted?','Dhyaan bata?');},2000);
        }
      };
      box.append(form);document.body.append(box);box.onclose=()=>box.remove();box.showModal();
    }
    function journal(){
      heading(t('Distraction journal','Tawajjoh ka record'),btn(t('+ Log distraction','+ Wajah likhein'),'add',showJournal,'ix-start-log'));
      const rows=state.insights?.journal||[];
      body.append(el('p','rt-meta',t('Log an interruption here or under your focus timer. Your weekly review will suggest a change.','Yahan ya timer ke neeche wajah likhein. Haftay ke jaizay mein mashwara milega.')));
      const list=el('div','ix-list');
      rows.slice().reverse().forEach((entry,i)=>{
        const title=reasons[entry.reason][index],when=new Date(entry.at).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
        const line=el('div','ix-logline'),value=el('div');
        value.append(el('strong','',title),el('span','rt-meta',' · '+when));
        if(entry.note){const note=el('p','',entry.note);note.dir='auto';value.append(note);}
        const remove=btn(t('Delete','Hataayein'),'risk',()=>{
          if(!confirm(t('Delete this entry?','Yeh wajah hata dein?')))return;
          rows.splice(rows.indexOf(entry),1);save();select('journal',false);
          ($('ix-delete-'+Math.min(i,rows.length-1))||$('ix-start-log')).focus({preventScroll:true});
        },'ix-delete-'+i);
        remove.setAttribute('aria-label',remove.textContent+' · '+title+' · '+when);
        line.append(value,remove);list.append(line);
      });
      body.append(list);
    }
    root.replaceChildren(group,body);
    select(tab,false);
    if(active)$(active)?.focus({preventScroll:true});
  }
  const api=Object.freeze({validate,log,projects,typical,suggest,review,milestones,render,projectField});
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else globalThis.EdwinInsights=api;
})();
