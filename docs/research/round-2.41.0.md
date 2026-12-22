# Research note — rewards-automator 2.41.0

Date: 2026-12-22. Scope: what the best free and paid Microsoft Rewards
automatons do about full-auto, multi-tab coverage, panels and accent theming,
checked against this userscript. Sources come from the round-2.40.0 review
(2026-12-21) plus the 2026-12 dashboard capture in the owner's screenshots
(Earn page: Today's points 60, Daily streak 108, Bing search 27/100, Daily set
streak 7/7, Edge browsing, Bing app streak).

| Tool | Full auto | Tabs covered | Panel / theme | Gap left for this userscript |
|---|---|---|---|---|
| [Search automatic rewards](https://svitspindler.com/microsoft-automatic-rewards) ([source](https://github.com/spin311/MicrosoftRewardsWebsite)) | Runs once a day without a click | Bing pages; daily set clicks on the dashboard | Small popup, no theme switch | Needs a manual first run in some builds; no pause/resume switch; no RGB accent |
| [Points Harvest](https://github.com/landkirk/PointsHarvest) | Farms searches up to the live cap, auto-claims at the end | Chrome extension on Rewards pages | Options page | Chrome only; manual start; no simple/advanced panel |
| [Rewards Search Automator](https://chromewebstore.google.com/detail/rewards-search-automator/eanofdhdfbcalhflpbdipkjjkoimeeod) | Basic run free; scheduling is paid | Bing pages | Debug log panel | Scheduling is behind the paid plan; mobile pass uses debugger spoofing |
| [BonG Rewards Automator](https://addons.mozilla.org/en-US/firefox/addon/bong-rewards-automator) | Daily schedule in Premium | Firefox | Popup with presets | Firefox-focused; custom categories are paid; no verified daily-set credit |
| [Bing Rewards Search Automator](https://github.com/ForhadHossain71/bing-rewards-search-automator) | Auto run, auto-stop at the day cap | Bing pages | Light/dark theme, reduced motion | No goal tracking, no checksum update, no Daily set server-action credit |
| [Get Microsoft Rewards](https://github.com/Muverix/Get-Microsoft-Rewards) | Runs from the dashboard; real cap top-up | Rewards dashboard and Bing | Floating panel | Chinese-first UI; no simple/advanced split; no automatic plan when counters are missing |

## What this round takes from the comparison

1. **No Start button.** Every free tool that scores well starts by itself on
   page load. 2.41.0 makes auto the only default mode and turns the main
   button into `Pause auto` / `Resume auto`; the panel says `AUTO ON` in the
   header instead of asking for a click.
2. **Every tab is a starting point.** The panel only worked from live counters
   on the dashboard when `getuserinfo` answered there. 2.41.0 fetches the same
   API from every Bing host, starts a plain 20-search desktop plan after 9 s
   when counters are missing, and opens the hidden dashboard worker for the
   Daily set from tabs that do not mount the cards (Earn, Redeem, About, Refer
   and Earn, Sweepstakes).
3. **A captcha is a pause, not a dead end.** Free tools either stop or retry
   blindly. 2.41.0 waits 10 minutes and then retries once by itself, with a
   short cooldown, so an AFK run recovers on its own.
4. **Visible, honest theming.** Reddit and store reviews of the paid tools
   often mention "RGB" as the first cosmetic request; 2.39.0 answered with a
   CSS filter that was easy to miss on the narrow panel. 2.41.0 drives the
   accent variable itself, so the RGB button visibly repaints the whole card
   and the button shows `rgb on` while active.
5. **Kept out:** mobile device spoofing through the debugger and guessed quiz
   answers from community lists. Both exist in paid tools, both add account
   risk without adding points.

## 2.41.1 addendum

Audit follow-up: the fallback plan is only consumed after the cross-tab worker
ping clears, and auto plans are capped at 20 searches because the live Rewards
counter is points (the Earn sidebar shows `Bing search 0/200`). Headless
Chromium checks in `tools/render.mjs` now click the RGB button and open an
Earn-like page to verify both paths in a real browser.
