# Changes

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
