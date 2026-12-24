# Research note — rewards-automator 2.86.0

Date: 2026-12-23 (about 19:00 to 20:00 Central). Goal: keep improving the
script with real fixes and useful features, keep auto invisible and the UI
simple. This note lists what was checked live on the real account, what the
community sources say, what 2.86.0 changes, and what is still unverified.

## Live checks on the real account (2026-12-23, about 19:10 to 19:30 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.
The script under test was 2.85.0 (the version before this round).

- **Account state.** Balance 11,458, today 417, search 200/200, streak 110,
  Daily set 12/23 3/3 done, tomorrow 3 cards 50 pts (12/24: Upcoming
  sporting events 10, Warpspeed quiz 30, Daily poll 10). Flyout with 72
  promos: level `newLevel3`, `SearchMultiplier` 2, Star bonus 50/3,500
  COMPLETE, level bonus 700 COMPLETE, default search bonus 350 PENDING,
  streak protection used up for 2026 (`remainingDays` 0,
  `isStreakProtectionOnEligible` False), stamps 8/12 · 1,000 pts, streak
  bonus 6/10 · 150 pts, 4 Explore cards locked (`is_unlocked: "False"`,
  `locked_category_criteria: "tomorrow"`), 4 done. `level_info`: progress
  6,523, max 750, year 64,317, todays_points 417, actions 6/2. Check-in
  partners: bing done step 2 `streakEnabled: True`; dset not done step 6
  `streakEnabled: True`; sapphire done step 2 `streakEnabled: True`; edge
  not done step 1 `streakEnabled: True`, `isEnabled: False`,
  `toggleDescription: Deactivated`; outlook not done step 1
  `streakEnabled: False`; visualsearch not done step 1 `streakEnabled:
  False`, `isEnabled: False`. Goals: dashboard 35 (20 done), `/earn` 47
  (24 done), `/redeem` 35 (20 done), Bing 35 (20 done). 0 page errors on
  every page.
- **Bug 1: no lifetime on `/earn`, `/redeem` and Bing.** The dashboard
  `ptsline` read `today 417 · month 6,523 · year 64,317 · lifetime 99,208`
  (from the page RSC `lifetimeEarn`), but `/earn` and `/redeem` read
  `today 417 · month 6,523 · year 64,317` and the live more line had no
  `lifetime 99,208` on `/earn`, `/redeem` and Bing. Root cause (proved
  with `probe-rns-286.mjs`, `probe-flyout-cookies-286.mjs`,
  `probe-flight-286*.mjs`): the flyout answer
  (`/rewards/panelflyout/getuserinfo`) sends
  `Set-Cookie: rn_S=; domain=.bing.com; expires=Thu, 01-Jan-1970` (same
  for `vdp`, `GRNID`, `MicrosoftApplicationsTelemetryDeviceId`,
  `ai_session`). Chrome deletes the host-only `rewards.bing.com` cookies
  (`rn_S`, `vdp`, `GRNID` gone from the jar after the flyout fetch). After
  that `https://rewards.bing.com/` answers 302 to `/about` (271,552 bytes,
  no data) and `https://rewards.bing.com/dashboard` answers 307 to
  `login.windows.net`. The flight XHR ran after the flyout fetch, so it
  landed on `/about` and `statsFromFlight` found no numbers. Without the
  script's flyout fetch `rn_S` stays and `/` answers 302 to `/dashboard`
  (385k, has `99208`). Fix: `fetchFlightStats` reads
  `rewardsBase() + '/dashboard'` directly (no redirect), and
  `refreshStats` calls `fetchFlightStats()` before `fetchFlyoutStats()`
  when `stats.lifetime == null`. Verified with `probe-286-fix.mjs`:
  dashboard, `/earn`, `/redeem` and Bing all read `lifetime 99,208` in
  `ptsline` and in the live more line.
- **Bug 2: the flyout fetch on rewards.bing.com logs the Rewards site
  out.** The same `Set-Cookie` clears `rn_S` on every page load, so the
  next click on the Rewards site does a full sign-in redirect
  (`login.windows.net` → `login.microsoftonline.com` → `login.live.com` →
  `/auth/callback` → page). `probe-286-nav.mjs`: with the script, clicking
  Earn on the dashboard does the full document navigation through
  `login.windows.net`; without the script the same click is a smooth
  client-side transition (`200 fetch /earn?_rsc=...`, no login). The same
  flyout from `www.bing.com` does not clear `rn_S`:
  `probe-286-flyout-origin.mjs` fetched both answers from a
  rewards.bing.com page: same-origin 1,296,307 bytes → `rn_S` false,
  `vdp` false; `www.bing.com` 1,296,303 bytes → `rn_S` true, `vdp` true.
  `probe-286-flyout-diff.mjs`: the two answers are the same except
  `markettime` (one second apart) and `loggingContext.impressionId`
  (random): balance 11,458, 72 promos, 346 catalog items, same channel and
  partner. A plain cross-origin `fetch` from rewards.bing.com to
  www.bing.com fails CORS (`probe-286-flyout-cors.mjs`), so the script
  uses `fetchFlyoutJson()` (`GM_xmlhttpRequest`, already in the script for
  the Explore flow) on rewards.bing.com and keeps the same-origin `fetch`
  on www.bing.com. Verified with `probe-286-flyout-fix.mjs`: after the
  page load `rn_S` is still there, the flyout data arrives (Stamp bonus
  8/12, Streak bonus 6/10, star 50/3,500), and clicking Redeem is a
  smooth client-side transition (`302 fetch /redeem?_rsc` → `200 fetch
  /redeem/us?_rsc`), no login redirect.
- **Polish: goal row progress commas.** The Star bonus goal row read
  `Star bonus50/3500 · 1% · 3,500 pts · done` while the rest of the panel
  uses commas. The goal row now formats the progress with `fmtPts`:
  `Star bonus50/3,500 · 1% · 3,500 pts · done`. Small rows stay the same
  (`8/12`, `6/10`, `6/2`). The chip text `star 50/3500` is unchanged.
- **Simple mode.** `200 of 200 pts`, `Pause auto`, `Paused`,
  `$10 Amazon.com Gift Card`, `1,542 pts to go`, `v2.85.0`.

## Web research (2026-12-23)

- **Muverix/Get-Microsoft-Rewards** README: in-page assistant with search
  points, daily check-in, read tasks, activity submit, monthly/weekly
  punch card read-only view, claimable points notice once a day, sync
  badge (✓ / ⟳ / ⚠, click = force sync), cross-site submit routing (the
  unlock and content cards answer 500 on non-rewards.bing.com pages),
  smart filters and anti-ban pacing. The script already has all of these
  except the sync badge and the once-a-day claimable notice.
- **vfuncyy/scriptcat-ms-rewards** v1.7.0: ScriptCat script with PushPlus
  push and a daily report.
- **ScriptCat 8293** "Microsoft Rewards 自动任务（DAPI 后台稳定版）" v2.1.0:
  everything through the DAPI Bearer token (check-in, streak, read,
  search, daily activities, cards), 30-minute schedule. The script already
  uses the DAPI channel for the Keep earning cards, the check-in and the
  read task.
- **trendsmask.com** "how to do no joke 100 points per day" (Dec 21 2026):
  the "No joke: Get 100 points/day" promo is targeted and needs paced
  searches. Not on this account.
- **okirakusupport** diary 60/61 + extra: the 100-point task came back on
  Dec 14 2026 for some users; Star bonus drop; Visual Search follow-up.
- **thefreepoints** "Earn 900 Monthly Microsoft Reward Points Through
  Explore on Outlook" (Dec 8 2026) and **windowslatest** (Nov 8 2026) +
  9to5windows + windowsreport + windowsforum: the New Outlook "Explore on
  Outlook" Rewards icon in the title bar, 3 activities 10 pts each. Not on
  this account (`exploreOnOutlookPromotions: []`).
- **learn.microsoft** "Streak Protection Locked Until 2027" +
  support.microsoft (protection resets Jan 1) + Reddit "Streak Protection
  resolved" (reset Jan 1 to 14 days).
- **TheNetsky issue #649**: bonus searches task. Not on this account.
- **disfrutaxbox** December trends quest 1/5 and Make the most of
  December 1/4: both are in the panel as Quests. **thecashbackcouple**
  December 2026 daily set answers; Facebook group post "December trends
  to explore ... +50 3/5 tasks".
- Nothing new is missing from the script except the Outlook Explore
  points and the 100-point bonus searches, and neither is on this
  account.

## What 2.86.0 changes

- **Lifetime on every page.** `fetchFlightStats` reads
  `rewardsBase() + '/dashboard'` directly, and `refreshStats` reads the
  flight before the flyout fetch when `stats.lifetime == null`. `/earn`,
  `/redeem` and Bing now show `lifetime 99,208` in `ptsline` and in the
  live more line like the dashboard.
- **No more Rewards sign-in redirect after a page load.** On
  rewards.bing.com `fetchFlyoutStats` reads the flyout from www.bing.com
  with `fetchFlyoutJson()` (`GM_xmlhttpRequest`), so the flyout answer no
  longer clears the Rewards session cookie `rn_S`. www.bing.com keeps the
  same-origin `fetch`.
- **Goal row progress commas.** `Star bonus50/3,500 · 1% · 3,500 pts ·
  done` instead of `50/3500`.
- **The auto goal stays a gift card.** With the flyout read from
  www.bing.com, the poor `/redeem` page list (20 cards, all 10,000 pts or
  less) can land before the rich flyout list (80 shop items).
  `autoPickGoal` found no item above the balance and fell back to the
  last card (`30 Total Prize Drop Sweepstakes Entries`, 10,000 pts), and
  the flyout list did not pick again. Now a rich flyout or API list
  clears an auto goal that came from the redeem list and picks again:
  the dashboard reads `$10 Amazon.com Gift Card`, `1,542 pts to go ·
  11,458 of 13,000 pts · 88.1% · ~4 days at 417/day`.
- **Tests:** 552 checks (5 new in `tests/round286.test.js`). Offline only.
- **Render:** new scenario 9s (`/earn` with the flight XHR `/dashboard`
  RSC `lifetimeEarn: 99208` and the flyout from www.bing.com via
  `GM_xmlhttpRequest`): `ptsline` `today 417 · month 6,523 · year 64,317 ·
  lifetime 99,208`, live more `Bing search 200/200 · Daily set 3/3 · this
  month 6,523 · this year 64,317 · lifetime 99,208 · tier Gold · star
  50/3,500`, `Star bonus50/3,500 · 1% · 3,500 pts · done`, `Stamp bonus
  8/12 · 67% · 1,000 pts · pending`, `Streak bonus6/10 · 60% · 150 pts ·
  pending`, the 4 streaks (no Outlook / Visual Search), 11 goals (6 done).

## Live check with 2.86.0 (2026-12-23, about 20:00 Central)

Headless Chrome with the account cookies, 4 pages (dashboard, `/earn`,
`/redeem`, Bing), 0 page errors on every page. The account did not move:
balance 11,458, today 417, 35 goals (20 done) on the dashboard, 47 (24) on
`/earn`, 35 (20) on `/redeem` and 35 (20) on Bing. All 4 pages read
`lifetime 99,208` in `ptsline` and in the live more line, the Star bonus
row reads `Star bonus50/3,500 · 1% · 3,500 pts · done`, the `rn_S` cookie
stays after the page load, and the goal is `$10 Amazon.com Gift Card` on
every page. 98 checks, all pass.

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
- Whether Tampermonkey's `GM_xmlhttpRequest` to www.bing.com from
  rewards.bing.com sends the same cookies as the probe (the probe used
  Chrome with `--disable-web-security` and `withCredentials`). The flight
  XHR already uses `GM_xmlhttpRequest` across the same two hosts and works
  live.
