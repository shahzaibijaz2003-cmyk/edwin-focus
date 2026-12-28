'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {addReminders,upcomingReminders}=require('../scripts/reminders.js');
const {calendarAlerts}=require('../scripts/calendar-alerts.js');
const P=require('../src/planner.js');

test('alerts keep local wall time, skip breaks and past tasks, and cover midnight',()=>{
 const rows=P.createPlan('23:30',90,10,['One','Two']);
 const result=upcomingReminders('2027-01-31',rows,'ur',+new Date('2027-01-31T23:45'));
 assert.deepEqual(result.alerts,[{at:+new Date('2027-02-01T00:20'),title:'Two',lang:'ur'}]);
 const exported=calendarAlerts(P.toIcs(result.tasks,result.date));
 assert.match(exported,/DTSTART:20270201T002000/);
 assert.equal((exported.match(/BEGIN:VALARM/g)||[]).length,1);
 assert.doesNotMatch(exported,/SUMMARY:One|SUMMARY:Break/);
 assert.equal(upcomingReminders('2027-01-31',rows,'en',+new Date('2027-02-01T00:20')).tasks.length,0);
 assert.equal(upcomingReminders('2027-01-31',rows,'en',0).alerts.length,2);
 assert.throws(()=>upcomingReminders('2027-02-30',rows,'ur',0),/invalid/);
});

test('a calendar reminder keeps literal characters and a local minute',()=>{
 const result=upcomingReminders('2027-03-16',P.createPlan('11:58',1,0,['Read, then write']),'en',0);
 const calendar=calendarAlerts(P.toIcs(result.tasks,result.date));
 assert.equal(result.alerts[0].at,+new Date('2027-03-16T11:58'));
 assert.match(calendar,/DTSTART:20270316T115800/);
 assert.match(calendar,/DESCRIPTION:Read\\, then write/);
});

test('hosted reminders expose separate buttons, keep plain export and avoid inline handlers',()=>{
 const {hosted,origin}=require('../scripts/online.js');
 const offline=fs.readFileSync(path.resolve(__dirname,'../dist/EDWIN-Focus.html'),'utf8');
 const base=hosted(offline);
 const html=base.includes('id="rem-open"')?base:addReminders(base,origin);
 for(const id of ['rem-open','rem-plan','rem-push','rem-calendar','rem-existing','calendar'])assert.equal(html.split('id="'+id+'"').length,2);
 assert.doesNotMatch(offline,/EdwinReminders/);
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
 const reminder=scripts.find(([,source])=>source.includes('globalThis.EdwinReminders='));
 assert.ok(reminder);
 new vm.Script(reminder[1]);
 assert.doesNotMatch(reminder[1],/innerHTML|outerHTML|document\.write\b|insertAdjacentHTML|\beval\s*\(/);
});

function fixture(state){
 const source=fs.readFileSync(path.resolve(__dirname,'../scripts/reminders.js'),'utf8');
 const nodes=new Map();
 function element(tag){
  return {tag,dataset:{},children:[],value:'',append(child){this.children.push(child)},setAttribute(){},querySelectorAll(){return[]},
    replaceChildren(){this.children.length=0},showModal(){this.open=true},click(){},remove(){}};
 }
 function get(id){if(!nodes.has(id))nodes.set(id,element(id));return nodes.get(id)}
 const sent=[],removed=[],files=[];
 const client={async status(){return{state}},async list(){return[]},
  async add(items){sent.push(items);return items.map(item=>({...item,id:'only'}))},
  async remove(id){removed.push(id);return[]}
 };
 const context={
  module:{exports:{}},require:()=>({calendarAlerts}),EdwinPlan:P,
  document:{documentElement:{lang:'ur-Latn'},getElementById:get,createElement:element,querySelectorAll:()=>[],body:element('body')},
  URL:{createObjectURL(blob){files.push(blob);return 'blob:test'}},Blob,client,confirm:()=>true,setTimeout(){}
 };
 vm.runInNewContext(source+"\nthis.view=controls('self',()=>client,calendarAlerts,upcomingReminders,copy);",context);
 return{view:context.view,get:name=>get('rem-'+name),sent,removed,files}
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('push is requested directly by a user gesture and only includes the reminder fields',async()=>{
 const {view,get,sent,removed}=fixture('ready');
 view.open({title:'Draft a note',kind:'task',step:'Do not include this'});
 await settle();
 assert.equal(get('title').value,'Draft a note');
 assert.equal(get('push').disabled,false);
 assert.equal(sent.length,0);
 const request=get('push').onclick();
 assert.equal(sent.length,1);
 assert.deepEqual(Object.keys(sent[0][0]),['at','title','lang']);
 assert.equal(sent[0][0].lang,'ur');
 assert.equal(sent[0][0].title,'Draft a note');
 await request;
 assert.equal(get('push').disabled,true);
 await get('existing').children[0].children[1].onclick();
 assert.deepEqual(removed,['only']);
});

test('calendar alerts continue to work when push delivery is inactive',async()=>{
 const {view,get,sent,files}=fixture('inactive');
 view.open({title:'Read',kind:'task'});
 await settle();
 assert.equal(get('push').disabled,true);
 assert.match(get('availability').textContent,/Calendar/);
 get('calendar').onclick();
 assert.equal(files.length,1);
 assert.match(await files[0].text(),/TRIGGER:PT0S\r\nDESCRIPTION:Read/);
 assert.equal(sent.length,0)
});
