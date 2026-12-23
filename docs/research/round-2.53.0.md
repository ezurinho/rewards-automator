# Research note — rewards-automator 2.53.0

Date: 2026-12-22. Goal: fix what esteban reported on the real site and make
the panel simpler. This note lists the report, what the 2026 Rewards page
shows, what 2.53.0 changes, and what is still unverified.

## The report

- esteban: "dice 20/20 cuando me faltan muchos puntos, voy 65 de 200 xd, no
  continua" and "quiero el ui mas simple".
- The panel said `20/20` (planned searches) while the real page said
  `65/200` points. The ring was counting searches, not points, so it looked
  done when 135 points were still missing.
- Auto stopped after 20 searches because `autoStartPlan` clamped the plan to
  20. With 65 of 200 points, 27 searches are still needed (135 / 5), so the
  run stopped early and did not continue.

## What the 2026 Rewards page shows

- The search counters are points: `Desktop 65/200` means 65 of 200 points
  today. At 5 points per search that is 27 searches left (135 / 5, rounded
  up). The cap depends on the account tier (25, 50 or 100 points per day in
  the 2026 program, 200 on this account).
- The RSC payload carries `pointsCounters` (`pc`, `mobile`, `dailyOffer`,
  `totalPoints`) and `combinedSearch`. The DOM labels `Desktop 65/200` and
  `Mobile 0/0` are the same numbers.
- The page has no "claim all" button anymore; the Daily set cards, More
  activities, punch cards and goal cards are the tasks left.

## Community scripts (2026-12)

- **PointsHarvest.** Reads live counters and searches until points stop
  growing, not until a fixed count. The stop rule is the real counter, not
  the plan.
- **yt2399 (greasyfork 588476).** Uses 120-180 s delays between searches and
  reads streaks from the RSC payload.
- **HeSheng11414/microsoft-rewards-auto.** Lists the three task places and
  says `#moreactivities` cards must be clicked.

## What 2.53.0 changes

- **The ring shows real points.** `heroProgress` reads the live counters
  (`desktop/desktopMax`, `mobile/mobileMax`) and returns the real daily
  points: `65` / `of 200 pts` / `33%`, label `Points today`. When the
  counters are missing it falls back to the planned searches
  (`20` / `of 20 searches`). `searchPointsLeft` adds the points left in both
  phases. The phase chips in Advanced show the live numbers:
  `Desktop 65/200`, `Mobile 0/0`.
- **Points left in the plan and the status line.** `planActions` starts with
  `135 pts left · 27 searches · ...`. `statusText` says
  `Starting automatically: 135 pts left (27 searches).`,
  `Auto is off. Switch it on: 135 pts left (27 searches).`,
  `Searching… 135 pts left · 12/27 done.` and
  `Next search in 0:08 · 135 pts left · 12/27 done.`
- **Auto keeps going until the daily cap.** `autoStartPlan` no longer clamps
  the plan to 20 searches. It plans every search the live counters still
  miss: 27 searches for 65/200, 40 for 0/200, up to 100 per phase. The
  fallback plan (no live numbers) is 40 searches. The old "above the usual
  daily cap" warning is now `More searches than you need today (N left).
  Extra searches may not count.`
- **Simpler Simple mode.** Simple hides the mode picker, the phase chips,
  the RGB button, the streak and points pills, the last run line, the goal
  list and the worth line. Simple shows: header, ring with real points,
  Pause auto, status, goal (name, bar, main line, claim), Today (plan line +
  daily set chips), reset line, update card and footer. Advanced keeps
  everything, including the debug line.
- **Tests:** 301 checks (7 new in `tests/round253.test.js`). Offline only.

## Live check (2026-12-22)

- The Chrome profile on the PC is signed out of Microsoft Rewards (the
  `webisession` cookie expired on 2026-12-20).
- esteban uses Brave and is signed in at `rewards.bing.com/earn`. The Brave
  profile (`AppData/Local/BraveSoftware/Brave-Browser/User Data`) is 7.3 GB
  and Brave is running, so the `Cookies` file is locked and a copy failed
  with `WinError 32`. The live check on Brave was not done in this round.
- Still unverified live: the exact `65/200` label text on esteban's page
  (the code reads `Desktop 65/200` and `Bing search 65/200` as points), the
  server action POST for this account, and the RSC field names for streaks,
  quests and the activation offer. All of these come from the 2.51.0 payload
  capture and community scripts, not from a signed-in run.
