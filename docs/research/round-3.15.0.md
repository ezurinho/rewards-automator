# Round 3.15.0 — pause from the popup, level perks, streak risk note

## What the research says

- Microsoft Rewards status levels (support page, 2026): Member, Silver and Gold. Silver needs 500 points a month; Gold needs 750 points a month plus 2 level-up activities. Daily search caps: 15 / 30 / 60 points. Monthly level bonus: 60 / 180 / 420 points. Default search bonus: 30 / 90 / 210. Bing Star bonus: up to 300 / 900 / 2,100. Redemption coupon: 100 / 200 points.
- Level-up activities (examples): Bing search 7 days in a row, Bing app check-in 7 days, Daily set 7 days, Bing as default search 14 days, Game Pass Ultimate, Xbox Mastercard.
- Streak protection: 14 days a year, reset on January 1.
- Stamps: 7 days in a row on any streak gives a stamp; 12 stamps give a 1,000 point bonus.
- The 2026 dashboard shows the level, the monthly bonus and the level-up activities done this month (`level_info`).

## Why these three

- The popup has Start, Stop and Daily tasks. The pause buttons (1 hour, until tomorrow) only live in the Advanced panel and the menu. The popup is the fastest place to pause, so the same two buttons belong there.
- The level card (3.13.0) shows the cap and the coupon; the level progress line (3.14.0) shows the points to the next level. The monthly bonus and the level-up activities are the other two numbers on the official table, and the script already reads them (`TIER_BONUS`, `stats.monthlyBonuses.actions`).
- The Simple guard card warns when the streak is at risk, but only if the panel is open. One note a day (when notes are on) tells the user before the day ends.

## Pause from the popup

- The extension hook adds `snooze()` and `tomorrow()`: `snoozeAuto()` and `pauseUntilTomorrow()`.
- The popup adds a second row of buttons: `pause 1 hour` (`#snooze`) and `pause until tomorrow` (`#tomorrow`). They send `ra-cmd` with `snooze` and `tomorrow`, like Start and Stop.
- The buttons are disabled when there is no tab, the script is not injected, the page is blocked or the account is suspended.

## Level perks

- `tierPerks(tier, level, mb)` returns `{ on, bonus, acts, line }`: `monthly bonus +180 pts` (Member 60, Silver 180, Gold 420) and, when `mb.actions.need > 0`, `level-up activities 1/2`.
- The `.tier-perks` line sits under `.tier-next` in the level card. It hides in Simple and when the level is unknown.
- The hook payload adds `tierPerks`.

## Streak risk note

- `streakRiskNote(guard, st, day)` is true when the guard level is `risk`, notes are on (`st.notify`) and `st.streakRiskDay` is not today.
- `render()` sends one note: `Streak at risk: do 1 search or the daily set to keep it.` and stores `state.streakRiskDay = dailyDayKey()`.

## Tests and gates

- `tests/round3150.test.js`: version and what's new, `tierPerks`, `streakRiskNote`, the panel nodes, the popup buttons, the hook, the extension version, the docs, the gates, the render tool, the package and the note length.
- `tools/agent-gate.mjs` adds `tierPerks`, `hookPause` and `streakRiskNote` (66 checks).
- `tools/popup-gate.mjs` adds `popupPause` (39 checks).
- `tools/render.mjs` adds the `levelPerks` checks and the `panel-level-perks-advanced-1440x900.png` screenshot.
