# The AI agent

Rewards Automator 3.1.0 has a native AI agent. It runs inside the script, offline, with no outside AI service and no API key. It reads the task journal, finds what pays and what fails, proposes small changes, and keeps only what passes the gate. Every change is versioned and can be rolled back. It never redeems points, never spends and never touches the account.

## The journal

Every task attempt writes one entry to `ra_journal_v1`:

```json
{ "at": 1798200000000, "t": "daily", "ok": true, "pts": 10, "via": "reportActivity", "err": "" }
```

- `t` is the task type: `daily` (Daily set), `more` (More activities), `explore` (Explore on Bing), `punch` (punch card), `quest` (quest), `search` (search), `claim` (claim), `keep` (Keep earning), `read` (Read to earn), `checkin` (app check-in), `discovery` (seasonal discovery).
- `ok` is the result: `true` when the task credited, `false` when it failed.
- `pts` is the points gained (0 for a failed task).
- `at` is the time in milliseconds.
- `via` is the endpoint or selector the task used: `reportActivity`, `rsc`, `dom`, `http`, `frame`, `page`, `flyout`, `claim-cta`, `claim-edge`, `dapi`, `discovery`.
- `err` is the error when it failed: `stale-action`, `no-action-id`, `server-false`, `network`, `http-fail`, `timeout`, `no-credit`, `captcha`, `not-claimed`, `no-rsc`, `not-credited`, `no-kids`.

The journal keeps the last 400 entries. A repeat of the exact same entry within 1.2 s is dropped, so a task that calls the hook twice is counted once.

3.2.0 adds two optional fields: `dur` (how long the task took, in ms, capped at 10 minutes) and `note` (a short text, 60 chars). `journalNote(type, ok, pts, via, err, extra)` takes them in the `extra` object. The search credit hook passes the real duration (`Date.now() - p.at`).

## The attribution engine

`agentAttribution(journal, now)` is a pure function over the journal. It returns:

- `total`: runs, ok, fail and points.
- `types`: one row per task type with runs, ok, fail, points, average points per credited task, ok rate, the last result, the top error and every error with a plain-English reason.
- `top`: the three task types that pay most.
- `failing`: the task types that fail (two or more fails, or a fail rate over half), with the top error and why.
- `byHour`: points, runs and ok per hour of the day (0 to 23).
- `bestHours`: the three best hours by points.
- `byDay`: the last 14 days with points, runs and ok.
- `bestDays`: the three best days by points.
- `byVia`: every endpoint or selector with runs, ok, fail, points and ok rate, sorted by ok rate then runs. Each task type also carries its own `vias` list.
- `byWeekday` and `bestWeekday`: points, runs and ok per weekday (Sun to Sat) and the best one.
- `trend`: points in the last 7 days (`last7`), the 7 days before (`prev7`) and `deltaPct` (null when there is no earlier week).
- `lost`: points lost to failures (`fail * avg` per task type), with the top task.
- `recovered`: the task types that failed and later worked again.
- `insights`: up to 6 short lines in plain words: the top payer, the top failing task with the reason, a path that works (2 or more runs, 80% ok rate or more), the trend, the best hour and the best day.

## The agent round

`agentRound(ctx)` reads the journal, the account state and the attempts memory, and proposes at most four changes. It is pure: no storage, no page, no network.

- **Fixes for failing tasks** (two or more fails in the last 3 days):
  - Search failed with `http-fail`: use the hidden frame (`via.search` → `frame`).
  - Search timed out: use the other search path (`http` or `frame`).
  - Daily set failed with `stale-action`, `server-false`, `no-action-id` or `no-rsc`: use the page cards (`via.daily` → `dom`).
  - More activities failed with `stale-action`, `server-false` or `no-action-id`: use the flyout report (`via.more` → `flyout`).
  - Explore failed with `not-credited`: open the search page (`via.explore` → `page`).
  - Claim failed with `not-claimed`: use the other claim path (`via.claim` → `edge` or `cta`).
  - Punch card or quest failed with `stale-action`, `server-false` or `no-action-id`: slow the reports down (`gap` → 2500 ms).
  - **Reverse fixes (3.2.0):** when the other path is already in and still fails, the agent proposes the first one again: Daily set `dom` → `rsc` (`fix:daily:rsc`), More activities `flyout` → `rsc` (`fix:more:rsc`), Explore `page` → `flyout` (`fix:explore:flyout`). A rolled back change is learned, so the agent never ping-pongs between two paths.
  - **Gap reset (3.2.0):** when the report gap is 2.5 s and the last 5 reports in the last 3 days all worked, the agent proposes the normal gap again (`timing:gap:fast`, `gap` 2500 → 1200).
- **Better timing**:
  - Two or more searches that did not count or a captcha in the last 3 days: wait longer (`timing` → min + 15 s, max + 30 s, inside 45 to 300 s).
  - The agent widened the gap and the last 5 searches all counted: go back to 45 to 150 s (`timing:reset`).
- **New ways to earn**:
  - Keep earning cards are open and none was claimed in the last 2 days: claim them in the daily pass (`earn.keep` → true).
  - Extra tasks paid in the afternoon on two or more days: run a second daily pass at the best hour (`earn.secondPass` → hour).

The memory (`ra_agent_mem_v1`) keeps the last 60 attempts, the learned failures, the applied changes and the version history. A proposal that is already learned or already applied is never proposed again. A proposal whose target path is already the current one is skipped.

## The gate

Every proposal is checked by `agentGate(proposal, ctx)` before it enters:

1. **Guard**: the change key must be in the allowlist and the value must be allowed.
2. **Learned**: a proposal that failed before is refused.
3. **Already in**: a proposal that is already applied is refused.
4. **Max changes**: at most 2 changes enter in one round.
5. **Edge gate**: the proposal kind must be in `AGENT_GATE.kinds`, the kinds that passed the real Edge headless gate.
6. **Does not break what works**: a fix for a task that already works (80% ok rate or more and points earned) is refused.
7. **Probe**: the path the proposal wants must exist right now on the page: the hidden frame, the HTTP search, the Daily set cards, the flyout offers, the Explore page, the claim button or the server claim.

A proposal that passes enters with a new version. A proposal that fails becomes learned with the reason.

The real Edge headless gate is `tools/agent-gate.mjs`. It loads the userscript in Edge 159 headless on a local fixture page (offline, no live Bing calls), runs the agent through `window.__RA_AGENT__`, and checks the round, the gate, the apply, the rollback, the learned memory, the second pass and the AI agent card. It writes `agent-gate.json`. The `AGENT_GATE` constant in the userscript carries the Edge version, the date and the kinds that passed.

## Guardrails

- The agent never redeems points, never spends and never touches the account. The allowlist has no redeem, spend, points, balance, account, password, email, suspension, captcha, daily cap or auto keys, and the guard refuses any key that matches them.
- The agent makes no network calls. It only reads and writes the journal, the memory and the config, and changes the keys in the allowlist.
- Timing stays inside 45 to 300 seconds, with at least 15 seconds between min and max.
- A task that already works is left alone.
- At most 2 changes enter in one round.
- A suspended account or a captcha stop never runs a round.

## Rollback

Every entered change bumps the config version and writes a history row with the old value and the new value. `agentRollback(version)` restores the old value, bumps the version again, removes the change from the applied list and marks it learned, so the agent does not try it again.

A fix that does not help is rolled back by itself: two days after it entered, if the same task still fails with the same error, the round rolls it back and learns it.

## The AI agent card

The panel shows the **AI agent** card in Advanced (Simple stays clean). It shows:

- the round number and the config version (`round 3 · v2`);
- what it learned: the newest learned failure with the reason, else the failing task and why, else the task that pays most;
- an insight line (3.2.0): the first three attribution insights joined with ` · ` (for example `Claim pays most: 423 pts a task · Daily set fails 2 of 2: the server action id was old · best hour: 07:00`);
- the proposals of the last round with a chip: `in` for an entered change, `learned` for a refused one;
- the result: `2 in · 1 learned` (and `· 1 rolled back` when a change was rolled back);
- a **run now** button that runs a round right away.

The extension popup shows the same card in a small form: the round and version, the learned line, the insight line and the last round result with the proposal titles.

The card is hidden until the agent has run at least once.

## Repo agent (3.53.0)

The repo agent is separate from the AI agent in this file. The AI agent lives inside the script and learns from the task journal; the repo agent keeps the repo healthy (version copies, what's new list, build, userscript header, checksums, Edge gate files, docs, README facts, English, tests and memory) with no LLM and no network. Its core is `src/35-repo-agent.js`, the CLI is `tools/agent-cli.mjs`, the memory is `.agent/memory.json` and the full notes are in [REPO-AGENT.md](REPO-AGENT.md). The panel and the popup show one light paper line: `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`.

3.49.0 makes the repo agent learn better: the success rate is context-aware (per kind and scope) and recency-weighted (newest 10 acts, decay 0.8), the score mixes the Laplace kind rate, the context rate and the recent rate, the failure streak resets on success, a blocked pair rests for a cooldown (6, 12, 24, up to 48 hours) before one probe, and a blocked top action explores the next open one. New checks and actions: `header` / `fix_header` and `gates` / `refresh_gates`. `status` and the line tooltip show the per-kind confidence (`tries / (tries + 4)`), the recent rate and the streak. Observation is faster: the build check runs in memory, reads are cached, and the `gh` CI state is cached for 15 minutes (`--no-network` skips it).

3.50.0 adds two checks and two actions: `checkExtension` / `refresh_extension` (manifest fields, referenced files, icons and every zip entry compared with the extension folder by CRC32) and `checkWorkflow` / `fix_workflow` (`.github/workflows/check.yml` triggers and steps), plus `fix_docs_links` for broken local README links. Learning: a retry after a failure is damped (`RETRY_DAMPEN = 0.85`), a little-used action is explored when a well-known one is within 85% of its score (`explore_reason: 'low_confidence'`), `recent_rate` fades by age (half-life 14 days), win streaks are tracked, `status` shows the per-scope confidence and `memory_health` prunes stale blocks. The observation adds `memory` (`active_blocks`, `probes_due`, `next_probe`).

3.51.0 adds the `links` check (`checkLinks`) and the `fix_links` action for local markdown links in the docs folder (a root-relative link becomes relative, a dead link becomes its label text), fades the retry damp with a 24-hour half-life, records exploration outcomes (`explored`, `explore_reason`) in the history and in `status()`, rests exploration for 12 hours after two failed low-confidence tries, and caches test counts by size and mtime (`.agent/obs-cache.json`) with per-check `timings` in the observation.

3.52.0 adds the `changelog` check (`checkChangelog`: `CHANGELOG.md` stays at 20,000 bytes or less) and the `archive_changelog` action, which moves the oldest rounds into `docs/changelog-archive.md` until the file is under 19,000 bytes. Exploration has a budget of 4 low-confidence tries per rolling 24 hours and picks the least-tried fresh kind first. A retry after a cooldown is marked `probe: true` in the history and `status()` adds `probes: { tries, wins, hit_rate }`. The observation adds a `previous` summary and `memory` adds `explored`, `probes` and `last`.

3.53.0 adds two checks and two actions: `gitignore` / `fix_gitignore` (`.gitignore` has every required build and agent cache line; the action appends the missing lines or creates the file) and `archive` / `fix_archive_intro` (`docs/changelog-archive.md` has the right title, intro and newest-first rounds strictly older than `CHANGELOG.md`; the action repairs the title and intro and fails honestly on out-of-order or duplicate rounds). The observation adds a `delta` against the previous summary (`ok`, `total`, `failed_added`, `failed_fixed`, `elapsed_ms`), and a failure streak fades after 7 days (`STREAK_FADE_MS`) so failures far apart do not block an action.

## Goal milestones, copy sources and small fixes (3.47.0)

- **Goal milestones.** `goalMilestone(reached, goal, st)` returns `{ pct, key, text }` when the goal passes 25, 50 or 75 percent and notifications are on, or `null`. The key is `<goal id or title>|<percent>` and the state saves the last one in `state.goalMile`, so each milestone is noted once per goal. `paintGoal` shows it as a notification (`Goal 50%: 1 month Game Pass Ultimate`).
- **Copy sources.** `sourcesText(so)` turns the points by source card into plain text; `copySources()` copies it from the panel button and `sourcesCopyText(so)` in the popup. The popup button flashes `copied ✓` and `sources copied`.
- **Small popup fixes.** `agoText` says `1 day ago`; `savedMinText` drops a zero minute part (`2 h`); `copy today` says `streak 1 day` and falls back to a hidden textarea when the clipboard API fails.
- **Tests and gates.** `tests/round3470.test.js` (10 checks), agent gate (`goalMilestone`, `sourcesCopy`) and popup gate (`popupSourcesCopy`, `popupSmallFixes`).

## The restore text and small fixes (3.46.0)

- `STREAK_RESTORE_TEXT` holds the support message with `[DAYS]`, `[DATE]`, `[YOUR NAME]` and `[THE EMAIL OF THE ACCOUNT]`. `streakRestore` returns the filled text in `text`; `copyRestoreText()` copies it from the panel card, and the popup `#restoreCopy` button copies `status.streakRestore.text`.
- `pointsBySource` starts the week 6 local days back and the month on the first day of the local month; each row adds `share` (percent of this week).
- `flatDays` counts real calendar days in a row and stops at a missing day.
- `streakAlert` and the live line use `1 day` for a one-day streak.
- The agent gate checks the restore text, the panel copy button, the real month sources and the one-day alert.

## The streak restore helper (3.45.0)

- `streakRestore(st, stored, day, dismissed)` returns `{ on, broken, best, cur, long, line, url, steps }`; `broken` is true when the current streak is 1 or 0 and the best streak is 2 or more.
- `noteStreak(streak, day)` and `readStreakLog()` keep `{ best, last, day }` in `ra_streak_v1`.
- The hook payload adds `streakRestore`; the hook command `restoreSeen` calls `dismissStreakRestore()` and saves today's Bing day in `state.streakRestoreDay`.
- `__RA_AGENT__` exports `streakRestore`, `noteStreak`, `readStreakLog`, `dismissStreakRestore` and `dailyDayKey`.
- The agent gate checks the helper, the storage, the panel card, the hook payload and the `restoreSeen` command.

## The forecast, the streak alert, the sources and quick tasks (3.44.0)

- The hook payload adds `projection`, `sources`, `streakAlert` and `quick`.
- The hook command `quick` toggles quick tasks only (`toggleQuickOnly`).
- `__RA_AGENT__` exports `pointsProjection`, `pointsBySource`, `streakAlert` and `toggleQuickOnly`.
- With quick tasks only on, `agentRunRound` returns `{ skipped: 'quick' }` and the agent makes no change.
- The agent gate checks the new payload fields and the quick command.

## The audit round (3.43.0)

- `window.__RA_AGENT__` is only exposed when `window.__RA_GATE__ === true`; the three tools (`agent-gate`, `popup-gate`, `render`) set it.
- The hook now also exports `suspendedNow`, `refreshStats`, `fetchStatsApi`, `fetchFlyoutStats`, `fetchFlightStats`, `fetchCatalog`, `maybeClaim`, `maybeDailySet`, `completeDapiOffers`, `httpPost`, `gmRequestText` and `runAppCommand` for the `suspendedBlock` gate check.
- The userscript source lives in `src/*.js`; run `node tools/build-userscript.mjs` after an edit.

## The flat points notice (3.42.0)

- `flatDays()` counts the recent recorded days where `points` did not go up; the payload field is `flat`; the popup renders `#flatline` when `st.flat >= 3`.
- `copy today` appends `· ~N min to target` when `st.eta.min > 0`.

## Target ETA (3.41.0)

- `targetEta(now)` returns `{ left, min }` or `null`; the payload field is `eta`; the popup and the panel add `~N min to target` when it is set.

## The panel pace line (3.40.0)

- `savedTodaySec()` reads today's `savedSec` from the week log; the panel's `#paceline` (`.paceline`) shows `5.2 pts/min · 3 min saved today` in Simple and is hidden in Advanced.
- The popup pace line carries `data-good="true"` when `st.target.hit`; `copy today` appends `· 5.2 pts/min`.

## The small popup and the pace line (3.39.0)

- `extension/popup.css`: `body{max-width:100vw}`, `.head{position:sticky;top:0}`, the `@media (max-width:344px)` and `@media (max-height:560px)` blocks.
- `rateToday()` in the script returns `{ pts, min, perMin }` for today's journal items; the payload field is `rate`; the popup renders `#rateline` with the pace and the time saved today from `weekDays`.

## The copy key (3.38.0)

- The popup `keydown` handler: `c` clicks `#copyday` when it is visible; the footer keys line lists `C copy`.

## Level chip and the redeem link (3.37.0)

- The level badge text adds ` Math.round(tierNext.pct)%` when `tierNext.on`.
- `#redeem` in the footer: `chrome.tabs.create({ url: 'https://rewards.bing.com/redeem' })` then closes the popup.

## Achievement badges (3.36.0)

- The popup `#badges` row: chips from `tier.name`, `points` (>= 1000 / 10000) and `streak` (>= 7 / 30 / 100), max three; hidden when empty.

## The streak milestone note (3.35.0)

- `streakMilestone(days, seen)` returns the highest mark (7, 30, 50, 100, 200, 365) not above `days` and above `seen`, or 0. `render()` stores `state.streakMile` and sends `Streak milestone: N days` when notes are on.

## Save the summary as an image (3.34.0)

- `summaryCardSvg(d)` returns an SVG card (400×356) with the title, the range and the rows (`thisPts`, `prevPts`, `best`, `streakDays`, `goalPct`).
- `saveSummaryImage()` reads `lastSummary` (set in `paintWeekRecap`), draws the SVG to an 800×712 canvas and downloads `rewards-<day>.png`; flashes `Image saved`.

## Delta and month colors (3.33.0)

- `#ydelta` sets `data-good` when the last recorded day is ahead of the one before; `#monthmini` sets `data-good` when `goal.reached`.

## Popup keys (3.32.0)

- The popup listens on `keydown` (no Ctrl/Meta/Alt, not in an input): `s` start, `x` stop, `d` daily, `p` snooze, `t` tomorrow → `command(cmd)`. The footer shows `keys: S start · X stop · D daily · P pause · T tomorrow`.

## Copy today (3.31.0)

- The popup `#copyday` button: copies `today <n> pts · daily set <done>/<max> · streak <n> days · <points> pts total` and flashes `copied ✓`.

## Stat color cues (3.30.0)

- The popup sets `data-good="true"` on `#left` (leftPoints 0), `#dset` (done >= max) and `#claim` (claimable > 0); CSS `.stat .v[data-good="true"] { color: #5fd08a; }`.

## Clickable stats (3.29.0)

- The popup hero `.stat` items have `title` texts; the `Daily set` stat is `data-act="daily"` and click runs `command('daily')`.

## The yesterday delta (3.28.0)

- The popup `#ydelta` stat: the last two recorded `forecast.days` entries, `earned` difference (`+N pts` / `-N pts`, `–` without data).

## The goal note (3.27.0)

- `goalNote(reached, goal, st, day)` returns `Goal reached: <title>` when `st.notify`, `reached.reached`, `goal` and `st.goalDoneDay !== day`. `render()` stores `state.goalDoneDay`; `__RA_AGENT__` exports `goalNote`.

## The weekly notes (3.26.0)

- `weekSummaryNote(week, st, day, now)` returns `Last week: <n> pts` on Monday when `st.notify` and `st.weekSumDay !== day`.
- `weekEndNote(st, now)` returns `Weekly target: <n> pts to go` when the weekly target is on, short, and the reset is within 24 h; `st.weekEndDay` dedupes it.

## The settings line in the popup (3.25.0)

- `#setline` under `#monthmini` joins the active limits from the payload: `target <points> pts`, `weekend off`, `quiet <from>–<to>`.
- `#plan` has the title `What is left today`.

## Travel mode and the month line (3.24.0)

- `travelHour(h, shift)` returns `((h + shift) % 24 + 24) % 24`; `leftTodayNote` uses it with `st.travelShift` against the 20:00 threshold. The menu items set `state.travelShift` (+1 per click, wraps at +12 to -12) and reset it to 0. `__RA_AGENT__` exports `travelHour`.
- The popup `#monthmini` shows `this month <thisMonth> pts · <percent>% of <need> pts goal` from `month` and `goal`.

## The done sound (3.23.0)

- `doneChime(st, plan, day)` is true when `st.soundOn`, `plan.ready && plan.left === 0` and `st.chimeDay` is not `day`. `render()` stores `state.chimeDay` and calls `chime()` (Web Audio, 880 Hz, 0.18 s). `__RA_AGENT__` exports `doneChime` and `chime`.

## The level up note (3.22.0)

- `levelUpNote(seen, level, tier, notifyOn)` returns `Level up: <tier>` when `notifyOn`, `level > seen > 0`. `render()` keeps `state.levelSeen` (the first sighting only records it) and sends the note once; `__RA_AGENT__` exports `levelUpNote`.

## The daily target note (3.21.0)

- `targetDoneNote(st, day)` returns true when `st.notify` is on, `st.dailyTarget > 0`, `st.today >= st.dailyTarget` and `st.targetDoneDay` is not `day`. `render()` stores `state.targetDoneDay` and sends the note once; `__RA_AGENT__` exports `targetDoneNote`.

## The new quiz note (3.20.0)

- `quizNewNote(cards, st, day)` returns the text when `st.notify` is on, `st.quizSeenDay` is not `day` and `cards` has at least one item with an id: `New quiz today: <title>` plus `(+N more)`.
- `render()` stores `state.quizSeenDay = dailyDayKey()` and sends the note once; `__RA_AGENT__` exports `quizNewNote`.

## Compact popup and the trend line (3.19.0)

- `#mini` in the popup header toggles `compactView`; `paint()` sets `.wrap.compact` and `aria-pressed`, and the value is saved in `ra_popup_compact_v1` (read in `init()`).
- The forecast card wraps the bars in `.forecast-graph` with an SVG `#trend` and a `#trendLine` polyline: a 7-day moving average of the recorded `fc.days` values, in a 100×30 viewBox.

## Best streak and the left today note (3.18.0)

- `streakBest(history, today)` returns `{ current, best }` from the points history (recorded days). The hook payload adds `streakBest` and `__RA_AGENT__` exports `streakBest` and `leftTodayNote`.
- `leftTodayNote(plan, st, day, now)` is true when `plan.left > 0`, `st.notify` is on, the hour is 20 or later and `st.leftNoteDay` is not today. `paintTodayPlan` sends `Left today: N tasks. …` and stores `state.leftNoteDay`.
- The popup meta line adds `best N` when `streakBest.best` is higher than the live streak.

## The level bar and the all done state (3.17.0)

- The popup adds `#tierBar` under the header: shown when `tierNext.on`, the fill width is `tierNext.pct`.
- `pushExtBadge()` adds `planLeft` (`todayPlan(stats, null).left`) to the badge push; `setBadgeStatus` stores `badgeDone = today > 0 && planLeft === 0`, `paintBadge` uses the green `#5fd08a` and the icon tooltip adds `all done`.
- The popup `#plan` line shows `✓ all done today` with `data-done="true"` when `plan.left === 0` and `plan.ready`.
- The popup buttons carry the shortcut in the `title`: `Start (Alt+Shift+S)`, `Stop (Alt+Shift+X)`, `Daily tasks (Alt+Shift+D)`, `Pause 1 hour (Alt+Shift+P)`, `Pause until tomorrow (Alt+Shift+T)`.

## Today's points on the icon and the icon menu (3.16.0)

- The userscript calls `window.__RA_EXT_BADGE__(b)` from `pushExtBadge()` in `render()` when `today`, the daily set, the streak or `autoPaused` change: `{ today, dailySetDone, dailySetMax, streak, autoPaused }`.
- The shim sends `{ t: 'ra-badge', status: b }` to the background. The popup sends the same after each `ra-status` read (`pushBadge()`).
- `background.js`: `paintBadge()` order is suspended `!` → update `1` → today's points (amber, gray while auto is paused) → empty; `setBadgeStatus(st)` also sets the icon tooltip `Rewards Automator — today 120 pts · daily set 1/3 · streak 111 days`; `refreshBadge()` asks each bing tab for `ra-status` on a 5 minute alarm (`ra-badge`), on a bing tab load and on install/startup.
- `contextMenus` on the action: `Start`, `Stop`, `Daily tasks`, `Pause 1 hour`, `Pause until tomorrow` → `sendCommand(cmd)` sends `ra-cmd` to the bing tabs. The same ids are the manifest `commands` shortcuts (`Alt+Shift+S` / `X` / `D` / `P` / `T`) and `chrome.commands.onCommand` sends them.
- The hook payload adds `plan` (`{ left, text, ready }` from `todayPlan(stats, null)`) and `stamps` (`stampLine(stats.stamps)`); the popup adds `#plan` under the rail and the level tooltip adds the perks and stamps lines.

## Pause from the popup, level perks and streak risk note (3.15.0)

- The extension hook adds `snooze()` (`snoozeAuto()`) and `tomorrow()` (`pauseUntilTomorrow()`); the popup buttons `#snooze` (`pause 1 hour`) and `#tomorrow` (`pause until tomorrow`) send `ra-cmd` with `snooze` and `tomorrow`.
- `tierPerks(tier, level, mb)` returns `{ on, bonus, acts, line }`: `monthly bonus +180 pts` (Member 60, Silver 180, Gold 420) and, when `mb.actions.need > 0`, `level-up activities 1/2`. The `.tier-perks` line sits under `.tier-next` in the level card; the hook payload adds `tierPerks`.
- `streakRiskNote(guard, st, day)` is true when the guard level is `risk`, `st.notify` is on and `st.streakRiskDay` is not `day`. `render()` sends one note (`Streak at risk: do 1 search or the daily set to keep it.`) and stores `state.streakRiskDay = dailyDayKey()`.

## Level progress, clear words, test notification and copy diagnose (3.14.0)

- `TIER_NEED = { 1: 500, 2: 750, 3: 0 }` and `TIER_BONUS = { 1: 60, 2: 180, 3: 420 }`. `tierNext(tier, monthPoints, level)` returns `{ on, next, need, have, left, pct, bonus, line }`: Member → `Silver at 500 pts this month · 340 to go` (or `· done`), Silver → `Gold at 750 pts this month · 150 to go`, Gold → `Gold kept · 750 pts a month`; `on` is false when the level is unknown. `pct` is 0–100 for the bar.
- The `.tier-next` line sits under `.tier-line` in the level card. The popup header `#tier` title adds the line (`line · next line`); the hook payload adds `tierNext`.
- The `.clearwords` button (`clear`) sits next to `.customq-count` in the `My search words` label. It hides when there are no words; clicking it sets `state.customQueries = ''`, saves, renders and flashes `Search words cleared`.
- The `.testnotify` button (`test notification`) sits after `run daily tasks now` in Advanced. `testNotify()` sends one `GM_notification` (`Test notification: this is how a run note looks.`), flashes `Test notification sent` and returns true; without `GM_notification` it flashes `Notifications not available` and returns false.
- Clicking `.diagbox` copies `diagLines().join('\n')` with `copyText` and flashes `Diagnose copied` (or `Copy failed`). The box title is `Click to copy`.
- `maybeCompleteDailySetRsc` sets `rscDailyBusy = now + 15000` while `completeDailySetRsc` runs and clears it when the pass settles. `tickDailySet` returns while `rscDailyBusy` is in the future, so the visit path does not navigate away mid-pass.

## Word packs, your level and the run done note (3.13.0)

- `WORD_PACKS`: 6 packs of 8 words, each `[id, label, words]`: `food` (`Food`), `travel` (`Travel`), `tech` (`Tech`), `sports` (`Sports`), `movies` (`Movies`), `nature` (`Nature`). `wordPackWords(i)` returns the words of pack `i` or `''`; `wordPackAt(text)` returns the pack index when the text has the same words (any case, any spacing) or -1.
- The Advanced select `.wordpack` (`custom` plus the 6 labels) sits under the `My search words` field. Picking a pack writes `state.customQueries`, saves, renders and flashes `Word pack added`. The label `.customq-count` shows `no words`, `1 word` or `N words` and updates as you type.
- `TIER_CAPS = { 1: 15, 2: 30, 3: 60 }` and `TIER_COUPON = { 1: 0, 2: 100, 3: 200 }`. `tierInfo(tier, level)` returns `{ on, name, level, cap, coupon, line }`: `line` reads `60 pts/day from searches · coupon 200 pts off one reward this month` for Gold, `30 pts/day from searches · coupon 100 pts off one reward this month` for Silver and `15 pts/day from searches` for Member; `on` is false when the level is unknown.
- The `.tiercard` card (`Your level`, `.tier-name`, `.tier-line`, `data-level`) sits above the points value box. It hides in Simple and when `tierInfo` is off. The popup header `#tier` shows the level name with the line in the title; the hook payload adds `tier`.
- `runDoneText(done, planned, today)` returns `Run finished: 5/5 searches · +120 pts today.`; with no points today it returns `Run finished: 5/5 searches.`. The finish notification uses it.

## My search words, weekly target progress, reset settings and snooze presets (3.12.0)

- `parseCustomQueries(text)`: splits on commas, semicolons and new lines, trims, drops repeats (case-insensitive), keeps up to 20 words of 60 characters. Returns an array.
- `state.customQueries` (default `''`, up to 300 characters) is the raw text. `corpusPick` takes a fresh custom word 35% of the time (`CUSTOM_QUERY_CHANCE = 0.35`) before the built-in pool.
- `weeklyTargetInfo(weekPoints, target)`: returns `{ on, hit, left, pct, pctText, line }`. `on` is false when `target <= 0`; `pct` is 0–100 for the bar; `pctText` is the real percent (`111%` over the target); `line` reads `840 of 900 pts · 60 to go` or `900 of 900 pts · hit`. The weekly report card shows it in `.wr-target` (`data-hit`), hidden in the month and year views and when off.
- `resetSettings()`: copies the `DEFAULTS` value of every key in `SETTINGS_KEYS` into `state`, saves, renders and flashes `Settings reset`. The goal, the progress and the history stay. The Advanced button `.autoday.resetsettings` arms for 3 seconds on the first click (`press again to reset`, `.armed`) and resets on the second.
- `SNOOZE_PRESETS = [[15, '15 min'], [60, '1 hour'], [240, '4 hours']]`. `snoozeMs(min)` is the length in ms (5–720 minutes, default 60); `snoozeLabel(min)` reads `15 min`, `1 hour`, `2 hours`, `45 min`; `snoozePresetAt(min)` is the preset index or -1. `state.snoozeMin` (default 60) is saved and travels in the backup. `snoozeAuto(now)` uses `snoozeMs(state.snoozeMin)`. The Advanced select `.snoozewin` picks the preset; the button reads `pause 15 min`; the status line says `Paused for 15 min · resumes at 12:15 (15m 00s).`; the hook payload adds `snoozeMin`; the popup pill shows `paused 15m`, `paused 1h` or `paused 4h`.
- `GAP_PRESETS` adds `[45000, 150000]` (`45–150 s`), so the default gap is preset index 3.
- `SETTINGS_KEYS` adds `snoozeMin` and `customQueries`; `settingsImport` clamps `snoozeMin` to 5–720 and slices `customQueries` to 300 characters.

## Snooze, weekly target, settings backup and gap presets (3.11.0)

Snooze helpers:

- `SNOOZE_MS = 3600000`.
- `pauseUntil(until, kind, now)`: stops a running run, sets `state.autoPaused = true`, `state.pausedUntil = Math.max(now + 1000, until)` and `state.pausedKind = kind === 'snooze' ? 'snooze' : 'tomorrow'`, saves and renders. It returns the timestamp. `pauseAuto`, `resumeAuto` and `autoRetryPaused` clear `pausedKind`.
- `pauseUntilTomorrow(now)` calls `pauseUntil(dailyDayResetAt(now), 'tomorrow', now)`; `snoozeAuto(now)` calls `pauseUntil(now + SNOOZE_MS, 'snooze', now)`.
- `statusText` says `Paused for 1 hour · resumes at 15:32 (59m 30s).` for a snooze and `Paused until tomorrow · resumes at 07:00 (4h 12m).` for the day pause; `simpleStatusText` shows `Paused for 1 hour` or `Paused until tomorrow`.
- The Advanced button `.autoday.snooze` toggles it and the menu adds `Pause for 1 hour`. The hook payload adds `pausedKind`; the popup pill shows `paused 1h` with `data-state="snooze"`.

Weekly target helpers (all pure):

- `weeklyTargetHit(weekPoints, target)`: true when `target` is above 0, `weekPoints` is a number and `weekPoints >= target`. `0` means off.
- `weekResetAt(now)`: the timestamp of the next Monday 00:00 local (a Monday waits 7 days; Sunday night waits 1 day).
- `startNextSearch` checks `weeklyTargetHit(weekPts(readPtsHistory(), todayKey()), state.weeklyTarget)` after the daily target: when it is hit, `state.nextAt = weekResetAt(now)`, saves, renders and returns. `startRun` flashes `Weekly target reached · resumes Monday`; `resumeAuto` runs the daily tasks if any are left.
- `statusText` adds `Weekly target reached · 900 pts · resumes Mon 00:00 (2d 5h 00m).`; `simpleStatusText` shows `Weekly target reached`.
- The Advanced field `.field.weekly` (`Weekly target (0 = off)`, 0 to 5000, step 50) writes `state.weeklyTarget`. The hook payload adds `weekTarget: { on, points, hit, weekPoints }`; the popup pill shows `weekly target` with `data-state="week"` while hit.

Settings backup helpers:

- `SETTINGS_KEYS` lists the settings that travel: `autoDaily`, `dailyTarget`, `weeklyTarget`, `weekendOff`, `quietHours`, `quietFrom`, `quietTo`, `minMs`, `maxMs`, `desktopCount`, `mobileCount`, `tabTitle`, `showGoals`, `hideDone`, `notify`.
- `settingsExport(st, goal, extra)` returns JSON text: `{ app: 'rewards-automator', v: 1, version, state, goal, theme?, ui?, rgb? }`. Progress, history and logs never go in.
- `settingsImport(text)` returns `{ ok: true, state, goal, extra }` or `{ ok: false, error: 'Not rewards-automator settings' }`. It drops unknown keys, clamps every number (`dailyTarget` 0–1000, `weeklyTarget` 0–5000, `quietFrom` 0–23, `quietTo` 0–24, `minMs` 45000–120000, `maxMs` 45000–300000, counts 0–100), keeps `maxMs >= minMs` and drops a goal without points.
- The Advanced buttons `.autoday.copysettings` and `.autoday.pastesettings` copy and paste the text; the status flashes `Settings copied`, `Settings restored`, `Copy failed`, `Clipboard blocked` or the import error.

Gap presets:

- `GAP_PRESETS = [[45000, 90000], [60000, 120000], [90000, 180000]]`.
- `gapPresetText(min, max)` returns `45–90 s`; `gapPresetAt(min, max)` returns the preset index or `-1` for a custom gap.
- The Advanced select `.gappreset` in the grid sets `state.minMs` and `state.maxMs`; any other gap shows `custom`.

Simple countdown:

- While a run waits between searches, `simpleStatusText` returns `Next search in 1m 30s` (from `state.nextAt` and `fmtClock`) instead of `Searching…`.

## Daily target, weekend off and pause until tomorrow (3.10.0)

Daily target helpers (all pure):

- `dailyTargetHit(today, target)`: true when `target` is above 0, `today` is a number and `today >= target`. `0` means off.
- `searchesLeft(stats)` and `searchPointsLeft(stats)` return `0` while the weekend is off and it is the weekend, and cap the points left to `target - today` when a target is set. `livePlanFromStats(stats)` caps the desktop and mobile plan to the points still missing and zeroes the plan when the target is hit or the weekend is off.
- `startNextSearch` checks `weekendOffNow(now, state)` and `dailyTargetHit(stats.today, state.dailyTarget)` after the cooldown break: when one is on, `state.nextAt` waits for Monday 00:00 or the Bing day reset, saves, renders and returns. The Daily set and the claims still run. `startRun` flashes `Weekend off · resumes Monday` or `Daily target reached · resumes after reset`.
- `statusText` adds `Daily target reached · 150 pts · resumes after reset.` and `Weekend off · resumes Mon 00:00 (1d 12h 00m).`; `simpleStatusText` shows `Target reached` and `Weekend off`.
- `heroProgress(st)` returns the target ring when `state.dailyTarget > 0`: `{ kind: 'points', done, max: target, pct, left, leftSearches, num, of: 'of 150 pts', pctText, label: 'Daily target', target: true, hit }`. The meter gets `data-hit="true"` and the ring and the bar turn green.
- The Advanced field `.field.daily` (`Daily target (0 = off)`, 0 to 1000, step 10) writes `state.dailyTarget`. The hook payload adds `target: { on, points, hit }`; the popup rail follows the target (`today 120 of 150 pts · daily target`) and the pill shows `target reached` with `data-state="target"`.

Weekend off helpers:

- `weekendOffNow(now, st)`: `0` when `st.weekendOff` is off or the local day is not Saturday or Sunday, else the timestamp of the next Monday 00:00 local.
- The Advanced toggle `.autoday.weekendoff` flips `state.weekendOff`. The hook payload adds `weekend: { on, active, until }`; the popup pill shows `weekend off` with `data-state="weekend"` while `active`.

Pause until tomorrow helpers:

- `pauseUntilTomorrow(now)`: stops a running run, sets `state.autoPaused = true` and `state.pausedUntil = dailyDayResetAt(now)`, saves and renders. It returns the timestamp. `pauseAuto` and `resumeAuto` clear `state.pausedUntil`.
- `autoRetryPaused(now)` turns auto back on by itself when `state.autoPaused` and `now >= state.pausedUntil`: it clears `autoPaused`, `pausedUntil`, `paused`, `pausedAt` and `autoCooldownUntil`, sets `autoDaily = true`, saves and renders. The auto timer then starts the run as usual.
- `statusText` adds `Paused until tomorrow · resumes at 07:00 (4h 12m).`; `simpleStatusText` shows `Paused until tomorrow`. The Advanced button `.autoday.pauseuntil` toggles it and the menu adds `Pause until tomorrow`. The hook payload adds `pausedUntil`.

Quiet hours presets:

- `QUIET_PRESETS = [[0, 7], [22, 6], [23, 7], [21, 8]]`.
- `quietWindowText(from, to)` returns `00–07`; `quietPresetAt(from, to)` returns the preset index or `-1` for a custom window.
- The Advanced select `.quietwin` writes `state.quietFrom` and `state.quietTo`; a custom window stays as its own option.
- `fmtWait(ms)` formats a wait that can pass a day (`1d 12h 00m`, else `4h 12m`); `formatDayTime(ts)` returns `Mon 00:00`.

## Quiet hours, year in points and goal glow (3.9.0)

Quiet hours helpers (all pure):

- `inQuietHours(now, from, to)`: true when the local time is inside the window. `from` and `to` are hours 0–23 and 0–24; a window that wraps midnight (`22` to `06`) works, and `from === to` is an empty window (false).
- `quietEndAt(now, from, to)`: the timestamp of the next window end (today at `to`, or tomorrow when the window wraps and the time is already past `from`).
- `quietNow(now, st)`: `0` when `st.quietHours` is off or the time is outside the window, else the quiet-end timestamp.

`startNextSearch` checks `quietNow(now, state)` after the cooldown break: when quiet, `state.nextAt = quietUntil`, saves, renders and returns. The Daily set and the claims still run. `statusText` adds `Quiet hours · resumes at 07:00 (4 h 12 min).` and `simpleStatusText` shows `Quiet hours` while running and quiet. The Advanced toggle `.autoday.quiethours` flips `state.quietHours`; the label follows the window (`quiet hours 00–07`). The hook payload adds `quiet: { on, from, to, active, until }` and the popup pill shows `quiet hours` with `data-state="quiet"` while `active`.

`yearHeatmap(history, today)` is a pure function over the points history (`ra_pts_v1`). It returns `null` when no day in the range earned points. Otherwise it returns `{ weeks, cells, months, total, days, best, max, start, end }`:

- 53 weeks, Sunday first, ending today; `cells` has one row per day `{ key, earned, recorded, today, month, day, level, title }`.
- `level` is `0` for a day without points, else `1` to `4` by `ceil(earned / max * 4)`.
- `months` has `{ label, col }` for each month label (`Jan` ... `Dec`).
- `best` is `{ key, label, earned }` for the best day; `total` and `days` sum the days with points.

The Advanced panel adds `.yearmap` (hidden in Simple): `.ym-top` with the title `Last 53 weeks` and the sum (`12,345 pts · 120 days · best 500`), `.ym-months`, `.ym-grid` (7 rows, column flow, 5 px cells, 1 px gap) and `.ym-legend` (`less` to `more`). `paintYearMap` fills it on every render. The colors use `color-mix` with the theme tokens only.

`goalCelebrate(st, goal, reached)` returns true once per goal: it stores `state.goalCelebrated = goal.id || goal.title` and resets it when the goal is not reached. `paintGoal` calls it, sends the note `Goal reached` / `<goal> — you can redeem it now.` and saves. CSS: `.goal.reached` adds a soft ring and glow; `@keyframes goalPop` pops `.goal-ready` once; the reduced-motion rule turns both off.

`distractionPause(rnd)` returns `0` most of the time, else 60 to 180 seconds (`DISTRACTION_CHANCE = 0.08`, `DISTRACTION_MIN_MS = 60000`, `DISTRACTION_MAX_MS = 180000`). `planAfterCredit` adds it to `state.nextAt` after the normal wait (and after a cooldown break).

## Yearly report, related searches and thinking pause (3.8.0)

`yearRecap(history, today, streak, goal)` is a pure function over the points history (`ra_pts_v1`). It returns `null` when no day this year or last year was recorded and there is no streak. Otherwise it returns `{ range, thisYear, lastYear, days, prevDays, delta, deltaKind, deltaText, deltaPct, avg, best, bestMonth, streakDays, atRisk, yearMonths, goal, text }`:

- `range`: `2026` (the calendar year).
- `thisYear` and `lastYear`: the points earned from January 1 to today and in the whole previous year, from `dayEarned`.
- `delta`, `deltaKind` (`up`, `down`, `same`, `first`) and `deltaText` (`+200 pts vs last year`, `-60 pts vs last year`, `same as last year`, `first year`).
- `avg`: the points of the window divided by the recorded days in it (`avg 124/day`). `weekRecap` and `monthRecap` add the same field and put it in `text` after the points.
- `best`: `{ key, label, earned }` for the best day this year; `bestMonth`: `{ key, label, earned }` for the best month this year.
- `yearMonths`: 12 rows `{ key, label, earned, recorded, current }` (January to December).
- `goal`: the goal tracker from `goalTracker(goal, day)`.
- `text`: `this year +1,860 pts · avg 124/day · first year · best month Dec 1,860 pts · streak 111 days`.

`yearReport(wk, history, today, todayRep)` adds the tasks done, the time saved and the active days this year from the week log (`ra_week_v1`, kept for 366 days by `writeWeekLog`). `recapText(rec, wk, money, view)` handles `view === 'year'`: the title `Yearly report · 2026`, `+N pts · avg N/day · N tasks done · ~X min saved · ≈ $Y` (the money uses the live rate on `thisYear`), the goal line and one line per month with data (`Dec · +1,860 pts · 12 tasks`).

The panel flips the report card with `.wr-view` (`toggleRecapView`, week → month → year → week, saved in `ra_recap_view_v1`) and copies it with `.wr-copy` (`copyRecap`, `copyText`). The popup does the same with `#weekView` and `#weekCopy` (saved in `ra_week_view_v1`). The hook payload adds `year` (the `yearRecap` result, with `yearMonths`).

Human search helpers added in 3.8.0 (all pure):

- `relatedQueries(html)`: the related searches on a Bing results page (anchors with `FORM=QSRE` or inside a `b_rs` block), `q` decoded and cleaned, up to 6.
- `noteRelated(html)`: fills `state.relatedQueue` (last 6) with the related searches that were not seen before; returns how many were added.
- `takeRelated()`: pops a fresh related search from the queue, or `''`.
- `thinkingPause(rnd)`: the short pause before the search goes out, 200 to 600 ms.

`pickQueryNow` tries `takeRelated()` 35% of the time (`RELATED_PICK_CHANCE`), then `takeSuggestion()`, then `corpusPick()`. `humanAfterSearch` calls `noteRelated(body)` and `tickFrame` calls `noteRelated(doc.documentElement.innerHTML)` when the results are ready. `humanType` waits `thinkingPause()` after the last typed chunk; the guard is 3.2 s.

## Monthly report, copy report and goal in dollars (3.7.0)

`monthRecap(history, today, streak, goal)` is a pure function over the points history (`ra_pts_v1`). It returns `null` when no day this month or last month was recorded and there is no streak. Otherwise it returns `{ range, thisMonth, lastMonth, days, prevDays, delta, deltaKind, deltaText, deltaPct, best, streakDays, atRisk, monthDays, goal, text }`:

- `range`: `Dec 1 – Dec 25` (the first day of the month to today).
- `thisMonth` and `lastMonth`: the points earned this month and in the whole previous month, from `dayEarned`.
- `delta`, `deltaKind` (`up`, `down`, `same`, `first`) and `deltaText` (`+200 pts vs last month`, `-60 pts vs last month`, `same as last month`, `first month`).
- `best`: `{ key, label, earned }` for the best day this month; `streakDays` and `atRisk` come from the streak info.
- `monthDays`: one row per day of the month so far: `{ key, label, earned, recorded, today }`.
- `goal`: the goal tracker from `goalTracker(goal, day)`.
- `text`: `this month +1,860 pts · first month · best day 180 pts on 12/16 · streak 111 days`.

`goalTracker(goal, day)` is shared by `weekRecap` and `monthRecap`. It returns `{ title, have, need, missing, percent, days, pace, reached, reachedWithCoupon, coupon, date, dateKey, moneyText, pctText, line }`. When `goal.rate` is set (`catalogDollarRate(catalog)`) and the goal is not reached, `moneyText` is `≈ $4.71` and the line reads `5,654 pts to go ≈ $4.71 · ~48 days at 120/day`.

`recapText(rec, wk, money, view)` builds the plain text the copy button copies: the title and range, `+N pts · N tasks done · ~X min saved · ≈ $Y`, the goal line and one line per recorded day (`12/25 · +120 pts · 5 tasks`). `monthReport(wk, history, today, todayRep)` adds the tasks done and the time saved this month from the week log (`ra_week_v1`, kept for 62 days by `writeWeekLog`).

The panel flips the report card with `.wr-view` (`toggleRecapView`, saved in `ra_recap_view_v1`) and copies it with `.wr-copy` (`copyRecap`, `copyText`). The popup does the same with `#weekView` and `#weekCopy` (saved in `ra_week_view_v1`). The hook payload adds `month`, `weekDays` (the week log rows `{ actions, savedSec }`) and `goal.moneyText`.

Human search helpers added in 3.7.0 (all pure):

- `scrollPlan(rnd)`: `scrollSteps(rnd)` plus, 30% of the time, a small scroll back up (`50, 100, 62`).
- `mousePath(rect, rnd)`: 3 or 4 mouse points that end at the link center, used by `frameOpenResult` before the click.
- `resultCount(html)`: how many organic results (`b_algo`) the page has.
- `readDelay(html, rnd)`: the read pause, 900 ms plus 90 ms per result (up to 8) plus up to 400 ms.
- `typingPlan(query, rnd)`: `typingChunks(query)` with, 25% of the time, one wrong letter typed and fixed (`weather u`, `weather t`, `weather today`).
- `typoOf(chunk)`: the same chunk with its last letter bumped by one.

## Points value and human searches (3.6.0)

`moneySummary(history, today, stats, rate)` is a pure function that shows the points as money. `rate` is `catalogDollarRate(catalog)` (`{ perDollar, symbol }`) or `null`. It returns `null` when there is nothing to show, else `{ rate, month, week, total, text }`:

- `rate`: `{ perDollar, symbol, live, text }`. The live catalog rate wins; with no rate it uses the default 1,000 pts per $1 (`live: false`). `text` is `1,300 pts ≈ $1` or `1,000 pts ≈ $1`.
- `month`: `{ points, text }` from `stats.month` (the dashboard month) or `periodTotals(history, today).month`; `text` is `≈ $1.43`.
- `week`: `{ points, text }` from `weekPts(history, today)`.
- `total`: `{ points, text }` from `stats.lifetime`, else `stats.points`.
- `text`: `this month ≈ $1.43 · this week ≈ $0.69 · total ≈ $38.55 · 1,300 pts ≈ $1`.

`moneyRate(rate)` and `moneyRateText(rate)` build the rate line. The panel shows the row in the weekly report card (`.wr-money`, Simple and Advanced) and the popup shows the **Points value** card (`.money`). `window.__RA_EXT_HOOK__.status()` adds `money`.

Human search helpers (all pure):

- `typingChunks(query)`: the growing prefixes a person types (`weather today` → `weath`, `weather t`, `weather today`; `how to make pizza` → `how`, `how to`, `how to make`, `how to make pizza`).
- `typingDelays(count, rnd)`: the small pauses between typed steps (90 to 210 ms, sometimes 140 ms more).
- `pickResultLink(html)`: the first organic result link in a Bing results page (skips Bing and Microsoft links).
- `shouldScroll(rnd)` (45%) and `shouldOpenResult(rnd)` (22%): whether this search scrolls down and opens the first result.
- `scrollSteps(rnd)`: 2 or 3 scroll positions down the page (50, 100 or 33, 67, 100).
- `httpScrollUrl(query)`: the next results page (`first=11&FORM=PERE`), the same request Bing makes when a person scrolls to the bottom.
- `queryKey(text)` and `querySeen(query, list)`: a query is a repeat when it is the same words or the same words plus a year or a number. `state.recentQueries` keeps the last 400 queries across days; `queryVariant(base, seen)` builds a natural variant when the corpus runs out.

The HTTP runner (`httpSearchStep`) types the query with `humanType` (autosuggest requests for each prefix, small pauses, a 2.6 s guard so a stuck request never blocks the search), then sends the search, then `humanAfterSearch` waits a read pause, scrolls down on some searches and opens the first result on some searches, then sends the two report calls. The hidden frame runner (`tickFrame`) scrolls the results with `frameScroll` before the credit and clicks the first result with `frameOpenResult` after it.

## Weekly report and update card (3.5.0)

`weekRecap(history, today, streak, goal)` is a pure function over the points history (`ra_pts_v1`). It returns `null` when no day in the last two weeks was recorded and there is no streak. Otherwise it returns `{ range, thisWeek, lastWeek, days, prevDays, delta, deltaKind, deltaText, deltaPct, best, streakDays, atRisk, days7, goal, text }`:

- `thisWeek` and `lastWeek`: the points of the last 7 days and the 7 days before, from `historyWeeks(history, today, 2)`;
- `delta`, `deltaKind` (`up`, `down`, `same` or `first`) and `deltaText` (`+200 pts vs last week`, `-60 pts vs last week`, `same as last week`, `first week`);
- `best`: the best day of the last 7 days (`{ key, label, earned }`) or `null`;
- `streakDays` and `atRisk` from `streakInfo`;
- `goal`: `{ title, have, need, missing, percent, days, pace, reached, reachedWithCoupon, coupon, date, dateKey, pctText, line }` or `null`. The line reads `5,654 pts to go · ~48 days at 120/day`, `goal reached · 15,000 pts`, `ready with your 200 pts coupon` or `11,800 pts to go · needs a daily pace`;
- `text`: `this week +900 pts · last week +700 pts · +200 pts vs last week · best day 180 pts on 12/16 · streak 111 days`.

The **Weekly report** card (`.weekrecap`) shows in Simple and Advanced: the range, the delta chip, four boxes (this week, last week, best day, streak), the goal tracker with the **change goal** / **set goal** button (`.wr-goal-btn` calls `openGoalPicker()`), the tasks done this week and the **export CSV** button. Simple hides the old week line and week card.

`window.__RA_EXT_HOOK__.status()` adds `week` (the same `weekRecap` result plus the tasks line) and `whatsNew` (`[{ v, text }]` from `WHATS_NEW`). The hook adds the `goal` command: `window.__RA_EXT_HOOK__.goal()` opens the goal picker.

The extension popup shows the same weekly report (`.week`) and an **Update** card (`.update`): the installed version, the latest version, the auto-check every 6 hours, when it was last checked, **Check now** (sends `ra-update-check` to the background), **Update now →** when a new version is out (opens `update.html`) and a short what's new list from `whatsNew` (or `FALLBACK_WHATS_NEW`).

## Points forecast and streak risk (3.4.0)

`nextGiftCard(items)` returns the cheapest gift card in the live catalog (title matches `gift card`), else the cheapest dollar reward from `catalogDollarRate`, else `{ title: '$5 gift card', points: 6500 }`.

`pointsForecast(history, today, points, items)` returns `null` when no day in the last 14 was recorded. Otherwise it returns `{ days, total, avg, best, gift, text }`:

- `days`: the last 14 days from `historyDays` (oldest first, each with `key`, `label`, `earned`, `recorded` and `today`);
- `total`, `avg` (average per recorded day) and `best` from `historySummary`;
- `gift`: `{ title, points, missing, days, date, label, reached }`, where `days = ceil(missing / avg)` and `date` is the day the next gift card is reached at that average;
- `text`: `next gift card: $5 gift card (6,500 pts) → Jan 21, 2027 · 27 days at +124/day`, or `… — ready now`, or `… — needs a daily pace`.

`streakGuard(st, now, doneToday, info)` adds `zero: true` when `st.today` is 0. The risk sub line becomes `today 0 pts — do the daily set first` and the Daily set sub line becomes `today 0 pts — finish the daily set first`. The guard card adds a **do daily set now** button (`.guard-cta`).

`streakDailyDue(now)` is true when auto is on, nothing is running, the Daily set is not done, the Bing day ends in 6 hours or less, today is at 0 points and the 10 minute cooldown (`state.streakDailyAt`) has passed. The auto timer and `resumeAuto` call `runDailyNow()` when it is true.

`window.__RA_EXT_HOOK__.status()` adds `guard` (from `streakGuard`), `forecast` (from `pointsForecast`) and `goal` (`{ title, missing, need, percent, reached, forecast }`). The popup reads those three fields and shows the same cards as the panel.

## Health score (3.3.0)

`healthScore(journal, now, state)` is a pure function over the last 3 days of the journal. It returns a score from 0 to 100 in four parts of 25:

- **gaps**: the median gap between searches. 45 seconds or more is 25; 30 to 45 seconds is 16; 15 to 30 seconds is 8; faster is 0.
- **fails**: the ok rate. 95% or more is 25; 85% is 18; 70% is 10; lower is 3.
- **speed**: searches per day. 30 or less is 25; up to 40 is 15; up to 60 is 6; more is 0. More than 30 today caps the part at 10.
- **hours**: night activity (before 6 in the morning) and spread across the day. All activity in one hour with 4 or more runs costs 8.

The result has `score`, `level` (`good` 85+, `ok` 70+, `warn` 50+, `bad`), `parts`, `warn` (for example `too fast: 40 searches today (safe cap 30)` or `too fast: searches 5 s apart (safe 45 s or more)`) and short `tips`. The **Health score** card in Advanced shows the number, the level, a bar, the four parts and the warning. The popup shows the same in a small form. `agentStatus()` and the extension status payload carry `health`.

## Warm-up after a suspension (3.3.0)

When the account is back, `warmupStart(where, now)` clears `ra_suspended_v1`, sets `ra_warmup_v1` (`{ at, where }`), turns auto back on and starts the 3-day plan:

| Day | Searches | Gap | Tasks |
| --- | --- | --- | --- |
| 1 | 10 | 2 to 4 min | Daily set and claim only |
| 2 | 15 | 1.5 to 3 min | plus Explore and More activities |
| 3 | 20 | 1 to 2.5 min | plus punch cards |
| 4+ | 30 | 45 to 150 s | everything |

`warmupNow(now)` returns `{ day, days, maxSearches, gapMin, gapMax, extras, punch, quest, label, at, until }` or `null`. `warmupBlocks(kind)` gates the tasks: `extras` on day 1, `punch` on days 1 and 2, `quest` on all 3 days, and the agent rounds and the second pass on all 3 days. `daySearchesLeft()` uses the warm-up cap, `delayForNext()` uses the warm-up gap, and `breakDelay()` doubles the break. `warmupEnd()` clears the warm-up.

The **I'm back** button in the red banner (panel and popup) calls `warmupStart('button')` or `warmupStart('popup')`. The agent also notices the account is back: `warmupDetectBack(now)` starts the warm-up when the flag is gone but the session still thinks it is suspended, and `agentBackCheck(now)` starts it when the dashboard shows points and no suspension text (the suspended page checks every 5 minutes). The **Warm-up** card in the panel (Simple and Advanced) and the popup shows the day, the cap, the gap, a progress rail and the 3 day chips.
