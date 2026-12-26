# Round 3.9.0 — quiet hours, year in points, goal glow, distraction pause

This round adds quiet hours so searches stop at night, a year in points
heatmap in Advanced, a soft glow and one note when the goal is reached, and a
small distraction pause now and then between searches.

## 1. Research

### Quiet hours

- People sleep. A script that searches at 3 a.m. looks like a script: a real
  person closes the laptop. Quiet hours keep searches inside the hours the
  person is awake.
- The window is opt-in and off by default. Night owls and people in other
  time zones keep the normal run until they turn it on.
- Quiet hours only hold searches. The Daily set, the open activities and the
  claims still run: they are a few clicks a day and the streak depends on them.
- The window wraps midnight (`00` to `07` by default, or `22` to `06`). The
  next search waits for the window to end, and the status line says when the
  run comes back: `Quiet hours · resumes at 07:00 (4 h 12 min).`

### Year in points

- The streak calendar shows one month. The other question is the shape of the
  year: which weeks paid, which days were empty, how the year adds up.
- A heatmap is the smallest way to show 365 days: 53 columns of 7 cells, one
  cell per day, color by the points earned that day. It is the same idea as a
  contribution graph, with the Rewards brass color.
- The cells are 5 px with a 1 px gap: 53 x 5 + 52 = 317 px, so the whole year
  fits the card at 390 px and at 1440 px without scrolling.
- The map lives in Advanced only. Simple stays simple: the streak line and the
  report card already answer "how am I doing" in one line.

### Goal glow

- When the goal is reached the goal box turns green, but nothing celebrates
  it. A soft ring and a small pop on the ready pill make the moment land.
- The note shows once per goal, not on every paint: the state remembers the
  goal id (`state.goalCelebrated`). When the goal changes or the points drop
  below it again (after a redeem), the next reach celebrates again.
- The note follows the notification setting (`state.notify`), off by default.
  The glow is always there.

### Distraction pause

- A person does not search on a perfect clock. Now and then they get up for
  water, read a message, answer the door. `distractionPause(rnd)` adds 60 to
  180 seconds to the wait after a search, 8% of the time.
- It is small on purpose: most waits stay inside the Min/Max range, and the
  long pause never fires on every search.

### UI and docs

- The Advanced panel adds a `quiet hours 00–07` toggle next to the other
  Advanced toggles, and the **Year in points** box above the streak calendar.
- The extension popup shows `quiet hours` in the status pill while the window
  is active, so the popup never says `running` when nothing is searching.
- The what's new note reads `New in 3.9.0: quiet hours, year in points, polish · yearly report, related searches, polish · monthly report, copy report, goal in dollars, polish`.

## 2. Design

### Quiet hours

- Defaults: `quietHours: false`, `quietFrom: 0`, `quietTo: 7`. `loadState`
  clamps the hours to 0–23 and 0–24.
- Pure helpers:
  - `inQuietHours(now, from, to)`: true when the local time is inside the
    window; handles a window that wraps midnight and an empty window
    (`from === to`).
  - `quietEndAt(now, from, to)`: the timestamp of the next window end.
  - `quietNow(now, st)`: `0` when quiet hours are off or the time is outside
    the window, else the quiet-end timestamp.
- `startNextSearch` checks `quietNow(now, state)` after the cooldown break:
  when quiet, `state.nextAt = quietUntil`, saves, renders and returns. The
  daily set and the claims still run.
- `statusText` adds `Quiet hours · resumes at 07:00 (4 h 12 min).` and
  `simpleStatusText` shows `Quiet hours` while running and quiet.
- The Advanced toggle `.autoday.quiethours` flips `state.quietHours`; the label
  follows the window (`quiet hours 00–07`).
- The hook payload adds `quiet: { on, from, to, active, until }`. The popup
  pill shows `quiet hours` with `data-state="quiet"` while `active`.

### Year in points

- Pure `yearHeatmap(history, today)` returns `null` when no day in the range
  earned points. Otherwise `{ weeks, cells, months, total, days, best, max, start, end }`:
  - 53 weeks, Sunday first, ending today; `cells` has one row per day
    `{ key, earned, recorded, today, month, day, level, title }`;
  - `level` is `0` for a day without points, else `1` to `4` by
    `ceil(earned / max * 4)`;
  - `months` has `{ label, col }` for each month label (`Jan` ... `Dec`);
  - `best` is `{ key, label, earned }` for the best day; `total` and `days`
    sum the days with points.
- The Advanced panel adds `.yearmap` (hidden in Simple): `.ym-top` with the
  title `Last 53 weeks` and the sum (`12,345 pts · 120 days · best 500`),
  `.ym-months`, `.ym-grid` (7 rows, column flow, 5 px cells, 1 px gap) and
  `.ym-legend` (`less` to `more`). `paintYearMap` fills it on every render.
- Colors use `color-mix` with the theme tokens only, so both themes work.

### Goal glow

- Pure `goalCelebrate(st, goal, reached)` returns true once per goal: it
  stores `state.goalCelebrated = goal.id || goal.title` and resets it when the
  goal is not reached. `paintGoal` calls it, sends the note
  `Goal reached` / `<goal> — you can redeem it now.` and saves.
- CSS: `.goal.reached` adds a soft ring and glow; `@keyframes goalPop` pops
  `.goal-ready` once; the reduced-motion rule turns both off.

### Distraction pause

- Constants: `DISTRACTION_CHANCE = 0.08`, `DISTRACTION_MIN_MS = 60000`,
  `DISTRACTION_MAX_MS = 180000`.
- Pure `distractionPause(rnd)` returns `0` most of the time, else 60 to 180
  seconds. `planAfterCredit` adds it to `state.nextAt` after the normal wait
  (and after a cooldown break).

### UI and docs

- The what's new note reads
  `New in 3.9.0: quiet hours, year in points, polish · yearly report, related searches, polish · monthly report, copy report, goal in dollars, polish`.
- `docs/SAFETY.md` has a **Quiet hours, year in points and goal glow**
  section; `docs/AGENT.md` covers `inQuietHours`, `quietEndAt`, `quietNow`,
  `yearHeatmap`, `goalCelebrate` and `distractionPause`.
- The Edge gate (`tools/agent-gate.mjs`) adds 4 checks: `quietHours`,
  `yearMap`, `goalGlow` and `distraction` (44 total). The popup gate
  (`tools/popup-gate.mjs`) adds 1 check: `popupQuiet` (30 total). The render
  tool adds the year map checks and a screenshot
  (`panel-yearmap-advanced-1440x900.png`).
- Tests: 890 checks (18 new in `tests/round390.test.js`). Offline only.
