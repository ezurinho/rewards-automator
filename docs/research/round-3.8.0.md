# Round 3.8.0 — yearly report, related searches, thinking pause, polish

This round adds a yearly view to the report card, a daily average to every
report, related searches from the results page as the next query now and then,
and a short thinking pause before a search goes out.

## 1. Research

### Yearly report

- The report card already flips between the week and the month. A year view
  answers the other question people ask: is this year better than last year,
  and which month paid the most? People check the year total when they plan a
  big reward (a console, a year of Game Pass).
- The year is the calendar year: January 1 to today, compared with the whole
  previous year. That is the same window the Rewards dashboard uses for the
  year number, so the two agree.
- The week log (`ra_week_v1`) kept 62 days for the monthly report. The yearly
  report needs the tasks done and the time saved for the whole year, so the log
  now keeps 366 days. One row per day is small (actions, saved seconds and the
  item counts), so a full year is still a few KB in GM storage.
- The view choice is a preference, not data: the panel saves it in
  `ra_recap_view_v1` and the popup in `ra_week_view_v1` as `week`, `month` or
  `year`, so the card opens on the view the user picked last.

### Report pace

- The report shows the points of the window but not the pace. A daily average
  (`avg 120/day`) tells whether the week or the month is on track. It is the
  points of the window divided by the recorded days in it.
- The card itself stays the same height: the average goes in the card title
  (tooltip) and in the copy text, so Simple still fits a 1440x900 screen.

### Related searches

- A person does not only type queries: Bing shows a "Related searches" block at
  the bottom of the results page and people click one now and then. The script
  already reads the results page for the first organic link; it can read the
  related searches from the same page for free.
- The related links carry `FORM=QSRE` (or sit in a `b_rs` box). `relatedQueries`
  reads them, `noteRelated` keeps a small queue (`state.relatedQueue`, last 6)
  and `takeRelated` pops a fresh one. `pickQueryNow` tries a related search 35%
  of the time when the queue has one, then the Bing suggestion queue, then the
  built-in corpus. Seen queries are skipped, so nothing repeats.
- Both runners feed the queue: the HTTP runner from the results HTML
  (`humanAfterSearch`) and the hidden frame runner from the frame document
  (`tickFrame`).

### Thinking pause

- A person pauses a moment before pressing Enter. `thinkingPause(rnd)` returns
  200 to 600 ms; `humanType` waits it after the last typed chunk before the
  search goes out. The typing guard goes from 2.6 s to 3.2 s so the pause never
  cuts the typing short.

### UI and docs

- The flip button in the panel and the popup cycles week, month and year:
  `month ›`, `year ›`, `‹ week`. The title, the labels, the best stat, the copy
  button and the saved view follow.
- The year view shows `this year`, `last year`, `best month` and `streak`; the
  copy button reads `copy year`; the copy text has one line per month
  (`Dec · +1,860 pts · 12 tasks`).

## 2. Design

### Yearly report

- New pure `yearRecap(history, today, streak, goal)`:
  - `range`: `2026`;
  - `thisYear`, `lastYear`, `days`, `prevDays`;
  - `delta`, `deltaKind` (`up`, `down`, `same`, `first`), `deltaText`
    (`+200 pts vs last year`, `-60 pts vs last year`, `same as last year`,
    `first year`), `deltaPct`;
  - `avg`: points divided by the recorded days this year;
  - `best`: `{ key, label, earned }` for the best day this year;
  - `bestMonth`: `{ key, label, earned }` for the best month this year;
  - `streakDays`, `atRisk`;
  - `yearMonths`: 12 rows `{ key, label, earned, recorded, current }`;
  - `goal`: `goalTracker(goal, day)`;
  - `text`: `this year +1,860 pts · avg 124/day · first year · best month Dec 1,860 pts · streak 111 days`.
- `weekRecap` and `monthRecap` add `avg` and put it in `text` after the points.
- `writeWeekLog` keeps 366 days. New pure `yearReport(wk, history, today, todayRep)`
  adds the tasks done, the time saved and the active days this year.
- The panel card adds the third view in `toggleRecapView` (week, month, year)
  and `paintWeekRecap` paints the title, labels, best stat, copy button and
  tasks for the view. The popup does the same with `#weekView`.

### Copy report

- `recapText(rec, wk, money, view)` adds the year: the title
  `Yearly report · 2026`, `+N pts · avg N/day · N tasks done · ~X min saved · ≈ $Y`,
  the goal line and one line per month with data (`Dec · +1,860 pts · 12 tasks`).
  The year money uses the live rate on `thisYear` (`worthText`).

### Related searches and thinking pause

- Pure helpers: `relatedQueries(html)` (anchors with `FORM=QSRE` or inside a
  `b_rs` block, `q` decoded and cleaned, up to 6), `noteRelated(html)` (fills
  `state.relatedQueue`, skips seen), `takeRelated()` (pops a fresh one),
  `thinkingPause(rnd)` (200 to 600 ms).
- `pickQueryNow` tries `takeRelated()` 35% of the time (`RELATED_PICK_CHANCE`),
  then `takeSuggestion()`, then `corpusPick()`.
- `humanAfterSearch` calls `noteRelated(body)`; `tickFrame` calls
  `noteRelated(doc.documentElement.innerHTML)` when the results are ready.
- `humanType` waits `thinkingPause()` after the last chunk; the guard is 3.2 s.

### UI and docs

- The what's new note reads
  `New in 3.8.0: yearly report, related searches, polish · monthly report, copy report, goal in dollars, polish · dollar value, human searches, polish`.
- `docs/SAFETY.md` has a **Yearly report, related searches and thinking pause**
  section; `docs/AGENT.md` covers `yearRecap`, `yearReport`, `recapText` with
  the year, `relatedQueries`, `noteRelated`, `takeRelated` and `thinkingPause`.
- The Edge gate (`tools/agent-gate.mjs`) adds 4 checks: `yearRecap`,
  `yearCard`, `copyYear` and `relatedSearch` (40 total). The popup gate
  (`tools/popup-gate.mjs`) adds 2 checks: `popupYear` and `popupCopyYear`
  (29 total). The render tool adds the year view checks and a screenshot
  (`panel-weekrecap-year-1440x900.png`) to the `weekRecap` case.
- Tests: 872 checks (18 new in `tests/round380.test.js`). Offline only.
