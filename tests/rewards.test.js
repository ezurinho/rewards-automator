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

test('the userscript parses and its metadata is 2.9.0', () => {
  assert.doesNotThrow(() => new Function(source));
  assert.match(source, /@version\s+2\.9\.0/);
  assert.match(source, /const VERSION = '2\.9\.0';/);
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

// ---- 2.9.0: update only when newer, background work tab, real loop, daily set, simple/advanced

test('2.9.0: the update button and changelog are hidden unless a real newer release exists', () => {
  assert.match(source, /function updateShown\(\) \{ return updateState\.state === 'newer' && !!updateState\.url; \}/);
  assert.match(source, /const show = updateShown\(\);/);
  assert.match(source, /refs\.upd\.hidden = !show;/);
  assert.match(source, /refs\.upd\.style\.display = show \? '' : 'none';/);
  assert.match(source, /refs\.changelog\.hidden = !show;/);
  assert.doesNotMatch(source, /retry update/, 'no retry-update label is ever shown');
  assert.match(source, /\.upd\[hidden\]\{display:none\}/);
  // the button starts hidden in the markup too
  assert.match(source, /class: 'upd', type: 'button', 'data-state': 'idle', hidden: true/);
  // clicking only opens the release; there is no retry path on the visible button
  assert.match(source, /if \(updateState\.state === 'newer' && updateState\.url\) \{\s*window\.open\(updateState\.url/);
});

test('2.9.0: the one work tab opens in the background and keeps its role through navigations', () => {
  // GM_openInTab with active:false is the primary path; window.open is only the fallback
  const g = source.indexOf('workTabHandle = GM_openInTab(url');
  const w = source.indexOf('handle = window.open(url, WORK_NAME');
  assert.ok(g > 0 && w > g, 'GM_openInTab comes before the window.open fallback');
  assert.match(source, /workTabHandle = GM_openInTab\(url, \{ active: false, insert: true, setParent: true \}\)/);
  // every work-tab URL keeps ra=work and the tab remembers itself in sessionStorage
  assert.match(source, /return 'https:\/\/www\.bing\.com\/search\?q=' \+ encodeURIComponent\(query\) \+ '&form=QBLH&ra=work';/);
  assert.match(source, /const DAILY_URL = 'https:\/\/rewards\.bing\.com\/\?ra=work';/);
  assert.match(source, /sessionStorage\.getItem\('ra_work'\) === '1'/);
  assert.match(source, /sessionStorage\.setItem\('ra_work', '1'\)/);
  assert.match(source, /u\.searchParams\.set\('ra', 'work'\)/);
});

test('2.9.0: the search loop advances: the work tab pings and the dashboard pulls the shared state', () => {
  assert.match(source, /function tickPing\(\) \{\s*if \(!state\.running\) return;/);
  assert.match(source, /now - state\.workTabPing > 10000/);
  assert.match(source, /if \(state\.running\) tickPing\(\);/);
  assert.match(source, /if \(state\.running && !state\.workTab\) pull\(\);/);
  // the dashboard pulls before it re-opens a quiet work tab, so its stale copy never clobbers progress
  assert.match(source, /pull\(\);\s*const opened = openWorkTab\(\);/);
  // a search page of the work tab keeps the pending step and credits it once results show
  assert.match(source, /if \(ready\) \{\s*if \(hasResults\(\)\) \{\s*creditPending\(p, 'results'\);/);
});

test('2.9.0: dailySetTitleOf reads the card title and points, and rejects plain text', () => {
  assert.match(source, /function dailySetTitleOf\(text\)/);
  const fnSrc = (src) => { const m = src.match(/function dailySetTitleOf\(text\) \{[\s\S]*?\n    \}/); return m[0]; };
  const fn = new Function(fnSrc(source) + '\nreturn dailySetTitleOf;')();
  assert.deepEqual(fn('Upcoming sporting events +10'), { id: 'upcoming-sporting-events', title: 'Upcoming sporting events', points: 10 });
  assert.deepEqual(fn('Warpspeed quiz +30 pts'), { id: 'warpspeed-quiz', title: 'Warpspeed quiz', points: 30 });
  assert.deepEqual(fn('Daily poll +10 points'), { id: 'daily-poll', title: 'Daily poll', points: 10 });
  assert.deepEqual(fn('Daily poll'), { id: 'daily-poll', title: 'Daily poll', points: null });
  assert.equal(fn('Click here to learn more'), null);
  assert.equal(fn('Settings'), null);
  assert.equal(fn(''), null);
  assert.equal(fn('x'.repeat(200)), null);
});

test('2.9.0: the Daily set clicks each card in the same reused tab and never stalls on a card that credits nothing', () => {
  assert.match(source, /function dailySetCollect\(doc\)/);
  assert.match(source, /function inDailySetBox\(node\)/);
  assert.match(source, /function tickDailySet\(now\)/);
  assert.match(source, /function dailySetToday\(\)/);
  // known cards are found anywhere; generic +N pts cards only inside a daily set box
  assert.match(source, /const known = \/\(daily poll\|warpspeed quiz\|upcoming sporting events/);
  assert.match(source, /if \(!known && !inDailySetBox\(node\)\) continue;/);
  // the tick runs the daily set first while the work tab is running
  assert.match(source, /if \(state\.workTab && tickDailySet\(now\)\) \{ render\(\); return; \}/);
  // human delay before the click and a dwell after it, then back to the dashboard URL
  assert.match(source, /ds\.nextClickAt = now \+ randInt\(900, 2200\);/);
  assert.match(source, /dwellMs: randInt\(2400, 4400\)/);
  assert.match(source, /if \(id && ds\.done\.indexOf\(id\) < 0\) ds\.done\.push\(id\);/);
  assert.match(source, /if \(!onRewardsHost\(\)\) \{ try \{ location\.assign\(DAILY_URL\); \} catch \(e\) \{ \/\* next tick retries \*\/ \} \}/);
  // a card clicked once is never clicked again today, and the set finishes even with zero credit
  assert.match(source, /const left = cards\.filter\(function \(c\) \{ return ds\.done\.indexOf\(c\.id\) < 0; \}\);/);
  assert.match(source, /if \(!left\.length\) \{\s*ds\.finished = true;/);
  // the search watchdog stays out of the way while the cards run
  assert.match(source, /if \(state\.dailySet && state\.dailySet\.date === todayKey\(\) && !state\.dailySet\.finished\) return;/);
  // daily set state is remembered per day
  assert.match(source, /dailySet: \{ date: '', done: \[\], finished: false, current: null, nextClickAt: 0 \}/);
  assert.match(source, /function paintDaily\(\)/);
  assert.match(source, /class: 'dailyline'/);
});

test('2.9.0: Simple/Advanced toggle is visible, Simple by default and remembered', () => {
  assert.match(source, /const UI_MODE_KEY = 'ra_ui_mode_v1';/);
  assert.match(source, /uiMode = String\(GM_getValue\(UI_MODE_KEY, 'simple'\)\) === 'advanced' \? 'advanced' : 'simple';/);
  assert.match(source, /class: 'uimode', type: 'button', 'aria-pressed': 'false'/);
  assert.match(source, /uiBtn\.addEventListener\('click', function \(\) \{\s*uiMode = uiMode === 'simple' \? 'advanced' : 'simple';/);
  assert.match(source, /GM_setValue\(UI_MODE_KEY, uiMode\)/);
  assert.match(source, /refs\.card\.setAttribute\('data-ui', uiMode\);/);
  assert.match(source, /'data-ui': uiMode/);
  // Simple hides the extras, Advanced shows them with a 160 ms reveal
  assert.match(source, /\.card\[data-ui="simple"\] \.statsline[^}]*\.card\[data-ui="simple"\] \.grid[^}]*\{display:none\}/);
  assert.match(source, /@keyframes ra-reveal\{from\{opacity:0;transform:translateY\(-3px\)\}to\{opacity:1;transform:none\}\}/);
  assert.match(source, /animation:ra-reveal \.16s ease both/);
  assert.match(source, /\.card\[data-ui="advanced"\] \.grid[^}]*\{animation:none\}\.uimode\{transition:none\}/);
});
