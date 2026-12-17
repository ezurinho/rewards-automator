'use strict';

// Headless checks for the Rewards Automator userscript (no browser, no network):
// 1) the file parses and carries the 2.3.0 metadata;
// 2) the panel is a Shadow DOM card in the ink and brass palette (dark, no
//    gradient or glow), with the update button and a short changelog slot;
// 3) one dedicated work tab: Start opens ONE Bing tab with ?ra=work, the
//    dashboard tab never navigates, and the loop runs only in that tab;
// 4) the RGB-free card respects reduced motion.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8');

test('the userscript parses and its metadata is 2.8.0', () => {
  assert.doesNotThrow(() => new Function(source));
  assert.match(source, /@version\s+2\.8\.0/);
  assert.match(source, /const VERSION = '2\.8\.0';/);
  assert.match(source, /@grant\s+GM_openInTab/);
  assert.match(source, /@match\s+https:\/\/www\.bing\.com\/\*/);
  assert.match(source, /@match\s+https:\/\/rewards\.bing\.com\/\*/);
});

test('the panel is a dark ink and brass card, not a violet gradient', () => {
  assert.match(source, /--bg:#16150f/);
  assert.match(source, /--brass:#d8a33c/);
  assert.doesNotMatch(source, /#5768f5|#7460f7|#8b5cf6/, 'the old violet gradient is gone');
  assert.doesNotMatch(source, /filter:drop-shadow\(0 4px 10px/);
  assert.match(source, /prefers-reduced-motion:reduce/);
  assert.match(source, /transition:opacity \.18s ease,transform \.18s ease/);
});

test('the card shows one meter, two phase chips and a 390px media query', () => {
  assert.match(source, /class: 'meter'/);
  assert.match(source, /class: 'phase'/);
  assert.match(source, /@media \(max-width:460px\)/);
  assert.match(source, /class: 'rail', role: 'progressbar'/);
});

test('the update button checks the GitHub release and shows one short line', () => {
  assert.match(source, /releases\/latest/);
  assert.match(source, /function shortNotes/);
  assert.match(source, /shortNotes\(data\.body\)/);
  assert.match(source, /text\.length > 150 \? text\.slice\(0, 147\)/);
  assert.match(source, /class: 'upd'/);
  assert.match(source, /class: 'changelog'/);
});

test('Start opens ONE dedicated Bing tab that is reused, never the dashboard', () => {
  assert.match(source, /const url = 'https:\/\/www\.bing\.com\/\?ra=work';/);
  assert.match(source, /window\.open\(url, WORK_NAME,/);
  assert.match(source, /GM_openInTab\(url, \{ active: false, insert: true, setParent: true \}\)/);
  assert.match(source, /function isWorkTab\(\)/);
  assert.match(source, /function adoptWorkTab\(\)/);
  // The loop only navigates the work tab; the dashboard tab leaves the page alone.
  assert.match(source, /if \(state\.workTab\) location\.assign\(buildSearchUrl\(query\)\);/);
  assert.doesNotMatch(source, /^\s*location\.assign\(buildSearchUrl\(query\)\);$/m);
  // Start in the dashboard tab returns after opening the work tab.
  assert.match(source, /if \(!state\.workTab\) \{\s*const opened = openWorkTab\(\);/);
  // The engine only advances while this tab is the work tab.
  assert.match(source, /if \(state\.running && !state\.paused && state\.workTab\) \{/);
  assert.match(source, /if \(state\.nextAt && now >= state\.nextAt && \(!state\.pending \|\| now >= \(state\.pending\.deadlineAt \|\| 0\)\)\)/);
  // Stopping and finishing drop the work tab flag.
  assert.match(source, /function stopRun\(\) \{\s*state\.running = false;\s*state\.workTab = false;/);
  assert.match(source, /function finishRun\(\) \{\s*state\.running = false;\s*state\.workTab = false;/);
});

test('the update button is visible, shows a short changelog and downloads the release', () => {
  assert.match(source, /class: 'upd'/);
  assert.match(source, /upd-dot/);
  assert.match(source, /role: 'status'/);
  assert.match(source, /changelog-link/);
  assert.match(source, /rewards-automator[.]user[.]js/);
  assert.match(source, /function shortNoteOf[(]/);
  assert.match(source, /setAttribute[(]'data-state', s[)]/);
});

test('the work tab handle is reused and closed on stop and finish', () => {
  assert.match(source, /let workTabHandle = null;/);
  assert.match(source, /function closeWorkTab[(]/);
  assert.match(source, /workTabHandle = GM_openInTab[(]url/);
  const n = source.split('closeWorkTab();').length - 1;
  assert.equal(n, 2, 'closeWorkTab is called on stop and on finish');
  assert.match(source, /workTabHandle && typeof workTabHandle[.]close/);
});

test('the dashboard tab hears the work tab through the ping key and channel', () => {
  assert.match(source, /ROOT_KEY \+ '_ping'/);
  assert.match(source, /new BroadcastChannel\('rewards-automator'\)/);
  assert.match(source, /function tickPing\(\)/);
  assert.match(source, /state\.workTabPing/);
});


// ---- 2.5.0: the run must never hang on "Searching 0/5 done" ------------------
test('2.5.0: every step has a deadline and a watchdog that retries it', () => {
  assert.match(source, /const STEP_TIMEOUT_MS = 45000;/);
  assert.match(source, /deadlineAt: now \+ STEP_TIMEOUT_MS/);
  assert.match(source, /function watchdog\(\)/);
  assert.match(source, /setInterval\(watchdog, 1000\)/);
  assert.match(source, /state\.lastRecovered = 'step retry #'/);
  // the watchdog clears an overdue pending step and schedules the retry
  assert.match(source, /if \(p && !p\.credited\) \{[\s\S]{0,700}state\.pending = null;[\s\S]{0,600}state\.nextAt = now \+ backoff;/);
  // a step that fails gets a growing backoff, capped, so it never spins
  assert.match(source, /Math\.min\(20000, 1000 \* Math\.pow\(2, Math\.min\(5, state\.failStreak - 1\)\)\)/);
});

test('2.5.0: the query is picked synchronously so a stalled suggestion call cannot block the run', () => {
  assert.match(source, /function pickQueryNow\(\)/);
  assert.match(source, /let query = null;\s*try \{ query = pickQueryNow\(\); \} catch \(e\) \{ query = null; \}/);
  assert.match(source, /state\.pending = \{ query: query, phase: phase, at: now, deadlineAt: now \+ STEP_TIMEOUT_MS/);
});

test('2.5.0: the work tab is a named window and survives its own navigations', () => {
  assert.match(source, /const WORK_NAME = 'rewards_automator_work';/);
  assert.match(source, /function isWorkTab\(\) \{[\s\S]{0,200}window\.name === WORK_NAME/);
  // adoptWorkTab reads the shared state first and keeps a pending search
  assert.match(source, /function adoptWorkTab\(\) \{[\s\S]{0,700}pull\(\);/);
  assert.match(source, /If this page is the results page of the pending search, keep the/);
});

test('2.5.0: the dashboard re-opens the one work tab when its ping goes quiet', () => {
  assert.match(source, /Date\.now\(\) - ping < 46000/);
  assert.match(source, /const opened = openWorkTab\(\);/);
  assert.match(source, /state\.autoDaily/);
  assert.match(source, /function dailyDoneToday\(\)/);
  assert.match(source, /DAILY_DONE_KEY/);
});

test('2.5.0: live Rewards stats are read from the page with fallbacks and from the API', () => {
  assert.match(source, /function readRewardsFromPage\(\)/);
  assert.match(source, /function readPointsByLabel\(labelRe\)/);
  assert.match(source, /function readSearchCounter\(\)/);
  assert.match(source, /function fetchStatsApi\(\)/);
  assert.match(source, /rewards\.bing\.com\/api\/getuserinfo/);
  assert.match(source, /function statsLine\(st\)/);
  assert.match(source, /class: 'statsline'/);
  // the Spanish labels are in the fallback list (the user's dashboard)
  assert.match(source, /puntos disponibles/);
  assert.match(source, /puntos de hoy/);
  // the page is read before the API
  assert.match(source, /mergeStats\(readRewardsFromPage\(\), 'page'\)/);
});

test('2.5.0: the panel defaults to 5 searches, 8-16 s, auto every day', () => {
  assert.match(source, /desktopCount: 5,/);
  assert.match(source, /mobileCount: 0,/);
  assert.match(source, /minMs: 8000,/);
  assert.match(source, /maxMs: 16000,/);
  assert.match(source, /autoDaily: true,/);
  assert.match(source, /class: 'autoday'/);
});


// ---- 2.6.0: seven day strip and streak with the run history -----------------
test('2.6.0: the run history is stored per day and trimmed to the last two weeks', () => {
  assert.match(source, /const RUNS_KEY = 'ra_runs_v1';/);
  assert.match(source, /function readRuns\(\)/);
  assert.match(source, /function writeRuns\(runs\)/);
  assert.match(source, /keys\.slice\(-14\)\.forEach/);
  assert.match(source, /function recordRun\(done, planned\)/);
  assert.match(source, /if \(!done \|\| done < 1\) return;/);
  assert.match(source, /runs\[key\] = \{ done: Math\.max\(prev\.done \|\| 0, done\)/);
  // both finish and a manual stop record the run before saving
  assert.match(source, /markDailyDone\(\);\s*recordRun\(totalDone\(\), totalPlanned\(\)\);\s*save\(\);/);
  assert.match(source, /activityToken \+= 1;\s*recordRun\(totalDone\(\), totalPlanned\(\)\);\s*save\(\);/);
});

test('2.6.0: weekStrip builds seven local days oldest first and streakOf counts the run', () => {
  assert.match(source, /function weekStrip\(runs, today\)/);
  assert.match(source, /for \(let back = 6; back >= 0; back--\)/);
  assert.match(source, /today: back === 0 \}/);
  assert.match(source, /\['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'\]\[d\.getDay\(\)\]/);
  assert.match(source, /function streakOf\(strip\)/);
  assert.match(source, /if \(strip\[k\]\.done > 0\) streak\+\+;/);
  // pure logic: a 3 day run today, yesterday and the day before reads 3
  const weekStrip = (src) => { const m = src.match(/function weekStrip[\s\S]*?\n    \}/); return m[0]; };
  const streakOf = (src) => { const m = src.match(/function streakOf[\s\S]*?\n    \}/); return m[0]; };
  const fn = new Function('todayKey', weekStrip(source) + '\n' + streakOf(source) + '\nreturn { weekStrip: weekStrip, streakOf: streakOf };')('2026-12-17');
  const runs = { '2026-12-17': { done: 5, planned: 5 }, '2026-12-16': { done: 4, planned: 5 }, '2026-12-15': { done: 5, planned: 5 }, '2026-12-13': { done: 2, planned: 5 } };
  const strip = fn.weekStrip(runs, '2026-12-17');
  assert.equal(strip.length, 7);
  assert.deepEqual(strip.map((d) => d.key), ['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']);
  assert.deepEqual(strip.map((d) => d.done), [0, 0, 2, 0, 5, 4, 5]);
  assert.equal(strip[6].today, true);
  assert.equal(strip[0].today, false);
  assert.equal(strip[6].label, 'Thu');
  assert.equal(fn.streakOf(strip), 3);
  assert.equal(fn.streakOf(fn.weekStrip({}, '2026-12-17')), 0);
  // today has no run yet: yesterday's streak still shows
  assert.equal(fn.streakOf(fn.weekStrip({ '2026-12-16': { done: 3, planned: 3 }, '2026-12-15': { done: 1, planned: 1 } }, '2026-12-17')), 2);
});

test('2.6.0: the panel shows the seven day strip with a streak note and 160 ms chips', () => {
  assert.match(source, /function paintWeek\(\)/);
  assert.match(source, /class: 'weekstrip'/);
  assert.match(source, /class: 'weeknote'/);
  assert.match(source, /'aria-label': 'Last 7 days'/);
  assert.match(source, /node\.setAttribute\('data-streak', String\(streak\)\)/);
  assert.match(source, /node\.setAttribute\('data-active', String\(done\)\)/);
  assert.match(source, /el\('span', \{ class: 'wk'/);
  assert.match(source, /\.weekstrip \.wk\.full\{background:var\(--brass\)/);
  assert.match(source, /\.weekstrip \.wk\.today\{border-style:dashed\}/);
  assert.match(source, /\.weekstrip \.wk\{transition:border-color \.16s ease,background \.16s ease,color \.16s ease\}/);
  assert.match(source, /paintStats\(\);\s*paintWeek\(\);/);
  assert.match(source, /@media \(max-width:460px\)\{\.weekstrip\{gap:4px;padding:5px 6px\}\}/);
});


// ---- 2.7.0: best day of the last seven --------------------------------------
test('2.7.0: weekBest picks the busiest day, ties go to the most recent, empty is null', () => {
  assert.match(source, /function weekBest\(strip\)/);
  const weekStrip = (src) => { const m = src.match(/function weekStrip\(runs, today\)[\s\S]*?\n    \}/); return m[0]; };
  const weekBest = (src) => { const m = src.match(/function weekBest\(strip\) \{[\s\S]*?\n    \}/); return m[0]; };
  const fn = new Function('todayKey', weekStrip(source) + '\n' + weekBest(source) + '\nreturn { weekStrip: weekStrip, weekBest: weekBest };')('2026-12-17');
  const runs = { '2026-12-17': { done: 5, planned: 5 }, '2026-12-16': { done: 4, planned: 5 }, '2026-12-15': { done: 5, planned: 5 }, '2026-12-13': { done: 2, planned: 5 } };
  const best = fn.weekBest(fn.weekStrip(runs, '2026-12-17'));
  assert.equal(best.key, '2026-12-17');
  assert.equal(best.label, 'Thu');
  assert.equal(best.done, 5);
  assert.equal(fn.weekBest(fn.weekStrip({}, '2026-12-17')), null);
  const one = fn.weekBest(fn.weekStrip({ '2026-12-13': { done: 2, planned: 5 } }, '2026-12-17'));
  assert.equal(one.key, '2026-12-13');
  assert.equal(one.done, 2);
});

test('2.7.0: the week note shows a best-day chip with a 180 ms rise and no motion under reduce', () => {
  assert.match(source, /class: 'wkbest', text: 'best ' \+ best\.label \+ ' ' \+ best\.done/);
  assert.match(source, /class: 'wkbest none', text: 'no best day yet'/);
  assert.match(source, /\.wkbest\{[^}]*border:1px solid var\(--brass\)/);
  assert.match(source, /@keyframes ra-best-in\{from\{opacity:0;transform:translateY\(3px\) scale\(\.96\)\}/);
  assert.match(source, /\.wkbest\{animation:none\}/);
  assert.match(source, /paintWeek\(\);\s*\n/);
});

// ---- 2.8.0: best streak of the last seven ----------------------------------
test('2.8.0: weekBestStreak counts the longest run of active days, empty is 0', () => {
  assert.match(source, /function weekBestStreak\(strip\)/);
  const weekStrip = (src) => { const m = src.match(/function weekStrip\(runs, today\)[\s\S]*?\n    \}/); return m[0]; };
  const weekBestStreak = (src) => { const m = src.match(/function weekBestStreak\(strip\) \{[\s\S]*?\n    \}/); return m[0]; };
  const fn = new Function('todayKey', weekStrip(source) + '\n' + weekBestStreak(source) + '\nreturn { weekStrip: weekStrip, weekBestStreak: weekBestStreak };')('2026-12-17');
  const runs = { '2026-12-17': { done: 5, planned: 5 }, '2026-12-16': { done: 4, planned: 5 }, '2026-12-15': { done: 5, planned: 5 }, '2026-12-13': { done: 2, planned: 5 } };
  assert.equal(fn.weekBestStreak(fn.weekStrip(runs, '2026-12-17')), 3);
  assert.equal(fn.weekBestStreak(fn.weekStrip({}, '2026-12-17')), 0);
  assert.equal(fn.weekBestStreak(fn.weekStrip({ '2026-12-17': { done: 1, planned: 1 } }, '2026-12-17')), 1);
  // the best run is not the current one: three days mid-week, a gap, then one day
  assert.equal(fn.weekBestStreak(fn.weekStrip({ '2026-12-11': { done: 2, planned: 2 }, '2026-12-12': { done: 1, planned: 1 }, '2026-12-13': { done: 1, planned: 1 }, '2026-12-15': { done: 1, planned: 1 } }, '2026-12-17')), 3);
});

test('2.8.0: the week note shows a best-streak pill with a 160 ms rise and no motion under reduce', () => {
  assert.match(source, /const bestRun = weekBestStreak\(strip\);/);
  assert.match(source, /if \(bestRun > 0\) \{/);
  assert.match(source, /class: 'wkstreak', text: 'best streak ' \+ bestRun \+ \(bestRun === 1 \? ' day' : ' days'\)/);
  assert.match(source, /\.wkstreak\{[^}]*animation:ra-streak-in \.16s ease both\}/);
  assert.match(source, /@keyframes ra-streak-in\{from\{opacity:0;transform:translateY\(2px\)\}to\{opacity:1;transform:none\}\}/);
  assert.match(source, /\.wkstreak\{animation:none\}/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{[^}]*\}\.wkbest\{animation:none\}\.wkstreak\{animation:none\}\}/);
});
