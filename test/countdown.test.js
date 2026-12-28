'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {nextReminder}=require('../scripts/reminders.js');
const now=Date.parse('2026-12-28T19:00:00Z'), minute=60000;
const alertAt=(id,at)=>Object.freeze({id,title:'Task '+id,at});
const label=(delay,lang='en')=>nextReminder([alertAt('a',now+delay)],now,lang).label;

test('only future device reminders appear, even at the exact deadline',()=>{
 assert.equal(nextReminder([],now,'en'),null);
 assert.equal(nextReminder([alertAt('past',now-1),alertAt('due',now)],now,'ur'),null);
 assert.equal(label(1),'In 1 sec');
});

test('selects the earliest valid timestamp without rearranging saved records',()=>{
 const first=alertAt('first',now+9*minute);
 const items=Object.freeze([alertAt('later',now+15*minute),alertAt('old',now-1),
   alertAt('bad',NaN),alertAt('infinite',Infinity),first]);
 const result=nextReminder(items,now,'en');
 assert.deepEqual(result.item,first);
 assert.equal(result.count,2);
 assert.equal(result.label,'In 9 min');
 assert.equal(items[0].id,'later');
});

test('rounds up in the final minute and translates the countdown',()=>{
 assert.equal(label(34001),'In 35 sec');
 assert.equal(label(35000,'ur'),'35 sec baad');
 assert.equal(label(minute),'In 1 min');
 assert.equal(label(8*minute+1,'ur'),'9 min baad');
 assert.equal(label(9*minute),'In 9 min');
});

test('long waits display hours and days across calendar boundaries',()=>{
 assert.equal(label(65*minute),'In 1 hr 5 min');
 assert.equal(label(26*60*minute),'In 1 day 2 hr');
 assert.equal(label(51*60*minute),'In 2 days 3 hr');
});

test('resuming a suspended view skips expired reminders and advances the clock',()=>{
 const rows=[alertAt('a',now+minute),alertAt('b',now+10*minute)];
 assert.equal(nextReminder(rows,now,'en').count,2);
 const resumed=nextReminder(rows,now+9*minute+25000,'en');
 assert.equal(resumed.item.id,'b');
 assert.equal(resumed.count,1);
 assert.equal(resumed.label,'In 35 sec');
 assert.equal(nextReminder(rows,now+12*minute,'en'),null);
});

test('home countdown reads locally, follows a saved reminder and hides on cancellation',async()=>{
 const source=require('node:fs').readFileSync(require.resolve('../scripts/reminders.js'),'utf8');
 const nodes=new Map(),settle=()=>new Promise(resolve=>setImmediate(resolve));
 const element=()=>({dataset:{},children:[],setAttribute(){},querySelectorAll:()=>[],
   append(child){this.children.push(child)},replaceChildren(){this.children=[]},showModal(){this.open=true}});
 function find(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)}
 const get=id=>find('rem-'+id), calls=[];
 let rows=[];
 const client={
  async list(){return rows},
  async status(){calls.push('status');return {state:'ready'}},
  async add(items){calls.push('add');return rows=items.map(item=>({...item,id:'only'}))},
  async remove(id){calls.push('remove');return rows=rows.filter(row=>row.id!==id)}
 };
 const ctx={module:{exports:{}},require:()=>require('../scripts/calendar-alerts.js'),client,
  EdwinPlan:require('../src/planner.js'),Date:class extends Date{static now(){return now}},
  setTimeout(){},clearTimeout(){},addEventListener(){},window:{addEventListener(){}},
  document:{documentElement:{lang:'en'},getElementById:find,createElement:element,
   querySelectorAll:()=>[],addEventListener(){},visibilityState:'visible',hidden:false}};
 require('node:vm').runInNewContext(source+"\nthis.view=controls('self',()=>client,calendarAlerts,upcomingReminders,copy);",ctx);
 ctx.view.translate();
 await settle();
 assert.equal(get('next').hidden,true);
 assert.deepEqual(calls,[]);
 ctx.view.open({kind:'task',title:'Review a chapter'});
 await settle();
 get('five').onclick();
 assert.deepEqual(calls,['status']);
 await get('push').onclick();
 await settle();
 assert.equal(get('next').hidden,false);
 assert.equal(get('next-title').textContent,'Review a chapter');
 assert.equal(get('left').textContent,'In 5 min');
 ctx.document.documentElement.lang='ur-Latn';
 ctx.view.translate();
 await settle();
 assert.equal(get('left').textContent,'5 min baad');
 await get('existing').children[0].children[1].onclick();
 await settle();
 assert.equal(get('next').hidden,true);
 assert.deepEqual(calls,['status','add','remove']);
});
