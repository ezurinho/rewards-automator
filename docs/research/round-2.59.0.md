# Research note — rewards-automator 2.59.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what 2.59.0 changes, and what is still
unverified.

## Live checks on the real account (2026-12-23)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **The `/earn` offers have no `promotionType`.** `parseOffersRsc` reads 53
  offers from the `/earn` HTML: 36 with a title, 44 with a hash, and every
  one with `promotionType: ""`. `bonusOfferBase` requires
  `promotionType === 'urlreward'`, so `completeBonusOffersRsc` finds no
  eligible offer on `/earn` and the More activities / Keep earning pass does
  nothing there. The old `/dashboard` payload had the type; the 2026-12
  `/earn` payload does not.
- **`isLocked` / `isUnlocked` are the real lock flags.** The Keep earning
  offers carry `isLocked: false, isUnlocked: true, unlockCriteria:
  "newLevel2"` (for example `WW_Rewards_locked_level2_Dec26w4_offer1`,
  "The roots of hip hop", 15 pts) even though the id says `locked_level2`.
  The account is level 3, so those cards are open. `parseOffersRsc` marked
  them locked by the id name and skipped them. 2.59.0 trusts the flags first.
- **Explore on Bing: 8 cards, 4 locked until tomorrow.** The `/earn` DOM
  shows "Freshen up your routine", "Talk, text, save", "Set sail", "Check
  options" as open and "Bank smarter", "Catch the show", "Learn song lyrics",
  "Drive your way" with `Unlocks tomorrow`. `exploreCardInfo` only skipped
  `available tomorrow`, so the 4 locked cards were treated as open work.
- **The flyout has the clean Explore cards.** The 8 promotions named
  `ENUS_*_exploreonbing_activation_Evergreen` carry `title` ("Freshen up
  your routine"), `description` ("Search on Bing for your next beauty,
  haircare, or fragrance product"), `searchHintCategory` ("Compare
  accounts"), `max` (10), `is_unlocked`, `isInProgress`, `complete` and
  `destination`. The `/earn` DOM cards have zero-width chars in the title and
  no lock state.
- **Explore topic queries.** The old text match sent "your next beauty,
  haircare, or fragrance product" as the search query. The live topics map
  to real searches: beauty → `best beauty products`, concerts → `concert
  tickets near me`, lyrics → `popular song lyrics`, cruises → `cruise deals
  and locations`, internet → `internet plans near me`, cell phone plans →
  `cell phone plans`, rental cars → `deals on cars`. The generic `plans`
  word in the insurance rule stole the internet card; it is removed.
- **Explore activation is not a server action.** Reporting the Explore
  activation offer through the page's `reportActivity` server action returns
  `1:false` for every payload tried (plain, `isPromotional: "$undefined"`,
  `isPromotional: false`, `activityType`). Opening the card href
  (`https://www.bing.com/?...rwAutoFlyout=exb`) in a headless page and then
  searching the topic did not credit the card either: the Rewards flyout
  iframe did not open in headless, so the activation step did not run. The
  worker tab flow stays as is.
- **Keep earning cards are not a server action either.** Reporting
  `ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday` ("Quote of the day",
  5 pts) and `WW_Bing_MonthlyFeaturedTopic_20261222_31` ("Ancient remedies",
  10 pts) through the server action returns `1:false` for activity types 0,
  1, 2, 3 and 11. The Bing search page for the card URL makes two rounds of
  `ncheader` + `reportActivity` (`V=web`, then `rdr=1&rdrig=<ig>`); copying
  both rounds with the account cookies did not credit the card in 20 s. The
  card credit needs the page's own script, so it stays out for now.
- **Streak protection is used up on this account.**
  `StreakProtection_Activities_Promotion` says `streakProtectionStatus:
  "False"`, `remainingDays: "0"`, `isStreakProtectionOnEligible: "False"`,
  and the `HVA_StreakProtectionUsedUp` card is present. Turning it on would
  not help this account, so the script only shows the `protection off` chip.
- **Daily check-in partners.** `BingFlyout_Layout_DailyCheckIn` has 12
  stamps (8 done), `bing` 1/7 done, `dset` 5/7 done, `edge` 0/7 (needs the
  Edge browser), `sapphire` 0/7 (Bing app), `outlook` and `visualsearch`
  (0/7, the Visual Search activation offer is already handled).
- **No `#dailyset` on `/earn`.** The new page has no Daily set section in
  the DOM; today's 3 cards come from the RSC `dailySetItems` (all done). The
  old daily set cards in the Keep earning list ("Warpspeed quiz", "Test your
  smarts") are already filtered out by section since 2.58.0.
- **Hidden tab timers.** Chrome throttles `setInterval` in a hidden tab to
  once a minute after 5 minutes (intensive throttling). Web Worker timers are
  not throttled, so a tiny worker now drives the 1 s tick.

## What 2.59.0 changes

- **Web Worker tick.** `startTickWorker` builds a tiny inline worker
  (`setInterval(postMessage, 1000)`) and on every beat runs `tick`,
  `paintReset` and `watchdog`; every 5 beats `refreshStats(false)`, every 6
  beats the auto check. `stopTickWorker` terminates it. The plain intervals
  stay as the fallback when `Worker`, `Blob` or `URL.createObjectURL` is
  missing or blocked.
- **Explore on Bing.** `exploreCardInfo` skips `unlocks tomorrow` and trims
  zero-width chars from the title. `EXPLORE_RULES` gains beauty, concert and
  rental rules, the lyrics query is `popular song lyrics`, and the insurance
  rule no longer matches `plans`. `flyoutExploreOffers` reads the 8 flyout
  cards; `flyoutStatsFrom` stores them as `exploreCards`; `exploreTodo` skips
  a card the flyout says is locked or done; `goalsForDisplay` adds the flyout
  cards when the page has no goal card for them; `pointsLeftToday` counts the
  open ones.
- **Lock flags.** `parseOffersRsc` reads `isLocked` / `isUnlocked`: locked
  when `isLocked === true` or `isUnlocked === false`, open when `isLocked ===
  false` and `isUnlocked === true`, and the old id / `unlockCriteria` rule
  only when the flags are missing.
- **Goals list groups.** The Today list adds a `.ggroup` label when the goal
  group changes (Streaks, Explore on Bing, Level up, Quests, Keep earning).

## Still unverified / next

- **Keep earning / More activities on `/earn`.** The offers have no
  `promotionType` and the server action returns `1:false`; the card credit
  needs the Bing page's own script. Next round: find the exact call the Bing
  page makes for a Keep earning card (maybe a different action id or the
  `rdr` round with the page's own session), or open the card in the hidden
  worker tab like Explore.
- **Explore on Bing activation.** The flyout iframe is what activates the
  card; a headless page did not open it. A future round can load the flyout
  URL with `rwAutoFlyout=exb` in the worker tab and check if that activates
  the card without the Bing homepage.
- **Quests.** The `/earn` Quests section has 9 quests with progress (for
  example "December trends to explore" 0/5, 50 pts). They are search-based
  but the quest page (`/earn/quest/<id>`) was not checked yet.
- **`parseOffersRsc` titles.** The Explore offers have no title in the RSC
  payload (the flyout has them); the Keep earning offers do have titles.
