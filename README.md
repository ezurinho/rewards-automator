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
4. Open `https://www.bing.com/` while signed in to the Microsoft account that has Rewards.

The panel appears top-right. Drag it by the header, minimize it with `–`, reopen it with the floating pill.

## Panel

| Control | What it does |
|---|---|
| **Desktop / Mobile / Both** | Which pass to run. `Both` runs the desktop count first, then the mobile count. |
| **Desktop**, **Mobile** | Searches per pass (0-100 each). Defaults: 15 desktop + 5 mobile. |
| **Min (ms)**, **Max (ms)** | Random wait between two searches. Defaults: 15000-30000 ms. Minimum 5000 ms. |
| **Start auto / Stop auto** | Starts or stops the run. The big red button. |
| Progress bar + status line | Count done/total, countdown to the next search, break time and warnings. |

Settings and progress are stored with `GM_setValue`, so a run continues across the page navigations it performs. The Tampermonkey menu also has **Start/Stop**, **Reset panel position** and **Reset today's progress**.

## How the engine works

- **Real navigations.** Each search is a full navigation to `https://www.bing.com/search?q=<query>&form=QBLH` in the current tab. A search counts only when the results page actually renders results (`#b_results .b_algo`). This is the reliable way to get credit: plain `fetch` calls usually do not earn points.
- **Realistic queries.** A built-in corpus of 150+ ordinary topics (weather, news, tech, cooking, travel, how-to, sports, health, finance) plus a Bing autosuggest call (`https://api.bing.com/osjson.aspx`) for variety. Queries are de-duplicated per day; no random strings or UUID-style gibberish.
- **Human pacing.** Dwell of 6-14 s on each results page with small scrolls and mouse movement, a random delay between the configured min and max, and a **3-6 minute break after every 4 searches** to stay under the Rewards cooldown.
- **Daily cap warning.** If desktop + mobile exceed 20 searches, the status line shows a warning. The 2026 Rewards layout uses one shared daily search cap (about 5-20 searches per day depending on level and market), so 20 is a practical ceiling.
- **Captcha / block pause.** If the page shows a captcha or "unusual traffic", the run pauses and sends a notification. Clear the check on Bing and press **Start auto** again.
- **Mobile pass.** A userscript cannot change the browser User-Agent. The mobile pass uses Bing's mobile form parameter (`form=QBLH`); since 2026 the PC and mobile buckets are usually merged, so normal searches cover the daily cap. For a separate mobile bucket in a market that still has one, pair the script with a User-Agent switcher extension and run the Mobile mode.
- **Single run.** A timestamp lock in storage stops a second Bing tab from starting a second run.

## Notes and limits

- Automating searches is against the Microsoft Rewards terms (queries entered by a bot or macro are not eligible). Microsoft also applies an undocumented cooldown and can void points or suspend the account. Use it on an account you can afford to lose.
- Not live-tested against a signed-in Bing account. The file passes `node --check`; the DOM selectors (`#b_results .b_algo`, `#sb_form_q`) follow current Bing markup but can change.
- Bing mobile layouts use a different results selector; the script accepts a results page after 15 s even without the desktop selector so the run never hangs, but that search may not be credited.
- Icons are inline SVG, styles live inside a Shadow DOM so Bing CSS cannot leak in, and the panel never uses `innerHTML` (Bing uses Trusted Types).
