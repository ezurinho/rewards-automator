# Round 3.48.0 — repo agent

## What the research says

- The daily web search quota for this workspace was used up on 2026-12-29, so this round has no new web sources. It builds on the 3.44.0, 3.45.0, 3.46.0 and 3.47.0 research notes in this folder and on the shared repo agent spec: every repo gets one autonomous agent with the same loop as the ezur-bot research agent: OBSERVE, DECIDE with rules, ACT, LEARN.
- The ezur-bot research agent pattern: a pure deterministic core with no LLM and no network, a small memory of what worked and what failed, and rules that use the learned rate to pick the next action. An action that failed twice in the same scope is left alone, and a later success clears the block.
- Rewards Automator already has an in-script AI agent (`src/30-agent.js`, `docs/AGENT.md`) that learns from the task journal. The repo agent is a different thing: it keeps the repo healthy and must not rename or break the AI agent.
- The repo already has real checks the repo agent can reuse: `tools/build-userscript.mjs --check` (build freshness), `SHA256SUMS.txt` and the `_rel/` copies, the test count in README, the docs list and the English-only rule.

## The changes

- **Shared core.** `src/35-repo-agent.js` defines `createRepoAgent(env)` with `observe`, `decide`, `act`, `learn`, `run_cycle`, `status`, `line` and `reset_memory`. The Node CLI and the page use the same core and the same memory schema.
- **CLI.** `tools/agent-cli.mjs` runs `run [--dry-run] [--json]`, `status [--json]` and `reset-memory`; memory lives in `.agent/memory.json`, written atomically (temp file + rename). Child processes use `windowsHide: true`.
- **Actions.** `fix_version`, `fix_whats_new`, `rebuild_userscript`, `refresh_extension`, `fix_readme_truth`, `add_research_note`, `fix_english`, `refresh_tests` and `memory_health`. All are safe and idempotent.
- **Learning.** `rate(kind) = (wins + 1) / (wins + losses + 2)`, `score = base * (0.25 + 0.75 * rate)`, two consecutive failures of the same kind and context block the pair, and a success clears the block. History keeps the newest 200 records.
- **Panel and popup line.** The panel shows a light paper strip between the AI agent card and the reset button, and the popup shows the same line from `repoAgent.line`. The line format is `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`.
- **Page mode.** The userscript keeps the same memory schema in `ra_repo_agent_mem_v1`, checks the running version, the what's new list and the extension version at boot (at most once every 6 hours), and shows the line.
- **Docs and tests.** `docs/REPO-AGENT.md`, the README `Repo agent` section, `tests/round3480.test.js`, the agent gate (`repoAgentLine`) and the popup gate (`popupRepoAgent`).

## Tests

- `tests/round3480.test.js` (10 new checks), the agent gate (`repoAgentLine`) and the popup gate (`popupRepoAgent`).
