# Round 3.3.0 — warm-up, health score, popup check

## 1. Research

**After a suspension.** Microsoft's help page ("Limiting your searches in Microsoft Rewards") says the earning limit "is not permanent and will be removed once search patterns are determined to be normal and not an attempt to just earn points". The tips are the same before and after a suspension: spread the searches through the day, no rapid back-to-back searches, no tricks, no bots. Microsoft Q&A answers about reinstated accounts repeat the same advice: after the account is back, go slow and look normal. Reinstatement itself takes days to weeks, and a second suspension is harder to appeal. So the first days after the account is back are the riskiest: the account is watched, and jumping straight back to 30 searches with short gaps is the worst thing to do.

**Warm-up plan.** A 3-day ramp is the smallest plan that covers the risky window without being annoying:

- Day 1: 10 searches, 2 to 4 minute gaps, only the Daily set and the claim (the two things a normal user does first).
- Day 2: 15 searches, 1.5 to 3 minute gaps, plus Explore and More activities.
- Day 3: 20 searches, 1 to 2.5 minute gaps, plus punch cards.
- Day 4: the normal pace (30 searches, 45 to 150 seconds, all tasks).

Punch cards and quests are the "odd" tasks (they look like a script), so they stay off until day 3 or day 4. The agent rounds and the second pass stay off during the warm-up: the script should not change paths or add a second pass while the account is still settling. The breaks are twice as long.

**Health score.** A single number is easier to read than a journal. Four parts of 25 cover what Microsoft's page lists: gaps (rapid searches), fails (tasks that do not credit), speed (too many searches a day) and hours (night activity, all in one hour). The score warns when the pace is too fast, with the exact reason (for example `too fast: 40 searches today (safe cap 30)`). The parts are shown as four mini bars so a low part is easy to spot.

**Popup check in real Edge.** The popup is the first thing a user sees in Edge, and until now it was only covered by static tests. The popup reads the status payload from the tab through `chrome.tabs.sendMessage` and the background. A real check loads the userscript in Edge headless, takes the real payload from `window.__RA_EXT_HOOK__.status()` and feeds it to `extension/popup.html` through a small `chrome` shim. That tests the real HTML, CSS and JS with the real payload shape, including the warm-up card, the health card, the appeal helper and the **I'm back** button.

## 2. Design

### Warm-up

- **Constants.** `WARMUP_KEY = 'ra_warmup_v1'`, `WARMUP_DAYS = 3`, `WARMUP_DAY_MS`, `WARMUP_PLAN` (day, maxSearches, gapMin, gapMax, extras, punch, quest, label).
- **State.** `readWarmup`, `writeWarmup`, `warmupDay`, `warmupNow`, `warmupStart`, `warmupEnd`, `warmupDetectBack`, `agentBackCheck`, `warmupBlocks`.
- **Gates.** `daySearchesLeft()` uses the warm-up cap; `delayForNext()` uses the warm-up gap; `breakDelay()` doubles the break; `maybeCompleteExtrasRsc`, `maybeDiscovery`, `maybeExploreQuiet`, `completeFlyoutMoreOffers`, `completeBonusOffersRsc`, `completePunchCardsRsc` and `completeAppQuest` check `warmupBlocks`; `agentRunRound`, `agentRoundDue` and `agentSecondPassDue` skip during the warm-up.
- **Back detection.** The **I'm back** button in the panel banner and the popup calls `warmupStart`. While suspended, the panel checks every 5 minutes (`startBackTimer`): `refreshStats(false)` then `agentBackCheck` (points show and no suspension text → warm-up). A 60 s timer (`startWarmupTimer`) calls `warmupDetectBack` when the flag is gone but the session still thinks it is suspended.
- **UI.** Panel: `.warmupcard` right after the head (Simple and Advanced): leaf icon, title, `day 1 of 3`, `end warm-up`, the line (`10 searches today · gaps 2–4 min · daily set and claim only`), a progress rail (searches done today / cap) and 3 day chips. Popup: `.warmup` section with the same data.

### Health score

- **Function.** `healthScore(journal, now, state)` (pure): last 3 days of the journal; parts gaps/fails/speed/hours; `score`, `level`, `parts`, `warn`, `tips`, `runs`, `okRate`, `medianGap`, `today`, `maxDay`.
- **UI.** Panel: `.healthcard` in Advanced only (Simple hides it): heart icon, title, level, the big number `/100`, a bar colored by level, four mini bars (gaps, fails, speed, hours) and the warning line. Popup: `.health` section with the same data.
- **Payload.** `agentStatus()` adds `health` and `warmup`; `installExtHook.status()` adds `warmup`, `daySearches` and `health`, and the hook adds `back` and `endWarmup`.

### Popup check

- `tools/popup-gate.mjs` runs Edge 159 headless on the local fixture with `window.__RA_EXT__` set, reads `window.__RA_EXT_HOOK__.status()` with a warm-up + health + agent journal seeded, then opens `extension/popup.html` with a `chrome` shim returning that payload. It checks the version, pill, hero, rail, meta, warm-up card, health card, agent insight, appeal helper (suspended payload) and the **I'm back** button, and writes `popup-gate.json`.
