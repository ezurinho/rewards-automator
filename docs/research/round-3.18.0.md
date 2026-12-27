# Round 3.18.0 — best streak and the left today note

## What the research says

- Microsoft Rewards 2026: a 7-day streak on any activity gives a stamp; 12 stamps pay a 1,000-point bonus. The streak is the part users protect the most (streak protection covers 14 days a year).
- The daily set (quiz, poll, explore), the open activities and the claim are the items the Today plan lists; a day can end with the searches done and the Daily set still open.
- A single evening note with what is left is enough; more than one note a day is noise.

## Best streak

- `streakBest(history, today)` walks the recorded days: consecutive days make a run; the longest run is `best`, the run ending today (or yesterday) is `current`.
- The hook payload adds `streakBest`; the popup meta line adds `best N` when the record is higher than the live streak.

## Left today note

- `leftTodayNote(plan, st, day, now)` is true when the plan has items, notes are on, the hour is 20 or later and the day was not noted yet.
- `paintTodayPlan` sends `Left today: N tasks. <plan text>` once and stores `state.leftNoteDay`.

## Tests and gates

- `tests/round3180.test.js`: the version and what's new, `streakBest`, `leftTodayNote`, the hook payload, the popup meta, the docs, the gates, the render pins, the package and the note length.
- `tools/agent-gate.mjs` adds `streakBest` and `leftTodayNote` (72 checks).
