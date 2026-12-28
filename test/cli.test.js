'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const { test } = require('node:test');
const { createPlan } = require('../src/planner.js');

const script = join(__dirname, '..', 'scripts', 'plan.js');
const options = ['--start', '23:30', '--minutes', '60', '--break', '5'];
const tasks = 'Read\nDraft\nReview\n';

// Pass stdin directly so the checks work with Windows and Unix shells alike.
function run(args, input) {
  const result = spawnSync(process.execPath, [script, ...args], {
    input, encoding: 'utf8', timeout: 10000, windowsHide: true
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

function success(args, input) {
  const { status, stdout, stderr } = run(args, input);
  assert.equal(status, 0, stderr);
  assert.equal(stderr, '');
  return stdout;
}

function failure(args, input, pattern) {
  const { status, stdout, stderr } = run(args, input);
  assert.equal(status, 1);
  assert.equal(stdout, '');
  assert.match(stderr, pattern);
  assert.doesNotMatch(stderr, /\x1b|\u009b|\u202e|\n\s+at /);
}

test('help explains stdin, the required flags and both export formats', () => {
  const help = success(['--help'], '');
  assert.equal(success(['-h'], ''), help);
  for (const phrase of ['standard input', '--start', '--minutes', '--break', '--json', '--ics']) {
    assert.ok(help.includes(phrase));
  }
});

test('text schedule aligns overnight times and labels breaks', () => {
  const lines = success(options, tasks).trimEnd().split('\n');
  assert.deepEqual(lines.map(line => line.replace(/ +/g, ' ')), [
    '23:30 – 23:47 17 min Read',
    '23:47 – 23:52 5 min Break',
    '23:52 – 00:09 +1 17 min Draft',
    '00:09 +1 – 00:14 +1 5 min Break',
    '00:14 +1 – 00:30 +1 16 min Review'
  ]);
  assert.equal(new Set(lines.map(line => line.indexOf(' min '))).size, 1);
});

test('JSON accepts CRLF, UTF-8, blank lines and no final newline, defaulting to zero breaks', () => {
  const json = success(['--json', '--minutes', '17', '--start', '08:05'],
    '\uFEFF Review 🎯  \r\n\r\n  \r\nCafé');
  assert.deepEqual(JSON.parse(json), createPlan('08:05', 17, 0, ['Review 🎯', 'Café']));
  const longest = '🎯'.repeat(70);
  const marked = success([...options, '--json'], '\uFEFF' + longest + '\r\n');
  assert.equal(JSON.parse(marked)[0].name, longest);
  const names = Array.from({ length: 12 }, (_, i) => 'Task ' + i);
  const full = success(['--start', '23:30', '--minutes', '67', '--break', '5', '--json'], names.join('\n'));
  assert.deepEqual(JSON.parse(full), createPlan('23:30', 67, 5, names));
});

test('calendar is a standalone CRLF file with local times, escaped names and breaks', () => {
  const ics = success([...options, '--ics', '2026-12-31'], 'A,B;C\nDraft\nReview');
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.doesNotMatch(ics.replace(/\r\n/g, ''), /[\r\n]/);
  assert.equal(ics.match(/BEGIN:VEVENT\r\n/g).length, 5);
  assert.ok(ics.includes('SUMMARY:A\\,B\\;C\r\n'));
  assert.ok(ics.includes('SUMMARY:Break\r\n'));
  assert.ok(ics.includes('DTSTART:20261231T233000\r\n'));
  assert.ok(ics.includes('DTEND:20270101T003000\r\n'));
});

test('invalid arguments fail with a diagnostic on stderr and empty stdout', () => {
  for (const [args, pattern] of [
    [[], /--start.*--minutes/],
    [['--start', '24:00', '--minutes', '10'], /start time/],
    [['--start', '04:00', '--minutes', '1e2'], /whole minutes/],
    [['--start', '04:00', '--minutes', '0'], /total/],
    [['--start', '04:00', '--minutes', '10', '--break', '61'], /break/],
    [[...options, '--ics'], /Missing value/],
    [[...options, '--ics', '2025-02-29'], /valid calendar date/],
    [[...options, '--ics', '2026-01-01', '--json'], /either/],
    [[...options, '--start', '05:30'], /only once/],
    [[...options, '--unknown\x1b[2J'], /Unrecognized/]
  ]) {
    failure(args, tasks, pattern);
  }
});

test('invalid or unsafe tasks cannot produce partial output or terminal escapes', () => {
  failure(options, ' \n\n', /1 to 12/);
  failure(options, 'A\n'.repeat(13), /at most 12/);
  failure(options, 'x'.repeat(141), /140/);
  failure(options, 'x'.repeat(5000), /140/);
  failure(options, Buffer.from([0x61, 0xc3]), /utf-8/i);
  failure(options, 'A\n'.repeat(12), /at least 67/);
  for (const attack of ['\x1b[2J', '\u009b31m', '\u202e', '\x00', '\u2028']) {
    failure(options, 'First\nSecond' + attack, /control characters.*task 2/);
  }
});
