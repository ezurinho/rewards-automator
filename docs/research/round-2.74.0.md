# Research note — rewards-automator 2.74.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what the community sources say, what 2.74.0
changes, and what is still unverified.

## Live checks on the real account (2026-12-23, morning Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state.** Balance 11,451 (the same as after the 2.72.0 weekly
  quest step). Flyout: Daily set 3/3 done (12/24 preview 3 open), Bing
  streak 2/7 done, Bing App streak 2/7 done, Daily Set streak partner still
  `False` (step 6 of 7, 5 days done), Edge / Outlook / Visual Search off.
- **Explore on Bing.** 4 cards done (`Bank smarter`, `Catch the show`,
  `Learn song lyrics`, `Drive your way`) and 4 still locked (`Take off
  soon`, `Park with ease`, `Send a smile`, `Stream your favorites`):
  `is_unlocked: False`, `complete: False`, progress 0. The DAPI list shows
  them at progress 0 too. The 2.73.0 note said all 8 were done; that was a
  probe bug (`complete` is the string `'False'`, which is truthy in JS).
  The note is fixed and the locked cards unlock on 12/24.
- **Quests.** `Discord Nitro`: `pcchild2` open (search on 5 of 7 days,
  1/5), `pcchild4` locked. `Your holiday movie night is on us`: `pcchild2`
  open (1/5), `pcchild3` locked. `Sea of Thieves`, `Exploring with Microsoft
  Edge and Bing`, `December trends to explore`, `Make the most of December`
  and the weekly app quest: every step locked right now. The weekly app
  quest card reads `2/8 tasks`. The Spotify quest page has no `pcchild`
  objects (nothing to report there).
- **DAPI promotions (41).** Open with points: the Bing app migration info
  (1 point, no type), `level_info`, the daily check-in
  (`Gamification_Sapphire_DailyCheckIn`), the puzzle offer
  (`DailyCheckIn_Parent_PuzzleOffer`, 1000), the 4 locked Explore cards and
  tomorrow's Daily set cards (20261224). Nothing new to claim today. The
  token flow is the same as 2.63.0: `login.live.com/oauth20_authorize.srf`
  with `client_id=0000000040170455` and the Rewards scope, the code from
  the redirect, `oauth20_token.srf`, then `dapi/me?channel=SAAndroid&
  options=613`.
- **The `/earn` RSC offers.** The only open points offer is
  `WW_BICNewYearWallpaperDec26_Activation_Banner` (20 points,
  `isPromotional: true`, hash `e12c3830c31013e8e09d126e1b4a7a7eab7b95a9dcd
  00b8b440fbcdcb97b8cce`, title `Make the new year yours`, description
  "Create a custom 2027 wallpaper with Bing Image Creator then click 'Set
  as wallpaper' to enjoy all month long.", link `bing.com/search?q=...&
  form=airwpc&OCID=ML2XHP&PUBL=RewardsDO&CREA=ML2XHP&hva=20`). The flyout
  `highValueActionPromotions` shows it `complete: true` (the 2.65.0 report
  marked it complete with +0 points), while the `/earn` RSC list still says
  `isCompleted: false`. It stays skipped: `bonusOfferBase` skips promotional
  cards and cards that are not `urlreward`, and the RSC offer has no
  promotion type. The RSC server action for it was not tested: the card
  asks for a real Bing Image Creator wallpaper and "Set as wallpaper",
  which would change the PC wallpaper, so the script never does it.
- **The flyout `morePromotions` open list (10 of 23).** All 10 open cards
  are zero-point urlreward promos, so they stay skipped.
- **The punch card pass (the bugs).**
  - `completePunchCardsRsc` capped the loop by index (`i < cards.length &&
    i < PUNCH_MAX_PARENTS`), so the first 4 cards always used the whole
    pass. The live list has 8 cards: the two monthly punch cards, the
    Spotify quest, the Nitro quest, the Sea of Thieves quest, the Explore
    with Edge quest, the weekly app quest and the holiday movie quest. The
    last 4 were never opened in a pass.
  - When a card had no open step (all steps locked, like the monthly punch
    cards between days, the Sea of Thieves and Explore with Edge quests,
    the weekly app quest before its day step, the Spotify quest), the
    parent id went into the tried list for the whole Bing day. The monthly
    punch cards unlock one step every 24 hours ("once every 24 hours during
    the whole month", disfrutaxbox 12/2/26), so a card looked at in the
    morning stayed skipped for the rest of the day even after its step
    opened.
- **Other sources.**
  - thefreepoints.com weekly quest guide: 70 points a week, one activity a
    day, a missed day loses the week.
  - disfrutaxbox.com (12/2/26): the December punch cards can be done once
    every 24 hours during the whole month.
  - Microsoft Q&A (11/29/26) and Reddit: the Daily Set streak stays stuck
    with all 3 cards done, and the Nitro quest search days stay at 1/5.
    Both are Microsoft-side; the script verifies the quest page after the
    action and never flashes a step that did not count.
  - No new Rewards features found on the web this round.

## What 2.74.0 changes

- **The pass cap counts the cards that need a look.** The loop now keeps a
  `looked` counter and stops at `PUNCH_MAX_PARENTS` (4) cards actually
  opened. A card already tried today or waiting its 30 minutes is skipped
  without using the cap, so the quests after the first four (Sea of
  Thieves, Explore with Edge, the weekly app quest, the holiday movie) are
  reached in the same pass or the next one.
- **A card with nothing open waits 30 minutes, not the whole day.** When
  no step is open, the card id goes into `ra_punch_wait_v1` (`{ day, at }`)
  with `at = now + 30 min` instead of the tried list. The next pass skips
  it until then and looks again after that, so a step that unlocks later
  in the day (the 24 hour monthly punch card steps, the weekly quest day
  step, the Sea of Thieves and Explore with Edge steps) is taken the same
  day. When a step is picked the wait entry is cleared, and a wait from
  another Bing day is ignored.
- **Tests:** 468 checks (4 new in `tests/round274.test.js`; the 2.67.0
  wait test updated, the 2.46.0 / 2.47.0 / 2.60.0 harnesses pass the new
  helpers). Offline only.

## Still unverified / next

- **The 4 locked Explore cards (12/24).** `Take off soon` → `affordable
  flights to new york`, `Park with ease` → `airport parking`, `Send a
  smile` → `flower delivery options`, `Stream your favorites` → `latest
  streaming platforms` (terms match the community list). Not watched live
  yet.
- **The monthly punch card step 2 (2 cards × 50 points).** Unlocks 24 h
  after step 1; the 30 minute wait now re-checks the card during the day.
- **The weekly app quest Thursday step (`pcchild6`).** Opens 12/24; the
  app UA flow (2.72.0) has a 15 minute re-check.
- **The Sea of Thieves and Explore with Edge steps.** Locked right now.
- **The Daily Set check-in partner.** Cards 3/3 done, partner still 0/3
  (`partner_dset_completed: False`). Microsoft-side.
- **The Nitro and holiday movie multi-day search steps (1/5).** The quest
  server action answers `1:true` and the page stays at 1/5; a real
  homepage visit plus search did not add a day either. Microsoft-side.
- **The HVA wallpaper card.** The `/earn` RSC list still shows it open
  with 20 points; the flyout shows it complete with +0 points. The RSC
  server action was not tested (it needs a real wallpaper change on the
  PC).
