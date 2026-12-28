'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('../src/shifts.js');

const minute=60000;
const entry={title:'Closing',date:'2027-01-31',from:'21:00',to:'03:00',travel:60};
const calendar=(...events)=>[
  'BEGIN:VCALENDAR','VERSION:2.0',
  ...events.flatMap(event=>['BEGIN:VEVENT',...event,'END:VEVENT']),
  'END:VCALENDAR',''
].join('\r\n');
const dt=['DTSTART:20270131T230000Z','DTEND:20270201T010000Z'];

test('overnight shifts reserve a real commute each way and touch adjacent free windows safely',()=>{
  const shifts=S.makeShifts(entry);
  const a=+new Date(2027,0,31,20), b=+new Date(2027,1,1,4);
  assert.deepEqual(S.busy(shifts,a,b),[{title:'Closing',start:a,end:b}]);
  assert.deepEqual(S.busy(shifts,a-100,a),[]);
  assert.deepEqual(S.busy(shifts,b,b+1),[]);
  assert.deepEqual(S.busy(shifts,b,a),[]);
  assert.equal(S.busy(shifts,a+10,a+20).length,1);
});
test('weekly shift dates follow local clock across daylight saving changes',()=>{
  const prev=process.env.TZ;
  try{
    process.env.TZ='Europe/Dublin';
    const shifts=S.makeShifts({...entry,date:'2027-03-26',weeks:3});
    assert.equal(shifts.length,3);
    assert.deepEqual(shifts.map(s=>new Date(s.start).getHours()),[21,21,21]);
    assert.equal((shifts[1].start-shifts[0].start)/(60*minute),167);
    assert.throws(()=>S.makeShifts({...entry,date:'2027-03-28',from:'01:30'}),/timezone/);
    assert.throws(()=>S.makeShifts({...entry,date:'2027-10-31',from:'01:30'}),/timezone/);
  }finally{if(prev===undefined)delete process.env.TZ;else process.env.TZ=prev;}
});
test('invalid shifts and malformed or hostile backups are rejected',()=>{
  for(const opt of [{from:'03:00'},{from:'24:00'},{title:' '},{title:'a\nb'},{date:'2027-02-29'},
    {weeks:0},{weeks:13},{weeks:1.5},{travel:361},{travel:-1},{travel:'0'}]){
    assert.throws(()=>S.makeShifts({...entry,...opt}));
  }
  const [shift]=S.makeShifts(entry);
  for(const bad of [{...shift,other:0},{...shift,kind:'calendar'},{...shift,title:'a'.repeat(81)},
    {...shift,end:shift.start},{...shift,start:NaN},{...shift,travel:0.1},{...shift,kind:'constructor'}]){
    assert.throws(()=>S.validate([bad]));
  }
  assert.throws(()=>S.validate(Array(301).fill(shift)));
  assert.throws(()=>S.validate(new Array(2)));
  let called=false;
  const unsafe=Object.defineProperty({...shift},'travel',{get(){called=true;return 0;}});
  assert.throws(()=>S.validate([unsafe]));assert.equal(called,false);
  assert.notEqual(S.validate([shift])[0],shift);
});
test('calendar reads only busy times, omitting event names, people, descriptions, URLs and alarms',()=>{
  const {events,skipped}=S.readCalendar(calendar([...dt,'SUMMARY:Confidential','ATTENDEE:mailto:example@example.org',
    'DESCRIPTION:Private',' continued','BEGIN:VALARM','TRIGGER:-PT15M','ACTION:DISPLAY','END:VALARM'],
    [...dt,'STATUS:CANCELLED'],[...dt,'TRANSP:TRANSPARENT'],dt));
  assert.deepEqual(events,[{kind:'calendar',title:'',travel:0,start:Date.parse('2027-01-31T23:00Z'),end:Date.parse('2027-02-01T01:00Z')}]);
  assert.equal(skipped.free,2);
  assert.equal(skipped.duplicate,1);
});
test('IANA time zones, UTC, floating and all-day events use exclusive end dates',()=>{
  const data=S.readCalendar(calendar(
    ['DTSTART;TZID=Asia/Karachi:20270130T120000','DTEND;TZID="Asia/Karachi":20270130T13',' 0000'],
    ['DTSTART:20270204T100000','DTEND:20270204T110000'],
    ['DTSTART;VALUE=DATE:20270206'],['DTSTART;VALUE=DATE:20270208','DTEND;VALUE=DATE:20270210']
  ));
  assert.equal(data.events.length,4);
  assert.equal(data.events[0].start,Date.parse('2027-01-30T07:00Z'));
  assert.equal(data.events[0].end,Date.parse('2027-01-30T08:00Z'));
  assert.equal(data.events[1].start,+new Date(2027,1,4,10));
  assert.equal(data.events[2].end,+new Date(2027,1,7));
  assert.equal(data.events[3].end,+new Date(2027,1,10));
});
test('unsupported series, unknown zones and invalid events are counted, never guessed',()=>{
  const data=S.readCalendar(calendar([...dt,'RRULE:FREQ=DAILY'],[...dt,'RECURRENCE-ID:20270131T230000Z'],
    ['DTSTART;TZID=Unknown/Area:20270131T230000',dt[1]],
    ['DTSTART;TZID=Europe/Dublin:20270328T013000','DTEND:20270328T030000Z'],
    ['DTSTART:20270230T120000Z',dt[1]],['DTSTART:20270131T230000Z'],[...dt,dt[0]],
    [dt[0],'DTEND:20270131T180000Z']));
  assert.deepEqual(data.events,[]);
  assert.deepEqual(data.skipped,{timezone:2,repeat:2,invalid:4,free:0,duplicate:0});
  for(const bad of ['no calendar',calendar(),'BEGIN:VCALENDAR\nBEGIN:VEVENT',calendar(dt).replace('VERSION:2.0','METHOD:CANCEL'),
    'x'.repeat(1048577)])assert.throws(()=>S.readCalendar(bad));
});
test('calendar export includes shift names with commute reserved and excludes imported events',()=>{
  const rows=S.makeShifts({...entry,title:'Dublin, office; A\\B '+ '🗓'.repeat(20),weeks:2});
  const imported=S.readCalendar(calendar(dt)).events;
  const result=S.toCalendar([...rows,...imported]);
  for(const line of result.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75);
  assert.ok(result.includes('Dublin\\, office\\; A\\\\B'));
  const roundtrip=S.readCalendar(result);
  assert.deepEqual(roundtrip.events.map(e=>[e.start,e.end]),rows.map(e=>[e.start-60*minute,e.end+60*minute]));
  assert.throws(()=>S.toCalendar(imported));
});

test('shift UI confirms changes, saves new rows, previews imports and invalidates drafts on restore',async()=>{
  // Small DOM double for the portable file. No network, disk, live account or calendar access.
  class Element {
    constructor(tag){this.tag=tag;this.children=[];this.classList={toggle(){}};}
    append(...items){this.children.push(...items);}
    replaceChildren(...items){this.children=items;}
    get childElementCount(){return this.children.length;}
    setAttribute(){}
    checkValidity(){return true;}
    focus(){}
    querySelector(tag){return this.nodes().find(e=>e.tag===tag);}
    nodes(){return [this,...this.children.flatMap(n=>n instanceof Element?n.nodes():[])];}
  }
  const host=new Element('div');
  const doc=global.document,accept=global.confirm;
  const get=fn=>host.nodes().find(fn);
  const el=id=>get(e=>e.id===id);
  const byClass=name=>get(e=>e.className===name);
  const make=()=>({lang:'en',agenda:{shifts:[]}});
  let state=make(),saves=0,changes=0;
  try{
    global.document={getElementById:()=>host,createElement:tag=>new Element(tag)};
    global.confirm=()=>true;
    const component=S.mount({getState:()=>state,save:()=>saves++,changed:()=>changes++,localDate:()=>'2099-12-30'});
    component.render();
    el('shift-add').onclick();
    el('shift-start').value='21:00';el('shift-end').value='03:00';el('shift-weeks').value='2';
    el('shift-travel').value='60';
    const submit=()=>byClass('sh-form').onsubmit({preventDefault(){}});
    submit();
    assert.equal(state.agenda.shifts.length,2);
    byClass('sh-tools').children[0].onclick();
    el('shift-title').value='Evening';
    submit();
    assert.equal(state.agenda.shifts.filter(x=>x.title==='Evening').length,1);
    byClass('sh-tools').children[1].onclick();
    assert.equal(state.agenda.shifts.length,1);
    const upload=el('shift-file');
    upload.files=[{size:270,text:async()=>calendar(['DTSTART:20991229T110000Z','DTEND:20991229T120000Z','SUMMARY:Private'])}];
    await upload.onchange();
    assert.equal(state.agenda.shifts.length,1);
    const picks=byClass('sh-picks');
    picks.querySelector('input').checked=true;
    picks.onchange();
    get(e=>e.textContent?.startsWith('Add selected')).onclick();
    assert.equal(state.agenda.shifts.length,2);
    assert.ok(!JSON.stringify(state).includes('Private'));
    assert.equal(changes,4);assert.equal(saves,4);
    let resolve;
    const slow=el('shift-file');
    slow.files=[{size:270,text:()=>new Promise(r=>resolve=r)}];
    const reading=slow.onchange();
    state=make();state.lang='ur';component.render();
    resolve(calendar(['DTSTART:20991229T110000Z','DTEND:20991229T120000Z']));
    await reading;
    assert.equal(byClass('sh-picks'),undefined);
    assert.equal(el('shift-add').textContent,'+ Shift jorein');
  }finally{global.document=doc;global.confirm=accept;}
});
