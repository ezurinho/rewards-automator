# Round 2.97.0 research: the report card of the day

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 2.97.0 change: a report card of the day in Simple (what was done today,
the points earned and the time saved).

## 1. What the panel already knows

- **Today's action log** (`ra_actlog_v1`): one line per credited action the
  script did today, keyed by the Bing day: `{ at, text, pts }` and retry notes
  with `kind: 'retry'`. The texts start with the task: `Searches: 40 searches`,
  `Daily set: <title>`, `Daily set done: <title>`, `Explore: <title>`,
  `Keep earning: <title>`, `Keep earning done: <title>`,
  `More activity: <title>`, `Punch card: <title>`, `Quest: <title>`,
  `App quest: <title>`, `Claim`, `Read to earn`, `App check-in`,
  `App bonus done: <title>`, `Discovery`, `Streak protection on`.
- **Today's run** (`ra_runs_v1`): `{ done, planned, earned, ms, last }` per
  local day. `done` is the searches of the best run today.
- **Today's claims** (`ra_claims_v1`): `{ at, points, before, after, ok }`.
- **Points history** (`ra_pts_v1`): `{ points, lifetime, today }` per local
  day; `dayEarned(history, day)` reads the day's points.
- **Live numbers**: `stats.today` (the account's "Today's points"),
  `stats.dailySetDone` (Daily set cards done today).

## 2. What was done today

New pure `actKind(text)` maps each log line to its task: `searches`,
`dailySet`, `explore`, `keep`, `bonus`, `punch`, `claim`, `read`, `app`,
`appBonus`, `discovery`, `protection` or `other`. `Searches: 40 searches`
counts 40 searches; every other line counts 1. Retry notes are ignored.

New pure `dayReport(st, log, runs, claims, history, today)` groups the lines by
task and adds the fallbacks when the log has no line for a task:

| Task | From the log | Fallback |
|---|---|---|
| searches | `Searches: N searches` (count N) | `runs[today].done` |
| dailySet | `Daily set: <title>` / `Daily set done: <title>` | `stats.dailySetDone` |
| explore | `Explore: <title>` | — |
| keep | `Keep earning: <title>` / `Keep earning done: <title>` | — |
| bonus | `More activity: <title>` | — |
| punch | `Punch card:`, `Quest:`, `App quest:` | — |
| claim | `Claim` | today's claims with `ok !== false` |
| read | `Read to earn` | — |
| app / appBonus | `App check-in` / `App bonus done: <title>` | — |
| discovery / protection | `Discovery` / `Streak protection on` | — |

When the live count is bigger than the log count (for example 3 Daily set
cards done on the page and 1 card in the log), the live count wins. The done
chips are sorted by points, biggest first, the same rule as the Today plan
(2.96.0). A task with no live points shows no points badge.

## 3. Points earned today

The big number is the account's real "Today's points" (`stats.today`) when it
is above zero, so it matches the "pts earned today" pill above. When the page
has no today number, the report card uses the points of today's log lines,
then the points history gain of the day (`dayEarned`). A fresh install with no
numbers shows no points stat.

## 4. Time saved

Time saved is a rough estimate: how long each task takes by hand. New
`SAVED_SEC` table (seconds per task):

| Task | Seconds by hand | Why |
|---|---|---|
| search | 20 | type the query, wait for results, click a result |
| Daily set card | 45 | open, read or answer the quiz/poll, submit |
| Explore on Bing card | 30 | open the card, search, wait for the credit |
| Keep earning card | 30 | open, do the task, wait for the credit |
| More activity | 45 | open, do the activity, claim |
| Punch card step | 45 | open the quest, do the step, claim |
| claim | 15 | open the claim card, click Claim |
| read to earn | 30 | open the article, read, wait for the credit |
| app check-in / app bonus | 30 | open the Bing app, tap, wait |
| discovery / other | 30 | one short task |
| streak protection on | 15 | flip the toggle |

Research: the Daily set (3 cards) takes most people 3 to 5 minutes by hand
(about 60 to 100 seconds per card; 45 seconds is the middle for a quick quiz
or poll), and the whole daily routine takes about 3 to 10 minutes a day. A
manual Bing search is a few seconds of page load plus typing and clicking, so
20 seconds is a fair round number. Automation time saved is usually counted as
frequency times duration times the share the automation does; here the script
does the whole task, so it is count times seconds.

`savedTimeText(sec)` reads it in plain words: `~45s`, `~2 min`, `~19 min`,
`~1 h`, `~1 h 5 min`. Zero shows nothing.

## 5. The report card

Simple shows a new card after the Today plan (Advanced hides it: the Today's
log has the full list):

- Header: `Today's report` and the date (`Dec 24`).
- Three big numbers in one row: `+310 pts` (`earned today`, green), `50`
  (`tasks done`), `~19 min` (`time saved`, brass).
- The done chips with a green check mark and the points in brass:
  `✓ 40 searches +200 pts`, `✓ 3 daily set cards +50 pts`, `✓ 3 explore cards
  +30 pts`, `✓ read to earn +15 pts`, `✓ claim +5 pts`, ...
- The section title (tooltip) reads `50 tasks done · +310 pts earned today ·
  ~19 min saved`.
- Hidden when signed out or when nothing was done today and there are no
  points today.

Examples (2026-12-24):

| Case | Live numbers | Report card |
|---|---|---|
| Main render | 5 searches run, today 120 pts | `+120 pts`, `5` tasks done, `~2 min`, chip `5 searches` |
| Live account (log 40 searches, 3 Daily set cards, 3 Explore cards, 1 more activity, 1 app check-in, 1 read, 1 claim) | today 310 pts, Daily set 3/3 | `+310 pts`, `50` tasks done, `~19 min`, chips `40 searches +200 pts`, `3 daily set cards +50 pts`, `3 explore cards +30 pts`, `read to earn +15 pts`, `more activity +5 pts`, `app check-in +5 pts`, `claim +5 pts` |
| Live earn / redeem / Bing pages (no log) | today 310 pts, Daily set 3/3 | `+310 pts`, `3` tasks done, `~2 min`, chip `3 daily set cards` |
| Report scenario (rich log) | today 771 pts | `+771 pts`, `53` tasks done, `~21 min`, 8 chips |

## 6. Sources

- Facebook fb-answers, "Microsoft Rewards Daily Set: How to Complete It":
  "Most people knock it out in 3-5 minutes".
  https://www.facebook.com/fb-answers/microsoft-rewards-daily-set-how-to-complete/
- Facebook fb-answers, "Microsoft Rewards Daily Set How It Works": "Most
  people say it takes about 3-10 minutes a day".
  https://www.facebook.com/fb-answers/microsoft-rewards-daily-set-how-it-works/
- Automation Ace, "Time Saved by Automation Calculator": time saved is
  frequency times duration times the automatable share.
  https://automationace.com/calculators/time-saved-by-automation
- HasData, Bing Search API: median Bing response about 0.6 to 1.6 seconds, so
  a manual search is mostly typing and clicking.
  https://hasdata.com/apis/bing-search-api
