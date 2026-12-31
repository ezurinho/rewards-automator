# Suspension risk and how to avoid it

Microsoft Rewards can suspend an account when its automated systems see activity that looks like a bot, a macro or a script. A suspension freezes the points and the streak. This page explains the risk in plain words and what you can do to lower it.

## What Microsoft says

The official help page ("Limiting your searches in Microsoft Rewards") lists the signs:

- Searches that come back to back with no pause.
- Searches that always wait the same time.
- Spamming letters, numbers or the same word.
- Clicking through articles or cards very fast.
- Using programs, bots or macros to search.

It also says repeated violations can suspend the account and invalidate the points. The full rules are on the Microsoft Support site.

## What the automator does to stay safe

- **Slow, random gaps.** Searches wait 45 to 150 seconds by default, with a real break of 6 to 18 minutes after every 4 searches.
- **A daily cap.** Safe mode stops at 30 searches a day.
- **Natural queries.** Searches use a large list of everyday topics and Bing suggestions, with no repeats in the same day.
- **No app-only calls.** The Bing app channel (the Android token and the `prod.rewardsplatform.microsoft.com` endpoints) is off. The script only uses the same Bing and Rewards pages and API calls the site itself uses.
- **Stops on a captcha.** A verification page stops the run. Nothing retries by itself: solve it in Bing and press Start again.
- **Stops on a suspension.** When the Rewards page or an API answer says the account is suspended, the script and the extension stop every task at once, turn auto off and show a red banner. Nothing retries.
- **The AI agent stays inside the safe range.** It can only change paths, the report gap (1.2 or 2.5 s), the search gap inside 45 to 300 seconds, and two earn options. It never touches the daily cap, the safety settings, points, redeem or the account. It makes at most 2 changes per round, and a change that does not help is rolled back after 2 days.

## How to lower the risk

1. **Keep the safe defaults.** Do not lower the search gap below 45 seconds or raise the daily cap. The script moves old fast settings back to the safe range on load for a reason.
2. **Do not run it all day.** A few passes a day is enough. The daily cap and the breaks are there to look like a normal person.
3. **One account per person.** Multiple accounts in one household is one of the reasons Microsoft lists for a suspension.
4. **No VPN, no proxy, no country hopping.** Use the same network and the same browser you always use.
5. **Do not run other bots or scripts on the same account.** Two automators on one account look twice as bad.
6. **Keep the account normal.** Use Bing and Rewards by hand now and then (read a card, check the dashboard). A real person uses the account too.
7. **Do not share the account.** One person, one sign in.
8. **Watch the status line.** If Bing asks for verification, stop and solve it by hand. If the panel shows the red banner, the account is suspended: stop and read [APPEAL.md](APPEAL.md).
9. **Update the script.** New versions carry the latest safety fixes. Tampermonkey updates by itself; the extension checks GitHub every 6 hours.

## Signs of a suspension

- The dashboard shows "Your Microsoft Rewards account has been suspended".
- The points do not move and the Daily set does not open.
- The panel or the popup shows the red banner **Account suspended — automation stopped**.

## What to do if it happens

1. The automator stops by itself. Do not start it again.
2. Open the **Appeal helper** in the panel or the popup: it has the steps, the ready-to-copy appeal text and the support link.
3. Follow [APPEAL.md](APPEAL.md): open `https://rewards.bing.com/support`, pick the account topic, paste the text, fill the date, the points and the streak, and send the form once.
4. Wait for the email answer. Do not send the same form many times a day.
5. While you wait: no VPN, no second account, no new bot.

## Keep the streak

- The streak counts days with Rewards activity. The Bing day rolls over at midnight Pacific time (the script counts the days in `America/Los_Angeles`), and the **Daily set** cards are the part Microsoft checks for the streak.
- When the Bing day ends in 6 hours or less and today is still at **0 points**, the panel and the popup show **streak at risk** with `today 0 pts — do the daily set first` and a **do daily set now** button.
- With auto on, the script runs the Daily set first when that happens (at most once every 10 minutes), before the searches.
- Streak protection gives 14 days a year. A missed day costs one of them, so do the Daily set before the searches when the day is almost over.

## Weekly report and goal

- The **Weekly report** card in the panel (Simple and Advanced) and the popup shows this week vs last week points, the best day, the streak and the goal tracker. It only reads the points history the script already saves (`ra_pts_v1`); it makes no new request and touches nothing on the account.
- The goal tracker shows the percent, a bar and the days left at your real pace (`5,654 pts to go · ~48 days at 120/day`). The **change goal** / **set goal** button opens the goal picker; the goal is saved in `ra_goal_v1` and never redeems or spends anything.
- The **Update** card in the popup shows the installed version, the latest version and when it was last checked. **Check now** reads the GitHub release page; **Update now →** opens the update page, which checks the sha256 before writing any file. Nothing installs by itself without that check.

## Points value and human searches

- The **Points value** row in the weekly report card (panel) and the **Points value** card in the popup show the points as money: this month, this week and total. The rate is the live catalog rate (for example 1,300 pts ≈ $1 from the $5 gift card); with no catalog yet it uses 1,000 pts ≈ $1 and says so. It only reads the points history the script already saves (`ra_pts_v1`) and the live numbers; it makes no new request and touches nothing on the account.
- Searches look more like a person: the query is typed in small steps with small pauses (Bing's own autosuggest requests for growing prefixes), the script waits a short read pause on the results page, scrolls down on some searches (the next results page, like a person scrolling to the bottom) and sometimes opens the first organic result. The hidden frame scrolls the results in 2 or 3 steps and sometimes opens the first result.
- Queries never repeat: the last 400 queries are remembered across days, and `weather today` and `weather today 2026` count as the same search. When the built-in list runs out, a natural variant is used (`weather today tips`).
- The pauses are small (about 0.1 to 0.2 s between typed steps, about 1 s on the results page, about 1.5 s on an opened result) and stay inside the same slow search gap (45 to 150 seconds) and the same daily cap (30 searches). Nothing new is sent to the account.

## Monthly report, copy report and goal in dollars

- The **Monthly report** is the same weekly report card flipped to the month: the `month ›` button in the panel and the popup shows this month vs last month points, the best day, the streak and the goal tracker; `‹ week` goes back. The choice is remembered (`ra_recap_view_v1` in the panel, `ra_week_view_v1` in the popup). It only reads the points history the script already saves (`ra_pts_v1`) and the week log (`ra_week_v1`, now kept for 62 days); it makes no new request and touches nothing on the account.
- The **copy report** button (`copy week` / `copy month`) copies the report as plain text to the clipboard: the title and range, the points, the tasks done and the time saved, the dollars, the goal line and one line per day. Nothing is sent anywhere; the text stays on your computer.
- The **goal in dollars** line shows the missing points at the live catalog rate (`5,654 pts to go ≈ $4.71 · ~48 days at 120/day`). It is only a reading of the same catalog the points value row uses; it never redeems or spends anything.
- The new human search touches stay small: the scroll plan sometimes scrolls back up a bit, the hidden frame moves the mouse along a short path before it clicks the first result, the read pause grows with the number of results on the page (about 1 to 2 seconds) and the typing plan now and then types a wrong letter and fixes it. The same slow search gap (45 to 150 seconds) and the same daily cap (30 searches) still apply.

## Yearly report, related searches and thinking pause

- The **Yearly report** is the same report card flipped to the year: the `month ›` button goes week → month → year → week in the panel and the popup. It shows this year vs last year points, the best month, the streak and the goal tracker. The choice is remembered (`ra_recap_view_v1` in the panel, `ra_week_view_v1` in the popup). It only reads the points history the script already saves (`ra_pts_v1`) and the week log (`ra_week_v1`, now kept for 366 days); it makes no new request and touches nothing on the account.
- Every report adds the daily average (`avg 120/day`) in the card title and in the copy text. The `copy year` button copies the yearly report as plain text with one line per month (`Dec · +1,860 pts · 12 tasks`). Nothing is sent anywhere; the text stays on your computer.
- **Related searches**: the script reads the "Related searches" block from the results page it already loads (the HTTP runner from the results HTML, the hidden frame runner from the frame document) and keeps a small queue (`state.relatedQueue`, last 6). Now and then (35% of the time) the next query is one of those related searches, like a person clicking one. Seen queries are skipped, so nothing repeats. No new request is made for this.
- **Thinking pause**: after typing the last chunk of a query, the script waits 200 to 600 ms before the search goes out, like a person pausing before pressing Enter. The typing guard is 3.2 s. The same slow search gap (45 to 150 seconds) and the same daily cap (30 searches) still apply.

## Quiet hours, year in points and goal glow

- **Quiet hours** are off by default. Turn them on in Advanced (`quiet hours 00–07`): while the window is on, searches wait for it to end, so nothing searches at night. The Daily set, the open activities and the claims still run. The window wraps midnight (`22` to `06` works too). The status line says when the run comes back (`Quiet hours · resumes at 07:00 (4 h 12 min).`) and the popup pill shows `quiet hours`. It only changes when the next search starts; it makes no new request.
- The **Year in points** box in Advanced is a heatmap of the last 53 weeks from the points history the script already saves (`ra_pts_v1`): one small cell per day, colored by the points earned that day. It reads local data only and touches nothing on the account.
- The **goal glow** is a soft ring on the goal box and a small pop on the ready pill when the goal is reached, plus one note (`Goal reached`) if notifications are on. The note shows once per goal (`state.goalCelebrated`); the glow is always there. Nothing is sent anywhere.
- The **distraction pause** adds 60 to 180 seconds to the wait after a search 8% of the time, like a person who got up for a moment. It only makes the gap longer, never shorter: the same slow search gap (45 to 150 seconds) and the same daily cap (30 searches) still apply.

## Repo agent

- **The repo agent never touches the account.** It never calls Bing or Rewards and has no LLM. It only reads and writes repo files, runs the repo's own Node tools and tests, reads the GitHub CI state with `gh run list` when available (`--no-network` skips it), and keeps its memory in `.agent/memory.json` (the page keeps the same schema in `ra_repo_agent_mem_v1`). The CI state cache is local only (`.agent/ci.json`, gitignored, 15 minutes).
- **Safe actions only.** The actions are version sync, what's new sync, userscript rebuild, userscript header repair (`fix_header`), extension package refresh (`refresh_extension`, which rebuilds the zip and re-checks the manifest, files and zip entries; it fails honestly when issues remain), README facts, broken README link cleanup (`fix_docs_links`, which turns a broken local link into its label text), docs folder link repair (`fix_links`, which rewrites a root-relative target in `docs/**/*.md` to the right relative path or turns a dead link into its label text; images and external links stay), changelog trim (`archive_changelog`, which moves the oldest rounds from `CHANGELOG.md` into `docs/changelog-archive.md` until `CHANGELOG.md` is under 19,000 bytes, keeps at least one round and updates the archive intro), ignore file repair (`fix_gitignore`, which appends the missing build and agent cache lines to `.gitignore` or creates the file), changelog archive intro repair (`fix_archive_intro`, which fixes the archive title and the `Rounds before <oldest>, newest first.` intro from `CHANGELOG.md` and fails honestly when the archive rounds are out of order or overlap the current rounds), CI workflow restore (`fix_workflow`, which writes the canonical `.github/workflows/check.yml` only when a required trigger or step is missing), Edge gate refresh (`refresh_gates`, which runs the repo's own gate tools and fails honestly when Playwright or Edge is missing), a missing research note, English fixes, the test run and memory cleanup (`memory_health` prunes stale blocks and empty scopes). The agent never publishes a release, never force-pushes, never deletes user data and never touches secrets.
- **Dry run writes nothing.** `node tools/agent-cli.mjs run --dry-run` only observes, decides and prints the report line; it does not write files, the CI cache, the observation cache or the memory.
- **Blocked after two failures, with a cooldown.** An action that fails twice in a row for the same scope is left alone for a cooldown (6 hours, then 12, 24, up to 48 hours). When the cooldown ends the agent probes it once; a success clears the block.
- **Retries are damped and exploration is small.** An action whose last try for the same kind and scope failed is tried again at 0.85 of its score, and that damp fades with a 24-hour half-life (0.925 after one day). A little-used action is explored only when a well-known one is within 85% of its score, the report says why (`explore_reason`), exploration has a budget of 4 low-confidence tries per rolling 24 hours and picks the least-tried fresh kind first. After two failed low-confidence explorations, exploration rests for 12 hours. Old outcomes fade with time (half-life 14 days). A retry after a cooldown is marked as a probe (`probe: true`) and `status` reports the probe hit rate. A failure streak fades after 7 days (`STREAK_FADE_MS`), so two failures far apart do not block an action. The observation cache (`.agent/obs-cache.json`, gitignored) holds only test file names, sizes, mtimes, counts and the last observation summary (`previous`); the observation reports a `delta` against it.
- **Headless only.** The CLI starts child processes with `windowsHide: true`; no window opens.

## Goal milestones, copy sources and small fixes

- **The milestone note is local.** `goalMilestone` only reads the goal percent the script already has and the saved `goalMile` key. With notifications on, one note says `Goal 50%: <goal>` at 25, 50 and 75 percent; it never sends anything.
- **Copy sources only copies.** `copy sources` puts the points by source card on the clipboard as plain text from the local `ra_src_v1` log. The script never sends it anywhere.
- **The small fixes are display only.** `1 day`, `2 h` and `1 day ago` change the wording only; the clipboard fallback uses a hidden textarea inside the popup.

## The restore text and small fixes

- **The restore text stays on your clipboard.** `copy restore text` only copies a short English message to the clipboard. The script never opens the support page, never fills the form and never sends the text anywhere.
- **The source month is the calendar month.** The points by source card reads the same local `ra_src_v1` log and now starts "this month" on day 1, so it matches the monthly report.
- **The flat points count is honest.** It only counts real days in a row with a saved snapshot; a missing day stops it.

## The streak restore helper

- **No request, no click.** The helper only shows a card with the 3 steps and a link to `https://rewards.microsoft.com/support`. The script never opens the page, never fills the form and never sends anything to Microsoft.
- **Local streak log only.** `ra_streak_v1` keeps the best streak, the last streak and the day in the script storage; it never leaves the browser.
- **One card a day.** `got it` saves today's Bing day in `ra_state_v1` (`streakRestoreDay`) and hides the card until the next day. The card only shows when the streak is broken and the user is signed in.

## The forecast, the streak alert, the sources and quick tasks

- **Offline numbers only.** The 7 and 30 day projection, the points by source card and the streak alert read the local points history (`ra_pts_v1`), the local source log (`ra_src_v1`) and the live numbers the page already shows. They send no request.
- **Points by source stays local.** `ra_src_v1` keeps 60 days of points per source in the script storage; it never leaves the browser.
- **Quick tasks only is safer.** With quick tasks only on, the script skips searches, Explore cards, punch cards and agent rounds: it only does the Daily set, claims, Read to earn, check-in and More activities. The header shows `QUICK ONLY`.
- **The streak alert never sends anything.** It only shows a line; the existing streak guard and the one note a day still work the same.

## The audit round

- **No unsafeWindow.** The script runs in the Tampermonkey sandbox (`@grant` GM_* calls) or the extension isolated world (`chrome.scripting.executeScript`, no `world: 'MAIN'`). The page never sees its globals.
- **Test hook gated.** `window.__RA_AGENT__` only exists when a gate sets `window.__RA_GATE__ = true`.
- **Suspension stops every path.** While a suspension is recorded, `refreshStats`, `httpPost`, `gmRequestText`, `fetchStatsApi`, `fetchFlyoutStats`, `fetchFlightStats`, `fetchCatalog`, `maybeClaim`, `completeDapiOffers`, `maybeDailySet`, `runAppCommand`, `agentEarn`, `agentGate`, `agentApply` and `agentSecondPass` stop at once. The extension background answers `{ error: 'suspended' }` to every non-GitHub `ra-http`, refuses `ra-tab-open` and ignores commands.
- **Updater checks.** The extension update page checks the zip sha256, the userscript sha256 and the manifest version, and rejects zip entries that leave the folder. The desktop app checks the userscript sha256 against `SHA256SUMS.txt` of the release tag and needs a `sha256:` digest for the exe.

## The flat points notice

- Read-only: counts the recorded days in a row where the points total did not go up. It changes nothing and sends nothing.

## Target ETA

- Read-only guess: today's daily target minus today's points, divided by today's pace. It changes nothing.

## The panel pace line

- The panel's Simple view shows one more line with today's pace (points per minute from the journal) and the time saved today from the week log.
- The popup pace line turns green when today's points reach the daily target; `copy today` adds the pace.

## The small popup and the pace line

- The popup body has `max-width: 100vw` and the header is sticky, so a narrow or short window still shows the status pill and the buttons.
- The pace line is read-only text from the journal (today's points and minutes) and the week log (time saved today); it changes nothing.

## The copy key

- In the popup `C` runs `copy today` (ignored while typing and when the copy link is hidden).

## Level chip and the redeem link

- The level badge chip shows the progress to the next level (e.g. `Gold 80%`).
- The footer `Redeem` link opens the Rewards redeem page in a new tab; it is a plain link, no automation.

## Achievement badges

- The popup shows up to three chips under the meta line: the level name, the points badge (1k or 10k) and the streak badge (7, 30 or 100 days). They come from the payload.

## The streak milestone note

- When the streak reaches 7, 30, 50, 100, 200 or 365 days and the notes are on, one note says `Streak milestone: N days`. It is kept in `state.streakMile` so it is sent once.

## Save the summary as an image

- The report card has a `save image` button: it draws the current view (week, month or year) on a dark card and downloads it as `rewards-<day>.png`. It runs in the page (SVG to canvas), no network.

## Delta and month colors

- `vs yesterday` turns green when the difference is positive; the month line turns green when the goal is reached.

## Popup keys

- In the popup: `S` start, `X` stop, `D` daily tasks, `P` pause 1 hour, `T` pause until tomorrow. They send the same commands as the buttons and are ignored while typing in a field.

## Copy today

- A `copy today` link under the meta line copies one line with today's numbers and the streak. It reads the payload; nothing new is requested.

## Stat color cues

- The hero values turn green when the news is good: 0 pts left today, the Daily set done, points to claim. Same numbers, only a color.

## Clickable stats

- The popup hero stats explain themselves in the title; the `Daily set` stat runs the daily tasks on click (same command as the button).

## The yesterday delta

- The popup hero shows `vs yesterday`: the difference between the last two recorded days (from the forecast bars). It is a read of the same numbers.

## The goal note

- When the goal is reached, one note says `Goal reached: <goal title>`. It is once per day and needs notes on.

## The weekly notes

- Monday: one note with last week's points (`Last week: 840 pts`).
- End of the week: one note when the weekly target is on and still short (`Weekly target: 120 pts to go`) inside the last 24 hours. Both need notes on.

## The settings line in the popup

- The popup shows the active limits under the month line: `target 150 pts · weekend off · quiet 00–07`. It hides when none is on.

## Travel mode and the month line

- `Travel mode: note 1 hour later` moves the evening note hour by one hour per click (−12 to +12, then wraps); `Travel mode: off` resets it. The note still needs the today plan to have items.
- The popup shows `this month 1,860 pts · 62% of 15,000 pts goal` under the meta line; it comes from the month recap and the goal already in the payload.

## The done sound

- When the today plan is done and the sound setting is on, a short tone plays once a day. It is off by default; the menu item `Turn the done sound on or off` toggles it.

## The level up note

- When the level goes up (Member, Silver, Gold), one note says `Level up: <tier>`. The first time the script sees a level it only records it.

## The daily target note

- When the daily target is on and today's points reach it, one note says `Daily target reached · 150 pts`. It is sent once a day and needs notes on.

## The new quiz note

- When the daily set has cards and the day was not noted yet, one note says `New quiz today: <title>` (with `(+N more)` when there are more cards). It is sent once a day and needs notes on.
- The titles come from the page the script already reads; no new request.

## Compact popup and the trend line

- The `#mini` button in the popup header hides the secondary cards (warm-up, health, forecast, week, money, goal, agent, more, updates). Today, the plan, the buttons and the meta stay. The choice is saved (`ra_popup_compact_v1`); it is the same popup, only fewer cards.
- The forecast card draws a 7-day moving average over the 14 recorded days. It is a line over the same numbers, never a new request.

## Best streak and the left today note

- The popup meta line shows the best streak on record when it is higher than the live streak (`streak 111 days · best 120 · 9,346 pts`). It comes from the points the script already recorded; no new request.
- One note in the evening (20:00 or later, notes on) says what is left today when the plan still has items: `Left today: 2 tasks. …`. It is sent once a day.

## The level bar and the all done state

- The popup shows a thin bar under the header with the monthly points to the next level (Member to Silver, Silver to Gold). It comes from the same page numbers the level card shows; it hides when there is no next level.
- When the Today plan has nothing left (searches, Daily set, open activities and claims done), the popup plan line shows `✓ all done today` in green, the icon badge turns green and the icon tooltip adds `all done`. The numbers are the same ones the panel shows.

## Today's points on the icon and the icon menu

- The extension icon shows today's points in a small badge: amber while the script runs, gray while auto is paused, `!` when the account is suspended and `1` when an update is ready. The number is the same `today` value the panel shows; it comes from the page, never from a new request.
- The icon tooltip shows `today 120 pts · daily set 1/3 · streak 111 days`.
- Right-click the icon for `Start`, `Stop`, `Daily tasks`, `Pause 1 hour` and `Pause until tomorrow`. They send the same commands as the popup buttons.
- The badge is refreshed every 5 minutes, when a bing tab finishes loading and when the popup or the script sends new numbers. Nothing new runs because of the badge.
- The keyboard shortcuts (`Alt+Shift+S` Start, `Alt+Shift+X` Stop, `Alt+Shift+D` Daily tasks, `Alt+Shift+P` Pause 1 hour, `Alt+Shift+T` Pause until tomorrow) send the same commands as the popup buttons. Edge may list them under `edge://extensions/shortcuts`; change or clear them there.

## Pause from the popup, level perks and streak risk note

- The **pause buttons** in the popup only pause auto on your computer: `pause 1 hour` stops searches for the snooze length and `pause until tomorrow` stops them until the Bing day resets. Auto comes back by itself. Nothing is sent to Bing or Rewards.
- The **level perks** line only reads the level the Rewards page shows and the monthly bonus and level-up activities the script already counted (`stats.monthlyBonuses`). It makes no new request and changes nothing on the account.
- The **streak risk note** is one browser notification a day, only when notes are on (`state.notify`) and the streak is at risk. It makes no request to Bing or Rewards.

## Level progress, clear words, test notification and copy diagnose

- The **level progress** line only reads the level the Rewards page shows and the points the script already counted this month (`stats.month`). The monthly requirements (Silver 500 points, Gold 750 points) and the monthly bonus (60 / 180 / 420 points) come from the Microsoft Rewards status levels page. It makes no new request and changes nothing on the account.
- The **clear** button only empties `My search words` on your computer. It sends nothing.
- The **test notification** button sends one browser notification to check that the browser allows them. It makes no request to Bing or Rewards.
- Clicking the **diagnose** box copies its text to the clipboard. The text has the version, the page, the GM functions and a storage test; it has no password, no cookie and no account number. It stays on your computer.

## Word packs, your level and the run done note

- The **word packs** only fill the `My search words` field. They are plain search words, the same as typing them by hand: the same slow gap, the same daily cap and the same recent-query check still apply. Nothing new is sent to the account.
- The **Your level** card only reads the level the Rewards page shows (`stats.tier`). It makes no new request and changes nothing on the account. The caps (Member 15, Silver 30, Gold 60 points a day from searches) and the monthly coupon (Silver 100, Gold 200 points off one reward) come from the Microsoft Rewards status levels page.
- The **run done note** only reads the points the script already counted today (`stats.today`). It is a note on your computer; it is not sent anywhere.

## My search words, weekly target progress, reset settings and snooze presets

- **My search words** (Advanced) are your own search words. They are only search text: the script sends them to Bing like the built-in searches, with the same slow gap and the same daily cap. Leave the field empty to use only the built-in searches. The words travel in the settings backup, so paste only text you copied from your own panel.
- The **weekly target progress** in the weekly report card only reads the points history. It makes no new request.
- **Reset settings** (Advanced) puts the targets, quiet hours, weekend off, gaps, counts, toggles, snooze length and search words back to the defaults. It keeps the goal, the progress and the history. The first click only arms the button for 3 seconds; nothing changes until the second click.
- The **snooze presets** (`15 min`, `1 hour`, `4 hours`) only change how long the snooze lasts. Snooze still stops the run at once and makes no new request; auto turns back on by itself after that.
- The default gap `45–150 s` is a preset now. It is the same gap the script always used.

## Snooze, weekly target and settings backup

- **Snooze** (Advanced button `pause 1 hour` or the menu command) turns auto off for one hour and turns it back on by itself after that. It is the same as Pause auto, but you do not have to remember to resume. It stops the run at once; it makes no new request.
- The **weekly target** is off by default (`0`). Set it in Advanced (`Weekly target (0 = off)`): when this week's points reach the number, searches stop and wait for next Monday 00:00 local time. The Daily set, the open activities and the claims still run, so the streak stays safe. It only makes the week shorter, never longer: the same slow search gap and the same daily cap still apply.
- **Copy settings** and **paste settings** (Advanced) move your settings and your goal to another browser or PC as text. The backup has no password, no cookie and no account number: only the settings (targets, quiet hours, weekend off, gaps, counts, toggles) and the goal. Paste only text you copied from your own panel.
- The **gap presets** (`45–90 s`, `60–120 s`, `90–180 s`) only set Min (ms) and Max (ms). They never go under the 45 second floor.

## Daily target, weekend off and pause until tomorrow

- The **daily target** is off by default (`0`). Set it in Advanced (`Daily target (0 = off)`): when today's points reach the number, searches stop and wait for the Bing day reset. The Daily set, the open activities and the claims still run. It only makes the day shorter, never longer: the same slow search gap (45 to 150 seconds) and the same daily cap (30 searches) still apply.
- **Weekend off** is off by default. Turn it on in Advanced (`weekend off`): on Saturday and Sunday searches wait for Monday 00:00 local time. The Daily set, the open activities and the claims still run, so the streak stays safe. It only changes when the next search starts; it makes no new request.
- **Pause until tomorrow** (Advanced button or the menu command) turns auto off for the rest of the Bing day and turns it back on by itself after the reset. It is the same as Pause auto, but you do not have to remember to resume.
- The **quiet hours presets** (`00–07`, `22–06`, `23–07`, `21–08`) only change the quiet hours window. Quiet hours stay off until you turn them on.

## After the account is back

- Press **I'm back** in the red banner (panel or popup). The script clears `ra_suspended_v1` (the suspension flag) and starts the **3-day warm-up**:
  - Day 1: 10 searches, gaps of 2 to 4 minutes, Daily set and claim only.
  - Day 2: 15 searches, gaps of 1.5 to 3 minutes, plus Explore and More activities.
  - Day 3: 20 searches, gaps of 1 to 2.5 minutes, plus punch cards.
  - Day 4: back to the normal pace (30 searches, 45 to 150 seconds, all tasks).
- The agent can also notice the account is back by itself (the dashboard shows points and no suspension text) and start the warm-up.
- The **Warm-up** card in the panel and the popup shows the day, the cap and the slower gap. **end warm-up** goes back to the normal pace at once.
- The **health score** (0 to 100) in the panel (Advanced) and the popup shows how healthy the pace is: gaps, failures, speed and hours. A warning shows when the pace is too fast.
- Keep the safe defaults. If you want to be extra careful, run the Daily set and the claims by hand for a while and let the script do only the searches with the slow gap.
