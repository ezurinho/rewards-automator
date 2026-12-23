# Research note — rewards-automator 2.73.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what the community sources say, what 2.73.0
changes, and what is still unverified.

## Live checks on the real account (2026-12-23, afternoon Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state.** Balance 11,451 all afternoon (the same as after the
  2.72.0 weekly quest step). Flyout: Daily set 3/3 done (12/24 preview 3
  open), Bing streak 2/7 done, Bing App streak 2/7 done, Daily Set streak
  partner still `False` (step 6 of 7, 5 days done), Edge / Outlook / Visual
  Search off, same as 2.72.0.
- **Explore on Bing.** At 08:20 CT four cards were locked (`Take off soon`,
  `Park with ease`, `Send a smile`, `Stream your favorites`); an hour later
  all 8 cards were done, so the cards unlock during the day and the worker
  takes them (no change needed).
  - Correction (2.74.0): this was a probe bug. The flyout gives `complete`
    as the string `'False'`, which is truthy in JS, so the probe read the 4
    locked cards as done. The truth: 4 cards done (`Bank smarter`, `Catch
    the show`, `Learn song lyrics`, `Drive your way`) and 4 still locked
    (`is_unlocked: False`, `complete: False`, progress 0) all afternoon;
    the DAPI list shows them at progress 0 too and the balance stayed
    11,451. The locked cards unlock on 12/24.
- **Quests.** `Discord Nitro`: `pcchild3` ("Download app and sign in") is
  gone from the quest page (it completed after the 2.72.0 install), and the
  quest moved to 2/4 tasks. The remaining open step `pcchild2` and the
  holiday movie `pcchild2` are both multi-day search steps: "Search on Bing
  for 5 of 7 days. 1/5. (Searches must be at least 24 hours apart.)".
  - The quest server action answers `1:true` for that step (the 2.67.0
    finding) and the page still shows 1/5: no day is credited.
  - A real headless visit to the step link (`https://www.bing.com?form=ML2YIG
    &OCID=ML2YIG&PUBL=RewardsDO&CREA=ML2YIG`, the homepage reportActivity
    call fires with those params) plus a real search from the search box
    did not add a day either: the page still read `1/5 days complete`.
  - Microsoft Q&A (11/29/26, "Microsoft Rewards Discord Nitro Quest Progress
    Not Updating") reports the same: several real searches, at least 24
    hours apart, progress stuck. Not a script problem and not fixable from
    the page.
- **Monthly punch cards.** `December trends to explore` (1/5) and `Make the
  most of December` (1/4): the next step is still locked (24 h wait after
  the day before). The unlocked step flow already exists and was verified in
  2.66.0.
- **Rewards App weekly Exclusive Quest.** The `/earn` card now reads `2/8
  tasks` (the Wednesday step done in 2.72.0 counts). On the quest page `pc
  child6..8` (Thursday..Saturday) are still locked; the app UA still shows
  the real step of the day when one opens.
- **The flyout `morePromotions` open list (10 of 23).** All 10 open cards are
  zero-point urlreward promos (Microsoft Unlocked articles, the EPL guide,
  Cashback, referrals, the badge banner), so they are not points and stay
  skipped.
- **HVA cards.** `WW_HVA_BICNewYearWallpaperDec26_Activation` ("Make the new
  year yours", 20 points) is now `complete: true` with no points paid (the
  2.65.0 finding), so the Keep earning section stays at 180/200. The other
  HVA entries are the Star bonus card and 0-point banners.
- **Goals order (the bug).** The same account data gives two different
  orders:
  - `/earn` page goals + flyout numbers: `(Daily set) → Streaks → Explore on
    Bing → Level up → Quests → Keep earning` (48 goals).
  - Bing pages, flyout only: `(Daily set) → Explore on Bing → Keep earning →
    Streaks → Level up` (36 goals).
  The panel prints a group header every time the group changes, so the same
  goals read in a different order on Bing pages than on `/earn`. The flyout
  pushes Explore cards, then Keep earning cards, then the check-in streaks,
  then the Level up tasks; the page has the `#streaks`, `#exploreonbing`,
  `#levelup`, `#quests`, `#moreactivities` sections in that order.
- **Streak chips (the second bug).** On Bing pages the Advanced chips come
  from the flyout check-in partners. The partners with the toggle off are
  `enabled: false` (`partner_edge_streakEnabled: True` plus the deactivated
  toggle, `partner_outlook_streakEnabled: False`, `partner_visualsearch_
  streakEnabled: False`), and the live chips read `✓ search 2/7 · ○ daily set
  5/7 · ✓ app 2/7 · ○ edge 0/7 · ○ outlook 0/7 · ○ visual 0/7`: three open
  circles for streaks that are off. On `/earn` the RSC streaks path already
  skips `isEnabled: false`.
- **Other sources.**
  - disfrutaxbox.com (12/2/26) "Gana +50 puntos ... actividades extra de
    diciembre 2026": the two December punch cards (50 points each, 5 and 4
    daily steps, 24 h apart, expire Dec 31).
  - PerkSensei (12/15/26) and DealBert / Spoofee: the holiday movie quest
    (Dec 14 – Jan 3, search on 5 of 7 days, at least 24 h apart, activate
    first).
  - Discord Support (11/10/26): the Nitro quest needs 5 of 7 search days
    plus one activity in the Microsoft Rewards app; 1 or 3 months by level.
  - centralxbox.com.br (12/14/26) and gameboost / tutorialpedia: the Nitro
    quest is a quest card on `/earn`.
  - Microsoft Q&A "daily set streak stuck" and Reddit "New Daily Streak..can't
    get. Why?": the Daily Set streak stays stuck with all 3 cards done; the
    Reddit thread notes the daily set resets at local midnight while the
    other streaks reset at the Pacific Bing day. The flyout `markettime` is
    `-08:00` and the daily set dates (`12/23/2026`, `12/24/2026`) are
    Pacific too, so the script's Pacific day key matches.

## What 2.73.0 changes

- **One goals order on every page (`goalsForDisplay`).** At the end of
  `goalsForDisplay` the list is sorted by a fixed group order: `''` (Daily
  set, More activities, Punch cards), `Streaks`, `Explore on Bing`, `Level
  up`, `Quests`, `Keep earning`, `Microsoft`; any other group goes last. The
  sort is stable (ES2019+ `Array.prototype.sort`), so the goals inside a
  group keep their order and the bonus rows keep their place at the end of
  their group. The /earn order is already that order, so nothing moves
  there; Bing pages now read the same.
- **The streak chips skip the streaks that are off (`streakSummary`).** The
  check-in branch skips a partner with `enabled === false`, like the RSC
  branch skips `isEnabled === false`. A partner with no flag stays, and the
  RSC streaks still win when present.
- **Tests:** 464 checks (4 new in `tests/round273.test.js`; the 2.56.0 chip
  test and the 2.66.0 day-count fixture updated for the skipped off
  partner). Offline only.

## Still unverified / next

- **The multi-day quest search steps** (Nitro `pcchild2`, holiday movie
  `pcchild2`, 1/5 days each). The server action answers `1:true` and the
  page stays at 1/5; a real homepage visit plus search did not add a day
  either. The script verifies the quest page after the action, so it never
  flashes a step that did not count.
- **The monthly punch card steps (1/5, 1/4).** They unlock 24 h after the
  day before; the quest server action flow is already in place (2.66.0).
- **The weekly app quest Thursday..Saturday steps.** They open one a day;
  the app UA flow (2.72.0) has a 15 minute re-check.
- **`Take off soon` / `affordable flights to new york`.** The card stayed
  locked all day (see the correction above), so the term was not watched
  live; the worker uses the 2.71.0 term. The 4 locked cards unlock on 12/24.
- **The Daily Set check-in partner.** Cards 3/3 done, partner still 0/3
  (`partner_dset_completed: False`). Same Microsoft-side reports as above.
- **Explore on Outlook.** `exploreOnOutlookPromotions` still empty on this
  account.
- **The HVA wallpaper card.** Complete with no points; the 20 points stay
  unpaid (2.65.0).
