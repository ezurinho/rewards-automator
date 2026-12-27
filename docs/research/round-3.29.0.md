# Round 3.29.0 — clickable stats

## What the research says

- The hero stats show today's numbers; one of them (Daily set) maps to an action the popup already has. Making it a button saves a click.

## The change

- Titles on the four hero stats; the Daily set stat is `data-act="daily"` and runs `command('daily')`.
- CSS: `.stat[data-act] { cursor: pointer; }` with a brass hover.

## Tests

- `tests/round3290.test.js`: the version and what's new, the markup, CSS and script, the docs, the gates, the package and the note length.
