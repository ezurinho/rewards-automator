# Research note — rewards-automator 2.68.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what 2.68.0 changes, and what is still
unverified.

## Live checks on the real account (2026-12-23, morning Central)

All checks ran in a headless Chrome with the account cookies and the app
token, without touching the open browser. No tab or window was opened on the
desktop.

- **The flyout and the app list are unchanged.** Balance 11,406, 41 dapi
  promos, `level_info` month 6,471, year 64,265, today 365, level bonus 700
  COMPLETE, DSE bonus 350 PENDING, Star bonus 50/3,500 COMPLETE, 6 of 2
  level-up actions, search promo `WW_NewLevel3_search_PC` with
  `SearchMultiplier: 2` and max 200. Daily set 3/3 done, Explore on Bing 8
  cards (1 done, 3 unlocked pending, 4 locked), Keep earning all done, the
  two `WW_Rewards_locked_level2_Dec26w4_offer*` cards done.
- **The Star bonus goal read `pending` while the month is COMPLETE.** The
  flyout card `Restructure_Weekly_Bonus_Flyout_HVA` gives `progress: 50`,
  `max: 3500`, and `level_info` gives
  `program_restructure_good_user_bonus_state: COMPLETE` with `prediction: 50`.
  The dashboard shows `Up to 3,500 Points — Bing Star bonus — Earned last
  month: 50/3,500`. `goalsForDisplay` only compared `done >= max` (50 >=
  3500), so the goal and the Advanced `star 50/3,500` chip stayed open.
- **The Edge Browsing Streak read `pending` on Bing pages.** The flyout
  check-in partner has `partner_edge_streakEnabled: True` but
  `partner_edge_toggleDescription: DailyCheckIn_Edge_tooltipDescription_Deactivated`
  and `partner_edge_isEnabled: False`. The RSC streak on `/earn` says
  `isEnabled: false` and the `/earn` card says `How to activate`. On `/earn`
  the goal showed `off`, on Bing pages `pending` with 120 points.
- **The `/earn` header shows `Level up activities 6/2`.** The panel showed the
  6 `hva_*` tasks and the monthly bonuses, but not the activities count.
- **The locked Explore cards read `pending` on `/earn`.** The card text has no
  space between the points and the label: `+10Unlocks tomorrow`. The
  word-boundary check `\bunlocks? tomorrow\b` did not match after `10`, so
  `Take off soon`, `Park with ease`, `Send a smile` and `Stream your
  favorites` showed `pending` until the flyout lock state arrived. The same
  shape hits `10Completed`, `10Claim`, `10In progress` and `10Done`.
- **The catalog carries the sale prices.** The flyout catalog has 346 items
  with the discounted prices (`$1.25 Microsoft Gift Card` 1,465, `$3` 3,000,
  `$5` 5,000, `$10` 10,000) and the redeem page shows the old price struck
  (`5,500`, `3,300`, `11,000`). `catalogItemsFrom` reads `price` first, so
  the goal box, the worth line and the price drop alert use the real price.
- **The dashboard "Coupon (0)" button and the Coupons section.** The Gold
  coupon is a monthly redemption discount (`Coupon (0)` today, no coupon
  available). The script does not redeem, so nothing to automate there.
- **The dashboard "Your perks" sweepstakes card.** `Claim your free entry`
  goes to `/sweeps/v5/signup`, a signup form with personal data. Not
  automated.
- **The monthly bonuses must be claimed.** Microsoft Support and the 2026
  program notes say the level bonus, the default search bonus and the Bing
  Star bonus become available within the first 5 days of the next month and
  must be claimed on rewards.bing.com (they expire after about 30 days). The
  claim flow already clicks the page's own Claim button when "Ready to
  claim" shows points, so it takes them when they appear.
- **The user orders are all `RiskRejected`.** The flyout `userOrders` has 32
  orders with state `RiskRejected` (no date). Not touched by the script.

## What 2.68.0 changes

- **The Star bonus goal is done when the month is COMPLETE
  (`goalsForDisplay`, `streakExtras`).** `starDone` comes from
  `monthlyBonuses.star.done === true`. The Star bonus goal (flyout card or
  `level_info` fallback) shows `done` when the month is COMPLETE, a page goal
  titled `Star bonus` gets `done` too, and the Advanced star chip shows done.
  Without `monthlyBonuses` the old rule stays (`done >= max`).
- **The Edge Browsing Streak shows as off on Bing pages too
  (`flyoutCheckIn`).** A check-in partner whose `toggleDescription` says
  `Deactivated` is off, like the RSC streak `isEnabled: false` on `/earn`.
  `streakEnabled: False` still turns a partner off.
- **The Level up activities goal (`goalsForDisplay`).** From
  `monthlyBonuses.actions` (`level_up_actions_progress` and the need from
  `level_tasks`): a `Level up activities` goal in the Level up group with
  `{ done, max }` and `done` when the count reaches the need. A page goal
  with that title wins.
- **Card labels after a number are read (`readEarnGoals`).** The status
  checks use `(?:^|[^a-z])` instead of `\b` at the start, so
  `+10Unlocks tomorrow`, `10Completed`, `10Claim`, `10In progress` and
  `10Done` match. The 4 locked Explore cards show as locked on `/earn` at
  once.
- **Tests:** 439 checks (5 new in `tests/round268.test.js`). Offline only.

## Still unverified / next

- **The monthly bonus claim on the 1st.** The level bonus, the DSE bonus and
  the Star bonus are claimed from the "Ready to claim" area on the first of
  the next month. The claim flow should take them, but it was not checked on
  the 1st.
- **The search steps of the zero-point quests.** The Discord Nitro quest
  needs searches on 5 separate days; the script's daily searches may or may
  not count for it. The script completes the Activate steps and verifies the
  rest.
- **The Rewards App weekly Exclusive Quest.** The daily steps stay locked
  until the Microsoft Rewards desktop app is installed; the script skips it.
- **The 3-day streak bonus card.** The flyout has a 3-day card (earned 45
  points) and the 10-day card (6/10, 150 points); the script shows the
  10-day one.
- **The Gold coupon.** The dashboard shows `Coupon (0)` today; the coupon
  card text when one is available was not seen.
- **The Daily Set check-in partner.** Today the cards were complete (3/3)
  while the partner said `Activity: 0/3` (the app claim of an older version
  did not mark it). With 2.65.0 and later today's cards stay for the website
  flow, which marks the partner.
