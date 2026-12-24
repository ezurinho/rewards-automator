# Round 3.0.0 research: the Aurora refresh and the what's new note

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 3.0.0 change: a full look pass of the panel (type, spacing, colors, soft
motion) with Simple and Advanced kept, plus a small what's new note with the
last rounds.

## 1. What the 2026 design sources say

- **Motion has a job.** Micro-interactions are a baseline now, not a trend:
  each animation should confirm an action or show progress, stay short (about
  150 to 300 ms), and stop under reduced motion. Material 3 Expressive moved
  to spring-based motion; the panel uses one soft ease curve
  (`cubic-bezier(.22,1,.36,1)`) for entrances and hover lifts.
- **Type carries the hierarchy.** 2026 lists bold type and variable fonts:
  a clear scale (title, section label, body, small label, mono numbers) with
  tight tracking on big numbers and wide tracking on small uppercase labels.
  Windows 11 ships Segoe UI Variable, so the panel asks for
  `"Segoe UI Variable Text", "Segoe UI Variable", "Segoe UI"` first and falls
  back to system-ui. Numbers keep a monospace stack with Cascadia Mono first.
- **Dark mode done right.** Dark surfaces stay the default for this panel.
  Contrast stays at 4.5:1 or more for text (the 2.87.0 palette test still
  passes: ink #f5f1e8, dim #9aa4b4, brass #e9b04a on the dark panels).
- **Glass only on floating controls.** Apple's Liquid Glass guidance and NN/g
  both warn that translucent surfaces hurt long text and data tables. So the
  floating chip gets the glassy pill, while the panel cards stay solid with a
  soft gradient edge and a warm glow, never text over busy content.
- **Soft gradients, bolder color.** A warm brass glow at the top right and a
  cool blue hint at the bottom left give the midnight surface depth without
  lowering text contrast.

## 2. What the refresh changes

The refresh is one new CSS block at the end of the stylesheet (3.0.0), so the
older pinned rules stay and the new block overrides the look:

- **Surface.** The card gets a gradient border (brass to blue to green, 1px)
  around a midnight gradient with two soft radial glows, a deeper shadow and a
  24px radius. The floating chip gets a glassy pill with a brass ring.
- **Type.** Title 16px, hero label 13px, goal main 17px, report values 16px,
  section labels 10.5px uppercase with wide tracking, mono numbers with
  Cascadia Mono first.
- **Spacing.** A calmer rhythm in Advanced (10px gaps, 16px boxes) and a
  tighter Simple so the card still fits a 1440x900 screen with the what's new
  note (841px of 876px in the render fixture).
- **Color.** The same tokens (ink, dim, brass, ok, warn, bad) with warmer
  gradients on the hero, the main button, the goal rail and the progress fill.
- **Motion.** Card entrance (fade, slide, tiny scale), a slow sheen across the
  header mark every 7 seconds, cards rise in when they appear, hover lifts on
  buttons and the chip, and the running sheen on the progress fill. Every
  transition and animation stops under `prefers-reduced-motion`.

## 3. The what's new note

The sources on in-app announcements agree on a short list of rules:

- **Shown once per version.** It appears the first time the panel opens after
  an update and does not come back for the same version once closed. The
  panel stores the version the user hid it for in `ra_whatsnew_v1`.
- **Three items at most.** A long list goes unread. The note shows the last
  three rounds in plain words: `3.0.0 fresh new look`, `2.99.0 weekly report
  card`, `2.98.0 copy report button`.
- **A clear way to close it.** One small `got it` button, not a modal, and it
  never covers the main button.
- **Inline, not a popup.** The note sits under the header in both Simple and
  Advanced, with a sparkle icon and a brass tint.

```text
+--------------------------------------------------+
| [spark] New in 3.0.0: fresh new look · weekly    |
|         report card · copy report button  [got it]|
+--------------------------------------------------+
```

## 4. Sources

- Figma, "Top Web design trends for 2026" (bold typography, dark mode).
- Tubik Studio, "What's Next: 7 UI Design Trends of 2026" (purposeful motion,
  raw aesthetics, liquid glass on navigation only).
- Lollypop Design, "UI Design Trends 2027" (variable type, glass limits,
  micro-interactions as baseline, WCAG 4.5:1).
- Apple Human Interface Guidelines, Materials (glass sparingly, content layer
  stays solid).
- NN/g, "Glassmorphism" (contrast problems on text over glass).
- vocab.design, "Feature spotlight (what's new)" (dismissible, remembered per
  person, expires on its own, never blocks the control).
- Releasepad, "Release Notes Design" (widget vs modal; keep it short).
- envydesign.jp, "App Release Notes UI Design" (shown once per version, no
  more than three items, clear close).
- Siemens ix-docs, "What's new announcements" (clear dismiss action, no long
  scroll).
