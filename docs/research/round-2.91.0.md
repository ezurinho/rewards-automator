# Round 2.91.0 research: the 2026 Rewards changes and the redeem goal

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 2.91.0 changes: a redeem goal with a progress bar in Simple and a notice
when it is reached, and the 2026 Microsoft Rewards changes checked one by one
against the script.

## 1. What changed in Microsoft Rewards in 2026

The 2026 overhaul (US rollout July 2026, other regions from May 2026) replaced
Level 1 and Level 2 with three monthly levels: Member, Silver and Gold.

| Benefit | Member | Silver | Gold |
|---|---|---|---|
| Level requirement (points per month) | — | 500 | 750 + 2 level-up activities |
| Bing search daily points limit (search cap, 5 pts a search) | 25 | 50 | 100 |
| Monthly level bonus | 100 | 300 | 700 |
| Default search engine bonus (per month) | 50 | 150 | 350 |
| Bing STAR bonus (per month, up to) | 500 | 1,500 | 3,500 |
| Redemption discount coupon (points) | — | 100 | 200 |
| Microsoft Store points per $1 | 1x | 10x | 10x |
| Xbox points per $1 | 4x | 4x | 4x |

Other 2026 changes:

- **PC and mobile searches share one daily limit.** There is no separate
  mobile bucket any more.
- **The monthly bonuses must be claimed.** They show up in Ready to claim at
  the start of the month and expire after about 30 days.
- **Stamps and streaks.** Hold any streak 7 days in a row for a stamp; 12
  stamps pay a 1,000-point bonus. Streak protection gives 14 days a calendar
  year.
- **Redemption discount coupon.** Silver gets 100 points off one reward each
  month, Gold gets 200. The coupon is based on the level on the last day of the
  previous month, must be claimed on the dashboard, is applied before
  redeeming, and expires at the end of the month.
- **STAR bonus is algorithmic.** Microsoft says bot-like or automated search
  patterns reset STAR progress. The script already uses a long-tail random
  delay between searches (most waits short, some long, all inside Min/Max) and
  stops at the live cap, so it does not search in a fixed rhythm.
- **Xbox gift card prices went up in November 2026.** The US $5 Xbox card is
  5,000 points now (1,000 points per $1), the $10 card 10,000. The script reads
  the live catalog, so the goal cost and the best value list follow the new
  prices by themselves.

## 2. The live account (2026-12-24)

From the flyout JSON on the real account:

- `level_info`: `level: newLevel3` (Gold), `last_month_level_estimate:
  newLevel3`, `bing_search_daily_points: 200`, `SearchMultiplier: 2` (the Gold
  100-point cap doubled by the 2x promo), `points_per_pc_search: 5`.
- Monthly bonuses: level bonus 700/700 complete, default search bonus 350
  pending, STAR bonus 50 of 3,500.
- Stamps 8/12 (1,000 pts), streak bonus 7/10 (150 pts), streak protection used
  up (14 days a year).
- `level_benefits`: `RedemptionDiscountCoupons` Silver 100, Gold 200.
- Catalog: $3 Microsoft Gift Card 3,000, $3 XBOX Gift Card 3,000, $5
  Microsoft/XBOX Gift Card 5,000, $10 10,000, $25 25,000, $50/$100 50,000 /
  100,000 (1,000 points per $1), $5 Amazon 6,500 (1,300), other brands 7,000
  (1,400), no Game Pass item.

## 3. What the script already did (checked one by one)

- Member / Silver / Gold: `tierOf` and `parseLevelInfo` read the level;
  `TIER_CAPS` is 25 / 50 / 100. The live counters on the page are the real cap,
  so the 2x promo (200 pts) works without a change.
- Monthly bonuses: `flyoutMonthlyBonuses` reads the level bonus, the default
  search bonus, the STAR bonus and the level-up actions; the claim flow claims
  Ready to claim.
- Stamps, streak bonus, streak protection: `flyoutStamps`,
  `flyoutStreakBonus`, `flyoutProtection`.
- Shared PC and mobile cap: the plan reads the live counters (`desktop`,
  `desktopMax`, `mobile`, `mobileMax`), so it stops at whatever the account
  shows.
- STAR bonus: `flyoutStarBonus` reads the progress and the ceiling; the search
  delay is already a long-tail random delay inside Min/Max.

## 4. What 2.91.0 adjusts

- **The 2026 redemption discount coupon.** New `flyoutCoupon(promos)` reads
  `level_benefits` (`RedemptionDiscountCoupons`) for the level on the last day
  of the previous month (`last_month_level_estimate`, else the active level),
  with a fallback to `TIER_COUPON = { Member: 0, Silver: 100, Gold: 200 }`.
  `flyoutStatsFrom` stores it in `stats.coupon`.
- **Goal math with the coupon.** `goalMath(have, need, pace, coupon)` adds
  `coupon`, `missingAfterCoupon` and `reachedWithCoupon` only when a coupon is
  given, so the old shape stays the same without a coupon.
- **A clear notice when the goal is reached.** The goal box shows a green pill
  `you can redeem it now` when the balance reaches the goal, and a brass pill
  `ready with your 200 pts coupon` when the coupon covers the last points. In
  the coupon case a second link `open redeem page` opens the redeem page.
- **The coupon line in Advanced.** `Gold coupon: 200 pts off one reward this
  month` under the goal worth line, so the monthly coupon is not forgotten.
- **The redeem goal in Simple.** Simple now shows the percent next to the goal
  name (`62%`), a `pick reward` button that opens the goal form with the live
  catalog (before, Simple had no way to pick a reward), the progress bar and
  the reached notice. Advanced keeps `change goal`, the percent in the sub
  line and the coupon line.

## 5. Sources

- Microsoft Support, "About Microsoft Rewards status levels":
  https://support.microsoft.com/en-us/accounts-billing/rewards/about-microsoft-rewards-status-levels
- Pointsharvest, "Microsoft Rewards' 2026 Overhaul: Member, Silver, Gold, and
  the STAR Bonus Explained" (July 2026):
  https://pointsharvest.com/blog/rewards-2026-overhaul/
- iTechGuides, "Microsoft Rewards' 2026 Overhaul Reduces Predictable Bing
  Search Earnings" (August 2026):
  https://www.itechguides.com/microsoft-rewards-2026-overhaul-reduces-predictable-bing-search-earnings/
- CloudsPress, "Microsoft Rewards Changes in 2026: New Levels, Limits and User
  Protests" (September 2026):
  https://www.cloudspress.com/microsoft-rewards-is-changing-in-2026-as-users-protest-the-new-system/
- Fine Print Doctor, "Microsoft Rewards: No Sign-Up Bonus, 5,000 Points Is $5"
  (September 2026): https://fineprintdoctor.com/microsoft-rewards
- Windows Central, "Xbox gift card Rewards prices increase across regions"
  (February 2026): https://www.windowscentral.com/microsoft/microsoft-quietly-raises-rewards-points-cost-for-xbox-gift-cards-uk-us-and-more-affected
- AskTechPro, "Xbox Gift Card Rewards Prices Increase" (November 2026):
  https://asktechpro.blog/xbox-gift-card-rewards-price-hike
- Dollarbreak, Microsoft Rewards value list (November 2026):
  https://www.dollarbreak.com/microsoft-rewards-review/
- Okirakusupport, redemption discount coupon diary (June 2026):
  https://okirakusupport.com/rewards-diary32
- Live flyout JSON on the real account (2026-12-24).
