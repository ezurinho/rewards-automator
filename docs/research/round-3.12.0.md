# Round 3.12.0 — my search words, weekly target progress, reset settings, snooze presets

Date: 2026-12-26. Account still suspended: everything is offline (tests, real Edge 159 headless gates, Chrome and Firefox renders, browser check).

## What the round adds

Four small features that make the panel easier to live with, plus one default fix:

1. **My search words.** The user's own search words, mixed into the searches now and then.
2. **Weekly target progress.** The weekly report card shows how close the week is to the target.
3. **Reset settings.** Put every setting back to the default in two clicks; the goal and the progress stay.
4. **Snooze presets.** Pick 15 minutes, 1 hour or 4 hours instead of a fixed hour.
5. **Gap preset default.** The default gap `45–150 s` is a preset now, so the select does not say `custom` on a fresh install.

## My search words

- The built-in pool is `CORPUS` / `CORPUS_ES` with `corpusPick`. A custom word is just another query: it goes through the same `pickQueryNow`, the same slow gap, the same daily cap and the same recent-query check (`querySeen`).
- `parseCustomQueries(text)` splits on commas, semicolons and new lines, trims, drops repeats (case-insensitive) and keeps up to 20 words of 60 characters. The raw text lives in `state.customQueries` (up to 300 characters) so the field keeps what the user typed.
- `corpusPick` takes a fresh custom word 35% of the time (`CUSTOM_QUERY_CHANCE = 0.35`) before the built-in pool. A word already seen falls back to the pool.
- The Advanced field `.field.custom` (`My search words`, placeholder `e.g. recipes, football, python`) spans the grid row. `state.customQueries` is in `SETTINGS_KEYS`, so the backup carries it.

## Weekly target progress

- `weeklyTargetInfo(weekPoints, target)` is pure: `{ on, hit, left, pct, pctText, line }`. `pct` is capped at 100 for the bar; `pctText` is the real percent so 1,000 of 900 reads `111%`. The line reads `840 of 900 pts · 60 to go` or `900 of 900 pts · hit`.
- The weekly report card adds `.wr-target` between the money row and the goal block: title, percent, bar and line. It shows in Simple and Advanced, hides in the month and year views and hides when the target is 0. The paint signature includes `state.weeklyTarget`, so a change repaints at once.
- The popup week card adds the same line (`#weekTarget`): percent, bar and `840 of 900 pts · 60 to go`. The payload already carries `weekTarget`.

## Reset settings

- `resetSettings()` copies the `DEFAULTS` value of every key in `SETTINGS_KEYS` into `state`, saves, renders and flashes `Settings reset`. The goal, the progress, the history, the theme, the UI mode and the RGB choice stay.
- The Advanced button `.autoday.resetsettings` is two-step: the first click arms it for 3 seconds (`press again to reset`, `.armed`, amber dot) and the second click resets. A timer disarms it after 3 seconds.

## Snooze presets

- `SNOOZE_PRESETS = [[15, '15 min'], [60, '1 hour'], [240, '4 hours']]`. `snoozeMs(min)` clamps to 5–720 minutes (default 60); `snoozeLabel(min)` reads `15 min`, `1 hour`, `2 hours`, `45 min`; `snoozePresetAt(min)` returns the index or -1.
- `snoozeAuto(now)` uses `snoozeMs(state.snoozeMin)`. The status line says `Paused for 15 min · resumes at 12:15 (15m 00s).`; Simple says `Paused for 15 min`. The Advanced select `.snoozewin` sits under the snooze button and hides in Simple; a custom value from an imported backup gets its own option.
- The hook payload adds `snoozeMin`; the popup pill shows `paused 15m`, `paused 1h` or `paused 4h`. `state.snoozeMin` is in `SETTINGS_KEYS`.

## Gap preset default

- `GAP_PRESETS` adds `[45000, 150000]` (`45–150 s`). The default state (45,000 to 150,000 ms) now shows preset index 3 instead of `custom`. The 45 second floor stays.

## Tests and gates

- `tests/round3120.test.js` covers the version and what's new, `parseCustomQueries`, `corpusPick` with custom words, `weeklyTargetInfo`, `resetSettings`, `snoozeMs` / `snoozeLabel` / `snoozePresetAt`, `snoozeAuto` with 15 minutes, the settings backup round trip with the new keys, the panel nodes, the hook payload, the extension version, the popup week target line and snooze pill, the docs, the gates, the render tool and the package.
- `tools/agent-gate.mjs` adds `customQueries`, `weeklyTargetInfo`, `resetSettings` and `snoozePresets` (56 checks). `tools/popup-gate.mjs` adds `popupSnooze15` and `popupWeekTargetLine` (36 checks). `tools/render.mjs` adds the `customSnooze` case with two screenshots.
