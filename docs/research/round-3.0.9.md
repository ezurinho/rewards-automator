# Round 3.0.9 research: Edge notice, Tampermonkey on Bing, more do-now buttons, update page

Date: 2026-12-25. No browser and no network in tests. This note is the base for
the 3.0.9 change. The round answers Esteban's report: "rewards se sigue sin ver
en la laptop de mi hermano, en el dashboard de Tampermonkey esta activado, pero
al estar en microsoft rewards no aparece".

## 1. Why the panel does not show on rewards.bing.com in Edge

That is expected: Edge blocks every extension on `rewards.bing.com` (a
privileged page, the same as the extension gallery). A probe in real Edge 159
on this PC (headless, extension loaded) shows:

- `chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, func })`
  on `https://rewards.bing.com/dashboard` answers
  `The extensions gallery cannot be scripted.`
- `chrome.scripting.executeScript({ ..., files: ['bridge.js'] })` answers the
  same error.
- The content script `bridge.js` (declared at `document_start` for
  `rewards.bing.com/*`) does not run there either.
- On `https://www.bing.com/` the same calls work: the content script runs, the
  shim and the userscript inject, the panel shows.

So neither Tampermonkey nor our extension can draw anything on
`rewards.bing.com` in Edge. The fix is to run on `bing.com` (the Edge API mode
from 3.0.8) and to tell the user clearly when they open the Rewards page.

## 2. The notice

- **Userscript** (`edgeBlockedNow`, `openBingHome`, `.edgecard`): when
  `EDGE_API && onRewardsHost()` the script shows a small card instead of the
  panel: "Edge blocks this page. Open bing.com to run the tasks." with the line
  "The Rewards Automator extension runs on bing.com. Tampermonkey cannot run on
  rewards.bing.com in Edge." and an **Open bing.com** button (navigates the tab
  to `https://www.bing.com/`). `boot()` and `tick()` return early in that
  state, so nothing runs on the Rewards page.
- **Extension** (`background.js`, `popup.js`): `tabs.onUpdated` and
  `tabs.onActivated` check the tab URL. On `rewards.bing.com` or
  `rewards.microsoft.com` the background sets the icon tooltip to
  `Edge blocks this page. Open bing.com` and shows one silent notification per
  tab and URL: "Edge blocks this page. Open bing.com to run the tasks." The
  popup shows the blocked state: pill `blocked`, the same message, Start and
  Daily tasks disabled, and the **Open bing.com** button takes the current tab
  to `bing.com`. On other pages the tooltip goes back to `Rewards Automator`.

## 3. Tampermonkey on Edge works on bing.com

With Tampermonkey in Edge the script runs on `bing.com` (the Rewards page is
blocked by Edge, not by the script). The Edge API mode from 3.0.8 detects Edge
by the user agent (`/Edg\//`) or `window.__RA_EXT__`, opens the panel on Bing
(`panelOpenNow`), and does the Daily set, More activities, Explore, Visual
Search and the claim from the Bing tab with `rewardsFetch` (GM_xmlhttpRequest
with the account cookies). The header shows a small **Edge mode** pill
(`.edgepill`) with the tooltip "Edge blocks the Rewards page. The tasks run
from Bing with the site API."

Tested in real Edge 159 headless with the userscript injected on
`https://www.bing.com/` (no extension, GM shims like Tampermonkey): the panel
is visible, the live numbers show, `GM_xmlhttpRequest` to
`rewards.bing.com/dashboard` answers 200, and the update note shows the normal
download link (not "the extension updates by itself").

## 4. More do-now buttons on More ways to earn

`earnWays(st)` now also lists:

- **Daily searches**: `N left` (or `done`), points left, progress from the
  desktop and mobile counters, action `search` (**search now** -> `startRun()`).
- **Explore on Bing**: open cards left, points of the open cards, progress,
  action `run` (**run now** -> `runDailyNow()`).
- **More activities**: open cards left, points of the open offers, progress,
  action `run`.
- **Punch cards**: open steps left, progress, action `run`.
- **Keep earning**: open cards left, points of the open cards, progress,
  action `keep` (**claim now** -> `completeDapiOffers(true)` and
  `completeFlyoutMoreOffers(true)`).

In the app window the commands go to the app (`start` for `run` and `search`,
`claim` for `keep`).

## 5. Update page from the panel

The extension background checks GitHub every 6 hours and on every Edge start
and stores the answer in `ra_update_v1` (`chrome.storage.local`). The shim
syncs `chrome.storage.local` into the store the userscript reads, so
`extUpdateInfo()` sees `{ state: 'newer', latest, url, notes }`. `checkUpdate`
uses that answer in extension mode, `paintUpdate` shows the note "the
extension updates by itself" and the link **open update page →**, and
`startUpdateDownload` calls `window.__RA_EXT_OPEN_UPDATE__()` (shim ->
background `ra-open-update` -> `chrome.tabs.create(update.html)`) instead of
downloading the userscript.

## 6. Reliability

`rewardsFetch` retries a GET once after 500 ms when `GM_xmlhttpRequest` fails
on the network (`onerror` / `ontimeout`). A POST is never sent twice.

## 7. What triggers a Rewards suspension (research, 2026-12-25)

Esteban's account was suspended on 2026-12-25 (11,834 points, streak 111
days, 366 points today). The dashboard shows "Your Microsoft Rewards account
has been suspended" with the usual reasons: multiple accounts per household,
bot or macro or automated method, VPN or location changes, and others.

Sources read for this round:

- Microsoft Support, "Limiting your searches in Microsoft Rewards"
  (support.microsoft.com/en-us/accounts-billing/rewards/limiting-your-searches-in-microsoft-rewards):
  "Spread out your searches throughout the day and avoid conducting rapid,
  back-to-back searches." "Refrain from using tricks to gain points quickly
  such as spamming letters or numbers into Bing, clicking through articles
  quickly or using bookmarks to open articles in a rapid manner." "Do not use
  programs, bots, or macros to help with searching." "Repeated violations may
  result in further actions against your account including suspension of your
  account and invalidating all earned points."
- Microsoft Q&A answers (learn.microsoft.com/answers, 2026): automated systems
  flag activity that may violate the program rules; the only appeal is the
  form at https://rewards.bing.com/support; if the form is greyed out the
  suspension is permanent; use a private window, no VPN, only the affected
  account signed in.
- Reddit r/MicrosoftRewards threads: people report suspensions after scripted
  or very fast searches, and after using the Bing app points from a desktop.

What the 3.0.8 automator did that matches those signs:

1. **Rapid back-to-back searches.** Defaults were 8 to 16 seconds between
   searches, and the auto plan did up to 40 searches (200 points) in one
   burst. The "break every 4 searches" code existed but `breakUntil` was
   never set, so no break ever happened.
2. **Bing app channel (dapi).** `completeDapiOffers` asked for an Android app
   token (`client_id 0000000040170455`, `channel=SAAndroid`,
   `x-rewards-appid: SAAndroid/34.3.441014006`) and called
   `prod.rewardsplatform.microsoft.com/dapi/me` and `/dapi/me/activities`
   from the desktop browser. That is the Bing app's private API, not a page
   call.
3. **HTTP searches with no page.** The HTTP runner loads the SERP HTML and
   posts `rewardsapp/ncheader` and `rewardsapp/reportActivity` with no page
   assets, no mouse and no scroll.
4. **No stop on a suspended account.** The script kept trying the Daily set,
   the claim and the searches after the account was suspended.

## 8. Safety design in 3.0.9

- **Suspension detection.** `SUSPEND_RE` matches "account has been suspended",
  "account is/was suspended", "rewards account ... suspended", "suspended for
  violating"; `SUSPEND_JSON_RE` matches `"isSuspended":true`,
  `"isBanned":true`, `"suspended":true` and `"accountStatus":"...suspend..."`.
  The text is checked in `rewardsFetch` (every API answer), `fetchFlightStats`
  (the dashboard HTML), `fetchFlyoutJson` (the flyout), `httpSearchStep` (the
  SERP HTML), `boot` and `tick` (the page text on the Rewards host).
  `markSuspended` stores `ra_suspended_v1` in GM storage (the extension's
  `chrome.storage.local` in Edge), `stopForSuspended` stops the run, the daily
  worker, the frame/HTTP runners and the timers, turns auto off and shows the
  banner. `boot`, `tick`, `startRun`, `runDailyNow`, `autoStartDue`,
  `autoDailyDue` and `startDailyOnly` refuse to run while the flag is set.
- **Banner.** `.suspbanner` at the top of the card (Simple and Advanced):
  "Account suspended — automation stopped", "Microsoft suspended this Rewards
  account. The automator is off and will not retry." and **How to appeal →**
  (`https://rewards.bing.com/support`). The Pause/Resume button is hidden and
  the floating chip gets a red ring.
- **Extension.** `background.js` `checkSuspended` reads
  `https://rewards.bing.com/dashboard` with the account cookies (throttled to
  once per 10 minutes, also on startup, on the 6 hour alarm and when a Rewards
  tab opens), sets `ra_suspended_v1`, the tooltip "Account suspended —
  automation stopped", the `!` badge and one notification. The popup reads the
  flag (`ra-suspend-check`), shows the same banner, the pill `suspended`, and
  hides Start, Stop and Daily tasks. The shim syncs `chrome.storage.local`, so
  the userscript on `bing.com` sees the flag on its next tick and stops.
- **Captcha.** `stopForChallenge` sets `captchaStop`, stops the run and blocks
  `autoRetryPaused`; `startRun` clears `captchaStop` when the user presses
  Start again. `CHALLENGE_RE` checks the SERP HTML for "unusual traffic",
  "verify you are human", "are you a robot", "unusual search activity",
  "please solve the challenge", "prove you are human", `id="b_captcha"` and
  `id="challenge-form"`.
- **Pacing.** `MIN_DELAY = 45000`, defaults `minMs 45000` / `maxMs 150000`,
  `BREAK_MIN_MS = 6 min`, `BREAK_MAX_MS = 18 min`, `breakDelay()` in
  `planAfterCredit` after every `BREAK_EVERY` (4) searches,
  `SAFE_SEARCHES_PER_DAY = 30` with `daySearches` / `daySearchesLeft` /
  `bumpDaySearches` / `capPlanToDay`. `loadState` moves old fast settings
  (8 to 16 seconds) to the safe range.
- **No app channel.** `DAPI_ENABLED = false`; `completeDapiOffers` returns
  before any token request.
- **Appeal.** `docs/APPEAL.md`: the steps, the form, what a greyed-out form
  means, and an honest English text that says a script was used, it is off and
  asks for a human review. The README has a **Risk and safety** section.

## 9. Tests run for 3.0.9

- `node --test tests/*.test.js`: 752 checks, offline (14 in
  `tests/round309.test.js`: the Edge notice helpers and card, the notice in
  the extension background and popup, the Edge mode pill and Tampermonkey on
  Bing, the new earn rows and do-now actions, the extension update page link,
  the GET retry, the docs, the suspended account stop and banner, the captcha
  hard stop, the safer pacing and daily cap, the Bing app channel off, the
  extension suspended state, the appeal guide and the risk docs).
- Real Edge 159 headless: extension panel on bing.com, popup, blocked notice
  on rewards.bing.com (notification + tooltip + popup), userscript on bing.com
  without the extension (Tampermonkey-like).
- Renders: Chrome and Firefox, Simple and Advanced, ok.
- Browser check: Chrome, Brave, Firefox, ok.
- Live suspension check (`live-suspend-check.mjs`, real suspended account):
  on `rewards.bing.com/dashboard` the banner shows (detected on the page) and
  on `bing.com` with an Edge user agent the banner shows too (detected in the
  dashboard HTML), with no run and no tab opened.
- The old live check (428 checks on the normal dashboard) cannot run while the
  account is suspended: the page shows the suspension message instead of the
  points and the Daily set.
