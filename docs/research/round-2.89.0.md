# Research note — rewards-automator 2.89.0

Date: 2026-12-24 00:40 to 02:00 Central. Goal: find every way to earn
Microsoft Rewards points in 2026, check the real account against that list,
add what is missing and keep the panel simple. This note lists the live
checks, the 2026 ways to earn points one by one, what 2.89.0 changes and
what is still unverified.

## Live checks on the real account (2026-12-23 Bing day, 00:50 to 01:25 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.
The script under test was 2.88.0.

- **Dashboard.** `11,468 pts · today 427 · 200/200 · streak 110`,
  `daily set · done · 3/3 today`, `streak 110 days · kept today`,
  0 page errors. The search cap is 200 pts today (2x multiplier,
  5 pts a search, 40 searches).
- **Explore on Bing.** 4 done (40 pts: Bank smarter, Catch the show,
  Learn song lyrics, Drive your way) and 4 locked `unlocks tomorrow`
  (Take off soon, Park with ease, Send a smile, Stream your favorites).
  The locked cards carry the image ids `OMR.Flights.png`,
  `OMR.Airport_parking.png`, `OMR.Flower_Delivery.png`,
  `OMR.Streaming_services.png` and the text `Search on Bing to reserve
  airport parking at the best rates` and so on, so the existing
  `EXPLORE_RULES` (flight, parking, flower, streaming) pick the right
  search term when they unlock.
- **Keep earning.** 185/205 (10 cards done = 85 pts). The open 20 pts
  card is the banner `Make the new year yours`
  (`WW_BICNewYearWallpaperDec26_Activation_Banner`). The flyout variant
  `WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout` is complete.
- **Read to earn.** 30/30 done (app channel). **App check-in** done
  (`ra_dapi_checkin_v1 = 2026-12-23`).
- **/earn Quests.** 9 quests. The two 50 pts quests (`December trends to
  explore...`, `Make the most of December...`) have their next steps
  locked for 24 h. Open steps exist only on zero-point quests (Spotify
  playlists, Discord Nitro, Sea of Thieves, holiday movie, Explore with
  Bing). The Windows taskbar search box punch card (100 pts) is 4/4 done.
- **Goals.** 35 goals, 20 done. Pending: Daily Set Streak 5/7, Edge
  Browsing Streak 0/7 off (120 pts, needs Edge 30 min a day), Stamp bonus
  8/12 (1,000 pts), Streak bonus 6/10 (150 pts), 4 Explore cards unlock
  tomorrow, Default search engine 0/14 (350 pts), Xbox Game Pass Ultimate
  0/1, Gold with Xbox Mastercard 0/1.
- **Flyout JSON** (1,313,381 bytes): hidden offer
  `Impression_TodayInHistory_Offer` ("Today in History answer in Bing",
  20 pts, `hidden: True`, no hash, in the impression promotions list).
  The `/earn` banner variant (`hash e12c3830...`) answers
  `IsRewardsUser: false` on `reportactivity`; visiting its Bing search
  link and clicking the banner did not credit it (Keep earning stayed
  185/205, balance 11,468). The report endpoint works with a valid flyout
  hash (`07ac5428...` returned `ErrorCode 0 I_SUCCESS`, balance 11,468).
- **DAPI me** (45 promos): open point offers are only `level_info`, the
  check-in, `DailyCheckIn_Parent_PuzzleOffer` (1,000), the 4 locked
  Explore cards and the 12/24 and 12/25 daily set cards. All of them are
  handled by the script.

## The 2026 ways to earn points, one by one

| Way | What it pays | Script | Left today |
| --- | --- | --- | --- |
| Bing search (PC + mobile) | up to 200 pts a day on this account (2x cap, 5 pts a search, 40 searches) | yes, hidden frame | 0 |
| Daily set | 3 cards, 30 pts | yes | 0 |
| Explore on Bing | 10 pts a card, 4 a day | yes, right search term per card | 0 (4 unlock at midnight Pacific) |
| Keep earning cards | 5 to 15 pts a card | yes, app list + flyout report | 0 (the 20 pts banner is not claimable) |
| Read to earn | 30 pts a day (3 pts a call) | yes, app channel | 0 |
| Bing app check-in | 5 to 15 pts a day | yes | 0 |
| Punch cards and quests | 5 to 100 pts, steps open one a day | yes, server action + app quest | 0 (time gated) |
| Streaks, stamps, streak bonus | automatic, 100 to 1,000 pts | watches and keeps the streak | 0 |
| Monthly level bonus | 100 / 300 / 700 pts | reads it | 0 |
| Star bonus | up to 500 / 1,500 / 3,500 pts a month | reads it | 0 |
| Default search engine bonus | 50 / 150 / 350 pts | no | needs Bing as the browser default |
| Edge browsing streak | 120 pts a week | no | needs Edge open 30 min a day |
| Xbox / Game Pass quests | about 8,500 pts a month with Game Pass Ultimate | no | no Game Pass on this account |
| Bing Image Creator wallpaper banner | 20 pts | no | needs Image Creator + "Set as wallpaper" |
| Today in History | 20 pts | no | hidden impression promo, no hash |
| Visual Search / Outlook Explore | 5 to 100 pts | no | not offered on this account (`streakEnabled: False`) |

Every flow the script can do without a visible window is already in the
script. The points that are left need a real change on the PC (browser
default, Edge, wallpaper) or a paid plan (Game Pass), and the script must
not do those.

## What 2.89.0 changes

- **Simple mode: points left today pill.** Simple hides the Today block,
  so the `~613 pts left today` chip only showed in Advanced. A second
  small pill under the status shows `613 pts left today` in brass, the
  same color as the Advanced chip. It is hidden in Advanced, when nothing
  is left, when signed out and when the streak warning pill shows, so
  Simple keeps one pill at a time.
- **Render tool.** New metrics `leftStatShown`, `leftStat` and
  `leftStatTitle`; the main views check `613 pts left today` in Simple
  and hidden in Advanced, the 65 of 200 case checks `558 pts left today`
  and the streak risk case checks the pill is hidden.
- **Tests.** 6 new checks in `tests/round289.test.js` (offline only).

## Sources

- pointsharvest.com/blog/points-per-day/ and
  pointsharvest.com/blog/maximum-rewards-points/ (2026 Member/Silver/Gold
  overhaul: search cap 25/50/100 pts a day at 5 pts a search shared by PC
  and mobile; Daily Set 30 pts; 7-day streak = stamp, 12 stamps = 1,000
  pts; Star bonus up to 500/1,500/3,500; monthly level bonus
  100/300/700; default search bonus 50/150/350; Xbox/Game Pass about
  8,500 pts a month with Game Pass Ultimate).
- support.microsoft.com "How to earn Microsoft Rewards points".
- howpremium.com, macmyths.com, okirakusupport.com/rewards-beginner-guide-2026.
- purexbox.com five tips (Read to Earn 30 pts a day, search suggestions).
- TheNetsky/Microsoft-Rewards-Script v5.0.0 feature list (Daily Set,
  promotions, punchcards, bonus claims, desktop and mobile searches,
  Explore on Bing, Daily Check-In, Read to Earn, Visual Search, Edge
  browsing, streak progress, point reporting).
- vcfvct/ms-rewards-agent spec.md (click-only handler).
- Reddit and AVForums: the "Today in History" and "Cheers!" cards do not
  complete.

## Still unverified

- The 12/24 unlocks (4 Explore cards, 3 daily set cards) after midnight
  Pacific were not seen live yet.
- The banner and Today in History stay unclaimable by the script.

## 2.89.1 fix: duplicate Daily set chip (found in the new-day probe)

The 02:04 Central probe after the 12/24 reset showed a fake 4th Daily set
chip: `○ Upcoming sporting eventsSports events to watch: live, loud, `.
Root cause: the first dashboard card link has `rnoreward=1` in its href
and its text glues the points badge and the status word
(`...legendary.10Completed`). `dailySetCardsFromLinks` matched the same
link in the Daily set box (clean title) and again in the extra link list,
where `dailySetTitleOf` read the whole glued text as the title, so the id
differed and the card was added twice. The done mark also missed the glued
`10Completed` (`\bcompleted\b` needs a word boundary).
Fix: the extra loop skips an href that is already in the list,
`dailySetTitleOf` splits a glued points badge and status word, and the
done mark reads a status word glued to the badge. Live dashboard 12/24:
3 cards, all done, no fake chip.
