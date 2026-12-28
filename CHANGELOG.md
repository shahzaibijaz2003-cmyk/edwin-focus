# Changes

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
