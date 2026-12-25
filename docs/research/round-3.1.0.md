# Round 3.1.0 — the AI agent

## 1. Research

What a small self-improving agent needs to be useful and safe:

- **A log of what happened.** An agent that does not record its own results cannot learn. The common pattern in agent papers (ReAct, Reflexion, Self-Refine) is: act, write down the result, read the log back, then change the plan. For a task runner the log is a journal: task type, result, points, time, the endpoint or selector used, and the error.
- **Attribution before action.** Reflexion and Voyager keep a memory of what worked and what failed and only retry new ideas. A deterministic attribution pass over the journal (what pays most, what fails and why, by hour and by day) is cheap, testable and does not need a model.
- **Small, typed changes.** Agents that rewrite their own code are hard to test and hard to undo. Agents that pick from a small allowlist of typed settings (a path, a gap, an hour, a flag) can be checked, versioned and rolled back. This is the same idea as a feature flag with a kill switch.
- **A gate before the change enters.** The OWASP Top 10 for LLM apps lists "excessive agency" as a top risk: an agent must not be able to take actions outside its scope. The safe pattern is: propose, check against hard rules, test in a real browser, enter only what passes, and keep a rollback record.
- **Guardrails that cannot be talked around.** The agent must never redeem points, never spend, never touch the account, never change the daily cap or the safety settings. A regex deny list plus a strict allowlist of keys and values makes that a code rule, not a prompt rule.
- **Real browser checks.** A unit test can pass while the page is different. The 3.0.8 and 3.0.9 rounds showed that Edge 159 behaves differently from Chrome (it blocks extensions on `rewards.bing.com`). So the gate runs in real Edge 159 headless on a local fixture page, offline, and writes `agent-gate.json`.
- **No outside AI service.** The script runs in the user's browser with no API key and no network calls from the agent. The "AI" is the loop: journal, attribution, proposals, gate, memory, rollback. It is deterministic, so it can be tested offline.

## 2. Design

### The journal

`ra_journal_v1` holds the last 400 task attempts. Every real task flow calls `journalNote(type, ok, pts, via, err)`:

- `daily` (Daily set), `more` (More activities), `explore` (Explore on Bing), `punch` (punch card), `quest` (quest), `search` (search), `claim` (claim), `keep` (Keep earning), `read` (Read to earn), `checkin` (app check-in), `discovery` (seasonal discovery).
- `via` is the endpoint or selector: `reportActivity`, `rsc`, `dom`, `http`, `frame`, `page`, `flyout`, `claim-cta`, `claim-edge`, `dapi`, `discovery`.
- `err` is a short code with a plain-English reason in `AGENT_ERR_WHY` (`stale-action` → "the server action id was old", `not-credited` → "the card did not credit", and so on).

A repeat of the exact same entry within 1.2 s is dropped.

### The attribution engine

`agentAttribution(journal, now)` is pure. It returns the totals, one row per task type (runs, ok, fail, points, average, ok rate, last result, top error, errors with reasons), the top three payers, the failing tasks with the top error and why, points by hour (24 rows), the best hours, the last 14 days and the best days.

### The agent round

`agentRound(ctx)` is pure: journal, state, stats, memory and config in, proposals out (max 4). It proposes:

- **Fixes** for a task that failed two or more times in the last 3 days with a known error: search `http-fail` → hidden frame; search `timeout` → the other search path; Daily set `stale-action` / `server-false` / `no-action-id` / `no-rsc` → page cards; More activities → flyout report; Explore `not-credited` → search page; claim `not-claimed` → the other claim path; punch card or quest server errors → slower report gap (2.5 s).
- **Timing**: two or more searches that did not count or a captcha in the last 3 days → wait longer (min + 15 s, max + 30 s, inside 45 to 300 s). After 5 clean searches the widened gap goes back to 45 to 150 s.
- **New ways to earn**: open Keep earning cards and none claimed in 2 days → claim them in the daily pass (`earn.keep`); extra tasks that paid in the afternoon on two or more days → a second daily pass at the best hour (`earn.secondPass`).

A proposal that is already learned or applied is never proposed again, and a proposal whose target is already the current value is skipped.

### The gate

`agentGate(proposal, ctx)` checks, in order:

1. **Guard**: the key is in `AGENT_ALLOW`, the value is allowed, timing stays inside 45 to 300 s with max ≥ min + 15 s, and the key does not match `AGENT_FORBIDDEN` (redeem, spend, points, balance, account, password, email, suspend, captcha, daySearches, autoDaily, autoPaused, minDelay, safe).
2. **Learned**: a proposal that failed before is refused.
3. **Already in**: a proposal that is already applied is refused.
4. **Max changes**: at most 2 changes enter in one round.
5. **Edge gate**: the kind must be in `AGENT_GATE.kinds` (`fix`, `timing`, `earn`), the kinds that passed the real Edge headless gate.
6. **Does not break what works**: a fix for a task with 80% ok rate or more and points earned is refused.
7. **Probe**: the path the proposal wants must exist right now on the page (`agentProbe()` reads the hidden frame, the HTTP search, the Daily set cards, the Explore page, the claim button, the server claim and the flyout offers).

A pass enters with a new version; a fail becomes learned with the reason.

### The real Edge gate

`tools/agent-gate.mjs` launches Edge 159 headless (`159.0.4402.78`), serves a local fixture page offline (Daily set cards, a claim button, no live Bing or Rewards calls), injects the userscript with GM shims and runs 13 checks through `window.__RA_AGENT__`: the hook and `AGENT_GATE`, the card hidden before the first round, the probe, the journal, the attribution, the round, the gate, the apply, the rollback, the learned memory, a full round (2 in, 2 learned), the AI agent card in Advanced (hidden in Simple) and the second pass. It writes `agent-gate.json` with `ok`, `edge`, `at`, `kinds` and every check.

### Guardrails and rollback

- The agent makes no network calls and never calls a redeem or spend path (checked by the tests over the agent source).
- Every entered change bumps the config version (`ra_agent_cfg_v1`) and writes a history row with the old and new value.
- `agentRollback(version)` restores the old value, bumps the version again, removes the change from the applied list and marks it learned.
- A fix that does not help is rolled back by itself: two days after it entered, if the same task still fails with the same error, the round rolls it back and learns it.
- A suspended account or a captcha stop never runs a round.

### The AI agent card

The panel shows the **AI agent** card in Advanced (hidden in Simple): the round and config version, what it learned, the proposals of the last round with `in` / `learned` chips, the result (`2 in · 2 learned`, plus `· N rolled back` when a change was rolled back) and a **run now** button. The extension popup shows a compact version: round and version, the learned line and the last round result with the proposal titles. The card is hidden until the agent has run at least once.

### Tests

`tests/round310.test.js` adds 12 offline checks: the journal, the attribution, the round proposals, the guardrails, the gate, the apply and rollback, the full round, the hooks in the real task paths, the second pass, the AI agent card (panel and popup), the 3.1.0 extension package and the Edge gate tool plus docs. The Edge gate itself runs in real Edge 159 headless and writes `agent-gate.json`.
