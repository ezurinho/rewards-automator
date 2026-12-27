# Round 3.19.0 — compact popup and the trend line

## What the research says

- The popup carries many cards (warm-up, health, forecast, week, money, goal, agent, updates). On a small screen the user wants only today and the buttons most of the time, and the full list sometimes.
- The forecast bars show the last 14 days; a moving average line makes the trend readable without adding numbers.

## Compact popup

- `#mini` in the header toggles `compactView`; `.wrap.compact` hides the secondary cards; the value is stored in `ra_popup_compact_v1`.

## Trend line

- `#trend` / `#trendLine` draw a 7-point moving average over the recorded days in a 100×30 viewBox.

## Tests and gates

- `tests/round3190.test.js`: the version and what's new, the compact toggle, the trend line, the docs, the gates, the render pins, the package and the note length.
- `tools/popup-gate.mjs` adds `popupCompact` and `popupTrend` (45 checks).
