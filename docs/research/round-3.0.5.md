# Round 3.0.5 research: mobile searches and the desktop app

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 3.0.5 change: mobile searches did not work (only the PC pass ran), and the
script still failed on a laptop with Edge and Tampermonkey. The round adds
mobile searches with a phone user agent, splits the shared daily cap between
desktop and mobile, opens the daily worker when searches are done but work is
left, fixes the Explore quiet path, and ships a small desktop app
(`RewardsAutomator.exe`) that runs the same userscript with no Tampermonkey.

## 1. How mobile searches work in 2026

- **One daily cap for PC and mobile.** The 2026 Microsoft Rewards program
  shares one search cap between PC and mobile: Gold members get 100 base
  points a day, the 2x multiplier makes it 200 points (40 searches at 5
  points each). Mobile searches count as PC searches. Sources: Microsoft Q&A
  (2026-07-18), Reddit r/MicrosoftRewards (July 2026), itechguides
  (2026-08-07), rottenwifi (2026-08-08), techbloat (2026-08-09).
- **The live account shows one counter.** The flyout JSON
  (`/rewards/panelflyout/getuserinfo`) carries only `PCSearch` (max 200,
  progress 200, originalmax 100, SearchMultiplier 2), `ActivityAndQuiz` and
  `DailyPoint`. There is no `MobileSearch` counter for the desktop, iPhone,
  Android or Sapphire user agents. The panel reads `Mobile 0/0` because the
  mobile counter is zero for this account.
- **The phone user agent is what makes a search mobile.** Live probes with
  the real account cookies (`probe-305e.mjs`):
  - Desktop UA: search page 119,881 bytes, `mobileLayout` false,
    `reportActivity` flags `IsMobileClient` false, `IsRewardUser` true,
    `RewardsIncrement` 1, `IsAuthenticated` true.
  - Android Edge UA (`EdgA/143.0.0.0`): search page 69,425 bytes,
    `mobileLayout` true, `IsMobileClient` true.
  - iPhone Edge UA (`EdgiOS/143.0.0.0`): search page 69,437 bytes,
    `mobileLayout` true, `IsMobileClient` true.
  - Sapphire (Bing app) UA: search page 112,976 bytes, `mobileLayout` true,
    `IsMobileClient` true.
  - All `ncheader` and `reportActivity` calls answered 200.
- **The Bing app and Edge mobile.** The Bing app uses the Sapphire channel
  (`prod.rewardsplatform.microsoft.com/dapi/me?channel=SAAndroid`), which the
  script already calls for the app offers, check-in and read-to-earn. Edge
  mobile sends the `EdgA` user agent. A plain search with a phone user agent
  is enough for the search page to count as mobile (`IsMobileClient` true).
- **What the script does now.** The mobile pass sends
  `MOBILE_SEARCH_UA` (`Mozilla/5.0 (Linux; Android 15; Pixel 9) ... Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0`)
  on the search GET, the `ncheader` call and the `reportActivity` call; the
  desktop pass sends no phone user agent. `httpPost` takes extra headers and
  `httpSearchStep` / `httpSearchCredit` take the phase. The auto plan splits
  the shared cap: when the live numbers show desktop left and mobile 0, the
  plan runs half desktop and half mobile (`autoStartPlan`); the fallback plan
  is 10 desktop + 10 mobile (`autoFallbackPlan`). The panel shows both passes
  and the shared cap.

## 2. Why the script failed on the laptop, and the desktop app

- **Tampermonkey on Edge needs a switch.** Edge 138+ and Chrome 138+ need
  **Allow user scripts** (or Developer mode) on the extension details page
  (Tampermonkey FAQ Q209). The 3.0.4 round added the Diagnose command and the
  Edge help, but a user who cannot turn the switch on still gets nothing.
- **A bookmarklet or page-context shim cannot do it.** Live CORS probes
  (`probe-305f.mjs`) show cross-origin `fetch` from `rewards.bing.com` is
  blocked for the flyout, search, DAPI and login hosts; from `www.bing.com`
  the flyout and search work but DAPI, the Rewards API and login fail. A
  bookmarklet runs in the page, so it cannot make the cross-origin calls the
  script needs.
- **Reading the browser cookies directly is not viable.** Chrome's cookie
  database uses v20 App-Bound Encryption (691 v20 rows, 0 v10 rows on the
  test machine), so a helper cannot decrypt the session cookies.
- **CDP is the way in.** Edge and Chrome accept
  `--remote-debugging-port=0 --user-data-dir=<profile>` and write the port
  and WebSocket path to `DevToolsActivePort`. A small app can attach to the
  page target over the Chrome DevTools Protocol (CDP), read and set cookies
  (`Network.getAllCookies`, `Network.setCookie`), inject the userscript with
  `Runtime.evaluate`, and receive the GM calls through `Runtime.addBinding`
  (`__raBridge`). Raw CDP probes (`probe-cdp.mjs`) confirmed headless Edge
  with `--headless=new` works and the cookie calls work on the page session.
- **The desktop app.** `desktop/` is a C# WinForms app built with the .NET
  Framework 4.x `csc.exe` (no SDK, no NuGet) into `dist/RewardsAutomator.exe`
  (about 1 MB, the userscript is an embedded resource). `Cdp.cs` is a
  WebSocket CDP client; `BrowserHost.cs` finds Edge or Chrome, starts it with
  a private profile, attaches to the page, injects `Shim.js` and the
  userscript on every Bing and Rewards page load; `GmHost.cs` is the GM API
  host (store in `store.json`, a `CookieContainer` + `HttpClient` proxy for
  `GM_xmlhttpRequest` with the user-agent header, cookie sync back to the
  browser, `GM_openInTab` as a new target); `MainForm.cs` is the dark window
  with Start now, Sign in, Open panel, Quit and Start with Windows (HKCU Run
  `RewardsAutomator` = `"<exe>" --tray`); `Program.cs` has the `--test` mode
  used to prove the app live.
- **Live proof.** `RewardsAutomator.exe --test` on real Edge 159
  (`C:\Program Files (x86)\Microsoft\EdgeCore\159.0.4402.78\msedge.exe`,
  headless) with the account cookies: 83 cookies set, signed in true, script
  injected, version 3.0.5, panel shows the real account (11,784 pts, today
  316, streak 111, Desktop 200/200, Mobile 0/0, 4 Explore cards), the DAPI
  token flow works (`login.live.com` authorize 200 -> `oauth20_token.srf`
  200 -> `dapi/me` 200 -> `dapi/me/activities` 200), dashboard 200, redeem
  200, no page errors. The test mode uses a temp profile and is headless, so
  nothing shows on the screen.

## 3. Explore quiet path fixes

- **The worker was closed mid-card.** `noWorkLeft(stats)` only checked the
  searches and the Daily set, so `maybeClaim` called `stopNothingToClaim()`
  on the hidden worker while Explore cards were still pending. That set
  `workTab = false`, called `window.close()` and killed the quiet path after
  its `reportactivity` call (the response could not be delivered to a closed
  session). `noWorkLeft` now returns false while an Explore card or Visual
  Search is pending.
- **The dashboard page has no Explore cards in the DOM.** `exploreTodo` now
  falls back to the flyout report cards (`stats.exploreReport.cards` and
  `stats.exploreCards`) when the page has no cards, so the quiet path can
  pick a card from the dashboard tab too.
- **Wait for the flyout.** `tickExplore` waits for `stats.exploreReport` /
  `stats.exploreCards` (up to 12 s) before picking a card, so a card is never
  picked from the page numbers alone (they have no hash).
- **The worker stays put.** `tickExplore` returns true while a quiet-path
  card is in stage `bg` (up to 60 s), and `maybeExploreQuiet` works on `/earn`
  as well as the dashboard.

## 4. Tests

`tests/round305.test.js` has 6 offline checks: the mobile user agent on the
search and report calls (desktop clean), the plan split and the fallback
plan, `autoDailyDue` / `startDailyOnly`, the Explore quiet path source
checks, the desktop app files / shim / build script, and the README,
CHANGELOG and research doc. The full suite is 720 checks.
