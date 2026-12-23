# Research note — rewards-automator 2.83.0

Date: 2026-12-23 (about 16:30 to 17:10 Central). Goal: keep improving the
script with real fixes and useful features, keep auto invisible and the UI
simple. This note lists what was checked live on the real account, what the
community sources say, what 2.83.0 changes, and what is still unverified.

## Live checks on the real account (2026-12-23, about 16:30 to 17:10 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.
The script under test was 2.82.0 (the version before this round).

- **Account state.** Balance 11,453, today 412, search 200/200, streak 110,
  Daily set 12/23 3/3 done, tomorrow 3 cards 50 pts. Same flyout as 2.81.0
  and 2.82.0 (52 keys): level `newLevel3`, `SearchMultiplier` 2, Star bonus
  50/3,500 COMPLETE, level bonus 700 COMPLETE, default search bonus 350
  PENDING, streak protection used up for 2026, daily check-in 8/12 stamps,
  `isLiftSearchCapAutoClaimEnabled` 0, `goalCardPromotion` null,
  `dailySurprisePromotion` null, `pointClaimCardPromotion` null,
  `userGoal` null, `autoRedeemPromotion` hidden, `isAutoRedeemEligible`
  false, `userOrders` 32 (all RiskRejected, 0 price), `profile` empty
  displayName, `layout` Engagement.
- **Dashboard (`rewards.bing.com`) with 2.82.0.** Stats
  `11,453 pts · today 412 · 200/200 · streak 110`, daily
  `daily set · done · 3/3 today`, plan `all done for today`, status
  `nothing to claim`, goal `$10 Amazon.com Gift Card`,
  `1,547 pts to go · 11,453 of 13,000 pts · 88.1% · ~4 days at 412/day`,
  worth `11,453 pts ≈ $11.45 · goal ≈ $13.00`, chips
  `✓ search 2/7 · ○ daily set 5/7 · ✓ app 2/7 · ✱ stamps 8/12 · 1,000 pts ·
  ✱ streak bonus 6/10 · 150 pts · ✓ star 50/3,500 · ✱ protection used up ·
  ✱ 2x search cap`, live line
  `Bing search 200/200 · Daily set 3/3 · this month 6,518 · this year
  64,312 · lifetime 99,203 · tier Gold · star 50/3,500`. **Bug found:** the
  goals list had 38 goals (21 done) with 4 junk rows from the dashboard
  "Your activity" cards: `Bing 2 pts · done`, `Daily Set 5 pts · pending`,
  `Edge pending`, `Mobile App 2 pts · done`. The dashboard `#streaks`
  section holds four check-in partner cards (Bing, Daily Set, Edge, Mobile
  App) with a day count and no points word (`BingSearch: 1/12`,
  `Daily SetActivity: 0/35`, `EdgeHow to activate`,
  `Mobile AppCheck-in: 1/12`). `readEarnGoals` read them as goals
  (`earnCardPoints` read the bare `2` / `5` as points), and the real streak
  goals came from the flyout check-in data too (`goalsForDisplay`), so the
  list showed both. The dashboard has `#streaks` and `#dailyset`; `/earn`
  has `#streaks` but no `#dailyset`.
- **`/earn` with 2.82.0.** Stats
  `11,453 pts · today 412 · 200/200 · streak 110`, ptsline
  `today 412 · month 6,518 · year 64,312`, daily
  `daily set · done · 3/3 today`, plan `all done for today`, status
  `nothing to claim`, goal `$10 Amazon.com Gift Card`, chips same as the
  dashboard, 46 goals (23 done) in the groups
  `Streaks || Explore on Bing || Level up || Quests || Keep earning`. The
  `#streaks` cards are `Bing Search Streak` (Day 2 of 7, 5 points, 100,
  Day 2/7, Search: 1/1), `Daily Set Streak` (Day 5 of 7, 30 points, +30,
  100, Day 6/7, Activity: 0/3), `Edge Browsing Streak` (How to activate),
  `Bing App Streak` (Day 2 of 7, 10 points, 5, 50, Day 2/7, Check-in: 1/1)
  and the Stamp bonus card. **Bug found:** the live line ended with
  `pending: Explore on Bing, Level up activities`. `parseRewardsText` pushes
  an activity name when the page text has the name alone on a line, and
  `/earn` has `Explore on Bing` and `Level up activities` as section
  headings; both are already goals on the page (`Explore on Bing` is a
  group, `Level up activities` is a goal title).
- **`/redeem` and Bing page with 2.82.0.** `/redeem`: stats
  `11,453 pts · today 412 · 200/200 · streak 110`, 36 goals (19 done).
  Bing page: 36 goals (19 done), the two extra off streaks (Outlook,
  Visual Search) stay as informative rows. No page errors.
- **Quest pages.** The 9 quest pages were read again (December quest 1
  `ENWW_pcparent_FY27_BingMonthlyPC_Dec_punchcard` 1/5 tasks, December
  quest 2 `ENWW_pcparent_FY27_BingMonthlyPC2_Dec_punchcard` 1/4 tasks,
  Spotify 1/6, Discord Nitro 2/4, Sea of Thieves 1/4, Explore with Bing
  1/4, Rewards App weekly 2/8, holiday movie 1/3). The rendered pages say
  `Status: 1/5 tasks`, Day 1 done, Day 2 `wait 24 hours or more after
  completing Day 1`; the next steps are locked or wait for the next day.
  Nothing open today.
- **Explore on Bing.** 4 cards open (locked until 12/24: `Take off soon`,
  `Park with ease`, `Send a smile`, `Stream your favorites`, 10 pts each)
  and 4 done (`Bank smarter`, `Catch the show`, `Learn song lyrics`,
  `Drive your way`).

## Web sources checked

- **TheNetsky v5 README** (the main community script): features all covered
  by this script (searches, Daily set, More activities, punch cards, quests,
  Explore, read to earn, app check-in, claims, streak protection, goal).
- **simonDengx/microsoft-rewards-userscript README** (Chinese, 2026-11): the
  web Next.js server action is blocked on their side, so they switched to
  the dapi type 101; dapi type 103 check-in 15 pts; read task
  `ENUS_readarticle3_30points` via dapi options=613; Edge browsing streak
  promotion gone; `reportClaimAllPoints` removed and `pointClaim` always
  null; mobile search quota 0. This script already uses dapi for the app
  channel and the web flow works on this account.
- **huaisha1224/Microsoft-Rewards README** (Python + Tampermonkey): search
  boost perk activation and auto-claim of the remaining claimable points.
- **junyi5d/Get-Microsoft-Rewards README**: OAuth DAPI, read task, daily
  check-in, auto-claim.
- **thefreepoints, fineprintdoctor, disfrutaxbox, theclick.gg,
  learn.microsoft Q&A, purexbox, promos.microsoftrewards.com, sekin.in,
  straightapps, techbloat, itechguides**: Star bonus, Explore on Outlook
  900/month, Windows taskbar 100 pts, monthly bonuses must be claimed
  within 30 days, December +50 quests, Discord Nitro (search 5 of 7 days,
  24h apart), read-to-earn not working for some users, daily surprise
  rules, 2026 overhaul, bonus keywords, limits, points value change.
  Nothing new missing from this script except the Outlook task (not
  reachable on this account) and things not on this account.

## What 2.83.0 changes

- **`readEarnGoals` skips the dashboard "Your activity" cards.** A `#streaks`
  card whose title is a check-in partner name (`bing`, `daily set`, `edge`,
  `mobile app`, `outlook`, `visual search`, `new tab`) and whose text has no
  points word (`pts?` / `points?`) is skipped. The `/earn` streak cards have
  real titles (`Bing Search Streak`, `Daily Set Streak`, `Edge Browsing
  Streak`, `Bing App Streak`) and a points word, so they stay.
- **`readGoalsFromPage` returns no page goals on the 2026 dashboard.** When
  the page has `#streaks` and `#dailyset` (the dashboard), the old selectors
  and the plain text parser are skipped, so the goals come from the live
  numbers (`goalsForDisplay`): 34 goals, 19 done, no junk rows.
- **`readRewardsFromPage` drops activity names that are already goals.** An
  activity name that matches a goal title or group on the page is removed
  from `out.activities`, so the `/earn` live line has no fake
  `pending: Explore on Bing, Level up activities`.
- **Tests:** 4 new checks in `tests/round283.test.js` (dashboard cards
  skipped, `/earn` cards kept, 2026 dashboard returns no page goals, old
  dashboard shape still parsed, activity names filtered, version pins).

## Still unverified / Microsoft side

- Whether the 4 locked Explore cards unlock 12/24 and credit with the mapped
  terms.
- Whether the monthly punch card step 2 (2 × 50 pts) unlocks 12/24 and the
  weekly app quest step opens 12/24.
- Streak protection auto turn-on cannot be tested live until 1/1/2027 (used
  up for 2026).
- Daily surprise gift box, 100-searches task, bonus searches task, Christmas
  profile decoration 5-pt bonus, Outlook "Explore on Outlook" 30 pts/day:
  not on this account or not reachable.
- Daily Set check-in partner stays 0/3 (`partner_dset_completed: False`,
  currentStep 6) even when the cards are 3/3 done; the website action on
  already-complete cards answers `1:false`; the check-in puzzle parent pays
  0 on type 103; PC check-in endpoint `/api/reportactivity` 401; wallpaper
  HVA card pays 0; Today in History hidden card pays 0.
