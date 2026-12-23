# Research note — rewards-automator 2.64.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what 2.64.0 changes, and what is still
unverified.

## Live checks on the real account (2026-12-23, 02:00-08:00 Central)

All checks ran in a headless Chrome with the account cookies and the app
token, without touching the open browser. No tab or window was opened on the
desktop.

- **The app list claims today's Daily set cards.** `POST /dapi/me/activities`
  with type 101 on `Gamification_DailySet_20261223_Child1/2/3` paid +10 each
  (balance 11,011 -> 11,041). The app day is the UTC date: at 07:59 UTC the
  Dec 23 cards were open and claimable, while the Pacific Bing day was still
  Dec 22. A future card (`Gamification_DailySet_20261224_Child1`) answered
  `p: 0`.
- **The app list claims the one-time app bonus offers.** The four
  `Sapphire_AppNewBonus_*` offers have type `sapphire` and pay 100 points in
  total: `addWidget` +50, `dailyset` +20, `notification` +20, `trending` +10
  (all credited, balance 11,051 -> 11,141). They are one-time, so they show
  complete after the claim.
- **Explore cards are not claimed by the app list.** Type 101 on
  `ENUS_bankaccounts_exploreonbing_activation_Evergreen` and the other
  Explore cards answered `p: 0`; they keep their own flow (2.61.0).
- **The 3 level-locked Keep earning cards are claimed by the flyout report.**
  `POST https://www.bing.com/msrewards/api/v1/reportactivity` with
  `{ ActivityType: 'bingredirect', ActivitySubType: '', OfferId, Channel:
  'BingFlyout', PartnerId: 'BingRewards', UserId: <flyout userId>, AuthKey:
  <flyout hash>, ActivityCount: 1 }` paid `WW_Rewards_locked_level2_Dec26w4_offer1`
  +15 (balance 10,981 -> 10,996), `offer2` +15 (-> 11,011) and
  `ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2` +10. The
  Explore card sent to the same endpoint paid 0 (`ActivityComplete: false`).
  The hash is in `flyoutResult.morePromotions` (not in
  `userInfo.promotions`), and the flyout JSON carries `channel`, `partnerId`
  and `userId` at the top level.
- **Community script check.** Muverix/Get-Microsoft-Rewards claims today's
  `Gamification_DailySet_*` cards through the app list (type 101) and falls
  back to type 101 for any task id; the read and check-in calls are the same
  as ours.

## What 2.64.0 changes

- **Today's Daily set cards from the app channel (`dapiUtcYmd`,
  `dapiClaimable`).** The app day is the UTC date (`YYYYMMDD`). The claim
  filter now takes today's `Gamification_DailySet_<UTC day>_*` cards and the
  older quizzes, and skips the next day's cards. The Daily set can be claimed
  with no worker tab and no quiz page. The flash line says
  `Daily set done: <title> +N pts`.
- **The app bonus offers (`type: sapphire`).** The one-time
  `Sapphire_AppNewBonus_*` offers are claimed with type 101 too. The flash
  line says `App bonus done: <title> +N pts`.
- **The flyout report for the Keep earning cards the app list does not have
  (`flyoutMoreOffers`, `flyoutReportCtx`, `flyoutCardReport`,
  `completeFlyoutMoreOffers`).** `flyoutMoreOffers` keeps the `hash` from
  `flyoutResult.morePromotions`; `flyoutStatsFrom` passes that list;
  `fetchFlyoutStats` stores the report context (`channel`, `partnerId`,
  `userId`); `completeFlyoutMoreOffers` posts the report for each open card
  with a hash (up to 8, 1.2 s apart, tried list `ra_flyout_tried_v1` per Bing
  day, skips the cards the app list already tried, 60 s throttle, 5 min off
  on a failed report). A claimed card turns done in the goals right away and
  the flash line says `Keep earning done: <title> +N pts`.
- **Credited cards stay done (`flyoutDoneToday`, `markFlyoutDone`).** The
  flyout can take a moment to show a card done. The ids credited today
  (`ra_flyout_done_v1`) are kept done when the flyout refreshes, so the goals
  and `pointsLeftToday` are right at once. Both the app pass and the flyout
  pass mark their cards.
- **The app pass refreshes the flyout and hands over to the flyout pass.**
  After a claim `completeDapiOffers` calls `fetchFlyoutStats(true)` (no
  worker tab) and then `completeFlyoutMoreOffers(false)`. The card cap went
  from 12 to 16.
- **The Daily set check waits for the app pass, then looks again.**
  `maybeDailySet` returns while `dapiBusy` is true (no worker tab for a set
  the app is claiming), and `completeDapiOffers` calls `maybeDailySet()` in
  its `finally` so the worker still opens when the app pass did nothing.
- **Tests:** 422 checks (10 new in `tests/round264.test.js`). Offline only.

## Still unverified / next

- **The UTC day vs the Bing day.** The claim endpoint takes today's UTC
  cards; the script claims them as soon as the UTC date matches (00:00 UTC =
  16:00 Pacific, before the Bing day rollover). The live check at 07:59 UTC
  showed the Dec 23 cards open while the Pacific day was still Dec 22, so
  the early claim is accepted. If the streak ever needs the Pacific day, the
  claim day can be moved to the Bing day.
- **The flyout report on the regular Keep earning cards.** Only the 3
  level-locked cards were tested live; the app pass claims the list cards
  first, so the flyout pass normally only sees the locked ones.
- **`finalUrl` in Tampermonkey.** The script reads the redirect URL from
  `finalUrl` or `responseURL`. If a manager does not expose it, the code is
  empty and the channel stays off silently (no harm, no error).
