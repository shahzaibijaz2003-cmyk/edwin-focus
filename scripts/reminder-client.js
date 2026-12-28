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
    return items.filter(row=>row.at>Date.now()).sort((a,b)=>a.at-b.at);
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
  async function add(items){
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
      for(const row of items){
        if(![...rows,...fresh].some(r=>r.title===row.title&&r.at===row.at))
          fresh.push({id:crypto.randomUUID(),title:row.title,at:row.at,lang:row.lang});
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
      const remain=(await list()).filter(r=>id!=='all'&&r.id!==id);
      await sync(device,remain);
      await alarms('readwrite',s=>id==='all'?s.clear():s.delete(id));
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
  return {status,list,add,remove};
}
module.exports={reminderClient};
