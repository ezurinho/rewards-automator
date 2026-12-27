# Round 3.35.0 — the streak milestone note

## What the research says

- The streak is the most protected number in Rewards; round milestones are worth a note.

## The note

- `streakMilestone(days, seen)` returns the highest of 7, 30, 50, 100, 200, 365 reached and not seen before.
- `render()` stores `state.streakMile` and sends `Streak milestone: N days`.

## Tests and gates

- `tests/round3350.test.js`: the version and what's new, `streakMilestone`, the render call, the export, the docs, the gate, the package and the note length.
- `tools/agent-gate.mjs` adds `streakMilestone` (82 checks).
