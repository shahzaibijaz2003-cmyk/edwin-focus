'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {calendar}=require('../scripts/google.js');
const vm=require('node:vm');
const {link}=calendar();
test('a calendar draft is one explicitly selected row, safely encoded',()=>{
  const row={from:1430,to:1460,name:'PPL & اردو #1?&guests=foo',note:'private'};
  const url=new URL(link(row,'2026-12-31'));
  assert.equal(url.origin,'https://calendar.google.com');
  assert.equal(url.pathname,'/calendar/r/eventedit');
  assert.deepEqual([...url.searchParams.keys()],['action','dates','text','stz','etz']);
  assert.equal(url.searchParams.get('text'),row.name);
  assert.equal(url.searchParams.get('action'),'TEMPLATE');
  assert.equal(url.searchParams.get('stz'),Intl.DateTimeFormat().resolvedOptions().timeZone);
  assert.equal(url.searchParams.get('etz'),url.searchParams.get('stz'));
  const stamp=d=>new Date(d).toISOString().slice(0,19).replace(/[-:]/g,'')+'Z';
  assert.equal(url.searchParams.get('dates'),stamp('2026-12-31T23:50:00')+'/'+stamp('2027-01-01T00:20:00'));
});
test('calendar rejects invalid dates, reversed spans and overflow',()=>{
  for(const [from,to,day] of [[0,0,'2026-10-10'],[0,15,'2026-02-29'],[0,2000,'9999-12-31'],[-1,10,'2026-05-01']])
    assert.throws(()=>link({from,to,name:'Read'},day),RangeError);
});
test('hosted script exports a draft only after explicit user action',()=>{
  const calls=[],nodes={};
  const ctx={URLSearchParams,Option:class{},EdwinPlan:require('../src/planner.js'),
    window:{open:(...args)=>calls.push(args)},document:{
      getElementById:id=>nodes[id],createElement:tag=>nodes[tag]={append(){},style:{},setAttribute(){}}
    }};
  const api=vm.runInNewContext('('+calendar.toString()+')()',ctx);
  nodes.usePlan={append(){}};
  api.render([{name:'Secret',from:100,to:120},{name:'Review',from:120,to:135}],'2026-12-28','ur');
  assert.equal(calls.length,0);
  nodes.select.selectedIndex=1;
  nodes.button.onclick();
  assert.equal(calls.length,1);
  assert.equal(new URL(calls[0][0]).searchParams.get('text'),'Review');
  assert.equal(calls[0][2],'noopener,noreferrer');
});
