# Research note — rewards-automator 2.54.0

Date: 2026-12-22. Goal: fix the bugs from the read-only review HOME-120
(verdict 5/10) with tests for each case. This note lists the review, what
2.54.0 changes, and what is still unverified.

## The review (HOME-120)

The review read the 2.53.0 userscript and found these bugs:

1. **No-credit stop never fires in the real case.** `mergeStats` moved
   `stats.at` only when a value changed, so with the same numbers `stats.at`
   stayed before the run start and `stagnant` stayed 0. The check also
   compared `stats.at` with the run start, not with the pending search, so a
   stale read could count as "no move".
2. **Claims marked ok with only a click.** `maybeClaim` set `ok` when
   `clicked > 0`, and `claimBalanceCheck` returned `verified: true` for any
   balance rise.
3. **Catalog never refreshed.** `fetchCatalog` returned once
   `catalog.length > 0`; there was no TTL on `catalogAt`.
4. **Daily set reset at local midnight.** `dailySetToday` used `todayKey()`
   (local) while the rollover used `dailyDayKey()` (Pacific). The rollover
   also did not clear the day stats (More activities, punch cards, Explore,
   Visual Search, streaks, goals, activities, claimable).
5. **Punch cards and quests false positives.** `punchCardsFromOffers` gave
   every child to every parent when the ids did not contain the parent id.
   `questsFromHtml` took any token with `pcparent`, including JSON keys like
   `pcparentId`.
6. **Goal text.** `goalStatusOf` read "not completed" as done and did not
   know "claimed". `parseGoalsFromText` blocked the Mobile search goal.
   `dailySetCardsFromLinks` read "3 answers" as 3 points.
7. **One worker.** `resumeAuto` fell through to `startRun()` when
   `autoStartDue` returned false because another tab had a fresh ping.
8. **Stuck Explore/Visual.** A dead worker left `ex.current` or `v.stage`
   behind and blocked the task all day. Explore/Visual could also mark done
   without proof (no cards painted, no fresh stats).
9. **Last run and tried lists.** `lastRunInfo` mixed the day max with the
   last run. `tried` lists marked failed tasks as tried.
10. **Smaller bugs.** Empty API arrays blocked the RSC fallback. The claim
    card number could come from an ancestor. The claim server action only
    posted to `/dashboard`. `readRewardsFromPage` overwrote `today` with
    null. `priceDropNote` never expired. The update raw fallback read `main`
    without checking the release tag. The changelog link could skip the
    checksum without `GM_xmlhttpRequest`. `WORK_NAME` was never assigned to
    `window.name`.

## What 2.54.0 changes

- **No-credit stop.** `mergeStats` sets `fresh = true` for every non-null
  key and moves `stats.at` when `changed || fresh || !stats.at`. It calls
  `checkCreditFresh()` at the end. `creditPending` counts a search only when
  `stats.at > p.at` (the pending search start); otherwise it stores
  `state.creditCheck = { at, base }` and asks for a fresh stats read.
  `checkCreditFresh` evaluates the check when a read newer than `at`
  arrives. Three credited searches in a row with no move stop the run.
- **Claims.** `claimBalanceCheck` returns `verified: true` only when
  `delta === expected`, or `delta >= expected` and the claimable counter
  dropped. `maybeClaim` sets `ok = grew || zero` and `sent = clicked > 0 &&
  !ok`. The panel shows `claim sent` (info) or `claim not confirmed` (warn)
  until the numbers confirm it. `claimCardInfo` checks `box.contains(label)`
  and the caption label count before reading a number, so a list or page
  header number is never used. `discoverClaimActionId` tries `/dashboard`
  and `/earn`, caches the route, and `postClaimServerAction` posts to that
  route with `nextRouterStateTree(route)`.
- **Catalog and price drop.** `CATALOG_TTL_MS = 6 h`. `fetchCatalog` skips
  only when the catalog is younger than the TTL (5 minute throttle stays).
  `fetchFlightStats` and `refreshStats` refresh a catalog older than the
  TTL. `priceDropNoteAt` makes the note expire after 7 days.
- **Bing day.** `dailySetToday` compares and stores `dailyDayKey()`.
  `rolloverDailySet` stores the Bing day and clears the day stats.
  `autoStartPlan`, `autoFallbackPlan`, `autoStartDue` and `startRun` use
  `dailyDayKey()` for `autoRunsDay`, `goalSearchDay`, `fallbackDay` and
  `autoDailyStarted`.
- **Punch cards and quests.** `punchStem` strips `pcparent`/`pcchild` and
  punctuation. `punchCardsFromOffers` links children by declared
  `childOfferIds`, `parentOfferId` or the shared stem; no all-children
  fallback. `parseOffersRsc` reads `parentOfferId` and `childOfferIds`.
  `questsFromHtml` accepts `X_pcparent_...` ids only and rejects ids that
  end in `Id`, `Type`, `Title`, `Name`, `Key`, `Url` or `Href`.
- **Goals and cards.** `goalStatusOf` checks negative phrases first and
  knows `claimed`. `parseGoalsFromText` stopRe no longer blocks
  `Mobile search`. `dailySetCardsFromLinks` reads points only from a points
  label or a bare badge number.
- **One worker and stuck tasks.** `otherWorkerFresh` reads the shared ping
  (30 s). `resumeAuto` sets `autoDaily = true` and returns after `render()`
  when another tab is working. `maybeExploreCards` drops `ex.current` older
  than 5 minutes; `maybeVisualSearch` drops `v.stage` older than 5 minutes.
  `tickExplore` marks done only when the cards were painted and are gone, or
  the points went up. `tickVisual` marks done only with fresh stats and the
  goal gone, or the points went up.
- **Last run and tried.** `recordRun` saves `last: { done, earned, ms, at }`
  and `lastRunInfo` reads it. `completeBonusOffersRsc` and
  `completePunchCardsRsc` mark tried only when `ok`; a punch parent is
  marked only when a step credited or every child is already done. An empty
  API list falls back to the RSC offers (`fetchStatsApi` does not store
  empty arrays).
- **Update.** The raw fallback checks the release tag with
  `rawTagUrl(latest, 'SHA256SUMS.txt')` before showing an update. The
  changelog link always calls `startUpdateDownload()` (no direct navigate).
- **UX.** `searchPointsLeft` and `heroProgress` use desktop, mobile or both.
  The paused status shows points left. The chip badge shows real points.
  The main button says `Turn auto on` when auto is off. The done status
  uses the ok tone. `readRewardsFromPage` keeps the parsed today value.
  `adoptWorkTab` sets `window.name = WORK_NAME`.

## Tests

- `tests/round254.test.js`: 22 checks that run the real functions from the
  userscript (no browser, no network): mergeStats freshness, claim balance
  check, catalog TTL, dailySetToday, rollover stats, auto caps Bing day,
  punch card stems, questsFromHtml, goalStatusOf, Mobile search goal,
  dailySetCardsFromLinks, otherWorkerFresh, stale Explore/Visual state,
  failed bonus card, empty API fallback, claimCardInfo ancestor, claim
  server action route, readRewardsFromPage today, priceDropNote expiry,
  update fallback and link, mobile counters and paused status.
- Total: 323 checks.

## Still unverified

- No live signed-in run in this round. The Brave profile is locked while
  Brave is running, so the live check was not done.
- The real 2026-11 DOM for the claim card (how many caption labels a card
  has) and the real `/earn` server action route come from the review and
  the 2.51.0 payload capture, not from a signed-in run.
- The exact RSC fields `parentOfferId` and `childOfferIds` are read when
  present; the stem match is the fallback.
