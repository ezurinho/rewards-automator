# Research note — rewards-automator 2.46.0

Date: 2026-12-22. Goal: earn the points the script still leaves on the table
(More activities and punch card steps) and stop silent zero-credit days when
Bing search is signed out while Rewards is signed in. Sources were checked on
the web on that date.

## What I read

| Source | What it says | What I took |
|---|---|---|
| [AxeeTech — Microsoft Rewards Dashboard (2026)](https://axeetech.com/the-new-microsoft-rewards-dashboard/) | The 2026 dashboard has Points balance, Level card, Daily Set, streak, **More activities** ("extra offers and puzzles") and Redeem. The points breakdown lists searches, Daily Set, More activities and Xbox. | More activities is a real daily points source next to the Daily set. |
| [Points Harvest — 2026 overhaul](https://pointsharvest.com/blog/rewards-2026-overhaul/) | Tiers Member / Silver / Gold. Daily search caps 25 / 50 / 100 points at 5 points per search. Streaks and stamps reward showing up daily. STAR Bonus checks for patterned, bot-like behavior. | Keep the 20-search cap, keep pacing human, and earn the small daily cards instead of only searching harder. |
| [yt2399/Rewards-auto-Script](https://greasyfork.org/en/scripts/588476-rewards-auto-script-%E5%BE%AE%E8%BD%AF%E5%A5%96%E5%8A%B1%E8%87%AA%E5%8A%A8%E5%8C%96%E6%99%BA%E8%83%BD%E7%A8%B3%E5%AE%9A%E7%89%88/code) (open source, GPL-3.0) | Reads `dashboard.morePromotions`, `morePromotionsWithoutPromotionalItems` and `punchCards` from `getuserinfo`. Parses every `offerId` + `hash` object from the RSC flight chunks. `reportActivity(hash, activityType, { offerid, isPromotional, timezoneOffset })` is the page's own action. Only `promotionType === 'urlreward'` cards are reported; search, claim and locked cards are skipped. Punch card children live at `/earn/quest/<parentId>` with a quest route tree. | Same data source, same safe filters, same report body, same quest URL and route tree shape. |
| [simonDengx/microsoft-rewards-userscript](https://github.com/simonDengx/microsoft-rewards-userscript) | Lists the 2026 activity offers (`Gamification_DailySet_*`, `Gamification_Sapphire_DailyCheckIn`, `ENstar_Rewards_DailyGlobalOffer_Evergreen_*`, `Sapphire_AppNewBonus_*`) and reports that the web Server Action channel can be blocked in a background-script context while a same-origin page tab works. | Stay on the same-origin dashboard page. A failed report is marked tried for the day, never looped. |
| [TheNetsky/Microsoft-Rewards-Script — Reward Activities (DeepWiki)](https://deepwiki.com/TheNetsky/Microsoft-Rewards-Script/3-reward-activities) and [issue #636](https://github.com/TheNetsky/Microsoft-Rewards-Script/issues/636) | Workers: `doMorePromotions`, `doPunchCards`, `doClaimBonusPoints`. Punch cards are `dashboard.punchCards` with `parentPromotion` and `childPromotions`; the `/earn` payload only has the parent, the quest page has the children. | Punch cards need a second fetch of the quest page. Claim steps stay manual. |
| [greasyfork 598579 — Microsoft Rewards check-in](https://greasyfork.org/fil/scripts/598579-%E5%BE%AE%E8%BD%AF%E7%A7%AF%E5%88%86%E5%95%86%E5%9F%8E%E7%AD%BE%E5%88%B0-%E9%87%8D%E6%9E%84%E7%89%88/code) | Bing login state is read from `#id_n` (account name) and `#id_s` (Sign in), plus the `#rh_rwm` medal `data-content` (`isRewardsUser` / `isAccountLogin`). Not being a Rewards member does not mean signed out of Bing. | Use several signals and only call it signed out on a clear Sign in signal; unknown never pauses. |
| Live signed-out Bing search page (`curl https://www.bing.com/search?q=weather`, no cookies) | Header has `#id_a` with `aria-hidden="false" aria-label="Sign in"`, a hidden `b_hide` Sign in input, and `#rh_rwm` `data-content` base64 JSON with `"isRewardsUser":false`. No `#id_n` or `#id_s` in this capture. | The `#id_a` aria-label and the medal data are the reliable signed-out signals in the current layout. |
| Live Bing sign-in URL (`curl -I`) | `https://www.bing.com/fd/auth/signin?action=interactive&provider=windows_live_id&return_url=https%3A%2F%2Fwww.bing.com%2F` answers `302` to `/fd/auth/signin/v2`. | Use it for the Sign in bar and the menu command. |

## Design choices

1. **Live list first, page payload for the hash.** `getuserinfo` gives the
   cards and their type, points, priority, locked and promotional flags. The
   dashboard or earn page payload gives the `hash` and the activity type.
   A card is only reported when it is in both places.
2. **Safe filter.** Only `urlreward` cards, not promotional, not locked,
   priority 0 or higher (or unlocked), not complete, points above zero. Skip
   the Daily set (its own flow), punch card parents and children (their own
   flow), search tasks (`Explore on Bing`, search quota), claim/redeem cards,
   visual search and the app install card.
3. **Same action the page uses.** `reportActivity` on `/dashboard` (the
   action proven live for the Daily set in 2.34.0), with `/earn` and the earn
   route tree as a fallback. Punch card children post to
   `/earn/quest/<parentId>` with the quest route tree.
4. **Bounded and idempotent.** At most 6 More activities and 2 punch cards
   (4 steps each) per pass, 1.2 s apart. Tried ids are stored per Bing day in
   `ra_bonus_tried_v1` / `ra_punch_tried_v1`, so a failed card is not retried
   in a loop. The payload is read again to confirm and update the counts.
5. **Worker stays for one pass.** The hidden daily-only worker waits while
   the pass runs, and up to 15 s for the live list to arrive. One pass per
   Bing day (`state.bonusDay`).
6. **Panel shows the truth.** A `More activities 1/2` row and a
   `Punch cards 0/1` row come from the live list; the plan line adds
   `1 more activity` / `1 punch card` while they are open.
7. **Sign-in guard.** A signed-out Bing search page credits nothing. The
   header reader returns `in`, `out` or `unknown`. On `out` the run pauses
   with reason `signin`, closes the hidden frame or worker and does not
   auto-retry. The panel shows a Sign in bar; the menu has **Open Bing sign
   in** (same tab, no new tab) and **Run daily tasks now**. When the page
   shows the account again, the pause clears and auto starts again.
8. **Kept out.** The DAPI channel (needs an OAuth token), mobile user-agent
   spoofing, search-activity cards that need a category search run, app-only
   punch cards (need the desktop app user agent and app id), claim steps
   (manual claim stays), and any new visible tab or popup.

## What I could not verify here

- No signed-in Bing or Rewards session in this environment. The More
  activities and punch card reports are covered by offline tests with mocked
  responses and the same request shape the open-source tools use. They were
  not run against the live account.
- The signed-in Bing header was not captured (only the signed-out page was).
  The reader also accepts `#id_n`, `#id_s` and the medal data from the
  open-source login reader, and returns `unknown` when nothing matches.
- The quest route tree comes from the open-source tool that reports punch
  card children; it was not run live.
