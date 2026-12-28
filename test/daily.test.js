'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core.js');
const D=require('../src/daily.js');
const state=()=>({version:1,lang:'en',tasks:[{kind:'task',title:'Example',minutes:25,step:''}],done:[],ideas:[],note:'',timer:C.timer()});
const noon=(d)=>+new Date(2026,11,d,12);
function finish(s,minutes,end){
  s.timer=C.toggle(C.timer(minutes),end-minutes*60000);
  assert.equal(D.record(s,end),true);
  s.timer=C.settle(s.timer,end);
}

test('older v1 saves retain their shape until a goal changes or a countdown finishes',()=>{
  const s=state();
  const raw=JSON.stringify(s);
  assert.equal(D.summary(s).goal,60);
  assert.equal(JSON.stringify(s),raw);
  assert.deepEqual(C.validate(s),s);
  for(const n of [0,1441,2.1,NaN,'12']) assert.equal(D.setGoal(s,n),false);
  assert.equal(D.setGoal(s,90),true);
  assert.equal(C.validate(s).daily.goal,90);
});

test('only fully elapsed task timers count and expired timers credit once on reload',()=>{
  const s=state(), end=noon(5);
  assert.equal(D.record(s,end),false);
  s.timer=C.toggle(C.timer(5),end-300000);
  assert.equal(D.record(s,end-1),false);
  s.tasks[0].kind='break';
  assert.equal(D.record(s,end),false);
  s.tasks[0].kind='task';
  assert.equal(D.record(s,noon(6)),true);
  const loaded=C.validate(JSON.parse(JSON.stringify(s)));
  assert.equal(D.record(loaded,noon(6)),false);
  loaded.timer=C.settle(loaded.timer,noon(6));
  assert.equal(D.record(loaded,noon(6)),false);
  assert.deepEqual(loaded.daily.days,[{date:'2026-12-05',minutes:5,sessions:1}]);
  assert.equal(D.summary(loaded,new Date(noon(6))).today.minutes,0);
  assert.equal(JSON.stringify(s.daily).includes('Example'),false);
});

test('weekly totals, daily counts and streaks follow local dates across year boundaries',()=>{
  const s=state();
  for(const d of [23,29,30,31,32])finish(s,20,noon(d));
  finish(s,5,noon(32)+300000);
  const stats=D.summary(s,new Date(noon(32)));
  assert.equal(stats.today.date,'2027-01-01');
  assert.equal(stats.today.minutes,25);
  assert.equal(stats.today.sessions,2);
  assert.equal(stats.streak,4);
  assert.equal(stats.minutes,85);
  assert.equal(stats.sessions,5);
  assert.equal(stats.week.length,7);
  assert.equal(stats.older,true);
  assert.equal(D.summary(s,new Date(noon(32)),1).minutes,20);
  assert.equal(D.summary(s,new Date(noon(33))).streak,4);
  assert.equal(D.summary(s,new Date(noon(34))).streak,0);
});

test('progress validation checks dates, count limits and duplicate days and never runs getters',()=>{
  const s=state();
  finish(s,25,noon(22));
  const stats=s.daily;
  assert.notEqual(C.validate(s).daily.days[0],stats.days[0]);
  const check=patch=>assert.throws(()=>C.validate({...s,daily:{...stats,...patch}}),TypeError);
  for(const goal of [0,1441,null,3.2])check({goal});
  check({lastEnd:-1});check({unexpected:1});
  check({days:Array(367).fill(stats.days[0])});
  check({days:[stats.days[0],stats.days[0]]});
  for(const patch of [{date:'2025-02-29'},{date:'2025-1-01'},{sessions:0},{minutes:1500},{sessions:26},{text:'no'}]){
    check({days:[{...stats.days[0],...patch}]});
  }
  let ran=false;
  Object.defineProperty(s,'daily',{get(){ran=true;}});
  assert.throws(()=>C.validate(s),TypeError);
  assert.equal(ran,false);
});

test('progress records are bounded to 366 active days and still import cleanly',()=>{
  const s=state();
  for(let i=0;i<370;i++)finish(s,25,noon(i));
  const restored=C.validate(s);
  assert.equal(restored.daily.days.length,366);
  assert.equal(D.summary(restored,new Date(noon(369))).streak,366);
});

test('Done early counts only focused seconds, including resumed timers, once',()=>{
  const s=state(), start=noon(5);
  s.timer=C.toggle(s.timer,start);
  s.timer=C.toggle(s.timer,start+300000);
  s.timer=C.toggle(s.timer,start+480000);
  assert.equal(D.partial(s,start+780900),true);
  assert.equal(D.partial(s,start+850000),false);
  assert.equal(D.record(s,start+1900000),false);
  const loaded=C.validate(s);
  const stats=D.summary(loaded,new Date(start));
  assert.equal(stats.today.partialSec,600);
  assert.equal(stats.minutes,10);
  assert.equal(stats.sessions,0);
  assert.equal(stats.streak,0);
  assert.deepEqual(s.daily.days,[{date:'2026-12-05',minutes:0,sessions:0,partialSec:600}]);
  finish(loaded,25,start+1900000);
  const combined=D.summary(C.validate(loaded),new Date(start));
  assert.equal(combined.today.minutes,35);
  assert.equal(combined.today.sessions,1);
  assert.equal(combined.streak,1);
});

test('breaks, unstarted clocks and subsecond taps earn no early credit',()=>{
  const s=state(), start=noon(6);
  assert.equal(D.partial(s,start),false);
  s.timer=C.toggle(s.timer,start);
  assert.equal(D.partial(s,start+900),false);
  s.tasks[0].kind='break';
  assert.equal(D.partial(s,start+70000),false);
  assert.equal(s.daily,undefined);
});

test('a late Done between ticks counts as a full timer just once',()=>{
  const s=state(), start=noon(6);
  s.timer=C.toggle(s.timer,start);
  assert.equal(D.partial(s,start+1500000),true);
  assert.equal(D.record(s,start+1500010),false);
  assert.deepEqual(s.daily.days,[{date:'2026-12-06',minutes:25,sessions:1}]);
});

test('short efforts accumulate across dates but never manufacture a streak',()=>{
  const s=state();
  finish(s,25,noon(4));
  for (const d of [5,6]){
    s.timer=C.toggle(C.timer(),noon(d));
    s.timer=C.toggle(s.timer,noon(d)+35000);
    assert.ok(D.partial(s,noon(d)+660000));
  }
  finish(s,25,noon(7));
  const stats=D.summary(C.validate(s),new Date(noon(7)));
  assert.equal(stats.partialSec,70);
  assert.equal(stats.minutes,51);
  assert.equal(stats.sessions,2);
  assert.equal(stats.streak,1);
  assert.equal(D.summary(s,new Date(noon(6))).streak,0);
});

test('backups reject forged or impossible early time values',()=>{
  const s=state();
  finish(s,25,noon(5));
  const row=s.daily.days[0];
  for (const partialSec of [0,-5,1.2,'1',60000000,null]){
    row.partialSec=partialSec;
    assert.throws(()=>C.validate(s),TypeError);
  }
  let read=false;
  Object.defineProperty(row,'partialSec',{get(){read=true;return 20;},enumerable:true});
  assert.throws(()=>C.validate(s),TypeError);
  assert.equal(read,false);
});
