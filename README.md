# Rewards Automator

[![Download the latest release](https://img.shields.io/badge/%E2%AC%87%20Download-rewards--automator.user.js-d8a33c?style=for-the-badge)](https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js)

Tampermonkey script for **Microsoft Rewards on full auto and invisible**. It starts by itself on every Bing and Rewards tab (Earn, Dashboard, Redeem, About, Refer and Earn, Sweepstakes). It does the Daily set (quiz, poll, explore), More activities, punch card steps, Explore on Bing cards, Visual Search, claims and the daily searches with **no tab and no frame**: the script sends the search page and the page's own report calls in the background (2.58.0). It stops only at a captcha, then retries by itself. No Start button, no popup, no sound. A small floating `Rewards` chip is always on the page, and the panel opens by itself on Rewards pages. Built for the 2026-11 Rewards site (`/earn`, Next.js RSC payload, points counters).

```
rewards-automator.user.js   single file, no dependencies, installable as-is
```

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) in Edge, Chrome or Firefox.
2. Open the Tampermonkey dashboard -> **Create a new script**.
3. Replace the template with the contents of `rewards-automator.user.js` and save (Ctrl+S).
   Or open the raw `.user.js` URL in the browser and Tampermonkey asks to install it.
4. Open any Bing or Microsoft Rewards page (`bing.com`, `rewards.bing.com`, `rewards.microsoft.com`) while signed in to the account that has Rewards. Auto starts by itself: no click needed.

The UI is easy to see. A small floating `Rewards` chip is always on every Bing and Rewards page: it shows today's searches (`0/20`) and the goal percent. Click it to open the panel. On `rewards.bing.com` and `rewards.microsoft.com` the panel is open when the page loads. On Bing pages only the chip shows, so search pages stay clean. Click `–` in the panel header to close the panel back to the chip. Drag the panel by the header. The open or closed choice is saved. The Tampermonkey menu also has **Show panel (2.52.0)** and **Hide panel**.

## Panel

The card is dark by default ("midnight brass": deep blue-black surface, warm ivory text, one brass accent). The theme tokens live on the panel wrapper, so the floating chip and the card share the same colors. The layout is a lit hero card with a ring for today's searches and one chip per phase, a segmented mode picker, the Pause/Resume button, the status line, the goal card, a flat Today list with hairline dividers, and the Advanced extras below. A small pill in the header shows `AUTO ON`, `PAUSED` or `AUTO OFF` with a dot. Motion is 120-600 ms on opacity, transform and the ring only, and stops under `prefers-reduced-motion` (the RGB hue cycle keeps going while RGB is on).

| Control | What it does |
|---|---|
| **Desktop / Mobile / Both** | Which pass to run. `Both` runs the desktop count first, then the mobile count. |
| **Desktop**, **Mobile** | Searches per pass (0-100 each). Defaults: 5 desktop + 0 mobile. |
| **Min (ms)**, **Max (ms)** | Random wait between two searches. Defaults: 8000-16000 ms. Minimum 5000 ms. |
| **AUTO ON** | On by default: full auto. On any Bing or Microsoft Rewards tab the run starts by itself as soon as the live counters arrive, or after a 9 s grace period with the plain 20-search daily plan. The Daily set runs on its own even from Earn, Redeem, About, Refer and Earn or Sweepstakes. Auto keeps going while any task is open (searches, Daily set, More activities, punch cards, claims, goal cards) and stops at "Done for today" only when nothing is left. At most 6 starts per day. A verification pause clears itself after 10 minutes and retries. |
| **Pause auto / Resume auto** | The only main button. `Pause auto` stops the run and turns auto off; `Resume auto` turns it on again and starts at once. A finished day (nothing left to do) does not start again. |
| **rgb** | Real RGB accent. The `rgb` button moves the whole accent set through the hue wheel: a timer rewrites `--brass` every 90 ms (10 s per full turn), so the mark, buttons, borders, rail, goal bar and the chip move together. The button turns into a rainbow and reads `rgb on` while active. Remembered in `ra_rgb_v1`. The hue cycle keeps going under `prefers-reduced-motion: reduce`. |
| Stats pill | Live numbers from rewards.bing.com: `9,346 pts · today 120 · 10/200 · offers 110` (refreshed every 5 s). |
| **Goal box** | Account-based and live: pick a reward from your redemption catalog or set a custom goal. With no saved goal it picks one from the live catalog (the cheapest reward not yet affordable, else the cheapest) and saves it. Shows points you have, points you need, how many are missing, the percent with a bar, and the days left at your real daily pace. Advanced adds today · month · year (days recorded) · lifetime. |
| **Claim** | When the dashboard shows a "Ready to claim" card, the panel opens it if needed and clicks the page's own Claim button (at most once a minute). It reads the 2026 React Aria card (`button[data-rac]`, `img[alt]`, `aria-label`), says `no claim button found` when the panel has no CTA and `claim not confirmed` when the click did not register. A click the page accepted shows `claimed +N at HH:MM · balance X` and turns verified when the balance rises later. The status shows in Advanced (`5 pts ready to claim`, `claiming…`, `claimed +423 at 14:02 · balance 9,346 → 9,769`). |
| **Goal extras** | Points-toward-goal chart from the last 14 recorded days, a `price drop · <reward> 7,000 → 6,500 pts` line when a catalog reward gets cheaper, and a `retry claim` button. The goal line reads `5,654 pts to go · 9,346 of 15,000 pts · 62.3% · ~48 days at 120/day`. |
| Ring + rail + phase chips | A ring shows `done` and `of N` in the middle, with a percent pill, a progress rail and one chip per phase (`0/15`, done turns green). The ring and the rail move together. While a run is active the rail gets a short sheen and the ring a soft glow. |
| **More activities / Punch cards** | The Today checklist adds a `More activities 1/2` row and a `Punch cards 0/1` row. The list comes from the live `getuserinfo` API, or from the RSC offers of `/dashboard` and `/earn` when the API is gone (401 on the 2026-11 site). Safe urlreward cards are credited through the page's own `reportActivity` server action (More activities up to 6 per pass; punch card steps up to 2 cards and 4 steps per pass). Search tasks, claim cards, locked cards, promotional cards, zero-point cards and app install cards are skipped. Tried cards are remembered per Bing day. The plan line shows `1 more activity` / `1 punch card` while they are open. |
| **Explore on Bing** (2.61.0) | Each open card is reported through the flyout's own report endpoint (`POST /msrewards/api/v1/reportactivity` with the fresh hash from the flyout JSON), then opened once to activate it (the Bing homepage sends its own report), then searched with the right term from the community list of 41 cards (books, flights, weather, sports, movies, lyrics, stocks, ...), then verified. A card that does not move is marked tried for the day. Cards that say `Unlocks tomorrow` or that the flyout marks locked or done are skipped, and the live topics map to real searches (beauty, concerts, lyrics, cruises, internet, cell phone plans, rental cars). |
| **Visual Search** (2.52.0) | The `visualsearch_streak_activation_v2` offer is reported once through the server action, then the daily Visual Search card opens `bing.com/camera`, follows the sample image link (or the default sample image) and verifies the goal. The Visual Search streak decides if today is already done. 5 points a day. |
| **Streak chips** (2.52.0) | Advanced mode shows one compact row from the RSC streaks: `✓ search 3/7 · ○ daily set 5/7 · ○ visual 1/7`. A check means today is kept, a circle means it is still open. Simple stays clean. |
| **Star bonus** (2.60.0) | The 2026 monthly Star bonus from the flyout: `star 50/3,500` in the live numbers and a chip in Advanced, plus a `Star bonus` goal with the real progress in the Level up group. |
| **Stop when searches stop counting** (2.52.0) | Three credited searches in a row with fresh numbers and no move (points, search counter or today's points) stop the run and close the hidden worker. Auto tries again after 30 minutes. The status line says `Searches are not counting now. Auto tries again at HH:MM.` |
| **Worth, last run, debug** (2.51.0) | The goal box shows `≈ $8.50` next to your points, from the cheapest dollar reward in the live catalog. The Today section shows `last run: 20 searches · +60 pts · 6 min`, with a warn line when a run earned 0 points. Advanced adds one debug line: `debug · retries 0 · fail streak 0 · auto runs 1/6 · last 20 searches · +60 pts · stats api`. |
| **Streak and points left** (2.62.0) | The Today section shows `streak 12 days` from the live account. When the Bing day ends in 6 hours or less and today has no search yet, it reads `streak 12 days · at risk` in the warn color. After today's searches it reads `streak 12 days · kept today`. A second pill shows `~80 pts left today`: search points left, open More activities points, open Keep earning cards, open Explore cards and ready-to-claim points, from live numbers only. |
| **Bing sign-in bar** | Shown only when Bing search is signed out (or a run paused for that reason): `Bing search is signed out. Searches will not count.` with a **Sign in** button. The button goes to Bing sign in in this tab. After login the pause clears and auto starts again. |
| **Simple / Advanced** | Simple (default) shows only the basics: the ring with today's points (`Points today`, `10 of 200 pts`), the Start/Stop button (`Pause auto` / `Resume auto` / `Turn auto on`), one short status line (`Searching…`, `Not searching`, `Paused`, `Working…`, `Done for today`) and the goal (name, `5,654 pts to go`, progress bar). Advanced adds the Today list, the daily set chips, the reset countdown, the update note, the percent chip, the AUTO pill, the claim chip, the goal details and form, the live stats, the last 7 days strip, the settings grid (`Desktop`, `Mobile`, `Min (ms)`, `Max (ms)`) and the auto toggles. The choice is remembered. |
| **Goals list** (2.62.0) | The Today list shows every goal: the `/earn` sections (Streaks, Explore on Bing, Level up, Quests, Keep earning) with clean titles, real progress and status, plus the Daily set, the streaks, the stamp bonus, the streak bonus, the Star bonus, the Keep earning cards and the Level up tasks from the flyout. A small group label marks each section, the flyout lock state marks locked Explore cards as locked, Keep earning promo cards without points are skipped, and a streak card with no day count gets its progress from the streak data. The `hide goals` button hides the list; `show goals (N)` brings it back. The choice is saved in `showGoals`. |
| **Invisible searches** (2.58.0) | Each search is a background request: `GET /search?q=...&form=QBLH` with the account cookies, then the page's own `ncheader` and `reportActivity` calls with the page `IG`. No tab, no frame, no window, no page change. The hidden frame and the background work tab stay as fallbacks. |
| **update vX.Y.Z** | Shown only when GitHub has a newer release: one short changelog line and a download link. Tampermonkey updates the script by itself from `@updateURL`/`@downloadURL`, which point at the latest GitHub release asset. The button is a safe fallback: it downloads the tag-pinned file, checks it against that tag's `SHA256SUMS.txt`, checks the `@version` inside the file, and only then opens Tampermonkey's install page. A bad file is refused. Settings, goal, history and the claim log stay in `GM_setValue`, so the update keeps them. Hidden when the account is up to date or the check failed. |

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
- **Mobile pass.** A userscript cannot change the browser User-Agent. The mobile pass uses Bing's mobile form parameter (`form=QBLH`); since 2026 the PC and mobile buckets are usually merged, so normal searches cover the daily cap. For a separate mobile bucket in a market that still has one, pair the script with a User-Agent switcher extension and run the Mobile mode.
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

## What 2.62.0 changes

- **Keep earning cards on every page.** The flyout JSON has the Keep earning cards (`type: "urlreward"`, `max`, `complete`, `title`, `offerid`): the same cards the `/earn` page shows in the Keep earning section. `flyoutMoreOffers` reads them (the Daily set, Explore, Star bonus, punch cards, hidden, zero-point and redeem cards are skipped), `flyoutStatsFrom` stores them as `moreOffers`, and the goals list shows them in a `Keep earning` group on Bing pages too. A page goal with the same title and points wins, so nothing shows twice on `/earn`. Live check: 10 open cards worth 100 points.
- **Points left today counts the Keep earning cards.** `pointsLeftToday` adds the open Keep earning points, and the plan line adds `N keep earning cards` (`135 pts left · 27 searches · 2 daily set cards · 4 keep earning cards`).
- **Level up tasks from the flyout.** `level_info` carries the six Level up tasks in its `hva_*` fields (Daily Set streak 5/7, Bing search streak 1/7, Bing app streak 0/7, default search 0/14, Xbox Game Pass 0/1, Xbox Mastercard 0/1). `flyoutLevelTasks` reads them, the goals list shows them in the `Level up` group with real progress, and a page goal with the same title gets the progress filled on `/earn`.
- **The Daily set follows the Bing day.** `flyoutTodaySlash` used the local date, so in a timezone ahead of Pacific (2 AM Central rollover) the panel picked the next day's Daily set cards between midnight and the rollover and showed the set as open when it was done. It now uses the Pacific Bing day (`dailyDayKey`).
- **Streak protection used up is not a warning.** When the flyout has the `HVA_StreakProtectionUsedUp` card, `flyoutProtection` marks `usedUp: true` and Advanced shows a neutral `protection used up` chip instead of the wrong `protection off` warning ("turn it on in the Rewards app").
- **Done for today means the run's work is done.** `dayWorkLeft` no longer counts multi-day progress goals (streaks, stamps, streak bonus, star bonus, level tasks, keep earning cards) as work left, so the status line says `Done for today` when searches, Daily set and Explore cards are done instead of `Still to do: Bing App Streak, Edge Browsing Streak, ...`.
- **Tests:** 400 checks (10 new in `tests/round262.test.js`). Offline only. Research: `docs/research/round-2.62.0.md`.

## What 2.61.0 changes

- **Simple mode is simple now.** Simple shows only four things: points today (the ring), how much is left for the goal, the Start/Stop button and the status line (searching or not). The Today box (plan line, daily set chips, goal list), the reset countdown, the update note, the percent chip, the AUTO pill, the claim chip, the goal sub line and the goal form are Advanced only. The goal box is plain text in Simple (goal name, big points to go, progress bar). The status line in Simple is one short line: `Searching…`, `Not searching`, `Paused`, `Working…`, `Done for today` or `Searches are not counting now.` Advanced keeps the full text and the extra warning.
- **Explore on Bing cards now really finish.** The old flow reported the card through the Next.js server action, which answers `1:false`, so the card never started. The flyout page starts a card with `POST https://www.bing.com/msrewards/api/v1/reportactivity` and the fresh `hash` from the flyout JSON (`flyoutResult.exploreOnBingPromotions`). `flyoutExploreReport` reads those cards, `reportFlyoutActivity` sends the report (through `GM_xmlhttpRequest`, so it works from `rewards.bing.com` too), `exploreReportFor` matches the page card by title, and `tickExplore` uses it first. The old server action stays as fallback. Live check: the beauty card went 10/10 (+10 points), the cell phone plans card went 10/10 (+15 points with the search), the cruises card started (`isInProgress`).
- **The worker waits for the page reports.** The Bing homepage sends its own `reportActivity` call about 1 s after load, and the search page sends its `rdr=1` report about 2.4 s after load. The worker now waits 4 s on the card page before it opens the search page, and it stays on the search page at least 3.5 s after the results show up, so both reports land and the card gets credited.
- **Explore cards from the flyout report in the goals and the todo list.** `exploreTodo` and `goalsForDisplay` also read `exploreReport.cards` when `exploreCards` is missing, so the lock state and the done state work from either flyout list.
- **The Explore worker is not closed by the Daily set check.** `maybeDailySet` closed any daily-only worker as soon as the Daily set was finished, so the Explore worker was closed right after it opened. It now keeps the worker open while an Explore card or a Visual Search step runs.
- **A daily-only worker never turns into a search run.** The BroadcastChannel `ping` handler set `running = true` on any work tab, so a queued ping could turn the Explore worker into a normal search run. It now skips a daily-only worker.
- **The Explore worker goes to `/earn`.** The 2026-11 `/dashboard` page has no Explore cards (the cards live on `/earn`), so the worker landed on a page with nothing to do and closed itself. `maybeExploreCards` now opens the worker at `/earn?ra=work`, `tickExplore` goes to `/earn?ra=work` when it lands on `/dashboard` with no cards, and it waits for the live flyout numbers before it picks a card (so a done or locked card is never picked from the page alone).
- **Tests:** 390 checks (10 new in `tests/round261.test.js`). Offline only. Research: `docs/research/round-2.61.0.md`.

## What 2.60.0 changes

- **Star bonus in the panel.** The 2026 Rewards program pays a monthly Star bonus (up to 3,500 points for Gold) for genuine searches. The flyout card `Restructure_Weekly_Bonus_Flyout_HVA` carries the live progress (`50` of `3500`). `flyoutStarBonus` reads it, the goals list shows a `Star bonus` goal with the real progress in the Level up group, and Advanced shows a `star 50/3,500` chip and a `star 50/3,500` line in the live numbers.
- **Locked Explore cards show as locked in the goals list.** The `/earn` Explore card text does not say `Unlocks tomorrow` (the label is not in the card text), so the 4 locked cards showed as open work in the goals list. `goalsForDisplay` now applies the flyout lock state (`is_unlocked`, `complete`) to a page goal with the same title: locked cards show as locked, done cards as done.
- **Keep earning shows only real goals.** The Keep earning section also lists promo cards (the prize drop, bonus entries) with no points and no progress. `readEarnGoals` skips them, so the goals list keeps only cards with points or progress.
- **Streak goals get their day count.** A page streak card with no day count (`Edge Browsing Streak` says `How to activate`) now gets the progress and the prize from the streak data (`0/7`, `120 pts`).
- **The plan line lists the open Explore cards.** `planActions` adds `N explore cards` when the flyout has open Explore cards, so Simple shows them in today's plan (`45 pts left · 9 searches · 4 explore cards`).
- **Quest steps the server says no to are not asked again every 45 s.** The live quest tasks are visit tasks: the server action answers `1:false`. The script retried every 45 s. Now a real `false` answer marks the step tried for the day (a network error still keeps it for the next pass).
- **Streak bonus stays in the Streaks group.** The Streak bonus goal now sits right after the other Streaks goals, so the group label does not repeat at the end of the list.
- **Tests:** 379 checks (5 new in `tests/round260.test.js`). Offline only. Research: `docs/research/round-2.60.0.md`.

## What 2.59.0 changes

- **Auto keeps full speed in a hidden tab.** Chrome slows `setInterval` in a hidden tab to once a minute after 5 minutes. A tiny Web Worker timer (not throttled) now drives the 1 s tick, the watchdog, the 5 s stats refresh and the auto check. When a Worker is blocked or missing, the plain intervals stay as the fallback.
- **Explore on Bing skips the cards that unlock tomorrow.** The live `/earn` page shows 4 of 8 Explore cards with `Unlocks tomorrow`; the script read them as open work. `exploreCardInfo` now skips them, and the flyout Explore cards (`is_unlocked`, `isInProgress`, `complete`) decide too: a locked or done card is never work.
- **Explore on Bing searches the right topic.** New rules map the live cards to real searches: beauty → `best beauty products`, concerts → `concert tickets near me`, lyrics → `popular song lyrics`, cruises → `cruise deals and locations`, internet → `internet plans near me`, cell phone plans → `cell phone plans`, rental cars → `deals on cars`. The generic `plans` word in the insurance rule no longer steals the internet card.
- **Explore on Bing cards in the goals on every page.** `flyoutExploreOffers` reads the 8 flyout cards (clean title, real description, search hint, lock state). `goalsForDisplay` adds them when the page has no goal card for them (Bing pages), and `pointsLeftToday` counts the open ones.
- **Unlocked offers are not locked.** The 2026-12 `/earn` offers carry `isLocked` / `isUnlocked`. `WW_Rewards_locked_level2_...` with `isLocked: false` and `isUnlocked: true` is open for this account; `parseOffersRsc` now trusts the flags first and keeps the id rule only when the flags are missing.
- **Goals list with group labels.** The Today list shows a small group label when the group changes (`Streaks`, `Explore on Bing`, `Level up`, `Quests`, `Keep earning`), so 40+ goals stay easy to read.
- **Tests:** 374 checks (7 new in `tests/round259.test.js`). Offline only. Research: `docs/research/round-2.59.0.md`.

## What 2.58.0 changes

- **Searches are invisible and really count.** The default search runner is a background HTTP request: `GET https://www.bing.com/search?q=<query>&form=QBLH` with the account cookies, read the page `IG`, then post the same two calls the Bing page sends (`/rewardsapp/ncheader` with `wb=1` and `/rewardsapp/reportActivity` with the search URL). No tab, no frame, no window, no page change. Live check: each search moved the account counter by 5 points. The hidden frame and the background work tab stay as fallbacks after two failed steps. `@connect www.bing.com` is added for Rewards pages.
- **Auto no longer stops itself for nothing.** Empty lists (`activities: []`, `goals: []`) never mark the stats fresh now, so the no-credit check sees real numbers. A credit that shows up late is not a miss: the check waits for a stats read taken after a 2.5 s grace window (`CREDIT_GRACE_MS`), and a read inside the window asks for a fresh read instead of counting a miss.
- **The page copy from load time never wins over live numbers.** On `/earn` the `pointsCounters` block in the HTML is the copy from page load. After a search the page read still said 75/200 while the flyout said 95/200, and the 5 s page read overwrote the fresh flyout numbers. Now the page read marks the keys from that copy (`rscKeys`), `mergeStats` keeps a `liveAt` time per key, the copy never overwrites a live value, and the no-credit check only counts a live read. Live check on `/earn`: 5 searches in 30 s, balance 10,749 → 10,764, today 155 → 170, desktop 105 → 120, no miss, no frame, no worker tab.
- **The real numbers on every page.** `readSearchCounter` no longer reads `Bing Search Streak Day 1 of 7` as the desktop counter. `parsePointsCounters` reads the real balance as points and `totalPoints` as today. The flyout endpoint now runs on `rewards.bing.com` too. `SearchMultiplier` doubles the daily cap (200 vs 100), not the points each search pays: each search adds 5 points. `claimable` is 0 when the flyout says `No Points Claim Data`.
- **No worker tab when there is nothing to do.** On a Bing page the Daily set worker waits for the live numbers first: when the flyout says 3/3 done and nothing to claim, no worker tab opens and auto is not blocked. `maybeClaimWorker` waits for the live numbers too. The Daily set status line only shows for a real Daily set worker.
- **Every goal, clean.** `readEarnGoals` reads the live `/earn` sections (Streaks, Explore on Bing, Level up, Quests, Keep earning) card by card: clean titles, real progress (`1/6 tasks`, `Day 1 of 7`, `Search: 1/1`, stamp bar) and real status. The plain text parser is skipped when the sections give goals, so no junk goal gets in. Live check: 44 clean goals instead of 11 junk ones.
- **All the goals in the panel.** `goalsForDisplay` adds the streaks (RSC streaks or the flyout check-in partners), the stamp bonus and the streak bonus, and skips a flyout streak when the page card already shows it. `planActions` keeps grouped goals out of the plan line.
- **Goals are optional.** The Today header has a `hide goals` button (`show goals (N)` when hidden); the choice is saved in `showGoals`. Simple hides the goal box until a goal is set, so Simple stays clean.
- **Tests:** 367 checks (16 new in `tests/round258.test.js`). Offline only. Research: `docs/research/round-2.58.0.md`.

## What 2.57.0 changes

- **The goal you set on the Rewards site now shows in the panel.** `parseSiteGoal` reads the `RedeemGoalCard` payload from the redeem page (SKU, reward name, balance, price). `applySiteGoal` fills an empty goal or replaces the auto-picked one; a goal picked by hand or a custom goal always wins. `fetchSiteGoal` runs every 30 minutes on Bing and Rewards pages, checks the balance matches the account, and reads the redeem page itself when you are on it. The site goal SKU matches the flyout catalog item, so the price follows the live catalog.
- **The flyout catalog shows real reward names.** The flyout items carry the name in `attributes.title` and the SKU in `name`; 2.56.0 read `name` as the title, so the goal picker on Bing pages showed product IDs. `catalogItemsFrom` now reads `attributes.title` / `english_title`, keeps the SKU as the id, skips sweepstakes (`isWinnerItem`), hidden items, non-Shop items and `{0}` custom amount templates, and keeps the exact points-per-currency ratio.
- **Doubled search promos plan the right number of searches.** `flyoutSearchProgress` reads `SearchMultiplier` (for example `2` during a limited-time promo) and `flyoutStatsFrom` raises `pointsPerSearch` by the multiplier.
- **Daily set cards on Bing pages.** `flyoutDailySet` returns `pointsLeft` and `cards`; the Today list shows the cards on Bing pages when the page has none, and `pointsLeftToday` adds the Daily set points left to the `~N pts left today` pill.
- **Streak protection off warning.** When the `StreakProtection` card says the toggle is off, Advanced shows a `protection off` chip in the warn color. The card also carries the real streak in days (`streakCount`), which fills the `streak N days` line when the page has no streak number, and `isTodayStreakComplete` marks the streak as kept today.
- **Check-in partners in a useful order.** Enabled ladders come first, then the ones done on Bing itself (search, daily set, app, Edge), then the rest in Bing's order.
- **Worth line in every market.** `catalogDollarRate` uses the exact conversion ratio from the flyout catalog when present and the currency from the reward title (`≈ MXN 100.02`), and keeps the old title parsing as fallback.
- **Tests:** 351 checks (10 new in `tests/round257.test.js`). Offline only. Research: `docs/research/round-2.57.0.md`.

## What 2.56.0 changes

- **Live numbers on Bing pages from the flyout endpoint.** The Bing header flyout calls `www.bing.com/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards` (same-origin, no extra grant). The script reads that JSON on Bing pages: balance, search progress, Daily set, today's points (`level_info.todays_points`), claimable points (`claimable_points_breakdown`), points per search, the tier, the level progress and the redemption catalog. `fetchFlyoutStats` runs on Bing pages every 15 s and merges the numbers like any other live source.
- **Stamps, streak protection and streak bonus.** The flyout's `daily_checkin` promotion carries the stamp puzzle (`activityProgress` / `activity_max` / `point_max`, e.g. `stamps 10/12 · 1,000 pts`), `StreakProtection` carries the days left (`protection 14 days`) and `streakbonus` carries the running bonus (`streak bonus 4/7 · 105 pts`). Advanced shows them as chips next to the streak chips; Simple stays clean.
- **Daily check-in partners as streak chips.** When the RSC payload has no streak list, the flyout's `daily_checkin` partners (search, daily set, app, Edge, new tab, Outlook, visual) fill the same chips with step/total and the prize in the title.
- **Level progress in the debug line.** Advanced shows `level 620/500` from `level_info`.
- **Tests:** 341 checks (8 new in `tests/round256.test.js`). Offline only. Research: `docs/research/round-2.56.0.md`.

## What 2.55.0 changes

- **Rewards tier in the panel.** The 2026 program has three levels: Member, Silver and Gold. `tierOf` and `parseLevelInfo` read `levelInfo.activeLevel` (or `userStatus.level`) from the payload and the API, and `parseRewardsText` reads `Silver benefits through ...` from the page text. Advanced shows `tier Silver` in the live line and the debug line. Simple stays clean.
- **Level-locked cards are skipped.** A card locked by level (`locked_levelN` in the id, `exclusiveLockedFeatureStatus: locked`, `unlockCriteria: newLevel...` or `promotionType: contentaccess`) is never work: More activities, punch cards, Explore on Bing and the Visual Search activation skip it, and the punch card count no longer counts locked cards. A goal card that says `Locked` or `Unlock at Silver` shows as locked and is not counted as work left.
- **Visual Search fallback through kblob.** When the camera page has no sample image link, the worker posts the same kblob form the camera page sends (`/images/kblob?iss=sbi&form=SBIHMP&sbisrc=UrlPaste&vsimg=...`) and opens the visual search URL with its `bcid`. If Bing does not answer with a `bcid`, the old sample template is used.
- **Stamp hint on the streak chips.** The streak chip title says `stamp in N days` (or `stamp earned`) next to the day count.
- **Tests:** 333 checks (10 new in `tests/round255.test.js`). Offline only. Research: `docs/research/round-2.55.0.md`.

## What 2.54.0 changes

- **No-credit stop works for real.** Every live stats read now moves `stats.at`, even when the numbers are the same. The no-credit check waits for a read newer than the pending search, so a stale read never counts as "no move". Three credited searches in a row with fresh numbers and no move stop the run and auto tries again after 30 minutes.
- **Claims are verified, not guessed.** A claim is verified only when the balance rise matches the pending points, or covers them and the claimable counter went down. A click alone is a sent claim (`sent: true`): the panel says `claim sent` or `claim not confirmed` until the numbers confirm it. `claimCardInfo` stops at the card and never reads a list or page number. The claim server action tries `/dashboard` and `/earn` and posts to the route that worked.
- **The catalog refreshes every 6 hours.** `fetchCatalog` reloads a catalog older than 6 hours (5 minute throttle). The price drop note expires after 7 days.
- **The Daily set and the auto caps follow the Bing day.** `dailySetToday`, the rollover, the 6 auto starts, the goal push and the fallback plan use `dailyDayKey()` (Pacific). The rollover clears the day stats: More activities, punch cards, Explore, Visual Search, streaks, goals, activities and claimable.
- **Punch cards, quests and goals read right.** Children link to their own parent by stem or payload link, never every child to every parent. `questsFromHtml` accepts only real `ENUS_pcparent_...` ids. `goalStatusOf` reads "not completed" as pending and "claimed" as done. `parseGoalsFromText` reads the Mobile search goal. `dailySetCardsFromLinks` reads points only from a points label or a bare badge number.
- **One worker, no stuck tasks.** `resumeAuto` checks the shared ping before starting. A stale Explore card or Visual Search stage (older than 5 minutes) is dropped and retried. Explore and Visual Search mark done only with proof. `lastRunInfo` reads the last run, not the day max. `tried` lists mark only credited tasks. An empty API list falls back to the RSC offers.
- **Update checks are safe.** The raw fallback checks the release tag exists before showing an update. The changelog link always verifies the download (SHA-256 and version).
- **Small UX fixes.** The ring, the chip badge and the paused status use whichever counters exist. The main button says `Turn auto on` when auto is off. `readRewardsFromPage` keeps the parsed today value. `adoptWorkTab` sets `window.name = WORK_NAME`. The done status uses the ok tone.
- **Tests:** 323 checks (22 new in `tests/round254.test.js`). Offline only. Review: HOME-120. Research: `docs/research/round-2.54.0.md`.

## What 2.53.0 changes

- **The counter shows real points.** The hero ring shows the real daily points from the live counters: `65` / `of 200 pts` / `33%`, not `20/20` planned searches. The label reads `Points today`. When the counters are missing it falls back to the planned searches. The phase chips in Advanced show `Desktop 65/200` and `Mobile 0/0`.
- **Points left in the plan and the status line.** The plan line starts with `135 pts left · 27 searches · ...`. The status line says `Starting automatically: 135 pts left (27 searches).` and while running `Searching… 135 pts left · 12/27 done.` or `Next search in 0:08 · 135 pts left · 12/27 done.`
- **Auto keeps going until the daily cap.** `autoStartPlan` no longer caps the plan at 20 searches: it plans every search the live counters still miss (65 of 200 pts = 27 searches, 0 of 200 = 40 searches), up to 100 per phase. The fallback plan (no live numbers) is 40 searches. The old "above the usual daily cap" warning is now `More searches than you need today (N left). Extra searches may not count.`
- **Simpler Simple mode.** Simple hides the mode picker, the phase chips, the RGB button, the streak and points pills, the last run line, the goal list and the worth line. Simple shows: header, ring with real points, Pause auto, status, goal (name, bar, main line, claim), Today (plan line + daily set chips), reset line, update card and footer. Advanced keeps everything.
- **Tests:** 301 checks (7 new in `tests/round253.test.js`). Offline only. Research: `docs/research/round-2.53.0.md`.

## What 2.52.0 changes

- **Streaks from the new payload.** `parseStreaksRsc` reads every streak object in the RSC payload (`partner`, `completedDays`, `totalDays`, `currentDay`, `isCurrentDayCompleted`, `dailyPoints`). Advanced mode adds one compact row of chips under the last run line: `✓ search 3/7 · ○ daily set 5/7 · ○ visual 1/7`. A check means today is kept, a circle means it is still open. Simple stays clean and fits the screen.
- **Stop when searches stop counting.** After each credited search the script compares the live numbers with the start of the run. Three credited searches in a row with fresh numbers and no move (points, search counter or today's points) stop the run, close the hidden worker and let auto try again after 30 minutes. The status line says `Searches are not counting now. Auto tries again at HH:MM.` in the warn color.
- **Explore on Bing activation fixed.** Each Explore card is reported through the page's own `reportActivity` server action first (same call the Rewards page makes), then the card opens and the mapped search term runs. The card is matched to its RSC offer by title.
- **Visual Search activation fixed.** The `visualsearch_streak_activation_v2` offer is reported once through the server action before the camera page opens. The Visual Search streak in the payload is now the source of truth for "done today".
- **Quests from links and ids.** Punch card parents are also found from `/earn/quest/<id>` links, `"id":"quest_<id>"` and any `pcparent` id in the page, with the title, points and done state read from the text next to the link. Search quota steps (a search step worth more than 1 point) and reward steps are skipped.
- **Search report matches the real page.** The credit report now sends the same shape the real Bing results page sends: `ncheader?ver=78994489&IID=SERP.5050` with body `wb=1`, then `reportActivity?IID=SERP.5060&...&ra=work` with the search URL in the body.
- **Long-tail human delay.** The wait between searches is no longer flat: most waits are short and some are long, all inside Min/Max.
- **Tests:** 294 checks (12 new in `tests/round252.test.js`). Offline only. Research: `docs/research/round-2.52.0.md`.

## What 2.51.0 changes

- **The counters are points, not searches.** `Desktop 20/30` is 20 of 30 points. At 5 points per search that is 2 searches left, not 10. `searchesLeft`, the plan and the status line convert points to searches with `pointsPerSearch` (5 by default, read from the page when it says `N points per search`). Auto no longer plans 20 searches when only 2 are left.
- **The /earn page is the dashboard now.** The 2026-11 site moved the dashboard to `/earn` and removed `section#dailyset`. `/earn` now counts as the dashboard, so the Daily set, More activities, punch cards, claims and the RSC payload pass run there.
- **Daily set from the new payload.** `parseDailySetRsc` reads `dailySetItems` (and `dailySetPromotions`) with offerId, hash, title, points and state. Every card counts: Wrapped quiz, Test your smarts, Warpspeed quiz, This or that, Daily poll. The old `Gamification_DailySet_*` regex stays as fallback. The panel chips and the worker fallback read the same list, and new card titles are recognized with or without a trailing `pending` / `done` / `N answers`.
- **Server action fixed for the new site.** The Daily set action body now sends `isPromotional: "$undefined"` like the page does, tries `/dashboard` then `/earn`, and reads the RSC answer (`0:{"a":"$@1"}` → `1:true`). A stale action still gets one fresh id and one retry.
- **Search credit report.** After a search page loads, the script reads the page `IG` and sends the same two same-origin requests the Rewards header script uses (`/rewardsapp/ncheader` and `/rewardsapp/reportActivity`). A hidden tab or frame now credits like a normal search. One report per query per 15 s.
- **RSC counters when the DOM has none.** `parsePointsCounters` reads `pointsCounters` (`pc`, `mobile`, `dailyOffer`, `totalPoints`), `balance` and `combinedSearch` from the RSC payload. The page reader and the flight reader use it when the labels are missing or still painting.
- **More activities and punch cards without the old API.** `/api/getuserinfo` answers 401 on the 2026-11 site. Both passes now read the offers from the RSC payload of `/dashboard` and `/earn` (`bonusOffersFromRsc`, `punchCardsFromOffers`) and no longer wait for the dead API list. The panel counts come from the same offers.
- **Explore on Bing cards.** Each card is opened once to activate it, then searched with the right term from the community list of 41 cards (books, flights, weather, sports, movies, lyrics, stocks, ...), then verified. A card that does not move is marked tried for the day.
- **Visual Search.** The daily Visual Search card opens `bing.com/camera`, follows the sample image link (or the default sample image) and verifies the goal. 5 points a day.
- **Points worth in dollars.** The goal box shows `≈ $8.50` next to your points, from the cheapest dollar reward in the live catalog (USD, GBP, EUR).
- **Last run summary.** The Today section shows `last run: 20 searches · +60 pts · 6 min`. A run that earned 0 points shows a warn line: `searches may not be counting`.
- **Advanced debug line.** Advanced mode adds one small line: `debug · retries 0 · fail streak 0 · auto runs 1/6 · last 20 searches · +60 pts · stats api`. Simple stays clean.
- **Tests:** 282 checks (18 in `tests/round251.test.js`). Offline only. Research: `docs/research/round-2.51.0.md`.

## What 2.50.0 changes

- **Auto keeps going while work is left.** "Done for today" shows only when nothing is left. A finished run no longer stops auto when searches, Daily set cards, More activities, punch cards, claims or goal cards (Explore on Bing, Wrapped quiz, Test your smarts, Default search) are still open. Auto starts again after the cooldown, at most 6 starts per day.
- **Real task detection.** The page reader handles curly apostrophes (`Today’s points 65`), the 2026 labels `Searches today 28 of 90`, `Desktop 28/30` and `Mobile 0/0`, and every goal card on the page, known or new. The search counter reader no longer picks `Explore on Bing 0/40` as the search counter.
- **Search goals get a real push.** A pending `Default search` or `Explore on Bing` card with any progress shape plans up to 20 searches, capped at the daily ceiling.
- **Status line tells the truth.** When searches are done but tasks are open it says `Still to do: Explore on Bing, Wrapped quiz, Test your smarts (+1 more).` instead of "Done for today".
- **Claim status.** A claim the page accepted shows `claimed +N at HH:MM · balance X` instead of `claim not confirmed`. The record turns verified when the balance rises later. A balance that did not move yet shows one number, not `X → X`.
- **RGB works.** The fixed violet under reduced motion is gone. When RGB is on, the hue always cycles on the card and the chip, and the `rgb on` button shows a rainbow. The chip now shares the midnight-brass theme with the card.
- **Panel refresh.** New order: hero ring and phase chips, mode picker, Pause/Resume, status, goal card, Today list, then the Advanced extras. Bigger type, one lit hero card, flat Today rows, a segmented mode picker, clear states, and the Simple view fits a 1440x900 screen with the update card open.
- **Tests:** 264 checks (13 new in `tests/round250.test.js`). `tools/render.mjs` checks the chip colors and the panel fit. Research: `docs/research/round-2.50.0.md`.

## What 2.49.0 changes

- **Fresh queries from Bing suggestions.** The script asks Bing autosuggest (`api.bing.com/osjson.aspx`) for related queries in the background. New queries go into a small queue (up to 24) and are used before the built-in list. The call never blocks a search: if it fails or is slow, the built-in list is used. The queue skips queries already used today and drops links, short junk and duplicates.
- **Spanish queries for Spanish browsers.** When the browser language starts with `es`, the script uses a Spanish topic list (120+ queries) instead of the English one. English stays the default.
- **Streak pill and "at risk" warning.** The Today section shows `streak 12 days` from the live account. When the Bing day ends in 6 hours or less and today has no search yet, it reads `streak 12 days · at risk` in the warn color. After today's searches it reads `streak 12 days · kept today`.
- **Points left today.** A small pill shows `~80 pts left today`: search points left, open More activities points and ready-to-claim points, from live numbers only. It hides when there is nothing left or no data.
- **Status line tells the truth after a finished day.** When the day is done and the live counters still show searches left (lagging counters or a search that did not credit), the status line now says `Done for today. Next run starts after reset.` instead of `Starting automatically on this tab: N searches left.` It also says `Searches done. Daily set still to do.` when the Daily set is pending and `Daily set: working in the hidden tab…` while the hidden worker runs.
- **Resume auto never restarts a finished day.** `resumeAuto()` now checks `dailyDoneToday()` before the fallback start, so a finished day does not run again after Pause/Resume.
- **Docs in simple English.** README top sections, this changelog and the research note use short, easy sentences. The README now matches the code: the autosuggest call is real again.
- **Tests:** 251 checks (12 new in `tests/round249.test.js`). Offline only. Research: `docs/research/round-2.49.0.md`.

## What 2.48.0 changes

- **The UI is easy to see now.** A small floating `Rewards` chip is always on every Bing and Rewards page. It shows today's searches (`0/20`) and the goal percent. Click it to open the panel. Click `–` in the panel header to close the panel back to the chip.
- **The panel opens by itself on Rewards pages.** On `rewards.bing.com` and `rewards.microsoft.com` the full panel is open when the page loads. On Bing pages only the chip shows, so search pages stay clean. Full auto still runs by itself with no popups, no sounds and no new tabs.
- **Open or close is saved.** `panelOpen` stores `null` (auto: open on Rewards, chip on Bing), `true` (open) or `false` (closed to the chip). Old `panelHidden` values move over: an old open panel stays open, an old minimized panel stays minimized, and the old hidden default becomes auto.
- **Menu commands.** **Show panel (2.48.0)** opens the panel and **Hide panel** closes it to the chip. The chip stays visible.
- **Panel stays on top.** The host resets page styles (`all: initial`) and keeps `z-index: 2147483647`, so loud Rewards CSS does not move, shrink or hide the panel.
- **Tests:** 239 checks (7 new in `tests/round248.test.js`). `tools/render.mjs` checks the chip on Bing, the open panel on Rewards, minimize and reopen, the search-page fold, and a loud CSS page in headless Chromium. New renders: `docs/renders/panel-bing-chip-1440x900.png`, `docs/renders/panel-bing-open-1440x900.png`, `docs/renders/panel-rewards-chip-1440x900.png`, `docs/renders/panel-rewards-loud-css-1440x900.png`. Research: `docs/research/round-2.48.0.md`.

## What 2.47.0 changes

- **Action id stays fresh across site builds.** Next.js changes server action ids on every build. The script now stores the action id with the build id in `ra_reportAction_v1`. It reads the build id from the dashboard HTML and gets a new id when the build changes. Old plain id values still load.
- **Stale action retry.** If a report call gets `Failed to find Server Action` or a 404, the script clears the cached id, reads the new id from the page chunks, and retries the card once. If the id is still stale, the pass stops. More activities and punch card steps are not marked tried, so the next pass can retry them.
- **Daily set finish saved on the live state.** A tick can pull a fresh state while the Daily set pass waits on the network. The finish block now reads today's set again, so the finished flag and the done list are saved.
- **Browser check in CI.** New `tools/browser-check.mjs` runs the real userscript in headless Chromium against a local Rewards mock. It checks the stale action retry for two Daily set cards and the claim click flow. The new `browser` job in `.github/workflows/check.yml` installs Playwright 1.66.1 and Chromium and runs it. No account, no network.
- **Tests:** 232 checks (9 new in `tests/round247.test.js`). Offline only. Research: `docs/research/round-2.47.0.md`.

## What 2.46.0 changes

- **More activities are done for you.** The live `getuserinfo` payload lists the dashboard's "More activities" cards under `dashboard.morePromotions`. The dashboard payload has each card's hash. The script reads both and reports every safe card through the same `reportActivity` server action the Daily set uses. It skips search tasks, punch cards, claim cards, locked cards, promotional cards, zero-point cards and app install cards. At most 6 cards per pass, 1.2 s apart. A tried list per Bing day stops retries. The payload is read again to confirm. The Today checklist gets a `More activities 1/2` row.
- **Punch card steps.** The live list also carries `dashboard.punchCards`. For each open card the script opens `/earn/quest/<id>`, reads the step hashes and reports the safe `pcchild` steps with the quest route tree. Search-quota steps and claim steps are skipped. At most 2 cards and 4 steps per pass. The Today checklist gets a `Punch cards 0/1` row.
- **Bing sign-in check.** Bing can be signed out while `rewards.bing.com` is still signed in. Search pages then load fine but credit nothing. The script reads the Bing header (`#id_n`, `#id_s`, `#id_a` aria-label, the rewards medal data, login links). When a search page is signed out, the run pauses with reason `signin` and closes the hidden frame or worker. The panel shows a `Bing search is signed out. Searches will not count.` bar with a **Sign in** button. The menu has **Open Bing sign in** (Bing sign in in this tab) and **Run daily tasks now** (Daily set, More activities, punch cards and claims right away). When the page shows the account again, the pause clears and auto starts again.
- **Hidden worker waits for the extra pass.** The daily-only worker stays open while the More activities and punch card pass runs, and up to 15 s for the live list to arrive. It still closes itself after the pass.
- **Tests:** 223 checks (11 new in `tests/round246.test.js`). Offline only: no browser, no network. Research: `docs/research/round-2.46.0.md`.

## What 2.45.0 changes

- **Auto-update from GitHub releases.** `@updateURL` and `@downloadURL` now point at `https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js`. Tampermonkey checks the latest published release and updates the script by itself. It no longer reads the moving `main` branch. Grants and matches did not change, so small updates stay silent with **Don't ask me for simple script updates** on.
- **Every update is a release.** New `tools/release.mjs` checks the version, the checksum files and the tests, then pushes the tag `vX.Y.Z` and creates the GitHub release with `rewards-automator.user.js` and `SHA256SUMS.txt`. The missing releases 2.42.0, 2.43.0 and 2.44.0 are published too.
- **Tag-pinned downloads.** Every update URL is pinned to the release tag: the asset, `SHA256SUMS.txt` and the raw fallback. The old raw checksum fallback read `main`; now it reads the same tag. A tag cannot move between the check and the download.
- **Version check before install.** The downloaded file must carry the exact release `@version`. A file with another version is refused even when its checksum matches.
- **SHA-256 works everywhere.** `sha256Hex` still uses `crypto.subtle` first. When `crypto.subtle` is missing or fails, a small pure-JS SHA-256 computes the same hash. The update check never fails open.
- **Rollback safety net.** The script remembers the last version that booted fine and the one before it. The Tampermonkey menu shows **Roll back to vX** when a previous good version exists. The rollback downloads that old tag, checks it against the old tag's `SHA256SUMS.txt`, checks its `@version`, and only then opens the install page.
- **Tests:** 212 checks (13 new in `tests/round245.test.js`). Offline only: no browser, no network. They cover the release header, tag-pinned URLs, SHA-256 vectors against Node crypto, the pure-JS fallback, the version check, the tag-only checksum fallback, the raw fallback, rollback, and `tools/release.mjs --dry-run`. Research: `docs/research/round-2.45.0.md`.

## What 2.44.0 changes

- **Night Pass panel.** Same midnight-brass colors, new layout. The card is 400 px wide with 22 px corners and a soft top glow. Sections are cards: the goal card, the today checklist, the ring hero and the settings grid.
- **Ring hero.** Today's searches show as a ring with `done` and `of N` in the middle, a percent pill, the rail and the phase chips. The ring moves with `stroke-dashoffset` (600 ms). The rail keeps `role="progressbar"` and the same value for screen readers. While a run is active the rail gets a short sheen and the ring a soft glow.
- **Goal card with two lines.** The goal line is split at the first ` · `: `5,654 pts to go` in bold, then `9,346 of 15,000 pts · 62.3% · ~48 days at 120/day` in small dim text. The separator stays in the DOM as a hidden span, so `textContent` is still the exact full line. The claim line is a pill with a dot: green for claimed, brass for ready, dim for nothing to claim, warn for not confirmed.
- **Simple shows the mode picker.** Before, Simple hid Desktop / Mobile / Both and the phase chips. Now Simple keeps them, so a Simple user can change the plan. Advanced adds the live stats, the last 7 days strip, the daily line, the reset countdown, the settings grid and the auto toggles. Section labels (`Last 7 days`, `Settings`) show in Advanced only.
- **Today as a checklist.** Daily set chips stay pills. Goal rows sit in one panel with hairline dividers and a status dot: warn for pending, brass for claim, green for done. Fresh goals get a brass border and tint. The week strip is seven tiles with a `Last 7 days` label.
- **Status dot and running state.** The status line has a dot: brass and pulsing while a run is active, warn when paused, green when the day is done, dim when idle. The card carries `data-running`; the mode buttons carry `aria-pressed`.
- **Focus rings and motion.** Every button, input, select and link gets a 2 px brass `:focus-visible` ring. The card and the floating pill fade/scale in when shown. The card sets `color-scheme: dark`. All new motion stops under `prefers-reduced-motion: reduce`.
- **Plain copy.** Short labels: `Goal`, `Today`, `Searches today`, `runs by itself`, `Settings`, `Last 7 days`. The `→` on the main button is gone.
- **Tests:** 199 checks (8 new in `tests/round244.test.js`). `tools/render.mjs` adds a ring section (2/5 done -> ring offset 60, 40%, rail 40, mode `desktop` pressed) and checks the goal lines, the labels, the status tone and the running state in headless Chromium. New render: `docs/renders/panel-progress-1440x900.png`. Research: `docs/research/round-2.44.0.md`.

## What 2.43.0 changes

- **Invisible by default.** The panel is hidden on install (`panelHidden: true`) and never opens by itself. `startRun()` no longer opens it. Use **Show panel (2.43.0)** and **Hide panel** in the Tampermonkey menu. Notifications are off by default (`notify: false`). If you turn them on, they are silent (`GM_notification({ silent: true })`). No sounds, no `window.open` popups, no off-screen windows.
- **Zero-tab searches on Bing pages.** The search loop runs in a hidden same-origin iframe (`ra-search-frame`). It loads real `/search?q=...&form=QBLH` pages with the account cookies. No tab is created and your page is never changed. The frame runner resumes after a reload through `sessionStorage` (`ra_frame_runner`) and `runStartedAt` from `loadState()`. The watchdog retries a stuck step. After two failures it falls back to the background work tab. `shutdownWorker()` and `endFrameRun()` remove the frame, clear local worker flags, and never close or blank your tab. This also holds when another tab stops or pauses the run.
- **Daily set and claims from plain Bing tabs.** `maybeClaimWorker()` opens the hidden dashboard worker directly on `https://rewards.bing.com/?ra=work` from a Bing tab. It does this when `claimable > 0` (10-minute cooldown) or when the count is unknown (once per Bing day). The silent-worker recovery does the same for claim-only workers. The worker stays alive while a claim is in progress (8 s grace window) and closes itself after.
- **Native Tampermonkey auto-update.** The header has `@updateURL` and `@downloadURL` pointing at `raw.githubusercontent.com/ezurinho/rewards-automator/main/rewards-automator.user.js`. Tampermonkey now updates the script by itself. In Tampermonkey settings, set **Check Interval** to 6 hours and turn on **Don't ask me for simple script updates** to keep it silent. The verified in-panel updater stays as a manual fallback.
- **Signed-out guard.** `autoStartPlan()` returns `null` when the live payload says `signedIn === false`. A signed-out tab never starts searches.
- **Tests:** 191 checks (11 new in `tests/round243.test.js`). Offline only. The hidden-frame credit path was not tested on live Bing.

## What 2.42.0 changes

- **One run per day, even when counters lag.** `autoStartPlan()` now checks `dailyDoneToday()` before planning, so a finished day never restarts every 5 minutes on stale live counters; the goal-only push waits for the next day too. `finishRun()` still marks the day done, and the marker is keyed to the Bing day (`dailyDayKey()`, midnight Pacific) so the 08:00/07:00 UTC rollover clears the gate even when the local date has not changed.
- **Update checksum is fail-closed.** `startUpdateDownload()` refuses to install when `SHA256SUMS.txt` is unavailable, when the local hash cannot be computed, or when the hash does not match. The raw fallback is pinned to the release tag (`v<latest>`), verified against that tag's `SHA256SUMS.txt`, and hands the exact verified tag URL to the installer; the old `checksum n/a` path is gone.
- **`state.recovered` counts real retries.** A step that the watchdog retried and that then credits increments `state.recovered` and resets `failStreak`; `startRun()` resets the counter for the new run.
- **Parser fixes.** `toInt()` no longer turns `1.5` into `15` (decimals truncate, locale thousands still parse), and `catalogFromFlight()` scans JSON strings so a `]` or escaped quote inside a title no longer truncates the catalog.
- **Dead code removed.** Unused `sync()`, `fetchSuggestions()`, `pickQuery()`, `const wanted = true;` and the duplicate `out.dailySetMax` assignment are gone. Tested pure helpers (`claimCtaNodes`, `claimClickStep`, `settingsSnapshot`, `settingsFromJson`, `totalsLine`) stay because the existing suite covers them.
- **Tests:** 180 checks (9 new in `tests/round242.test.js`). Offline only; nothing was run against Bing or Microsoft Rewards.

## What 2.41.1 changes

- **Fallback day no longer wasted.** `autoStartDue()` now checks the fresh hidden-worker ping (`ra_state_ping`) **before** it commits anything. When another tab is working, the tab returns without setting `fallbackDay`; when the ping clears, the 20-search fallback still starts. Before, the fallback day was marked and then blocked, so no run started that day.
- **No more 200-search plans.** The live counters are points, not searches (the Earn sidebar shows `Bing search 0/200`). `autoStartPlan()` now caps the plan at the 20-search daily ceiling (`desktop` first, then `mobile`), and `applyAutoPlan()` clamps counts to 100. Before, full auto on the Earn page planned 200 searches on its own.
- **RGB under reduced motion.** With `prefers-reduced-motion: reduce` the `rgb` button now applies one fixed violet accent (`hsl(262, 76%, 64%)`) instead of changing nothing, while the cycle stays off.
- **Headless browser checks.** `tools/render.mjs` now clicks `rgb` in a real headless Chromium and confirms `--brass` becomes an `hsl()` color that changes over time, the button reads `rgb on`, and a second click restores the brass theme; it also opens an Earn-like page (`Bing search 0/200`) and confirms full auto starts by itself with `desktopCount` of 20 or less. New render: `docs/renders/panel-rgb-1440x900.png`.
- **Tests:** 171 checks (`tests/round241.test.js`: behavioral ping-ordering and plan-cap checks; `tests/round239.test.js`: reduced-motion hue check).
- **Docs:** stale `press Start auto` line in the captcha section fixed.

## What 2.41.0 changes

- **Full auto, no Start button.** Auto is on by default and starts by itself on every Bing and Microsoft Rewards tab (Dashboard, Earn, Redeem, About, Refer and Earn, Sweepstakes). Live counters come from `getuserinfo` on every Bing host now, not only the dashboard. When the counters do not arrive within 9 s, `autoFallbackPlan()` starts one plain 20-search desktop run per day; if the account is signed out or today's run already finished, it waits. A verification pause (`captcha`) clears itself after 10 minutes and retries. One hidden worker for all tabs: a fresh `ra_state_ping` stops duplicate starts.
- **Daily set from every Rewards tab.** On a Rewards page without the cards mounted, `maybeDailySet()` now opens the hidden worker on the dashboard, so the Daily set also finishes from Earn, Redeem, About, Refer and Earn and Sweepstakes.
- **Pause / Resume auto.** The main button and the Tampermonkey menu now pause or resume automatic mode; the status line and header pill (`AUTO ON`, `PAUSED`, `AUTO OFF`) say what auto is doing. No `Press Start` text is left.
- **RGB button fixed (for real).** 2.39.0 only ran a CSS filter on a few pieces. Now `startRgbLoop()` rewrites the `--brass` custom property every 90 ms through a 360° hue wheel (10 s loop), so every accent piece cycles together; the button turns solid brass and reads `rgb on`. Still off by default, remembered in `ra_rgb_v1`, static under reduced motion.
- **Prettier panel.** New "midnight brass" theme (deep blue-black surface, gradient-free flat pieces, soft shadows, 18 px corners), pill header, boxed status line, new button styles, card scrolls inside short windows, and Simple hides the goal fine print, chart, price drop and retry row (they stay in Advanced). Renders regenerated at 1920, 1440 and 390 with no horizontal overflow; title fits at all three sizes.
- **Tests:** 170 checks (8 new in `tests/round241.test.js`, RGB checks rewritten in `tests/round239.test.js`).

## What 2.40.0 changes

- **Rollover flow tested end to end in CI.** `tests/round240.test.js` drives a tab open across the Bing midnight with a controllable clock: day one credits its set and remembers its offers, the claim gate enters yesterday's 10-minute backoff, the tick at 08:00 UTC (winter) drops the stale set, caches and stats, the dashboard reloads once per Bing day, yesterday's payload is refused, the new day's payload is accepted and remembered, and the next midnight rolls over again. The `check` workflow now runs `node --test tests/*.test.js` on every push.
- **Claim gate reset on the new Bing day.** `resetClaimForNewDay()` clears yesterday's claim backoff (`claimTriedAt`), extra-pass counter (`claimPasses`), note and click stamp when `maybeDailyRollover()` rolls the day, so the new day's Ready to claim card is not blocked by yesterday's "nothing to claim" pause. Saved claim records (`ra_claims_v1`) are never touched.
- **Tests:** 162 checks (6 new in `tests/round240.test.js`).

## What 2.39.0 changes

- **RGB accent toggle.** A small `rgb` button in the panel header cycles the accent pieces (trophy mark, Start button, progress fills, goal bars) through the hue wheel with a 6 s loop. Off by default, remembered across reloads (`ra_rgb_v1`), and stopped under `prefers-reduced-motion: reduce`, which keeps the brass accent.
- **Tests:** 156 checks (5 new in `tests/round239.test.js`).

## What 2.38.0 changes

- **Yesterday's payload no longer marks the new day done.** After the Bing-day rollover (08:00 UTC in winter, 07:00 UTC in summer) a payload made only of yesterday's `offerId`s is refused (`rscPayloadStale`), the dashboard tab reloads once per Bing day (`rolloverReload`) so the new cards mount, and the accepted payload's offer set is stored in `ra_offerIds_v1`.
- **Tests:** 151 checks (4 new in `tests/round238.test.js`).

## What 2.37.0 changes

- **Live reset countdown.** A new line under the daily line shows `next daily reset in 7h 12m` (minutes and seconds under an hour, seconds under a minute), visible in both Simple and Advanced. It comes from `dailyDayResetAt()` (2.36.0), so it always points to the next midnight Pacific / 08:00 UTC winter (07:00 UTC summer) boundary, never goes negative, and repaints every second from the tick timer. At the boundary it rolls over to `24h 00m` for the new Bing day. New helpers `fmtResetIn()` and `resetCountdownText()`, `paintReset()`.
- **Tests:** 147 checks (4 new in `tests/round237.test.js`: duration format, winter and summer boundaries, visibility in Simple/Advanced and the tick repaint).

## What 2.36.0 changes

- **Bing-day rollover fixed.** Bing rolls the Daily set over at midnight Pacific time (08:00 UTC in winter, 07:00 UTC in summer). A tab left open across that boundary kept yesterday's `finished` flag, chips, current card and RSC cache, so the panel showed `Daily set 3/3 · done` for the new day. New `dailyDayKey()` / `dailyDayResetAt()` read the Bing day and the next boundary in every timezone; `rolloverDailySet()` drops the done list, finished flag, current card, tries, chips (derived from the done list), the RSC cache and the 45 s throttle, then re-runs the payload pass on the dashboard without a reload. `tick()` calls `maybeDailyRollover()` before the daily work and on focus the next tick catches a sleeping tab. The `rscDailyCount()` cache is stamped with the Bing day and ignored after it moves. The local-date reset (`todayKey()`) stays as the second trigger.
- **Tests:** 143 checks (5 new in `tests/round236.test.js`: UTC boundary in winter and summer, next reset time, stale done/chips/RSC/throttle cleared at the boundary, tick hook before the daily work).

## What 2.35.0 changes

- **Stale "Daily set 1/3" fixed.** The dashboard payload is the truth: the RSC check now runs even when the set is already marked finished (`tickDailySet` / `maybeDailySet` call `maybeCompleteDailySetRsc` before the finished gate), sets `done` from the payload's three cards and un-finishes the set if the payload lists open cards. Live: the panel went from `1/3 · pending` to `3/3 · 100% · done` with `3 verified today`.
- **False "ready to claim 10" fixed.** The claim number is read inside the claim card (`text-title1` or `text-pageHeader`, else `claimOwnNumber` on the card's own text `Ready to claim0Claim`). Climbing to the page header had read the "10" of the "10,239" balance and opened the claim modal on a `Ready to claim 0` page.
- **Tests:** 138 checks (4 new in `tests/round235.test.js`).

## What 2.34.0 changes

The Daily set is credited for real. The 2026-12 dashboard completes a card only when its own click handler calls the Next.js server action `reportActivity(hash, 11, { offerid, timezoneOffset })`; opening the card alone credits nothing. The script now reads the dashboard payload (`offerId` / `hash` / `isCompleted`), calls that same action for every incomplete card, re-reads the payload to confirm, and shows the real count. Verified live on the account: 3/3, +30 points (10,209 -> 10,239). Screenshot: `docs/renders/real-account-3of3-2026-12-20.png`. 134 checks.

## What 2.33.0 changes

- **Puzzle it cards are done too.** The image-puzzle daily card at `spotlight/imagepuzzle` is recognised as an activity and gets its "Skip puzzle" button clicked (text or aria-label, English/Spanish), bounded at 6 tries; the normal points check verifies it.
- **Tests:** 131 checks (3 new), renders refreshed with `v2.33.0`.

## What 2.32.0 changes

- **Real Bing quiz + poll completed.** The Daily set quiz is a widget on a bing.com/search page: the worker clicks the option whose link carries `WQSCORE:"1"`, then Next / View results; the poll card votes a `#btoption` option. Both were unplayed before (the search page was not detected as an activity).
- **No more "Daily set 0/1".** A one-item API summary counter is ignored; the three cards on the dashboard give the total, and verified cards fill the goal row (`Daily set 0/3` → `Daily set 3/3 · 100% · done`).
- **Verified by points too.** A card is done when the live count rises, or when the account's points / today's points rise after its visit, or when the page confirms it. Verified end to end in headless Chromium against a mock of the 2026-12 layout (`tools/round232-check.mjs`, screenshot `docs/renders/panel-3of3-1440x900.png`).
- **Fixed:** "today's Bing homepage quiz" (+10) was read as today's points; a pending Default search without a percent now gets its one bounded search push per day.
- **Tests:** 128 checks (6 new), Chromium harness `ok: true`, renders 1920/1440/390 with `v2.32.0`.

## What 2.31.0 changes

- **Quiz answers are looked up, not guessed.** A quiz card picks the real answer: a page-marked correct option first, else the options are ranked against Bing results for the question + options (same hidden tab, signed-in cookies, 6 s cap), and only then the plain order.
- **Wrong answers move on fast.** The solver reads the page's own wrong-answer wording and clicks the next ranked option after 700 ms instead of retrying the same one.
- **Tests:** 122 checks (7 new), Chromium harness `ok: true`, renders 1920/1440/390 with `v2.31.0`.

## What 2.30.0 changes

- **The Daily set is verified, not assumed.** Each of the 3 cards is opened by the hidden worker, answered for real (poll, quiz, explore) and then checked on the dashboard: a card counts as done only when the live `Daily set N/M` goes up. A card that credits nothing is retried (3 visits), the worker rests 5 minutes and tries again, and the set is marked finished only at 3/3. A silent worker tab is reopened automatically.
- **Clean titles.** Today's list reads `Whisunday Islands Azure`, `A, B, or C?`, `Daily poll` instead of the glued title + description.
- **`nothing to claim` only means claims.** It never hides a pending Daily set or pending searches any more.
- **`Default search 93% pending`.** Percent-only goals get their bar (93/100); when the daily counters are full but a search goal is pending, one bounded push of 15 searches runs per day.
- **Tests:** 115 checks (6 new), Chromium harness `ok: true` with the 2026-12 card layout, renders 1920/1440/390 with `v2.30.0`.

## What 2.28.0 changes

- **Daily set cards are really done.** On a poll, quiz or activity page the hidden worker picks an answer, presses the page's Submit / Vote / Next button, waits for the page's own success text, tries the next answer if the question is still there, then returns to the dashboard in the same reused tab.
- **Every Ready to claim item is claimed.** A second card that still shows a positive amount after a claim gets its own pass (up to 3).
- **Goals with live progress bars.** Every goal row shows `done/max · N%` and a thin bar (180 ms, off under reduced motion). A goal without counters shows no bar; no fixed numbers.
- **Tests:** 102 checks, Chromium harness `ok: true`, renders 1920/1440/390 with `v2.28.0`.

## What 2.27.0 changes

- **Pending on a streak card is never a claim.** `pagePending()` now reads only the open claim dialog or a Ready to claim card. A `pending` badge on Bing Star, Monthly level-up, Default search or Explore on Bing is progress; it no longer blocks a real claim.
- **Claim only on a positive value.** `claimDecision()` claims only when Ready to claim, the live claimable number or the claim card value is above 0. An unknown number waits; a 0 value is `nothing to claim`.
- **Nothing left means stopped.** When Ready to claim is 0 and there are no searches left and the Daily set is done, the script prints one line `nothing to claim`, closes the hidden tab and stops. No retry timer, no loop, no visible window.
- **Strict claim acknowledgement.** The `reportClaimAllPoints` server action counts as accepted only on a real acknowledgement (`1:true`, `"acknowledged":true` or an `availablePoints` payload). A gateway error page is not a claim.

## What 2.26.0 changes

- **Nothing to claim stays nothing to claim:** Ready to claim 0 with Daily set 3/3 stops on one line, `nothing to claim`. No claim, no POST, no retry every minute (an empty round waits 10 minutes), no `trying to claim` / `still trying` texts.
- **Streak cards are not claims:** Bing Star, Monthly level-up and Default search show as today's goal progress only. Only a real Ready to claim / Claim points value above 0 is claimed.
- **Clear panel:** `retry claim` is hidden when there is nothing to claim; a failed claim with 0 claimable reads `nothing to claim`.
- **Same one hidden tab:** background tab reused, zero visible windows, closed when done.
- **Tests:** 98 checks; Chromium harness `ok: true`; renders 1920/1440/390 viewed.

## What 2.25.0 changes

- **Zero visible windows:** the hidden worker is a BACKGROUND tab (`GM_openInTab` with `active:false`, `loadInBackground:true`) first; the off-screen popup is only the fallback when the manager has no `GM_openInTab`, and nothing calls `window.focus()`.
- **One single hidden worker:** the same handle is reused for the whole run and closed on stop, finish, captcha, Daily-set done and errors; the next run opens the same slot again.
- **Tests:** 97 checks; the Chromium harness asserts the background-tab options, the close on stop and one page left after finish/captcha/daily.

## What 2.24.0 changes

- **Nothing to claim means nothing to claim:** with Ready to claim 0 the script never tries to claim, closes any claim panel or `?modal=pointsclaim` route and reads `nothing to claim · all done for today` (no `0/20 Press Start`, no claim loop).
- **Auto start uses the live counters:** it waits for the real numbers and runs only the searches still missing (Bing search 90/300 with 9 left -> 9 searches; 0 left -> no run), with a cooldown so stale counters cannot restart it.
- **Claim through the real server action:** discovers the `reportClaimAllPoints` Next.js action id from the current JS chunks and POSTs `/dashboard` with `Next-Action` + `Next-Router-State-Tree`; the modal click flow remains as fallback.
- **Tests:** 96 checks (3 new for 2.24.0).

## What 2.23.0 changes

- **Saved auto settings now start the day on the Rewards dashboard too:** `autoStartDue()` accepts `bing.com`, `rewards.bing.com` and `rewards.microsoft.com`, so the run starts once a day without pressing Start on either tab.
- **One hidden worker only:** the daily-only worker (hidden popup doing the Daily set) now refreshes its heartbeat, so the dashboard no longer thinks it died after 90 s and never opens a second popup. It closes itself on finish, stop or error.
- **Tests:** 93 checks (2 new for 2.23.0).

## What 2.22.0 changes

- **All goals, not just the Daily set.** `parseGoalsFromText()` / `readGoalsFromPage()` read every goal card on the page (Bing Star, Monthly level-up, Default search, Daily set, Explore on Bing, Level up activities, Mobile search, plus any card with points/progress) with progress, reward points and status (`pending` / `claim` / `done`); the panel lists them all in a new **today** section, in Simple and Advanced.
- **Today's plan from live numbers.** `planActions()` shows what is left today (`5 searches · 2 daily set cards · claim 10 pts · Bing Star, Default search`) or `all done for today`; nothing is fixed.
- **Daily set items** appear as chips with done/to-do state; the hidden window still clicks each card and closes itself at the end.
- **Saved settings apply at open** (`applySavedSettings`) and the run starts by itself once a day on a Bing tab when `autoDaily` is on (`autoStartDue`).
- **Claim in the real dialog:** a short numeric/action CTA (`+10`, `Get`, `Collect`) inside a claim dialog is clicked when the dialog talks about claiming/pending.
- **Cleaner panel:** no export/import buttons, no icon row; footer = version + update pill. Card scrolls inside 390 px.
- **Tests:** 91 checks (5 new for 2.22.0).

## What 2.21.0 changes

- **Claim works inside the open claim dialog.** Any visible enabled pressable inside the dialog whose label mentions "claim" is clicked (`Claim points (+10)`, `Claim your points`); `Pending`/`Claimed`/`Close`/disabled are skipped. The route-modal fallback runs after two failed openers even when openers exist, the claim polls up to 44 rounds while the dialog is open or Pending shows, and the note says `claim pending…` instead of `no claim button found` if Pending is still there.
- **No more "download failed (network error)".** `@connect objects.githubusercontent.com` and `@connect release-assets.githubusercontent.com` were missing (GitHub asset redirects). The download now falls back to raw `main` and the checksum to raw `SHA256SUMS.txt` if the release asset still fails.
- **Automatic update check.** On start, every 10 minutes, on focus and on visibility; badge and short changelog only when the tag is newer.
- **Tests:** 91 checks (3 new for 2.21.0).

## What 2.20.0 changes

- **Claim modal on the React Aria dashboard.** The modal is also found through `.react-aria-ModalOverlay`, `.react-aria-Popover[data-trigger="DialogTrigger"]` and `div[data-testid="underlay"]` (resolved to the dialog inside). If the card opener does not open a dialog after two tries, the script goes to the route modal `/dashboard?modal=pointsclaim` itself, claims, and removes the `modal=pointsclaim` param afterwards so a reload never reopens an empty modal.
- **Pending wording.** Waits on `Pending`, `claim in progress`, `request in progress`, `submitting` and `processing your`.
- **`Available 9,671`** is read without the word "points".
- **Tests:** 83 checks (3 new for 2.20.0).

## What 2.19.0 changes

- **rewards.microsoft.com support.** The script matches and reads `rewards.microsoft.com` as well as `rewards.bing.com`; the live stats API and HTML fallbacks follow the host of the tab.
- **Live numbers from the page.** Available points, Today's points, Daily streak, Bing search `100/100 (20 of 20)`, Daily set `3/3`, This month, This year, Lifetime, `Ready to claim 10` and pending `Explore on Bing` / `Level up activities` are parsed from the rendered page; page values win over cached API answers for 15 s.
- **Claim works in the modal.** It opens the Ready to claim card once, clicks the real `Claim points` button (pointer events + click), waits for `Pending` to clear and for Ready to claim to reach 0, retries up to 6 times, confirms from the live balance/counter and closes the panel. 80/80 tests, `tools/render.mjs` ok.
- **Live breakdown in the goal box.** In Simple and Advanced the box now shows the exact account numbers read from the page: `live · 9,346 pts · today 120 · streak 105 days · ready to claim 10` and `Bing search 100/100 (100/100 pts) · Daily set 3/3 · this month 4,736 · this year 42,530 · lifetime 97,421 · pending: Explore on Bing, Level up activities`. The goal line reads `5,654 pts to go · 9,346 of 15,000 pts · 62.3% · ~48 days at 120/day`; the flight payload and API also fill today, streak, month, year, search counters and daily set when the labels are not painted yet.

## What 2.18.0 changes

- **Merge release (2.18.0).** This release combines both 2.17.0 lines of work in one file: the hidden search window closing on finish, stop, captcha pause and Daily set done (with the challenge check before `searchInfo`), and the export/import settings buttons plus the searches-left-in-tab-title toggle. 75/75 tests pass.

## What 2.17.0 changes

- **The hidden search window closes itself when the work is done (2.17.0).** Ezur: "cuando termine cierre las pestañas de busquedas silenciosas ... para que no se queden consumiendo". Before, a run that finished inside the off-screen popup only cleared its flags: the window stayed open on Bing. Now `shutdownWorker()` runs on every exit path — batch finished (`finishRun`), **Stop**, verification/captcha pause (`pauseRun`) and Daily set done — clears all five worker intervals (`timer`, `wdTimer`, `statsTimer`, `wdOpenTimer`, `autoTimer`), cancels the activity scroller, resets the ping key to 0, calls `window.close()` and, if the browser refuses (a background tab opened by the userscript manager), blanks the page (`about:blank`) and leaves `closeRequested` in the shared state so the dashboard closes the handle (`BroadcastChannel` `closed` message + 5 s check). A paused or shut worker never pings again. The next run opens a fresh window.
- **Challenge pages pause even without a results block (2.17.0).** `isChallenge()` is checked before `searchInfo()`, so a verification page on a non-search URL pauses the run and closes the hidden window instead of navigating away and retrying.
- **Proof:** unit tests 75/75 (3 new for this side: static exit paths, `shutdownWorker` VM run with timer/BC/window stubs, refused `window.close()` fallback); `tools/render.mjs` opens three real popups with `window.open` and asserts each one closes itself (last search credited → finish, captcha → paused, daily-only done) and no page is left in the context. Not tested with a signed-in Bing account (no session here).
- **Export / import settings (2.17.0).** Footer `export` copies a JSON code with the panel position, UI mode and goal; `import` reads it from the clipboard and applies it. Useful when you open the same account on a second browser profile.
- **Searches left in tab title (2.17.0).** Advanced toggle `searches left in tab title` (off by default) puts `19 · ` in front of the page title while counters are known, and removes it when signed out or switched off.

## What 2.16.1 changes

- **Stats pill wraps (2.16.1).** The pill no longer cuts `19 searches left` with an ellipsis: it wraps to a second line at 1440 and 390.

## What 2.16.0 changes

- **Update check that survives the GitHub asset CORS block.** `github.com/.../releases/latest/download/...` never sends `Access-Control-Allow-Origin`, so the browser fetch fails. 2.16.0 reads the release API first (CORS `*`: tag, short body, real asset URL, `SHA256SUMS.txt` URL) and falls back to the raw `main` script and its `@version` (`updateFromMeta`). The badge stays hidden unless the tag is newer than `VERSION`.
- **Verified download with retries.** Pressing **update vX.Y.Z** (or the changelog link) downloads the `.user.js` with `GM_xmlhttpRequest` (3 tries, 1 s apart, progress in the link: `downloading… 42%`), reads `SHA256SUMS.txt` (3 tries) and compares the SHA-256 before anything is installed. Only a matching file is handed to Tampermonkey (`checksum OK · sha256 …`); a failure shows `download failed · retry →` or `checksum mismatch · download again` and the page stays where it is.
- **Searches left today from real Bing counters.** `searchesLeft()` adds the remaining `pcSearch` and `mobileSearch` points from `userStatus.counters` (max minus progress, never negative) and the stats pill reads e.g. `9,346 pts · today 120 · 1/20 · offers 110 · 19 searches left`. With no counters yet it shows nothing (no invented number).
- `tests/rewards.test.js` runs 97 checks (1 new for 2.25.0, 3 for 2.24.0, 2 for 2.23.0, 5 for 2.22.0: goals parser, plan/Daily set items, saved settings at open, numeric CTA in the dialog, clean footer/auto start; 3 for 2.21.0: dialog Claim control fallback, download/checksum raw fallbacks, automatic update schedule; 3 for 2.20.0); `_rel/` and `SHA256SUMS.txt` (LF) are synced with the release file.

## What 2.15.0 changes

- **Claim works on the 2026 card.** The "Ready to claim" box is a disclosure: its trigger carries `aria-expanded` and "Claim points" text, so the 2.14.0 finder clicked the trigger and closed the panel it had just opened. 2.15.0 never treats an `aria-expanded` node, a node inside the claim trigger or a node holding the claim label image as the Claim button; it clicks each visible Claim button once per attempt, collapses the panel at the end and confirms the claim when the balance rises or the ready counter drops to 0.
- **Goal line in plain words.** `5,654 pts to go · 9,346 of 15,000 pts (62.3%) · ~48 days at 120/day`.
- **Daily set runs silently without Start.** `maybeDailySet()` opens the same off-screen work popup in `dailyOnly` mode; the hidden worker opens each pending Daily set card (expanding the collapsed `section#dailyset` first), returns to the dashboard and closes itself. One hidden window, no focus, nothing visible in the tab strip.
- **Points chart, price drops, retry claim.**
- **Updates:** `@connect api.github.com` is declared and the asset link comes from the release API.

## Updates

**Automatic.** The header has `@updateURL` and `@downloadURL` pointing at `https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js`. Tampermonkey checks that release asset on its own schedule and updates the script with no clicks. In Tampermonkey settings, set **Check Interval** to 6 hours and turn on **Don't ask me for simple script updates** so the update stays silent. The header grants and matches stay the same, so updates are simple and do not open a validation tab.

**Verified fallback.** The footer **update vX.Y.Z** button (menu: **Check for updates**) appears only when GitHub reports a newer release; up to date and failed checks stay hidden. Order of sources: `https://api.github.com/repos/ezurinho/rewards-automator/releases/latest` (CORS `*`), then `https://raw.githubusercontent.com/ezurinho/rewards-automator/main/rewards-automator.user.js` (CORS `*`, `@version` in the header), then nothing. Pressing the button or the download link fetches the tag-pinned `.user.js` with `GM_xmlhttpRequest` (3 tries) and the tag-pinned `SHA256SUMS.txt` (3 tries), computes SHA-256 (`crypto.subtle`, or the pure-JS fallback when `crypto.subtle` is missing or fails), checks the `@version` inside the file, and navigates to the exact verified tag URL (Tampermonkey's install page) only when everything matches. If the checksum file is unavailable, the hash cannot be computed, the hash does not match, or the file version is not the release version, nothing is installed. The raw fallback is pinned to the same tag (`raw.githubusercontent.com/.../vX.Y.Z/...`) and verified against that tag's `SHA256SUMS.txt`; it never reads `main`.

**Rollback.** The script stores the last version that booted fine (`ra_good_v1`) and the one before it (`ra_prev_good_v1`). When a previous good version exists, the Tampermonkey menu shows **Roll back to vX**. It downloads that old tag, checks it against the old tag's `SHA256SUMS.txt`, checks its `@version`, and only then opens the install page.

**Publishing.** Releases publish `rewards-automator.user.js` and `SHA256SUMS.txt` (LF, two spaces between hash and name). Run `node tools/release.mjs` to check the version, checksums and tests, push the tag `vX.Y.Z`, and create the GitHub release with both assets. `node tools/release.mjs --dry-run` prints the plan without touching GitHub. Every update gets a tag and a release.

## Tests

```
node --test tests/*.test.js
```

CI (`.github/workflows/check.yml`) runs `node --check`, `sha256sum -c SHA256SUMS.txt`, a `_rel/` staging-copy check, the userscript header check and the full test suite on every push to `main` and every pull request. A second CI job (`browser`) installs Playwright 1.66.1 and Chromium and runs `node tools/browser-check.mjs`.

Offline checks with no browser and no network (400 checks across `tests/rewards.test.js` and `tests/round*.test.js`, metadata 2.62.0). They cover: the script parses; goal math (`goalMath`, `goalLine`, `paceOf`, `periodTotals`); the live catalog reader (`catalogItemsFrom`); the claim flow; the goal box and ball markup; the signed-out message; the midnight-brass card and reduced motion; the meter and phases; the Night Pass panel (goal line split, ring hero, Simple/Advanced visibility, state attributes, focus rings, plain copy); the deadline and watchdog; the hidden frame runner (credit, timeout, challenge, watchdog, reload resume, fallback); the hidden dashboard claim worker; the floating chip, the auto-open panel on Rewards, the silent notifications; full auto (auto plan, 20-search cap, fallback plan, Pause/Resume, captcha auto-retry, Bing-day daily gate, signed-out guard); the RGB accent cycle; the stats reader; the Daily set server-action flow and Bing-day rollover (stale payload refusal, one reload per Bing day, claim backoff reset); the update button and tag-pinned checksum path; the native `@updateURL`/`@downloadURL` header; the 2.45.0 auto-update hardening (release-asset header, tag-pinned URLs, SHA-256 vectors and pure-JS fallback, version check, tag-only checksum fallback, raw fallback, rollback, `tools/release.mjs --dry-run`); the 2.46.0 More activities and punch card passes (offer parser, safe filters, report action and `/earn` fallback, tried lists, panel rows, plan line); the Bing sign-in check (header reader, pause, resume, Sign in bar); the 2.47.0 action cache (build-aware cache, old plain id, stale response retry, no tried mark when stale, Daily set finish on the live state); the 2.48.0 visible UI (auto panel mode, old state migration, chip and minimize controls, host isolation); the 2.49.0 fresh queries (autosuggest parser, queue, background prefetch, Spanish corpus), streak watch, points left today, finished-day status and Resume auto gate; the 2.50.0 fixes (day work left, auto restart and 6-start cap, live plan search goals, curly apostrophes and 2026 labels, goal card scan, search counter filter, claim verify, RGB under reduced motion, theme root on the wrapper, panel order, bigger type, plain copy, panel fit); parser edge cases (`toInt`, `catalogFromFlight`); and the `?ra=work` tab; the 2.51.0–2.62.0 rounds (Explore on Bing with the flyout report endpoint, Visual Search, streak chips, Star bonus, the flyout endpoint and its live numbers, invisible HTTP searches, the hidden-tab worker timer, the goals list and the plan line, quest and bonus backoff, the simple Simple mode with its short status line, the Keep earning cards and Level up tasks from the flyout, the Pacific Bing day for the Daily set, the used-up streak protection chip and the done-for-today work check).

`tools/browser-check.mjs` runs the real userscript in headless Chromium against a local Rewards mock: two Daily set cards with a stale action id and a claim click flow. It needs Playwright and runs in the CI `browser` job. `tools/render.mjs` drives the userscript in headless Chromium against a local Bing replica (renders at 1920, 1440 and 390, RGB cycle, Earn-page full auto, Daily set cards and cleanup); it needs Playwright and is not part of the unit CI job.

## Notes and limits

- Automating searches is against the Microsoft Rewards terms (queries entered by a bot or macro are not eligible). Microsoft also applies an undocumented cooldown and can void points or suspend the account. Use it on an account you can afford to lose.
- The Daily set and claim flow were tested live on the owner's account (2.34.0 onwards, 3/3 and +30 points; screenshot `docs/renders/real-account-3of3-2026-12-20.png` and the 2.38.0 run). The work-tab search loop was tested headless against a local Bing copy (5/5 searches in one reused tab, 70 s with the default 8-16 s pacing, and with the first search page forced to fail). The 2.43.0 hidden-frame search path has offline unit tests only. It was not run on live Bing. Not every market or locale is tested: the file passes `node --check`, and the DOM selectors (`#b_results .b_algo`, `#sb_form_q`) follow current Bing markup but can change.
- Bing mobile layouts use a different results selector; the script accepts a results page after 15 s even without the desktop selector so the run never hangs, but that search may not be credited.
- Icons are inline SVG, styles live inside a Shadow DOM so Bing CSS cannot leak in, and the panel never uses `innerHTML` (Bing uses Trusted Types).
- The background work tab uses `GM_openInTab` (Tampermonkey grant). There is no popup fallback, so a manager without that grant skips the tab. The hidden-frame search path needs no extra permission.

## License and security

MIT, see [LICENSE](LICENSE). Not affiliated with Microsoft. Report a security problem through the private advisory flow in [SECURITY.md](SECURITY.md); do not open a public issue. Research notes for 2.40.0, 2.41.0, 2.43.0, 2.44.0, 2.45.0, 2.46.0, 2.47.0, 2.48.0, 2.49.0 and 2.50.0 live under [`docs/research/`](docs/research/).
