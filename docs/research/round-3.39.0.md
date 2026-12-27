# Round 3.39.0 — small popup and the pace line

## What the research says

- Chrome popups are capped at about 800x600 and most extensions aim for about 400x500; a popup taller than the cap scrolls, so the header should stay on top.
- The 2026 Microsoft Rewards update moved to Member / Silver / Gold levels and a platform-independent daily cap, so the pace (points per minute) is a better hint than raw counters alone.
- Measured here with Edge headless: at 320 px the old 360 px body overflowed sideways (scrollWidth 360 > 320); at 360 and 420 there was no overflow.

## The changes

- `body { max-width: 100vw }` and a narrow media query (below 344 px): smaller side margins, 32 px mark, 14 px title, 84 px hero column, 28 px hero number, wrapped footer.
- `@media (max-height: 560px)`: smaller header padding, status box and action gap.
- `.head { position: sticky; top: 0; z-index: 7 }` with an opaque background so the pill and buttons stay visible while the popup scrolls.
- `rateToday()`: today's journal points divided by the minutes since the first point today; the popup shows `5.2 pts/min · 120 pts in 23 min` and `3 min saved today` from `weekDays`.

## Tests

- `tests/round3390.test.js`: the version and what's new, the small-size CSS, the sticky header, the rate helper and payload field, the popup line, the docs, the gates and the note length.
