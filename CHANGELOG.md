# Changelog
## 3.49.0 - 2026-12-29

- **Repo agent learning.** Success rates are context-aware (per kind and scope, `stats[kind].contexts`), the last 10 acts of a kind weigh more (`recent_rate`, decay 0.8), the score mixes the Laplace kind rate, the context rate and the recent rate, and the failure streak resets on success. A blocked pair rests for a cooldown (6, 12, 24, up to 48 hours) before one probe; a success clears the block. When the top action is blocked the agent explores the next open one (`explored`, `skipped_blocked`). `status` and the line tooltip show confidence `tries / (tries + 4)`, recent rate and streak.
- **Header and gate checks.** `checkHeader` checks the main header lines in `src/00-header.js` (`@name`, `@namespace`, `@author`, update/download/support URLs, `@run-at`, `@noframes`, `@match`, main `@grant`); `fix_header` repairs them. `checkGates` checks `agent-gate.json` and `popup-gate.json`; `refresh_gates` runs both gate tools (honest failure without Playwright or Edge). `fix_whats_new` rebuilds the zip too.
- **Faster observation.** The build check joins `src/` in memory, reads are cached per observation, the `gh` CI state is cached in `.agent/ci.json` for 15 min (`--no-network` skips it), the CI check needs all five workflow steps, the docs check checks the research note version, and the observation adds `elapsed_ms` and `summary`.
- **Tests:** 1324 checks (12 new in `tests/round3490.test.js`). Offline only.

## 3.48.0 - 2026-12-29

- **Repo agent.** A new autonomous agent keeps the repo healthy, separate from the in-script AI agent. It has no LLM and no network and runs the same loop as the ezur-bot research agent: OBSERVE (version copies, what's new, build, checksums, docs, README facts, English, saved tests, CI, memory), DECIDE with rules, ACT (safe, idempotent fixes) and LEARN (memory of what worked and what failed; an action that failed twice for the same scope is left alone). `src/35-repo-agent.js` holds the shared core; `tools/agent-cli.mjs` runs it from Node (`run [--dry-run] [--json]`, `status`, `reset-memory`) and keeps `.agent/memory.json`.
- **Learning memory.** Every act updates the per-kind stats and the history (newest 200). The success rate `(wins + 1) / (wins + losses + 2)` scales each candidate score, so the agent picks better over time, and `status` shows the hit rate, the per-kind stats and the blocked list.
- **Repo agent line.** The panel and the popup show one light paper strip: `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`. The page keeps the same memory schema in `ra_repo_agent_mem_v1`.
- **Docs and tests.** New `docs/REPO-AGENT.md`, a README `Repo agent` section, `tests/round3480.test.js`, the agent gate (`repoAgentLine`) and the popup gate (`popupRepoAgent`).
- **Tests:** 1312 checks (10 new in `tests/round3480.test.js`). Offline only.

## 3.47.0 - 2026-12-29

- **Goal milestone notes.** When the goal passes 25, 50 or 75 percent and notifications are on, the script sends one note: `Goal 50%: 1 month Game Pass Ultimate` (`goalMilestone`). Each milestone is noted once per goal; `state.goalMile` stores the last one in `ra_state_v1`.
- **Copy points by source.** The Points by source card in the Advanced panel and the popup adds a `copy sources` button. It copies the card as plain text: the week total, each top source with its share and today / this month numbers, and today / this month totals (`sourcesText` / `sourcesCopyText`). The script only copies to the clipboard.
- **Small popup fixes.** `copy today` says `streak 1 day` instead of `streak 1 days` and falls back to a hidden textarea when the clipboard API is blocked. The pace line says `2 h saved today` instead of `2 h 0 min saved today`. The update card says `checked 1 day ago` instead of `checked 30 h ago`.
- **Tests:** 1302 checks (10 new in `tests/round3470.test.js`). Offline only.

## 3.46.0 - 2026-12-29

- **Copy restore text.** The streak restore card in the panel and the popup adds a `copy restore text` button. It copies a short English message for the Microsoft Rewards support form, with the best streak filled in and `[DATE]`, `[YOUR NAME]` and `[THE EMAIL OF THE ACCOUNT]` placeholders to fill. The script never sends it. `streakRestore` returns the text in its `text` field.
- **Points by source uses the real month.** `pointsBySource` now starts "this month" on the first day of the local month, like the monthly report (it used a rolling 30 days). The week starts 6 local days back. Each row also has its `share` of this week, shown in the row tooltip.
- **Flat points uses real days.** `flatDays` now counts real calendar days in a row; a missing day stops the count, so the popup notice no longer adds up days that were never recorded.
- **Small fixes.** The streak alert and the live line say `streak 1 day` instead of `streak 1 days`. The popup footer now lists the `Q quick` key that already works.
- **Tests:** 1292 checks (10 new in `tests/round3460.test.js`). Offline only.

## 3.45.0 - 2026-12-28

- **Streak restore helper.** When the streak breaks (the best streak was 2 days or more and the current streak is 1 or 0), the panel and the popup show a small card: `streak broken after 111 days · Microsoft may restore it once a month` (or `once every 60 days` for a shorter streak), the 3 steps to ask Microsoft Rewards support to restore it, and a link to the support page. `got it` hides the card for the rest of the Bing day.
- **Streak log.** `noteStreak` and `readStreakLog` keep the best streak, the last streak and the day in `ra_streak_v1`, so the helper knows the streak before it broke.
- **2026 research.** The Streak Restore rules (Earning points -> Broken Streak; once every 60 days, 100+ day streaks once a month; Streak Protection 14 days a year) are documented in `docs/research/round-3.45.0.md`.
- **Tests:** 1282 checks (10 new in `tests/round3450.test.js`). Offline only.

## 3.44.0 - 2026-12-27

- **Points forecast 7 and 30 days.** The forecast card (Simple) and the popup now show where the points will be in 7 and 30 days at the last 14 day pace: `in 7 days 5,840 pts (+840) · in 30 days 7,600 pts (+3,600)`.
- **Streak alert.** A new line shows when today is not done late in the Bing day, when the streak is at risk, or when streak protection is off: `streak 12 days · today not done yet · daily set 2 left`.
- **Points by source.** Every points change is logged by source (searches, daily set, Explore, keep earning, more activities, punch cards, claims, read to earn, app check-in). The Advanced panel and the popup show the top sources this week with bars and today / this month totals.
- **Quick tasks only.** One toggle (panel button, popup button, `Q` key, hook command `quick`) runs only the fast tasks: Daily set, claims, Read to earn, check-in and More activities. No searches, no Explore cards, no punch cards, no agent rounds.
- **2026 research.** The Member / Silver / Gold tiers, the shared PC + mobile search cap (25 / 50 / 100 pts a day), the STAR bonus, the stamp bonus and the default search engine bonus are documented in `docs/research/round-3.44.0.md`.
- **Tests:** 1272 checks (10 new in `tests/round3440.test.js`). Offline only.

## 3.43.0 - 2026-12-27

- **Modules and a build.** The userscript is built from 17 modules in `src/` with `node tools/build-userscript.mjs`; the first build was byte-identical to the old single file.
- **Short README, docs apart.** The feature table moved to `docs/features.md`, the version notes to `docs/changes.md` and the old changelog to `docs/changelog-archive.md`.
- **Suspension stops every path.** 15 functions in the userscript stop while the account is suspended, the extension background refuses non-GitHub requests and commands, and the agent gate checks it (`suspendedBlock`).
- **Safer updater.** The extension update page checks the userscript sha256 and the manifest version, rejects bad zip names and bad version strings; the desktop app checks the userscript sha256 against `SHA256SUMS.txt` and fails closed when the exe digest is missing; the extension fallback reads the release asset, not main.
- **Test hook gated.** `window.__RA_AGENT__` is only exposed when a gate sets `window.__RA_GATE__`; there is no `unsafeWindow` anywhere.
- **What's new note.** The note now reads `New in 3.43.0: modules, short docs, safer update · flat points notice · target eta`.
- **Tests:** 1262 checks (10 new in `tests/round3430.test.js`). Offline only.

## 3.42.0 - 2026-12-27

- **Flat points notice.** `flatDays()` counts the days in a row with no new points; the payload field is `flat` and the popup shows `points flat 5 days — check your account` when it is 3 days or more (suspended account, signed out, or a broken run).
- **Copy today adds the ETA.** `copy today` now ends with `· ~12 min to target` when the daily target ETA is set.
- **What's new note.** The note now reads `New in 3.42.0: flat points notice · target eta · panel pace, copy pace`.
- **Tests:** 1252 checks (8 new in `tests/round3420.test.js`). Offline only.

## 3.41.0 - 2026-12-27

- **Target ETA.** `targetEta()` returns `{ left, min }`: minutes to the daily target at today's pace; the payload field is `eta` and both pace lines add `~12 min to target`.
- **Pace tooltip.** The popup pace line has a title that explains the pace, the time saved and the ETA.
- **What's new note.** The note now reads `New in 3.41.0: target eta · panel pace, copy pace · small popup, pace line`.
- **Tests:** 1244 checks (8 new in `tests/round3410.test.js`). Offline only.

## 3.40.0 - 2026-12-27

- **Panel pace.** The panel's Simple view shows one more line: `5.2 pts/min · 3 min saved today` (`savedTodaySec()` reads today's `savedSec` from the week log; `rateToday()` gives the pace).
- **Copy today adds the pace.** `copy today` now ends with `· 5.2 pts/min` when there is a pace to show.
- **Green pace.** The popup pace line turns green when today's points reach the daily target.
- **What's new note.** The note now reads `New in 3.40.0: panel pace, copy pace · small popup, pace line · copy key`.
- **Tests:** 1236 checks (8 new in `tests/round3400.test.js`). Offline only.

## 3.39.0 - 2026-12-27

- **Small popup.** The popup now fits a narrow window (`max-width: 100vw`, tighter side margins and a smaller hero number below 344 px), the header stays on top while you scroll, and short windows (560 px or less) get a tighter rhythm.
- **Pace line.** A new line under the settings line shows today's pace: `5.2 pts/min · 120 pts in 23 min`, plus the time saved today from the week log (`3 min saved today`).
- **What's new note.** The note now reads `New in 3.39.0: small popup, pace line · copy key · level chip, redeem link`.
- **Tests:** 1228 checks (8 new in `tests/round3390.test.js`). Offline only.

## 3.38.0 - 2026-12-26

- **Copy key.** In the popup `C` runs `copy today` (same as the footer link); the footer keys line now reads `keys: S start · X stop · D daily · P pause · T tomorrow · C copy`.
- **What's new note.** The note now reads `New in 3.38.0: copy key · level chip, redeem link · achievement badges`.
- **Tests:** 1220 checks (8 new in `tests/round3380.test.js`). Offline only.

## 3.37.0 - 2026-12-26

- **Level chip with progress.** The level badge chip shows the progress to the next level: `Gold 80%` (from `tierNext.pct`).
- **Redeem link.** The popup footer adds a `Redeem` link that opens `https://rewards.bing.com/redeem` in a new tab.
- **What's new note.** The note now reads `New in 3.37.0: level chip, redeem link · achievement badges · streak milestone`.
- **Tests:** 1212 checks (8 new in `tests/round3370.test.js`). Offline only.

## 3.36.0 - 2026-12-26

- **Achievement badges.** A `#badges` row under the popup meta shows up to three chips from the payload: the level name, `1k pts` / `10k pts` and `7 days` / `30 days` / `100 days`.
- **What's new note.** The note now reads `New in 3.36.0: achievement badges · streak milestone · save image`.
- **Tests:** 1204 checks (8 new in `tests/round3360.test.js`). Offline only.

## 3.35.0 - 2026-12-26

- **Streak milestone note.** `streakMilestone(days, seen)` returns the highest milestone reached (7, 30, 50, 100, 200, 365) above the last one seen; `render()` sends `Streak milestone: 100 days` once and stores `state.streakMile`.
- **Edge gates.** `tools/agent-gate.mjs` adds 1 check: `streakMilestone` (82 total).
- **What's new note.** The note now reads `New in 3.35.0: streak milestone · save image · delta color`.
- **Tests:** 1196 checks (8 new in `tests/round3350.test.js`). Offline only.

## 3.34.0 - 2026-12-26

- **Save the summary as an image.** The report card adds a `save image` button (`.wr-save`): `summaryCardSvg` draws the current view (week, month or year) on a dark card and `saveSummaryImage()` turns it into a PNG (`rewards-<day>.png`) and flashes `Image saved`.
- **Edge gates.** `tools/agent-gate.mjs` adds 1 check: `summaryCardSvg` (81 total).
- **What's new note.** The note now reads `New in 3.34.0: save image · delta color · popup keys`.
- **Tests:** 1188 checks (8 new in `tests/round3340.test.js`). Offline only.

## 3.33.0 - 2026-12-26

- **Delta and month colors.** The `vs yesterday` value turns green when today is ahead (`+N pts`), and the month line turns green when the goal is reached.
- **What's new note.** The note now reads `New in 3.33.0: delta color · popup keys · copy today`.
- **Tests:** 1180 checks (8 new in `tests/round3330.test.js`). Offline only.

## 3.32.0 - 2026-12-26

- **Popup keys.** In the popup: `S` start, `X` stop, `D` daily tasks, `P` pause 1 hour, `T` pause until tomorrow (ignored while typing in a field). The footer shows the keys.
- **What's new note.** The note now reads `New in 3.32.0: popup keys · copy today · stat color cues`.
- **Tests:** 1172 checks (8 new in `tests/round3320.test.js`). Offline only.

## 3.31.0 - 2026-12-26

- **Copy today.** A `copy today` link under the meta line copies `today 120 pts · daily set 1/3 · streak 111 days · 9,346 pts total` to the clipboard and shows `copied ✓`.
- **What's new note.** The note now reads `New in 3.31.0: copy today · stat color cues · clickable stats`.
- **Tests:** 1164 checks (8 new in `tests/round3310.test.js`). Offline only.

## 3.30.0 - 2026-12-26

- **Stat color cues.** The hero stats turn green (`data-good="true"`, `#5fd08a`) when there is good news: `0 pts` left today, the Daily set is done, or there are points to claim.
- **What's new note.** The note now reads `New in 3.30.0: stat color cues · clickable stats · yesterday delta`.
- **Tests:** 1156 checks (8 new in `tests/round3300.test.js`). Offline only.

## 3.29.0 - 2026-12-26

- **Clickable stats.** The popup hero stats get titles (what each number means) and the `Daily set` stat is a button (`data-act="daily"`): one click runs the daily tasks.
- **What's new note.** The note now reads `New in 3.29.0: clickable stats · yesterday delta · goal note`.
- **Tests:** 1148 checks (8 new in `tests/round3290.test.js`). Offline only.

## 3.28.0 - 2026-12-26

- **Yesterday delta in the popup.** A new hero stat `vs yesterday` shows `+10 pts` (or `-10 pts`) from the last two recorded days in `forecast.days`; `–` when there is not enough data.
- **What's new note.** The note now reads `New in 3.28.0: yesterday delta · goal note · weekly note`.
- **Tests:** 1140 checks (8 new in `tests/round3280.test.js`). Offline only.

## 3.27.0 - 2026-12-26

- **Goal note.** `goalNote(reached, goal, st, day)` returns `Goal reached: <goal title>` once when the goal is reached (notes on). `render()` stores `state.goalDoneDay`.
- **Edge gates.** `tools/agent-gate.mjs` adds 1 check: `goalNote` (80 total).
- **What's new note.** The note now reads `New in 3.27.0: goal note · weekly note · settings line`.
- **Tests:** 1132 checks (8 new in `tests/round3270.test.js`). Offline only.

## 3.26.0 - 2026-12-26

- **Weekly summary note.** `weekSummaryNote(week, st, day, now)` sends `Last week: 840 pts` once on Monday (needs notes on). `render()` stores `state.weekSumDay`.
- **Weekly target end note.** `weekEndNote(st, now)` sends `Weekly target: 120 pts to go` once when the weekly target is on, still short and the week ends in 24 hours; `render()` stores `state.weekEndDay`.
- **Edge gates.** `tools/agent-gate.mjs` adds 2 checks: `weekSummaryNote` and `weekEndNote` (79 total).
- **What's new note.** The note now reads `New in 3.26.0: weekly note · settings line · travel mode, month line`.
- **Tests:** 1124 checks (8 new in `tests/round3260.test.js`). Offline only.

## 3.25.0 - 2026-12-26

- **Settings line in the popup.** `#setline` under the month line shows the active limits: `target 150 pts · weekend off · quiet 00–07`. It hides when none is on.
- **Plan tooltip.** The `#plan` line has the title `What is left today`.
- **What's new note.** The note now reads `New in 3.25.0: settings line · travel mode, month line · done sound`.
- **Tests:** 1116 checks (8 new in `tests/round3250.test.js`). Offline only.

## 3.24.0 - 2026-12-26

- **Travel mode.** `travelHour(h, shift)` moves the note hour by `state.travelShift` hours (between -12 and +12); `leftTodayNote` uses it for the 20:00 evening threshold. The menu has `Travel mode: note 1 hour later` (cycles +1 each click) and `Travel mode: off`.
- **Month line in the popup.** `#monthmini` under the meta shows `this month 1,860 pts · 62% of 15,000 pts goal` from `month.thisMonth` and `goal`.
- **Edge gates.** `tools/agent-gate.mjs` adds 1 check: `travelHour` (77 total).
- **What's new note.** The note now reads `New in 3.24.0: travel mode, month line · done sound · level up note`.
- **Tests:** 1108 checks (9 new in `tests/round3240.test.js`). Offline only.

## 3.23.0 - 2026-12-26

- **Done sound.** `doneChime(st, plan, day)` is true when the sound setting is on (`state.soundOn`), the today plan is done and the day did not chime yet; `render()` plays a short Web Audio tone (`chime()`, 880 Hz, 0.18 s) and stores `state.chimeDay`. The menu has `Turn the done sound on or off`.
- **Edge gates.** `tools/agent-gate.mjs` adds 1 check: `doneChime` (76 total).
- **What's new note.** The note now reads `New in 3.23.0: done sound · level up note · target note`.
- **Tests:** 1099 checks (8 new in `tests/round3230.test.js`). Offline only.

## 3.22.0 - 2026-12-26

- **Level up note.** `levelUpNote(seen, level, tier, notifyOn)` returns `Level up: <tier>` when the level goes up (Member, Silver, Gold). `render()` keeps `state.levelSeen` (first sighting only records it) and sends the note once.
- **Edge gates.** `tools/agent-gate.mjs` adds 1 check: `levelUpNote` (75 total).
- **What's new note.** The note now reads `New in 3.22.0: level up note · target note · quiz note`.
- **Tests:** 1091 checks (8 new in `tests/round3220.test.js`). Offline only.

## 3.21.0 - 2026-12-26

- **Daily target note.** `targetDoneNote(st, day)` returns true when the daily target is on, today's points reach it, notes are on and the day was not noted yet. `render()` sends `Daily target reached · 150 pts` once and stores `state.targetDoneDay`.
- **Edge gates.** `tools/agent-gate.mjs` adds 1 check: `targetDoneNote` (74 total).
- **What's new note.** The note now reads `New in 3.21.0: target note · quiz note · compact popup, trend line`.
- **Tests:** 1083 checks (8 new in `tests/round3210.test.js`). Offline only.

## 3.20.0 - 2026-12-26

- **New quiz note.** `quizNewNote(cards, st, day)` returns a note once a day when the daily set has cards and the day was not noted yet: `New quiz today: <first card title> (+N more)`. `render()` sends it and stores `state.quizSeenDay`.
- **Edge gates.** `tools/agent-gate.mjs` adds 1 check: `quizNewNote` (73 total).
- **What's new note.** The note now reads `New in 3.20.0: quiz note · compact popup, trend line · best streak, left today note`.
- **Tests:** 1075 checks (11 new in `tests/round3200.test.js`). Offline only. Research: `docs/research/round-3.20.0.md`.
