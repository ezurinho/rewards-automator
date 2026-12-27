# Round 3.20.0 — the new quiz note

## What the research says

- The Microsoft Rewards daily set is a small group of activities (quiz, poll, explore) that can change every day. A user who runs the automator wants one heads-up when the day's cards are new.
- One note a day is enough; the daily set is already part of the Today plan.

## The note

- `quizNewNote(cards, st, day)` reads `stats.dailySetCards` (the cards the page shows), needs `st.notify`, `st.quizSeenDay !== day`, and returns `New quiz today: <first title>` plus `(+N more)`.
- `render()` stores `state.quizSeenDay` and sends it once.

## Tests and gates

- `tests/round3200.test.js`: the version and what's new, `quizNewNote`, the render call, the export, the docs, the gate, the render pins, the package and the note length.
- `tools/agent-gate.mjs` adds `quizNewNote` (73 checks).
