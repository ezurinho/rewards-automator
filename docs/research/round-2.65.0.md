# Research note — rewards-automator 2.65.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what 2.65.0 changes, and what is still
unverified.

## Live checks on the real account (2026-12-23, morning Central)

All checks ran in a headless Chrome with the account cookies and the app
token, without touching the open browser. No tab or window was opened on the
desktop.

- **The app claim of today's Daily set cards does not mark the Daily Set
  check-in partner.** 2.64.0 claimed `Gamification_DailySet_20261223_Child1/2/3`
  through `POST /dapi/me/activities` (type 101) at 07:59 UTC, before the
  Pacific day started. The cards went complete, but the check-in parent
  (`DailyCheckIn_Parent_PuzzleOffer`) still shows `partner_dset_completed:
  False`, `partner_dset_currentStep: 6` (0/3). The website server action on
  the Dec 22 cards marked the partner `True`. So the app claim breaks the
  Daily Set check-in streak. 2.65.0 reverts it.
- **The website server action on already-complete Daily set cards answers
  `1:false`** and the check-in partner stays `False` (0/3). There is no
  second chance to mark the partner after the app claim.
- **The wallpaper HVA card pays 0 points.** The flyout `morePromotions` list
  has `WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout` (20 points, hash
  `40bd1431…`) and `Restructure_Weekly_Bonus_Flyout_HVA` (Star bonus
  50/3500). `POST /dapi/me/activities` type 101 on the wallpaper card paid
  `p: 0`; the flyout report answered `EarnedCredits: 0`,
  `ActivityComplete: false`; the website server action answered `1:false`
  but the card went `State=Complete` with no balance change (balance 11,406
  = 11,301 + 90 searches + 10 explore + 5 search). The card is not
  claimable for points, so it must not count as open work.
- **The hidden Today in History card pays 0 too.** `Impression_TodayInHistory_Offer`
  (20 points, `hidden: True`, no hash) answered `p: 0` on type 101.
- **The check-in puzzle parent pays 0 on type 103.** `DailyCheckIn_Parent_PuzzleOffer`
  (`activityProgress: 8/12`, `point_max: 1000`, partners: bing done step 2,
  dset not done step 6, sapphire done step 2, edge not done step 1, outlook
  and visualsearch disabled) answered `p: 0`. The PC check-in endpoint
  `POST rewards.bing.com/api/reportactivity` answers 401.
- **The Explore flow still works live.** Report (`isInProgress: True`) ->
  open the destination (the homepage sends its own `reportActivity`) ->
  search -> card complete +10 (balance 11,336 -> 11,351).
- **The live panel from the flyout and the app list.** Points 11,301,
  desktop 110/200, Daily set 3/3, claimable 5, 8 Explore cards (4 open, 4
  locked), check-in 8/12 (1,000 points), streak bonus 6/10 (150 points),
  Star bonus 50/3,500. The goals list showed `Daily set 3/3 · 100 pts ·
  done` — the 100-point Daily Set check-in streak prize was merged into the
  `Daily set` goal and there was no `Daily Set Streak` goal. The wallpaper
  card showed as open work, so `pointsLeftToday` was 155 (90 search + 40
  explore + 20 wallpaper + 5 claim) and the plan said `90 pts left · 18
  searches · 4 explore cards · 1 keep earning card · claim 5 pts`.
- **The `/earn` Quests.** `WW_evergreen_pcparent_Spotify_punchcard` (1/6
  tasks: `pcchild2` "Search on Bing" and `pcchild7` "Watch on YouTube"
  unlocked, the rest locked) and `WW_pcparent_DiscordNitro3M_punchcard`. The
  "Search on Bing" step did not complete from a homepage visit or a search
  with `form=ML2X8X`. The Keep earning activity cards include the wallpaper
  card `WW_BICNewYearWallpaperDec26_Activation_Banner` (20 points, hash
  `e12c3830…`).
- **Community script check.** Muverix/Get-Microsoft-Rewards claims today's
  `Gamification_DailySet_*` cards through the app list (type 101) and does
  not claim the wallpaper HVA card.

## What 2.65.0 changes

- **Today's Daily set cards stay for the website flow (`dapiClaimable`).**
  The app claim completes the cards but does not mark the Daily Set check-in
  partner, so the streak breaks. The filter skips today's and future
  `Gamification_DailySet_*` cards again and claims only the old quizzes and
  the app bonus offers. The app day is the Pacific Bing day
  (`dailyDayKey`), and `dapiUtcYmd` is gone.
- **The Daily set check no longer waits for the app pass (`maybeDailySet`,
  `completeDapiOffers`).** The `dapiBusy` guard and the `maybeDailySet()`
  call in the `finally` are removed, because the app pass no longer claims
  today's Daily set cards.
- **HVA cards are skipped in the Keep earning list (`flyoutMoreOffers`).**
  Every card with `HVA` in the id is skipped: the wallpaper card and the
  Star bonus. The wallpaper card paid 0 points and added 20 points to
  `pointsLeftToday` and one card to the plan.
- **The Daily Set check-in streak is its own goal (`streakNames`).**
  `dset: 'Daily Set Streak'` gives the Daily Set check-in partner its own
  goal in the Streaks group with the real progress and the 100-point prize.
- **The check-in partner chips show the days done (`streakSummary`).** An
  open check-in partner shows `done ? step : step - 1` days, like the search
  streaks (`edge 0/7` on day 0, not `1/7`).
- **Read to earn flashes its points (`completeDapiOffers`).** After the read
  loop the panel shows `Read to earn +N pts` (3 points a call, up to 3 calls
  a pass).
- **Tests:** 423 checks (11 in `tests/round264.test.js`). Offline only.

## Still unverified / next

- **The app claim during the Pacific day.** The claim at 07:59 UTC did not
  mark the Dec 23 partner. It is not tested whether a claim after the
  Pacific day starts would mark it; the revert is the safe fix.
- **The wallpaper card completion.** The server action marked the wallpaper
  card complete with +0 points. The exact cause (report vs server action) is
  unknown; the script does not claim it.
- **The quest "Search on Bing" step.** It did not complete from a homepage
  visit or a search with `form=ML2X8X`. The quest steps stay with the
  existing quest flow.
- **`finalUrl` in Tampermonkey.** The script reads the redirect URL from
  `finalUrl` or `responseURL`. If a manager does not expose it, the code is
  empty and the channel stays off silently (no harm, no error).
