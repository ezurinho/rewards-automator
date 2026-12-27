# Round 3.17.0 — the level bar and the all done state

## What the research says

- Microsoft Rewards 2026: three status levels. Silver needs 500 points a month, Gold needs 750 points a month plus 2 level-up activities. Daily search points are capped by tier (25 / 50 / 100 points a day at 5 points a search).
- The dashboard shows the monthly points and the points to the next level (`level_info`), so the popup can show the same numbers without a new request.
- The Today plan lists what is left: searches, Daily set cards, open activities and the claim. When it is empty the day is done, and a clear green state is easier to read than a text line.

## The level bar

- The popup adds `#tierBar` under the header with a fill from `tierNext.pct`. It hides when `tierNext.on` is false.

## All done today

- `pushExtBadge()` adds `planLeft` to the badge push; `setBadgeStatus` stores `badgeDone`; `paintBadge` paints the points in green `#5fd08a` when the plan is empty and the tooltip adds `all done`.
- The popup `#plan` line shows `✓ all done today` in green with `data-done="true"`.

## Shortcut hints

- The five popup buttons carry the keyboard shortcut in the `title`.

## Tests and gates

- `tests/round3170.test.js`: the version and what's new, the level bar, the done state, the shortcut hints, the badge planLeft, the extension version, the docs, the gates, the render pins, the package and the note length.
- `tools/agent-gate.mjs` adds `badgeDone` (70 checks).
- `tools/popup-gate.mjs` adds `popupDone` (43 checks) and extends `popupTierNext` with the bar.
