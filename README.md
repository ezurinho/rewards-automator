# Rewards Automator

[![Download the latest release](https://img.shields.io/badge/%E2%AC%87%20Download-rewards--automator.user.js-d8a33c?style=for-the-badge)](https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js)

Tampermonkey script for **Microsoft Rewards on full auto and invisible**. It starts by itself on every Bing and Rewards tab and does the Daily set, More activities, punch cards, Explore on Bing, claims and the daily searches with no tab and no frame. The panel shows today's points, the streak, the goal and the week.

```
rewards-automator.user.js   single file, no dependencies, installable as-is
```

## Edge extension (best for Edge)

Edge blocks user scripts on `rewards.bing.com` (it is a restricted page, like the extension gallery), so Tampermonkey cannot run there. The **Rewards Automator** Edge extension does not need Tampermonkey: it loads the same script on `bing.com` and does the Rewards tasks with the site API from the Bing tab.

1. Download `rewards-automator-extension-3.53.0.zip` from the [latest release](https://github.com/ezurinho/rewards-automator/releases/latest) and unzip it to a folder you keep (for example `Documents\RewardsAutomator`).
2. Open Edge and type `edge://extensions` in the address bar.
3. Turn on **Developer mode** (the switch on the left side).
4. Click **Load unpacked** and pick the folder with `manifest.json` in it.
5. Pin **Rewards Automator** (the puzzle icon in the toolbar -> pin).
6. Open `https://www.bing.com/` and sign in to the account that has Rewards. The panel shows on Bing and the extension starts by itself.

Click the extension icon to see the popup: the state, **Points today**, **Left today**, the Daily set, **To claim**, the status line, **Start**, **Stop**, **Daily tasks**, **Quick tasks** (quick tasks only: no searches, no Explore cards, no punch cards), the menu commands and **Check for updates**. The popup also shows the **streak alert** line (today not done yet, or streak protection off), the **Streak broken?** card (the 3 steps, a ready-to-copy restore text and a link to ask support to restore a broken streak), the **7 and 30 day points projection** under the forecast bars, the **Points by source** card (the top sources this week with bars and a `copy sources` button) and the **Weekly report** (this week vs last week, best day, streak and the goal tracker with a **set goal** button; the `month ›` button flips to the **Monthly report** and `year ›` to the **Yearly report**, and `copy week` / `copy month` / `copy year` copies the report as plain text) and an **Update** card: the installed version, the latest version, the auto-check every 6 hours, when it was last checked, **Check now**, **Update now →** when a new version is out and a short what's new list. The extension checks GitHub for a new release every 6 hours and on every Edge start. When a new version is out, the icon shows a `1` badge and the popup footer opens the update page: pick the extension folder once and click **Update now**. It checks the sha256, writes the new files and reloads itself.

**If you open `rewards.bing.com` in Edge:** Edge blocks every extension on that page, so nothing can run there. The extension shows a notice ("Edge blocks this page. Open bing.com to run the tasks.") and the popup says the same with an **Open bing.com** button. The tasks run from `bing.com`; you do not need the Rewards page open.

**If Microsoft suspends the account:** the extension reads the dashboard page with the account cookies, stops everything and shows a red banner in the popup: **Account suspended — automation stopped**, with a **How to appeal →** link. The icon tooltip and the `!` badge say the same. The panel on `bing.com` shows the same banner. Appeal steps: [docs/APPEAL.md](docs/APPEAL.md).

The extension is in `extension/` in this repo. `node tools/build-extension.mjs` copies the userscript into it, writes the manifest version, makes the icons and packs `dist/rewards-automator-extension-<version>.zip`.

## Install in your browser

Works in Chrome, Edge, Firefox, Brave, Opera and Safari with Tampermonkey or Violentmonkey. It uses only standard userscript APIs (`GM_getValue`, `GM_setValue`, `GM_deleteValue`, `GM_registerMenuCommand`, `GM_xmlhttpRequest`, `GM_notification`, `GM_openInTab`), standard CSS and standard JavaScript, so it runs the same in every browser.

| Browser | What to do |
|---|---|
| Chrome | Install Tampermonkey or Violentmonkey, then open the install file |
| Edge | Install Tampermonkey or Violentmonkey, open `edge://extensions`, click **Details** on Tampermonkey, turn on **Allow user scripts**, then open the install file |
| Firefox | Install Tampermonkey or Violentmonkey, then open the install file |
| Brave | Install Tampermonkey or Violentmonkey, then open the install file |
| Opera | Install Tampermonkey or Violentmonkey, then open the install file |
| Safari | Install Tampermonkey from the Mac App Store, then open the install file |

The install file is [rewards-automator.user.js](https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js). The manager asks to install it; click install. Updates come by themselves.

**Edge:** open `edge://extensions`, click **Details** on Tampermonkey, turn on **Allow user scripts** (or Developer mode), then reload the tab. If the panel does not show, click **Diagnose (show panel + state)** in the Tampermonkey menu: it opens the panel and shows the version, the page, the GM functions and a storage test.

Edge 138+ and Tampermonkey 5.3+ need that **Allow user scripts** switch, and new installs have it off, so the script does nothing until you turn it on. Edge also blocks scripts on `rewards.bing.com` (a restricted page), so on Edge the script runs on Bing only and does the Rewards tasks with the site API from the Bing tab. School or work profiles can block extensions by policy; the Edge extension or the desktop app works there only if the policy allows it.

1. Open the Tampermonkey dashboard -> **Create a new script**.
2. Replace the template with the contents of `rewards-automator.user.js` and save (Ctrl+S).
3. Open any Bing or Microsoft Rewards page (`bing.com`, `rewards.bing.com`, `rewards.microsoft.com`) while signed in to the account that has Rewards. Auto starts by itself: no click needed.

The UI is easy to see. A small floating `Rewards` chip is always on every Bing and Rewards page: it shows today's searches (`0/20`) and the goal percent. Click it to open the panel. On `rewards.bing.com` and `rewards.microsoft.com` the panel is open when the page loads. On Bing pages only the chip shows, so search pages stay clean. Click `–` in the panel header to close the panel back to the chip. Drag the panel by the header. The open or closed choice is saved. The Tampermonkey menu also has **Diagnose (show panel + state)**, **Show panel** and **Hide panel**.

## Desktop app (optional backup)

The desktop app is an optional backup. Use it only if the Edge extension and Tampermonkey do not work on your computer (for example a school or work profile that blocks extensions). It runs the same script with **no Tampermonkey** and **no extension**.

1. Download `RewardsAutomator.exe` from the [latest release](https://github.com/ezurinho/rewards-automator/releases/latest/download/RewardsAutomator.exe).
2. Double-click it. A dark app window opens. If Windows says **Windows protected your PC** (the app is new and not signed), click **More info**, then **Run anyway**.
3. Click **Start**. If you are not signed in yet, the app opens its own sign-in window (built into the app, no separate browser). Sign in once; the window closes by itself.
4. The app runs today's tasks in the background with no window open and lives in the tray (the small icon near the clock). When the run is done it closes the panel window and the browser and stays in the tray.
5. **Open panel** shows the panel in the app's own window. **Sign in** signs in again. **Check update** looks for a new version now. **Quit** closes the app and its browser.

Sign in and the panel show in a WebView2 window that belongs to the app (WebView2 is built into Windows 10 and 11), not in your normal Edge window. That is on purpose: the app does not touch your normal browser, its extensions or its settings. If you close the window with the X, the app keeps running in the tray. Double-click the exe again or double-click the tray icon to bring the window back. If the app starts with Windows and you are not signed in, it shows the window so you can click **Start**.

How it works: the app starts Edge (or Chrome) with a private profile and a local debug port, attaches over the Chrome DevTools Protocol (CDP), injects the userscript on every Bing and Rewards page, and answers the script's GM calls itself: storage in `store.json` next to the app, `GM_xmlhttpRequest` through a real HTTP client with the account cookies, and `GM_openInTab` as a hidden background tab. The panel window is a viewer: it shows the live numbers and the run state, and its Start and Stop buttons control the hidden run. It needs Windows 10 or 11 with .NET Framework 4.x and the WebView2 Runtime (both already installed on every Windows 10/11 PC). The app is built from `desktop/` with `node tools/build-desktop.mjs`.

The app updates itself: on every start it reads the latest release from GitHub. When a newer exe is out, it downloads it, checks the size, the exe header and the sha256, replaces itself and starts again in the tray, so you never download the exe by hand. It also updates the script by itself: on every start it reads the latest `rewards-automator.user.js` from GitHub and uses it when it is newer than the built-in copy. Only one copy runs at a time. If a browser from a crashed run is still open on the app's profile, the app reuses it or closes only that browser and starts again. If Edge fails to start, the app tries it once more, then tries Chrome. The log is saved in `%LOCALAPPDATA%\RewardsAutomator\app.log` with `INFO`, `WARN` and `ERROR` lines; the window has **open log** and **copy log** buttons.

## Panel

The card is dark by default ("midnight brass": deep blue-black surface, warm ivory text, one brass accent). The theme tokens live on the panel wrapper, so the floating chip and the card share the same colors. The layout is a lit hero card with a ring for today's searches and one chip per phase, a segmented mode picker, the Pause/Resume button, the status line, the goal card, a flat Today list with hairline dividers, and the Advanced extras below. A small pill in the header shows `AUTO ON`, `PAUSED` or `AUTO OFF` with a dot. Motion is 120-600 ms on opacity, transform and the ring only, and stops under `prefers-reduced-motion` (the RGB hue cycle keeps going while RGB is on).
The full table of controls and features is in [docs/features.md](docs/features.md).


Settings and progress are stored with `GM_setValue`, so a run keeps going across page loads. The Tampermonkey menu also has **Show panel (2.52.0)**, **Hide panel**, **Pause or resume auto**, **Run daily tasks now**, **Open Bing sign in**, **Check for updates**, **Roll back to vX** (only when a previous good version is known), **Reset panel position** and **Reset today's progress**.

## Hidden searches, zero tabs

The default search runner (2.58.0) is **invisible HTTP**: `GM_xmlhttpRequest` loads `https://www.bing.com/search?q=<query>&form=QBLH` with the account cookies, reads the page `IG`, then posts the same two calls the Bing page sends (`/rewardsapp/ncheader` with `wb=1` and `/rewardsapp/reportActivity` with the search URL). This is a real search page load and the real report calls, so Bing credits it like a normal search. It adds **no tab, no frame, no window**, takes no focus, and never changes the page you are reading. It works on Bing pages and on Rewards pages (`@connect www.bing.com`). After two failed steps it falls back to the hidden frame or the background work tab.

On a Bing page (`www.bing.com` or any Bing host that is not Rewards), the fallback search loop runs in a **hidden same-origin iframe** (`ra-search-frame`). The frame is 1x1, off-screen, `aria-hidden` and `tabindex=-1`. It loads `https://www.bing.com/search?q=<query>&form=QBLH`. This is a real page load with the account cookies, so it credits like a normal search. It adds **no tab**, takes no focus, and never changes the page you are reading. The frame runner resumes after a reload through a `sessionStorage` marker (`ra_frame_runner`) and `runStartedAt` from `loadState()`. The watchdog retries a stuck step. After two failed steps it falls back to the background work tab. `shutdownWorker()` and `endFrameRun()` remove the frame, clear local worker flags, and never close or blank your tab. This also holds when another tab stops or pauses the run.

On Rewards hosts (`rewards.bing.com` cannot frame `www.bing.com` because of `X-Frame-Options: SAMEORIGIN`) and for the Daily set and claims, the hidden dashboard worker is a **background tab** (`https://rewards.bing.com/?ra=work`). It opens with `GM_openInTab(url, { active: false, insert: true, setParent: true, loadInBackground: true })`: no focus change, no popup, no `window.open` anywhere. A fresh worker ping in GM storage stops a second tab from opening another worker. The worker is reused and closed when the run finishes, stops or fails. The dashboard tab stays where it is and only hosts the panel. It hears the worker through a `BroadcastChannel('rewards-automator')` ping and the `ra_state_ping` storage key, so the meter moves in both tabs.

## How the engine works

- **Invisible searches first (2.58.0).** Each search is a background request: `GET https://www.bing.com/search?q=<query>&form=QBLH` with the account cookies, then the page's own `ncheader` and `reportActivity` calls with the page `IG`. No tab, no frame, no window. The hidden frame (Bing pages) and the background work tab (Rewards hosts) stay as fallbacks after two failed steps. A search counts only when the results page shows results (`#b_results .b_algo`) on the frame or tab runners. One report per query per 15 s.
- **Slow credits are not misses (2.58.0).** A search credit can take a few seconds to show up. The no-credit check waits for a stats read taken after a 2.5 s grace window; a read inside the window is not proof that the search did not count.
- **Points per search stay real (2.58.0).** `SearchMultiplier` doubles the daily search cap (200 vs 100), not the points each search pays: the live promo says "5 points per search" and each search adds 5 points. The plan uses the real cap and the real points per search.
- **Points, not searches.** The 2026-11 counters are points (`Desktop 20/30` = 20 of 30 points). The script converts points to searches with `pointsPerSearch` (5 by default, read from the page when it says `N points per search`), so the plan and the status line show real searches left.
- **Realistic queries.** A built-in list of 150+ ordinary topics (weather, news, tech, cooking, travel, how-to, sports, health, finance). A Spanish browser gets a Spanish list of 120+ topics. Bing autosuggest (`https://api.bing.com/osjson.aspx`) runs in the background and fills a small queue (up to 24) of fresh, related queries; the queue is used before the built-in list. The call never blocks a search: if it fails or is slow, the built-in list is used. Queries are de-duplicated per day; no random strings or UUID-style gibberish.
- **Human pacing.** Dwell of 6-14 s on each results page with small scrolls and mouse movement, a random delay between the configured min and max, and a **3-6 minute break after every 4 searches** to stay under the Rewards cooldown.
- **Daily cap warning.** If desktop + mobile exceed 20 searches, the status line shows a warning. The 2026 Rewards layout uses one shared daily search cap (about 5-20 searches per day depending on level and market), so 20 is a practical ceiling.
- **Captcha / block pause.** If the page shows a captcha or "unusual traffic", the run pauses. Notifications are off by default. If you turn them on (`notify: true`), they are silent. The script never plays a sound. Clear the check on Bing: full auto retries by itself after 10 minutes.
- **Mobile pass (3.0.5).** In 2026 PC and mobile searches share one daily cap (Gold: 100 base points, 2x = 200 points, 40 searches at 5 points each), and the live account shows only one `PCSearch` counter (the mobile counter reads 0/0). A search counts as mobile when the request carries a phone user agent: the mobile pass sends `Mozilla/5.0 (Linux; Android 15; Pixel 9) ... Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0` on the search page, the `ncheader` call and the `reportActivity` call, and Bing answers with `IsMobileClient: true`. The desktop pass sends no phone user agent. The auto plan splits the shared cap between the two passes: when the live numbers show desktop left and mobile 0, half the searches run as desktop and half as mobile (`autoStartPlan`); the fallback plan is 10 desktop + 10 mobile. The panel shows both passes and the shared cap.
- **Single run.** The `workTab` flag in storage stops a second Bing tab from running the loop: only the work tab advances the engine.
- **Never hangs.** Every search step has a deadline (45 s) and a watchdog checks it once per second: a navigation that does not happen, a page that never loads or a tab the browser paused is retried automatically with a growing backoff (1 s, 2 s, 4 s ... max 20 s). The status line shows `step retry #N` while that happens. The schedule keeps running on the results page too, so the run finishes all searches without another click.
- **Background work tab.** When a tab is needed (Rewards hosts, Daily set, claims, or the frame fallback), it opens with `GM_openInTab('https://www.bing.com/?ra=work', { active: false, insert: true, setParent: true, loadInBackground: true })` and is marked as `workTab`. Each page of the run reads the pending search from storage. If the dashboard tab is open and the work tab stops pinging for 46 s, the dashboard opens the same work tab again. There is no popup fallback: a manager without `GM_openInTab` does not open a window.
- **Live stats.** The panel reads the Rewards numbers from the page (by label text in English, Spanish, French, German and Portuguese, plus the 2025-2026 selectors), from the RSC payload (`pointsCounters`, `balance`, `combinedSearch`) when the labels are missing or still painting, and from `rewards.bing.com/api/getuserinfo` when it answers. The only writes are same-origin Rewards actions on the dashboard: Next.js server actions the page itself uses to credit Daily set cards and claim points (`reportActivity`, `reportClaimAllPoints`), and clicks on the page's own Claim button. Account or session data never leaves the Bing and Rewards hosts.
- **Seven day strip.** Under the live stats the panel shows the last seven local days, oldest first: a brass chip for a day with at least one search (solid when the planned searches were done), a dim dot for a day with no run and a dashed ring for today, plus a `streak N days` note. Each run (finish or manual stop with at least one search) is saved per day in `ra_runs_v1`, trimmed to the last 14 days.
- **Best day.** The week note also shows a brass pill `best Thu 5`: the day with the most searches of the last seven (ties keep the latest day), or `no best day yet` when no day has a run.
- **Best streak.** Next to the best-day pill the week note shows the longest run of consecutive days with a search in the last seven (`best streak 3 days`, `best streak 1 day`). An empty week prints nothing.
- **Simple / Advanced.** A visible toggle in the header: Simple (default, only the basics: points today, the goal, Start/Stop and the status line) or Advanced (all controls, stats and lists). The choice is remembered. When Simple is on, the extra controls, cards, rows and numbers are hidden.
- **Update only when there is a real update.** The update button and its short changelog appear only when GitHub reports a newer release; up to date or a failed check show nothing.
- **Daily set and a hidden worker.** Auto opens ONE hidden dashboard worker as a background tab (`GM_openInTab`, `active:false`); on Bing pages the search loop itself runs in the hidden same-origin frame. The Daily set is completed on the dashboard itself: the script reads the RSC payload (`dailySetItems` / `dailySetPromotions`: offerId, hash, title, points, isCompleted), calls the page's own `reportActivity` server action for every incomplete card with `isPromotional: "$undefined"` (tries `/dashboard` then `/earn`), reads the RSC answer (`0:{"a":"$@1"}` → `1:true`), re-reads the payload to confirm and counts a card only when the payload says it is completed. The action id is stored with the build id and refreshed when the build changes or the server says the action is gone. The hidden worker is still what opens the cards: it answers the quiz or poll, returns to the dashboard and closes itself; a card counts only when the live count goes up, and one that credits nothing is retried up to 3 visits before a 5 minute rest. `/earn` counts as the dashboard, so the pass runs there too.

## Account goal and claim

Everything comes live from the signed-in account; no number is hardcoded or a sample:

- **Auto-picked goal.** With no saved goal and a loaded catalog, `autoPickGoal()` picks the cheapest reward above the current balance (else the cheapest one) and saves it in `ra_goal_v1`; the goal box never shows `no goal yet` when the catalog is there. `catalogItemsFrom` also reads the catalog under `dashboard.catalog` and the flyout catalog (`attributes.title`, SKU in `name`, sweepstakes and `{0}` templates skipped).
- **Your Rewards site goal (2.57.0).** The goal you set on the Rewards site lives in the redeem page (`RedeemGoalCard` in the RSC payload). `parseSiteGoal` reads the SKU, name, balance and price; `applySiteGoal` fills an empty goal or replaces the auto-picked one, while a goal picked by hand or a custom goal always wins. `fetchSiteGoal` runs every 30 minutes, checks the balance matches the account, and reads the redeem page itself when you are on it. The SKU matches the flyout catalog item, so the price follows the live catalog.
- **Claim flow.** `maybeClaim()` runs on open and on every stats refresh. It clicks the card's own CTA when present; otherwise it clicks the "Ready to claim" box to open the side panel, waits 1.5 s and clicks the visible Claim button. After 4 s it re-reads the balance and marks the record `ok` only when the balance rise matches the pending points (or covers them and the claimable counter went down). A click alone is a sent claim (`sent: true`); the panel says `claim sent` or `claim not confirmed` until the numbers confirm it. The claim status shows in Advanced.
- **Live reads.** `rewards.bing.com/api/getuserinfo` gives `availablePoints`, `lifetimePoints`, `counters`, `pointClaimBannerPromotion.claimable_points` and the redemption catalog (`catalog.catalogItems`: title and price in points). On the 2026-11 site that API is 401, so the script reads the Bing flyout endpoint (`/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards`) on every Bing host, `rewards.bing.com` included: balance, search progress, Daily set, today's points, claimable points, points per search, tier, level progress, stamps, streak bonus, check-in partners and the catalog. The dashboard DOM is the fallback (labels in English, Spanish, French, German and Portuguese, the "Ready to claim" card, the redeem cards). If the catalog is not in the payload, the redeem page is parsed once. `parseRewardsText()` reads the page text for every number the dashboard shows; values read from the page win over API/flight values for 15 s.
- **Goal.** `ra_goal_v1` stores the picked reward (id, title, cost) or a custom name and points. The cost follows the live catalog price when the item is still there. The goal box shows `have / need pts · missing to go · percent% · ~days`, with a bar and a 400 ms width fill (no motion under reduce). Days use the real daily pace: today's points when above zero, else the average of the positive day-over-day gains in `ra_pts_v1` (one snapshot per day, kept 60 days). No pace yet -> `days need a daily pace`, never a guessed day count.
- **Claim.** `claimCardInfo()` finds the "Ready to claim" card (label + `text-title1` or `text-pageHeader` number inside the card, else `claimOwnNumber()` on the card's own text, plus the card's `bg-rewardsBgAlpha1` CTA) and clicks that real button, at most once a minute. It stops at the card: a box that no longer holds the label or that holds another claim label is a list of cards and its number is never read. `ra_claims_v1` keeps the last 20 records: points, balance before, and the balance after the next refresh (about 8 s later).
- **Signed out.** When the API says the user is not a Rewards user or the page shows a sign-in prompt with no points, the goal box says `Sign in to Microsoft Rewards to see your points and goal.` and shows no numbers.
- **Everywhere.** The same goal state shows in the dashboard card (Simple and Advanced), in the Advanced `ptsline` (`today · month · year tracked · lifetime`), and in the floating ball (`goal 62.3%` or `goal reached`). Refreshes every 5 s while visible, on visibility change, and right after a search is credited.

## Risk and safety

Microsoft Rewards can suspend an account when its automated systems see
activity that looks like a bot. The official help page ("Limiting your searches
in Microsoft Rewards") says: spread your searches through the day, do not do
rapid back-to-back searches, do not spam letters or numbers, do not click
through articles quickly, and do not use programs, bots or macros to search. It
also says repeated violations can suspend the account and invalidate the
points. A suspension is real: the dashboard shows "Your Microsoft Rewards
account has been suspended" and the points are frozen.

No automation is 100% safe. Use this script only if you accept that risk.

What 3.0.9 does to make it safer:

- **Stops on a suspended account.** When the Rewards page or an API answer says
  the account is suspended, the script and the extension stop every task at
  once, turn auto off and show a red banner: **Account suspended — automation
  stopped**. Nothing retries. The banner has a **How to appeal →** link.
- **Stops on a verification page.** A captcha or "unusual traffic" page stops
  the run. Nothing retries by itself: solve it in Bing and press Start again.
- **Slower, random gaps.** The default wait between searches is 45 to 150
  seconds (was 8 to 16), with a real break of 6 to 18 minutes after every 4
  searches.
- **Fewer searches a day.** Safe mode stops at 30 searches a day (was up to 40
  in one burst).
- **No Bing app calls.** The Bing app channel (the Android app token and the
  `prod.rewardsplatform.microsoft.com` endpoints) is off. The script only uses
  the same Bing and Rewards pages and API calls the site itself uses.
- **Natural queries.** Searches use a large list of everyday topics and Bing
  suggestions, with no repeats in the same day.

How to lower the risk:

1. **Keep the safe defaults.** Do not lower the search gap below 45 seconds or
   raise the daily cap.
2. **Do not run it all day.** A few passes a day is enough.
3. **One account per person.** Multiple accounts in one household is a listed
   reason for a suspension.
4. **No VPN, no proxy, no country hopping.** Use the same network and browser.
5. **Do not run other bots on the same account.**
6. **Keep the account normal.** Use Bing and Rewards by hand now and then.
7. **Do not share the account.** One person, one sign in.
8. **Watch the status line.** If Bing asks for verification, stop and solve it
   by hand. If the red banner shows, the account is suspended: stop.
9. **Update the script.** New versions carry the latest safety fixes.

The full guide (the Microsoft rules, what the automator does, the signs of a
suspension, what to do after the account is back) is in
[docs/SAFETY.md](docs/SAFETY.md).

If your account is suspended, the panel and the popup show an **Appeal helper**
with the steps, a ready-to-copy English message and the support link. The same
steps and text are in [docs/APPEAL.md](docs/APPEAL.md).

When the account is back, press **I'm back** in the red banner. The script
clears the suspension flag and starts a **3-day warm-up**: day 1 is 10 searches
with 2 to 4 minute gaps and only the Daily set and claim; day 2 is 15 searches
with 1.5 to 3 minute gaps plus Explore and More activities; day 3 is 20
searches with 1 to 2.5 minute gaps plus punch cards; day 4 is the normal pace.
The warm-up card shows the day, the cap and the slower gap in the panel and the
popup. The **health score** (0 to 100) in Advanced and the popup scores gaps,
failures, speed and hours, and warns when the pace is too fast.

## What's new

Every round is listed in [docs/changes.md](docs/changes.md), newest first. The latest round is 3.53.0.

## Repo agent

The repo has its own agent for repo upkeep, separate from the in-script AI agent in [docs/AGENT.md](docs/AGENT.md). It has no LLM and no network. It runs the same loop as the ezur-bot research agent:

- **OBSERVE:** version copies, the what's new list, the userscript build, the userscript header, SHA256SUMS and `_rel`, the extension package (`extension`: manifest fields, referenced files, icons and every release zip entry compared with the extension folder by CRC32), the CI workflow (`workflow`: `.github/workflows/check.yml` triggers and steps), the Edge gate files, docs, the docs folder links (`links`: every local markdown link in `docs/**/*.md`), the changelog size (`changelog`, `checkChangelog`: `CHANGELOG.md` stays at `CHANGELOG_MAX_BYTES` = 20,000 bytes or less), the ignore file (`gitignore`, `checkGitignore`: `.gitignore` has the required build and agent cache lines), the changelog archive (`archive`, `checkChangelogArchive`: `docs/changelog-archive.md` has the right header and intro for the oldest `CHANGELOG.md` round, newest-first rounds strictly older than it and no duplicates), README facts, English, the saved test result, CI and memory. The observation adds a `memory` summary (`active_blocks`, `probes_due`, `next_probe`, `explored`, `probes`, `last`), per-check `timings`, `cache` counts, a `previous` observation summary (the last saved total, ok count, failed checks and elapsed time) and a `delta` against it (`ok`, `total`, `failed_added`, `failed_fixed`, `elapsed_ms`). The build check runs in memory, reads are cached for one observation, test counts are cached in `.agent/obs-cache.json` by file size and mtime, and the `gh` CI lookup is cached for 15 minutes and can be skipped with `--no-network`.
- **DECIDE:** rules rank the actions that fit the observation. The score uses the learned success rate: context-aware (per kind and scope), recency-weighted (the newest 10 acts weigh more, decay 0.8, and older acts fade with time, half-life 14 days) and mixed with the Laplace rate `(wins + 1) / (wins + losses + 2)`. An action whose last try failed is damped by 0.85, and the damp fades with a 24-hour half-life (`RETRY_HALF_LIFE_MS`; 0.925 after one day). When the top open action comes from a well-known kind and a little-used kind is within 85% of its score, the agent explores the little-used one (`explored: true`, `explore_reason: 'low_confidence'`); exploration rests for 12 hours after two failed low-confidence tries and has a budget of 4 low-confidence tries per rolling 24 hours (`EXPLORE_DAILY_MAX = 4`). When several fresh kinds qualify, the least-tried kind goes first.
- **ACT:** safe, idempotent fixes: sync the version copies, sync the what's new list, rebuild the userscript, fix the userscript header (`fix_header`), refresh the extension package and checksums (`refresh_extension` rebuilds and re-checks the package), fix README facts, fix broken local README links (`fix_docs_links`), fix broken local docs links (`fix_links`: root-relative targets become relative, dead links become their label text), trim the changelog (`archive_changelog`: moves the oldest rounds to `docs/changelog-archive.md` until `CHANGELOG.md` is under 19,000 bytes and updates the archive intro), add missing ignore lines (`fix_gitignore`: appends the required lines to `.gitignore` or creates it), fix the changelog archive header and intro (`fix_archive_intro`: sets `Rounds before <oldest>, newest first.` from `CHANGELOG.md` and repairs a missing title; it fails honestly on missing files or out-of-order rounds), restore the CI workflow (`fix_workflow`), refresh the Edge gate files (`refresh_gates`), write a missing round research note, fix English leftovers, run the test suite, clean the memory file (and prune stale blocks).
- **LEARN:** every decision is saved with its outcome in `.agent/memory.json`. A failure streak resets on success and a win streak is tracked (`win_streak`). A failure streak also fades after 7 days (`STREAK_FADE_MS`): two failures far apart do not add up, and old failures are not counted in the trailing streak. After two failures in a row for the same kind and scope the pair is left alone for a cooldown (6 hours, then 12, 24, up to 48 hours); when the cooldown ends the agent probes it once, and the retry is marked `probe: true` in the history. When the top action is blocked the agent explores the next open one and the report says so (`explored`). Explored acts are marked in the history (`explored`, `explore_reason`). `status` shows the hit rate, the confidence of each kind, the per-scope confidence (`contexts_detail`), the recent rate, the failure and win streaks, the exploration hit rate, the probe hit rate and the blocked list.

Run it from the repo root:

```
node tools/agent-cli.mjs run
node tools/agent-cli.mjs run --dry-run --json
node tools/agent-cli.mjs run --no-network
node tools/agent-cli.mjs status
node tools/agent-cli.mjs reset-memory
```

The memory file is `.agent/memory.json`. The one-line report looks like `agent: check memory health · hit rate 100% (1/1) · 0 blocked`. The panel and the popup show the same line in a light paper strip; hover it to see the confidence of each kind. The page keeps the same memory schema in `ra_repo_agent_mem_v1` and checks the running script and extension versions. Full notes: [docs/REPO-AGENT.md](docs/REPO-AGENT.md).

## Updates

**Edge extension.** The background worker checks GitHub for a new release every 6 hours and on every Edge start. When a newer version is out, the icon shows a `1` badge and the popup footer opens the update page: pick the extension folder once and click **Update now**. The page downloads the new zip, checks its sha256 against `SHA256SUMS.txt`, unzips it, writes the files into the folder and reloads the extension.

**Automatic.** The header has `@updateURL` and `@downloadURL` pointing at `https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js`. Tampermonkey checks that release asset on its own schedule and updates the script with no clicks. In Tampermonkey settings, set **Check Interval** to 6 hours and turn on **Don't ask me for simple script updates** so the update stays silent. The header grants and matches stay the same, so updates are simple and do not open a validation tab.

**Verified fallback.** The footer **update vX.Y.Z** button (menu: **Check for updates**) appears only when GitHub reports a newer release; up to date and failed checks stay hidden. Order of sources: `https://api.github.com/repos/ezurinho/rewards-automator/releases/latest` (CORS `*`), then `https://raw.githubusercontent.com/ezurinho/rewards-automator/main/rewards-automator.user.js` (CORS `*`, `@version` in the header), then nothing. Pressing the button or the download link fetches the tag-pinned `.user.js` with `GM_xmlhttpRequest` (3 tries) and the tag-pinned `SHA256SUMS.txt` (3 tries), computes SHA-256 (`crypto.subtle`, or the pure-JS fallback when `crypto.subtle` is missing or fails), checks the `@version` inside the file, and navigates to the exact verified tag URL (Tampermonkey's install page) only when everything matches. If the checksum file is unavailable, the hash cannot be computed, the hash does not match, or the file version is not the release version, nothing is installed. The raw fallback is pinned to the same tag (`raw.githubusercontent.com/.../vX.Y.Z/...`) and verified against that tag's `SHA256SUMS.txt`; it never reads `main`.

**Rollback.** The script stores the last version that booted fine (`ra_good_v1`) and the one before it (`ra_prev_good_v1`). When a previous good version exists, the Tampermonkey menu shows **Roll back to vX**. It downloads that old tag, checks it against the old tag's `SHA256SUMS.txt`, checks its `@version`, and only then opens the install page.

**Publishing.** Releases publish `rewards-automator.user.js`, `rewards-automator-extension-<version>.zip` and `SHA256SUMS.txt` (LF, two spaces between hash and name), plus `RewardsAutomator.exe` when the optional desktop app is built. Run `node tools/build-extension.mjs` (and `node tools/build-desktop.mjs` for the exe) and then `node tools/release.mjs` to check the version, checksums and tests, push the tag `vX.Y.Z`, and create the GitHub release with the assets. `node tools/release.mjs --dry-run` prints the plan without touching GitHub. Every update gets a tag and a release.

## Tests

```
node --test tests/*.test.js
```

CI (`.github/workflows/check.yml`) runs `node --check`, `sha256sum -c SHA256SUMS.txt`, a `_rel/` staging-copy check, the userscript header check and the full test suite on every push to `main` and every pull request. A second CI job (`browser`) installs Playwright 1.66.1 and Chromium and runs `node tools/browser-check.mjs`.

Offline checks with no browser and no network (1380 checks across `tests/rewards.test.js` and `tests/round*.test.js`, metadata 3.53.0). They cover: the script parses; goal math (`goalMath`, `goalLine`, `paceOf`, `periodTotals`); the live catalog reader (`catalogItemsFrom`); the claim flow; the goal box and ball markup; the signed-out message; the midnight-brass card and reduced motion; the meter and phases; the Night Pass panel (goal line split, ring hero, Simple/Advanced visibility, state attributes, focus rings, plain copy); the deadline and watchdog; the hidden frame runner (credit, timeout, challenge, watchdog, reload resume, fallback); the hidden dashboard claim worker; the floating chip, the auto-open panel on Rewards, the silent notifications; full auto (auto plan, 20-search cap, fallback plan, Pause/Resume, captcha auto-retry, Bing-day daily gate, signed-out guard); the RGB accent cycle; the stats reader; the Daily set server-action flow and Bing-day rollover (stale payload refusal, one reload per Bing day, claim backoff reset); the update button and tag-pinned checksum path; the native `@updateURL`/`@downloadURL` header; the 2.45.0 auto-update hardening (release-asset header, tag-pinned URLs, SHA-256 vectors and pure-JS fallback, version check, tag-only checksum fallback, raw fallback, rollback, `tools/release.mjs --dry-run`); the 2.46.0 More activities and punch card passes (offer parser, safe filters, report action and `/earn` fallback, tried lists, panel rows, plan line); the Bing sign-in check (header reader, pause, resume, Sign in bar); the 2.47.0 action cache (build-aware cache, old plain id, stale response retry, no tried mark when stale, Daily set finish on the live state); the 2.48.0 visible UI (auto panel mode, old state migration, chip and minimize controls, host isolation); the 2.49.0 fresh queries (autosuggest parser, queue, background prefetch, Spanish corpus), streak watch, points left today, finished-day status and Resume auto gate; the 2.50.0 fixes (day work left, auto restart and 6-start cap, live plan search goals, curly apostrophes and 2026 labels, goal card scan, search counter filter, claim verify, RGB under reduced motion, theme root on the wrapper, panel order, bigger type, plain copy, panel fit); parser edge cases (`toInt`, `catalogFromFlight`); and the `?ra=work` tab; the 2.51.0–2.72.0 rounds (Explore on Bing with the flyout report endpoint, Visual Search, streak chips, Star bonus, the flyout endpoint and its live numbers, invisible HTTP searches, the hidden-tab worker timer, the goals list and the plan line, quest and bonus backoff, the simple Simple mode with its short status line, the Keep earning cards and Level up tasks from the flyout, the Pacific Bing day for the Daily set, the used-up streak protection chip and the done-for-today work check, the Bing app channel with its silent token, the check-in, the Keep earning claims, the read-to-earn task and its goal, the about:blank fix with the work tab marks cleared and the hidden-only close, today's Daily set cards and the app bonus offers from the app channel, the flyout report for the level-locked Keep earning cards, the credited cards kept done across flyout refreshes and the Daily set check after the app pass, today's Daily set cards left for the website flow so the Daily Set check-in partner is marked, the HVA cards skipped in the Keep earning list, the Daily Set Streak goal and the check-in partner chips with the days done, and the read-to-earn flash, the monthly bonuses from level_info with the Level bonus and Default search engine bonus goals, the real month and year points from the flyout, the HVA cards skipped on the /earn page, and the zero-point quests with the quest page check, the streak prize points and off status on /earn, the Streaks group order and the Stamp bonus points, and the Star bonus done state, the Edge streak off on Bing pages, the Level up activities goal and the locked card labels on /earn, the dashboard seasonal discovery click (the Christmas wreath), the Explore search terms with the second-term retry, the Quests group left out of the day work, the affordable flights term and the Level up activities goal inside its group, the desktop app weekly quest with its app search report and server action, the punch card pass cap with the 30 minute wait for a card with nothing open, the waiting quest status with the saved app quest wait and the ariaLabel step names, the next quest step in the goals list with the saved quest steps, the app quest wait in the wait map, the streak protection auto turn-on when eligible, and the quiet Explore path with its background report rounds, flyout check, one-page fallback and worker close); and the 2.73.0-3.49.0 rounds (the 2026 research, the modules build, the suspension guard, the safer updater, the test hook gate, the flat points notice, the target ETA, the points forecast 7 and 30 days, the streak alert, the points by source, the quick tasks only mode, the streak restore helper, the restore text copy, the real calendar month sources, the real flat day count, the 1-day wording fixes, the goal milestone notes, the copy sources text, the small popup fixes, the repo agent loop with its learning memory and one line in the panel and popup, the repo agent learning round (header fix, gate refresh, context rates, recency, cooldown, explore and confidence), and the repo agent package round (extension manifest and zip check, CI workflow check and fix, README link fix, retry dampening, near-tie exploration, time-faded recency, win streaks, per-scope confidence and memory pruning)).

`tools/browser-check.mjs` runs the real userscript in headless Chromium against a local Rewards mock: two Daily set cards with a stale action id and a claim click flow. It needs Playwright and runs in the CI `browser` job. `tools/render.mjs` drives the userscript in headless Chromium against a local Bing replica (renders at 1920, 1440 and 390, RGB cycle, Earn-page full auto, Daily set cards and cleanup); it needs Playwright and is not part of the unit CI job.

## Notes and limits

- Automating searches is against the Microsoft Rewards terms (queries entered by a bot or macro are not eligible). Microsoft also applies an undocumented cooldown and can void points or suspend the account. Use it on an account you can afford to lose.
- The Daily set and claim flow were tested live on the owner's account (2.34.0 onwards, 3/3 and +30 points; screenshot `docs/renders/real-account-3of3-2026-12-20.png` and the 2.38.0 run). The work-tab search loop was tested headless against a local Bing copy (5/5 searches in one reused tab, 70 s with the default 8-16 s pacing, and with the first search page forced to fail). The 2.43.0 hidden-frame search path has offline unit tests only. It was not run on live Bing. Not every market or locale is tested: the file passes `node --check`, and the DOM selectors (`#b_results .b_algo`, `#sb_form_q`) follow current Bing markup but can change.
- Bing mobile layouts use a different results selector; the script accepts a results page after 15 s even without the desktop selector so the run never hangs, but that search may not be credited.
- Icons are inline SVG, styles live inside a Shadow DOM so Bing CSS cannot leak in, and the panel never uses `innerHTML` (Bing uses Trusted Types).
- The background work tab uses `GM_openInTab` (Tampermonkey grant). There is no popup fallback, so a manager without that grant skips the tab. The hidden-frame search path needs no extra permission.

## License and security

MIT, see [LICENSE](LICENSE). Not affiliated with Microsoft. Report a security problem through the private advisory flow in [SECURITY.md](SECURITY.md); do not open a public issue. Research notes for every round from 2.40.0 to 3.53.0 live under [`docs/research/`](docs/research/).
