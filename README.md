# Rewards Automator

Tampermonkey userscript that runs automated Bing searches for **Microsoft Rewards**, with a floating panel, human pacing, cooldown breaks and a captcha pause.

```
rewards-automator.user.js   single file, no dependencies, installable as-is
```

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) in Edge, Chrome or Firefox.
2. Open the Tampermonkey dashboard -> **Create a new script**.
3. Replace the template with the contents of `rewards-automator.user.js` and save (Ctrl+S).
   Or open the raw `.user.js` URL in the browser and Tampermonkey asks to install it.
4. Open `https://www.bing.com/` or `https://rewards.bing.com/` while signed in to the Microsoft account that has Rewards.

The panel appears top-right. Drag it by the header, minimize it with `–`, reopen it with the floating pill.

## Panel

The card is dark by default ("ink & brass": warm ivory text, one brass accent, a slim progress rail). Motion is 120-220 ms on opacity and transform only, and stops under `prefers-reduced-motion`.

| Control | What it does |
|---|---|
| **Desktop / Mobile / Both** | Which pass to run. `Both` runs the desktop count first, then the mobile count. |
| **Desktop**, **Mobile** | Searches per pass (0-100 each). Defaults: 15 desktop + 5 mobile. |
| **Min (ms)**, **Max (ms)** | Random wait between two searches. Defaults: 15000-30000 ms. Minimum 5000 ms. |
| **Start auto / Stop auto** | Starts or stops the run. |
| Meter + rail + phase chips | Big done count, "of N done", percent, a progress rail and one chip per phase (`0/15`, done turns green). |
| **check update** | Asks GitHub for the latest release. When a newer version exists it reads `update vX.Y.Z` and shows ONE short changelog line with a `release →` link. Otherwise `up to date` or `retry update`. |

Settings and progress are stored with `GM_setValue`, so a run continues across the page navigations it performs. The Tampermonkey menu also has **Start/Stop**, **Check for updates**, **Reset panel position** and **Reset today's progress**.

## One dedicated search tab

Searches never run inside the dashboard tab. From `bing.com` or `rewards.bing.com`, **Start auto** opens **one** extra Bing tab (`https://www.bing.com/?ra=work`) with `GM_openInTab` (a `window.open` named window if that grant is missing). That tab runs the whole loop and is **reused** for every search: it navigates to `https://www.bing.com/search?q=...`, is billed as the work tab (`workTab`), and is never closed or re-opened by the script. No per-search tabs, ever. The dashboard tab stays where it is and only hosts the panel; it hears the work tab through a `BroadcastChannel('rewards-automator')` ping and the `ra_state_ping` storage key, so the meter moves in both tabs. **Stop auto** and finishing the run drop the work-tab flag, so the dashboard is idle again.

## How the engine works

- **Real navigations.** Each search is a full navigation to `https://www.bing.com/search?q=<query>&form=QBLH` in the work tab. A search counts only when the results page actually renders results (`#b_results .b_algo`). This is the reliable way to get credit: plain `fetch` calls usually do not earn points.
- **Realistic queries.** A built-in corpus of 150+ ordinary topics (weather, news, tech, cooking, travel, how-to, sports, health, finance) plus a Bing autosuggest call (`https://api.bing.com/osjson.aspx`) for variety. Queries are de-duplicated per day; no random strings or UUID-style gibberish.
- **Human pacing.** Dwell of 6-14 s on each results page with small scrolls and mouse movement, a random delay between the configured min and max, and a **3-6 minute break after every 4 searches** to stay under the Rewards cooldown.
- **Daily cap warning.** If desktop + mobile exceed 20 searches, the status line shows a warning. The 2026 Rewards layout uses one shared daily search cap (about 5-20 searches per day depending on level and market), so 20 is a practical ceiling.
- **Captcha / block pause.** If the page shows a captcha or "unusual traffic", the run pauses and sends a notification. Clear the check on Bing and press **Start auto** again.
- **Mobile pass.** A userscript cannot change the browser User-Agent. The mobile pass uses Bing's mobile form parameter (`form=QBLH`); since 2026 the PC and mobile buckets are usually merged, so normal searches cover the daily cap. For a separate mobile bucket in a market that still has one, pair the script with a User-Agent switcher extension and run the Mobile mode.
- **Single run.** The `workTab` flag in storage stops a second Bing tab from running the loop: only the work tab advances the engine.

## Updates

The footer button **check update** (menu: **Check for updates**) reads `https://api.github.com/repos/ezurinho/rewards-automator/releases/latest` with `GM_xmlhttpRequest` (or `fetch`). It does not install anything by itself: `update vX.Y.Z` opens the release page, where the `.user.js` and `SHA256SUMS.txt` live. Releases publish `rewards-automator.user.js` and `SHA256SUMS.txt` (LF, two spaces between hash and name).

## Tests

```
node --test tests/rewards.test.js
```

Headless checks with no browser and no network: the script parses, metadata is 2.3.0, the card is dark ink & brass with the reduced-motion rule, the meter and phases exist, the update button reads one short changelog line, and Start opens exactly one dedicated `?ra=work` tab that only the work tab drives.

## Notes and limits

- Automating searches is against the Microsoft Rewards terms (queries entered by a bot or macro are not eligible). Microsoft also applies an undocumented cooldown and can void points or suspend the account. Use it on an account you can afford to lose.
- Not live-tested against a signed-in Bing account. The file passes `node --check`; the DOM selectors (`#b_results .b_algo`, `#sb_form_q`) follow current Bing markup but can change.
- Bing mobile layouts use a different results selector; the script accepts a results page after 15 s even without the desktop selector so the run never hangs, but that search may not be credited.
- Icons are inline SVG, styles live inside a Shadow DOM so Bing CSS cannot leak in, and the panel never uses `innerHTML` (Bing uses Trusted Types).
- The dedicated tab needs a pop-up allowance for `bing.com` only when `GM_openInTab` is unavailable; with Tampermonkey's grant, nothing is blocked.
