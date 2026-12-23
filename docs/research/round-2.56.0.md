# Research note — rewards-automator 2.56.0

Date: 2026-12-22. Goal: find what rewards-automator still misses in the 2026
Rewards program and fix it. This note lists the research, what 2.56.0
changes, and what is still unverified.

## The Bing flyout endpoint

The Bing header flyout calls a same-origin endpoint on www.bing.com:

```
GET /rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards
Accept: application/json
```

It returns `{ isRewardsUser, userId, localizedStrings, userInfo: { balance,
errorCode, catalogItems, orders, promotions[] } }`. Every promotion attribute
is a string ("60", "True"/"False"). The old
`rewards.bing.com/api/getuserinfo?type=1` answers 401 on the 2026-11 site;
the flyout still works and needs no extra grant on Bing pages.

Promotions in the response:

- `name: "level_info"`: `todays_points`, `points_per_pc_search` (or
  `points_per_pc_search_new_levels`), `claimable_points_breakdown` (a JSON
  string with `TotalClaimablePoints`), `level` + `level_keys` +
  `level_values` (the tier name), `progress` / `max` (level period points).
- `attributes.type: "search"`: `progress` / `max` in points, `complete`,
  `originalmax`.
- `attributes.daily_set_date` (MM/DD/YYYY): the Daily set cards for today and
  the next days, `complete`, `hidden`.
- `attributes.type: "daily_checkin"`: the daily check-in partners
  (`partner_X_completed`, `partner_X_currentStep`, `partner_X_totalSteps`,
  `partner_X_points` list with the prize last, `partner_X_streakEnabled`,
  `partner_X_title` key into `localizedStrings` with `titleArg0/1`) and the
  stamp puzzle (`activityProgress` / `activity_max` / `point_max`, e.g. 10 of
  12 stamps, 1,000 points).
- `attributes.type: "StreakProtection"`: `streakProtectionStatus`,
  `remainingDays`, `streakCount`, `isTodayStreakComplete`.
- `attributes.type: "streakbonus"`: `activity_max` (7 or 10 days),
  `activity_progress`, `description` text with the days left and the prize.
  Two promos arrive; the in-progress one has `activity_progress <=
  activity_max`.

Source: g31w0fw0rld "Bing Rewards Auto Search" (greasyfork 573686, v1.3.17,
updated 2026-12), which documents the 2026-08/09/11 payload dumps.

## What 2.56.0 changes

- **Flyout stats source.** `fetchFlyoutStats` runs on Bing pages (not
  rewards.*) every 15 s, same-origin `fetch` with `credentials: 'same-origin'`.
  `flyoutStatsFrom` builds the stats object: `points` (balance), `desktop` /
  `desktopMax` (search progress), `dailySetDone` / `dailySetMax` (today's
  cards, hidden skipped), `today` (`level_info.todays_points`),
  `claimable` (`TotalClaimablePoints`), `pointsPerSearch`, `tier` /
  `tierLevel`, `levelProgress`, `stamps`, `streakProtection`, `streakBonus`,
  `checkIn` and the catalog (`catalogItems` goes to `noteCatalog` and the
  catalog cache, not to `stats`). `mergeStats` stores the new keys; the
  rollover clears `checkIn` (day-scoped).
- **Stamps, protection and streak bonus chips.** `streakExtras` builds the
  Advanced chips: `stamps 10/12 · 1,000 pts`, `streak bonus 4/7 · 105 pts`,
  `protection 14 days`. The streak row shows them next to the streak chips;
  Simple stays clean.
- **Check-in partners as streak chips.** `streakSummary(streaks, checkIn)`
  uses the RSC streaks when present and falls back to the flyout check-in
  partners (search, daily set, app, Edge, new tab, Outlook, visual) with
  step/total and the prize in the title.
- **Level progress.** Advanced debug line adds `level 620/500`.

## Tests

- `tests/round256.test.js`: 8 checks that run the real functions from the
  userscript (no browser, no network): search progress and Daily set
  parsers, level_info, stamps, protection, streak bonus, check-in partners,
  flyoutStatsFrom, fetchFlyoutStats (merge, catalog, throttle, host),
  streakSummary fallback, streakExtras and the wiring pins.
- Total: 341 checks.

## Still unverified

- No live signed-in run in this round. The Brave profile is locked while
  Brave is running, so the live check was not done.
- The flyout response shape comes from the community script's 2026 payload
  dumps, not from a signed-in capture on this PC. Every parser is guarded:
  a missing field just leaves that stat out.
- The `level_keys` / `level_values` names are localized by market; the tier
  falls back to the index (1/2/3) when the key is unknown.
