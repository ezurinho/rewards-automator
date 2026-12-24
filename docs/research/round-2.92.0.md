# Round 2.92.0 research: retries that note the history and the Simple today plan

Date: 2026-12-24. No browser and no network in tests. This note is the base for
the 2.92.0 changes: a failed daily task retries by itself and writes a line in
today's history, and Simple gets a "Today plan" block with what is left today
and how much is left for the goal.

## 1. What breaks in Microsoft Rewards in 2026

The 2026 sources show three kinds of daily task failures:

- **A task does not count even when the page looks done.** Microsoft Q&A
  (2026-06-05, "Completed Daily Set in Microsoft Rewards but activity shows
  0/3") reports a Daily set that stays at 0/3 after finishing the cards; the
  advice is to refresh, sign out and back in, or try another browser. The
  iTechGuides note on the broken Daily Poll (2026-08-09) says: "Do not assume
  the results page means you completed the poll" and "Daily Set tasks can fail
  independently". A card can be answered and still not credit.
- **Network jitter and slow pages.** chiihero/Microsoft-Rewards-Script PR #68
  (2026-11) shows a single TLS handshake error ending a whole search session:
  the flyout fallback had `retries: 0` and one failed points read threw out of
  the search loop. The fix adds retries and a warning line, and keeps going.
  PR #85 (2026-12-05) adds `gotoWithRetry`: 3 tries, 5 s then 15 s, instead of
  dropping the day's searches on one `ERR_CONNECTION_RESET`. Issue #47 in the
  same repo shows `acknowledged=false` answers (HTTP 200, no points) and TLS
  handshake errors; the author notes that a second Read to earn or check-in
  pass with 0 points is normal (already done for the day).
- **Microsoft changes the page.** chiihero/Microsoft-Rewards-Script PR #81
  (2026-11-26) shows the November 2026 frontend redesign (deploy
  `20261125-5`): `/earn` and `/dashboard` stopped rendering
  `section#dailyset`, and a hard assertion on that selector aborted the whole
  run with 0 points. The fix relaxes the check, retries the bootstrap HTML
  3 times (20 s to 45 s) and raises the page timeout to 60 s. The Rewards
  Automator already reads the RSC payload cards when the section is missing
  (2.51.0), so a page change does not stop the Daily set here; what was
  missing was a note in the history and a clear retry.
- **Offline preflight.** HeSheng114514/microsoft-rewards-auto checks the
  network first and skips the phases when offline instead of waiting each
  timeout. The Rewards Automator already backs off (1 s, 2 s, 4 s ... capped
  at 20 s) and falls back from the HTTP runner to the hidden work tab after
  two misses; 2.92.0 notes the retries in the history.

## 2. What the script already did before 2.92.0

| Task | Retry before 2.92.0 | History note before 2.92.0 |
|---|---|---|
| Searches | watchdog retry with growing backoff (1 s to 20 s), HTTP to work tab fallback | none (only the Advanced debug line) |
| Daily set cards | each card up to 3 visits, then a 5 min rest and a fresh round | none |
| Daily set page with no cards | wait 20 s, then rest 5 min | none |
| Explore on Bing cards | one second search term, then the card was dropped for the day | none |
| Claim | 1 min cooldown, claim modal and route fallback | none |
| More activities, punch cards | next pass in 45 s when the network failed | none |
| Bing app (check-in, Keep earning, Read to earn) | 1 min, 5 min or 30 min off after a failure | none |
| Keep earning flyout report | 5 min off after a failure | none |

The gap: a failed task retried (or gave up) silently, and an Explore card that
failed once was lost for the day.

## 3. The 2.92.0 design

- **One retry note in today's history.** `noteRetry(text)` writes
  `{ at, text, pts: 0, kind: 'retry' }` into the same `ra_actlog_v1` log as
  the credited actions. The same note is dropped for 5 minutes, so a dead
  network does not fill the 40-line log. `actLogSummary` counts actions and
  retries apart: the header reads `N actions · +X pts · M retries` and the
  points only come from real actions. Advanced shows the retry rows in warn
  color with a small `retry` tag; Simple's `last:` line turns warn when the
  newest line is a retry note.
- **Growing waits.** `retryWait(tries)` returns 1 min, 2 min, 5 min, then
  10 min (capped); `retryWaitText` prints `45s`, `1 min`, `2 min`, `5 min`,
  `10 min`.
- **Explore cards come back.** `exploreRetry` keeps `ex.retry[id] = { tries,
  at }` next to `ex.tried`. `exploreTodo(doc, now)` skips a tried card until
  its wait is over and allows it again while `tries < 3`; after 3 misses the
  card rests for the day and the note says `skipped today`. The waits are
  1 min, 2 min, 5 min.
- **Daily set notes.** A card that did not count: `Daily set: <title> did not
  count, retry #N`. No cards on the page: `Daily set: cards not found, retry
  in 5 min`. All cards tried and the count still short: `Daily set: resting
  5 min, retry at HH:MM`. The rest is over: `Daily set: trying again now`. A
  worker that went silent: `Daily set: <title> went silent, retry #N`.
- **Search notes.** The watchdog, the frame watchdog and the HTTP runner note
  the first miss and every 10th after it: `Searches: search did not finish,
  retry #N in Xs`. A retry that credits notes `Searches: retry worked`.
- **Claim notes.** `Claim: still pending, retry in 1 min`, `Claim: no button
  found, retry in 1 min`, `Claim: not confirmed, retry in 1 min`.
- **Bing app and extras notes.** `Bing app: sign-in failed, retry in 30 min`,
  `Bing app: list failed, retry in 5 min`, `Bing app: request failed, retry in
  1 min`, `Keep earning: report failed, retry in 5 min`, `More activity:
  page changed, retry in 45s`, `More activity: <title> failed, retry in 45s`,
  `Punch card: page changed, retry in 45s`, `Punch card: <step> failed, retry
  in 45s`.
- **Simple today plan.** A new `Today plan` block in Simple (Advanced hides
  it: the Today block already has the plan line). `todayPlan(st, goalInfo)`
  lists what is left today as chips (`38 searches`, `3 daily set cards`,
  `claim 423 pts`, `Bing Star`, ...) with a `N left` or `all done` header,
  and one goal line: `5,654 pts to go` with `~48 days at 120/day`, `ready
  with your 200 pts coupon` when the monthly coupon covers the last points,
  or `Goal reached · you can redeem it now`. An open goal with a coupon adds
  `· 200 pts coupon` to the sub line. No goal: the goal line hides. Signed
  out or no live numbers yet: the block hides.

## 4. Sources

- Microsoft Q&A, "Completed Daily Set in Microsoft Rewards but activity shows
  0/3" (2026-06-05): https://learn.microsoft.com/en-us/answers/questions/5912005/
- iTechGuides, "Microsoft Rewards Daily Poll Not Working? How to Fix It"
  (2026-08-09): https://www.itechguides.com/microsoft-rewards-daily-poll-is-broken-fix-missing-polls-results-only-pages-and-lost-credit/
- chiihero/Microsoft-Rewards-Script PR #68 (network jitter ends the search
  session): https://github.com/chiihero/Microsoft-Rewards-Script/pull/68
- chiihero/Microsoft-Rewards-Script PR #85 (retry the Bing entry navigation):
  https://github.com/chiihero/Microsoft-Rewards-Script/pull/85
- chiihero/Microsoft-Rewards-Script PR #81 (November 2026 redesign without
  `section#dailyset`): https://github.com/chiihero/Microsoft-Rewards-Script/pull/81
- chiihero/Microsoft-Rewards-Script issue #47 (UrlReward not acknowledged,
  TLS errors, second pass 0 points is normal):
  https://github.com/chiihero/Microsoft-Rewards-Script/issues/47
- HeSheng114514/microsoft-rewards-auto (offline preflight):
  https://github.com/HeSheng114514/microsoft-rewards-auto
