# Round 3.13.0 — word packs, your level, run done note

Date: 2026-12-26. Account still suspended: everything is offline (tests, real Edge 159 headless gates, Chrome and Firefox renders, browser check).

## What the round adds

Three small features that make the panel nicer to use and more honest:

1. **Word packs.** One click fills My search words with a pack of 8 words.
2. **Your level.** A card shows the 2026 status level, the daily search cap and the monthly coupon.
3. **Run done note.** The finish note says how many searches ran and the points earned today.

## Research

- Microsoft Rewards status levels (official support page, 2026): **Member** 15 points a day from searches, **Silver** 30, **Gold** 60. The monthly coupon is 0 points for Member, 100 for Silver and 200 for Gold, off one reward each month.
- The script already read the level from the page (`parseLevelInfo`, `tierOf`) but the cap table was old (25 / 50 / 100). `TIER_CAPS` is now `{ 1: 15, 2: 30, 3: 60 }`, the same as the support page.
- The panel had no place that told the user what the level means. The level card fills that gap in Advanced; Simple stays clean.
- The finish note only said `Run finished: 5/5 searches.`. Adding today's points makes it useful at a glance.

## Word packs

- `WORD_PACKS` has 6 packs of 8 words: `food` (`Food`), `travel` (`Travel`), `tech` (`Tech`), `sports` (`Sports`), `movies` (`Movies`), `nature` (`Nature`). Each pack is `[id, label, words]`.
- `wordPackWords(i)` returns the words of pack `i` or `''`. `wordPackAt(text)` normalizes the text (lowercase, split on commas, semicolons or new lines, spaces collapsed) and returns the pack index or -1.
- The Advanced select `.wordpack` sits under the `My search words` field. It shows `custom` plus the 6 labels. Picking a pack writes `state.customQueries`, saves, renders and flashes `Word pack added`. When the words match a pack, the select shows that pack.
- The label `.customq-count` shows `no words`, `1 word` or `N words`. It updates as you type (the input listener writes the count and the select at once).

## Your level

- `tierInfo(tier, level)` is pure: `{ on, name, level, cap, coupon, line }`. It reads the tier name or the level number. `line` reads `60 pts/day from searches · coupon 200 pts off one reward this month` for Gold, `30 pts/day from searches · coupon 100 pts off one reward this month` for Silver and `15 pts/day from searches` for Member. `on` is false when the level is unknown.
- The `.tiercard` card (`Your level`, `.tier-name`, `.tier-line`, `data-level`) sits above the points value box. It hides in Simple (`.card[data-ui="simple"] .tiercard{display:none}`) and when `tierInfo` is off.
- The popup header `#tier` shows the level name with the line in the title. The hook payload adds `tier`.

## Run done note

- `runDoneText(done, planned, today)` returns `Run finished: 5/5 searches · +120 pts today.`; with no points today it returns `Run finished: 5/5 searches.`. The finish notification uses it.

## Tests and gates

- `tests/round3130.test.js` covers the version and what's new, `WORD_PACKS`, `wordPackWords`, `wordPackAt`, `tierInfo`, `runDoneText`, the panel nodes, the hook payload, the extension version, the popup level, the docs, the gates, the render tool and the package.
- `tools/agent-gate.mjs` adds `wordPacks`, `tierInfo` and `runDoneText` (59 checks). `tools/popup-gate.mjs` adds `popupTier` (37 checks). `tools/render.mjs` adds the `wordPacksLevel` case with two screenshots.
