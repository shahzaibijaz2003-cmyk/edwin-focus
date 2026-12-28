'use strict';
// Hosted edition only. One user-initiated, authenticated, encrypted snapshot.
// No keys, codes or decrypted copies are added to browser storage.
function deviceSync(){
 const bytes=new TextEncoder();
 async function derive(phrase,salt){
  if(typeof phrase!=='string'||phrase.trim().length<12||phrase.length>256)throw Error('phrase');
  const material=await crypto.subtle.importKey('raw',bytes.encode(phrase.normalize('NFC')),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,hash:'SHA-256',iterations:600000},material,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 const params=iv=>({name:'AES-GCM',iv,additionalData:bytes.encode('EDWIN Focus workspace v1')});
 async function seal(value,phrase){
  const plain=bytes.encode(JSON.stringify(value));
  if(plain.length>1124900)throw Error('large');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await derive(phrase,salt);
  const c=await crypto.subtle.encrypt(params(iv),key,plain);
  const out=new Uint8Array(29+c.byteLength);
  out[0]=1;out.set(salt,1);out.set(iv,17);out.set(new Uint8Array(c),29);
  let str='';
  for(let i=0;i<out.length;i+=16384)str+=String.fromCharCode(...out.subarray(i,i+16384));
  return btoa(str);
 }
 async function unseal(payload,phrase){
  if(typeof payload!=='string'||payload.length>1500000||payload.length<64)throw Error('bad');
  const data=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
  if(data[0]!==1||data.length<46)throw Error('bad');
  const key=await derive(phrase,data.slice(1,17));
  let clear;
  try{clear=await crypto.subtle.decrypt(params(data.slice(17,29)),key,data.slice(29));}
  catch{throw Error('unlock');}
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(clear));}
  catch{throw Error('bad');}
 }
 function mount({origin,getState,replace,canWrite}){
  const $=id=>document.getElementById(id);
  const vault=$('vault');
  const t=(a,b)=>getState().lang==='ur'?b:a;
  const node=(type,cls='')=>{const el=document.createElement(type);el.className=cls;return el;};
  const box=node('details');box.id='device-sync';
  const heading=node('summary'),explain=node('p','hint'),access=node('a','mini'),notice=node('p','hint');
  access.href=origin+'/connect';access.target='_blank';access.rel='noreferrer noopener';
  access.style.cssText='display:block;margin:10px 0;color:var(--leaf);font-size:15px';
  const field=(id,max)=>{
   const label=node('label'),span=node('span'),input=node('input');
   label.style.cssText='display:block;margin:12px 0;font-size:14px';
   input.type='password';input.id=id;input.maxLength=max;input.autocomplete='off';input.spellcheck=false;input.autocapitalize='none';
   input.style.fontSize='16px';label.append(span,input);return{label,span,input};
  };
  const id=field('sync-code',32),pass=field('sync-pass',256),repeat=field('sync-repeat',256);
  const group=node('div','actions'),status=node('p','hint'),empty=node('p','hint');
  status.setAttribute('role','status');status.tabIndex=-1;
  status.style.fontWeight='600';
  group.style.cssText='gap:6px;margin-top:12px';
  const make=(key,cls)=>{const b=node('button',cls);b.type='button';b.id='sync-'+key;group.append(b);return b;};
  const check=make('check','outline'),push=make('send','dark'),pull=make('receive','outline'),remove=make('delete','risk'),end=make('end','mini');
  box.append(heading,explain,access,id.label,notice,pass.label,repeat.label,empty,group,status);
  $('restore').after(box);
  let version,copy,gen=0,busy=false,running;
  const errors={
   code:['Enter the 32-character connection code.','32 haroof ka connection code likhein.'],
   phrase:['Use a separate passphrase with at least 12 characters.','Alag passphrase kam az kam 12 haroof ka rakhein.'],
   different:['The passphrases differ.','Dono passphrase alag hain.'],
   expired:['This code expired or is invalid. Get a fresh one.','Code ghalat hai ya waqt guzar gaya. Naya code lein.'],
   stale:['The cloud copy changed. Check again before continuing.','Cloud copy badal gayi hai. Dobara check karein.'],
   local:['Local saving is blocked or another tab changed your data. Back up first.','Yahan data save nahi ho raha ya doosra tab khula hai. Pehle backup lein.'],
   large:['This copy exceeds the sync limit. Use a JSON backup instead.','Copy bari hai. JSON backup lein.'],
   unlock:['Unable to unlock. Check the passphrase or use a local backup.','Copy nahi khuli. Passphrase check karein ya apna backup lein.'],
   bad:['This copy is invalid or from a newer release.','Yeh copy sahi nahi ya nayi release ki hai.'],
   offline:['Could not verify the operation. Check your connection and check the cloud copy again.','Tasdeeq nahi hui. Internet aur cloud copy dobara check karein.']
  };
  const speak=value=>{status.textContent=value;};
  function show(){
   const checked=version!==undefined;
   push.hidden=end.hidden=pass.label.hidden=!checked;
   pull.hidden=remove.hidden=!copy;
   repeat.label.hidden=!checked||!!copy;
   empty.textContent=copy?t('Saved','Save hui')+' · '+new Date(copy.updated).toLocaleString():
      checked?t('No copy yet. Choose a new sync passphrase.','Abhi copy nahi hai. Naya sync passphrase rakhein.'):'';
   for(const el of [check,push,pull,remove,end,pass.input,repeat.input,id.input])el.disabled=busy;
  }
  function forget(keepId=false){
   gen++;running?.abort();busy=false;
   if(!keepId)id.input.value='';
   pass.input.value=repeat.input.value='';version=undefined;copy=null;
   speak('');show();
  }
  vault.addEventListener('close',()=>{forget();box.open=false;});
  box.addEventListener('toggle',()=>{if(!box.open)forget();});
  id.input.oninput=()=>forget(true);
  async function send(action,info={}){
   const code=id.input.value.trim();
   if(!/^[a-zA-Z0-9_-]{32}$/.test(code))throw Error('code');
   const ctrl=running=new AbortController(),timer=setTimeout(()=>ctrl.abort(),16000);
   try{
    const response=await fetch(origin+'/v1/sync',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
     referrerPolicy:'no-referrer',signal:ctrl.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({code,action,...info})});
    if(!response.ok)throw Error(({401:'expired',409:'stale',413:'large'})[response.status]||'offline');
    const data=await response.json();
    if(data?.ok!==true)throw Error('offline');
    return data;
   }finally{clearTimeout(timer);}
  }
  function act(button,op){
   button.onclick=async()=>{
    if(busy)return;
    const run=++gen,live=()=>run===gen&&vault.open&&box.open;
    busy=true;show();speak(t('Working…','Kaam ho raha hai…'));
    try{await op(live);}
    catch(err){
     if(!live())return;
     if(['stale','expired','offline'].includes(err.message)){version=undefined;copy=null;}
     speak(t(...(Object.hasOwn(errors,err.message)?errors[err.message]:errors.offline)));
    }finally{if(live()){busy=false;show();if(status.textContent)status.scrollIntoView({block:'nearest'});}}
   };
  }
  act(check,async live=>{
   const data=await send('read');if(!live())return;
   copy=data.copy;version=copy?.version??null;
   speak(t('Connected. Check the copy before replacing anything.','Rabita ho gaya. Tabdeeli se pehle copy dekh lein.'));
  });
  async function unlock(){
   const raw=await unseal(copy.payload,pass.input.value);
   try{return globalThis.EdwinCore.validate(raw);}catch{throw Error('bad');}
  }
  const summary=state=>state.tasks.length+t(' tasks',' kaam')+' · '+state.done.length+t(' done',' mukammal')+' · '+state.ideas.length+t(' ideas',' khayalat');
  act(push,async live=>{
   if(!canWrite())throw Error('local');
   if(!copy&&pass.input.value!==repeat.input.value)throw Error('different');
   const old=copy?await unlock():null;
   if(!live())return;
   const source=globalThis.EdwinCore.validate(getState());
   const payload=await seal(source,pass.input.value);
   if(!live())return;
   const ask=old?t('Overwrite the encrypted account copy?','Account ki encrypted copy badal dein?')+'\nCloud · '+summary(old):t('Save one encrypted copy to your account?','Encrypted copy apne account mein save karein?');
   if(!confirm(ask+'\n'+t('This device','Yeh device')+' · '+summary(source))){speak('');return;}
   const data=await send('save',{version,payload});
   if(!live())return;
   version=data.version;copy={version,payload,updated:data.updated};repeat.input.value='';
   speak(t('Saved. Get a code on the other device, check the copy and choose Load here.','Save ho gaya. Doosre device par code lein, copy check kar ke Load karein.'));
  });
  act(pull,async live=>{
   const next=await unlock();
   if(!live())return;
   if(!canWrite())throw Error('local');
   const ask=t('Replace local tasks, checklists, notes, ideas, habits, daily reviews, progress and timer with the cloud copy? This discards the planner draft. Back up first. Alerts stay on each device.','Maujooda kaam, fehristein, notes, khayalat, aadatein, rozana jaizay, taraqqi aur timer cloud copy se badal dein? Kachcha plan mit jayega. Pehle backup lein. Alerts isi device par rahenge.');
   if(!confirm(ask+'\nCloud · '+summary(next)+'\n'+t('Here','Yahan')+' · '+summary(getState()))){speak('');return;}
   next.timer=globalThis.EdwinCore.settle(next.timer,Date.now());
   replace(next);
  });
  act(remove,async live=>{
   if(!confirm(t('Permanently delete the encrypted account copy? Local workspaces will stay.','Account ki copy hamesha ke liye hata dein? Local data mehfooz rahega.'))){speak('');return;}
   await send('delete',{version});
   if(!live())return;
   copy=null;version=null;pass.input.value=repeat.input.value='';speak(t('Account copy deleted.','Account ki copy mit gayi.'));
  });
  act(end,async live=>{await send('disconnect');if(live()){forget();speak(t('Code revoked.','Code band ho gaya.'));}});
  function translate(){
   heading.textContent=t('Device sync · optional','Device sync · marzi se');
   explain.textContent=t('Use the same ChatGPT account on both devices. Get a private 15-minute code on each device. Paste it below and check your copy.','Dono devices par aik hi ChatGPT account se 15 minute ka niji code alag alag lein. Neeche paste kar ke copy dekhein.');
   access.href=origin+'/connect'+(getState().lang==='ur'?'?lang=ur':'');
   access.textContent=t('Sign in and get a code','Sign in kar ke code lein');
   id.span.textContent=t('Connection code','Connection code');
   notice.textContent=t('Manual sync keeps one encrypted workspace until you replace or delete it. Includes tasks, checklists, notes, ideas, habits, daily reviews, progress and timer. Excludes drafts and device alerts. Save your separate passphrase safely. EDWIN cannot recover it.','Khud save karne par aik encrypted copy rahegi jab tak aap usay badlein ya mita dein. Kaam, fehristein, notes, khayalat, aadatein, rozana jaizay, taraqqi aur timer shamil hain. Alerts aur kachcha plan alag hain. Passphrase mehfooz rakhein, EDWIN usay wapas nahi la sakta.');
   pass.span.textContent=t('Sync passphrase · 12+ characters','Sync passphrase · kam az kam 12 haroof');
   repeat.span.textContent=t('Repeat passphrase','Passphrase dobara likhein');
   check.textContent=t('Check copy','Copy dekhein');push.textContent=t('Save to account','Account mein save karein');pull.textContent=t('Load here','Yahan load karein');
   remove.textContent=t('Delete cloud copy','Cloud copy mitayein');end.textContent=t('Disconnect','Rabita khatam karein');
   show();
  }
  return {translate};
 }
 return {seal,unseal,mount};
}
module.exports={deviceSync};
