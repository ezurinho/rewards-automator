# The AI agent

Rewards Automator 3.1.0 has a native AI agent. It runs inside the script, offline, with no outside AI service and no API key. It reads the task journal, finds what pays and what fails, proposes small changes, and keeps only what passes the gate. Every change is versioned and can be rolled back. It never redeems points, never spends and never touches the account.

## The journal

Every task attempt writes one entry to `ra_journal_v1`:

```json
{ "at": 1798200000000, "t": "daily", "ok": true, "pts": 10, "via": "reportActivity", "err": "" }
```

- `t` is the task type: `daily` (Daily set), `more` (More activities), `explore` (Explore on Bing), `punch` (punch card), `quest` (quest), `search` (search), `claim` (claim), `keep` (Keep earning), `read` (Read to earn), `checkin` (app check-in), `discovery` (seasonal discovery).
- `ok` is the result: `true` when the task credited, `false` when it failed.
- `pts` is the points gained (0 for a failed task).
- `at` is the time in milliseconds.
- `via` is the endpoint or selector the task used: `reportActivity`, `rsc`, `dom`, `http`, `frame`, `page`, `flyout`, `claim-cta`, `claim-edge`, `dapi`, `discovery`.
- `err` is the error when it failed: `stale-action`, `no-action-id`, `server-false`, `network`, `http-fail`, `timeout`, `no-credit`, `captcha`, `not-claimed`, `no-rsc`, `not-credited`, `no-kids`.

The journal keeps the last 400 entries. A repeat of the exact same entry within 1.2 s is dropped, so a task that calls the hook twice is counted once.

3.2.0 adds two optional fields: `dur` (how long the task took, in ms, capped at 10 minutes) and `note` (a short text, 60 chars). `journalNote(type, ok, pts, via, err, extra)` takes them in the `extra` object. The search credit hook passes the real duration (`Date.now() - p.at`).

## The attribution engine

`agentAttribution(journal, now)` is a pure function over the journal. It returns:

- `total`: runs, ok, fail and points.
- `types`: one row per task type with runs, ok, fail, points, average points per credited task, ok rate, the last result, the top error and every error with a plain-English reason.
- `top`: the three task types that pay most.
- `failing`: the task types that fail (two or more fails, or a fail rate over half), with the top error and why.
- `byHour`: points, runs and ok per hour of the day (0 to 23).
- `bestHours`: the three best hours by points.
- `byDay`: the last 14 days with points, runs and ok.
- `bestDays`: the three best days by points.
- `byVia`: every endpoint or selector with runs, ok, fail, points and ok rate, sorted by ok rate then runs. Each task type also carries its own `vias` list.
- `byWeekday` and `bestWeekday`: points, runs and ok per weekday (Sun to Sat) and the best one.
- `trend`: points in the last 7 days (`last7`), the 7 days before (`prev7`) and `deltaPct` (null when there is no earlier week).
- `lost`: points lost to failures (`fail * avg` per task type), with the top task.
- `recovered`: the task types that failed and later worked again.
- `insights`: up to 6 short lines in plain words: the top payer, the top failing task with the reason, a path that works (2 or more runs, 80% ok rate or more), the trend, the best hour and the best day.

## The agent round

`agentRound(ctx)` reads the journal, the account state and the attempts memory, and proposes at most four changes. It is pure: no storage, no page, no network.

- **Fixes for failing tasks** (two or more fails in the last 3 days):
  - Search failed with `http-fail`: use the hidden frame (`via.search` → `frame`).
  - Search timed out: use the other search path (`http` or `frame`).
  - Daily set failed with `stale-action`, `server-false`, `no-action-id` or `no-rsc`: use the page cards (`via.daily` → `dom`).
  - More activities failed with `stale-action`, `server-false` or `no-action-id`: use the flyout report (`via.more` → `flyout`).
  - Explore failed with `not-credited`: open the search page (`via.explore` → `page`).
  - Claim failed with `not-claimed`: use the other claim path (`via.claim` → `edge` or `cta`).
  - Punch card or quest failed with `stale-action`, `server-false` or `no-action-id`: slow the reports down (`gap` → 2500 ms).
  - **Reverse fixes (3.2.0):** when the other path is already in and still fails, the agent proposes the first one again: Daily set `dom` → `rsc` (`fix:daily:rsc`), More activities `flyout` → `rsc` (`fix:more:rsc`), Explore `page` → `flyout` (`fix:explore:flyout`). A rolled back change is learned, so the agent never ping-pongs between two paths.
  - **Gap reset (3.2.0):** when the report gap is 2.5 s and the last 5 reports in the last 3 days all worked, the agent proposes the normal gap again (`timing:gap:fast`, `gap` 2500 → 1200).
- **Better timing**:
  - Two or more searches that did not count or a captcha in the last 3 days: wait longer (`timing` → min + 15 s, max + 30 s, inside 45 to 300 s).
  - The agent widened the gap and the last 5 searches all counted: go back to 45 to 150 s (`timing:reset`).
- **New ways to earn**:
  - Keep earning cards are open and none was claimed in the last 2 days: claim them in the daily pass (`earn.keep` → true).
  - Extra tasks paid in the afternoon on two or more days: run a second daily pass at the best hour (`earn.secondPass` → hour).

The memory (`ra_agent_mem_v1`) keeps the last 60 attempts, the learned failures, the applied changes and the version history. A proposal that is already learned or already applied is never proposed again. A proposal whose target path is already the current one is skipped.

## The gate

Every proposal is checked by `agentGate(proposal, ctx)` before it enters:

1. **Guard**: the change key must be in the allowlist and the value must be allowed.
2. **Learned**: a proposal that failed before is refused.
3. **Already in**: a proposal that is already applied is refused.
4. **Max changes**: at most 2 changes enter in one round.
5. **Edge gate**: the proposal kind must be in `AGENT_GATE.kinds`, the kinds that passed the real Edge headless gate.
6. **Does not break what works**: a fix for a task that already works (80% ok rate or more and points earned) is refused.
7. **Probe**: the path the proposal wants must exist right now on the page: the hidden frame, the HTTP search, the Daily set cards, the flyout offers, the Explore page, the claim button or the server claim.

A proposal that passes enters with a new version. A proposal that fails becomes learned with the reason.

The real Edge headless gate is `tools/agent-gate.mjs`. It loads the userscript in Edge 159 headless on a local fixture page (offline, no live Bing calls), runs the agent through `window.__RA_AGENT__`, and checks the round, the gate, the apply, the rollback, the learned memory, the second pass and the AI agent card. It writes `agent-gate.json`. The `AGENT_GATE` constant in the userscript carries the Edge version, the date and the kinds that passed.

## Guardrails

- The agent never redeems points, never spends and never touches the account. The allowlist has no redeem, spend, points, balance, account, password, email, suspension, captcha, daily cap or auto keys, and the guard refuses any key that matches them.
- The agent makes no network calls. It only reads and writes the journal, the memory and the config, and changes the keys in the allowlist.
- Timing stays inside 45 to 300 seconds, with at least 15 seconds between min and max.
- A task that already works is left alone.
- At most 2 changes enter in one round.
- A suspended account or a captcha stop never runs a round.

## Rollback

Every entered change bumps the config version and writes a history row with the old value and the new value. `agentRollback(version)` restores the old value, bumps the version again, removes the change from the applied list and marks it learned, so the agent does not try it again.

A fix that does not help is rolled back by itself: two days after it entered, if the same task still fails with the same error, the round rolls it back and learns it.

## The AI agent card

The panel shows the **AI agent** card in Advanced (Simple stays clean). It shows:

- the round number and the config version (`round 3 · v2`);
- what it learned: the newest learned failure with the reason, else the failing task and why, else the task that pays most;
- an insight line (3.2.0): the first three attribution insights joined with ` · ` (for example `Claim pays most: 423 pts a task · Daily set fails 2 of 2: the server action id was old · best hour: 07:00`);
- the proposals of the last round with a chip: `in` for an entered change, `learned` for a refused one;
- the result: `2 in · 1 learned` (and `· 1 rolled back` when a change was rolled back);
- a **run now** button that runs a round right away.

The extension popup shows the same card in a small form: the round and version, the learned line, the insight line and the last round result with the proposal titles.

The card is hidden until the agent has run at least once.
