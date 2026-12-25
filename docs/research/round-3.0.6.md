# Round 3.0.6 research: app reliability on the laptop, mobile fallback, Explore hint

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 3.0.6 change: the desktop app is new and Esteban is about to test it on
his brother's laptop, mobile searches may or may not count on this account,
and the Explore cards still stay open. The round fixes the app's HTTP user
agent, adds script auto-update, single copy, stale browser handling, browser
fallback, startup path refresh, a longer sign-in wait, an app log and the exe
version; adds a mobile-to-desktop fallback; and tries the flyout search hint
for Explore cards.

## 1. Desktop app: what can go wrong on a real laptop

- **No user agent on HTTP calls.** `GmHost` sent only the headers the script
  passed. The script sends a phone user agent on the mobile pass and nothing
  on the desktop pass, so the desktop pass and the update check went out with
  no `User-Agent`. Proof with the 3.0.5 exe (`--probe`):
  `GET api.github.com/repos/ezurinho/rewards-automator/releases/latest -> 403`
  with body `Request forbidden by administrative rules. Please make sure your
  request has a User-Agent header`. GitHub REST API requires a `User-Agent`
  header (docs.github.com). Bing search answered 200 without one, but a real
  browser user agent is what Bing expects. Fix: `GmHost.DesktopUserAgent`
  (Edge on Windows, `Edg/143.0.0.0`) is added when the script sends no
  `user-agent` header, and `ProbeAsync` sends it too. Proof with the 3.0.6
  exe: the same probe returns 200 (11,423 bytes).
- **Script updates never reached the exe.** The exe embeds the userscript at
  build time. The script's own update check finds a newer release, but in the
  desktop app its `download & install` link opens a hidden tab, so the user
  would have to download the exe again for every script fix. Fix: on every
  start the app reads the latest `rewards-automator.user.js` (release asset
  first, raw `main` as fallback), compares `@version` with the built-in copy
  and saves a newer one in `%LOCALAPPDATA%\RewardsAutomator\userscript.js`.
  `LoadUserScript` uses the cached copy only when its version is newer than
  the embedded one. The panel's update note in the desktop app now says
  `restart the app to update` (`window.__RA_APP__`).
- **Two copies fight over one profile.** A second double-click (or Start with
  Windows plus a manual start) would start a second browser on the same
  `--user-data-dir`. Chrome and Edge refuse a second browser on a profile in
  use (the second process hands the URL to the first and exits), so
  `DevToolsActivePort` is never written and the app fails with "The browser
  did not open the debug port." Fix: a named mutex (`Local\RewardsAutomator`)
  stops the second copy with a short message.
- **A browser left open from a crashed run.** Same root cause: the old
  browser still holds the profile. Fix: `TryReuseAsync` reads
  `DevToolsActivePort`, connects and asks `Browser.getVersion`; when it
  answers, the app reuses that browser. Otherwise `KillProfileBrowsers` closes
  only `msedge.exe`/`chrome.exe` processes whose command line contains the
  app's profile dir (`Win32_Process`), never the user's own browser.
- **Edge fails to start.** Some profiles or policies block Edge. Fix:
  `LaunchAsync` tries the preferred browser, then the other one (Edge ↔
  Chrome) before it gives up.
- **Start with Windows after moving the exe.** The HKCU Run value holds the
  full exe path. If the user moves the exe, the Run value is stale. Fix:
  `RefreshStartupPath` rewrites the value to the current path on every start
  when the Run value exists.
- **Sign in needs more than 5 minutes.** Two-factor sign-in can take longer.
  The sign-in window now waits up to 15 minutes and stops when the user
  closes the browser.
- **SmartScreen.** A new unsigned exe downloaded from GitHub shows "Windows
  protected your PC" (Microsoft Learn: no signature → warning, user must
  choose Run anyway). The README now says: click **More info**, then **Run
  anyway**. This is likely the first thing the brother sees.
- **No log file.** The window log was lost on exit. Fix: `app.log` in
  `%LOCALAPPDATA%\RewardsAutomator` (rotated to `app.old.log` at 300 KB).
- **Version.** The exe had no assembly version. `tools/build-desktop.mjs`
  now generates `AssemblyVersion`/`AssemblyFileVersion` from the userscript
  `@version` (3.0.6.0), the window shows `app 3.0.6 · script 3.0.6`, and
  `--test` reports `appVersion`, `scriptVersion`, `scriptSource` and
  `update`.

## 1b. "The UI does not show in Edge on the laptop"

- The desktop app runs the script in its own browser window with a private
  profile. It does not inject into the user's normal Edge window, so the
  panel never shows there. The panel shows in the app's own browser window
  when the user clicks **Open panel** (or after **Sign in**). The window now
  says this in one line.
- If the user closed the app window with the X, the app stays in the tray and
  the window is gone. A second double-click of the exe used to start a second
  copy (or fail on the profile); now the second launch sets
  `Local\RewardsAutomatorShow` and the first copy shows its window again.
- A tray start (`--tray`, Start with Windows) with no sign in now shows the
  window so the user sees **Sign in**. A tray start with sign in shows a
  balloon: "Running in the tray. Double-click the icon to open the window."
- If the user still uses Tampermonkey in Edge, the script only runs when
  `edge://extensions` → Tampermonkey → Details → **Allow user scripts** is on
  (or Developer mode). Without it there is no panel and no Diagnose menu
  item. The README says this and the desktop app needs no extension at all.
- SmartScreen: a new unsigned exe shows "Windows protected your PC"; the user
  must click **More info** → **Run anyway**.

## 2. Mobile searches: what if they do not count

- The 2026 program shares one daily cap between PC and mobile (see
  `round-3.0.5.md`). 3.0.5 splits the plan half desktop, half mobile and
  sends a phone user agent on the mobile pass.
- Some 2026 reports say mobile search points are no longer collectable
  through browser automation (maephisto666/MS-Rewards-Farmer) and that a
  user agent change alone is not enough (hei1sme/ms-rewards-automation
  issue 1). The live account shows `Mobile 0/0`, so the mobile pass is a
  share of the shared cap, not a second counter.
- The run already stops when three credited searches in a row do not move
  points (`stopNoCredit`, 2.52.0). If those three are mobile searches, the
  run stopped with the desktop part done and the mobile part wasted.
- Fix: `fallbackMobilePlan` moves the rest of the mobile plan to desktop
  searches when the desktop phase is done and mobile searches are in
  progress. `stopNoCredit` calls it first: when it converts, the run keeps
  going with desktop searches instead of stopping. `mobileFallbackDay` is
  saved for the day, so `autoStartPlan` plans all desktop for the rest of
  that day and splits again the next day. If mobile searches do count,
  nothing changes.

## 3. Explore on Bing: the flyout search hint

- The flyout JSON (`exploreOnBingPromotions`) carries
  `attributes.searchHintCategory` for each card: `Find airline tickets`,
  `Find airport parking`, `Find flower delivery`, `Compare streaming plans`.
  The flyout shows that text as the search hint for the card.
- `flyoutExploreReport` now keeps it as `hint`. The quiet path uses it as
  the second search term (`alt`) before the mapped alternate, and
  `exploreQuietCard` reports the card again and tries the hint once when the
  first search does not credit it.
- The four cards on this account still stay `inProgress` after the full real
  page flow (card click, homepage search box, `rdr=1` round, server action).
  This matches the many 2026 reports of Explore on Bing not giving points
  (Microsoft Q&A 2026-05-09, 2026-05-22; 2025-12-08, 2025-12-15). The hint
  search is the best remaining user-side step; the credit is on Microsoft's
  side.

## 4. Checks run

- `node --test tests/*.test.js`: 724 pass, 0 fail (4 new in
  `tests/round306.test.js`).
- `RewardsAutomator.exe --test` (3.0.6): `--probe` GitHub API 200 (was 403);
  `--update-script true` fetched the latest release (3.0.5), compared with
  the built-in 3.0.6, saved nothing; a cached `userscript.js` with
  `@version 3.9.9` was used (`scriptSource: cached`); Edge 159 and Chrome
  headless runs: `ok: true`, signed in, script 3.0.6.
- Chrome and Firefox renders, browser check, live check: see the report.
