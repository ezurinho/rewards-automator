# Round 3.34.0 — save the summary as an image

## What the research says

- The report card flips week, month and year and copies the text; an image is easier to share.
- An inline SVG drawn to a canvas and exported as PNG needs no library and no network.

## The button

- `summaryCardSvg(d)` builds an SVG card; `saveSummaryImage()` draws it on an 800×712 canvas and downloads `rewards-<day>.png`; `flashStatus('Image saved')`.

## Tests and gates

- `tests/round3340.test.js`: the version and what's new, `summaryCardSvg`, the button, the export, the docs, the gate, the package and the note length.
- `tools/agent-gate.mjs` adds `summaryCardSvg` (81 checks).
