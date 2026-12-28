'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core.js'),D=require('../src/daily.js'),T=require('../src/tasks.js'),I=require('../src/insights.js');
const task=(extra={})=>({kind:'task',title:'Map revision',minutes:30,step:'',project:'PPL',...extra});
const fresh=(item=task())=>({version:1,lang:'en',tasks:[item],done:[],ideas:[],note:'',timer:C.timer(30)});
const roundTrip=state=>C.validate(JSON.parse(JSON.stringify(state)));
const noon=day=>+new Date(2026,11,day,12);
function finishSession(state,day,minutes=30){
  const end=noon(day);
  state.timer=C.toggle(C.timer(minutes),end-minutes*60000);
  assert.ok(D.record(state,end));
  state.timer=C.settle(state.timer,end);
}

test('repeating projects keep their labels, with independent timer records',()=>{
  let state=fresh(task({repeat:'daily'}));
  finishSession(state,27);
  state.timer=C.toggle(state.timer,noon(28));
  assert.ok(T.finish(state,'2026-12-28',noon(28)+600000));
  state=roundTrip(state);
  assert.equal(state.done[0].focusedSec,2400);
  assert.equal(state.done[0].finishedOn,'2026-12-28');
  assert.equal(state.tasks[0].focusedSec,undefined);
  assert.equal(state.tasks[0].project,'PPL');
  assert.equal(T.matches(state.tasks[0],'ppl','all'),true);
  const [project]=I.projects(state);
  assert.equal(project.tracked,2400);
  assert.equal(project.planned,60);
  assert.equal(I.suggest(state,'ppl','Map revision').minutes,40);
  T.undo(state,0);
  assert.equal(state.tasks.length,1);
  assert.equal(state.tasks[0].finishedOn,undefined);
  assert.equal(state.tasks[0].focusedSec,2400);
  assert.deepEqual(roundTrip(state),state);
  assert.equal(I.suggest(state,'ppl','Map revision'),null);
});

test('undo preserves focused time and does not overwrite the next project',()=>{
  const s=fresh(task({repeat:'daily'}));
  finishSession(s,26);
  T.finish(s,'2026-12-26',noon(26));
  finishSession(s,27);
  T.undo(s,0);
  assert.equal(s.tasks.length,2);
  assert.equal(I.projects(s)[0].tracked,3600);
  assert.equal(s.tasks[1].repeat,undefined);
  assert.deepEqual(roundTrip(s),s);
});

test('project time recommendation uses measured, same-title medians without inventing time',()=>{
  const s=fresh();
  s.done=[task(),task({focusedSec:601}),task({focusedSec:600}),task({focusedSec:60000}),
    task({title:'Different',focusedSec:300}),task({project:'Writing',focusedSec:420})];
  assert.deepEqual(I.suggest(s,'ppl','Map revision'),{minutes:11,samples:3,same:true});
  assert.deepEqual(I.suggest(s,'PPL','Other'),{minutes:11,samples:4});
  assert.equal(I.suggest(s,'Writing','Novel').minutes,7);
  assert.equal(I.suggest(s,'Unknown','Map revision'),null);
  assert.equal(I.projects(s).length,2);
  assert.equal(I.typical([task()]),null);
  assert.equal(I.typical(Array.from({length:20},(_,i)=>task({focusedSec:60*(i+1)}))).minutes,16);
  assert.equal(I.typical([task({focusedSec:90000})]).minutes,1440);
});

test('review compares local seven day windows, not lifetime totals',()=>{
  const s=fresh();
  for(const n of [20,21,22,27,28])finishSession(s,n);
  D.setGoal(s,30);
  T.finish(s,'2026-12-28',noon(28));
  I.log(s,'phone','Last week',noon(21));I.log(s,'phone','Example',noon(26));
  I.log(s,'noise','',noon(27));I.log(s,'noise','',noon(28));
  I.log(s,'mind','Future entry',noon(29));
  assert.deepEqual(I.review(roundTrip(s),new Date(noon(28))),{
    start:'2026-12-22',end:'2026-12-28',active:3,met:3,done:1,
    seconds:5400,previous:3600,goal:30,best:'2026-12-28',
    interruptions:3,reason:'noise',frequency:2
  });
});

test('milestones use best consecutive session dates, excluding breaks and early sessions',()=>{
  const s=fresh();
  for(const day of [30,31,32,36])finishSession(s,day,10);
  s.timer=C.toggle(C.timer(25),noon(37));
  assert.ok(D.partial(s,noon(37)+1200000));
  assert.deepEqual(I.milestones(s).map(b=>b.value),[4,60,3,4]);
  assert.equal(I.milestones(s).filter(b=>b.value>=b.goal).length,3);
  assert.equal(I.milestones(fresh()).filter(b=>b.value>=b.goal).length,0);
});

test('journal rolls at 200, survives backup and rejects unknown records safely',()=>{
  const s=fresh();
  for(let i=0;i<201;i++)I.log(s,'noise',String(i),noon(28)+i);
  const copy=roundTrip(s);
  assert.equal(copy.insights.journal.length,200);
  assert.equal(copy.insights.journal[0].note,'1');
  copy.insights.journal[0].note='Changed';
  assert.equal(s.insights.journal[0].note,'1');
  let read=false;
  const row=s.insights.journal[0];
  const getter={...row,get note(){read=true;return 'bad';}};
  for(const journal of [[getter],[{...row,at:-1}],[{...row,extra:1}],[{...row,reason:'toString'}],[{...row,reason:'bad'}],
      [{...row,note:'x'.repeat(181)}],[{...row,note:3}],Array(1),Array(201).fill(row)]){
    assert.throws(()=>C.validate({...s,insights:{journal}}),TypeError);
  }
  assert.equal(read,false);
});

test('project restore rejects invalid names, data on breaks, unfinished dates and fabricated time',()=>{
  for(const patch of [{project:' '},{project:'\na'},{project:'x'.repeat(41)},{project:0},{kind:'break'},
      {focusedSec:0},{focusedSec:1.2},{focusedSec:Infinity},{finishedOn:'2026-12-28'}]){
    assert.throws(()=>C.validate(fresh(task(patch))),TypeError);
  }
  const done=[task({finishedOn:'2026-02-29'})];
  assert.throws(()=>C.validate({...fresh(),done}),TypeError);
});
