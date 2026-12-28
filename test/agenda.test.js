'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const A=require('../src/agenda.js'), C=require('../src/core.js'), S=require('../src/shifts.js');
const {parse}=require('../scripts/voice.js').voice();
const M=60000, day='2028-02-29', start=+new Date(day+'T14:20'), end=start+60*M;
const sample=()=>[{title:'Inbox',minutes:20,priority:'low'},{title:'Study',minutes:20,priority:'high'},{title:'Write',minutes:15}]
  .map(t=>({...t,step:'',kind:'task'}));
const defaultRun={start,end,gap:5,day};
const shifts=S.makeShifts({title:'Work',date:day,from:'16:00',to:'22:00',travel:60});
const uid=()=>require('node:crypto').randomUUID();
test('a late start fits 20 + 5 + 15 before the commute, defers email and keeps task identity',()=>{
  const tasks=sample(),s={tasks,done:[],lang:'en',version:1,ideas:[],timer:C.timer(20),note:'',agenda:{slots:[],shifts}};
  const {slots,deferred}=A.propose({...defaultRun,tasks,busy:S.busy(shifts,start,end)});
  assert.deepEqual(slots.map(r=>[r.i,(r.end-r.start)/M]),[[1,20],[null,5],[2,15]]);
  assert.deepEqual(deferred,[0]);
  assert.equal(slots.at(-1).end,start+40*M);
  A.use(s,slots,uid);
  assert.deepEqual(s.tasks.map(t=>t.title),['Study','Write','Inbox']);
  assert.equal(s.tasks[0],tasks[1]);
  assert.equal(s.agenda.slots[2].uid,tasks[2].uid);
  assert.deepEqual(C.validate(JSON.parse(JSON.stringify(s))),s);
});
test('calendar blocks are clipped, rounded out, merged and never allocated as a break',()=>{
  const busy=[{start:start-M,end:start+3*M+50},{start:start+10*M,end:start+15*M},{start:start+9*M,end:start+11*M}];
  assert.deepEqual(A.free(start,end,busy),[{start:start+4*M,end:start+9*M},{start:start+15*M,end}]);
  const {slots}=A.propose({...defaultRun,tasks:sample(),busy});
  for(const s of slots)for(const b of busy)assert.ok(s.end<=b.start||s.start>=b.end);
  assert.throws(()=>A.propose({...defaultRun,tasks:[],end:start}));
});
test('paused task comes first and retains its exact timer, skipped tasks are not planned',()=>{
  const tasks=sample(),timer=C.toggle(C.toggle(C.timer(20),start),start+12*M+900);
  const state={tasks,timer,agenda:{slots:[],shifts:[]}};
  const {slots}=A.propose({...defaultRun,tasks,pin:Math.ceil(timer.left/M),skip:[2]});
  assert.equal(slots[0].i,0);
  assert.equal(slots[0].end,start+8*M);
  assert.ok(slots.every(s=>s.i!==2));
  A.use(state,slots,uid);
  assert.equal(state.timer.left,8*M-900);
  assert.equal(state.tasks[0].minutes,20);
  assert.deepEqual(A.propose({...defaultRun,tasks,pin:65}).slots,[]);
});
test('only a single explicitly linked one-off alert is eligible for a move',()=>{
  const tasks=sample();tasks.forEach(t=>t.uid=uid());
  const slots=A.propose({...defaultRun,tasks}).slots;
  const alert={title:'Read',at:start+80*M,id:uid(),taskUid:tasks[1].uid};
  const items=[alert,{...alert,taskUid:undefined},{...alert,seriesId:uid(),taskUid:tasks[2].uid}];
  assert.deepEqual(A.moves(slots,tasks,items),[{title:'Read',id:alert.id,from:alert.at,at:start}]);
  assert.deepEqual(A.moves(slots,tasks,[...items,{...alert,id:uid()}]),[]);
});
test('import refuses duplicate ids, overlapping time, extra fields and non-data slots',()=>{
  const a={start,end,uid:uid()},b={start:end,end:end+M,uid:a.uid};
  for(const slots of [[a,b],[a,a],[{...a,end:start}],[{...a,x:2}],[{...a,uid:'bad'}],new Array(2)])assert.throws(()=>A.validate({shifts,slots}));
  let called=false;
  const rows=[];Object.defineProperty(rows,0,{enumerable:true,get(){called=true;return a;}});
  assert.throws(()=>A.validate({shifts,slots:rows}));
  assert.equal(called,false);
});
test('new bilingual command drafts keep date, project, time or reminder phrase',()=>{
  assert.equal(parse('Mere paas 40 minute hain').minutes,40);
  assert.equal(parse('Replan my day for 40 minutes').kind,'replan');
  assert.equal(parse('Har Jumma raat 9 baje Ammi ko call').kind,'phrase');
  assert.equal(parse('Every Friday at 9 pm call home').kind,'phrase');
  assert.deepEqual(parse('Add task Revise for 20 minutes tomorrow #Study'),{kind:'task',text:'Revise',minutes:20,offset:1,project:'Study'});
  assert.deepEqual(parse('Kaam banao kal likhai 20 minute #Novel'),{kind:'task',text:'likhai',minutes:20,offset:1,project:'Novel'});
  assert.equal(parse('Replan my day for 0 minutes'),null);
});
