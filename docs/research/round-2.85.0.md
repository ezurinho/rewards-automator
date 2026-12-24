# Research note — rewards-automator 2.85.0

Date: 2026-12-23 (about 18:00 to 19:00 Central). Goal: keep improving the
script with real fixes and useful features, keep auto invisible and the UI
simple. This note lists what was checked live on the real account, what the
community sources say, what 2.85.0 changes, and what is still unverified.

## Live checks on the real account (2026-12-23, about 18:10 to 18:30 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.
The script under test was 2.84.0 (the version before this round).

- **Account state.** Balance 11,458, today 417, search 200/200, streak 110,
  Daily set 12/23 3/3 done, tomorrow 3 cards 50 pts (12/24: Upcoming
  sporting events 10, Warpspeed quiz 30, Daily poll 10). Flyout with 52
  keys: level `newLevel3`, `SearchMultiplier` 2, Star bonus 50/3,500
  COMPLETE, level bonus 700 COMPLETE, default search bonus 350 PENDING,
  streak protection used up for 2026 (`remainingDays` 0,
  `isStreakProtectionOnEligible` False), daily check-in 8/12 stamps,
  streak bonus 6/10 · 150 pts (10-day promo), 4 Explore cards still locked
  (`is_unlocked: "False"`, `locked_category_criteria: "tomorrow"`), 4 done.
  New flyout promos vs 2.83.0:
  `ENstar_Rewards_DailyGlobalOffer_Evergreen_Thursday` ("Mid-week puzzle",
  5 pts, done) and `ENstar_Rewards_ShoppingOffer_Evergreen_Thursday`
  ("Dress to impress", max 0, not a goal); `..._Wednesday` is gone.
  `level_info`: progress 6,523, max 750, year 64,317, todays_points 417,
  actions 6/2. Check-in partners: bing done step 2 `streakEnabled: True`;
  dset not done step 6 `streakEnabled: True`; edge not done step 1
  `streakEnabled: True` but `isEnabled: False` / `toggleDescription:
  Deactivated`; sapphire done step 2 `streakEnabled: True`; outlook not
  done step 1 `streakEnabled: False`; visualsearch not done step 1
  `streakEnabled: False`, `isEnabled: False`. Flyout `userStatus`
  `lifetimePoints` is 0, so lifetime comes from the page RSC
  (`lifetimeEarn` 99,208) through `statsFromFlight`.
- **Dashboard (`rewards.bing.com`) with 2.84.0.** Stats
  `11,458 pts · today 417 · 200/200 · streak 110`, daily
  `daily set · done · 3/3 today`, plan `all done for today`, status
  `nothing to claim`, goal `$10 Amazon.com Gift Card`,
  `1,542 pts to go · 11,458 of 13,000 pts · 88.1% · ~4 days at 417/day`,
  worth `11,458 pts ≈ $11.46 · goal ≈ $13.00`, live line
  `live · 11,458 pts · today 417 · streak 110 days · goals 20/35 · ready to
  claim 0`, 35 goals (20 done) in the groups `Streaks || Explore on Bing ||
  Level up || Keep earning`, 0 page errors. **Bug found:** the live more
  line read `Bing search 200/200 · Daily set 3/3 · this month 6,523 · this
  year 64,317 · tier Gold · star 50/3,500` with no `lifetime 99,208` when
  the flight XHR (`https://rewards.bing.com/`) failed. A second probe with
  the XHR working read `today 417 · month 6,523 · year 64,317 · lifetime
  99,208`. Root cause: the dashboard page text no longer has a
  `Lifetime points 99,203` label; it shows badge lines (`1,997 lifetime
  points`, `8,088 lifetime points`, `35,000 lifetime points`, `98,052
  lifetime points`, `441,975 lifetime points`, `99,208 / 441,975`) which
  `parseRewardsText` (`labelNum(/^lifetime\b|lifetime points|total de por
  vida/i)`) does not read. Lifetime now depends on `fetchFlightStats` →
  `statsFromFlight(html)` reading `"lifetimeEarn":99208` from the page RSC
  (verified: `statsFromFlight(dash-285.html)` returns `{ lifetime: 99208 }`).
  The `/earn` and `/redeem` RSC payloads have no `lifetimeEarn` (checked
  with `probe-rsc-285.mjs`), so only the dashboard is affected.
- **`/earn` with 2.84.0.** Stats `11,458 pts · today 417 · 200/200 · streak
  110`, daily `daily set · done · 3/3 today`, plan `all done for today`,
  status `nothing to claim`, 47 goals (24 done) in the groups `Streaks ||
  Explore on Bing || Level up || Quests || Keep earning`, live line
  `live · 11,458 pts · today 417 · streak 110 days · goals 24/47 · ready to
  claim 0`, 0 page errors. The 4 locked Explore cards read `10 pts ·
  unlocks tomorrow`, the Daily Set Streak goal reads `5/7 · 71% · 100 pts ·
  pending · cards done`.
- **`/redeem` and Bing page with 2.84.0.** Stats `11,458 pts · today 417 ·
  200/200 · streak 110`, daily `daily set · done · 3/3 today`, 37 goals
  (20 done), ball `200/200`, 0 page errors. **Bug found:** `/redeem` and
  Bing showed 2 extra off streak goals `Outlook Streak 0/7 · 0% · 100 pts ·
  off` and `Visual Search Streak 0/7 · 0% · 100 pts · off` that the
  dashboard (35 goals) and `/earn` (47 goals) do not have. The flyout
  check-in partners `outlook` and `visualsearch` have `streakEnabled:
  False` (not offered for this account), while Edge has `streakEnabled:
  True` with the toggle off (`toggleDescription: Deactivated`).
  `flyoutCheckIn` computed `enabled` as `streakEnabled !== 'false' &&
  !/deactivated/i.test(toggleDescription)`, which mixes "offered for the
  account" with "toggle on", and `goalsForDisplay` added every check-in
  partner as a streak goal.
- **Quests and punch cards.** Nothing new open today: the December punch
  cards are 1/5 and 1/4, the weekly app quest is 2/8, the 4 Explore cards
  unlock 12/24, the monthly punch card step 2 (2 × 50 pts) unlocks 12/24.
- **Simple mode.** `200 of 200 pts`, `Pause auto`, `Paused`, `$10
  Amazon.com Gift Card`, `1,542 pts to go`, `v2.84.0`.

## Web sources checked (2026-12-23)

- **ScriptCat yehai/bing-rewards v1.4.3** (archived): 7 categories
  (check-in PC + App via `DailyCheckIn_*`, Edge browsing check-in from the
  SSR `minutes: x/y`, activity cards same-origin report, Daily set via
  DAPI, punch cards with the desktop app UA, desktop app weekly quest,
  Explore on Bing), read task auto-detect (`msnreadearn` / `readarticle`
  offerId for all regions), auto-claim via `reportClaimAllPoints`, push
  notifications to WeCom / DingTalk / Feishu / PushMe / Bark, 20-min
  schedule 8-23h, run lock + heartbeat, multi-evidence verification; notes
  the Edge Referer limits (Chrome or a rewards.bing.com page needed).
  Matches this script's flows; the read task offerId auto-detect is new
  here (2.85.0).
- **simonDengx/microsoft-rewards-userscript** README: the web Next.js
  server action is blocked on their side (dapi type 101); dapi type 103
  check-in 15 pts; read task `ENUS_readarticle3_30points` via dapi
  `options=613`; `Sapphire_AppNewBonus_*` ~100 pts;
  `ENstar_Rewards_DailyGlobalOffer_Evergreen_*` 6 × 5 pts;
  `Gamification_DailySet_*` 3 × 10; `Gamification_Sapphire_DailyCheckIn`;
  Edge browsing streak promotion gone; `reportClaimAllPoints` removed,
  `pointClaim` always null; mobile search quota 0; PC search 60/60 via
  `ncheader` + `rewardsapp/reportActivity`. Matches this account (mobile
  quota 0, pointClaim null, 2x cap 200 pts).
- **ShiGCG/Microsoft-Rewards-Auto** (GitHub): simple search-only script
  with a hot search API (`uapis.cn`). Nothing new for this script.
- **huaisha1224/Microsoft-Rewards** (GitHub): Tampermonkey scripts + a
  Python GUI; search boost perk, auto-claim, read-to-earn, visual search.
  Already covered.
- **TheNetsky issue #649 "New task"** (Dec 4 2026): "No joke: win 100
  points/day" bonus searches task (`DoBonusSearches` worker) — not on this
  account.
- **okirakusupport diary 60/61/62**: the 100-point task ("本気で！1日100
  ポイントゲット") is back Dec 14 2026 for some users (not on this account);
  Bing Star bonus drop; Visual Search follow-up.
- **thefreepoints "Earn 900 Monthly Microsoft Reward Points Through Explore
  on Outlook"** (Dec 8 2026): Outlook app calendar and features; not on
  this account (`exploreOnOutlookPromotions` empty).
- **Reddit "Explore on Outlook (30 points)"**: sign in, Rewards icon in the
  Outlook sidebar, complete tasks. Same: not on this account.
- **disfrutaxbox "Gana +50 puntos ... actividades extra de diciembre
  2026"**: December trends quest 1/5 and "Make the most of December" 1/4 —
  both in the panel as Quests.
- **note.com December activities**: 5 tasks, 50 pts. In the panel.
- **learn.microsoft "Streak Protection Locked Until 2027"** and
  **support.microsoft**: streak protection resets at the start of the new
  year. Matches the live `remainingDays` 0 for 2026.
- **Windows Central / PureXbox** (Jan 2026 changes): tier caps, Star bonus,
  streak protection. Already covered by the panel.

## What 2.85.0 changes

- **Lifetime from the page RSC.** New `lifetimeFromRsc(html)` reads
  `"lifetimeEarn"` from the page RSC payload (`flightText` + the same
  regex as `statsFromFlight`). `readRewardsFromPage` uses it when the page
  text has no lifetime and marks it as an RSC key (`rscKeys.lifetime`), so
  a live read still wins. The dashboard live line keeps `lifetime 99,208`
  even when the flight XHR fails.
- **Same streaks on every page.** `flyoutCheckIn` now stores `offered`
  (`streakEnabled !== 'false'`) next to `enabled` (the toggle), and
  `goalsForDisplay` skips a check-in partner with `offered: false`. The
  dashboard, `/earn`, `/redeem` and Bing show the same 4 streaks (Bing
  Search, Daily Set, Bing App, Edge off) and the same 35 goals on the
  dashboard, `/redeem` and Bing (47 on `/earn`).
- **Read to earn offer by name.** New `dapiReadOffer(promos)` finds the
  exact `ENUS_readarticle3_30points` first, then a `readarticle` /
  `msnreadearn` offer id; `dapiReadLeft` and `completeDapiOffers` use it
  for the claim and the app numbers.
- **README table cleanup.** The 2.83.0 row was in the README table twice:
  the copy is gone.
- **Tests:** 547 checks (6 new in `tests/round285.test.js`). Offline only.
- **Render:** new scenario 9r (dashboard with the badge lines `1,997
  lifetime points` / `99,208 / 441,975` and RSC `lifetimeEarn: 99208`:
  `ptsline` `today 417 · month 620 · year 50,120 · lifetime 99,208`, live
  more with `lifetime 99,208`; `/redeem` with the flyout check-in partners
  `outlook` / `visualsearch` `streakEnabled: False`: 11 goals, no Outlook
  or Visual Search streak rows, Edge off).

## Live check with 2.85.0 (2026-12-23, about 19:00 Central)

Headless Chrome with the account cookies, 4 pages (dashboard, `/earn`,
`/redeem`, Bing), 0 page errors on every page, 80 checks pass. The account
did not move: balance 11,458, today 417, 35 goals (20 done) on the
dashboard, 47 (24) on `/earn`, 35 (20) on `/redeem` and 35 (20) on Bing.

- **Dashboard:** `ptsline` `today 417 · month 6,523 · year 64,317 ·
  lifetime 99,208` and live more `Bing search 200/200 · Daily set 3/3 ·
  this month 6,523 · this year 64,317 · lifetime 99,208 · tier Gold · star
  50/3,500` (before 2.85.0 the lifetime was missing when the flight XHR
  failed). Ring `200 of 200 pts`, `Mobile 0/0`, ball `200/200`, live line
  `live · 11,458 pts · today 417 · streak 110 days · goals 20/35 · ready to
  claim 0`, daily `daily set · done · 3/3 today`, plan `all done for
  today`, status `nothing to claim`, goal `$10 Amazon.com Gift Card`,
  `1,542 pts to go · 11,458 of 13,000 pts · 88.1% · ~4 days at 417/day`,
  worth `11,458 pts ≈ $11.46 · goal ≈ $13.00`.
- **`/earn`:** 47 goals (24 done), live line `goals 24/47`, goal `$10
  Amazon.com Gift Card`, live more with `this month 6,523 · this year
  64,317 · tier Gold · star 50/3,500`.
- **`/redeem` and Bing:** 35 goals (20 done), the same 4 streaks as the
  dashboard (`Bing Search Streak 2/7 · 29% · 100 pts · done`, `Daily Set
  Streak 5/7 · 71% · 100 pts · pending · cards done`, `Bing App Streak 2/7
  · 29% · 50 pts · done`, `Edge Browsing Streak 0/7 · 0% · 120 pts · off`),
  no `Outlook Streak` / `Visual Search Streak` rows (before 2.85.0: 37
  goals with the 2 extra off rows).
- **Streak chips and Explore cards on every page:** `search 2/7`, `daily
  set 5/7`, `app 2/7` with the prize tooltips, `Take off soon 10 pts ·
  unlocks tomorrow` and the 4 done Explore cards `10 pts · done`.

## Still unverified

- Whether the 4 locked Explore cards unlock on 12/24 and credit with the
  mapped search terms.
- Whether the monthly punch card step 2 (2 × 50 pts) unlocks on 12/24.
- Whether the weekly app quest step opens on 12/24.
- Streak protection auto turn-on cannot be tested live until 1/1/2027 (used
  up for 2026).
- Daily surprise gift box, 100-searches task, bonus searches task, Christmas
  profile decoration 5-pt bonus, Outlook "Explore on Outlook" 30 pts/day: not
  on this account or not reachable.
- The read task (`ENUS_readarticle3_30points`) presence on this account:
  the dapi flow cannot run in the probe (login.live.com XHR fails CORS in
  the page context); real Tampermonkey `GM_xmlhttpRequest` works.
