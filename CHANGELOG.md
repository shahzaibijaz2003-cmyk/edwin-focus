# Changes

## 0.8.0 · 28 December 2026

- Preview and apply a revised task queue around shifts, travel and imported calendar busy times. Undo recent plans and export a schedule.
- Add projects, timer-based estimates, weekly comparisons, milestone rewards and a private distraction log.
- In the web edition, use English and Roman Urdu commands for time budgets, projects and reminders. Preview repeating schedules, cancel a series or move selected one-off alerts.
- Keep optional device alerts separate from portable, offline planning. Earlier v1 backups remain readable.

## 0.7.0 · 28 December 2026

- Preview a plan for a limited time window, navigate the week, track habits, keep a daily briefing and review, and check off subtasks in English or Roman Urdu.
- Credit active time on early Done. Partial time contributes to the goal. Completed sessions and streaks still require a full focus timer.
- Delay or snooze device alerts on the web, review recent due times, mark seen and maintain links from the task bell to edits.
- Try typed or supported speech commands, browser-local AI planning where available and a Google Calendar draft for individual blocks.
- Transfer an encrypted workspace between devices on demand, using a separate passphrase, a ChatGPT sign-in and short-lived codes. Local-only use remains the default.
- Retain earlier v1 backups and keep the portable edition free of web integrations.

## 0.6.1 · 28 December 2026 · Web

- See the next device reminder, local time and time remaining on Focus. Tap the card to manage all upcoming reminders. It shows seconds in the last minute and advances after the scheduled time.
- The countdown reads the local schedule without asking for notification permission. No new data is sent. The portable edition remains at 0.6.0.

## 0.6.0 · 28 December 2026

- Start a 5, 25 or 50-minute session in one tap from the redesigned mountain view. Switch to dark mode or hide distractions in focus-only mode.
- Assign priorities, due dates and daily, weekday or weekly repeats. Search task names and first steps, then filter the queue.
- Set a daily goal and review completed focus minutes, sessions and streaks in **Progress**. These totals stay on the device and travel with your backup.
- On the web, use the bell beside a task to set a reminder, pick a suggested time or retry the availability check. Due dates and repeats never enable notifications on their own.
- Keep using existing v1 backups. Both editions include the artwork and Manrope font locally.

## 0.4.0 · 28 December 2026

- Start from an empty queue or try a writing session. Each task has a title, an optional next step and a duration.
- Switch between English and Roman Urdu. Task text can use right-to-left script.
- Plan a time window with breaks, append it to the queue and export local calendar events across midnight.
- Use the same planner from the command line.
- Save and restore validated backups. Warn about unavailable storage and conflicts between tabs.
- Keep the file usable offline and build it directly from readable source.

### Fixes before release

- Protect the 500-task limit when loading the example into a workspace with completed tasks. An oversized workspace could otherwise fail to restore from its own backup.
- Detect read-only storage when opening a previously saved workspace.
- Stop expired timers on restore. Pressing Pause just after a deadline no longer starts another round.

## 0.3 · Earlier prototype

A single-file Roman Urdu prototype with a short timer, a task queue, notes, parked ideas and a time planner.
