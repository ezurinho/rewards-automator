# Research note — rewards-automator 2.71.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what the community sources say, what 2.71.0
changes, and what is still unverified.

## Live checks on the real account (2026-12-23, morning Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state at the start.** Balance 11,441 (the 3 Explore cards from
  2.70.0 are in: rental 11,411 → 11,421, lyrics → 11,431, show → 11,441).
  Search counter is used up (200/200, 5 points per search, the 2x perk is
  active), `pointsLeftToday` 0, `searchesLeft` 0, `searchPointsLeft` 0 with
  the fresh flyout (`flyout-271.json`).
- **Check-in partners.** Bing 2/7 done, Sapphire app 2/7 done, Daily Set
  0/3 (`partner_dset_completed: False`), Edge off, Outlook off, Visual
  Search off (`streakEnabled: False`, `isEnabled: False`).
- **The Explore on Bing cards.** 8 cards: 4 done (`Bank smarter`, `Catch
  the show`, `Learn song lyrics`, `Drive your way`) and 4 locked (`Take off
  soon`, `Park with ease`, `Send a smile`, `Stream your favorites`). The 4
  locked cards unlock tomorrow (Dec 24).
- **The 4 locked card texts (live `/earn` RSC).**
  - `Take off soon` — "Search on Bing to book affordable flights for your
    next trip" (image `OMR.Flights.png`).
  - `Park with ease` — "Search on Bing to reserve airport parking at the
    best rates" (`OMR.Airport_parking.png`).
  - `Send a smile` — "Search on Bing for fast and fresh flower delivery
    options" (`OMR.Flower_Delivery.png`).
  - `Stream your favorites` — "Search on Bing to find the best streaming
    platforms and bundles" (`OMR.Streaming_services.png`).
  - Run through the 2.70.0 `exploreQueryFor` rules, these 4 give:
    `affordable flights to new york` → flight, `airport parking` →
    parking, `flower delivery options` → flower, `latest streaming
    platforms` → streaming. The 3 other rules match more words, so the
    right rule wins.
- **The `/earn` page goals (`readEarnGoals`, live DOM read).** 40 goals:
  Streaks 5 (Stamp bonus 8/12 pending, Bing Search Streak 2/7 done, Daily
  Set Streak 5/7 pending, Edge Browsing Streak pending → shown off by the
  check-in partner, Bing App Streak 2/7 done), Explore on Bing 8 (4 done, 4
  locked), Level up 6 (0-point tasks: Daily Set 7 days 5/7, Search 7 days
  2/7, Bing app check-in 7 days 2/7, DSE 14 days 0/14, Xbox Game Pass, Gold
  with Xbox Mastercard), Quests 9 (6 zero-point quests pending: Spotify
  playlists 1/6, Discord Nitro 1/4, Sea of Thieves 1/4, Exploring with
  Edge and Bing 1/4, Rewards App weekly Exclusive Quest 0/8, Holiday movie
  night 1/3; 1 done: the 100-point taskbar quest 4/4; 2 monthly punch
  cards pending: `December trends to explore` 50 pts 1/5 and `Make the
  most of December` 50 pts 1/4), Keep earning 12 (all done).
- **Merged with the flyout goals.** 48 goals, no duplicates: Streaks 9
  (adds Streak bonus 6/10 150 pts, Outlook off, Visual Search off), Level up
  9 (adds Level bonus 700 done, DSE bonus 350 pending, Star bonus 50/3500
  done), Quests 9, Keep earning 12, Explore 8, plus the Daily set 3/3 line
  and `Level up activities 6/2` done at the very end of the list.
- **The two bugs the live data showed.**
  - `dayWorkLeft` did not skip the `Quests` group, so the 8 pending Quests
    goals (6 quests + 2 monthly punch cards) always counted as "work left
    today" on `/earn`. The status line said `Still to do: Spotify playlists
    on the house, ...`, `dayDoneToday` was never true on `/earn`, and
    `autoStartPlan` saw `workLeft` true after a finished day.
  - The `Level up activities` goal was pushed at the end of the list (after
    Keep earning), so the panel rendered a second `Level up` header at the
    bottom.
- **The `/earn` RSC offers.** 53 offers, 9 `pcparent` punch cards, all with
  0 points from the page payload and 0 `pcchild` offers. The children live
  only on the quest pages (`/earn/quest/<parent>`); `completePunchCardsRsc`
  already reads them since 2.67.0.
- **The Discord Nitro quest page.** Offer
  `WW_pcchild2_urlreward_DiscordNitro3M_punchcard`: "Make every search
  count — Search on Bing for 5 of 7 days. 1/5. (Searches must be at least
  24 hours apart.)" The search step went 0/5 → 1/5 during the day (regular
  searches count); the 24-hour rule stops a same-day test.
- **Explore terms.** The r/MicrosoftRewards list of 41 terms (snapshot
  6/16/26) gives: `Take off soon` → "Affordable flights to [country/city]",
  `Plan a quick getaway` → "flights to [country/city]", `Send a smile` →
  "Flower delivery options", `Stream your favorites` → "Latest Streaming
  Platforms", `Park with ease` → "Airport parking". The old flight rule
  searched `cheap flights to new york`: it carries "flights to new york"
  but not "affordable flights" (2.70.0 showed the exact term matters).
- **Other sources.** Central Xbox (12/14/26): the Discord Nitro 3-month
  trial quest needs Bing searches on 5 different days (24 h apart) and the
  Rewards app with one activity; runs to 3 Nov 2027. okiraku (12/14/26):
  "Go for it! 100 points a day" is back for some accounts (not this one).
  TheNetsky/Microsoft-Rewards-Script README (multi-account, proxies,
  human-like pacing, webhooks, mobile+desktop search, read-to-earn, daily
  check-in): the parts that fit a single account in one browser are already
  in the script.

## What 2.71.0 changes

- **The Quests group is not "work left today" anymore (`dayWorkLeft`).**
  Pending goals in the `Quests` group are skipped, like streaks, level
  tasks and Keep earning cards: the multi-day quests and the monthly punch
  cards are not work a run can finish today. On `/earn` a finished day now
  says `Done for today. Next run starts after reset.`, the status line no
  longer lists quests, and auto stops after a finished day.
- **The flight cards use the community term (`EXPLORE_RULES`,
  `EXPLORE_ALTS`).** The `flight` rule now searches `affordable flights to
  new york` (the community term for `Take off soon`), which still carries
  `flights to new york` for `Plan a quick getaway`. `EXPLORE_ALTS.flight` is
  the old `cheap flights to new york` as the second try.
- **The Level up activities goal sits in the Level up group
  (`goalsForDisplay`).** It joins the other Level up goals (same pattern as
  the Level bonus and the Star bonus) instead of the end of the list, so
  the panel shows one `Level up` group.
- **Tests:** 454 checks (4 new in `tests/round271.test.js`). Offline only.
  The 2.51.0 and 2.70.0 flight term pins are updated on purpose.

## Still unverified / next

- **The `affordable flights to new york` term.** `Take off soon` unlocks
  tomorrow (Dec 24); the locked card cannot be searched today.
- **The `cheap flights to new york` second term.** Only used when the first
  search does not pay.
- **The other second terms (2.70.0).** `rent a car`, `Bing Lyrics Shape of
  You`, `concert tickets near me` were not tested live (the first terms
  paid).
- **The Discord Nitro quest's search step.** The quest needs Bing searches
  on 5 different days; whether the script's HTTP searches count every day
  is not confirmed yet.
- **The monthly bonus claim on the 1st.** Not checked on the 1st.
- **The Daily Set check-in partner.** Today the cards were done (3/3) while
  the partner showed 0/3 (`partner_dset_completed: False`). No second
  chance was found to mark it.
- **The Visual Search streak.** The check-in partner says `streakEnabled:
  False` and `isEnabled: False` on this account now, so the goal shows
  `off`.
- **The "Go for it! 100 points a day" task.** Not on this account.
