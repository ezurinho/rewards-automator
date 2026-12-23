# Research note — rewards-automator 2.66.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what 2.66.0 changes, and what is still
unverified.

## Live checks on the real account (2026-12-23, morning Central)

All checks ran in a headless Chrome with the account cookies and the app
token, without touching the open browser. No tab or window was opened on the
desktop.

- **The monthly bonuses are in `level_info`.** The live flyout says `level:
  newLevel3` (Gold), `progress: 6366`, `max: 750`, `current_year_progress:
  64160`, `todays_points: 260`, `level_up_actions_progress: 6`, and the
  monthly bonuses: `program_restructure_monthly_level_bonus_max: 700` with
  state `COMPLETE`, `program_restructure_monthly_dse_bonus_max: 350` with
  state `PENDING`, and `program_restructure_good_user_bonus_max: 3500` with
  progress `50` and state `COMPLETE`. `level_tasks` says Gold needs 750
  points and 2 level-up activities. The panel showed the Star bonus goal but
  not the level bonus or the default search engine bonus.
- **`progress` is the month points.** 6,366 points this month (23 days at
  about 277 a day), `current_year_progress` 64,160 for the year, and the
  lifetime is not in the flyout. On Bing pages the panel showed `month X
  tracked` instead of the real month and year numbers.
- **The wallpaper HVA card is in the `/earn` Keep earning list.** The live
  `/earn` page has 53 offers; the Keep earning `activityCards` start with
  `WW_BICNewYearWallpaperDec26_Activation_Banner` ("Make the new year
  yours", 20 points, link
  `https://www.bing.com/search?q=Create+a+New+Year+...&form=airwpc&hva=20`).
  The card is an `<a href>` with `hva=20` in the URL. `readEarnGoals` read it
  as a pending 20-point goal on `/earn` (2.65.0 only skipped it in the
  flyout list).
- **The monthly punch cards complete through the quest server action.** The
  `/earn` Quests list has 8 quests, including two 50-point monthly punch
  cards: `ENWW_pcparent_FY27_BingMonthlyPC_Dec_punchcard` ("December trends
  to explore: shopping, seasonal essentials, tech, and AI") and
  `ENWW_pcparent_FY27_BingMonthlyPC2_Dec_punchcard` ("Make the most of
  December: digital picks, year-end deals, New Year plans, and travel"). Each
  has one unlocked child (`pcchild1_urlreward_...`, a search link) and the
  rest locked. `POST /earn/quest/<parent>` with `Next-Action:
  707e6eb15bdfdd5fba193f0a77e934f7018faf87ce` and body `[hash, 11,
  {"offerid": ..., "timezoneOffset": "360"}]` answered `1:true` and the
  child went done (the quest page then shows `1/5 tasks` and `1/4 tasks`).
  The action id is in the dashboard chunk `0x30f0j4yly85.js`, so
  `discoverReportAction` finds it.
- **The Spotify quest step is not a simple request.** The quest page click
  sends the same server action (`1:true`) and opens
  `https://www.bing.com/?form=ML2X8X&OCID=ML2X8X&PUBL=RewardsDO&CREA=ML2X8X`.
  A real search typed in the popup did not complete the step (still 0/6
  tasks). The step stays with the quest flow.
- **The streak bonus cards.** `streakBonusPromotions` has two cards: the
  3-day bonus (`Gamification_Streak_Bonus_Promotion_3Days`, earned 45
  points) and the 10-day bonus (`Every10Days`, 6/10, 150 points). The panel
  shows the 10-day goal.
- **The check-in partners.** `partner_bing_claimingPending: True` on the
  completed Bing partner; the PC check-in endpoint is still 401. Not chased.
- **Web research.** The 2026 program (pointsharvest, AVForums) pays the
  monthly level bonus (100/300/700), the default search engine bonus
  (50/150/350) and the Star bonus (up to 500/1,500/3,500); they become
  claimable on the 1st of the month. The December punch cards pay 50 points,
  one step every 24 hours, and end on December 31. Muverix/Get-Microsoft-
  Rewards has a draggable ball (the script already drags the chip and the
  card), a sync badge, the read task, the check-in, the tier and the region
  filter (the script already has them).

## What 2.66.0 changes

- **The monthly bonuses in the panel (`flyoutMonthlyBonuses`,
  `flyoutStatsFrom`, `goalsForDisplay`).** `flyoutMonthlyBonuses` reads the
  level bonus, the default search engine bonus, the Star bonus and the
  level-up actions from `level_info`. `flyoutStatsFrom` stores them as
  `monthlyBonuses`. The goals list shows `Level bonus` (done when the state
  is COMPLETE or CLAIMED) and `Default search engine bonus` in the Level up
  group, after the six tasks. A page goal with the same title gets the
  points and the done state. The Star bonus goal falls back to the
  `level_info` fields when the flyout card is missing.
- **Real month and year points on Bing pages (`flyoutLevel`).**
  `level_info.progress` becomes `month` and `current_year_progress` becomes
  `year`, so the live line and the points line show the real numbers on Bing
  pages. The page numbers still win on Rewards pages.
- **HVA cards are skipped on the `/earn` page too (`earnCardHva`,
  `readEarnGoals`).** `earnCardHva` checks the card link (the card itself, a
  parent link or a link inside) for `hva=` and `readEarnGoals` skips the
  card.
- **The debug line reads better (`paintDebug`).** `level 6,366/750` is now
  `level 6,366 pts` and the level-up actions show as `actions 6/2`.
- **Tests:** 428 checks (5 new in `tests/round266.test.js`). Offline only.

## Still unverified / next

- **The monthly bonuses on the 1st.** The live state is COMPLETE/PENDING
  during the month; the claim on the 1st goes through the claim card flow.
  Not checked on the 1st.
- **The 3-day streak bonus card.** The 10-day card is the goal; the 3-day
  card (45 points, earned) is not shown.
- **`partner_bing_claimingPending`.** The field is `True` on the completed
  Bing check-in partner; the claim endpoint is not known.
- **The Spotify quest step.** The search step did not complete from the
  popup search; the monthly punch card steps do complete.
- **`finalUrl` in Tampermonkey.** The script reads the redirect URL from
  `finalUrl` or `responseURL`. If a manager does not expose it, the code is
  empty and the channel stays off silently (no harm, no error).
