# Research note — rewards-automator 2.62.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what 2.62.0 changes, and what is still
unverified.

## Live checks on the real account (2026-12-23, 00:47 Central = 22:47 Pacific)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state.** Gold Member (`newLevel3`), 10,884 points, today 290,
  Bing search 200/200, streak 109 days, stamps 8/12 (1,000 pts), streak
  bonus 5/10 (150 pts), Star bonus 50/3,500, Daily set 3/3 done for the
  Dec 22 Bing day.
- **The flyout JSON has the Keep earning cards.** `userInfo.promotions` (75)
  and `flyoutResult.morePromotions` (24) carry the same cards the `/earn`
  page shows in Keep earning: `type: "urlreward"`, `offerid`, `title`,
  `max`, `complete`, `destination`, `is_unlocked`. The 10 open cards worth
  points: `WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout` 20 (Make the
  new year yours), `WW_Rewards_locked_level2_Dec26w4_offer1` 15 (The roots
  of hip hop), `offer2` 15 (Natural wonders), `ENstar_..._VerB_Locked_level2`
  10 (Complete this puzzle), `WW_Bing_MonthlyFeaturedTopic_20261222_31` 10
  (Ancient remedies), `_32` 10 (Italian landmarks), `ENstar_..._Wednesday`
  5 (Quote of the day), `ENstar_..._Tuesday` 5 (Do you know the answer?),
  `ENstar_..._Monday` 5 (Complete this puzzle), `EN_Bing_moreactivities_flight_202606`
  5 (Book Flights with Bing) = 100 points. The flyout also lists old Daily
  set quizzes (`Gamification_DailySet_20261217_Child2` Warpspeed quiz 30,
  open) and hidden/zero-point promo cards.
- **The `/earn` RSC has no `promotionType` for these cards.** The card
  objects carry `offerId`, `hash`, `title`, `points`, `isCompleted`,
  `isPromotional`, `isLocked`, `isUnlocked`, `destination`, `priority` but
  no `promotionType` and no `attributes.type`. `parseOffersRsc` sets
  `promotionType: ''`, so `bonusOfferBase` (`promotionType === 'urlreward'`)
  skips all of them: `completeBonusOffersRsc` never tries the Keep earning
  cards. The `/earn` page itself calls `reportActivity(hash, { offerId })`
  when a card is visible and the server answers `1:false` (2.60 finding).
- **The flyout report endpoint rejects the RSC hash.** `POST
  /msrewards/api/v1/reportactivity` with the RSC hash and `ActivityType:
  'bingredirect'` or `'urlreward'` answers 200 with the anonymous body
  (`IsRewardsUser:false, Balance:0`). The same call with an Explore card and
  its flyout hash works (`ErrorCode:0, I_SUCCESS`). The flyout hash is the
  only one the endpoint accepts.
- **Opening the card URL does not credit it.** The Bing search page for
  `history of hip hop` sends its two `reportActivity` rounds (`V=web`, then
  `rdr=1`) and answers `IsRewardUser:true, Balance:10884,
  DailySearchPointsEarned:200, DailySearchPointsLimit:200`; the flyout card
  stays `complete: "False", progress: "0"`. The search cap was full, so the
  visit did not count as a search either.
- **The `/earn` page sends no server action while it is only viewed or
  scrolled.** 12 s wait, scroll to 60% and 100%, 6 s each: 0 POST requests
  with `Next-Action` or `reportactivity`.
- **`level_info` carries the Level up tasks.** The `hva_*` fields:
  `hva_dailyset_days 5 / 7` (`completed_amount 3 / 4`),
  `hva_dailystreaks_bing_days 1 / 7`, `hva_dailystreaks_mobile_days 0 / 7`,
  `hva_dse_days 0 / 14`, `hva_gamepass_completed False 0 / 1`,
  `hva_mastercard_completed False 0 / 1`, `hva_puzzle_pieces_completed_amount 8`,
  `level_up_actions_progress 6`, `todays_points 290`, `SearchMultiplier 2`,
  `bing_search_daily_points 200`, `points_per_pc_search 5`,
  `program_restructure_good_user_bonus_progress 50 / max 3500`,
  `program_restructure_monthly_level_bonus_max 700` (COMPLETE),
  `program_restructure_monthly_dse_bonus_max 350` (PENDING). The `/earn`
  page shows the same six tasks in the Level up section with only
  `In progress` (no progress bar).
- **Streak protection is used up.** `StreakProtection_Activities_Promotion`
  says `streakProtectionStatus False`, `remainingDays 0`, `streakCount 109`,
  `isTodayStreakComplete True`, `isStreakProtectionOnEligible False`, and
  the flyout adds `HVA_StreakProtectionUsedUp` ("Streak protection expired",
  "You've used up all your streak protection days, it will be reactivated on
  the first day of next year."). The script showed `protection off` with
  "Turn it on in the Rewards app", which is wrong for this account.
- **The flyout Daily set dates are Pacific days.** `dailySetPromotions` has
  `12/22/2026` (3/3 done), `12/23/2026` (3 open) and `12/24/2026` (3 open).
  At 00:47 Central the local date is Dec 23 but the Bing day is still Dec 22.
  `flyoutTodaySlash` used the local date, so the panel read the Dec 23 cards
  as today's set (0/3) until the 2 AM Central rollover.
- **`starbonusdistribution` redirects to sign-in** when fetched without the
  page cookies; the Star bonus card in the flyout is the live source.
- **The old `rewards.bing.com/api/reportactivity` form API is gone.** The
  `/earn` HTML and RSC have no `__RequestVerificationToken` and no
  `reportactivity` string, so the community form body cannot be used.
- **Community scripts (web research).** TheNetsky/Microsoft-Rewards-Script
  (disabled on GitHub) and maephisto666/MS-Rewards-Farmer notes: the July
  2026 redesign broke the old scripts; mobile search points are no longer
  collectable by browser automation; the monthly quest has one step per day
  (next unlocks 24 h later); the Rewards App weekly quest needs the app UA
  token. The old `rewards.bing.com/api/reportactivity` and the
  `ReportActivity?ajaxreq=1` `BingTrivia` trick are from the old site and
  have no token on the 2026 site.

## What 2.62.0 changes

- **`flyoutMoreOffers`.** Reads the Keep earning cards from the flyout:
  `type: "urlreward"`, `max > 0`, not hidden, no `daily_set_date`, with an
  `offerid`. Skips the Daily set (`Gamification_DailySet_`), Explore
  (`exploreonbing`), the Star bonus (`Weekly_Bonus_Flyout`), punch cards
  (`pcparent`/`pcchild`/`punchcard`), the app install card, `/redeem/`
  destinations, redeem/claim ids and search streak cards. Returns
  `{ offerId, title, points, complete, destination }`.
- **`flyoutLevelTasks`.** Reads the six Level up tasks from `level_info`
  (`hva_<key>_days` / `days_max`, else `completed_amount` / `completed_max`,
  `completed` for the one-time actions, `display` to skip hidden tasks).
  Returns `{ key, title, done, max, complete }` with the same titles the
  `/earn` page uses.
- **`flyoutStatsFrom`** stores `moreOffers` and `levelTasks`; `stats` and
  `mergeStats` carry the two new keys.
- **`goalsForDisplay`.** Adds the Keep earning cards in a `Keep earning`
  group and the Level up tasks in the `Level up` group with real progress.
  A page goal with the same title (and points for Keep earning) wins and
  gets the done state or the progress filled, so `/earn` shows nothing
  twice. The Star bonus stays after the Level up tasks.
- **`pointsLeftToday`** adds the open Keep earning points.
- **`planActions`** adds `N keep earning cards` to the plan line.
- **`flyoutTodaySlash`** uses the Pacific Bing day (`dailyDayKey`), so the
  Daily set cards follow the real Bing day in every timezone.
- **`flyoutProtection`** marks `usedUp: true` when the flyout has the
  `HVA_StreakProtectionUsedUp` card; `streakExtras` shows a neutral
  `protection used up` chip instead of the `protection off` warning.
- **`dayWorkLeft`** ignores the multi-day progress goals (groups `Streaks`,
  `Level up`, `Keep earning`), so a finished day reads `Done for today`
  instead of `Still to do: Bing App Streak, ...`.

## Still unverified / next

- **Keep earning card credit.** The flyout endpoint rejects the RSC hash,
  the server action answers `1:false`, and opening the card URL does not
  credit it. The cards are shown in the goals and counted in the points
  left, but the script does not try to complete them.
- **Quest visit tasks.** The quest task href (Bing travel, Microsoft Edge
  page) did not credit in headless. The Edge task needs Edge anyway.
- **Star bonus page.** `https://rewards.bing.com/starbonusdistribution`
  redirects to sign-in without the page cookies; the flyout card is the
  live source.
- **Explore card search topics.** The live card descriptions name the topic.
  The current rules map the 8 live cards to real searches; a new card topic
  may need a new rule.
