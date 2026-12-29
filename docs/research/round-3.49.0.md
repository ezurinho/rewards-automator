# Round 3.49.0 — repo agent learning

## What the research says

- The daily web search quota for this workspace was used up on 2026-12-29, so this round has no new web sources. It builds on the 3.48.0 repo agent round in this folder and on the shared repo agent spec: every repo agent keeps improving each round, learns from every outcome, and never sits idle.
- The 3.48.0 agent already had the base loop: OBSERVE, DECIDE with rules, ACT with safe fixes and LEARN with a Laplace rate per kind, plus a block after two failures. The weak points: a rate per kind ignores the scope of the action, an old win keeps the rate high after new losses, a blocked pair is never tried again even when the cause is gone, and the decision rules do not say when the agent picks a lower-ranked action.
- Observation was slow: every cycle started a Node child process for the build check, read the same files several times and called `gh run list` without a cache.
- The repo also has real signals the agent did not check yet: the userscript header lines (`@updateURL`, `@downloadURL`, `@author`, the `@match` and `@grant` lines) and the two committed Edge gate files (`agent-gate.json`, `popup-gate.json`).

## The changes

- **Context-aware rates.** `stats[kind].contexts` keeps the wins, losses, tries, last time and failure streak per scope. `blend_rate` mixes the Laplace kind rate with the Laplace scope rate when the scope has data.
- **Recency-weighted rate.** `recent_rate` uses the last 10 acts of the kind (or of the kind and scope when it has history) with weight `0.8` per older act. `effective_rate = 0.5 * blend_rate + 0.5 * recent_rate` feeds the same score formula `base * (0.25 + 0.75 * rate)`. A fresh agent still starts at 0.5.
- **Failure streak.** `stats[kind].streak` and `contexts[scope].streak` count failures in a row and reset to 0 on a success. `failure_streak` and `kind_streak` expose them, and a failure for another scope in between no longer breaks the count.
- **Cooldown and probe.** A block now has `until`: 6 hours after the second failure, then 12, 24 and up to 48 hours. While the cooldown runs the pair is skipped; when it ends the agent probes it once. A success clears the block.
- **Explore.** When the top-ranked candidate is blocked, `run_cycle` runs the next open action and reports `explored: true` and `skipped_blocked`.
- **Confidence.** `tries / (tries + 4)` per kind and overall, shown in `status` and in the panel and popup line tooltip (`status_summary`).
- **New check and action: userscript header.** `checkHeader` checks the header block and every required line in `src/00-header.js`; `fix_header` repairs wrong or missing lines, safe and idempotent.
- **New check and action: Edge gate files.** `checkGates` checks `agent-gate.json` and `popup-gate.json` against the current version and their own `ok` flags; `refresh_gates` runs the two gate tools and fails honestly when Playwright or Edge is missing.
- **Sharper rules.** `refresh_tests` jumps to base 0.82 when the saved test run has failures, the `ci` check checks all five workflow steps, and the `docs` check verifies the research note names the round.
- **Faster observation.** The build check joins `src/` in memory, reads are cached for one observation, the `gh` CI state is cached in `.agent/ci.json` for 15 minutes (`--no-network` skips it), and the observation adds `elapsed_ms` and `summary`.
- **Docs and tests.** `docs/REPO-AGENT.md`, the README `Repo agent` section, `tests/round3490.test.js` (12 checks), the updated `tests/round3480.test.js`, the agent gate (`repoAgentLine` checks the tooltip and confidence) and the popup gate (`popupRepoAgent` checks the summary tooltip).

## Tests

- `tests/round3490.test.js` (12 new checks), the agent gate (`repoAgentLine`) and the popup gate (`popupRepoAgent`).

Command: `node --test tests/*.test.js` (1324 checks). Offline only.
