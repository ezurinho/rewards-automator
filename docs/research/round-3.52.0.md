# Round 3.52.0 — repo agent changelog budget, probes and exploration budget

## What the research says

- The daily web search quota for this workspace was used up on 2026-12-30, so this round has no new web sources. It builds on the 3.48.0, 3.49.0, 3.50.0 and 3.51.0 research notes in this folder and on a read of the live 3.51.0 script.
- The bandit notes from 3.49.0 to 3.51.0 (sliding-window and discounted UCB, Auer et al., AFF-greedy) still apply: exploration is a small budget spent on uncertain arms. A hard cap of 4 low-confidence tries per rolling 24 hours keeps the budget small, and picking the least-tried fresh kind first spends each try where the data is thinnest.
- Self-healing CI notes from 3.50.0 say a retry should only run when the failure signature changed. Marking a retry after a cooldown as a probe (`probe: true`) separates these planned retries from normal acts, so `status` can show whether probes pay off.
- Changelogs grow without bound when every round prepends a section. A size check (20,000 bytes) with a safe archive action (move the oldest rounds to the archive file until the current file is under 19,000 bytes) keeps `CHANGELOG.md` readable without losing history.
- Observation output is more useful when it can be compared with the last run: storing a small `previous` summary (total, ok, failed checks, elapsed time) in the observation cache shows regressions at a glance.

## The changes

- New check `changelog` (`checkChangelog`) and action `archive_changelog` (`archiveChangelogPlan`, `actArchiveChangelog`): `CHANGELOG.md` stays at 20,000 bytes or less (`CHANGELOG_MAX_BYTES`); over the limit, the oldest rounds move to `docs/changelog-archive.md` until `CHANGELOG.md` is under 19,000 bytes (`CHANGELOG_TARGET_BYTES`), newest first, intro updated, at least one round kept. Base 0.74, dry-run and idempotent.
- Exploration budget: 4 low-confidence tries per rolling 24 hours (`EXPLORE_DAILY_MAX = 4`, `EXPLORE_WINDOW_MS = 24 * 3600 * 1000`); `exploration_budget` reports `{ used, max, left }`.
- Least-tried exploration: `chooseOpen` picks the fresh kind with the fewest tries first, then the highest score.
- Probe tracking: `probe: true` in the history, `probes: { tries, wins, hit_rate }` in `status()`, and a `probes:` line in the CLI status text.
- More useful observation: `previous` summary in the observation and `.agent/obs-cache.json`; `memory` adds `explored`, `probes` and `last`.
- Version 3.52.0, docs, tests and the release package.

## Sources

- No new web sources this round (daily quota used up on 2026-12-30). Prior notes: `docs/research/round-3.49.0.md`, `docs/research/round-3.50.0.md` and `docs/research/round-3.51.0.md`.
