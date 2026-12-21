# Research note — rewards-automator 2.40.0

Date: 2026-12-21. Scope: Microsoft Rewards automation tools (free and paid)
compared with this userscript. Sources were checked on the web on that date.

## What the niche offers

| Tool | Model | What it does | Gaps against this userscript |
|---|---|---|---|
| [Search automatic rewards](https://svitspindler.com/microsoft-automatic-rewards) (spin311, source on [GitHub](https://github.com/spin311/MicrosoftRewardsWebsite)) | Free, open source (MIT), Chrome/Firefox/Android | Daily Bing searches in background tabs, daily set clicks, optional claim of "Ready to claim", once-a-day auto run, one computer per day when settings sync | No live points goal, no forward-book style history, no rollover guard for a tab left open across midnight Pacific, no SHA-256 check before update |
| [Points Harvest](https://github.com/landkirk/PointsHarvest) | Free, open source Chrome extension | Explore/Daily set/More Activities, auto-answer quizzes and polls, farms searches up to the live cap, auto-claim at the end of the run | Chrome only; no chatty simple/advanced panel, no update checksum, no daily rollover state machine |
| [Rewards Search Automator](https://chromewebstore.google.com/detail/rewards-search-automator/eanofdhdfbcalhflpbdipkjjkoimeeod) | Freemium (Gumroad licence for pro) | Desktop searches, mobile simulation through the debugger API with 60+ devices, scheduling (pro), niche categories (pro), debug logs | Mobile device spoofing needs debugger access and account-risk exposure; basic scheduling is behind the paid licence |
| [BonG Rewards Automator](https://addons.mozilla.org/en-US/firefox/addon/bong-rewards-automator) | Freemium (Premium tab) | Daily search scheduling, desktop/mobile presets, 10 categories and custom terms (premium) | Firefox focused; category lists and custom terms are premium; no daily set credit through the dashboard's own server action |
| [Bing Rewards Search Automator](https://github.com/ForhadHossain71/bing-rewards-search-automator) | Free, MV3 extension | Live points tracking (before/after), daily limit read from the page, auto-stop at the cap, trending topics, cooldown pause, light/dark theme, reduced motion | No rollover guard, no goal tracking, no verified update flow |
| [Get Microsoft Rewards](https://github.com/Muverix/Get-Microsoft-Rewards) | Free, userscript fork | New Next.js daily set via server action, real search cap with top-up, monthly/weekly check-in, floating panel | Chinese-first UI; no simple/advanced split with a dark brass design, no update SHA-256 |

## Gaps this round closes

1. **Rollover is tested end to end in CI.** The 2.36–2.38 fixes (drop stale
   set at midnight Pacific, refuse yesterday's RSC payload, reload once per
   Bing day) only had unit tests in a local command; the `check` workflow ran
   syntax, checksum and header checks but not the suite. `check.yml` now runs
   `node --test tests/*.test.js` on every push, and `tests/round240.test.js`
   drives the whole two-day flow with a controllable clock.
2. **Claim gate reset on a new Bing day.** A tab left open across midnight
   Pacific kept yesterday's 10-minute "nothing to claim" backoff
   (`claimTriedAt`) and extra-pass counter, so the new day's Ready to claim
   card could sit idle after the rollover. `resetClaimForNewDay()` clears the
   in-memory gate when `maybeDailyRollover()` actually rolls; saved claim
   records (`ra_claims_v1`) are never touched.
3. **Ticked update control documents what it verifies.** The README now says
   that the update pill downloads the release asset, compares it against
   `SHA256SUMS.txt` and only then opens Tampermonkey's install page, which
   keeps `GM_setValue` data (settings, goal, history, claim log) in place.

## Not taken from competitors on purpose

- **Mobile device simulation through the debugger API** (Rewards Search
  Automator): it needs elevated browser permissions and is the fastest way to
  get an account flagged; since 2026 the PC and mobile search buckets are
  usually merged, so plain searches cover the cap.
- **Answering quizzes and polls with a guessed answer**: the Daily set here is
  credited through the page's own `reportActivity` server action (2.34.0),
  which is verified on a live account and does not depend on page scraping.
- **Premium-gated scheduling/categories**: the schedule is already "once a
  Bing day, automatically on any Bing/Rewards page"; adding categories would
  copy BonG's paid tier without improving the points earned.
