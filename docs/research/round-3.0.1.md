# Round 3.0.1 research: the light theme and the theme toggle

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 3.0.1 change: a light theme next to the dark one, a small toggle that
remembers the choice, and a light palette that stays easy to read.

## 1. What the sources say about a light theme

- **A light theme is not a flipped dark theme.** Apple and the warm-palette
  guides say the same thing: dark colors are not inversions of light ones.
  The light theme gets its own warm paper ground (`#f4eee2`), a near-white
  panel (`#fffdf8`), a soft sand second surface (`#f8f1e3`) and a darker
  brass (`#8f580c`) so the accent still reads on a light ground.
- **Text contrast stays at 4.5:1 or more.** WCAG 2.2 SC 1.4.3 asks for 4.5:1
  for normal text and SC 1.4.11 asks for 3:1 for controls. Every light token
  was measured on the panel, the page ground and the second surface:

  | Token | Hex | On panel `#fffdf8` | On ground `#f4eee2` | On panel2 `#f8f1e3` |
  | --- | --- | --- | --- | --- |
  | ink | `#1c2330` | 15.50:1 | 13.64:1 | 14.02:1 |
  | dim | `#5a6474` | 5.89:1 | 5.18:1 | 5.32:1 |
  | brass | `#8f580c` | 5.79:1 | 5.09:1 | 5.23:1 |
  | ok | `#1d7a45` | 5.27:1 | 4.63:1 | 4.76:1 |
  | warn | `#8a5200` | 6.28:1 | 5.53:1 | 5.68:1 |
  | bad | `#b3261e` | 6.43:1 | 5.66:1 | 5.82:1 |

  The button text `#fff8ea` on the brass button `#8f580c` is 5.57:1.
- **One set of tokens, one switch.** The light tokens live on
  `.wrap[data-theme="light"]`, the same place the dark tokens live. One
  attribute on the wrap flips the card and the floating chip together, so
  the two never disagree.
- **No flash on load.** The theme is read before the panel is built and the
  wrap and card are created with `data-theme` already set. The panel never
  paints dark and then jumps to light.
- **A bad stored value never breaks the panel.** `themeOf` reads only
  `'light'` as light; any other value (missing, empty, junk) reads as dark.
- **The toggle says what it does.** It shows a sun or a moon icon plus the
  theme word (`light` or `dark`), and its title and label say the next step:
  `Switch to light theme` or `Switch to dark theme`. `aria-pressed` is true
  in light mode. The same switch is also in the Tampermonkey menu as
  `Switch theme (light or dark)`.
- **Where it sits.** The header is full at 398px in Simple mode (mark, title,
  mode button, minimize), so the toggle sits in the footer next to the
  version, where there is room in both Simple and Advanced.

## 2. What 3.0.1 changes

- **Light palette.** New tokens on `.wrap[data-theme="light"]` plus light
  overrides for the card gradient border and shadow, the header, the hero,
  the ring track, the rails, the main button, the stop button, the floating
  chip, the inputs, the sign-in and changelog links, the fresh goal tag and
  the header mark.
- **Toggle.** A small `.themebtn` in the footer with a sun icon, a moon icon
  and the theme word. It is inserted before the update line, so the update
  line stays at the right edge.
- **Memory.** The choice is stored in `ra_theme_v1` through `GM_setValue`
  and read back through `GM_getValue` on the next load. Dark stays the
  default.
- **What's new.** The note now reads `New in 3.0.1: light and dark theme ·
  fresh new look · weekly report card`.

```text
+--------------------------------------------------+
| v3.0.1  [sun light]                    update    |
+--------------------------------------------------+
```

## 3. Sources

- Chrome for Developers, "Dark mode toggles" (Modern Web Guidance, 2026):
  persist the choice, apply it before first paint, no flash.
- ACCESSIBILITY.md, "Light/Dark Mode Accessibility Best Practices": WCAG
  1.4.3 4.5:1 text, 1.4.11 3:1 controls, test real color pairs, do not
  assume a dark ground is enough.
- Accessibility Doctors, "Theme toggle" (2026): store the choice, apply it
  before the first render, announce the state, 4.5:1 text and 3:1 controls
  in both modes.
- thanor.ai, "Dark mode website design: palettes, contrast and code" (2026):
  warm palette ratios measured with the WCAG formula; dark colors are not
  inversions of light ones.
- Apple Human Interface Guidelines, Dark Mode (semantic colors, separate
  light and dark values).
