# Research note — rewards-automator 2.75.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what the community sources say, what 2.75.0
changes, and what is still unverified.

## Live checks on the real account (2026-12-23, morning Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state.** Balance 11,451. Flyout: Daily set 3/3 done (12/24
  preview 3 open), Bing streak 2/7 done, Bing App streak 2/7 done, Daily Set
  streak partner still `False` (step 6 of 7), Edge / Outlook / Visual Search
  off. `morePromotions`: 10 open of 23, all zero-point urlreward promos.
- **Explore on Bing.** 4 cards done (`Bank smarter`, `Catch the show`,
  `Learn song lyrics`, `Drive your way`) and 4 still locked (`Take off
  soon`, `Park with ease`, `Send a smile`, `Stream your favorites`):
  `is_unlocked: "False"`, `complete: "False"`, progress 0. The terms for
  the 4 locked cards map right already: `affordable flights to new york`,
  `airport parking`, `flower delivery options`, `latest streaming
  platforms`.
- **Quests (live quest pages).**
  - `Spotify playlists on the house` (1/6): `pcchild2` OPEN ("Search on
    Bing, Love it live? Get tickets in time...", href
    `bing.com?form=ML2X8X&OCID=ML2X8X&PUBL=RewardsDO&CREA=ML2X8X`),
    `pcchild7` OPEN ("Watch on YouTube, Stay tapped in to Microsoft
    Rewards", href `youtube.com/@microsoftrewards?form=ML2Y0X`),
    `pcchild3` / `pcchild4` / `pcchild5` locked. The page says "Search Bing
    for three days (within a 14-day period)" and "To get your next punch,
    wait 24 hours then come back".
  - `It's on us: 3-month trial of Discord Nitro` (2/4): `pcchild2` OPEN
    (search on 5 of 7 days, 1/5), `pcchild4` locked.
  - `Your holiday movie night is on us` (1/3): `pcchild2` OPEN (1/5),
    `pcchild3` locked.
  - `Sea of Thieves - Cerulean Sheen Cutlass and 5 bonus entries` (1/4):
    `pcchild2` locked ("Search with Bing on desktop (1/5 days complete)"),
    `pcchild3` OPEN ("Search with Bing on mobile (0/7 days complete)", href
    `bing.com/search?q=Sea+of+Thieves+News&form=ML2Y4V...`), `pcchild4`
    locked (claim).
  - `Exploring with Microsoft Edge and Bing` (1/4): `pcchild2..4` locked.
  - `December trends to explore` (1/5) and `Make the most of December`
    (1/4): all steps locked (24 h wait after step 1, done 12/23).
  - `Rewards App weekly Exclusive Quest` (2/8): `pcchild2` (Sunday),
    `pcchild3` (Monday), `pcchild4` (Tuesday), `pcchild6` (Thursday,
    "Secrets of the Arctic", search `Arctic Ocean life cycle`), `pcchild7`
    (Friday), `pcchild8` (Saturday) locked; `pcchild5` (Wednesday) done.
- **DAPI promotions (41).** Open with points: the Bing app migration info
  (1 point, no type), `level_info`, the daily check-in, the puzzle offer
  (`DailyCheckIn_Parent_PuzzleOffer`: `activityProgress: 8` of 12 pieces,
  `point_max: 1000`, `progress: 0`), the 4 locked Explore cards and
  tomorrow's Daily set cards (20261224). Nothing new to claim today.
- **The `/earn` RSC offers (52).** 23 open with a hash: the wallpaper HVA
  card (20 points, `isPromotional: true`, no promotion type), 18 zero-point
  banners and the 4 locked Explore cards.
- **The HVA wallpaper card cannot be claimed through the RSC action.** The
  `/earn` RSC server action (`Next-Action: 707e6eb1...`, body
  `[hash, 11, { offerid: WW_BICNewYearWallpaperDec26_Activation_Banner,
  isPromotional: true, timezoneOffset }]`) answers `1:false`; the balance
  stays 11,451 and the flyout card stays `complete: True` with no points.
  The card stays skipped.
- **The multi-day search steps do not credit with real visits either.**
  - Spotify `pcchild2`: opened the step link (Bing homepage with the quest
    params) and did a real search from the search box (`concerts near me`,
    the page's own `reportActivity` fired) → the step stays OPEN, balance
    11,451.
  - Spotify `pcchild7`: opened the YouTube link for 9 s → the step stays
    OPEN.
  - Sea of Thieves `pcchild3`: a desktop search of the step link (the
    search page's `reportActivity` fired) → the step stays OPEN, 0/7.
  - Sea of Thieves `pcchild3`: a mobile UA and mobile viewport search of
    the step link (`reportActivity` fired with `dmreload=1`) → 0/7.
  - The quest server action answers `1:true`, then a mobile search → 0/7.
  These steps are stuck on the Microsoft side, like the Discord Nitro and
  holiday movie steps (2.73.0).
- **Streak protection.** The flyout `streakProtectionPromo` says
  `streakProtectionStatus: "False"`, `remainingDays: "0"`,
  `isStreakProtectionOnEligible: "False"`; the `/earn` RSC says
  `streakProtection: { isProtectionOn: false, remainingDays: 0 }`. All the
  protection days are used up for 2026; the toggle cannot be turned on
  until 2027 (Microsoft Q&A reports the same "locked until 2027").
- **Daily surprise.** The flyout `dailySurprisePromotion` is null and the
  Bing homepage has no surprise element on this account today.
- **Other sources.**
  - TheNetsky/Microsoft-Rewards-Script README (v5): Daily Set, promotions,
    punchcards and bonus-point claims; desktop/mobile searches, Explore on
    Bing, Daily Check-In and Read to Earn; optional Visual Search and
    background Edge browsing; streak progress, API-based streak protection
    and verified point reporting; scheduled runs, notifications, Control
    API. The script covers all of these except the streak protection toggle
    (used up on this account) and Edge browsing (off on this account).
  - DeepWiki for that script: `EnsureStreakProtection`, `ClaimBonusPoints`,
    `ClaimReward`, `ActivateSearchPerk`; the new dashboard toggle is a
    Server Action.
  - thefreepoints.com: the Rewards App weekly Exclusive Quest pays up to 70
    points a week, one activity a day, a missed day cannot be made up.
  - pointsharvest.com (7/21/26): Gold tier 100 points/day of searches at 5
    points, Daily Set 30 points, monthly bonuses 700 / 350 / STAR; mobile
    searches folded into the shared cap; "Keep earning" and Explore on Bing
    are variable.
  - Microsoft Q&A: streak protection days used up / locked until 2027.

## What 2.75.0 changes

- **Waiting quests show as waiting in the goals list.** `readEarnGoals`
  reads the quest id from the card link (`/earn/quest/<id>`) and keeps it
  as `offerId`. `goalsForDisplay` copies it and, when `st.punchWait` has a
  future wait for that id, sets `status: 'waiting'` and `waitAt`. The goals
  list row reads `waiting · next look 09:45` (`formatTime`). A quest with
  no wait stays `pending`, a done quest stays `done`, and a waiting quest
  is not work left today (`dayWorkLeft` only counts `pending` and `claim`).
  `paintToday` fills `stats.punchWait` from `punchWaitNow()`, which keeps
  only the waits still in the future for today's Bing day.
- **The app quest wait is saved per Bing day.** `ra_appquest_wait_v1`
  (`{ day, at }`) with `readAppQuestWait` / `writeAppQuestWait`. When no
  step is open the 15 minute wait is saved, a page reload keeps it (no
  request while it waits), a wait from another day is ignored, a done step
  clears it, and `Run daily tasks now` clears it too.
- **Quest step names come from the ariaLabel.** `parseOffersRsc` falls back
  to `obj.ariaLabel` when a step has no title, and `stepTitle` keeps the
  part after the first comma: `Search on Bing, Love it live? Get tickets in
  time...` → `Love it live? Get tickets in time...`. The flash reads
  `Quest step done: Love it live? Get tickets in time...` instead of the
  card title (`Keep earning` for the Nitro quest).
- **Tests:** 475 checks (7 new in `tests/round275.test.js`; the 2.46.0 /
  2.47.0 / 2.60.0 / 2.67.0 / 2.72.0 / 2.74.0 harnesses pass the new
  helpers). Offline only.

## Still unverified / next

- **The 4 locked Explore cards (12/24).** `Take off soon` → `affordable
  flights to new york`, `Park with ease` → `airport parking`, `Send a
  smile` → `flower delivery options`, `Stream your favorites` → `latest
  streaming platforms`. Not watched live yet.
- **The monthly punch card step 2 (2 cards × 50 points).** Unlocks 24 h
  after step 1 (done 12/23); the 30 minute wait re-checks the card.
- **The weekly app quest Thursday step (`pcchild6`).** Opens 12/24; the
  app UA flow (2.72.0) has a 15 minute re-check, now saved.
- **Streak protection.** Used up for 2026 (`remainingDays: 0`); comes back
  on 1/1/2027. The script shows the used-up chip; turning the toggle on
  automatically is not built (it is a Server Action and cannot be tested
  now).
- **The monthly bonus claim on the 1st.** Not checked on the 1st.
- **The stuck quest steps** (Nitro, holiday movie, Spotify, Sea of
  Thieves): the server action answers `1:true` and real visits and searches
  do not credit. Microsoft-side.
- **The HVA wallpaper card.** The RSC action answers `1:false`; the 20
  points stay unpaid.
- **The Daily surprise.** Not on this account today.
