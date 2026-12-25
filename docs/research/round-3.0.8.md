# Round 3.0.8 research: Edge extension, Edge API mode, more ways to earn, do-now buttons

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 3.0.8 change. The round keeps 3.0.7 working and makes Edge on the
brother's laptop work without the exe: a Manifest V3 Edge extension, an Edge
API mode in the userscript, the Tampermonkey steps for Edge, the More ways to
earn card with do-now buttons, and the desktop app as an optional backup.

## 1. Why Tampermonkey failed in Edge

Three separate causes, all confirmed by research and by a real Edge 159 test on
this PC (headless):

1. **Edge blocks extensions on `rewards.bing.com`.** Edge hardcodes a list of
   privileged pages where no extension can inject content scripts (the same as
   the extension gallery). The uBlock Origin "Privileged Pages" wiki lists the
   Edge-specific restricted domains: `rewards.bing.com`, `copilot.microsoft.com`,
   `*.cloud.microsoft`, `edgeservices.bing.com`, `explore.microsoft.com`,
   `www.microsoft365.com`. MicrosoftEdge-Extensions issue #334 says Edge 135+
   blocks injection on protected domains with no override; issue #644 says Edge
   150+ adds `*.cloud.microsoft`. A probe in real Edge 159 on this PC: a content
   script ran on `https://www.bing.com/` (probe `1`) and did not run on
   `https://rewards.bing.com/dashboard` or `https://rewards.microsoft.com`
   (which redirects to `rewards.bing.com/dashboard`): probe `null`. ScriptCat
   has the same note: new Edge has a script injection problem on
   `rewards.bing.com`.
2. **Edge 138+ and Tampermonkey 5.3+ need the "Allow user scripts" switch.**
   Chrome and Edge 138+ moved user scripts behind a per-extension toggle on the
   extension details page (`edge://extensions` -> **Details** on Tampermonkey ->
   **Allow user scripts**), and new installs have it off. Edge 143 and older
   had no toggle; the workaround was
   `chrome.developerPrivate.updateExtensionConfiguration({extensionId, userScriptsAccess: true})`
   in the `edge://extensions` console, or **Developer mode**, or Violentmonkey.
   Tampermonkey FAQ Q209 and the Edge 143 discussion (#2660) cover this.
3. **Managed profiles and "Extensions are not allowed on this site".** School
   and work profiles can block extensions by policy (`ExtensionInstallBlocklist`)
   and Edge shows "Extensions are not allowed on this site" (Tampermonkey issue
   #2857). Nothing in the script can override a policy.

So the fix is not a script change alone: Edge needs its own extension, and the
script must work from the Bing tab because the Rewards page is off limits.

## 2. The Edge extension (`extension/`)

Manifest V3, name **Rewards Automator**, version 3.0.8. Files:

- `manifest.json`: permissions `storage`, `unlimitedStorage`, `tabs`,
  `scripting`, `alarms`, `notifications`, `declarativeNetRequest`; host
  permissions for `www.bing.com`, `*.bing.com`, `rewards.bing.com`,
  `rewards.microsoft.com`, `login.live.com`,
  `prod.rewardsplatform.microsoft.com`, `api.bing.com`, `api.github.com`,
  `github.com`, `raw.githubusercontent.com`, `objects.githubusercontent.com`
  and `release-assets.githubusercontent.com`. Content script `bridge.js` at
  `document_start` on the four Bing and Rewards matches. Action popup
  `popup.html`, icons 16/32/48/128.
- `bridge.js`: loads `chrome.storage.local` into `globalThis.__RA_STORE__`,
  sends `{t: 'ra-inject', href}` and answers the popup: `ra-status` (the hook
  status), `ra-cmd` (Start, Stop, Daily tasks), `ra-menu-list` and
  `ra-menu-run` (the Tampermonkey menu commands).
- `shim.js`: sets `globalThis.__RA_EXT__ = '3.0.8'` and gives the userscript
  the GM functions in the isolated world: `GM_getValue` (sync from the store),
  `GM_setValue` / `GM_deleteValue` (to `chrome.storage.local`, kept in sync
  with `chrome.storage.onChanged`), `GM_xmlhttpRequest` (through the
  background), `GM_openInTab` (hidden tab through the background),
  `GM_notification` and `GM_registerMenuCommand`.
- `background.js`: `ra-inject` runs
  `chrome.scripting.executeScript({target: {tabId, frameIds: [0]}, files: ['shim.js', 'rewards-automator.user.js']})`
  once per tab and URL; `ra-http` runs `fetch` with `credentials: 'include'`
  and `redirect: 'follow'`, with a timeout and an arraybuffer mode; a custom
  user agent (the mobile pass) goes through a session rule
  (`declarativeNetRequest.updateSessionRules`, id 9001, `modifyHeaders`
  `user-agent`, `tabIds: [-1]`, removed after the call, one request at a
  time); `ra-tab-open` / `ra-tab-close` keep the hidden work tabs;
  `ra-notify` shows a silent notification; `ra-update-check` reads the latest
  GitHub release, compares the tag with the manifest version, finds the
  `rewards-automator-extension-*.zip` asset, stores `ra_update_v1` and sets a
  `1` badge when a newer version is out. On install it creates the 6 hour
  alarm and opens `https://www.bing.com/`; on startup it checks again.
- `popup.html` / `popup.css` / `popup.js`: dark brass theme with the same
  tokens as the panel; pill state, **Points today**, **Left today**, Daily
  set, **To claim**, status line, **Start**, **Stop**, **Daily tasks**, the
  menu commands, version and update text, **Check for updates**, **Open
  bing.com**. It finds the active Bing tab (or any Bing tab), asks for the
  status and reloads the tab when the script is not there yet.
- `update.html` / `update.js`: reads `ra_update_v1`; when a newer version is
  out it shows the notes and the zip link, a **Choose extension folder**
  button (`showDirectoryPicker({id: 'ra-ext', mode: 'readwrite'})`, handle
  kept in IndexedDB) and **Update now**: downloads the zip, checks its sha256
  against `SHA256SUMS.txt` (release URL, raw tag fallback), unzips it
  (`DecompressionStream('deflate-raw')`), checks the `@version` inside the
  zip's userscript equals the latest version, writes the files into the
  folder and calls `chrome.runtime.reload()`.
- `tools/build-extension.mjs`: copies the root userscript into `extension/`,
  writes the manifest version, makes the icons (PNG encoder, brass trophy on
  a dark rounded square), zips `extension/` into
  `dist/rewards-automator-extension-<version>.zip` and writes
  `SHA256SUMS.txt` (userscript + zip) and the `_rel/` copies.
  `tools/release.mjs` now requires the zip, checks the 2-line sums and the
  `_rel` copy, and uploads the zip next to the userscript and the sums.

Install on the brother's laptop: download
`rewards-automator-extension-3.0.8.zip` from the latest release, unzip it to
a folder, open `edge://extensions`, turn on **Developer mode**, click **Load
unpacked**, pick the folder, pin the extension, open `https://www.bing.com/`
and sign in. Edge Add-ons publishing is free through Partner Center; the
extension is not published there yet, so **Load unpacked** is the way.

## 3. Edge API mode in the userscript

The script detects Edge with `EDGE_API` (`window.__RA_EXT__` from the
extension, or `/Edg\//` in the user agent). On Edge the script runs on Bing
only, so:

- `rewardsApiMode()` is true on the Rewards host or on Bing in Edge mode.
- `rewardsFetch(win, url, opts)` uses the page `fetch` on the Rewards host and
  `GM_xmlhttpRequest` (with the account cookies) everywhere else; relative
  URLs follow `rewardsBase()`.
- The RSC passes (`completeDailySetRsc`, `completeBonusOffersRsc`,
  `completePunchCardsRsc`, `completeAppQuest`, `fetchDailySetRsc`,
  `reportDailyCardAction`, `discoverReportAction`, `discoverClaimActionId`,
  `postClaimServerAction`) accept the API mode and use `rewardsFetch`.
- `maybeDailySet` runs the API passes first; in Edge mode on Bing it then runs
  `maybeExploreQuiet` and `maybeClaimEdge` and returns, so no rewards work tab
  is ever opened. `startDailyOnly` runs the API passes right away and returns
  true. `openWorkTab` refuses `rewards.bing.com` / `rewards.microsoft.com`
  targets in Edge mode. `maybeClaimWorker` and `tickDailySet` stop on Bing in
  Edge mode. `tickExplore` goes from `search` to `page` (the flyout numbers
  check the card) and `tickVisual` verifies with `fetchFlyoutStats(true)`
  instead of navigating to the rewards page. `maybeExploreCards` and
  `maybeVisualSearch` accept the API mode.
- `maybeClaimEdge(now)` posts the claim server action (`postClaimServerAction`),
  records the claim, reads the balance again and marks it verified when the
  balance moved; 10 minute cooldown, skipped when nothing is claimable.
- `installExtHook()` sets `window.__RA_EXT_HOOK__` (`status()`, `start()`,
  `stop()`, `daily()`) when `window.__RA_EXT__` is there, so the popup can
  read the live numbers and press the buttons. `paintUpdate` says "the
  extension updates by itself" instead of a download link.

Live note: the 2026-11 site removed the `reportClaimAllPoints` action
(`pointClaim` is null in the flyout; only `reportActivity` and
`submitEmailConsent` remain in the chunks), so the claim is best effort: the
server action channel answers (a wrong body gets an RSC 500), and the claim
is recorded and checked against the balance.

## 4. Tested in real Edge 159 (headless, this PC)

Edge 159 (`C:/Program Files (x86)/Microsoft/EdgeCore/159.0.4402.78/msedge.exe`)
with the extension loaded (`--load-extension`, `--disable-extensions-except`)
and the account cookies:

- Extension id `gfmihicdbfcbcpjedjgpgihnaahoidfa`; the panel card shows on
  `https://www.bing.com/` (400x823 at 1024,16) with the real numbers: 200 of
  200 pts, 366 pts earned today, streak 111 days, 11,834 points, Daily set
  3/3, "nothing to claim".
- Hook status: injected true, today 366, points 11834, left 0, dset 3/3,
  claimable 0, signedIn true; 10 menu commands.
- Popup: pill idle, today 366, left "0 pts", dset 3/3, claim "0 pts", status
  "nothing to claim", update "v3.0.8 · up to date"; Start shows, Stop hidden.
  Start -> running true, "Next search in 8s · 3/5 done."; Stop -> running
  false. Daily tasks is a no-op when the day is done.
- Update check: state latest, latest 3.0.7 (the current release before this
  one). The update page says "You are up to date. This is v3.0.8."
- `GM_xmlhttpRequest` from the isolated world: `rewards.bing.com/dashboard`
  200 (379,994 bytes, daily true, user true), `/earn` 200 (517,084 bytes).
  The mobile user agent through the DNR session rule flips `IsMobileClient`
  to true (desktop fetch 120,097 bytes, mobile fetch 320,008 bytes,
  `mobileMark` true, rules left 0).
- Only console line: `[rewards-automator] v3.0.8 running on https://www.bing.com/`.
- Content script probe: runs on `www.bing.com`, does not run on
  `rewards.bing.com` or `rewards.microsoft.com`.

Not tested end to end: the extension self-update folder picker (needs a newer
release and a native picker; the zip parser and sha256 path are unit tested),
and Tampermonkey itself in Edge (the store install cannot run headless; the
Edge mode was tested through the extension, which gives the same isolated
world GM_* environment on Bing, and the user agent path is unit tested).

## 5. More ways to earn points

The live flyout of the account (Dec 24, 2026) lists these earn sources:

- **Searches** (desktop and mobile, 200 pts a day) and the **Daily set**
  (3 cards): done by the run.
- **Explore on Bing** cards (10 pts each), **More activities**, **punch cards**
  and **quests**: done by the run.
- **Bing app check-in** (DAPI type 103), **Keep earning** cards and **Read to
  earn** (3 pts a call, up to 30 pts a day): done by `completeDapiOffers`.
- **Streak partners** (`daily_checkin`): Bing search (3/7), Daily set (1/7),
  Bing app (3/7), Edge (off on this account). The first three move by
  themselves with the run.
- **Stamp bonus** (`daily_checkin` `activityProgress` 8/12, `point_max`
  1,000) and **Streak bonus** (`streakbonus` 7/10, 150 pts): they move with
  the daily searches.
- **Level-up tasks** (`hva_*` in `level_info`): Daily set 7 days, Bing search
  7 days, Bing app check-in 7 days, Bing default search 14 days (a user
  setting, not automated), Xbox Game Pass and Xbox Mastercard (not
  automated).
- **Monthly bonuses**: level bonus 700 (done), default search bonus 350 (needs
  Bing as the default search engine), Star bonus 50/3,500 (done).
- **Streak protection**: the script already turns it on by itself when the
  account can (`maybeEnableStreakProtection`).

So the script already does every earn source that can be done without
changing the user's settings. 3.0.8 makes the card complete and actionable:

- `earnWays(st)` adds the **Stamp bonus** and **Streak bonus** rows (from
  `stats.stamps` and `stats.streakBonus`), and every row now carries `pct`
  (0-100 for the rows with progress) and `act` (the do-now action).
- The card paints a thin progress bar under each row that has progress, and a
  small **do-now** button on the rows the script can do right away:
  - **Claim points** -> `claim now`
  - **Bing app check-in** -> `check in`
  - **Read to earn** -> `read now`
  - the streak, stamp and streak bonus rows -> `run now`
- In the browser the button runs the task right there: `maybeClaim()`,
  `completeDapiOffers(true)` or `runDailyNow()`.
- In the app window (viewer) the button sends `ra_app_cmd_v1` to the app
  (`claim`, `checkin`, `read`, `start`). When a hidden run is going, the app
  pushes the command into the hidden page with
  `window.__raStoreSet('ra_run_cmd_v1', {cmd, at})`; the hidden run's `tick()`
  reads it with `runAppCommand()` and runs the task. A claim command waits
  until the page is a Rewards page, so it is never used up on a Bing search
  page. When no run is going, the app starts a normal run.

## 6. Panel UI

- The More ways to earn card now shows the progress of every streak, the
  stamp card, the streak bonus, the level tasks, the Star bonus and Read to
  earn, with the points on the right and the do-now button next to them.
- The rows wrap: the top line has the dot, the label, the progress text, the
  points and the button; the progress bar is a 3 px line under it (brass when
  open, green when done). The CSS uses the theme tokens only (no hex colors),
  so the light theme works too.
- Simple stays the same: the card is hidden in Simple.

## 7. Desktop app (optional backup): exe and WebView2 reliability

The exe is no longer the main path; it stays as an optional backup for
profiles that block extensions. The 3.0.8 fixes:

- **Stale WebView2 processes.** A crashed app can leave `msedgewebview2.exe`
  running with the WebView2 folder locked, so the next `CreateAsync` fails and
  the app falls back to the browser window. `WebWindow.KillStale(udf, note)`
  closes only the `msedgewebview2.exe` processes whose command line has the
  app's `webview` folder, and only when no other app window is open
  (`openCount <= 1`). Each kill is in `app.log` (`INFO  closing stale WebView2
  pid N`).
- **WebView2 crash.** `core.ProcessFailed` is handled: the panel window
  reloads (up to 3 times, 1.2 s apart); the sign-in window closes with
  `Failed = true`, so the app uses the browser sign-in from 3.0.6.
- **Page did not load.** `NavigationCompleted` with `IsSuccess = false` logs
  `WARN  panel page did not load (...)` / `WARN  sign in page did not load
  (...)` and tries the start page again after 2 s (up to 3 times).
- **Reload link.** The top strip of the app window has a **reload** link that
  reloads the page (useful when a page gets stuck).
- **Saved cookies in the app window.** The sign-in window and the panel window
  now seed the saved cookies (`PreCookies` -> `Network.setCookie`) before the
  page loads. If the saved cookies are still valid, the sign-in window sees
  the signed-in dashboard and closes by itself; the panel window shows the
  real dashboard behind the panel instead of a sign-out page.
- **Repair.** New **repair** link in the app window footer: closes the panel
  window, closes the hidden browser processes on the app profile, closes stale
  WebView2 processes, deletes the browser profile folder and the WebView2
  folder, and logs each step. The saved sign in (`cookies.json`) is kept, so
  the next run signs in with the saved cookies. It waits when a run is going.
- **Panel window missing.** When WebView2 is not available, the panel window
  logs `WARN  the panel window is not available (WebView2 missing). The tasks
  still run.` and shows a balloon.

## 8. Tests run for 3.0.8

- `node --test tests/*.test.js`: 738 checks, offline (10 in
  `tests/round308.test.js`: earn rows, do-now commands, desktop repair and
  WebView2, Edge mode helpers, Edge API flows, `maybeClaimEdge`, the extension
  hook, the extension package with a real zip parser test, the docs).
- Real Edge 159 headless: extension panel, popup, Start / Stop, update check,
  API calls from the Bing tab, mobile user agent, content script probe.
- Renders: Chrome and Firefox, Simple and Advanced, ok.
- Browser check: Chrome, Brave, Firefox, ok.
- Live check: 428 checks, ok.
