# Round 3.23.0 — the done sound

## What the research says

- A small audible cue when everything is done is a common ask for background tools; it needs no new permission and no network.
- Web Audio gives a short tone without a file; it must fail quietly when the browser blocks audio.

## The chime

- `chime()` plays an 880 Hz sine, 0.18 s, gain 0.06, wrapped in try/catch.
- `doneChime(st, plan, day)` is true when the sound is on, the plan is done and the day did not chime yet; `render()` stores `state.chimeDay` and calls `chime()`.
- The menu item `Turn the done sound on or off` toggles `state.soundOn`.

## Tests and gates

- `tests/round3230.test.js`: the version and what's new, `doneChime`, the render call, the menu item, the exports, the docs, the gate, the package and the note length.
- `tools/agent-gate.mjs` adds `doneChime` (76 checks).
