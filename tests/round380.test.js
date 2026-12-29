'use strict';

// 3.10.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) yearRecap: this year vs last year, the best month, the best day and the goal;
// 3) yearRecap edge cases (same, down, first year, streak only, null);
// 4) recapText: the yearly report as plain text with the daily average and the month rows;
// 5) yearReport: the tasks done and the time saved this year;
// 6) the panel has the year view in the report card;
// 7) the hook payload carries year and the agent exports the helpers;
// 8) relatedQueries, noteRelated and takeRelated: the related searches queue;
// 9) thinkingPause: 200 to 600 ms before the search goes out;
// 10) the frame runner notes the related searches from the results page;
// 11) the HTTP runner notes the related searches and pauses before the search;
// 12) the extension version is 3.10.0 everywhere;
// 13) the extension popup shows the year view and copies the yearly report;
// 14) the docs cover 3.10.0;
// 15) the Edge gate tool covers the yearly report, related searches and the thinking pause;
// 16) the popup gate tool checks the year view and the yearly copy in Edge;
// 17) the render tool covers the year view;
// 18) the package covers 3.10.0.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

function recapLib() {
  const body = [
    extractFn('dayEarned'),
    extractFn('fmtPts'),
    extractFn('worthText'),
    extractFn('goalMath'),
    extractFn('goalForecast'),
    extractFn('goalTracker'),
    extractFn('yearRecap'),
    extractFn('savedTimeText'),
    extractFn('recapText'),
    extractFn('yearReport'),
    'return { yearRecap, recapText, yearReport, savedTimeText, worthText };'
  ].join('\n');
  return new Function('todayKey', body)(() => '2026-12-25');
}

function relatedLib() {
  const deps = { state: { relatedQueue: [], recentQueries: [], used: { queries: [] } }, saves: 0 };
  const code = [
    'const RELATED_QUEUE_MAX = 6;',
    'const state = deps.state;',
    'const save = () => { deps.saves += 1; };',
    extractFn('cleanQuery'),
    extractFn('queryKey'),
    extractFn('querySeen'),
    extractFn('recentQueries'),
    extractFn('relatedQueries'),
    extractFn('noteRelated'),
    extractFn('takeRelated'),
    'return { relatedQueries, noteRelated, takeRelated };'
  ].join('\n');
  return { lib: new Function('deps', code)(deps), deps };
}

const relHtml = '<html><body><div class="b_rs"><h2>Related searches</h2><ul><li><a href="/search?q=weather+today+radar&amp;FORM=QSRE1">Weather today radar</a></li><li><a href="/search?q=weather+today+map&amp;FORM=QSRE2">Weather today map</a></li></ul></div><a href="/search?q=weather+today&amp;FORM=QSRE3">Weather today</a><a href="/search?q=weather+today+radar&amp;FORM=QSRE4">Again</a><a href="/search?q=ab">Too short</a><a href="/images?q=weather+today">Images</a></body></html>';

test('3.10.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.match(source, /function whatsNewText\(\) \{\n\s*return 'New in ' \+ VERSION \+ ': ' \+ WHATS_NEW\.map\(function \(it\) \{ return it\.text; \}\)\.join\(' · '\);/);
  assert.match(source, /const RELATED_QUEUE_MAX = 6;/);
  assert.match(source, /const RELATED_PICK_CHANCE = 0\.35;/);
  assert.match(source, /const THINKING_MIN_MS = 200;/);
  assert.match(source, /const THINKING_MAX_MS = 600;/);
});

test('3.10.0: yearRecap shows this year vs last year, the best month, the best day and the goal', () => {
  const lib = recapLib();
  const yHist = { '2025-12-20': { today: 100 }, '2026-01-10': { today: 50 }, '2026-02-14': { today: 200 }, '2026-12-24': { today: 120 }, '2026-12-25': { today: 180 } };
  const yGoal = { title: '1 month Game Pass Ultimate', have: 3200, need: 15000, pace: 120, coupon: 0, rate: { perDollar: 1300, symbol: '$' } };
  const rec = lib.yearRecap(yHist, '2026-12-25', { days: 111, atRisk: false }, yGoal);
  assert.equal(rec.range, '2026');
  assert.equal(rec.thisYear, 550);
  assert.equal(rec.lastYear, 100);
  assert.equal(rec.days, 4);
  assert.equal(rec.prevDays, 1);
  assert.equal(rec.delta, 450);
  assert.equal(rec.deltaKind, 'up');
  assert.equal(rec.deltaText, '+450 pts vs last year');
  assert.equal(rec.deltaPct, 450);
  assert.equal(rec.avg, 138);
  assert.deepEqual(rec.best, { key: '2026-02-14', label: '02/14', earned: 200 });
  assert.deepEqual(rec.bestMonth, { key: '2026-12', label: 'Dec', earned: 300 });
  assert.equal(rec.yearMonths.length, 12);
  assert.deepEqual(rec.yearMonths[0], { key: '2026-01', label: 'Jan', earned: 50, recorded: true, current: false });
  assert.equal(rec.yearMonths[1].earned, 200);
  assert.deepEqual(rec.yearMonths[11], { key: '2026-12', label: 'Dec', earned: 300, recorded: true, current: true });
  assert.equal(rec.streakDays, 111);
  assert.equal(rec.atRisk, false);
  assert.equal(rec.goal.missing, 11800);
  assert.equal(rec.goal.moneyText, '≈ $9.08');
  assert.equal(rec.goal.line, '11,800 pts to go ≈ $9.08 · ~99 days at 120/day');
  assert.equal(rec.goal.pctText, '21%');
  assert.equal(rec.text, 'this year +550 pts · avg 138/day · last year +100 pts · +450 pts vs last year · best month Dec 300 pts · streak 111 days');
});

test('3.10.0: yearRecap edge cases', () => {
  const lib = recapLib();
  const same = lib.yearRecap({ '2025-12-20': { today: 100 }, '2026-12-24': { today: 50 }, '2026-12-25': { today: 50 } }, '2026-12-25', null, null);
  assert.equal(same.thisYear, 100);
  assert.equal(same.lastYear, 100);
  assert.equal(same.delta, 0);
  assert.equal(same.deltaKind, 'same');
  assert.equal(same.deltaText, 'same as last year');
  assert.equal(same.deltaPct, 0);
  assert.equal(same.days, 2);
  assert.equal(same.prevDays, 1);
  assert.equal(same.avg, 50);
  assert.deepEqual(same.best, { key: '2026-12-24', label: '12/24', earned: 50 });
  assert.deepEqual(same.bestMonth, { key: '2026-12', label: 'Dec', earned: 100 });
  assert.equal(same.text, 'this year +100 pts · avg 50/day · last year +100 pts · same as last year · best month Dec 100 pts');

  const down = lib.yearRecap({ '2025-12-20': { today: 300 }, '2026-12-24': { today: 50 }, '2026-12-25': { today: 50 } }, '2026-12-25', null, null);
  assert.equal(down.delta, -200);
  assert.equal(down.deltaKind, 'down');
  assert.equal(down.deltaText, '-200 pts vs last year');
  assert.equal(down.deltaPct, -67);

  const first = lib.yearRecap({ '2026-12-24': { today: 50 }, '2026-12-25': { today: 50 } }, '2026-12-25', null, null);
  assert.equal(first.thisYear, 100);
  assert.equal(first.lastYear, 0);
  assert.equal(first.prevDays, 0);
  assert.equal(first.deltaKind, 'first');
  assert.equal(first.deltaText, 'first year');
  assert.equal(first.deltaPct, null);
  assert.equal(first.avg, 50);
  assert.equal(first.text, 'this year +100 pts · avg 50/day · first year · best month Dec 100 pts');

  const only = lib.yearRecap({}, '2026-12-25', { days: 5, atRisk: true }, null);
  assert.equal(only.thisYear, 0);
  assert.equal(only.days, 0);
  assert.equal(only.avg, null);
  assert.equal(only.best, null);
  assert.equal(only.bestMonth, null);
  assert.equal(only.streakDays, 5);
  assert.equal(only.atRisk, true);
  assert.equal(only.deltaKind, 'first');
  assert.equal(only.text, 'this year +0 pts · first year · streak 5 days');

  assert.equal(lib.yearRecap({}, '2026-12-25', null, null), null, 'no recorded day and no streak: null');
  assert.equal(lib.yearRecap({}, 'bad', null, null), null, 'bad date: null');
});

test('3.10.0: recapText writes the yearly report as plain text', () => {
  const lib = recapLib();
  const yHist = { '2025-12-20': { today: 100 }, '2026-01-10': { today: 50 }, '2026-02-14': { today: 200 }, '2026-12-24': { today: 120 }, '2026-12-25': { today: 180 } };
  const yGoal = { title: '1 month Game Pass Ultimate', have: 3200, need: 15000, pace: 120, coupon: 0, rate: { perDollar: 1300, symbol: '$' } };
  const rec = lib.yearRecap(yHist, '2026-12-25', { days: 111, atRisk: false }, yGoal);
  const wk = { days: { '2026-01-10': { actions: 2, savedSec: 60 }, '2026-02-14': { actions: 1, savedSec: 30 }, '2026-12-24': { actions: 3, savedSec: 90 }, '2026-12-25': { actions: 2, savedSec: 60 } } };
  const money = { rate: { perDollar: 1300, symbol: '$' } };
  assert.equal(lib.recapText(rec, wk, money, 'year'), 'Yearly report · 2026\n+550 pts · avg 138/day · 8 tasks done · ~4 min saved · ≈ $0.42\ngoal: 1 month Game Pass Ultimate · 21% · 11,800 pts to go ≈ $9.08 · ~99 days at 120/day\n\nJan · +50 pts · 2 tasks\nFeb · +200 pts · 1 task\nDec · +300 pts · 5 tasks');
  assert.equal(lib.recapText(rec, { days: {} }, null, 'year'), 'Yearly report · 2026\n+550 pts · avg 138/day\ngoal: 1 month Game Pass Ultimate · 21% · 11,800 pts to go ≈ $9.08 · ~99 days at 120/day\n\nJan · +50 pts\nFeb · +200 pts\nDec · +300 pts');
  assert.equal(lib.recapText(null, wk, money, 'year'), '');
});

test('3.10.0: yearReport sums the tasks done and the time saved this year', () => {
  const lib = recapLib();
  const yHist = { '2025-12-20': { today: 100 }, '2026-01-10': { today: 50 }, '2026-02-14': { today: 200 }, '2026-12-24': { today: 120 }, '2026-12-25': { today: 180 } };
  const wk = { days: { '2026-01-10': { actions: 2, savedSec: 60 }, '2026-02-14': { actions: 1, savedSec: 30 }, '2026-12-24': { actions: 3, savedSec: 90 }, '2026-12-25': { actions: 2, savedSec: 60 } } };
  const rep = lib.yearReport(wk, yHist, '2026-12-25', { ready: true, actions: 2, savedSec: 60, items: [] });
  assert.equal(rep.ready, true);
  assert.equal(rep.actions, 8);
  assert.equal(rep.pts, 550);
  assert.equal(rep.savedSec, 240);
  assert.equal(rep.savedText, '~4 min');
  assert.equal(rep.days, 4);
  assert.equal(rep.text, '8 tasks done · +550 pts this year · ~4 min saved');
  const empty = lib.yearReport({ days: {} }, {}, '2026-12-25', null);
  assert.equal(empty.ready, false);
  assert.equal(empty.text, '');
  const bad = lib.yearReport(wk, yHist, 'bad', null);
  assert.equal(bad.ready, false);
});

test('3.10.0: the panel has the year view in the report card', () => {
  assert.match(source, /const RECAP_VIEW_KEY = 'ra_recap_view_v1'; \/\/ 3\.7\.0: 'week' \(default\), 'month' or 'year' \(3\.8\.0\), remembered/);
  assert.match(source, /recapView = rv === 'month' \|\| rv === 'year' \? rv : 'week';/);
  assert.match(source, /function toggleRecapView\(\) \{\n\s*recapView = recapView === 'week' \? 'month' : \(recapView === 'month' \? 'year' : 'week'\);/);
  assert.match(source, /const year = signedOut \? null : yearRecap\(hist, today, info, goalIn\);/);
  assert.match(source, /const view = recapView === 'year' && year \? 'year' : \(recapView === 'month' && month \? 'month' : 'week'\);/);
  assert.match(source, /const yr = yearReport\(log, d\.hist, d\.today, rep\);/);
  assert.match(source, /const yearView = d\.view === 'year';/);
  assert.match(source, /const tasks = yearView \? yr : \(monthView \? mo : wk\);/);
  assert.match(source, /const best = yearView \? rec\.bestMonth : rec\.best;/);
  assert.match(source, /refs\.wrTitle\.textContent = yearView \? 'Yearly report' : \(monthView \? 'Monthly report' : 'Weekly report'\);/);
  assert.match(source, /refs\.wrView\.textContent = yearView \? 'week' : \(monthView \? 'year' : 'month'\);/);
  assert.match(source, /refs\.wrView\.title = yearView \? 'Show the weekly report' : \(monthView \? 'Show the yearly report' : 'Show the monthly report'\);/);
  assert.match(source, /refs\.wrThisLabel\.textContent = yearView \? 'this year' : \(monthView \? 'this month' : 'this week'\);/);
  assert.match(source, /refs\.wrPrevLabel\.textContent = yearView \? 'last year' : \(monthView \? 'last month' : 'last week'\);/);
  assert.match(source, /refs\.wrCopy\.textContent = flashOn \? wrCopyFlashText : \(yearView \? 'copy year' : \(monthView \? 'copy month' : 'copy week'\)\);/);
  assert.match(source, /refs\.wrCopy\.title = yearView \? 'Copy the yearly report' : \(monthView \? 'Copy the monthly report' : 'Copy the weekly report'\);/);
  assert.match(source, /const sig = JSON\.stringify\(\[d\.view, rec\.range, rec\.thisWeek, rec\.lastWeek, rec\.thisMonth, rec\.lastMonth, rec\.thisYear, rec\.lastYear, rec\.deltaText, rec\.best, rec\.bestMonth, rec\.streakDays, rec\.atRisk, rec\.days7 \? rec\.days7\.map\(function \(x\) \{ return x\.earned; \}\) : null, rec\.monthDays \? rec\.monthDays\.map\(function \(x\) \{ return x\.earned; \}\) : null, rec\.yearMonths \? rec\.yearMonths\.map\(function \(x\) \{ return x\.earned; \}\) : null, rec\.goal, state\.weeklyTarget, d\.money, tasks && tasks\.actions, tasks && tasks\.savedText, Date\.now\(\) < csvFlashUntil \? csvFlashText : '', flashOn \? wrCopyFlashText : ''\]\);/);
  assert.match(source, /const text = recapText\(d\.rec, readWeekLog\(\), d\.money, d\.view\);/);
});

test('3.10.0: the hook payload carries year and the agent exports the helpers', () => {
  assert.match(source, /year: \(typeof yearRecap === 'function' && stats\.signedIn !== false\) \? yearRecap\(readPtsHistory\(\), todayKey\(\), recapInfo\(\), recapGoal\(\)\) : null,/);
  assert.match(source, /yearRecap: yearRecap,\n\s*goalTracker: goalTracker,/);
  assert.match(source, /monthReport: monthReport,\n\s*yearReport: yearReport,\n\s*weekSummary: weekSummary,/);
  assert.match(source, /thinkingPause: thinkingPause,\n\s*relatedQueries: relatedQueries,\n\s*noteRelated: noteRelated,\n\s*takeRelated: takeRelated,\n\s*pickQueryNow: pickQueryNow,/);
  assert.match(source, /relatedQueue: \[\],\s*\/\/ 3\.8\.0: related searches read from the results page, used now and then as the next query/);
  assert.match(source, /out\.relatedQueue = Array\.isArray\(out\.relatedQueue\) \? out\.relatedQueue\.filter\(function \(x\) \{ return typeof x === 'string' && x\.trim\(\); \}\)\.map\(function \(x\) \{ return x\.slice\(0, 80\); \}\)\.slice\(-RELATED_QUEUE_MAX\) : \[\];/);
});

test('3.10.0: relatedQueries, noteRelated and takeRelated: the related searches queue', () => {
  const { lib, deps } = relatedLib();
  assert.deepEqual(lib.relatedQueries(relHtml), ['weather today radar', 'weather today map', 'weather today']);
  assert.deepEqual(lib.relatedQueries('<html><body>no related searches</body></html>'), []);
  assert.deepEqual(lib.relatedQueries(''), []);
  const many = '<div class="b_rs">' + Array.from({ length: 8 }, (_, i) => '<a href="/search?q=query+number+' + (i + 1) + '&amp;FORM=QSRE' + (i + 1) + '">Q' + (i + 1) + '</a>').join('') + '</div>';
  assert.equal(lib.relatedQueries(many).length, 6, 'at most 6 related searches');
  assert.equal(lib.relatedQueries(many)[0], 'query number 1');

  assert.equal(lib.noteRelated(relHtml), 3);
  assert.deepEqual(deps.state.relatedQueue, ['weather today radar', 'weather today map', 'weather today']);
  assert.equal(deps.saves, 1);
  assert.equal(lib.noteRelated(relHtml), 0, 'the same related searches are not added twice');
  assert.equal(deps.saves, 1);
  assert.equal(lib.takeRelated(), 'weather today radar');
  assert.deepEqual(deps.state.relatedQueue, ['weather today map', 'weather today']);
  assert.equal(lib.takeRelated(), 'weather today map');
  assert.equal(lib.takeRelated(), 'weather today');
  assert.equal(lib.takeRelated(), '', 'empty queue: no query');
  assert.deepEqual(deps.state.relatedQueue, []);

  deps.state.recentQueries = ['weather today map'];
  assert.equal(lib.noteRelated(relHtml), 2, 'a query already searched is skipped');
  assert.deepEqual(deps.state.relatedQueue, ['weather today radar', 'weather today']);
  assert.equal(lib.takeRelated(), 'weather today radar');
  assert.equal(lib.takeRelated(), 'weather today');
  assert.equal(lib.takeRelated(), '');

  deps.state.recentQueries = [];
  deps.state.relatedQueue = ['q1', 'q2', 'q3', 'q4', 'q5'];
  assert.equal(lib.noteRelated('<div class="b_rs"><a href="/search?q=query+six&amp;FORM=QSRE1">Six</a><a href="/search?q=query+seven&amp;FORM=QSRE2">Seven</a></div>'), 2);
  assert.deepEqual(deps.state.relatedQueue, ['q2', 'q3', 'q4', 'q5', 'query six', 'query seven'], 'the queue keeps the last 6');
});

test('3.10.0: thinkingPause waits 200 to 600 ms before the search goes out', () => {
  const code = [
    'const THINKING_MIN_MS = 200;',
    'const THINKING_MAX_MS = 600;',
    extractFn('thinkingPause'),
    'return thinkingPause;'
  ].join('\n');
  const thinkingPause = new Function(code)();
  assert.equal(thinkingPause(() => 0), 200);
  assert.equal(thinkingPause(() => 0.5), 400);
  assert.equal(thinkingPause(() => 1), 600);
  const mid = thinkingPause();
  assert.ok(mid >= 200 && mid <= 600, 'default random stays in range');
  assert.match(source, /if \(i >= chunks\.length\) \{ setTimeout\(finish, thinkingPause\(\)\); return; \}/);
  assert.match(source, /const guard = setTimeout\(finish, 3200\);/);
});

test('3.10.0: the frame runner notes the related searches from the results page', () => {
  assert.match(source, /if \(typeof noteRelated === 'function' && doc\.documentElement && typeof doc\.documentElement\.innerHTML === 'string'\) noteRelated\(doc\.documentElement\.innerHTML\);/);
  assert.match(source, /if \(typeof noteRelated === 'function'\) noteRelated\(body\);/);
  assert.match(source, /if \(typeof takeRelated === 'function' && Math\.random\(\) < RELATED_PICK_CHANCE\) query = takeRelated\(\);/);
  assert.match(source, /if \(!query\) query = takeSuggestion\(\);/);
  assert.match(source, /if \(!query\) query = corpusPick\(\);/);
  assert.match(source, /if \(typeof rememberQuery === 'function'\) rememberQuery\(query\);/);
});

test('3.10.0: the HTTP runner notes the related searches and pauses before the search', () => {
  const code = [
    'const SUGGEST_URL = "https://api.bing.com/osjson.aspx?query=";',
    'const HUMAN_TYPE_GAP_MS = 90;',
    'const HUMAN_READ_MS = 900;',
    'const HUMAN_SCROLL_MS = 700;',
    'const HUMAN_RESULT_MS = 1500;',
    'const HUMAN_SCROLL_CHANCE = 0.45;',
    'const HUMAN_OPEN_CHANCE = 0.22;',
    'const THINKING_MIN_MS = 200;',
    'const THINKING_MAX_MS = 600;',
    'const MOBILE_SEARCH_UA = "ua";',
    extractFn('cleanQuery'),
    extractFn('suggestUrl'),
    extractFn('typingChunks'),
    extractFn('typingDelays'),
    extractFn('typoOf'),
    extractFn('typingPlan'),
    extractFn('thinkingPause'),
    extractFn('resultCount'),
    extractFn('readDelay'),
    extractFn('resultHost'),
    extractFn('pickResultLink'),
    extractFn('shouldScroll'),
    extractFn('shouldOpenResult'),
    extractFn('humanType'),
    extractFn('humanAfterSearch'),
    'return { humanType, humanAfterSearch, thinkingPause };'
  ].join('\n');
  const notes = [];
  const gmCalls = [];
  const delays = [];
  const timers = [];
  let nextId = 0;
  let now = 0;
  const fakeSetTimeout = (fn, ms) => { nextId += 1; timers.push({ id: nextId, fn, ms, at: now + (Number(ms) || 0) }); delays.push(ms); return nextId; };
  const fakeClearTimeout = (id) => { const t = timers.find((x) => x.id === id); if (t) t.fn = null; };
  const flush = () => {
    let guard = 0;
    while (guard < 200) {
      guard += 1;
      const live = timers.filter((t) => t.fn).sort((a, b) => a.at - b.at || a.id - b.id);
      if (!live.length) break;
      const t = live[0];
      now = t.at;
      const fn = t.fn;
      t.fn = null;
      fn();
    }
  };
  const gm = (o) => { gmCalls.push(o.url); o.onload({ status: 200, responseText: '["x",[]]' }); };
  const fakeMath = Object.create(Math);
  fakeMath.random = () => 0.5;
  const fns = new Function('GM_xmlhttpRequest', 'setTimeout', 'clearTimeout', 'Math', 'noteRelated', 'humanGet', code)(gm, fakeSetTimeout, fakeClearTimeout, fakeMath, (html) => { notes.push(html); }, () => {});
  let typed = 0;
  fns.humanType('weather today', 'desktop', () => { typed += 1; });
  flush();
  assert.equal(typed, 1, 'humanType finishes once');
  assert.equal(gmCalls.length, 3, '3 typed chunks');
  assert.equal(delays[0], 3200, 'the typing guard is 3.2 s');
  assert.equal(delays[delays.length - 1], 400, 'the last wait before the search is the thinking pause');

  const body = '<html><body><ol id="b_results"><li class="b_algo"><h2><a href="https://www.example.com/guide">Example</a></h2></li></ol>' + relHtml + '</body></html>';
  let after = 0;
  fns.humanAfterSearch('weather today', 'desktop', body, () => { after += 1; });
  flush();
  assert.equal(after, 1, 'humanAfterSearch finishes once');
  assert.equal(notes.length, 1, 'noteRelated is called with the results page');
  assert.equal(notes[0], body);
});

test('3.10.0: the extension version is 3.10.0 everywhere', () => {
  const manifest = JSON.parse(ext('manifest.json'));
  assert.equal(manifest.version, '3.49.0');
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.html'), /<span class="sub" id="ver">v3\.49\.0<\/span>/);
  assert.match(ext('popup.html'), /<div class="update-line" id="updateLine">v3\.49\.0<\/div>/);
  assert.match(ext('popup.html'), /<span class="upd" id="upd">v3\.49\.0<\/span>/);
  const js = ext('popup.js');
  assert.match(js, /let version = '3\.49\.0';/);
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
  assert.match(ext('update.js'), /\/\/ Rewards Automator 3\.49\.0 - update page\./);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /^\/\/ Rewards Automator 3\.49\.0 - Edge extension background/);
  assert.match(ext('bridge.js'), /^\/\/ Rewards Automator 3\.49\.0 - Edge extension content script/);
  assert.equal(ext('rewards-automator.user.js'), fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8'), 'the extension userscript copy matches the userscript');
});

test('3.10.0: the extension popup shows the year view and copies the yearly report', () => {
  const html = ext('popup.html');
  assert.match(html, /<button class="week-view" id="weekView" type="button" title="Show the monthly report" aria-label="Show the monthly report">month ›<\/button>/);
  const js = ext('popup.js');
  assert.match(js, /function worthText\(points, rate\) \{/);
  assert.match(js, /const yearView = weekView === 'year' && !!yr;/);
  assert.match(js, /const monthView = weekView === 'month' && !!mo;/);
  assert.match(js, /const rec = yearView \? yr : \(monthView \? mo : wk\);/);
  assert.match(js, /const best = yearView \? rec\.bestMonth : rec\.best;/);
  assert.match(js, /\$\('weekTitle'\)\.textContent = yearView \? 'Yearly report' : \(monthView \? 'Monthly report' : 'Weekly report'\);/);
  assert.match(js, /\$\('weekThisLabel'\)\.textContent = yearView \? 'this year' : \(monthView \? 'this month' : 'this week'\);/);
  assert.match(js, /\$\('weekPrevLabel'\)\.textContent = yearView \? 'last year' : \(monthView \? 'last month' : 'last week'\);/);
  assert.match(js, /\$\('weekThis'\)\.textContent = '\+' \+ fmt\(yearView \? rec\.thisYear : \(monthView \? rec\.thisMonth : rec\.thisWeek\)\) \+ ' pts';/);
  assert.match(js, /\$\('weekPrev'\)\.textContent = '\+' \+ fmt\(yearView \? rec\.lastYear : \(monthView \? rec\.lastMonth : rec\.lastWeek\)\) \+ ' pts';/);
  assert.match(js, /\$\('weekBestLabel'\)\.textContent = best \? 'best · ' \+ best\.label : \(yearView \? 'best month' : 'best day'\);/);
  assert.match(js, /vBtn\.textContent = yearView \? '‹ week' : \(monthView \? 'year ›' : 'month ›'\);/);
  assert.match(js, /vBtn\.title = yearView \? 'Show the weekly report' : \(monthView \? 'Show the yearly report' : 'Show the monthly report'\);/);
  assert.match(js, /cBtn\.textContent = flashOn \? weekCopyFlashText : \(yearView \? 'copy year' : \(monthView \? 'copy month' : 'copy week'\)\);/);
  assert.match(js, /cBtn\.title = yearView \? 'Copy the yearly report' : \(monthView \? 'Copy the monthly report' : 'Copy the weekly report'\);/);
  assert.match(js, /weekView = savedView && \(savedView\.ra_week_view_v1 === 'month' \|\| savedView\.ra_week_view_v1 === 'year'\) \? savedView\.ra_week_view_v1 : 'week';/);
  assert.match(js, /weekView = weekView === 'week' \? 'month' : \(weekView === 'month' \? 'year' : 'week'\);/);
  assert.match(js, /const yearView = weekView === 'year' && !!st\.year;/);
  assert.match(js, /const rec = yearView \? st\.year : \(monthView \? st\.month : st\.week\);/);
  assert.match(js, /const text = recapText\(rec, st\.weekDays \|\| \{\}, st\.money \|\| null, yearView \? 'year' : \(monthView \? 'month' : 'week'\)\);/);
  assert.match(js, /const year = view === 'year';/);
  assert.match(js, /const list = year \? \(rec\.yearMonths \|\| \[\]\) : \(month \? \(rec\.monthDays \|\| \[\]\) : \(rec\.days7 \|\| \[\]\)\);/);
  assert.match(js, /if \(rec\.avg > 0\) bits\.push\('avg ' \+ fmt\(rec\.avg\) \+ '\/day'\);/);
  assert.match(js, /const m = money \? \(year \? \{ text: worthText\(pts, money\.rate\) \} : \(month \? money\.month : money\.week\)\) : null;/);
});

test('3.10.0: the docs cover 3.10.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs/SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs/AGENT.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.10.0.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(readme, /\*\*Daily target, weekend off, pause until tomorrow\*\* \(3\.10\.0\)/);
  assert.match(readme, /## What 3\.10\.0 changes/);
  assert.match(readme, /yearRecap\(history, today, streak, goal\)/);
  assert.match(readme, /relatedQueries\(html\)/);
  assert.match(readme, /thinkingPause\(rnd\)/);
  assert.match(readme, /New in 3\.10\.0: daily target, weekend off, pause until tomorrow, polish · quiet hours, year in points, polish · yearly report, related searches, polish/);
  assert.match(readme, /872 checks \(18 new in `tests\/round380\.test\.js`\)/);
  assert.match(changelog, /## 3\.10\.0 - 2026-12-26/);
  assert.match(changelog, /yearRecap\(history, today, streak, goal\)/);
  assert.match(changelog, /yearReport\(wk, history, today, todayRep\)/);
  assert.match(changelog, /relatedQueries\(html\)/);
  assert.match(changelog, /thinkingPause\(rnd\)/);
  assert.match(changelog, /writeWeekLog/);
  assert.match(safety, /## Yearly report, related searches and thinking pause/);
  assert.match(safety, /related searches/);
  assert.match(safety, /thinking pause/);
  assert.match(agentDoc, /## Daily target, weekend off and pause until tomorrow \(3\.10\.0\)/);
  assert.match(agentDoc, /yearRecap\(history, today, streak, goal\)/);
  assert.match(agentDoc, /yearReport\(wk, history, today, todayRep\)/);
  assert.match(agentDoc, /recapText\(rec, wk, money, view\)/);
  assert.match(agentDoc, /relatedQueries\(html\)/);
  assert.match(agentDoc, /noteRelated\(html\)/);
  assert.match(agentDoc, /takeRelated\(\)/);
  assert.match(agentDoc, /thinkingPause\(rnd\)/);
  assert.match(doc, /# Round 3\.10\.0 — daily target, weekend off, pause until tomorrow, quiet presets/);
  assert.match(doc, /## 1\. Research/);
  assert.match(doc, /## 2\. Design/);
  assert.match(doc, /### Daily target/);
  assert.match(doc, /### Weekend off/);
  assert.match(doc, /### Pause until tomorrow/);
  assert.match(doc, /### Quiet hours presets/);
  assert.match(doc, /### UI and docs/);
  assert.match(doc, /### UI and docs/);
});

test('3.10.0: the Edge gate tool covers the yearly report, related searches and the thinking pause', () => {
  const gate = fs.readFileSync(path.join(root, 'tools/agent-gate.mjs'), 'utf8');
  assert.match(gate, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /ext\.version === '3\.49\.0'/);
  assert.match(gate, /add\('yearRecap',/);
  assert.match(gate, /add\('yearCard',/);
  assert.match(gate, /add\('copyYear',/);
  assert.match(gate, /add\('relatedSearch',/);
  assert.match(gate, /A\.yearRecap\(yHist, '2026-12-25'/);
  assert.match(gate, /A\.relatedQueries\(relHtml\)/);
  assert.match(gate, /A\.noteRelated\(relHtml\)/);
  assert.match(gate, /A\.takeRelated\(\)/);
  assert.match(gate, /A\.thinkingPause\(\(\) => 0\)/);
  assert.match(gate, /A\.pickQueryNow\(\)/);
  const out = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  assert.equal(out.ok, true);
  assert.equal(out.version, '3.49.0');
  assert.ok(out.checks.length >= 48, 'the gate has at least 40 checks');
  assert.deepEqual(out.checks.filter((c) => !c.ok), []);
  for (const name of ['yearRecap', 'yearCard', 'copyYear', 'relatedSearch']) assert.ok(out.checks.some((c) => c.name === name && c.ok), name + ' passed in Edge');
});

test('3.10.0: the popup gate tool checks the year view and the yearly copy in Edge', () => {
  const gate = fs.readFileSync(path.join(root, 'tools/popup-gate.mjs'), 'utf8');
  assert.match(gate, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(gate, /add\('popupYear',/);
  assert.match(gate, /add\('popupCopyYear',/);
  assert.match(gate, /payload\.year\.thisYear === 1680/);
  assert.match(gate, /payload\.year\.avg === 120/);
  assert.match(gate, /payload\.year\.bestMonth\.label === 'Dec'/);
  assert.match(gate, /py\.weekTitle === 'Yearly report'/);
  assert.match(gate, /pcy\.clip/);
  const out = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(out.ok, true);
  assert.equal(out.version, '3.49.0');
  assert.ok(out.checks.length >= 36, 'the popup gate has at least 36 checks');
  assert.deepEqual(out.checks.filter((c) => !c.ok), []);
  for (const name of ['popupYear', 'popupCopyYear']) assert.ok(out.checks.some((c) => c.name === name && c.ok), name + ' passed in Edge');
});

test('3.10.0: the render tool covers the year view', () => {
  const render = fs.readFileSync(path.join(root, 'tools/render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /panel-weekrecap-year-1440x900\.png/);
  assert.match(render, /result\.weekRecap\.year\.title === 'Yearly report'/);
  assert.match(render, /result\.weekRecap\.year\.thisYear === '\+1,860 pts'/);
  assert.match(render, /result\.weekRecap\.year\.prevYear === '\+0 pts'/);
  assert.match(render, /result\.weekRecap\.year\.best === '1,860 pts'/);
  assert.match(render, /result\.weekRecap\.year\.bestLabel === 'best · Dec'/);
  assert.match(render, /result\.weekRecap\.year\.delta === 'first year'/);
  assert.match(render, /result\.weekRecap\.year\.range === '2026'/);
  assert.match(render, /result\.weekRecap\.year\.view === 'week'/);
  assert.match(render, /result\.weekRecap\.year\.copy === 'copy year'/);
  assert.match(render, /result\.weekRecap\.year\.goalLine === '5,654 pts to go ≈ \$4\.71 · ~48 days at 120\/day'/);
  assert.match(render, /result\.weekRecap\.year\.titleTip/);
  assert.match(render, /result\.weekRecap\.month\.view === 'year'/);
});

test('3.10.0: the package covers 3.10.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.10.0 extension zip');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.7.0.zip')), false, 'the old 3.7.0 zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(sums, /rewards-automator\.user\.js/);
  const relSums = fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8');
  assert.equal(relSums, sums);
  const relScript = fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8');
  assert.equal(relScript, fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8'));
  assert.match(relScript, /\/\/ @version\s+3\.49\.0/);
});
