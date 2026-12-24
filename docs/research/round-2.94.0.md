# Round 2.94.0 research: streak protection, the Simple streak guard and the history sparkline

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 2.94.0 changes: a clear streak warning in Simple when the streak is at risk
or the Daily set is not done and the Bing day is almost over, and a nicer
sparkline for the points history.

## 1. Streak protection (Microsoft Rewards, 2026)

From the Microsoft support page "Microsoft Rewards Streak protection" and the
2026 community notes:

- Everyone starts with **14 protection days** a year. They are renewed every
  calendar year and cannot be earned.
- When the toggle is **On** and you miss a daily task, the system uses one
  protection day and keeps the streak at its current state.
- The toggle lives on the Rewards page, a little below the Daily set (on mobile
  it is next to the Daily set). When the 14 days are used up, protection is no
  longer available until the new year.
- The Rewards day follows **Pacific Time** (midnight Pacific, 08:00 UTC in
  winter, 07:00 UTC in summer), not the local midnight. A Daily set finished
  after midnight Pacific counts for the next day, so a late task can still
  break the streak. Completing the Daily set on time matters for the streak;
  searching alone keeps the Bing search streak, not the Daily set streak.

What the script already reads from the flyout (`StreakProtection` promo):
`streakCount` (the streak in days), `remainingDays` (protection days left),
`streakProtectionStatus` (the toggle), `isTodayStreakComplete` (today done),
`isStreakProtectionOnEligible` (the account can turn it on) and the
`StreakProtectionUsedUp` card. 2.76.0 already turns the toggle on by itself
when the account can. Advanced already shows the chips `protection 14 days`,
`protection off` or `protection used up`.

What was missing: a clear warning in **Simple** when the day is almost over.
Before 2.94.0 Simple showed one small warn pill (`streak 111 days · at risk ·
resets in 29m 58s`) only when the streak itself was at risk, and said nothing
when the streak was already kept by a search but the Daily set cards were
still open with little time left.

## 2. The Simple streak guard

New pure functions:

- `dailySetLeft(st)` returns `{ known, done, max, left }` from the live
  `dailySetDone` / `dailySetMax` numbers first and the flyout card list
  (`dailySetCards` with `done` flags) second. `known` is false when the page
  gave no Daily set numbers.
- `protectionNote(prot)` returns one short line: `protection: 14 days left`,
  `protection used up`, `protection is off` or empty.
- `streakGuard(st, now, doneToday, info)` returns null or one card:
  - **risk** (the streak is not kept today and the Bing day ends in 6 hours or
    less): title `streak at risk`, time `resets in 29m 58s`, sub `do 1 search
    or the daily set to keep it`, note `daily set: 2 cards left` and the
    protection line.
  - **dset** (the streak is already kept, the Daily set is not done and the
    Bing day ends in 6 hours or less): title `daily set not done`, time
    `resets in 29m 58s`, sub `finish the daily set for the points`, note
    `2 cards left` and the protection line.

The guard card sits under the status line in Simple (Advanced hides it:
`.card[data-ui="advanced"] .guardline`). When the guard shows, it takes the
place of the small risk pill so Simple has one clear warning, not two. The
countdown ticks every second with the reset line (`paintReset`). The 6 hour
window is the same `STREAK_RISK_MS` the risk pill already used.

```
streak at risk                              resets in 29m 58s
do 1 search or the daily set to keep it
daily set: 2 cards left   protection is off

daily set not done                          resets in 29m 58s
finish the daily set for the points
2 cards left   protection: 14 days left
```

## 3. The history sparkline

The Advanced Points history block had 14 plain bars (2.90.0). 2.94.0 keeps the
14 day columns (`.hbar`, with their titles and the `hit` / `today` classes) and
draws a sparkline over them:

- `historySpark(history, today, n)` is pure: it takes the same `historyDays`
  rows, scales the points earned per day into a 100 x 100 box (percent
  positions, so it fits any width), and returns the smooth line path (`d`),
  the area path under it (`area`), the base line (`base` = 96) and the best
  day. The line is a smooth curve (control points at the middle x of each
  segment, same y as the ends, so it never overshoots). Null when no day was
  recorded.
- The SVG (`.hspark`, `viewBox="0 0 100 100"`, `preserveAspectRatio="none"`)
  draws a dashed base line, the soft brass area (linear gradient 32% to 0%)
  and the 2 px line with `vector-effect: non-scaling-stroke`.
- The dots are HTML (`.hdot`) placed by percent, so they stay round at any
  width: a small brass dot on every day with points, a light dot on the best
  day and a bigger ringed dot on today.
- The columns are soft brass bars (gradient fill, 22% for empty days) with a
  hover highlight; today's column gets a brass ring.
- A small axis row (`.haxis`) shows the first day label on the left and
  `today` on the right.

## 4. Sources

- Microsoft support: Microsoft Rewards Streak protection
  (https://support.microsoft.com/en-us/accounts-billing/rewards/microsoft-rewards-streak-protection)
- Microsoft Q&A: streak ended with protection on (Pacific Time mismatch)
  (https://learn.microsoft.com/en-us/answers/questions/2342491/why-was-my-streak-ended-when-i-completed-the-daily)
- Microsoft Q&A: streak protection toggled on by itself
  (https://learn.microsoft.com/en-us/answers/questions/5726608/ms-repeatedly-turning-on-streak-protection-reporti)
- Microsoft Q&A: streak protection locked until 2027
  (https://learn.microsoft.com/en-nz/answers/questions/5855593/streak-protection-locked-until-2027-not-following)
- When does Microsoft Rewards reset (2026)
  (https://www.itechguides.com/when-does-microsoft-rewards-reset-search-limits-daily-sets-streaks-and-xbox-quests/)
- Bing Rewards streaks: how to keep your streak alive (2026)
  (https://bingquizzes.com/bing-rewards-streaks-how-to-keep-your-streak-alive/)

## 5. Still unverified

- The real account on a day when the streak is at risk (the live account had
  its streak kept and the Daily set done on 2026-12-24; the guard is covered by
  the render with a shifted clock and by the offline tests).
- The real account with protection days left (the live account shows
  `protection used up`; the `protection: 14 days left` note is covered by the
  render and the offline tests).
- The sparkline on a real account with many recorded days (the live check
  recorded only today; the render covers 14 days).
