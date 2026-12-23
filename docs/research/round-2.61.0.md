# Research note — rewards-automator 2.61.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what 2.61.0 changes, and what is still
unverified.

## The Explore on Bing activation (found in the flyout JS)

- The flyout page (`https://www.bing.com/rewards/panelflyout?...`) loads
  `main.925d4a77.chunk.js` from
  `https://msrewardspme.azureedge.net/rewardsuxassets/flyoutassets/js/`.
  `PromotionLink.ClickEvent` calls `reportActivity(p)` and then opens the
  link. `reportActivity` builds:
  `{ ActivityType: e.activityType, ActivitySubType: "", OfferId: e.offerId,
  Channel: viewModel.channel, PartnerId: viewModel.partnerId,
  UserId: viewModel.userId, AuthKey: e.hash, ActivityCount: 1 }`
  and posts it to `/msrewards/api/v1/reportactivity` as JSON (or
  `/dashboard/flyout/reportactivity` FormData when `useDashboardApis` is
  true).
- The flyout JSON
  `GET https://www.bing.com/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards`
  (and the same path on `rewards.bing.com`) has a top-level
  `flyoutResult.exploreOnBingPromotions` array. Each item has `name`
  (for example `ENUS_beautyproducts_exploreonbing_activation_Evergreen`),
  `isRewardable: true`, `activityType: "bingredirect"`, a fresh `hash`
  (64 hex chars, new on every fetch) and `attributes` with `complete`,
  `is_unlocked`, `isInProgress`, `progress`, `max`, `title` (with a
  zero-width space), `description` and `destination`
  (`https://www.bing.com/?form=ML2PCR&...&rwAutoFlyout=exb`).
- The activation call works with the hash from the flyout JSON and the
  channel / partner id / user id from the same JSON:
  `POST https://www.bing.com/msrewards/api/v1/reportactivity` with
  `{ ActivityType: "bingredirect", ActivitySubType: "", OfferId: <name>,
  Channel: "BingFlyout", PartnerId: "BingRewards", UserId: <userId>,
  AuthKey: <hash>, ActivityCount: 1 }` answers 200
  `{"OfferComplete":false,"EarnedCredits":0,"ActivityComplete":false,
  "Balance":{"Available":10829.0,...},"ErrorDetail":{"ErrorCode":0,
  "Message":"I_SUCCESS","Retryable":false}}` and the card turns
  `isInProgress: "True"`.
- The call also works with `Origin: https://rewards.bing.com` (the script
  runs on the Rewards dashboard), so `GM_xmlhttpRequest` from
  `rewards.bing.com` is fine.
- The card completes after the card page and a search in the same page:
  open the card href (the Bing homepage with `rwAutoFlyout=exb`), wait a few
  seconds so the homepage sends its own `reportActivity` call (measured at
  about 1 s after load), then search the mapped topic
  (`https://www.bing.com/search?q=best+beauty+products&form=QBLH`). The
  search page's own `reportActivity` with `rdr=1&rdrig=<ig>&cg=...` credits
  the card.
- The search page sends two `reportActivity` calls: the first (`V=web`) at
  about 1.4 s after load, the second (`rdr=1&rdrig=<ig>`) at about 2.4 s.
  The results are already in the DOM at about 0.7 s, so the worker must
  stay on the search page at least 3.5 s before it goes back to the
  dashboard, or the `rdr=1` call never fires.

## Live checks on the real account (2026-12-23)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state.** Gold Member, 10,829 points, today 220+, desktop
  170/200, streak 109 days, stamps 8/12, streak bonus 5/10 (150 pts),
  goals 6/44. The 8 Explore cards: 2 done (beauty, cell phone plans),
  2 open (cruises, internet providers), 4 locked (bank accounts, concert
  tickets, lyrics, rental cars).
- **Beauty card (10/10, +10 points).** Activated with the flyout page
  viewModel hash, then the homepage (6 s) and the search
  `best beauty products` in the same page. The card went
  `complete: "True"`, `progress: "10"`, balance 10,819 → 10,829.
- **Cell phone plans card (10/10, +15 points).** Activated with the
  `getuserinfo` JSON hash and channel / partner id, then the homepage
  (4.5 s) and the search `cell phone plans` in the same page. The card went
  `complete: "True"`, `progress: "10"`, balance 10,829 → 10,844.
- **Cruises card.** Activated with the `rewards.bing.com` flyout JSON hash
  and `Origin: https://rewards.bing.com`; the card turned
  `isInProgress: "True"`.
- **The old server action answers `1:false`.** The Next.js server action
  the script used for Explore cards never started the card.
- **The `/dashboard` page has no Explore cards.** `rewards.bing.com/?ra=work`
  redirects to `/dashboard?ra=work`, which has no `rwAutoFlyout=exb` links
  (`exploreLinks: 0`). The Explore cards are on `/earn`. The old worker went
  to `/dashboard`, found no cards and closed itself after 8 s.
- **The script's own Explore flow (live, single tab).** With the 2.61.0 code
  on `/earn?ra=work`: the cruises card (`Set sail`, in progress) was reported
  through the flyout endpoint, the homepage opened, the search
  `cruise deals and locations` ran, the worker came back to `/earn` and
  marked the card done; the flyout said `cruises: done`, balance 10,849 →
  10,864. Then the internet providers card (`Check options`) was reported,
  the search `internet plans near me` ran, and the flyout said
  `internetproviders: done`, balance 10,864 → 10,879, desktop 185 → 200.

## What 2.61.0 changes

- **Simple mode is simple now.** esteban said Simple had too much info.
  Simple now shows only the basics: the ring with today's points
  (`Points today`, `10 of 200 pts`), the Start/Stop button, one short status
  line (`Searching…`, `Not searching`, `Paused`, `Working…`,
  `Done for today`, `Searches are not counting now.`) and the goal (name,
  `5,654 pts to go`, progress bar). The Today box (plan line, daily set
  chips, goal list), the reset countdown, the update note, the percent chip,
  the AUTO pill, the claim chip, the goal sub line and the goal form are
  Advanced only. The goal box is plain text in Simple (no border, no
  background). `simpleStatusText` gives the short status; `render` uses it
  in Simple and skips the extra warning line there. Advanced keeps the full
  `statusText` and everything else.
- **`flyoutExploreReport`.** Reads `flyoutResult.exploreOnBingPromotions`
  from the flyout JSON: channel, partner id, user id and the cards with
  `offerId`, clean `title`, `description`, `activityType`, `hash`,
  `isRewardable`, `unlocked`, `complete`, `inProgress`, `points` and
  `destination`. `flyoutStatsFrom` stores it as `exploreReport`.
- **`reportFlyoutActivity`.** Posts the flyout report body to
  `https://www.bing.com/msrewards/api/v1/reportactivity` through
  `GM_xmlhttpRequest` (not blocked by CORS from `rewards.bing.com`), with a
  `fetch` fallback. A report is good when `ErrorDetail.ErrorCode` is 0.
- **`exploreReportFor`.** Matches a page Explore card to its flyout report
  entry by title, else the first open card with a hash. Done and locked
  cards are skipped.
- **`tickExplore`.** Uses the flyout report first: it starts the card in the
  `activate` stage, sends the report, then opens the card, waits 4 s on the
  homepage (the homepage report needs about 1 s), searches the mapped term,
  stays on the search page at least 3.5 s after the results show up (the
  search page sends its `rdr=1` report about 2.4 s after load) and verifies.
  The old RSC server action stays as fallback when there is no flyout report.
- **`exploreTodo` and `goalsForDisplay`.** Also read `exploreReport.cards`
  when `exploreCards` is missing, so the lock state and the done state work
  from either flyout list.
- **The Daily set check keeps the Explore worker open.** `maybeDailySet`
  closed any daily-only worker when the Daily set was finished, so the
  Explore worker was closed right after it opened. It now keeps the worker
  open while an Explore card or a Visual Search step runs.
- **A daily-only worker never turns into a search run.** The
  BroadcastChannel `ping` handler set `running = true` on any work tab, so
  a queued ping could turn the Explore worker into a normal search run. It
  now skips a daily-only worker.
- **The Explore worker goes to `/earn`.** The live `/dashboard` page has no
  Explore cards (`exploreLinks: 0`; the cards are on `/earn`), so the worker
  landed on `/dashboard?ra=work` with nothing to do and closed itself after
  8 s. `maybeExploreCards` now opens the worker at `/earn?ra=work`,
  `tickExplore` goes to `/earn?ra=work` when it lands on `/dashboard` with
  no cards, and it waits for the live flyout numbers before it picks a card
  (so a done or locked card is never picked from the page alone).

## Still unverified / next

- **Keep earning card credit.** Opening the card URL makes the two report
  rounds but the card stays open; the server action answers `1:false`.
  Maybe the card needs the Rewards dashboard open in the same session, or a
  different activity type.
- **Quest visit tasks.** The quest task href (Bing travel, Microsoft Edge
  page) did not credit in headless. The Edge task needs Edge anyway.
- **Star bonus page.** `https://rewards.bing.com/starbonusdistribution` was
  not checked; it may carry the full STAR breakdown.
- **Explore card search topics.** The live card descriptions name the topic
  (`Search on Bing for your next beauty, haircare, or fragrance product`).
  The current rules map the 8 live cards to real searches; a new card topic
  may need a new rule.
