# Audit round 3.43.0

An outside audit (ChatGPT) read the repo and made four claims. This page says what was real, what was not, and what changed.

## 1. The userscript is one 1.26 MB file — real

- `rewards-automator.user.js` was one file of 19,960 lines and 1,261,146 characters.
- The source now lives in 17 modules under `src/` (`00-header.js` to `99-boot.js`).
- `node tools/build-userscript.mjs` joins them in name order into `rewards-automator.user.js`.
- `--check` fails when the built file is stale. `tools/build-extension.mjs`, `tools/build-desktop.mjs` and `tools/release.mjs` run the build or the check.
- The first build was byte-identical to the old file (sha256 `96d3e431…`), so the split changed nothing in behavior.

## 2. README 362 KB and CHANGELOG 295 KB — real

- `README.md` was 362,783 bytes and `CHANGELOG.md` was 295,195 bytes.
- The feature table moved to `docs/features.md` (66 KB).
- The "What X changes" sections moved to `docs/changes.md` (256 KB).
- The old changelog entries (3.19.0 and older) moved to `docs/changelog-archive.md` (284 KB).
- `README.md` is now 39 KB and `CHANGELOG.md` is 12.8 KB. Both link to the docs.

## 3. unsafeWindow privileges and the suspension — half real

- **unsafeWindow: not real.** The userscript has zero `unsafeWindow` calls. It runs with `@grant GM_getValue`, `GM_setValue`, `GM_deleteValue`, `GM_registerMenuCommand`, `GM_xmlhttpRequest`, `GM_notification` and `GM_openInTab`, so Tampermonkey runs it in its sandbox. The Edge extension injects `shim.js` and the userscript with `chrome.scripting.executeScript` and no `world: 'MAIN'`, so it runs in the isolated world. The page cannot see `window.__RA_AGENT__` or `window.__RA_EXT_HOOK__`.
- **Test hook: hardened.** `window.__RA_AGENT__` is now only exposed when a gate sets `window.__RA_GATE__ = true`. In normal use it does not exist.
- **Suspension gaps: real.** The 5 s `refreshStats` timer and 14 other functions could still send requests after a suspension was recorded. Now `refreshStats`, `httpPost`, `gmRequestText`, `fetchStatsApi`, `fetchFlyoutStats`, `fetchFlightStats`, `fetchCatalog`, `maybeClaim`, `completeDapiOffers`, `maybeDailySet`, `runAppCommand`, `agentEarn`, `agentGate`, `agentApply` and `agentSecondPass` stop at once while `suspendedNow()` is true.
- **Extension background: fixed.** While `suspendedFlag` is set, `ra-http` answers `{ error: 'suspended' }` and `ra-tab-open` answers `{ ok: false, error: 'suspended' }` for every host except GitHub (updates), and `sendCommand` does nothing.
- The agent gate has a new `suspendedBlock` check: it records a suspension, calls every path, asserts zero new requests, then clears it and asserts a normal request goes out.

## 4. The updater — mostly real

The userscript updater was already solid: it pins the release tag, reads `SHA256SUMS.txt` from the same tag, fails closed, checks `@version`, keeps a rollback copy (`ra_good_v1`, `ra_prev_good_v1`) and verifies the raw fallback against the tag sums. The gaps were in the extension and the desktop app:

- **Extension background fallback: fixed.** `RAW_SCRIPT` read `raw.githubusercontent.com/.../main/...` (a moving branch). It now reads `releases/latest/download/rewards-automator.user.js`.
- **Extension update page: fixed.** It now checks the unzipped `rewards-automator.user.js` sha256 against the `SHA256SUMS.txt` line, checks `manifest.json` version equals the release version, rejects a version string that is not `x.y.z`, and rejects zip entries with `..`, a leading `/`, a backslash or a colon.
- **Desktop userscript update: fixed.** `UpdateUserScriptAsync` now hashes the downloaded bytes and compares them with `SHA256SUMS.txt` of that release tag (`releases/download/v<ver>/SHA256SUMS.txt`, then raw at the tag). No sums or a mismatch stops the update.
- **Desktop exe update: fixed.** `CheckExeUpdateAsync` now fails closed when the release asset has no `sha256:` digest, and rejects a tag that is not version-like.
