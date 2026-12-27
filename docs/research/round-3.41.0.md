# Round 3.41.0 — target ETA

## What the research says

- A pace line without a goal is just a number; the daily target gives it a purpose. ETA turns the pace into "~12 min to target".
- The 2026 Rewards caps are platform independent, so the daily target is the one number the user controls.

## The changes

- `targetEta(now)`: daily target minus today's points, divided by today's pace; `null` when there is no target, no pace or the target is hit.
- Payload: the `eta` field sits before `status`.
- Popup: the pace line adds `~N min to target` and a title that explains the line.
- Panel: the Simple pace line adds the same text.

## Tests

- `tests/round3410.test.js` (8 new checks) and the agent gate `hookEta` check.
