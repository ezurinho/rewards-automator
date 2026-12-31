# Round 3.53.0 — repo agent ignore file, changelog archive check and streak fade

## What the research says

- The daily web search quota for this workspace was used up on 2026-12-30, so this round has no new web sources. It builds on the 3.48.0 to 3.52.0 research notes in this folder and on a read of the live 3.52.0 script.
- The bandit notes from 3.49.0 to 3.52.0 (sliding-window and discounted UCB, Auer et al., AFF-greedy) still apply: a failure streak should measure recent evidence, not stale evidence. A failure older than 7 days says little about today, so the streak fades after 7 days (`STREAK_FADE_MS`) and old failures stop counting in `trailingFailures`.
- Self-healing CI notes from 3.50.0 say a check should verify a real invariant that can break in normal work. Two repo files were not checked yet: `.gitignore` (a missing cache line can leak local test or agent state into git) and the changelog archive (a moved round can leave the archive intro or order out of date). Both now have a check and a small idempotent action.
- Observation output is easier to read when it can be compared with the last run. The 3.52.0 `previous` summary is now paired with a `delta` (`ok`, `total`, `failed_added`, `failed_fixed`, `elapsed_ms`), so a regression or a fix shows up at a glance.
- Safe fixes stay small: `fix_gitignore` only appends missing lines, and `fix_archive_intro` only repairs the title and intro and reports a manual fix when the archive order or overlapping rounds are wrong.

## The changes

- New check `gitignore` (`checkGitignore`) and action `fix_gitignore` (`actFixGitignore`): required lines in `.gitignore`, append or create, dry-run and idempotent. Base 0.7, context `gitignore`.
- New check `archive` (`checkChangelogArchive`, `archiveState`) and action `fix_archive_intro` (`actFixArchiveIntro`): archive title, intro for the oldest `CHANGELOG.md` round, newest-first rounds strictly older than it and no duplicates. Base 0.68, context `archive`; honest failures for missing files or manual order fixes.
- Observation `delta` against `previous`.
- Time-faded failure streak: `STREAK_FADE_MS = 7 * 24 * 3600 * 1000`; the streak resets when the last failure is older than the window and `trailingFailures` stops at an old failure.
- Version 3.53.0, docs, tests and the release package.

## Sources

- No new web sources this round (daily quota used up on 2026-12-30). Prior notes: `docs/research/round-3.49.0.md`, `docs/research/round-3.50.0.md`, `docs/research/round-3.51.0.md` and `docs/research/round-3.52.0.md`.
