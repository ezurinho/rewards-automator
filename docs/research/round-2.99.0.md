# Round 2.99.0 research: the weekly report card

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 2.99.0 change: a weekly report card in Simple with the points of the week,
the tasks done and the time saved.

## 1. What the card shows

The weekly report card is the same idea as the report card of the day (2.97.0),
for the last 7 days:

- **Points of the week**: `weekPts(history, today)` from the points history
  (`ra_pts_v1`), the same number the Simple week line shows (`this week +840
  pts`), so the two always match.
- **Tasks done**: the sum of the tasks the script did on the last 7 local days.
- **Time saved**: the sum of the time saved on the last 7 local days, with the
  same `SAVED_SEC` table as the day card (search 20 s, Daily set card 45 s,
  Explore or Keep earning card 30 s, claim 15 s, ...). It is a rough estimate
  and keeps the `~` sign.
- **Date range**: `Dec 18 – Dec 24` in the card tooltip.
- **Days**: how many of the 7 days had at least one task (kept in the report
  object for tests and the tooltip).

## 2. How the week adds up

The action log (`ra_actlog_v1`) only keeps today, and the points history
(`ra_pts_v1`) has points per day but no tasks or time. So the script now keeps
one small summary per day:

```text
ra_week_v1
  days:
    2026-12-23: { actions: 5, savedSec: 150, items: [{ key: "dailySet", count: 3, pts: 30 }, ...] }
    2026-12-24: { actions: 53, savedSec: 1235, items: [{ key: "searches", count: 40, pts: 200 }, ...] }
```

- `noteWeekDay(rep, today)` stores today's report (actions, savedSec and the
  items with key, count and pts) after the day report is built. It skips the
  write when the entry did not change, so the 5 s refresh does not write every
  time.
- `writeWeekLog(wk, today)` keeps the last 14 days and drops older days.
- `readWeekLog()` returns `{ days: {} }` for missing or bad data.
- `weekReport(wk, history, today, todayRep)` sums the last 7 local days
  (`today - 6` to `today`). Today uses the live report when it is ready, so the
  card is right even before the day is stored. The tasks are grouped by kind
  and sorted by count (biggest first, ties keep the fixed task order).

The week starts 6 days back from today (a rolling 7-day window), the same
window `weekPts` and the Simple week line use.

## 3. The card

The weekly card reuses the report card look: the same three stat boxes
(`.rc-stat`), the same green points and brass time saved, with a brass tint
instead of green:

```text
+840 pts        5              ~2 min
THIS WEEK       TASKS DONE     TIME SAVED
```

- It sits right after the report card of the day in Simple; Advanced hides it
  with the same rule as the day card (`.card[data-ui="advanced"]
  .reportcard{display:none}`).
- It has no header and no chips: the Simple card must still fit a 1440x900
  screen without scrolling (the render check `cardScroll`), and the day card
  already shows the chips for today. To make room, the Simple spacing is
  trimmed a few pixels (hero, button, status, pills, value line, last line,
  goal, today plan, footer).
- The points box hides when there are no points of the week; the tasks and
  time saved boxes hide when no task was recorded this week (a fresh install
  with points history only shows the points box).
- The card hides when signed out or when there is nothing to show.
- The tooltip reads `5 tasks done · +840 pts this week · ~2 min saved · Dec 18
  – Dec 24`.

Examples (2026-12-24):

| Case | Points of the week | Tasks done | Time saved |
|---|---|---|---|
| Main render | `+840 pts` (7 days × 120) | `5` | `~2 min` |
| Live dashboard | `+310 pts` (today 310) | `50` | `~19 min` |
| Report scenario | `+1,491 pts` (6 × 120 + 771) | `53` | `~21 min` |

## 4. Sources

- Round 2.97.0 research (`docs/research/round-2.97.0.md`): the time saved
  table (`SAVED_SEC`) and the sources for the seconds each task takes by hand.
- Round 2.93.0 research (`docs/research/round-2.93.0.md`): the Simple weekly
  summary (`weekSummary`) and the points history rules (`dayEarned`,
  `weekPts`).
- Round 2.90.0 research (`docs/research/round-2.90.0.md`): the points history
  snapshots (`ra_pts_v1`, 60 days) and the 14-day chart.
- Microsoft Rewards help, "How to earn points": daily sets and searches reset
  every day (Pacific Time), so a rolling 7-day window is the honest way to
  show "this week" next to the day card.
