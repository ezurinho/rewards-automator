# Round 3.37.0 — level chip and the redeem link

## What the research says

- The level badge in the badges row can carry the progress to the next level; the redeem page is one click away from the popup.

## The changes

- Level chip: `<level> <pct>%` when `tierNext.on`.
- Footer `Redeem` link: opens `https://rewards.bing.com/redeem`.

## Tests

- `tests/round3370.test.js`: the version and what's new, the chip text, the redeem button and listener, the docs, the gates, the package and the note length.
