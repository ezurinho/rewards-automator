# Round 3.45.0 — Streak Restore helper

## What the research says (2026)

- **Streak Restore is a support request.** Microsoft Rewards does not restore a broken streak by itself. You open the Rewards support page, sign in, pick **Earning points**, then **Broken Streak**, and send the form with the missed day.
- **Who can ask.** Eligible users can ask once every 60 days. A streak of 100 days or more can be restored once a month.
- **Streak Protection is different.** Protection gives 14 days a year (renewed each year, not earnable). When the toggle is on and a daily task is missed, one day is used and the streak stays. The script already reads the protection card and turns the toggle on by itself.
- **The support page needs a sign-in.** Both `https://rewards.microsoft.com/support` and `https://rewards.bing.com/support` redirect to the Microsoft sign-in page, so the helper only links to the page and never opens it.
- **Sources.** howpremium (Oct 2026), itechguides (Aug 2026), rottenwifi (Oct 2026) and Thurrott (2024) all describe the same flow: support -> Earning points -> Broken Streak, once every 60 days, once a month for 100+ day streaks.

## The changes

- `streakRestore(st, stored, day, dismissed)` (93-stats.js): returns `{ on, broken, best, cur, long, line, url, steps }`. `broken` is true when the current streak is 1 or 0 and the best streak is 2 or more. `long` is true when the best streak is 100 or more.
- `noteStreak(streak, day)` and `readStreakLog()` (20-storage.js): keep `{ best, last, day }` in `ra_streak_v1`.
- `dismissStreakRestore()` (92-discovery.js): saves today's Bing day in `state.streakRestoreDay`.
- UI: the panel card `Streak broken?` with the 3 steps and the support link, the `got it` button, and the popup card `#restore` with the same steps and link.
- Hook: payload `streakRestore`; command `restoreSeen`; exports `streakRestore`, `noteStreak`, `readStreakLog`, `dismissStreakRestore` and `dailyDayKey`.

## Tests

- `tests/round3450.test.js` (10 new checks), the agent gate (`restoreHelper`), the popup gate (`popupRestore`, `popupRestoreClose`) and the Chrome render.
