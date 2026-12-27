# Round 3.27.0 — the goal note

## What the research says

- The goal box glows when the goal is reached; a note tells the user even when the panel is not open.

## The note

- `goalNote(reached, goal, st, day)` returns `Goal reached: <title>` once a day.

## Tests and gates

- `tests/round3270.test.js`: the version and what's new, `goalNote`, the render call, the export, the docs, the gate, the package and the note length.
- `tools/agent-gate.mjs` adds `goalNote` (80 checks).
