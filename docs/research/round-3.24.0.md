# Round 3.24.0 — travel mode and the month line

## What the research says

- The evening notes use the local clock; a user who travels (or keeps a different schedule) wants them later or earlier by a few hours.
- A month line in the popup gives the "points this month vs the goal" readout the batch asked for, with no new request.

## Travel mode

- `travelHour(h, shift)` shifts the hour; `leftTodayNote` compares the shifted hour with 20:00.
- The menu sets `state.travelShift`: `Travel mode: note 1 hour later` (+1 per click, wraps at +12 to -12) and `Travel mode: off`.

## Month line

- `#monthmini` under the popup meta: `this month 1,860 pts · 62% of 15,000 pts goal`.

## Tests and gates

- `tests/round3240.test.js`: the version and what's new, `travelHour`, the travel hour in `leftTodayNote`, the menu items, the month line, the docs, the gates, the package and the note length.
- `tools/agent-gate.mjs` adds `travelHour` (77 checks).
