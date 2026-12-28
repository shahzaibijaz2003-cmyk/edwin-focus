/* Private progress, measured on the device's calendar. No task text or events. */
(function () {
  'use strict';
  const empty = () => ({goal:60,lastEnd:0,days:[]});
  const pad = n => String(n).padStart(2,'0');
  function day(date) {
    return String(date.getFullYear()).padStart(4,'0')+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate());
  }
  function shift(date,days) {
    return new Date(date.getFullYear(),date.getMonth(),date.getDate()+days,12);
  }
  // Record before settling a running clock. Credit its actual deadline, even
  // if the tab wakes tomorrow. A second tick must not count it twice.
  function record(state,now) {
    const {end,duration} = state.timer;
    if (!end || end>now || state.tasks[0]?.kind!=='task' || state.daily?.lastEnd===end) return false;
    if (!addTime(state,end,duration/60000,0)) return false;
    state.daily.lastEnd=end;
    return true;
  }
  // Only Done commits an early finish. A paused clock's remaining balance
  // already excludes pauses, and the same balance caps a clock rollback.
  function partial(state,now=Date.now()) {
    const timer=state.timer;
    if (!timer || !timer.left || state.tasks[0]?.kind!=='task') return false;
    const left=timer.end ? Math.min(timer.left,timer.end-now) : timer.left;
    if (left<=0) {
      // The deadline can pass between the last tick and the Done handler.
      if (!record(state,now)) return false;
    } else {
      const seconds=Math.floor((timer.duration-left)/1000);
      if (seconds<1 || !addTime(state,now,0,seconds)) return false;
    }
    state.timer={duration:timer.duration,left:0,end:0};
    return true;
  }
  function addTime(state,when,minutes,seconds) {
    const date=day(new Date(when));
    if (date.length!==10) return false;
    const data=state.daily ??= empty();
    let row=data.days.find(d=>d.date===date);
    if (!row) {
      row={date,minutes:0,sessions:0};
      data.days.push(row);
      data.days.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
      if (data.days.length>366) data.days.shift();
    }
    const partialSec=(row.partialSec||0)+seconds;
    if ((row.minutes+minutes)*60+partialSec>60000000) return false;
    if (minutes) {
      row.minutes+=minutes;
      row.sessions++;
    }
    if (seconds) row.partialSec=partialSec;
    // The per-task balance travels with that task, including when Done is undone.
    const task=state.tasks[0];
    task.focusedSec=Math.min(1e11,(task.focusedSec||0)+minutes*60+seconds);
    return true;
  }
  function setGoal(state,minutes) {
    if (!Number.isInteger(minutes)||minutes<1||minutes>1440) return false;
    (state.daily ??= empty()).goal=minutes;
    return true;
  }
  // A streak stays alive until today's last chance to finish a session.
  function summary(state,now=new Date(),back=0) {
    const data=state.daily || empty();
    const rows=new Map(data.days.map(row=>[row.date,row]));
    const at=date=>{
      const row=rows.get(day(date)) || {date:day(date),minutes:0,sessions:0};
      return row.partialSec ? {...row,minutes:row.minutes+Math.floor(row.partialSec/60)} : row;
    };
    const today=at(now);
    let streak=0;
    for (let i=today.sessions?0:1; rows.get(day(shift(now,-i)))?.sessions; i++) streak++;
    const week=Array.from({length:7},(_,i)=>at(shift(now,i-6-back*7)));
    const partialSec=week.reduce((sum,r)=>sum+(r.partialSec||0),0);
    const minutes=Math.floor(week.reduce((sum,r)=>sum+r.minutes*60+(r.partialSec||0)%60,0)/60);
    const sessions=week.reduce((sum,r)=>sum+r.sessions,0);
    const older=data.days.length>0 && data.days[0].date<week[0].date;
    return {today,goal:data.goal,streak,week,minutes,sessions,older,partialSec};
  }
  const element=(tag,cls='',text='')=>{
    const el=document.createElement(tag);
    el.className=cls;
    el.textContent=text;
    return el;
  };
  const button=(text,cls,handler)=>{
    const b=element('button',cls,text);
    b.type='button';
    b.onclick=handler;
    return b;
  };
  let cache, prior;
  function render(state,save) {
    const root=document.getElementById('daily'), now=new Date();
    const key=[state.lang,day(now),JSON.stringify(state.daily)].join('|');
    if (!root || (prior===state && key===cache)) return;
    const active=root.contains(document.activeElement)?document.activeElement:null;
    const editing=active?.id==='dailyGoal' ? active.value : null;
    prior=state;
    cache=key;
    const ur=state.lang==='ur';
    const t=(en,roman)=>ur?roman:en;
    const days=n=>n+(n===366?'+':'')+t(n===1?' day':' days',' din');
    const count=n=>n+t(n===1?' session':' sessions',' daur');
    const {today,goal,streak}=summary(state,now);
    const exact=row=>row.minutes*60+(row.partialSec||0)%60;
    const whole=row=>row.minutes || (row.partialSec ? '<1' : 0);
    const duration=seconds=>[seconds>=60?Math.floor(seconds/60)+' min':'',seconds%60?(seconds%60)+' sec':''].filter(Boolean).join(' ')||'0 min';
    const partLabel=row=>row.partialSec?t('Includes ','Is mein ')+duration(row.partialSec)+
      t(' from early finishes.',' waqt se pehle khatam kiye gaye kaamon ke hain.'):'';
    const fill=Math.min(100,exact(today)*100/(goal*60));
    function metric(id,value) {
      const field=document.getElementById(id);
      if(field) field.textContent=value;
    }
    metric('todayMinutes',whole(today)+' / '+goal+' min');
    metric('todaySessions',String(today.sessions));
    metric('todayStreak',days(streak));
    const head=element('div','intro');
    head.append(element('h1','',t('Your progress','Aap ki taraqqi')),
      element('p','',t('Tap Done early to keep the time you focused. Only full timers count as sessions. Breaks and pauses are excluded.',
        'Waqt se pehle kaam mukammal karein to guzra hua focus ka waqt bhi gina jaata hai. Sirf poora timer ek daur hai. Waqfay shaamil nahi.')));
    const grid=element('div','dy-grid');
    const panel=element('section','dy-panel');
    const heading=element('h2','dy-h',t('Today','Aaj'));
    const number=element('p','dy-number',whole(today)+' ');
    number.append(element('span','',t('of ','/ ')+goal+' min'));
    const bar=element('div','dy-track'), ink=element('div','dy-ink');
    ink.style.width=fill+'%';
    bar.append(ink);
    const status=element('p','dy-status',fill===100?t('Daily goal reached','Aaj ka hadaf poora hua'):
      duration(goal*60-exact(today))+t(' to go',' baqi hain'));
    if (today.partialSec) status.append(element('span','dy-credit',partLabel(today)));
    const pair=element('div','dy-pair');
    for (const [label,value] of [[t('Sessions today','Aaj ke daur'),today.sessions],
      [t('Current streak','Lagataar'),days(streak)]]) {
      const part=element('div','',label);
      part.append(element('strong','',value));
      pair.append(part);
    }
    const form=element('form','dy-form');
    const label=element('label','',t('Daily goal in minutes','Roz ka hadaf (minutes)'));
    label.htmlFor='dailyGoal';
    const field=element('input');
    field.id='dailyGoal';
    field.type='number';
    field.inputMode='numeric';
    field.min='1';field.max='1440';field.step='1';
    field.required=true;
    field.value=editing??String(goal);
    const submit=element('button','dark',t('Save goal','Hadaf rakhein'));
    submit.type='submit';
    const notice=element('span','dy-notice');
    notice.setAttribute('role','status');
    form.append(label,field,submit,notice);
    form.onsubmit=event=>{
      event.preventDefault();
      if (!setGoal(state,field.valueAsNumber)) return;
      save();
      render(state,save);
      globalThis.EdwinInsights?.render(state,save);
      root.querySelector('.dy-notice').textContent=t('Goal updated','Hadaf badal gaya');
      root.querySelector('.dy-form button').focus({preventScroll:true});
    };
    form.oninput=()=>{notice.textContent='';};
    panel.append(heading,number,bar,status,pair,form);
    const chart=element('section','dy-panel dy-chart');
    const top=element('div','dy-top');
    const title=element('h2','dy-h');
    const range=element('span','dy-range');
    const controls=element('div','dy-controls');
    let back=0;
    for(const dir of [1,-1]){
      const b=button(dir===1?'‹':'›','',()=>{
        back+=dir;
        plot();
        if (b.disabled) controls.children[dir===1?1:0].focus({preventScroll:true});
      });
      b.setAttribute('aria-label',dir===1?t('Previous week','Pichhla hafta'):t('Next week','Agla hafta'));
      controls.append(b);
    }
    top.append(title,controls);
    const totals=element('p','dy-totals');
    totals.setAttribute('aria-live','polite');
    const columns=element('div','dy-cols');
    const detail=element('div','dy-detail');
    detail.setAttribute('aria-live','polite');
    const weekdays=ur?['Itw','Peer','Mng','Budh','Jumr','Jum','Hft']:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const dateName=row=>new Date(row.date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
    function plot() {
      const stats=summary(state,now,back);
      controls.children[0].disabled=!stats.older||back>=52;
      controls.children[1].disabled=back===0;
      title.textContent=back===0?t('Last 7 days','Pichhle 7 din'):t('Weekly focus','Haftay ka focus');
      const period=dateName(stats.week[0])+' – '+dateName(stats.week[6]);
      range.textContent=period;
      totals.textContent=duration(exact(stats))+' · '+count(stats.sessions);
      if (stats.partialSec) totals.append(element('span','dy-credit',partLabel(stats)));
      const maximum=Math.max(1,...stats.week.map(exact));
      columns.replaceChildren();
      function choose(i){
        const row=stats.week[i];
        detail.textContent=dateName(row)+'  ·  '+duration(exact(row))+'  ·  '+count(row.sessions);
        if (row.partialSec) detail.append(element('span','dy-credit',partLabel(row)));
        for(let j=0;j<7;j++)columns.children[j].setAttribute('aria-pressed',String(j===i));
      }
      stats.week.forEach((row,i)=>{
        const date=new Date(row.date+'T12:00:00');
        const b=button('','dy-col',()=>choose(i));
        b.setAttribute('aria-label',dateName(row)+', '+duration(exact(row))+', '+count(row.sessions));
        const track=element('span','dy-rail'), value=element('span','dy-value');
        value.style.height=exact(row)?Math.max(3,100*exact(row)/maximum)+'%':'0%';
        track.append(value);
        b.append(element('span','dy-n',whole(row)),track,element('span','',weekdays[date.getDay()]));
        columns.append(b);
      });
      choose(6);
    }
    plot();
    chart.append(top,range,totals,columns,detail);
    grid.append(panel,chart);
    const hint=element('p','dy-info',t('Finish one focus timer each day to keep your streak. Progress is kept on this device for the last 366 active days.',
      'Roz ek focus timer poora karein taake silsila chalta rahe. Is device par sirf pichhle 366 din ka record rehta hai jin mein aap ne focus kiya.'));
    root.replaceChildren(head,grid,hint);
    if(editing!==null)field.focus({preventScroll:true});
  }
  const api=Object.freeze({record,partial,setGoal,summary,render});
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else globalThis.EdwinDaily=api;
})();
