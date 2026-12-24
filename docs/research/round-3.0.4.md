# Round 3.0.4 research: Edge, Tampermonkey and the Diagnose command

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 3.0.4 change: a user on Edge with Tampermonkey installed and enabled said
the script does not show on `/dashboard` or anywhere. The round adds a
Diagnose command, makes the chip and the panel harder to hide, and explains
the Edge step in the install help and the README.

## 1. What the sources say about Edge and Tampermonkey

- **Chrome and Edge 138+ need a switch for user scripts.** Tampermonkey FAQ
  Q209 ("Why is my script not running in Chrome / Edge?") says Chrome-based
  browsers turned off user scripts by default in version 138. The user has to
  turn on **Allow user scripts** on the extension details page, or turn on
  **Developer mode** on the extensions page. Without it Tampermonkey shows
  "Please enable the `Allow User Scripts` extension setting" and runs nothing.
- **Edge has its own way.** The Tampermonkey FAQ and the Edge guides (gHacks,
  2026) say for Edge the switch is **Developer mode** on `edge://extensions`.
  Edge 159 also has the **Allow user scripts** switch on the Tampermonkey
  details page (`edge://extensions` -> Tampermonkey -> Details). Both work;
  the install help and the README name both.
- **The switch is per extension and per browser profile.** Turning it on in
  one profile does not turn it on in another, and after turning it on the
  open tabs must be reloaded so the content scripts are added again.
- **The script must also be enabled in the Tampermonkey dashboard.** A script
  that is installed but switched off, or one that shows "The origin of this
  script can't be determined", does not run. The Diagnose command shows
  whether the script runs at all.
- **The dashboard URL did not change.** `rewards.bing.com/dashboard` and
  `rewards.microsoft.com/dashboard` both answer 200 and the second one
  redirects to the first. The `@match` lines cover `https://www.bing.com/*`,
  `https://*.bing.com/*`, `https://rewards.bing.com/*` and
  `https://rewards.microsoft.com/*`, so the dashboard is covered.
- **The page CSP does not stop a userscript.** The dashboard sends
  `script-src 'nonce-...' 'self' 'strict-dynamic' ...` and
  `require-trusted-types-for 'script'` with `trusted-types default nextjs`.
  Tampermonkey injects the script in its own world, so the page CSP and the
  Trusted Types policy do not block it. A local page with the same CSP ran the
  script fine in Edge.

## 2. What the Edge tests showed

- **Edge 159 runs the script.** Edge 159.0.4402.78 (headless, Playwright with
  `executablePath`) ran the script on `rewards.bing.com/dashboard`,
  `rewards.microsoft.com/dashboard` (redirects to the Bing dashboard) and
  `www.bing.com`: the host, the shadow root, the card and the chip mounted,
  and the version read 3.0.3.
- **Tampermonkey 5.5.1 needs the switch.** With the real Tampermonkey 5.5.1
  (MV3) loaded in Edge, the dashboard said "Please enable the Allow User
  Scripts extension setting" until `userScriptsAccess` was turned on. After
  that the script ran on `www.bing.com`.
- **The test profile is not a real profile.** In the unpacked test profile
  Tampermonkey marked every script as "the origin of this script can't be
  determined" on each new launch (its own check for an unpacked extension),
  and its content scripts did not land in the main frame of the live
  dashboard in that setup, while trivial probe scripts failed there the same
  way. So the test could not prove a code bug in the script; it proved the
  script works in Edge's engine and that the switch and the script state are
  the first things to check on a real profile.
- **What the user can check in one click.** The new **Diagnose (show panel +
  state)** menu item opens the panel and shows the version, the page, the GM
  functions and a storage test. If the box shows, the script runs; if the
  menu item is missing, Tampermonkey is not running the script on that page
  (switch off, script off, or the wrong profile).

## 3. What 3.0.4 changes

- **Diagnose command.** New first item in the Tampermonkey menu:
  `Diagnose (show panel + state)`. It sets `diagOpen = true`, forces
  `state.panelOpen = true` and `userExpandedOnResults = true`, saves, puts the
  host back when it is missing, applies the position and renders. The box
  under the status shows:
  - `Rewards Automator v3.0.4`
  - `page: <host><path>`
  - `panel open: yes · ui: simple|advanced · running: yes|no`
  - `GM: getValue, setValue, deleteValue, xmlhttpRequest, openInTab, notification, menu` (or `missing: ...`)
  - `storage: ok` (a real `GM_setValue` / `GM_getValue` / `GM_deleteValue` test)
  New `diagLines()`, `paintDiag()` and `showDiagnose()`. The box is Advanced
  only (`diagOpen` is not stored, so it closes on reload). Advanced also has a
  small `diagnose` button in the footer next to the version; Simple hides it.
- **One console line at boot.** `[rewards-automator] v3.0.4 running on <url>`
  is logged at the start of `boot()`, so the browser console shows the script
  runs.
- **The chip is always there.** `render()` re-appends the host when the page
  replaced the DOM (`document.documentElement.contains(host)`), and the
  floating chip stays visible whenever the panel is closed, so a saved
  `panelOpen: false` never hides the script.
- **Edge install help.** The install help in Advanced and the README now say:
  open `edge://extensions`, click **Details** on Tampermonkey, turn on
  **Allow user scripts** (or Developer mode), then reload the tab. Both also
  say: if the panel does not show, click **Diagnose** in the Tampermonkey
  menu.
- **What's new note.** `New in 3.0.4: diagnose command, Edge help · month
  arrows, all browsers · streak calendar`.

```text
+--------------------------------------------------+
| Rewards Automator v3.0.4                         |
| page: rewards.bing.com/dashboard                 |
| panel open: yes · ui: advanced · running: no     |
| GM: getValue, setValue, deleteValue,             |
|     xmlhttpRequest, openInTab, notification,     |
|     menu                                         |
| storage: ok                                      |
+--------------------------------------------------+
```

## 4. Sources

- Tampermonkey FAQ Q209, "Why is my script not running in Chrome / Edge?":
  Chrome 138+ and Edge 138+ need Allow user scripts or Developer mode.
- Tampermonkey GitHub discussions #2660: Edge Dev had no Allow user scripts
  switch; Developer mode and the extension configuration fixed it.
- gHacks, "Tampermonkey scripts not working in Edge? Enable Developer mode"
  (2026): the Edge way is Developer mode on `edge://extensions`.
- Microsoft Edge Add-ons help, "Turn on Developer mode": the switch on
  `edge://extensions`.
- MDN Web Docs, "Content Security Policy" and "Trusted Types": page CSP and
  Trusted Types apply to the page world, not to the userscript manager's
  world.
- Tampermonkey docs, "GM_registerMenuCommand", "GM_getValue", "GM_setValue":
  the menu item and the storage calls used by Diagnose.
