# Research note — rewards-automator 2.55.0

Date: 2026-12-22. Goal: find what rewards-automator still misses in the 2026
Rewards program and fix it. This note lists the research, what 2.55.0
changes, and what is still unverified.

## The 2026 Rewards program

- **Three levels: Member, Silver, Gold.** Level 1 and Level 2 are gone.
  Silver needs 500 points in the month; Gold needs 750 points plus two
  level-up activities. The level is re-earned every month.
- **Daily search caps by level: 25 / 50 / 100 points** (Member / Silver /
  Gold) at 5 points a search. PC and mobile share one cap now.
- **Monthly bonuses:** level bonus, default search engine bonus and the
  Bing STAR bonus (up to 500 / 1,500 / 3,500 points by level). They must be
  claimed before they expire.
- **Streaks and stamps:** a 7-day streak on any activity earns a stamp;
  12 stamps pay a 1,000-point bonus. Streak protection covers missed days.
- **Sources:** Microsoft Support "About Microsoft Rewards status levels",
  pointsharvest.com "Microsoft Rewards' 2026 Overhaul" (2026-07-20),
  Thurrott (2026-04-17), TrueAchievements (2025-12-01).

## Community scripts (2026-12)

- **yt2399 (greasyfork 588476).** Uses Bing's kblob endpoint for a real
  Visual Search: POST `https://www.bing.com/images/kblob?iss=sbi&form=SBIHMP&
  sbisrc=UrlPaste&vsimg=<image>&imgurl=<image>` with a multipart body
  (`cbir=sbi`, `imageBin`, `imgurl`), then reads `redirectUrl` (it carries a
  `bcid`) and opens that URL. Also reads streaks, quests and action ids from
  the RSC payload.
- **gf590121 (Get Microsoft Rewards).** Reads the level from
  `userStatus.levelInfo.activeLevel` (or `userStatus.level`), maps
  Gold/Silver/Member and newLevel1/2/3, and skips cards that need a higher
  level (`locked_levelN`, `unlockCriteria: newLevel...`,
  `exclusiveLockedFeatureStatus`, `contentaccess`).
- **kun520ovo (greasyfork 598579).** Uses the old `dapi` endpoint with an
  OAuth token from login.live.com. That needs an interactive login, so it is
  not used here.
- **Checked and skipped:** TheNetsky `bing-search-activity-queries.json`
  (404), Bing News RSS (`format=rss` returns HTML, not RSS).

## What 2.55.0 changes

- **Tier in the panel.** `tierOf(raw)` maps Member/Silver/Gold (also
  newLevel1/2/3, Level1/2/3, Bronze, 1/2/3) to `{ level, name, cap }` with
  the 25/50/100 daily cap hint. `parseLevelInfo(html)` reads
  `levelInfo.activeLevel`, `activeLevel`, `userStatus.level` or a known
  `level` value from the payload. `parseRewardsText` reads
  `Silver benefits through ...` or `Status: Gold` from the page text.
  `statsFromFlight` and `fetchStatsApi` store `tier` and `tierLevel`;
  `mergeStats` keeps them. Advanced shows `tier Silver` in the live line
  and the debug line. Simple stays clean.
- **Level-locked cards are skipped.** `parseOffersRsc` marks `levelLocked`
  when `exclusiveLockedFeatureStatus` is `locked`, the id has
  `locked_levelN`, `unlockCriteria` starts with `newLevel`, or the type is
  `contentaccess`. `bonusOffersFromRsc`, `punchCardsFromOffers`,
  `exploreOffersFromRsc`, `visualActivationFromOffers` and `pickBonusOffers`
  skip locked cards. The punch card count in `statsFromFlight` and
  `fetchStatsApi` skips locked cards. `goalStatusOf` returns `locked` for
  "Locked", "Unlock at Silver" and "Requires Gold"; `dayWorkLeft` already
  ignores any status other than pending or claim, so a locked goal is not
  work left.
- **Visual Search fallback through kblob.** `visualSearchKblobUrl`,
  `visualSearchKblobBody`, `parseVisualSearchRedirect` and
  `visualSearchFromKblob` post the same form the camera page sends and read
  the `bcid` redirect URL. In `tickVisual` stage `camera`, when the camera
  page has no `.vs_sample_img_link` after 9 s, the worker tries kblob once
  (`kblobTried`), opens the returned URL, and falls back to the sample
  template when kblob does not answer. `readVisual` keeps `kblobTried`; a
  new attempt resets it.
- **Stamp hint.** The streak chip title adds `stamp in N days` or
  `stamp earned` next to the day count.

## Tests

- `tests/round255.test.js`: 10 checks that run the real functions from the
  userscript (no browser, no network): tierOf, parseLevelInfo,
  parseRewardsText tier, statsFromFlight + mergeStats tier, level-locked
  offers, locked goals, parseVisualSearchRedirect, kblob URL and body,
  visualSearchFromKblob (fetch and GM path), tickVisual kblob fallback,
  readVisual kblobTried and the stamp hint.
- Total: 333 checks.

## Still unverified

- No live signed-in run in this round. The Brave profile is locked while
  Brave is running, so the live check was not done.
- The exact payload field for the level (`levelInfo.activeLevel` vs
  `userStatus.level`) comes from the community script gf590121, not from a
  signed-in capture. `parseLevelInfo` tries both and the page text.
- The kblob endpoint was not called live from the PC (no signed-in Bing
  session in the test profile). The request shape comes from yt2399.
- The 25/50/100 daily caps are a hint only; the live counters on the page
  are the real cap (this account shows 200 points a day).
