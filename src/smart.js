/* Local planner. Suggestions are drafts, never scheduled without review. */
(function(){
 'use strict';
 function rank(tasks,day,limit,gap){
  if(!Number.isInteger(limit)||limit<1||limit>1440||!Number.isInteger(gap)||gap<0||gap>60)return [];
  const score=t=> (t.due&&t.due<day?6:t.due===day?3:0)+({high:2,low:0}[t.priority]??1);
  const items=tasks.filter(t=>t.kind==='task').sort((a,b)=>score(b)-score(a)||
    (a.due||'9999-12-31').localeCompare(b.due||'9999-12-31'));
  const picked=[];
  for(const item of items){
   const cost=item.minutes+(picked.length?gap:0);
   if(cost>limit)continue;
   picked.push({title:item.title,minutes:item.minutes});
   limit-=cost;
   if(picked.length===12)break;
  }
  return picked;
 }
 function parse(raw){
  const clean=raw.trim().replace(/^(?:hey\s+)?edwin[, ]*/i,'');
  const spec=clean.match(/\b(\d{1,4})\s*(minutes?|mins?|hours?|hrs?|ghant[ae]y?)\b/i);
  let total=spec?Number(spec[1])*(/^(h|g)/i.test(spec[2])?60:1):null;
  let after=spec?clean.slice(spec.index+spec[0].length):clean;
  if(spec&&/^(h|g)/i.test(spec[2])){
   const more=after.match(/^\s*(?:(?:and|aur)\s+)?(\d{1,2})\s*(minutes?|mins?)\b/i);
   if(more){total+=Number(more[1]);after=after.slice(more[0].length);}
  }
  if(spec&&!after.replace(/[\s.!?,]/g,'')){
   const before=clean.slice(0,spec.index).trim().replace(/\s+(?:for|in|ke liye)$/i,'');
   if(before&&!/^(?:i have|i've got|mere paas|meray paas|available|plan)$/i.test(before))after=before;
  }
  const names=after.replace(/^\s*(?:(?:hain|hen|hai|available|free|to|for|please|ka|ke|liye|ki|plan|mujhe|mujhay|i need to|i want to|i have to)\b[\s:,.!–-]*)+/i,'')
   .replace(/^[\s:,.!–-]+/,'').split(/[,;\n]+|\s+(?:and|then|aur|phir|or|&)\s+/i)
   .map(s=>s.trim().replace(/\s+bhi$/i,'').replace(/[.!]+$/,'')).filter(Boolean);
  return {total,names};
 }
 function valid(data){
  return data&&Number.isSafeInteger(data.total)&&data.total>=1&&data.total<=1440&&
   Array.isArray(data.names)&&data.names.length>0&&data.names.length<=12&&
   data.names.every(x=>typeof x==='string'&&x.trim()&&x.length<=140&&!/[\r\n]/.test(x))&&
   data.names.join('\n').length<=1800;
 }
 function timed(start,gap,picks){
  if(!picks.length||!/^([01]\d|2[0-3]):[0-5]\d$/.test(start))throw Error('schedule');
  let cursor=Number(start.slice(0,2))*60+Number(start.slice(3)),result=[];
  function append(name,minutes,rest){
   result.push({name,from:cursor,to:cursor+minutes,minutes,rest});
   cursor+=minutes;
  }
  picks.forEach((p,i)=>{
   if(i&&gap)append('Break',gap,true);
   append(p.title,p.minutes,false);
  });
  return result;
 }
 async function ai(input,base){
  const model=globalThis.LanguageModel;
  if(!model||!model.availability)throw Error('unsupported');
  const opts={expectedInputs:[{type:'text',languages:['en']}],expectedOutputs:[{type:'text',languages:['en']}]};
  if(await model.availability(opts)!=='available')throw Error('unsupported');
  const signal=AbortSignal.timeout(35000);
  const session=await model.create({...opts,signal,initialPrompts:[{role:'system',content:
   'Turn an English note into a practical schedule. Only return JSON with total (whole minutes available, use the provided default when absent) and names (1 to 12 short single-line action titles in useful order). Respect stated tasks and constraints. Never return HTML or links. No other keys.'}]});
  try {
   const schema={type:'object',properties:{total:{type:'integer'},names:{type:'array',items:{type:'string'}}},required:['total','names']};
   const output=await session.prompt('Default minutes '+base+'. My note: '+input,{responseConstraint:schema,signal});
   const result=JSON.parse(output);
   if(!valid(result))throw Error('invalid');
   return result;
  }finally{session.destroy?.();}
 }
 function mount({getState,commitPlan,localDate}){
  const $=id=>document.getElementById(id);
  const t=(a,b)=>getState().lang==='ur'?b:a;
  const box=$('smart'),entry=$('smart-input'),message=$('smart-status'),suggest=$('smart-go'),localAI=$('smart-ai');
  const invalid=()=>t('Check your time, breaks and list of up to 12 short tasks.','Waqt, waqfay aur 12 tak chhotay kaam check karein.');
  function translate(){
   $('smart-title').textContent=t('Smart planning','Waqt ki planning');
   $('smart-label').textContent=t('What do you have time for?','Kitna waqt hai aur kya karna hai?');
   entry.placeholder=t('90 minutes: PPL revision, writing, lunch','90 minute: PPL ki tayari, likhai aur lunch');
   $('smart-help').textContent=t('Include minutes and separate tasks with commas. Leave blank to fit your queue by due date, priority and duration. Uses the start and breaks below.','Minute aur kaam comma se alag likhein. Khaali chhorein to tareekh, ahmiyat aur waqt se kaam chune jayenge. Shuru ka waqt aur waqfa neeche se aayega.');
   suggest.textContent=t('Preview plan','Plan dekhein');
   $('smart-now').textContent=t('Start now','Ab se shuru');
   localAI.textContent=t('Use on-device AI','Device ki AI');
   $('smart-ai-info').textContent=localAI.hidden?t('On-device AI isn’t available here. Local planning still works.','Yahan device ki AI nahi. Aam planning chalti hai.'):t('AI uses the English note on this device when the model is installed.','Agar model install hai to AI English note ko isi device par parhti hai.');
   message.textContent='';
  }
  function preview(data,picks){
   if(!valid(data)||!$('day').checkValidity()||!$('from').checkValidity()||!$('gap').checkValidity())throw Error();
   const gap=Number($('gap').value);
   const blocks=picks?timed($('from').value,gap,picks):globalThis.EdwinPlan.createPlan($('from').value,data.total,gap,data.names);
   if($('list').value.trim()&&$('list').value.trim()!==data.names.join('\n')&&!confirm(t('Replace the current planner draft? Saved tasks are unchanged.','Maujooda plan badlein? Mehfooz kaam waise rahenge.')))return;
   const length=blocks.at(-1).to-blocks[0].from;
   $('list').value=data.names.join('\n');
   $('total').value=String(data.total);
   commitPlan(blocks);
   message.textContent=(picks?t('Queue preview. Original task lengths retained. Adding makes copies.','Fehrist ki jhalak. Asal waqt rakha hai. Jorne par naqal banegi.'):t('Draft only. Review it before adding tasks or alerts.','Pehle plan dekh lein, phir kaam ya alert jorein.'))+
     (data.total>length?' '+(data.total-length)+t(' min free.',' minute khaali.'):'');
   $('output').scrollIntoView({block:'center'});
  }
  function run(){
   const raw=entry.value.trim(),base=Number($('total').value);
   const data=parse(raw);
   data.total??=base;
   if(!data.names.length) {
    const picks=rank(getState().tasks,$('day').value,data.total,Number($('gap').value));
    if(!picks.length)return message.textContent=t('No queued task fits. Enter tasks above or allow more time.','Koi kaam is waqt mein nahi aa raha. Kaam likhein ya waqt barhayein.');
    data.names=picks.map(p=>p.title.replace(/[\r\n]/g,' '));
    preview(data,picks);
   }else preview(data);
  }
  let revision=0;
  for(const item of [entry,$('build')]) item.addEventListener('input',()=>{revision++;message.textContent='';});
  suggest.onclick=()=>{try{run()}catch{message.textContent=invalid();}};
  $('smart-now').onclick=()=>{
   const date=new Date(Math.ceil(Date.now()/60000)*60000);
   $('day').value=localDate(date);$('from').value=date.toTimeString().slice(0,5);
   $('from').dispatchEvent(new Event('input',{bubbles:true}));
   if(entry.value.trim()||!$('list').value.trim())suggest.click();
   else $('build').requestSubmit();
  };
  localAI.hidden=!globalThis.LanguageModel?.availability;
  localAI.onclick=async()=>{
   const prompt=entry.value.trim();
   if(!prompt){entry.focus();return;}
   const rev=++revision;
   localAI.disabled=true;
   message.textContent=t('Preparing your draft…','Plan ban raha hai…');
   try{
    const proposal=await ai(prompt,Number($('total').value));
    if(revision===rev&&box.isConnected&&!$('planning').hidden)preview(proposal);
   }catch{
    if(revision===rev)message.textContent=t('AI could not build a draft here. Use Preview plan for a local schedule.','AI se plan nahi bana. Plan dekhein ka button istemaal karein.');
   }finally{localAI.disabled=false;}
  };
  return {translate,clear(){revision++;entry.value='';message.textContent='';}};
 }
 const api={rank,parse,timed,valid,ai,mount};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else globalThis.EdwinSmart=api;
})();
