# EDWIN Focus

A small offline planner for getting back to a task after an interruption. Name the task, write the first thing you can actually do, then set a timer. If another thought comes up, park it in Ideas without stopping the clock.

Open the single HTML file in a browser. The interface switches between English and Roman Urdu. The file includes all styles, artwork and scripts. It needs no account, internet connection or API key.

[Download the portable app](dist/EDWIN-Focus.html)  ·  [Try the five-minute exercise](docs/TRY.md)  ·  [Use the CLI](docs/CLI.md)

## Try it in a minute

1. Save [EDWIN-Focus.html](dist/EDWIN-Focus.html) to a stable location. If you are browsing GitHub, use **Download raw file** on that file. Open the saved file in a modern browser.
2. Select **Try an example** for a writing session, or **Add a task** to start with your own work.
3. Choose **Start timer**. Write a reminder under **Notes** and reload. With storage enabled, the active task, note and remaining time come back.
4. Choose **Done** when the task is finished. **Completed** lets you return it to the queue. Choose **Just 5 min** if you need a smaller start. **Reset** returns to the task's chosen duration.

Click a task name to edit it or the arrow beside it to change the order. The first arrow moves the current task to the end. Any other arrow brings that task to the front. Switching away from a timer in progress asks before resetting it.

### Roman Urdu mein

File apne computer par rakh kar browser mein kholein. Upar **Roman Urdu** chunein. **Kaam jorein** mein ek chhota sa qadam likhein. **Shuru karein** se timer chalega. Doosra khayal aaye to **Khayalat** mein rakh lein. Kaam ke baad **Ho gaya** dabayein. Browser ya file ki jagah badalne se pehle **Backup aur bahaali** se backup lein.

## Plan a fixed window

If you have one hour before a shift, enter 60 minutes and one task per line. With three tasks and two five-minute breaks, the work blocks get 17, 17 and 16 minutes. The breaks are included in the hour.

- **Planner** accepts 1–12 titles and a total of 1–1,440 minutes. A break can be 0–60 minutes. Each task needs at least a minute.
- **Copy task names** fills the draft from unfinished work. **Add to queue** appends new entries, including breaks. Existing entries stay in place. Adding a copied plan can produce duplicate tasks.
- **Save .ics** downloads a calendar file containing the titles and times. Review it before importing. Times follow the receiving calendar’s local clock. A +1 marks the next day. Check plans across daylight-saving changes. Importing twice can create duplicates.
- The planner draft lasts for the current page. Export it or add it to the queue before reloading. The timer never starts the next block by itself.

## Where work lives

The app uses browser local storage. Keep the same path, browser and profile. Some browsers isolate or disable storage for local files. Moving or renaming the file, clearing site data or using private browsing can make saved work unavailable. Use one editing tab at a time. If a second tab changes the data, the stale tab stops saving and displays a warning.

Choose **Backup & restore** to download a plain JSON copy of the active queue, completed tasks, timer, notes, ideas and language choice. **Restore from JSON** validates the backup and asks before replacing your workspace. Keep a second copy somewhere private. Backups and calendar files are unencrypted. Never attach them to public issues.

A compatible v0.3 workspace can be loaded explicitly if the browser exposes it in the same storage location. Its original copy stays in place. The application cannot discover data in another browser profile or at an isolated file address.

The timer uses the device clock to calculate elapsed time when reopened. Changing that clock can affect the result. The app has no background alarm, cross-device sync, analytics or remote service.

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

## Share a demo

The downloadable file and the browser demo in `docs/index.html` are identical. To host the demo on GitHub Pages, choose **Settings → Pages → Deploy from a branch → main → /docs → Save**. Copy the URL shown by GitHub once the deployment succeeds. The app works without an account. Loading the hosted page contacts the hosting provider. Task text stays in local browser storage.

For the strongest separation, open the downloaded file locally. Browser storage for a hosted app is shared by pages on the same origin. A downloaded copy and a hosted copy may have separate workspaces. Use a backup if you want to move between them.

## Feedback

Try planning one actual work session. If a button or phrase is confusing, open **Issues → New issue → Feedback** in the project repository. English and Roman Urdu are welcome. Use fictional examples and keep backups, notes and calendar files private.

## License

[MIT](LICENSE) © 2026 EDWIN Focus contributors.
