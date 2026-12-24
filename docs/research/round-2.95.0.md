# Round 2.95.0 research: the simple points forecast

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 2.95.0 change: a simple points forecast in the goal box ("at this pace:
15,000 pts on Feb 10, 2027 · 48 days to go").

## 1. What the panel already knows

- `goalMath(have, need, pace, coupon)` returns `have`, `need`, `missing`,
  `percent`, `days` (`ceil(missing / pace)`), `pace`, `reached`, and the coupon
  fields (`coupon`, `missingAfterCoupon`, `reachedWithCoupon`).
- `paceOf(history, todayPoints, today)` is the real daily pace: today's own
  points when the page has one above zero, else the average of the positive
  day-over-day gains in the stored snapshots (last 14 days). Null when there is
  no basis.
- The goal line already reads `5,654 pts to go · 9,346 of 15,000 pts · 62.3% ·
  ~48 days at 120/day`. It has the days and the pace, but not the date.

## 2. The forecast

New pure function `goalForecast(g, today)`:

- Null when the goal is reached (`g.reached`), when the monthly coupon already
  covers the last points (`g.reachedWithCoupon`), when there is no daily pace
  (`pace` null or 0), when `days` is not a positive finite number, or when the
  date key is invalid.
- Otherwise it adds `days` to `today` (at local noon, so DST never shifts the
  day), and returns `{ key, label, days, need, pace, text }`:
  - `label` is `Feb 10` in the same year, `Feb 10, 2027` when the date lands in
    another year.
  - `text` is `at this pace: 15,000 pts on Feb 10, 2027 · 48 days to go`.

The goal box shows it as one small line under the goal text (both Simple and
Advanced): the date in brass, the rest in dim. The tooltip says `At 120 pts a
day, the goal is reached on Feb 10, 2027 (48 days from today)`. The floating
chip title also gets `· on Feb 10, 2027`.

Examples (today 2026-12-24):

| Goal | Have | Pace | Missing | Days | Forecast |
|---|---|---|---|---|---|
| 15,000 | 9,346 | 120/day | 5,654 | 48 | `at this pace: 15,000 pts on Feb 10, 2027 · 48 days to go` |
| 13,000 | 11,778 | 310/day | 1,222 | 4 | `at this pace: 13,000 pts on Dec 28 · 4 days to go` |
| 10,000 | 9,900 | 100/day | 100 | 1 | `at this pace: 10,000 pts on Dec 25 · 1 day to go` |
| 10,000 | 9,900 | none | 100 | null | hidden (no daily pace yet) |
| 10,000 | 10,000 | 100/day | 0 | 0 | hidden (goal reached) |
| 10,000 | 9,900 | 100/day | 100 | 1 | hidden when the 200 pts coupon covers it |

## 3. Why the pace is honest

2026 Rewards (US): Member 25 search points a day (5 searches), Silver 50 (10),
Gold 100 (20), 5 points per search; the live account has a 2x promo (200 pts a
day cap) and the Daily set adds its own points. Microsoft says rates, offers
and limits can vary by country and account, so the forecast never uses a fixed
table: it uses the real pace the script measured from the account's own
numbers. When the account has no pace yet (a fresh install with one snapshot),
the forecast stays hidden instead of inventing a date.

## 4. Sources

- Microsoft Rewards: About (https://rewards.bing.com/)
- About Microsoft Rewards status levels
  (https://support.microsoft.com/en-us/accounts-billing/rewards/about-microsoft-rewards-status-levels)
- Microsoft Rewards Daily Search Limits Explained: Member, Silver and Gold (2026)
  (https://www.itechguides.com/microsoft-rewards-daily-search-points-what-the-limits-mean/)
- How Many Microsoft Rewards Points per Bing Search? (2026)
  (https://howpremium.com/how-many-microsoft-reward-points-in-a-bing-search/)
- Microsoft Rewards 2026 Changes: Lower Bing Search Points (2026)
  (https://www.itechguides.com/microsoft-rewards-2026-overhaul-reduces-predictable-bing-search-earnings/)

## 5. Still unverified

- The real account with a goal that takes more than a year (the year suffix is
  covered by the offline tests).
- The real account on a fresh install with no pace yet (the hidden forecast is
  covered by the offline tests).
- The forecast date on the live account (the live check shows the line with
  today's pace; the date depends on the day the check runs).
