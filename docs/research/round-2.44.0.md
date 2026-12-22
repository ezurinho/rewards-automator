# Research note — rewards-automator 2.44.0

Date: 2026-12-22. Goal: make the panel (opened from the Tampermonkey menu)
pretty, clear and easy to use. The script stays full auto and invisible; the
panel is still hidden by default.

## What I read

| Source | What it says | What I took |
|---|---|---|
| [Vercel Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md) | Icon buttons need `aria-label`; every control needs a visible `:focus-visible` ring; animate `transform` and `opacity` only; never `transition: all`; honor `prefers-reduced-motion`; set `color-scheme: dark`; loading text ends with `…`; no `outline: none` without a replacement. | Focus ring on every button, input, select and link. `color-scheme: dark` on the card. New motion is transform/opacity only and turns off under reduced motion. |
| [Material Design 3 — progress indicators](https://m3.material.io/components/progress-indicators/accessibility) | The active indicator needs 3:1 contrast; a progress bar needs `role="progressbar"` and a label that says what is moving. | The ring is visual; the rail keeps `role="progressbar"`, `aria-label="Searches done"` and `aria-valuenow`. Both move together. |
| [DesignRush — Best Dashboard Designs in 2026](https://www.designrush.com/trends/best-dashboard-design) | Lead with the summary; push detail behind an interaction; fix the hierarchy before adding widgets. | Goal card first (the prize), then today's checklist, then the search ring and the Pause/Resume button. Advanced holds the extra numbers. |
| [Chrome for Developers — Accessible Web Components](https://developer.chrome.com/docs/modern-web-guidance/guides/html/accessible-web-components) | Use real `<button>` elements inside the shadow root; keep semantics in the markup; do not hide focus. | All controls stay real buttons. Mode buttons now carry `aria-pressed`. |
| [Nolan Lawson — Dialogs and shadow DOM](https://nolanlawson.com/2022/06/14/dialogs-and-shadow-dom-can-we-make-it-accessible/) | Focus and ARIA need care across shadow roots. | The card keeps `role="dialog"` and `aria-label`; the ring SVG is `aria-hidden`; the rail is the single progressbar. |
| [Auric Artisan — Accessible dark palette](https://auricartisan.com/library/palette/dark-ui/) and [UI Bible — Dark theme](https://ui.skylanex.com/dark-theme) | A 2 px focus ring with offset reads on dark surfaces; accent fills and accent text need different tones. | 2 px brass outline with 2 px offset. Brass text stays on dark panels; brass fills use dark ink (`--brass-ink`). |
| [Microsoft Rewards 2026 dashboard notes](https://note.com/wcheod1/n/n43ea330ee855?hl=en) and the owner's captures | The dashboard is card-based: points, today, streak, Daily set cards, goals with progress. | The panel mirrors that order in its own midnight-brass style: goal card, today card, week strip, goal rows with bars. |

## Design choices

1. **Night Pass layout.** Same midnight-brass tokens (`--bg:#0f1218`,
   `--brass:#e9b04a`). The card is 400 px wide, 22 px corners, a soft top
   glow and a deep shadow. Sections are cards with 16 px corners.
2. **Ring hero.** Today's searches show as an 80 px ring with `done` and
   `of N` in the middle, a percent pill, the rail and the phase chips. The
   ring moves with `stroke-dashoffset` (600 ms). The rail keeps the same
   value for screen readers. While a run is active the rail gets a short
   sheen and the ring a soft glow.
3. **Goal card with two lines.** The goal line is split at the first ` · `:
   `5,654 pts to go` in 14.5 px bold, then `9,346 of 15,000 pts · 62.3% ·
   ~48 days at 120/day` in 11.5 px dim. The separator stays in the DOM as a
   hidden span, so `textContent` is still the exact full line.
4. **Simple shows the mode picker.** Before, Simple hid Desktop / Mobile /
   Both and the phase chips, so a Simple user could not change the plan.
   Now Simple keeps the mode picker, the phase chips, the ring, the goal
   card, the today card, Pause/Resume and the status line. Advanced adds
   the live stats, the week strip, the daily line, the reset countdown, the
   settings grid and the auto toggles.
5. **Today as a checklist.** Daily set chips stay pills. Goal rows sit in
   one panel with hairline dividers and a status dot: warn for pending,
   brass for claim, green for done. Fresh goals get a brass border and tint.
6. **State colors.** The status line has a dot: brass and pulsing while a
   run is active, warn when paused, green when the day is done, dim when
   idle. The claim line is a pill with the same idea: green for claimed,
   brass for ready, dim for nothing to claim, warn for not confirmed.
7. **Focus and motion.** Every button, input, select and link gets a 2 px
   brass `:focus-visible` ring. The card and the floating pill fade/scale in
   when shown. All new motion stops under `prefers-reduced-motion: reduce`.
8. **Plain copy.** Short labels: `Goal`, `Today`, `Searches today`,
   `runs by itself`, `Settings`, `Last 7 days`. No filler words.

## Kept out

- **Glass blur and backdrop filters.** They cost GPU time on every Bing page
  and the panel sits over a page the user reads.
- **Web fonts and icon packs.** The script is one file with no network
  calls for the UI. Segoe UI and inline SVG icons stay.
- **Animated gradients and big entrance sequences.** One short card fade is
  enough; the panel is a tool, not a landing page.
- **More accent colors.** Brass, green, warn yellow and bad red already
  cover every state. The RGB toggle still cycles the brass variable.

## Checks

- `tests/round244.test.js` (8 checks): goal line split, `setGoalText`
  textContent, ring wiring, Simple/Advanced visibility, state attributes,
  focus/reduced-motion/mobile CSS, plain copy, version pins.
- `tools/render.mjs` adds a ring section (2/5 done -> ring offset 60, 40%,
  rail 40, mode `desktop` pressed) and checks the goal lines, the labels,
  the status tone and the running state in headless Chromium.
- Renders refreshed at 1920, 1440 and 390 plus a new
  `docs/renders/panel-progress-1440x900.png`.
