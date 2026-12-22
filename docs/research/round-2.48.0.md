# Research note — rewards-automator 2.48.0

Date: 2026-12-22. Goal: make the UI easy to see and use on Bing and Rewards
pages, keep full auto silent, and keep the panel above page CSS.

## What I read

| Source | What it says | What I took |
|---|---|---|
| [web.dev — Shadow DOM v1](https://web.dev/articles/shadowdom-v1) | Page styles do not reach into a shadow tree, but inherited styles (color, font, line-height) still cross the boundary. `:host { all: initial; }` resets them. Page rules on the host win over `:host` rules. | Keep `:host{all:initial}` and also put `all:initial` on the host inline style, so page CSS cannot leak into the panel. |
| [MDN — Using shadow DOM](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_shadow_DOM) | Styles inside a shadow root are scoped to that tree and do not affect the page. | Keep the panel in one open shadow root on `#ra-host`. |
| [MDN — Stacking context](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Positioned_layout/Stacking_context) and [z-index](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/z-index) | A positioned element with a number `z-index` makes its own stacking context. The highest 32-bit value is `2147483647`. | Keep the host at `z-index: 2147483647` so a page header with a high z-index stays under the panel. |
| [MDN — position](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/position) and [Containing block](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Display/Containing_block) | A `fixed` element uses the viewport as its containing block unless an ancestor has `transform`, `filter`, `perspective`, `contain` or `will-change`. | Append the host to `document.documentElement`, not inside a page container that may have a transform. |
| [Tampermonkey — GM_registerMenuCommand](https://www.tampermonkey.net/documentation.php?locale=en&q=GM_registerMenuCommand) | The menu command adds an entry to the userscript menu and runs a callback when clicked. | Keep the menu commands as a second way to open and close the panel, but never as the only way. |

## Design choices

1. **Always-visible chip.** The existing floating pill (`.ball`) is now the
   default entry point on every Bing and Rewards page. It shows the trophy
   icon, `Rewards`, today's count (`0/20`) and the goal percent. Clicking it
   opens the panel.
2. **Panel open on Rewards, chip on Bing.** `panelOpen` is `null` by default
   (auto). `panelOpenNow()` returns `true` on `rewards.bing.com` and
   `rewards.microsoft.com`, and `false` on Bing pages. The user can override
   it at any time: minimize sets `panelOpen = false`, the chip sets
   `panelOpen = true`.
3. **Minimize and close are the same.** The `–` button in the panel header
   closes the panel to the chip. The chip stays on the page, so the panel is
   never lost again.
4. **Search pages stay clean.** On a Bing search page while a run is active,
   the panel folds into the chip unless the user opened it there
   (`userExpandedOnResults`). Full auto still runs in the hidden frame with
   no new tab, no popup and no sound.
5. **Old state moves over.** Old `panelHidden: false` (the user opened the
   panel in 2.43.0-2.47.0) becomes `panelOpen: true`, or `false` when it was
   minimized. Old `panelHidden: true` was the default, so it becomes `null`
   (auto) and the user sees the chip right away after the update.
6. **Host isolation.** The host inline style starts with `all: initial` and
   keeps `position: fixed`, `inset: 0`, `width: 0`, `height: 0`,
   `z-index: 2147483647` and `pointer-events: none`. The `.wrap` inside the
   shadow root is fixed and covers the viewport. The card is 400 px wide and
   scrolls inside short windows.

## What I could not verify here

- A live `rewards.bing.com` page. The browser check uses a local mock with
  loud page CSS (large font, serif body, fixed header at `z-index: 999999`)
  and confirms the panel keeps its 400 px width, its font, its colors and
  the top z-index.
- A real Tampermonkey menu click. The menu commands are covered by source
  checks; the panel and chip clicks are covered in headless Chromium.
