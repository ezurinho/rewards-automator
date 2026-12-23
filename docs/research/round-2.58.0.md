# Research note — rewards-automator 2.58.0

Date: 2026-12-23. Goal: esteban's direct feedback — auto must really search
and stay invisible (no tabs or windows), the UI must be even simpler, and the
goals must be optional and show every goal. This note lists what was checked
live on the real account, what 2.58.0 changes, and what is still unverified.

## Live checks on the real account (2026-12-23)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **The old API is gone.** `https://rewards.bing.com/api/getuserinfo?type=1`
  returns 401. The Bing flyout endpoint
  `https://www.bing.com/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards`
  answers 200 (about 1.3 MB) on `www.bing.com` **and** on
  `rewards.bing.com`. It is the live source: balance, search promo, level
  info, Daily set, stamps, streak protection, streak bonus, check-in
  partners and the catalog.
- **Each search adds 5 points.** The search promo `WW_NewLevel3_search_PC`
  says `progress 15 → 65`, `max 200`, `originalmax 100`, `SearchMultiplier 2`
  and "Earn up to 200 points per day, 5 points per search". Live searches
  moved the counter 15 → 25 → 30 → 40 → 45 → 50 → 55 → 60 → 65, always +5.
  `SearchMultiplier` doubles the daily **cap** (200 vs 100), not the points
  each search pays. 2.57.0 raised `pointsPerSearch` by the multiplier, so the
  plan ran half the searches needed; 2.58.0 uses the real 5 points and the
  real 200 cap.
- **The invisible HTTP search credits.** `GET
  https://www.bing.com/search?q=<q>&form=QBLH` with the account cookies gives
  a results page with `IG:"<32 hex>"`. Then `POST
  /rewardsapp/ncheader?ver=78994489&IID=SERP.5050&IG=<ig>&ajaxreq=1` with
  body `wb=1`, and `POST
  /rewardsapp/reportActivity?IG=<ig>&IID=SERP.5060&q=<q>&form=QBLH&ajaxreq=`
  with body `url=<encoded search url>`. Live check: progress 40 → 45 → 50
  with no tab, no frame and no window. A GET alone does not credit: the two
  report calls are required. No Origin or Referer header is needed.
- **Why auto stopped itself.** The old script merged the page read
  (`activities: []`, `goals: []`) on every 5 s refresh and marked the stats
  fresh even with no values. The no-credit check then compared stale numbers
  and stopped the run after 3 searches with a 30 minute cooldown. Also
  `readSearchCounter` read `Bing Search Streak Day 1 of 7` as the desktop
  counter (1/7) on `/earn`, so the plan was wrong for 15 s. And
  `maybeDailySet` opened a daily-only worker on Bing pages before the flyout
  numbers arrived; the worker got stuck on Explore and pinged every 10 s, so
  `otherWorkerFresh` blocked auto forever. All three are fixed.
- **The live `/earn` page.** Sections: `#streaks`, `#exploreonbing`,
  `#levelup`, `#quests`, `#moreactivities`, `#microsoft`. Each section is a
  `div.react-aria-Disclosure` with an `h2` title, a `p.text-metadata`
  counter (`0/40`, `6/2`, `100/200`, `50/180`) and a `.grid` of cards
  (`[class*="group/ctrl"]`). Card titles: `h3.text-globalBody2Strong`
  (quests), `p.line-clamp-3.text-globalBody2Strong` (Explore, Level up,
  Keep earning), `p.text-globalBody2Strong` (streaks). Card meta:
  `p.text-metadata` with `4/4 tasks`, `Day 1/7`, `Search: 1/1`,
  `Check-in: 0/1`, `+15`, `10`, `Completed`, `Expires in 1 week`. The stamps
  card has a `[role="progressbar"]` with `aria-valuenow` / `aria-valuemax`
  (8/12). The old text parser made 11 junk goals from this page (titles like
  "Warpspeed quiz3 answers =. Use Bing to get there"); the new section parser
  makes 44 clean goals with real progress and status.
- **The live `/redeem` page** has no site goal set and its RSC says
  `isSignedIn:false`, so `parseSiteGoal` stays guarded.

## What 2.58.0 changes

- **Invisible HTTP search runner (default).** `httpSearchStep` does the GET
  and the two report calls through `GM_xmlhttpRequest` (cookies included, no
  CORS). `startRun` picks it first (`canHttpSearch()`), then the hidden
  frame, then the background work tab. `tickHttp` and `watchdogHttp` drive
  the loop; two failed steps fall back to the frame or the tab. `@connect
  www.bing.com` is added for Rewards pages. The runner resumes after a reload
  through `state.runner === 'http'`.
- **Slow credits are not misses.** `CREDIT_GRACE_MS = 2500`. `creditPending`
  stores a `creditCheck` with `dueAt = p.at + 2500` when the stats read is
  older than the search. `checkCreditFresh` ignores reads inside the window
  and asks for a fresh read once; a read after the window with no move counts
  one miss. Three misses still stop the run for 30 minutes.
- **The RSC copy in the HTML never wins over a live read.** On `/earn` the
  `pointsCounters` block in the HTML is the copy from page load: after a
  search the page read still said 75/200 while the flyout said 95/200. The
  page read ran every 5 s and overwrote the fresh flyout numbers, so the
  no-credit check saw no move and stopped the run after 3 searches. Now
  `readRewardsFromPage` marks every key that comes from the RSC copy
  (`rscKeys`). `mergeStats` keeps a `liveAt` time per key and a `liveAt`
  time on the stats for the counters: the RSC copy never overwrites a live
  value, and the no-credit check only counts a live read (flyout, API,
  flight, live page text), never the RSC copy. Live check on `/earn` after
  the fix: 5 searches in 30 s, balance 10,749 → 10,764, today 155 → 170,
  desktop 105 → 120, `stagnant` 0, no frame, no worker tab.
- **Real numbers.** `mergeStats` skips empty arrays (never marks fresh).
  `readSearchCounter` ignores the streak line. `parsePointsCounters` reads
  `balance` as points and `totalPoints` as today. `flyoutHostOk` accepts any
  `*.bing.com` host. `flyoutStatsFrom` sets `claimable = 0` on "No Points
  Claim Data" and does not boost `pointsPerSearch` by `SearchMultiplier`.
- **No worker tab when there is nothing to do.** `maybeDailySet` waits for
  the live numbers on non-dashboard pages (up to 8 s) without burning the 5 s
  check slot, and marks the set finished when the live count is full or the
  points left are 0. `maybeClaimWorker` waits for `stats.at`. The Daily set
  status line only shows for a real Daily set worker (`state.dailyOnly`).
- **Every goal, clean.** `readEarnGoals` reads the `/earn` sections card by
  card: title, points (meta badge or `+N` / `N points`), progress (`N/M
  tasks`, `Day X of Y`, `Day X/Y`, `Search: 1/1`, stamp bar) and status
  (`completed` even with no space like `10Completed`, `in progress`,
  `unlocks tomorrow`, `claim`). `readGoalsFromPage` uses these goals and
  skips the old selectors and the text parser when they exist; the old
  dashboard shape (`#goals .goal-card`) still works.
- **All the goals in the panel.** `goalsForDisplay` adds the streaks (RSC
  streaks, else the flyout check-in partners), the stamp bonus and the streak
  bonus, and skips a flyout streak when a page card has the same title.
  `planActions` keeps grouped goals out of the plan line.
- **Goals are optional.** `showGoals` (default true) and a `hide goals` /
  `show goals (N)` button in the Today header. CSS: `.card:not(.show-goals)
  .goals-list{display:none}` and `.card.show-goals .goals-list{display:flex}`
  (also for Simple). Simple hides the goal box until a goal is set
  (`.card[data-ui="simple"]:not(.has-goal) .goal{display:none}`).

## Still unverified / next

- **Background tab timers.** If the Bing tab is hidden for a long time,
  Chrome may throttle the 1 s tick (about once a minute after 5 minutes).
  The HTTP callbacks are not throttled, but the tick loop is. A future round
  can move the schedule to a `setTimeout` chain or a worker.
- **Daily set cards on `/earn`.** `dailySetCollect` reads stale cards from
  the DOM (past days) while the RSC `dailySetItems` has today's cards without
  links. Today's set is 3/3 done on the live account, so no worker opened;
  when cards are pending the worker may visit old cards. Next round: filter
  the DOM cards by today's RSC offer ids or use the RSC destinations.
- **Explore on Bing worker.** `maybeExploreCards` still opens a background
  tab on `/earn` when Explore cards are pending. A future round can report
  the card through the server action and run the mapped search through the
  HTTP runner, with no tab.
- **`parseOffersRsc`** returns offers with empty titles (wrong block); the
  goals parser uses the DOM sections and the RSC `activityCards` has the real
  Keep earning data. Not needed for 2.58.0.
