# Round 3.25.0 — the settings line in the popup

## What the research says

- The popup shows a lot of numbers; the limits the user turned on (daily target, weekend off, quiet hours) are only visible in Advanced.
- One small line under the month line makes them readable at a glance.

## The line

- `#setline` joins the active limits from the payload: `target 150 pts`, `weekend off`, `quiet 00–07`. It hides when none is on.
- `#plan` gets the title `What is left today`.

## Tests

- `tests/round3250.test.js`: the version and what's new, the settings line markup, script and CSS, the plan tooltip, the docs, the package and the note length.
