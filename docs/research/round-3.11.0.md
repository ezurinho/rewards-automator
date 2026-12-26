# Round 3.11.0 — snooze, weekly target, settings backup, gap presets

Date: 2026-12-26. Account still suspended: everything is offline (tests, real Edge 159 headless gates, Chrome and Firefox renders, browser check).

## What the round adds

Four small features that make the panel easier to live with, plus one Simple polish:

1. **Snooze.** Pause auto for one hour and let it come back by itself.
2. **Weekly target.** Stop searching when this week's points reach a number.
3. **Settings backup.** Copy the settings and the goal as text and paste them on another browser or PC.
4. **Gap presets.** Set Min (ms) and Max (ms) in one click.
5. **Simple countdown.** `Next search in 1m 30s` while a run waits between searches.

## Snooze

- The 3.10.0 pause until tomorrow already stores `state.pausedUntil` and `autoRetryPaused` already turns auto back on when `now >= pausedUntil`. A snooze is the same pause with a shorter end, so the shared helper is `pauseUntil(until, kind, now)` and `state.pausedKind` remembers `'snooze'` or `'tomorrow'`.
- `SNOOZE_MS = 3600000`. `snoozeAuto(now)` calls `pauseUntil(now + SNOOZE_MS, 'snooze', now)`; `pauseUntilTomorrow(now)` calls `pauseUntil(dailyDayResetAt(now), 'tomorrow', now)`.
- The status line says `Paused for 1 hour · resumes at 15:32 (59m 30s).`; Simple says `Paused for 1 hour`. The Advanced button `.autoday.snooze` toggles it (a second click resumes) and the menu adds `Pause for 1 hour`.
- The hook payload adds `pausedKind`; the popup pill shows `paused 1h` with `data-state="snooze"` (amber, like paused). The popup now treats `autoPaused` as paused too, so a paused-until-tomorrow panel shows `paused` instead of `idle`.

## Weekly target

- The week starts on Monday 00:00 local (the same reset the weekend off uses). `weekResetAt(now)` returns the next Monday 00:00: a Monday waits 7 days, Sunday night waits 1 day, Saturday waits 2 days.
- `weeklyTargetHit(weekPoints, target)` is true when `target > 0` and `weekPoints >= target`. The week points come from `weekPts(readPtsHistory(), todayKey())`, the same sum the weekly report card shows.
- `startNextSearch` checks the weekly target right after the daily target: when it is hit, `state.nextAt = weekResetAt(now)`, saves, renders and returns. `startRun` flashes `Weekly target reached · resumes Monday`; `resumeAuto` runs the daily tasks if any are left.
- `statusText` says `Weekly target reached · 900 pts · resumes Mon 00:00 (2d 5h 00m).`; Simple says `Weekly target reached`. The Advanced field `.field.weekly` (`Weekly target (0 = off)`, 0 to 5000, step 50) spans the grid row. The hook payload adds `weekTarget: { on, points, hit, weekPoints }`; the popup pill shows `weekly target` with `data-state="week"` (brass) while hit.

## Settings backup

- `SETTINGS_KEYS` lists the settings that travel. Progress, history, claims, the journal and the logs never go in the backup.
- `settingsExport(st, goal, extra)` writes `{ app: 'rewards-automator', v: 1, version, state, goal, theme?, ui?, rgb? }` as JSON text.
- `settingsImport(text)` checks the app and the version, drops unknown keys, clamps every number, keeps `maxMs >= minMs` and drops a goal without points. A bad text returns `{ ok: false, error: 'Not rewards-automator settings' }`.
- The Advanced buttons `.autoday.copysettings` and `.autoday.pastesettings` use `copyText` and `navigator.clipboard.readText`; the status flashes `Settings copied`, `Settings restored`, `Copy failed` or `Clipboard blocked`.

## Gap presets

- `GAP_PRESETS = [[45000, 90000], [60000, 120000], [90000, 180000]]` with `gapPresetText` (`45–90 s`) and `gapPresetAt` (index or -1).
- The Advanced select `.gappreset` sits in the grid under the weekly target and sets `state.minMs` and `state.maxMs` in one click. Any other gap shows `custom`. The 45 second floor stays.

## Simple countdown

- While a run waits between searches, `simpleStatusText` returns `Next search in 1m 30s` (from `state.nextAt` and `fmtClock`) instead of `Searching…`. Quiet hours, weekend off, the targets and the pause lines still come first.

## UI and docs

- Advanced: the weekly target field and the gap preset select span the grid row; `pause 1 hour`, `copy settings` and `paste settings` sit with the other Advanced toggles and hide in Simple.
- Popup: `paused 1h` and `weekly target` pills, the what's new list 3.11.0/3.10.0/3.9.0.
- Docs: README table row and `## What 3.11.0 changes`, CHANGELOG `## 3.11.0 - 2026-12-26`, `docs/SAFETY.md` **Snooze, weekly target and settings backup**, `docs/AGENT.md` **Snooze, weekly target, settings backup and gap presets (3.11.0)**.
- Gates: `tools/agent-gate.mjs` adds `snooze`, `weeklyTarget`, `settingsBackup` and `gapPresets` (52 checks); `tools/popup-gate.mjs` adds `popupSnooze` and `popupWeekTarget` (34 checks); `tools/render.mjs` adds the `snoozeWeekly` case with two screenshots.
