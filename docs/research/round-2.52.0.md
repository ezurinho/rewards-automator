# Research note — rewards-automator 2.52.0

Date: 2026-12-22. Goal: check 2.51.0 against the real site and find what else
the script is missing. This note lists what the 2026 Rewards site and the
community scripts do, what 2.52.0 changes, and what is still unverified.

## The 2026 Rewards site

- **Tiers and daily caps.** The 2026 program has three tiers: Member, Silver
  and Gold. The daily search cap is 25, 50 or 100 points (5, 10 or 20 searches
  at 5 points each). PC and mobile searches share the same cap. The Daily set
  is 30 points a day. The monthly level bonus is 100, 300 or 700 points. The
  Default Search Engine bonus is 50, 150 or 350 points. The Bing STAR bonus is
  up to 500, 1500 or 3500 points and is algorithmic: bot-like patterns reset
  it.
- **Streaks and stamps.** A 7-day streak on any activity gives a stamp. 12
  stamps give 1,000 points. The streaks are Bing Search, Daily Set, Edge
  browsing, Bing app check-in and Visual Search. The RSC payload carries one
  object per streak with `partner`, `activitiesCompleted`, `activitiesTotal`,
  `completedDays`, `currentDay`, `totalDays`, `isCurrentDayCompleted`,
  `isEnabled` and `dailyPoints[]`.
- **Tasks in three places.** The dashboard sections ("Get started with
  Rewards", no id, found by title text), the `/earn` quests section
  (`#quests`) and the `/earn` daily tasks (`#moreactivities`). The
  `#moreactivities` cards are external links that must be clicked: opening the
  URL directly credits 0. A punch card CTA only renders on the current
  unlockable cell, one step per 24 h.
- **Claim feature is gone on the new site.** `reportClaimAllPoints` was
  removed and `pointClaim` is always null in the new payload. The old claim
  code stays as a fallback for accounts that still show a claim card.
- **Server action.** The site reports activities with the Next.js server
  action `reportActivity(hash, activityType, { offerid, timezoneOffset })`.
  The action id is a 40+ hex string next to `reportActivity` in the JS chunks.
  The answer is `0:{"a":"$@1"}` then `1:true` (credited) or `1:false`.
- **Search credit.** A real Bing results page sends two same-origin requests
  by itself: `POST /rewardsapp/ncheader?ver=78994489&IID=SERP.5050&IG=<ig>&ajaxreq=1`
  with body `wb=1`, then
  `POST /rewardsapp/reportActivity?IG=<ig>&IID=SERP.5060&q=<q>&form=QBLH&ra=work&ajaxreq=`
  with body `url=<encoded search URL>`. 2.51.0 sent a different shape
  (`ver=88888888`, `IID=SERP.5047`, `wb=1;i=1;v=1`, `V=web`). 2.52.0 sends
  the same shape as the real page.

## Community scripts (2026-12)

- **yt2399 (greasyfork 588476).** Reads streaks from the RSC payload, finds
  quest parents from `/earn/quest/<id>`, `"id":"quest_<id>"` and `pcparent`
  ids, skips search-quota and claim children, reports the Visual Search
  activation offer (`visualsearch_streak_activation_v2`) through the server
  action before the camera flow, reports Explore on Bing cards through the
  server action first and then searches the card queries. Uses 120-180 s
  delays between searches.
- **HeSheng11414/microsoft-rewards-auto.** Lists the three task places, says
  `#moreactivities` cards must be clicked, one punch card step per 24 h, and
  the mobile app check-in cannot be done on the web.
- **PointsHarvest.** Reads live counters, uses long-tail human delays instead
  of a fixed interval, skips puzzles, quizzes and install prompts in More
  Activities, and searches until points stop growing.
- **simonDengx.** Reports that the Next.js server action can get a gateway
  500 ("It's not you, it's us") for some accounts, and that the claim feature
  is gone on the new site.

## What 2.52.0 changes

- **Streak chips.** `parseStreaksRsc` reads the streak objects from the RSC
  payload. `streakLabel` and `streakSummary` turn them into short chips:
  `✓ search 3/7 · ○ daily set 5/7 · ○ visual 1/7`. Advanced mode shows the row
  under the last run line. Simple hides it so the panel still fits 1440x900.
- **Stop when searches stop counting.** `creditMoved` compares the live
  numbers with the start of the run. `creditPending` counts credited searches
  with fresh numbers and no move. At 3 in a row `stopNoCredit` stops the run,
  closes the hidden worker, records the partial run and sets a 30 minute auto
  cooldown. `statusText` says `Searches are not counting now. Auto tries again
  at HH:MM.` in the warn color.
- **Explore on Bing activation.** `exploreOffersFromRsc` reads the Explore
  offers from the payload. `exploreOfferFor` matches a card to its offer by
  title. `tickExplore` reports the offer through `reportBonusOfferAction`
  first (stage `activate`), then opens the card and searches the mapped term.
- **Visual Search activation.** `visualActivationFromOffers` finds
  `visualsearch_streak_activation_v2` (or any visualsearch + activation id).
  `tickVisual` reports it once per day before the camera page. The Visual
  Search streak decides `visualSearchPending` when the payload has it.
- **Quests from links and ids.** `questsFromHtml` reads `/earn/quest/<id>`,
  `"id":"quest_<id>"` and `pcparent` ids with the title, points and done state
  from the text next to the link. `mergePunchCards` joins them with the offer
  list. `punchChildBlocked` now also skips a search step worth more than 1
  point and reward steps.
- **Search report shape.** `reportSearchCredit` sends the same two requests
  the real Bing results page sends.
- **Long-tail delay.** `delayForNext` puts 80% of the waits in the lower 60%
  of the Min/Max range and 20% in the top 40%. Every wait stays inside
  Min/Max.

## Live check (2026-12-22)

- The Chrome profile on the PC is signed out of Microsoft Rewards: the
  `rewards.bing.com` `webisession` cookie expired on 2026-12-20 and there are
  no `login.live.com` auth cookies. A headless copy of the profile on
  `https://rewards.bing.com/earn` redirects to `login.live.com`.
- Signed out, the real Bing search page loads with results and no captcha.
  With the userscript injected on a real Bing search page there are no page
  errors and the panel host is present. A work-tab run on real Bing navigated
  to the search and the real page sent its own `ncheader` and `reportActivity`
  requests (the shape 2.52.0 now copies).
- Still unverified live: the server action POST for this account (Daily set,
  More activities, Explore, Visual Search activation), the exact RSC field
  names for streaks, quests and the activation offer, and whether the extra
  search report is needed or only harmless. All of these come from community
  scripts and the 2.51.0 payload capture, not from a signed-in run.
