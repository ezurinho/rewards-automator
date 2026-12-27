# Round 3.40.0 — the pace in the panel and in copy today

## What the research says

- The 2026 Rewards update moved to Member / Silver / Gold levels with a platform-independent daily cap; a pace line (points per minute) tells the user more than raw counters.
- Simple mode in the panel keeps short one-line hints (today's points, points left, best value); the pace fits the same family.

## The changes

- `savedTodaySec()`: today's `savedSec` from the week log.
- Panel: `#paceline` in Simple (`5.2 pts/min · 3 min saved today`), hidden in Advanced like the other Simple lines.
- Popup: `copy today` ends with `· 5.2 pts/min`; the pace line gets `data-good="true"` (green) when the daily target is hit.
- Docs audit: README, CHANGELOG, SAFETY and AGENT carry the 3.40.0 entries; no stale popup-width claims were found.

## Tests

- `tests/round3400.test.js` (8 new checks) plus the popup gate check for the new copy text and pace line.
