# Plan a work session from the command line

Run these commands from the EDWIN Focus repository root with Node.js 24. The command uses the same planner as the browser app. It reads standard input, writes to standard output and works offline. It has no package dependencies and does not read or update your browser data.

## Try a one-hour session

Save this list as a UTF-8 file named `tasks.txt`.

```text
Read
Draft
Review
```

In Bash, zsh or Windows Command Prompt, run

```sh
node scripts/plan.js --start 23:30 --minutes 60 --break 5 < tasks.txt
```

In PowerShell, pipe the list to the same command.

```powershell
Get-Content -Encoding utf8 tasks.txt | node scripts/plan.js --start 23:30 --minutes 60 --break 5
```

The two five-minute breaks leave 50 minutes for work. The first two tasks get the extra minutes. A `+1` marks times on the next day.

```text
23:30    – 23:47       17 min  Read
23:47    – 23:52        5 min  Break
23:52    – 00:09 +1    17 min  Draft
00:09 +1 – 00:14 +1     5 min  Break
00:14 +1 – 00:30 +1    16 min  Review
```

## Input and options

Supply 1 to 12 task names, one per line, with LF or CRLF line endings. Blank lines are ignored. Each line can contain up to 140 UTF-16 code units, including spaces. The planner trims surrounding whitespace. Avoid tabs, terminal controls and text direction overrides in names.

| Option | Meaning |
| --- | --- |
| `--start HH:MM` | Required. Use the 24-hour clock, such as `09:00`. |
| `--minutes N` | Required. Allow 1 to 1440 whole minutes, including breaks and at least one minute per task. |
| `--break N` | Allow 0 to 60 whole minutes between tasks. Defaults to 0. |
| `--json` | Emit a JSON array of schedule rows. |
| `--ics YYYY-MM-DD` | Emit an iCalendar file for a session beginning on the supplied date. |
| `--help` or `-h` | Show usage without reading input. |

## Use the output in another tool

Choose one output format per run. In Bash, zsh or Windows Command Prompt, use `>` to save the result. The shell creates or overwrites the destination file even if the command fails.

```sh
node scripts/plan.js --start 23:30 --minutes 60 --break 5 --json < tasks.txt > schedule.json
node scripts/plan.js --start 23:30 --minutes 60 --break 5 --ics 2026-12-31 < tasks.txt > schedule.ics
```

Each JSON row has a `name`, a duration in `minutes`, a `rest` flag and two boundaries, `from` and `to`. Both boundaries count minutes from midnight on the start day. For example, `1449` means 00:09 the next day. This data describes one schedule. Use the app's backup feature to save browser data.

The calendar includes breaks as separate events. Times follow the importing calendar's local clock. Each export generates new event IDs, so importing multiple exports can create duplicates. Check whether the destination calendar is shared before importing task names.

A successful command exits with status 0. Invalid input exits with status 1, sends the reason to standard error and leaves standard output empty. Check the exit status before using the result in another program.
