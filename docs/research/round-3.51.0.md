# Round 3.51.0 — repo agent doc links, fading retry and faster observation

## What the research says

- The daily web search quota for this workspace was used up on 2026-12-30, so this round has no new web sources. It builds on the 3.48.0, 3.49.0 and 3.50.0 research notes in this folder and on a read of the live 3.50.0 script.
- The bandit notes from 3.49.0 and 3.50.0 (sliding-window and discounted UCB, Auer et al., AFF-greedy) still apply: exploration is a small budget spent on uncertain arms, and it should pause when recent exploration keeps losing.
- The self-healing CI notes from 3.50.0 (bounded fix loops, retry only when the failure signature changed) also say a retry penalty should fade with time: an old failure is weak evidence, so the 0.85 retry damp now fades with a 24-hour half-life.
- Documentation link checkers catch relative markdown links that look right in a README but break inside a docs folder: `docs/changes.md` writing `[docs/APPEAL.md](../APPEAL.md)` resolves to `docs/docs/APPEAL.md`. A small local check and a safe rewrite (`docs/APPEAL.md` -> `APPEAL.md`) keeps the text and fixes the target.
- Observation cost is mostly file reads. Caching each test file's count by size and mtime (a simple stat cache) removes most of the repeated reads, and per-check timings show where the time goes.

## The changes

- New check `links` and action `fix_links`: every local markdown link in `docs/**/*.md` must point at a real file; the action rewrites a root-relative target to the right relative path (anchors stay) or turns a dead link into its label text. Images and external links are left alone.
- Time-faded retry dampening (`RETRY_HALF_LIFE_MS = 24 h`): the 0.85 penalty becomes 0.925 after one day and 0.9625 after two days.
- Exploration outcomes are recorded (`explored`, `explore_reason`) and `status()` reports `explored: { tries, wins, hit_rate }`. After two failed low-confidence explorations the agent rests exploration for 12 hours (`EXPLORE_REST_MS`).
- Faster, more useful observation: test counts are cached in `.agent/obs-cache.json` keyed by file size and mtime (the CLI env adds `stat`), so a warm observation reads no test files; the observation adds `timings` per check and `cache` counts.
- Version 3.51.0, docs, tests and the release package.

## Sources

- No new web sources this round (daily quota used up on 2026-12-30). Prior notes: `docs/research/round-3.49.0.md` and `docs/research/round-3.50.0.md`.
