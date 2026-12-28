'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {week,validate,mark,putNote}=require('../src/routine.js');
test('weekly calendar spans Monday to Sunday across DST, year-end and leap day',()=>{
  const task={kind:'task',title:'Water plants',due:'2027-01-03'};
  const days=week('2027-01-03',[task,{kind:'task'},{kind:'break',due:'2027-01-03'}]);
  assert.equal(days[0].date,'2026-12-28');
  assert.deepEqual(days.at(-1),{date:'2027-01-03',due:[task]});
  assert.equal(week('2028-03-01',[])[1].date,'2028-02-29');
  assert.equal(week('2027-03-28',[])[0].date,'2027-03-22');
});
test('habit marks toggle independently, are ordered and reject invalid and future dates',()=>{
  const h={name:'Read',days:[]};
  const day='2026-12-29';
  for(const d of [day,'2026-12-30','2026-11-31','2026-12-28'])mark(h,d,day);
  assert.deepEqual(h.days,['2026-12-28',day]);
  mark(h,day,day);
  assert.deepEqual(h.days,['2026-12-28']);
  for(let i=0;i<380;i++)mark(h,new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10),day);
  assert.equal(h.days.length,366);
});
test('daily notes share a date, retain 30 entries and round-trip offline',()=>{
  const data={habits:[{name:'Read',days:['2026-12-29']}],notes:[]};
  for(let i=1;i<=31;i++)putNote(data,'2026-12-'+String(i).padStart(2,'0'),'am','Read');
  putNote(data,'2026-12-31','pm','Rest');
  assert.equal(data.notes.length,30);
  assert.equal(data.notes[0].date,'2026-12-02');
  assert.deepEqual(data.notes.at(-1),{date:'2026-12-31',am:'Read',pm:'Rest'});
  const copy=validate(data);
  assert.deepEqual(copy,data);
  copy.habits[0].days.pop();
  assert.equal(data.habits[0].days.length,1);
});
test('routine restore rejects malformed records, accessors and excess entries',()=>{
  const item={name:'Run',days:[]};
  for(const habits of [[{...item,name:' '}],[{...item,days:['2026-02-29']}],[item,item],
    [{...item,extra:1}],Array(1),Array(21).fill(item),[{get name(){throw Error('do not read');},days:[]}]])
    assert.throws(()=>validate({habits,notes:[]}),TypeError);
  const note={date:'2026-12-29',am:'',pm:''};
  for(const notes of [[note,note],[{...note,am:'a'.repeat(241)}],[{...note,date:'2026-09-31'}]])
    assert.throws(()=>validate({habits:[],notes}),TypeError);
});
