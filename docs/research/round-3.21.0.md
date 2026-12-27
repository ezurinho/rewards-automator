# Round 3.21.0 — the daily target note

## What the research says

- The daily target (3.10.0) stops the searches when today's points reach the number; the panel and the popup show `Daily target reached`, but a user who is away from the PC gets no heads-up.
- One note when it is hit is enough; the note says the target in points.

## The note

- `targetDoneNote(st, day)` is true when notes are on, the daily target is above 0, today's points reach it and the day was not noted yet.
- `render()` sends `Daily target reached · <target> pts` once and stores `state.targetDoneDay`.

## Tests and gates

- `tests/round3210.test.js`: the version and what's new, `targetDoneNote`, the render call, the export, the docs, the gate, the package and the note length.
- `tools/agent-gate.mjs` adds `targetDoneNote` (74 checks).
