# Round 2.96.0 research: the today plan sorted by points

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 2.96.0 change: the Simple today plan sorts the tasks by points (biggest
first) and shows how many points each task gives (`38 searches +190 pts`).

## 1. What the panel already knows

- `todayPlan(st, goalInfo)` builds the Simple today plan chips from live
  numbers: searches left, Daily set cards left, open More activities, open
  punch cards, open Explore on Bing cards, open Keep earning cards, ready to
  claim points and the pending goals without a group (top 4).
- `pointsLeftToday(st)` already adds the points still on the table today:
  search points left (desktop + mobile), open More activities, ready to claim,
  Daily set points left, open Explore cards, open Keep earning cards and the
  Read to earn points left.
- The live numbers carry the points of each task: `desktopMax - desktop`,
  `mobileMax - mobile`, `dailySetPointsLeft` (or the open `dailySetCards`),
  `bonusOffers[].points`, `punchCards[].points`, `exploreCards[].points`,
  `moreOffers[].points`, `claimable`, `dapi.read.max - dapi.read.done` and
  `goals[].points`.

## 2. What 2026 Rewards pays per task

- **Searches.** 2026 Member / Silver / Gold: 25 / 50 / 100 points a day at 5
  points per search, shared across PC and mobile. The live account has a 2x
  promo (200 points a day cap).
- **Daily set.** 30 points in the US (three 10-point tiles). In March 2026
  Microsoft cut the Daily set to 5 points a tile (15 points) in several
  regions. The live account cards are 10, 30 and 10 points.
- **Explore on Bing and Keep earning.** Variable: "a handful of points, some
  days more than others; the count and value change week to week". The live
  account has 4 open Explore cards at 10 points each (40 points left today).
- **Read to earn.** App channel task (30 points in the live fixture, 12 of 30
  done -> 18 points left).
- **Punch cards and quests.** A fixed prize for finishing the steps (for
  example 50 points), locked cards give nothing yet.
- **Monthly bonuses and stamps.** Monthly level bonus 100 / 300 / 700, default
  search bonus 50 / 150 / 350, 12 stamps = 1,000 points. These are goals, not
  daily tasks.

Because the values change by region and by week, the plan never uses a fixed
points table. Every number comes from the account's own live numbers; a task
with no live points shows no badge and reads after the tasks with points.

## 3. The points of each task

New pure `todayPlanPoints(st)` returns the points each task still gives today
(null when the live numbers do not say):

| Task | Points from |
|---|---|
| searches | `searchPointsLeft(st)` (desktop + mobile points left) |
| dailySet | `dailySetPointsLeft`, else the open `dailySetCards` points |
| bonus | open `bonusOffers` with `bonusOfferBase` and points > 0 |
| punch | open `punchCards` that are not locked |
| explore | open `exploreCards` that are not locked |
| keep | open `moreOffers` |
| claim | `claimable` |
| read | `dapi.read.max - dapi.read.done` |

New pure `planByPoints(items)` sorts the items by `pts` biggest first and keeps
the original order of the tasks with no points (zero and negative count as no
points). The pending goals are sorted by points before the top 4 are taken, so
the 4 goals shown are the 4 biggest ones.

## 4. The today plan in 2.96.0

- Every chip shows the task text and a brass monospace badge with the points:
  `38 searches +190 pts`, `4 explore cards +40 pts`, `read to earn +18 pts`.
  The chip title reads `38 searches · +190 pts` and the chip carries
  `data-pts="190"`; the chip border warms up when the points are known.
- The claim chip reads `claim points +423 pts` (before it said `claim 423 pts`,
  which would repeat the points twice).
- Read to earn joins the plan when the app channel has points left, so the
  plan covers every task that `pointsLeftToday` counts.
- The section title (tooltip) carries the points too:
  `claim points +423 pts · 38 searches +190 pts · 3 daily set cards · ...`.
- The goal line and the `N left` / `all done` header stay the same.

Examples (2026-12-24):

| Case | Live numbers | Today plan |
|---|---|---|
| Main render | 10 of 200 pts, 3 Daily set cards, claim 423 | `claim points +423 pts`, `38 searches +190 pts`, `3 daily set cards`, `Bing Star`, `Monthly level-up`, `Default search`, `Explore on Bing` |
| 65 of 200 | 65 of 200 pts, 3 Daily set cards, claim 423 | `claim points +423 pts`, `27 searches +135 pts`, `3 daily set cards`, ... |
| Coupon (flyout) | 65 of 200 pts, 2 Daily set cards (40 pts), claim 10 | `27 searches +135 pts`, `2 daily set cards +40 pts`, `claim points +10 pts` |
| Live account | 200 of 200 pts, Daily set 3/3, 4 Explore cards at 10 pts | `4 explore cards +40 pts` |

## 5. Why biggest points first

A point value on a task list works as a priority: the higher the points, the
more important the task, so it reads first (the same rule point systems like
Benji use: "the higher the point value, the more important the task. This
creates a clear hierarchy of tasks and helps you focus"). The plan is short (a
handful of chips), so the biggest task is the first chip on the left and the
first one read. Tasks with no live points stay after the ones with points in
their old order, so the plan never hides or invents a number.

## 6. Sources

- Point Harvest, "How Many Microsoft Rewards Points Can You Earn Per Day in
  2026?" (July 21, 2026): tier caps 25 / 50 / 100 at 5 points per search,
  Daily set 30 points (three 10-point tiles), Explore on Bing and Keep earning
  variable, monthly bonuses and stamps.
  https://pointsharvest.com/blog/points-per-day/
- Pure Xbox, "Microsoft Rewards Reduces 'Daily Set' Points Across Multiple
  Regions" (March 6, 2026): 5 points a tile (15 points) in several regions.
  https://www.purexbox.com/news/2026/03/microsoft-rewards-reduces-daily-set-points-across-multiple-regions
- Microsoft Support, "How to earn Microsoft Rewards points": search with Bing,
  the earn page and the points breakdown, daily limits vary by country.
  https://support.microsoft.com/en-us/accounts-billing/rewards/how-to-earn-microsoft-rewards-points
- Microsoft Rewards About page: 5 points per search, Gold 20 searches a day,
  Silver 10 searches a day. https://rewards.bing.com/
- Benji, "Point System" (higher point value = more important, top of the
  list). https://benji.so/features/todos/point-system
