# Research note — rewards-automator 2.72.0

Date: 2026-12-23. Goal: keep improving the script with real fixes and useful
features, keep auto invisible and the UI simple. This note lists what was
checked live on the real account, what the community sources say, what 2.72.0
changes, and what is still unverified.

## Live checks on the real account (2026-12-23, afternoon Central)

All checks ran in a headless Chrome with the account cookies, without
touching the open browser. No tab or window was opened on the desktop.

- **Account state at the start.** Balance 11,441 (the same as after 2.70.0;
  2.71.0 does not touch the account). Flyout: nothing new, 4 Explore cards
  done and 4 locked, check-in partners the same (Bing 2/7 done, Sapphire
  2/7 done, Daily Set 0/3, Edge off, Outlook off, Visual Search off).
- **The 9 `/earn` quest pages (normal UA).** `parseOffersRsc` on each
  `/earn/quest/<parent>` page: all quest steps come back with `points: 0`
  (the points live in `linkText`, for example `"10 points"`, and
  `ariaLabel: "10 points, The magic of samba"`), `href` is the step link
  (a `bing.com/search?q=...` URL for search steps), and the title is only
  in the page markup, not in the step object.
  - `Spotify playlists on the house`: `pcchild2` and `pcchild7` open.
  - `Discord Nitro`: `pcchild2` (search 5 days) and `pcchild3` (app open)
    open, `pcchild4` locked. The quest moved 1/4 → 2/4 tasks during the day.
  - `Sea of Thieves`: `pcchild3` open.
  - `Explore with Microsoft Edge and Bing`: all locked (24 h wait).
  - `Rewards App weekly Exclusive Quest`: `pcchild1` (Install the Rewards
    App) open and `pcchild2..8` (Sunday..Saturday) all locked, every one
    blocked by `punchChildBlocked` (the id has `RewardsApp`).
  - `Your holiday movie night is on us`: `pcchild2` open.
  - `December trends to explore` (1/5) and `Make the most of December`
    (1/4): the next step is locked (24 h wait after the day before).
  - `ENstar_pcparent_FY26_WSB_Dec_punchcard`: no step objects in the page.
- **The quest page with the desktop app UA.** The open-source community
  script (ScriptCat 8491 / Gitee yehai/bing-rewards, v1.4.3) reads the quest
  pages with a desktop app UA (`MSRewards/Desktop/1.4.56`) and the headers
  `X-MSRewards-App: 1`, `X-Rewards-Source: msrewards-desktop`. Live test:
  - With the normal browser UA (even with the two `X-` headers) the
    `Rewards App weekly Exclusive Quest` page shows `pcchild1` (Install)
    open and all 7 day steps locked — nothing can be done.
  - With the desktop app UA the same page hides `pcchild1` and shows the
    real day step: `pcchild5` (Wednesday) `isLocked: false`, `ariaLabel:
    "10 points, The magic of samba"`, `href` =
    `https://www.bing.com/search?q=History+of+Samba&form=ML2Y2H&...`.
    The other days stay locked. The Discord Nitro page hides `pcchild3`
    (the app open step) with the app UA; the monthly punch cards stay the
    same (their next step is locked for 24 h).
  - The `User-Agent` is what changes the page: the `X-` headers alone with
    the normal UA give the normal page.
- **Live probe: the weekly quest step paid +10.** Headless Chrome with the
  cookies:
  1. Read `/earn` (normal UA) and found the `reportActivity` server action
     id in the Next.js chunks (the same id the script already caches) and
     the deployment id `dpl=20261218-3`.
  2. Read the weekly quest page with the desktop app UA, parsed the open
     step `WW_pcchild5_urlreward_Wednesday_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard`
     (hash `6ce36107…`, search link `History of Samba`).
  3. `GET https://www.bing.com/rewardsapp/ncheader` (header
     `x-rewards-source: msrewards-desktop`, referer `https://www.bing.com/`)
     → 200, then `POST https://www.bing.com/rewardsapp/reportActivity` with
     form body `url=<href>&V=web` and the same header → 200.
  4. `POST https://rewards.bing.com/earn` with `Next-Action: <id>`,
     `Next-Router-State-Tree` = the earn tree, `x-deployment-id:
     20261218-3`, the desktop app headers, referer the quest page, body
     `[<hash>, 11, {"offerid": "<child>", "isPromotional": "$undefined",
     "timezoneOffset": "-360"}]` → `0:{"a":"$@1",…}` then `1:true`.
  5. The quest page read again with the app UA: the step is gone. The
     flyout balance: 11,441 → 11,451 (+10). The `/earn` page card then
     shows the weekly quest at 1/8.
- **Other sources.**
  - ScriptCat 8491 / Gitee `yehai/bing-rewards` README: the "desktop app
    weekly quest channel" (app UA scan → in-app search report → server
    action → read back), the `reportClaimAllPoints` server action for
    pending claims, the app UA on punch card pages ("normal UA shows 0
    points and all locked"), the `DailyCheckIn_*` counters and Edge
    browsing check-in. Its `doDesktopWeeklyQuests` gives the exact headers,
    the earn router tree and the `x-deployment-id` header.
  - thefreepoints.com (12/8/26): "Explore on Outlook" — in the Outlook
    calendar (web or app, signed in) the Rewards icon shows three 10-point
    search cards a day (30 a day, ~900 a month). The flyout has an
    `exploreOnOutlookPromotions` field, but it is an empty list for this
    account now, and the account's Outlook streak is turned off
    (`partner_outlook_streakEnabled: False`).
  - okiraku (12/14/26): "Go for it! 100 points a day" counts a `0/100`
    counter after the normal searches are done; not on this account.
  - hex-ci/Microsoft-Rewards-Script README: optional Visual Search and
    background Edge browsing; the Edge browsing streak is off on this
    account (`partner_edge_isEnabled: False`).
  - The Windows taskbar quest "Get 100 points. Use the search box on the
    Windows taskbar to search the web" (4/4 done) needs the Windows search
    box, not a browser request.

## What 2.72.0 changes

- **The desktop app weekly quest is done (`completeAppQuest`,
  `appQuestKids`, `appQuestHeaders`, `appQuestParentIds`,
  `appQuestDeployId`, `appQuestEarnTree`, `gmRequestText`).** The extras
  pass on rewards pages now also runs the desktop app weekly quest channel:
  - Reads `/earn` with the desktop app UA (`MSRewards/Desktop/1.4.56`,
    `X-MSRewards-App: 1`, `X-Rewards-Source: msrewards-desktop`) through
    `GM_xmlhttpRequest` (the UA can only be set from GM request), finds the
    `RewardsApp_weekly` parent quest, reads its page with the app UA and
    picks the open step: a step with a hash that is not complete, not
    locked and not tried today.
  - Search steps (`bing.com/search` link): `GET
    bing.com/rewardsapp/ncheader`, then `POST
    bing.com/rewardsapp/reportActivity` with `url=<href>&V=web` and
    `x-rewards-source: msrewards-desktop`. Any other link is opened with
    the app UA.
  - Submits the quest server action on `/earn` with the action id
    (`discoverReportAction`), the earn router tree, the `x-deployment-id`
    (`dpl=` or `buildId`) and the desktop app headers, body `[hash, 11,
    {offerid, isPromotional: "$undefined", timezoneOffset}]`.
  - Reads the quest page again with the app UA: the step gone or complete
    flashes `App quest step done: <name> (+10 pts)` and saves/renders.
  - Marks the step and `parent:<id>` in `ra_appquest_tried_v1` per Bing
    day. When every step is closed (all locked) it marks nothing and waits
    15 minutes before another look, so a step that opens later that day is
    still done. A missing `GM_xmlhttpRequest`, a signed-out page or a
    refused action (`1:false`) stop with nothing marked.
  - `runDailyNow` resets the 15 minute wait.
- **Tests:** 460 checks (6 new in `tests/round272.test.js`). Offline only.

## Still unverified / next

- **The remaining weekly quest days.** Only the Wednesday step was open
  today; the Thursday..Saturday steps should open one a day. The script
  will take the open one each day (15 minute wait when none is open).
- **The Explore on Outlook cards.** `exploreOnOutlookPromotions` is empty
  on this account and the Outlook streak is off. A test needs an account
  with the feature on.
- **The `affordable flights to new york` term (2.71.0).** `Take off soon`
  unlocks Dec 24; not tested live yet.
- **The monthly punch cards (1/5, 1/4).** The next step unlocks 24 h after
  the day before; whether the app UA shows it open earlier than the normal
  UA is not confirmed yet.
- **The second terms (2.70.0).** `rent a car`, `Bing Lyrics Shape of You`,
  `concert tickets near me`, `cheap flights to new york` were not tested
  live (the first terms paid).
- **The Daily Set check-in partner.** Cards 3/3 done, partner still 0/3
  (`partner_dset_completed: False`) today. No second chance was found to
  mark it.
- **The monthly bonus claim on the 1st.** Not checked on the 1st.
- **The Visual Search streak.** `streakEnabled: False` on this account
  now, so the goal shows `off`.
- **The "Go for it! 100 points a day" task.** Not on this account.
