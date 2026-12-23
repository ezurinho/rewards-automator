# Research note — rewards-automator 2.70.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what 2.70.0 changes, and what is still
unverified.

## Live checks on the real account (2026-12-23, midday Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state at the start.** Balance 11,411 (the +5 seasonal discovery
  from 2.69.0 is in), 41 app promos, today 370, month 6,476, year 64,270,
  streak 110, stamps 8/12, streak bonus 6/10 (150 points), level bonus 700
  COMPLETE, DSE bonus 350 PENDING, Star bonus 50/3,500 COMPLETE, 6 of 2
  level-up actions, Daily set 3/3 done, Keep earning all done, read to earn
  30/30. Check-in: Bing 2/7 done, Sapphire app 2/7 done, Daily Set 0/3
  (`partner_dset_completed: False`, step 6), Edge off
  (`toggleDescription ...Deactivated`), Outlook off
  (`streakEnabled: False`), Visual Search off (`streakEnabled: False`,
  `isEnabled: False`). Search counter `WW_NewLevel3_search_PC`: 200/200,
  `originalmax` 100, `SearchMultiplier` 2, 5 points per search (the 2x
  perk doubles the daily cap).
- **The Explore on Bing cards at the start.** 8 cards: 1 done (`Bank
  smarter`), 3 open and unlocked (`Catch the show`, `Learn song lyrics`,
  `Drive your way`), 4 locked (`Take off soon`, `Park with ease`, `Send a
  smile`, `Stream your favorites`). None of the 3 open cards had
  `isInProgress` true: the script had not completed them today.
- **The `/earn` card texts (RSC).**
  - `Catch the show` — "Search on Bing to find tickets for concerts near you"
    (hint `Find tickets`, `ENUS_concerttickets_exploreonbing_activation_Evergreen`).
  - `Learn song lyrics` — "Search on Bing for the lyrics of your favorite
    song" (hint `Find lyrics`, `ENUS_lyrics_exploreonbing_activation_Evergreen`).
  - `Drive your way` — "Search on Bing to book rental cars for your next
    adventure" (hint `Find rentals`, `ENUS_rentalcars_exploreonbing_activation_Evergreen`).
  - The other 5: "book affordable flights for your next trip" (hint `Find
    airline tickets`), "reserve airport parking at the best rates" (`Find
    airport parking`), "fast and fresh flower delivery options" (`Find
    flower delivery`), "find the best streaming platforms and bundles"
    (`Compare streaming plans`), "compare checking and savings account
    options" (`Compare accounts`).
- **What the 2.69.0 rules gave for the 3 open cards (run on the live text).**
  - `Catch the show` → `concert tickets near me` (key `concert`: the old
    concert rule tied the show rule at 2 words and came first in the list).
  - `Learn song lyrics` → `popular song lyrics` (key `lyrics`).
  - `Drive your way` → `deals on cars` (key `car`: the old car rule).
- **Live probe 1: `Drive your way` with `rental cars near me`.** Report the
  card through `POST https://www.bing.com/msrewards/api/v1/reportactivity`
  with the flyout hash (`ErrorCode: 0`), open the card destination
  (`https://www.bing.com/?form=ML2PCR...&rwAutoFlyout=exb`), wait 5 s,
  search `rental cars near me` (`form=QBLH`), wait 6.5 s: the card went
  `progress: 10`, `complete: True`, `State: Complete`; balance 11,411 →
  11,421 (+10).
- **Live probe 2: `Learn song lyrics` with `lyrics to your favorite songs`.**
  Same flow: the card stayed at `progress: 0`, `complete: False`,
  `isInProgress: True`; balance stayed 11,421. That term does not pay.
- **Live probe 3: `Learn song lyrics` again with `lyrics of Shape of You`.**
  Report + card page + search again: the card went `progress: 10`,
  `complete: True`; balance 11,421 → 11,431 (+10). A card that stayed open
  after a miss can still be claimed the same day.
- **Live probe 4: `Catch the show` with `shows near me`.** Same flow: the
  card went `progress: 10`, `complete: True`; balance 11,431 → 11,441 (+10).

## Web research

- **The community list of Explore terms.** The r/MicrosoftRewards post
  "Complete List of All 40 (41) Explore on Bing Activity Search Terms"
  (u/Tiny_Improvement3483, snapshot 6/16/26) lists the term for each card:
  `Catch the show` – "Shows near me"; `Drive your way` – "rental cars near
  me"; `Learn Song Lyrics` – "Bing Lyrics [Song Name]"; `Hit the road` –
  "deals on cars"; `Bank smarter` – "Checking account options"; `Send a
  smile` – "Flower delivery options"; `Stream your favorites` – "Latest
  Streaming Platforms"; `Take off soon` – "Affordable flights to
  [country/city]"; `Park with ease` – "Airport parking"; `Check options` –
  "Internet plans near me"; `Freshen up your routine` – "Haircare Products";
  `Feeling symptoms?` – "Symptoms of [symptoms]"; and so on. The list warns
  some cards have alternate versions.
- **Japanese Rewards blog (okiraku).** For `Learn song lyrics` the working
  search was a song plus "lyrics" (for example `billy joel just the way you
  are lyrics`); `lyrics to your favorite songs` worked for some accounts
  (it did not pay on this one). For `Drive your way` the hint is "Rent a
  car"; the search was a rental car term.
- **amit/Bing_Rewards userscript (OpenUserJS).** Its lyrics search builds
  `<verb> <song>` from a song list ("lyrics of Shape of You", "song lyrics
  for ...", "words to ..."), which matches the live result above.
- **Discord Nitro quest (Central Xbox, 12/14/26).** 3 free months of Nitro:
  search on Bing on 5 different days (24 h apart) and install the Microsoft
  Rewards app, sign in and complete any activity there. The promo runs to
  3 Nov 2027. The app step stays manual.
- **"Go for it! 100 points a day" is back for some accounts (okiraku,
  12/14/26).** Not on this account; the flyout shows no such card.
- **The 2x search perk.** A comment on the okiraku blog: activating the
  "2x Bing search" perk doubled the search points (60 → 120) and the daily
  cap. This account has `SearchMultiplier: 2` with max 200 (originalmax
  100), so the perk is already active.

## What 2.70.0 changes

- **The Explore on Bing rules use the real terms (`EXPLORE_RULES`,
  `exploreQueryFor`).**
  - New `rental` rule before `car`: words `rental`, `rental car`,
    `rental cars`, `rent a car`, `book rental`, `drive your way` → `rental
    cars near me`. The `car` rule keeps `deals on cars` for `Hit the road`
    (words added: `hit the road`, `deals on cars`).
  - The `show` rule words add `tickets for concerts` and `catch the show`,
    so `Catch the show` maps to `shows near me` (not the concert rule).
  - The `lyrics` rule asks for a song: `lyrics of Shape of You`.
  - The `health` rule reads the plural `symptoms` (`Feeling symptoms?`).
- **A second term when the first search does not pay (`EXPLORE_ALTS`,
  `exploreAltFor`, `tickExplore`).** A second term per key: `rental` → `rent
  a car`, `lyrics` → `Bing Lyrics Shape of You`, `show` → `concert tickets
  near me`. A new card stores `alt` and `retried: false`. When the verify
  step still sees the card open and the card was not retried yet, the worker
  reports the card again, opens the card page and searches the second term
  once. A second miss marks the card tried for the day, as before.
- **Tests:** 450 checks (5 new in `tests/round270.test.js`). Offline only.
  The 2.59.0 pins for the 3 changed cards are updated.

## Still unverified / next

- **The second terms.** `rent a car`, `Bing Lyrics Shape of You` and
  `concert tickets near me` are fallbacks for a failed first search; they
  were not tested live (the first terms paid on the first try).
- **The locked Explore cards.** `Take off soon` (`cheap flights to new
  york`), `Park with ease` (`airport parking`), `Send a smile` (`flower
  delivery options`) and `Stream your favorites` (`latest streaming
  platforms`) stay untested live until they unlock.
- **The "Go for it! 100 points a day" task.** Not on this account.
- **The Discord Nitro quest's search step.** The quest needs Bing searches
  on 5 different days; whether the script's HTTP searches count is not
  confirmed.
- **The monthly bonus claim on the 1st.** Not checked on the 1st.
- **The Daily Set check-in partner.** Today the cards were done (3/3) while
  the partner showed 0/3 (`partner_dset_completed: False`), likely from an
  older script version's app claim. No second chance was found to mark it.
- **The Visual Search streak.** The check-in partner says `streakEnabled:
  False` and `isEnabled: False` on this account now, so the goal shows
  `off`.
