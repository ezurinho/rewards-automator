# Research note — rewards-automator 2.51.0

Date: 2026-12-22. Goal: esteban reported that 2.50.0 still does not work on the
2026-11 Microsoft Rewards site. This note covers how the site really works now
(endpoints, page structure, task types, searches, claims, what counts as a
valid search) and what 2.51.0 changes to match it.

## The 2026-11 site

- **New front end.** On 2026-11-13 Microsoft Rewards moved to a Next.js App
  Router site with pure server rendering (RSC). The main page is
  `rewards.bing.com/earn`; `/dashboard` redirects there. The old
  `section#dailyset` is gone. The new sections are `streaks`, `quests`,
  `levelup` and `moreactivities`.
- **Old API is gone.** `/api/reportactivity` answers 401 on POST.
  `/api/getuserinfo` answers 401 too (ScriptCat 9092: "移除 /api/getuserinfo
  全链（实测 401）"). The old `counters.pcSearch` / `counters.dailySet` shape
  is not there anymore.
- **RSC payload.** The page HTML carries `self.__next_f.push([1,"..."])`
  chunks with the real data:
  - `/earn`: `"pointsCounters":{"pc":{"max":30,"progress":20},"mobile":{"max":0,"progress":0},"dailyOffer":N,"totalPoints":N}`, `"balance":N`, `"activityCards":[{title,points,isCompleted}]`, `"pointsHistory":{"thisMonth":{"earn":N},"thisYear":{"earn":N},"lifetime":{"earn":N}}`, `"combinedSearch":{progress,max}`.
  - `/dashboard`: `"dailySetItems":[{offerId,hash,title,points,isCompleted,date}]`. The API shape uses `"dailySetPromotions"` keyed by date.
- **Counters are points, not searches.** The page shows `Desktop 20/30` =
  20 of 30 points. In 2026 the US account earns 5 points per search, so 10
  points left = 2 searches. The old script treated 30 - 20 = 10 as 10
  searches and planned 20 searches when only 2 were left. That is why the
  panel said "6 searches left" while the page showed 20/30.
- **Daily set cards.** The day's cards are in `dailySetItems` with real
  offerIds such as `ENstar_Rewards_DailyGlobalOffer_Evergreen_*`,
  `Gamification_Sapphire_DailyCheckIn`, `Gamification_DailySet_*` and the
  Wrapped quiz / Test your smarts / Warpspeed quiz / This or that / Daily
  poll cards. The old `Gamification_DailySet_*` regex missed most of them.
- **Server action.** The card click calls the Next.js server action
  `reportActivity(hash, 11, { offerid, isPromotional: "$undefined",
  timezoneOffset })`. The action id is a 40+ hex string found next to
  `reportActivity` in the JS chunks (`createServerReference("<id>", ...,
  "reportActivity")`). POST to `/earn` (or `/dashboard`) with
  `Next-Action: <id>`, `Content-Type: text/plain;charset=UTF-8`,
  `Accept: text/x-component`. The answer is RSC lines: `0:{"a":"$@1"}` and
  `1:true` (credited) or `1:false`. Some accounts get a gateway 500 on the
  action (ScriptCat 9065, CN account); the hidden worker fallback stays.
- **dapi alternative.** `https://prod.rewardsplatform.microsoft.com/dapi/me/activities`
  with `type 101 + offerid` (and type 103 check-in, `options=613` read) works
  with an OAuth Bearer token. A cookie-only userscript does not have that
  token, so the script keeps using the same-origin server action.

## How a search credits

The working cookie-based flow (simondengx, ScriptCat 598579, 594121):

1. Load `https://www.bing.com/search?q=<q>&form=QBLH` as a real page (the
   script uses the hidden same-origin frame on Bing pages or the background
   work tab on Rewards hosts). The `_Rwho=u=d&ts=<date>` cookie is set by the
   page.
2. Read `IG:"<id>"` from the results page HTML. A random IG returns 200 but
   does not count; the page's own IG is required.
3. POST `https://www.bing.com/rewardsapp/ncheader?ver=88888888&IID=SERP.5047&IG=<ig>&ajaxreq=1`
   with body `wb=1%3bi%3d1%3bv%3d1`.
4. POST `https://www.bing.com/rewardsapp/reportActivity?IG=<ig>&IID=SERP.5047&q=<q>&form=QBLH&ajaxreq=1`
   with body `url=<encoded search url>&V=web`.

2.51.0 sends both requests after a search page loads (`searchIgFrom`,
  `reportSearchCredit`), once per query per 15 s. A real page load usually
  does this by itself; the report makes the hidden tab and frame reliable.

## Task types on the new page

| Task | Can the script do it? | How |
|---|---|---|
| Daily set (quiz, poll, explore) | Yes | RSC `dailySetItems` + server action; worker fallback opens the card and answers it |
| More activities | Yes | RSC offers with a hash and `urlreward` type (`bonusOffersFromRsc`), server action |
| Punch cards ("Your holiday movie night 0/5") | Yes | RSC offers with `pcparent` / `punchcard` (`punchCardsFromOffers`), quest page `/earn/quest/<id>` for the `pcchild` steps |
| Explore on Bing (0/40) | Yes | Open the card once, then search the right term from the community list of 41 cards (amit/Bing_Rewards, PointsHarvest) |
| Visual Search (5 pts/day) | Yes | `bing.com/camera`, sample image link `.vs_sample_img_link[data-baseurl]` (or the default `hx-eea1zqtCz4K0bW2uH_oN7Fs4.jpg`), replace `%SBIPAGENAME%` → SBI, `%FORMCODE%` → SBICAM, `%SOURCE%` → ImgDropper |
| Desktop / mobile searches | Yes | Real page loads + ncheader/reportActivity; points → searches at 5 pts/search |
| Default search 100/200 | Partly | It is a browser default-search setting; the script can only do a bounded search push |
| Edge Browsing Streak | No | Promotion is offline (`Rewards_EdgeUsage_progress_info` max/progress -1, no offerid) |
| Bing App Streak / How to activate Bing App Streak | No | App-only; cannot be done from the web |

## What 2.51.0 changes

1. `onDashboardPage` accepts `/earn` and `/earn/`.
2. `parseDailySetRsc` reads `dailySetItems` and `dailySetPromotions` (balanced
   JSON walk), keeps the old regex fallback, and stores title and points.
3. `serverActionResult` reads the RSC answer (`0:{"a":"$@1"}` → `1:true`,
   `1:false`, `E{...}` error, simple `1:true`). `reportDailyCardAction` sends
   `isPromotional: "$undefined"` and tries `/dashboard` then `/earn`.
4. `rscDailyCards` builds panel chips and the worker fallback from the RSC
   list, matching page anchors by title. `dailySetTitleOf` strips trailing
   `pending` / `done` / `N answers` and knows Wrapped quiz, Test your smarts
   and This or that. `dailySetCardsFromLinks` reads the new `/earn` links
   (`offerid=`, `/earn/`, `rnoreward=1`, `promotional`).
5. `parsePointsCounters` reads `pointsCounters`, `balance`, `combinedSearch`
   and `pointsPerSearch` from the RSC payload. `parseRewardsText` reads
   `N points per search`. `readRewardsFromPage` and `statsFromFlight` use the
   RSC counters when the DOM has none.
6. `pointsPerSearchOf` (default 5) and `searchesLeft` convert points to
   searches: `ceil(pointsLeft / pointsPerSearch)`. `livePlanFromStats` converts
   `desktopLeft` / `mobileLeft` to searches too.
7. `searchIgFrom` + `reportSearchCredit` send the ncheader and reportActivity
   requests after a search page loads (frame and work tab).
8. `bonusOffersFromRsc` and `punchCardsFromOffers` read More activities and
   punch cards from the RSC offers when `/api/getuserinfo` is gone.
   `completeBonusOffersRsc` and `completePunchCardsRsc` fall back to them, and
   `maybeCompleteExtrasRsc` no longer waits for the dead API list.
9. New features from the same round: Explore on Bing cards, Visual Search,
   points worth in dollars from the live catalog, last run summary with a
   "not counting" warning, and the Advanced debug line.

## What I read

| Source | What it says | What I took |
|---|---|---|
| ScriptCat 9092 (2026-11 Rewards update) | `/api/getuserinfo` answers 401; remove the whole chain | RSC payload is the source of truth; More activities and punch cards fall back to RSC offers |
| ScriptCat 9065 | Next.js server action can get a gateway 500 for some accounts | Keep the hidden worker fallback and try `/dashboard` then `/earn` |
| ScriptCat 598579 | `createServerReference("<id>", ..., "reportActivity")`; body `[hash, 11, {offerid, isPromotional: "$undefined", timezoneOffset}]`; RSC answer `0:{"a":"$@1"}` → `1:true` | `serverActionResult`, `reportDailyCardAction` |
| ScriptCat 594121 | `/dashboard` RSC has `dailySetItems` with offerId, hash, title, points, isCompleted | `parseDailySetRsc` |
| simondengx userscript | Search credit: page `IG`, `ncheader`, `reportActivity` | `searchIgFrom`, `reportSearchCredit` |
| chiihero PR #81 | `/earn` and `/dashboard` no longer render `section#dailyset`; sections are `streaks`, `quests`, `levelup`, `moreactivities` | `/earn` as dashboard; RSC cards; new link selectors |
| amit/Bing_Rewards, PointsHarvest | 41 Explore on Bing card titles → search terms | `EXPLORE_RULES` |
| Microsoft Rewards 2026 US (5 pts/search, Gold up to 20 searches/day) | Counters are points | `POINTS_PER_SEARCH = 5`, `searchesLeft` conversion |
| Bing camera page (`camera.html` capture) | `.vs_sample_img_link[data-baseurl]` template with `%SBIPAGENAME%`, `%FORMCODE%`, `%SOURCE%`, `%IMAGEURL%` | `visualSearchUrlFrom` |
