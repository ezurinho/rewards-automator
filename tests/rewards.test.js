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

test('the userscript parses and its metadata is 2.32.0', () => {
  assert.doesNotThrow(() => new Function(source));
  assert.match(source, /@version\s+3.15.0/);
  assert.match(source, /const VERSION = '3.15.0';/);
  assert.match(source, /@connect\s+objects\.githubusercontent\.com/);
  assert.match(source, /@connect\s+release-assets\.githubusercontent\.com/);
  assert.match(source, /@match\s+https:\/\/rewards\.microsoft\.com\/\*/);
  assert.match(source, /@grant\s+GM_openInTab/);
  assert.match(source, /@match\s+https:\/\/www\.bing\.com\/\*/);
  assert.match(source, /@match\s+https:\/\/rewards\.bing\.com\/\*/);
  // 2.15.0: GM_xmlhttpRequest to the update API needs the @connect grant, or
  // Tampermonkey blocks the check and the panel never sees a newer release.
  assert.match(source, /@connect\s+api\.github\.com/);
  assert.match(source, /@connect\s+github\.com/);
});

test('the panel is a dark ink and brass card, not a violet gradient', () => {
  assert.match(source, /--bg:#0f1218/);
  assert.match(source, /--brass:#e9b04a/);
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
  assert.doesNotMatch(source, /window\.open\(url, WORK_NAME/);
  assert.match(source, /GM_openInTab\(url, \{ active: false, insert: true, setParent: true, loadInBackground: true \}\)/);
  assert.match(source, /function isWorkTab\(\)/);
  assert.match(source, /function adoptWorkTab\(\)/);
  // The loop only navigates the work tab; the dashboard tab leaves the page alone.
  assert.match(source, /if \(state\.workTab\) location\.assign\(buildSearchUrl\(query\)\);/);
  assert.doesNotMatch(source, /^\s*location\.assign\(buildSearchUrl\(query\)\);$/m);
  // 2.58.0: Start uses the invisible HTTP runner first, then the hidden frame on Bing pages, else opens the work tab.
  assert.match(source, /if \(!state\.workTab\) \{\s*const wantRunner = \(typeof agentVia === 'function' \? agentVia\('search'\) : ''\);\s*if \(wantRunner === 'frame' && canFrameSearch\(\)\) \{/);
  assert.match(source, /if \(canHttpSearch\(\)\) \{\s*startHttpRun\(\);/);
  assert.match(source, /if \(canFrameSearch\(\)\) \{\s*startFrameRun\(\);/);
  assert.match(source, /const opened = openWorkTab\(\);/);
  // The engine only advances while this tab is the work tab.
  assert.match(source, /if \(state\.running && !state\.paused && state\.workTab\) \{/);
  assert.match(source, /if \(state\.nextAt && now >= state\.nextAt && \(!state\.pending \|\| now >= \(state\.pending\.deadlineAt \|\| 0\)\)\)/);
  // Stopping and finishing drop the work tab flag.
  assert.match(source, /function stopRun\(\) \{\s*(?:const workerHere = !!state\.workTab;\s*)?state\.running = false;\s*state\.workTab = false;/);
  assert.match(source, /function finishRun\(\) \{\s*(?:const workerHere = !!state\.workTab;\s*)?state\.running = false;\s*state\.workTab = false;/);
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
  assert.ok(n >= 2, 'closeWorkTab is called on stop and on finish');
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
  assert.match(source, /function adoptWorkTab\(\) \{[\s\S]{0,1100}pull\(\);/);
  assert.match(source, /try \{ window\.name = WORK_NAME; \} catch \(e\) \{ \/\* blocked \*\/ \}/);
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
  assert.match(source, /function fetchStatsApi\(/);
  assert.match(source, /rewards\.bing\.com\/api\/getuserinfo/);
  assert.match(source, /function statsLine\(st\)/);
  assert.match(source, /class: 'statsline'/);
  // the Spanish labels are in the fallback list (the user's dashboard)
  assert.match(source, /puntos disponibles/);
  assert.match(source, /puntos de hoy/);
  // the page is read before the API
  assert.match(source, /const pageData = readRewardsFromPage\(\);/);
  assert.match(source, /mergeStats\(pageData, 'page'\);/);
});

test('2.5.0: the panel defaults to 5 searches, 8-16 s, auto every day', () => {
  assert.match(source, /desktopCount: 5,/);
  assert.match(source, /mobileCount: 0,/);
  assert.match(source, /minMs: 45000,/);
  assert.match(source, /maxMs: 150000,/);
  assert.match(source, /autoDaily: true,/);
  assert.match(source, /class: 'autoday'/);
});


// ---- 2.6.0: seven day strip and streak with the run history -----------------
test('2.6.0: the run history is stored per day and trimmed to the last two weeks', () => {
  assert.match(source, /const RUNS_KEY = 'ra_runs_v1';/);
  assert.match(source, /function readRuns\(\)/);
  assert.match(source, /function writeRuns\(runs\)/);
  assert.match(source, /keys\.slice\(-14\)\.forEach/);
  assert.match(source, /function recordRun\(done, planned, extra\)/);
  assert.match(source, /if \(!done \|\| done < 1\) return;/);
  assert.match(source, /const out = \{ done: Math\.max\(prev\.done \|\| 0, done\), planned: Math\.max\(prev\.planned \|\| 0, planned \|\| done\) \};/);
  // both finish and a manual stop record the run before saving
  assert.match(source, /markDailyDone\(\);\s*recordRun\(totalDone\(\), totalPlanned\(\), runExtra\(\)\);\s*save\(\);/);
  assert.match(source, /activityToken \+= 1;[\s\S]{0,400}recordRun\(totalDone\(\), totalPlanned\(\), runExtra\(\)\);/);
  assert.match(source, /closeWorkTab\(\);\s*if \(workerHere\) shutdownWorker\(\); else save\(\);/);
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
  // clicking only starts the verified download; there is no popup window fallback
  assert.match(source, /if \(updateState\.state === 'newer' && updateState\.url\) \{\s*startUpdateDownload\(\);\s*\}/);
  assert.doesNotMatch(source, /window\.open\(/);
});

test('2.9.0: the one work tab opens in the background and keeps its role through navigations', () => {
  // 2.25.0: the hidden worker is a BACKGROUND tab opened with GM_openInTab
  // (active:false, loadInBackground): no popup window, no focus change.
  // 2.43.0: the off-screen window.open popup fallback is gone.
  assert.match(source, /workTabHandle = GM_openInTab\(url, \{ active: false, insert: true, setParent: true, loadInBackground: true \}\)/);
  assert.doesNotMatch(source, /window\.open\(url, WORK_NAME/);
  // every work-tab URL keeps ra=work and the tab remembers itself in sessionStorage
  assert.match(source, /return 'https:\/\/www\.bing\.com\/search\?q=' \+ encodeURIComponent\(query\) \+ '&form=QBLH&ra=work';/);
  assert.match(source, /const DAILY_URL = 'https:\/\/rewards\.bing\.com\/\?ra=work';/);
  assert.match(source, /sessionStorage\.getItem\('ra_work'\) === '1'/);
  assert.match(source, /sessionStorage\.setItem\('ra_work', '1'\)/);
  assert.match(source, /u\.searchParams\.set\('ra', 'work'\)/);
});

test('2.9.0: the search loop advances: the work tab pings and the dashboard pulls the shared state', () => {
  assert.match(source, /function tickPing\(\) \{\s*(?:\/\/[^\n]*\n\s*)*if \(\(!state\.running && !state\.dailyOnly\) \|\| state\.paused \|\| workerShut\) return;/);
  assert.match(source, /now - state\.workTabPing > 10000/);
  assert.match(source, /if \(state\.running \|\| \(state\.workTab && state\.dailyOnly\)\) tickPing\(\);/);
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
  assert.match(source, /if \(onActivity \|\| !onRewardsHost\(\)\) \{ try \{ location\.assign\(rewardsBase\(\) \+ '\/\?ra=work'\); \} catch \(e\) \{ \/\* next tick retries \*\/ \} \}/);
  // 2.31.0: a card counts as done only when the dashboard count goes up; the set
  // finishes only when the live count reaches the total, never on zero credit
  assert.match(source, /const left = cards\.filter\(function \(c\) \{ return ds\.done\.indexOf\(c\.id\) < 0; \}\);/);
  assert.match(source, /const left2 = left\.filter\(function \(c\) \{ return \(tries\[c\.id\] \|\| 0\) < 3; \}\);/);
  assert.doesNotMatch(source, /if \(!left\.length\) \{\s*ds\.finished = true;/);
  assert.match(source, /if \(cnt && cnt\.done >= cnt\.max\) \{\s*if \(id && ds\.done\.indexOf\(id\) < 0\) ds\.done\.push\(id\);\s*ds\.finished = true;/);
  // the search watchdog stays out of the way while the cards run
  assert.match(source, /if \(state\.dailySet && state\.dailySet\.date === dailyDayKey\(\) && !state\.dailySet\.finished\) return;/);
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

// ---- 2.10.0: account-based goal, live points, claim --------------------------

const fnOf = (names) => {
  const parts = names.map((name) => {
    const m = source.match(new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}'));
    assert.ok(m, 'function ' + name + ' is in the userscript');
    return m[0];
  });
  return { src: parts.join('\n'), last: names[names.length - 1] };
};

test('2.10.0: goalMath gives have, need, missing, percent (1 decimal) and days from the pace', () => {
  const f = fnOf(['goalMath']);
  const fn = new Function(f.src + '\nreturn ' + f.last + ';')();
  assert.deepEqual(fn(9346, 15000, 120), { have: 9346, need: 15000, missing: 5654, percent: 62.3, days: 48, pace: 120, reached: false });
  assert.deepEqual(fn(6500, 6500, 120), { have: 6500, need: 6500, missing: 0, percent: 100, days: 0, pace: 120, reached: true });
  assert.deepEqual(fn(7000, 6500, 120), { have: 7000, need: 6500, missing: 0, percent: 100, days: 0, pace: 120, reached: true });
  const noPace = fn(100, 500, null);
  assert.equal(noPace.missing, 400);
  assert.equal(noPace.days, null);
  assert.equal(noPace.percent, 20);
  assert.equal(fn(null, 500, 100), null);
  assert.equal(fn(100, 0, 100), null, 'a goal without points is not a goal');
  assert.equal(fn(100, 500, 0).days, null, 'zero pace does not divide');
});

test('2.10.0: goalLine shows points I have, need, missing, percent and days', () => {
  const f = fnOf(['fmtPts', 'goalMath', 'goalLine']);
  const fn = new Function(f.src + '\nreturn { goalMath: goalMath, goalLine: goalLine };')();
  const g = fn.goalMath(9346, 15000, 120);
  assert.equal(fn.goalLine(g, ''), '5,654 pts to go · 9,346 of 15,000 pts · 62.3% · ~48 days at 120/day');
  assert.equal(fn.goalLine(g, '$10 Xbox'), '$10 Xbox · 5,654 pts to go · 9,346 of 15,000 pts · 62.3% · ~48 days at 120/day');
  assert.equal(fn.goalLine({ have: 500, need: 1000, missing: 500, percent: 50, days: null, pace: null, reached: false }, ''), '500 pts to go · 500 of 1,000 pts · 50% · days need a daily pace');
  assert.equal(fn.goalLine(fn.goalMath(6500, 6500, 120), ''), 'goal reached · 6,500 pts');
  assert.match(fn.goalLine({ have: 100, need: 200, missing: 100, percent: 50, days: 1, reached: false }, ''), /~1 day$/);
  assert.match(fn.goalLine({ have: 100, need: 500, missing: 400, percent: 20, days: null, reached: false }, ''), /days need a daily pace$/);
});

test('2.10.0: paceOf uses today\'s real points first, else the average of positive day gains', () => {
  const f = fnOf(['paceOf']);
  const fn = new Function(f.src + '\nreturn ' + f.last + ';')();
  const hist = { '2026-12-14': { points: 1000 }, '2026-12-15': { points: 1120 }, '2026-12-16': { points: 1300 }, '2026-12-17': { points: 1280 } };
  assert.equal(fn(hist, 95, '2026-12-17'), 95, 'today points win when present');
  assert.equal(fn(hist, 0, '2026-12-17'), 150, 'today 0 is ignored: average of +120 and +180');
  assert.equal(fn(hist, null, '2026-12-17'), 150);
  assert.equal(fn({}, null, '2026-12-17'), null, 'no history means no pace');
  assert.equal(fn({ '2026-12-16': { points: 1300 }, '2026-12-17': { points: 1280 } }, null, '2026-12-17'), null, 'spending is not a pace');
});

test('2.10.0: periodTotals adds month and year earned from the recorded days only', () => {
  const f = fnOf(['periodTotals']);
  const fn = new Function(f.src + '\nreturn ' + f.last + ';')();
  const hist = {
    '2025-12-31': { points: 900, lifetime: 40000, today: 50 },
    '2026-11-30': { points: 2000, lifetime: 45000, today: 70 },
    '2026-12-16': { points: 2100, lifetime: 45120, today: 90 },
    '2026-12-17': { points: 2300, lifetime: 45320, today: 120 }
  };
  const t = fn(hist, '2026-12-17');
  assert.equal(t.month, 210);
  assert.equal(t.year, 70 + 90 + 120);
  assert.equal(t.since, '2025-12-31');
  // a day without its own figure falls back to the lifetime gain
  const withNext = Object.assign({}, hist, { '2026-12-18': { points: 2300, lifetime: 45500 } });
  const t2 = fn(withNext, '2026-12-18');
  assert.equal(t2.month, 210 + 180);
  assert.equal(t2.year, 280 + 180);
  assert.deepEqual(fn({}, '2026-12-17'), { month: null, year: null, since: '' });
});

test('2.10.0: catalogItemsFrom keeps titled priced items, drops disabled, dedupes and sorts by price', () => {
  const f = fnOf(['catalogItemsFrom']);
  const fn = new Function(f.src + '\nreturn ' + f.last + ';')();
  const data = { catalog: { catalogItems: [
    { offerId: 'gp1', title: '1 month Game Pass Ultimate', price: 15000 },
    { offerId: 'gc5', title: '$5 gift card', price: 6500 },
    { offerId: 'off', title: 'Disabled item', price: 100, disabled: true },
    { offerId: 'zero', title: 'Free', price: 0 },
    { name: 'No price' },
    { offerId: 'gc5', title: '$5 gift card duplicate', price: 6500 }
  ] } };
  const items = fn(data);
  assert.deepEqual(items.map((x) => x.title), ['$5 gift card', '1 month Game Pass Ultimate']);
  assert.equal(items[0].points, 6500);
  assert.equal(items[0].id, 'gc5');
  assert.deepEqual(fn(null), []);
  assert.deepEqual(fn({}), []);
});

test('2.10.0: live account sources feed the goal and the stats (nothing hardcoded)', () => {
  assert.match(source, /const GOAL_KEY = 'ra_goal_v1';/);
  assert.match(source, /const PTS_KEY = 'ra_pts_v1';/);
  assert.match(source, /const CLAIMS_KEY = 'ra_claims_v1';/);
  assert.match(source, /const CATALOG_KEY = 'ra_catalog_v1';/);
  assert.match(source, /if \(us\.lifetimePoints != null\) out\.lifetime = Number\(us\.lifetimePoints\);/);
  assert.match(source, /dash\.pointClaimBannerPromotion \|\| dash\.promotionalItem/);
  assert.match(source, /bAttrs\.claimable_points/);
  assert.match(source, /const items = catalogItemsFrom\(data\);/);
  assert.match(source, /recordPointsSnapshot\(stats\.points, stats\.lifetime, stats\.today\);/);
  assert.match(source, /function goalPointsLive\(goal\)/);
  assert.match(source, /const hit = catalog\.find\(function \(it\) \{ return it\.id === goal\.id; \}\);/);
  assert.match(source, /catalogItemsFromPage\(new DOMParser\(\)\.parseFromString\(html, 'text\/html'\)\)/);
  assert.match(source, /const totals = periodTotals\(readPtsHistory\(\), todayKey\(\)\);/);
});

test('2.10.0: claim clicks the page\'s own CTA once a minute, records points and balance', () => {
  assert.match(source, /const CLAIM_COOLDOWN_MS = 60000;/);
  assert.match(source, /const CLAIM_LABEL = \/\(ready to claim/);
  assert.match(source, /const CLAIM_CTA = \/\^\(claim\|reclamar/);
  assert.match(source, /function claimCardInfo\(doc\)/);
  assert.match(source, /bg-rewardsBgAlpha1/);
  assert.match(source, /if \(claimBusy \|\| !onRewardsHost\(\)\) return;/);
  assert.match(source, /if \(now - claimTriedAt < CLAIM_COOLDOWN_MS\) return;/);
  assert.match(source, /const ctas = claimTargetNodes\(document\);/);
  assert.match(source, /const rec = \{ at: now, points: pts, before: before, after: null, ok: false, clicks: 0, cards: cards\.length \};/);
  assert.match(source, /claimTimer = setTimeout\(step, 800\);/);
  assert.match(source, /claimNote = '';\s*render\(\);\s*\}, 900\);\s*\}, delay\);/);
  assert.match(source, /l2\[i\]\.after = after != null \? after : rec\.after;/);
  assert.match(source, /l2\[i\]\.ok = ok;/);
  assert.match(source, /maybeClaim\(\);\s*maybeDailySet\(\);/);
});

test('2.10.0: goal box and floating ball show the live goal, Simple keeps it and hides the claim log', () => {
  assert.match(source, /class: 'goal', 'aria-label': 'Rewards goal'/);
  assert.match(source, /class: 'goal-name-text'/);
  assert.match(source, /class: 'goal-rail', role: 'progressbar'/);
  assert.match(source, /class: 'goal-text'/);
  assert.match(source, /class: 'goal-claim'/);
  assert.match(source, /class: 'goal-form'/);
  assert.match(source, /class: 'goal-cname'/);
  assert.match(source, /class: 'goal-cpts'/);
  assert.match(source, /class: 'gball'/);
  assert.match(source, /refs\.goalFill\.style\.width = reached\.percent \+ '%';/);
  assert.match(source, /refs\.goalRail\.setAttribute\('aria-valuenow', String\(Math\.round\(reached\.percent\)\)\);/);
  assert.match(source, /const ballTxt = reached \? \(reached\.reached \? 'goal reached' : 'goal ' \+ reached\.percent \+ '%'\) : '';/);
  assert.match(source, /claimTxt = pts \+ ' at ' \+ formatTime\(last\.at\) \+ bal;/);
  assert.match(source, /refs\.goalClaim\.hidden = !claimTxt;/);
  assert.match(source, /\.card\[data-ui="simple"\] \.goal-claim/, '2.61.0: the claim status is Advanced only');
  assert.match(source, /\.goal\{margin:8px 14px 0/);
  assert.match(source, /\.goal\.reached \.goal-fill\{background:var\(--ok\)\}/);
  assert.match(source, /\.goal-fill\{height:100%;width:0%;border-radius:99px;background:var\(--brass\);transition:width \.4s/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.card,\.mode,\.cta,\.fill,\.goal-fill/);
  assert.match(source, /paintGoal\(\);\s*paintUpdate\(\);/);
});

test('2.10.0: saving a goal stores the picked reward or the custom goal, clearing removes it', () => {
  assert.match(source, /goalState = \{ kind: 'custom', id: '', title: title, points: pts \};/);
  assert.match(source, /goalState = \{ kind: 'reward', id: id, title: hit \? hit\.title : id, points: hit \? hit\.points : null \};/);
  assert.match(source, /writeGoal\(goalState\);\s*goalForm\.hidden = true;/);
  assert.match(source, /goalState = null;\s*writeGoal\(null\);/);
  assert.match(source, /writeJsonKey\(GOAL_KEY, goal\);/);
  assert.match(source, /goalState = readGoal\(\);/);
  assert.match(source, /if \(goalState && goalState\.kind === 'custom'\) copt\.selected = true;/);
  assert.match(source, /option', \{ value: 'r:' \+ it\.id, text: it\.title \+ ' · ' \+ fmtPts\(it\.points\) \+ ' pts' \}/);
});

test('2.10.0: signed-out account shows a clear message and invents no numbers', () => {
  assert.match(source, /refs\.goalText\.textContent = 'Sign in to Microsoft Rewards to see your points and goal\.';/);
  assert.match(source, /refs\.ptsLine\.textContent = stats\.signedIn === false \? 'Not signed in: no points data\.' : parts\.join\(' · '\);/);
  assert.match(source, /if \(us\.isRewardsUser === false\) stats\.signedIn = false;/);
  assert.match(source, /pageData\.claimable == null && hasSignInPrompt\(\)\) stats\.signedIn = false;/);
  assert.match(source, /else if \(stats\.points == null\) refs\.goalText\.textContent = 'reading live points…';/);
  assert.match(source, /if \(stats\.points != null\) stats\.signedIn = true;/);
});

// ---- 2.11.0: goal auto-pick, real auto claim, off-screen work window, update asset

test('2.11.0: autoPickGoal picks the cheapest reward not yet affordable, else the cheapest', () => {
  const f = fnOf(['autoPickGoal']);
  const run = (have, catalog) => {
    let saved = null;
    const stats = { points: have };
    const fn = new Function('goalState', 'stats', 'catalog', 'writeGoal', f.src + '\nreturn autoPickGoal();');
    const out = fn(null, stats, catalog, (g) => { saved = g; });
    return { out, saved };
  };
  const cat = [{ id: 'gc5', title: '$5 gift card', points: 6500 }, { id: 'x10', title: '$10 Xbox', points: 12000 }, { id: 'gp1', title: 'Game Pass', points: 15000 }];
  const a = run(9546, cat);
  assert.equal(a.out, true);
  assert.equal(a.saved.id, 'x10', 'the cheapest reward above the balance');
  assert.equal(a.saved.points, 12000);
  const b = run(20000, cat);
  assert.equal(b.saved.id, 'gp1', 'when everything is affordable, the cheapest one');
  assert.equal(run(9546, []).out, false, 'no catalog, no pick');
  assert.match(source, /if \(!goalState && catalog\.length\) autoPickGoal\(\);/);
  assert.match(source, /autoPickGoal\(\);\s*\}\s*mergeStats\(out, 'api'\);/);
});

test('2.11.0: the claim opens the Ready to claim panel first and then clicks the Claim button', () => {
  assert.match(source, /function claimLabelNode\(doc\)/);
  assert.match(source, /function claimCtaNode\(doc\)/);
  assert.match(source, /n\.closest\('button\[data-rac\]\[aria-expanded\]'\)/);
  assert.match(source, /function claimOpeners\(doc\)/);
  assert.match(source, /claimTimer = setTimeout\(step, 300\);/);
  assert.match(source, /function claimTargetNodes\(doc\)/);
  assert.match(source, /function pressNode\(node\)/);
  assert.match(source, /claimNote = 'claiming\\u2026';/);
  assert.match(source, /: 'no claim button found';/);
  assert.match(source, /claimTxt = fmtPts\(stats\.claimable\) \+ ' pts ready to claim';/);
  assert.match(source, /else if \(stats\.claimable != null && stats\.claimable > 0\)/);
});

test('2.25.0: zero visible windows — background tab only, no popup, no focus calls', () => {
  // GM_openInTab with active:false and loadInBackground opens a hidden tab in
  // the background; the script never calls window.focus() on the dashboard and
  // 2.43.0 removed the off-screen window.open popup fallback completely.
  assert.match(source, /if \(typeof GM_openInTab === 'function'\) \{\s*try \{\s*workTabHandle = GM_openInTab\(url, \{ active: false, insert: true, setParent: true, loadInBackground: true \}\) \|\| null;\s*opened = true;/);
  assert.doesNotMatch(source, /window\.open\(/);
  assert.doesNotMatch(source, /handle\.blur\(\)/);
  assert.doesNotMatch(source, /try \{ window\.focus\(\); \} catch/);
  // The worker tab is never opened with active:true anywhere.
  assert.doesNotMatch(source, /GM_openInTab\([^)]*active:\s*true/);
});

test('2.11.0: the update button downloads the release asset and only shows for a newer version', () => {
  const f = fnOf(['compareVersions']);
  const fn = new Function(f.src + '\nreturn ' + f.last + ';')();
  assert.equal(fn('2.9.0', '2.11.0'), -1, '2.9.0 sees 2.11.0 as newer');
  assert.equal(fn('2.11.0', '2.11.0'), 0);
  assert.equal(fn('2.11.0', '2.10.0'), 1);
  assert.equal(fn('2.10.0', '2.11.0'), -1);
  assert.match(source, /const UPDATE_ASSET = 'https:\/\/github\.com\/ezurinho\/rewards-automator\/releases\/latest\/download\/rewards-automator\.user\.js';/);
  assert.match(source, /if \(a\.name === 'rewards-automator\.user\.js'\) asset = a\.browser_download_url;/);
  assert.match(source, /href: updateState\.asset \|\| updateState\.url/);
  assert.doesNotMatch(source, /window\.open\(/);
});

test('2.11.0: catalogItemsFrom also reads the catalog under dashboard', () => {
  const f = fnOf(['catalogItemsFrom']);
  const fn = new Function(f.src + '\nreturn ' + f.last + ';')();
  const items = fn({ dashboard: { catalog: { catalogItems: [{ offerId: 'a', title: 'A', price: 500 }] } } });
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'A');
});

// ---- 2.12.0: Next.js flight payload (availablePoints, pointClaim, catalogItems)

const flightHtml = (chunks) => chunks.map((c) => '<script>self.__next_f.push([1,' + JSON.stringify(c) + '])</script>').join('');

test('2.12.0: flightText joins the self.__next_f.push chunks and unescapes them', () => {
  const f = fnOf(['flightText']);
  const fn = new Function(f.src + '\nreturn ' + f.last + ';')();
  const html = flightHtml(['{"a":', '1,"b":"x"}']);
  assert.equal(fn(html), '{"a":1,"b":"x"}');
  assert.equal(fn(''), '');
  assert.equal(fn(null), '');
  assert.equal(fn('<html>no flight</html>'), '');
});

test('2.12.0: statsFromFlight reads availablePoints, lifetimeEarn and pointClaim.points', () => {
  const f = fnOf(['flightText', 'jsonBlockAt', 'claimableFromText', 'statsFromFlight']);
  const fn = new Function(f.src + '\nreturn ' + f.last + ';')();
  const html = flightHtml([
    '{"userStatus":{"availablePoints":9546,"lifetimeEarn":"41200"},"pointClaim":{"points":5,"entries":[]}}',
  ]);
  assert.deepEqual(fn(html), { points: 9546, lifetime: 41200, claimable: 5 });
  const quoted = flightHtml(['{"availablePoints":"1200","pointClaim":{"points":"0"}}']);
  assert.deepEqual(fn(quoted), { points: 1200, claimable: 0 });
  const none = flightHtml(['{"pointClaim":null,"other":1}']);
  assert.deepEqual(fn(none), {});
  assert.deepEqual(fn(''), {});
});

test('2.12.0: catalogFromFlight reads catalogItems from the payload and sorts by price', () => {
  const f = fnOf(['flightText', 'catalogItemsFrom', 'catalogFromFlight']);
  const fn = new Function(f.src + '\nreturn ' + f.last + ';')();
  const html = flightHtml([
    '{"catalog":{"catalogItems":[{"offerId":"x10","title":"$10 Xbox","price":12000},{"offerId":"gc5","title":"$5 gift card","price":6500},{"offerId":"off","title":"Off","price":100,"disabled":true}]}}',
  ]);
  const items = fn(html);
  assert.equal(items.length, 2);
  assert.equal(items[0].id, 'gc5');
  assert.equal(items[1].points, 12000);
  assert.deepEqual(fn(''), []);
  assert.deepEqual(fn('<html></html>'), []);
});

test('2.12.0: the dashboard HTML fallback is wired into the stats and catalog paths', () => {
  assert.match(source, /function fetchFlightStats\(\)/);
  assert.match(source, /if \(!ok \|\| !data\) \{ fetchFlightStats\(\); return; \}/);
  assert.match(source, /if \(out\.points == null\) fetchFlightStats\(\);/);
  assert.match(source, /if \(!items\.length\) items = catalogFromFlight\(html\);/);
  assert.match(source, /mergeStats\(out, 'flight'\);/);
});

// ---- 2.13.0: 2026-06 DOM overhaul (React Aria card) and nested pointClaim

test('2.13.0: jsonBlockAt and claimableFromText read a nested pointClaim with entries', () => {
  const f = fnOf(['jsonBlockAt', 'claimableFromText']);
  const fn = new Function(f.src + '\nreturn { jsonBlockAt: jsonBlockAt, claimableFromText: claimableFromText };')();
  assert.equal(fn.jsonBlockAt('{"a":1}', 'a'), null, 'a number is not a block');
  assert.equal(fn.jsonBlockAt('{"x":{"a":[1,2]}}', 'x'), '{"a":[1,2]}');
  assert.equal(fn.jsonBlockAt('no key here', 'x'), null);
  // real 2026 shape: points plus a nested entries array (a flat regex fails on it)
  const text = '{"userStatus":{"availablePoints":9546},"pointClaim":{"points":5,"entries":[{"category":"mtb","description":"Monthly bonus","points":5}]}}';
  assert.equal(fn.claimableFromText(text), 5);
  // entries only: the sum of the entry points
  assert.equal(fn.claimableFromText('{"pointClaim":{"entries":[{"points":180},{"points":243}]}}'), 423);
  assert.equal(fn.claimableFromText('{"pointClaim":{"points":"0","entries":[]}}'), 0);
  assert.equal(fn.claimableFromText('{"pointClaim":null}'), null);
  assert.equal(fn.claimableFromText('{"pointClaim":{"points":"12"}}'), 12);
  assert.equal(fn.claimableFromText('nothing'), null);
  // the stats path uses it, so the real nested payload still reaches the panel
  const g = fnOf(['flightText', 'jsonBlockAt', 'claimableFromText', 'statsFromFlight']);
  const stats = new Function(g.src + '\nreturn ' + g.last + ';')();
  const html = flightHtml([text]);
  assert.deepEqual(stats(html), { points: 9546, claimable: 5 });
});

test('2.13.0: the claim finder reads the React Aria card: img alt, aria-label and data-rac CTA', () => {
  const f = fnOf(['claimLabelNode', 'claimCtaNode']);
  const fn = new Function('CLAIM_LABEL', 'CLAIM_CTA', f.src + '\nreturn { claimLabelNode: claimLabelNode, claimCtaNode: claimCtaNode };');
  const makeDoc = (queries) => ({ querySelectorAll: (sel) => queries[sel] || [] });
  const visible = () => ({ width: 120, height: 32 });
  const el = (props) => Object.assign({ textContent: '', disabled: false, getBoundingClientRect: visible, children: [] }, props);
  const aria = 'img[alt], [aria-label]';
  const buttons = 'button, [role="button"], [data-rac], [data-react-aria-pressable="true"], div[class*="bg-rewardsBgAlpha1"], a[class*="bg-rewardsBgAlpha1"]';
  const labelRe = /(ready to claim|listo para reclamar|listos para reclamar|prêt à réclamer|prêts à réclamer|pronto para resgatar|abholbereit|ready to redeem)/i;
  const ctaRe = /^(claim|reclamar|réclamer|claim points)\b/i;
  // 2026-06 card: button[data-rac][aria-expanded] > img[alt="Ready to claim"]
  const holder = el({ tagName: 'BUTTON' });
  const img = el({ tagName: 'IMG', getAttribute: (k) => (k === 'alt' ? 'Ready to claim' : null), closest: () => holder });
  const doc1 = makeDoc({ [aria]: [img], 'p, span, div, h2, h3, button': [] });
  assert.equal(fn(labelRe, ctaRe).claimLabelNode(doc1), holder, 'the img alt pins the card trigger');
  // CTA: div.bg-rewardsBgAlpha1 with text "Claim"
  const cta1 = el({ textContent: 'Claim', getAttribute: () => null });
  assert.equal(fn(labelRe, ctaRe).claimCtaNode(makeDoc({ [buttons]: [cta1] })), cta1);
  // CTA with only an aria-label, e.g. a data-rac div without readable text
  const cta2 = el({ textContent: '', getAttribute: (k) => (k === 'aria-label' ? 'Claim points' : null) });
  assert.equal(fn(labelRe, ctaRe).claimCtaNode(makeDoc({ [buttons]: [cta2] })), cta2);
  // disabled, hidden and non-claim buttons are skipped
  const off = el({ textContent: 'Claim', disabled: true, getAttribute: () => null });
  const hidden = el({ textContent: 'Claim', getAttribute: () => null, getBoundingClientRect: () => ({ width: 0, height: 0 }) });
  const other = el({ textContent: 'Redeem', getAttribute: () => null });
  assert.equal(fn(labelRe, ctaRe).claimCtaNode(makeDoc({ [buttons]: [off, hidden, other] })), null);
  // a locale alt text still pins the trigger
  const imgFr = el({ tagName: 'IMG', getAttribute: (k) => (k === 'alt' ? 'Prêt à réclamer' : null), closest: () => holder });
  assert.equal(fn(labelRe, ctaRe).claimLabelNode(makeDoc({ [aria]: [imgFr], 'p, span, div, h2, h3, button': [] })), holder);
});

test('2.13.0: a missing CTA stops the claim with a clear note and an unconfirmed claim is not called claimed', () => {
  assert.match(source, /claimNote = clicked > 0 \? 'claiming\\u2026' : 'no claim button found';/);
  assert.match(source, /const pts = last\.ok === false \? \(last\.sent \? 'claim sent' : 'claim not confirmed'\) : \(last\.points != null \? 'claimed \+' \+ fmtPts\(last\.points\) : 'claim sent'\);/);
  assert.match(source, /data-react-aria-pressable/);
});

// ---- 2.14.0: all claimable cards in one pass, pending count

test('2.14.0: claimCards lists every claim card holder once and pendingCards counts them', () => {
  const f = fnOf(['claimLabelNode', 'claimCtaNode', 'claimCards', 'pendingCards']);
  const fn = new Function('CLAIM_LABEL', 'CLAIM_CTA', f.src + '\nreturn { claimCards: claimCards, pendingCards: pendingCards };');
  const makeDoc = (queries) => ({ querySelectorAll: (sel) => queries[sel] || [] });
  const el = (props) => Object.assign({ textContent: '', children: [], getAttribute: () => null }, props);
  const aria = 'img[alt], [aria-label]';
  const labelRe = /(ready to claim|listo para reclamar|listos para reclamar|prêt à réclamer|prêts à réclamer|pronto para resgatar|abholbereit|ready to redeem)/i;
  const ctaRe = /^(claim|reclamar|réclamer|claim points)\b/i;
  const h1 = el({ tagName: 'BUTTON' });
  const h2 = el({ tagName: 'BUTTON' });
  const i1 = el({ tagName: 'IMG', getAttribute: (k) => (k === 'alt' ? 'Ready to claim' : null), closest: () => h1 });
  const i2 = el({ tagName: 'IMG', getAttribute: (k) => (k === 'alt' ? 'Ready to claim' : null), closest: () => h2 });
  const i3 = el({ tagName: 'IMG', getAttribute: (k) => (k === 'alt' ? 'Ready to claim' : null), closest: () => h1 });
  const doc = makeDoc({ [aria]: [i1, i2, i3], 'p, span, div, h2, h3, button': [] });
  const cards = fn(labelRe, ctaRe).claimCards(doc);
  assert.equal(cards.length, 2, 'two distinct cards, the duplicate holder is dropped');
  assert.equal(cards[0], h1);
  assert.equal(cards[1], h2);
  assert.equal(fn(labelRe, ctaRe).pendingCards(doc), 2);
  const t1 = el({ textContent: 'Ready to claim' });
  const t2 = el({ textContent: 'Listo para reclamar' });
  const doc2 = makeDoc({ [aria]: [], 'p, span, div, h2, h3, button': [t1, t2] });
  assert.equal(fn(labelRe, ctaRe).pendingCards(doc2), 2);
  assert.equal(fn(labelRe, ctaRe).pendingCards(makeDoc({ [aria]: [], 'p, span, div, h2, h3, button': [] })), 0);
});

test('2.14.0: claimCtaNodes returns every visible claim button and skips off ones', () => {
  const f = fnOf(['claimCtaNode', 'claimCtaNodes']);
  const fn = new Function('CLAIM_LABEL', 'CLAIM_CTA', f.src + '\nreturn { claimCtaNodes: claimCtaNodes };');
  const buttons = 'button, [role="button"], [data-rac], [data-react-aria-pressable="true"], div[class*="bg-rewardsBgAlpha1"], a[class*="bg-rewardsBgAlpha1"], input[type="button"], input[type="submit"]';
  const ctaRe = /^(claim|reclamar|réclamer|claim points)\b/i;
  const visible = () => ({ width: 120, height: 32 });
  const el = (props) => Object.assign({ textContent: '', disabled: false, getBoundingClientRect: visible, children: [], getAttribute: () => null }, props);
  const a = el({ textContent: 'Claim' });
  const b = el({ textContent: 'Claim points' });
  const off = el({ textContent: 'Claim', disabled: true });
  const hidden = el({ textContent: 'Claim', getBoundingClientRect: () => ({ width: 0, height: 0 }) });
  const other = el({ textContent: 'Redeem' });
  const doc = { querySelectorAll: (sel) => (sel === buttons ? [a, off, b, hidden, other, a] : []) };
  const out = fn(undefined, ctaRe).claimCtaNodes(doc);
  assert.deepEqual(out, [a, b], 'two visible claim buttons, duplicates and off ones dropped');
  assert.deepEqual(fn(undefined, ctaRe).claimCtaNodes({ querySelectorAll: () => [] }), []);
});

test('2.14.0: maybeClaim clicks all cards in up to four rounds and the panel shows the pending count', () => {
  assert.match(source, /function claimCtaNodes\(doc\)/);
  assert.match(source, /run\.clicks \+= 1;/);
  assert.match(source, /if \(run\.rounds >= \(\(claimPanelOpen\(document\) \|\| pend\) \? 44 : 22\)\) \{ finish\(run\.clicks\); return; \}/);
  assert.match(source, /claimTimer = setTimeout\(step, 800\);/);
  assert.match(source, /l\[i\]\.clicks = run\.clicks; writeClaims\(l\); break;/);
  assert.match(source, /const pend = pendingCards\(\);/);
  assert.match(source, /'pending: ' \+ pend \+ \(pend === 1 \? ' card' : ' cards'\)/);
  assert.match(source, /claimNote = cards\.length > 1 \? 'claiming ' \+ cards\.length \+ ' cards\\u2026' : 'claiming\\u2026';/);
});
// ---- 2.15.0: real claim flow, clear goal line, silent Daily set, chart, price drop

test('2.15.0: claimCtaNodes skips the disclosure trigger, claim label holders and hidden nodes', () => {
  const f = fnOf(['claimCtaNodes']);
  const fn = new Function('CLAIM_LABEL', 'CLAIM_CTA', f.src + '\nreturn { claimCtaNodes: claimCtaNodes };');
  const buttons = 'button, [role="button"], [data-rac], [data-react-aria-pressable="true"], div[class*="bg-rewardsBgAlpha1"], a[class*="bg-rewardsBgAlpha1"], input[type="button"], input[type="submit"]';
  const labelRe = /(ready to claim|listo para reclamar)/i;
  const ctaRe = /^(claim|reclamar|réclamer|claim points)\b/i;
  const visible = () => ({ width: 120, height: 32 });
  const el = (props) => Object.assign({ textContent: '', disabled: false, getBoundingClientRect: visible, children: [], getAttribute: () => null }, props);
  const trigger = el({ textContent: 'Ready to claim 5', getAttribute: (k) => (k === 'aria-expanded' ? 'false' : null) });
  const header = el({ textContent: 'Claim points', getAttribute: (k) => (k === 'aria-expanded' ? 'false' : null) });
  const inner = el({ textContent: 'Claim', closest: (sel) => (sel === '[aria-expanded]' ? trigger : null) });
  const cta = el({ textContent: 'Claim' });
  const submit = el({ textContent: '', value: 'Claim points', getAttribute: () => null });
  const ariaCta = el({ textContent: '', getAttribute: (k) => (k === 'aria-label' ? 'Reclamar puntos' : null) });
  const labelHolder = el({ textContent: 'Claim', querySelector: (sel) => (sel === 'img[alt]' ? { getAttribute: () => 'Ready to claim' } : null) });
  const hidden = el({ textContent: 'Claim', getClientRects: () => [], getBoundingClientRect: () => ({ width: 0, height: 0 }) });
  const doc = { querySelectorAll: (sel) => (sel === buttons ? [trigger, header, inner, cta, submit, ariaCta, labelHolder, hidden] : []) };
  const out = fn(labelRe, ctaRe).claimCtaNodes(doc);
  assert.deepEqual(out, [cta, submit, ariaCta], 'only real Claim buttons; triggers, label holders and hidden nodes stay out');
});

test('2.15.0: claimOpeners returns the disclosure trigger; claimClosePanel collapses only claim triggers', () => {
  const f = fnOf(['claimLabelNode', 'claimCtaNode', 'claimCards', 'claimOpeners', 'claimClosePanel']);
  const fn = new Function('CLAIM_LABEL', 'CLAIM_CTA', f.src + '\nreturn { claimOpeners: claimOpeners, claimClosePanel: claimClosePanel };');
  const labelRe = /(ready to claim|listo para reclamar)/i;
  const ctaRe = /^(claim|reclamar|réclamer|claim points)\b/i;
  const clicks = {};
  const el = (props) => Object.assign({
    textContent: '', children: [], getAttribute: () => null,
    click() { clicks[this.name] = (clicks[this.name] || 0) + 1; },
  }, props);
  const trigger = el({ name: 'trigger', tagName: 'BUTTON', textContent: 'Ready to claim 5', getAttribute: (k) => (k === 'aria-expanded' ? 'true' : null) });
  trigger.closest = (sel) => (/aria-expanded|button/.test(sel) ? trigger : null);
  const img = el({ name: 'img', tagName: 'IMG', getAttribute: (k) => (k === 'alt' ? 'Ready to claim' : null), closest: (sel) => (/img|aria-expanded|button/.test(sel) ? trigger : null) });
  const otherOpen = el({ name: 'other', tagName: 'BUTTON', textContent: "Today's points 120", className: 'today-card', getAttribute: (k) => (k === 'aria-expanded' ? 'true' : null) });
  otherOpen.closest = () => null;
  const doc = {
    querySelectorAll: (sel) => {
      if (sel === 'img[alt], [aria-label]') return [img];
      if (sel === 'p, span, div, h2, h3, button') return [];
      if (sel === '[aria-expanded="true"]') return [trigger, otherOpen];
      return [];
    },
  };
  const api = fn(labelRe, ctaRe);
  assert.deepEqual(api.claimOpeners(doc), [trigger], 'the card disclosure is the opener');
  assert.equal(api.claimClosePanel(doc), 1);
  assert.equal(clicks.trigger, 1);
  assert.equal(clicks.other || 0, 0, 'unrelated open disclosures are left alone');
});

test('2.15.0: claimClickStep clicks each new Claim button once per attempt', () => {
  const f = fnOf(['claimCtaNodes', 'claimClickStep']);
  const fn = new Function('CLAIM_LABEL', 'CLAIM_CTA', f.src + '\nreturn { claimClickStep: claimClickStep };');
  const labelRe = /(ready to claim)/i;
  const ctaRe = /^(claim|reclamar|réclamer|claim points)\b/i;
  const buttons = 'button, [role="button"], [data-rac], [data-react-aria-pressable="true"], div[class*="bg-rewardsBgAlpha1"], a[class*="bg-rewardsBgAlpha1"], input[type="button"], input[type="submit"]';
  let hits = 0;
  const mk = () => ({ textContent: 'Claim', disabled: false, getAttribute: () => null, click() { hits += 1; } });
  const a = mk(); const b = mk();
  const list = [a, b];
  const doc = { querySelectorAll: (sel) => (sel === buttons ? list : []) };
  const clicked = [];
  const first = fn(labelRe, ctaRe).claimClickStep(doc, clicked);
  assert.equal(first.clicked, 2);
  assert.equal(first.visible, 2);
  const second = fn(labelRe, ctaRe).claimClickStep(doc, clicked);
  assert.equal(second.clicked, 0, 'already clicked nodes are not clicked again');
  assert.equal(hits, 2);
  list.push(mk());
  assert.equal(fn(labelRe, ctaRe).claimClickStep(doc, clicked).clicked, 1, 'a newly mounted button is clicked in the next round');
  assert.equal(hits, 3);
});

test('2.15.0: maybeClaim collapses the panel, records the click count and confirms with the dropped counter', () => {
  assert.match(source, /try \{ if \(claimPanelOpen\(document\)\) claimClosePanel\(document\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
  assert.match(source, /function claimClosePanel\(doc\)/);
  assert.match(source, /const zero = \(stats\.claimable === 0\) \|\| dropped === 0 \|\| \(rec\.points != null && rec\.points > 0 && dropped != null && dropped < rec\.points\);/);
  assert.match(source, /const openers = claimOpeners\(document\);\s*openers\.forEach\(function \(o\) \{ pressNode\(o\); \}\);/);
  assert.match(source, /goalRetry\.addEventListener\('click', function \(\) \{\s*claimTriedAt = 0;\s*claimNote = '';\s*render\(\);\s*maybeClaim\(\);\s*\}\);/);
  assert.match(source, /goalRetry\.hidden = !showRetry;/);
});

test('2.15.0: ptsSeries and ptsChart build the points-toward-goal chart from recorded days', () => {
  const f = fnOf(['ptsSeries', 'ptsChart']);
  const fn = new Function(f.src + '\nreturn { ptsSeries: ptsSeries, ptsChart: ptsChart };')();
  const hist = {
    '2026-12-10': { points: 9000 },
    '2026-12-11': { lifetime: 5000 },
    '2026-12-12': { points: 9300 },
    '2026-12-13': { points: 9500, lifetime: 5200 },
  };
  const series = fn.ptsSeries(hist, 14);
  assert.deepEqual(series.map((p) => p.points), [9000, 9300, 9500]);
  assert.equal(fn.ptsChart({ '2026-12-13': { points: 9500 } }, 100, 40), null, 'one day is not a line');
  assert.equal(fn.ptsChart({}, 100, 40), null);
  const ch = fn.ptsChart(hist, 100, 40);
  assert.equal(ch.points.length, 3);
  assert.equal(ch.lo, 9000);
  assert.equal(ch.hi, 9500);
  assert.equal(ch.points[0].x, 2);
  assert.equal(ch.points[2].x, 98);
  assert.equal(ch.points[0].y, 35, 'lowest balance sits at the bottom');
  assert.equal(ch.points[2].y, 5, 'highest balance sits at the top');
  assert.equal(ch.points[1].y, 17);
  assert.equal(ch.d, 'M2 35 L50 17 L98 5');
  assert.equal(fn.ptsSeries(hist, 2).length, 2, 'the limit keeps the newest days');
});

test('2.15.0: priceDrops finds cheaper rewards and noteCatalog alerts once', () => {
  const f = fnOf(['priceDrops', 'priceDropText', 'noteCatalog']);
  const prev = [{ id: 'gc5', title: '$5 gift card', points: 6500 }, { id: 'gp1', title: 'Game Pass', points: 15000 }, { id: 'a', title: 'A', points: 1000 }];
  const next = [{ id: 'gc5', title: '$5 gift card', points: 6000 }, { id: 'gp1', title: 'Game Pass', points: 16000 }, { id: 'new', title: 'New', points: 500 }, { id: 'a', title: 'A', points: 1000 }];
  const helper = new Function('fmtPts', f.src + '\nreturn { priceDrops: priceDrops, priceDropText: priceDropText };')((n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  const drops = helper.priceDrops(prev, next);
  assert.equal(drops.length, 1);
  assert.deepEqual(drops[0], { id: 'gc5', title: '$5 gift card', from: 6500, to: 6000, drop: 500 });
  assert.equal(helper.priceDropText(drops[0]), 'price drop · $5 gift card 6,500 → 6,000 pts');
  assert.deepEqual(helper.priceDrops([], next), []);
  assert.deepEqual(helper.priceDrops(null, null), []);
  let store = {};
  const notified = [];
  const api = new Function('readJsonKey', 'writeJsonKey', 'PRICE_KEY', 'catalog', 'notify', 'fmtPts', 'let priceDropNote = "";' + f.src + '\nreturn { noteCatalog: noteCatalog, note: function () { return priceDropNote; } };')(
    (k, d) => (k in store ? JSON.parse(JSON.stringify(store[k])) : d),
    (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    'ra_price_v1', [],
    (t, b) => notified.push(t + ': ' + b),
    (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  );
  api.noteCatalog(prev);
  assert.equal(notified.length, 0, 'first catalog read has nothing to compare');
  api.noteCatalog(next);
  assert.equal(notified.length, 1);
  assert.match(notified[0], /\$5 gift card dropped 6,500 → 6,000 pts/);
  assert.equal(api.note(), 'price drop · $5 gift card 6,500 → 6,000 pts');
  api.noteCatalog(next);
  assert.equal(notified.length, 1, 'the same drop is not notified twice');
  assert.ok(store.ra_price_v1 && store.ra_price_v1.drops.length === 1);
  assert.match(source, /noteCatalog\(items\);/);
  assert.match(source, /class: 'goal-drop'/);
  assert.match(source, /refs\.goalDrop\.textContent = drop;/);
});

test('2.15.0: dailySetCardsFromLinks reads the 2026 Daily set links with title, points and href', () => {
  const f = fnOf(['dailySetTitleOf', 'dailySetSlug', 'dailySetCardsFromLinks']);
  const fn = new Function(f.src + '\nreturn { dailySetCardsFromLinks: dailySetCardsFromLinks };')();
  const mkLink = (title, pts, href) => ({
    textContent: title + ' +' + pts,
    getAttribute: (k) => (k === 'href' ? href : null),
    closest: () => null,
    querySelector: (sel) => {
      if (/line-clamp|text-body1Strong|text-body2/.test(sel)) return { textContent: title };
      if (/caption1/.test(sel)) return { textContent: '+' + pts };
      return null;
    },
  });
  const links = [
    mkLink('Upcoming comedy events', 10, 'https://www.bing.com/search?q=comedy&filters=REWARDSQUIZ_DailySet_UrlOffer'),
    mkLink('Test your smarts', 10, '/quiz/smarts'),
    mkLink('Daily poll', 10, '/poll/daily'),
  ];
  const doc = { querySelectorAll: (sel) => (/^section#dailyset a\[href\], #dailyset a\[href\]/.test(sel) ? links : []) };
  const cards = fn.dailySetCardsFromLinks(doc);
  assert.equal(cards.length, 3);
  assert.deepEqual(cards.map((c) => c.id), ['upcoming-comedy-events', 'test-your-smarts', 'daily-poll']);
  assert.deepEqual(cards.map((c) => c.title), ['Upcoming comedy events', 'Test your smarts', 'Daily poll']);
  assert.deepEqual(cards.map((c) => c.points), [10, 10, 10]);
  assert.match(cards[0].href, /comedy/);
  assert.equal(cards[1].href, '/quiz/smarts');
});

test('2.15.0: dailySetProgress reads the ring numbers and dailySetExpand opens the collapsed section', () => {
  const f = fnOf(['dailySetProgress', 'dailySetExpand']);
  const toInt = (t) => { const m = String(t == null ? '' : t).match(/-?\d+/); return m ? parseInt(m[0], 10) : null; };
  const fn = new Function('toInt', f.src + '\nreturn { dailySetProgress: dailySetProgress, dailySetExpand: dailySetExpand };')(toInt);
  const bar = { getAttribute: (k) => ({ 'aria-valuenow': '1', 'aria-valuemax': '3' }[k] || null) };
  const bars = 'section#dailyset [role="progressbar"], #dailyset [role="progressbar"]';
  assert.deepEqual(fn.dailySetProgress({ querySelectorAll: (sel) => (sel === bars ? [bar] : []) }), { done: 1, max: 3 });
  assert.equal(fn.dailySetProgress({ querySelectorAll: () => [] }), null);
  let clicks = 0;
  const trigger = { closest: () => null, click() { clicks += 1; } };
  const trigSel = 'section#dailyset button[slot="trigger"], section#dailyset button[aria-expanded="false"], #dailyset button[aria-expanded="false"]';
  assert.equal(fn.dailySetExpand({ querySelectorAll: (sel) => (sel === trigSel ? [trigger] : []) }), true);
  assert.equal(clicks, 1);
  assert.equal(fn.dailySetExpand({ querySelectorAll: () => [] }), false);
  assert.match(source, /if \(!cards\.length && dailySetExpand\(document\)\) return;/);
});

test('2.15.0: daily-only worker runs the Daily set silently without starting a search run', () => {
  assert.match(source, /dailyOnly: false,/);
  assert.match(source, /if \(!state\.dailyOnly\) state\.running = !\!\(state\.running \|\| ping\);/);
  assert.match(source, /if \(!state\.running && !state\.dailyOnly\) \{ clearWorkMarks\(\); return; \}/);
  assert.match(source, /if \(state\.workTab && !state\.paused && \(state\.running \|\| state\.dailyOnly\)\) \{/);
  assert.match(source, /function maybeDailySet\(\)/);
  assert.match(source, /state\.dailyOnly = true;\s*state\.workTabPing = now;/);
  assert.match(source, /if \(now - dailyCheckAt < 5000\) return;/);
  assert.match(source, /if \(state\.dailyOnly && state\.workTabPing && now - state\.workTabPing < 90000\) return;/);
  assert.match(source, /try \{ window\.close\(\); \} catch \(e\) \{ \/\* the browser closes it \*\/ \}/);
  assert.match(source, /if \(prog && prog\.done >= prog\.max\) \{/);
});

test('2.15.0: goal box shows the chart, the price drop line and a retry claim button', () => {
  assert.match(source, /const goalChart = el\('div', \{ class: 'goal-chart', hidden: true \}\);/);
  assert.match(source, /class: 'goal-retry', type: 'button', hidden: true, text: 'retry claim'/);
  assert.match(source, /class: 'goal-drop', hidden: true/);
  assert.match(source, /function paintGoalChart\(\)/);
  assert.match(source, /\.goal-chart svg\{display:block;width:100%;height:38px;animation:ra-reveal \.18s ease both\}/);
  assert.match(source, /\.goal-chart polyline\{fill:none;stroke:var\(--brass\)/);
  assert.match(source, /\.goal-retry\[hidden\]\{display:none\}/);
  assert.match(source, /paintGoalChart\(\);/);
  assert.match(source, /refs\.goalChart/);
});

// ---- 2.16.0: API first, raw fallback, verified download, searches left -------

test('2.16.0: versionInMeta and parseShaSums read the real raw metadata and checksum file', () => {
  const f = fnOf(['versionInMeta', 'parseShaSums']);
  const fn = new Function(f.src + '\nreturn { versionInMeta: versionInMeta, parseShaSums: parseShaSums };')();
  assert.equal(fn.versionInMeta('// ==UserScript==\n// @name Rewards Automator\n// @version      2.16.0\n// ==/UserScript=='), '2.16.0');
  assert.equal(fn.versionInMeta('// @version 2.15.0'), '2.15.0');
  assert.equal(fn.versionInMeta('no metadata here'), '');
  assert.equal(fn.versionInMeta(null), '');
  const sums = '501a0f7f82db20e2fbb7f8a48107fa07b5640dae45512edac193a495e2f00a4d *rewards-automator.user.js\n' +
    'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa  other.zip\n';
  assert.equal(fn.parseShaSums(sums, 'rewards-automator.user.js'), '501a0f7f82db20e2fbb7f8a48107fa07b5640dae45512edac193a495e2f00a4d');
  assert.equal(fn.parseShaSums(sums, 'other.zip'), 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
  assert.equal(fn.parseShaSums(sums, 'missing.user.js'), '');
  assert.equal(fn.parseShaSums('', 'rewards-automator.user.js'), '');
  assert.equal(fn.parseShaSums('not a checksum line', 'rewards-automator.user.js'), '');
});

test('2.16.0: updateFromApi reads tag, body note, asset and checksum URLs; falls back to tag-pinned URLs', () => {
  const f = fnOf(['compareVersions', 'shortNotes', 'releaseUrl', 'updateFromApi']);
  const fn = new Function('VERSION', 'UPDATE_ASSET', 'UPDATE_SUMS', f.src + '\nreturn updateFromApi;')(
    '2.15.0',
    'https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js',
    'https://github.com/ezurinho/rewards-automator/releases/latest/download/SHA256SUMS.txt'
  );
  const data = {
    tag_name: 'v2.16.0',
    html_url: 'https://github.com/ezurinho/rewards-automator/releases/tag/v2.16.0',
    body: '- Verified update download\n- Searches left today\n',
    assets: [
      { name: 'rewards-automator.user.js', browser_download_url: 'https://github.com/ezurinho/rewards-automator/releases/download/v2.16.0/rewards-automator.user.js' },
      { name: 'SHA256SUMS.txt', browser_download_url: 'https://github.com/ezurinho/rewards-automator/releases/download/v2.16.0/SHA256SUMS.txt' }
    ]
  };
  const st = fn(data);
  assert.equal(st.state, 'newer');
  assert.equal(st.latest, '2.16.0');
  assert.equal(st.via, 'api');
  assert.equal(st.asset, 'https://github.com/ezurinho/rewards-automator/releases/download/v2.16.0/rewards-automator.user.js');
  assert.equal(st.sums, 'https://github.com/ezurinho/rewards-automator/releases/download/v2.16.0/SHA256SUMS.txt');
  assert.equal(st.notes, 'Verified update download');
  const old = fn({ tag_name: 'v2.15.0', body: '- old' });
  assert.equal(old.state, 'latest');
  assert.equal(old.notes, '');
  const noAssets = fn({ tag_name: 'v9.0.0' });
  assert.equal(noAssets.asset, 'https://github.com/ezurinho/rewards-automator/releases/download/v9.0.0/rewards-automator.user.js', 'no asset in the API reply: pinned to the tag, not to latest');
  assert.equal(noAssets.sums, 'https://github.com/ezurinho/rewards-automator/releases/download/v9.0.0/SHA256SUMS.txt');
  assert.equal(fn(null), null);
  assert.equal(fn({}), null);
  assert.equal(fn({ tag_name: '' }), null);
});

test('2.16.0: updateFromMeta reads @version from raw main as the fallback check and pins the tag URLs', () => {
  const f = fnOf(['compareVersions', 'versionInMeta', 'releaseUrl', 'updateFromMeta']);
  const fn = new Function('VERSION', 'UPDATE_TAG', 'UPDATE_ASSET', 'UPDATE_SUMS', f.src + '\nreturn updateFromMeta;')(
    '2.15.0', 'https://github.com/ezurinho/rewards-automator/releases/tag/v',
    'https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js',
    'https://github.com/ezurinho/rewards-automator/releases/latest/download/SHA256SUMS.txt'
  );
  const raw = '// ==UserScript==\n// @name Rewards Automator\n// @version      2.16.0\n// ==/UserScript==\n';
  const st = fn(raw);
  assert.equal(st.state, 'newer');
  assert.equal(st.latest, '2.16.0');
  assert.equal(st.via, 'raw');
  assert.equal(st.url, 'https://github.com/ezurinho/rewards-automator/releases/tag/v2.16.0');
  assert.equal(st.asset, 'https://github.com/ezurinho/rewards-automator/releases/download/v2.16.0/rewards-automator.user.js');
  assert.equal(st.sums, 'https://github.com/ezurinho/rewards-automator/releases/download/v2.16.0/SHA256SUMS.txt');
  assert.equal(fn('// @version 2.15.0').state, 'latest');
  assert.equal(fn('nothing'), null);
});

test('2.16.0: the check tries the API first, then raw main; the asset URL never sends CORS', () => {
  assert.match(source, /const UPDATE_URL = 'https:\/\/api\.github\.com\/repos\/ezurinho\/rewards-automator\/releases\/latest';/);
  assert.match(source, /const UPDATE_RAW_BASE = 'https:\/\/raw\.githubusercontent\.com\/ezurinho\/rewards-automator\/';/);
  assert.match(source, /const UPDATE_RAW = UPDATE_RAW_BASE \+ 'main\/rewards-automator\.user\.js';/);
  assert.match(source, /const rawUrl = UPDATE_RAW \+ '\?t=' \+ Date\.now\(\);/);
  assert.match(source, /const st = ok \? updateFromApi\(data\) : null;\s*if \(st\) \{ apply\(st\); return; \}\s*viaRaw\(\);/);
  assert.match(source, /const st = ok \? updateFromMeta\(text\) : null;\s*\/\/ 2\.54\.0: main can be ahead of the release[\s\S]{0,400}apply\(okTag \? st : \{ state: 'latest'/);
  assert.match(source, /if \(!asset\) asset = releaseUrl\(latest, 'rewards-automator\.user\.js'\);/);
  assert.match(source, /if \(!sums\) sums = releaseUrl\(latest, 'SHA256SUMS\.txt'\);/);
});

test('2.16.0: fetchTextRetry and fetchBufferRetry retry 3 times before failing', () => {
  const f = fnOf(['fetchTextRetry', 'fetchBufferRetry']);
  let calls = 0;
  let delays = 0;
  const stub = (opts) => {
    calls += 1;
    if (calls === 1) return opts.onerror();
    if (calls === 2) return opts.ontimeout();
    if (opts.responseType === 'arraybuffer') return opts.onload({ status: 200, response: new Uint8Array([1, 2, 3]).buffer });
    return opts.onload({ status: 200, responseText: 'ok-text' });
  };
  const fn = new Function('GM_xmlhttpRequest', 'setTimeout', f.src + '\nreturn { fetchTextRetry: fetchTextRetry, fetchBufferRetry: fetchBufferRetry };')(stub, (cb) => { delays += 1; cb(); });
  let textRes = null;
  fn.fetchTextRetry('https://example.test/sums', 3, (ok, text) => { textRes = { ok: ok, text: text }; });
  assert.deepEqual(textRes, { ok: true, text: 'ok-text' });
  assert.equal(calls, 3);
  calls = 0;
  let bufRes = null;
  fn.fetchBufferRetry('https://example.test/asset', 3, () => {}, (ok, buf, err) => { bufRes = { ok: ok, buf: buf, err: err }; });
  assert.equal(bufRes.ok, true);
  assert.equal(bufRes.buf.byteLength, 3);
  assert.equal(calls, 3);
  assert.ok(delays >= 2);
  const failStub = (opts) => { opts.onload({ status: 404, response: null }); };
  const bad = new Function('GM_xmlhttpRequest', 'setTimeout', f.src + '\nreturn fetchBufferRetry;')(failStub, (cb) => cb());
  let badRes = null;
  bad('https://example.test/asset', 3, () => {}, (ok, buf, err) => { badRes = { ok: ok, buf: buf, err: err }; });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.buf, null);
  assert.match(badRes.err, /HTTP 404/);
});

test('2.16.0: startUpdateDownload downloads, verifies SHA-256 and only then hands the file to Tampermonkey', () => {
  assert.match(source, /function startUpdateDownload\(target\) \{/);
  assert.match(source, /if \(ok\) \{ done\(parseShaSums\(text, 'rewards-automator\.user\.js'\)\); return; \}/);
  assert.match(source, /fetchTextRetry\(rawTagUrl\(latest, 'SHA256SUMS\.txt'\) \+ '\?t=' \+ Date\.now\(\), 2, function \(ok2, text2\)/);
  assert.match(source, /fetchBufferRetry\(rawUrl, 2, function \(\) \{\}, function \(ok3, buf3\)/);
  assert.match(source, /fetchBufferRetry\(asset, 3, function \(got, total\) \{/);
  assert.match(source, /if \(!want\) \{ fail\('checksum unavailable · retry'\); return; \}/);
  assert.match(source, /if \(!gotHex\) \{ fail\('checksum unavailable · retry'\); return; \}/);
  assert.match(source, /if \(gotHex !== want\) \{ fail\('checksum mismatch · download again'\); return; \}/);
  assert.match(source, /fail\('checksum mismatch · download again'\)/);
  assert.doesNotMatch(source, /checksum n\/a/);
  const fin = source.slice(source.indexOf('const finalize = function (buf, want, targetUrl) {'), source.indexOf('const getSums = function (done) {'));
  assert.ok(fin.indexOf('checksum mismatch') > 0 && fin.indexOf('checksum mismatch') < fin.indexOf('location.assign(url)'));
  assert.ok(fin.indexOf('version mismatch') > 0 && fin.indexOf('version mismatch') < fin.indexOf('location.assign(url)'), 'the file version is checked before install');
  assert.match(source, /try \{ location\.assign\(url\); \} catch \(e\) \{ \/\* install page blocked \*\/ \}/);
  assert.doesNotMatch(source, /window\.open\(/);
  assert.match(source, /note: 'download failed \(' \+ \(err \|\| 'network'\) \+ '\) · retry'/);
  assert.match(source, /if \(updateDownload\.state === 'checking' \|\| updateDownload\.state === 'downloading' \|\| updateDownload\.state === 'ok'\) return;/);
  assert.match(source, /if \(updateState\.state === 'newer' && updateState\.url\) \{\s*startUpdateDownload\(\);\s*\}/);
  assert.doesNotMatch(source, /typeof GM_xmlhttpRequest === 'function'\) \{ startUpdateDownload/, 'the update link never skips the checksum path');
  assert.match(source, /changelog\.addEventListener\('click', function \(ev\) \{/);
  assert.match(source, /ev\.preventDefault\(\);\s*startUpdateDownload\(\);/);
  assert.match(source, /dl\.state === 'downloading' \? \('downloading…' \+ \(dl\.got \? ' ' \+ dl\.got \+ '%' : ''\)\)/);
  assert.match(source, /dl\.state === 'ok' \? \('checksum OK · ' \+ \(dl\.note \|\| 'installing…'\)\)/);
  assert.match(source, /dl\.state === 'error' \? 'download failed · retry →'/);
});

test('2.16.0: searchesLeft reads the real Bing counters and statsLine shows searches left today', () => {
  const f = fnOf(['pointsPerSearchOf', 'searchesLeft', 'statsLine']);
  const fn = new Function('const POINTS_PER_SEARCH = 5;\n' + f.src + '\nreturn { searchesLeft: searchesLeft, statsLine: statsLine };')();
  // 2.51.0: the counters are points (5 points per search): 19 points = 4 searches.
  assert.equal(fn.searchesLeft({ desktop: 1, desktopMax: 20 }), 4);
  assert.equal(fn.searchesLeft({ desktop: 1, desktopMax: 20, mobile: 2, mobileMax: 10 }), 6);
  assert.equal(fn.searchesLeft({ desktop: 20, desktopMax: 20 }), 0);
  assert.equal(fn.searchesLeft({ desktop: 25, desktopMax: 20 }), 0, 'never negative');
  assert.equal(fn.searchesLeft({ desktop: 20, desktopMax: 30 }), 2, '10 points left = 2 searches');
  assert.equal(fn.searchesLeft({ desktop: 0, desktopMax: 30, pointsPerSearch: 3 }), 10, 'points per search from the page');
  assert.equal(fn.searchesLeft({ points: 9346 }), null);
  assert.equal(fn.searchesLeft(null), null);
  assert.equal(fn.statsLine({ points: 9346, today: 120, desktop: 1, desktopMax: 20, offers: 110 }), '9,346 pts · today 120 · 1/20 · offers 110 · 4 searches left');
  assert.equal(fn.statsLine({ points: 9346, desktop: 20, desktopMax: 20 }), '9,346 pts · 20/20');
  assert.equal(fn.statsLine({ desktop: 0, desktopMax: 1 }), '0/1 · 1 search left');
});

test('2.16.1: the stats pill wraps instead of cutting searches left with an ellipsis', () => {
  assert.match(source, /\.statsline\{[^}]*white-space:normal;overflow-wrap:anywhere\}/);
  assert.doesNotMatch(source, /\.statsline\{[^}]*white-space:nowrap/);
});

// ---- 2.17.0: the hidden worker closes itself when the work is done -----------
// Ezur: "cuando termine cierre las pestañas de busquedas silenciosas ... para
// que no se queden consumiendo". Every exit path (finish, stop, pause/captcha,
// Daily set done) clears the worker timers and closes the hidden window.

test('2.17.0: every exit path of the hidden worker shuts it down', () => {
  assert.match(source, /closeRequested: 0,/, 'the close request survives reloads in the shared state');
  assert.match(source, /function shutdownWorker\(\)/);
  assert.match(source, /function clearEngineTimers\(\)/);
  assert.match(source, /runDoneText\(totalDone\(\), totalPlanned\(\), stats\.today\)\);\s*\/\/ 2\.17\.0: the batch is done[^\n]*\n\s*if \(workerHere\) shutdownWorker\(\);/); // finishRun
  assert.match(source, /Paused: verification page detected[^\n]*\n\s*\/\/ 2\.17\.0: a failed\/paused run never leaves[^\n]*\n\s*if \(workerHere\) shutdownWorker\(\);/); // pauseRun
  assert.match(source, /if \(workerHere\) shutdownWorker\(\); else save\(\);/); // stopRun
  assert.match(source, /\/\/ 2\.17\.0: shutdownWorker clears every timer and closes it for real\.\s*shutdownWorker\(\);/); // daily set done
  assert.match(source, /msg\.type === 'closed'/);
  assert.match(source, /state\.closeRequested = 0;\s*closeWorkTab\(\);/);
  assert.match(source, /if \(state\.closeRequested\) \{\s*closeWorkTab\(\);\s*state\.closeRequested = 0;/);
  assert.match(source, /wdOpenTimer = setInterval\(/);
  assert.match(source, /autoTimer = setInterval\(/);
});

test('2.17.0: shutdownWorker clears every timer, saves the closed state and closes the window', () => {
  const f = fnOf(['clearEngineTimers', 'clearWorkMarks', 'shutdownWorker']);
  // simpler: wrap the extracted source in a closure with mutable locals
  const make = new Function('hooks', `
    const ROOT_KEY = 'ra_state';
    const WORK_NAME = 'rewards_automator_work';
    let timer = { id: 'timer' }, wdTimer = { id: 'wd' }, statsTimer = { id: 'stats' }, wdOpenTimer = { id: 'open' }, autoTimer = { id: 'auto' };
    let activityToken = 0;
    let workerShut = false;
    const state = { workTab: true, dailyOnly: false, pending: { q: 'x' }, pendingSince: 1, nextAt: 5, workTabPing: 7, closeRequested: 0 };
    const clearInterval = (h) => hooks.cleared.push(h.id);
    const save = () => { hooks.saved.push(JSON.parse(JSON.stringify(state))); GM_setValue('ra_state_ping', state.workTabPing || 0); };
    const GM_setValue = (k, v) => { hooks.gm[k] = v; };
    class BroadcastChannel { constructor(n) { hooks.bcName = n; } postMessage(m) { hooks.posted.push(m); } close() { hooks.bcClosed = true; } }
    const window = { closed: false, name: WORK_NAME, close() { hooks.closed += 1; } };
    const location = { replace(u) { hooks.replaced = u; } };
    const document = { hidden: true };
    const isWorkTab = () => true;
    const sessionStorage = { removeItem(k) { hooks.removed.push(k); } };
    const setTimeout = (cb, ms) => { hooks.timeouts.push(ms); cb(); };
    ${f.src}
    return { shutdownWorker, clearEngineTimers, state, get shut() { return workerShut; }, get token() { return activityToken; } };
  `);
  const hooks = { cleared: [], saved: [], posted: [], gm: {}, closed: 0, timeouts: [], removed: [] };
  const api = make(hooks);
  api.shutdownWorker();
  assert.deepEqual(hooks.cleared.sort(), ['auto', 'open', 'stats', 'timer', 'wd'], 'all five worker intervals are cleared');
  assert.equal(hooks.closed, 1, 'window.close() is called');
  assert.equal(hooks.gm.ra_state_ping, 0, 'the ping key is reset so the dashboard does not think the worker is alive');
  assert.equal(hooks.bcName, 'rewards-automator');
  assert.equal(hooks.posted.length, 1);
  assert.equal(hooks.posted[0].type, 'closed');
  assert.equal(hooks.bcClosed, true);
  assert.equal(api.state.workTab, false);
  assert.equal(api.state.dailyOnly, false);
  assert.equal(api.state.pending, null);
  assert.equal(api.state.pendingSince, 0);
  assert.equal(api.state.nextAt, 0);
  assert.equal(api.state.workTabPing, 0);
  assert.ok(api.state.closeRequested > 0);
  assert.equal(api.token, 1, 'the activity scroller is cancelled (token moves on)');
  assert.equal(hooks.saved.length, 1);
  assert.equal(hooks.replaced, 'about:blank', 'a browser that refuses window.close() gets a blank page, no Bing document left');
  assert.deepEqual(hooks.removed.sort(), ['ra_frame_runner', 'ra_work'], '2.63.0: the work tab marks are cleared');
  api.shutdownWorker();
  assert.equal(hooks.closed, 1, 'a second call is a no-op');
  assert.equal(hooks.saved.length, 1);
});

test('2.17.0: a refused window.close() leaves the page blank and the dashboard closes the handle', () => {
  const f = fnOf(['clearEngineTimers', 'clearWorkMarks', 'shutdownWorker']);
  const src = f.src;
  const hooks = { cleared: [], saved: [], posted: [], gm: {}, closed: 0, timeouts: [], removed: [] };
  const make = new Function('hooks', `
    const ROOT_KEY = 'ra_state';
    const WORK_NAME = 'rewards_automator_work';
    let timer = null, wdTimer = null, statsTimer = null, wdOpenTimer = null, autoTimer = null;
    let activityToken = 0; let workerShut = false;
    const state = { workTab: true, workTabPing: 9, closeRequested: 0 };
    const save = () => {};
    const GM_setValue = () => {};
    const window = { closed: true, name: WORK_NAME, close() { hooks.closed += 1; } };
    const location = { replace(u) { hooks.replaced = u; } };
    const document = { hidden: true };
    const isWorkTab = () => true;
    const sessionStorage = { removeItem(k) { hooks.removed.push(k); } };
    const setTimeout = (cb) => { hooks.ran = true; cb(); };
    ${src}
    return { shutdownWorker };
  `);
  make(hooks).shutdownWorker();
  assert.equal(hooks.ran, true);
  assert.equal(hooks.replaced, undefined, 'an already closed window is not navigated');
});

test('2.17.0: export/import of panel settings round-trips and rejects garbage', () => {
  const grab = (name, params) => {
    const m = source.match(new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}'));
    assert.ok(m, 'missing ' + name);
    return new Function(m[0] + '\nreturn ' + name + ';')();
  };
  const settingsSnapshot = grab('settingsSnapshot');
  const settingsFromJson = grab('settingsFromJson');
  const snap = settingsSnapshot({ left: 12.6, top: -4 }, 'advanced', { kind: 'custom', id: 'x', title: '  Game  Pass  ', points: 15000.4 });
  assert.deepEqual(snap, { v: 1, ui: 'advanced', pos: { left: 13, top: -4 }, goal: { kind: 'custom', id: 'x', title: 'Game Pass', points: 15000 } });
  const back = settingsFromJson(JSON.stringify(snap));
  assert.deepEqual(back, { ui: 'advanced', pos: { left: 13, top: -4 }, goal: { kind: 'custom', id: 'x', title: 'Game Pass', points: 15000 } });
  assert.equal(settingsFromJson('not json'), null);
  assert.equal(settingsFromJson('[1,2]'), null);
  assert.equal(settingsFromJson('{"ui":"weird","pos":{"left":"x"}}').ui, 'simple');
  assert.equal(settingsFromJson('{"ui":"weird","pos":{"left":"x"}}').pos, null);
  assert.equal(settingsSnapshot(null, 'advanced', null).pos, null);
  // 2.22.0: the footer export/import buttons and the icon row are gone from the panel; the helpers stay for old codes.
  assert.doesNotMatch(source, /title: 'Copy a settings code/);
  assert.doesNotMatch(source, /class: 'socials'/);
  assert.match(source, /settingsFromJson/);
});

test('2.17.0: searches left in the tab title is advanced-only, off by default, and strips stale prefixes', () => {
  assert.match(source, /tabTitle: false,     \/\/ 2\.17\.0/);
  assert.match(source, /class: 'autoday tabtitle'/);
  assert.match(source, /document\.title = left \+ ' · ' \+ base/);
  assert.match(source, /replace\(\/\^\\d\+ · \/, ''\)/);
  // The toggle lives in the Advanced grid and is hidden in Simple via the .autoday rule.
  assert.match(source, /\.card\[data-ui="simple"\][^']*\.autoday/);
});


// ---- 2.19.0: rewards.microsoft.com host, live page numbers, modal claim ----

test('2.19.0: every rewards host check accepts rewards.microsoft.com and follows the tab host', () => {
  assert.match(source, /@match\s+https:\/\/rewards\.microsoft\.com\/\*/);
  assert.match(source, /@connect\s+rewards\.microsoft\.com/);
  assert.match(source, /const REWARDS_HOST = \/\(\^\|\\\.\)\(rewards\\\.bing\\\.com\|rewards\\\.microsoft\\\.com\)\$\/i;/);
  const f = fnOf(['onRewardsHost', 'rewardsBase', 'rewardsApiUrl']);
  const fn = new Function('location', 'REWARDS_HOST', 'onRewardsHost', 'rewardsBase', 'rewardsApiUrl', f.src + '\nreturn { onRewardsHost: onRewardsHost, rewardsBase: rewardsBase, rewardsApiUrl: rewardsApiUrl };');
  const api = fn({ hostname: 'rewards.microsoft.com' }, /(^|\.)(rewards\.bing\.com|rewards\.microsoft\.com)$/i);
  assert.equal(api.onRewardsHost(), true);
  assert.equal(api.rewardsBase(), 'https://rewards.microsoft.com');
  assert.equal(api.rewardsApiUrl(), 'https://rewards.microsoft.com/api/getuserinfo?type=1&X-Requested-With=XMLHttpRequest');
  const api2 = fn({ hostname: 'rewards.bing.com' }, /(^|\.)(rewards\.bing\.com|rewards\.microsoft\.com)$/i);
  assert.equal(api2.rewardsBase(), 'https://rewards.bing.com');
  assert.equal(fn({ hostname: 'www.bing.com' }, /(^|\.)(rewards\.bing\.com|rewards\.microsoft\.com)$/i).onRewardsHost(), false);
  assert.doesNotMatch(source, /url: 'https:\/\/rewards\.bing\.com\/'/);
  assert.doesNotMatch(source, /url: REWARDS_API/);
});

test('2.19.0: parseRewardsText reads Ezur\'s real dashboard numbers from the page text', () => {
  const f = fnOf(['toInt', 'parseRewardsText']);
  const fn = new Function(f.src + '\nreturn parseRewardsText;')();
  const text = [
    'Rewards', 'Available points', '4,736',
    "Today's points", '125',
    'Daily streak', '105 days',
    'Bing search', '100/100', '(20 of 20)',
    'Daily set', '3/3',
    'Ready to claim', '10',
    'This month', '4,736', 'This year', '42,530', 'Lifetime', '97,421',
    'Explore on Bing', 'Pending', 'Level up activities', 'Pending'
  ].join('\n');
  assert.deepEqual(fn(text), {
    points: 4736, today: 125, streak: 105, desktop: 100, desktopMax: 100, desktopPoints: 100, desktopPointsMax: 100, searches: 20, searchesMax: 20,
    dailySet: 3, dailySetMax: 3, dailySetDone: 3, claimable: 10, month: 4736, year: 42530, lifetime: 97421,
    explore: true, levelUp: true, activities: ['Explore on Bing', 'Level up activities']
  });
  // inline layout: "Today's points 125" on one line, "Daily set 3/3", "Available points 8,671"
  assert.deepEqual(fn("Available points 8,671\nToday's points 120\nDaily set 3/3\nBing search 60/100 (10 de 20)\nThis month 12,345\nThis year 98,765\nLifetime 123,456"), {
    points: 8671, today: 120, dailySet: 3, dailySetMax: 3, dailySetDone: 3, desktop: 60, desktopMax: 100, desktopPoints: 60, desktopPointsMax: 100, searches: 10, searchesMax: 20, month: 12345, year: 98765, lifetime: 123456, explore: false, levelUp: false, activities: []
  });
  // nothing on the page: nothing invented
  assert.deepEqual(fn('nothing here'), { explore: false, levelUp: false, activities: [] });
  assert.equal(fn('Daily streak 0 days').streak, 0);
  assert.equal(fn('Ready to claim 0').claimable, 0);
});

test('2.19.0: claimTargetNodes finds the Claim points button inside the open modal, never the trigger', () => {
  const f = fnOf(['claimTargetNodes', 'claimModalNode', 'isVisible', 'claimCtaNode']);
  const buttons = 'button, [role="button"], [data-rac], [data-react-aria-pressable="true"], div[class*="bg-rewardsBgAlpha1"], a[class*="bg-rewardsBgAlpha1"], input[type="button"], input[type="submit"]';
  const labelRe = /(ready to claim)/i;
  const ctaRe = /^(claim|reclamar|réclamer|claim points)\b/i;
  const modal = { getBoundingClientRect: () => ({ width: 400, height: 300 }), closest: () => null };
  const el = (props) => Object.assign({ textContent: '', disabled: false, children: [], getAttribute: () => null, hasAttribute: () => false, getBoundingClientRect: () => ({ width: 100, height: 30 }), closest: () => null }, props);
  const trigger = el({ tagName: 'BUTTON', textContent: 'Ready to claim 10', getAttribute: (k) => (k === 'aria-expanded' ? 'true' : null), hasAttribute: (k) => k === 'aria-expanded', closest: (sel) => (/aria-expanded|button|role|data-rac/.test(sel) ? trigger : null) });
  const header = el({ textContent: 'Claim points', getAttribute: (k) => (k === 'aria-expanded' ? 'false' : null), hasAttribute: (k) => k === 'aria-expanded' });
  const modalBtn = el({ tagName: 'BUTTON', textContent: 'Claim points', getAttribute: () => null, closest: (sel) => (/dialog|alertdialog|aria-modal/.test(sel) ? modal : null), contains: (n) => n === modalBtn });
  modal.contains = (n) => n === modalBtn;
  const labelHolder = el({ textContent: 'Claim', querySelector: (sel) => (sel === 'img[alt]' ? { getAttribute: () => 'Ready to claim' } : null) });
  const offBtn = el({ textContent: 'Claim', disabled: true });
  const doc = {
    querySelectorAll: (sel) => {
      if (sel === buttons) return [trigger, header, modalBtn, labelHolder, offBtn];
      if (/role="dialog"/.test(sel)) return [modal];
      if (sel === 'img[alt], [aria-label]') return [];
      return [];
    },
  };
  const api = new Function('CLAIM_LABEL', 'CLAIM_CTA', 'PRESSABLE', f.src + '\nreturn { claimTargetNodes: claimTargetNodes, claimModalNode: claimModalNode, isVisible: isVisible };')(labelRe, ctaRe, buttons);
  assert.equal(api.claimModalNode(doc), modal);
  assert.deepEqual(api.claimTargetNodes(doc), [modalBtn], 'only the modal Claim points button: the trigger, the card header, label holders and disabled buttons stay out');
  // no modal: plain Claim button outside still found, trigger still skipped
  const plain = el({ textContent: 'Claim' });
  const doc2 = { querySelectorAll: (sel) => (sel === buttons ? [trigger, plain] : []) };
  assert.deepEqual(api.claimTargetNodes(doc2), [plain]);
});

test('2.19.0: the claim waits for Pending to clear, retries the CTA and opens the panel only once', () => {
  assert.match(source, /function pagePending\(doc\)/);
  assert.match(source, /return \/\\bpending\\b\|\\bpendiente\\b\|claim in progress\|request in progress\|submitting\|processing your\/i\.test\(txt\);/);
  assert.match(source, /run\.rounds - run\.lastOpenRound >= 6/);
  assert.match(source, /run\.rounds - run\.lastClickRound >= 3 \|\| run\.clicks === 0/);
  assert.match(source, /run\.clicks < 6/);
  assert.match(source, /if \(run\.clicks > 0 && !pend && nowReady === 0\) \{ finish\(run\.clicks\); return; \}/);
  // setInterval refresh: stats are re-read every 5 s and on the first paint without pressing Start
  assert.match(source, /statsTimer = setInterval\(function \(\) \{ refreshStats\(false\); \}, 5000\);/);
  assert.match(source, /setTimeout\(function \(\) \{ refreshStats\(true\); \}, 800\);/);
});

test('2.19.0: live page numbers win over cached API values and the panel shows the real counter breakdown', () => {
  const f0 = fnOf(['pointsPerSearchOf', 'mergeStats', 'statsLine', 'searchesLeft']);
  let now = 1000;
  const api = new Function('stats', 'Date', 'pageStats', 'pageStatsAt', 'claimClickedAt', 'mergeStats', 'statsLine', 'searchesLeft', 'const POINTS_PER_SEARCH = 5;\nconst liveAt = {};\n' + f0.src + '\nreturn { mergeStats: mergeStats, statsLine: statsLine, seeds: { s: stats, get pageStats(){ return pageStats; }, set pageStats(v){ pageStats = v; }, get pageStatsAt(){ return pageStatsAt; }, set pageStatsAt(v){ pageStatsAt = v; } } };');
  const g = { pageStats: null, pageStatsAt: 0 };
  const api2 = api({ points: null, today: null, lifetime: null, desktop: null, desktopMax: null, mobile: null, mobileMax: null, offers: null, streak: null, claimable: null, signedIn: null, at: 0, source: '' }, { now: () => now }, g, 0, -1000000);
  api2.seeds.pageStats = null;
  // simulate the page merge then a cached API answer with the old numbers
  const st = api2.seeds.s;
  const pg = { points: 4736, today: 125, streak: 105, desktop: 100, desktopMax: 100, dailySet: 3, dailySetMax: 3, searches: 20, searchesMax: 20, claimable: 10, month: 4736, year: 42530, lifetime: 97421 };
  api2.mergeStats(pg, 'page');
  api2.seeds.pageStats = pg;
  api2.seeds.pageStatsAt = 1000;
  assert.equal(st.points, 4736);
  // a later API answer with stale points must not overwrite the page
  api2.mergeStats({ points: 8671, claimable: 10, lifetime: 97421 }, 'api');
  assert.equal(st.points, 4736, 'page value kept over stale API value');
  assert.deepEqual(
    { points: st.points, today: st.today, streak: st.streak, daily: st.dailySet + '/' + st.dailySetMax, searches: st.searches + ' of ' + st.searchesMax, ready: st.claimable, month: st.month, year: st.year, lifetime: st.lifetime },
    { points: 4736, today: 125, streak: 105, daily: '3/3', searches: '20 of 20', ready: 10, month: 4736, year: 42530, lifetime: 97421 }
  );
  assert.match(api2.statsLine(st), /daily set 3\/3/);
  assert.match(api2.statsLine(st), /streak 105/);
  assert.match(api2.statsLine(st), /20 of 20 searches/);
  assert.match(source, /if \(stats\.month != null\) parts\.push\('month ' \+ fmtPts\(stats\.month\)\);/);
  assert.match(source, /if \(stats\.year != null\) parts\.push\('year ' \+ fmtPts\(stats\.year\)\);/);
});

// ---- 2.20.0: route-modal claim (?modal=pointsclaim) + React Aria overlay ----
test('2.20.0: claim modal is found through React Aria overlay/underlay too and Pending covers "claim in progress"', () => {
  const f = fnOf(['claimTargetNodes', 'claimModalNode', 'isVisible', 'claimCtaNode']);
  const buttons = 'button';
  const labelRe = /(ready to claim)/i;
  const ctaRe = /^(claim|claim points)\b/i;
  const innerDialog = { getBoundingClientRect: () => ({ width: 400, height: 300 }), matches: () => false, closest: () => null };
  const overlay = {
    getBoundingClientRect: () => ({ width: 1200, height: 800 }),
    matches: (sel) => /react-aria-ModalOverlay/.test(sel),
    querySelector: () => innerDialog,
    closest: () => null,
  };
  const innerBtn = { textContent: 'Claim points', disabled: false, hasAttribute: () => false, getAttribute: () => null, getBoundingClientRect: () => ({ width: 120, height: 32 }), closest: (sel) => (/dialog|alertdialog|aria-modal/.test(sel) ? innerDialog : null), querySelector: () => null };
  const doc = {
    querySelectorAll: (sel) => {
      if (sel === buttons) return [innerBtn];
      if (/react-aria-ModalOverlay/.test(sel)) return [overlay];
      return [];
    },
  };
  const api = new Function('CLAIM_LABEL', 'CLAIM_CTA', 'PRESSABLE', f.src + '\nreturn { claimTargetNodes: claimTargetNodes, claimModalNode: claimModalNode, isVisible: isVisible };')(labelRe, ctaRe, buttons);
  assert.equal(api.claimModalNode(doc), innerDialog, 'overlay resolves to the dialog inside it');
  assert.deepEqual(api.claimTargetNodes(doc), [innerBtn]);
  assert.match(source, /\.react-aria-ModalOverlay/);
  assert.match(source, /\.react-aria-Popover\[data-trigger="DialogTrigger"\]/);
  assert.match(source, /div\[data-testid="underlay"\]/);
  assert.match(source, /claim in progress\|request in progress/);
});

test('2.20.0: route modal ?modal=pointsclaim is the fallback when the opener does not open a dialog, and is cleaned after the claim', () => {
  const f = fnOf(['claimRouteUrl', 'cleanClaimRoute']);
  let href = 'https://rewards.microsoft.com/dashboard?ref=abc#top';
  let replaced = null;
  const loc = { get href() { return href; }, set href(v) { href = v; } };
  const hist = { state: { k: 1 }, replaceState: (st, t, url) => { replaced = url; } };
  const api = new Function('URL', 'location', 'history', f.src + '\nreturn { claimRouteUrl: claimRouteUrl, cleanClaimRoute: cleanClaimRoute };')(URL, loc, hist);
  assert.equal(api.claimRouteUrl(href), 'https://rewards.microsoft.com/dashboard?ref=abc&modal=pointsclaim#top');
  assert.equal(api.claimRouteUrl('https://rewards.bing.com/'), 'https://rewards.bing.com/?modal=pointsclaim');
  assert.equal(api.claimRouteUrl('not a url'), '');
  href = 'https://rewards.microsoft.com/dashboard?ref=abc&modal=pointsclaim#top';
  assert.equal(api.cleanClaimRoute(), true);
  assert.equal(replaced, '/dashboard?ref=abc#top');
  href = 'https://rewards.microsoft.com/dashboard';
  assert.equal(api.cleanClaimRoute(), false, 'no route param, nothing to clean');
  // the step() wires the fallback after a second failed opener and bails to the URL
  assert.match(source, /if \(run\.opens >= 2 && !run\.routed && onRewardsHost\(\)\) \{/);
  assert.match(source, /run\.routed = true; claimNote = 'opening claim modal\\u2026'; render\(\); location\.assign\(target\); return;/);
  assert.match(source, /try \{ cleanClaimRoute\(\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
});

test('2.20.0: parseRewardsText reads "Available 9,671" without the word points and keeps all live numbers', () => {
  const f = fnOf(['toInt', 'parseRewardsText']);
  const fn = new Function(f.src + '\nreturn parseRewardsText;')();
  const t = "Available 9,671\nReady to claim 10\nToday's points 125\nDaily streak 105\nBing search 100/100\n(20 of 20)\nDaily set 3/3\nThis month 4,736\nThis year 42,530\nLifetime 97,421\nExplore on Bing\nEarn 10 points\nPending\nLevel up activities\nEarn 5 points";
  const p = fn(t);
  assert.equal(p.points, 9671);
  assert.equal(p.claimable, 10);
  assert.equal(p.today, 125);
  assert.equal(p.streak, 105);
  assert.equal(p.desktop, 100); assert.equal(p.desktopMax, 100);
  assert.equal(p.searches, 20); assert.equal(p.searchesMax, 20);
  assert.equal(p.dailySet, 3); assert.equal(p.dailySetMax, 3);
  assert.equal(p.month, 4736); assert.equal(p.year, 42530); assert.equal(p.lifetime, 97421);
  assert.equal(p.explore, true);
  assert.equal(p.levelUp, true);
});

// ---- 2.21.0: any Claim control inside the open dialog, Pending wording, CORS-safe download fallbacks ----
test('2.21.0: claimTargetNodes accepts a Claim control inside the dialog that does not start with "claim" (e.g. "Claim points (+10)") and skips Pending/Claimed/Close', () => {
  const f = fnOf(['claimTargetNodes', 'claimModalNode', 'isVisible', 'claimCtaNode']);
  const buttons = 'button, [role="button"], [data-rac]';
  const labelRe = /(ready to claim)/i;
  const ctaRe = /^(claim|reclamar|réclamer|claim points)\b/i;
  const modal = { getBoundingClientRect: () => ({ width: 400, height: 300 }), closest: () => null };
  const el = (props) => Object.assign({ textContent: '', disabled: false, children: [], getAttribute: () => null, hasAttribute: () => false, getBoundingClientRect: () => ({ width: 100, height: 30 }), closest: () => null }, props);
  const wrap = el({ tagName: 'SPAN', textContent: 'Claim points (+10)', closest: (sel) => (/button/.test(sel) ? realBtn : /dialog|alertdialog|aria-modal/.test(sel) ? modal : null) });
  const realBtn = el({ tagName: 'BUTTON', textContent: 'Claim points (+10)', getAttribute: (k) => (k === 'aria-expanded' ? 'false' : null), hasAttribute: (k) => k === 'aria-expanded', closest: (sel) => (/dialog|alertdialog|aria-modal/.test(sel) ? modal : null), contains: (n) => n === wrap });
  const pending = el({ tagName: 'BUTTON', textContent: 'Pending', closest: (sel) => (/dialog|alertdialog|aria-modal/.test(sel) ? modal : null) });
  const claimed = el({ tagName: 'BUTTON', textContent: 'Claimed', closest: (sel) => (/dialog|alertdialog|aria-modal/.test(sel) ? modal : null) });
  const close = el({ tagName: 'BUTTON', textContent: 'Close', closest: (sel) => (/dialog|alertdialog|aria-modal/.test(sel) ? modal : null) });
  modal.contains = (n) => [wrap, realBtn, pending, claimed, close].indexOf(n) >= 0;
  const doc = {
    querySelectorAll: (sel) => {
      if (sel === buttons) return [wrap, pending, claimed, close];
      if (/aria-modal|role="dialog"/.test(sel)) return [modal];
      if (sel === 'img[alt], [aria-label]') return [];
      return [];
    },
  };
  const api = new Function('CLAIM_LABEL', 'CLAIM_CTA', 'PRESSABLE', f.src + '\nreturn { claimTargetNodes: claimTargetNodes };')(labelRe, ctaRe, buttons);
  const got = api.claimTargetNodes(doc);
  assert.equal(got.length, 1, 'only the real Claim control');
  assert.equal(got[0], realBtn, 'a child span inside the dialog resolves up to its button');
  assert.match(source, /const badText = \/\\b\(claimed\|pending\|close\|cancel\|not now\|maybe later\|terms\|learn more\|privacy\|dismiss\)\\b\/i;/);
  assert.match(source, /const up = node\.closest\('button, \[role="button"\], \[data-rac\], a'\);/);
  assert.match(source, /if \(clicked <= 0 && pendingAtFinish\) claimNote = 'claim pending\\u2026';/);
  assert.match(source, /const pendingAtFinish = pagePending\(document\);/);
});

test('2.21.0: download falls back to raw.githubusercontent.com when the release asset fails, and checksums fall back to raw tag SHA256SUMS.txt', () => {
  assert.match(source, /const UPDATE_RAW_BASE = 'https:\/\/raw\.githubusercontent\.com\/ezurinho\/rewards-automator\/';/);
  const start = source.indexOf('function startUpdateDownload(target) {');
  const block = source.slice(start, source.indexOf('function shortNoteOf(body) {', start));
  assert.ok(block.indexOf('fetchTextRetry(sumsUrl, 3') > 0 && block.indexOf('fetchTextRetry(sumsUrl, 3') < block.indexOf('rawTagUrl(latest'));
  assert.match(block, /const accept = function \(ok2, buf, err\) \{[\s\S]*fetchBufferRetry\(rawUrl[\s\S]*fetchBufferRetry\(asset, 3, function \(got, total\) \{/);
  assert.match(block, /if \(ok2 && buf\) \{ finalize\(buf, want, asset\); return; \}/);
  assert.match(block, /const rawScript = rawTagUrl\(latest, 'rewards-automator\.user\.js'\);/);
  assert.match(block, /const rawSums = rawTagUrl\(latest, 'SHA256SUMS\.txt'\);/);
  assert.match(block, /const rawUrl = rawScript \+ '\?t=' \+ Date\.now\(\);/);
  assert.match(block, /fetchBufferRetry\(rawUrl, 2, function \(\) \{\}, function \(ok3, buf3\) \{[\s\S]*fetchTextRetry\(rawSums \+ '\?t=' \+ Date\.now\(\), 2, function \(ok4, text4\) \{[\s\S]*finalize\(buf3, rawWant, rawUrl\);/);
  assert.doesNotMatch(block, /finalize\(buf3, ''\)/, 'raw fallback is verified against the tag SHA256SUMS.txt too');
  assert.doesNotMatch(block, /UPDATE_RAW\.replace|UPDATE_SUMS_RAW/, 'no mutable main URL in the download path');
});

test('2.21.0: update check runs by itself on open, every 10 minutes and on focus/visibility', () => {
  assert.match(source, /const UPDATE_EVERY_MS = 10 \* 60 \* 1000;/);
  assert.match(source, /now - updateCheckedAt < UPDATE_EVERY_MS\) return;/);
  assert.match(source, /window\.addEventListener\('focus', function \(\) \{ checkUpdate\(false\); \}\);/);
  assert.match(source, /if \(!document\.hidden\) \{ tick\(\); refreshStats\(false\); checkUpdate\(false\); \}/);
  assert.match(source, /updateTimer = setInterval\(function \(\) \{ checkUpdate\(false\); \}, UPDATE_EVERY_MS\);/);
  assert.match(source, /setTimeout\(function \(\) \{ checkUpdate\(false\); \}, 1500\);/);
});
// ---- 2.22.0: every goal on the page, today's plan, Daily set items, clean panel, auto settings ----

test('2.22.0: parseGoalsFromText reads every goal card on the dashboard with progress, points and status', () => {
  const f = fnOf(['goalStatusOf', 'goalFromCardText', 'parseGoalsFromText']);
  const defs = source.match(/const GOAL_DEFS = \[[\s\S]*?\];/)[0];
  const fn = new Function(defs + '\n' + f.src + '\nreturn { parseGoalsFromText: parseGoalsFromText, goalFromCardText: goalFromCardText };')();
  const text = [
    "Available points", "9,671", "Today's points", "125", "Daily streak", "105",
    "Bing search 100/100", "(20 of 20)", "Daily set 3/3", "This month 4,736", "This year 42,530", "Lifetime 97,421", "Ready to claim 10",
    "Bing Star", "Earn 50 pts", "1/3", "Pending",
    "Monthly level-up", "Level 2", "0/1", "Earn 100 pts", "Pending",
    "Default search", "Set Bing as default", "Pending", "+100 pts",
    "Explore on Bing", "Pending", "Earn 15 pts"
  ].join('\n');
  const goals = fn.parseGoalsFromText(text);
  const by = Object.fromEntries(goals.map((g) => [g.id, g]));
  assert.equal(goals.length, 5, 'Daily set, Bing Star, Monthly level-up, Default search, Explore on Bing');
  assert.deepEqual(by['bing-star'], { id: 'bing-star', title: 'Bing Star', points: 50, progress: { done: 1, max: 3 }, status: 'pending' });
  assert.deepEqual(by['monthly-level'].progress, { done: 0, max: 1 });
  assert.equal(by['monthly-level'].points, 100);
  assert.equal(by['default-search'].points, 100);
  assert.equal(by['default-search'].status, 'pending');
  assert.deepEqual(by['daily-set'].progress, { done: 3, max: 3 });
  assert.equal(by['daily-set'].status, 'done', '3/3 is done even with the counters right after it in the page text');
  assert.equal(by['explore-bing'].points, 15);
  assert.equal(by['explore-bing'].status, 'pending');
  const g = fn.goalFromCardText('Play a game Earn 30 pts 0/1 Pending');
  assert.equal(g.id, 'play-a-game');
  assert.equal(g.points, 30);
  assert.deepEqual(g.progress, { done: 0, max: 1 });
  assert.equal(g.status, 'pending');
  assert.equal(fn.goalFromCardText('Complete 2 searches +10 pts 2/2 Completed').status, 'done');
  assert.equal(fn.goalFromCardText('Available points'), null);
  assert.equal(fn.goalFromCardText(''), null);
});

test('2.22.0: planActions computes today left from live numbers only and never invents a step', () => {
  const f = fnOf(['pointsPerSearchOf', 'searchesLeft', 'fmtPts', 'searchPointsLeft', 'goalStatusOf', 'goalFromCardText', 'parseGoalsFromText', 'goalsForDisplay', 'planActions', 'dailySetItems']);
  const defs = source.match(/const GOAL_DEFS = \[[\s\S]*?\];/)[0];
  const fn = new Function(defs + '\nconst POINTS_PER_SEARCH = 5;\n' + f.src + '\nreturn { planActions: planActions, goalsForDisplay: goalsForDisplay, dailySetItems: dailySetItems };')();
  const goals = [
    { id: 'bing-star', title: 'Bing Star', points: 50, progress: { done: 1, max: 3 }, status: 'pending' },
    { id: 'default-search', title: 'Default search', points: 100, progress: null, status: 'pending' },
    { id: 'daily-set', title: 'Daily set', points: null, progress: { done: 1, max: 3 }, status: 'pending' }
  ];
  const plan = fn.planActions({ signedIn: true, points: 9671, desktop: 0, desktopMax: 25, mobile: null, mobileMax: null, dailySetDone: 1, dailySetMax: 3, claimable: 10, goals: goals });
  assert.equal(plan.searches, 5);
  assert.equal(plan.dailySet, 2);
  assert.equal(plan.claim, 10);
  assert.equal(plan.pointsLeft, 25);
  assert.equal(plan.text, '25 pts left · 5 searches · 2 daily set cards · claim 10 pts · Bing Star, Default search');
  const done = fn.planActions({ signedIn: true, points: 9671, desktop: 20, desktopMax: 20, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [] });
  assert.equal(done.text, 'all done for today');
  assert.deepEqual(done.steps, []);
  assert.equal(fn.planActions({ signedIn: false }).text, '');
  assert.equal(fn.planActions({ signedIn: null }).text, 'reading live numbers…');
  const shown = fn.goalsForDisplay({ goals: [goals[0]], dailySetDone: 2, dailySetMax: 3 });
  assert.equal(shown[0].id, 'daily-set');
  assert.deepEqual(shown[0].progress, { done: 2, max: 3 });
  assert.equal(shown[0].status, 'pending');
  assert.equal(goals[0].progress.done, 1, 'input goal is not mutated');
  assert.equal(fn.goalsForDisplay({ goals: [], dailySetDone: 3, dailySetMax: 3 })[0].status, 'done');
  const items = fn.dailySetItems([{ id: 'warpspeed-quiz', title: 'Warpspeed quiz', points: 30 }, { id: 'daily-poll', title: 'Daily poll', points: 10 }, { id: 'daily-poll', title: 'dup' }], ['warpspeed-quiz']);
  assert.equal(items.length, 2);
  assert.equal(items[0].done, true);
  assert.equal(items[1].done, false);
});

test('2.22.0: applySavedSettings puts every stored setting in force at open', () => {
  const f = fnOf(['applySavedSettings']);
  const saved = { mode: 'mobile', desktopCount: 2, mobileCount: 3, minMs: 6000, maxMs: 9000, autoDaily: false, tabTitle: true };
  const fn = new Function('loadState', f.src + '\nreturn applySavedSettings;')(() => JSON.parse(JSON.stringify(saved)));
  const st = { mode: 'both', desktopCount: 5, mobileCount: 0, minMs: 8000, maxMs: 16000, autoDaily: true, tabTitle: false, running: false };
  const out = fn(st);
  assert.equal(out, st);
  assert.equal(st.mode, 'mobile');
  assert.equal(st.desktopCount, 2);
  assert.equal(st.mobileCount, 3);
  assert.equal(st.minMs, 6000);
  assert.equal(st.maxMs, 9000);
  assert.equal(st.autoDaily, false);
  assert.equal(st.tabTitle, true);
  assert.equal(st.running, false, 'applying settings never starts a run by itself');
  assert.equal(fn(null), null);
});

test('2.22.0: claimTargetNodes accepts a numeric CTA inside the claim dialog and rejects Close/terms', () => {
  const f = fnOf(['claimTargetNodes', 'claimModalNode', 'isVisible', 'claimCtaNode']);
  const buttons = 'button, [role="button"], [data-rac]';
  const labelRe = /(ready to claim)/i;
  const ctaRe = /^(claim|reclamar|réclamer|claim points)\b/i;
  const modal = { getBoundingClientRect: () => ({ width: 400, height: 300 }), closest: () => null, textContent: 'Claim points Pending First search of the day - December 2026' };
  const el = (props) => Object.assign({ textContent: '', disabled: false, children: [], getAttribute: () => null, hasAttribute: () => false, getBoundingClientRect: () => ({ width: 100, height: 30 }), closest: () => null }, props);
  const inModal = (sel) => (/dialog|alertdialog|aria-modal/.test(sel) ? modal : null);
  const plus = el({ tagName: 'BUTTON', textContent: '+10', closest: inModal });
  const details = el({ tagName: 'BUTTON', textContent: 'Details', closest: inModal });
  const x = el({ tagName: 'BUTTON', textContent: '×', closest: inModal });
  const terms = el({ tagName: 'BUTTON', textContent: 'Terms', closest: inModal });
  const outsideClaim = el({ tagName: 'BUTTON', textContent: 'Claim', closest: () => null, getAttribute: (k) => (k === 'aria-expanded' ? 'false' : null), hasAttribute: (k) => k === 'aria-expanded' });
  modal.contains = (n) => [plus, details, x, terms].indexOf(n) >= 0;
  const doc = {
    querySelectorAll: (sel) => {
      if (sel === buttons) return [plus, details, x, terms, outsideClaim];
      if (/aria-modal|role="dialog"/.test(sel)) return [modal];
      return [];
    },
  };
  const api = new Function('CLAIM_LABEL', 'CLAIM_CTA', 'PRESSABLE', f.src + '\nreturn { claimTargetNodes: claimTargetNodes };')(labelRe, ctaRe, buttons);
  const got = api.claimTargetNodes(doc);
  assert.deepEqual(got, [plus], 'only the numeric CTA inside the claim dialog');
});

test('2.22.0: clean footer without export/import or icon row, live today section, auto start once a day', () => {
  assert.match(source, /class: 'today', 'aria-label': 'Today'/);
  assert.match(source, /class: 'plan-line'/);
  assert.match(source, /class: 'daily-items'/);
  assert.match(source, /class: 'goals-list'/);
  assert.match(source, /function paintToday\(\)/);
  assert.match(source, /paintToday\(\);\s*paintGoal\(\);\s*paintUpdate\(\);/);
  assert.match(source, /applySavedSettings\(state\);/);
  assert.match(source, /function autoStartDue\(now, host\)/);
  assert.match(source, /if \(autoStartDue\(Date\.now\(\)\)\) startRun\(\);/);
  assert.match(source, /function autoStartPlan\(now, host, live, st\)/);
  assert.match(source, /const foot = el\('div', \{ class: 'foot' \},\s*el\('span', \{ class: 'ver', text: 'v' \+ VERSION \}\),\s*upd\s*\);/);
  assert.doesNotMatch(source, /exportBtn|importBtn/);
  assert.doesNotMatch(source, /class: 'social'/);
  assert.match(source, /if \(gl\.length\) out\.goals = gl;/);
  assert.match(source, /if \(k === 'goals' && Array\.isArray\(src\[k\]\) && !src\[k\]\.length\) continue;/);
  assert.match(source, /\.card\[data-ui="simple"\] \.today[^{]*\{display:none\}/, '2.61.0: the Today box is Advanced only');
});

test('2.23.0: auto start accepts the Rewards dashboard host (bing.com, rewards.bing.com, rewards.microsoft.com)', () => {
  const start = source.indexOf('function autoStartPlan(now, host, live, st) {');
  assert.ok(start > 0);
  let i = source.indexOf('{', start), depth = 0, end = -1;
  for (; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') { depth -= 1; if (depth === 0) { end = i + 1; break; } }
  }
  const make = new Function('state', 'dailyDoneToday', 'todayKey', 'dailyDayKey', source.slice(start, end) + '\nreturn autoStartPlan;');
  const fresh = { autoDaily: true, workTab: false, running: false, paused: null, autoDailyStarted: '', autoCooldownUntil: 0, progress: { desktop: 0, mobile: 0 } };
  const due = make(fresh, () => false, () => '2026-12-22', () => '2026-12-22');
  const live = { at: Date.now(), left: 5, desktopLeft: 5, mobileLeft: 0 };
  assert.deepEqual(due(Date.now(), 'rewards.microsoft.com', live, fresh), { searches: 5, desktop: 3, mobile: 2 });
  assert.deepEqual(due(Date.now(), 'rewards.bing.com', live, fresh), { searches: 5, desktop: 3, mobile: 2 });
  assert.deepEqual(due(Date.now(), 'www.bing.com', live, fresh), { searches: 5, desktop: 3, mobile: 2 });
  assert.equal(due(Date.now(), 'evil-bing.com', live, fresh), null, 'not a bing host');
  assert.equal(due(Date.now(), 'example.com', live, fresh), null, 'other host');
  assert.equal(due(Date.now(), 'rewards.microsoft.com', { at: 0, left: 5, desktopLeft: 5, mobileLeft: 0 }, fresh), null, 'no live numbers: waits for stats.at');
});

function extractFn(name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start > 0, name + ' exists');
  let i = source.indexOf('{', start), depth = 0, end = -1;
  for (; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') { depth -= 1; if (depth === 0) { end = i + 1; break; } }
  }
  return source.slice(start, end);
}

test('2.24.0: auto start uses the live counters and runs only the missing searches', () => {
  const due = new Function('state', 'dailyDoneToday', 'todayKey', 'dailyDayKey', extractFn('autoStartPlan') + '\nreturn autoStartPlan;')({ autoDaily: true }, () => false, () => '2026-12-22', () => '2026-12-22');
  const now = 1000000;
  const st = { autoDaily: true, workTab: false, running: false, paused: '', autoCooldownUntil: 0, autoPlan: null };
  const make = new Function('state', 'dailyDoneToday', 'todayKey', 'dailyDayKey', extractFn('autoStartPlan') + '\nreturn autoStartPlan;');
  const call = make(st, () => false, () => '2026-12-22', () => '2026-12-22');
  const live = { at: now - 1000, left: 9, desktopLeft: 9, mobileLeft: 0, claimable: 0 };
  assert.deepEqual(call(now, 'rewards.microsoft.com', live, st), { searches: 9, desktop: 5, mobile: 4 }, 'only the 9 missing searches (Bing search 90/300)');
  assert.equal(call(now, 'rewards.microsoft.com', { at: now - 1000, left: 0, desktopLeft: 0, mobileLeft: 0 }, st), null, 'nothing left: no start');
  assert.equal(call(now, 'bing.com', { at: 0, left: 9, desktopLeft: 9, mobileLeft: 0 }, st), null, 'no live numbers yet: waits');
  assert.equal(call(now, 'evil-bing.com', live, st), null, 'other host');
  assert.equal(call(now, 'bing.com', live, Object.assign({}, st, { autoDaily: false })), null, 'auto off');
  assert.equal(call(now, 'bing.com', live, Object.assign({}, st, { autoCooldownUntil: now + 5000 })), null, 'cooldown');
  assert.equal(call(now, 'bing.com', live, Object.assign({}, st, { paused: 'captcha' })), null, 'paused');
  assert.equal(typeof due, 'function');
  const st2 = { mode: 'both', desktopCount: 5, mobileCount: 3, progress: { desktop: 4, mobile: 1 }, autoPlan: { searches: 9, desktop: 5, mobile: 4 } };
  const apply = new Function('state', extractFn('applyAutoPlan') + '\nreturn applyAutoPlan;')(st2);
  assert.equal(apply(st2.autoPlan, st2), true);
  assert.equal(st2.desktopCount, 5); assert.equal(st2.mobileCount, 4);
  assert.deepEqual(st2.progress, { desktop: 0, mobile: 0 }); assert.equal(st2.autoPlan, null);
  assert.equal(apply({ searches: 0 }, st2), false, 'never plans zero searches');
  assert.match(source, /if \(state\.autoPlan\) applyAutoPlan\(state\.autoPlan\);/);
  assert.match(source, /const live = livePlanFromStats\(stats\);/);
  assert.match(source, /let plan = autoStartPlan\(now, host, live, state\);/);
  assert.match(source, /function livePlanFromStats\(st\)/);
});

test('2.24.0: Ready to claim 0 never triggers a claim and says nothing to claim', () => {
  const decide = new Function(extractFn('claimDecision') + '\nreturn claimDecision;')();
  assert.equal(decide({ claimableKnown: true, claimable: 0, readyPage: 0, cards: 0, info: false, modalOpen: true, pending: false }), 'none', '0 ready: nothing to claim even with a stale modal');
  assert.equal(decide({ claimableKnown: true, claimable: 0, readyPage: 9, cards: 1, info: true }), 'none', 'live 0 wins over a stale page number');
  assert.equal(decide({ claimableKnown: true, claimable: 10, readyPage: 10, cards: 1, info: true }), 'claim');
  assert.equal(decide({ claimableKnown: false, claimable: null, readyPage: 9, cards: 1, info: true, modalOpen: true }), 'claim', 'Ready to claim 9 on the page: claim');
  assert.equal(decide({ claimableKnown: true, claimable: null, readyPage: null, cards: 0, info: false, modalOpen: false }), 'idle');
  assert.equal(decide({ claimableKnown: true, claimable: 10, pending: true }), 'pending');
  assert.match(source, /if \(decision === 'none'\) \{/);
  assert.match(source, /claimNote = 'nothing to claim'; render\(\); \}/);
  assert.match(source, /if \(left === 0 && dailyDone && claimable === 0 && !work\.goals\.length && !work\.extras\) return 'nothing to claim';/);
  assert.match(source, /if \(left === 0\) return 'nothing to claim';/);
});

test('2.24.0: claim uses the reportClaimAllPoints server action first with the click modal as fallback', () => {
  assert.match(source, /const CLAIM_ACTION_NAME = 'reportClaimAllPoints';/);
  assert.match(source, /function nextRouterStateTree\(seg\)/);
  assert.match(source, /'Next-Action': actionId/);
  assert.match(source, /'Next-Router-State-Tree': tree/);
  assert.match(source, /Accept: 'text\/x-component'/);
  assert.match(source, /body: '\[\]'/);
  const parseId = new Function('CLAIM_ACTION_NAME', extractFn('parseClaimActionId') + '\nreturn parseClaimActionId;')('reportClaimAllPoints');
  const hex = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
  assert.equal(parseId('(0,a.createServerReference)("' + hex + '",a.callServer,void 0,a.createServerReference,"reportClaimAllPoints")'), hex);
  assert.equal(parseId('createServerReference("' + hex + '", callServer, void 0, x, "reportActivity")'), '', 'other action is not the claim');
  const treeFn = new Function(extractFn('nextRouterStateTree') + '\nreturn nextRouterStateTree;')();
  const tree = treeFn('dashboard');
  assert.match(decodeURIComponent(tree), /"dashboard".*"__PAGE__"/);
  const ack = new Function(extractFn('parseServerActionAck') + '\nreturn parseServerActionAck;')();
  assert.equal(ack('1:{"availablePoints":9769,"acknowledged":true}').availablePoints, 9769);
  assert.equal(ack('Failed to find Server Action "x"').ok, false);
  assert.match(source, /if \(run\.clicks === 0 && !run\.routeClaim && onRewardsHost\(\)\) \{/);
  assert.match(source, /postClaimServerAction\(\)\.then\(function \(r\) \{/);
});

test('2.23.0: the daily-only worker keeps pinging (no second hidden popup)', () => {
  assert.match(source, /if \(\(!state\.running && !state\.dailyOnly\) \|\| state\.paused \|\| workerShut\) return;/);
  assert.match(source, /if \(state\.running \|\| \(state\.workTab && state\.dailyOnly\)\) tickPing\(\);/);
});

test('2.25.0: the hidden worker is a background tab with loadInBackground; no focus stealing anywhere', () => {
  assert.match(source, /GM_openInTab\(url, \{ active: false, insert: true, setParent: true, loadInBackground: true \}\)/);
  assert.match(source, /Allow background tabs for Bing to open the hidden search tab\./);
  // The worker is closed by handle and by itself; the dashboard never opens a visible window.
  assert.match(source, /function closeWorkTab\(\) \{[\s\S]*?workTabHandle\.close\(\)/);
  assert.match(source, /function shutdownWorker\(\) \{[\s\S]*?window\.close\(\)/);
  // 2.43.0: no window.open popup anywhere; the hidden frame replaces it on Bing pages.
  const lines = source.split(String.fromCharCode(10));
  const workerPopups = lines.filter((l) => l.includes("window.open(") && !/^\s*\/\//.test(l));
  assert.equal(workerPopups.length, 0, 'no window.open popup anywhere');
  // The dashboard never calls focus().
  assert.equal((source.match(/window\.focus\(\)/g) || []).length, 0);
});

test('2.26.0: Ready to claim 0 with Daily set done stops on nothing to claim, never retries, never claims', () => {
  const decide = new Function(extractFn('claimDecision') + '\nreturn claimDecision;')();
  assert.equal(decide({ claimableKnown: false, claimable: null, readyPage: 0, cards: 1, info: true, modalOpen: true, pending: false }), 'none', 'page Ready to claim 0 is a known zero');
  assert.equal(decide({ claimableKnown: false, claimable: null, readyPage: 0, info: true }), 'none');
  assert.equal(decide({ claimableKnown: false, claimable: null, readyPage: null, cards: 1, info: true, modalOpen: true }), 'idle', '2.27.0: unknown numbers wait for a positive Ready to claim');
  assert.equal(decide({ claimableKnown: true, claimable: 0, readyPage: 9, cards: 2, info: true }), 'none');
  assert.equal(decide({ claimableKnown: true, claimable: 10, readyPage: 10, cards: 1, info: true }), 'claim');
  assert.match(source, /if \(s\.readyPage != null && s\.readyPage !== '' && Number\(s\.readyPage\) === 0\) return 'none';/);
  assert.match(source, /claimableKnown: claimable != null \|\| readyPage != null/);
  assert.match(source, /if \(clicked <= 0 && !pendingAtFinish && readReadyFromPage\(\) === 0\) \{ claimNote = 'nothing to claim'; claimTriedAt = Date\.now\(\) \+ 600000; \}/);
  assert.match(source, /else if \(knownZero\) \{\s*claimTxt = 'nothing to claim';/);
  assert.match(source, /const showRetry = !signedOut && !knownZero &&/);
  assert.doesNotMatch(source, /still trying|daily set up at midnight|trying to claim/i, 'no contradictory claim texts');
});

test('2.27.0: pending streak progress is never a claim; claim only on a positive value; nothing left closes the tab and stops', () => {
  const decide = new Function(extractFn('claimDecision') + '\nreturn claimDecision;')();
  // unknown numbers wait; a streak "pending" badge is not a claim
  assert.equal(decide({ claimableKnown: false, claimable: null, readyPage: null, cards: 1, info: true, modalOpen: true, pending: false }), 'idle');
  assert.equal(decide({ claimableKnown: null, claimable: null, readyPage: null, infoPoints: null, cards: 2, modalOpen: true, pending: false }), 'idle', 'two streak cards with no number: no claim');
  assert.equal(decide({ claimableKnown: false, claimable: null, readyPage: null, infoPoints: 0, cards: 1, info: true }), 'none', 'claim card value 0: nothing to claim');
  assert.equal(decide({ claimableKnown: false, claimable: null, readyPage: null, infoPoints: 10, cards: 1, info: true }), 'claim', 'claim card value 10: claim');
  assert.equal(decide({ claimableKnown: false, claimable: null, readyPage: 25, cards: 1 }), 'claim');
  assert.equal(decide({ claimableKnown: true, claimable: 0, readyPage: 0, infoPoints: 0, pending: true }), 'none', 'zero wins over pending');
  // pagePending only reads the claim dialog or a claim card, never the whole dashboard
  const pendSrc = extractFn('pagePending');
  assert.match(pendSrc, /\bconst modal = claimModalNode\(d\);/);
  assert.match(pendSrc, /\bscope = cards\.length \? cards\[0\] : null;/);
  assert.doesNotMatch(pendSrc, /modal \|\| d\.body/);
  assert.match(source, /function noWorkLeft\(st\)/);
  assert.match(source, /function stopNothingToClaim\(\)/);
  assert.match(source, /if \(!justClaimed && noWorkLeft\(stats\) && \(state\.running \|\| state\.dailyOnly \|\| state\.workTab\)\) \{\s*stopNothingToClaim\(\);/);
  assert.match(source, /if \(clicked <= 0 && claimNote === 'nothing to claim' && noWorkLeft\(stats\) && \(state\.running \|\| state\.dailyOnly \|\| state\.workTab\)\) \{ stopNothingToClaim\(\); return; \}/);
  // stopNothingToClaim: one line, run stopped, hidden tab closed, worker shut down
  const stopSrc = extractFn('stopNothingToClaim');
  assert.match(stopSrc, /claimNote = 'nothing to claim';/);
  assert.match(stopSrc, /state\.running = false;/);
  assert.match(stopSrc, /closeWorkTab\(\);/);
  assert.match(stopSrc, /if \(workerHere\) shutdownWorker\(\); else save\(\);/);
  // server action ack is strict: a gateway error page is not a claim
  const ack = new Function(extractFn('parseServerActionAck') + '\nreturn parseServerActionAck;')();
  assert.equal(ack('1:true').ok, true);
  assert.equal(ack('1:{"availablePoints":9769,"acknowledged":true}').ok, true);
  assert.equal(ack('1:{"availablePoints":9769,"acknowledged":true}').availablePoints, 9769);
  assert.equal(ack('<html><body>It\'s not you, it\'s us</body></html>').ok, false, 'gateway error page is not an ack');
  assert.equal(ack('Failed to find Server Action "x"').ok, false);
  assert.equal(ack('some random text').ok, false);
  // status is one plain line
  const statusSrc = extractFn('statusText');
  assert.doesNotMatch(statusSrc, /nothing to claim ·/);
  assert.equal((statusSrc.match(/'nothing to claim'/g) || []).length, 3);
});

test('2.28.0: Daily set activities are answered (poll vote, quiz answer, submit) and return to the dashboard', () => {
  const quizConst = source.slice(source.indexOf('const QUIZ_STOP'), source.indexOf('\n', source.indexOf('const QUIZ_STOP')));
  const fns = new Function(
    quizConst + '\n'
    + extractFn('activityOptions') + '\n' + extractFn('activitySubmit') + '\n' + extractFn('activitySolved') + '\n'
    + extractFn('activityOptionText') + '\n' + extractFn('activityWrong') + '\n' + extractFn('quizTokens') + '\n'
    + extractFn('rankQuizOptions') + '\n' + extractFn('quizHintIndex') + '\n' + extractFn('quizSearchText') + '\n'
    + extractFn('quizSnippetText') + '\n' + extractFn('askQuizAnswer') + '\n'
    + extractFn('activityQuestion') + '\n' + extractFn('solveDailyActivity')
    + '\nreturn { activityOptions, activitySubmit, activitySolved, activityQuestion, solveDailyActivity };')();
  const mk = (name, text) => ({ name, textContent: text || '', value: '', clicks: 0, disabled: false, closest: () => null, getAttribute: () => null, click() { this.clicks += 1; } });
  const o1 = mk('opt1'), o2 = mk('opt2'), sub = mk('submit', 'Submit');
  let bodyText = '';
  const doc = {
    body: { get innerText() { return bodyText; }, get textContent() { return bodyText; } },
    querySelectorAll(sel) {
      if (/radio|role="radio"|btoption/.test(sel)) return [o1, o2];
      if (/button|submit/.test(sel)) return [sub];
      return [];
    },
    querySelector(sel) {
      if (/h1|question|title/.test(sel)) return { textContent: 'Which planet is red?' };
      return null;
    }
  };
  assert.equal(fns.activityQuestion(doc), 'Which planet is red?');
  assert.equal(fns.activityOptions(doc).length, 2);
  assert.equal(fns.activitySubmit(doc), sub);
  assert.equal(fns.activitySolved(doc), false);
  // tick 1: pick the first option; tick 2: press Submit; then wait.
  const cur = { at: 1000, dwellMs: 3000 };
  assert.equal(fns.solveDailyActivity(doc, cur, 1100), true);
  assert.equal(o1.clicks, 1, 'first answer option clicked');
  assert.equal(cur.phase, 'submit');
  assert.equal(fns.solveDailyActivity(doc, cur, 1200), true);
  assert.equal(sub.clicks, 1, 'Submit pressed once');
  assert.equal(cur.phase, 'wait');
  assert.equal(fns.solveDailyActivity(doc, cur, 2000), true, 'still waiting for the page answer');
  assert.equal(sub.clicks, 1, 'Submit is not spammed while waiting');
  // the page still shows the question (wrong answer): after the wait, try the next option
  assert.equal(fns.solveDailyActivity(doc, cur, 4000), true);
  assert.equal(cur.phase, 'pick');
  assert.equal(cur.tried, 1, 'second answer is next');
  assert.equal(fns.solveDailyActivity(doc, cur, 4100), true);
  assert.equal(o2.clicks, 1, 'second answer option clicked');
  assert.equal(fns.solveDailyActivity(doc, cur, 4200), true);
  assert.equal(sub.clicks, 2, 'Submit pressed again for the second answer');
  // the page's own success marker ends the activity before the time budget
  bodyText = 'Thanks for voting! You earned 10 points';
  assert.equal(fns.activitySolved(doc), true);
  assert.equal(fns.solveDailyActivity(doc, cur, 4300), false, 'credited page ends the activity');
  // a page with no controls and no answer is left to the dwell timer
  const blank = { body: { innerText: '' }, querySelectorAll: () => [], querySelector: () => null };
  const cur2 = { at: 0, dwellMs: 3000 };
  assert.equal(fns.solveDailyActivity(blank, cur2, 500), true);
  assert.equal(fns.solveDailyActivity(blank, cur2, 200000), false, 'time budget bounds a dead page');
  // wiring: the current activity is solved while on the activity page, and the
  // work tab returns to the dashboard from an activity on the rewards host too
  const tick = extractFn('tickDailySet');
  assert.match(tick, /const onActivity = isActivityPage\(document\);/);
  assert.match(tick, /if \(solveDailyActivity\(document, cur, now\)\) \{ save\(\); render\(\); return true; \}/);
  assert.match(tick, /if \(onActivity \|\| !onRewardsHost\(\)\) \{ try \{ location\.assign\(rewardsBase\(\) \+ '\/\?ra=work'\); \}/);
  assert.match(extractFn('isActivityPage'), /\\\/\(quiz\|poll\|events\|challenge\|earn\|activities\)/);
});

test('2.28.0: every Ready to claim item is claimed (extra passes while a positive amount remains)', () => {
  assert.match(source, /let claimPasses = 0; \/\/ 2\.28\.0/);
  assert.match(source, /if \(decision === 'none'\) \{\s*claimPasses = 0;/);
  const confirm = source.slice(source.indexOf('if (ok && claimPasses < 2) {'), source.indexOf("claimNote = '';\n                    render();", source.indexOf('if (ok && claimPasses < 2) {')));
  assert.ok(confirm.length > 100, 'multi-pass block exists');
  assert.match(confirm, /stillReady = readReadyFromPage\(\)/);
  assert.match(confirm, /claimPasses \+= 1;/);
  assert.match(confirm, /claimTriedAt = 0;/);
  assert.match(confirm, /setTimeout\(function \(\) \{ maybeClaim\(\); \}, 1500\);/);
  assert.match(confirm, /\} else if \(!ok\) claimPasses = 0;/);
});

test('2.28.0: every goal shows its live progress text and a mini bar; nothing is a fixed number', () => {
  assert.match(source, /meta\.push\(pct \+ '%'\);/);
  assert.match(source, /class: 'gitem' \+ \(pct != null \? ' has-bar' : ''\)/);
  assert.match(source, /'data-pct': pct != null \? String\(pct\) : null/);
  assert.match(source, /el\('span', \{ class: 'gbar', 'aria-hidden': 'true' \}, el\('i', \{ style: 'width:' \+ pct \+ '%' \}\)\)/);
  assert.match(source, /\.gitem\.has-bar\{flex-wrap:wrap;row-gap:5px\}/);
  assert.match(source, /\.gitem \.gbar i\{display:block;height:100%;background:var\(--brass\);transition:width \.18s ease\}/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.gitem \.gbar i\{transition:none\}\}/);
  // goals come from the live stats read, never from a constant list
  const paint = extractFn('paintToday');
  assert.match(paint, /const goals = signedOut \? \[\] : goalsForDisplay\(stats\);/);
  // settings are applied only at open (boot), not on every paint
  const boot = source.slice(source.indexOf('applySavedSettings(state);'));
  assert.ok(source.indexOf('applySavedSettings(state);') > 0);
  assert.equal((source.match(/applySavedSettings\(/g) || []).length, 2, 'definition + one call at boot only');
  assert.ok(boot.length > 0);
});
