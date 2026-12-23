# Research note — rewards-automator 2.60.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what 2.60.0 changes, and what is still
unverified.

## The 2026 Rewards program (web research)

- The 2026 overhaul replaced Level 1 / Level 2 with three tiers: Member,
  Silver and Gold, re-earned each month. Silver needs 500 points in the month,
  Gold needs 750 points and two level-up activities.
- Daily search points are capped by tier: 25 / 50 / 100 points per day at 5
  points per search (US values). PC and mobile share one cap now.
- The Bing STAR Bonus is a monthly allocation up to 500 / 1,500 / 3,500 points
  by tier. It is algorithmic: it pays for consistent, genuine searches and
  resets on bot-like patterns. There is no task list for it.
- Streaks and stamps: keep a 7-day streak on any activity for a stamp; 12
  stamps pay a 1,000-point bonus. Streak protection covers a missed day.
- Quests are punch cards: click one task per day for a few days, then the
  quest pays (for example 50 points for 4 tasks).
- Keep earning tiles are one-click cards (quizzes, polls, articles, Bing
  searches) worth a few points each.

## Live checks on the real account (2026-12-23)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state.** Gold Member (`NewLevel: "newLevel3"`), 10,799 points,
  today 205, Bing search 155/200, streak 109 days, stamps 8/12 (1,000 pts),
  streak bonus 5/10 (150 pts), level progress 5,864/750, Daily set 3/3.
- **The Star bonus card is in the flyout.** `Restructure_Weekly_Bonus_Flyout_HVA`
  carries `cardtitle: "You're on track for Star bonus points"`, `progress:
  "50"`, `max: "3500"`, `LevelMax: "3500"`, `description: "Earn up to 3500
  bonus points each month when you use Bing for genuine searches and follow
  our guidelines."`, `destination: https://rewards.bing.com/starbonusdistribution`.
  The script did not read it.
- **Goals list on `/earn` (47 goals).**
  - The 4 locked Explore cards (`Bank smarter`, `Catch the show`, `Learn song
    lyrics`, `Drive your way`) showed as `pending`. The `/earn` card text does
    not contain `Unlocks tomorrow` (the label is not in the card text), so
    `readEarnGoals` could not see the lock. The flyout promos carry
    `is_unlocked: "False"` for the same 4 cards.
  - The Keep earning section lists 4 promo cards with no points and no
    progress: `The $2,000,000 USD Total Prize Drop is on NOW. Get a free
    entry.`, `Score 10 bonus entries`, `Cash, cars, instant prizes`,
    `Discover the world and earn up to 900 bonus points`. They showed as
    pending goals.
  - `Edge Browsing Streak` says `How to activate` and showed no progress; the
    RSC streak for `edge` has `completedDays: 0, totalDays: 7` and the flyout
    check-in partner has `prize: 120`.
  - `pointsLeftToday` was 85 = 45 search points + 40 for the 4 open Explore
    cards. The plan line said `45 pts left · 9 searches` and did not mention
    the Explore cards.
- **Quests are visit tasks.** The quest page `/earn/quest/<id>` is a Next.js
  page with `pcchild` offers: `WW_pcchild1_urlreward_Explore_with_Bing_PC_1M_V5_punchcard`
  ("Search Bing travel", href `https://www.bing.com/travel/flights?form=ML2XSW&...`,
  open), `WW_pcchild2_...` ("Learn how", href a Microsoft Edge page, locked
  until the next day). The server action `reportActivity` on the quest page
  returns `1:false` for the open child. Opening the href in a headless page
  made no `reportActivity` call and did not credit the task. The script
  retried the false step every 45 s.
- **Keep earning cards are visit tasks too.** Opening the card URL
  (`https://www.bing.com/search?q=history+of+hip+hop&form=ML2W4J&OCID=ML2W4J&PUBL=RewardsDO&CREA=ML2W4J`)
  in a real headless page for 25 s made the two `ncheader` + `reportActivity`
  rounds (`V=web`, then `rdr=1&rdrig=<ig>`), but the flyout still said
  `complete: "False"` for `WW_Rewards_locked_level2_Dec26w4_offer1`.
- **The `/earn` page reports a card when it is visible.** The card component
  calls `reportActivity(hash, { offerId })` in a `useEffect` when the card is
  in view and not completed. The context sends `[hash, type ?? 11, { offerid,
  isPromotional: isPromotional?.toString(), timezoneOffset }]` — the same
  server action the script uses. For the Keep earning cards the server answers
  `1:false`.
- **Explore on Bing activation is in the flyout, not the homepage.** The Bing
  homepage with `rwAutoFlyout=exb` calls `ncheader` + `reportActivity`
  (`src=hp`), but the response says `AutoOpenFlyout: false`,
  `AutoOpenFlyoutSuppressionReason: "PathIsNotSerp"`, and the Explore promos
  stay `progress: "0"`. The widget's auto flyout URL is
  `https://www.bing.com/rewardsapp/flyout?channel=2&partnerId=AutoOpenFlyout&date=MM/DD/YYYY&isDarkMode=0&rwAutoFlyout=exb`
  (from `widget.js` 1.9.25). Loading that page and
  `https://www.bing.com/rewards/panelflyout?...&rwAutoFlyout=exb` in a headless
  page made no `reportActivity` call and did not credit the card.
- **The flyout page shows the tier.** `panelflyout` says `Gold Member` and
  `10,799 Rewards points`.

## What 2.60.0 changes

- **Star bonus.** `flyoutStarBonus` reads the Star bonus card from the flyout
  (`done`, `max`, `text`); `flyoutStatsFrom` stores it as `starBonus`;
  `goalsForDisplay` adds a `Star bonus` goal with the real progress in the
  Level up group; `streakExtras` adds a `star 50/3,500` chip and `paintLive`
  adds `star 50/3,500` to the live numbers line.
- **Locked Explore cards in the goals list.** `goalsForDisplay` applies the
  flyout lock state (`is_unlocked`, `complete`) to a page goal with the same
  title: locked cards show as locked, done cards as done.
- **Keep earning promo cards skipped.** `readEarnGoals` skips a
  `#moreactivities` card with no points, no progress and a pending status.
- **Streak progress filled.** `addStreak` fills the progress and the prize of
  a page streak goal that has no day count (`Edge Browsing Streak` 0/7,
  120 pts).
- **Plan line lists the open Explore cards.** `planActions` adds
  `N explore cards` when the flyout has open Explore cards.
- **Quest step false backoff.** `reportActionAnswered` marks a real `false`
  answer from the server action; `completePunchCardsRsc` and
  `completeBonusOffersRsc` mark that step tried for the day instead of asking
  again every 45 s. A network error still keeps the step for the next pass.
- **Streak bonus in the Streaks group.** The Streak bonus goal is inserted
  after the last Streaks goal, so the group label does not repeat at the end.

## Still unverified / next

- **Explore on Bing activation.** The flyout iframe is what activates the
  card; the homepage suppresses the auto flyout (`PathIsNotSerp`) and the
  flyout pages made no report call in headless. Next round: find the exact
  call the flyout makes when `rwAutoFlyout=exb` is set (the flyout JS bundles
  from `msrewardspme.azureedge.net/rewardsuxassets/flyoutassets/js/`).
- **Keep earning card credit.** The Bing page makes the two report rounds but
  the card stays open; the server action answers `1:false`. Maybe the card
  needs the Rewards dashboard open in the same session, or a different
  activity type.
- **Quest visit tasks.** The quest task href (Bing travel, Microsoft Edge
  page) did not credit in headless. The Edge task needs Edge anyway.
- **Star bonus page.** `https://rewards.bing.com/starbonusdistribution` was
  not checked; it may carry the full STAR breakdown.
