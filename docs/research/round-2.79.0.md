# Research note — rewards-automator 2.79.0

Date: 2026-12-23 (midday Central). Goal: keep improving the script with real
fixes and useful features, keep auto invisible and the UI simple. This note
lists what was checked live on the real account, what the community sources
say, what 2.79.0 changes, and what is still unverified.

## Live checks on the real account (2026-12-23, about 13:10 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state (flyout JSON).** Balance 11,453. Level `newLevel3`,
  progress 6,518. Daily check-in 8/12. Streak bonus 6/10 (4 more days to the
  150-point bonus). Daily set 12/23: 3/3 done (10 + 10 + 10). Daily set
  12/24 preview: 3 open (10 + 30 + 10). Streak protection: `remainingDays`
  0, `isStreakProtectionOnEligible` False, used up for 2026.
- **Explore on Bing: 4 locked, 4 done.** `Take off soon`, `Park with ease`,
  `Send a smile` and `Stream your favorites` have `is_unlocked: "False"`,
  `complete: "False"`, 10 points each. `Bank smarter`, `Catch the show`,
  `Learn song lyrics` and `Drive your way` are `complete: "True"`. The 4
  locked cards still open on 12/24; the mapped terms are already in
  `EXPLORE_RULES`.
- **`morePromotions`: 23 promos, all done or 0 points.** The open ones are
  zero-point urlreward ads (referrals, Microsoft Unlocked, Store ads, EPL
  guide, Cashback, badge). The point promos (The roots of hip hop, Natural
  wonders, Quote of the day, Book Flights with Bing, Complete this puzzle,
  Warpspeed quiz, Supersonic quiz, Canyon wonders, Travel to the past, Do
  you know the answer?) are all `complete: "True"`.
- **No daily surprise, no point claim card, no user goal.** `dailySurprise`
  is null, `pointClaim` is null, `userGoal` is null on this account today.
  The Daily Surprise gift box (5 searches on Bing.com) is not on this
  account, so it stays unverified live.
- **The `/earn` page links every quest card to its quest page.** The card
  itself is an `<a class="group/ctrl" href="/earn/quest/<id>">`. The live
  page lists 9 quests: `ENUS_pcparent_WBHolidayFreeMovies_punchcard`,
  `ENWW_pcparent_FY27_BingMonthlyPC2_Dec_punchcard`,
  `ENWW_pcparent_FY27_BingMonthlyPC_Dec_punchcard`,
  `ENstar_pcparent_FY26_WSB_Dec_punchcard`,
  `WW_evergreen_pcparent_SeaofThieves_CeruleanSheenCutlass_punchcard`,
  `WW_evergreen_pcparent_Spotify_punchcard`,
  `WW_pcparent_DiscordNitro3M_punchcard`,
  `WW_pcparent_Explore_with_Bing_PC_1M_V5_punchcard`,
  `WW_pcparent_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard`.
  `readEarnGoals` already reads the id from the card link and
  `goalsForDisplay` keeps it (`offerId`), so the goals list has the id for
  every quest row.
- **The daily check-in uses `complete`, not `last_updated`.** The DAPI
  check-in call sends `p.complete`; checked, no bug there.
- **The panel on the live `/earn` page with 2.79.0 (13:39 Central).** With a
  seeded 8-day history the week strip chip titles read
  `2026-12-17: no run · +300 pts` ... `2026-12-23: no run (today) · +412 pts`
  (today's live figure). The 10 seeded log rows show 8 rows and a
  `+2 earlier today` button; clicking it shows all 10 rows and `show less`;
  clicking again goes back to 8. The 8 open quests on `/earn` each show an
  `open` link to `https://rewards.bing.com/earn/quest/<id>` (the Windows
  Search Bar quest is done, so it has no link). 46 goals, 0 page errors.
  The claim line on the live page reads `nothing to claim` (all work done,
  no claim card), so the old-claim date form was checked in the render
  (`claimed +50 on 12-22 at 13:39 · balance 11,403 → 11,453 (verified +50)`).

## Web sources (2026-12-23)

- **TheNetsky "Microsoft Rewards Script" v5 README.** The most used
  community script. Its feature list: daily set, more activities, punch
  cards, quests, searches, "read to earn", streak protection, auto redeem
  info, a panel with the points of the day and the week, and a link to the
  quest page on every quest row ("go to complete →"). The quest link is the
  one feature this script did not have: the goals list showed the next step
  but no way to open the quest page by hand.
- **chiihero "Microsoft-Rewards-Script" v4.3.7 / v4.3.8 release notes.**
  Recent fixes: quest step detection by ariaLabel, the desktop app UA for
  the app weekly quest, the weekly quest wait, the "unlocks in N days"
  cards, and the daily check-in. All of these are already in this script
  (2.72.0 to 2.78.0).
- **TheNetsky issue #636 (Rewards App weekly quest details).** The app
  weekly quest has 6 steps, one opens per day (Thursday `pcchild6` opens
  12/24). The script reads the steps with the desktop app UA and waits 15
  minutes when no step is open (2.72.0, 2.75.0).
- **Microsoft Rewards "Daily Surprise" official rules.** The gift box
  appears after 5 searches on Bing.com and gives a small bonus. Not on this
  account today, so it stays unverified live.
- **Muverix / maephisto666 notes.** Quest rows with a "go to complete →"
  link, the weekly and monthly punch card steps, and the "unlocks in N
  days" text. The link idea is what 2.79.0 adds.
- **The 100-searches task.** Not on this account; the search plan stays at
  200 points a day (30 + 20 + 10 + 10 + 10 + 60 + 60).

## What 2.79.0 changes

- **Today's log opens all the way.** The log showed the newest 8 rows and a
  `+N earlier today` line that did nothing. Now that line is a real button
  (`<button class="actrow more" type="button" aria-expanded="...">`): click
  it and the log shows the whole day (up to 40 rows) with `show less` to go
  back. The open state lives on the log node (`refs.actLog._open`), so no
  new global is needed, and it resets on an empty log or a new day.
- **Quest rows have an `open` link.** Every quest row in the goals list
  that is not done shows a small brass `open` link (new tab) to
  `https://rewards.bing.com/earn/quest/<id>`, so the steps can be done by
  hand. The id comes from the card link (`readEarnGoals` → `offerId`). The
  link sits in the first line after the meta text, before the next step.
- **Week strip: points per day.** Each day chip tooltip now shows the
  points earned that day (`2026-12-22: 5/5 searches · +120 pts`), from
  `ra_pts_v1` (`hist[day.key].today`). The aria-label has it too. The strip
  title still adds the week points (2.78.0).
- **A claim from another day shows its date.** `claimWhen(ts, today)`
  returns `at HH:MM` for today and `on MM-DD at HH:MM` for an earlier day,
  so yesterday's `claimed +50 at 23:58` is not read as today's claim. The
  claim line uses the date form only when the claim is not from today.
- **Run daily tasks now also retries the claim.** `runDailyNow` resets
  `claimTriedAt = 0` with the other cooldowns, so the button also runs the
  claim check when the 1-minute cooldown or the 10-minute "nothing to
  claim" wait was active.
- **Tests:** 506 checks (6 new in `tests/round279.test.js`). Offline only.

## Still unverified

- Whether the 4 locked Explore cards unlock on 12/24 and credit with the
  mapped terms.
- Whether the monthly punch card step 2 (2 × 50 pts) unlocks on 12/24.
- Whether the weekly app quest Thursday step (`pcchild6`) opens on 12/24.
- The Daily Surprise gift box and the 100-searches task: not on this
  account.
- Streak protection auto turn-on: cannot be tested live until 1/1/2027
  (used up for 2026).
