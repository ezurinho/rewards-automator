# Round 3.7.0 — monthly report, copy report, goal in dollars, polish

This round adds a monthly view to the report card, a copy button that puts the
report on the clipboard as plain text, the missing points in dollars on the
goal line, and a few more human touches to the searches. The popup puts the
main buttons right under the status line.

## 1. Research

### Monthly report

- A week says what happened lately; a month says whether the account is moving
  forward. People check a monthly total when they plan a reward, so the report
  card now flips between the week and the month with one small button.
- The month is the calendar month: from day 1 to today, compared with the whole
  previous month. That is the same window the Rewards dashboard uses for "this
  month", so the two numbers agree.
- The week log (`ra_week_v1`) only kept 14 days, which is enough for a week but
  not for a month. Keeping 62 days (two months plus a day) lets the month add
  up the tasks done and the time saved without a new store.
- The view choice is a preference, not data: the panel saves it in
  `ra_recap_view_v1` (GM storage) and the popup in `ra_week_view_v1`
  (`chrome.storage.local`), so the card opens on the view the user picked last.

### Copy report

- A report is useful outside the panel: in a note, a chat with a friend, or a
  spreadsheet. A plain text block is the simplest thing that works everywhere:
  the title and range, one summary line with the points, the tasks, the time
  saved and the dollars, the goal line, and one line per recorded day.
- The clipboard API needs a secure context and a user gesture; a hidden
  textarea with `document.execCommand('copy')` is the fallback when the
  clipboard API is missing or blocked. The button flashes `copied` or `failed`
  for 1.8 s and a visually hidden live region says `Report copied` for screen
  readers.

### Goal in dollars

- "5,654 pts to go" is a number; "≈ $4.71 to go" is a value. The live catalog
  already gives the rate (`catalogDollarRate`), so the goal line can show the
  missing points in dollars the same way the points value row does.
- The goal tracker was built inside `weekRecap`; the monthly report needs the
  same tracker. Moving it into one pure `goalTracker(goal, day)` keeps both
  reports identical and makes the dollars easy to test.

### Human searches

- The 3.6.0 round made the query typing, the read pause, the scroll and the
  result click look more like a person. A few details still looked scripted:
  the scroll always went down in the same 2 or 3 steps, the click landed with
  no mouse movement, the read pause was the same on a page with 1 result and a
  page with 8, and the typing never made a mistake.
- A person scrolls back up a bit now and then, moves the mouse before a click,
  reads a page with more results a little longer, and fixes a typo while
  typing. All four are small, cheap and stay inside the same slow search gap
  (45 to 150 seconds) and the same daily cap (30 searches).

### Popup polish

- The popup put the Start, Stop and Daily tasks buttons under the meta line and
  the cards, so on a small window the main buttons could sit below the fold.
  Moving the actions right under the status line keeps them in reach; the
  cards (risk, health, forecast, report, money, update) follow.

## 2. Design

### Monthly report

- New pure `monthRecap(history, today, streak, goal)`:
  - `range`: `Dec 1 – Dec 25`;
  - `thisMonth`, `lastMonth`, `days`, `prevDays`;
  - `delta`, `deltaKind` (`up`, `down`, `same`, `first`), `deltaText`
    (`+200 pts vs last month`, `-60 pts vs last month`, `same as last month`,
    `first month`), `deltaPct`;
  - `best`: `{ key, label, earned }` for the best day this month;
  - `streakDays`, `atRisk`;
  - `monthDays`: one row per day of the month so far
    (`{ key, label, earned, recorded, today }`);
  - `goal`: `goalTracker(goal, day)`;
  - `text`: `this month +1,860 pts · first month · best day 180 pts on 12/16 · streak 111 days`.
- `writeWeekLog` keeps 62 days instead of 14. New pure
  `monthReport(wk, history, today, todayRep)` adds the tasks done, the time
  saved and the active days this month from the week log.
- The panel card adds a `.wr-view` button (`month` / `week`) in the head and
  the popup adds `#weekView` (`month ›` / `‹ week`) in a new `.week-foot` row.
  `toggleRecapView` / the popup click handler flip the view, save it and
  repaint. The labels change with the view (`this week` / `this month`,
  `last week` / `last month`), and so do the values and the delta chip.

### Copy report

- New pure `recapText(rec, wk, money, view)` builds the text:
  - `Weekly report · Dec 19 – Dec 25` or `Monthly report · Dec 1 – Dec 25`;
  - `+900 pts · 5 tasks done · ~2 min saved · ≈ $0.70`;
  - `goal: 1 month Game Pass Ultimate · 62% · 5,654 pts to go ≈ $4.71 · ~48 days at 120/day`;
  - a blank line and one line per recorded day: `12/25 · +120 pts · 5 tasks`.
- The panel adds `.wr-copy` (`copy week` / `copy month`) and a hidden live
  region `.wr-say`; the popup adds `#weekCopy` and `#weekSay`. Both use
  `copyText` (clipboard API, then the textarea fallback) and flash `copied` or
  `failed` for 1.8 s.

### Goal in dollars

- New pure `goalTracker(goal, day)` returns the tracker for both reports and
  adds `moneyText` (`≈ $4.71`) when `goal.rate` is set and the goal is not
  reached. The line reads `5,654 pts to go ≈ $4.71 · ~48 days at 120/day`.
- The hook payload adds `goal.moneyText`; the popup goal card shows it in the
  line (`5,654 pts to go ≈ $4.71 · 15,000 pts · at this pace: ...`).

### Human searches

- Pure helpers: `scrollPlan(rnd)` (the 2 or 3 steps plus, 30% of the time, a
  small scroll back up), `mousePath(rect, rnd)` (3 or 4 points that end at the
  link center), `resultCount(html)` (organic results on the page),
  `readDelay(html, rnd)` (900 ms + 90 ms per result, up to 8, + up to 400 ms),
  `typingPlan(query, rnd)` (25% of the time one wrong letter typed and fixed)
  and `typoOf(chunk)`.
- `frameScroll` uses `scrollPlan`; `frameOpenResult` dispatches `mousemove`
  and `mouseover` along `mousePath` before the click; `humanType` uses
  `typingPlan`; `humanAfterSearch` uses `readDelay`.

### UI and docs

- The what's new note reads
  `New in 3.7.0: monthly report, copy report, goal in dollars, polish · dollar value, human searches, polish · weekly report, update card, polish`.
- The popup actions sit right under the status line, above the cards.
- `docs/SAFETY.md` has a **Monthly report, copy report and goal in dollars**
  section; `docs/AGENT.md` covers `monthRecap`, `goalTracker`, `recapText`,
  `monthReport` and the new human search helpers.
- The Edge gate (`tools/agent-gate.mjs`) adds 5 checks: `monthRecap`,
  `monthCard`, `copyRecap`, `humanMouse` and `goalMoney` (36 total). The popup
  gate (`tools/popup-gate.mjs`) adds 2 checks: `popupMonth` and `popupCopy`
  (27 total). The render tool adds the month view checks and a screenshot
  (`panel-weekrecap-month-1440x900.png`) to the `weekRecap` case.
- Tests: 854 checks (18 new in `tests/round370.test.js`). Offline only.
