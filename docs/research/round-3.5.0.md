# Round 3.5.0 — weekly report, update card, polish

This round adds a weekly report card with a goal tracker to the panel and the
popup, and an update card with a short what's new list to the Edge extension
popup. It also tightens the Simple layout so the new card fits a 1440x900
screen.

## 1. Research

### Weekly recap cards

- Habit and fitness apps (Strava, Apple Fitness, Duolingo) show a weekly recap
  as a small set of numbers: this week vs last week with a delta chip, the best
  day and the streak. The delta is the part people read first: a green chip for
  up, a warm chip for down, and a neutral chip for the same or the first week.
- A weekly card works best when it answers three questions in one look: how
  much did I earn this week, how does it compare to last week, and what is the
  best day. The streak is the fourth number and it is already known to the
  panel.
- Rolling 7-day windows (today and the 6 days before) are simpler to explain
  than calendar weeks and match the existing `historyWeeks` helper, which
  already returns `This week` and `Last week` as two 7-day windows ending
  today.

### Goal trackers

- A goal tracker needs four things: the reward name, the percent, a bar and
  the time left. The time left is the part that makes people act: `~48 days at
  120/day` says more than `62%`.
- The percent alone hides the pace. Showing the missing points and the days at
  the real average (`5,654 pts to go · ~48 days at 120/day`) reuses the same
  `goalMath` and `goalForecast` helpers as the goal box, so the numbers never
  disagree.
- The goal picker already exists in the panel. The weekly card links to it with
  a small **change goal** / **set goal** button instead of repeating the form.

### Extension update UX

- Extension popups that check for updates show three things: the installed
  version, the latest version and when the last check ran. A manual **Check
  now** button covers the case where the user does not want to wait for the 6
  hour alarm.
- The update itself stays behind a button (**Update now →**) that opens the
  update page. The update page checks the sha256 before writing any file, so
  nothing installs silently.
- A short what's new list (the last 3 rounds, one line each) tells the user
  what changed without opening the changelog. On first install the list is
  still shown as a plain "what this does" note; it does not announce a release
  as if the user had the old version.
- No notifications for release news: the popup card and the existing badge are
  enough.

## 2. Design

### Weekly report card (panel)

- New pure `weekRecap(history, today, streak, goal)`:
  - `thisWeek` and `lastWeek` from `historyWeeks(history, today, 2)`;
  - `delta`, `deltaKind` (`up`, `down`, `same`, `first`) and `deltaText`
    (`+200 pts vs last week`, `-60 pts vs last week`, `same as last week`,
    `first week`);
  - `best` from `historySummary(history, today, 7)`;
  - `streakDays` and `atRisk` from `streakInfo`;
  - `goal`: `{ title, have, need, missing, percent, days, pace, reached,
    reachedWithCoupon, coupon, date, dateKey, pctText, line }` from `goalMath`
    and `goalForecast`;
  - `range` (`Dec 19 – Dec 25`) and `text` (the full summary for the tooltip).
- The card (`.weekrecap`) shows the range, the delta chip, four boxes (this
  week, last week, best day, streak), the goal tracker with the **change goal**
  / **set goal** button, the tasks done this week and the **export CSV**
  button. It shows in Simple and Advanced.
- Simple hides the old week line and week card (`.weekline`, `.weekcard`) so
  the numbers are not repeated. The Simple card is compact (118 px) and the
  Simple cards use slightly tighter padding, so the card still fits 1440x900
  with the what's new note.
- `openGoalPicker()` opens the goal form from the weekly card and adds the
  `goal-open` class to the card, so the form shows in Simple too.

### Popup: weekly report and update card

- The popup adds the same weekly report (`.week`): range, delta chip, this
  week, last week, best day, streak and the goal tracker. The **set goal**
  button sends the `goal` command to the tab and closes the popup.
- The popup adds an **Update** card (`.update`): the installed version, the
  latest version, the auto-check every 6 hours, when it was last checked
  (`checked 5 min ago`), **Check now**, **Update now →** when a new version is
  out and a short what's new list with the last 3 rounds.
- The hook payload (`window.__RA_EXT_HOOK__.status()`) adds `week` and
  `whatsNew`; the hook adds the `goal` command.

### UI and docs

- The what's new note reads
  `New in 3.5.0: weekly report, update card, polish · points forecast, streak risk, 1-click setup · warm-up, health score, popup check`.
- `docs/SAFETY.md` has a **Weekly report and goal** section; `docs/AGENT.md`
  covers `weekRecap`, the hook fields and the popup update card.
- The Edge gate (`tools/agent-gate.mjs`) adds 2 checks: `weekRecap` and
  `weekCard` (28 total). The popup gate (`tools/popup-gate.mjs`) adds 7 checks:
  `popupWeek`, `popupWeekGoal`, `popupUpdateIdle`, `popupUpdate`,
  `popupUpdateCheck`, `popupUpdateReady` and `popupUpdateNow` (24 total). The
  render tool adds 1 case: `weekRecap`.
