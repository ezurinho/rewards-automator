# The repo agent

Rewards Automator 3.53.0 has a repo agent: a small autonomous agent that keeps the repository healthy. It has no LLM, no API key and no network calls to Bing or Rewards. It is not the in-script AI agent (that one is in [AGENT.md](AGENT.md)); the repo agent works on the repo itself: version copies, build, userscript header, checksums, the extension package, the CI workflow, Edge gate files, docs, docs folder links, the changelog size, the changelog archive, `.gitignore`, README facts, English, tests and memory.

It uses the same loop as the ezur-bot research agent: **OBSERVE**, **DECIDE**, **ACT**, **LEARN**.

## OBSERVE

`observe()` reads real repo signals and returns:

- `version`: the version in `src/10-constants.js`.
- `tests`: `{ total, passed, failed, skipped, command }` from the saved test result in `.agent/tests.json` (written by the `refresh_tests` action).
- `checks`: one row `{ name, ok, detail }` per real check:
  - `version`: every version copy matches: the userscript header, `VERSION`, `extension/manifest.json`, `extension/shim.js`, `extension/popup.html` (`ver`, `upd`, `updateLine`), `extension/popup.js`, `extension/update.js`, `extension/background.js` and `extension/bridge.js`.
  - `whats_new`: `WHATS_NEW` has 3 entries, the top one is the current version, the popup fallback matches it and the note is 160 characters or less.
  - `build`: the `src/` modules joined in memory match `rewards-automator.user.js`, and `extension/rewards-automator.user.js` equals the root userscript. The build check runs in memory (no Node child process); it falls back to `node tools/build-userscript.mjs --check` when `src/` cannot be listed.
  - `header` (3.49.0): `src/00-header.js` has the header block and every required line: `@name Rewards Automator`, `@namespace`, `@author ezurinho`, `@updateURL` and `@downloadURL` at the latest release asset, `@supportURL`, `@run-at document-idle`, `@noframes`, the 4 `@match` lines and the main `@grant` lines (`GM_getValue`, `GM_setValue`, `GM_xmlhttpRequest`).
  - `checksums`: `SHA256SUMS.txt` matches the userscript and the extension zip, `_rel/` has the same copies and only the current zip.
  - `extension` (3.50.0, `checkExtension`): `extension/manifest.json` parses (Manifest V3, name, author `ezurinho`, English description, version, background service worker, popup, content script files, the 4 Bing and Rewards match patterns, the 4 icons), every referenced file exists, and when zip bytes are available every entry of `_rel/rewards-automator-extension-<version>.zip` matches the extension folder by CRC32 (missing, extra and stale entries fail).
  - `workflow` (3.50.0, `checkWorkflow`): `.github/workflows/check.yml` has the name `check`, the `push` on `main`, `pull_request` and `workflow_dispatch` triggers, Node 22 and the syntax, checksum, staging copy, header, test and browser steps.
  - `gates` (3.49.0): `agent-gate.json` and `popup-gate.json` parse, their `version` is the current version, `ok` is true and every check in them is ok.
  - `docs`: `docs/research/round-<version>.md` exists and names the round, the `docs/changes.md` section, the `CHANGELOG.md` section, the `docs/features.md` row, `docs/REPO-AGENT.md`, the README `Repo agent` section and every local README link exist.
  - `links` (3.51.0, `checkLinks`): every local markdown link in `docs/**/*.md` resolves to a real file. Anchors (`#part`) are ignored, images and external links are skipped, and each broken link reports the file, the raw target and the right relative target as a hint when the target exists from the repo root.
  - `changelog` (3.52.0, `checkChangelog`): `CHANGELOG.md` stays at 20,000 bytes or less (`CHANGELOG_MAX_BYTES`). The detail gives the UTF-8 byte count (`utf8Bytes`), the limit, the number of rounds and the newest version; a missing file fails with `issues: ['missing']`.
  - `gitignore` (3.53.0, `checkGitignore`): `.gitignore` has every required line (`node_modules/`, `dist/`, `desktop/lib/`, `.agent/tests.json`, `.agent/ci.json`, `.agent/obs-cache.json`, `.agent/memory.archive-*.json`). The detail lists the missing lines; a missing file fails with `issues: ['missing']`.
  - `archive` (3.53.0, `checkChangelogArchive`): `docs/changelog-archive.md` exists, starts with `# Changelog archive`, has the intro `Rounds before <oldest>, newest first.` for the oldest round in `CHANGELOG.md`, and its rounds are strictly older than that oldest round, newest first, with no duplicates across both files.
  - `readme`: README facts match the repo: the zip name, the latest round, the metadata version, the test count and the research range.
  - `english`: the main docs have no Spanish words or accents.
  - `tests`: the saved test run has no failures.
  - `memory`: the memory file matches the schema (stats, streaks, contexts, blocks and history).
  - `ci`: `.github/workflows/check.yml` has the syntax, checksum, staging copy, test and browser steps, plus the last `gh run list` state when `gh` is available.
- `ci`: workflow files and the last run state (`unknown` when `gh` is not available).
- `errors`: up to 10 failed test names from the saved test result.
- `deps`: dependency signals from `package.json` when the repo has one; this repo has no manifest, so all counts are 0.
- `timestamp`: ISO 8601 UTC.
- `elapsed_ms` (3.49.0): how long the observation took.
- `summary` (3.49.0): `{ total, ok, failed }` from the checks (18 checks in Node mode).
- `memory` (3.50.0): `{ hit_rate, confidence, blocked, active_blocks, probes_due, next_probe, explored, probes, last }` from the memory file and the current time, so the observation says how many blocks are active, when the next probe is due, the exploration and probe hit rates (3.52.0) and the last history entry (3.52.0).
- `timings` (3.51.0): milliseconds spent in each check (`{ version, whats_new, build, header, checksums, extension, workflow, gates, docs, links, changelog, readme, english, tests, memory, ci, gitignore, archive }`).
- `cache` (3.51.0): `{ tests_files, tests_cached, tests_read }` for the test-count cache.
- `previous` (3.52.0): the last saved observation summary `{ at, version, total, ok, failed, elapsed_ms }`, kept in `.agent/obs-cache.json` next to the test-count cache (`null` on the first observation).
- `delta` (3.53.0): the change against `previous`: `{ ok, total, failed_added, failed_fixed, elapsed_ms }`, where `ok` and `total` are differences, `failed_added` are the failed check names that were not failed before, `failed_fixed` are the old failed checks that pass now, and `elapsed_ms` is the difference in observation time (`null` on the first observation).

Observation is faster (3.49.0): reads are cached for one observation (each file is read once), the build check runs in memory, and the `gh` CI state is cached in `.agent/ci.json` (gitignored) for 15 minutes. `--no-network` or `env.noNetwork` skips the `gh` lookup. A dry run reads the cache but never writes it. The CLI env also provides `readBytes` (3.50.0) for the zip check; when it is missing the zip part of the `extension` check is skipped.

The test-count cache (3.51.0) lives in `.agent/obs-cache.json` (gitignored): each test file's count is keyed by its size and mtime, so a warm observation reads no test files and only re-reads files that changed. It needs `env.stat` (the CLI provides `stat`); without it, counts are read from the files as before. The observation reports `timings` per check and `cache` counts, and a dry run never writes the cache. Since 3.52.0 the cache file also stores the `previous` observation summary, so the next observation can compare its total, ok count, failed checks and elapsed time with the last saved one.

In the page the agent runs a light observation: the running version, the what's new list, the extension version (`window.__RA_EXT__`) and the memory.

## DECIDE

`decide(observation)` runs the rules and returns candidates sorted by score:

`{ id, kind, context, title, reason, base, score, expected }`

The score is:

```
score = base * (0.25 + 0.75 * effective_rate) * retry
```

It is the same `base * (0.25 + 0.75 * rate(kind))` formula from 3.48.0, with the context-aware and recency-weighted `effective_rate` in place of `rate(kind)`. `retry` is `RETRY_DAMPEN = 0.85` when the last act of that kind and scope failed (3.50.0), and 1 otherwise, so a just-failed action is retried only when nothing better is open. Since 3.51.0 the damp fades with time: `retry = 1 - (1 - 0.85) * 0.5 ^ (age / RETRY_HALF_LIFE_MS)` with a 24-hour half-life, so it is 0.85 right after the failure, 0.925 after one day and 0.9625 after two days.

- `rate(kind) = (wins + 1) / (wins + losses + 2)` (Laplace prior, starts at 0.5).
- `context_rate(kind, context)`: the same Laplace formula over the stats of that kind and scope; an unseen scope uses `rate(kind)`.
- `blend_rate = context seen ? 0.5 * rate(kind) + 0.5 * context_rate : rate(kind)`.
- `recent_rate`: the last 10 acts of the kind (or of the kind and scope when it has history), with weight `RECENT_DECAY = 0.8` per older act and `0.5 ^ (age / 14 days)` for time (3.50.0, `RECENT_HALF_LIFE_MS`): `(weighted_wins + 1) / (weighted_sum + 2)`. An old win fades even while it is still inside the last 10 acts.
- `effective_rate = 0.5 * blend_rate + 0.5 * recent_rate`.

Ties break by `base`, then `kind`. Near-tie exploration (3.50.0): when the top open candidate comes from a well-known kind (6 tries or more, `EXPLORE_TRIES`) and another open candidate of a different kind has 1 try or fewer (`EXPLORE_MAX_TRIES`) and at least 85% of the top score (`EXPLORE_RATIO`), `run_cycle` runs the little-used action and reports `explored: true`, `explore_reason: 'low_confidence'`. Exploration rests (3.51.0) when the last two low-confidence explorations both failed and the newest one is less than 12 hours old (`EXPLORE_FAIL_STREAK = 2`, `EXPLORE_REST_MS`); a successful exploration resets the rest. Exploration also has a budget (3.52.0): at most 4 low-confidence tries in the last 24 hours (`EXPLORE_DAILY_MAX = 4`, `EXPLORE_WINDOW_MS = 24 * 3600 * 1000`, counted from the history by `explorationsInWindow` and reported by `exploration_budget`); when the budget is spent the agent stays on the top open action. When several fresh kinds qualify, `chooseOpen` picks the least-tried kind first, then the highest score. The rules:

| Failing check | Action kind | Base |
|---|---|---|
| `version` | `fix_version` | 0.95 |
| `build` | `rebuild_userscript` | 0.92 |
| `header` | `fix_header` | 0.9 |
| `checksums` | `refresh_extension` | 0.88 |
| `extension` (3.50.0) | `refresh_extension` | 0.87 |
| `readme` | `fix_readme_truth` | 0.86 |
| `workflow` (3.50.0) | `fix_workflow` | 0.8 |
| `whats_new` | `fix_whats_new` | 0.84 |
| `english` | `fix_english` | 0.78 |
| `gates` | `refresh_gates` | 0.72 |
| `docs` (research note missing) | `add_research_note` | 0.65 |
| `docs` (broken local README link, 3.50.0) | `fix_docs_links` | 0.7 |
| `links` (broken local docs link, 3.51.0) | `fix_links` | 0.75 |
| `changelog` (over the size limit, 3.52.0) | `archive_changelog` | 0.74 |
| `gitignore` (3.53.0) | `fix_gitignore` | 0.7 |
| `archive` (3.53.0) | `fix_archive_intro` | 0.68 |
| `tests` (saved result has failures) | `refresh_tests` | 0.82 |
| `tests` (no saved result or older than 24 h) | `refresh_tests` | 0.6 |
| `memory` | `memory_health` | 0.4 |

When nothing needs a fix, the agent still checks memory health (`memory_health`, base 0.2) so it never sits idle. In the page, an extension version mismatch adds `fix_version` with context `ext_version`.

## ACT

`act(candidate, options)` applies the action for real. Every action is safe and idempotent: running it twice changes nothing the second time. `options.dryRun` computes what would change without writing files. An action that cannot run here returns `{ ok: false, detail }` honestly.

- `fix_version`: syncs every version copy to `VERSION`.
- `fix_whats_new`: copies `WHATS_NEW` into `FALLBACK_WHATS_NEW` in `extension/popup.js` and rebuilds the extension zip in Node mode, so the package stays current.
- `rebuild_userscript`: runs `node tools/build-userscript.mjs` and copies the result into `extension/`.
- `fix_header` (3.49.0): repairs the userscript header in `src/00-header.js`: wrong lines are replaced and missing lines (`@name`, `@namespace`, `@author`, `@updateURL`, `@downloadURL`, `@supportURL`, `@run-at`, `@noframes`, `@match`, `@grant`) are added before the closing header line.
- `refresh_extension`: runs `node tools/build-extension.mjs` (zip, icons, `SHA256SUMS.txt`, `_rel/` copies) and then re-runs the `extension` check (3.50.0); it returns `{ ok: false }` when issues remain after the rebuild.
- `fix_readme_truth`: updates the README zip name, latest round, metadata version, test count and research range.
- `refresh_gates` (3.49.0): runs `node tools/agent-gate.mjs` and `node tools/popup-gate.mjs`. It returns `{ ok: false }` with the tool error when Playwright or Edge is missing.
- `add_research_note`: writes `docs/research/round-<version>.md` from the observation when it is missing.
- `fix_english`: replaces Spanish leftovers in the main docs with simple English.
- `fix_docs_links` (3.50.0): turns a broken local markdown link in `README.md` into its label text (images and external links are left alone).
- `fix_links` (3.51.0): repairs broken local markdown links in `docs/**/*.md`. When the target exists from the repo root, the link is rewritten to the right relative path from that file (the anchor stays, e.g. `docs/APPEAL.md` -> `APPEAL.md` in `docs/changes.md`); otherwise the link becomes its label text. Images and external links are left alone. Idempotent.
- `archive_changelog` (3.52.0): when `CHANGELOG.md` is over 20,000 bytes, moves the oldest `## ` rounds into `docs/changelog-archive.md` (newest first, before the older rounds, intro updated to `Rounds before <version>, newest first.`) until `CHANGELOG.md` is under 19,000 bytes (`CHANGELOG_TARGET_BYTES`), keeping at least one round. It fails honestly when `CHANGELOG.md` or the archive file is missing or when there is no old round to move. Dry-run reports `would move ...`; idempotent.
- `fix_gitignore` (3.53.0): appends the missing required lines to `.gitignore` (or creates the file with all of them). Dry-run reports `would add ...` or `would create ...`; when every line is there it reports `.gitignore has every required line`. Safe and idempotent.
- `fix_archive_intro` (3.53.0): repairs the `docs/changelog-archive.md` header (`# Changelog archive`) and intro (`Rounds before <oldest>, newest first.` from `CHANGELOG.md`). It fails honestly when the archive or `CHANGELOG.md` is missing, when `CHANGELOG.md` has no rounds, or when the archive rounds are out of order or overlap the current rounds (`the archive order or duplicate rounds need a manual fix`). Dry-run reports `would update the archive intro to ...`; idempotent.
- `fix_workflow` (3.50.0): restores the canonical `.github/workflows/check.yml` when a required trigger or step is missing. Safe and idempotent.
- `refresh_tests`: runs `node --test tests/*.test.js` and saves the result in `.agent/tests.json`.
- `memory_health`: normalizes the memory file, drops blocks whose cooldown ended more than 7 days ago (`STALE_BLOCK_MS`) and empty scopes, and reports `pruned N stale blocks` when it drops any.

The agent never publishes a release, never force-pushes, never deletes user data and never touches secrets.

## LEARN

`learn(candidate, result)` saves every outcome to the memory file and returns the new summary.

- `stats[kind]`: `tries + 1`, `wins + 1` or `losses + 1`, `last` time, `streak` (consecutive failures of the kind, reset to 0 on a success), `win_streak` (3.50.0: consecutive wins of the kind, reset to 0 on a failure) and `contexts[context]` with the same counters per scope (including its own `streak` and `win_streak`).
- `history`: one record per act `{ ts, kind, context, score, ok, detail }`, capped at 200 newest entries. Explored acts add `explored: true` and `explore_reason` (3.51.0). A retry of an expired block (a probe) adds `probe: true` (3.52.0).
- A failed act counts consecutive failures for `(kind, context)`. When an action has failed twice in a row, the pair goes to `blocked` with `{ kind, context, failures, since, until }`.
- Cooldown (3.49.0): `until = now + min(48 h, 6 h * 2^(failures - 2))`, so 6 hours after the second failure, 12 after the third, 24 after the fourth and 48 hours from the fifth. While the cooldown runs the pair is skipped; when it ends the agent probes it once. A success clears the count and removes the block.
- `hit_rate()` = total wins / total tries (0 when there are no tries).
- `confidence` = `tries / (tries + 4)` per kind and overall (0 when there are no tries). `status()` also returns `contexts_detail` per kind (3.50.0): wins, losses, tries, last time, rate, recent rate, confidence, failure streak and win streak for each scope, plus `win_streak` per kind. `status()` adds `explored: { tries, wins, hit_rate }` (3.51.0) over the explored history entries and `probes: { tries, wins, hit_rate }` (3.52.0) over the probe history entries, plus `last` (the newest history record or `null`).
- Retry dampen fades with time (3.51.0, see DECIDE) and exploration rests for 12 hours after two failed low-confidence tries (3.51.0).
- Failure streak fade (3.53.0): a failure streak resets when the last failure of that kind or scope is older than 7 days (`STREAK_FADE_MS = 7 * 24 * 3600 * 1000`), and `trailingFailures` stops counting at a failure older than that. Two failures more than 7 days apart do not block the pair; two failures close together still do.

`run_cycle(options)` runs OBSERVE, DECIDE, skips blocked candidates (and expired blocks are probes), acts the best open one, LEARNs and returns:

`{ observation, candidates, chosen, explored, explore_reason, skipped_blocked, result, memory: { hit_rate, confidence, per_kind, blocked, explored, probes }, report_line }`

- `explored` is true when the top-ranked candidate was blocked and a lower-ranked open action ran, or when the near-tie exploration rule picked a little-used action.
- When the chosen action has an expired block for its kind and scope, the retry is a probe: `learn` marks the history record `probe: true` and a success clears the block (3.52.0).
- `explore_reason` (3.50.0) is `'blocked_top'`, `'low_confidence'` or `null`.
- `skipped_blocked` lists the ids skipped by an active block or cooldown.
- `report_line` is the same one-line text everywhere:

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
    "fix_version": {
      "wins": 2,
      "losses": 1,
      "tries": 3,
      "streak": 0,
      "win_streak": 1,
      "last": "2026-12-29T21:00:00.000Z",
      "contexts": {
        "version": { "wins": 2, "losses": 0, "tries": 2, "streak": 0, "win_streak": 1, "last": "2026-12-29T21:00:00.000Z" },
        "ext_version": { "wins": 0, "losses": 1, "tries": 1, "streak": 1, "win_streak": 0, "last": "2026-12-29T20:30:00.000Z" }
      }
    }
  },
  "blocked": [
    { "kind": "fix_whats_new", "context": "whats_new", "failures": 2, "since": "2026-12-29T20:00:00.000Z", "until": "2026-12-30T02:00:00.000Z" }
  ],
  "history": [
    { "ts": "2026-12-29T21:00:00.000Z", "kind": "memory_health", "context": "memory", "score": 0.125, "ok": true, "detail": "memory is clean" }
  ]
}
```

A 3.48.0 or 3.49.0 memory file (without `win_streak`, `contexts` or `until`) loads fine: the agent adds the new fields on the next act, and an old block without `until` stays active until a success clears it. The page keeps the same schema in `ra_repo_agent_mem_v1`. The agent runs a light cycle at boot when the last one is 6 hours old or older.

## CLI

```
node tools/agent-cli.mjs run [--dry-run] [--json] [--no-tests] [--no-network]
node tools/agent-cli.mjs status [--json]
node tools/agent-cli.mjs reset-memory
```

- `run`: one full cycle. With `--json` it prints the full report. `--dry-run` reports without acting or learning. `--no-tests` skips the test suite candidate. `--no-network` skips the `gh` CI lookup (fast, offline).
- `status`: the memory summary: the line, hit rate, overall confidence, per-kind stats (rate, confidence, recent rate, failure and win streak, and the per-scope confidence in brackets), the exploration hit rate (`explored: wins/tries (NN%)`), the probe hit rate (`probes: wins/tries (NN%)` or `probes: none yet`, 3.52.0), blocked list with `until`, last history entry and memory path.
- `reset-memory`: archives the old memory to `.agent/memory.archive-<timestamp>.json` and starts fresh.
- `--root <dir>` and `--memory <file>` point the CLI at another checkout or memory file.
- Child processes run with `windowsHide: true`: no window ever opens.

The same core is `src/35-repo-agent.js` (built into the userscript). The Node CLI imports it directly, so the CLI and the page share the same rules, actions, schema and line format. The CLI env also provides `stat` (size and mtime) for the test-count cache and `readBytes` for the zip check.

## Panel and popup line

The panel and the popup show one line in a light paper strip:

```
agent: check memory health · hit rate 100% (1/1) · 0 blocked
```

Hovering the line shows the confidence summary (3.49.0): `confidence 20% · memory_health 1/1 (conf 20%)`. The panel strip sits between the AI agent card and the reset button and shows in Simple and Advanced. The popup shows the same line and tooltip from the status payload (`repoAgent.line`, `repoAgent.summary`).

## Tests

`tests/round3480.test.js` proves the base learning rules (initial rate 0.5, scores use it, success raises the rate and the score, two failures block a pair, a success clears a block, memory persists, dry-run writes nothing), the real actions on a temp copy of the repo, the real `run` cycle writing `.agent/memory.json`, and the panel, popup and docs.

`tests/round3490.test.js` proves the 3.49.0 improvements: the header check and `fix_header`, the gates check and `refresh_gates` (including honest failure), context-aware rates, the recency-weighted rate, the failure streak and per-kind confidence, the cooldown and the probe, the explored lower-ranked action, the faster observation (in-memory build check, read cache, summary, CI cache), the real actions on a repo copy, the CLI status with confidence, old memory compatibility and the panel, popup, docs and gates.

`tests/round3500.test.js` proves the 3.50.0 improvements: the `extension` check (manifest fields, referenced files and a stale zip caught by CRC32) and `refresh_extension` re-checking the package, the `workflow` check and `fix_workflow` (dry-run, restore and idempotent), `fix_docs_links`, retry dampening, the time-faded recency rate, near-tie exploration, win streaks, per-scope confidence in `status` and the CLI text, `memory_health` pruning stale blocks, the observation `memory` summary, the real actions on a repo copy, the real CLI cycle and the docs, gates and package.

`tests/round3530.test.js` proves the 3.53.0 improvements: the `gitignore` check and `fix_gitignore` (append, create, dry-run, idempotent), the `archive` check and `fix_archive_intro` (header and intro repair, honest failures, order and overlap detection, dry-run and idempotent), the observation `delta`, the 7-day failure streak fade, old memory compatibility, the real CLI cycle and the real repo checks.

`tests/round3520.test.js` proves the 3.52.0 improvements: the `changelog` check and the `archive_changelog` action (dry-run, real move to the archive, intro update, idempotent, honest failures, UTF-8 byte counts), the exploration budget (4 tries per 24 hours) and the least-tried pick, probe tracking in the history, `status` and the CLI text, the `previous` observation summary, the extra `memory` fields, old memory compatibility and the real run cycle.

`tests/round3510.test.js` proves the 3.51.0 improvements: the `links` check and `fix_links` (root-relative rewrite, dead link unlinked, anchors, images and external links untouched, dry-run and idempotent), the time-faded retry damp, explored history and the `status` exploration summary, the exploration rest after two failed tries, the observation `timings` and `cache` counts, the test-count cache (warm observation reads no test files, changed files are re-read), the CLI `status` text and the docs, gates and package.
