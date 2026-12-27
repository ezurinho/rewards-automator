# Round 3.22.0 — the level up note

## What the research says

- Microsoft Rewards 2026: three status levels (Member, Silver, Gold). Going up a level unlocks a bigger daily search cap and a bigger monthly bonus, so the moment is worth a note.
- One note when the level goes up is enough; the first sighting only records the level.

## The note

- `levelUpNote(seen, level, tier, notifyOn)` returns `Level up: <tier>` when notes are on and the level is higher than the last seen one.
- `render()` keeps `state.levelSeen` and sends the note once.

## Tests and gates

- `tests/round3220.test.js`: the version and what's new, `levelUpNote`, the render call, the export, the docs, the gate, the package and the note length.
- `tools/agent-gate.mjs` adds `levelUpNote` (75 checks).
