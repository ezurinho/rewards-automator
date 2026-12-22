# Research note — rewards-automator 2.43.0

Date: 2026-12-22. Goal: make the script full auto and invisible. No visible
tabs, windows, popups, notifications, sounds or self-opening panel. Keep
search credit working inside the Tampermonkey sandbox.

## What the platform allows

I checked the Tampermonkey docs, FAQ and changelog. I also checked the live
response headers of `www.bing.com` and `rewards.bing.com`.

| Question | Answer | Source |
|---|---|---|
| Can a script update itself with no prompt? | Yes. `@updateURL` + `@downloadURL` + `@version` turn on the Tampermonkey update check. The check interval can be set (min 6 hours). The setting **Don't ask me for simple script updates** skips the update tab for small updates. | [Tampermonkey docs](https://www.tampermonkey.net/documentation.php), [FAQ](https://www.tampermonkey.net/faq.php) |
| Can a script open a tab in the background? | Yes. `GM_openInTab(url, { active: false, insert: true, setParent: true, loadInBackground: true })` opens a background tab. There is no API to hide a tab from the tab strip. | [Tampermonkey docs](https://www.tampermonkey.net/documentation.php) |
| Can a script open a hidden window? | No. `window.open` always makes a visible window or popup. The old off-screen popup is still a window in the taskbar and can be blocked. Removed in 2.43.0. | [MDN window.open](https://developer.mozilla.org/en-US/docs/Web/API/Window/open) |
| Can a script show a silent notification? | Yes. `GM_notification({ title, text, timeout, silent: true })` turns off the sound. In 2.43.0 the default is no notification at all (`notify: false`). | [Tampermonkey docs](https://www.tampermonkey.net/documentation.php) |
| Can a script mute page audio? | `GM_audio.setMute` exists in Tampermonkey 5.4+. The script never plays audio, so it needs no grant. | [Tampermonkey changelog](https://www.tampermonkey.net/changelog.php) |
| Can `www.bing.com/search` load in an iframe? | Yes, on a Bing page. `www.bing.com` sends `X-Frame-Options: SAMEORIGIN` and no `frame-ancestors` CSP. A same-origin iframe on `www.bing.com` can load `/search` with the account cookies. `rewards.bing.com` cannot frame `www.bing.com` (cross-origin), so the dashboard worker stays a background tab. | Live response headers, [MDN X-Frame-Options](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-Frame-Options) |
| Can a script use `chrome.tabs`? | Only when the page exposes it. `GM_openInTab` is the portable path. The script keeps the `chrome.tabs` fast path and falls back to `GM_openInTab`. | [Chrome tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs) |
| Can a script run in a background tab? | Timers are slower but still fire. The frame runner and the background worker use the 1 s tick and the watchdog. The frame runner resumes from `sessionStorage` after a reload. | [MDN Page Visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API) |

## Design choices

1. **Hidden same-origin frame first, background tab second.** On a Bing host
   that is not Rewards, the search loop loads `/search?q=...&form=QBLH` in a
   1x1 off-screen iframe (`ra-search-frame`). It is a real page load with the
   account cookies. It credits like the old work tab, but it makes no tab and
   never touches the page you are reading. The frame is removed on stop or
   finish. Your tab is never closed or blanked.
2. **Fallback, not popup.** If the frame fails two times in a row (watchdog
   `failStreak >= 2`) or the page is a Rewards host, the script opens the
   background work tab with `GM_openInTab({ active: false, ... })`. The
   `window.open` popup fallback is gone. A manager without `GM_openInTab`
   simply skips the tab.
3. **Daily set and claims need the dashboard DOM.** `rewards.bing.com` cannot
   be framed into `www.bing.com`. So `maybeClaimWorker()` opens the hidden
   dashboard worker from a Bing tab. It opens directly on
   `https://rewards.bing.com/?ra=work` when there is something to claim
   (`claimable > 0`, 10-minute cooldown) or when the number is unknown (once
   per Bing day). The worker stays alive while a claim is in flight (8 s
   grace) and closes itself.
4. **Invisible UI.** The panel is hidden on install (`panelHidden: true`).
   Only the Tampermonkey menu can show it. Notifications are off by default
   and silent when turned on. No sounds, no popups, no auto-opened panel.
5. **Native auto-update plus safe fallback.** `@updateURL`/`@downloadURL`
   point at `main`, so Tampermonkey updates the script on its own schedule.
   The in-panel updater with `SHA256SUMS.txt` stays for manual updates and
   for managers that do not auto-update.
6. **Kept out.** No `fetch`/`GM_xmlhttpRequest` search transport (credit is
   not verified, likely ignored). No remote RSC/claim transport (needs the
   live dashboard session). No mobile UA spoofing. All of those add risk
   with no verified gain.

## What I could not verify here

- Live credit of searches loaded in the hidden same-origin frame. The frame
  does the same page load the work tab did. The watchdog falls back to the
  background tab after two failures. But there was no signed-in Bing session
  in this environment.
- The exact Tampermonkey prompt on the first update from 2.42.0 to 2.43.0
  (the header gains `@updateURL`/`@downloadURL`). After that, small updates
  follow the user's **Don't ask me for simple script updates** setting.
- `tools/render.mjs` was updated to seed `panelHidden: false` for screenshots.
  It was not run here (needs Playwright/Chromium).

## Competitor context (from the 2.40.0/2.41.0 review)

The free tools compared in `round-2.40.0.md` and `round-2.41.0.md`
([Search automatic rewards](https://github.com/spin311/MicrosoftRewardsWebsite),
[Points Harvest](https://github.com/landkirk/PointsHarvest),
[Rewards Search Automator](https://chromewebstore.google.com/detail/rewards-search-automator/eanofdhdfbcalhflpbdipkjjkoimeeod),
[BonG Rewards Automator](https://addons.mozilla.org/en-US/firefox/addon/bong-rewards-automator),
[Bing Rewards Search Automator](https://github.com/ForhadHossain71/bing-rewards-search-automator),
[Get Microsoft Rewards](https://github.com/Muverix/Get-Microsoft-Rewards))
all open visible tabs or windows and show a panel or popup. None of them runs
the search loop in a hidden same-origin frame or ships native Tampermonkey
auto-update metadata. That is the gap 2.43.0 closes.
