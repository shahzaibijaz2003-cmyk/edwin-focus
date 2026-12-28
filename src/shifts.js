/* Local availability. All saved boundaries are instants, with real minutes for travel.
   Calendar import only keeps the occupied interval. No calendar credentials or URLs. */
(function(){
  'use strict';
  const MINUTE=60000, DAY=1440*MINUTE, LIMIT=300, MAX_FILE=1048576;
  const minDate=Date.UTC(1900,0,1), maxDate=Date.UTC(2201,0,1);
  function check(condition,reason='invalid'){if(!condition)throw new RangeError(reason);}
  function own(object,key){
    const desc=Object.getOwnPropertyDescriptor(object,key);
    check(desc?.enumerable&&Object.hasOwn(desc,'value'));
    return desc.value;
  }
  function validate(raw){
    check(Array.isArray(raw)&&raw.length<=LIMIT&&Object.getPrototypeOf(raw)===Array.prototype&&
      Reflect.ownKeys(raw).length===raw.length+1);
    const rows=[];
    for(let i=0;i<raw.length;i++){
      const row=own(raw,i);
      check(row&&typeof row==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(row))&&
        Reflect.ownKeys(row).length===5);
      const [kind,title,start,end,travel]=['kind','title','start','end','travel'].map(key=>own(row,key));
      check(kind==='shift'||kind==='calendar');
      check(typeof title==='string'&&title.length<=80&&!/[\x00-\x1f\x7f]/.test(title));
      check(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=minDate&&end<maxDate&&end>start);
      check(Number.isInteger(travel)&&travel>=0&&travel<=360);
      if(kind==='shift')check(title.trim()&&end-start<=26*60*MINUTE&&start%MINUTE===0&&end%MINUTE===0);
      else check(title===''&&travel===0&&start%1000===0&&end%1000===0);
      rows.push({kind,title,start,end,travel});
    }
    return rows;
  }
  const span=s=>({start:s.start-s.travel*MINUTE,end:s.end+s.travel*MINUTE,title:s.title||'Busy'});
  const byTime=(a,b)=>a.start-b.start||a.end-b.end;
  const key=s=>{const b=span(s);return b.start+'-'+b.end;};
  function busy(shifts,startMs,endMs){
    if(!(startMs<endMs))return [];
    return shifts.map(span).filter(b=>b.start<endMs&&b.end>startMs).sort(byTime);
  }

  // Construct each week on the local calendar, avoiding one-hour drift across DST.
  const pad=n=>String(n).padStart(2,'0');
  const clock=d=>pad(d.getHours())+':'+pad(d.getMinutes());
  const isoDay=ms=>new Date(ms).toISOString().slice(0,10);
  function makeShifts({title,date,from,to,travel,weeks=1}){
    check(typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date));
    const day=Date.parse(date+'T00:00:00Z');
    check(day>=minDate&&day<maxDate&&isoDay(day)===date);
    for(const time of [from,to])check(typeof time==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time));
    check(from!==to,'equal');
    check(Number.isInteger(weeks)&&weeks>=1&&weeks<=12);
    function at(offset,time){
      const iso=isoDay(day+offset*DAY)+'T'+time;
      return localTime(Date.parse(iso+':00Z'));
    }
    return validate(Array.from({length:weeks},(_,i)=>({
      kind:'shift',title:title.trim(),start:at(i*7,from),end:at(i*7+Number(to<from),to),travel
    })));
  }

  // Convert a calendar's wall clock into an instant. Reject ambiguous and skipped
  // wall times instead of silently shifting them. Explicit UTC is always exact.
  function localWall(ms){
    const d=new Date(ms);
    return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),d.getMinutes(),d.getSeconds());
  }
  function localTime(wall,read=localWall){
    const offsets=new Set([wall-DAY,wall,wall+DAY].map(t=>read(t)-t));
    const candidates=[...offsets].map(offset=>wall-offset).filter(t=>read(t)===wall);
    check(candidates.length===1,'timezone');
    return candidates[0];
  }
  function stamp(property,zones){
    const {value,params}=property;
    const match=/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?$/.exec(value);
    check(match);
    const [,year,month,day,hour='00',minute='00',second='00',utc]=match;
    const dateOnly=!match[4],tz=params.get('TZID');
    const iso=year+'-'+month+'-'+day+'T'+hour+':'+minute+':'+second;
    const wall=Date.parse(iso+'Z');
    check(wall>=minDate&&wall<maxDate&&new Date(wall).toISOString().slice(0,19)===iso);
    if(params.has('VALUE'))check(params.get('VALUE')===(dateOnly?'DATE':'DATE-TIME'));
    check(!params.has('TZID')||(!dateOnly&&!utc&&tz&&tz.length<100),'timezone');
    let read=localWall;
    if(tz){
      if(!zones.has(tz)){
        check(zones.size<48,'timezone');
        let format;
        try{
          format=new Intl.DateTimeFormat('en-GB',{timeZone:tz,year:'numeric',month:'2-digit',
            day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
        }catch{throw new RangeError('timezone');}
        zones.set(tz,ms=>{
          const p=Object.fromEntries(format.formatToParts(ms).map(x=>[x.type,x.value]));
          return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);
        });
      }
      read=zones.get(tz);
    }
    return {ms:utc?wall:localTime(wall,read),wall,dateOnly};
  }
  function readCalendar(raw){
    check(typeof raw==='string'&&raw.length<=MAX_FILE&&!raw.includes('\0'),'file');
    const lines=raw.replace(/^\uFEFF/,'').replace(/\r?\n[ \t]/g,'').trim().split(/\r?\n/);
    const stack=[],zones=new Map(),events=[],seen=new Set();
    const skipped={repeat:0,timezone:0,invalid:0,free:0,duplicate:0};
    let fields,amount=0;
    function finish(){
      if(fields.get('STATUS')?.value==='CANCELLED'||fields.get('TRANSP')?.value==='TRANSPARENT'){
        skipped.free++;return;
      }
      if(['RRULE','RDATE','EXRULE','EXDATE','RECURRENCE-ID'].some(k=>fields.has(k))){skipped.repeat++;return;}
      try{
        check(!fields.has('invalid')&&fields.has('DTSTART')&&!fields.has('DURATION'));
        const start=stamp(fields.get('DTSTART'),zones);
        let end;
        if(fields.has('DTEND')){
          const last=stamp(fields.get('DTEND'),zones);
          check(start.dateOnly===last.dateOnly);
          end=last.ms;
        }else{
          check(start.dateOnly);
          end=localTime(start.wall+DAY);
        }
        const [row]=validate([{kind:'calendar',title:'',start:start.ms,end,travel:0}]);
        const tag=key(row);
        if(seen.has(tag))skipped.duplicate++;
        else {seen.add(tag);events.push(row);}
      }catch(e){skipped[e.message==='timezone'?'timezone':'invalid']++;}
    }
    for(const line of lines){
      if(!line)continue;
      const colon=line.indexOf(':');
      check(colon>0,'file');
      const [name,...args]=line.slice(0,colon).split(';');
      const prop=name.toUpperCase(),value=line.slice(colon+1);
      const part=stack.at(-1);
      if(prop==='BEGIN'){
        check(stack.length<10&&(part?value!=='VCALENDAR':value==='VCALENDAR'),'file');
        if(value==='VEVENT'){
          check(part==='VCALENDAR'&&++amount<=2000,'file');
          fields=new Map();
        }
        stack.push(value);
      }else if(prop==='END'){
        check(stack.pop()===value,'file');
        if(value==='VEVENT')finish();
      }else if(part==='VCALENDAR'&&prop==='METHOD'){
        check(value.toUpperCase()!=='CANCEL','file');
      }else if(part==='VEVENT'&&['DTSTART','DTEND','STATUS','TRANSP','DURATION','RRULE','RDATE','EXRULE','EXDATE','RECURRENCE-ID'].includes(prop)){
        if(fields.has(prop))fields.set('invalid',true);
        const params=new Map();
        for(const item of args){
          const equals=item.indexOf('='),tag=item.slice(0,equals).toUpperCase();
          if(equals<1||params.has(tag))fields.set('invalid',true);
          params.set(tag,item.slice(equals+1).replace(/^"([^"]+)"$/,'$1'));
        }
        fields.set(prop,{params,value});
      }else check(part,'file');
    }
    check(!stack.length&&amount>0,'file');
    return {events:events.sort(byTime),skipped};
  }

  function toCalendar(shifts,now=Date.now()){
    const data=validate(shifts).filter(s=>s.kind==='shift').sort(byTime);
    check(data.length);
    const utc=ms=>new Date(ms).toISOString().slice(0,19).replace(/[-:]/g,'')+'Z';
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//EDWIN Focus//Availability//EN'];
    for(const row of data){
      const block=span(row);
      lines.push('BEGIN:VEVENT','UID:'+key(row)+'@shifts.edwin.local','DTSTAMP:'+utc(now),
        'DTSTART:'+utc(block.start),'DTEND:'+utc(block.end),
        'SUMMARY:'+row.title.replace(/[\\,;]/g,'\\$&').replace(/[\u0085\u2028\u2029]/g,' '),
        'DESCRIPTION:Travel included ('+row.travel+' min each way)','TRANSP:OPAQUE','END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    const utf8=new TextEncoder();
    return lines.map(line=>{
      let n=0,s='';
      for(const ch of line){
        const size=utf8.encode(ch).length;
        if(n+size>75){s+='\r\n ';n=1;}
        n+=size;s+=ch;
      }
      return s;
    }).join('\r\n')+'\r\n';
  }

  function mount({getState,save,changed,localDate}){
    const host=document.getElementById('shiftPlanner');
    const t=(en,ur)=>getState().lang==='ur'?ur:en;
    function node(tag,cls='',line=''){
      const el=document.createElement(tag);
      if(cls)el.className=cls;
      if(line)el.textContent=line;
      return el;
    }
    function button(label,cls,action){
      const el=node('button',cls,label);
      el.type='button';el.onclick=action;return el;
    }
    const rows=()=>getState().agenda?.shifts||[];
    const panel=node('details','sh-panel'),heading=node('summary'),status=node('p','sh-status');
    panel.id='shift-details';status.setAttribute('role','status');
    const content=node('div','sh-content');
    panel.append(heading,content,status);host.replaceChildren(panel);
    let shown,source,language,generation=0;
    const dayLabel=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'});
    const when=ms=>dayLabel.format(ms)+' · '+clock(new Date(ms));
    const range=(start,end)=>when(start)+' – '+(localDate(new Date(start))===localDate(new Date(end))?
      clock(new Date(end)):when(end));
    function setStatus(s,error=false){
      status.classList.toggle('error',error);
      status.textContent=s;
    }
    function update(next,notice){
      getState().agenda.shifts=validate(next);
      save();render();changed();setStatus(notice);
    }
    function edit(entry){
      const form=node('form','sh-form');
      const grid=node('div','sh-grid');
      function field(id,title,type,value,limits={}){
        const label=node('label'),input=node('input');
        input.type=type;input.id='shift-'+id;input.required=true;
        Object.assign(input,limits);
        input.value=value;
        label.append(node('span','',title),input);grid.append(label);
        return input;
      }
      const title=field('title',t('Shift name','Shift ka naam'),'text',entry?.title??t('Work','Kaam'),{maxLength:80,dir:'auto'});
      const date=field('date',t('First date','Tareekh'),'date',entry?localDate(new Date(entry.start)):localDate(),
        {min:'1900-01-01',max:'2200-12-30'});
      const from=field('start',t('Starts','Shuru'),'time',entry?clock(new Date(entry.start)):'09:00');
      const to=field('end',t('Ends','Khatam'),'time',entry?clock(new Date(entry.end)):'17:00');
      const travel=field('travel',t('Travel each way (min)','Har taraf ka safar (min)'),'number',entry?.travel??0,{min:0,max:360});
      const weeks=entry?null:field('weeks',t('Weeks including this one','Is haftay samait haftay'),'number',1,{min:1,max:12});
      const preview=node('p','sh-preview'),info=node('p','hint',entry?
        t('Only this shift will change.','Sirf yeh shift badlegi.'):
        t('Choose 1 for a single shift or 2–12 for weekly shifts. An earlier end time means the following day.',
        'Ek shift ke liye 1, har haftay ke liye 2 se 12 likhein. Pehle ka waqt dene par shift aglay din khatam hogi.'));
      const actions=node('div','sh-actions');
      const apply=node('button','dark',entry?t('Save changes','Tabdeeli rakhein'):t('Save shifts','Shifts rakhein'));
      apply.id='shift-save';apply.type='submit';
      actions.append(apply,button(t('Cancel','Rehne dein'),'outline',()=>{form.remove();}));
      form.append(grid,info,preview,actions);
      function build(){
        if(!form.checkValidity())return null;
        return makeShifts({title:title.value,date:date.value,from:from.value,to:to.value,
          travel:Number(travel.value),weeks:weeks?Number(weeks.value):1});
      }
      function describe(){
        preview.textContent='';
        try{
          const shifts=build();
          if(!shifts)return;
          const first=span(shifts[0]);
          preview.textContent=t('Reserved with travel','Safar samait masroof')+' · '+range(first.start,first.end)+
            (shifts.length>1?' · '+shifts.length+t(' shifts through ',' shifts, aakhri ')+dayLabel.format(shifts.at(-1).start):'');
        }catch(e){
          preview.textContent=e.message==='timezone'?
            t('The clock changes then. Choose an unambiguous time.','Us waqt ghari badalti hai. Doosra waqt chunein.'):
            t('Check the name, date and times. Start and end must differ.','Naam, tareekh aur waqt dekhein. Shuru aur khatam ka waqt alag rakhein.');
        }
      }
      form.oninput=describe;
      form.onsubmit=e=>{
        e.preventDefault();
        describe();
        let additions;
        try{additions=build();}catch{return;}
        if(!additions)return;
        const old=rows().filter(r=>r!==entry);
        if(old.length+additions.length>LIMIT)return setStatus(t('Remove some entries first. Limit is 300.','Kuch entries hata dein. Hadd 300 hai.'),true);
        const keys=new Set(old.map(key));
        if(additions.some(r=>keys.has(key(r))))return setStatus(t('This time is already saved. Check the dates.','Yeh waqt pehle hi save hai. Tareekhein dekhein.'),true);
        if(additions.some(r=>busy(old,span(r).start,span(r).end).length)&&
          !confirm(t('Another busy time overlaps. Save anyway?','Yeh kisi aur masroof waqt se milti hai. Phir bhi rakhein?')))return;
        update([...old,...additions],t('Busy time updated. Preview a new plan to use it.','Waqt save hua. Naya plan dekh lein.'));
      };
      describe();return form;
    }

    function previewFile(result,slot){
      const {events,skipped}=result;
      const keys=new Set(rows().map(key)),now=Date.now();
      let past=0;
      const picks=[];
      const list=node('div','sh-picks');
      for(const row of events){
        if(row.end<=now){past++;continue;}
        if(keys.has(key(row))){skipped.duplicate++;continue;}
        const item=node('label'),input=node('input');
        input.type='checkbox';input.checked=false;
        item.append(input,range(row.start,row.end));list.append(item);picks.push({row,input});
      }
      const counts=[
        [skipped.repeat,t('repeating series or exceptions','dohraye gaye events')],
        [skipped.timezone,t('unresolved time zones or clock changes','ghair wazeh time zones ya ghari ki tabdeeli')],
        [skipped.invalid,t('invalid dates or unsupported format','ghalat tareekh ya format')],
        [skipped.free,t('free or cancelled','khaali ya mansookh')],
        [skipped.duplicate,t('already included','pehle se maujood')],
        [past,t('past','guzray huay')]
      ].filter(([n])=>n).map(([n,s])=>n+' '+s);
      slot.append(node('strong','',t('Local busy times','Masroof waqt')+' · '+picks.length));
      if(counts.length)slot.append(node('p','hint',t('Skipped ','Chhore gaye ')+counts.join(' · ')));
      const bar=node('div','sh-actions');
      const dismiss=button(t('Close','Band karein'),'outline',()=>slot.replaceChildren());
      if(picks.length){
        const remaining=LIMIT-rows().length;
        const selected=()=>picks.filter(x=>x.input.checked);
        const apply=button('','dark',()=>{
          const items=selected();
          if(!items.length||items.length>remaining)return;
          update([...rows(),...items.map(x=>x.row)],t('Busy times added.','Masroof waqt shamil hua.'));
        });
        function recount(){
          const n=selected().length;
          apply.textContent=t('Add selected','Shamil karein')+' ('+n+')';
          apply.disabled=!n||n>remaining;
        }
        list.onchange=recount;
        const toggle=button(t('Select all','Sab chunein'),'mini',()=>{
          const all=selected().length!==picks.length;
          for(const {input} of picks)input.checked=all;
          recount();
        });
        slot.append(node('p','hint',t('Only selected times are saved. Free spaces left','Sirf chuna hua waqt save hoga. Baqi jagah')+' · '+remaining),toggle,list);
        bar.append(apply);recount();
      }
      bar.append(dismiss);slot.append(bar);
    }

    function render(){
      const state=getState(),items=state.agenda?.shifts;
      if(state===shown&&items===source&&language===state.lang)return;
      shown=state;source=items;language=state.lang;
      generation++;setStatus('');
      const sorted=[...rows()].sort((a,b)=>byTime(span(a),span(b)));
      heading.textContent=t('Shift planner & calendar','Shifts aur calendar')+(sorted.length?'  ·  '+sorted.length:'');
      const info=node('p','hint',t('Reserve shifts, travel and appointments for Replan my day. All times use this device’s clock.',
        'Shifts, safar aur mulaqat ka waqt rakhein. Naya plan banate hue yeh waqt khaali nahi samjha jayega. Waqt is device ke mutabiq hai.'));
      const actions=node('div','sh-actions'),stage=node('div','sh-stage');
      const file=node('input');file.type='file';file.hidden=true;file.accept='.ics,text/calendar';file.id='shift-file';
      function showEditor(entry){
        generation++;setStatus('');
        stage.replaceChildren(edit(entry));stage.querySelector('input').focus();
      }
      const add=button(t('+ Add shift','+ Shift jorein'),'dark',()=>showEditor(null));
      add.id='shift-add';
      const pick=button(t('Import busy times (.ics)','Masroof waqt lein (.ics)'),'outline',()=>file.click());
      file.onchange=async()=>{
        const f=file.files[0];file.value='';if(!f)return;
        const revision=++generation;
        setStatus('');stage.replaceChildren();
        try{
          check(f.size<=MAX_FILE);
          const data=await f.text();
          if(revision!==generation)return;
          previewFile(readCalendar(data),stage);
        }catch{
          if(revision===generation)setStatus(t('Choose a valid .ics file up to 1 MB with 1–2,000 events.',
            'Durust .ics file chunein. Hadd 1 MB aur 1 se 2,000 events hai.'),true);
        }
      };
      actions.append(add,pick,file);
      const hasShifts=sorted.some(r=>r.kind==='shift');
      if(hasShifts)actions.append(button(t('Export shifts (.ics)','Shifts lein (.ics)'),'outline',()=>{
        const a=node('a');
        const url=URL.createObjectURL(new Blob([toCalendar(sorted)],{type:'text/calendar;charset=utf-8'}));
        a.download='EDWIN-shifts.ics';a.href=url;host.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
      }));
      const privacy=node('p','hint sh-privacy',t('Import reads one file on this device. Event names stay out. Recurring calendar events are skipped. No automatic sync.',
        'Import isi device par hota hai. Event ka naam aur dohraye gaye events shamil nahi hote. Khud se sync nahi hota.')+
        (hasShifts?t(' Exports include shift names and travel. Import them only once.',' Export mein shift ka naam aur safar bhi hai. Sirf ek dafa import karein.'):''));
      content.replaceChildren(info,actions,privacy,stage);
      if(!sorted.length)return;
      const list=node('div','sh-list');
      const history=node('details','sh-history'),past=node('div','sh-list');
      const now=Date.now();
      for(const row of sorted){
        const interval=span(row),old=interval.end<=now;
        const item=node('div','sh-item'),copy=node('div');
        const title=node('strong','',row.title||t('Calendar · Busy','Calendar · Masroof'));title.dir='auto';
        const label=range(row.start,row.end);
        copy.append(title,node('span','',label));
        if(row.travel)copy.append(node('span','sh-travel',t('With travel','Safar samait')+' · '+range(interval.start,interval.end)));
        const tools=node('div','sh-tools');
        if(row.kind==='shift'){
          const change=button(t('Edit','Badlein'),'mini',()=>showEditor(row));
          change.setAttribute('aria-label',change.textContent+' '+title.textContent+' '+label);
          tools.append(change);
        }
        const remove=button(t('Remove','Hataein'),'risk',()=>{
          if(confirm(t('Remove from EDWIN only?','Sirf EDWIN se hataein?')+'\n'+label))
            update(rows().filter(r=>r!==row),t('Removed from EDWIN.','EDWIN se hata diya.'));
        });
        remove.setAttribute('aria-label',remove.textContent+' '+title.textContent+' '+label);
        tools.append(remove);item.append(copy,tools);(old?past:list).append(item);
      }
      if(list.childElementCount)content.append(list);
      if(past.childElementCount){
        history.append(node('summary','',t('Past entries','Guzray huay waqt')+' ('+past.childElementCount+')'),past);
        history.append(button(t('Remove past entries','Guzri entries hataein'),'risk',()=>{
          if(confirm(t('Remove all past entries from EDWIN?','EDWIN se tamam guzri entries hataein?')))
            update(rows().filter(r=>span(r).end>now),t('Removed past entries.','Guzri entries hata dein.'));
        }));
        content.append(history);
      }
    }
    return {render};
  }
  const api={validate,busy,makeShifts,readCalendar,toCalendar,mount};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else globalThis.EdwinShifts=api;
})();
