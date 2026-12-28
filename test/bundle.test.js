'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');
const html = source('dist/EDWIN-Focus.html');
const app = source('src/app.js');

test('bundle contains executable local scripts and no unresolved build markers', () => {
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(blocks.length,4);
  for (const [,body] of blocks) new vm.Script(body);
  assert.doesNotMatch(html,/<!-- bundle:/);
});

test('app bundles all resources and denies remote connections by policy', () => {
  assert.match(html,/default-src 'none'/);
  assert.match(html,/connect-src 'none'/);
  assert.match(html,/form-action 'none'/);
  assert.doesNotMatch(html,/<(?:script|link|img|iframe|audio|video|object)\b[^>]*(?:src|href|data)\s*=/i);
  assert.doesNotMatch(html,/\b(?:fetch|WebSocket|XMLHttpRequest|sendBeacon|importScripts|EventSource)\s*\(|@import\b/);
  assert.doesNotMatch(app,/innerHTML|outerHTML|document\.write\b|insertAdjacentHTML|\beval\s*\(/);
});

test('every fixed element reference resolves to a unique id', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for (const [,id] of app.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(id),id);
});

test('every declared UI label has English and Roman Urdu copy', () => {
  const context = {};
  vm.runInNewContext(source('src/words.js'),context);
  const keys = [...html.matchAll(/data-(?:label|t)="([^"]+)"/g), ...app.matchAll(/word\('([^']+)'\)/g)];
  for (const [,name] of keys) {
    const pair = context.EdwinWords[name];
    assert.equal(pair?.length,2,name);
    assert.ok(pair.every(part=>typeof part==='string' && part.trim()),name);
  }
});

test('the offline file travels with the full MIT notice', () => {
  const license = source('LICENSE').trim().replace(/\r\n/g, '\n');
  assert.match(license, /^MIT License/);
  assert.ok(html.replace(/\r\n/g, '\n').includes(license));
});

const {hosted,sharing,words,origin}=require('../scripts/online.js');
const pages=source('docs/index.html');
const {randomUUID}=require('node:crypto');

test('only the hosted build includes optional sharing',()=>{
  assert.equal(pages,hosted(html));
  assert.doesNotMatch(html,/EdwinSharing|ef-feedback/);
  assert.ok(pages.includes('connect-src '+origin+';'));
  assert.ok(pages.includes("credentials:endpoint==='self'?'same-origin':'omit',referrerPolicy:'no-referrer',redirect:'error'"));
  assert.match(pages,/EdwinSharing\?\.finish\(state.tasks\[0\]\?\.kind==='task'/);
  assert.match(pages,/EdwinSharing\?\.toggle\(state.tasks\[0\]\?\.kind==='task'/);
  assert.doesNotMatch(pages,/<!-- bundle:|innerHTML|document\.write\b|\beval\s*\(/);
  const blocks=[...pages.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(blocks.length,6);
  for (const [,body] of blocks) new vm.Script(body);
  const ids=[...pages.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for (const [,key] of pages.matchAll(/data-(?:copy|access)="([^"]+)"/g)) {
    assert.equal(words[key]?.length,2,key);
    assert.ok(words[key].every(v=>v.trim()),key);
  }
  for(const [name,prefix] of [['EdwinSharing','ef-'],['EdwinReminders','rem-']]){
    const body=blocks.find(([,source])=>source.trimStart().startsWith('globalThis.'+name+'='))?.[1];
    assert.ok(body,name);
    for(const [,key] of body.matchAll(/\bel\('([^']+)'\)/g))assert.ok(ids.includes(prefix+key),key);
  }
});

function experiment() {
  const local=new Map(),calls=[];
  let now=1000;
  const store={getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)};
  const deliver=async(path,payload)=>{ calls.push([path,payload]); };
  const page=(send=deliver)=>sharing(store,send,randomUUID,()=>({lang:'ur',device:'mobile'}),()=>now);
  return {page,calls,local,days:n=>{now+=86400000*n;}};
}
const ready={left:60000,duration:60000,end:0};
const ticking={...ready,end:66000};
const paused={...ready,left:30000};
const resumed={...paused,end:155000};

test('no tracking requests or ID before opt-in or on refusal',()=>{
  const {page,calls,local}=experiment();
  const client=page();
  client.view();
  client.toggle(true,ready,ticking);
  client.finish(true,ticking.end);
  assert.equal(local.size,0);
  client.choose(false);
  page().view();
  client.toggle(true,ready,ticking);
  assert.equal(calls.length,0);
  assert.equal(page().read().mode,'off');
  assert.equal(page().read().visitor,undefined);
});

test('one page view per load and a stable, expiring visitor ID',()=>{
  const {page,calls,days}=experiment();
  const client=page();
  client.choose(true);
  client.view();
  client.view();
  days(89);
  page().view();
  assert.equal(calls.length,2);
  assert.equal(calls[0][1].visitor,calls[1][1].visitor);
  assert.notEqual(calls[0][1].event,calls[1][1].event);
  assert.deepEqual(Object.keys(calls[0][1]).sort(),['device','event','lang','type','visitor']);
  days(1);
  page().view();
  assert.equal(calls.length,2);
  assert.equal(page().read().mode,'ask');
  page().choose(true);
  assert.notEqual(calls[0][1].visitor,calls[2][1].visitor);
});

test('timer expiry survives reload without counting pauses, resumes, breaks or stale tabs',()=>{
  const {page,calls}=experiment();
  const client=page();
  client.choose(true);
  client.toggle(false,ready,ticking);
  client.finish(false,ticking.end);
  client.toggle(true,ready,ticking);
  client.toggle(true,ticking,paused);
  client.toggle(true,paused,resumed);
  client.finish(true,ticking.end);
  page().finish(true,resumed.end);
  client.finish(true,resumed.end);
  assert.deepEqual(calls.map(x=>x[1].type),['view','start','complete']);
});

test('withdrawal blocks other tabs immediately and forgets the visitor after inflight events',async()=>{
  const {page,calls}=experiment();
  let resolve;
  const slow=new Promise(done=>{resolve=done;});
  const client=page(async(path,payload)=>{calls.push([path,payload]);await slow;});
  client.choose(true);
  const stopping=client.stop();
  assert.equal(page().read().mode,'pending');
  page().view();
  page().toggle(true,ready,ticking);
  assert.equal(calls.length,1);
  resolve();
  await stopping;
  assert.equal(page().read().mode,'off');
  assert.deepEqual(calls[1],['forget',{visitor:calls[0][1].visitor}]);
});

test('network failure allows deletion retry without turning analytics back on',async()=>{
  const {page,calls}=experiment();
  const client=page();
  client.choose(true);
  const other=page(async()=>{throw new Error('offline');});
  await other.stop();
  client.view();
  assert.equal(page().read().mode,'pending');
  await client.stop();
  assert.equal(page().read().mode,'off');
  assert.deepEqual(calls.map(([path])=>path),['event','forget']);
});

test('gated preview uses only same-origin requests and rejects invalid destinations',()=>{
  const preview=hosted(html,'self');
  assert.ok(preview.includes("connect-src 'self';"));
  assert.ok(preview.includes("new URL(location.href).origin"));
  assert.ok(!preview.includes(origin));
  assert.throws(()=>hosted(html,'https://valid.example/path'));
  assert.throws(()=>hosted(html,'http://invalid.example'));
});

// Exercise only the hosted module with fake DOM nodes and an in-memory server.
// No browser, network connection or planner data is involved.
function feedbackFixture(endpoint=origin) {
  const elements=new Map(),requests=[];
  function item(id) {
    if (!elements.has(id)) elements.set(id,{
      hidden:false,value:'',dataset:{},elements:[],setAttribute(){},
      classList:{toggle(){}},querySelector:()=>item('focus-target'),
      reset(){},focus(){},showModal(){this.open=true;},close(){this.open=false;}
    });
    return elements.get(id);
  }
  const scores=Array.from({length:5},(_,i)=>({...item('score'+i),dataset:{score:String(i+1)}}));
  const choice=item('yes');
  choice.dataset.choice='yes';
  const page=hosted(html,endpoint);
  const script=[...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(b=>b.trimStart().startsWith('globalThis.EdwinSharing='));
  const storage=new Map();
  let response={ok:true,json:async()=>({ok:true})};
  const context={
    setTimeout,clearTimeout,AbortController,URL,location:{href:'https://private.example/test'},
    window:{addEventListener(){}},crypto:{randomUUID},
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    matchMedia:()=>({matches:false}),
    document:{documentElement:{lang:'ur-Latn'},getElementById:item,
      querySelectorAll:selector=>selector==='[data-score]'?scores:selector==='[data-choice]'?[choice]:[]},
    fetch:async(url,init)=>{requests.push({url,...init,body:JSON.parse(init.body)});return response;}
  };
  vm.runInNewContext(script,context);
  item('ef-kind').value='feedback';
  item('ef-sent').hidden=true;
  context.EdwinSharing.translate();
  return {item,choice,scores,requests,submit:()=>item('ef-form').onsubmit({preventDefault(){}}),
    respond:r=>{response=r;}};
}
test('private ratings are independent of analytics and never include a visitor ID',async()=>{
  const {item,requests,scores,submit}=feedbackFixture();
  assert.equal(requests.length,0);
  await submit();
  assert.equal(requests.length,0);
  scores[3].onclick();
  await submit();
  assert.equal(requests.length,1);
  const {url,credentials,referrerPolicy,body}=requests[0];
  assert.equal(url,origin+'/v1/feedback');
  assert.equal(credentials,'omit');
  assert.equal(referrerPolicy,'no-referrer');
  assert.deepEqual(body,{id:body.id,kind:'feedback',rating:4,lang:'ur',message:''});
  assert.equal(item('ef-sent').hidden,false);
});
test('bug reports require text, verify JSON receipt and retry with the same ID',async()=>{
  const {item,requests,submit,respond}=feedbackFixture('self');
  item('ef-kind').value='bug';
  item('ef-note').value='  ';
  await submit();
  assert.equal(requests.length,0);
  item('ef-note').value=' Short timer issue ';
  respond({ok:true,json:async()=>({ok:false})});
  await submit();
  assert.equal(item('ef-sent').hidden,true);
  assert.equal(item('ef-error').textContent,words.failed[1]);
  assert.equal(requests[0].url,'https://private.example/v1/feedback');
  assert.equal(requests[0].credentials,'same-origin');
  respond({ok:true,json:async()=>({ok:true})});
  await submit();
  assert.equal(requests[1].body.id,requests[0].body.id);
  assert.deepEqual(requests[1].body,{id:requests[0].body.id,kind:'bug',rating:null,lang:'ur',message:'Short timer issue'});
  assert.equal(item('ef-sent').hidden,false);
});

test('re-enabling sharing after deletion counts this page once with a fresh ID',async()=>{
  const {page,calls}=experiment();
  const client=page();
  client.choose(true);
  await client.stop();
  client.choose(true);
  client.view();
  assert.deepEqual(calls.map(([path,body])=>body.type??path),['view','forget','view']);
  assert.notEqual(calls[0][1].visitor,calls[2][1].visitor);
});

test('hosted analytics sends only the permitted event fields, with no client-supplied country',()=>{
  const {choice,requests}=feedbackFixture();
  assert.equal(requests.length,0);
  choice.onclick();
  assert.equal(requests.length,1);
  const {url,credentials,body}=requests[0];
  assert.equal(url,origin+'/v1/event');
  assert.equal(credentials,'omit');
  assert.deepEqual(body,{type:'view',visitor:body.visitor,event:body.event,lang:'ur',device:'desktop'});
});
