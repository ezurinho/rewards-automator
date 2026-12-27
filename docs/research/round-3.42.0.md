# Round 3.42.0 — the flat points notice

## What the research says

- A Rewards account that stops earning points is usually suspended, signed out, or hit by a site maintenance window; the points history is already stored day by day, so a flat stretch is easy to spot.
- Copying the day summary is a quick share; adding the ETA makes it useful for planning.

## The changes

- `flatDays()`: walks the recorded days back from today and counts the days where the points total did not go up; returns 0 when fewer than 3 days are stored.
- Payload: the `flat` field sits before `status`.
- Popup: a new `#flatline` in amber shows `points flat N days — check your account` when `flat >= 3`.
- `copy today` adds `· ~N min to target` when the ETA is set.

## Tests

- `tests/round3420.test.js` (8 new checks) and the agent gate `hookFlat` check.
