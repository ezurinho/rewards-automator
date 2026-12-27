# Round 3.14.0 — level progress, clear words, test notification, copy diagnose

Date: 2026-12-26. Account still suspended: everything is offline (tests, real Edge 159 headless gates, Chrome and Firefox renders, browser check).

## What the round adds

Four small features that make the panel more useful and easier to live with:

1. **Level progress.** The level card says how many points this month are left to the next level.
2. **Clear search words.** One click empties My search words.
3. **Test notification.** A button that sends one test note to check the browser allows them.
4. **Copy diagnose.** Click the diagnose box to copy its text.

## Research

- Microsoft Rewards status levels (official support page, 2026): **Silver** needs 500 points earned in the month; **Gold** needs 750 points earned in the month plus 2 level-up activities. The monthly level bonus is 60 points for Member, 180 for Silver and 420 for Gold. The daily search limit is 15 / 30 / 60 points.
- The level card (3.13.0) showed the level, the daily cap and the coupon. The next question a user asks is "how far am I from the next level?", and the script already has the month points (`stats.month`). `tierNext` answers it with no new request.
- The clear button is the missing pair of the word packs: a pack fills the field in one click, so emptying it should also be one click.
- Notifications are off by default and depend on the browser; a test button lets the user check them without waiting for a run to finish.
- The diagnose box is the support text; clicking it copies it, so the user can paste it in a chat.

## Level progress

- `TIER_NEED = { 1: 500, 2: 750, 3: 0 }` and `TIER_BONUS = { 1: 60, 2: 180, 3: 420 }`.
- `tierNext(tier, monthPoints, level)` is pure: `{ on, next, need, have, left, pct, bonus, line }`. It reads the tier name or the level number. `have` is the month points (0 when missing or bad). `pct` is capped at 100 for the bar.
- Lines: Member `Silver at 500 pts this month · 340 to go` (or `Silver at 500 pts this month · done`), Silver `Gold at 750 pts this month · 150 to go`, Gold `Gold kept · 750 pts a month`.
- The `.tier-next` line sits under `.tier-line` in the level card. The popup header `#tier` title adds the line (`line · next line`). The hook payload adds `tierNext`.

## Clear search words

- The `.clearwords` button (`clear`) sits next to `.customq-count` in the `My search words` label. It hides when there are no words (the input listener and the render sync both set it).
- Clicking it sets `state.customQueries = ''`, saves, renders and flashes `Search words cleared`.

## Test notification

- `testNotify()` sends one `GM_notification` (`Test notification: this is how a run note looks.`), flashes `Test notification sent` and returns true. Without `GM_notification` it flashes `Notifications not available` and returns false.
- The Advanced button `.testnotify` (`test notification`) sits after `run daily tasks now`.

## Copy diagnose

- Clicking `.diagbox` copies `diagLines().join('\n')` with `copyText` and flashes `Diagnose copied` (or `Copy failed`). The box title is `Click to copy`.

## Daily set race

- The CI browser check showed a race: the payload pass (`maybeCompleteDailySetRsc`) posts the Daily set cards while the visit path (`tickDailySet`) can click a card and navigate away mid-pass, losing the answer. `rscDailyBusy` holds the visit path for up to 15 seconds while the pass runs; the pass clears it when it settles.

## Render check race

- The render check showed a race: the periodic tick (1 s) could wipe a flash (`Settings copied`) before the check read it. `tools/render.mjs` now reads the copy and paste flashes with a `MutationObserver` inside the page, so the tick cannot hide the text. The script itself is unchanged.

## Tests and gates

- `tests/round3140.test.js` covers the version and what's new, `tierNext`, `TIER_NEED`, `TIER_BONUS`, `testNotify`, the panel nodes, the hook payload, the extension version, the popup level progress, the docs, the gates, the render tool and the package.
- `tools/agent-gate.mjs` adds `tierNext`, `clearWords`, `testNotify` and `diagCopy` (63 checks). `tools/popup-gate.mjs` adds `popupTierNext` (38 checks). `tools/render.mjs` adds the `levelProgress` case with two screenshots.
