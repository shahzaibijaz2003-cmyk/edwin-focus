// Standalone planner for the browser and the Node test suite.
(function () {
  'use strict';

  const DAY = 1440;

  function checkInteger(value, min, max, message) {
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new RangeError(message);
    }
  }

  function taskName(value) {
    if (typeof value !== 'string' || !value.trim() || value.length > 140) {
      throw new RangeError('Give each task a name of 1 to 140 characters.');
    }
    return value.trim();
  }

  function createPlan(start, total, gap, tasks) {
    if (typeof start !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(start)) {
      throw new RangeError('Choose a start time between 00:00 and 23:59.');
    }
    checkInteger(total, 1, DAY, 'Enter a total of 1 to 1440 whole minutes.');
    checkInteger(gap, 0, 60, 'Enter a break of 0 to 60 whole minutes.');
    if (!Array.isArray(tasks) || tasks.length < 1 || tasks.length > 12) {
      throw new RangeError('Enter 1 to 12 tasks.');
    }
    const names = Array.from(tasks, taskName);
    const breakMinutes = gap * (names.length - 1);
    const minimum = breakMinutes + names.length;
    if (total < minimum) {
      throw new RangeError('Allow at least ' + minimum + ' minutes or shorten the breaks.');
    }

    const [hour, minute] = start.split(':').map(Number);
    let cursor = hour * 60 + minute;
    const rows = [];
    function append(name, minutes, rest) {
      rows.push({ name, minutes, rest, from: cursor, to: cursor + minutes });
      cursor += minutes;
    }

    // Assign remaining whole minutes in task order, with breaks only between tasks.
    const work = total - breakMinutes;
    const base = Math.floor(work / names.length);
    const extra = work % names.length;
    names.forEach((name, i) => {
      if (i > 0 && gap > 0) append('Break', gap, true);
      append(name, base + (i < extra ? 1 : 0), false);
    });
    return rows;
  }

  function clockLabel(t) {
    checkInteger(t, 0, 2 * DAY - 1, 'Time must be a minute in this day or the next.');
    const hour = String(Math.floor(t / 60) % 24).padStart(2, '0');
    const minute = String(t % 60).padStart(2, '0');
    return hour + ':' + minute + (t >= DAY ? ' +1' : '');
  }

  function calendarText(text) {
    return text
      .replace(/[\uD800-\uDFFF]/gu, '\uFFFD') // Unpaired UTF-16 surrogates
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
      .replace(/[\\,;]/g, '\\$&')
      .replace(/\r\n|[\r\n\u0085\u2028\u2029]/g, '\\n');
  }

  // RFC 5545 limits each physical line to 75 UTF-8 bytes including a continuation space.
  function fold(line) {
    let result = '';
    let bytes = 0;
    for (const char of line) {
      const point = char.codePointAt(0);
      const size = point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
      if (bytes + size > 75) {
        result += '\r\n ';
        bytes = 1;
      }
      result += char;
      bytes += size;
    }
    return result;
  }

  function calendarTime(date) {
    const iso = date.toISOString();
    if (iso[0] === '+') throw new RangeError('The plan runs past year 9999.');
    return iso.slice(0, 19).replace(/[-:]/g, '');
  }

  function toIcs(rows, date) {
    if (!Array.isArray(rows) || !rows.length) {
      throw new RangeError('Create a plan before exporting.');
    }
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) {
      throw new RangeError('Choose a calendar date in YYYY-MM-DD format.');
    }
    // UTC arithmetic preserves wall-clock labels even on a daylight saving transition.
    // Only the export timestamp has a Z suffix. Events float in the calendar's local time.
    const midnight = new Date(date + 'T00:00:00Z');
    if (Number.isNaN(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== date) {
      throw new RangeError('Choose a valid calendar date.');
    }
    const at = minute => calendarTime(new Date(midnight.getTime() + minute * 60000));
    const stamp = calendarTime(new Date()) + 'Z';
    const id = globalThis.crypto?.randomUUID?.() ||
      Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//EDWIN//Focus//EN',
      'CALSCALE:GREGORIAN'
    ];
    for (const [i, row] of rows.entries()) {
      const summary = calendarText(taskName(row?.name));
      checkInteger(row.from, 0, 2 * DAY - 2, 'Invalid event start.');
      checkInteger(row.to, row.from + 1, 2 * DAY - 1, 'Invalid event end.');
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + id + '-' + i + '@edwin-focus.local',
        'DTSTAMP:' + stamp,
        'DTSTART:' + at(row.from),
        'DTEND:' + at(row.to),
        'SUMMARY:' + summary,
        'END:VEVENT'
      );
    }
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  const api = { createPlan, clockLabel, toIcs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.EdwinPlan = api;
})();
