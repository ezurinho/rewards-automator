# Round 3.0.3 research: month arrows, clearer days, phone layout

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 3.0.3 change: look at the streak calendar and the streak line in the light
theme, the dark theme and on a phone, then fix what looks wrong and add month
arrows so past months can be checked.

## 1. What the sources say about month arrows

- **One step per click.** Calendar widgets (PatternFly calendar month, eBay
  Evo calendar, PrimeVue date picker) all move one month per click on the
  previous and next buttons. The buttons have clear names: `Previous month`
  and `Next month`, not just an arrow.
- **A disabled arrow must look disabled and do nothing.** The eBay calendar
  guidelines say a tap on a disabled date or a disabled arrow must have no
  effect. A native `<button disabled>` gives that for free: no click event,
  no focus stop, and the dimmed style says it is not available.
- **No future months.** The calendar only shows recorded days, so the next
  arrow stops at the current month. The previous arrow stops at the first
  month with data (the start of the live streak or the first recorded day)
  and never goes more than 6 months back.
- **Keyboard and screen reader.** Native buttons answer Enter and Space, and
  each one has an `aria-label` and a `title` with the same words. The month
  title stays a plain bold text, so the header reads `Previous month,
  December 2026, Next month, 24 days done`.

## 2. What the sources say about small screens and contrast

- **Tap targets.** WCAG 2.5.8 (AA) asks for 24x24 CSS pixels as the minimum
  target; 2.5.5 (AAA) asks for 44x44. The calendar cells are not buttons (they
  only show days), but the two arrows are. On a phone they grow from 22px to
  26px, above the 24px floor, and the day cells grow from 24px to 26px with
  11px numbers so the month stays easy to read on a 390px screen.
- **Empty days must be readable.** WCAG 1.4.3 asks for 4.5:1 on text. In
  3.0.2 the empty days used `--dim` at 60% (2.56:1 in light, 3.29:1 in dark)
  and the future days at 38% (1.74:1 light, 2.08:1 dark). 3.0.3 uses full
  `--dim` for empty days (5.89:1 light, 6.71:1 dark) and 50% `--dim` only for
  the future days, which are not data yet.
- **The streak days stay the strongest mark.** Brass on the 16% brass tint is
  4.63:1 in light and 6.26:1 in dark; brass ink on solid brass is 5.57:1 in
  light and 9.46:1 in dark. The month title is ink (15.50:1 light, 14.98:1
  dark) and the count is brass (5.79:1 light, 8.66:1 dark).
- **One row on a phone.** The legend (streak day, points day, today) must fit
  one row at 390px. In 3.0.2 a generic `.today` rule from the Today block
  leaked into the legend item and the today cell: it added a top border, a
  margin and padding, so the legend wrapped to two rows and the today ring
  sat in a smaller box pushed down and to the right. 3.0.3 resets the margin,
  padding and top border on `.sc-day.today` and `.sc-lg.today`, so the ring
  fills the whole cell and the legend stays on one row.

## 3. What 3.0.3 changes

- **Month arrows in the calendar header.** `‹` and `›` buttons around the
  month title. `streakCalendar(history, today, streakDays, doneToday,
  monthOffset)` takes an offset from 0 (this month) to -6 (six months back),
  clamps bad values to that range, and returns `offset`, `canPrev`, `canNext`
  and `hasData`. `canNext` is true only for a past month; `canPrev` is true
  when there is data before the shown month (a recorded day with points or a
  streak that started earlier) and the offset is above -6. The panel keeps
  the offset in `calMonthOffset` (not stored, back to this month on reload)
  and repaints the calendar on each click.
- **The calendar stays visible for a past month with data.** The show rule is
  now `streakDays > 0 || doneCount > 0 || hasData`, so a past month with
  recorded days still shows even when the current month has no streak.
- **Clearer empty days.** `.sc-day.off` uses full `--dim`; `.sc-day.future`
  uses 50% `--dim`.
- **Today cell and legend fix.** `.sc-day.today` and `.sc-lg.today` reset the
  margin, padding and top border that the generic `.today` rule added.
- **Phone layout.** At 460px and below the day cells are 26px tall with 11px
  numbers, the arrows are 26px, and the legend gap is 7px. The header uses
  `align-items: center` so the arrows, the month and the count line up.
- **Arrow style.** Small rounded buttons with the theme tokens only
  (`--line`, `--panel2`, `--dim`, `--brass`), a hover tint, a press scale, a
  focus ring and 35% opacity when disabled.

```text
+--------------------------------------------------+
| STREAK CALENDAR                                  |
| [<] December 2026 [>]                24 days done |
|  S   M   T   W   T   F   S                       |
|              1   2   3   4   5                   |
|  6   7   8   9  10  11  12                       |
| 13  14  15  16  17  18  19                       |
| 20  21  22  23 (24) 25  26                       |
| 27  28  29  30  31                               |
| [streak day] [points day] [today]                |
+--------------------------------------------------+
```

## 4. Every browser: Chrome, Edge, Firefox, Brave, Opera, Safari

The same file has to run in every browser with Tampermonkey or Violentmonkey.
The audit found one Chrome-only piece and a few things to make safer:

- **No `chrome.tabs`.** The old background tab code called `chrome.tabs.create`
  and `chrome.tabs.remove` when the page exposed them. A userscript never gets
  `chrome.tabs` (only an extension page does), so the call was dead in every
  browser and Chrome-only in shape. 3.0.3 removes it: `GM_openInTab(url,
  { active: false, insert: true, setParent: true, loadInBackground: true })`
  is the one way to open the hidden work tab, and `workTabHandle.close()`
  closes it. The call now counts as opened even when a manager returns no
  handle, so a manager that opens the tab without a return value still works.
- **Standard grants only.** The header keeps the grants the code uses:
  `GM_getValue`, `GM_setValue`, `GM_deleteValue`, `GM_registerMenuCommand`,
  `GM_xmlhttpRequest`, `GM_notification`, `GM_openInTab`. The unused
  `GM_addStyle` and `unsafeWindow` grants are gone. `GM_notification` is
  checked with `typeof` before the call, like the other optional APIs.
- **`@connect` covers every host.** `login.live.com`,
  `prod.rewardsplatform.microsoft.com`, `api.bing.com`, `www.bing.com`,
  `rewards.microsoft.com`, `rewards.bing.com`, `api.github.com`, `github.com`,
  `raw.githubusercontent.com`, `objects.githubusercontent.com` and
  `release-assets.githubusercontent.com`. Firefox Tampermonkey asks for
  `@connect` before a cross-origin `GM_xmlhttpRequest`, so the list stays
  complete.
- **Standard CSS.** `color-mix()` is supported in Chrome 111+, Edge 111+,
  Firefox 113+, Safari 16.2+ and Opera 97+. For older browsers a
  `@supports not (color: color-mix(in srgb, red 50%, blue))` block gives the
  card, the main button, the chip, the streak bar, the arrows and the points
  day solid theme tokens (`--panel`, `--panel2`, `--line`, `--brass`), so
  nothing turns transparent or unreadable. Firefox also gets
  `scrollbar-color: var(--line) transparent` next to the WebKit scrollbar
  rules, and the number inputs already carry `-moz-appearance` and
  `-webkit-appearance`. `text-wrap: pretty` is a progressive extra: browsers
  without it simply wrap the text the normal way.
- **Standard JavaScript.** No Chrome-only APIs: `crypto.subtle` has a pure-JS
  SHA-256 fallback, `crypto.randomUUID` has a fallback, `BroadcastChannel`,
  `Worker` and `navigator.clipboard` are checked with `typeof` and have
  fallbacks, and `fetch` is only a fallback when `GM_xmlhttpRequest` is
  missing. Storage uses `GM_getValue` / `GM_setValue` only, never
  `localStorage`.
- **Install help in the panel and the README.** Advanced has one closed line
  `install in other browsers` with one row per browser (Chrome, Edge, Firefox,
  Brave, Opera, Safari) and a link to the install file; Simple stays super
  simple and hides it. The README has the same short table under
  `Install in your browser`.
- **Tested in Chrome, Brave and Firefox.** `tools/browser-check.mjs` takes
  `BROWSER=firefox` (Playwright Firefox) and `BROWSER=brave` (the installed
  Brave) next to the default Chrome, and the render and live checks run in
  Chrome. Edge and Opera are Chromium, so the Chrome and Brave runs cover the
  same engine; Safari is WebKit and was checked by the static audit (no
  Chrome-only API, standard CSS with fallbacks, standard grants).

## 5. Sources

- PatternFly, "Calendar month - accessibility": previous and next month
  buttons are named and answer Enter and Space.
- eBay Evo, "Calendar Accessibility Guidelines": a click on a disabled date
  or arrow must have no effect; previous and next move one month.
- W3C WAI, "Understanding SC 2.5.8 Target Size (Minimum)": 24x24 CSS pixels
  is the AA floor; 2.5.5 (AAA) asks for 44x44.
- W3C WAI, "Understanding SC 1.4.3 Contrast (Minimum)": 4.5:1 for normal
  text; inactive controls are exempt, but data days are not inactive.
- Smart Interface Design Patterns, "Mobile Accessibility Target Sizes
  Cheatsheet": 24px is the floor, 44px the comfortable size for touch.
- PrimeVue issue #4442, "Allow disabling previous and next buttons": date
  pickers disable the arrows at the min and max date.
- MDN Web Docs, "color-mix()" and "Browser compatibility": Chrome 111, Edge
  111, Firefox 113, Safari 16.2, Opera 97.
- Tampermonkey and Violentmonkey docs, "GM_openInTab", "GM_xmlhttpRequest",
  "@connect" and "@grant": the same grants work in Chrome, Edge, Firefox,
  Brave, Opera and Safari; `@connect` is required for cross-origin requests in
  Firefox.
- MDN Web Docs, "scrollbar-color" and "text-wrap": Firefox scrollbar color,
  progressive text wrapping.
