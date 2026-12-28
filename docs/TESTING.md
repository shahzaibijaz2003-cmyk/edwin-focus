# Testing EDWIN Focus

Run the [build and tests](../CONTRIBUTING.md#make-a-change) first. Use a fresh browser profile with fictional data. A confirmed restore replaces the current data.

## Open the file offline

Copy only `dist/EDWIN-Focus.html` into an empty folder. Disconnect from the network and open that copy directly in a browser. Use the same file path and browser profile for the reload checks.

| Platform | Try | Check |
| --- | --- | --- |
| Windows | Edge or Chrome | Open the file from Explorer. Navigate with Tab, Shift+Tab and Enter. |
| macOS | Safari | Open from Finder. Save a backup and select it again in the file picker. |
| Linux | Firefox | Open from the file manager. Reload after saving and check both exports. |
| Android or iOS | A browser that can open local HTML | Try touch input, the on-screen keyboard and a narrow portrait view. |

Record which combinations you tried. If the device opens a read-only preview, record that limitation separately. Local storage for files can vary by browser, profile and file path.

## Check the main flows

1. **Queue and timer.** Add three steps named `Read`, `Draft` and `Review`. Start the timer for the first step. Check that time counts down and that completing the step makes the next one available.
2. **Saved work.** Add an idea and a note containing `A & B <test>`. Switch between English and Roman Urdu. Check that the text stays literal, controls remain readable and your entries survive a reload where local saving is available.
3. **Planner.** Enter three tasks starting at 23:30 with a 60-minute window and five-minute breaks. Expect 17, 17 and 16 minutes of work with two breaks, ending at 00:30 the next day.
4. **Calendar.** Export the plan and open the `.ics` file in a text editor. Look for five `VEVENT` entries including both breaks. Compare `DTSTART` and `DTEND` with the local times above, including the date change. Check that unrelated notes are absent. Back in the planner, reduce the window to 12 minutes. It should reject that duration.
5. **Restore.** Export a JSON backup. Add a step named `After backup`. Select the backup and cancel the confirmation. The new step should remain. Try a malformed JSON file and check that the queue is still intact. Restore the valid backup and confirm. The added step should disappear and the earlier entries should return.
6. **Privacy.** With the browser network panel open, reload and repeat an export. Check for attempted HTTP or HTTPS requests from the app. No account or permission prompt should appear.

Report the app and browser versions, operating system, interface language and first failing step. Recreate failures with invented data before sharing details. For suspected leaks or unsafe imports, follow [SECURITY.md](../SECURITY.md).

## Chromium smoke test

The [browser workflow](../.github/workflows/browser.yml) runs separate desktop (1280 × 800) and mobile (375 × 812) Chromium jobs on pushes and pull requests. Each job opens the committed `dist/EDWIN-Focus.html` directly. The [Node workflow](../.github/workflows/ci.yml) checks that the file matches the source.

To run both profiles locally, activate a Python 3 virtual environment in the repository root and run the following commands. Only the installation steps need internet access.

```sh
python -m pip install playwright==1.56.0
python -m playwright install --only-shell chromium
python scripts/smoke.py
```

On Linux, add `--with-deps` to the browser installation command if system libraries are missing. To use an existing Chromium executable, skip the browser installation and set `BROWSER_PATH` to its full path. To repeat one job, pass `--profile desktop` or `--profile mobile` to the script.

Each profile uses a fresh offline browser context and fictional data. The test advances the clock across a reload, checks literal text in both languages, rejects a plan that is too short and verifies the overnight calendar and JSON downloads. It cancels a restore, tries malformed JSON and confirms a valid restore before reloading. With 498 completed tasks, **Try an example** must leave the queue empty and all 498 entries intact. The test also checks for script errors, network attempts and horizontal overflow.

The mobile profile emulates a phone viewport and touch support. Use the manual checks above for real devices, browser-specific storage and native file pickers.
