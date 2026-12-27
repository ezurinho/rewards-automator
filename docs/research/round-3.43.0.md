# Round 3.43.0 — the audit round

## What the research says

- A single 1.26 MB userscript is hard to review and easy to break: a build step that joins small modules keeps the output identical while making every change reviewable.
- A 362 KB README is a wall of text; a short guide with links to `docs/features.md`, `docs/changes.md` and `docs/changelog-archive.md` reads better and still keeps every detail.
- Tampermonkey runs `@grant` scripts in a sandbox and the Edge extension injects in the isolated world, so the page never sees the script's globals; the only page-visible hook was the test hook, now gated behind `window.__RA_GATE__`.
- A suspended account must not send a single request: every timer, button, command and agent path needs the same guard, and the extension background should refuse too.
- An updater is only as good as its checks: the hash must come from the same release tag as the file, zip entries must stay inside the folder, and a missing digest must stop the update.

## The changes

- `src/` holds 17 modules; `tools/build-userscript.mjs` builds and checks the userscript.
- `docs/features.md`, `docs/changes.md`, `docs/changelog-archive.md` hold the long docs; `README.md` and `CHANGELOG.md` are short.
- 15 suspension guards in the userscript, 3 in the extension background, and the `suspendedBlock` gate check.
- Updater fixes in `extension/background.js`, `extension/update.js` and `desktop/Program.cs`.
- `docs/AUDIT.md` lists each audit claim as real, not real or fixed.

## Tests

- `tests/round3430.test.js` (10 new checks), the agent gate `suspendedBlock` check (87 checks), the popup gate (46 checks) and the Chrome render (95 PNGs).
