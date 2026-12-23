# Research note — rewards-automator 2.76.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what the community sources say, what 2.76.0
changes, and what is still unverified.

## Live checks on the real account (2026-12-23, morning Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state.** Balance 11,451 all morning. Flyout: Daily set 3/3 done
  (12/24 preview 3 open), Bing streak 2/7 done, Bing App streak 2/7 done,
  Daily Set streak partner still `False` (step 6 of 7), Edge / Outlook /
  Visual Search off. `morePromotions`: 10 open of 23, all zero-point
  urlreward promos.
- **The 4 Explore cards are still locked in the flyout.** `Take off soon`,
  `Park with ease`, `Send a smile` and `Stream your favorites` have
  `is_unlocked: "False"`, `complete: "False"`, progress 0. The DAPI list
  shows them as open urlreward cards with 0 progress, but the flyout is the
  source of truth for the lock state and the script skips locked cards. The
  earlier "open" reading in the probe was a probe bug: it compared
  `is_unlocked === false` (boolean) while the flyout sends the string
  `"False"`. The 4 cards unlock on 12/24.
- **The daily check-in puzzle.** The DAPI promo `DailyCheckIn_Parent_PuzzleOffer`
  (`type: daily_checkin`) has `activityProgress: 8` of `activity_max: 12`,
  `point_max: 1000`, `streakCounter: 110`. The flyout `dailyCheckInPromotion`
  carries the same numbers, and `flyoutStamps` already shows them as the
  `Stamp bonus` goal (`8/12 · 1,000 pts`) and the `stamps 8/12 · 1,000 pts`
  chip. Nothing new to claim until 12/12.
- **Streak protection.** The flyout `streakProtectionPromo` says
  `isStreakProtectionOnEligible: "False"`, `streakProtectionStatus: "False"`,
  `remainingDays: "0"`, `autoTurnOn: "False"`, `isFirstTime: "False"`,
  `streakCount: "110"`, `isTodayStreakComplete: "True"`; the HVA list has
  `HVA_StreakProtectionUsedUp`. All the protection days are used up for 2026;
  the toggle cannot be turned on until 2027.
- **Daily surprise.** The flyout `dailySurprisePromotion` is null and the
  Bing homepage has no surprise element on this account today.
- **Quests (live quest pages).**
  - `Spotify playlists on the house` (1/6): `pcchild2` OPEN ("Search on
    Bing, Love it live? Get tickets in time..."), `pcchild7` OPEN ("Watch on
    YouTube, Stay tapped in to Microsoft Rewards"), `pcchild3` / `pcchild4`
    / `pcchild5` locked.
  - `It's on us: 3-month trial of Discord Nitro` (2/4): `pcchild2` OPEN
    (search on 5 of 7 days, 1/5), `pcchild4` locked.
  - `Your holiday movie night is on us` (1/3): `pcchild2` OPEN (1/5),
    `pcchild3` locked.
  - `Sea of Thieves - Cerulean Sheen Cutlass and 5 bonus entries` (1/4):
    `pcchild2` locked (desktop search 1/5), `pcchild3` OPEN (mobile search
    0/7), `pcchild4` locked (claim).
  - `Exploring with Microsoft Edge and Bing` (1/4): `pcchild2..4` locked.
  - `December trends to explore` (1/5) and `Make the most of December`
    (1/4): all steps locked (24 h wait after step 1, done 12/23).
  - `Rewards App weekly Exclusive Quest` (2/8): `pcchild2` (Sunday),
    `pcchild3` (Monday), `pcchild4` (Tuesday), `pcchild6` (Thursday,
    "Secrets of the Arctic", search `Arctic Ocean life cycle`), `pcchild7`
    (Friday), `pcchild8` (Saturday) locked; `pcchild5` (Wednesday) done.
    With the desktop app UA the step titles are clean ("10 points, Secrets
    of the Arctic" -> `Secrets of the Arctic`).
- **DAPI promotions (41).** Open with points: the Bing app migration info
  (1 point, no type), `level_info`, the daily check-in, the puzzle offer
  (8/12, 1000 points), the 4 locked Explore cards and tomorrow's Daily set
  cards (20261224). Nothing new to claim today.
- **The `/earn` RSC offers (52).** 23 open with a hash: the wallpaper HVA
  card (20 points, `isPromotional: true`), 18 zero-point banners and the 4
  locked Explore cards.
- **The `/earn` goals (live DOM read, 40 goals).** Streaks 5 (Stamp bonus
  8/12, Bing Search Streak 2/7 done, Daily Set Streak 5/7, Edge Browsing
  Streak, Bing App Streak 2/7 done), Explore on Bing 8 (4 done, 4 locked),
  Level up 6, Quests 9 (8 pending + 1 done), Keep earning 12 (all done).
  Every quest card carries its quest id from the card link
  (`/earn/quest/<id>`), so the goals list can match the saved steps and the
  waits to the quest goal.

## Quiet Explore: how the search page reports an Explore card

esteban saw the worker tab jump between bing.com, the search page and
`/earn` for every Explore card (3 navigations per card, about 30 refreshes
in a row). The live checks below show how the page does the report, so the
script can send the same calls in the background.

- **The search page report script.** The page loads
  `https://r.bing.com/rp/BrpxSx5hYXbHIZZk1qlX1sdzG44.br.js`:
  `RewardsReportActivity(document.URL)` calls `sj_rra(url)` from
  `https://r.bing.com/rs/5N/rC/nj/F65QO3zckWO35y4X5WA0jU9_sAA.js?or=w`.
  `sj_rra` posts to `/rewardsapp/reportActivity?IG=<_G.IG>&IID=<window.data_iid>&<location.search>`
  plus `&cg=<window.rw_mqs_cg>` when the page sets it, with the body
  `url=<escape(document.URL)>&V=web`. The header script
  (`zhAyM5yqapMccl08bU_FOaqDkQA.br.js`) posts `/rewardsapp/ncheader?ver=<_G.AppVer>&IID=<nc_iid>&IG=<_G.IG>&ajaxreq=1`
  with `wb=1;i=1;v=1`.
- **The rdr=1 redirect.** `https://r.bing.com/rp/Fyj8xf8Y6PN_20w59M6bxqHJIBU.br.js`
  (the BD module) checks the `SRCHHPGUSR` cookie field `HV` / `HVE`. When it
  is set and the URL has no `&rdr=1`, it navigates to
  `location.href + "&rdr=1&rdrig=" + _G.IG`. The second page load sends the
  same two calls with the new IG, `rdr=1`, `rdrig=<first IG>` and `cg`.
  This is the round the 2.61.0 note saw credit the Explore card.
- **The page HTML carries the values.** `_G.IG` (`IG:"<hex>"`),
  `window.data_iid = "SERP.5064"` and `window["rw_mqs_cg"] = "news,beautyproducts,..."`
  are in the search page HTML. The rdr page has a new IG and `data_iid`
  (`SERP.5060`) but no `rw_mqs_cg`, so the category list comes from the
  first page.
- **Background test (headless, real cookies).** GET the search page →
  `IG1`, `data_iid`, `cg`; POST `ncheader` + `reportActivity` (`V=web`);
  GET the same URL with `&rdr=1&rdrig=<IG1>` → `IG2`, `data_iid2`; POST
  `ncheader` + `reportActivity` (`rdr=1&rdrig=<IG1>&cg=<cg>`). All six
  calls answered 200, `IsRewardUser: true`, balance 11,451 (the daily
  search cap is full at 200/200, so the search points did not move).
- **No open Explore card today.** The 4 open cards are done and the 4
  locked cards unlock on 12/24, so the credit itself could not be watched
  live today. The script sends the same calls the page sends, then reads
  the flyout JSON to check the card (`complete: "True"`) or the balance.

## Web research

- **TheNetsky/Microsoft-Rewards-Script v5 README.** Features: Daily Set,
  promotions, punchcards and bonus-point claims; desktop/mobile searches,
  Explore on Bing, Daily Check-In and Read to Earn; optional Visual Search
  and background Edge browsing; streak progress, API-based streak protection
  and verified point reporting; scheduled runs, notifications and a Control
  API. The script covers all of these except the streak protection toggle
  (used up on this account) and Edge browsing (off on this account).
- **DeepWiki for that script.** `ClaimBonusPoints` is the "Claim All" action
  (`reportClaimAllPoints`), which the script already posts. `EnsureStreakProtection`
  turns the protection toggle on over HTTP; `ActivateSearchPerk` activates
  the 2x/3x search multiplier (already active on this account);
  `BonusTracker` handles hidden bonus search promos (none on this account).
- **Microsoft support: streak protection.** 14 days a year, toggle on
  `rewards.bing.com` or the Rewards tab at the top of Bing search results.
  Microsoft Q&A (2026) says the feature was reinstated and the toggle is on
  the Rewards page or the Rewards tab.
- **The daily check-in puzzle (Microsoft Q&A).** 12 pieces, one piece per
  7-day check-in streak, 1,000 points when the puzzle is full. The account
  is at 8/12.
- **Daily Surprise official rules.** A virtual gift box on the Bing homepage
  after the first Bing.com search of the day, for invited participants. Not
  on this account.
- **pointsharvest.com (7/21/26).** Gold tier 100 points/day of searches at 5
  points, Daily Set 30 points, monthly bonuses 700 / 350 / STAR; mobile
  searches folded into the shared cap.
- **thefreepoints.com.** The Rewards App weekly Exclusive Quest pays up to
  70 points a week, one activity a day, a missed day cannot be made up.

## What 2.76.0 changes

- **The next quest step shows in the goals list.** `questStepsFromOffers`
  (quest page offers) and `questStepsFromKids` (app quest page) build the
  step list (`{ id, title, status }` with the clean `stepTitle` name).
  `noteQuestSteps` saves it per Bing day in `ra_quest_steps_v1`
  (`{ day, byId }`, last 16 quests). `questStepsNow` gives the counts and
  the next step (first open step, else first locked step). `goalsForDisplay`
  attaches `nextStep` and `stepCounts` to the goal with that `offerId`, and
  `paintToday` renders a small line `next: <step>` under the row
  (`.gitem.has-next` / `.gnext`). The punch pass writes the steps after
  every quest page read (and after the re-read), the app quest pass writes
  them with the app UA titles.
- **The app quest wait shows as waiting too.** `writeAppQuestWait` keeps the
  quest id of the same-day record, `writeAppQuestWaitId` / `readAppQuestWaitId`
  set and read it, and `completeAppQuest` saves the parent id when it sets
  the 15 minute wait (or the 5 minute wait after a refused action).
  `punchWaitNow` adds the app quest wait to the same map; when both waits
  exist for the same quest, the earlier one wins.
- **Streak protection turns on by itself when the account can.**
  `flyoutProtection` keeps `eligible`, `offerId`, `hash` and `activityType`
  when the toggle is off, the account is eligible (`isStreakProtectionOnEligible`)
  and the days are not used up. `maybeEnableStreakProtection` reports the
  promo once per Bing day (`ra_protect_tried_v1`) through
  `reportFlyoutActivity`, flashes `Streak protection is on` and reads the
  flyout again. Used-up accounts and accounts with the toggle on are
  skipped.
- **Quiet Explore: background calls first, one page at most.** The old
  worker opened the card page, then the search page, then `/earn` for every
  card (3 navigations per card). Now `maybeExploreQuiet` runs on the
  dashboard tab: the flyout report starts the card, `exploreBgSearch` sends
  the search page's own report rounds in the background (GET the page for
  `IG` / `data_iid` / `rw_mqs_cg`, `ncheader` + `reportActivity` with
  `V=web`, GET the `rdr=1&rdrig=<IG>` page, `ncheader` + `reportActivity`
  with `rdr=1&rdrig=<IG>&cg=<cg>`), then `fetchFlyoutJson` checks the card
  (`complete` or the balance went up). A credited card is marked done with
  no tab and no navigation. When the card stays open, the hidden worker tab
  opens the search page once (`exploreSearchUrl(query, ig, true)` with
  `rdr=1&rdrig=<IG>&ra=work`), `tickExplore` stage `page` waits for the
  results and the page's own reports, checks the flyout JSON in the
  background, tries the second term once (`EXPLORE_ALTS`) and closes the
  worker (`shutdownWorker`). The old stages stay for a manager without
  `GM_xmlhttpRequest`. A page that never loads gives up after 30 s, and the
  quiet path waits for the flyout numbers instead of opening the `/earn`
  worker, so nothing loops when there is no work left.
- **Tests:** 488 checks (13 new in `tests/round276.test.js`). Offline only.

## Still unverified / next

- **The 4 locked Explore cards (12/24).** `Take off soon` → `affordable
  flights to new york`, `Park with ease` → `airport parking`, `Send a
  smile` → `flower delivery options`, `Stream your favorites` → `latest
  streaming platforms`. Still locked in the flyout today; not watched live
  yet. The quiet Explore path could not be watched credit a card today for
  the same reason (no open card): the background calls answer 200 and the
  page fallback is the same search page the old flow used.
- **The monthly punch card step 2 (2 cards × 50 points).** Unlocks 24 h
  after step 1 (done 12/23); the 30 minute wait re-checks the card.
- **The weekly app quest Thursday step (`pcchild6`).** Opens 12/24; the
  app UA flow has a 15 minute wait now saved with its quest id.
- **The streak protection auto turn-on.** The account is used up for 2026
  (`isStreakProtectionOnEligible: "False"`), so the report path cannot be
  tested live until 1/1/2027. The code only runs when the flyout says the
  account is eligible and the days are not used up.
- **The daily surprise.** Not on this account.
- **The stuck quest steps** (Nitro, holiday movie, Spotify, Sea of
  Thieves): the server action answers `1:true` and real visits and searches
  do not credit. Microsoft-side.
- **The HVA wallpaper card.** The RSC action answers `1:false`; the 20
  points stay unpaid.
- **The Daily Set check-in partner.** Cards 3/3 done, partner still 0/3
  (`partner_dset_completed: False`). Microsoft-side.
