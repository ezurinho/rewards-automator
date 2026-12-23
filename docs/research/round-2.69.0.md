# Research note — rewards-automator 2.69.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what 2.69.0 changes, and what is still
unverified.

## Live checks on the real account (2026-12-23, midday Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **The dashboard has a seasonal discovery card.** The root
  `https://rewards.bing.com/?ra=work` redirects to `/dashboard`. The dashboard
  RSC payload (in `flightText`) has a `discovery` object:

  ```
  "discovery":{"offerId":"Discovery_Dashboard_Christmas",
  "hash":"fb8e30950ba11f22f7d83306369fb4dfb4f33a0c0a6e0a02d277e3afdc5dbd0e",
  "isCompleted":false,"points":5,"themeId":"christmas",
  "buttonAriaLabel":"Light up the Christmas wreath's star",
  "idleAriaLabel":"Christmas wreath with unlit star",
  "completedAriaLabel":"Christmas wreath with lit star",
  "toastTitle":"You're a star!",
  "toastDescription":"You found the holiday star and earned 5 points."}
  ```

  The page renders the card as a button
  `class="group/ctrl ... seasonalMedallionDecoration" data-phase="idle"
  aria-label="Light up the Christmas wreath's star"` inside
  `.seasonalMedallionOverlay`. The `/earn` page has no discovery card. The
  script's offer parser (`parseOffersRsc`) already returned it as an offer,
  but `bonusOfferBase` requires `promotionType === 'urlreward'`, so the More
  activities pass never touched it. The script did nothing with it before.

- **The wreath click paid +5 points, live.** A headless probe loaded the
  real dashboard, read the button (`data-phase="idle"`, `aria-label="Light
  up the Christmas wreath's star"`, balance `11,406`), sent the pointer
  down/up sequence and `click()` like `pressNode` does, and waited 6 s: the
  page posted to `https://rewards.bing.com/dashboard` (the server action),
  the balance went to `11,411` (+5 points) and the button became
  `data-phase="perched"` with `aria-label="Christmas wreath with lit star"`.
  So after the claim the phase is `perched` (not `completed`) and the label
  is the `completedAriaLabel`; the script reads both.

- **The flyout and the app list are unchanged.** Balance 11,406 before the
  click, 41 dapi promos, Explore on Bing 8 cards (1 done, 3 unlocked
  pending, 4 locked), Keep earning all done, `level_info` monthly bonuses as
  on 2.68.0.

- **The "Go for it! 100 points a day" task is not on this account.** A
  Japanese Rewards blog (okiraku, rewards-diary62) shows the task and the
  Reddit "Christmas hidden bonus: Earn 5 points! Click the Christmas
  decoration on your profile" post. This account has neither the "Go for
  it!" card nor a 2x search multiplier (its search promo max is 200), so
  those stay out.

- **Community scripts confirm the same gaps.** TheNetsky's
  Microsoft-Rewards-Script and its issues list the same areas the script
  covers or skips: punch card auto-claim, search perk activation, visual
  search, streak protection, read-to-earn, and the Discord Nitro quest (5
  Bing search days plus an activity in the Rewards app).

- **The "Drive your way" Explore card.** The live flyout card is
  `ENUS_rentalcars_exploreonbing_activation_Evergreen` ("Search on Bing to
  book rental cars for your next adventure"), unlocked and open, with no
  points yet. The script's rules map it to the `car` rule (query `deals on
  cars`). `tests/round259.test.js` pins that query, and it was not verified
  whether the query is why the card did not credit, so the rule is not
  changed.

## What 2.69.0 changes

- **The dashboard seasonal discovery is clicked for you
  (`discoveryFromRsc`, `discoveryButton`, `discoveryClaimed`,
  `completeDiscovery`, `maybeDiscovery`).** `discoveryFromRsc` reads each
  `"discovery"` object from the dashboard RSC payload (brace-matched JSON,
  `offerId` starting with `Discovery_`) and keeps the id, hash, points,
  completed flag, theme and labels. `discoveryButton` finds the page's own
  button by its `buttonAriaLabel` (skipping the panel host), or the
  `seasonalMedallionDecoration` button with `data-phase="idle"`.
  `completeDiscovery` presses it with `pressNode`, waits 4.5 s and checks
  `discoveryClaimed` (the `completedAriaLabel` shows, the phase is no longer
  `idle`, or the balance went up). A claim flashes `Discovery +5 pts` and
  refreshes the flyout. The tried id is kept per Bing day
  (`ra_discovery_tried_v1`), the pass is throttled to 45 s and runs on the
  dashboard in `tickDailySet`, `maybeDailySet` and `runDailyNow`. A
  completed discovery (`isCompleted: true`) is never clicked, and the page
  HTML keeps the old flag after a client-side claim, so the tried list and
  the button lookup stop a second click.
- **Tests:** 445 checks (6 new in `tests/round269.test.js`). Offline only.

## Still unverified / next

- **The real script click on a fresh discovery.** The live probe proved the
  click mechanism and the claim (11,406 → 11,411). The discovery is now
  claimed for today, so the script's own pass could not be watched claiming
  a fresh one; the next seasonal discovery will show it.
- **The "Go for it! 100 points a day" task and the 2x search promo.** Not on
  this account; the script reads the max from the flyout when present.
- **The monthly bonus claim on the 1st.** The level bonus, the DSE bonus and
  the Star bonus are claimed from the "Ready to claim" area on the first of
  the next month. The claim flow should take them, but it was not checked on
  the 1st.
- **The search steps of the zero-point quests.** The Discord Nitro quest
  needs searches on 5 separate days; the script's daily searches may or may
  not count for it. The script completes the Activate steps and verifies the
  rest.
- **The Rewards App weekly Exclusive Quest.** The daily steps stay locked
  until the Microsoft Rewards desktop app is installed; the script skips it.
- **The 3-day streak bonus card.** The flyout has a 3-day card (earned 45
  points) and the 10-day card (6/10, 150 points); the script shows the
  10-day one.
- **The Gold coupon.** The dashboard shows `Coupon (0)` today; the coupon
  card text when one is available was not seen.
- **The Daily Set check-in partner.** Today the cards were complete (3/3)
  while the partner said `Activity: 0/3` (the app claim of an older version
  did not mark it). With 2.65.0 and later today's cards stay for the website
  flow, which marks the partner.
- **The "Drive your way" Explore query.** The card stayed open with the
  `deals on cars` query; not verified whether the query is the cause.
