# Round 2.90.0 research: points history and best value rewards

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 2.90.0 changes: a saved points history by day and by week, and a best value
reward tip built from the live catalog.

## 1. What the 2026 web says about reward value

Points per $1 means how many points you pay for one dollar of gift card. A
lower number is a better deal.

| Reward | Points | Points per $1 | Source |
|---|---|---|---|
| Microsoft / Xbox gift card (Gold tier, discounted) | ~945 per $1 | ~945 | Pointsharvest, 2026 |
| Microsoft / Xbox gift card (default) | ~1,050 per $1 | ~1,050 | Pointsharvest, 2026 |
| Xbox gift card $5 (US, Nov 2026) | 5,500 | 1,100 | Dollarbreak, Nov 2026 |
| Microsoft gift card (US, Nov 2026) | 1,300 per $1 | 1,300 | Dollarbreak, Nov 2026 |
| Amazon $5 (US, Nov 2026) | 6,500 | 1,300 | Dollarbreak, Nov 2026 |
| Target / Walmart / Starbucks $5 (US, Nov 2026) | 7,000 | 1,400 | Dollarbreak, Nov 2026 |
| Game Pass Ultimate (direct, old) | ~23,000 a month | removed | Pointsharvest, 2026 |

What the sources agree on:

- **Gift cards are the best value.** Microsoft and Xbox gift cards cost the
  fewest points per $1. Bigger cards are not a better deal: the rate is the
  same at $5, $10, $25, $50 and $100.
- **Gold tier is cheaper.** Gold members get discounts of about 200 points on
  the cards, so the same card costs fewer points per $1.
- **Game Pass is not a direct reward now.** Direct Game Pass redemption was
  removed in October 2025. To get Game Pass, redeem a Microsoft or Xbox gift
  card first and use the balance.
- **Sweepstakes have no guaranteed value.** They cost points and pay nothing
  most of the time, so the tip warns about them.

## 2. The live catalog on this account (2026-12-24)

From the flyout JSON (`userInfo.catalogItems`, 346 items, category `shop`):

| Title | Points | Points per $1 |
|---|---|---|
| $1.25 Microsoft/XBOX Gift Card | 1,465 | 1,172 |
| $3 Microsoft Gift Card / $3 XBOX Gift Card | 3,000 | 1,000 |
| $5 Microsoft/XBOX Gift Card | 5,000 | 1,000 |
| $10 Microsoft/XBOX Gift Card | 10,000 | 1,000 |
| $25 Microsoft/XBOX Gift Card | 25,000 | 1,000 |
| $50 / $100 Microsoft/XBOX Gift Card | 50,000 / 100,000 | 1,000 |
| $5 Amazon.com Gift Card | 6,500 | 1,300 |
| $10 Amazon.com Gift Card | 13,000 | 1,300 |
| $5 Starbucks / Burger King / Target / Walmart and more | 7,000 | 1,400 |
| $10 versions of the same brands | 14,000 | 1,400 |
| Donations ($1 = 1,000 pts) | 1,000 | category `Donate`, not a shop card |
| Game Pass | not in the catalog | — |

So on this account the best value is the Microsoft/Xbox gift card at 1,000
points per $1 (the $3 card is the cheapest one at that rate), then Amazon at
1,300, then the other brands at 1,400. The $1.25 card is a worse deal (1,172)
even though it is the cheapest card.

## 3. Points history by day and by week

The script already saves one snapshot per local day in `ra_pts_v1`
(`{ points, lifetime, today }`, last 60 days). 2.90.0 reads that same saved
data and shows it:

- `historyDays(history, today, n)` returns the last n local days, oldest first:
  day key, short label `MM/DD`, points earned that day (same rule as
  `dayEarned`: the day's own `today` figure when above zero, else the lifetime
  or balance gain over the previous recorded day) and whether the day was
  recorded.
- `historyWeeks(history, today, n)` returns the last n rolling weeks of 7 days
  ending today, newest first: `This week`, `Last week`, `2 weeks ago`,
  `3 weeks ago`, with points and recorded days.
- `historySummary(history, today, n)` returns the total, the average per
  recorded day and the best day, or null when no day in the window was
  recorded.

Simple mode shows one small line: `this week +840 pts` (tooltip: best day).
Advanced mode shows a `Points history` block: a 14-day bar chart (today has an
outline, days with points are brass), a summary line
`14 days: +1,740 pts · avg +124/day · best 180 on 12/15` and the last 4 weeks
with points and days.

## 4. Best value rewards

- `rewardDollars(title)` reads the dollar amount of a reward title (`$10`,
  `$1.25`, `£5`, `€10`, `10 USD`, `5 dollars`). Titles with `{0}` (custom
  amounts) and titles with no dollar amount (sweepstakes, boosts, Game Pass,
  Robux) return null.
- `bestValueRewards(items, n)` keeps only rewards with a dollar amount, one
  row per brand (the best rate, then the cheapest card of that brand), sorts by
  points per $1 (then points, then title) and returns the top n.
- `valueTip(rows)` writes one short line: `Best value: $10 Xbox gift card
  (1,200 pts per $1). Next: $5 gift card (1,300 pts per $1).`
- `valueNote(rows, items)` is data driven: it names the best brand, adds the
  Game Pass note only when the catalog has no Game Pass reward, and always
  warns that sweepstakes have no guaranteed value.

Simple mode shows one small line: `best value: $10 Xbox gift card · 1,200 pts
per $1` (tooltip: the tip and the note). Advanced mode shows a `Best value`
block with the top 3 rewards (title, points per $1, points) and the tip.

## 5. Daily reset robustness

Two small fixes in the daily reset:

- `rolloverDailySet` now clears `stats.dapi` with the other day-scoped stats.
  The app numbers (read to earn 30 a day) are day scoped too, so yesterday's
  read-to-earn progress never leaks into the new Bing day.
- `maybeDailyRollover` now also fires when the day key itself changes
  (`dailyDayKey(t) !== dailyDaySeen`), not only when the clock passes the
  scheduled reset time. A clock jump or a late timer can no longer keep
  yesterday's day alive.

## 6. Sources

- Pointsharvest, "How to redeem Microsoft Rewards points" (2026):
  https://pointsharvest.com/blog/redeem-microsoft-rewards-points/
- Dollarbreak, Microsoft Rewards value list (Nov 2026):
  https://dollarbreak.com/microsoft-rewards-review/
- Windows Central, Xbox gift card price changes (Feb 2026):
  https://www.windowscentral.com/microsoft/xbox-gift-card-prices-microsoft-rewards
- Fulomi, Microsoft Rewards calculator (2026):
  https://fulomi.com/microsoft-rewards-calculator
- iTechGuides, Game Pass through gift card balance (2026):
  https://itechguides.com/microsoft-rewards-game-pass
- Live flyout catalog on the real account (2026-12-24), 346 items.
