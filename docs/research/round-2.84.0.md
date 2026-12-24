# Research note — rewards-automator 2.84.0

Date: 2026-12-23 (about 17:00 to 17:40 Central). Goal: keep improving the
script with real fixes and useful features, keep auto invisible and the UI
simple. This note lists what was checked live on the real account, what the
community sources say, what 2.84.0 changes, and what is still unverified.

## Live checks on the real account (2026-12-23, about 17:00 to 17:40 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.
The script under test was 2.83.0 (the version before this round).

- **Account state.** Balance 11,453, today 412, search 200/200, streak 110,
  Daily set 12/23 3/3 done, tomorrow 3 cards 50 pts. Same flyout as 2.81.0
  to 2.83.0 (52 keys): level `newLevel3`, `SearchMultiplier` 2, Star bonus
  50/3,500 COMPLETE, level bonus 700 COMPLETE, default search bonus 350
  PENDING, streak protection used up for 2026, daily check-in 8/12 stamps,
  `isLiftSearchCapAutoClaimEnabled` 0, `goalCardPromotion` null,
  `dailySurprisePromotion` null, `pointClaimCardPromotion` null,
  `userGoal` null, `autoRedeemPromotion` hidden, `isAutoRedeemEligible`
  false, `userOrders` 32 (all RiskRejected, 0 price), `profile` empty
  displayName, `layout` Engagement. The 8 Explore cards in
  `flyoutResult.exploreOnBingPromotions`: 4 done (Bank smarter, Catch the
  show, Learn song lyrics, Drive your way) and 4 locked (Take off soon, Park
  with ease, Send a smile, Stream your favorites), all with
  `locked_category_criteria: "tomorrow"`; the locked ones have
  `is_unlocked: "False"`, `complete: "False"`, `max: "10"`.
- **Dashboard (`rewards.bing.com`) with 2.83.0.** Stats
  `11,453 pts · today 412 · 200/200 · streak 110`, daily
  `daily set · done · 3/3 today`, plan `all done for today`, status
  `nothing to claim`, goal `$10 Amazon.com Gift Card`,
  `1,547 pts to go · 11,453 of 13,000 pts · 88.1% · ~4 days at 412/day`,
  worth `11,453 pts ≈ $11.45 · goal ≈ $13.00`, live line
  `live · 11,453 pts · today 412 · streak 110 days · goals 19/34 · ready to
  claim 0`, live more `Bing search 200/200 · Daily set 3/3 · this month
  6,518 · this year 64,312 · lifetime 99,203 · tier Gold · star 50/3,500`,
  34 goals (19 done) in the groups `Streaks || Explore on Bing || Level up ||
  Keep earning`, no junk rows. **Bug found:** the ring read
  `201 of 201 pts` (100%), the phase chip `Mobile 1/1` and the floating
  ball `201/201`, while `/earn`, `/redeem` and Bing read `200 of 200 pts`,
  `Mobile 0/0` and `200/200`. The dashboard "Your activity" card text is
  `Mobile App\nCheck-in: 1/1` (the app streak card). `readRewardsFromPage`
  matched it with the mobile counter regex
  `\bmobile(?:\s+search)?\b[^\d]{0,20}(\d{1,3})\D{1,10}(\d{1,4})` (the
  `App\nCheck-in: ` part is 15 non-digit chars) and set `mobile 1/1`.
  `parseRewardsText` has the same shape (`\bmobile\b[^\d]{0,12}...`) and
  would match a shorter `Mobile App 1/1` text. The desktop 200/200 comes
  from the flyout search promo `WW_NewLevel3_search_PC` (progress 200, max
  200, `SearchMultiplier` 2) and the page progressbar. The dashboard RSC
  payload has only `dailySetItems` and `streaks` (no `pointsCounters`), so
  the mobile counter has to come from the page text or the flyout.
- **`/earn` with 2.83.0.** Stats `11,453 pts · today 412 · 200/200 · streak
  110`, ptsline `today 412 · month 6,518 · year 64,312`, daily
  `daily set · done · 3/3 today`, plan `all done for today`, status
  `nothing to claim`, goal `$10 Amazon.com Gift Card`, 46 goals (23 done)
  in the groups `Streaks || Explore on Bing || Level up || Quests || Keep
  earning`, live line `live · 11,453 pts · today 412 · streak 110 days ·
  goals 23/46 · ready to claim 0`. The 4 locked Explore cards read
  `Take off soon 10 pts · unlocks tomorrow` (the page card text says
  `Unlocks tomorrow`), the 4 done ones read `10 pts · done`. The RSC
  `pointsCounters` on `/earn`: `dailyOffer` 212, `pc` 200/200,
  `totalPoints` 412, `boostActivated` true (today 412 = search 200 +
  activities 212; only on `/earn`, not on the dashboard or Bing, so it is
  not shown in the panel).
- **`/redeem` and Bing page with 2.83.0.** Stats
  `11,453 pts · today 412 · 200/200 · streak 110`, daily
  `daily set · done · 3/3 today`, 36 goals (19 done), ball `200/200`.
  **Bug found:** the 4 locked Explore cards read `10 pts · locked` on
  `/redeem` and Bing (and on the dashboard), not `unlocks tomorrow`: the
  flyout cards carry `locked_category_criteria: "tomorrow"` but
  `flyoutExploreOffers` and `flyoutExploreReport` did not read it, and
  `goalsForDisplay` added the new Explore goals with no `unlockNote`.
- **Daily Set Streak with 2.83.0.** The 3 Daily set cards are done (3/3) and
  the flyout check-in partner `dset` is `completed: False`, `currentStep:
  6`, `totalSteps: 7`, points `[30,30,30,30,30,30,100]`. The goal read
  `Daily Set Streak 5/7 · 71% · 100 pts · pending` on every page with no
  hint that the cards are done. This is a known Microsoft-side issue (the
  check-in partner stays 0/3 for a while after the cards are done; see the
  Reddit thread below).
- **Streak chips with 2.83.0.** Dashboard and `/earn` chip titles read
  `search streak: done today · 2 of 7 days · stamp in 5 days` with no
  `· prize 100 pts`, while the Bing page chips (from the flyout check-in
  partners) read `... · prize 100 pts`. The RSC streaks carry
  `dailyPoints` (the last step is the prize: 100, 100, 50, 120) but
  `streakSummary` did not set `prize` on the RSC items.
- **Quests and punch cards.** Nothing new open today: the December punch
  cards are 1/5 and 1/4, the weekly app quest is 2/8, the 4 Explore cards
  unlock 12/24, the monthly punch card step 2 (2 × 50 pts) unlocks 12/24.
  The 100-points task seen on some accounts (okirakusupport, Dec 14/16) is
  not on this account.
- **Page errors.** 0 on every page.

## Web sources checked (2026-12-23)

- **TheNetsky/Microsoft-Rewards-Script** (GitHub): repository disabled by
  GitHub Staff (TOS). Not used.
- **simonDengx/microsoft-rewards-userscript** (maintained fork of
  geoisam/FuckScripts, 3.6.52): the web Next.js Server Action is blocked on
  their side (dapi type 101); dapi type 103 check-in 15 pts; read task
  `ENUS_readarticle3_30points` via dapi `options=613`; the Edge browsing
  streak promotion is gone; `reportClaimAllPoints` removed, `pointClaim`
  always null; mobile search quota 0; "unadapted task detection" idea;
  balance double-check; HPQuiz unverified. Matches what this account shows
  (mobile quota 0, pointClaim null).
- **maephisto666/MS-Rewards-Farmer** (GitHub): 2026-07 React SPA redesign;
  mobile search points no longer collectable via browser automation. Matches
  the `Mobile 0/0` counter on this account.
- **landkirk/PointsHarvest** (GitHub): 2026 overhaul: Member/Silver/Gold
  tiers, daily search cap 25/50/100 pts at 5 pts/search, PC + mobile share
  one cap, Daily Set 30 pts/day, STAR bonus 500/1500/3500, streaks/stamps
  12 stamps = 1,000 pts. Matches the live tier Gold, 2x cap 200 pts and
  stamps 8/12 · 1,000 pts.
- **thefreepoints**: Rewards App Weekly Exclusive Quest 70 pts/week; Explore
  on Outlook 900/month. The app quest is in the panel (2/8); the Outlook
  Explore task is not on this account (`exploreOnOutlookPromotions` empty).
- **okirakusupport**: 100-points task back for some users Dec 14/16; not on
  this account.
- **Reddit r/MicrosoftRewards "Daily set not counting? Did the daily set but
  it still says activity: 0/3"** (5 months ago): known issue, the Daily Set
  check-in partner stays 0/3 after the cards are done. Matches the live
  `partner_dset_completed: False` with cards 3/3.
- **Windows Central / PureXbox** (Jan 2026 changes): tier caps, Star bonus,
  streak protection. Already covered by the panel.
- **heqat-life**: level search caps 15/30/60 pts/day — different market or
  outdated; the live counters are the real cap.

## What 2.84.0 changes

- **Dashboard mobile counter.** `readRewardsFromPage` and
  `parseRewardsText` skip a mobile match that says `app` or `check-in`
  (the dashboard "Your activity" card `Mobile App / Check-in: 1/1`), so the
  dashboard ring reads `200 of 200 pts`, the phase chip `Mobile 0/0` and
  the floating ball `200/200` like `/earn`, `/redeem` and Bing. A real
  `Mobile search 0/0` or `Mobile 10/20` counter after the card still wins.
- **Explore unlock note on every page.** New `exploreUnlockNote(a)` maps
  `locked_category_criteria` (`tomorrow` → `unlocks tomorrow`, `in N
  days` / `N days` → `unlocks in N days`, `newLevel2` → no note).
  `flyoutExploreOffers` and `flyoutExploreReport` set `unlockNote` on a
  locked card, and `goalsForDisplay` puts it on the locked Explore goals
  (new rows and page rows), so the dashboard, `/redeem` and Bing read
  `Take off soon 10 pts · unlocks tomorrow` like `/earn`.
- **Daily Set Streak note.** When the Daily set cards are done
  (`dailySetDone >= dailySetMax`, max at least 2) and the Daily Set Streak
  goal is still pending, `goalsForDisplay` adds `note: 'cards done'` and
  `noteTitle`; the goal row shows `Daily Set Streak 5/7 · 71% · 100 pts ·
  pending · cards done` with the tooltip `The Daily set cards are done
  today. Microsoft marks the Daily Set check-in partner; it can stay 0/3 for
  a while.`.
- **Streak prize on every page.** `streakSummary` reads `prize` from the
  RSC `dailyPoints` last step, so the chip tooltips on the dashboard and
  `/earn` show `· prize 100 pts` (search, daily set) and `· prize 50 pts`
  (app) like Bing.
- **Tests:** 541 checks (8 new in `tests/round284.test.js`). Offline only.
- **Render:** new scenario 9q (dashboard with the `Mobile App / Check-in:
  1/1` card, RSC streaks with `dailyPoints`, locked Explore card with
  `locked_category_criteria: "tomorrow"`): ring `200 of 200 pts`, `Mobile
  0/0`, ball `200/200`, `Take off soon 10 pts · unlocks tomorrow`, `Daily
  Set Streak 5/7 · 71% · 100 pts · pending · cards done`, chip titles with
  `prize 100 pts` / `prize 50 pts`.

## Live check with 2.84.0 (2026-12-23, about 17:55 Central)

Headless Chrome with the account cookies, 4 pages (dashboard, `/earn`,
`/redeem`, Bing), 0 page errors on every page. The account moved a little
between the probe and this check: balance 11,458 (was 11,453), today 417
(was 412), and a new Keep earning card `Mid-week puzzle` (5 pts, done)
appeared, so the counts are 35 goals (20 done) on the dashboard, 47 (24) on
`/earn`, 37 (20) on `/redeem` and 37 (20) on Bing.

- **Dashboard:** ring `200 of 200 pts`, phase `Desktop 200/200`, `Mobile
  0/0`, ball `200/200` (before 2.84.0: `201 of 201 pts`, `Mobile 1/1`,
  `201/201`). Live line `live · 11,458 pts · today 417 · streak 110 days ·
  goals 20/35 · ready to claim 0`, live more `Bing search 200/200 · Daily
  set 3/3 · this month 6,523 · this year 64,317 · tier Gold · star
  50/3,500`. Goal `$10 Amazon.com Gift Card`, `1,542 pts to go · 11,458 of
  13,000 pts · 88.1% · ~4 days at 417/day`, worth `11,458 pts ≈ $11.46 ·
  goal ≈ $13.00`. Daily `daily set · done · 3/3 today`, plan `all done for
  today`, status `nothing to claim`.
- **Explore cards on every page:** `Take off soon 10 pts · unlocks
  tomorrow`, `Park with ease 10 pts · unlocks tomorrow`, `Send a smile 10
  pts · unlocks tomorrow`, `Stream your favorites 10 pts · unlocks
  tomorrow`, and the 4 done cards `10 pts · done` (before 2.84.0 the
  dashboard, `/redeem` and Bing said `10 pts · locked`).
- **Daily Set Streak on every page:** `Daily Set Streak 5/7 · 71% · 100 pts
  · pending · cards done` with the tooltip `The Daily set cards are done
  today. Microsoft marks the Daily Set check-in partner; it can stay 0/3 for
  a while.`.
- **Streak chip titles on every page:** `search streak: done today · 2 of 7
  days · stamp in 5 days · prize 100 pts`, `daily set streak: not done
  today · 5 of 7 days · stamp in 2 days · prize 100 pts`, `app streak: done
  today · 2 of 7 days · stamp in 5 days · prize 50 pts` (before 2.84.0 the
  dashboard and `/earn` had no `· prize N pts`).
- **`/earn`, `/redeem`, Bing:** same ring `200 of 200 pts`, `Mobile 0/0`,
  ball `200/200`, same Explore and Daily Set Streak rows, 0 errors.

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
