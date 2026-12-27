# Round 3.44.0 — 2026 Rewards changes and four new features

## What the research says (2026)

- **Tiers: Member, Silver and Gold.** Microsoft Rewards now has three levels. The level bonus is paid each month (Gold pays the most, around 700 pts a month in the US). The script already reads the tier, the level and the perks from the page (`tierInfo`, `tierNext`, `tierPerks`).
- **Daily search caps: 25 / 50 / 100 pts (US).** Member, Silver and Gold earn 25, 50 or 100 points a day from searches at 5 pts a search (15 / 30 / 60 in the UK, Canada, Australia and the Philippines). PC and mobile searches now share ONE cap, so splitting the plan across desktop and mobile (since 3.0.5 and 3.0.6) is the right shape.
- **STAR bonus up to 300 / 900 / 2,100 pts a month.** Most people get under 300. Patterned searching resets it, so the script keeps the slow random gaps and the human typing.
- **Stamp bonus: 1,000 pts per 12 stamps.** A stamp is earned for any 7 day streak. The script already shows the stamp line (`stampLine`).
- **Default search engine bonus: 50 / 150 / 350 pts a month.** Manual: Bing must be the default engine and the user must search from the address bar for 14 days. The script cannot and does not do this.
- **Daily set cards can be 5 pts instead of 10.** The script reads the real points from the page, so nothing changes.
- **Streak protection toggle.** The dashboard has a streak protection switch; the new streak alert warns when it is off.
- **Mobile is no longer a separate bucket.** The shared cap means the plan splits the same cap across desktop and mobile.

## The changes

- `pointsProjection` (93-stats.js): 7 and 30 day projection from the 14 day average.
- `noteSource` / `readSrcLog` (20-storage.js) and `pointsBySource` (93-stats.js): points by source for today, this week and this month, stored in `ra_src_v1` for 60 days.
- `streakAlert` (93-stats.js): risk / today / off levels.
- `quickOnly` (10-constants.js, 20-storage.js, 92-discovery.js, 91-explore.js, 90-more.js, 30-agent.js): quick tasks only mode with `toggleQuickOnly`.
- UI: forecast projection line, streak alert line, points by source card (Advanced), quick tasks button and header pill, popup quick button (`Q`), streak line, projection line and sources card.
- Hook: payload `projection`, `sources`, `streakAlert`, `quick`; command `quick`; exports `pointsProjection`, `pointsBySource`, `streakAlert`, `toggleQuickOnly`.

## Tests

- `tests/round3440.test.js` (10 new checks), the agent gate, the popup gate and the Chrome render.
