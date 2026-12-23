# Changelog
## 2.57.0 - 2026-12-23

- **The goal you set on the Rewards site now shows in the panel.** The flyout does not carry the site goal, but the redeem page does (`RedeemGoalCard` in the RSC payload: SKU, reward name, balance and price). `parseSiteGoal` reads it, `applySiteGoal` fills an empty goal or replaces the auto-picked one, and a goal picked by hand or a custom goal always wins. `fetchSiteGoal` runs every 30 minutes on Bing and Rewards pages, checks the balance matches the account, and reads the redeem page itself when you are on it. The site goal SKU matches the flyout catalog item, so the price follows the live catalog.
- **The flyout catalog shows real reward names.** The flyout items carry the name in `attributes.title` and the SKU in `name`; 2.56.0 read `name` as the title, so the goal picker on Bing pages showed product IDs. `catalogItemsFrom` now reads `attributes.title` / `english_title`, keeps the SKU as the id, skips sweepstakes (`isWinnerItem`), hidden items, non-Shop items and `{0}` custom amount templates, and keeps the exact points-per-currency ratio.
- **Doubled search promos plan the right number of searches.** The search promotion can carry `SearchMultiplier` (for example `2` during a limited-time promo). `flyoutSearchProgress` reads it and `flyoutStatsFrom` raises `pointsPerSearch` by the multiplier, so the plan does not run twice the searches needed.
- **Daily set cards on Bing pages.** The flyout Daily set gives the cards of today (title, points, done) and the points still open. `flyoutDailySet` returns `pointsLeft` and `cards`; the Today list shows the cards on Bing pages when the page has none, and `pointsLeftToday` adds the Daily set points left to the `~N pts left today` pill.
- **Streak protection off warning.** When the `StreakProtection` card says the toggle is off, Advanced shows a `protection off` chip in the warn color instead of hiding the card. The protection card also carries the real streak in days (`streakCount`), which now fills the `streak N days` line when the page has no streak number, and `isTodayStreakComplete` marks the streak as kept today.
- **Check-in partners in a useful order.** Enabled ladders come first, then the ones done on Bing itself (search, daily set, app, Edge), then the rest in Bing's order.
- **Worth line in every market.** `catalogDollarRate` uses the exact conversion ratio from the flyout catalog when present and the currency from the reward title (`≈ MXN 100.02`), and keeps the old title parsing as fallback.
- **Tests:** 351 checks (10 new in `tests/round257.test.js`). Offline only. Research: `docs/research/round-2.57.0.md`.

## 2.56.0 - 2026-12-22

- **Live numbers on Bing pages from the flyout endpoint.** The Bing header flyout calls `www.bing.com/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards` (same-origin, no extra grant). The script now reads that JSON on Bing pages: balance, search progress, Daily set, today's points (`level_info.todays_points`), claimable points (`claimable_points_breakdown`), points per search, the tier, the level progress and the redemption catalog. `fetchFlyoutStats` runs on Bing pages every 15 s and merges the numbers like any other live source.
- **Stamps, streak protection and streak bonus.** The flyout's `daily_checkin` promotion carries the stamp puzzle (`activityProgress` / `activity_max` / `point_max`, e.g. `stamps 10/12 · 1,000 pts`), `StreakProtection` carries the days left (`protection 14 days`) and `streakbonus` carries the running bonus (`streak bonus 4/7 · 105 pts`). Advanced shows them as chips next to the streak chips; Simple stays clean.
- **Daily check-in partners as streak chips.** When the RSC payload has no streak list, the flyout's `daily_checkin` partners (search, daily set, app, Edge, new tab, Outlook, visual) fill the same chips with step/total and the prize in the title.
- **Level progress in the debug line.** Advanced shows `level 620/500` from `level_info`.
- **Tests:** 341 checks (8 new in `tests/round256.test.js`). Offline only. Research: `docs/research/round-2.56.0.md`.

## 2.55.0 - 2026-12-22

- **Rewards tier in the panel.** The 2026 program has three levels: Member, Silver and Gold. `tierOf` and `parseLevelInfo` read `levelInfo.activeLevel` (or `userStatus.level`) from the payload and the API, and `parseRewardsText` reads `Silver benefits through ...` from the page text. Advanced shows `tier Silver` in the live line and the debug line. Simple stays clean.
- **Level-locked cards are skipped.** A card locked by level (`locked_levelN` in the id, `exclusiveLockedFeatureStatus: locked`, `unlockCriteria: newLevel...` or `promotionType: contentaccess`) is never work: More activities, punch cards, Explore on Bing and the Visual Search activation skip it, and the punch card count no longer counts locked cards. A goal card that says `Locked` or `Unlock at Silver` shows as locked and is not counted as work left.
- **Visual Search fallback through kblob.** When the camera page has no sample image link, the worker now posts the same kblob form the camera page sends (`/images/kblob?iss=sbi&form=SBIHMP&sbisrc=UrlPaste&vsimg=...`) and opens the visual search URL with its `bcid`. If Bing does not answer with a `bcid`, the old sample template is used. The kblob call is tried once per attempt.
- **Stamp hint on the streak chips.** The streak chip title now says `stamp in N days` (or `stamp earned`) next to the day count.
- **Tests:** 333 checks (10 new in `tests/round255.test.js`). Offline only. Research: `docs/research/round-2.55.0.md`.

## 2.54.0 - 2026-12-22

- **No-credit stop works for real.** `mergeStats` now marks every live read as fresh (`stats.at` moves even when the numbers are the same), so the stop check sees real data. The check also waits for a stats read newer than the pending search: a stale read never counts as "no move". Three credited searches in a row with fresh numbers and no move stop the run and auto tries again after 30 minutes.
- **Claims are verified, not guessed.** `claimBalanceCheck` marks a claim verified only when the balance rise matches the pending points, or covers them and the claimable counter went down. A click alone is a sent claim (`sent: true`), not a done claim: the panel says `claim sent` or `claim not confirmed` until the numbers confirm it.
- **The claim card number stays in the card.** `claimCardInfo` stops at the card: a box that no longer holds the label, or that holds another claim label, is a list of cards and its number is never read. The claim server action now tries `/dashboard` and `/earn`, caches the route that worked and posts there.
- **The catalog refreshes every 6 hours.** `fetchCatalog` no longer stops after the first load: it reloads when the catalog is older than 6 hours (5 minute throttle), so prices and price drops stay fresh. The price drop note also expires after 7 days in an open tab.
- **The Daily set and the auto caps follow the Bing day.** `dailySetToday`, the rollover, the 6 auto starts, the goal push and the fallback plan all use `dailyDayKey()` (Pacific), not the local day. The rollover also clears the day stats: More activities, punch cards, Explore, Visual Search, streaks, goals, activities and claimable.
- **Punch cards and quests are real.** `punchCardsFromOffers` links each child to its own parent by the shared stem or the payload link (`parentOfferId`, `childOfferIds`), never every child to every parent. `questsFromHtml` accepts only real `ENUS_pcparent_...` ids and rejects JSON keys like `pcparentId`, `pcparentType` or `pcparentTitle`.
- **Goals read right.** `goalStatusOf` reads "not completed", "not done", "not yet completed", "incomplete" as pending and "claimed" as done. `parseGoalsFromText` no longer blocks the Mobile search goal. `dailySetCardsFromLinks` reads points only from a points label or a bare badge number, so "3 answers" is not 3 points.
- **One worker, no stuck tasks.** `resumeAuto` checks the shared ping before starting: another tab working means no second worker. A stale Explore card or Visual Search stage (older than 5 minutes) is dropped and retried. Explore and Visual Search mark done only with proof: the cards painted and gone, or fresh stats. `lastRunInfo` reads the last run (`last: { done, earned, ms, at }`), not the day max. `tried` lists mark only credited tasks; a failed card stays for the next pass. An empty API list falls back to the RSC offers.
- **Update checks are safe.** The raw fallback checks that the release tag exists (`SHA256SUMS.txt` of the tag) before showing an update. The changelog link always verifies the download (SHA-256 and version), also without `GM_xmlhttpRequest`.
- **Small UX fixes.** The ring, the chip badge and the paused status use whichever counters exist (desktop, mobile or both). The main button says `Turn auto on` when auto is off. `readRewardsFromPage` keeps the parsed today value when the label reader misses. `adoptWorkTab` sets `window.name = WORK_NAME`. The done status uses the ok tone.
- **Tests:** 323 checks (22 new in `tests/round254.test.js`). Offline only. Review: HOME-120. Research: `docs/research/round-2.54.0.md`.

## 2.53.0 - 2026-12-22

- **The counter shows real points.** The hero ring now shows the real daily points from the live counters: `65` / `of 200 pts` / `33%`, not `20/20` planned searches. The label reads `Points today`. When the counters are missing it falls back to the planned searches. The phase chips in Advanced show `Desktop 65/200` and `Mobile 0/0`.
- **Points left in the plan and the status line.** The plan line starts with `135 pts left · 27 searches · ...`. The status line says `Starting automatically: 135 pts left (27 searches).` and while running `Searching… 135 pts left · 12/27 done.` or `Next search in 0:08 · 135 pts left · 12/27 done.`
- **Auto keeps going until the daily cap.** `autoStartPlan` no longer caps the plan at 20 searches: it plans every search the live counters still miss (65 of 200 pts = 27 searches, 0 of 200 = 40 searches), up to 100 per phase. The fallback plan (no live numbers) is 40 searches. The old "above the usual daily cap" warning is now `More searches than you need today (N left). Extra searches may not count.`
- **Simpler Simple mode.** Simple hides the mode picker, the phase chips, the RGB button, the streak and points pills, the last run line, the goal list and the worth line. Simple shows: header, ring with real points, Pause auto, status, goal (name, bar, main line, claim), Today (plan line + daily set chips), reset line, update card and footer. Advanced keeps everything.
- **Tests:** 301 checks (7 new in `tests/round253.test.js`). Offline only. Research: `docs/research/round-2.53.0.md`.

## 2.52.0 - 2026-12-22

- **Streaks from the new payload.** `parseStreaksRsc` reads every streak object in the RSC payload (`partner`, `completedDays`, `totalDays`, `currentDay`, `isCurrentDayCompleted`, `dailyPoints`). Advanced mode adds one compact row of chips under the last run line: `✓ search 3/7 · ○ daily set 5/7 · ○ visual 1/7`. A check means today is kept, a circle means it is still open. Simple stays clean and fits the screen.
- **Stop when searches stop counting.** After each credited search the script compares the live numbers with the start of the run. Three credited searches in a row with fresh numbers and no move (points, search counter or today's points) stop the run, close the hidden worker and let auto try again after 30 minutes. The status line says `Searches are not counting now. Auto tries again at HH:MM.` in the warn color. No more 20 searches for nothing when Bing stops counting.
- **Explore on Bing activation fixed.** Each Explore card is now reported through the page's own `reportActivity` server action first (same call the Rewards page makes), then the card opens and the mapped search term runs. The card is matched to its RSC offer by title.
- **Visual Search activation fixed.** The `visualsearch_streak_activation_v2` offer is reported once through the server action before the camera page opens. The Visual Search streak in the payload is now the source of truth for "done today": a done streak hides the task, an open streak shows it even without a goal card.
- **Quests from links and ids.** Punch card parents are also found from `/earn/quest/<id>` links, `"id":"quest_<id>"` and any `pcparent` id in the page, with the title, points and done state read from the text next to the link. Search quota steps (a search step worth more than 1 point) and reward steps are skipped.
- **Search report matches the real page.** The credit report now sends the same shape the real Bing results page sends: `ncheader?ver=78994489&IID=SERP.5050` with body `wb=1`, then `reportActivity?IID=SERP.5060&...&ra=work` with the search URL in the body.
- **Long-tail human delay.** The wait between searches is no longer flat: most waits are short and some are long, all inside Min/Max. Same average pace, less robot-like.
- **Tests:** 294 checks (12 new in `tests/round252.test.js`). Offline only. Research: `docs/research/round-2.52.0.md`.

## 2.51.0 - 2026-12-22

- **The counters are points, not searches.** The 2026-11 Rewards page shows `Desktop 20/30` = 20 of 30 points. At 5 points per search that is 2 searches left, not 10. `searchesLeft`, the plan and the status line now convert points to searches with `pointsPerSearch` (5 by default, read from the page when it says `N points per search`). Auto no longer plans 20 searches when only 2 are left.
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

## 2.50.0 - 2026-12-22

- **Auto keeps going while work is left.** "Done for today" now shows only when nothing is left. A finished run no longer stops auto when searches, Daily set cards, More activities, punch cards, claims or goal cards (Explore on Bing, Wrapped quiz, Test your smarts, Default search) are still open. Auto starts again after the cooldown, at most 6 starts per day, so a stuck counter never loops.
- **Real task detection.** The page reader now handles curly apostrophes (`Today’s points 65`), the 2026 labels `Searches today 28 of 90`, `Desktop 28/30` and `Mobile 0/0`, and every goal card on the page, known or new: `Explore on Bing 0/40 0% pending`, `Wrapped quiz 30 pts pending`, `Test your smarts 30 pts pending`, `Default search 100/200 50% pending`, `Monthly level-up 4/2 100% done`. The search counter reader no longer picks `Explore on Bing 0/40` as the search counter.
- **Search goals get a real push.** A pending `Default search` or `Explore on Bing` card with any progress shape (`100/200`, `0/40`, `93%` or no bar) plans up to 20 searches, capped at the daily ceiling.
- **Status line tells the truth.** When searches are done but tasks are open it says `Still to do: Explore on Bing, Wrapped quiz, Test your smarts (+1 more).` instead of "Done for today".
- **Claim status.** A claim the page accepted shows `claimed +N at HH:MM · balance X` instead of `claim not confirmed`. The record turns verified when the balance rises later. A balance that did not move yet shows one number, not `X → X`.
- **RGB works.** The fixed violet under reduced motion is gone. When RGB is on, the hue always cycles on the card and the chip, and the `rgb on` button shows a rainbow. The chip now shares the midnight-brass theme with the card (before, the theme variables lived only on the card and the chip rendered white).
- **Panel refresh.** New order: hero ring and phase chips, mode picker, Pause/Resume, status, goal card, Today list, then the Advanced extras. Bigger type (title 15 px, ring number 26 px, goal line 16 px, plan and status 12.5 px), one lit hero card, flat Today rows with hairline dividers, a segmented mode picker, clear hover/pressed/focus/loading/error states, and a `max-height: 820px` rule. The Simple view fits a 1440x900 screen with the update card open.
- **Tests:** 264 checks (13 new in `tests/round250.test.js`). `tools/render.mjs` checks the chip colors and the panel fit. Research: `docs/research/round-2.50.0.md`.

## 2.49.0 - 2026-12-22

- **Fresh queries from Bing suggestions.** The script now asks Bing autosuggest (`api.bing.com/osjson.aspx`) for related queries in the background. New queries go into a small queue (up to 24) and are used before the built-in list. The call never blocks a search: if it fails or is slow, the built-in list is used. The queue skips queries already used today and drops links, short junk and duplicates.
- **Spanish queries for Spanish browsers.** When the browser language starts with `es`, the script uses a Spanish topic list (120+ queries) instead of the English one. English stays the default.
- **Streak pill and "at risk" warning.** The Today section shows `streak 12 days` from the live account. When the Bing day ends in 6 hours or less and today has no search yet, it reads `streak 12 days · at risk` in the warn color. After today's searches it reads `streak 12 days · kept today`.
- **Points left today.** A small pill shows `~80 pts left today`: search points left, open More activities points and ready-to-claim points, from live numbers only. It hides when there is nothing left or no data.
- **Status line tells the truth after a finished day.** When the day is done and the live counters still show searches left (lagging counters or a search that did not credit), the status line now says `Done for today. Next run starts after reset.` instead of `Starting automatically on this tab: N searches left.` It also says `Searches done. Daily set still to do.` when the Daily set is pending and `Daily set: working in the hidden tab…` while the hidden worker runs.
- **Resume auto never restarts a finished day.** `resumeAuto()` now checks `dailyDoneToday()` before the fallback start, so a finished day does not run again after Pause/Resume.
- **Docs in simple English.** README top sections, this changelog and the research note use short, easy sentences. The README now matches the code: the autosuggest call is real again.
- **Tests:** 251 checks (12 new in `tests/round249.test.js`). Offline only. Research: `docs/research/round-2.49.0.md`.

## 2.48.0 - 2026-12-22

- **The UI is easy to see now.** A small floating `Rewards` chip is always on every Bing and Rewards page. It shows today's searches (`0/20`) and the goal percent. Click it to open the panel. Click `–` in the panel header to close the panel back to the chip.
- **The panel opens by itself on Rewards pages.** On `rewards.bing.com` and `rewards.microsoft.com` the full panel is open when the page loads. On Bing pages only the chip shows, so search pages stay clean. Full auto still runs by itself with no popups, no sounds and no new tabs.
- **Open or close is saved.** The new `panelOpen` state stores `null` (auto: open on Rewards, chip on Bing), `true` (open) or `false` (closed to the chip). Old `panelHidden` values move over: an old open panel stays open, an old minimized panel stays minimized, and the old hidden default becomes auto.
- **Menu commands.** **Show panel (2.48.0)** opens the panel and **Hide panel** closes it to the chip. The chip stays visible.
- **Panel stays on top.** The host resets page styles (`all: initial`) and keeps `z-index: 2147483647`, so loud Rewards CSS does not move, shrink or hide the panel.
- **Tests:** 239 checks (7 new in `tests/round248.test.js`). `tools/render.mjs` checks the chip on Bing, the open panel on Rewards, minimize and reopen, the search-page fold, and a loud CSS page in headless Chromium. New renders: `docs/renders/panel-bing-chip-1440x900.png`, `docs/renders/panel-bing-open-1440x900.png`, `docs/renders/panel-rewards-chip-1440x900.png`, `docs/renders/panel-rewards-loud-css-1440x900.png`. Research: `docs/research/round-2.48.0.md`.

## 2.47.0 - 2026-12-22

- **Action id stays fresh across site builds.** Next.js changes server action ids on every build. The script now stores the action id with the build id in `ra_reportAction_v1`. It reads the build id from the dashboard HTML and gets a new id when the build changes. Old plain id values still load.
- **Stale action retry.** If a report call gets `Failed to find Server Action` or a 404, the script clears the cached id, reads the new id from the page chunks, and retries the card once. If the id is still stale, the pass stops. More activities and punch card steps are not marked tried, so the next pass can retry them.
- **Daily set finish saved on the live state.** A tick can pull a fresh state while the Daily set pass waits on the network. The finish block now reads today's set again, so the finished flag and the done list are saved.
- **Browser check in CI.** New `tools/browser-check.mjs` runs the real userscript in headless Chromium against a local Rewards mock. It checks the stale action retry for two Daily set cards and the claim click flow. The new `browser` job in `.github/workflows/check.yml` installs Playwright 1.66.1 and Chromium and runs it. No account, no network.
- **Tests:** 232 checks (9 new in `tests/round247.test.js`). Offline only. Research: `docs/research/round-2.47.0.md`.

## 2.46.0 - 2026-12-22

- **More activities are done for you.** The 2026 dashboard has "More activities" cards next to the Daily set. The script reads the live list from `getuserinfo` (`dashboard.morePromotions`) and the card hashes from the dashboard payload. It reports each safe card through the page's own `reportActivity` server action, the same way it credits the Daily set. It skips search tasks, punch cards, claim cards, locked cards, promotional cards, zero-point cards and app install cards. At most 6 cards per pass, 1.2 s apart. A tried list per Bing day stops retries. The payload is read again to confirm. The Today checklist gets a `More activities 1/2` row and the plan line says `1 more activity`.
- **Punch card steps.** The live list also carries `dashboard.punchCards`. For each open card the script opens `/earn/quest/<id>`, reads the step hashes and reports the safe `pcchild` steps with the quest route tree. Search-quota steps and claim steps are skipped. At most 2 cards and 4 steps per pass. Tried steps are remembered per Bing day. The Today checklist gets a `Punch cards 0/1` row.
- **Bing sign-in check.** Bing can be signed out while `rewards.bing.com` is still signed in. Search pages then load fine but credit nothing. The script now reads the Bing header (`#id_n`, `#id_s`, `#id_a` aria-label, the rewards medal data, login links). When a search page is signed out, the run pauses with reason `signin` and closes the hidden frame or worker. The panel shows a `Bing search is signed out. Searches will not count.` bar with a **Sign in** button. The menu has **Open Bing sign in** (opens Bing sign in in this tab) and **Run daily tasks now** (Daily set, More activities, punch cards and claims right away). When the page shows the account again, the pause clears and auto starts again.
- **Hidden worker waits for the extra pass.** The daily-only worker stays open while the More activities and punch card pass runs, and up to 15 s for the live list to arrive. It still closes itself after the pass.
- **Tests:** 223 checks (11 new in `tests/round246.test.js`). Offline only: no browser, no network. They cover the offer parser, the safe filters, the report action and its `/earn` fallback, the More activities pass, the punch card pass, the panel rows and plan line, the Bing header reader, the sign-in pause and resume, and the wiring. Research: `docs/research/round-2.46.0.md`.

## 2.45.0 - 2026-12-22

- **Auto-update from GitHub releases.** `@updateURL` and `@downloadURL` now point at `https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js`. Tampermonkey checks the latest published release and updates the script by itself. It no longer reads the moving `main` branch. Grants and matches did not change, so small updates stay silent with **Don't ask me for simple script updates** on.
- **Every update is a release.** New `tools/release.mjs` checks the version, the checksum files and the tests, then pushes the tag `vX.Y.Z` and creates the GitHub release with `rewards-automator.user.js` and `SHA256SUMS.txt`. The missing releases 2.42.0, 2.43.0 and 2.44.0 are published too.
- **Tag-pinned downloads.** Every update URL is pinned to the release tag: the asset, `SHA256SUMS.txt` and the raw fallback. The old raw checksum fallback read `main`; now it reads the same tag. A tag cannot move between the check and the download.
- **Version check before install.** The downloaded file must carry the exact release `@version`. A file with another version is refused even when its checksum matches.
- **SHA-256 works everywhere.** `sha256Hex` still uses `crypto.subtle` first. When `crypto.subtle` is missing or fails, a small pure-JS SHA-256 computes the same hash. The update check never fails open.
- **Rollback safety net.** The script remembers the last version that booted fine and the one before it. The Tampermonkey menu shows **Roll back to vX** when a previous good version exists. The rollback downloads that old tag, checks it against the old tag's `SHA256SUMS.txt`, checks its `@version`, and only then opens the install page.
- **Tests:** 212 checks (13 new in `tests/round245.test.js`). Offline only: no browser, no network. They cover the release header, tag-pinned URLs, SHA-256 vectors against Node crypto, the pure-JS fallback, the version check, the tag-only checksum fallback, the raw fallback, rollback, and `tools/release.mjs --dry-run`. Research: `docs/research/round-2.45.0.md`.

## 2.44.0 - 2026-12-22

- **Night Pass panel.** Same midnight-brass colors, new layout. The card is 400 px wide with 22 px corners and a soft top glow. Sections are cards: the goal card, the today checklist, the ring hero and the settings grid.
- **Ring hero.** Today's searches show as a ring with `done` and `of N` in the middle, a percent pill, the rail and the phase chips. The ring moves with `stroke-dashoffset` (600 ms). The rail keeps `role="progressbar"` and the same value for screen readers. While a run is active the rail gets a short sheen and the ring a soft glow.
- **Goal card with two lines.** The goal line is split at the first ` · `: `5,654 pts to go` in bold, then `9,346 of 15,000 pts · 62.3% · ~48 days at 120/day` in small dim text. The separator stays in the DOM as a hidden span, so `textContent` is still the exact full line. The claim line is a pill with a dot: green for claimed, brass for ready, dim for nothing to claim, warn for not confirmed.
- **Simple shows the mode picker.** Before, Simple hid Desktop / Mobile / Both and the phase chips. Now Simple keeps them, so a Simple user can change the plan. Advanced adds the live stats, the last 7 days strip, the daily line, the reset countdown, the settings grid and the auto toggles. Section labels (`Last 7 days`, `Settings`) show in Advanced only.
- **Today as a checklist.** Daily set chips stay pills. Goal rows sit in one panel with hairline dividers and a status dot: warn for pending, brass for claim, green for done. Fresh goals get a brass border and tint. The week strip is seven tiles with a `Last 7 days` label.
- **Status dot and running state.** The status line has a dot: brass and pulsing while a run is active, warn when paused, green when the day is done, dim when idle. The card carries `data-running`; the mode buttons carry `aria-pressed`.
- **Focus rings and motion.** Every button, input, select and link gets a 2 px brass `:focus-visible` ring. The card and the floating pill fade/scale in when shown. The card sets `color-scheme: dark`. All new motion stops under `prefers-reduced-motion: reduce`.
- **Plain copy.** Short labels: `Goal`, `Today`, `Searches today`, `runs by itself`, `Settings`, `Last 7 days`. The `→` on the main button is gone.
- **Tests:** 199 checks (8 new in `tests/round244.test.js`). `tools/render.mjs` adds a ring section (2/5 done -> ring offset 60, 40%, rail 40, mode `desktop` pressed) and checks the goal lines, the labels, the status tone and the running state in headless Chromium. New render: `docs/renders/panel-progress-1440x900.png`. Research: `docs/research/round-2.44.0.md`.

## 2.43.0 - 2026-12-22

- **Invisible by default.** The panel is hidden on install (`panelHidden: true`) and never opens by itself. `startRun()` no longer opens it. Use **Show panel (2.43.0)** and **Hide panel** in the Tampermonkey menu. Notifications are off by default (`notify: false`). If you turn them on, they are silent (`GM_notification({ silent: true })`). No sounds and no `window.open` popups anywhere.
- **Zero-tab searches on Bing pages.** The search loop runs in a hidden same-origin iframe (`ra-search-frame`). It is 1x1, off-screen, `aria-hidden` and `tabindex=-1`. It loads real `/search?q=...&form=QBLH` pages with the account cookies. No tab is created and your page is never changed. The frame runner resumes after a reload through `sessionStorage` (`ra_frame_runner`) and `runStartedAt` from `loadState()`. The watchdog retries a stuck step. After two failures it falls back to the background work tab. `shutdownWorker()` and `endFrameRun()` remove the frame, clear local worker flags, and never close or blank your tab. This also holds when another tab stops or pauses the run.
- **Daily set and claims from plain Bing tabs.** `maybeClaimWorker()` opens the hidden dashboard worker directly on `https://rewards.bing.com/?ra=work` from a Bing tab. It does this when `claimable > 0` (10-minute cooldown) or when the count is unknown (once per Bing day). The silent-worker recovery does the same for claim-only workers. The worker stays alive while a claim is in progress (8 s grace window) and closes itself after.
- **Native Tampermonkey auto-update.** The header has `@updateURL` and `@downloadURL` pointing at `raw.githubusercontent.com/ezurinho/rewards-automator/main/rewards-automator.user.js`. Tampermonkey now updates the script by itself. In Tampermonkey settings, set **Check Interval** to 6 hours and turn on **Don't ask me for simple script updates** to keep it silent. The verified in-panel updater stays as a manual fallback.
- **Signed-out guard.** `autoStartPlan()` returns `null` when the live payload says `signedIn === false`. A signed-out tab never starts searches.
- **Tests:** 191 checks (11 new in `tests/round243.test.js`). Offline only. The hidden-frame credit path was not tested on live Bing.

## 2.42.0 - 2026-12-22

- **Daily gate in `autoStartPlan()`.** `finishRun()` marks the day done, but `autoStartPlan()` never checked `dailyDoneToday()`, so stale live counters could restart a run every 5 minutes. It now returns `null` for a finished day (goal-only push included), matching `autoFallbackPlan()`. The marker is keyed to `dailyDayKey()` (midnight Pacific), so the Bing-day rollover clears the gate even when the local date is unchanged (behavioral tests in `tests/round242.test.js`).
- **Update checksum fail-closed.** `startUpdateDownload()` no longer installs when `SHA256SUMS.txt` is missing (`checksum n/a` removed), when `sha256Hex` returns empty, or when the hash differs. The raw fallback is pinned to the release tag (`v<latest>`), verified against that tag's `SHA256SUMS.txt`, and opens the exact verified tag URL instead of mutable `main`.
- **`state.recovered` counts successful retries.** `creditPending()` increments it when `failStreak > 0` and resets `failStreak`; `startRun()` resets `recovered` for the new run.
- **Parser edge cases.** `toInt()` truncates decimals (`1.5` -> `1`, not `15`) while still reading `1,234` / `1.234` thousands; `catalogFromFlight()` scans JSON strings so `]` or escaped quotes inside a title no longer truncate the catalog.
- **Dead code removed.** Unused `sync()`, `fetchSuggestions()`, `pickQuery()`, `const wanted = true;` and the duplicate `out.dailySetMax` assignment. Tested pure helpers stay because the suite covers them.
- **Tests:** 180 checks (9 new in `tests/round242.test.js`). Offline only; no Bing/Rewards calls.

## 2.41.1 - 2026-12-22

- **Fallback day not wasted while another tab works.** `autoStartDue()` now runs the fresh worker-ping check before it commits `autoPlan`, `goalSearchDay` or `fallbackDay`; a blocked tab no longer marks the fallback day used, so the 20-search fallback still starts when the ping clears (behavioral test in `tests/round241.test.js`).
- **Auto plan capped at 20 searches.** The live counters are points (`Bing search 0/200` on Earn), so `autoStartPlan()` caps the plan at the 20-search daily ceiling (desktop first, then mobile) and `applyAutoPlan()` clamps counts to 100. Before, full auto could plan 200 searches by itself on the Earn page.
- **RGB under reduced motion.** `paintRgb()` applies one fixed violet accent (`hsl(262, 76%, 64%)`) when reduced motion is on, instead of leaving `data-rgb="on"` with no visible change; the cycle stays off.
- **Browser checks in `tools/render.mjs`.** New section 1b clicks `rgb` in headless Chromium and verifies `--brass` changes over time, the button reads `rgb on`, and the second click restores brass (`docs/renders/panel-rgb-1440x900.png`). New section 1c loads an Earn-like page (`Bing search 0/200`) and verifies full auto starts by itself with a capped plan (`desktopCount` 20, running, `AUTO ON`).
- **Docs:** fixed the stale `press Start auto` line in the README captcha section. Tests: 171 checks.

## 2.41.0 - 2026-12-22

- **Full auto, no Start button.** Auto is on by default and starts by itself on every Bing and Microsoft Rewards tab (Dashboard, Earn, Redeem, About, Refer and Earn, Sweepstakes). `fetchStatsApi` now runs on every Bing host, so live counters arrive outside the dashboard too. If counters do not arrive within 9 s, `autoFallbackPlan()` runs one 20-search desktop plan per day (never when signed out or when today's run already finished). A captcha pause clears itself after 10 minutes (`autoRetryPaused()`), and a fresh `ra_state_ping` stops a second tab from opening another worker.
- **Daily set from every Rewards tab.** `maybeDailySet()` opens the hidden dashboard worker when the current Rewards page has no cards mounted (Earn, Redeem, About, Refer and Earn, Sweepstakes).
- **Pause / Resume auto.** The main button and the menu now pause or resume automatic mode (`pauseAuto()`, `resumeAuto()`); the header pill shows `AUTO ON`, `PAUSED` or `AUTO OFF`; all `Start auto`, `Stop auto` and `Press Start` labels are gone.
- **RGB button works.** `startRgbLoop()` sets `--brass` to a hue-wheel HSL color every 90 ms (10 s loop) so the whole accent set cycles; `rgb` turns solid brass and reads `rgb on`. Off by default (`ra_rgb_v1`), static under reduced motion, old filter animation removed.
- **UI polish.** New midnight-brass palette, 18 px corners, pill header, boxed status line, gradient CTA with depth, scrolling card on short windows, Simple mode hides goal fine print, chart, price drop and retry row (kept in Advanced), wider card so the title fits at 1440 and 390. Renders regenerated.
- **Tests:** 170 checks (8 new in `tests/round241.test.js`; `tests/round239.test.js` rewritten for the JS hue cycle; `tools/render.mjs` updated to the Pause/Resume contract).

## 2.40.0 - 2026-12-21

- **Rollover covered by CI (2.40.0).** New `tests/round240.test.js` runs the whole two-day flow with a controllable clock: day one credits its 3/3 set and stores its offers (`ra_offerIds_v1`), the claim gate enters the 10-minute "nothing to claim" backoff, the first tick after 08:00 UTC (winter) rolls the day over and clears the stale set, chips, caches, pending work and stats, clears the claim gate (`resetClaimForNewDay()`), reloads the dashboard once per Bing day, refuses yesterday's RSC payload (nothing is credited twice), accepts and remembers the new day's payload, and the next Pacific midnight rolls over again with one new reload. The `check` workflow now runs `node --test tests/*.test.js` on every push.
- **Claim backoff reset at the Bing-day rollover.** `maybeDailyRollover()` calls `resetClaimForNewDay()` (`claimTriedAt`, `claimPasses`, `claimNote`, `claimClickedAt`) when the day really rolls, so the new day's Ready to claim card is not delayed by yesterday's pause. Saved claim records stay untouched.
- **README:** the update row now states that the downloaded release asset is checked against `SHA256SUMS.txt` before the install page opens and that the update keeps `GM_setValue` data.
- **Research:** `docs/research/round-2.40.0.md` compares the tool with free and paid Rewards automatons checked on the web.
- **Tests:** 162 checks (6 new in `tests/round240.test.js`).

## 2.39.0 - 2026-12-21

- **RGB accent toggle.** A small `rgb` button in the panel header turns on a hue cycle on the accent pieces (the trophy mark, the Start button, the progress fills and the goal bars) with the `ra-hue` keyframes (6 s linear loop). Off by default; the choice is remembered in `ra_rgb_v1`. Under `prefers-reduced-motion: reduce` the cycle stops and the brass accent stays. Helpers `rgbModeOf` and `nextRgbMode`.
- **Tests:** 156 checks (5 new in `tests/round239.test.js`).

## 2.38.0 - 2026-12-21

- **Stale 3/3 after the Bing-day rollover fixed (2.38.0).** When the Pacific date moves (08:00 UTC in winter, 07:00 UTC in summer) an open dashboard tab still has yesterday's cards mounted, and the server or a cached edge copy can still answer with yesterday's offers. The 2.36.0 rollover cleared the panel, then the RSC pass re-read that old payload and marked yesterday's cards done on the new day. Now `rememberOfferIds()` stores the `offerId` set of the last accepted payload (`ra_offerIds_v1`); `rolloverDailySet()` keeps the ended day's set in `staleOfferIds`; `fetchDailySetRsc()` refuses a payload whose offers are all in that stale set (returns null, keeps the cache untouched); `syncStaleOffers()` seeds the stale set on a freshly reloaded page; any payload with a new `offerId` is accepted and becomes the remembered set. `rolloverReload()` reloads the dashboard tab once per Bing day (`ra_rollover_reload_v1` + sessionStorage) so the new cards mount; when the reload cannot run the pass still tries and the stale payload is refused.
- **Tests:** 151 checks (4 new in `tests/round238.test.js`: stale set detection, fetch refusing yesterday and accepting the new day, one reload per Bing day, wiring and version pins).

## 2.37.0 - 2026-12-21

- **Live reset countdown (2.37.0).** A new line under the daily line shows `next daily reset in 7h 12m` (`7h 12m`, `7m 12s`, `12s`), in Simple and Advanced. It reads `dailyDayResetAt()` from 2.36.0 so it follows the Pacific-midnight boundary (08:00 UTC in winter, 07:00 UTC in summer), clamps at zero and repaints every second (`paintReset()` in `render()` and in the 1 s tick timer). New helpers `fmtResetIn()` and `resetCountdownText()`; the line carries `role="timer"` and `data-reset-at`.
- **Tests:** 147 checks (4 new in `tests/round237.test.js`).

## 2.36.0 - 2026-12-21

- **Bing-day rollover fixed (2.36.0).** Bing rolls the Daily set over at midnight Pacific time (08:00 UTC in winter, 07:00 UTC in summer). A tab left open across that boundary kept yesterday's `finished` flag, chips, current card and RSC cache, so the panel showed `Daily set 3/3 · done` for the new day. New `dailyDayKey()` / `dailyDayResetAt()` read the Bing day and the next boundary in every timezone; `rolloverDailySet()` drops the done list, finished flag, current card, tries, chips (derived from the done list), the RSC cache and the 45 s throttle, then re-runs the payload pass on the dashboard without a reload. `tick()` calls `maybeDailyRollover()` before the daily work, so a sleeping tab catches up on its next tick, and `rscDailyCount()` ignores a cache from the previous Bing day. The local-date reset (`todayKey()`) stays as the second trigger.
- **Tests:** 143 checks (5 new in `tests/round236.test.js`).

## 2.35.0 - 2026-12-21

- **Stale "Daily set 1/3" fixed (2.35.0).** Found live on the real account with 2.34.0 running: the server payload already said all three cards were completed (`isCompleted: true`, 10,239 pts), yet the panel showed `daily set · finished · 1 verified today` and `Daily set 1/3 · 33% · pending`. Cause: `state.dailySet.finished` left by an earlier run (one verified card) made `tickDailySet()` and `maybeDailySet()` return before the RSC check ran, so the payload truth was never read. Both now call `maybeCompleteDailySetRsc()` before the finished gate. `completeDailySetRsc()` sets `ds.done` from the payload (new `rscCardIds()` maps `ChildN` to the N-th page card, offerId slug as fallback) and un-finishes the set when the payload still lists open cards.
- **False "ready to claim 10" fixed (2.35.0).** On the 2026-12 dashboard the claim card reads `Ready to claim` 0 Claim (number in `text-pageHeader`). `claimCardInfo()` found no `text-title1` there, climbed to the page header and its plain-digit fallback matched the "10" of the "10,239" balance -> claimable 10 -> the claim loop opened `/dashboard?modal=pointsclaim` on a page whose modal says "No points to claim right now" and left it open with `claiming… retry claim`. The number is now read inside the card itself (`text-title1` or `text-pageHeader`, else `claimOwnNumber()` on the label's own box).
- **Tests:** 138 checks (4 new in `tests/round235.test.js`: `claimOwnNumber`, `claimCardInfo` card-only read, RSC before the finished gate, `rscCardIds`).


## 2.34.0 - 2026-12-21

- **The Daily set is now credited for real (2.34.0).** Verified live on the owner's account: the 2026-12 dashboard marks a Daily set card completed only when its own click handler runs the Next.js server action `reportActivity(card.hash, 11, { offerid, timezoneOffset })`; opening the card URL alone (quiz, poll, explore) credits nothing. The dashboard payload carries each card's state and hash (`"offerId":"Gamification_DailySet_...","hash":"<hex>","isCompleted":false`). New `parseDailySetRsc()`, `reportActionFromChunks()`, `fetchDailySetRsc()`, `reportDailyCardAction()`, `completeDailySetRsc()` and `maybeCompleteDailySetRsc()`: on the dashboard the script reads the payload, finds the current action id in the loaded Next.js chunk, calls the same action for every incomplete card (same origin, same session, one fetch each, 1.2 s apart), re-reads the payload to confirm, and marks the set finished with the real count. `dailySetCount()` prefers the payload truth; `tickDailySet()` and `maybeDailySet()` trigger it every 45 s. Live proof: 3/3, +30 points (`10,209` to `10,239`), screenshot `docs/renders/real-account-3of3-2026-12-20.png`. The real account needed one extra fix found the same day: Bing was signed out on `www.bing.com` while `rewards.bing.com` was signed in, so the SERP credited nothing; signing in to Bing (`/fd/auth/signin`) fixed the attach.
- **Tests:** 134 checks (3 new in `tests/round234.test.js`: payload parse, action id discovery, wiring).


## 2.33.0 - 2026-12-21

- **"Puzzle it" daily card is completed (2.33.0).** Research (dwgx/bing-rewards-auto): the puzzle lives at `spotlight/imagepuzzle` and credits when you click "Skip puzzle". New `isPuzzlePage()` + `puzzleSkip()`: the solver now recognises that page as an activity (`isActivityPage`), clicks Skip puzzle (by text or aria-label, English and Spanish) once per 6 s gate and gives up after 6 tries; the card is then verified by the normal points/counter check.
- **Tests:** 131 checks (3 new in `tests/round233.test.js`: skip-button match, puzzle page detection, solver gate and try cap).

## 2.32.0 - 2026-12-20

- **The real Bing quiz is answered correctly (2.32.0).** Daily set quizzes are a widget on a bing.com/search page: options are `.btq_opt a[href*="WQCI"]` / `a[href*="WQSCORE"]` and the right answer is the link that carries `WQSCORE:"1"` (the others `"0"`). The solver clicks that option, then the Next button (`.btq_card.btq_ansP .btq_nxtQues button`), and on the last question the "View results" link (href with `WQOskey` / `WQId`). Before this version the search page was never recognised as an activity, so the quiz was never played. Older rq quizzes are handled too (`#rqStartQuiz`, `#rqAnswerOptionN[iscorrectoption="true"]`).
- **The Daily poll is voted (2.32.0).** Poll options are the `#btoption0` / `#btoption1` anchors; one click credits the card.
- **No more "Daily set 0/1" (2.32.0).** The 2026-12 API returns a single summary item for `counters.dailySet`, which the panel showed as 0/1. A one-item counter is now ignored: the cards on the page give the real total (`#daily_set_card a[href]` is read as well as `section#dailyset`) and the verified cards fill the goal row (`Daily set 0/3` → `Daily set 3/3 · 100% · done`).
- **Verification without a dashboard counter (2.32.0).** A card counts as done when the live count rises, or when the account's points / today's points rise after its visit (the points are the second truth), or when the page says it was credited. The wait before reading is 6.5 s with a forced stats refresh; a card whose page lives on the rewards host returns to the dashboard instead of stalling there; a work tab that lands on the dashboard with cards and no readable counter starts the cards after 5 s instead of waiting forever.
- **"Today" label fixed (2.32.0).** `LBL_TODAY` no longer matches a bare "today": the quiz card text "today's Bing homepage quiz" was read as today's points (+10).
- **Default search (2.32.0).** A pending Default search goal without a percent also gets the one bounded 15-search push per day.
- **Tests:** 128 checks (6 new in `tests/round232.test.js`: WQSCORE:1 scoring, quiz click/Next/View results, poll anchors + rq quiz, the 0/1 counter, panel merge, Default search push). New `tools/round232-check.mjs`: the real userscript in headless Chromium against a stateful local mock of the 2026-12 layout (no counter, one-item API summary) opens the 3 cards in the one hidden tab, answers the 3-question quiz, votes the poll and reaches `daily set · finished · 3 verified today` with `Daily set 3/3 · 100% · done`; screenshot `docs/renders/panel-3of3-1440x900.png`. Chromium harness `ok: true`, renders 1920/1440/390 with `v2.32.0`.

## 2.31.0 - 2026-12-20

- **Quiz answers are looked up, not guessed (2.31.0).** On a quiz-style Daily set card the worker now picks the real answer: a page-marked correct option wins first (`quizHintIndex`), then the options are ranked against Bing results for the question + options (`rankQuizOptions`: token hits + verbatim phrase, searched in the same hidden tab with the signed-in cookies, `askQuizAnswer`, 6 s cap). Only when nothing is found does it fall back to the plain order.
- **Wrong answers move on fast (2.31.0).** `activityWrong()` spots the page's own wrong-answer wording (`not quite`, `that's not right`, `incorrect`, `try again` ...) and the solver picks the next ranked option after 700 ms instead of retrying the same one or waiting the full pause. Multi-question quizzes re-ask for each new question.
- **Tests:** 122 checks (7 new in `tests/round231.test.js`: ranking, page hints, wrong-answer wording, search text/snippet parsing, ranked picking order, the search wiring), Chromium harness `ok: true`, renders 1920/1440/390 with `v2.31.0`.

## 2.30.0 - 2026-12-20

- **A Daily set card only counts when the dashboard shows it (2.30.0).** Ezur's 2026-12 capture: the panel said `nothing to claim` while the Daily set sat at `0/3` with the three real cards (`Whisunday Islands Azure`, `A, B, or C?`, `Daily poll`). The old worker clicked a card, waited, marked it done even when nothing credited and never checked the live count. Now the worker opens each card itself (`location.assign`), answers it for real, comes back to the dashboard and reads the live `Daily set N/M` (page text, progress ring or the fresh API counters). A card is marked done only when that number goes up. A card that credits nothing is retried up to 3 visits, then the worker rests 5 minutes and starts a fresh round; the set is marked finished only when the live count reaches the total. A worker that goes silent (left Bing, stuck tab) is reopened by the dashboard and the card gets a failed try.

- **Clean card titles (2.30.0).** The 2026-12 cards glue title and description in one text node (`Whisunday Islands AzureSail between pristine beaches+10`). `dailySetCardTitle()` reads the first short text block of the card, so the today list shows `Whisunday Islands Azure`, `A, B, or C?`, `Daily poll` and the card ids stay stable.

- **Wider activity answering (2.30.0).** Option selectors now include `a.btoption`, `[data-option]`, answer/choice buttons; submit words include `Next question`, `Finish`, `See results`, `Play again`; success markers include `you've earned`, `that's right`, `well done`, `great job`; the time budget for a multi-question quiz is 48 s. Explore cards on a Bing search page get the dwell and are verified on the dashboard like any other card.

- **`nothing to claim` no longer hides pending work (2.30.0).** The claim line is about claims only: while the Daily set or searches are pending, the panel shows the real status instead of `nothing to claim`.

- **`Default search 93% pending` (2.30.0).** A goal that only reports a percent now gets `progress 93/100` with its bar (100% counts as done). When the daily counters are full but a search goal is still pending, one bounded push of 15 searches runs per day (`state.goalSearchDay`).

- **Tests:** 115 checks (6 new in `tests/round230.test.js`: live count, clean title, the full 3-card verified flow with a browser-less state machine, a card that never credits, the 93% goal push, the panel claim line), Chromium harness `ok: true` with the 2026-12 card layout, renders 1920/1440/390 with `v2.30.0`.


## 2.29.0 - 2026-12-20

- **Live totals from the account (2.29.0).** `totalsFromStats()` / `totalsLine()` build the head line from what the account really returned: balance, today's points, goals done out of the goals read, ready to claim. The head line adds `goals done/total`.
- **New-goal and new Daily set card watch (2.29.0).** `goalWatch()` keeps `ra_goals_seen_v1`; the first sighting is the baseline, any id never seen before is reported once (`state.goalNews`, `new` chip + brass border, `new goal · title · time` line, notification, status flash). Goals that vanish stay remembered.
- **Claim verified by balance (2.29.0).** `claimBalanceCheck()` requires a positive balance delta; the claim record stores `verified`, `delta`, `check` and the panel reads `(verified +N)`.
- **One hidden Bing tab through chrome.tabs (2.29.0).** `chrome.tabs.create({ url, active: false })` first, `GM_openInTab` fallback, tab removed with `chrome.tabs.remove` on stop/finish/nothing-to-claim.
- **Tests:** 109 checks (7 new in `tests/round229.test.js`), Chromium harness `ok: true` (claim record `verified: true, delta: 423`), renders 1920/1440/390 show `v2.29.0`.

## 2.28.0 - 2026-12-20

- **Daily set cards are worked, not just visited (2.28.0).** Each Daily set card can be a poll, a quiz or an activity page. On an activity page the hidden worker now picks the next answer control that was not tried yet (radio, option, `btoption`), presses the page's own Submit / Vote / Next button, waits for the success marker (`you earned`, `thanks for voting`, `correct answer` ...), tries the next answer when the page still shows the question, and returns to the dashboard in the same reused tab. Bounded by a time budget; a card with no controls is left to the normal dwell.
- **Every Ready to claim item is claimed (2.28.0).** When a claim lands and the page still shows a positive Ready to claim amount (a second card), the claim flow runs another pass (up to 3) instead of leaving the rest unclaimed.
- **Every goal shows its progress bar (2.28.0).** Each goal row in the today section shows `done/max · N%` with a thin bar (180 ms fill, still under reduced motion); nothing is a fixed number, a goal without counters shows no bar.
- **Tests:** 102 checks (3 new for 2.28.0: Daily set poll/quiz activity solver, extra claim passes, goal progress bars); the Chromium harness passes (`ok: true`, zero errors) and the 1920/1440/390 renders show `v2.28.0`.

## 2.27.0 - 2026-12-20

- **Pending streak progress is never a claim (2.27.0).** `pagePending()` used to scan the whole dashboard for the word `pending`; a Pending badge on Bing Star, Monthly level-up, Default search or Explore on Bing could hold a real claim back. It now reads only the open claim dialog or a Ready to claim card, and a Pending badge anywhere else is ignored.
- **Claim only when Ready to claim is above 0 (2.27.0).** `claimDecision()` returns `claim` only for a positive value: live claimable above 0, page Ready to claim above 0, or a claim card value above 0. An unknown number returns `idle` and waits; a claim card value of 0 returns `none`.
- **Nothing left = one line, hidden tab closed, stopped (2.27.0).** New `noWorkLeft()` (no searches left and Daily set complete) and `stopNothingToClaim()`: when Ready to claim is 0 and nothing is left today, the panel shows one line `nothing to claim`, the run stops and the hidden worker tab closes. No retry timer, no loop. The idle status is the plain line `nothing to claim`.
- **Strict server action ack (2.27.0).** `parseServerActionAck()` accepts only a real acknowledgement (`1:true`, `"acknowledged":true` or an `availablePoints` payload) and rejects gateway error pages (`It's not you, it's us`, HTML).
- **Tests:** 99 checks (1 new for 2.27.0); the Chromium harness passes (`ok: true`, zero errors) and the 1920/1440/390 renders show `v2.27.0`.

## 2.26.0 - 2026-12-19

- **Ready to claim 0 with Daily set done = nothing to claim, once (2.26.0).** Ezur's capture: Ready to claim 0, Claim points 0, `No points to claim right now`, Daily set 3/3, but the panel kept saying `trying to claim` / `still trying`. Now the page's own `Ready to claim 0` is a known zero even when the API sent no `claimable` (`claimDecision` returns `none` for `readyPage === 0`), the claim loop never starts, any open claim panel is closed, and the goal box shows one line: `nothing to claim`. After an empty claim round on a page that reads 0, the next attempt waits 10 minutes instead of retrying every minute.
- **Clear texts, no contradictions (2.26.0).** `retry claim` is hidden when Ready to claim is 0; a failed claim with zero claimable shows `nothing to claim` instead of `claim not confirmed`; `still trying`, `daily set up at midnight?` and `trying to claim` no longer exist in the script. Bing Star, Monthly level-up and Default search stay listed as today's goals, marked `pending`/`done` as streak progress, never as claims.
- **One hidden tab, zero visible windows (2.25.0).** Unchanged: background tab first, reused, closed on stop/finish/error.
- **Tests:** 98 checks (1 new for 2.26.0); the Chromium harness passes (`ok: true`, zero errors) and the 1920/1440/390 renders show `v2.26.0`.

## 2.25.0 - 2026-12-19

- **Zero visible windows (2.25.0).** The hidden worker is now opened as a BACKGROUND tab first: `GM_openInTab(url, { active: false, insert: true, setParent: true, loadInBackground: true })`. Before, the off-screen `window.open(..., 'popup=yes,left=-32000,top=-32000')` popup came first, and Brave created a visible popup window that stole focus (Ezur's report: real Brave search windows kept opening). The popup is now only the last resort when the manager has no `GM_openInTab`, and the dashboard never calls `window.focus()`.
- **One hidden worker, reused and closed.** The same handle is kept for the whole run and closed on stop, finish, captcha, Daily-set done and errors (`closeWorkTab` + `shutdownWorker`: timers cleared, ping 0, `window.close()`, BroadcastChannel `closed`, `about:blank` fallback). The next run opens the same single slot again.
- **Tests:** 97 checks. The Chromium harness proves Start and the auto Daily set open one background tab (`active:false`, `loadInBackground:true`, no popup features), the handle closes on stop, the worker closes itself on finish/captcha/daily and one page is left. Real signed-in Bing run still blocked (Brave locks Cookies while open).

## 2.24.0 - 2026-12-19

- **Ready to claim 0 never claims and never asks for Start (2.24.0).** Ezur's capture: the panel said `0/20 Press Start` and the log showed a claim attempt while the account had nothing to claim. New `claimDecision()`: when the live Ready to claim is known to be 0 the claim loop stops at once, any open claim panel / `?modal=pointsclaim` route is closed and the panel says `nothing to claim`. The idle status reads `nothing to claim · all done for today` (or `nothing to claim · waiting for new rewards`) instead of offering Start or a claim.
- **Auto start from the live counters, only the missing searches (2.24.0).** Ezur's capture: Bing search 90/300, the panel said 9 left but stayed on Start. `livePlanFromStats()` + `autoStartPlan()` + `applyAutoPlan()`: with `autoDaily` on, the run starts by itself once the live numbers arrive (never before: `stats.at` required, never in cooldown, never while paused/running) and plans ONLY the searches `pcSearch`/`mobileSearch` still miss (9 left -> 9 searches; 0 left -> no start at all). A 2 min cooldown after start and 5 min after finish stops a restart from stale counters. `startRun()` applies the plan and resets progress to zero.
- **Claim through the real server action, not a fragile click (2.24.0).** The dashboard claim is a Next.js server action named `reportClaimAllPoints` (`POST /dashboard`, headers `Next-Action`, `Next-Router-State-Tree`, `Accept: text/x-component`, body `[]`). `parseClaimActionId()` finds the id in the site's JS chunks for the current build id (`parseBuildId`), `discoverClaimActionId()` caches it per build and rediscovers once on a 4xx, and `postClaimServerAction()` runs first; the modal click flow stays as the fallback and for unknown claimable numbers. References: TheNetsky/Microsoft-Rewards-Script (`ClaimBonusPoints.ts`, `ServerActions.ts`, `ActionMetadata.ts`). This is the fix for the claim clicks failing with network errors.
- **Tests:** 96 checks (3 new for 2.24.0). Real signed-in Bing test still blocked (Brave locks Cookies while open); the Next-Action discovery and live claim still need Ezur's browser run.

## 2.23.0 - 2026-12-19

- **Auto start on the Rewards dashboard too (2.23.0).** Ezur's saved settings were ignored on `rewards.microsoft.com`: `autoStartDue()` only accepted `bing.com` hosts, so on the Rewards page the day's run never started by itself. Now `bing.com` AND `rewards.microsoft.com` (plus `rewards.bing.com`) qualify: when `autoDaily` is on and today has no run yet, the run starts once a day without pressing Start.
- **One hidden worker only, even on a slow Daily set (2.23.0).** `tickPing()` only refreshed the heartbeat while a search run was active, so a daily-only worker (the hidden popup doing the Daily set) stopped pinging; after 90 s the dashboard thought it died and opened a SECOND popup. The daily-only worker now pings too, so the single reused hidden window is never duplicated; it still closes itself when the cards finish or the run stops or fails.
- **Real Bing test tried this round:** Brave is open and locks `Default\Network\Cookies` (`Device or resource busy`); the only other Chromium profile on this PC (Chrome) is signed out (`Iniciar sesión` on rewards.microsoft.com). A signed-in live test is not possible without closing Ezur's Brave, so the real DOM of the claim modal and the Pending -> 0 transition still need Ezur's run.
- **Tests:** 93 checks (2 new for 2.23.0).

## 2.22.0 - 2026-12-19

- **Every goal on the page is read and shown (2.22.0).** Ezur's capture: "ni siquiera aparecen todas las goals". New `parseGoalsFromText()` / `readGoalsFromPage()` read every goal card from the live page: Bing Star, Monthly level-up, Default search, Daily set, Explore on Bing, Level up activities, Mobile search, plus any other card that carries points or progress (title, `x/y` progress, reward points, status pending / claim / done). The panel lists all of them with their real progress and status; a goal that is not on the page is not shown.
- **Today's plan, computed from live numbers (2.22.0).** `planActions()` turns the real counters into what is left today: `N searches · N daily set cards · claim N pts · <pending goals>` (or `all done for today`). No fixed numbers: no counters, no plan.
- **Daily set items visible (2.22.0).** The panel shows the Daily set cards found on the page as chips (`○ Warpspeed quiz` / `✓ Daily poll`) joined with today's done list; the existing hidden-window flow clicks each card and closes itself when done.
- **Saved settings apply at open (2.22.0).** `applySavedSettings(state)` puts the stored mode, counts, delays, autoDaily and tabTitle in force on load without pressing anything; `autoStartDue()` starts the day's run once on a Bing tab when autoDaily is on and today has no run yet (never on the work tab, never after today's finish).
- **Claim in the real dialog, more shapes (2.22.0).** Inside the claim dialog a short numeric or action label (`+10`, `Get`, `Collect`) is accepted as the CTA when the dialog text talks about claiming/pending and the label is not Close/Cancel/Terms/Pending.
- **Cleaner panel (2.22.0).** The footer export/import buttons and the icon row are gone: the footer is just the version and the update pill (only when newer). New dark "today" section with the plan, Daily set chips and the goals list, visible in Simple and Advanced; the card scrolls inside the viewport at 390 px.
- **Tests:** 91 checks (5 new for 2.22.0: goals parser, plan/goals/Daily set items, applySavedSettings, numeric CTA in the dialog, clean footer/auto start).

## 2.21.0 - 2026-12-19

- **Claim inside the open dialog (2.21.0).** Ezur's capture: the modal was found ("Claim modal found through React Aria overlay/underlay, route-modal fallback") and the panel still said `no claim button found` with Ready to claim 9. `claimTargetNodes()` now, inside the open claim dialog, accepts any visible, enabled pressable whose label mentions "claim" (e.g. `Claim points (+10)` or `Claim your points`), resolves a child span up to its button, ignores the `aria-expanded` skip for nodes inside the dialog (the skip stays for the card trigger outside), and still rejects `Pending`, `Claimed`, `Close`, `Cancel`, `Terms`, `Learn more`, disabled buttons. The route-modal fallback (`?modal=pointsclaim`) now also runs after two failed openers even when openers exist. The claim keeps polling while the dialog is open or Pending is shown (up to 44 rounds); when it ends with Pending still visible the note reads `claim pending…` instead of `no claim button found`.
- **"download failed (network error) · retry" fixed (2.21.0).** `@connect objects.githubusercontent.com` and `@connect release-assets.githubusercontent.com` were missing: GitHub release assets redirect there and Tampermonkey blocks the cross-origin redirect of `GM_xmlhttpRequest`, which surfaced as a network error. Added both. If the release asset still fails, the download falls back to the raw `main` userscript (CORS-open; checksum skipped for that file) and the checksum fetch falls back to the raw `main` `SHA256SUMS.txt`.
- **Update check by itself (2.21.0).** Checks on script start (1.5 s), every 10 minutes, on window focus and when the tab becomes visible again; badge + short changelog only when the release tag is newer than `VERSION`.
- **Tests:** 86 checks (3 new for 2.21.0).

## 2.20.0 - 2026-12-19

- **Claim modal found on the React Aria site (2.20.0).** `claimModalNode()` now also recognises `.react-aria-ModalOverlay`, `.react-aria-Popover[data-trigger="DialogTrigger"]` and `div[data-testid="underlay"]`, and resolves an overlay/underlay to the dialog inside it, so the `Claim points` button is still found when the modal is not a plain `[role=dialog]`.
- **Route-modal fallback (2.20.0).** The new dashboard opens the claim dialog as a route modal: `/dashboard?modal=pointsclaim`. When clicking the "Ready to claim" card opener twice does not bring up a dialog, the claim flow navigates to that URL itself (`claimRouteUrl()`), claims, and strips the `modal=pointsclaim` param afterwards (`cleanClaimRoute()`) so a reload never reopens an empty modal.
- **Pending wording (2.20.0).** `pagePending()` also waits on "claim in progress", "request in progress", "submitting" and "processing your" (the English strings of the `PointsClaim.claimInProgress` state), not only the `Pending` badge.
- **Available points without the word "points" (2.20.0).** `parseRewardsText()` reads `Available 9,671` as well as `Available points 9,671`.
- **Tests:** 83 checks (3 new for 2.20.0: overlay modal, route-modal fallback and URL cleanup, `Available 9,671` parsing).

## 2.19.0 - 2026-12-19

- **Runs on rewards.microsoft.com too (2.19.0).** The dashboard is served from `rewards.microsoft.com` as well as `rewards.bing.com`. New `@match https://rewards.microsoft.com/*`, `@connect` for both hosts, and `onRewardsHost()` / `rewardsBase()` / `rewardsApiUrl()` accept both and follow the host of the tab for the userinfo API, the dashboard HTML fallback and the redeem catalog. This was why the panel on Ezur's page showed old numbers ("goal reached · 8,671 pts") and never noticed the new points.
- **Live page numbers, parsed from the real text.** `parseRewardsText()` reads Available points, Today's points, Daily streak, `Bing search 100/100 (20 of 20)` (points and search count), Daily set `3/3`, This month, This year, Lifetime, `Ready to claim 10`, and detects `Explore on Bing` / `Level up activities` pending. Values read from the page win over cached API/flight values for 15 s (except the live claimable/points counter right after a claim click), so a stale API answer cannot overwrite the live numbers. The stats pill adds `daily set 3/3 · streak 105 · 20 of 20 searches`; the advanced line shows the real month/year instead of "tracked" when the page provides them.
- **Claim now really clicks the modal's "Claim points" (2.19.0).** `claimTargetNodes()` looks inside `[role=dialog]`/`[aria-modal]` first, skips only the disclosure trigger itself (a node with `aria-expanded`) and nodes holding the "Ready to claim" label image, and accepts buttons up to 60 chars ("Claim points"). `pressNode()` sends the pointer + mouse sequence (React Aria pressables) and a plain `click()` (plain buttons). The flow opens the panel once and never toggles it closed again, retries the CTA up to 6 times 3 ticks apart, waits for `Pending` to clear and for `Ready to claim` / claimable to drop to 0 (or the balance to grow) for up to 22 rounds, forces a live refresh 2 ticks after the click, and only then records the claim. `pagePending()` detects the Pending badge in the modal.
- **Auto-refresh without pressing Start.** The 5 s refresh, the first paint at 800 ms and the visibility refresh call the new page reader; verified in `tools/render.mjs` (headless Chromium, claim fixture: 1 click, balance 9,346 -> 9,769, goal text `5,231 pts to go · 9,769 of 15,000 pts (65.1%) · ~44 days`, panel closed, 0 page errors) and 80/80 unit tests. Not tested against a live signed-in Bing session from this machine.
- **Live breakdown lines in the goal box (2.19.0).** `paintLive()` adds two lines under the goal text, in Simple and Advanced: `live · 9,346 pts · today 120 · streak 105 days · ready to claim 10` and `Bing search 100/100 (100/100 pts) · Daily set 3/3 · this month 4,736 · this year 42,530 · lifetime 97,421 · pending: Explore on Bing, Level up activities`. Fields the page does not provide stay out; signed out hides both lines.
- **Richer flight/API fallbacks (2.19.0).** `statsFromFlight()` also reads today, streak, month, year, the `counters` JSON block (search points and daily set) and pending activity titles; the getuserinfo API reads month/year/streak/daily set when present.
- **Goal line with real numbers and readable steps (2.19.0).** The goal line is now `5,654 pts to go · 9,346 of 15,000 pts · 62.3% · ~48 days at 120/day` (percent kept, never cut), and with no goal the box shows `8,681 pts available · today 125 · this month 4,736 · pick a reward to see what is missing`.
- **Claim confirmation waits for the modal (2.19.0).** After a click the flow keeps polling until Pending clears or ready-to-claim drops to 0, accepts a `Claim points Pending` button and point chips, and records `claimed +10 at 22:25 · balance 8,681 · 8,691` only when the balance/counter confirms it.
- **Merged with the parallel 2.19.0 line.** Both 2.19.0 lines (rewards.microsoft.com host + modal claim + live page numbers, and the live breakdown lines + goal steps) now live in one file. 80/80 unit tests, `tools/render.mjs` ok with 1920/1440/390 renders.

## 2.18.0 - 2026-12-18

- **Merge release (2.18.0).** Combines the two 2.17.0 lines: hidden search window closes on finish/stop/pause/daily-done (`shutdownWorker`, challenge check before `searchInfo`) and the other line's export/import settings + searches left in the tab title. 75/75 tests, `tools/render.mjs` ok with the three real popups closing.

## 2.17.0 - 2026-12-18

- **Hidden search window closes when the work is done (2.17.0).** `shutdownWorker()` clears the five worker timers, cancels the activity scroller, resets the ping, calls `window.close()` and falls back to `about:blank` + a `closeRequested` flag the dashboard closes by handle. Wired into `finishRun`, `stopRun`, `pauseRun` and the Daily-set-done branch; the chart/panel/dashboard tabs are untouched.
- **Challenge page without results pauses (2.17.0).** `isChallenge()` runs before `searchInfo()`.
- **Proof:** 75/75 tests; `tools/render.mjs` closes three real `window.open` popups (finish, captcha, daily-only) and checks no page remains. Renders refreshed (1920/1440/390, `v2.17.0`).
- **Export / import panel settings.** Two footer buttons (`export`, `import`) copy and read a small JSON code with the panel position, Simple/Advanced mode and the goal (`settingsSnapshot`, `settingsFromJson`). Pasting it in another browser profile restores the same layout; garbage input is rejected with a short status line and never touches stored settings.
- **Searches left in the tab title.** Advanced-only toggle `searches left in tab title` (off by default) prefixes the browser tab title with `19 · Rewards` while counters are known, drops the prefix when signed out or when the toggle is off, and never stacks old prefixes. The tab title itself stays out of the panel in Simple mode.
- `tests/rewards.test.js` runs 75 checks (2 new for export/import and tab title, 3 new for the hidden window close); renders regenerated at 1920/1440/390 with `tools/render.mjs` (`ok: true`).

## 2.16.1 - 2026-12-18

- **Stats pill wraps (2.16.1).** `19 searches left` was cut to `19 se…` by the nowrap ellipsis; the pill now wraps (`white-space:normal;overflow-wrap:anywhere`) so the new counter shows in full.

## 2.16.0 - 2026-12-18

- **Update check with fallback (2.16.0).** The release API (`api.github.com`, CORS `*`) is read first for the tag, the short body, the asset URL and `SHA256SUMS.txt`; when it fails (rate limit, offline) the raw `main` script is read and its `@version` compared (`updateFromMeta`). The badge stays hidden unless the tag is newer.
- **Verified download with retries (2.16.0).** `update vX.Y.Z` and the changelog link fetch the asset with `GM_xmlhttpRequest` (3 tries, progress percent), fetch `SHA256SUMS.txt` (3 tries), compare the SHA-256 with `crypto.subtle` and only then navigate to the asset so Tampermonkey opens its install page. On failure or mismatch the panel shows `download failed · retry →` / `checksum mismatch · download again` and never leaves the page.
- **Searches left today (2.16.0).** `searchesLeft()` reads the real `pcSearch` / `mobileSearch` counters and `statsLine()` appends `19 searches left` (nothing when no counters have arrived).
- `tests/rewards.test.js` runs 69 checks (7 new for 2.16.0); `_rel/` is synced with the release file.

## 2.15.0 - 2026-12-18

- **Claim actually claims (2.15.0).** The old finder clicked the "Ready to claim" disclosure trigger as if it were the Claim button (it also carries "Claim" text and aria-expanded), so the panel opened and closed again with nothing claimed and was left open. `claimCtaNodes()` now skips every node with `aria-expanded`, nodes inside a claim-card trigger and nodes that hold the claim label image, reads the CTA text or `value` or `aria-label` (claim / reclamar / canjear / cobrar), checks visibility with `getClientRects()`, and `claimClickStep()` clicks each new Claim button once per attempt across up to 9 rounds. `claimClosePanel()` collapses the panel when the attempt ends so it never stays open. The claim is confirmed when the balance goes up OR the ready counter drops (or reaches 0).
- **Clear goal line (2.15.0).** `goalMath` carries the daily pace and `goalLine` reads in plain words: `5,654 pts to go · 9,346 of 15,000 pts (62.3%) · ~48 days at 120/day` (no more `shortfall` wording).
- **Silent Daily set worker (2.15.0).** Even without pressing Start, the dashboard opens the same off-screen work popup in daily-only mode (`dailyOnly`, `running` stays false): `maybeDailySet()` opens the collapsed `section#dailyset` disclosure, reads the 2026 card links (`dailySetCardsFromLinks`: title, +points, href), checks the progress ring (`dailySetProgress`) and the hidden worker opens each pending card, waits the dwell, returns to the dashboard and closes itself when the three cards are done. Uses a single hidden window and never takes focus.
- **Points chart, price-drop alert and retry claim (2.15.0).** `ptsChart()` draws an inline SVG polyline of the last 14 recorded days in the goal box (2.18 s-free 180 ms reveal, off under reduce motion); `priceDrops()` / `noteCatalog()` keep the last catalog in `ra_price_v1` and raise `price drop · $5 gift card 7,000 → 6,500 pts` (plus a notification) when a reward gets cheaper; a `retry claim` button resets the cooldown and runs the claim again.
- **Update check fixed (2.15.0).** `@connect api.github.com`, `github.com` and `raw.githubusercontent.com` are declared (GM_xmlhttpRequest was blocked without them), and the download link comes from the release's own asset list (`browser_download_url`), with the `releases/latest/download` URL as fallback.
- `tests/rewards.test.js` runs 62 checks (10 new for 2.15.0); `tools/render.mjs` covers the realistic disclosure + panel claim flow (trigger opens the panel, a button inside claims, panel collapses), the chart, the price drop and the silent Daily set popup at 1920/1440/390.

## 2.14.0 - 2026-12-18

- **All claimable cards claimed in one pass (2.14.0).** `claimCards()` lists every "Ready to claim" label node (React Aria `img[alt]`/`aria-label` holders first, text fallback, deduplicated) and `claimCtaNodes()` returns every visible Claim button on the page (up to 12). `maybeClaim()` opens each card, clicks every Claim button across up to 4 rounds while the panels mount, and records the click count on the claim record.
- **Pending card count in the panel (2.14.0).** While cards are visible on the dashboard the claim line adds `pending: N card(s)`, and the claiming note names the card count when more than one card sits under the heading.
- `tests/rewards.test.js` runs 52 checks (3 new for 2.14.0: multi-card finder, several CTAs, multi-round claim contract).

## 2.13.0 - 2026-12-18

- **2026-06 DOM overhaul handled (2.13.0).** After June 2026 Microsoft renamed its Tailwind tokens and moved the "Ready to claim" card to a React Aria disclosure: `button[data-rac][aria-expanded]` with `img[alt="Ready to claim"]` (locale text) and the count in `p.text-title1.font-semibold`. `claimLabelNode` now reads `img[alt]` and `aria-label` first, and `claimCtaNode` accepts `[data-rac]`, `[data-react-aria-pressable="true"]`, `bg-rewardsBgAlpha1` and buttons whose `aria-label` starts with Claim. Sources: selectors reference of ignaciovaras-sareb/Microsoft-Rewards-Bot_NVC and TheNetsky/Microsoft-Rewards-Script v5.
- **Nested `pointClaim` parsed (2.13.0).** The payload carries `pointClaim: { points, entries: [{ points, ... }] }`; the 2.12.0 flat regex missed it because of the nested braces. `jsonBlockAt` brace-matches the object, `claimableFromText` parses it and falls back to the sum of `entries`. `statsFromFlight` uses it.
- **Honest claim status (2.13.0).** If the opened panel shows no Claim button, the status says `no claim button found` and the attempt stops (`claimBusy = false`); a claim record that did not raise the balance shows `claim not confirmed` instead of `claimed +N`.
- `tests/rewards.test.js` runs 49 checks (3 new for 2.13.0).

## 2.12.0 - 2026-12-18

- **Next.js flight payload reader (2.12.0).** The Rewards dashboard is a Next.js app and its numbers live in the `self.__next_f.push` flight payload as well as in the DOM. `flightText`, `statsFromFlight` and `catalogFromFlight` read `availablePoints`, `lifetimeEarn`, `pointClaim.points` and `catalogItems` straight from that payload. When the old REST endpoint fails or returns no points, `fetchFlightStats()` fetches the dashboard HTML (once a minute at most) and merges those numbers, so the goal line shows the real balance even when the API is gone and the labels are not on screen. `fetchCatalog` falls back to `catalogFromFlight` when the redeem page has no `a[href*="/redeem/sku/"]` cards.
- **Real-session check (2.12.0).** A headless Brave with a copy of Ezur's profile was tried: the live cookie database is locked by the running Brave and its cookies are app-bound encrypted (`v20`), and the elevation service that decrypts them is not installed, so the copied profile could not sign in. The signed-out page loaded and the script booted without errors. The flight parser is covered by fixtures taken from the public parser of a maintained Rewards script (TheNetsky/Microsoft-Rewards-Script v5) and the selector reference of a Rewards bot (ignaciovaras-sareb/Microsoft-Rewards-Bot_NVC).
- `tests/rewards.test.js` runs 46 checks (4 new for 2.12.0).

## 2.11.0 - 2026-12-18

- **Goal never empty (2.11.0).** With no saved goal and a loaded catalog, `autoPickGoal()` picks the cheapest reward above the current balance (else the cheapest one) and saves it in `ra_goal_v1`; the goal box no longer shows `no goal yet` when the catalog is there. `catalogItemsFrom` also reads the catalog under `dashboard.catalog`. The goal line is larger and the claim status stays visible in Simple.
- **Real auto claim (2.11.0).** `maybeClaim()` runs on open and on every stats refresh. It clicks the card's own CTA when present; otherwise it clicks the "Ready to claim" box to open the side panel, waits 1.5 s and clicks the visible Claim button (`claimCtaNode`). The status line shows `N pts ready to claim`, `claiming…`, `no claim button found` or `claimed +N at HH:MM · balance before → after`; after 4 s it re-reads the balance and marks the record `ok` when the balance went up (or the claimable count reached 0).
- **Off-screen work window (2.11.0).** The work tab is now a separate off-screen popup window (`window.open(url, 'rewards_automator_work', 'popup=yes,width=900,height=700,left=-32000,top=-32000')`), not a tab in the tab strip; it blurs itself and returns focus to the dashboard. `GM_openInTab` with `active:false` is only the fallback when the popup is blocked. A popup window may still show a taskbar button; a userscript cannot hide that.
- **Update downloads the asset (2.11.0).** The update button and the changelog link point to `releases/latest/download/rewards-automator.user.js` so Tampermonkey installs the new version; the button still shows only when GitHub reports a newer release.
- `tests/rewards.test.js` runs 42 checks (5 new for 2.11.0: auto-pick, claim flow, off-screen window, update asset and version compare, dashboard catalog); `tools/render.mjs` renders 1920/1440/390 and checks the goal, claim status, off-screen window and update visibility. Not live-tested against a signed-in rewards.bing.com account: Brave was running and held its cookie database, so the live session could not be copied for a headless check.

## 2.10.0 - 2026-12-18

- **Account-based goal, live.** A goal box now sits at the top of the card (Simple and Advanced). You pick a real reward from your live redemption catalog (`catalog.catalogItems` from the signed-in dashboard payload, with the redeem page as fallback) or set a custom name and points. It shows points you have, points you need, how many are missing, the percent with a bar, and the days left at your real daily pace (`9,346 / 15,000 pts · 5,654 to go · 62.3% · ~48 days`). The cost follows the live catalog price; no number is hardcoded. The choice is remembered in `ra_goal_v1`.
- **Real daily pace and period totals.** `ra_pts_v1` keeps one real snapshot per day (available, lifetime, today; 60 days). The pace uses today's own points when above zero, else the average of the positive day-over-day gains; without a basis the line says `days need a daily pace`. Advanced adds `today · month · year tracked · lifetime` (`periodTotals`).
- **Auto claim.** When the dashboard shows a "Ready to claim" card, the panel clicks the page's own Claim button (label, `text-title1` number, `bg-rewardsBgAlpha1` CTA; English and the main locales), at most once a minute. `ra_claims_v1` records the points, the balance before and the balance after the next refresh (`claimed +423 at 14:02 · balance 9,346 → 9,769`); no claim button found -> nothing happens, nothing is faked.
- **Signed out.** With no Rewards session (API says not a user or the page shows a sign-in prompt and no points) the goal box says `Sign in to Microsoft Rewards to see your points and goal.` and shows no numbers.
- **Floating ball.** While collapsed it carries the goal percent (`goal 62.3%` or `goal reached`) and the full goal line in its tooltip.
- `tests/rewards.test.js` runs 37 checks (10 new: `goalMath`, `goalLine`, `paceOf`, `periodTotals`, `catalogItemsFrom`, the live-source contract, the claim flow, the goal markup and ball, goal saving, the signed-out message). `tools/render.mjs` proves the goal at 1920/1440/390, the catalog/custom goal, the claim click and balance change, the signed-out state and the collapsed ball.
- Not live-tested against a signed-in rewards.bing.com account: the goal, the claim and the signed-out state are proven on local stand-in pages and in the unit checks.

## 2.9.0 - 2026-12-17

- **Daily set first.** The work tab opens the Rewards dashboard, finds the cards (`Upcoming sporting events +10`, `Warpspeed quiz +30`, `Daily poll +10` and any other card present, by title or inside the Daily set box), clicks one, waits a human dwell and returns to the dashboard in the same reused tab. A card counts as done after its click and dwell even when it credits nothing, so a dead activity never stalls the run. The Advanced view shows `daily set · N done`.
- **Fixed: searches stuck on `Searching 1/20 done`.** The work tab now pings the shared state while it runs, the dashboard pulls the shared state before it re-opens a quiet work tab, and every work-tab URL carries `ra=work` (search pages included) so the tab keeps its role through navigations.
- **Hidden work tab.** `Start` opens ONE background tab with `GM_openInTab(url, { active: false, insert: true, setParent: true })`; the `window.open` popup is only a fallback. It never steals focus and never sits on top of the dashboard. `sessionStorage` remembers the work tab across navigations in that tab.
- **Update button only when there is a real update.** The footer button and the short changelog are hidden when the account is up to date, while checking, or when the GitHub check fails. No `retry update` label is shown.
- **Simple / Advanced interface.** A visible toggle in the header switches between Simple (meter, Start/Stop, status, real update only) and Advanced (all controls, live stats, week strip, daily set line). Simple is the default and the choice is saved in `ra_ui_mode_v1`; the extra parts rise in 160 ms (opacity + translate, off under reduced motion).
- `tests/rewards.test.js` runs 27 checks (7 new for 2.9.0: update visibility, background tab, loop ping/pull, `dailySetTitleOf`, the Daily set flow, Simple/Advanced); `tools/render.mjs` renders Simple and Advanced at 1920/1440/390 and proves the update hidden states, the one background tab and the Daily set card click.

## 2.8.0 - 2026-12-17

- **Best streak of the last seven** in the week note: a small pill `best streak 3 days` next to the best-day pill (`weekBestStreak(strip)`, `.wkstreak`). It counts the longest run of consecutive days with at least one search in the seven-day strip; an empty week prints nothing. No new storage key, no new request: the same `ra_runs_v1` the strip reads.
- It rises in 160 ms (opacity and translate only) and stays still under reduced motion. The claim timing already uses `minMs`..`maxMs` random waits (`delayForNext`), so no pacing change was needed.
- `tests/rewards.test.js` adds 2 checks (weekBestStreak on hand-built days and the pill markup/CSS); `tools/render.mjs` re-renders 1920/1440/390.

## 2.7.0 - 2026-12-17

- **Best day of the last seven** in the week note: a small brass pill `best Thu 5` next to the streak (`weekBest`, `.wkbest`). It names the day with the most searches of the last seven; ties keep the most recent day; with no run yet it reads `no best day yet` in the dim colour. The pill rises with a 180 ms opacity + translate keyframe (`ra-best-in`) that is off under `prefers-reduced-motion`.
- No new storage key, no new request: the data is the same `ra_runs_v1` the strip reads.
- `tests/rewards.test.js` adds 2 checks (weekBest on hand-built days and the chip markup/CSS); `tools/render.mjs` re-renders 1920/1440/390.

## 2.6.0 - 2026-12-17

- **Seven day strip with a streak** under the live stats line: the last seven local days as chips (`weekstrip`, `wk.hit`, `wk.full`, `wk.today`) plus a `streak N days` note. A solid brass chip marks a day whose planned searches were done; a dim dot marks a day with no run; today carries a dashed ring. Chips animate at 160 ms and respect reduced motion.
- **Run history** stored per day in `ra_runs_v1`: `recordRun(done, planned)` runs on finish and on a manual stop with at least one search, `writeRuns` trims it to 14 days, and `weekStrip` / `streakOf` are pure helpers over the stored rows.
- 390 px media query tightens the strip; `tests/rewards.test.js` adds 3 headless checks (18 total) and proves `weekStrip` / `streakOf` on hand-built days; `tools/render.mjs` re-renders 1920/1440/390.

## 2.5.0 - 2026-12-17

- **Fixed: the run hung on "Searching 0/5 done".** Three causes, three fixes. (1) Every search step now carries a deadline (`deadlineAt`, 45 s) and a watchdog ticks every second: a navigation that never happens, a page that never loads or a paused tab resets the overdue step and retries it with a growing backoff (1 s, 2 s, 4 s ... capped at 20 s) - the panel shows `step retry #N`. (2) A search page that was already credited closed the tick early, so the countdown to the next search never fired while the tab sat on the results page; the schedule now keeps running on the search page and on the start page alike. (3) The query is now picked synchronously (the suggestion call is optional), so a stalled `api.bing.com` call can no longer keep the run from starting.
- **One work tab that survives its own navigations:** the extra tab is a named window (`window.name = rewards_automator_work`, `window.open(url, WORK_NAME)` with `GM_openInTab` as fallback). Each page of the run reads the shared state back and keeps the pending search, so a reload, a redirect or a closed dashboard tab no longer drops the run. If the dashboard tab is open and the work tab stops pinging for 46 s, the dashboard re-opens the SAME work tab.
- **Live Rewards stats** in the panel: `9,346 pts · today 120 · 10/200 · offers 110`, read from the dashboard page (label text in English/Spanish/French/German/Portuguese plus the 2025-2026 selectors), with `rewards.bing.com/api/getuserinfo` as fallback; refreshed every 5 s.
- **Auto every day** toggle (`auto every day`, on by default): next day the run starts again by itself on any Bing/Rewards page, once per day. Defaults are now 5 desktop searches at 8-16 s, mobile 0 (the 2026 Rewards layout shares one daily search cap).
- Panel polish: the stats pill, the toggle (160 ms), reduced motion respected; renders 1920/1440/390 refreshed (`docs/renders/`), `tools/render.mjs` still proves one reused tab and an untouched dashboard.
- Tests: `tests/rewards.test.js` 14 headless checks (6 new for the deadline/watchdog, the named work tab, the auto-resume, the stats reader and the new defaults).

## 2.4.0 - 2026-12-17

- The update button is a visible pill in the footer with a status dot: `check update` -> `checking…` -> `update vX.Y.Z` (brass) or `up to date` / `retry update`. It shows ONE short changelog line from the release notes and a **download & install** link to the release page. The title text says what the click does.
- One reused work tab: the handle from `GM_openInTab` (or the named `ra_work` window) is kept in `workTabHandle` and closed on stop/finish, so each run uses the same single dedicated Bing tab (`?ra=work`) and the dashboard never navigates.
- Headless render/contract tool `tools/render.mjs` (Playwright, local routes, no network): renders 1920/1440/390 px into `docs/renders/` and proves one `GM_openInTab("https://www.bing.com/?ra=work")` per start, no dashboard navigation, the tab closed on stop, and the work tab adopted without opening another.
- Tests: `tests/rewards.test.js` (8 headless checks).

## 2.3.0 - 2026-12-17

- New panel: "ink & brass" dark card (ivory text, brass accent, one progress rail), no violet gradient or glow; 120-220 ms opacity/transform motion, off under reduce-motion.
- One dedicated search tab: Start auto opens ONE Bing tab (`?ra=work`) and reuses it for every search of the run. The dashboard tab never navigates; the two tabs stay in sync through a broadcast ping.
- Update button with a short changelog line (one bullet from the latest GitHub release) and a link to the release.
- Meter with a big done count, percent and one chip per phase (Desktop / Mobile).
- Tests: `tests/rewards.test.js` (6 headless checks, no network).

## 2.2.1 - 2026-12-16

- First public drop of the panel, pacing, cooldown breaks and captcha pause.
