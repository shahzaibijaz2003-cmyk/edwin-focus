'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {repeatRules}=require('../scripts/reminders.js');
const {calendarAlerts}=require('../scripts/calendar-alerts.js');
const planner=require('../src/planner.js');

const rules=repeatRules();
const now=+new Date('2026-12-28T15:00:00');
const parse=phrase=>rules.parse(phrase,now);
const base={value:'2027-01-01T21:00',repeat:'weekly',days:[5],title:'Ammi ko call',lang:'ur'};

test('English and Roman Urdu produce the same next Friday, never an ambiguous hour',()=>{
 const {lang,...expected}=base;
 assert.deepEqual(parse('Har Jumma raat 9 baje Ammi ko call'),expected);
 assert.deepEqual(parse('Ammi ko call every Friday at 9 pm'),expected);
 assert.equal(parse('Call Mum every Friday at 21:00').value,expected.value);
 assert.equal(parse('mujhe yaad dilana kal subah 9:05 bajay chapter 2').value,'2026-12-29T09:05');
 assert.equal(parse('Check in tomorrow at 12am').value,'2026-12-29T00:00');
 assert.equal(parse('Read in 15 minutes').value,'2026-12-28T15:15');
 assert.equal(parse('15 minute baad chai').title,'chai');
 assert.equal(parse('Roz raat 1 baje pani').value,'2026-12-29T01:00');
 assert.throws(()=>parse('Har Jumma 9 baje Ammi ko call'),/ambiguous/);
 assert.throws(()=>parse('Call at 7pm and 9pm'),/parseHelp/);
 assert.throws(()=>parse('Call Mum today at 2pm'),/past/);
 assert.throws(()=>parse('Tomorrow at 7pm'),/parseHelp/);
 assert.throws(()=>parse('har roz 28:00 chai'),/parseHelp/);
});

test('preview respects selected weekdays and isolates the next 30 days from longer calendar exports',()=>{
 const series=rules.expand({...base,days:[1,5],until:'2027-03-01'},now);
 assert.equal(series.device.length,8);
 assert.equal(series.all.length,18);
 assert.ok(series.all.every(({at})=>[1,5].includes(new Date(at).getDay())));
 assert.ok(series.device.every(({at})=>at>now&&at<=now+30*86400000));
 const weekday=rules.expand({...parse('Check email every weekday at 8 am'),until:'2027-01-03',lang:'en'},now);
 assert.equal(weekday.all.length,4);
 assert.throws(()=>rules.expand({...base,days:[],until:'2027-02-01'},now),/weekDay/);
 assert.throws(()=>rules.expand({...base,until:'2028-02-01'},now),/endDate/);
});

test('monthly skips missing dates, and a finite calendar alert file contains one unique alarm per date',()=>{
 const monthly=parse('Pay rent on the 31st of every month at 10 am');
 assert.equal(monthly.value,'2026-12-31T10:00');
 assert.equal(parse('Har mahine ki 5 tareekh ko subah 9 baje bill').value,'2027-01-05T09:00');
 const {all,device}=rules.expand({...monthly,lang:'en',until:'2027-05-31',title:'Rent, tax; notes'},now);
 assert.equal(device.length,1);
 assert.equal(all.length,4);
 const calendar=calendarAlerts(rules.toCalendar(all,planner));
 assert.match(calendar,/DTSTART:20270331T100000/);
 assert.doesNotMatch(calendar,/DTSTART:20270[24]/);
 assert.match(calendar,/DESCRIPTION:Rent\\, tax\\; notes/);
 assert.equal(new Set(calendar.match(/UID:.+/g)).size,4);
 assert.equal(calendar.match(/BEGIN:VALARM/g).length,4);
 assert.equal(calendar.match(/BEGIN:VCALENDAR/g).length,1);
});

test('Dublin daylight saving preserves local hours and refuses a nonexistent local minute',()=>{
 const original=process.env.TZ;
 try{
  process.env.TZ='Europe/Dublin';
  const date={...base,value:'2027-03-27T09:30',until:'2027-03-29',repeat:'daily'};
  const {all}=rules.expand(date,+new Date('2027-03-26T12:00'));
  assert.ok(all.every(({at})=>new Date(at).getHours()===9));
  assert.equal(all[1].at-all[0].at,23*3600000);
  assert.throws(()=>rules.expand({...date,value:'2027-03-27T01:30'},+new Date('2027-03-26T12:00')),/gap/);
 }finally{
  if(original===undefined)delete process.env.TZ;
  else process.env.TZ=original;
 }
});

test('the hosted panel previews without a write, saves one batch, then offers single and group cancellation',async()=>{
 const nodes=new Map();
 function element(){
  return {children:[],dataset:{},setAttribute(){},querySelectorAll:()=>[],append(n){this.children.push(n)},
   replaceChildren(){this.children.length=0},showModal(){this.open=true}};
 }
 function find(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)}
 const get=id=>find('rem-'+id), submissions=[],removed=[];
 let records=[];
 const client={async list(){return records},async status(){return {state:'ready'}},
  async add(items,options){
   submissions.push({items,options});
   return records=items.map((item,id)=>({...item,id:String(id),seriesId:'series1',repeat:options.repeat}));
  },
  async remove(id){
   removed.push(id);
   return records=records.filter(row=>row.id!==id&&row.seriesId!==id?.seriesId);
  }
 };
 const context={module:{exports:{}},require:()=>({calendarAlerts}),EdwinPlan:planner,client,
   Date:class extends Date {static now(){return now}},confirm:()=>true,setTimeout(){},clearTimeout(){},
   document:{documentElement:{lang:'ur-Latn'},getElementById:find,createElement:element,querySelectorAll:()=>[]}};
 const script=fs.readFileSync(require.resolve('../scripts/reminders.js'),'utf8');
 vm.runInNewContext(script+"\nthis.view=controls('self',()=>client,calendarAlerts,upcomingReminders,copy);",context);
 context.view.natural('Har Jumma raat 9 baje Ammi ko call');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(get('at').value,base.value);
 assert.equal(get('repeat').value,'weekly');
 assert.equal(get('push').disabled,false);
 assert.equal(submissions.length,0);
 await get('push').onclick();
 assert.equal(submissions.length,1);
 assert.equal(submissions[0].options.repeat,'weekly');
 assert.equal(submissions[0].items.length,4);
 assert.equal(get('next-title').textContent,base.title);
 assert.equal(context.view.snapshot().length,4);
 await get('existing').children[0].children[1].onclick();
 assert.equal(removed[0],'0');
 assert.equal(context.view.snapshot().length,3);
 await get('existing').children[0].children[0].children.at(-1).onclick();
 assert.equal(removed[1].seriesId,'series1');
 assert.equal(get('next').hidden,true);
});
