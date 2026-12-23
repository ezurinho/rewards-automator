# Research note — rewards-automator 2.81.0

Date: 2026-12-23 (about 15:00 to 15:40 Central). Goal: keep improving the
script with real fixes and useful features, keep auto invisible and the UI
simple. This note lists what was checked live on the real account, what the
community sources say, what 2.81.0 changes, and what is still unverified.

## Live checks on the real account (2026-12-23, about 15:00 to 15:40 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state (flyout JSON, 52 keys in `flyoutResult`).** Balance
  11,453. `userInfo.promotions` 71, `userInfo.catalogItems` 346 (324 with a
  title and a price, 122 shop items after the hidden/winner/category
  filter). Cheapest shop item: `$1.25 Microsoft Gift Card` 1,465
  (`000400000253`); first shop item above the balance: `$10 Amazon.com Gift
  Card` 13,000 (`000800000064`). Daily set 12/23: 3/3 done. Daily set 12/24
  preview: 3 open (`Upcoming sporting events` 10, `Warpspeed quiz` 30,
  `Daily poll` 10 = 50 pts). Explore on Bing: 4 locked (`is_unlocked:
  "False"`, `locked_category_criteria: "tomorrow"`) and 4 done.
  `morePromotions` 23, all done or 0 points. `dailySurprise` null,
  `pointClaim` null, `userGoal` null. Streak protection used up
  (`remainingDays` 0, `isStreakProtectionOnEligible` False). Daily check-in
  8/12 stamps (1,000 pts), partner `bing` 2/7 done, `dailyset` 5/7 open,
  `sapphire` 2/7 done, `edge` disabled. `levelInfoPromotion`: level
  `newLevel3`, progress 6,518, year progress 64,312, `SearchMultiplier`
  `"2"`, `bing_search_daily_points` 200, `points_per_pc_search` 5,
  `hva_puzzle_pieces_completed_amount` 8, `hva_dailyset_days` 5/7,
  `hva_dailystreaks_bing_days` 2/7, `hva_dailystreaks_mobile_days` 2/7,
  `program_restructure_good_user_bonus_state` COMPLETE (50/3,500),
  level bonus COMPLETE 700, default search engine bonus PENDING 350.
  `userStatus.counters`: `PCSearch` 200/200 (`max` 200, `originalmax` 100,
  `SearchMultiplier` 2), `ActivityAndQuiz` 270/4,780, `DailyPoint`
  470/4,980. `userOrders` has one `RiskRejected` 0-price order.
- **The live panel with 2.80.0 on `/earn`.** 46 goals (23 done), stats
  `11,453 pts · today 412 · 200/200 · streak 110 · offers 100`, plan `all
  done for today`, goalText `1,547 pts to go · 11,453 of 13,000 pts ·
  88.1% · ~4 days at 412/day`, worth `11,453 pts ≈ $11.45 · goal ≈ $13.00`,
  status `nothing to claim`, daily `daily set · done · 3/3 today`, chips
  `✓ bing 2/7 · ○ daily set 5/7 · ✓ app 2/7 · ✱ stamps 8/12 · 1,000 pts ·
  ✱ streak bonus 6/10 · 150 pts · ✓ star 50/3,500 · ✱ protection used up`.
  The chip said `bing 2/7` while the Bing page said `search 2/7`.
- **The live panel with 2.80.0 on the dashboard (`rewards.bing.com`).**
  Stats `11,453 pts · today 412 · 200/200 · daily set 0/3 · streak 110 ·
  offers 2,050`, daily `daily set · not run yet`, plan `3 daily set cards`,
  status `Searches done. Daily set still to do.`, daily chips `○ ○ ○`, 38
  goals (20 done). Two bugs showed up:
  - **The daily set read 0/3.** The dashboard body text has `Daily Set\n\n
    Activity: 0/3` (the Daily Set Streak card in "Your activity"), and
    `parseRewardsText` matched `daily set[^\d]{0,30}(\d{1,2})\s*\/\s*(\d{1,2})`
    across the newlines → `dailySetDone` 0, `dailySetMax` 3. That page value
    is not in `rscKeys`, so it overrode the flyout 3/3 on every refresh.
    The dashboard RSC payload has the real cards: `dailySetItems` 3 items,
    all `isCompleted: true` (checked with `parseDailySetRsc` on the live
    HTML). The dashboard DOM cards (`#dailyset` 3 anchors) carry
    `Completed` in a div inside the link, but `dailySetCardsFromLinks` and
    `dailySetCollect` had no done flag, so the chips stayed `○`.
  - **The Bing page auto-picked the wrong goal.** On a fresh Bing page
    (no saved goal) the flyout catalog landed before the balance:
    `fetchFlyoutStats` calls `autoPickGoal()` before `mergeStats(out,
    'flyout')`, and `autoPickGoal` used `stats.points != null ? ... : 0` →
    the cheapest reward (`$1.25 Microsoft Gift Card`, 1,465) instead of the
    cheapest reward above the balance (`$10 Amazon.com Gift Card`, 13,000).
    The panel read `goal reached · 11,453 pts`, worth `goal ≈ $1.47`.
- **The live panel with 2.81.0 on the dashboard.** Stats `11,453 pts ·
  today 412 · 200/200 · streak 110 · offers 2,050`, daily `daily set ·
  done · 3/3 today` (data-daily `done`), daily tooltip `Tomorrow: 3 cards ·
  50 pts`, daily chips `✓ ✓ ✓`, plan `all done for today`, status `nothing
  to claim`, goal `Amazon.com Gift Card` (the site goal), goalText `1,547
  pts to go · 11,453 of 13,000 pts · 88.1% · ~4 days at 412/day`, worth
  `11,453 pts ≈ $11.45 · goal ≈ $13.00`, chips `✓ search 2/7 · ○ daily set
  5/7 · ✓ app 2/7 · ✱ stamps 8/12 · 1,000 pts · ✱ streak bonus 6/10 · 150
  pts · ✓ star 50/3,500 · ✱ protection used up · ✱ 2x search cap`, 38 goals
  (21 done), 0 page errors.
- **The live panel with 2.81.0 on a fresh Bing page.** Same stats, daily
  `daily set · done · 3/3 today`, chips `✓ ✓ ✓`, goal `$10 Amazon.com Gift
  Card` (auto-picked and saved: `{ kind: 'reward', id: '000800000064',
  title: '$10 Amazon.com Gift Card', points: 13000, auto: true }`),
  goalText `1,547 pts to go · 11,453 of 13,000 pts · 88.1% · ~4 days at
  412/day`, worth `11,453 pts ≈ $11.45 · goal ≈ $13.00`, chips `✓ search
  2/7 · ○ daily set 5/7 · ✓ app 2/7 · ✱ stamps 8/12 · 1,000 pts · ✱ streak
  bonus 6/10 · 150 pts · ✓ star 50/3,500 · ✱ protection used up · ✱ 2x
  search cap`, 36 goals (19 done), 0 page errors.
- **The `/earn` quest pages (9 ids).** `parseOffersRsc` reads every quest
  page. Open steps: Spotify `pcchild2` (`Love it live? Get tickets in
  time...`) and `pcchild7` (`Stay tapped in to Microsoft Rewards`), Discord
  Nitro `pcchild2` (`Make every search count`), WB Holiday Free Movies
  `pcchild2` (`Make every search count`), Sea of Thieves `pcchild3`
  (`Search to complete`). Explore with Bing, the Rewards App weekly quest
  (app UA flow) and BingMonthlyPC Dec/2 are all locked; WSB has 0 offers
  (done).
- **The RSC streaks on `/earn`.** Partner `bing` 2/7 (`isCurrentDayCompleted`
  true), `dailyset` 5/7 (false), `edge` disabled, `bingapp` 2/7 (true).
  `streakLabel('bing')` fell through to `bing` while `checkInLabel('bing')`
  read `search`.
- **The Bing sign-in bar.** Hidden on the signed-in Bing page (`#id_n`
  shows the account name), so it is not a bug.

## Web sources (2026-12-23)

- **TheNetsky repo.** Disabled by GitHub (TOS), so the code and issues are
  not reachable; the v5 notes from 2.80.0 stay the last read.
- **chiihero v4.3.8 (2026-12-15).** Notes are mostly Docker and China
  market fixes; nothing new for the US account.
- **okirakusupport diary 62 (2026-12-21).** The "本気で！1日100ポイントゲット"
  bonus searches task is back for some users, and "Bing検索2倍" (2x Bing
  search) shows for others. A Christmas hidden bonus: "Earn 5 points! Click
  the Christmas decoration on your profile" (one-time 5 pts, profile page).
- **coretutor.blog (2026-12-06).** The Edge 20-point daily bonus is gone.
- **Reddit r/MicrosoftRewards.** The daily surprise gift box shows after
  searches (not on this account); the 100-search offer expired 12/3.
- **Daily Surprise official rules.** The gift box appears on the Bing
  homepage after searches; not on this account (`dailySurprisePromotion`
  null).

## What 2.81.0 changes

- **The dashboard Daily set is 3/3 done, not 0/3.** `parseRewardsText`
  loops over every `daily set ... x/y` match and skips one whose text says
  `streak` or `activity` (the `Daily Set Activity: 0/3` streak card), so a
  real `Daily set 2/3` later in the page still counts. `readRewardsFromPage`
  reads the RSC daily set cards (`parseDailySetRsc`: `dailySetDone` and
  `dailySetMax`, marked in `rscKeys` as page-load data, so a live flyout
  read still wins). Result: the dashboard says `daily set · done · 3/3
  today`, plan `all done for today`, status `nothing to claim`.
- **The dashboard Daily set chips show ✓.** `dailySetCardsFromLinks` and
  `dailySetCollect` set `done` from the card text (`Completed`, `done`, ✓,
  ✔). New `dailySetDoneIds(cards, live, base)` fills the done ids from the
  live flyout cards (match by title, then by order) when the page has no
  mark, and keeps the verified ids from the script's own run.
- **The auto-picked goal waits for the real balance.** `autoPickGoal()`
  returns false while `stats.points == null`, and uses
  `Number(stats.points) || 0` after that. A catalog read that lands before
  the balance no longer picks the cheapest reward; the next render picks
  with the real balance.
- **The search streak chip says `search 2/7` on every page.**
  `streakLabel` maps `bing` to `search` (`/search|^bing$/`).
- **`2x search cap` chip.** `flyoutStatsFrom` stores `multiplier` from the
  search promo (`SearchMultiplier`), `mergeStats` copies it, and
  `streakExtras` adds a chip `2x search cap` with the tooltip `Today Bing
  counts 2x the search points: up to 200 pts instead of 100 pts. 5 points
  per search.`.
- **Tomorrow's Daily set in the daily line tooltip.** New
  `flyoutDailySetNext(promos, todaySlash)` returns `{ date, cards, points }`
  for the next day in the flyout list (hidden cards skipped, the earliest
  day used when today is not in the list). `flyoutStatsFrom` stores
  `dailySetTomorrow`, `mergeStats` copies it, the rollover clears
  `multiplier` and `dailySetTomorrow`, and `paintDaily` sets the daily line
  tooltip: `Tomorrow: 3 cards · 50 pts`.
- **Tests:** 524 checks (12 new in `tests/round281.test.js`). Offline only.

## Still unverified

- Whether the 4 locked Explore cards unlock on 12/24 and credit with the
  mapped terms.
- Whether the monthly punch card step 2 (2 × 50 pts) unlocks on 12/24.
- Whether the weekly app quest Thursday step (`pcchild6`) opens on 12/24.
- The Daily Surprise gift box, the 100-searches task, the bonus searches
  task and the Christmas profile decoration 5-pt bonus: not on this account.
- Streak protection auto turn-on: cannot be tested live until 1/1/2027
  (used up for 2026).
