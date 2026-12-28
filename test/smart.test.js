'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('../src/smart.js');
test('plain-language notes become reviewable English and Roman Urdu drafts',()=>{
 assert.deepEqual(S.parse('Edwin, 45 minutes for revision and writing'),{total:45,names:['revision','writing']});
 assert.deepEqual(S.parse('Mere paas 90 minute hain. PPL, likhai aur lunch'),{total:90,names:['PPL','likhai','lunch']});
 assert.deepEqual(S.parse('2 hours: Read, check mail'),{total:120,names:['Read','check mail']});
 assert.deepEqual(S.parse('Write a reply for 30 minutes.'),{total:30,names:['Write a reply']});
 assert.deepEqual(S.parse('1 hour 30 minutes for study and lunch'),{total:90,names:['study','lunch']});
 assert.deepEqual(S.parse('Mere paas 1 ghanta aur 5 minute'),{total:65,names:[]});
 assert.deepEqual(S.parse('35 min'),{total:35,names:[]});
 assert.deepEqual(S.parse('Reply, read'),{total:null,names:['Reply','read']});
});
test('queue proposals respect remaining minutes, deadlines, priority and the original queue',()=>{
 const task=(title,minutes,priority,due)=>Object.freeze({title,kind:'task',minutes,priority,due});
 const tasks=Object.freeze([task('Later',10,'low'),task('Study',15,'high'),task('Today',20,'low','2026-12-28'),task('Long',75,'high','2026-12-27'),{kind:'break',minutes:1}]);
 const picks=S.rank(tasks,'2026-12-28',40,5);
 assert.deepEqual(picks.map(x=>x.title),['Today','Study']);
 const rows=S.timed('23:35',5,picks);
 assert.deepEqual(rows.map(r=>[r.to,r.minutes,r.rest]),[[1435,20,false],[1440,5,true],[1455,15,false]]);
 assert.equal(tasks[0].title,'Later');
 assert.deepEqual(S.rank(tasks,'2026-12-28',9,0),[]);
 assert.deepEqual(S.rank(tasks,'2026-12-28',55,-1),[]);
});
test('model output is bounded and validated, sessions released on failure',async t=>{
 let raw='{"total":60,"names":["Read"]}',released=0;
 const model={availability:async()=>'available',create:async()=>({prompt:async()=>raw,destroy:()=>released++})};
 globalThis.LanguageModel=model;
 t.after(()=>delete globalThis.LanguageModel);
 assert.deepEqual(await S.ai('Test',60),JSON.parse(raw));
 for(const result of [null,{total:1441,names:['test']},{total:1,names:['a\nb']},{total:4,names:[]},{total:5,names:[false]}]){
   raw=JSON.stringify(result);await assert.rejects(S.ai('test',90));
 }
 assert.equal(released,6);
 model.availability=async()=>'downloadable';
 await assert.rejects(S.ai('test',90),/unsupported/);
});
