'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const { createPlan, clockLabel, toIcs } = require('../src/planner.js');

test('a classic browser script exposes the same API without Node or a network', () => {
  const context = {};
  runInNewContext(readFileSync(require.resolve('../src/planner.js'), 'utf8'), context);
  const api = context.EdwinPlan;
  assert.deepEqual(Object.keys(api).sort(), ['clockLabel', 'createPlan', 'toIcs']);
  const rows = api.createPlan('08:00', 60, 0, ['Write']);
  assert.equal(api.clockLabel(rows[0].to), '09:00');
  assert.match(api.toIcs(rows, '2026-05-01'), /DTEND:20260501T090000\r\n/);
});

test('boundaries include breaks and extra minutes go to the first tasks', () => {
  const tasks = Object.freeze(['  Outline ', 'Draft', 'Revise']);
  assert.deepEqual(createPlan('23:42', 62, 5, tasks), [
    { name: 'Outline', minutes: 18, rest: false, from: 1422, to: 1440 },
    { name: 'Break', minutes: 5, rest: true, from: 1440, to: 1445 },
    { name: 'Draft', minutes: 17, rest: false, from: 1445, to: 1462 },
    { name: 'Break', minutes: 5, rest: true, from: 1462, to: 1467 },
    { name: 'Revise', minutes: 17, rest: false, from: 1467, to: 1484 }
  ]);
});

test('one task takes the whole time and zero-length breaks are omitted', () => {
  assert.deepEqual(createPlan('00:00', 1, 60, ['Break']), [
    { name: 'Break', minutes: 1, rest: false, from: 0, to: 1 }
  ]);
  const rows = createPlan('23:59', 1440, 0, ['Read', 'Read']);
  assert.deepEqual(rows.map(row => row.minutes), [720, 720]);
  assert.equal(rows[1].to, 2879);
});

test('all task counts and break lengths preserve total time, order and fairness', () => {
  for (let count = 1; count <= 12; count++) {
    const tasks = Array.from({ length: count }, (_, i) => 'Task ' + i);
    for (let gap = 0; gap <= 60; gap++) {
      const minimum = count + gap * (count - 1);
      if (count > 1) {
        assert.throws(() => createPlan('09:30', minimum - 1, gap, tasks), /at least/);
      }
      for (const total of [minimum, minimum + 1, minimum + 101, 1440]) {
        const rows = createPlan('09:30', total, gap, tasks);
        assert.equal(rows.length, gap ? 2 * count - 1 : count);
        let next = 570;
        const work = [];
        for (const [i, row] of rows.entries()) {
          assert.equal(row.from, next);
          assert.ok(Number.isInteger(row.minutes) && row.minutes > 0);
          next += row.minutes;
          assert.equal(row.to, next);
          assert.equal(row.rest, gap > 0 && i % 2 === 1);
          if (row.rest) {
            assert.equal(row.minutes, gap);
          } else {
            assert.equal(row.name, tasks[work.length]);
            work.push(row.minutes);
          }
        }
        assert.equal(next, 570 + total);
        assert.ok(Math.max(...work) - Math.min(...work) <= 1);
      }
    }
  }
});

test('rejects malformed or out-of-range time and minute inputs without coercion', () => {
  for (const start of ['9:00', '24:00', '12:60', '00:00:00', '09:00 ', '', null, ['09:00']]) {
    assert.throws(() => createPlan(start, 5, 0, ['A']), RangeError);
  }
  for (const total of [0, -1, 1441, 5.2, '5', NaN, Infinity, undefined]) {
    assert.throws(() => createPlan('09:00', total, 0, ['A']), RangeError);
  }
  for (const gap of [-1, 61, 0.1, '1', NaN, Infinity, null]) {
    assert.throws(() => createPlan('09:00', 90, gap, ['A']), RangeError);
  }
});

test('requires 1–12 nonempty names and counts UTF-16 code units', () => {
  const limit = '🎯'.repeat(70);
  assert.equal(createPlan('12:00', 20, 1, [limit])[0].name, limit);
  for (const tasks of [
    null, 'A', [], new Array(2), Array(13).fill('A'), ['A', ''], [' \n '],
    [42], ['A', undefined], [limit + 'x'], [' ' + limit]
  ]) {
    assert.throws(() => createPlan('12:00', 120, 0, tasks), RangeError);
  }
});

test('clock labels distinguish midnight and the following day', () => {
  assert.deepEqual([0, 65, 1439, 1440, 1445, 2879].map(clockLabel),
    ['00:00', '01:05', '23:59', '00:00 +1', '00:05 +1', '23:59 +1']);
  for (const minute of [-1, 1.1, '120', NaN, 2880]) {
    assert.throws(() => clockLabel(minute), RangeError);
  }
});

test('calendar includes each block, floating local times and distinct event IDs', () => {
  const rows = createPlan('23:50', 25, 5, ['A', 'B']);
  const calendar = toIcs(rows, '2026-12-31');
  const lines = calendar.split('\r\n');
  assert.equal(lines[0], 'BEGIN:VCALENDAR');
  assert.ok(lines.includes('VERSION:2.0'));
  assert.ok(lines.some(line => line.startsWith('PRODID:')));
  assert.ok(calendar.endsWith('END:VCALENDAR\r\n'));
  assert.equal(lines.filter(line => line === 'BEGIN:VEVENT').length, 3);
  assert.equal(lines.filter(line => line === 'END:VEVENT').length, 3);
  assert.equal(lines.filter(line => /^DTSTAMP:\d{8}T\d{6}Z$/.test(line)).length, 3);
  assert.deepEqual(lines.filter(line => /^(DTSTART|DTEND|SUMMARY):/.test(line)), [
    'DTSTART:20261231T235000', 'DTEND:20270101T000000', 'SUMMARY:A',
    'DTSTART:20270101T000000', 'DTEND:20270101T000500', 'SUMMARY:Break',
    'DTSTART:20270101T000500', 'DTEND:20270101T001500', 'SUMMARY:B'
  ]);
  const twice = calendar + toIcs(rows, '2026-12-31');
  assert.equal(new Set(twice.split('\r\n').filter(line => line.startsWith('UID:'))).size, 6);
});

test('floating times survive leap days, century boundaries and clock changes', () => {
  const rows = createPlan('23:59', 2, 0, ['Plan']);
  for (const [input, nextDay] of [
    ['0099-12-31', '01000101'], ['2000-02-28', '20000229'],
    ['2028-02-29', '20280301'], ['2100-02-28', '21000301']
  ]) {
    assert.ok(toIcs(rows, input).includes('DTEND:' + nextDay + 'T000100\r\n'));
  }
  const fullDay = createPlan('00:00', 1440, 0, ['Day']);
  assert.match(toIcs(fullDay, '2026-03-08'), /DTEND:20260309T000000\r\n/);
  assert.match(toIcs(fullDay, '2026-11-01'), /DTEND:20261102T000000\r\n/);
});

test('calendar summary text cannot inject new properties or events', () => {
  const name = 'A\\B,C;D\r\nEND:VEVENT\nBEGIN:VALARM\rACTION:EMAIL\u0000';
  const calendar = toIcs(createPlan('00:00', 1, 0, [name]), '2027-01-01');
  const lines = calendar.replace(/\r\n /g, '').split('\r\n');
  assert.ok(lines.includes('SUMMARY:A\\\\B\\,C\\;D\\nEND:VEVENT\\nBEGIN:VALARM\\nACTION:EMAIL'));
  assert.equal(lines.filter(line => line === 'END:VEVENT').length, 1);
  assert.ok(!lines.includes('BEGIN:VALARM'));
  assert.doesNotMatch(calendar.replace(/\r\n/g, ''), /[\r\n\x00]/);
});

test('folds UTF-8 lines to 75 bytes without splitting code points or losing spaces', () => {
  for (const name of ['x'.repeat(140), 'x'.repeat(67) + ' a', '🌍日é '.repeat(27) + '🌍']) {
    const calendar = toIcs(createPlan('01:00', 10, 0, [name]), '2028-02-29');
    assert.ok(calendar.includes('\r\n '));
    for (const line of calendar.split('\r\n')) {
      assert.ok(Buffer.byteLength(line) <= 75);
      assert.equal(Buffer.from(line).toString('utf8'), line);
    }
    assert.ok(calendar.replace(/\r\n /g, '').split('\r\n').includes('SUMMARY:' + name));
  }
});

test('calendar refuses impossible dates, overflowing years and invalid events', () => {
  const rows = createPlan('23:59', 10, 0, ['A']);
  for (const date of [
    '', null, '0000-01-01', '2026-2-01', '2026-02-29', '2026-04-31', '2026-13-01',
    '2026-01-01T10:00', '2026-01-01\nBEGIN:VEVENT', '9999-12-31'
  ]) {
    assert.throws(() => toIcs(rows, date), RangeError);
  }
  for (const badRows of [null, [], [null], [{ name: 'A', from: 10, to: 10 }], [{ name: 'A', from: 0, to: NaN }]]) {
    assert.throws(() => toIcs(badRows, '2027-05-01'), RangeError);
  }
});
