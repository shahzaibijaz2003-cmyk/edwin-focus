'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {runInNewContext} = require('node:vm');
const {createPlan,toIcs} = require('../src/planner.js');
const {calendarAlerts} = require('../scripts/calendar-alerts.js');

const calendar = names => toIcs(createPlan('23:50', 60, 5, names).filter(r=>!r.rest), '2028-02-29');
const unfold = text => text.replace(/\r\n[ \t]/g, '');
const alarms = text => [...unfold(text).matchAll(/^BEGIN:VALARM\r\n([\s\S]*?)^END:VALARM\r\n/gm)].map(m=>m[1]);

test('one exact-start display alarm per event, preserving local times, IDs and duplicate task names',()=>{
  const input = calendar(['Read','Read','Break']);
  const result = calendarAlerts(input);
  assert.deepEqual(alarms(result),['Read','Read','Break'].map(
    title=>'ACTION:DISPLAY\r\nTRIGGER:PT0S\r\nDESCRIPTION:'+title+'\r\n'));
  assert.equal(result.replace(/BEGIN:VALARM\r\n[\s\S]*?END:VALARM\r\n/g,''),input);
  assert.match(result,/DTSTART:20280301T001200/);
  assert.equal(calendarAlerts(result),result);
  const duplicate = result.replace('END:VALARM\r\n', 'END:VALARM\r\nBEGIN:VALARM\r\nACTION:AUDIO\r\nTRIGGER:-PT5M\r\nEND:VALARM\r\n');
  assert.equal(calendarAlerts(duplicate),result);
});

test('description preserves escaped punctuation and cannot turn a task into extra alarm properties',()=>{
  const input=calendar(['A\\B,C;D\r\nEND:VALARM\rACTION:EMAIL\nBEGIN:VEVENT\u2028next']);
  const result=calendarAlerts(input);
  assert.deepEqual(alarms(result),[
    'ACTION:DISPLAY\r\nTRIGGER:PT0S\r\nDESCRIPTION:A\\\\B\\,C\\;D\\nEND:VALARM\\nACTION:EMAIL\\nBEGIN:VEVENT\\nnext\r\n'
  ]);
  assert.doesNotMatch(result,/^ACTION:EMAIL/m);
});

test('calendar uses CRLF and folds multilingual descriptions by byte length',()=>{
  const names=['x'.repeat(63)+' 🎯', 'قرضِ سکوت '.repeat(12).trim(), '🌍日é '.repeat(27)+'🌍'];
  const original=calendar(names);
  const result=calendarAlerts(original);
  assert.equal(calendarAlerts(original.replace(/\r\n/g,'\n').trimEnd()),result);
  assert.equal(calendarAlerts(original.replace(/\r\n /g,'\r\n\t')),result);
  assert.ok(result.endsWith('END:VCALENDAR\r\n'));
  assert.doesNotMatch(result.replace(/\r\n/g,''),/[\r\n]/);
  for (const line of result.split('\r\n')) {
    assert.ok(Buffer.byteLength(line)<=75);
    assert.equal(Buffer.from(line).toString('utf8'),line);
  }
  assert.deepEqual(alarms(result).map(x=>x.split('DESCRIPTION:')[1].slice(0,-2)), names);
});

test('the embedded function works without browser or Node helpers',()=>{
  const standalone=runInNewContext('('+calendarAlerts.toString()+')');
  const input=calendar(['Focus']);
  assert.equal(standalone(input),calendarAlerts(input));
});

test('rejects broken exports instead of creating orphan or ambiguous alarms',()=>{
  const input=calendar(['Read']);
  for (const broken of [
    null, '', input.replace('END:VEVENT',''), input.replace('DTSTART:','OTHER:'),
    input.replace('SUMMARY:Read',''), input.replace('SUMMARY:Read','SUMMARY:A\r\nSUMMARY:B'),
    input.replace('END:VEVENT','BEGIN:VALARM\r\nEND:VEVENT')
  ]) assert.throws(()=>calendarAlerts(broken),TypeError);
});
