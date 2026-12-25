# Round 3.4.0 — points forecast, streak risk, 1-click setup

This round adds three things the panel and the popup were missing: a points
history and forecast card, a streak-at-risk notice that puts the Daily set
first, and a one-click start for the Edge extension. The popup now shows the
same numbers as the panel.

## 1. Research

### How the Microsoft Rewards streak works

- The streak counts days with Rewards activity. The official help pages say the
  streak is based on the **device time zone** and the day rolls over at
  **midnight local time**. There is no single universal rollover hour.
- The **Daily set** is the part Microsoft checks for the streak. The help pages
  and the Q&A answers say searching alone does not always keep the Daily set
  streak: the 3 Daily set cards must be done on time.
- **Streak protection** gives 14 days a year (renewed each calendar year). It
  saves the streak when a day is missed, but it is limited, so a missed day
  still costs one of the 14 days.
- The **"Limiting your searches in Microsoft Rewards"** page lists the signs of
  a script: searches back to back, the same pause every time, spam words,
  clicking cards very fast, and bots or macros. The automator already uses
  slow random gaps, a daily cap and natural queries (see `docs/SAFETY.md`).

### What this means for the design

- The risk of losing the streak is highest **late in the Bing day**. The panel
  already warned when the streak was at risk, but it did not say that today is
  still at **0 points**, and it did not offer a button to do the Daily set
  right away.
- The Daily set cards are the first thing to do when the day is almost over.
  With auto on, the script should run the Daily set **before** the searches
  when today is still at 0 points and the day is close to its end.
- A points forecast needs a simple average over the recorded days. The history
  already stores one snapshot per day (`ra_pts_v1`), so the last 14 days give
  the average per day, the best day and the date the next gift card is
  reached.

### Onboarding the Edge extension

- Edge blocks extensions on `rewards.bing.com`, so the extension runs on
  `www.bing.com` and does the Rewards tasks with the site API from the Bing
  tab. The Rewards dashboard is reachable from Bing.
- A new user who installs the extension and opens the popup sees no numbers
  until a Bing tab is open. The popup now shows a short **Get started** card
  with 3 steps: extension installed, open bing.com, done. The **Open bing.com**
  button opens the site in one click and closes the popup.

## 2. Design

### Points forecast card (Simple) and forecast line (Advanced)

- New pure `nextGiftCard(items)`: the cheapest gift card in the live catalog
  (title matches `gift card`), else the cheapest dollar reward from
  `catalogDollarRate`, else the default `$5 gift card` at 6,500 pts.
- New pure `pointsForecast(history, today, points, items)`:
  - `days`: the last 14 days from `historyDays` (oldest first, each with
    `earned`, `recorded`, `today` and the `MM/DD` label);
  - `total`, `avg` (average per recorded day) and `best` from
    `historySummary`;
  - `gift`: `{ title, points, missing, days, date, label, reached }`, where
    `days = ceil(missing / avg)` and `date` is the day the next gift card is
    reached at that average;
  - `text`: `next gift card: $5 gift card (6,500 pts) → Jan 21, 2027 · 27 days at +124/day`,
    or `… — ready now` when the balance already covers it, or
    `… — needs a daily pace` when there is no average yet.
- Simple shows a **Points forecast** card: the 14 days as simple bars (the best
  day is full height, today has a ring), the average per day (`+124 pts/day`)
  and the forecast line. The title has the full summary
  (`14 days: +1,740 pts · avg +124/day · best 180 on 12/16`).
- Advanced hides the card and shows the same line under the Points history
  block (`.hforecast`), so the two views never repeat the same numbers.
- The popup shows the same card: average, 14 bars and the forecast line.

### Streak at risk with 0 points today

- `streakGuard` now returns `zero: true` when today is still at 0 points. When
  the streak is at risk the sub line becomes
  `today 0 pts — do the daily set first`; when only the Daily set is open it
  becomes `today 0 pts — finish the daily set first`.
- The guard card gets a **do daily set now** button (`.guard-cta`) that stores
  the cooldown (`state.streakDailyAt`) and runs the Daily set right away.
- New pure `streakDailyDue(now)`: true when auto is on, nothing is running,
  the Daily set is not done, the Bing day ends in 6 hours or less, today is at
  0 points and the 10 minute cooldown has passed. The auto timer and
  `resumeAuto` call `runDailyNow()` when it is true, before the searches.
- The popup shows the same notice: title, countdown, sub line, the cards and
  protection note, and the **do daily set now** button (it sends the `daily`
  command to the tab).

### One-click onboarding and popup parity

- The popup shows a **Get started** card when no Bing tab is open or the panel
  is not on the page: step 1 done (extension installed), step 2 now (open
  bing.com with the **Open bing.com** button), step 3 done when the panel is
  ready. On Edge, where `rewards.bing.com` is blocked, the step says
  `Edge blocks rewards.bing.com — open bing.com instead`.
- The popup now shows the same numbers as the panel: the streak risk card, the
  points forecast card and the goal card (title, percent, bar and the line
  with the missing points, the goal and the forecast date).
- The hook payload (`window.__RA_EXT_HOOK__.status()`) adds `guard`,
  `forecast` and `goal`, so the popup reads the same values the panel uses.

### UI and docs

- New `chart` icon for the forecast card.
- Simple stays inside a 1440x900 screen with the what's new note: the forecast
  card is compact (20 px bars) and the Simple cards use slightly tighter
  padding.
- The what's new note reads
  `New in 3.4.0: points forecast, streak risk, 1-click setup · warm-up, health score, popup check · appeal helper, smarter agent, popup polish`.
- `docs/SAFETY.md` has a **Keep the streak** section; `docs/AGENT.md` covers
  the forecast, the streak risk and the new hook fields.
- The Edge gate (`tools/agent-gate.mjs`) adds 3 checks: `forecast`,
  `streakRisk` and `forecastCard` (26 total). The popup gate
  (`tools/popup-gate.mjs`) adds 8 checks: `payloadForecast`, `payloadRisk`,
  `popupForecast`, `popupGoal`, `popupRisk`, `popupRiskCta`, `popupOnboard`
  and `popupOnboardOpen` (17 total). The render tool adds 3 cases: `forecast`,
  `forecastLow` and `streakZero`.
