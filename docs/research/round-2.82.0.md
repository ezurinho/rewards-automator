# Research note — rewards-automator 2.82.0

Date: 2026-12-23 (about 16:00 to 17:00 Central). Goal: keep improving the
script with real fixes and useful features, keep auto invisible and the UI
simple. This note lists what was checked live on the real account, what the
community sources say, what 2.82.0 changes, and what is still unverified.

## Live checks on the real account (2026-12-23, about 16:00 to 17:00 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.
The script under test was 2.81.0 (the version before this round).

- **Account state.** Balance 11,453, today 412, search 200/200, streak 110,
  Daily set 12/23 3/3 done, tomorrow 3 cards 50 pts. Same flyout as 2.81.0:
  level `newLevel3`, `SearchMultiplier` 2, Star bonus 50/3,500 COMPLETE,
  level bonus 700 COMPLETE, default search bonus 350 PENDING, streak
  protection used up for 2026, daily check-in 8/12 stamps.
- **Dashboard (`rewards.bing.com`) with 2.81.0.** Stats
  `11,453 pts · today 412 · 200/200 · streak 110 · offers 2,050`, goal name
  `Amazon.com Gift Card`, daily chips `✓ ✓ ✓` with tooltips
  `Upcoming live music events · done` (no points). Two bugs showed up:
  - **`offers 2,050`.** `section#offers` on the 2026 dashboard is the
    "Your perks" box: the container card (`Your perks`, `The $2,000,000 USD
    Total Prize Drop is on NOW. Get a free entry.`) plus three
    `react-aria-Disclosure` cards: `Up to 3,500 Points` `Bing Star bonus`
    `Earned last month: 50/3,500` (the comma was misread as `500`),
    `700 Points` `Monthly level up bonus` `Earned last month: 700/700`,
    `350 Points` `Default search bonus` `Earned last month: Pending`.
    `readOffers()` summed `500 + 500 + 700 + 350 = 2,050`.
  - **Goal name `Amazon.com Gift Card`.** The `/redeem` page goal card
    (`RedeemGoalCard`, SKU `000800000064`) says `Amazon.com Gift Card`,
    while the flyout catalog says `$10 Amazon.com Gift Card` for the same
    SKU. The Bing page showed the catalog title, the dashboard and `/earn`
    showed the short one.
  - **Chip tooltips without points.** The 2026 dashboard card badge is
    `<p class="text-metadata text-fgCtrlOnImage">10</p>`, and
    `dailySetCardsFromLinks` only read `text-caption1Stronger` /
    `caption1`, so the chip tooltip was `Upcoming live music events · done`
    while `/earn` and Bing said `· +10 pts · done`.
- **`/earn` with 2.81.0.** Stats
  `11,453 pts · today 412 · 200/200 · streak 110 · offers 100`. The
  `offers 100` came from `#moreactivities a[data-rac]` (18 cards summed:
  30 + 10 + 30 + 30 + 900 ... at read time). The 46 goals (23 done) are the
  page's own two sections: the RSC streak cards (Bing Search Streak 2/7,
  Daily Set Streak 5/7, Edge Browsing Streak 0/7 off, Bing App Streak 2/7,
  Streak bonus 6/10) and the flyout level tasks (Complete the Daily Set for
  7 days in a row 5/7, Search with Bing for 7 days in a row 2/7, Check in
  to Bing app 2/7, Set Bing as your default search engine for 14 days 0/14,
  Get XBOX Game Pass Ultimate 0/1, Get Gold with Xbox Mastercard 0/1), not
  duplicates. December missions `December trends to explore…` 1/5 50 pts
  and `Make the most of December…` 1/4 50 pts are quests with open links
  (the punch card flow takes them). `Make the new year yours` +20
  (`WW_BICNewYearWallpaperDec26_Activation_Banner`) is `isPromotional:
  true` in the `/earn` RSC, so `bonusOfferBase` skips it by design (2.46.0).
- **`/redeem` with 2.81.0.** Stats
  `11,453 pts · today 412 · 200/200 · streak 500`. The page text has
  `Sweepstakes: Xbox Series X 500 pts`, and the streak regex
  `(?:streak|racha|série|serie)[^\d]{0,12}(\d{1,4})` matched `Serie` inside
  `Series` and read `500`. The API is 401 on `/redeem` and the flyout says
  `streakCount 110`. The goal name was `Amazon.com Gift Card` (same as the
  dashboard).
- **Fresh Bing page with 2.81.0.** Stats
  `11,453 pts · today 412 · 200/200 · streak 110`, goal
  `$10 Amazon.com Gift Card`, chips `✓ search 2/7 ... ✱ 2x search cap`, no
  page errors. This page was already right after 2.81.0.
- **Dashboard with the first 2.82.0 build.** Stats
  `11,453 pts · today 412 · 200/200 · streak 110` (no fake offers), chips
  `Upcoming live music events · +10 pts · done`, but the goal name was still
  `Amazon.com Gift Card`. A storage probe showed why: the saved goal was
  `{"kind":"reward","id":"/redeem/sku/000800000064","title":"Amazon.com Gift
  Card","points":13000,"auto":true}` (auto-picked from the `/redeem` page
  catalog, whose ids are hrefs), while the flyout catalog that replaced it
  uses the bare SKU `000800000064`. `catalogSku` / `catalogHit` now match
  both, and the live check after the fix reads `$10 Amazon.com Gift Card` on
  the dashboard, `/redeem`, `/earn` and Bing.
- **Outlook web probe.** `https://outlook.live.com/calendar/0/view/month`
  redirects to a microsoft.com marketing page (not signed in / deeplink),
  and no Rewards icon is reachable. The "Explore on Outlook" 30 pts/day
  task (New Outlook title bar / Outlook web calendar) is not implementable
  or verifiable in this headless setup, so it is not in 2.82.0.

## Web sources checked

- **TheNetsky v5 README** (the main community script): daily set,
  promotions, punch cards, bonus-point claims, desktop/mobile searches,
  Explore on Bing, Daily Check-In, Read to Earn, optional Visual Search and
  background Edge browsing, streak progress, API streak protection,
  verified point reporting, scheduled runs, notifications, Control API.
  Nothing new missing from our script except the Outlook task above.
- **maephisto666/MS-Rewards-Farmer**: monthly quest and app weekly quest
  via the app user agent (already in 2.72.0).
- **Windows Latest (2026-11-08) "Explore on Outlook"**: 3 x 10 pts/day in
  the New Outlook title bar. Not reachable here (see above).
- **okirakusupport diary 61/62 + extra**: bonus searches
  (`本気で！1日100ポイントゲット`) back for some users on Dec 14, `Bing検索2倍`
  (the 2x search cap, already shown as a chip), Christmas profile
  decoration 5 pts. None of these are on this account today.
- **coretutor.blog (2026-12-06)**: the Edge 20-pt bonus is gone and the
  More Activities tiles are reduced. Matches the account (Edge streak off,
  most More activities done or 0 pts).
- **disfrutaxbox (2026-12-02)**: December mission 5 activities 50 pts,
  24 h apart, ends 12/31 (the quest flow handles the steps).
- **thefreepoints (2026-12-08)**: Explore on Outlook 30 pts/day.
- **centralxbox**: Discord Nitro 3 months quest (zero-point quest, already
  taken by the punch card flow).
- **ke-ma.net**: sweepstakes entries (the `Sweepstakes: Xbox Series X 500
  pts` text that caused the streak bug).

## What 2.82.0 changes

- **Streak regex needs a whole word.** Both forms now end with `\b`:
  `(\d{1,4})\s*(?:day|days|día|días|jour|jours|tag|tage)\s*(?:streak|racha|série|serie)\b`
  and `(?:streak|racha|série|serie)\b[^\d]{0,12}(\d{1,4})`. `Series` no
  longer matches `serie`, so `/redeem` shows `streak 110`. The word list matches
  English, Spanish, French and German page text on purpose: it reads the page,
  it is not copy.
- **`readOffers()` reads only real offer cards.** Selector
  `section#offers [class*="min-h-22"], section#offers .react-aria-Disclosure`
  (the `#moreactivities a[data-rac]` source is gone), cards matching
  `earned last month|your perks|bing star bonus|monthly level up bonus|default search bonus|total prize drop|sweepstakes|bonus entries`
  are skipped, and the number regex reads commas (`[\d,]{1,7}`) with
  `toInt`, summing only values above zero. The stats line has no fake
  `offers` number on the dashboard or `/earn`.
- **`goalTitleLive(goal)`.** For a reward goal with an id, when the catalog
  has the same id with a different title, the goal box shows the catalog
  title (`$10 Amazon.com Gift Card`). `paintGoal` uses it.
- **`catalogSku(id)` / `catalogHit(id)`.** On the dashboard the first
  catalog is the `/redeem` page list, whose ids are the full href
  (`/redeem/sku/000800000064?section=shop`), so the auto-picked goal saved
  that href as its id. The flyout catalog (346 items) then replaces the
  list with bare SKUs (`000800000064`), and the goal no longer matched any
  item: the title stayed `Amazon.com Gift Card` and the live price lookup
  missed. `catalogSku` strips the path and query (`/sku/<id>` -> `<id>`),
  and `catalogHit` matches the exact id first, then the SKU. `goalTitleLive`
  and `goalPointsLive` use it, so the dashboard goal reads
  `$10 Amazon.com Gift Card` and follows the live price.
- **Dashboard Daily set badge.** `dailySetCardsFromLinks` badge selector
  adds `[class*="text-metadata"]`, so the card points come from the 2026
  badge and the chip tooltip reads `Upcoming live music events · +10 pts · done`.

## Still unverified / next

- Whether the 4 locked Explore cards unlock on 12/24 and credit with the
  mapped terms.
- Whether the monthly punch card step 2 (2 x 50 pts) unlocks on 12/24.
- Whether the weekly app quest Thursday step (`pcchild6`) opens on 12/24.
- Streak protection auto turn-on cannot be tested live until 1/1/2027
  (used up for 2026).
- Daily surprise gift box, 100-searches task, bonus searches task,
  Christmas profile decoration 5-pt bonus, Outlook "Explore on Outlook"
  30 pts/day: not on this account / not reachable.
