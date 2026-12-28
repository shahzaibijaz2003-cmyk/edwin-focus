(function () {
  'use strict';

  const MINUTE = 60000;
  const MAX_DATE = 8640000000000000;

  function check(condition, field) {
    if (!condition) throw new TypeError('Invalid ' + field);
  }

  function integer(value, min, max, field) {
    check(Number.isSafeInteger(value) && value >= min && value <= max, field);
    return value;
  }

  function timer(minutes = 25) {
    const duration = integer(minutes, 1, 1440, 'minutes') * MINUTE;
    return { duration, left: duration, end: 0 };
  }

  // An absolute deadline keeps time while the tab sleeps. The balance at
  // the last start caps the result if the system clock moves backwards.
  function remaining(value, now) {
    if (!value.end) return value.left;
    integer(now, 0, MAX_DATE, 'clock');
    return Math.max(0, Math.min(value.left, value.end - now));
  }

  function toggle(value, now) {
    integer(now, 0, MAX_DATE, 'clock');
    const duration = value.duration;
    const balance = remaining(value, now);
    if (value.end && balance > 0) return { duration, left: balance, end: 0 };
    const left = balance || duration;
    return { duration, left, end: integer(now + left, 1, MAX_DATE, 'deadline') };
  }

  function settle(value, now) {
    if (value.end && remaining(value, now) === 0) {
      return { duration: value.duration, left: 0, end: 0 };
    }
    return value;
  }

  // Accept JSON data only. Check own fields before reading them, then
  // construct fresh records so no imported object is retained as state.
  function dataField(value, key) {
    const desc = Object.getOwnPropertyDescriptor(value, key);
    return desc && desc.enumerable && Object.prototype.hasOwnProperty.call(desc, 'value');
  }

  function record(value, fields, label) {
    check(value !== null && typeof value === 'object' && !Array.isArray(value), label);
    const proto = Object.getPrototypeOf(value);
    check(proto === Object.prototype || proto === null, label);
    check(Reflect.ownKeys(value).length === fields.length, label);
    for (const key of fields) check(dataField(value, key), label + '.' + key);
  }

  function list(value, limit, label) {
    check(Array.isArray(value) && value.length <= limit, label);
    check(Object.getPrototypeOf(value) === Array.prototype, label);
    check(Reflect.ownKeys(value).length === value.length + 1, label);
    for (let i = 0; i < value.length; i++) check(dataField(value, i), label);
  }

  function text(value, limit, label, required = false) {
    check(typeof value === 'string' && value.length <= limit, label);
    if (required) check(value.trim().length > 0, label);
    return value;
  }

  function copyTask(item, done=false) {
    const fields = ['title', 'step', 'minutes', 'kind'];
    for (const key of ['priority','due','repeat','series','checks','uid','project','focusedSec','finishedOn']) {
      if (item != null && dataField(item,key)) fields.push(key);
    }
    record(item, fields, 'task');
    const title = text(item.title, 140, 'title', true);
    const step = text(item.step, 300, 'step');
    const minutes = integer(item.minutes, 1, 1440, 'minutes');
    check(item.kind === 'task' || item.kind === 'break', 'kind');
    const task = { title, step, minutes, kind: item.kind };
    if (fields.includes('uid')) {
      const uid=text(item.uid,36,'task.uid',true);
      check(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uid),'task.uid');
      task.uid=uid;
    }
    if (fields.length === (task.uid ? 5 : 4)) return task;
    check(item.kind === 'task', 'task options');
    if (fields.includes('project')) {
      const project=text(item.project,40,'project',true);
      check(project.trim()===project && !/[\r\n]/.test(project),'project');
      task.project=project;
    }
    if (fields.includes('focusedSec')) task.focusedSec=integer(item.focusedSec,1,1e11,'focusedSec');
    if (fields.includes('finishedOn')) {
      const stamp=text(item.finishedOn,10,'finishedOn');
      check(done && /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(stamp) && Number.isFinite(Date.parse(stamp)) &&
        new Date(stamp).toISOString().slice(0,10)===stamp,'finishedOn');
      task.finishedOn=stamp;
    }
    if (fields.includes('checks')) {
      list(item.checks,12,'task.checks');
      check(item.checks.length>0,'task.checks');
      task.checks=item.checks.map(entry=>{
        record(entry,['label','done'],'checklist step');
        const label=text(entry.label,100,'step label',true);
        check(!/[\r\n]/.test(label) && typeof entry.done==='boolean','checklist step');
        return {label,done:entry.done};
      });
    }
    if (fields.includes('priority')) {
      check(item.priority === 'high' || item.priority === 'low', 'priority');
      task.priority = item.priority;
    }
    if (fields.includes('due')) {
      const due = text(item.due, 10, 'due', true);
      check(/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(due) && Number.isFinite(Date.parse(due)) &&
        new Date(due).toISOString().slice(0,10) === due, 'due');
      task.due = due;
    }
    if (fields.includes('repeat')) {
      check(['daily','weekdays','weekly'].includes(item.repeat), 'repeat');
      task.repeat = item.repeat;
    }
    if (fields.includes('series')) {
      check(fields.includes('repeat'), 'series');
      task.series = integer(item.series, 1, 500, 'series');
    }
    return task;
  }

  function copyTimer(value, hasTask) {
    record(value, ['duration', 'left', 'end'], 'timer');
    const duration = integer(value.duration, MINUTE, 1440 * MINUTE, 'duration');
    check(duration % MINUTE === 0, 'duration');
    const left = integer(value.left, 0, duration, 'left');
    const end = integer(value.end, 0, hasTask ? MAX_DATE : 0, 'end');
    return { duration, left, end };
  }

  // Only aggregated counts are kept. Earlier v1 backups have no daily field.
  function copyDaily(value) {
    record(value, ['goal', 'lastEnd', 'days'], 'daily');
    const goal = integer(value.goal, 1, 1440, 'daily.goal');
    const lastEnd = integer(value.lastEnd, 0, MAX_DATE, 'daily.lastEnd');
    list(value.days, 366, 'daily.days');
    let previous = '';
    const days = value.days.map(row => {
      const fields=['date','minutes','sessions'];
      const hasPartial=row!=null && dataField(row,'partialSec');
      if (hasPartial) fields.push('partialSec');
      record(row, fields, 'daily entry');
      const date = text(row.date, 10, 'daily.date');
      check(/^\d{4}-\d{2}-\d{2}$/.test(date) && date > previous, 'daily.date');
      const parsed = new Date(date + 'T00:00:00Z');
      check(Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date, 'daily.date');
      previous = date;
      const partialSec = hasPartial ? integer(row.partialSec,1,60000000,'daily.partialSec') : 0;
      const minutes = integer(row.minutes, hasPartial?0:1, 1000000, 'daily.minutes');
      const sessions = integer(row.sessions, minutes?1:0, minutes, 'daily.sessions');
      check(minutes <= sessions * 1440 && minutes*60+partialSec<=60000000, 'daily.minutes');
      return { date, minutes, sessions, ...(hasPartial ? {partialSec} : {}) };
    });
    return { goal, lastEnd, days };
  }

  function validate(state) {
    const fields = ['version', 'lang', 'tasks', 'done', 'ideas', 'note', 'timer'];
    const hasDaily = state != null && dataField(state, 'daily');
    if (hasDaily) fields.push('daily');
    const hasRoutine = state != null && dataField(state, 'routine');
    if (hasRoutine) fields.push('routine');
    const hasInsights = state != null && dataField(state, 'insights');
    if (hasInsights) fields.push('insights');
    const hasAgenda = state != null && dataField(state, 'agenda');
    if (hasAgenda) fields.push('agenda');
    record(state, fields, 'backup');
    check(state.version === 1, 'version');
    check(state.lang === 'en' || state.lang === 'ur', 'lang');
    list(state.tasks, 500, 'tasks');
    list(state.done, 500 - state.tasks.length, 'done');
    list(state.ideas, 300, 'ideas');
    const tasks=state.tasks.map(item=>copyTask(item)),done=state.done.map(item=>copyTask(item,true));
    const links=[...tasks,...done].map(task=>task.uid).filter(Boolean);
    check(new Set(links).size===links.length,'duplicate task.uid');
    return {
      version: 1,
      lang: state.lang,
      tasks,
      done,
      ideas: state.ideas.map(idea => text(idea, 300, 'idea', true)),
      note: text(state.note, 10000, 'note'),
      timer: copyTimer(state.timer, state.tasks.length > 0),
      ...(hasAgenda ? { agenda: (globalThis.EdwinAgenda || require('./agenda.js')).validate(state.agenda) } : {}),
      ...(hasInsights ? { insights: (globalThis.EdwinInsights || require('./insights.js')).validate(state.insights) } : {}),
      ...(hasDaily ? { daily: copyDaily(state.daily) } : {}),
      ...(hasRoutine ? { routine: (globalThis.EdwinRoutine || require('./routine.js')).validate(state.routine) } : {})
    };
  }

  function legacyTask(row) {
    list(row, 3, 'legacy task');
    check(row.length === 3, 'legacy task');
    const title = text(row[0], 140, 'title', true);
    const next = text(row[1], 300, 'step');
    const tip = text(row[2], 300, 'tip');
    const step = tip && tip !== next ? (next ? next + '\n' : '') + tip : next;
    return { title, step, minutes: 10, kind: 'task' };
  }

  function legacy(old, now) {
    const fields = ['i', 'extra', 'ideas', 'note', 'end', 'left', 'short', 'expired'];
    const hasQueue = old != null && Object.prototype.hasOwnProperty.call(old, 'queue');
    if (hasQueue) fields.push('queue');
    record(old, fields, 'legacy backup');
    integer(now, 0, MAX_DATE, 'clock');
    check(typeof old.short === 'boolean' && typeof old.expired === 'boolean', 'legacy flags');
    const queue = hasQueue && old.queue !== null ? old.queue : [];
    list(queue, 500, 'queue');
    list(old.extra, 500 - queue.length, 'extra');
    const items = queue.map(legacyTask);
    for (const row of old.extra) {
      items.push(legacyTask(typeof row === 'string' ? [row, '', ''] : row));
    }
    const i = integer(old.i, 0, items.length, 'task index');
    const tasks = items.slice(i);
    const minutes = old.short ? 5 : 10;
    const seconds = integer(old.left, 0, minutes * 60, 'legacy seconds');
    const end = integer(old.end, 0, MAX_DATE, 'legacy deadline');
    let clock = timer();
    if (tasks.length) {
      tasks[0].minutes = minutes;
      clock = timer(minutes);
      if (old.expired) clock.left = 0;
      else if (end) clock = settle({ ...clock, end }, now);
      else clock.left = seconds * 1000;
    } else {
      check(end === 0 || end <= now || old.expired, 'legacy timer without a task');
    }
    return validate({
      version: 1, lang: 'en', tasks, done: items.slice(0, i),
      ideas: old.ideas, note: old.note, timer: clock
    });
  }

  const api = Object.freeze({ timer, remaining, toggle, settle, validate, legacy });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.EdwinCore = api;
})();
