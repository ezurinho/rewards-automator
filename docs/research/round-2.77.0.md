# Research note — rewards-automator 2.77.0

Date: 2026-12-23 (late morning Central). Goal: keep improving the script with
real fixes and useful features, keep auto invisible and the UI simple. This
note lists what was checked live on the real account, what the community
sources say, what 2.77.0 changes, and what is still unverified.

## Live checks on the real account (2026-12-23, 11:35 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state.** Balance 11,451. Flyout: search 200/200 points done,
  Daily set 3/3 done (12/24 preview 3 open), Bing streak 2/7 done, Bing App
  streak 2/7 done, Daily Set streak partner still `False` (step 6 of 7),
  Edge / Outlook / Visual Search off. `morePromotions`: 10 open of 23, all
  zero-point urlreward promos. The panel on the live `/earn` page reads
  `all done for today`, `today 410`, `streak 110 days`, `goals 23/46`,
  `stamps 8/12 · 1,000 pts`, `streak bonus 6/10 · 150 pts`,
  `protection used up`.
- **The 4 Explore cards are still locked in the flyout.** `Take off soon`,
  `Park with ease`, `Send a smile` and `Stream your favorites` have
  `is_unlocked: "False"`, `complete: "False"`. The 4 done cards (`Bank
  smarter`, `Catch the show`, `Learn song lyrics`, `Drive your way`) stay
  `complete: "True"`. The 4 locked cards unlock on 12/24; the mapped terms
  are already in `EXPLORE_RULES` (`affordable flights to new york`,
  `airport parking`, `flower delivery options`, `latest streaming
  platforms`).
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
- **The panel on the live `/earn` page.** Simple mode shows the hero
  (`200 of 200 pts`), the Pause button, the status, the goal (`Amazon.com
  Gift Card`, `1,549 pts to go`) and the version. Advanced adds the goal
  box, the Today section, the streak chips, the Daily set chips and the
  goals list. The status line said `nothing to claim` with the warning
  `More searches than you need today (0 left). Extra searches may not
  count.` when the day was done and no run had finished in that fresh
  profile; the warning with 0 left is fixed in 2.77.0.
- **The 2026-12-23 review findings.** All the findings of the 2.52.0 review
  are fixed in the code: the claim check uses `stats.liveAt > pAt +
  CREDIT_GRACE_MS` and the exact/covered rule, `resumeAuto` has the
  `otherWorkerFresh` guard, the auto caps use `dailyDayKey`, the rollover
  clears the day-scoped stats, `dailySetToday` uses `dailyDayKey`,
  `punchCardsFromOffers` matches children by stem or declared list,
  `questsFromHtml` only takes real `pcparent` ids, `goalStatusOf` checks
  negative phrases first, the catalog refreshes every 6 hours, the price
  drop note expires after 7 days, an empty API list falls back to the RSC
  payload, `dailySetCardsFromLinks` only reads a real points number, the
  claim record is `sent` until the balance confirms it, `claimCardInfo`
  stops at the card, the claim server action tries `/dashboard` then
  `/earn`, `readRewardsFromPage` keeps the live numbers over the RSC copy,
  the update fallback is pinned to the release tag and checked against that
  tag's `SHA256SUMS.txt`.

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
- **Microsoft Support: Streak protection.** Up to 14 days a calendar year,
  turned on from the Rewards dashboard or the flyout; the script turns it
  on by itself when the account is eligible (2.76.0). This account used all
  its days for 2026.
- **Microsoft Q&A: the 1,000-point puzzle.** 12 pieces, one piece every 7
  days of daily tasks; the 1,000 points pay automatically when the puzzle is
  complete. The script shows it as the `Stamp bonus` goal and the `stamps
  8/12 · 1,000 pts` chip.
- **thefreepoints.com: Rewards App weekly Exclusive Quest.** Up to 70 points
  a week, one activity a day, a missed day cannot be made up. The script
  does the open step with the desktop app UA (2.72.0) and waits 15 minutes
  when no step is open (2.75.0, 2.76.0).
- **The 2026-12-23 r/MicrosoftRewards and community lists.** No new Explore
  terms today; the 4 locked cards keep the terms already mapped. No new
  daily surprise on this account.

## What 2.77.0 changes

- **Today's log: what the script did today.** Every credited action writes
  one short line to `ra_actlog_v1` (`{ day, items: [{ at, text, pts }] }`,
  per Bing day, last 40 lines) through `noteAct(text, pts)`: searches when
  a run finishes (`Searches: 40 searches +200`), Daily set cards, More
  activities, punch card steps, quest steps, app quest steps, Explore on
  Bing cards, the seasonal discovery, the app check-in, the app bonus
  offers, Read to earn, Keep earning cards, claims and the streak
  protection turn-on. A repeat of the same line within a minute is dropped.
  `readActLog` drops another day's log, `actLogSummary` counts the actions
  and adds the points. Advanced shows a `Today's log` block under the Daily
  set chips: the newest 8 lines with the time, the text and the points, a
  `12 actions · +410 pts` summary and a `+N earlier today` line when there
  are more. Simple shows one small line under the status:
  `last: Explore: Bank smarter +10 · 09:14`.
- **Locked cards say when they unlock.** `unlockNoteOf` reads `Unlocks
  tomorrow` / `Unlocks in N days` from the card text, `readEarnGoals` keeps
  it as `unlockNote`, `goalsForDisplay` copies it and the row shows
  `10 pts · unlocks tomorrow` instead of `10 pts · locked`. A card locked
  by level stays `locked`.
- **No more "More searches than you need today (0 left)" warning.**
  `overSearchWarning` keeps the warning only while there are searches left
  to do; a finished day shows just the done line.
- **Tests:** 494 checks (6 new in `tests/round277.test.js`). Offline only.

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
