'use strict';

// Transform an EDWIN planner export. The web build embeds this function alone.
function calendarAlerts(ics) {
  function invalid() { throw new TypeError('Expected an EDWIN calendar export.'); }
  if (typeof ics !== 'string') invalid();
  // Unfold before reading SUMMARY. Its value is already escaped iCalendar TEXT.
  const lines = ics.replace(/\r\n?|\n/g, '\n').replace(/\n[ \t]/g, '')
    .replace(/\n+$/, '').split('\n');
  if (lines[0] !== 'BEGIN:VCALENDAR' || lines.at(-1) !== 'END:VCALENDAR') invalid();

  // DESCRIPTION has a longer prefix than SUMMARY. Re-fold the whole line at
  // 75 UTF-8 octets, counting the continuation space in each new segment.
  function fold(line) {
    let result = '', size = 0;
    for (const char of line) {
      const point = char.codePointAt(0);
      const width = point < 128 ? 1 : point < 2048 ? 2 : point < 65536 ? 3 : 4;
      if (size + width > 75) {
        result += '\r\n ';
        size = 1;
      }
      result += char;
      size += width;
    }
    return result;
  }

  const output = [];
  let event = false, alarm = false, summary = null, start = false;
  for (const line of lines) {
    if (line === 'BEGIN:VALARM') {
      if (!event || alarm) invalid();
      alarm = true;
      continue;
    }
    if (line === 'END:VALARM') {
      if (!alarm) invalid();
      alarm = false;
      continue;
    }
    if (alarm) {
      if (/^(BEGIN|END):/.test(line)) invalid();
      continue; // Replace existing alarms so repeated calls remain idempotent.
    }
    if (line === 'BEGIN:VEVENT') {
      if (event) invalid();
      event = true;
      summary = null;
      start = false;
    } else if (line === 'END:VEVENT') {
      if (!event || !start || summary === null) invalid();
      // A relative trigger defaults to DTSTART, including floating local times.
      output.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0S',
        'DESCRIPTION:' + summary, 'END:VALARM');
      event = false;
    } else if (event && line.startsWith('SUMMARY:')) {
      if (summary !== null) invalid();
      summary = line.slice('SUMMARY:'.length);
    } else if (event && line.startsWith('DTSTART:')) {
      if (start || !/^DTSTART:\d{8}T\d{6}$/.test(line)) invalid();
      start = true;
    }
    output.push(line);
  }
  if (event || alarm) invalid();
  return output.map(fold).join('\r\n') + '\r\n';
}

module.exports = {calendarAlerts};
