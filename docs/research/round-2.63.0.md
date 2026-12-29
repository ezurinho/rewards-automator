# Research note — rewards-automator 2.63.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what 2.63.0 changes, and what is still
unverified.

## Live checks on the real account (2026-12-23, 01:35 Central = 23:35 Pacific)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Community scripts use the Bing app channel.** SkyBlue997/MicrosoftRewardsPilot
  and Muverix/Get-Microsoft-Rewards call the Bing app API
  (`https://prod.rewardsplatform.microsoft.com/dapi/me?channel=SAAndroid&options=613`
  and `POST .../dapi/me/activities`) with an OAuth Bearer token from
  `login.live.com`, client id `0000000040170455`, scope
  `service::prod.rewardsplatform.microsoft.com::MBI_SSL`, redirect
  `https://login.live.com/oauth20_desktop.srf`.
- **The token is silent.** `GET https://login.live.com/oauth20_authorize.srf`
  with the account cookies answers 302 to
  `https://login.live.com/oauth20_desktop.srf?code=M.C555_...` with no login
  page and no consent page. `POST https://login.live.com/oauth20_token.srf`
  with `client_id`, `code`, `redirect_uri` and `grant_type=authorization_code`
  answers 200 with `access_token`, `refresh_token`, `expires_in: 86400`.
  `dapi/me` with cookies only answers 401: the Bearer token is required.
- **The app headers.** `user-agent` with `BingSapphire/34.3.441014006`,
  `authorization: Bearer <token>`, `x-rewards-appid: SAAndroid/34.3.441014006`,
  `x-rewards-ismobile: true`, `x-rewards-country: us`, `x-rewards-language: en`,
  `x-rewards-partnerid: startapp`, `x-rewards-flights: rwgobig`.
- **`dapi/me` promotions.** 44 items with `attributes { offerid, title, type,
  max, progress, complete, destination }`: the Keep earning cards
  (`ENstar_..._Monday/Tuesday/Wednesday` 5, `EN_Bing_moreactivities_flight_202606`
  5, `WW_Bing_MonthlyFeaturedTopic_20261222_31/32` 10), the old Daily set quiz
  (`Gamification_DailySet_20261217_Child2` 30), the daily check-in
  (`Gamification_Sapphire_DailyCheckIn`, type `checkin`, max 11760, progress 1,
  day_1 5 ... day_6 15), the read-to-earn task (`ENUS_readarticle3_30points`,
  type `msnreadearn`, max 30, progress 0, 3 points a call, 10 calls a day),
  Explore cards (`exploreonbing`) and today's / future Daily set cards.
  Not in the list: `WW_Rewards_locked_level2_Dec26w4_offer1/2` (15 each),
  `ENstar_..._VerB_Locked_level2` (10) and the HVA wallpaper card.
- **Claims work.** `POST /dapi/me/activities` with
  `{ amount: 1, country: 'us', id: <uuid>, type: 101, channel: 'SAAndroid',
  attributes: { offerid } }` answers `{ code: 0, response: { balance,
  activity: { p }, isDuplicate } }`. Claimed live: the check-in with type 103
  (+5, balance 10,884 -> 10,889), the Wednesday card (+5), the Monday and
  Tuesday cards (+5 each), the flight card (+5), the two MonthlyFeaturedTopic
  cards (+10 each), the old Daily set quiz (+30), and the read task 4 times
  (+3 each, progress 12/30). A second check-in call the same day answered
  `p: 0` with no duplicate flag.
- **The flyout still shows the 3 cards the app list does not have.** After
  the claims the flyout `morePromotions` open list was only The roots of hip
  hop 15, Natural wonders 15 and Complete this puzzle 10.
- **The Bing day rolls over at 08:00 UTC (2 AM Central).** The new day's
  cards and check-in show up in `dapi/me` after that time.

## Bug found by esteban: opening Microsoft Rewards went to about:blank

Report: "al literalmente entrar en la página microsoft rewards" ("when I literally open the Microsoft Rewards page") the tab went
to `about:blank`.

Cause: `isWorkTab()` returns true when `window.name === 'rewards_automator_work'`
or `sessionStorage.ra_work === '1'` or the URL has `?ra=work`. The worker tab
sets `window.name` and `sessionStorage` in `adoptWorkTab()`, and both survive
navigations in the same tab. So a tab that was the hidden worker in the past
(and was not closed, or the user reused it) was adopted again on the next page
load: `adoptWorkTab()` set `state.workTab = true` even with no run open, and
`shutdownWorker()` then called `window.close()` (refused for a normal tab) and
`location.replace('about:blank')` 350 ms later. The same path ran when the
user pressed Pause/Stop in that tab (`stopRun` → `workerHere` → `shutdownWorker`).

Fix:

- `clearWorkMarks()` drops `window.name`, `sessionStorage.ra_work` and
  `sessionStorage.ra_frame_runner`.
- `adoptWorkTab()` reads the shared state first and only adopts the tab when a
  run is really open (`state.running || state.dailyOnly`); otherwise it clears
  the marks and returns as a normal tab.
- `shutdownWorker()` only closes or blanks a hidden worker tab
  (`isWorkTab()` and `document.hidden === true`); it clears the marks first and
  never touches the location of a visible or normal tab. The `about:blank`
  navigation is the only one in the script and is guarded by `document.hidden`.
- Tests: `tests/round263.test.js` covers the stale tab, the visible tab, the
  normal hidden tab, the hidden worker and the guards; the old 2.17.0 tests
  now pass the hidden-worker deps.

## What 2.63.0 changes

- **Silent token (`dapiToken`).** Uses the stored token while it is valid
  (60 s margin), else refreshes it with the refresh token, else opens the
  authorize URL through `GM_xmlhttpRequest`, reads the code from the redirect
  URL (`finalUrl` or `responseURL`), and exchanges it for a token. The token
  lives in `ra_dapi_v1` and is never logged. New `@connect login.live.com`
  and `@connect prod.rewardsplatform.microsoft.com`.
- **`dapiHeaders`, `dapiActivityBody`, `dapiPromos`, `dapiCountry`.**
  Build the app request, read the promotions (clean title, points, progress,
  complete, type, destination) and the account country.
- **`dapiClaimable`.** Open `urlreward` cards with points. Skips Explore
  cards, punch cards, the app install card, `/redeem/` destinations,
  redeem/claim ids, search streak cards, and today's or future
  `Gamification_DailySet_` cards (old Daily set quizzes are Keep earning
  cards and are claimed).
- **`dapiCheckInDue` and `dapiReadLeft`.** The check-in runs once per Bing
  day (`ra_dapi_checkin_v1`); the read task runs 3 calls per pass, up to
  10 calls a day.
- **`completeDapiOffers`.** One pass: token, `dapi/me`, the check-in (type
  103), the open cards (type 101, up to 12, 1.2 s apart, tried list
  `ra_dapi_tried_v1` per Bing day), the read task (3 calls, 1.5 s apart),
  then `dapi/me` again for the balance and the read progress in
  `stats.dapi`. Throttled to 60 s; a missing token turns the channel off for
  30 min and a failed read for 5 min. It runs from `refreshStats` on Bing and
  Rewards hosts, next to the flyout read.
- **Panel.** `goalsForDisplay` adds a `Read to earn` goal in the `Keep
  earning` group with real progress; `pointsLeftToday` adds the read points
  left; Advanced debug adds `app 12/30`.

## Still unverified / next

- **`finalUrl` in Tampermonkey.** The script reads the redirect URL from
  `finalUrl` or `responseURL`. If a manager does not expose it, the code is
  empty and the channel stays off silently (no harm, no error).
- **The 3 cards not in the app list.** The roots of hip hop, Natural wonders
  and Complete this puzzle stay in the goals as pending; the app API does not
  list them.
- **New day cards.** The claim filter skips today's and future Daily set
  cards; after the 08:00 UTC rollover the new Keep earning cards should be
  claimed on the next pass.
