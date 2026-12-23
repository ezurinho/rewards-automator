# Research note — rewards-automator 2.67.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what 2.67.0 changes, and what is still
unverified.

## Live checks on the real account (2026-12-23, morning Central)

All checks ran in a headless Chrome with the account cookies and the app
token, without touching the open browser. No tab or window was opened on the
desktop.

- **The `/earn` Quests list has zero-point quests.** The page shows 9 quests:
  `Spotify playlists on the house` (1/6 tasks), `It's on us: 3-month trial of
  Discord Nitro` (0/4), `Sea of Thieves - Cerulean Sheen Cutlass and 5 bonus
  entries` (0/4), `Exploring with Microsoft Edge and Bing` (0/4), `Rewards
  App weekly Exclusive Quest` (0/8), `Your holiday movie night is on us`
  (0/3), `Get 100 points. Use the search box on the Windows taskbar` (100
  pts, 4/4 done), `December trends to explore` (50 pts, 1/5) and `Make the
  most of December` (50 pts, 1/4). Only the last two (and the done WSB card)
  carry points. `questsFromHtml` and `punchCardsFromOffers` give `points: 0`
  for the other six, so `completePunchCardsRsc` skipped them.
- **The quest server action completes the Activate steps.** `POST
  /earn/quest/<parent>` with `Next-Action:
  707e6eb15bdfdd5fba193f0a77e934f7018faf87ce` and body `[hash, 11,
  {offerid, timezoneOffset}]` answered `1:true` and completed the first step
  of the Discord Nitro quest (`pcchild1` gone, `pcchild2` and `pcchild3`
  unlocked), the Sea of Thieves quest (`pcchild1` gone, `pcchild2` and
  `pcchild3` unlocked), the holiday movie quest (`pcchild1` gone, `pcchild2`
  unlocked) and the Explore with Bing quest (`pcchild1` gone, the rest still
  locked for 24 hours).
- **The search steps answer `1:true` but stay open.** The Discord Nitro
  `pcchild2` ("Search on Bing for 5 of 7 days. 0/5"), the Sea of Thieves
  `pcchild2` and the holiday movie `pcchild2` answered `1:true` and stayed
  `isCompleted: false`. The Spotify `pcchild2` ("Search on Bing") and
  `pcchild7` ("Watch on YouTube") are unlocked. So a `1:true` answer alone is
  not proof that a zero-point quest step is done: the quest page must be
  read again.
- **The Rewards App weekly Exclusive Quest is app only.** `pcchild1` is
  "Install the Desktop Rewards App" (`Install_RewardsApp`, blocked by
  `punchChildBlocked`) and `pcchild2..8` (Sunday..Saturday) are locked until
  the app is installed. Nothing is pickable, so the quest must be skipped for
  the day, not retried every 45 s.
- **The `/earn` streak cards show the next step points.** `Bing Search
  Streak` shows `5` and `100` (next step 5, prize 100), `Daily Set Streak`
  shows `30` and `100`, `Bing App Streak` shows `5` and `50`, `Edge Browsing
  Streak` shows `How to activate` and no points. The RSC streaks carry the
  real state: `edge` `isEnabled: false` with `dailyPoints: [5,10,20,30,40,80,
  120]`, `bing` `[5,5,5,5,5,5,100]`, `dailyset` `[30,30,30,30,30,30,100]`,
  `bingapp` `[5,5,10,10,15,15,50]`. The page reader took the first number
  (5, 30, 5) and left `Edge Browsing Streak` as `pending`.
- **The `/earn` Stamp bonus card has no points in the DOM.** The card reads
  `1,000 BONUS Earn 12 stamps for big bonus points`; `earnCardPoints` found
  none, so the goal showed `8/12` with no points. The flyout stamps give
  `{ done: 8, max: 12, points: 1000 }`.
- **The added check-in streaks landed at the end of the goals list.** On
  `/earn` the page has no card for `Outlook Streak` and `Visual Search
  Streak`; `addStreak` pushed them after `Keep earning`, splitting the
  Streaks group.
- **The flyout and the app list are unchanged.** Balance 11,406, `level_info`
  month 6,471, year 64,265, today 365, level bonus 700 COMPLETE, DSE bonus
  350 PENDING, Star bonus 50/3,500 COMPLETE, 6 of 2 level-up actions, search
  promo `WW_NewLevel3_search_PC` with `SearchMultiplier: 2` and max 200. The
  monthly punch cards `ENWW_pcparent_FY27_BingMonthlyPC_Dec_punchcard` and
  `...PC2...` have their next step locked (24 h wait) after the first step.
- **Community check.** The 2026 program notes (CloudsPress, PointsHarvest)
  confirm the monthly bonuses are claimed from the Rewards website on the
  first of the next month, and the Gold level-up activities are the six
  `hva_*` activities the script already shows. The Rewards App weekly
  Exclusive Quest is a desktop app quest (thefreepoints.com).

## What 2.67.0 changes

- **The zero-point quests are completed too (`completePunchCardsRsc`).**
  The card filter takes every punch card and quest, not only the ones with
  points. Point cards go first (sort), then the quests. `PUNCH_MAX_PARENTS`
  goes from 2 to 4 so the monthly punch cards and the quests are reached in
  one pass. The first unlocked step of each quest is reported through the
  quest server action.
- **A quest step counts only when it is really done.** For a zero-point
  quest the script reads the quest page again after the action: a step
  counts as done only when it is gone or completed. A step that is still
  open is marked tried for the day with no `Quest step done` flash. A quest
  with nothing pickable today (all steps locked or blocked) is marked tried
  for the day, so it is not fetched every 45 s.
- **The streak cards on `/earn` show the prize (`goalsForDisplay`).** When a
  page streak goal has fewer points than the streak prize, the prize wins
  (`Bing Search Streak` 5 -> 100, `Daily Set Streak` 30 -> 100, `Bing App
  Streak` 5 -> 50, `Edge Browsing Streak` -> 120). A streak that is turned
  off shows as `off` on `/earn` too.
- **The Streaks group stays together on `/earn`.** A streak goal the page
  has no card for goes right after the last Streaks goal, not at the end of
  the list. The `Streak bonus` goal closes the group.
- **The Stamp bonus card gets its points.** The flyout stamps fill the page
  `Stamp bonus` goal (points 1000, progress 8/12).
- **Tests:** 434 checks (6 new in `tests/round267.test.js`). Offline only.

## Still unverified / next

- **The monthly bonus claim on the 1st.** The level bonus, the DSE bonus and
  the Star bonus are claimed from the "Ready to claim" area on the first of
  the next month. The claim flow (`reportClaimAllPoints` plus the page Claim
  button) should take them, but it was not checked on the 1st.
- **The search steps of the zero-point quests.** The Discord Nitro quest
  needs searches on 5 separate days; the script's daily searches may or may
  not count for it (the quest button opens `bing.com/?form=ML2YFK`). The
  script completes the Activate steps and verifies the rest.
- **The Rewards App weekly Exclusive Quest.** The daily steps stay locked
  until the Microsoft Rewards desktop app is installed; the script skips it.
- **The 3-day streak bonus card.** The flyout has a 3-day card (earned 45
  points) and the 10-day card (6/10, 150 points); the script shows the
  10-day one.
- **`partner_bing_claimingPending`.** It was `False` today on the completed
  Bing check-in partner; the claim endpoint for it is still unknown.
