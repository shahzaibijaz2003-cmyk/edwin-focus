'use strict';

const { createPlan, clockLabel, toIcs } = require('../src/planner.js');

const help = `EDWIN Focus

  node scripts/plan.js --start HH:MM --minutes N [--break N] [--json | --ics YYYY-MM-DD]

Read 1 to 12 task names from standard input, one per line. Blank lines are ignored.

  --start HH:MM     Start time on a 24-hour clock
  --minutes N       Total minutes including breaks, from 1 to 1440
  --break N         Minutes between tasks, from 0 to 60 (default 0)
  --json            Write a JSON array instead of a text schedule
  --ics YYYY-MM-DD  Write a calendar starting on this local date
  -h, --help        Show this help

  node scripts/plan.js --start 23:30 --minutes 60 --break 5 < tasks.txt
`;

function parseOptions(args) {
  const options = new Map();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (!['--start', '--minutes', '--break', '--json', '--ics'].includes(flag)) {
      throw new Error('Unrecognized argument at position ' + (i + 1) + '.');
    }
    if (options.has(flag)) throw new Error('Use ' + flag + ' only once.');
    if (flag === '--json') {
      options.set(flag, true);
    } else {
      const value = args[++i];
      if (!value || value.startsWith('--')) throw new Error('Missing value for ' + flag + '.');
      options.set(flag, value);
    }
  }
  if (!options.has('--start') || !options.has('--minutes')) {
    throw new Error('Provide both --start HH:MM and --minutes N.');
  }
  if (options.has('--json') && options.has('--ics')) {
    throw new Error('Choose either --json or --ics.');
  }
  function minutes(flag) {
    const value = options.get(flag) ?? '0';
    if (!/^\d+$/.test(value)) throw new Error('Use whole minutes for ' + flag + '.');
    return Number(value);
  }
  return {
    start: options.get('--start'),
    total: minutes('--minutes'),
    gap: minutes('--break'),
    json: options.has('--json'),
    date: options.get('--ics')
  };
}

async function readTasks() {
  const tasks = [];
  function add(line) {
    if (!line.trim()) return;
    // Keep terminal escape sequences and text-direction overrides out of all formats.
    if (/[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(line)) {
      throw new Error('Remove control characters from task ' + (tasks.length + 1) + '.');
    }
    tasks.push(line);
    if (tasks.length > 12) throw new Error('Enter at most 12 tasks.');
  }
  // Decode across chunk boundaries and accept an optional UTF-8 byte order mark.
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let pending = '';
  for await (const chunk of process.stdin) {
    const lines = (pending + decoder.decode(chunk, { stream: true })).split('\n');
    pending = lines.pop();
    for (const line of lines) add(line.replace(/\r$/, ''));
    // One unfinished task can end with a CR while waiting for the following LF.
    if (pending.length > 141) throw new Error('Limit each task to 140 characters.');
  }
  add(pending + decoder.decode());
  return tasks;
}

function schedule(rows) {
  const width = clockLabel(rows.at(-1).to).length;
  const time = minute => clockLabel(minute).padEnd(width);
  return rows.map(({ from, to, minutes, name }) =>
    time(from) + ' – ' + time(to) + '  ' + String(minutes).padStart(4) + ' min  ' + name
  ).join('\n') + '\n';
}

async function main(args) {
  if (args.includes('--help') || args.includes('-h')) return help;
  const { start, total, gap, json, date } = parseOptions(args);
  const rows = createPlan(start, total, gap, await readTasks());
  if (json) return JSON.stringify(rows, null, 2) + '\n';
  if (date) return toIcs(rows, date);
  return schedule(rows);
}

process.stdout.on('error', () => { process.exitCode = 1; });
main(process.argv.slice(2)).then(
  output => process.stdout.write(output),
  error => {
    process.stderr.write(error.message + '\nRun node scripts/plan.js --help for usage.\n');
    process.exitCode = 1;
  }
);
