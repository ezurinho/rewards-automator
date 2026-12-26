# Round 3.10.0 — daily target, weekend off, pause until tomorrow, quiet presets

This round adds a daily target so the run stops when the day is done, a
weekend off toggle so searches wait for Monday, a pause until tomorrow button
that comes back by itself, and quiet hours presets.

## 1. Research

### Daily target

- Most people do not need every point. They want the daily set and enough
  searches for the streak, then the laptop goes back to normal.
- A target is one number: stop searching when today's points reach it. The
  Daily set, the open activities and the claims still run: they are a few
  clicks and the streak depends on them.
- The ring already shows today's points. With a target it shows progress to
  the target instead of the daily max (`120 of 150 pts`), and turns green when
  the target is hit. The plan (searches left, points left) follows the target
  too, so the panel never asks for more searches than the target needs.
- The target is opt-in and off by default (`0`). The cap is 1000 points, well
  above any normal day.

### Weekend off

- A script that searches every day of the year looks like a script. A real
  person takes the weekend off.
- Weekend off stops searches on Saturday and Sunday (local time) and waits for
  Monday 00:00. The Daily set and the claims still run, so the streak stays
  safe.
- It is off by default. People who want the weekend points keep the normal run
  until they turn it on.

### Pause until tomorrow

- Pause auto is easy to press and easy to forget. Then the next day starts
  with auto still off.
- Pause until tomorrow turns auto off for the rest of the Bing day and turns
  it back on by itself after the reset. The status line says when it comes
  back: `Paused until tomorrow · resumes at 07:00 (4h 12m).`
- It is the same pause as Pause auto, with an end time. The button in Advanced
  and the menu command do the same thing.

### Quiet hours presets

- Quiet hours shipped with one window (`00–07`). Most people want one of a few
  common windows: `00–07`, `22–06`, `23–07` or `21–08`.
- A small select under the quiet hours toggle picks the window. A custom
  window from an older version stays as its own option, so nothing is lost.

### UI and docs

- The Advanced panel adds the `Daily target (0 = off)` field (full grid row),
  the quiet window select, the `weekend off` toggle and the `pause until
  tomorrow` button. Simple hides all of them.
- The extension popup shows `weekend off` or `target reached` in the status
  pill and the rail follows the target (`today 120 of 150 pts · daily target`).
- The what's new note reads `New in 3.10.0: daily target, weekend off, pause until tomorrow, polish · quiet hours, year in points, polish · yearly report, related searches, polish`.

## 2. Design

### Daily target

- Defaults: `dailyTarget: 0`. `loadState` clamps it to 0–1000 (`clampInt`).
- Pure `dailyTargetHit(today, target)`: true when `target` is above 0, `today`
  is a number and `today >= target`.
- `searchesLeft(stats)` and `searchPointsLeft(stats)` return `0` while the
  weekend is off and it is the weekend, and cap the points left to
  `target - today` when a target is set.
- `livePlanFromStats(stats)` caps the desktop and mobile plan to the points
  still missing (`ceil(targetNeed / pointsPerSearch)`) and zeroes the plan
  when the target is hit or the weekend is off.
- `startNextSearch` checks `dailyTargetHit(stats.today, state.dailyTarget)`
  after the cooldown break: when hit, `state.nextAt = dailyDayResetAt(now)`,
  saves, renders and returns. `startRun` flashes
  `Daily target reached · resumes after reset`.
- `statusText` adds `Daily target reached · 150 pts · resumes after reset.`
  and `simpleStatusText` shows `Target reached`.
- `heroProgress(st)` returns the target ring when `state.dailyTarget > 0`:
  `{ kind: 'points', done, max: target, pct, left, leftSearches, num, of: 'of 150 pts', pctText, label: 'Daily target', target: true, hit }`.
  The meter gets `data-hit="true"`; CSS turns the ring and the bar green.
- The Advanced field `.field.daily` (`Daily target (0 = off)`, 0 to 1000, step
  10) writes `state.dailyTarget`. The hook payload adds
  `target: { on, points, hit }`. The popup rail follows the target and the
  pill shows `target reached` with `data-state="target"`.

### Weekend off

- Defaults: `weekendOff: false`. `loadState` reads `s.weekendOff === true`.
- Pure `weekendOffNow(now, st)`: `0` when `st.weekendOff` is off or the local
  day is not Saturday or Sunday, else the timestamp of the next Monday 00:00
  local.
- `startNextSearch` checks `weekendOffNow(now, state)` before the target: when
  on, `state.nextAt = weekendUntil`, saves, renders and returns. `startRun`
  flashes `Weekend off · resumes Monday`.
- `statusText` adds `Weekend off · resumes Mon 00:00 (1d 12h 00m).` and
  `simpleStatusText` shows `Weekend off`.
- The Advanced toggle `.autoday.weekendoff` flips `state.weekendOff`. The hook
  payload adds `weekend: { on, active, until }`. The popup pill shows
  `weekend off` with `data-state="weekend"` while `active`.

### Pause until tomorrow

- Defaults: `pausedUntil: 0`. `loadState` reads `Math.max(0, Number(s.pausedUntil) || 0)`.
- `pauseUntilTomorrow(now)` stops a running run, sets `state.autoPaused = true`
  and `state.pausedUntil = dailyDayResetAt(now)`, clears `paused` and
  `pausedAt`, saves and renders. It returns the timestamp.
- `pauseAuto` and `resumeAuto` clear `state.pausedUntil`.
- `autoRetryPaused(now)` turns auto back on by itself when `state.autoPaused`
  and `now >= state.pausedUntil`: it clears `autoPaused`, `pausedUntil`,
  `paused`, `pausedAt` and `autoCooldownUntil`, sets `autoDaily = true`, saves
  and renders. The auto timer then starts the run as usual.
- `statusText` adds `Paused until tomorrow · resumes at 07:00 (4h 12m).` and
  `simpleStatusText` shows `Paused until tomorrow`. The Advanced button
  `.autoday.pauseuntil` toggles it and the menu adds `Pause until tomorrow`.
  The hook payload adds `pausedUntil`.

### Quiet hours presets

- `QUIET_PRESETS = [[0, 7], [22, 6], [23, 7], [21, 8]]`.
- `quietWindowText(from, to)` returns `00–07`; `quietPresetAt(from, to)`
  returns the preset index or `-1` for a custom window.
- The Advanced select `.quietwin` writes `state.quietFrom` and
  `state.quietTo`; a custom window stays as its own option.
- `fmtWait(ms)` formats a wait that can pass a day (`1d 12h 00m`, else
  `4h 12m`); `formatDayTime(ts)` returns `Mon 00:00`.

### UI and docs

- The what's new note reads
  `New in 3.10.0: daily target, weekend off, pause until tomorrow, polish · quiet hours, year in points, polish · yearly report, related searches, polish`.
- `docs/SAFETY.md` has a **Daily target, weekend off and pause until tomorrow**
  section; `docs/AGENT.md` covers `dailyTargetHit`, `weekendOffNow`,
  `quietWindowText`, `quietPresetAt`, `QUIET_PRESETS`, `pauseUntilTomorrow`,
  `fmtWait` and `formatDayTime`.
- The Edge gate (`tools/agent-gate.mjs`) adds 4 checks: `dailyTarget`,
  `weekendOff`, `quietPresets` and `pauseUntil` (48 total). The popup gate
  (`tools/popup-gate.mjs`) adds 2 checks: `popupTarget` and `popupWeekend`
  (32 total). The render tool adds the daily target, weekend off and pause
  until tomorrow checks and a screenshot
  (`panel-target-weekend-advanced-1440x900.png`).
- Tests: 908 checks (18 new in `tests/round3100.test.js`). Offline only.
