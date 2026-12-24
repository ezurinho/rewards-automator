# Round 2.98.0 research: the copy report button

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 2.98.0 change: a `copy report` button in the report card that copies the
summary of the day as plain text.

## 1. What the button copies

New pure `reportText(rep)` turns the `dayReport` result into plain text:

```text
Today's report · Dec 24
50 tasks done · +310 pts earned today · ~19 min saved

40 searches +200 pts
3 daily set cards +50 pts
3 explore cards +30 pts
read to earn +15 pts
1 more activity +5 pts
claim +5 pts
app check-in +5 pts
```

- Line 1: `Today's report` + the date label (`Dec 24`).
- Line 2: the same summary as the card title (`50 tasks done · +310 pts earned
  today · ~19 min saved`).
- Blank line, then one line per task: the task text and its points badge when
  it has one (`40 searches +200 pts`), or just the text when it has no live
  points (`3 daily set cards`).
- No markdown, no bullets: plain text pastes cleanly in Discord, WhatsApp,
  Telegram, notes and email. An empty report gives `Today's report` only.

## 2. Copying: the modern API first, the old way as fallback

New `copyText(text)` returns a Promise that resolves to `true` or `false`:

1. If `navigator.clipboard.writeText` exists, call it with the text. When the
   promise resolves, the copy worked. When it rejects, run `copyFallback(text)`.
2. `copyFallback(text)` builds a hidden `textarea` (`readonly`, fixed at the
   top, opacity 0), appends it to `document.body`, focuses it, selects the
   text (and `setSelectionRange(0, len)` for iOS Safari), runs
   `document.execCommand('copy')`, removes the textarea and puts the focus back
   on the button (`preventScroll: true`). It returns the boolean from
   `execCommand`.
3. If there is no clipboard API at all, go straight to the fallback.

Why both: `navigator.clipboard.writeText` is Baseline since March 2020 (Chrome
66, Edge 79, Firefox 63, Safari 13.1) but only works in a secure context
(`https:` or `localhost`) and the write is rejected when the permission is
denied, the page is not focused or the user gesture is gone. `execCommand` is
deprecated but still works inside a click handler, so it covers the blocked
cases. The fallback runs synchronously in the click handler when the API is
missing, and right after the rejection when the write fails.

## 3. Feedback: say it only when it is true

- The button reads `copy report`; after the write resolves it reads `copied`
  (green, `data-copied="yes"`) or `failed` (warn, `data-copied="no"`) for
  1.8 seconds, then goes back to `copy report`. The same 1.8 s flash the
  `export CSV` button uses (2.93.0).
- The success state shows only after the clipboard write resolves, never on
  click: a clipboard write can be rejected and a confirmation that fired
  anyway would be a false promise.
- The button is never disabled while showing feedback: copying is idempotent
  and disabling drops keyboard focus.
- A repeat click clears the pending timer and restarts the flash, so timers do
  not stack and the label never gets stuck.
- The button keeps `aria-label="Copy the report of the day"` (it names what is
  copied) and a visually hidden live region (`role="status"`, `aria-live="polite"`)
  next to it announces `Report copied` or `Copy failed` for screen readers,
  then clears.
- The time saved stat gets a tooltip: `Rough estimate: how long each task
  takes by hand`.

## 4. The card

The report card header now reads `TODAY'S REPORT` on the left and the date
(`Dec 24`) plus the small `copy report` button on the right. The button is a
quiet pill like the CSV button: hairline border, dim text, brass border and
ink text on hover, a small press scale, green when copied, warn when failed.
Advanced hides the whole card, so the button is hidden there too.

Examples (2026-12-24):

| Case | Report card | Copied text |
|---|---|---|
| Main render | `+120 pts`, `5` tasks done, `~2 min`, chip `5 searches` | `Today's report · Dec 24` / `5 tasks done · +120 pts earned today · ~2 min saved` / `5 searches` |
| Live dashboard | `+310 pts`, `50` tasks done, `~19 min`, 7 chips | `Today's report · Dec 24` / `50 tasks done · +310 pts earned today · ~19 min saved` / 7 lines |
| Report scenario | `+771 pts`, `53` tasks done, `~21 min`, 8 chips | `Today's report · Dec 24` / `53 tasks done · +771 pts earned today · ~21 min saved` / 8 lines |

## 5. Sources

- Chrome for Developers, "Copy button | Modern Web Guidance" (2026-11-24):
  `navigator.clipboard.writeText`, secure contexts, `data-copied` state, the
  legacy textarea fallback, short messages, clean up after a timeout, do not
  disable the button.
  https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/copy-button
- web.dev, "How to copy text | Clipboard": the modern way and the classic way
  with `document.execCommand('copy')` inside a user gesture.
  https://web.dev/articles/clipboard/copy-text
- Clipboard Inspector, "Migrating from document.execCommand('copy')": feature
  detect, catch errors, fall back, show a visible copy-failed message.
  https://clipboardinspector.com/blog/migrate-execcommand-to-clipboard-api
- Clipboard Inspector, "Bulletproof Copy-to-Clipboard Button": insecure
  context, page not focused, no user gesture.
  https://clipboardinspector.com/blog/copy-to-clipboard-button-guide
- Primer, "Copy": swap to a check in a success color for about two seconds,
  show success only after the write resolves, announce it through a live
  region, name what is copied.
  https://primer.style/product/scenario-patterns/copy/
- cr0x.net, "Copy to Clipboard Buttons That Don't Lie": keep "Copied" visible
  about 800-1500 ms and reset to idle.
  https://cr0x.net/en/copy-to-clipboard-button-states/
