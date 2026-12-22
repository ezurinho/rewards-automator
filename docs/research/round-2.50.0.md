# Research note — rewards-automator 2.50.0

Date: 2026-12-22. Goal: fix the bugs esteban reported on 2.49.0 and make the
panel and the floating chip look better and be easier to use. Same
midnight-brass theme, cleaner layout, bigger text, clear states and a chip
that matches the panel.

## Bug fixes

1. **Auto stopped at "Done for today" while tasks were left.** The old gate
   only checked `dailyDoneToday()`. Now `dayWorkLeft(st)` checks searches,
   Daily set cards, More activities, punch cards, claims and goal cards.
   `dayDoneToday(st)` is true only when the stored mark is set and no work is
   left. `autoStartPlan` starts again while `live.workLeft` is true, and a
   run cap of 6 starts per day (`state.autoRuns` / `state.autoRunsDay`)
   stops a stuck counter from looping. `resumeAuto` uses `dayDoneToday`.
2. **Weak task detection.** `parseRewardsText` now turns curly apostrophes
   into plain ones, so `Today’s points 65` parses. It reads the 2026
   labels `Searches today 28 of 90`, `Desktop 28/30` and `Mobile 0/0`.
   `readSearchCounter` reads `Desktop x/y` first and skips progress bars
   whose labels are Explore on Bing, quiz, punch card, daily set, level,
   streak, wrapped, smarts or default search. `parseGoalsFromText` scans
   every line: known cards (`wrapped-quiz`, `test-your-smarts`, Explore on
   Bing, Default search) match on any line; unknown cards need a title line
   plus a status or progress line in the next 4 lines. `livePlanFromStats`
   adds `workLeft` and plans searches for any pending Default search or
   Explore on Bing card (up to 20, capped at the daily ceiling).
3. **Status line.** `statusText` shows "Done for today" only when
   `dayDoneToday(stats)` is true. Otherwise it lists the open tasks:
   `Still to do: Explore on Bing, Wrapped quiz, Test your smarts (+1 more).`
4. **Claim status.** `confirmAt` accepts a claim when the balance grew, the
   card is gone, or the click landed (`clicked > 0`), and retries while the
   balance did not grow. `verifyLastClaim` turns the record verified when
   the balance rises later. `paintGoal` shows one balance number when the
   balance did not move yet.
5. **RGB only purple.** `paintRgb` always uses `rgbAccent(now)` and sets the
   brass variables on both the card and the wrapper. `startRgbLoop` no
   longer stops under reduced motion. The `rgb on` button shows a rainbow.
6. **White chip.** The theme tokens moved from `.card` to `.wrap`, so the
   chip (a sibling of the card) gets the same midnight-brass colors.

## What I saw in the 2.49.0 renders

- The floating chip was white with dark text. The theme variables (`--bg`,
  `--panel`, `--brass`, ...) lived only on `.card`, so `.ball` (a sibling of
  the card) had no colors and `color-mix()` fell back to white.
- At 1440x900 the panel was taller than the screen. The footer and the update
  pill were cut off.
- Most text was 10-11.5 px. The goal line, the plan line and the status line
  were hard to read at a glance.
- The same rounded box was used for the goal, the today list, the hero, the
  status and the changelog. The eye had no clear first stop.
- The ring hero sat below the mode picker and the Today list, so the main
  "today" number was in the middle of the panel.

## What I read

| Source | What it says | What I took |
|---|---|---|
| [zeroheight — Implementing dark mode with design tokens](https://zeroheight.com/learn/implementing-dark-mode-with-design-tokens/) | Use semantic tokens (`surface`, `text`, `border`, `action`, `feedback`). In dark mode, higher elevation is a lighter surface, not a bigger shadow. | Put the tokens on `.wrap` (one theme root for the card and the chip). Use three surfaces: page, panel, raised panel. |
| [Atlassian — Elevation](https://atlassian.design/foundations/elevation) | Dark surfaces are lit from the front: higher elevation looks lighter. Sunken surfaces group content. | Hero card is the raised, lit surface. Today rows sit on the flat card with hairline dividers. Inputs use the sunken `#0b0e14` well. |
| [Fluent 2 — Color tokens](https://fluent2.microsoft.design/color-tokens) | Neutral background steps go lighter with elevation; hover and pressed states are separate steps. | Added `--line-soft` for dividers, hover to `--panel2`, pressed scale on buttons, and a separate border for focus. |
| [UI Patterns — Streak Counter](https://ui-patterns.com/patterns/StreakCounter) | Show the pattern, not only the number. Put the streak next to the action that keeps it alive. Celebrate modestly. | The week strip and the streak pill stay next to Today. The "at risk" pill is a soft warn color, not a red alarm. |
| [Smashing Magazine — Designing a streak system](https://www.smashingmagazine.com/2026/02/designing-streak-system-ux-psychology/) | Streaks work when the next step is easy and visible. Too much pressure pushes people away. | Keep the streak text short (`streak 12 days`), keep the ring count in the middle, and never hide the main action. |
| [PhiLearn dashboard teardown](https://dpopstudio.co/blog/philearn-gamified-learning-retention-loops-teardown) | Rings fit a bounded daily goal; bars fit long-range progress. Counts beat percentages. | Ring for today's searches (`0 of 5`), bar for the reward goal (`5,654 pts to go`). Percent stays a small pill. |
| [FallingBrick — Dark mode design guide](https://www.fallingbrick.co.uk/dark-mode-design/) | Body line-height near 1.5, one weight step up in dark mode, 4.5:1 text contrast. | Body text 12.5-13 px with weight 600, line-height 1.4-1.5, dim text kept at `#9aa4b4` on `#181d27`. |
| [Dribbble — dark fintech dashboards](https://dribbble.com/shots/27063852-Fintech-Dashboard-Dark-Mode-Design) and [Dark Fintech Dashboard UI](https://dribbble.com/shots/27949110-Dark-Fintech-Dashboard-UI) | Dark dashboards use one bright accent, one hero number, quiet rows and lots of air. | One brass accent. One lit hero card. Flat ledger rows for the goal list. No extra colors. |
| [frontend-design skill](https://github.com/anthropics/skills) | Avoid the SaaS-card kit: identical rounded cards, one radius, the same shadow, all-caps eyebrows, meta strings everywhere. | Removed the box around the Today list, cut nested cards, sentence-case labels, fewer pills, one entrance motion. |

## Design choices

1. **One theme root.** All color tokens moved to `.wrap`, so the card and the
   floating chip share the same midnight-brass theme. The chip is now a dark
   pill with a brass trophy badge, a brass border and brass `0/5` and
   `goal 62.3%` pills. It is easy to see on white and dark pages.
2. **Clear order.** Header -> hero (ring, rail, phase chips) -> mode picker ->
   Pause/Resume -> status -> goal card -> Today list -> reset line ->
   Advanced extras -> changelog -> footer. The main number and the main
   button are at the top; the reward goal is right below; the details come
   last. The DOM order matches the visual order, so Tab moves top to bottom.
3. **Bigger type.** Title 15 px, hero number 26 px, goal main line 16 px,
   goal sub line 12 px, plan line 12.5 px, status 12.5 px, goal rows 12.5 px,
   buttons 11-14.5 px. Small pills stay 10.5-11.5 px. Numbers use tabular
   monospace.
4. **One lit hero.** The hero card has a soft brass tint, a 1 px brass-tinted
   border and a top highlight. The goal card is a plain raised panel. The
   Today list is flat: a hairline top border and hairline rows, no box inside
   a box. The status line is a quiet panel with a dot.
5. **States.** Hover lifts buttons 1 px and brightens borders. Pressed scales
   to 0.97. Focus keeps the 2 px brass ring. Loading states pulse: the
   `claiming…` pill dot, the `checking sha256…` dot and the update dot.
   Error and warn states keep the warn color. Running keeps the rail sheen,
   the ring glow and the pulsing status dot.
6. **Motion.** One card entrance, one chip entrance, ring and bar transitions,
   small hover and press moves. All of it stops under
   `prefers-reduced-motion: reduce`.
7. **Fits the screen.** Tighter vertical rhythm and a `max-height: 820px`
   rule make the Simple view fit on a 1440x900 screen with the update card
   open. The 460 px mobile rule keeps the card inside the screen.
8. **Same hooks.** Every id, class, state attribute and test hook stays the
   same. The card section order changed to match the new layout.

## Files

- `rewards-automator.user.js`: bug fixes (auto gate, work left, run cap,
  detection, claim verify, RGB, theme root), new CSS block, card section
  order, chip badge wrapper, version 2.50.0.
- `tests/round250.test.js`: 13 new checks for the bug fixes, the theme root,
  the chip colors, the section order, the type scale, the states and the
  reduced-motion rules.
- `tests/round229.test.js`, `round230.test.js`, `round232.test.js`,
  `round237.test.js`, `round239.test.js`, `round242.test.js`,
  `round244.test.js`, `round249.test.js`, `rewards.test.js`: pins updated
  for the new behavior and design (same intent).
- `tools/render.mjs`: new checks for the chip theme colors and the panel
  height at 1440x900.
- `README.md`, `CHANGELOG.md`, `SHA256SUMS.txt`, `_rel/`, `docs/renders/`.
