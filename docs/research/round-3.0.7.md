# Round 3.0.7 research: app window (WebView2), Start button, exe auto-update, Edge reliability, More ways to earn

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 3.0.7 change. Esteban tested the 3.0.6 exe on his brother's laptop and
asked for five things: a good looking app window, no separate Edge window
(the sign in and the panel in the app's own window), a Start button that runs
the tasks right away, everything silent, and everything closed when the run is
done. He also asked for the exe to update itself. The round also keeps the
3.0.7 brief: tray after sign in, Edge retries with clear logs, and more ways
to earn points with a better panel.

## 1. WebView2 inside the app

- **What is on the PC.** The WebView2 Runtime is part of Windows 10 and 11
  (Edge WebView2). This PC has `159.0.4402.78` in
  `C:\Program Files (x86)\Microsoft\EdgeWebView\Application`. The managed SDK
  is not installed with Windows, so the app embeds it.
- **One exe.** The NuGet package `Microsoft.Web.WebView2` has
  `lib/net462/Microsoft.Web.WebView2.Core.dll` (703,840 bytes),
  `lib/net462/Microsoft.Web.WebView2.WinForms.dll` (38,792 bytes) and
  `runtimes/win-x64/native/WebView2Loader.dll` (195,424 bytes). All three are
  embedded as resources in `RewardsAutomator.exe`. At start `Program` hooks
  `AppDomain.AssemblyResolve` to load the two managed DLLs from the resources,
  writes the loader to `%LOCALAPPDATA%\RewardsAutomator\wv2\WebView2Loader.dll`
  and calls `CoreWebView2Environment.SetLoaderDllFolderPath` before any
  WebView2 type is used (the call sits in a `NoInlining` method so the
  assembly loads after the resolver is in place). Tested with a small test
  exe: 819 KB, one file, WebView2 159 created, page loaded, script ran.
- **SDK version must match the runtime.** With SDK `1.0.2903.40` the cookie
  API threw `Unable to cast to Microsoft.Web.WebView2.Core.Raw.ICoreWebView2Cookie`
  on runtime `159.0.4402.78`; the same happened with `1.0.4402.50` for
  `CookieManager.GetCookiesAsync`. Fix: the app does not use the cookie
  wrapper. It calls the DevTools protocol through
  `CoreWebView2.CallDevToolsProtocolMethodAsync("Network.getAllCookies", "{}")`
  and `("Network.setCookie", json)`, which works on every runtime version and
  returns the same cookie shape the hidden browser uses. The SDK is pinned to
  `1.0.4402.50` (the runtime line of this PC).
- **The window.** `desktop/WebWindow.cs` is a normal WinForms window with a
  dark top strip and a WebView2 control. It has two modes:
  - `signin`: opens `https://rewards.bing.com/dashboard`, polls the cookies
    every 1.5 s, and closes itself 1.2 s after `Program.IsSignedIn` is true.
    The cookies go to `%LOCALAPPDATA%\RewardsAutomator\cookies.json` and the
    hidden browser is seeded with them (`Network.setCookie`) before its run.
  - `panel`: injects `window.__RA_STORE__`, `window.__RA_APP__ = true`,
    `window.__RA_VIEWER__ = true`, `ra_app_viewer_v1 = '1'`, `Shim.js` and the
    userscript with `AddScriptToExecuteOnDocumentCreatedAsync`, then opens the
    dashboard. The page talks to the app with `window.chrome.webview.postMessage`
    (`Shim.js` uses it when it exists) and the app answers with
    `ExecuteScriptAsync` (`__raHttpResult`, `__raStoreSet`, ...).
- **Why the panel is a viewer.** The hidden browser (Edge or Chrome over CDP)
  is the proven runner: searches, the work tab, the Daily set, Explore, the
  Bing app offers. The panel window only shows the numbers. `APP_VIEWER`
  stops the auto start, the claims, the Daily set and the Bing app offers in
  that window; `save()` sends only the settings (`ra_panel_settings_v1`), and
  the app merges them into the shared `ra_state_v1` of the hidden run. The
  main button reads **Start now** or **Stop** and sends `ra_app_cmd_v1` to the
  app. The app pushes every store change to the panel once a second
  (`__raStoreSet`), so the panel shows the live run.
- **Fallback.** If WebView2 fails to start (no runtime, old Windows), the
  sign-in window closes with `Failed = true` and the app uses the 3.0.6
  browser sign-in window.
- **Tested headless.** `--test-web <out> --web-mode=panel|signin --cookies=...`
  opens the window off-screen (opacity 0, at -4000,-4000). Panel: the card
  renders with the real account (`Rewards Automator advanced ... Start now
  Not searching v3.0.7`). Sign in: 66 cookies read, `signedIn: true`.

## 2. Exe auto-update

- **Check.** `Program.CheckExeUpdateAsync` reads
  `https://api.github.com/repos/ezurinho/rewards-automator/releases/latest`
  with the browser user agent, compares `tag_name` with `AppVersion()` and
  finds the `RewardsAutomator.exe` asset (`browser_download_url`, `size`,
  `digest`). GitHub release assets now carry a `digest` (`sha256:...`); when
  it is there the download must match it.
- **Download checks.** The file must be over 500 KB, start with `MZ` and
  match the sha256. It is saved to
  `%LOCALAPPDATA%\RewardsAutomator\update\RewardsAutomator.exe`.
- **Swap.** Windows lets a running exe be renamed but not overwritten.
  `Program.SwapExe` renames the running exe to `RewardsAutomator.exe.old`,
  moves the new file into its place and rolls back when the move fails. The
  app then releases the single-copy mutex, starts the new exe with `--tray`
  and exits. The new copy deletes the `.old` file at start
  (`CleanupOldExe`). If the app is in the middle of a run, the swap waits
  until the run finishes. A downloaded exe that is newer also replaces the
  app at the next start before the window opens (`TryStartupReplace`); the
  mutex loop waits up to 3 s for the old copy to exit.
- **Tested.** `--check-exe-update` on 3.0.7 with release 3.0.6:
  `{"current":"3.0.7","newer":false,"ok":true,"latest":"3.0.6"}`.
  `--swap-test --new-exe <copy>`: `{"ok":true,"swapped":true,"same":true,"oldThere":true}`.

## 3. Edge reliability and clear logs

- **Two tries per browser.** `BrowserHost.LaunchAsync` tries each browser
  twice with a 1.5 s pause and logs `INFO  browser try 1/2: <path>` and
  `WARN  browser try 1/2 failed: <path> -> <error>`, then moves to the next
  browser. Edge gets `--hide-crash-restore-bubble` and
  `--disable-session-crashed-bubble` so a crash bubble never blocks the
  start. After connect the app logs `INFO  browser ready: Edg/159.0.4402.78`.
- **Run retry.** A run that ends without finishing and without a sign-in
  pause retries once after 4 s (`WARN  run ended without finishing; retry in 4s`).
- **Log levels.** `app.log` lines start with `INFO`, `WARN` or `ERROR`:
  app start, script update, sign in check, browser tries, run start and end,
  errors, update check and update apply. The window has **open log** and
  **copy log** buttons; the tray menu has **Open log**.

## 4. More ways to earn points

Live probe of the flyout (`panelflyout/getuserinfo`) on the real account:

- `dailyCheckInPromotion` (`daily_checkin`): partners `bing` (3/7, done,
  prize 100), `dset` (1/7, done, prize 100), `sapphire` (3/7, done, prize 50),
  `edge` (deactivated), `outlook` and `visualsearch` (not offered). The
  script already does the Daily set, the searches and the Bing app check-in
  (DAPI type 103), so all three active streaks progress by themselves.
- `levelInfoPromotion`: `hva_dailyset` 1/7 days, `hva_dailystreaks_bing` 3/7,
  `hva_dailystreaks_mobile` 3/7, `hva_dse` 0/14 (needs Bing as the default
  search engine: a user setting, not automated), `hva_gamepass` and
  `hva_mastercard` (not automated). `level_up_actions_progress` 6/2 (done).
- Monthly bonuses: level bonus 700 (COMPLETE), default search bonus 350
  (PENDING), Star bonus 50/3,500 (COMPLETE).
- `highValueActionPromotions`: the only 20-point card
  (`WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout`) is already complete;
  the rest are banners with `max: 0`. No new point source to automate there.
- DAPI: the check-in, the Keep earning cards and Read to earn (3 points a
  call, up to 30 a day) are already claimed by `completeDapiOffers`.

So the round adds the **More ways to earn** card (Advanced): `earnWays(st)`
lists the streak partners, the level-up tasks, the monthly bonuses, the Bing
app check-in, Read to earn and the ready claims with their live progress and
points, and the card header shows how many are open and how many points they
are worth. `stats.dapi.checkIn` now says if the check-in is done today.

## 5. Tests run for 3.0.7

- `node --test tests/*.test.js`: 728 checks, offline.
- Desktop app: `--test` on Edge 159 (ok, 3.0.7, signed in, 21 HTTP calls) and
  Chrome 159 (ok, 3.0.7, signed in); reuse test (reuses the open browser);
  stale test (closes only the profile browser, then starts fresh);
  `--check-exe-update`; `--swap-test`; `--test-web` panel and sign in.
- Renders: Chrome and Firefox, Simple and Advanced, ok.
- Browser check: Chrome, Brave, Firefox, ok.
- Live check: 384 checks, ok.
