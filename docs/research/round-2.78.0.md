# Research note — rewards-automator 2.78.0

Date: 2026-12-23 (late morning and midday Central). Goal: keep improving the
script with real fixes and useful features, keep auto invisible and the UI
simple. This note lists what was checked live on the real account, what the
community sources say, what 2.78.0 changes, and what is still unverified.

## Live checks on the real account (2026-12-23, 11:35 to 12:52 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state.** Balance 11,451 at 11:35 (11,453 at 12:52 in the second
  check). Flyout: search 200/200 points done, Daily set 3/3 done (12/24
  preview 3 open), Bing streak 2/7 done, Bing App streak 2/7 done, Daily Set
  streak partner still `False` (step 6 of 7), Edge / Outlook / Visual Search
  off. `morePromotions`: 10 open of 23, all zero-point urlreward promos.
  Stamps 8/12 (1,000 pts), streak bonus 6/10 (150 pts), Star bonus
  50/3,500 COMPLETE, level bonus 700 COMPLETE, DSE bonus 350 PENDING, level
  up activities 6/2, streak protection used up for 2026.
- **The 4 Explore cards are still locked in the flyout.** `Take off soon`,
  `Park with ease`, `Send a smile` and `Stream your favorites` have
  `is_unlocked: "False"`, `complete: "False"`. The 4 done cards (`Bank
  smarter`, `Catch the show`, `Learn song lyrics`, `Drive your way`) stay
  `complete: "True"`. The 4 locked cards unlock on 12/24; the mapped terms
  are already in `EXPLORE_RULES` (`affordable flights to new york`,
  `airport parking`, `flower delivery options`, `latest streaming
  platforms`). On `/earn` the goals list reads `10 pts · unlocks tomorrow`
  for all 4.
- **The quest ids changed to `evergreen`.** The live `/earn` page now links
  `WW_evergreen_pcparent_Spotify_punchcard` and
  `WW_evergreen_pcparent_SeaofThieves_CeruleanSheenCutlass_punchcard` (the
  old ids without `evergreen` now redirect to the dashboard). The script
  reads the quest ids from the page links and the `pcparent` ids, so the new
  ids are picked up with no change: `questsFromHtml` on the live `/earn`
  HTML returns 9 quests, and `punchCardsFromOffers` returns the same 9
  parents. The old saved waits and tried ids for the old ids simply expire
  with the Bing day.
- **A new Windows Search Bar quest.** `ENstar_pcparent_FY26_WSB_Dec_punchcard`
  ("Get 100 points. Use the search box on the Windows taskbar to search the
  web, find files, more.") is 4/4 tasks done on this account, so the goals
  list shows it done. It is a Windows taskbar task, not a browser task; the
  script never tries it.
- **Quest steps (live quest pages, raw HTML).** `parseOffersRsc` reads the
  steps of every quest page: Spotify 5 steps (`pcchild2` OPEN "Love it live?
  Get tickets in time...", `pcchild7` OPEN "Watch on YouTube, Stay tapped in
  to Microsoft Rewards", `pcchild3` / `pcchild4` / `pcchild5` locked), Sea
  of Thieves 3 steps (`pcchild3` OPEN, `pcchild2` / `pcchild4` locked),
  Nitro 2 steps (`pcchild2` OPEN, `pcchild4` locked), holiday movie 2 steps
  (`pcchild2` OPEN, `pcchild3` locked), weekly app quest 6 steps (all locked
  today; `pcchild6` Thursday opens 12/24), monthly 1: 4 steps locked,
  monthly 2: 3 steps locked, Explore with Edge: 3 steps locked. The
  `appQuestKids` parser reads the same steps with the desktop app UA.
- **The `/earn` goals (live DOM read, 46 goals).** Streaks 6 (Stamp bonus
  8/12, Bing Search Streak 2/7 done, Daily Set Streak 5/7, Edge Browsing
  Streak off, Bing App Streak 2/7 done, Streak bonus 6/10), Explore on Bing
  8 (4 done, 4 locked), Level up 10 (Level bonus done, Default search engine
  bonus pending, Star bonus 50/3500 done, Level up activities 6/2 done),
  Quests 9 (the Windows Search Bar quest done 4/4, the other 8 pending),
  Keep earning 12 done, Daily set 3/3 done.
- **The panel on the live `/earn` page with 2.78.0 (12:52 Central).** With a
  seeded 8-day history (today 410, the six days before 380, 400, 360, 390,
  350, 300, and an 8th day 300) the week note reads
  `+2,590 pts this week` and the strip tooltip reads
  `Last 7 days: 0 active, streak 0, +2,590 pts`: the 8th day is out of the
  window. With a reached goal (custom goal 10,000, balance 11,451) the goal
  box reads `goal reached · 11,451 pts` and shows the `open redeem page`
  link to `https://rewards.bing.com/redeem` in Advanced and in Simple.
  `run daily tasks now` shows in Advanced and is hidden in Simple. The 4
  locked Explore cards read `10 pts · unlocks tomorrow`. 46 goals, 0 page
  errors.
- **The sign-in warning on the live panel was a false alarm.** The earlier
  dump printed the text of the hidden `.signinwarn` element (innerText of a
  hidden node falls back to its text). `warnHidden` is `true`; nothing is
  shown.

## Web sources (2026-12-23)

- **Microsoft Rewards' 2026 overhaul (pointsharvest.com, 7/20/26).** Level 1
  and Level 2 were replaced by Member / Silver / Gold, re-earned every
  month. Gold needs 750 points and 2 level-up activities a month. Search
  points are capped by tier at 25 / 50 / 100 points a day at 5 points a
  search, and PC and mobile share one cap. Monthly bonuses: level bonus
  100 / 300 / 700, default search engine bonus 50 / 150 / 350, Bing STAR
  bonus up to 500 / 1,500 / 3,500. 7-day streaks give stamps; 12 stamps pay
  1,000 points. The live account matches: Gold, 200/200 search points,
  level bonus 700 COMPLETE, DSE bonus 350 PENDING, Star bonus 50/3,500
  COMPLETE, stamps 8/12.
- **TheNetsky/Microsoft-Rewards-Script v5 README.** Features: Daily Set,
  promotions, punchcards and bonus-point claims; desktop/mobile searches,
  Explore on Bing, Daily Check-In and Read to Earn; optional Visual Search
  and background Edge browsing; streak progress, API-based streak
  protection and verified point reporting; scheduled runs, multiple
  accounts, notifications and a Control API. The script already covers the
  single-account web features: Daily set, More activities, punch cards,
  quests, Explore on Bing, Visual Search, claims, the Bing app channel
  (check-in, read to earn, app bonus offers), Keep earning through the
  flyout report, the seasonal discovery, streak protection and the desktop
  app weekly quest. Multiple accounts, a Control API and scheduled runs do
  not fit a single-account Tampermonkey script that already starts by
  itself on every Bing and Rewards tab.
- **simonDengx/microsoft-rewards-userscript README.** The server action
  channel is reportedly blocked on their side and `reportClaimAllPoints`
  was removed there. On this account the server action still works (2.67.0
  live) and the claim flow is kept.
- **Muverix/Get-Microsoft-Rewards README and safarsin/AutoRewarder PR #27.**
  Same single-account feature set (searches, Daily set, punch cards,
  claims, streak protection); no new web task type that this script does
  not already cover.
- **Microsoft Support: Streak protection.** Up to 14 days a calendar year,
  turned on from the Rewards dashboard or the flyout; the script turns it
  on by itself when the account is eligible (2.76.0). This account used all
  its days for 2026.
- **Microsoft Q&A: the 1,000-point puzzle.** 12 pieces, one piece every 7
  days of daily tasks; the 1,000 points pay automatically when the puzzle is
  complete. The script shows it as the `Stamp bonus` goal and the
  `stamps 8/12 · 1,000 pts` chip.
- **thefreepoints.com: Rewards App weekly Exclusive Quest.** Up to 70 points
  a week, one activity a day, a missed day cannot be made up. The script
  does the open step with the desktop app UA (2.72.0) and waits 15 minutes
  when no step is open (2.75.0, 2.76.0).
- **Microsoft Rewards "Daily Surprise" (official rules, promos.microsoftrewards.com).**
  An instant win game: the gift box opens after some searches and the
  points are credited automatically. Community posts (okirakusupport,
  7/26/26) say the box shows on some browsers and not others. It is not on
  this account, so the script has no path for it yet.
- **The 100-searches task ("本気で！1日100ポイントゲット", okirakusupport 12/13-12/14/26).**
  A limited-time task that pays 100 points for 100 searches in a day showed
  up again for some users in December 2026. It is not on this account and
  the script has no search-count task path; the daily search cap is 200
  points (40 searches) here.
- **Discord Nitro 3-month promo (Central Xbox, 12/14/26).** A Rewards quest
  with 2 activities in 7 days: search on 5 different days and install the
  Rewards app and do an activity. That is the `Discord Nitro` quest on this
  account (2 steps, `pcchild2` open, `pcchild4` locked); the script tries
  the open step with the punch card pass.
- **Edge bonus and TechWiz changes (CoreTutor, TechWiz, December 2026).**
  The Edge bonus was eliminated on 12/6/2026 and the TechWiz quiz points
  were cut. The Edge streak on this account is off; the script skips a
  partner with the toggle off (2.73.0).
- **The 2026-12-23 r/MicrosoftRewards and community lists.** No new Explore
  terms today; the 4 locked cards keep the terms already mapped. No new
  daily surprise on this account.

## What 2.78.0 changes

- **This week's points in the week note.** `weekPts(history, today)` adds
  the points earned on the last seven local days (today and the six before)
  from `ra_pts_v1`, with the same earned rule as `periodTotals`: the day's
  own figure when it is above zero, else the lifetime (or balance) gain
  over the previous recorded day. It returns null when no day in the window
  was recorded, so a fresh install shows no pill. `paintWeek` adds a brass
  pill `+N pts this week` after the best-streak pill and the strip tooltip
  adds `, +N pts`.
- **Open redeem page when the goal is reached.** The goal box has a new
  `open redeem page` link (`target="_blank"`, `rel="noreferrer noopener"`)
  to `rewardsBase() + '/redeem'`. It shows only when the goal is reached
  and the account is signed in; Simple keeps the link.
- **Run daily tasks now in the panel.** Advanced has a `run daily tasks now`
  button (same as the Tampermonkey menu item) between the settings grid and
  the auto toggles. It calls `runDailyNow()` and flashes `Daily tasks
  started.` or `Daily tasks could not start.`. Hidden in Simple (it carries
  the `autoday` class).
- **"Unlocks in N days" cards are locked, not pending.** `readEarnGoals`
  only marked `Unlocks tomorrow` as locked, so a card that says `Unlocks in
  2 days` stayed `pending` and counted as work left today. A second check
  marks it locked, and the row shows `unlocks in 2 days`. `goalStatusOf`
  now reads `Unlocks tomorrow`, `Unlocks in N days` and `Unlocks at Gold`
  as locked too.
- **Tests:** 500 checks (6 new in `tests/round278.test.js`). Offline only.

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
  app UA flow has a 15 minute wait saved with its quest id.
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
- **The Windows Search Bar quest.** `ENstar_pcparent_FY26_WSB_Dec_punchcard`
  is a Windows taskbar task (4/4 done on this account); the script never
  tries it.
