'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { timer, remaining, toggle, settle, validate, legacy } = require('../src/core.js');

const NOW = 1700000000000;
const job = (title = 'Read') => ({ title, step: '', minutes: 25, kind: 'task' });
function sample() {
  return {
    version: 1, lang: 'ur', tasks: [job()], done: [job('Write')],
    ideas: ['A new idea'], note: 'One\ntwo', timer: timer()
  };
}
function old() {
  return {
    queue: [['Done', 'First', 'First'], ['Current', 'Next', 'Tip'], ['Later', '', 'Tip']],
    i: 1, extra: [], ideas: ['Later'], note: 'Keep this',
    end: 0, left: 600, short: false, expired: false
  };
}

test('the browser script exposes the same API with no Node globals', () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/core.js'), 'utf8'), context);
  assert.deepEqual(Object.keys(context), ['EdwinCore']);
  assert.deepEqual(Object.keys(context.EdwinCore), Object.keys(require('../src/core.js')));
  assert.equal(context.EdwinCore.timer().duration, 1500000);
});

test('timer creates independent stopped timers and accepts whole minutes only', () => {
  assert.deepEqual(timer(), { duration: 1500000, left: 1500000, end: 0 });
  assert.notEqual(timer(), timer());
  assert.equal(timer(1).duration, 60000);
  assert.equal(timer(1440).duration, 86400000);
  for (const n of [0, -1, 1441, 0.5, '5', NaN, Infinity, null]) {
    assert.throws(() => timer(n), TypeError);
  }
});

test('pause and resume preserve milliseconds, even after a long pause', () => {
  const fresh = Object.freeze(timer(1));
  const running = Object.freeze(toggle(fresh, NOW));
  assert.equal(running.end, NOW + 60000);
  const paused = Object.freeze(toggle(running, NOW + 1501));
  assert.deepEqual(paused, { duration: 60000, left: 58499, end: 0 });
  assert.equal(remaining(paused, NOW + 900000), 58499);
  const resumed = toggle(paused, NOW + 900000);
  assert.equal(resumed.end, NOW + 958499);
  assert.equal(remaining(resumed, resumed.end - 1), 1);
});

test('reopen honors the deadline, settles once, and never starts another block automatically', () => {
  const saved = sample();
  saved.timer = toggle(saved.timer, NOW);
  const { timer: clock } = validate(JSON.parse(JSON.stringify(saved)));
  assert.equal(remaining(clock, NOW + 91000), 1409000);
  assert.equal(settle(clock, clock.end - 1), clock);
  const stopped = settle(clock, clock.end);
  assert.deepEqual(stopped, { duration: 1500000, left: 0, end: 0 });
  assert.equal(settle(stopped, clock.end + 1), stopped);
  assert.equal(remaining(clock, NOW + 999999999), 0);
  assert.deepEqual(toggle(stopped, clock.end), toggle(timer(), clock.end));
  assert.deepEqual(toggle(clock, clock.end), toggle(timer(), clock.end));
});

test('clock rollback cannot add more time than was left at the last start', () => {
  const short = toggle(toggle(timer(1), NOW), NOW + 51000);
  const running = toggle(short, NOW + 62000);
  assert.equal(remaining(running, NOW - 500000), 9000);
  assert.deepEqual(toggle(running, NOW), short);
  for (const invalid of [-1, NaN, Infinity, '0', 0.1, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => toggle(short, invalid), TypeError);
    assert.throws(() => remaining(running, invalid), TypeError);
  }
});

test('valid data round-trips as a fresh copy, preserving exact text and boundary values', () => {
  const original = sample();
  original.tasks[0] = {
    title: '🌿'.repeat(70), step: 'x'.repeat(300), minutes: 1440, kind: 'break'
  };
  original.ideas = ['<script>text only</script>', 'x'.repeat(300)];
  original.note = ' '.repeat(10000);
  original.timer = timer(1440);
  const copy = validate(original);
  assert.deepEqual(copy, original);
  for (const key of ['tasks', 'done', 'ideas', 'timer']) assert.notEqual(copy[key], original[key]);
  copy.tasks[0].title = 'changed';
  copy.done[0].minutes = 1;
  assert.notDeepEqual(copy.tasks, original.tasks);
  assert.notDeepEqual(copy.done, original.done);
});

test('rejects unknown keys, prototype pollution, accessor fields, and malformed records', () => {
  const poisoned = JSON.parse('{"__proto__":{"bad":true}}');
  for (const bad of [null, 1, [], {}, Object.create(sample()), { ...sample(), ...poisoned },
    { ...sample(), constructor: {} }, { ...sample(), version: '1' },
    { ...sample(), lang: 'fr' }, { ...sample(), tasks: [{ ...job(), ...poisoned }] },
    { ...sample(), timer: { ...timer(), untrusted: 1 } }, { ...sample(), tasks: Array(1) }]) {
    assert.throws(() => validate(bad), TypeError);
  }
  const bad = sample();
  let touched = false;
  Object.defineProperty(bad.tasks[0], 'title', { get() { touched = true; return 'Oops'; } });
  assert.throws(() => validate(bad), TypeError);
  const custom = Object.setPrototypeOf([job()], { map() { touched = true; return []; } });
  assert.throws(() => validate({ ...sample(), tasks: custom }), TypeError);
  assert.equal(touched, false);
  assert.equal({}.bad, undefined);
});

test('enforces combined item counts, field types and UTF-16 limits', () => {
  const full = sample();
  full.tasks = Array(499).fill(job());
  full.ideas = Array(300).fill('Idea');
  assert.doesNotThrow(() => validate(full));
  for (const patch of [
    { tasks: Array(500).fill(job()) }, { ideas: Array(301).fill('x') },
    { note: 'x'.repeat(10001) }, { note: null }, { ideas: ['  '] },
    { ideas: ['x'.repeat(301)] }, { ideas: [{}] }, { done: [null] }
  ]) assert.throws(() => validate({ ...full, ...patch }), TypeError);
  for (const patch of [
    { title: '' }, { title: ' ' }, { title: '🌿'.repeat(71) }, { step: null },
    { step: 'x'.repeat(301) }, { kind: 'rest' }, { minutes: 0 }, { minutes: 1441 },
    { minutes: 2.5 }, { minutes: '2' }
  ]) assert.throws(() => validate({ ...sample(), tasks: [{ ...job(), ...patch }] }), TypeError);
});

test('rejects malformed clocks and a running timer with no active task', () => {
  for (const patch of [
    { duration: 0 }, { duration: 60001 }, { duration: 86460000 }, { left: -1 },
    { left: 1500001 }, { left: NaN }, { left: 0.1 }, { end: -1 }, { end: Infinity },
    { end: '1' }, { end: NOW + 0.5 }, { end: Number.MAX_SAFE_INTEGER }
  ]) assert.throws(() => validate({ ...sample(), timer: { ...timer(), ...patch } }), TypeError);
  assert.doesNotThrow(() => validate({ ...sample(), tasks: [] }));
  assert.throws(() => validate({ ...sample(), tasks: [], timer: toggle(timer(), NOW) }), TypeError);
});

test('legacy import splits done tasks, preserves tips and extras, and converts paused seconds', () => {
  const source = { ...old(), extra: ['Extra', ['Last', 'More', '']], short: true, left: 42 };
  const original = JSON.stringify(source);
  const state = legacy(source, NOW);
  assert.equal(JSON.stringify(source), original);
  assert.deepEqual(state.done, [{ title: 'Done', step: 'First', minutes: 10, kind: 'task' }]);
  assert.deepEqual(state.tasks.map(t => t.title), ['Current', 'Later', 'Extra', 'Last']);
  assert.deepEqual(state.tasks.map(t => t.step), ['Next\nTip', 'Tip', '', 'More']);
  assert.deepEqual(state.tasks.map(t => t.minutes), [5, 10, 10, 10]);
  assert.deepEqual(state.timer, { duration: 300000, left: 42000, end: 0 });
  assert.equal(state.note, source.note);
  assert.deepEqual(state.ideas, source.ideas);
  assert.notEqual(state.ideas, source.ideas);
  assert.deepEqual(validate(state), state);
});

test('legacy running and expired timers respect absolute time across reopen', () => {
  const source = { ...old(), end: NOW + 21045 };
  const running = legacy(source, NOW).timer;
  assert.equal(running.end, source.end);
  assert.equal(remaining(running, NOW), 21045);
  const expired = { duration: 600000, left: 0, end: 0 };
  assert.deepEqual(legacy(source, NOW + 21046).timer, expired);
  assert.deepEqual(legacy({ ...old(), expired: true }, NOW).timer, expired);
});

test('legacy imports do not invent tasks for omitted demo data or revive completed tasks', () => {
  const source = { ...old(), i: 0, queue: null };
  assert.deepEqual(legacy(source, NOW).tasks, []);
  delete source.queue;
  assert.deepEqual(legacy(source, NOW).tasks, []);
  const complete = legacy({ ...old(), i: 3 }, NOW);
  assert.equal(complete.done.length, 3);
  assert.equal(complete.tasks.length, 0);
  assert.equal(complete.timer.end, 0);
});

test('malformed or overlong legacy data fails without partial migration', () => {
  for (const patch of [
    { i: 4 }, { i: -1 }, { left: 601 }, { left: -1 }, { short: true, left: 310 },
    { expired: 1 }, { extra: [null] }, { queue: [['Missing tip', 'Step']] },
    { queue: [['Title', 'x'.repeat(300), 'Tip']] }, { extra: [''] }, { ideas: [1] },
    { queue: ['string'] }, { queue: null, i: 0, end: NOW + 1 }, { unsupported: true }
  ]) assert.throws(() => legacy({ ...old(), ...patch }, NOW), TypeError);
});
