# Research note — rewards-automator 2.57.0

Date: 2026-12-23. Goal: find what rewards-automator still misses in the 2026
Rewards program and fix it. This note lists the research, what 2.57.0
changes, and what is still unverified.

## The 2026 program (what is left to earn)

- **Tiers: Member, Silver, Gold.** Tier status is earned each month: Silver
  needs 500 points in the month, Gold needs 750 points plus two level-up
  activities. Daily search points are capped by tier at 25 / 50 / 100 points
  (5 points per search), and PC and mobile share one cap. The panel already
  shows the tier and the level progress.
- **Monthly bonuses.** Monthly Level Bonus (100 / 300 / 700), Default Search
  Engine Bonus (50 / 150 / 350, Bing as default for 14 days) and the Bing
  STAR Bonus (up to 500 / 1,500 / 3,500, algorithmic). They are paid in the
  first days of the next month and must be claimed on the dashboard or they
  expire. They arrive in the flyout `claimable_points_breakdown`
  (`gub`, `bseb`, `mtb`, ...), so the existing claim worker already claims
  them.
- **Streaks and stamps.** A 7-day streak on any ladder (Bing search, Daily
  set, Edge, Bing app, ...) earns a stamp; 12 stamps pay 1,000 points.
  Streak protection gives 14 days a year and has a toggle on the mobile
  Rewards page. The flyout `StreakProtection` card says if the toggle is on
  (`streakProtectionStatus`), the days left (`remainingDays`), the real
  streak in days (`streakCount`) and if today is kept
  (`isTodayStreakComplete`).
- **Daily check-in partners.** `daily_checkin` carries the ladders (search,
  daily set, app, Edge, new tab, Outlook, visual) with step, total, prize
  and `streakEnabled`. Only the Bing search, Daily set and Visual Search
  ladders can be advanced from a desktop browser; the app, Edge, new tab and
  Outlook ladders need the app or another browser.
- **Limited-time promos.** The search promotion can carry
  `SearchMultiplier` (for example `2`), which doubles the points each search
  pays. The plan must use the boosted value.
- **Read to Earn** is a mobile app activity (Bing app, 30 points a day) and
  is not on the desktop dashboard. **Xbox quests** are not in the flyout or
  the Rewards panel. Both stay out of the script.

Sources: Microsoft Support (streak protection, how to earn points),
pointsharvest.com "Microsoft Rewards' 2026 Overhaul" (2026-07-20),
bing.weeklyquiz.net "How to Earn 10,000 Microsoft Rewards Points Every Month
Fast" (2026-09-24), Pure Xbox (2026-07-17), g31w0fw0rld "Bing Rewards Auto
Search" (greasyfork 573686, v1.3.17, updated 2026-12), kun520ovo "微软积分商城签到
（重构版）" (greasyfork 598579), YisRime "Bing Rewards 挂机助手" (greasyfork
599906), Muverix "Get Microsoft Rewards" (greasyfork 590121).

## What 2.57.0 changes

- **Site goal from the redeem page.** The flyout does not carry the goal the
  user set on the Rewards site (`catalogGoal` is a placeholder), but the
  redeem page HTML does: the `RedeemGoalCard` RSC payload has the SKU link
  (`/redeem/sku/<sku>`), the reward name (`alt`), the balance (`value`) and
  the price (`maxValue`). `parseSiteGoal` reads it, `applySiteGoal` fills an
  empty goal or replaces the auto-picked one (a goal picked by hand or a
  custom goal always wins), and `fetchSiteGoal` runs every 30 minutes on
  Bing and Rewards pages, checks the balance matches the account (slack 30)
  and reads the redeem page itself when the user is on it. The SKU matches
  the flyout catalog item `name`, so the goal price follows the live
  catalog.
- **Flyout catalog fix.** The flyout `catalogItems` carry the name in
  `attributes.title` and the SKU in `name`. 2.56.0 read `it.title || it.name`
  as the title, so on Bing pages the goal picker showed product IDs. Now
  `catalogItemsFrom` reads `attributes.title` / `english_title`, keeps the
  SKU as the id, skips `isWinnerItem`, `isHidden`, non-Shop items and `{0}`
  custom amount templates, and keeps the exact
  `variableItemPointsToCurrencyConversionRatio` as `ratio`.
- **SearchMultiplier.** `flyoutSearchProgress` reads `SearchMultiplier` and
  `flyoutStatsFrom` raises `pointsPerSearch` by the multiplier, so a doubled
  promo plans half the searches.
- **Daily set cards on Bing pages.** `flyoutDailySet` returns `pointsLeft`
  (open cards of today) and `cards` (title, points, done). `flyoutStatsFrom`
  stores `dailySetPointsLeft` and `dailySetCards`; the Today list shows the
  cards on Bing pages when the page has none, and `pointsLeftToday` adds the
  Daily set points left to the `~N pts left today` pill. The rollover clears
  both day fields.
- **Streak protection off warning.** `flyoutProtection` returns
  `{ days: 0, streak, todayDone, on: false }` when the toggle is off;
  `streakExtras` adds a `protection off` chip in the warn color. The
  protection card's `streakCount` fills `stats.streak` when the page has no
  streak number, and `isTodayStreakComplete` marks the streak as kept today.
- **Check-in order.** `flyoutCheckIn` sorts enabled ladders first, then
  bing, daily set, app, Edge, then the rest in Bing's order (`cardPriority`).
- **Worth line in every market.** `catalogDollarRate` uses `ratio` when
  present and the currency from the title (`≈ MXN 100.02`), and keeps the
  old `$`/`£`/`€` title parsing as fallback.

## Tests

- `tests/round257.test.js`: 10 checks that run the real functions from the
  userscript (no browser, no network): SearchMultiplier, Daily set points
  and cards, protection off and streak from streakCount, check-in order,
  flyout catalog shape and filters, worth with ratio and currency,
  parseSiteGoal, applySiteGoal, fetchSiteGoal (account check, throttle,
  redeem page, host) and the wiring pins.
- Total: 351 checks.

## Still unverified

- No live signed-in run in this round. The Brave profile is locked while
  Brave is running, so the live check was not done.
- The redeem page `RedeemGoalCard` shape comes from the g31w0fw0rld payload
  dump (2026-11-19), not from a signed-in capture on this PC. `parseSiteGoal`
  is guarded: a missing card or a signed-out page returns `unknown` and the
  goal is left alone.
- The flyout `SearchMultiplier` attribute comes from the same community
  script; when it is missing the plan uses the base points per search.
