# Research note — rewards-automator 2.45.0

Date: 2026-12-22. Goal: make auto-update real, safe and automatic. Every
update must be a GitHub release with a tag. The script must check, download,
verify and install with no manual steps, and fail closed on any bad file.

## What I read

| Source | What it says | What I took |
|---|---|---|
| [Tampermonkey docs — userscript header](https://www.tampermonkey.net/documentation.php) | `@updateURL`, `@downloadURL` and `@version` turn on the update check. Tampermonkey reads the metadata from `@updateURL` and downloads from `@downloadURL`. | Point both at the latest release asset. Keep the header grants and matches stable. |
| [Tampermonkey issue #914](https://github.com/Tampermonkey/tampermonkey/issues/914) and [#2247](https://github.com/Tampermonkey/tampermonkey/issues/2247) | With **Don't ask me for simple script updates** on, updates install with no tab. A change to grants, matches or other powerful header keys opens a validation tab. | Do not change `@grant`, `@match` or `@connect` in this release. Document the two settings. |
| [Tampermonkey issue #2259](https://github.com/Tampermonkey/tampermonkey/issues/2259) | Some updates still open a validation tab when the header changes a lot. Violentmonkey updates silently. | Keep the header stable. The in-panel updater stays as a verified fallback. |
| [GitHub Docs — linking to releases](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases) | `releases/latest/download/<asset>` links to the asset of the latest release. | Use it for `@updateURL` and `@downloadURL`. |
| [GitHub Docs — immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases) | Immutable releases lock the tag and the assets after publish. | Pin every download to the exact tag (`releases/download/vX.Y.Z/...`). A tag is stable even without the repo setting. |
| Real userscripts: [esgst](https://github.com/Tampermonkey/tampermonkey/issues/788), [voice-over-translation](https://github.com/ilyhalight/voice-over-translation/issues/1907), [soft98-pro](https://github.com/DRSDavidSoft/soft98-pro) | They use `@updateURL https://github.com/<owner>/<repo>/releases/latest/download/<name>.user.js`. | This is a known working pattern for Tampermonkey. |
| [PulseGrab commit 7924db6](https://github.com/h3x4d3x4/PulseGrab/commit/7924db6e5d4f3920413635948acbeacfc911fea9) | GitHub release assets redirect to `release-assets.githubusercontent.com` and `objects.githubusercontent.com`. `GM_xmlhttpRequest` blocks hosts that are not in `@connect`. | Keep both redirect hosts in `@connect` (already there since 2.25.0). |
| [Memfault — secure firmware updates with code signing](https://interrupt.memfault.com/blog/secure-firmware-updates-with-code-signing/) | Verify the artifact before install. Fail closed. Keep a rollback path. | Check SHA-256 and `@version` before install. Keep a rollback pointer to the last good version. |
| [Encryption Consulting — code signing best practices](https://www.encryptionconsulting.com/code-signing-best-practices-in-the-sdlc/) | Failure handling must fail closed. Rollback means going back to the last known-good version. | No checksum, no hash, wrong hash or wrong version: no install. Rollback uses the old tag and its checksum file. |
| [GitHub API — releases](https://docs2.lfe.io/v3/repos/releases/) | The release API returns the tag, the body and each asset `browser_download_url`. | The API stays the primary check. Missing assets fall back to tag-pinned URLs, not `latest`. |

## What I checked live (read-only)

- `curl -sI https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js`
  answers `302` to `https://github.com/ezurinho/rewards-automator/releases/download/v2.41.1/rewards-automator.user.js`.
  The tag-pinned asset URL is the real target.
- The latest GitHub release was `v2.41.1` while `main` was at `2.44.0`.
  Releases 2.42.0, 2.43.0 and 2.44.0 were never published. Users on 2.41.1
  could not see the new versions in the panel, and the release asset was old.
- Each old commit has a matching `SHA256SUMS.txt` (checked with `git show`
  and `sha256sum`), so the missing releases can be published from those
  commits without changing a byte.

## Design choices

1. **Native Tampermonkey update from the release asset.** `@updateURL` and
   `@downloadURL` point at
   `https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js`.
   This is the only path that updates with no click. It always serves the
   latest published release, not the moving `main` branch. The header grants,
   matches and connects are unchanged, so the update is a simple update.
2. **Tag-pinned fallback URLs.** The release API gives tag-pinned asset URLs.
   When an asset is missing from the API reply, the fallback is
   `releases/download/v<latest>/<name>`, not `releases/latest/download/<name>`.
   The raw fallback is `raw.githubusercontent.com/.../v<latest>/<name>`.
   The old raw checksum fallback read `main`; now it reads the same tag.
   A tag cannot move between the check and the download.
3. **Fail closed on checksum and version.** The download is refused when the
   checksum file is missing, the hash cannot be computed, the hash does not
   match, or the `@version` inside the file is not the release version. The
   version check catches a checksum file from another release and blocks a
   downgrade by mistake.
4. **SHA-256 without `crypto.subtle`.** `crypto.subtle` is used first. When it
   is missing or rejects, a small pure-JS SHA-256 computes the same digest.
   The check never turns into "checksum n/a".
5. **Rollback safety net.** `ra_good_v1` stores the last version that booted
   fine. `ra_prev_good_v1` stores the one before it. When a previous good
   version exists, the menu shows **Roll back to vX**. It downloads that old
   tag, checks it against the old tag's `SHA256SUMS.txt`, checks its
   `@version`, and only then opens the install page. Old releases stay
   published so the rollback URL exists.
6. **Every update is a release.** `tools/release.mjs` checks the header
   version, the `VERSION` constant, `SHA256SUMS.txt`, `_rel/` and the
   CHANGELOG section. Then it runs the tests, pushes the tag `vX.Y.Z`, and
   creates the GitHub release with `rewards-automator.user.js` and
   `SHA256SUMS.txt`. `--dry-run` prints the plan with no network.
7. **Backfill.** Releases 2.42.0, 2.43.0 and 2.44.0 are published from their
   own commits with their own files and checksums. Nothing stays local.

## What I could not verify here

- A real Tampermonkey update run in a browser. There is no browser or
  Tampermonkey extension in this environment. The update path is covered by
  offline tests with mocked HTTP, mocked storage and real SHA-256 vectors
  against Node crypto.
- The GitHub release creation itself is checked after publish with
  `gh release view` and `sha256sum` on the downloaded assets.
