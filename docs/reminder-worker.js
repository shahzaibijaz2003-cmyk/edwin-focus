'use strict';
// Push is only a wake-up signal. Read the reminder text from this device.
const EARLY = 5000;
const LATE = 30 * 60000;

function openAlarms() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('edwin-reminders', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('alarms', {keyPath: 'id'});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Claim due entries in one transaction so simultaneous pushes cannot each
// announce the same title. Expired entries are removed without naming them.
async function takeDue() {
  const db = await openAlarms();
  try {
    return await new Promise((resolve, reject) => {
      const now = Date.now(), due = [];
      const tx = db.transaction('alarms', 'readwrite');
      tx.oncomplete = () => resolve(due.sort((a,b) => a.at - b.at));
      tx.onabort = () => reject(tx.error);
      const request = tx.objectStore('alarms').openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const row = cursor.value;
        if (!Number.isSafeInteger(row.at) || row.at <= now + EARLY) {
          if (!row.claimed && !row.seen && Number.isSafeInteger(row.at) && row.at >= now - LATE) due.push(row);
          if (!row.keep || !Number.isSafeInteger(row.at) || row.at < now - 7 * 86400000) cursor.delete();
          else if (!row.claimed) cursor.update({...row, claimed:true});
        }
        cursor.continue();
      };
    });
  } finally { db.close(); }
}

async function announce() {
  const due = await takeDue().catch(() => []);
  const ur = due[0]?.lang === 'ur';
  const titles = due.map(row => typeof row.title === 'string'
    ? row.title.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim()
    : '').filter(Boolean);
  let body = ur ? 'Apna mansooba dekhein.' : 'Check your focus plan.';
  if (titles.length) {
    const content = Array.from(titles.slice(0, 3).join(' · '));
    const text = content.length > 150 ? content.slice(0,149).join('') + '…' : content.join('');
    body = (ur ? 'Ab waqt hai — ' : 'Time for ') + text +
      (titles.length > 3 ? ' (+' + (titles.length - 3) + ')' : '');
  }
  await self.registration.showNotification('EDWIN Focus', {
    body,
    lang: ur ? 'ur-Latn' : 'en',
    tag: 'edwin-focus-' + (due[0]?.at ?? 'reminder'),
    data: {url: self.registration.scope}
  });
}

self.addEventListener('push', event => event.waitUntil(announce()));

async function openPlanner() {
  // Always derive the destination from the registered scope, never from a payload.
  const scope = new URL(self.registration.scope);
  const clients = await self.clients.matchAll({type:'window', includeUncontrolled:true});
  for (const client of clients) {
    const page = new URL(client.url);
    if (page.origin === scope.origin &&
        (page.pathname === scope.pathname || page.pathname === scope.pathname + 'index.html')) {
      try { return await client.focus(); } catch { /* The tab may have closed. */ }
    }
  }
  return self.clients.openWindow(self.registration.scope);
}

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(openPlanner());
});
