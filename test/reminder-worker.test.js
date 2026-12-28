'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = name => fs.readFileSync(require.resolve('../docs/'+name),'utf8');
const worker = source('reminder-worker.js');
const root = 'https://example.test/edwin-focus/';
const now = Date.UTC(2028,1,29,23,59,58);

function setup(rows = [], tabs = [], broken = false) {
  const handlers = {}, notifications = [], opened = [], focused = [], dbEvents = [];
  const records = new Map(rows.map(row=>[row.id,row]));
  const db = {
    createObjectStore(name,options) { dbEvents.push([name,options.keyPath]); },
    transaction(name,mode) {
      dbEvents.push([name,mode]);
      const tx = {objectStore(store) {
        assert.equal(store,'alarms');
        return {openCursor(){
          const values=records.values(), request={};
          function advance() {
            const row=values.next().value;
            request.result=row ? {
              value:row, delete:()=>records.delete(row.id), continue:()=>queueMicrotask(advance)
            } : null;
            request.onsuccess();
            if (!row) queueMicrotask(()=>tx.oncomplete());
          }
          queueMicrotask(advance);
          return request;
        }};
      }};
      return tx;
    },
    close(){dbEvents.push('closed');}
  };
  const indexedDB = {open(name,version){
    dbEvents.push([name,version]);
    const request={result:db};
    queueMicrotask(()=>{
      if (broken) return request.onerror();
      request.onupgradeneeded();
      request.onsuccess();
    });
    return request;
  }};
  const self = {
    addEventListener(key,fn) {handlers[key]=fn;},
    registration:{scope:root,showNotification:async(name,options)=>notifications.push({name,...options})},
    clients:{
      matchAll:async()=>tabs.map(url=>({url,focus:async()=>focused.push(url)})),
      openWindow:async url=>opened.push(url)
    }
  };
  vm.runInNewContext(worker,{self,indexedDB,URL,Date:{now:()=>now}});
  function run(name) {
    let promise, closed=false;
    handlers[name]({
      get data() { throw new Error('Push payload should never be read'); },
      notification:{data:{url:'https://unrelated.test/'}, close(){closed=true;}},
      waitUntil(p){promise=p;}
    });
    if (name==='notificationclick') assert.ok(closed);
    assert.ok(promise);
    return promise;
  }
  return {run,notifications,opened,focused,records,dbEvents,handlers};
}

test('payloadless push reads local alarms within the skew window, pruning stale entries only',async()=>{
  const context=setup([
    {id:1,at:now+5000,title:'Read',lang:'en'},
    {id:2,at:now+5001,title:'Tomorrow',lang:'en'},
    {id:3,at:now-1800001,title:'Too late',lang:'en'},
    {id:4,at:now-1800000,title:'Draft',lang:'en'},
    {id:5,at:now,title:'Revise',lang:'en'}
  ]);
  assert.deepEqual(Object.keys(context.handlers).sort(),['notificationclick','push']);
  await context.run('push');
  assert.deepEqual(context.dbEvents,[['edwin-reminders',1],['alarms','id'],['alarms','readwrite'],'closed']);
  assert.deepEqual([...context.records.keys()],[2]);
  assert.equal(context.notifications.length,1);
  const note=context.notifications[0];
  assert.equal(note.name,'EDWIN Focus');
  assert.equal(note.body,'Time for Draft · Revise · Read');
  assert.ok(note.tag);
  assert.equal(note.data.url,root);
  await context.run('push');
  assert.equal(context.notifications[1].body,'Check your focus plan.');
});

test('Roman Urdu reminders preserve multilingual titles and strip control characters',async()=>{
  const context=setup([{id:'first',at:now,title:'پرواز\n✈',lang:'ur'}]);
  await context.run('push');
  assert.equal(context.notifications[0].body,'Ab waqt hai — پرواز ✈');
  assert.equal(context.notifications[0].lang,'ur-Latn');
  assert.equal(context.records.size,0);
});

test('missing, old or unreadable local reminders produce a generic notification',async()=>{
  for (const context of [setup(),setup([],[],true),setup([{id:1,at:0,title:'Expired'}]),setup([{id:1,at:now,title:null}])]) {
    await context.run('push');
    assert.equal(context.notifications[0].body,'Check your focus plan.');
    assert.equal(context.records.size,0);
  }
});

test('notification opens only the scoped planner or focuses an existing planner tab',async()=>{
  const unrelated=['https://unrelated.test/edwin-focus/',root+'admin',root+'extra/index.html'];
  const missing=setup([],unrelated);
  await missing.run('notificationclick');
  assert.deepEqual(missing.opened,[root]);
  assert.deepEqual(missing.focused,[]);
  for (const url of [root,root+'index.html?from=link#focus']) {
    const found=setup([],unrelated.concat(url));
    await found.run('notificationclick');
    assert.deepEqual(found.opened,[]);
    assert.deepEqual(found.focused,[url]);
  }
});

test('manifest installs in the app subdirectory with its existing artwork',()=>{
  const manifest=JSON.parse(source('manifest.webmanifest'));
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.start_url,'./');
  assert.equal(manifest.scope,'./');
  assert.equal(manifest.theme_color,'#f6f5ee');
  assert.ok(manifest.icons.some(icon=>icon.src==='./edwin.svg' && icon.type==='image/svg+xml'));
  assert.match(source('edwin.svg'),/viewBox="0 0 42 42"/);
});
