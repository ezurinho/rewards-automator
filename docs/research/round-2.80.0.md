# Research note — rewards-automator 2.80.0

Date: 2026-12-23 (about 13:50 to 14:10 Central). Goal: keep improving the
script with real fixes and useful features, keep auto invisible and the UI
simple. This note lists what was checked live on the real account, what the
community sources say, what 2.80.0 changes, and what is still unverified.

## Live checks on the real account (2026-12-23, about 13:50 to 14:10 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state (flyout JSON).** Balance 11,453. Level `newLevel3`,
  progress 6,518. Daily check-in 8/12. Streak bonus 6/10. Daily set 12/23:
  3/3 done (10 + 10 + 10). Daily set 12/24 preview: 3 open (10 + 30 + 10).
  Explore on Bing: 4 locked (`Take off soon`, `Park with ease`, `Send a
  smile`, `Stream your favorites`, `is_unlocked: "False"`, 10 pts each,
  unlock 12/24) and 4 done (`Bank smarter`, `Catch the show`, `Learn song
  lyrics`, `Drive your way`). `morePromotions`: 23, all done or 0 points.
  `dailySurprise` null, `pointClaim` null, `userGoal` null. Streak
  protection used up for 2026 (`remainingDays` 0).
- **The 2x search multiplier is already active on this account.**
  `userStatus.counters.PCSearch[0]` has `max: 200`, `originalmax: 100`,
  `progress: 200`, `SearchMultiplier: "2"`; `levelInfoPromotion.attributes`
  has `SearchMultiplier: "2"`, `points_per_pc_search: 5`,
  `bing_search_daily_points: 200`. So the daily cap is doubled from 100 to
  200 points (40 searches at 5 points). There is no opt-in offer in the
  flyout (`optin` does not appear in the JSON), so there is nothing to
  activate.
- **The live `/earn` panel with 2.79.0 (46 goals).** `stats: 11,453 pts ·
  today 412 · 200/200 · streak 110 · offers 100`. `plan: all done for
  today`. `goalText: 1,547 pts to go · 11,453 of 13,000 pts · 88.1% · ~4
  days at 412/day` (the goal 13,000 is the auto-picked `$10 Amazon.com Gift
  Card` from the flyout catalog). `status: nothing to claim`. 0 page errors.
  Two bugs showed up:
  - **The daily line said `daily set · not run yet`** while the goals list
    said `Daily set 3/3 · 100% · done` and the daily chips were all ✓. The
    line only reads the script's own run state (`state.dailySet`), so with
    auto off (or a Daily set done by hand) it never says done.
  - **The worth line was empty (`goalWorth: ""`)** and no price drop note
    showed. The flyout catalog (346 items, 67 with dollar titles, e.g. `$5
    Microsoft Gift Card` 5,000, `$10 Amazon.com Gift Card` 13,000) gives
    `catalogDollarRate` 1000 pts/$ → `11,453 pts ≈ $11.45 · goal ≈ $13.00`.
    But the `/redeem` page parse (26 cards, no dollar titles) replaced the
    flyout catalog, so the worth line, the price drop alert and the goal
    pick used the poor list.
- **The `/redeem` page cards.** 26 `<a href="/redeem/sku/...">` anchors; the
  card text is the image alt plus the price and the old price (`Microsoft
  Gift Cards – buy devices, games, and more! 5,000 pts 5,500`), no dollar
  titles. No `catalogItems` in the RSC payload of `/earn`, `/dashboard` or
  `/redeem` (checked: 0 matches in all three).
- **The flyout fetch works on rewards.bing.com.** The relative
  `/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards`
  answers 200 with 1.29 MB and 346 catalog items; the `https://www.bing.com`
  URL fails with CORS from rewards.bing.com. The script uses the relative
  URL, so it works.

## Web sources (2026-12-23)

- **TheNetsky v5 `docs/usage.md` workers.** `doDailySet`,
  `doMorePromotions`, `doPunchCards`, `doClaimBonusPoints`,
  `doAppPromotions`, `doDailyCheckIn`, `doReadToEarn`, `doDesktopSearch`,
  `doMobileSearch`, `doBonusSearches` (default false), `doActivateSearchPerk`
  (default true), `doVisualSearch`. `maxBonusSearches` 110.
- **TheNetsky issue #649 (2026-12-04): bonus searches.** A new task "No
  joke: win 100 points/day. For a limited time: search more. Win more...
  100 more. 3/100 points" — extra searches independent of the normal
  searches, up to 100 points a day. The worker was off by default. Not on
  this account: no bonus search task in the flyout JSON or in the `/earn`
  HTML.
- **Search perk activation (DeepWiki, TheNetsky `ActivateSearchPerk`).**
  Detects "2x"/"3x" search point boosters in the description ("search 2x
  more") or the offerId ("optin_2x") and sends a `reportActivity` opt-in.
  On this account the multiplier is already 2 and there is no opt-in offer,
  so nothing to activate.
- **AVForums Microsoft Rewards thread.** The 2026 redesign, "2X Bing
  searches still going", the 100 extra searches finished in July, the puzzle
  is the 12 stamp bonus, the claim button in the top right.
- **Reddit r/MicrosoftRewards.** "MS Rewards daily limit went back to the
  previous lower value" (the limited-time 100-search offer expired 12/3);
  "For a limited time only, you can earn double your daily..." (the 2x
  offer).
- **Daily Surprise rules.** The gift box appears after 5 searches on
  Bing.com; not on this account.

## What 2.80.0 changes

- **The rich catalog wins.** The catalog keeps its source
  (`catalog.source`: `flyout`, `api`, `flight` or `redeem`). The flyout list
  replaces a redeem list right away (`catalog.source !== 'flyout'` in the
  condition); the redeem page list never replaces a rich catalog
  (`if (catalog.source && catalog.source !== 'redeem') return;`); the API
  and flight lists mark their source too. The cache stores the source
  (`{ at, items, source }`) and old caches without a source are told apart
  by the dollar titles (`catalogDollarRate(cached.items) ? 'flyout' :
  'redeem'`). Result: the worth line, the price drop alert and the
  auto-picked goal use the rich list on rewards.bing.com too.
- **Daily set line says done when the live numbers say done.** `paintDaily`
  reads `stats.dailySetDone`/`dailySetMax` when the script has no run state
  for today: `daily set · done · 3/3 today` (data-daily `done`) instead of
  `daily set · not run yet`. A finished or running run keeps its own line.
- **Hide done goals.** Advanced has a `hide done (N)` button next to `hide
  goals` (`class="goalsbtn donebtn"`, `aria-pressed`): it hides the goals
  that are already done (`state.hideDone`, saved in `ra_state_v1`). The
  button reads `show done (N)` when the done goals are hidden. With 46 goals
  (30 done) the list stays short. The Today header keeps the two buttons on
  the right (`.today-top .goalsbtn{margin-left:auto}`).
- **Week strip per-day points use the same earned rule as the week total.**
  New `dayEarned(history, key)` (today, else the lifetime or balance gain
  over the previous recorded day) is used by `weekPts` and by the week strip
  chip, so the chip and the week pill always agree.
- **Tests:** 512 checks (6 new in `tests/round280.test.js`). Offline only.

## Still unverified

- Whether the 4 locked Explore cards unlock on 12/24 and credit with the
  mapped terms.
- Whether the monthly punch card step 2 (2 × 50 pts) unlocks on 12/24.
- Whether the weekly app quest Thursday step (`pcchild6`) opens on 12/24.
- The Daily Surprise gift box, the 100-searches task and the bonus searches
  task: not on this account.
- Streak protection auto turn-on: cannot be tested live until 1/1/2027
  (used up for 2026).
