# Round 3.47.0 — goal milestones, copy sources, small fixes

## What the research says

- The daily web search quota for this workspace was used up on 2026-12-29, so this round has no new web sources. It builds on the 3.44.0, 3.45.0 and 3.46.0 research notes in this folder and on a read of the live 3.46.0 script.
- The goal box already knows the live percent (`goalMath`, `goalTracker`) and sends one note when the goal is reached (`goalNote`). Nothing warned before the end, so a user could miss the last stretch. A single note at 25, 50 and 75 percent, saved per goal in `state.goalMile`, is local and needs no network.
- The points by source card (3.44.0, real calendar month in 3.46.0) only showed its numbers on screen. A `copy sources` button copies the same card as plain text for a message or a note, with each top source's share of the week. The popup already has `copy today` and `copy restore text`, so the same clipboard + hidden textarea fallback is used.
- Small wording bugs from 3.46.0: the popup `copy today` still said `streak 1 days` for a one-day streak (the alert line was fixed, the copy line was not), the pace line said `2 h 0 min saved today`, and the update card said `checked 30 h ago` instead of `checked 1 day ago`.

## The changes

- `goalMilestone` and `GOAL_MILESTONES` (93-stats.js), `state.goalMile` (10-constants.js, 20-storage.js), the milestone note in `paintGoal` (94-flyout.js) and the hook export.
- `sourcesText` (93-stats.js), `copySources()` and the `copy sources` button in the panel source card (94-flyout.js, 95-ui.js), `sourcesCopyText` and the popup `copy sources` button (extension/popup.js, popup.html, popup.css).
- `agoText`, `savedMinText` and the `copy today` handler in extension/popup.js.

## Tests

- `tests/round3470.test.js` (10 new checks), the agent gate (`goalMilestone`, `sourcesCopy`), the popup gate (`popupSourcesCopy`, `popupSmallFixes`) and the render pins.
