# EDWIN Focus

A small focus planner for getting back to a task after an interruption. Name the task, write the first thing you can actually do, then set a timer. If another thought comes up, park it in Ideas without stopping the clock.

Use the English or Roman Urdu interface without an account. [Open the web planner](https://shahzaibijaz2003-cmyk.github.io/edwin-focus/) to use its optional feedback and usage sharing features, or download the **offline edition** to work without a connection. Both keep your workspace in your browser.

[What’s new in v0.8.0](CHANGELOG.md)  ·  [Download the portable app](dist/EDWIN-Focus.html)  ·  [Try the five-minute exercise](docs/TRY.md)  ·  [Use the CLI](docs/CLI.md)

## Try it in a minute

1. Open the web planner or save [EDWIN-Focus.html](dist/EDWIN-Focus.html) to a stable location and open it in a modern browser. On GitHub, choose **Download raw file** to save the offline edition.
2. On **Focus**, tap **5**, **25** or **50** minutes to start a session. To plan your own task first, add its name, first step and duration, then start the timer.
3. Write a thought under **Notes** and reload. With storage enabled, your active task, note and remaining time come back. Switch to dark mode for evening work or use the focus-only view to hide distractions.
4. Choose **Done** when you finish the task. **Completed** lets you return it to the queue. **Reset** returns to the task's chosen duration.

Click a task name to edit it or the arrow beside it to change the order. The first arrow moves the current task to the end. Any other arrow brings that task to the front. Switching away from a timer in progress asks before resetting it.

### Roman Urdu mein

File apne computer par rakh kar browser mein kholein. Upar **Roman Urdu** chunein. **Kaam jorein** mein ek chhota sa qadam likhein. **Shuru karein** se timer chalega. Doosra khayal aaye to **Khayalat** mein rakh lein. Kaam ke baad **Ho gaya** dabayein. Browser ya file ki jagah badalne se pehle **Backup aur bahaali** se backup lein.

Web par **Nahi, shukriya** chun kar bhi saare kaam kar sakte hain. **Raazdaari** mein ja kar sharing rok sakte hain aur is browser ke istemaal ka record mitwa sakte hain. **Raaye** se maalik ko niji taur par rating, tajweez ya kharabi ki tafseel bhejein. Naam ya zaati maloomat na likhein.

## Organise your queue

- Set a priority and due date when adding or editing a task. Choose **Repeat** for daily, Monday to Friday or weekly tasks. Marking a repeating task **Done** adds its next occurrence to the queue.
- Search titles and first steps, or filter for today, overdue, upcoming, high-priority or repeating tasks. Search appears with four or more tasks or when a task has a due date, a repeat schedule or a non-default priority.
- Due dates and repeats do not schedule alerts. On the web, use the bell beside a task to set a reminder for that occurrence.

## Track focus time

Open **Progress** to change the daily goal (60 minutes by default), review seven days at a time and select a day to see its minutes and sessions. Finishing at least one focus countdown each day keeps your streak going. Finishing early with **Done** saves the active seconds you spent and credits whole minutes toward the goal. Breaks, idle time, pauses, resets and deleted timers earn no extra credit. Only full countdowns count toward the session total and streak.

Minutes count on the local date the timer ends, even if you reopen the planner later. The last 366 active days of totals stay in your browser. You can use Progress with usage sharing turned off.

## Work through a week

- On **Planner**, choose a date in **Weekly calendar** to inspect tasks due that day or add one with the date filled in. Use the week controls to go back or ahead. Dates use the calendar on your device.
- Expand **Checklist** when editing a task to add up to 12 steps. Check steps off in the queue. A new recurring occurrence starts with its steps unchecked.
- On **Progress**, open **Morning briefing** to see deadlines and write down a priority. Use **Evening review** to reflect and review your morning note. Keep the latest 30 daily entries. **Habits** lets you track up to 20 routines and adjust the latest seven days. Each habit remembers up to 366 check-ins.
- On the web, choose **Commands** below the timer. Type or say “Add task Read for 25 minutes”, “Remind me in 5 minutes to call home” or “Plan 45 minutes for revision and writing”. Review the transcript and draft before saving. Your browser may use a remote speech service when you explicitly start listening. EDWIN does not store audio. If speech is unsupported or blocked, type the command.

## When the day changes

1. Set a project on each task. For a test, add **Study** (20 minutes, high), **Write** (15 minutes) and **Email** (20 minutes, low).
2. In **Planner → Shift planner & calendar**, enter a future 16:00 shift and 60 minutes of travel each way. A shift may cross midnight. Save up to 12 weekly occurrences and edit individual dates. The planner reserves time before and after each shift.
3. In **Replan my day**, choose 14:20 to 15:20 on that day and a 5-minute break. **Preview changes** leaves 40 usable minutes. Study and writing fit before the 15:00 departure. Email stays queued.
4. Choose which individual linked device alerts to move, if any. Then apply. The plan replaces the previous schedule, reorders existing tasks and keeps a paused timer first. Start timers manually. Breaks are reserved time. Undo is available in this tab until the queue, timer or schedule changes. Check Reminders if a change was not confirmed. Repeating series, multiple alerts for one task and external calendar entries keep their own times.

The planner schedules up to 50 tasks in a 24-hour window. Adjust a selection or duration if no task fits. To keep appointments free, import an .ics file and confirm the busy times. The import keeps times without event titles. Review any skipped events, including recurrence rules. Export shifts or a saved plan to your calendar. These snapshots do not refresh automatically. Keep files private and avoid importing duplicates.

## Commands and weekly habits

- On the web, type “Replan my day for 40 minutes”, “Mere paas 40 minute hain”, “Kaam banao kal likhai 20 minute #Novel” or “Har Jumma raat 9 baje Ammi ko call”. Check the editable draft. Supported phrases use local rules. Use the date and time controls when a phrase is ambiguous.
- Under **Progress → Projects**, compare planned minutes with time recorded by the timer. When creating a similar task, choose whether to use the suggested duration based on recent timed work. Removing completed tasks also removes those project records.
- Choose **Distracted?** during focus or **Progress → Distractions** to log a reason and optional note. The latest 200 entries stay with your workspace, including backups and optional device transfers.
- **Weekly review** compares seven days with the previous seven and suggests a next step. **Rewards** tracks a first full session, an hour of focus, a three-day streak and 25 full sessions.

## Plan a fixed window

If you have one hour before a shift, enter 60 minutes and one task per line. With three tasks and two five-minute breaks, the work blocks get 17, 17 and 16 minutes. The breaks are included in the hour.

- **Planner** accepts 1–12 titles and a total of 1–1,440 minutes. A break can be 0–60 minutes. Each task needs at least a minute.
- **Copy task names** fills the draft from unfinished work. **Add to queue** appends new entries, including breaks. Existing entries stay in place. Adding a copied plan can produce duplicate tasks.
- **Save .ics** downloads a calendar file containing the titles and times. Review it before importing. Times follow the receiving calendar’s local clock. A +1 marks the next day. Check plans across daylight-saving changes. Importing twice can create duplicates.
- The planner draft lasts for the current page. Export it or add it to the queue before reloading. The timer never starts the next block by itself.

### Smart planning

In **Planner → Smart planning**, enter “90 minutes: revision, writing, lunch” or “90 minute: parhai, likhai aur lunch”. Choose **Preview plan**. Leave the field blank to fit existing tasks into your time budget using urgency, priority and the original durations. Shorter tasks can fit when a larger one cannot. **Start now** moves the draft to the current minute or next whole minute. Review before copying. Existing alerts stay at their original times.

With a compatible installed language model, **Use on-device AI** can turn a free-form English note into a draft. Only the note and default time are provided to the local model. It can make mistakes. EDWIN never silently downloads a model or sends prompts to a remote AI service. Local rules work without a model.

The web schedule also has a **Google Calendar** menu. Pick one event and open its draft. This shares that title, date, time and time zone with Google via a link that can remain in browser history. Verify details and save on Google. Calendar changes are independent of EDWIN.

## Where work lives

The app uses browser local storage. Keep the same path, browser and profile. Some browsers isolate or disable storage for local files. Moving or renaming the file, clearing site data or using private browsing can make saved work unavailable. Use one editing tab at a time. If a second tab changes the data, the stale tab stops saving and displays a warning.

Choose **Backup & restore** to download a plain JSON copy of the active queue, completed tasks, timer, notes, ideas, language choice, daily goal, checklists, habits, daily notes, progress, shifts, busy times, saved schedule, project names, tracked time and distraction journal. **Restore from JSON** validates the backup and asks before replacing your workspace. Earlier v1 backups still work. Backups do not transfer device alerts. Keep a second copy somewhere private. Backups and calendar files are unencrypted. Never attach them to public issues.

A compatible v0.3 workspace can be loaded explicitly if the browser exposes it in the same storage location. Its original copy stays in place. The application cannot discover data in another browser profile or at an isolated file address.

The timer uses the device clock to calculate elapsed time when reopened. Changing that clock can affect the result. The countdown does not schedule a background alert. Cross-device transfer is optional and manual on the web.

### Optional device sync

In the web edition, use **Settings → Device sync**, sign in with ChatGPT in the connection tab and request a 15-minute code. Paste it only in EDWIN and check your copy. Choose a separate passphrase of at least 12 characters. Save on one device, then use the same account, a fresh code and the same passphrase to load on another device. This is a manual snapshot transfer. Back up first. Loading replaces local work including a running timer. Concurrent writes are rejected if the server revision changed. Device alerts and unsaved drafts do not transfer. Disconnect revokes the active code. Closing the dialog clears its inputs but does not revoke a code. Do not share codes or passphrases.

One encrypted copy is retained per account until overwritten or deleted. Delete it from Device sync separately from clearing the local workspace. The service keeps an account pseudonym, version, save time and encrypted payload, separate from analytics and the feedback inbox. It cannot reset a forgotten passphrase. Browser encryption uses Web Crypto with PBKDF2-SHA256, 600,000 iterations, a fresh 16-byte salt, and AES-256-GCM with a new 12-byte IV for each update. The current compact JSON limit for sync is 1,124,900 bytes. Use local JSON backup for larger workspaces.

## Phone reminders on the web

Preview daily, weekday, weekly on chosen days or monthly alerts before setting them. Dates use the current device time zone. Missing monthly dates are skipped. The phone schedule covers up to 30 days and 50 alerts including existing reminders. Schedule a new batch when a series ends, or export up to 365 days to a calendar. Cancel a single occurrence or the rest of the series in Reminders. Changes in EDWIN do not cancel imported calendar events.


Your next device reminder appears above the timer on **Focus**. Tap it to jump to the full device list. The countdown uses the local clock, switches to seconds in the last minute and moves on at the scheduled time. It cannot confirm delivery. Notifications may arrive later. Calendar imports are separate.

Open **Reminders** on the Focus screen or tap the bell beside a task. Choose **+5 min**, **+15 min**, **+1 hour**, **Tomorrow 9 am** or enter a local date and time. Confirm with **Set device reminders** or download a calendar alert. If device alerts are temporarily unavailable, wait a minute and choose **Retry availability**.

Delay a future alert by 5, 10 or 15 minutes. After it is due, snooze it from now or mark it seen. Recent history holds up to 50 entries for seven days locally. Due times do not prove delivery. Clear this history separately. New alerts made via the task bell follow name changes and due-date shifts. A custom alert title stays unchanged. Check the list after an edit, especially if offline. Clearing a due date or deleting a task does not cancel device alerts.

To use the times in a plan, build the schedule and choose **Remind me of tasks**. Review the local times. Breaks and past start times are skipped.

- **Set device reminders** uses Web Push. On iPhone or iPad with iOS/iPadOS 16.4 or newer, use Safari → Share → Add to Home Screen, then open the new icon. On Android try Chrome. Allow notifications on the device and enable lock screen alerts. Set a test a few minutes ahead and close the page. A locked phone can receive alerts with an internet connection. Power, Focus settings, browser restrictions and network delays can affect delivery. Notifications are best effort, with the schedule checked once a minute when active.
- **Download calendar alerts (.ics)** works independently. Import the file into a compatible calendar, check the date, local time and alert at the start of the event, then enable calendar notifications. The calendar provider may sync imported task names. Avoid duplicate imports. The ordinary **Save .ics** export is unchanged.
- The web planner checks whether the scheduling service is running when you open Reminders. If unavailable, use calendar alerts. Scheduling up to 50 alerts within 30 days sends the browser push address, due times and a random cancellation token to the reminder service, separate from usage sharing. The service stores a keyed digest of the token and removes completed or expired schedules when the clock runs. The push provider receives a wake-up without task text. The device reads titles locally for display, including on a lock screen.
- Cancel scheduled notifications in **Reminders** before clearing browser data. Editing or clearing tasks, restoring a backup or turning usage sharing off does not cancel separate alerts. Calendar imports are managed in your calendar.

**Roman Urdu.** Aik kaam ke liye **Yaad dehani** kholein. Pooray mansoobay ke liye **Kaam yaad dilayein** dabayein. Waqt dekh kar device alerts ki ijazat dein. iPhone par pehle Safari se Home Screen par icon lagayein aur usi se EDWIN kholein. Agar khudkaar alerts band hon to calendar file import kar ke alert check karein.

## Privacy and usage sharing

**Offline file.** The downloaded `dist/EDWIN-Focus.html` includes the planner, artwork and scripts in one file. It makes no network requests and contains no analytics or feedback service.

**Web planner.** Opening the site contacts GitHub Pages. Hosting providers can see connection details such as your IP address. Usage sharing is off until you choose **Allow**. Choose **No thanks** to keep using every planning feature without sending analytics. You can still send feedback separately.

- With permission, the web planner sends page views, focus timer starts and completed countdowns, app language, device category, a random browser ID and a unique event ID. The server estimates country from the network when possible. It does not need your GPS location.
- Usage reports estimate the number of participating browsers. They cannot establish how many individuals used the planner. Shared devices, multiple browsers, private browsing and clearing storage all affect the count. Pausing, resuming, taking breaks and marking a task done early do not count as completed focus countdowns.
- The browser remembers your choice for up to 90 days. Usage reports cover the most recent 90 days. To withdraw, open **Privacy** in the footer and select **Stop sharing and delete usage**. This switches off sharing and requests deletion for this browser ID. If the request fails, reconnect and choose **Retry deletion** before clearing browser storage. Clearing a workspace or importing a backup does not change this preference.
- Usage events exclude your task names, notes, ideas, backups and calendar contents. Feedback is separate and does not include your analytics ID.

## Reuse the planner

Use the [command line](docs/CLI.md) for a text schedule, JSON or calendar file. Both interfaces use the same calculation. The planner also works in a Node script without installing a package.

```js
const {createPlan, clockLabel, toIcs} = require('./src/planner.js');
const rows = createPlan('23:30', 60, 5, ['Read', 'Draft', 'Review']);
console.log(clockLabel(rows.at(-1).to)); // 00:30 +1
const calendar = toIcs(rows, '2028-02-29');
```

## Build and check

Use Node.js 24 from the project directory. There is no dependency installation step for the app, CLI or Node tests.

```sh
node scripts/build.js
node --test test/*.test.js
node scripts/build.js --check
```

See [testing](docs/TESTING.md) for browser checks and [contributing](CONTRIBUTING.md) for changes. Report sensitive problems through the [security process](SECURITY.md). Changes are listed in the [changelog](CHANGELOG.md).

## Hosted build

The build script generates both the standalone offline file and `docs/index.html`. The latter adds the web controls from `scripts/online.js` and uses the project's feedback and analytics endpoint. The web and offline editions can have separate workspaces. Use a private backup to move your planner between them.

If you host a copy, use the offline file for a fully local planner or configure your own service and privacy notices before deploying the web edition. Browser storage on a hosted site can be shared by pages on the same origin.

## Feedback

In the web planner, open **Feedback**. Leave a rating of 1–5 stars, write a message or choose **Report a bug** or **Suggest an idea** and describe it. Choose **Send privately** and wait for confirmation. If the connection drops, retry from the same form.

The owner's private inbox receives the category, optional rating, message and app language. A random submission ID prevents duplicate retries. The inbox covers the most recent 180 days. Do not include names, account details, real tasks or other private information.

**Retention.** Usage records older than 90 days and feedback older than 180 days disappear from their respective views. The service removes expired rows from storage on its next use.

For a **public** conversation you can also choose **Issues → New issue → Feedback** on GitHub. English and Roman Urdu are welcome. Use fictional examples. For sensitive problems, follow the [security process](SECURITY.md).

## License

The application code is licensed under [MIT](LICENSE) © 2026 EDWIN Focus contributors. [src/assets.css](src/assets.css) embeds the generated mountain scene and the Manrope font. Manrope is distributed under the SIL Open Font License 1.1, included in that file.
