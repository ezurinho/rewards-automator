# Round 3.30.0 — stat color cues

## What the research says

- Green means "good" in the popup already (health, done state). The hero stats carry good news too: nothing left today, the Daily set done, points waiting to be claimed.

## The cues

- `data-good` on `#left`, `#dset`, `#claim`; CSS turns the value green `#5fd08a`.

## Tests

- `tests/round3300.test.js`: the version and what's new, the CSS, the three data-good lines, the docs, the gates, the package and the note length.
