# Round 2.93.0 research: new Rewards bonuses, the weekly summary and the CSV export

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 2.93.0 changes: a simple weekly summary in Simple (points of the week, best
day, streak), an export CSV button for the points history, and a fresh check of
the new Microsoft Rewards bonuses (November and December 2026) to add the ones
that apply.

## 1. New Microsoft Rewards bonuses (November and December 2026)

| Bonus | What it pays | Where | Applies here? |
|---|---|---|---|
| Explore on Outlook | 3 tasks a day, 10 pts each (30 pts a day, up to about 900 a month) | New Outlook on Windows 11 (Rewards icon in the title bar) or the Outlook web calendar (rewards icon, three boxes) | No. The live flyout has 68 promos and none is an Outlook promo; the Outlook streak partner is off on this account (`streakEnabled: False`); the script runs on Bing and Rewards pages only, and the Outlook web probe redirected to the marketing page (no Outlook web session in the saved cookies). |
| December quests | 50 pts each, steps open one a day (24 h apart) | `/earn` quests | Yes, already handled. The live account shows `December trends to explore` 2/5, `Make the most of December` 2/4, `Your holiday movie night is on us` 1/3, `It's on us: 3-month trial of Discord Nitro` 2/4, `Spotify playlists on the house` 2/6, `Sea of Thieves` 1/4, `Exploring with Microsoft Edge and Bing` 2/4. The quest flow (server action + app quest) does the open step each day. |
| Rewards App weekly Exclusive Quest | 8 steps, 10 pts each (one step opens each day, Sunday to Saturday) | Rewards app punch card, also on `/earn` | Yes, already handled. The script reads the quest with the desktop app user agent (`MSRewards/Desktop`) and reports the step of the day (2.72.0). The live account shows 3/8 today. |
| Total Prize Drop sweepstakes | Bonus entries (searches 7 days in a row = 10 entries, share = up to 20, redeem 2,000 to 20,000 pts = 7 to 60 entries), instant win needs Bing as the default search engine | Sweepstakes banners and the redeem catalog | No points. The best value list keeps ignoring sweepstakes (no guaranteed value), and the instant win needs Bing as the default search engine (not allowed on this PC). |
| Bing Image Creator New Year wallpaper (`Make the new year yours`) | 20 pts, one time | Flyout HVA card (`WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout`) | No. It needs the Image Creator page and "Set as wallpaper" (changes the desktop wallpaper, not allowed). The live card is already complete. |
| Microsoft 365 Personal 3 months free | 3 months of Microsoft 365 | Edge + Bing Rewards offer (35 qualifying searches, 5 a day) | No. It needs Edge and Bing as the default browser (not allowed). |
| Search for Microsoft products to earn 1,000 points | 1,000 pts puzzle piece | Dashboard bonus tile (click it, then search Microsoft products) | Not on the account now. If it shows up as a urlreward card or a punch card, the More activities and punch card flows already click it and search. |
| Yearly redemption cap split | Rule change, not a bonus: 550,000 pts a year on third-party rewards and 1,550,000 pts on Microsoft products (Services Agreement of 2026-07-30, effective 2026-09-30) | Redeem | No code change. The panel reads the live catalog and the live balance. |

The live flyout check (2026-12-24, 68 promotions) found no new claimable point
promo beyond what the script already handles: the December banners
(`Points = a movie night`, `Unwrap a holiday movie on us`, `Unwrap a holiday
movie`, `Microsoft Unlocked`, `Doppelmode is twice the fun`, `Your EPL December
guide`, `Dress to impress`, `Microsoft Cashback`, `You've earned a badge!`,
`Turn referrals into Rewards`, `Give your screen MVP status`) all have
`max 0` (no points), the three Total Prize Drop banners have `max 0`, and the
only new card with points is the wallpaper HVA card (20 pts, complete).

If Microsoft ever adds an Outlook promo to the flyout as a normal `urlreward`
card with points, `flyoutMoreOffers` picks it up (no filter excludes
`outlook`) and reports it with its hash like any Keep earning card. A test in
`tests/round293.test.js` pins that.

## 2. The simple weekly summary

Simple already had two small lines: `this week +840 pts` (2.90.0) and
`best value: ...`. The best day was only in the tooltip and the streak was in
the `120 pts earned today · streak 110 days` pill (2.88.0). The brief asks for
a simple weekly summary with the points of the week, the best day and the
streak in one place.

2.93.0 turns the week line into a small card in Simple:

```
this week +840 pts
best day 180 pts · 12/15   streak 110 days   [export CSV]
```

- `weekSummary(history, today, streak)` is a pure function: it returns the
  week points (`weekPts`), the best day of the last 7 days (`historySummary`)
  and the streak days with the at-risk flag (`streakInfo`). Null when there is
  no week data and no streak.
- The streak value turns warn when the day is close to its end and the streak
  is at risk (the same rule as the risk pill).
- Advanced keeps the 7-day strip and the Points history block; the weekly
  summary card is hidden there (`.card[data-ui="advanced"] .weekline`).

## 3. Export the history to CSV

The Points history block in Advanced now has an `export CSV` button, and the
Simple weekly summary card has the same button in its row.

- `historyCsv(history)` returns one row per recorded day, oldest first:
  `date,earned,points,lifetime,today`. `earned` uses the same rule as
  `dayEarned` (the day's own figure when it is above zero, else the lifetime or
  balance gain over the previous recorded day). Missing values are empty cells.
  Lines end with CRLF and the file ends with a newline.
- `historyCsvName(today)` gives `rewards-history-YYYY-MM-DD.csv`.
- `downloadTextFile(name, text, mime)` builds a Blob, clicks a hidden `<a
  download>` and revokes the URL after 1.5 s. No new tab, no window.
- The file starts with a UTF-8 BOM so Excel opens it cleanly.
- If the browser blocks the download, `exportHistoryCsv` copies the CSV to the
  clipboard instead. The button text shows `saved`, `copied` or `failed` for
  1.8 s.

## 4. Sources

- Windows Latest, "Microsoft is begging you to ditch Outlook Classic, and now
  it's handing out Rewards points to try New Outlook on Windows 11"
  (2026-11-08):
  https://www.windowslatest.com/2026/11/08/microsoft-is-begging-you-to-ditch-outlook-classic-and-now-its-handing-out-rewards-points-to-try-new-outlook-on-windows-11/
- The Free Points, "Earn 900 More Monthly Microsoft Reward Points Through
  Explore on Outlook" (2026-12-08):
  https://thefreepoints.com/blog/earn-900-more-monthly-microsoft-reward-points-through-explore-on-outlook/
- 9to5Windows, "Microsoft hands out Outlook Rewards points to lure users to
  New Outlook" (2026-11-18):
  https://9to5windows.com/microsoft-outlook-rewards-points-new-outlook/
- DisfrutaXbox, "Gana +50 puntos de Microsoft rewards haciendo las actividades
  extra de diciembre 2026" (2026-12-02):
  https://www.disfrutaxbox.com/2026/12/gana-50-puntos-de-microsoft-rewards.html
- TheNetsky/Microsoft-Rewards-Script issue #636, "Add support for Rewards App
  weekly Exclusive Quest" (2026-11-23):
  https://github.com/TheNetsky/Microsoft-Rewards-Script/issues/636
- Microsoft Rewards Total Prize Drop FAQs (2026-11-03 to 2027-01-15):
  https://promos.microsoftrewards.com/US/en/IW/16/faqs
- Slickdeals, "Bing Rewards YMMV: Get 3 months of Microsoft 365 Personal Free
  with qualify activities" (2026-12-23):
  https://slickdeals.net/f/20581554-bing-rewards-ymmv-get-3-months-of-microsoft-365-personal-free-with-qualify-activities
- Microsoft Q&A, "HOW TO SEARCH FOR MICROSOFT PRODUCTS TO EARN 1000 points"
  (2026-03-25):
  https://learn.microsoft.com/en-us/answers/questions/5836425/how-to-search-for-microsoft-products-to-earn-1000
- Fine Print Doctor, "Microsoft Rewards: No Sign-Up Bonus, 5,000 Points Is $5"
  (2026-09-18, yearly redemption cap split):
  https://fineprintdoctor.com/microsoft-rewards
- Microsoft Support, "How to earn Microsoft Rewards points":
  https://support.microsoft.com/en-us/accounts-billing/rewards/how-to-earn-microsoft-rewards-points
- Live account check (2026-12-24): flyout 68 promos, dashboard 31 goals,
  `/earn` 45 goals, 8 quests open, 0 page errors.

## 5. Still unverified

- Explore on Outlook on a real Outlook web session (the saved cookies do not
  sign in to Outlook web; the probe landed on the marketing page).
- The CSV download in a real Tampermonkey session (the render check clicks the
  button in headless Chrome and reads the downloaded file).
