# Round 3.26.0 — the weekly notes

## What the research says

- The week is the natural unit in the panel and the popup (weekly report, weekly target). Two short notes close the loop: one on Monday with last week's total, one when the weekly target is about to run out.

## The notes

- `weekSummaryNote(week, st, day, now)`: Monday, notes on, once a day.
- `weekEndNote(st, now)`: weekly target on and short, reset within 24 h, once per week.

## Tests and gates

- `tests/round3260.test.js`: the version and what's new, both helpers, the render calls, the exports, the docs, the gates, the package and the note length.
- `tools/agent-gate.mjs` adds `weekSummaryNote` and `weekEndNote` (79 checks).
