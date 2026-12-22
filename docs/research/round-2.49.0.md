# Research note — rewards-automator 2.49.0

Date: 2026-12-22. Goal: make daily searches look more natural (fresh queries,
right language) and make the Today section show the two numbers a Rewards user
checks every day: the streak and the points still left today. Also fix two
small status bugs around a finished day.

## What I read

| Source | What it says | What I took |
|---|---|---|
| [Breachcraft wiki — Autosuggest endpoints](https://wiki.breachcraftsecurity.com/reference/autosuggest/) (verified 2026-11-20) | Bing autosuggest is `https://api.bing.com/osjson.aspx?query=`. The reply is `["phrase", ["suggestion", ...]]`. Empty list is "no data". 429 under bursts. | Parse the two-item array, drop the seed echo, keep a small queue, and fall back to the built-in list when the call fails or is slow. |
| [StackOverflow — Bing autosuggest format](https://stackoverflow.com/questions/7633736/format-of-the-following-response) and [SnowHaze SearchEngineSuggestionSource.swift](https://github.com/snowhaze/SnowHaze-iOS/blob/master/SnowHaze/SearchEngineSuggestionSource.swift) | Real replies look like `["pe",["people","people search","petsmart",...]]`. Clients take `result.last` as the list and cap it. | Same shape and same cap idea: at most 10 suggestions per reply, 24 in the queue. |
| [Point Harvest — Microsoft Rewards 2026 overhaul](https://pointsharvest.com/blog/rewards-2026-overhaul/) | The 2026 system runs several daily streaks (Bing Search, Daily Set, Edge browsing, Bing app check-in). Hold one for 7 days to earn a stamp; 12 stamps give a 1,000-point bonus. "It rewards searching every day." | The streak is the number to protect. Show it in Today and warn when the Bing day is close to its end and today has no search yet. |
| [DayOne forum — Daily Streak change](https://forum.playday.one/t/microsoft-rewards-daily-streak-change/24079) (2026-06-04) | Daily set, check-in and one search give puzzle pieces; completing any of them keeps the streak. | One search today is enough to keep the streak, so `searchesLeft === 0` or `dailyDoneToday()` counts as kept. |
| [TheNetsky/Microsoft-Rewards-Script v5 usage](https://github.com/TheNetsky/Microsoft-Rewards-Script/blob/v5/docs/usage.md) | `useAccountLocale` prefers the query language from the account country. `clusterSearch` adds related Bing suggestions to each topic. Workers cover Daily Set, More promotions, Punch cards, claims, check-in and Read to Earn. | Add a Spanish topic list for Spanish browsers and a background suggestion queue. Skip the OAuth-only workers (Daily Check-In, Read to Earn): a userscript has no token. |
| [Position Is Everything — Rewards points came back](https://www.positioniseverything.net/microsoft-rewards-reversed-its-daily-set-cut-but-it-isnt-fully-back-to-normal/) (2026-08-10) and [Pure Xbox — Daily Set cut](https://www.purexbox.com/news/2026/03/microsoft-rewards-reduces-daily-set-points-across-multiple-regions) | Daily Set values moved between 5 and 10 points per card in 2026. Search limits, streaks and offers change by region. | Do not guess Daily Set points in "points left today". Count only live numbers: search points left, open More activities points and ready-to-claim points. |

## Design choices

1. **Background suggestion queue.** `prefetchSuggestions(query)` calls
   `https://api.bing.com/osjson.aspx?query=<q>` with `GM_xmlhttpRequest`
   (4 s timeout) or `fetch` when the manager has no GM request. One request at
   a time. `parseSuggestions` reads `[seed, [...]]`, drops the seed echo,
   links, strings under 3 chars and duplicates, and caps at 10. The queue
   (`state.suggestQueue`) holds up to 24 strings, skips queries already used
   today, and is cleaned on load. `pickQueryNow()` takes a queued suggestion
   first, then the corpus, and starts the next prefetch after the pick. The
   pick stays synchronous, so a slow request can never block a search.
2. **Spanish corpus.** `queryLang()` reads `navigator.language` (or the first
   of `navigator.languages`). A value that starts with `es` picks
   `CORPUS_ES` (120+ topics) and `CATEGORY_HINTS_ES`; everything else keeps
   the English list. No account data is needed and no new host is called.
3. **Streak pill.** `streakInfo(st, now, doneToday)` uses the live
   `stats.streak` (API `dailyStreak` / `streakCount` or the page text) and
   `dailyDayResetAt(now)` for the Bing-day boundary. It warns when the reset
   is 6 hours away or less and today has no search yet (`atRisk`). After
   today's searches it says `kept today`. The pill is hidden when the account
   has no streak or is signed out.
4. **Points left today.** `pointsLeftToday(st)` adds `desktopMax - desktop`,
   `mobileMax - mobile`, the points of open safe More activities cards
   (`bonusOfferBase` filter) and `claimable`. It returns `null` when no live
   number is known. Daily Set cards and punch cards are left out because
   their values vary by region and punch cards span several days.
5. **Finished-day status.** `statusText()` now checks `dailyDoneToday()`
   before the "Starting automatically on this tab" line. A finished day with
   lagging counters reads `Done for today. Next run starts after reset.`.
   When searches are done but the Daily set is not, it reads
   `Searches done. Daily set still to do.`. While the hidden Daily set worker
   runs, it reads `Daily set: working in the hidden tab…`.
6. **Resume auto gate.** `resumeAuto()` checks `dailyDoneToday()` before the
   fallback `startRun()`, so a finished day does not run again after
   Pause/Resume when the user changed the counts.
7. **Kept out.** No new grants, matches or connect hosts (`api.bing.com` was
   already granted). No live Bing or Rewards calls from tests. No OAuth-only
   features. No auto-redeem. No guessed Daily Set point values.

## What I could not verify here

- A live Bing autosuggest reply. The parser and queue are covered by offline
  tests with the documented reply shape; no network call was made to Bing.
- A live Rewards streak value or a real browser render. The browser CI job
  runs `tools/render.mjs` and `tools/browser-check.mjs` against local mocks.
