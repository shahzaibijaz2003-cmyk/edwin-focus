'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const crypto=require('node:crypto');
const {reminderClient}=require('../scripts/reminder-client.js');
const worker=fs.readFileSync(require.resolve('../docs/reminder-worker.js'),'utf8');
const host='https://intake.example.test';
const endpoint='https://push.example.test/mock';
const now=Date.UTC(2027,0,1,18);
const movie={at:now+3600000,title:'Movie dekhni hai 🎥',lang:'ur'};

// Client and worker run separately against the same in-memory alarm store.
function fixture() {
  const local=new Map(), alarms=new Map(), posts=[], requests=[], shown=[];
  const clock={time:now,now:()=>clock.time};
  const stats={prompts:0,subscriptions:0,cancellations:0,allow:true,confirm:true};
  const key=crypto.createECDH('prime256v1').generateKeys();
  let created=false,sub;
  const indexedDB={open(name,version){
    assert.equal(name,'edwin-reminders');assert.equal(version,1);
    const req={result:{
      createObjectStore(store,options){assert.equal(store,'alarms');assert.equal(options.keyPath,'id');created=true;},
      close(){},
      transaction(store,mode){
        assert.equal(store,'alarms');
        const tx={objectStore(name){
          assert.equal(name,store);
          const write=()=>assert.equal(mode,'readwrite');
          return {
            getAll:()=>({result:structuredClone([...alarms.values()])}),
            put(row){write();alarms.set(row.id,structuredClone(row));},
            delete(id){write();alarms.delete(id);},
            clear(){write();alarms.clear();},
            openCursor(){
              const cursor={},rows=alarms.values();
              function step(){
                const value=rows.next().value;
                cursor.result=value?{value,delete(){write();alarms.delete(value.id);},continue:()=>queueMicrotask(step)}:null;
                cursor.onsuccess();
              }
              queueMicrotask(step);
              return cursor;
            }
          };
        }};
        setImmediate(()=>tx.oncomplete());
        return tx;
      }
    }};
    queueMicrotask(()=>{if(!created)req.onupgradeneeded();req.onsuccess();});
    return req;
  }};
  const registration={scope:'https://example.test/edwin-focus/',pushManager:{
    getSubscription:async()=>sub,
    async subscribe(opts){
      assert.equal(opts.userVisibleOnly,true);
      assert.deepEqual(Buffer.from(opts.applicationServerKey),key);
      stats.subscriptions++;
      sub={endpoint,async unsubscribe(){stats.cancellations++;sub=null;return true;}};
      return sub;
    }
  },async showNotification(name,opts){shown.push({name,...opts});}};
  const Notification={permission:'default',async requestPermission(){
    stats.prompts++;return this.permission=stats.allow?'granted':'denied';
  }};
  const navigator={onLine:true,userAgent:'Test',serviceWorker:{
    ready:Promise.resolve(registration),
    async register(path,opts){assert.equal(path,'./reminder-worker.js');assert.equal(opts.scope,'./');return registration;}
  }};
  const fetch=async(url,opts)=>{
    requests.push({url,opts});
    if(opts.body)posts.push(JSON.parse(opts.body));
    return {ok:true,json:async()=>opts.body?{ok:stats.confirm}:{active:true,applicationServerKey:key.toString('base64url')}};
  };
  const localStorage={getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)};
  const client=vm.runInNewContext('('+reminderClient.toString()+')(host)',{
    host,indexedDB,navigator,Notification,PushManager:{},crypto,fetch,localStorage,
    isSecureContext:true,Date:clock,AbortController,setTimeout,clearTimeout,atob
  });
  const handlers={};
  const self={registration,addEventListener:(type,fn)=>handlers[type]=fn};
  vm.runInNewContext(worker,{self,indexedDB,Date:clock,URL});
  async function wake(at){
    clock.time=at;
    let result;
    handlers.push({waitUntil(p){result=p;}});
    await result;
    return shown.at(-1);
  }
  return {client,stats,local,alarms,posts,requests,wake};
}

test('reminders prompt on explicit valid add only, and denial schedules nothing',async()=>{
  const {client,stats,requests,posts,alarms,local}=fixture();
  assert.equal(requests.length,0);
  assert.equal((await client.status()).state,'ready');
  assert.equal(requests.length,1);
  await assert.rejects(client.add([{...movie,at:now}]),/invalid/);
  assert.equal(stats.prompts,0);
  stats.allow=false;
  const add=client.add([movie]);
  assert.equal(stats.prompts,1);
  await assert.rejects(add,/denied/);
  assert.equal((await client.status()).state,'denied');
  assert.equal(stats.subscriptions+posts.length+alarms.size+local.size,0);
});

test('only deduplicated wake times leave the planner, and the worker renders both languages locally',async()=>{
  const {client,stats,local,alarms,posts,requests,wake}=fixture();
  const second={title:'Watch a movie',at:movie.at+60000,lang:'en'};
  await client.status();
  await client.add([second,movie,movie]);
  await client.add([movie]);
  assert.equal(alarms.size,2);
  assert.equal(stats.prompts,1);
  assert.equal(stats.subscriptions,1);
  assert.equal(posts.length,2);
  assert.match(posts[0].token,/^[0-9a-f-]{36}$/);
  for(const body of posts)assert.deepEqual(body,{token:posts[0].token,endpoint,times:[movie.at,second.at]});
  for(const {url,opts} of requests){
    assert.equal(url,host+'/v1/reminders');
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.referrerPolicy,'no-referrer');
    assert.equal(opts.redirect,'error');
  }
  assert.doesNotMatch(JSON.stringify([...local.values()]),/movie/i);
  const first=await wake(movie.at);
  assert.equal(first.name,'EDWIN Focus');
  assert.equal(first.lang,'ur-Latn');
  assert.equal(first.body,'Ab waqt hai — '+movie.title);
  assert.equal(alarms.size,1);
  assert.equal((await wake(second.at)).body,'Time for '+second.title);
  assert.equal(alarms.size,0);
});

test('cancel resyncs shared wake times, then clears the server, local records and subscription',async()=>{
  const {client,stats,alarms,local,posts}=fixture();
  await client.status();
  const rows=await client.add([movie,{...movie,title:'Other'}]);
  assert.deepEqual(posts[0].times,[movie.at]);
  await client.remove(rows[0].id);
  assert.deepEqual(posts[1],posts[0]);
  assert.equal(stats.cancellations,0);
  assert.equal(alarms.size,1);
  await client.remove('all');
  assert.deepEqual(posts[2],{...posts[0],times:[]});
  assert.equal(stats.cancellations,1);
  assert.equal(alarms.size+local.size,0);
});

test('unconfirmed changes never erase existing reminders or leave new titles scheduled',async()=>{
  const {client,stats,alarms}=fixture();
  await client.status();
  const [row]=await client.add([movie]);
  stats.confirm=false;
  await assert.rejects(client.add([{...movie,title:'Should roll back'}]),/offline/);
  await assert.rejects(client.remove(row.id),/offline/);
  assert.deepEqual([...alarms.keys()],[row.id]);
  assert.equal(stats.cancellations,0);
});
