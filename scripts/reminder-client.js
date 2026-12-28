'use strict';
// Web build only. A push is a wake-up, never a message containing a task.
// Cancellation has an independent random capability. No analytics ID is used.
function reminderClient(endpoint) {
  const api=(endpoint==='self'?location.origin:endpoint)+'/v1/reminders';
  const identity='edwin-reminders-device-v1';
  const fail=reason=>{throw new Error(reason);};
  let registration, key;
  async function send(body) {
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),11000);
    try {
      const options={credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:controller.signal};
      if(body)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const res=await fetch(api,options);
      if(!res.ok)fail(res.status===503?'inactive':res.status===400?'invalid':'offline');
      const data=await res.json();
      if(body&&data?.ok!==true)fail('offline');
      return data;
    } catch(e) {fail(['inactive','invalid'].includes(e.message)?e.message:'offline');}
    finally {clearTimeout(timeout);}
  }
  async function alarms(mode,work){
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('edwin-reminders',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('alarms',{keyPath:'id'});
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    try {
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('alarms',mode);
        const op=work(tx.objectStore('alarms'));
        tx.oncomplete=()=>resolve(op?.result);
        tx.onabort=()=>reject(tx.error);
      });
    } finally {db.close();}
  }
  async function list(){
    const items=await alarms('readonly',s=>s.getAll());
    return items.filter(row=>!row.claimed&&row.at>Date.now()).sort((a,b)=>a.at-b.at);
  }
  async function status(){
    const ios=/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    if(ios&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches)return {state:'install'};
    if(!globalThis.isSecureContext||!navigator.serviceWorker||!globalThis.PushManager||
       !globalThis.Notification||!globalThis.crypto?.randomUUID||!globalThis.indexedDB)return {state:'unsupported'};
    if(Notification.permission==='denied')return {state:'denied'};
    if(!navigator.onLine)return {state:'offline'};
    try {
      const config=await send();
      if(!config?.active)return {state:'inactive'};
      const base=config.applicationServerKey.replaceAll('-','+').replaceAll('_','/');
      key=Uint8Array.from(atob(base),c=>c.charCodeAt(0));
      if(key.length!==65||key[0]!==4)return {state:'inactive'};
      await navigator.serviceWorker.register('./reminder-worker.js',{scope:'./',updateViaCache:'none'});
      let timeout;
      try {
        registration=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>{
          timeout=setTimeout(()=>reject(new Error('offline')),10000);
        })]);
      } finally {clearTimeout(timeout);}
      if (!registration.pushManager)return {state:'unsupported'};
      localStorage.getItem(identity);
      await list();
      return {state:'ready'};
    } catch {return {state:'offline'};}
  }
  const exclusive=work=>navigator.locks?.request?navigator.locks.request('edwin-schedule',work):work();
  const sync=(device,rows)=>send({token:device.token,endpoint:device.endpoint,
    times:[...new Set(rows.map(r=>r.at).filter(t=>t>Date.now()))].sort((a,b)=>a-b)});
  async function add(items,options={}){
    const now=Date.now();
    if(!registration||!key)fail('inactive');
    if(!Array.isArray(items)||!items.length||items.some(r=>!Number.isSafeInteger(r.at)||r.at<=now||
      r.at>now+30*86400000||typeof r.title!=='string'||!r.title.trim()||r.title.length>500||
      !['en','ur'].includes(r.lang)))fail('invalid');
    // Keep permission on the button's activation stack, especially on iOS.
    const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
    if(permission!=='granted')fail('denied');
    return exclusive(async()=>{
      const rows=await list(),fresh=[];
      // Group identifiers are local only. Do not silently include unrelated
      // pre-existing one-off alarms in a group that can later be cancelled.
      const seriesId=options.repeat?crypto.randomUUID():null;
      for(const row of items){
        const duplicate=[...rows,...fresh].some(r=>r.title===row.title&&r.at===row.at&&r.taskUid===options.taskUid);
        if(duplicate&&seriesId)fail('overlap');
        if(!duplicate)fresh.push({id:crypto.randomUUID(),title:row.title,at:row.at,lang:row.lang,
            ...(options.keep?{keep:true}:{}),
            ...(seriesId?{seriesId,repeat:options.repeat}:{}),
            ...(options.taskUid?{taskUid:options.taskUid,followTitle:!!options.followTitle,linkedDay:options.linkedDay}:{})});
      }
      if(rows.length+fresh.length>50)fail('full');
      const manager=registration.pushManager;
      const sub=await manager.getSubscription()||await manager.subscribe({userVisibleOnly:true,applicationServerKey:key});
      let device=JSON.parse(localStorage.getItem(identity)||'null');
      device={token:device?.token||crypto.randomUUID(),endpoint:sub.endpoint};
      localStorage.setItem(identity,JSON.stringify(device));
      if(items.some(r=>r.at<=Date.now()))fail('invalid');
      await alarms('readwrite',s=>{for(const r of fresh)s.put(r);});
      try {await sync(device,rows.concat(fresh));}
      catch(e){
        await alarms('readwrite',s=>{for(const r of fresh)s.delete(r.id);});
        throw e;
      }
      return list();
    });
  }
  async function remove(id){
    return exclusive(async()=>{
      const device=JSON.parse(localStorage.getItem(identity)||'null');
      if(!device?.token||!device.endpoint)fail('offline');
      const active=await list();
      const cancel=r=>id==='all'||r.id===id||(!!id?.seriesId&&r.seriesId===id.seriesId);
      const remain=active.filter(r=>!cancel(r));
      await sync(device,remain);
      await alarms('readwrite',s=>{for(const row of active)if(cancel(row))s.delete(row.id)});
      if(!remain.length) {
        try {
          const reg=registration||await navigator.serviceWorker?.getRegistration('./');
          const sub=await reg?.pushManager.getSubscription();
          if(sub?.endpoint===device.endpoint)await sub.unsubscribe();
        } catch { /* The server has already deleted the schedule. */ }
        localStorage.removeItem(identity);
      }
      return list();
    });
  }
  // Only the schedule goes over the wire. The local archive records deadlines,
  // not proof of receipt. The worker claims a row in place before displaying it.
  const day=86400000;
  async function history(){
    return exclusive(async()=>{
      const now=Date.now();
      const elapsed=(await alarms('readonly',s=>s.getAll()))
        .filter(row=>row.at<=now).sort((a,b)=>b.at-a.at);
      const visible=elapsed.filter(row=>row.keep&&row.at>=now-7*day).slice(0,50);
      const expired=elapsed.filter(row=>row.at<now-7*day ||
        (row.keep&&row.at<now-30*60000&&!visible.includes(row)));
      if(expired.length)await alarms('readwrite',s=>{for(const r of expired)s.delete(r.id)});
      return visible;
    });
  }
  async function acknowledge(id){
    return exclusive(async()=>{
      await alarms('readwrite',s=>{
        const req=s.get(id);
        req.onsuccess=()=>{
          const row=req.result;
          if(row?.keep&&row.at<=Date.now())s.put({...row,seen:true});
        };
      });
    });
  }
  async function clearHistory(){
    return exclusive(async()=>{
      const past=(await alarms('readonly',s=>s.getAll())).filter(r=>r.at<=Date.now());
      await alarms('readwrite',s=>{for(const r of past)s.delete(r.id)});
    });
  }
  // Serialize schedule changes with ordinary adds and cancellations. A failed
  // reschedule rolls back locally. A rename is local even when offline.
  async function replace(rows,changes){
    if(!changes.length)return rows;
    const revised=rows.map(r=>changes.find(v=>v.id===r.id)||r);
    const original=rows.filter(r=>changes.some(v=>v.id===r.id));
    const timed=changes.some(r=>rows.find(v=>v.id===r.id).at!==r.at);
    const device=timed&&JSON.parse(localStorage.getItem(identity)||'null');
    if(timed&&(!device?.token||!device.endpoint))fail('offline');
    const write=items=>alarms('readwrite',s=>{for(const r of items)s.put(r)});
    await write(changes);
    if(timed)try{await sync(device,revised)}
    catch(e){await write(original);throw e}
    return list();
  }
  function follow(previous,item,row) {
    const result={...row};
    if(row.followTitle)result.title=item.title;
    const anchor=row.linkedDay??previous.due;
    if(item.due && anchor!==item.due){
      const d=new Date(row.at),h=d.getHours(),m=d.getMinutes();
      // Keep the relative day (e.g. the evening before) and local wall time.
      if(anchor)d.setDate(d.getDate()+(Date.parse(item.due)-Date.parse(anchor))/day);
      else {
        const [year,month,date]=item.due.split('-').map(Number);
        d.setFullYear(year,month-1,date);
      }
      if(!Number.isSafeInteger(+d)||d.getHours()!==h||d.getMinutes()!==m||
         +d<=Date.now()||+d>Date.now()+30*day)fail('invalid');
      result.at=+d;
    }
    result.linkedDay=item.due||'';
    return result;
  }
  async function revise(previous,item){
    if(!previous.uid||previous.uid!==item.uid||item.kind!=='task')return;
    return exclusive(async()=>{
      const rows=await list();
      const changes=rows.filter(r=>r.taskUid===previous.uid).map(r=>follow(previous,item,r));
      if(changes.length)return replace(rows,changes);
    });
  }
  // The planner asks for one reviewed batch. Guard against stale tabs and
  // avoid moving a series (or a reminder that changed since the preview).
  async function move(batch){
    if(!Array.isArray(batch)||!batch.length||batch.length>50)fail('invalid');
    return exclusive(async()=>{
      const rows=await list(),now=Date.now(),ids=new Set();
      const changes=batch.map(({id,from,at})=>{
        const row=rows.find(r=>r.id===id);
        if(!row||row.seriesId||ids.has(id)||row.at!==from||row.at<=now||
           !Number.isSafeInteger(at)||at<=now||at>now+30*day)fail('invalid');
        ids.add(id);
        return {...row,at};
      });
      for(const row of changes){
        if([...rows.filter(r=>!ids.has(r.id)),...changes].some(r=>r.id!==row.id&&
           r.title===row.title&&r.taskUid===row.taskUid&&r.at===row.at))fail('overlap');
      }
      return replace(rows,changes);
    });
  }
  async function snooze(item,minutes){
    if(![5,10,15].includes(minutes))fail('invalid');
    const now=Date.now();
    const at=Math.max(item.at,now)+minutes*60000;
    if(at>now+30*day)fail('invalid');
    if(item.at<=now){
      const next=await add([{title:item.title,at,lang:item.lang}],{keep:true,taskUid:item.taskUid,followTitle:item.followTitle,linkedDay:item.linkedDay});
      await acknowledge(item.id);
      return next;
    }
    return exclusive(async()=>{
      const rows=await list(),row=rows.find(r=>r.id===item.id);
      if(!row||row.at!==item.at)fail('invalid');
      return replace(rows,[{...row,at}]);
    });
  }
  return {status,list,add,remove,history,acknowledge,clearHistory,revise,snooze,move};
}
module.exports={reminderClient};
