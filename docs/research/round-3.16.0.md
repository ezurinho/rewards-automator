# Round 3.16.0 — today's points on the icon and the icon menu

## What the research says

- Microsoft Rewards points come from Bing searches (5 pts a search, daily cap by level: 25 / 50 / 100), the daily set, the open activities and Explore on Bing. The dashboard shows the daily numbers; the extension icon is the only part of Edge that is always visible.
- Chrome and Edge show a small badge on the action icon: up to 4 characters and one background color. That is the right place for a number that changes once a day.
- The action icon also has a right-click menu (`contextMenus`, `contexts: ['action']`). A user can start, stop, run the daily tasks or pause from there without opening the popup.
- Chrome MV3 service workers stop when idle, so the badge is set from the message the popup or the script sends, and refreshed by an alarm.

## Why these two

- The popup, the panel and the status line already show today's points, the daily set and the streak, but only after a click. The icon is one look away and stays after the popup closes.
- The extension had two icon badge uses: `!` for a suspended account and `1` for an update. Today's points fit without touching those.

## Today's points on the icon

- `paintBadge()` order: suspended `!` (`#ef7b6b`), update ready `1` (`#e9b04a`), today's points (`#e9b04a`, `#6f7787` while auto is paused), empty.
- `setBadgeStatus(st)` stores today, the daily set and the streak and sets the icon tooltip: `Rewards Automator — today 120 pts · daily set 1/3 · streak 111 days`.
- `refreshBadge()` asks every bing tab for `ra-status`; it runs on a 5 minute alarm, when a bing tab finishes loading and on install/startup.

## The icon menu

- `contextMenus` on the action: `Start`, `Stop`, `Daily tasks`, `Pause 1 hour`, `Pause until tomorrow`.
- Each item sends `ra-cmd` to the bing tabs (`sendCommand`), the same message the popup buttons send.

## Tests and gates

- `tests/round3160.test.js`: version and what's new, the badge logic, the shim, the popup push, the manifest permission, the icon menu, the docs, the gates, the render tool, the package and the note length.
- `tools/agent-gate.mjs` adds `iconBadge` (67 checks).
- `tools/popup-gate.mjs` adds `popupBadge` (40 checks).
- `tools/render.mjs` moves the version pins.

## Keyboard shortcuts

- The manifest adds `commands`: `Alt+Shift+S` Start, `Alt+Shift+X` Stop, `Alt+Shift+D` Daily tasks, `Alt+Shift+P` Pause 1 hour, `Alt+Shift+T` Pause until tomorrow.
- `chrome.commands.onCommand` looks the id up in `MENU_ITEMS` and sends the same `ra-cmd` as the icon menu.

## The popup today plan

- The hook payload adds `plan`: `{ left, text, ready }` from `todayPlan(stats, null)`.
- The popup adds `#plan` under the rail: the text of the today plan, hidden when empty.

## The stamps line

- `stampLine(stamps)` returns `{ on, done, max, points, line }`: `stamps 7/12 · 1,000 pts bonus` (7-day streaks give a stamp, 12 stamps give the bonus).
- The `.tier-stamps` line sits under the perks line in the level card; the hook payload adds `stamps` and the popup level tooltip adds the perks and stamps lines.
