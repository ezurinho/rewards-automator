# The repo agent

Rewards Automator 3.48.0 has a repo agent: a small autonomous agent that keeps the repository healthy. It has no LLM, no API key and no network. It is not the in-script AI agent (that one is in [AGENT.md](AGENT.md)); the repo agent works on the repo itself: version copies, build, checksums, docs, README facts, English, tests and memory.

It uses the same loop as the ezur-bot research agent: **OBSERVE**, **DECIDE**, **ACT**, **LEARN**.

## OBSERVE

`observe()` reads real repo signals and returns:

- `version`: the version in `src/10-constants.js`.
- `tests`: `{ total, passed, failed, skipped, command }` from the saved test result in `.agent/tests.json` (written by the `refresh_tests` action).
- `checks`: one row `{ name, ok, detail }` per real check:
  - `version`: every version copy matches: the userscript header, `VERSION`, `extension/manifest.json`, `extension/shim.js`, `extension/popup.html` (`ver`, `upd`, `updateLine`), `extension/popup.js`, `extension/update.js`, `extension/background.js` and `extension/bridge.js`.
  - `whats_new`: `WHATS_NEW` has 3 entries, the top one is the current version, the popup fallback matches it and the note is 160 characters or less.
  - `build`: `node tools/build-userscript.mjs --check` passes and `extension/rewards-automator.user.js` equals the root userscript.
  - `checksums`: `SHA256SUMS.txt` matches the userscript and the extension zip, `_rel/` has the same copies and only the current zip.
  - `docs`: `docs/research/round-<version>.md`, the `docs/changes.md` section, the `CHANGELOG.md` section, the `docs/features.md` row, `docs/REPO-AGENT.md`, the README `Repo agent` section and every local README link exist.
  - `readme`: README facts match the repo: the zip name, the latest round, the metadata version, the test count and the research range.
  - `english`: the main docs have no Spanish words or accents.
  - `tests`: the saved test run has no failures.
  - `memory`: the memory file matches the schema.
  - `ci`: `.github/workflows/check.yml` has the test and browser steps, plus the last `gh run list` state when `gh` is available.
- `ci`: workflow files and the last run state (`unknown` when `gh` is not available).
- `errors`: up to 10 failed test names from the saved test result.
- `deps`: dependency signals from `package.json` when the repo has one; this repo has no manifest, so all counts are 0.
- `timestamp`: ISO 8601 UTC.

In the page the agent runs a light observation: the running version, the what's new list, the extension version (`window.__RA_EXT__`) and the memory.

## DECIDE

`decide(observation)` runs the rules and returns candidates sorted by score:

`{ id, kind, context, title, reason, base, score, expected }`

- `score = base * (0.25 + 0.75 * rate(kind))`
- `rate(kind) = (wins + 1) / (wins + losses + 2)` (Laplace prior, starts at 0.5)

Ties break by `base`, then `kind`. The rules:

| Failing check | Action kind | Base |
|---|---|---|
| `version` | `fix_version` | 0.95 |
| `build` | `rebuild_userscript` | 0.92 |
| `checksums` | `refresh_extension` | 0.88 |
| `readme` | `fix_readme_truth` | 0.86 |
| `whats_new` | `fix_whats_new` | 0.84 |
| `english` | `fix_english` | 0.78 |
| `docs` (research note missing) | `add_research_note` | 0.65 |
| `tests` (no saved result or older than 24 h) | `refresh_tests` | 0.6 |
| `memory` | `memory_health` | 0.4 |

When nothing needs a fix, the agent still checks memory health (`memory_health`, base 0.2) so it never sits idle. In the page, an extension version mismatch adds `fix_version` with context `ext_version`.

## ACT

`act(candidate, options)` applies the action for real. Every action is safe and idempotent: running it twice changes nothing the second time. `options.dryRun` computes what would change without writing files. An action that cannot run here returns `{ ok: false, detail }` honestly.

- `fix_version`: syncs every version copy to `VERSION`.
- `fix_whats_new`: copies `WHATS_NEW` into `FALLBACK_WHATS_NEW` in `extension/popup.js`.
- `rebuild_userscript`: runs `node tools/build-userscript.mjs` and copies the result into `extension/`.
- `refresh_extension`: runs `node tools/build-extension.mjs` (zip, icons, `SHA256SUMS.txt`, `_rel/` copies).
- `fix_readme_truth`: updates the README zip name, latest round, metadata version, test count and research range.
- `add_research_note`: writes `docs/research/round-<version>.md` from the observation when it is missing.
- `fix_english`: replaces Spanish leftovers in the main docs with simple English.
- `refresh_tests`: runs `node --test tests/*.test.js` and saves the result in `.agent/tests.json`.
- `memory_health`: prunes and normalizes the memory file.

The agent never publishes a release, never force-pushes, never deletes user data and never touches secrets.

## LEARN

`learn(candidate, result)` saves every outcome to the memory file and returns the new summary.

- `stats[kind]`: `tries + 1`, `wins + 1` or `losses + 1`, `last` time.
- `history`: one record per act `{ ts, kind, context, score, ok, detail }`, capped at 200 newest entries.
- A failed act counts consecutive failures for `(kind, context)`. When an action has failed twice in a row, the pair goes to `blocked` with `{ kind, context, failures, since }`. A success clears the count and removes the block.
- `hit_rate()` = total wins / total tries (0 when there are no tries).

`run_cycle(options)` runs OBSERVE, DECIDE, skips blocked candidates, acts the best open one, LEARNs and returns:

`{ observation, candidates, chosen, result, memory: { hit_rate, per_kind, blocked }, report_line }`

`report_line` is the same one-line text everywhere:

```
agent: <chosen title or "nothing to do"> · hit rate NN% (wins/tries) · N blocked
```

`run_cycle({ dryRun: true })` observes, decides and reports without acting or learning.

## Memory file

The CLI keeps the memory in `.agent/memory.json`:

```json
{
  "version": 1,
  "stats": {
    "memory_health": { "wins": 1, "losses": 0, "tries": 1, "last": "2026-12-29T21:00:00.000Z" }
  },
  "blocked": [
    { "kind": "fix_version", "context": "version", "failures": 2, "since": "2026-12-29T20:00:00.000Z" }
  ],
  "history": [
    { "ts": "2026-12-29T21:00:00.000Z", "kind": "memory_health", "context": "memory", "score": 0.125, "ok": true, "detail": "memory is clean" }
  ]
}
```

The page keeps the same schema in `ra_repo_agent_mem_v1` (GM storage). The agent runs a light cycle at boot when the last one is 6 hours old or older.

## CLI

```
node tools/agent-cli.mjs run [--dry-run] [--json] [--no-tests]
node tools/agent-cli.mjs status [--json]
node tools/agent-cli.mjs reset-memory
```

- `run`: one full cycle. With `--json` it prints the full report. `--dry-run` reports without acting or learning. `--no-tests` skips the test suite candidate.
- `status`: the memory summary: the line, hit rate, per-kind stats, blocked list, last history entry and memory path.
- `reset-memory`: archives the old memory to `.agent/memory.archive-<timestamp>.json` and starts fresh.
- `--root <dir>` and `--memory <file>` point the CLI at another checkout or memory file.
- Child processes run with `windowsHide: true`: no window ever opens.

The same core is `src/35-repo-agent.js` (built into the userscript). The Node CLI imports it directly, so the CLI and the page share the same rules, actions, schema and line format.

## Panel and popup line

The panel and the popup show one line in a light paper strip:

```
agent: check memory health · hit rate 100% (1/1) · 0 blocked
```

The panel strip sits between the AI agent card and the reset button and shows in Simple and Advanced. The popup shows the same line from the status payload (`repoAgent.line`).

## Tests

`tests/round3480.test.js` proves the learning rules (initial rate 0.5, scores use it, success raises the rate and the score, two failures block a pair, a success clears a block, memory persists, dry-run writes nothing), the real actions on a temp copy of the repo, the real `run` cycle writing `.agent/memory.json`, and the panel, popup and docs.
