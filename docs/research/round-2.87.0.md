# Research note — rewards-automator 2.87.0

Date: 2026-12-23 20:30 to 2026-12-24 03:40 Central. Goal: a big UI/UX pass
on every panel state (Simple and Advanced, the goal form, the update card,
the sign-in bar, the floating chip, the Bing chip, 390 px width) plus the
normal fixes. This note lists what was checked live on the real account,
what the community sources say, what the design skills found, what 2.87.0
changes, and what is still unverified.

## Live checks on the real account (2026-12-23, about 20:30 Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.
The script under test was 2.86.0 (the version before this round).

- **Account state.** Balance 11,458, today 417, search 200/200, streak 110,
  Daily set 3/3 done, tomorrow 3 cards 50 pts (Upcoming live music events,
  Know your celebrity news?, Daily poll). Flyout: tier Gold, level 6,523
  pts, actions 6/2, Star bonus 50/3,500 done, level bonus 700 done,
  default search engine bonus 350 pending, streak protection used up,
  2x search cap, stamps 8/12 · 1,000 pts, streak bonus 6/10 · 150 pts.
  Goals: dashboard 35 (20 done), `/earn` 47 (24 done), `/redeem` 35
  (20 done), Bing 35 (20 done). 0 page errors on every page.
- **Every page reads the same.** Dashboard, `/earn`, `/redeem` and Bing all
  read `live · 11,458 pts · today 417 · streak 110 days · ready to claim 0`,
  `Bing search 200/200 · Daily set 3/3 · this month 6,523 · this year
  64,317 · lifetime 99,208 · tier Gold · star 50/3,500`, goal
  `$10 Amazon.com Gift Card`, `1,542 pts to go · 11,458 of 13,000 pts ·
  88.1% · ~4 days at 417/day`, `11,458 pts ≈ $11.46 · goal ≈ $13.00`.
  Simple mode: `200 of 200 pts`, `Points today`, `Pause auto`, `Paused`,
  `$10 Amazon.com Gift Card`, `1,542 pts to go`, `v2.86.0`.
- **Goal rows.** `/earn` shows the 8 quests with an `open` link
  (`Spotify playlists on the house 1/6 · 17% · pending open`, ...), the
  Windows taskbar quest title is cut at 60 chars mid-word
  (`...search the web, fin`), and the goal rows have no tooltip with the
  full title.
- **Screenshots.** `shots-287/dashboard-advanced.png`,
  `earn-advanced.png`, `redeem-advanced.png`, `bing-advanced.png`,
  `dashboard-simple.png`.

## Web research

- **TheNetsky/Microsoft-Rewards-Script** (the most complete community
  script): Daily Set, promotions, punchcards, bonus claims, desktop and
  mobile searches, Explore on Bing, Daily Check-In, Read to Earn, Visual
  Search, background Edge browsing, streak progress, API streak
  protection, verified point reporting, scheduled runs, saved sessions,
  Discord / Telegram / ntfy notifications, control API with live events
  and history. rewards-automator already covers the Rewards work itself
  (Daily set, More activities, punch cards, quests, Explore on Bing,
  Visual Search, app channel, check-in, read to earn, claims, streak
  protection). Notifications and a control API are not useful for this
  account (nothing visible on the PC, one user).
- **safarsin/AutoRewarder** user guide: Visual Search uses a rotating pool
  of base images with random crops and JPEG compression to make distinct
  upload variants, and starts from the "Visual search streak" mission link
  on the dashboard. This account is not offered Visual Search
  (`streakEnabled: False`), so nothing to change.
- **learn.microsoft "Microsoft Rewards has switched to the new dashboard
  in the U.S."** (Jul 16 2026): new layout and tiers. The script already
  reads the 2026-11 site (`/earn`, Next.js RSC payload, points counters).
- **Reddit r/MicrosoftRewards "Changing coming to Microsoft Rewards in US
  starting May..."**: platform independent, 100 points per day max
  regardless of PC or mobile. The script already uses the real cap and
  the real points per search.
- **iTechGuides (Aug 18 2026)**: Gold is the highest tier in the 2026
  system. The panel reads `tier Gold` from the flyout.
- **Reddit hot listing** was blocked (Firecrawl HTTP 403) and the
  TheNetsky raw main README returned 404; the GitHub page was read
  instead.

## UI review with the design skills

Skills read: better-interface, better-layout, better-typography,
better-colors, better-ui, better-motion, anti-slop-ui, impeccable,
frontend-design, polish, critique-ui-screen. The panel is an Operate
surface (a task tool): scanability, consistency and the real usage scene
lead, and the existing "midnight brass" identity stays.

### Measured contrast (WCAG 2.1, computed, not eyeballed)

| Pair | Ratio |
| --- | --- |
| ink `#f5f1e8` on bg `#0f1218` | 16.63 |
| ink on panel `#181d27` | 14.98 |
| ink on panel2 `#1f2634` | 13.45 |
| dim `#9aa4b4` on bg | 7.45 |
| dim on panel | 6.71 |
| dim on panel2 | 6.02 |
| brass `#e9b04a` on panel | 8.66 |
| brass-ink `#1a1305` on brass | 9.46 |
| ok `#67d391` on panel | 9.09 |
| warn `#f0c55a` on panel | 10.32 |
| bad `#ef7b6b` on panel | 6.20 |
| stop button `#fff4ee` on `#b8483c` | 4.82 |
| RGB accent blue `hsl(240, 76%, 59%)` with `#141005` | **2.99 (fail)** |
| RGB accent blue `hsl(240, 76%, 68%)` with `#141005` | 4.68 (pass) |

The default palette passes 4.5:1 everywhere. The RGB accent cycle did not:
the blue hues at 59% lightness were dark enough that the dark button text
fell to 2.99:1. The blue hues (200°-290°) now run at 68% lightness, so the
worst hue of the wheel is 4.68:1.

### Findings and fixes

- **HIGH: text not selectable.** `.card` had `user-select: none`, so no
  number or line in the panel could be copied. Moved to `.head` only (the
  drag surface).
- **HIGH: hover styles on touch.** 16 `:hover` rules ran outside
  `@media (hover: hover)`, so a tap on a touch screen left a button stuck
  in its hover look. Every hover rule now sits inside the media query;
  the focus-visible rules stay outside. The pinned `.gopen` rule keeps its
  focus-visible part.
- **HIGH: RGB accent contrast.** Fixed above.
- **MEDIUM: one color, one meaning.** `Turn auto on` and `Resume auto`
  used the green `--ok` fill while `Pause auto` used brass, and green also
  means done. The main button is brass in every state now.
- **MEDIUM: Simple hid the streak warning.** Simple hides the Today block,
  so `streak 110 days · at risk` only showed in Advanced. A new `.riskline`
  pill under the status shows `streak N days · at risk · resets in 30m`
  in Simple when the Bing day ends in 6 hours or less and today is not
  kept. Advanced keeps the streak line it had.
- **MEDIUM: truncated titles with no way back.** Goal row titles are cut
  with `…` on one line and the goal name is cut too. Both now carry the
  full text in `title`.
- **MEDIUM: numbers shift.** No `tabular-nums` on the panel, so counters
  moved when a digit changed. Added on `.wrap` (card and chip).
- **MEDIUM: reduced motion incomplete.** Several transitions
  (`.goalsbtn`, `.goal-retry`, `.goal-redeem`, `.signinbtn`,
  `.changelog-link`, `.rgbbtn`, `.actrow.more`) were not in the
  reduced-motion list. A final
  `@media (prefers-reduced-motion: reduce){.wrap *{transition:none!important;animation:none!important}}`
  stops them all. The RGB hue cycle still runs when the user turns it on.
- **LOW: small text.** The auto pill (9.5 px), the log head (10 px) and
  the quest `open` link (10.5 px) were under the 12 px floor. Now 10.5,
  10.5 and 11 px.
- **LOW: wrapping and scroll.** `text-wrap: pretty` and
  `overflow-wrap: anywhere` on the status, plan, goal and log lines;
  `overscroll-behavior: contain` on the card; `-webkit-tap-highlight-color:
  transparent` on controls.
- **LOW: Simple goal name.** 11.5 px dim → 12.5 px ink in Simple.
- **LOW: status live region.** `role="status"` on the status line.
- **LOW: dead CSS.** The first `.card` rule had a `width: 392px` that the
  later `.card{width:400px}` always overrode. Removed.

### What was checked and left alone

- The palette, the radii, the "midnight brass" identity and the dense
  Advanced layout are deliberate project choices and pass contrast.
- The focus ring (`outline: 2px solid var(--brass); outline-offset: 2px`)
  is visible and pinned by tests.
- The `.gopen` hover rule is pinned by a test together with its
  focus-visible part; it stays as is.
- The RGB hue cycle keeps running under reduced motion on purpose (the
  user turned it on, and a test pins it).
- The 390 px width: the card goes full width with 8 px margins, no
  horizontal overflow.

## What 2.87.0 changes

- Text selectable again; `tabular-nums`; `text-wrap: pretty` and
  `overflow-wrap: anywhere`; `overscroll-behavior: contain`; tap flash
  off.
- Hover rules inside `@media (hover: hover)`.
- Main button brass in every state.
- Small text floor: auto pill 10.5 px, log head 10.5 px, `open` link 11 px.
- Reduced motion blanket rule.
- Simple: goal name 12.5 px ink; streak warning pill
  (`streak N days · at risk · resets in 30m`) when the day is close to
  its end.
- Goal row title and goal name tooltips.
- RGB accent blue hues at 68% lightness (worst hue 4.68:1, was 2.99:1).
- Status line `role="status"`.
- Dead `width: 392px` removed.

## Still open / unverified

- The at-risk Simple pill was checked in the render with a shifted clock
  (`panel-simple-streak-risk-1440x900.png`) and in the unit tests; the
  live account was not at risk during the probe (the day reset was about
  4h40m away at 19:20 Central, inside the 6h window, but the probe ran
  paused with `doneToday` true from the flyout check-in partner).
- The RGB accent was measured by computing the HSL values, not by
  screenshotting every hue.
- The 200% zoom and RTL checks were not run (the panel is a fixed
  English-only overlay; no RTL copy).
- Reddit hot listing stayed blocked (HTTP 403).
