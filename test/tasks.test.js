'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core.js');
const T=require('../src/tasks.js');
const task=(extra={})=>({title:'Pack bag',step:'Take the blue book',minutes:15,kind:'task',...extra});
const fresh=(tasks=[task()])=>({version:1,lang:'en',tasks,done:[],ideas:[],note:'',timer:C.timer(15)});

test('legacy tasks and new task fields round trip without rewriting v1 data',()=>{
  const original=fresh([task(),task({repeat:'daily',priority:'high',due:'2028-02-29',series:1}),task({priority:'low'})]);
  const result=C.validate(JSON.parse(JSON.stringify(original)));
  assert.deepEqual(result,original);
  assert.notEqual(result.tasks[1],original.tasks[1]);
});
test('task validation rejects impossible dates, fabricated fields and accessors',()=>{
  for (const extra of [{priority:'highest'},{repeat:'sometimes'},{priority:'low',kind:'break'},
    {due:'2027-02-29'},{due:'2028-02-31'},{due:'2027-01-00'},{due:'0000-01-01'},{due:'01/02/26'},
    {series:1},{repeat:'daily',series:0},{repeat:'daily',series:501},{due:1},{repeat:[]},{random:1}]) {
    assert.throws(()=>C.validate(fresh([task(extra)])),TypeError);
  }
  let read=false;
  const bad=Object.defineProperty(task(),'due',{get(){read=true;return '2028-01-01';},enumerable:true});
  assert.throws(()=>C.validate(fresh([bad])),TypeError);
  assert.equal(read,false);
});
test('recurrences use calendar dates without backfilling missed days',()=>{
  const next=(repeat,due,today)=>T.nextDate({repeat,due},today);
  assert.equal(next('daily',undefined,'2028-02-28'),'2028-02-29');
  assert.equal(next('daily',undefined,'2028-12-31'),'2029-01-01');
  assert.equal(next('daily','2026-03-29','2026-03-27'),'2026-03-30');
  assert.equal(next('daily','2026-03-29','2026-10-25'),'2026-10-26');
  assert.equal(next('weekdays',undefined,'2026-12-25'),'2026-12-28');
  assert.equal(next('weekdays',undefined,'2026-12-26'),'2026-12-28');
  assert.equal(next('weekdays',undefined,'2026-12-27'),'2026-12-28');
  assert.equal(next('weekly','2026-12-18','2026-12-28'),'2027-01-01');
  assert.equal(next('weekly','2026-12-30','2026-12-28'),'2027-01-06');
  assert.equal(next('weekly',undefined,'2026-12-28'),'2027-01-04');
  assert.equal(next('daily','9999-12-31','2026-12-28'),null);
});
test('Done appends one dated occurrence, undo rolls back without duplicating',()=>{
  const state=fresh([task({repeat:'daily',priority:'high'}),task({title:'Read'})]);
  assert.ok(T.finish(state,'2028-02-28'));
  assert.equal(state.tasks[0].title,'Read');
  assert.equal(state.tasks[1].due,'2028-02-29');
  assert.equal(state.tasks[1].priority,'high');
  const loaded=C.validate(state);
  T.undo(loaded,0);
  assert.equal(loaded.tasks.length,2);
  assert.equal(loaded.done.length,0);
  assert.equal(loaded.tasks[1].repeat,'daily');
  assert.equal(loaded.tasks[1].due,undefined);
  assert.deepEqual(C.validate(loaded),loaded);
});
test('undoing old completions never rewinds newer work or duplicates a series',()=>{
  const state=fresh([task({repeat:'weekly',due:'2026-12-28'})]);
  assert.ok(T.finish(state,'2026-12-28'));
  assert.ok(T.finish(state,'2027-01-04'));
  T.undo(state,0);
  assert.equal(state.tasks[0].due,'2027-01-11');
  assert.equal(state.tasks[1].repeat,undefined);
  assert.equal(state.tasks[1].series,undefined);
  T.undo(state,0);
  assert.equal(state.tasks[0].due,'2027-01-04');
  assert.deepEqual(C.validate(state),state);
});
test('undo leaves an independently edited task intact',()=>{
  const state=fresh([task({repeat:'daily'})]);
  T.finish(state,'2026-12-28');
  state.tasks[0]=task({title:'Updated',repeat:'weekly'});
  T.undo(state,0);
  assert.equal(state.tasks[0].title,'Updated');
  assert.equal(state.tasks[1].repeat,undefined);
});
test('combined task cap never discards data or creates invalid backups',()=>{
  const state=fresh([task({repeat:'daily'})]);
  state.done=Array.from({length:499},()=>task());
  const original=JSON.stringify(state);
  assert.equal(T.finish(state,'2026-12-28'),false);
  assert.equal(JSON.stringify(state),original);
  delete state.tasks[0].repeat;
  assert.ok(T.finish(state));
  assert.equal(C.validate(state).done.length,500);
});
test('text and filters combine without changing queue position or contents',()=>{
  const job=Object.freeze(task({priority:'high',due:'2026-12-28',repeat:'daily'}));
  const m=(q,what,when='2026-12-28')=>T.matches(job,q,what,when);
  assert.ok(m('BLUE','important'));
  assert.ok(m(' bag ','today'));
  assert.ok(m('','repeatOnly'));
  assert.ok(m('','upcoming','2026-12-27'));
  assert.ok(m('','overdue','2026-12-29'));
  assert.equal(m('','overdue'),false);
  assert.equal(m('missing','today'),false);
  assert.equal(T.matches(task(),'','overdue','2026-12-29'),false);
});

test('subtasks are searchable, portable and independent for recurring tasks',()=>{
  const checks=[{label:'Find the blue jacket',done:true},{label:'Fold it',done:false}];
  const s=fresh([task({checks,repeat:'daily'})]);
  assert.equal(T.matches(s.tasks[0],'JACKET','all'),true);
  const copy=C.validate(s);
  assert.deepEqual(copy.tasks[0].checks,checks);
  assert.notEqual(copy.tasks[0].checks[0],checks[0]);
  assert.ok(T.finish(copy,'2026-12-28'));
  assert.ok(copy.tasks[0].checks.every(c=>!c.done));
  assert.deepEqual(copy.done[0].checks,checks);
  T.undo(copy,0);
  assert.equal(copy.tasks.length,1);
  assert.deepEqual(copy.tasks[0].checks,checks);
  T.finish(copy,'2026-12-28');
  copy.tasks[0].checks[1].done=true;
  T.undo(copy,0);
  assert.equal(copy.tasks.length,2);
  assert.equal(copy.tasks[0].checks[1].done,true);
  assert.deepEqual(C.validate(copy).tasks[1].checks,checks);
});

test('invalid checklist entries are rejected without invoking accessors',()=>{
  const valid={label:'First',done:true};
  let read=false;
  const bad={get label(){read=true;return 'Study';},done:true};
  for (const checks of [null,[],[bad],[{...valid,done:1}],[{...valid,label:' '}],
    [{...valid,label:'x'.repeat(101)}],[{...valid,extra:1}],Array(13).fill(valid)]){
    assert.throws(()=>C.validate(fresh([task({checks})])),TypeError);
  }
  assert.equal(read,false);
  assert.throws(()=>C.validate(fresh([task({kind:'break',checks:[valid]})])),TypeError);
});

test('early Done only records time if the task can be completed',()=>{
  const s=fresh([task({repeat:'daily'})]);
  s.done=Array.from({length:499},()=>task());
  const start=+new Date(2026,11,28,12);
  s.timer=C.toggle(s.timer,start);
  assert.equal(T.finish(s,'2026-12-28',start+60000),false);
  assert.equal(s.daily,undefined);
  s.done.pop();
  assert.ok(T.finish(s,'2026-12-28',start+90000));
  assert.equal(C.validate(s).daily.days[0].partialSec,90);
});

test('linked task UUIDs survive round trips without leaking onto new dates',()=>{
  const uid='00000000-0000-4000-8000-000000000001';
  const s=fresh([task({uid,repeat:'daily'})]);
  assert.deepEqual(C.validate(s),s);
  assert.equal(C.validate(fresh([task({kind:'break',uid})])).tasks[0].uid,uid);
  assert.ok(T.finish(s,'2026-12-28'));
  assert.equal(s.tasks[0].uid,undefined);
  assert.equal(s.done[0].uid,uid);
  assert.deepEqual(C.validate(s),s);
  T.undo(s,0);
  assert.equal(s.tasks[0].uid,uid);
  for (const uid of [null,'','x'.repeat(36),'01234567-0000-4000-1000-000000000001']){
    assert.throws(()=>C.validate(fresh([task({uid})])),TypeError);
  }
  assert.throws(()=>C.validate(fresh([task({uid}),task({uid})])),TypeError);
});
