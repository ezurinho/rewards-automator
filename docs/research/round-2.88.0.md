# Research note — rewards-automator 2.88.0

Date: 2026-12-24 00:00 to 05:30 Central. Goal: find what the script still
lacks on the web and on the real account, and fix the next real gaps in
Simple and Advanced. This note lists the live checks, the web sources, the
design review, what 2.88.0 changes and what is still unverified.

## Live checks on the real account (2026-12-23, 23:50 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.
The script under test was 2.87.0.

- **Dashboard.** `11,468 pts · today 427 · 200/200 · streak 110`,
  `today 427 · month 6,533 · year 64,327 · lifetime 99,218`, goal
  `$10 Amazon.com Gift Card`, `1,532 pts to go · 11,468 of 13,000 pts ·
  88.2% · ~4 days at 427/day`, `11,468 pts ≈ $11.47 · goal ≈ $13.00`,
  `daily set · done · 3/3 today`, `Tomorrow: 3 cards · 50 pts`,
  `all done for today`, `nothing to claim`, `next daily reset in 2h 09m`
  (the Bing day rolls over at midnight Pacific, 02:00 Central),
  `streak 110 days · kept today`, 35 goals (20 done), 8 chips, 0 page
  errors.
- **Goals.** Daily set 3/3 done; Bing Search Streak 2/7 done; Daily Set
  Streak 5/7 pending `cards done`; Edge Browsing Streak 0/7 off; Bing App
  Streak 2/7 done; Stamp bonus 8/12; Streak bonus 6/10; Explore on Bing:
  4 done (Bank smarter, Catch the show, Learn song lyrics, Drive your way)
  and 4 locked `unlocks tomorrow` (Take off soon, Park with ease, Send a
  smile, Stream your favorites); Level bonus 700 done; Default search
  engine bonus 350 pending; Star bonus 50/3,500 done; Level up activities
  6/2 done; 10 Keep earning cards done.
- **Flyout JSON** (1,313,381 bytes): 24 `morePromotions`, `dailySetPromotions`
  for 12/23 (done), 12/24 (Upcoming sporting events 10, Warpspeed quiz 30,
  Daily poll 10) and 12/25; 8 `exploreOnBingPromotions` (4 locked
  `is_unlocked: False`, `locked_category_criteria: tomorrow`; 4 done);
  `streakProtectionPromo` streakCount 110, remainingDays 0,
  `isStreakProtectionOnEligible: False`; `level_info` progress 6,533,
  current_year_progress 64,327, actions 6/2.
- **Flyout fields the script does not read** are empty or not useful on
  this account: `dailySurprisePromotion` null, `dailySurpriseL2Promotions`
  [], `pointClaimCardPromotion` null, `exploreOnOutlookPromotions` [],
  `searchAndEarnPromotion` hidden, `autoRedeemPromotion` hidden,
  `goalCardPromotion` null, `onboardingChecklistPromotions` [],
  `suggestedSearches` null, `highValueActionPromotions` 11 (HVA cards, no
  points), `browseStreakPromotions` [], `edgeAcquisitionPromotion` null,
  `searchStreakPromotion` null, `bingTrialStreakPromotion` null,
  `oneTimeStreakPromotion` null, `bingOnboardingPromotion` null,
  `partnerGreetingPromotion` null, `machineTranslationPromo` null,
  `l2Context` null, `flyoutCatalogItem` null,
  `exploreOnBingAnyCardCompletionPromotion` null,
  `isExploreOnBingChecklistCardActivated` false,
  `isLiftSearchCapAutoClaimEnabled` 0,
  `isLiftSearchCapAutoClaimSuccessful` false. Nothing new to add.

## Web research

- **TheNetsky/Microsoft-Rewards-Script** releases: v5.0.0 (Oct 31 2026,
  "A lot"), v4.3.2 (Aug 29), v4.3.1 (Aug 24), v4.3.0 (Aug 16: parser for
  Turbopack and restore claiming bonus points). The feature list is the
  same as before (Daily Set, promotions, punchcards, bonus claims, desktop
  and mobile searches, Explore on Bing, Daily Check-In, Read to Earn,
  Visual Search, background Edge browsing, streak progress, API streak
  protection, verified point reporting, scheduled runs, saved sessions,
  Discord / Telegram / ntfy notifications, control API). The Rewards work
  itself is already covered; notifications and a control API are not
  useful for this account (nothing visible on the PC, one user).
- **ScriptCat 8491 yehai/bing-rewards v1.4.3**: seven task groups, a
  schedule window 8-23 every 20 minutes, `reportClaimAllPoints` Server
  Action as a claim fallback, the desktop app weekly quest, punch card
  cross-round memory, Edge check-in SSR parse, push reports to WeCom /
  DingTalk / Feishu / PushMe / Bark. The script already does the desktop
  app quest, the punch card memory and the claims through the page's own
  Claim button; the schedule window and the push reports are not useful
  for a full-auto invisible single-account script.
- **User0332/rewards-farmer issue #25** (TheNetsky comparison): search
  terms from Google Trends, Wikipedia, Hacker News, Reddit and RSS instead
  of an LLM; webhook notifications; session and 2FA handling; multi-account.
  Not useful here: the script has its own 150+ topic list plus Bing
  autosuggest, no notifications, one account, and the login is the
  browser's own session.
- **learn.microsoft** "Microsoft Rewards has switched to the new dashboard
  in the U.S." (Jul 16 2026); **Reddit r/MicrosoftRewards** "Changing
  coming to Microsoft Rewards in US starting May..." (100 points per day
  max); **iTechGuides** (Aug 18 2026: Gold is the highest tier in the 2026
  system); **learn.microsoft** "Streak Protection Locked Until 2027"
  (protection resets Jan 1). All already handled by the script.
- Reddit hot listing stayed blocked (HTTP 403).

## Design review of the Simple and Advanced panels

The 2.87.0 pass fixed the contrast, the hover rules, the selectable text
and the at-risk warning. Two real gaps were left:

- **Simple had no today's points and no streak.** Simple hides the Today
  block, so `today 427` and `streak 110 days · kept today` only showed in
  Advanced. Simple showed the ring (`200 of 200 pts`, the search points)
  and the goal, but not the total earned today and not the streak unless
  it was at risk. Fix: one small pill under the status,
  `120 pts earned today · streak 105 days` (or `· kept today` when today
  is kept). When the streak is at risk the warn pill from 2.87.0 takes
  its place, so Simple always shows one pill. Advanced hides the pill
  (the Today block already has both numbers).
- **Long goal titles were cut in the middle of a word.** The goal row
  title is cut at 60 chars, so the /earn goal read `Get 100 points. Use
  the search box on the Windows taskbar to search the web, fin` and the
  quests read `...tech, an` and `...and tr`. The 2.87.0 tooltip helps on
  hover, but the visible text still ended mid-word. Fix: the row cuts at
  the last whole word and adds `…` (`...search the web…`), and the full
  text stays in the tooltip.

## What 2.88.0 changes

- Simple: one small pill under the status with today's points and the
  streak (`120 pts earned today · streak 105 days`, or `· kept today`).
  Hidden when the streak is at risk (the warn pill shows) and in Advanced.
- Goal rows: long titles cut at the last whole word with `…`; the tooltip
  keeps the full text.
- Tests: 5 new in `tests/round288.test.js` (569 total).

## Still open / unverified

- The 12/24 unlocks: the 4 locked Explore cards (`unlocks tomorrow`) and
  the 12/24 Daily set cards unlock at the 02:00 Central reset; the probe
  ran at 23:50 Central, before the reset.
- The at-risk Simple pill live: the account was kept today during the
  probe; checked in the render with a shifted clock and in the tests.
- The RGB accent was measured by computing the HSL values, not by
  screenshotting every hue.
- The 200% zoom and RTL checks were not run (fixed English-only overlay).
- Reddit hot listing stayed blocked (HTTP 403).
