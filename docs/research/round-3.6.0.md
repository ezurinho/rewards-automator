# Round 3.6.0 — dollar value, human searches, polish

This round shows the points as money (this month, this week and total) in the
panel and the popup, and makes the searches look more like a person: the query
is typed in small steps with small pauses, the script reads the results, scrolls
down on some searches and sometimes opens the first result. Queries never
repeat across days.

## 1. Research

### Points as money

- Microsoft Rewards points are worth about 1,000 to 1,300 points per dollar in
  the US: the $5 gift card costs 6,500 points (1,300 per $1) and the $10 Xbox
  gift card costs 12,000 points (1,200 per $1). The exact rate changes by
  market and by reward, so the live catalog is the best source.
- People read a points balance faster when it is in dollars: "this month
  ≈ $1.43" says more than "this month 1,860 pts". The rate line (`1,300 pts
  ≈ $1`) keeps the number honest: the user sees which rate was used.
- Three numbers cover the question "what is this worth to me": this month,
  this week and the all-time total. The month comes from the dashboard when it
  is there, the week from the last 7 recorded days and the total from lifetime
  points (else the balance).
- With no catalog yet (a fresh install, or a market with no dollar reward) the
  default 1,000 pts ≈ $1 is used and the rate line says `1,000 pts ≈ $1`, so
  the row still shows something useful and never pretends to be a live rate.

### Human searches

- Microsoft's own help page lists the signs of scripted searches: searches
  back to back with no pause, the same wait every time, spamming letters or
  the same word, clicking through pages very fast. The script already waits 45
  to 150 seconds with random breaks; this round makes each search itself look
  more like a person.
- Search boxes ask for suggestions as the user types (Bing's autosuggest
  endpoint `api.bing.com/osjson.aspx?query=...`). A person sends a few growing
  prefixes with small pauses between keystrokes, then presses Enter.
- A person does not leave right after the results load: they read for a moment,
  scroll down now and then, and sometimes open a result. Bing's own "scroll to
  the bottom" request is the next results page (`first=11&FORM=PERE`), and the
  first organic result is the link in `li.b_algo h2 a`.
- Repeating the same query day after day is a pattern. Remembering the last
  400 queries across days and treating `weather today` and `weather today 2026`
  as the same search keeps the queries varied; when the built-in list runs out,
  a natural variant (`weather today tips`, `weather today near me`) keeps the
  search fresh without inventing nonsense.

## 2. Design

### Points value

- New pure `moneySummary(history, today, stats, rate)`:
  - `rate`: `{ perDollar, symbol, live, text }` from `catalogDollarRate` or
    the default 1,000 pts per $1;
  - `month`: `{ points, text }` from `stats.month` or `periodTotals`;
  - `week`: `{ points, text }` from `weekPts`;
  - `total`: `{ points, text }` from `stats.lifetime`, else `stats.points`;
  - `text`: `this month ≈ $1.43 · this week ≈ $0.69 · total ≈ $38.55 · 1,300 pts ≈ $1`.
- The panel adds a `.wr-money` row inside the weekly report card (Simple and
  Advanced): `month ≈ $1.43`, `week ≈ $0.69`, `total ≈ $38.55` and the rate on
  the right. The row is hidden when there is nothing to show and the card
  title carries the full line.
- The popup adds a **Points value** card (`.money`): the rate in the head and
  three boxes (this month, this week, total). The hook payload adds `money`.
- Simple still fits 1440x900: the money row is 15 px and the Simple cards use
  a few pixels less padding (report card, today plan, goal, forecast card,
  header, meter, button and pills margins).

### Human searches

- Pure helpers: `typingChunks(query)`, `typingDelays(count, rnd)`,
  `pickResultLink(html)`, `shouldScroll(rnd)`, `shouldOpenResult(rnd)`,
  `scrollSteps(rnd)`, `httpScrollUrl(query)`, `queryKey(text)`,
  `querySeen(query, list)`, `queryVariant(base, seen)`.
- HTTP runner: `humanType` sends the autosuggest request for each growing
  prefix with a small pause (90 to 210 ms, sometimes 140 ms more) and a 2.6 s
  guard so a stuck request never blocks the search. After the search page
  loads, `humanAfterSearch` waits a read pause (0.9 to 1.6 s), scrolls down on
  45% of the searches (`first=11&FORM=PERE`, then a 0.7 s pause) and opens the
  first organic result on 22% of the searches (then a 1.5 to 2.3 s pause),
  then the two report calls go out.
- Hidden frame runner: `frameScroll` scrolls the results in 2 or 3 steps
  (50, 100 or 33, 67, 100) with a 0.7 s pause before the credit, and
  `frameOpenResult` clicks the first organic result on 22% of the searches
  after the credit.
- Query variety: `state.recentQueries` keeps the last 400 queries across days;
  `corpusPick`, `takeSuggestion` and `queueSuggestions` skip anything seen
  (same words, or the same words plus a year or a number); `queryVariant`
  builds a natural variant when the corpus runs out.

### UI and docs

- The what's new note reads
  `New in 3.6.0: dollar value, human searches, polish · weekly report, update card, polish · points forecast, streak risk, 1-click setup`.
- `docs/SAFETY.md` has a **Points value and human searches** section;
  `docs/AGENT.md` covers `moneySummary`, the human search helpers and the hook
  field.
- The Edge gate (`tools/agent-gate.mjs`) adds 3 checks: `money`, `moneyCard`
  and `humanSearch` (31 total). The popup gate (`tools/popup-gate.mjs`) adds 1
  check: `popupMoney` (25 total). The render tool adds the money row checks to
  the `weekRecap` case.
