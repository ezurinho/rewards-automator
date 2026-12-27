# Round 3.32.0 — the popup keys

## What the research says

- The popup is a tiny window; the extension already has global shortcuts (Alt+Shift+S/X/D/P/T). Inside the popup, single keys are faster.

## The keys

- `keydown` (no Ctrl/Meta/Alt, not in an input): `s` start, `x` stop, `d` daily, `p` snooze, `t` tomorrow.
- The footer line lists them.

## Tests

- `tests/round3320.test.js`: the version and what's new, the footer keys, the CSS, the keydown handler, the docs, the gates, the package and the note length.
