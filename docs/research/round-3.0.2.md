# Round 3.0.2 research: the streak calendar and the streak line

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 3.0.2 change: a mini month calendar with the completed days in Advanced
and one streak line in Simple.

## 1. What the sources say about streak calendars

- **A filled tile per completed day.** GitHub-style contribution grids and
  habit trackers (HabitKit, Loop, Everyday, Strides) all show one tile per
  day: a completed day fills in, a missed day stays empty, and the gaps are
  easy to read at a glance. A month grid is the smallest view that still
  shows the shape of the streak.
- **One colour for the streak, a softer one for points.** The calendar marks
  the days of the live streak in full brass and the days with recorded points
  in a soft brass tint, so the streak run reads first and the other active
  days stay visible without competing.
- **Today is always marked.** A ring on today's cell shows where the month
  stands even when today is not done yet. Future days stay dim, so the month
  never looks empty ahead of time.
- **A short legend and a tooltip per day.** Three tiny legend items (streak
  day, points day, today) explain the colours without a paragraph, and each
  day carries its own tooltip: `Dec 23: streak day · +120 pts`,
  `Dec 24: today · +120 pts`, `Dec 25: later this month`.
- **A header with the month and the count.** `December 2026` on the left and
  `24 days done` on the right; the tooltip adds the live streak count.
- **Honest data only.** The streak days come from the live streak count from
  the Rewards account (ending today when today is done, else yesterday). The
  points days come from the recorded points history (`ra_pts_v1`, same
  `dayEarned` rule as the week strip and the history chart). A day with no
  data stays empty; the calendar never invents a completed day.
- **Both themes.** The calendar uses the theme tokens only (`--brass`,
  `--brass-ink`, `--panel`, `--line`, `--ink`, `--dim`), so the light theme
  from 3.0.1 works with no extra rules.

## 2. What 3.0.2 changes

- **Streak calendar in Advanced.** A new `Streak calendar` section between
  the week strip and the points history: the current month as a grid of
  weeks (Sunday first), one cell per day, with the streak days, the points
  days, today and the future days marked. Hidden in Simple and when signed
  out or when there is nothing to show.
- **Streak line in Simple.** One line under the status: a flame icon, the
  live streak in brass (`streak 111 days`) and the rest in dim
  (`kept today · 24 days done this month`, `at risk · ...` in warn colour
  when the day is close to its end, `not done yet` otherwise). With no live
  streak it shows `24 days done this month` from the recorded history.
- **Today pills in one row.** The `pts earned today` pill and the
  `pts left today` pill now sit in one row (`.pills`), and the points pill
  drops the streak text because the streak line shows it. This keeps the
  Simple card inside 1440x900 with the new line (852px of 868px in the
  render fixture).
- **Pure helpers.** `streakCalendar(history, today, streakDays, doneToday)`
  builds the month grid and the count; `streakLineInfo(history, today,
  streakDays, doneToday, atRisk)` builds the Simple line. Both read only
  their arguments and return null on a bad date.

```text
+--------------------------------------------------+
| STREAK CALENDAR                                  |
| December 2026                        24 days done |
|  S   M   T   W   T   F   S                       |
|              1   2   3   4   5                   |
|  6   7   8   9  10  11  12                       |
| 13  14  15  16  17  18  19                       |
| 20  21  22  23 [24] 25  26                       |
| 27  28  29  30  31                               |
| [streak day] [points day] [today]                |
+--------------------------------------------------+
```

## 3. Sources

- HabitKit, "GitHub-Style Habit Trackers: Why The Grid Works" (2026): one
  tile per day, completed days fill in, gaps stay empty, months of data read
  at a glance.
- GitHub contribution graph (calendar heatmap): weeks as columns, weekdays
  as rows, one square per day.
- Loop Habit Tracker (open source): history calendar grid, columns are
  weeks, rows are weekdays.
- Strides, "Calendar heat maps for streak visualization": colour-coded
  calendar views show at a glance which days were completed.
- Apple Human Interface Guidelines, Dark Mode (semantic colors, separate
  light and dark values).
