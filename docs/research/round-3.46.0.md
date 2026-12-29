# Round 3.46.0 — restore text, real month sources, small fixes

## What the research says

- The daily web search quota for this workspace was used up on 2026-12-29, so this round has no new web sources. It builds on the 3.44.0 and 3.45.0 research notes in this folder and on a read of the live 3.45.0 script.
- The 3.45.0 research says Streak Restore is a support form (Earning points -> Broken Streak, once every 60 days, 100+ day streaks once a month). The appeal helper already gives the user a ready-to-copy message; the restore helper only had the steps. A ready-to-copy restore message is the same shape and needs no network call.
- The monthly report counts the local calendar month (`monthRecap`). The points by source card said "this month" but used a rolling 30 days (`d0 - 29 * 86400000`), so the two cards could disagree on the same day. It now starts on day 1 of the local month, and the week uses local calendar days too.
- `flatDays` counted recorded snapshots, not calendar days. If two snapshots were a week apart, the popup could say "points flat 3 days" for three checks over a longer gap. It now walks real calendar days and stops at a missing day.
- The popup maps `Q` to quick tasks since 3.44.0, but the footer key line never listed it. Streak lines also said "streak 1 days" for a one-day streak.

## The changes

- `STREAK_RESTORE_TEXT` (10-constants.js) and `text` in `streakRestore` (93-stats.js); `copyRestoreText()` (94-flyout.js) and the `copy restore text` button in the panel and popup restore cards.
- `pointsBySource` (93-stats.js) uses the local calendar month and week, and adds `share` per row (percent of this week). The panel and popup row tooltips show it.
- `flatDays` (70-engine.js) walks real calendar days and stops at a missing day.
- `streakAlert` (93-stats.js), `paintLive` (94-flyout.js) and the popup meta line say `1 day` for a one-day streak.
- The popup footer keys line and title list `Q quick`.

## Tests

- `tests/round3460.test.js` (10 new checks), the agent gate (`restoreCopy`, `round3460`), the popup gate (`popupRestoreCopy`) and the Chrome render pins.
