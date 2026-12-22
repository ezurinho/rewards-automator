# Security Policy

## Supported versions

Only the latest published release gets fixes. Security fixes ship in the
newest tag; older versions are snapshots with no support.

## Reporting a vulnerability

Use GitHub private vulnerability reporting on this repository:

1. Open the **Security** tab.
2. Choose **Report a vulnerability**.
3. Include the installed `@version`, browser and Tampermonkey version, the
   steps that reproduce the problem, the expected result and any console
   excerpt.

Do not open a public issue for a security problem. Do not attach cookies,
session tokens, account email, live points history or screenshots with
personal data.

## What this is

`rewards-automator.user.js` is a single-file Tampermonkey userscript for
`bing.com`, `rewards.bing.com` and `rewards.microsoft.com`. It has no build
step, no dependencies and no server of its own.

- **Logged-in session.** It runs inside the browser tab signed in to the
  user's Microsoft account and uses that session for Bing searches, the
  Rewards dashboard, its server actions and `rewards.bing.com/api/getuserinfo`.
  It never reads the password and never sends credentials anywhere else.
- **Local storage.** Settings, progress, goal, claim history and offer IDs are
  kept through `GM_setValue` / `GM_getValue` in the userscript manager's
  storage.
- **Network reach.** Beyond Bing and Rewards hosts, it talks only to
  `api.github.com`, `github.com`, `raw.githubusercontent.com` and the GitHub
  release asset hosts declared in the header `@connect` list.
- **Update check.** It asks the GitHub releases API for the latest release,
  falls back to the raw `main` script header, and installs an update only
  after the downloaded file matches that tag's `SHA256SUMS.txt` and carries
  the release `@version`. Native Tampermonkey updates read the latest
  release asset directly (`releases/latest/download/rewards-automator.user.js`),
  never the moving `main` branch.

## Threat model

The asset worth protecting is the signed-in Microsoft account and the
browser session around it. The script should never send session data to a
host outside the `@connect` list, never install an update whose SHA-256 does
not match `SHA256SUMS.txt`, and never touch a page outside the matched Bing
and Rewards hosts.

## Known gaps

- The userscript runs in page context with page privileges (`unsafeWindow`
  is granted). The page and the panel share one DOM; this is not a sandbox
  against a compromised Bing page or another extension in the same tab.
- Not affiliated with Microsoft. Bing, Rewards and the account are Microsoft's.
- Automating searches is against the Microsoft Rewards terms. Microsoft can
  apply cooldowns, void points or suspend the account. Account loss from
  running automation on an account is a known risk, not a vulnerability.
- A locally modified copy of the script behaves differently and is not in
  scope.

## Scope

- The userscript and its update path: release lookup, download, checksum
  comparison and install hand-off.
- The release and check pipeline: `SHA256SUMS.txt` matching the published
  `rewards-automator.user.js`, and workflow pinning.
- A report that the update installs a file whose digest or `@version` does
  not match, that the update reads a mutable branch or `latest` URL after
  the tag is known, or that data leaves the tab to a host outside the
  declared `@connect` list, is the most useful kind.

## Out of scope

- Bing or Rewards layout, API or selector changes that break the run without
  exposing data.
- Account bans, cooldowns or voided points from automation.
- Vulnerabilities in Tampermonkey, the browser or a Bing page itself.
- Missing features or panel styling.

This project has no bug bounty.
