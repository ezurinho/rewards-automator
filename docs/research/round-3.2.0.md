# Round 3.2.0 — appeal helper, smarter agent, popup polish

## 1. Research

**Appeals.** Microsoft's only channel for a Rewards suspension is the support form at `https://rewards.bing.com/support`. The answers that get read are short, honest and specific: what happened, what the account had (points, streak), what you did that broke the rules, what you changed, and a clear ask for a human review. Sending the same form many times a day, opening the account from a VPN or creating a second account make it worse. The 3.0.9 round wrote the text and the steps in `docs/APPEAL.md`; the missing piece was the panel and the popup: when the red banner shows, the user had to open the docs on GitHub. A helper right under the banner (steps, the text, a copy button, the support link) makes the next step obvious.

**Agent insights.** A journal is only useful if the numbers are easy to read. The 3.1.0 attribution already gave totals, top payers, failing tasks with reasons, by hour and by day. Three more views help a person and the agent:

- **By endpoint or selector (`byVia`).** The same task can work through one path and fail through another (`http` vs `frame`, `rsc` vs `dom`, `flyout` vs `page`). A per-path ok rate shows which one works right now.
- **Trend.** Points in the last 7 days against the 7 days before: up or down, in percent.
- **Lost points.** Failures times the average points of the task: how much a failing task costs.
- **Best weekday and recovery.** Which weekday pays most, and which tasks failed and then worked again (a sign that a fix helped).

**Reverse fixes and gap reset.** The 3.1.0 agent could switch a task to the other path, but not back. If the other path is already in and still fails, the agent had nothing to propose. A reverse proposal (daily `dom` → `rsc`, more `flyout` → `rsc`, explore `page` → `flyout`) closes the loop. The same for the report gap: after 5 clean reports the slow gap (2.5 s) can go back to 1.2 s. The learned memory stops a ping-pong: a rolled back change is never proposed again.

**Popup UX.** The popup is the first thing a user sees in Edge. Three small things make it clearer: a thin progress rail under the hero (today's points out of today's points plus the points left), a meta line with the streak and the balance, and an insight line in the AI agent card. For accessibility and comfort: `color-scheme: dark`, focus rings on the links and buttons, and a `prefers-reduced-motion` rule that stops the pulse and the transitions.

**Safety docs.** The README had a short "Risk and safety" section. A full page (`docs/SAFETY.md`) with the Microsoft rules, what the automator does, a checklist to lower the risk, the signs of a suspension and what to do after the account is back is easier to read and to share.

## 2. Design

### Appeal helper

- **Constants.** `APPEAL_URL`, `APPEAL_STEPS` (4 short steps) and `APPEAL_TEXT` (the same English text as `docs/APPEAL.md`, with `[DATE]`, `[POINTS]`, `[DAYS]`, `[YOUR NAME]` and `[THE EMAIL OF THE ACCOUNT]` to fill).
- **Panel.** A `.appealcard` right under the red banner, shown only when the account is suspended (Simple and Advanced). It has the title **Appeal helper**, a **copy appeal text** button, a status line (`copied` / `copy failed`), the 4 steps, the text in a scrollable box and an **open support page →** link. `copyAppeal()` uses `copyText` (clipboard API, then the hidden textarea fallback).
- **Popup.** A compact `.appeal` section under the suspended banner: title, **copy appeal text** button (clipboard API, then the textarea fallback), the 4 steps and the support link. Shown only when suspended.

### Agent upgrades

- **Journal.** `journalNote(type, ok, pts, via, err, extra)` accepts an optional `extra` object with `dur` (duration in ms, capped at 10 minutes) and `note` (short text, 60 chars). The search credit hook passes the real duration (`Date.now() - p.at`). The dedupe and the 400-entry cap stay the same.
- **Attribution.** `agentAttribution` adds `byVia` (global, sorted by ok rate then runs), per-type `vias`, `byWeekday` (7 rows) and `bestWeekday`, `trend` (`last7`, `prev7`, `deltaPct`), `lost` (`pts`, `top`), `recovered` (types that failed and later worked) and `insights` (up to 6 plain-English lines: top payer, top failing task with the reason, a path that works, the trend, the best hour, the best day).
- **Round.** Reverse fixes: daily `dom` → `rsc` (`fix:daily:rsc`), more `flyout` → `rsc` (`fix:more:rsc`), explore `page` → `flyout` (`fix:explore:flyout`). Gap reset: `timing:gap:fast` when the gap is 2.5 s and the last 5 reports in the last 3 days all worked (kind `timing`, change `gap` 2500 → 1200).
- **Status and card.** `agentStatus()` adds `insightLine` (first 3 insights joined with ` · `), `insights`, `trend` and `lost`. The panel card adds an `.ag-insight` line under the learned line; the popup card adds `agentInsight`.
- **Gate.** The new proposals go through the same gate: the guard allows `gap` 1200 and the reverse paths, the Edge gate kinds cover `fix` and `timing`, the works rule only applies to `fix`, and the probe checks the path the proposal wants.

### Popup polish

- A `.rail` progress bar under the hero: today's points out of today's points plus the points left, with a tooltip (`today 120 of 200 pts`).
- A `.meta` line under the status: `streak 111 days · 11,834 pts` (the status payload now carries `streak`).
- The AI agent card shows the insight line.
- `color-scheme: dark`, focus rings on the links, the menu buttons and the copy button, and a `prefers-reduced-motion` rule.

### Docs

- `docs/SAFETY.md`: the Microsoft rules, what the automator does to stay safe, a 9-point checklist to lower the risk, the signs of a suspension, what to do if it happens and what to do after the account is back.
- README: `## What 3.2.0 changes`, a "How to lower the risk" list in `## Risk and safety`, a feature table row for the appeal helper and the agent insights, and the new test count.
- `docs/AGENT.md`: the new attribution fields, the reverse fixes, the gap reset, the journal `dur`/`note` fields and the insight line.

### Tests

`tests/round320.test.js` adds offline checks for the appeal helper (constants, panel card, copy, popup), the attribution upgrades (byVia, trend, lost, byWeekday, recovery, insights), the reverse fixes, the gap reset, the journal `dur`/`note` fields, the insight line in the panel and the popup, the popup polish (rail, meta, color-scheme, reduced motion), the 3.2.0 package and the docs. The real Edge 159 headless gate (`tools/agent-gate.mjs`) adds checks for the insights, the reverse fix, the gap reset, the journal `dur` and the appeal card, and writes `agent-gate.json`.
