'use strict';
// Hosted build only. No account access. No external link or request until
// the user explicitly opens that one calendar draft.
function calendar(){
  const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone;
  function link(row,day){
    if(typeof day!=='string'||!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(day)||
       !Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||
       typeof row?.name!=='string'||!row.name.trim()||row.name.length>140||
       !Number.isInteger(row.from)||!Number.isInteger(row.to)||
       row.from<0||row.to<=row.from||row.to>=2880)throw new RangeError('Invalid event');
    // Match the Planner's wall time even when the local offset changes.
    function at(minute){
      const iso=new Date(Date.parse(day)+minute*60000).toISOString();
      if(iso.startsWith('+'))throw new RangeError('Invalid day');
      const local=new Date(iso.slice(0,19));
      if(!Number.isFinite(local.getTime())||local.getHours()!==Math.floor(minute/60)%24||
         local.getMinutes()!==minute%60||local.getDate()!==Number(iso.slice(8,10)))
        throw new RangeError('Invalid local time');
      return local;
    }
    const start=at(row.from),end=at(row.to);
    if(end-start!==(row.to-row.from)*60000)throw new RangeError('Clock change');
    const stamp=d=>d.toISOString().slice(0,19).replace(/[-:]/g,'')+'Z';
    const tz=zone();
    const params=new URLSearchParams({action:'TEMPLATE',dates:stamp(start)+'/'+stamp(end),
      text:row.name,stz:tz,etz:tz});
    return 'https://calendar.google.com/calendar/r/eventedit?'+params;
  }
  function render(rows,day,lang){
    const mount=document.getElementById('usePlan');
    document.getElementById('google-event')?.remove();
    if(!mount||!rows?.length)return;
    const t=(en,ur)=>lang==='ur'?ur:en;
    function node(tag,text='',cls=''){
      const el=document.createElement(tag);
      el.textContent=text;el.className=cls;
      return el;
    }
    const box=node('details');
    box.id='google-event';
    const label=node('label');
    label.style.margin='12px 0';
    label.style.display='block';
    const choice=node('select');
    choice.style.fontSize='16px';
    const events=rows.map((row,i)=>{
      const name=row.rest?t('Break','Waqfa'):row.name;
      choice.append(new Option(globalThis.EdwinPlan.clockLabel(row.from)+' · '+name,String(i)));
      return {from:row.from,to:row.to,name};
    });
    label.append(node('span',t('Choose one event','Ek waqia chunein')+' · '+zone()),choice);
    const explain=node('p',t('Opening a draft sends the selected title, date, times and time zone to Google. Check the details and save there. Later changes won’t sync.',
      'Draft kholne par sirf chuna hua naam, tareekh, waqt aur time zone Google ko jayenge. Wahan jaanch kar save karein. Baad ki tabdeeliyan khud sync nahi hongi.'),'hint');
    const open=node('button',t('Open in Google Calendar ↗','Google Calendar mein kholein ↗'),'outline wide');
    open.type='button';
    const error=node('p','','error');error.setAttribute('role','alert');
    choice.onchange=()=>{error.textContent='';};
    open.onclick=()=>{
      let url;
      try{url=link(events[choice.selectedIndex],day);}
      catch{
        error.textContent=t('Check the date and time. Avoid times when the clocks change.',
          'Tareekh aur waqt dekhein. Ghari badalne ka waqt na chunein.');
        return;
      }
      window.open(url,'_blank','noopener,noreferrer');
    };
    box.append(node('summary','Google Calendar'),label,explain,open,error);
    mount.append(box);
  }
  return Object.freeze({link,render});
}
module.exports={calendar};
