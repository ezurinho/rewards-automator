'use strict';

// 3.10.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) monthRecap: this month vs last month, best day, month days and the goal in dollars;
// 3) monthRecap edge cases (same, down, first month, streak only, null);
// 4) goalTracker: the missing points in dollars with a rate, without a rate and when reached;
// 5) recapText: the weekly and the monthly report as plain text;
// 6) monthReport: the tasks done and the time saved this month;
// 7) the panel has the month view and the copy button in the report card;
// 8) the hook payload carries month, weekDays and goal money, and the agent exports the helpers;
// 9) human search extras: scroll plan with an up step, mouse path, read delay, typing plan with a typo;
// 10) the frame runner uses the scroll plan and moves the mouse before the click;
// 11) the HTTP runner uses the typing plan and the read delay;
// 12) the extension version is 3.10.0 everywhere;
// 13) the extension popup shows the month view and copies the report;
// 14) the docs cover 3.10.0;
// 15) the Edge gate tool covers the month report, copy, goal dollars and human mouse;
// 16) the popup gate tool checks the month view and the copy button in Edge;
// 17) the render tool covers the month view;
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

const keyOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function mkHist(today, n, fn) {
  const out = {};
  const base = new Date(today + 'T12:00:00');
  for (let b = n - 1; b >= 0; b -= 1) {
    const d = new Date(base.getTime());
    d.setDate(d.getDate() - b);
    const row = fn(b, d);
    if (row) out[keyOf(d)] = row;
  }
  return out;
}

function recapLib() {
  const deps = { todayKey: () => '2026-12-25' };
  const names = Object.keys(deps);
  const body = [
    extractFn('dayEarned'),
    extractFn('fmtPts'),
    extractFn('worthText'),
    extractFn('goalMath'),
    extractFn('goalForecast'),
    extractFn('goalTracker'),
    extractFn('monthRecap'),
    extractFn('savedTimeText'),
    extractFn('recapText'),
    extractFn('monthReport'),
    'return { monthRecap, goalTracker, recapText, monthReport, savedTimeText, worthText, goalMath, goalForecast };'
  ].join('\n');
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

function humanLib() {
  const code = [
    'const HUMAN_READ_MS = 900;',
    extractFn('cleanQuery'),
    extractFn('typingChunks'),
    extractFn('scrollSteps'),
    extractFn('scrollPlan'),
    extractFn('mousePath'),
    extractFn('resultCount'),
    extractFn('readDelay'),
    extractFn('typoOf'),
    extractFn('typingPlan'),
    'return { scrollPlan, mousePath, resultCount, readDelay, typoOf, typingPlan };'
  ].join('\n');
  return new Function(code)();
}

test('3.10.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.match(source, /function whatsNewText\(\) \{\n\s*return 'New in ' \+ VERSION \+ ': ' \+ WHATS_NEW\.map\(function \(it\) \{ return it\.text; \}\)\.join\(' · '\);/);
});

test('3.10.0: monthRecap shows this month vs last month, the best day and the goal in dollars', () => {
  const lib = recapLib();
  const hist = mkHist('2026-12-25', 30, (b) => ({ points: 3200, lifetime: 40000, today: b >= 7 ? 100 : (b === 3 ? 180 : 120) }));
  const goal = { title: '1 month Game Pass Ultimate', have: 3200, need: 15000, pace: 120, coupon: 0, rate: { perDollar: 1300, symbol: '$' } };
  const m = lib.monthRecap(hist, '2026-12-25', { days: 111, atRisk: false }, goal);
  assert.equal(m.range, 'Dec 1 – Dec 25');
  assert.equal(m.thisMonth, 2700);
  assert.equal(m.lastMonth, 500);
  assert.equal(m.days, 25);
  assert.equal(m.prevDays, 5);
  assert.equal(m.delta, 2200);
  assert.equal(m.deltaKind, 'up');
  assert.equal(m.deltaText, '+2,200 pts vs last month');
  assert.equal(m.deltaPct, 440);
  assert.deepEqual(m.best, { key: '2026-12-22', label: '12/22', earned: 180 });
  assert.equal(m.streakDays, 111);
  assert.equal(m.atRisk, false);
  assert.equal(m.monthDays.length, 25);
  assert.equal(m.monthDays[0].key, '2026-12-01');
  assert.equal(m.monthDays[24].key, '2026-12-25');
  assert.equal(m.monthDays[24].today, true);
  assert.equal(m.monthDays[24].recorded, true);
  assert.equal(m.monthDays[24].earned, 120);
  assert.equal(m.monthDays[23].recorded, true);
  assert.equal(m.monthDays[23].earned, 120);
  const gap = lib.monthRecap({ '2026-12-24': { today: 50 }, '2026-12-25': { today: 50 } }, '2026-12-25', null, null);
  assert.equal(gap.monthDays[0].recorded, false, 'a day with no record is not recorded');
  assert.equal(gap.monthDays[0].earned, 0);
  assert.equal(gap.monthDays[23].recorded, true);
  assert.equal(m.goal.title, '1 month Game Pass Ultimate');
  assert.equal(m.goal.missing, 11800);
  assert.equal(m.goal.moneyText, '≈ $9.08');
  assert.equal(m.goal.line, '11,800 pts to go ≈ $9.08 · ~99 days at 120/day');
  assert.equal(m.goal.pctText, '21%');
  assert.equal(m.text, 'this month +2,700 pts · avg 108/day · last month +500 pts · +2,200 pts vs last month · best day 180 pts on 12/22 · streak 111 days');
});

test('3.10.0: monthRecap edge cases', () => {
  const lib = recapLib();
  const same = lib.monthRecap({ '2026-11-20': { today: 100 }, '2026-12-24': { today: 50 }, '2026-12-25': { today: 50 } }, '2026-12-25', null, null);
  assert.equal(same.thisMonth, 100);
  assert.equal(same.lastMonth, 100);
  assert.equal(same.delta, 0);
  assert.equal(same.deltaKind, 'same');
  assert.equal(same.deltaText, 'same as last month');
  assert.equal(same.deltaPct, 0);
  assert.equal(same.days, 2);
  assert.equal(same.prevDays, 1);
  assert.deepEqual(same.best, { key: '2026-12-24', label: '12/24', earned: 50 });
  assert.equal(same.text, 'this month +100 pts · avg 50/day · last month +100 pts · same as last month · best day 50 pts on 12/24');

  const down = lib.monthRecap({ '2026-11-20': { today: 300 }, '2026-12-24': { today: 50 }, '2026-12-25': { today: 50 } }, '2026-12-25', null, null);
  assert.equal(down.delta, -200);
  assert.equal(down.deltaKind, 'down');
  assert.equal(down.deltaText, '-200 pts vs last month');
  assert.equal(down.deltaPct, -67);

  const first = lib.monthRecap({ '2026-12-24': { today: 50 }, '2026-12-25': { today: 50 } }, '2026-12-25', null, null);
  assert.equal(first.lastMonth, 0);
  assert.equal(first.deltaKind, 'first');
  assert.equal(first.deltaText, 'first month');
  assert.equal(first.deltaPct, null);
  assert.equal(first.text, 'this month +100 pts · avg 50/day · first month · best day 50 pts on 12/24');

  const streakOnly = lib.monthRecap({}, '2026-12-25', { days: 5, atRisk: true }, null);
  assert.equal(streakOnly.thisMonth, 0);
  assert.equal(streakOnly.lastMonth, 0);
  assert.equal(streakOnly.deltaKind, 'first');
  assert.equal(streakOnly.deltaText, 'first month');
  assert.equal(streakOnly.streakDays, 5);
  assert.equal(streakOnly.atRisk, true);
  assert.equal(streakOnly.best, null);
  assert.equal(streakOnly.monthDays.length, 25);
  assert.equal(streakOnly.text, 'this month +0 pts · first month · streak 5 days');

  assert.equal(lib.monthRecap({}, '2026-12-25', null, null), null);
  assert.equal(lib.monthRecap({}, 'bad', null, null), null);
  assert.equal(lib.monthRecap(null, '2026-12-25', null, null), null);
});

test('3.10.0: goalTracker shows the missing points in dollars when the catalog has a rate', () => {
  const lib = recapLib();
  const g = lib.goalTracker({ title: '1 month Game Pass Ultimate', have: 9346, need: 15000, pace: 120, coupon: 0, rate: { perDollar: 1200, symbol: '$' } }, '2026-12-25');
  assert.equal(g.missing, 5654);
  assert.equal(g.moneyText, '≈ $4.71');
  assert.equal(g.line, '5,654 pts to go ≈ $4.71 · ~48 days at 120/day');
  assert.equal(g.pctText, '62%');
  assert.equal(g.days, 48);
  assert.equal(g.dateKey.length, 10);
  const noRate = lib.goalTracker({ title: '1 month Game Pass Ultimate', have: 9346, need: 15000, pace: 120, coupon: 0 }, '2026-12-25');
  assert.equal(noRate.moneyText, '');
  assert.equal(noRate.line, '5,654 pts to go · ~48 days at 120/day');
  const reached = lib.goalTracker({ title: '1 month Game Pass Ultimate', have: 15000, need: 15000, pace: 120, coupon: 0, rate: { perDollar: 1200, symbol: '$' } }, '2026-12-25');
  assert.equal(reached.moneyText, '');
  assert.equal(reached.line, 'goal reached · 15,000 pts');
  assert.equal(reached.pctText, 'ready');
  const coupon = lib.goalTracker({ title: '1 month Game Pass Ultimate', have: 14800, need: 15000, pace: 120, coupon: 200, rate: { perDollar: 1200, symbol: '$' } }, '2026-12-25');
  assert.equal(coupon.reachedWithCoupon, true);
  assert.equal(coupon.moneyText, '');
  assert.equal(coupon.line, 'ready with your 200 pts coupon');
  const noPace = lib.goalTracker({ title: 'My goal', have: 100, need: 500, pace: 0, coupon: 0, rate: { perDollar: 1000, symbol: '$' } }, '2026-12-25');
  assert.equal(noPace.moneyText, '≈ $0.40');
  assert.equal(noPace.line, '400 pts to go ≈ $0.40 · needs a daily pace');
  assert.equal(lib.goalTracker(null, '2026-12-25'), null);
  assert.equal(lib.goalTracker({ title: 'x', have: 1, need: 0 }, '2026-12-25'), null);
});

test('3.10.0: recapText builds the weekly and the monthly report as plain text', () => {
  const lib = recapLib();
  const week = { range: 'Dec 19 – Dec 25', thisWeek: 900, days7: [
    { key: '2026-12-19', label: '12/19', earned: 100, recorded: true },
    { key: '2026-12-20', label: '12/20', earned: 0, recorded: false },
    { key: '2026-12-25', label: '12/25', earned: 120, recorded: true }
  ], goal: { title: '1 month Game Pass Ultimate', pctText: '62%', line: '5,654 pts to go ≈ $4.71 · ~48 days at 120/day' } };
  const log = { days: { '2026-12-19': { actions: 4, savedSec: 90 }, '2026-12-25': { actions: 1, savedSec: 30 } } };
  const money = { week: { text: '≈ $0.75' }, month: { text: '≈ $1.55' } };
  const t = lib.recapText(week, log, money, 'week');
  assert.equal(t, 'Weekly report · Dec 19 – Dec 25\n+900 pts · 5 tasks done · ~2 min saved · ≈ $0.75\ngoal: 1 month Game Pass Ultimate · 62% · 5,654 pts to go ≈ $4.71 · ~48 days at 120/day\n\n12/19 · +100 pts · 4 tasks\n12/25 · +120 pts · 1 task');
  const month = { range: 'Dec 1 – Dec 25', thisMonth: 1860, monthDays: [
    { key: '2026-12-24', label: '12/24', earned: 120, recorded: true },
    { key: '2026-12-25', label: '12/25', earned: 120, recorded: true }
  ], goal: null };
  const m = lib.recapText(month, { days: { '2026-12-24': { actions: 2, savedSec: 60 } } }, money, 'month');
  assert.equal(m, 'Monthly report · Dec 1 – Dec 25\n+1,860 pts · 2 tasks done · ~1 min saved · ≈ $1.55\n\n12/24 · +120 pts · 2 tasks\n12/25 · +120 pts');
  const bare = lib.recapText({ range: 'Dec 19 – Dec 25', thisWeek: 900, days7: [], goal: null }, {}, null, 'week');
  assert.equal(bare, 'Weekly report · Dec 19 – Dec 25\n+900 pts');
  assert.equal(lib.recapText(null, log, money, 'week'), '');
  assert.equal(lib.savedTimeText(0), '');
  assert.equal(lib.savedTimeText(45), '~45s');
  assert.equal(lib.savedTimeText(120), '~2 min');
  assert.equal(lib.savedTimeText(3900), '~1 h 5 min');
});

test('3.10.0: monthReport adds the tasks done and the time saved this month', () => {
  const lib = recapLib();
  const hist = { '2026-12-24': { today: 120 }, '2026-12-25': { today: 120 } };
  const wk = { days: { '2026-12-01': { actions: 3, savedSec: 60 }, '2026-12-24': { actions: 2, savedSec: 40 }, '2026-11-30': { actions: 9, savedSec: 900 } } };
  const rep = { ready: true, actions: 4, savedSec: 80, items: [] };
  const m = lib.monthReport(wk, hist, '2026-12-25', rep);
  assert.equal(m.actions, 9);
  assert.equal(m.savedSec, 180);
  assert.equal(m.savedText, '~3 min');
  assert.equal(m.days, 3);
  assert.equal(m.pts, 240);
  assert.equal(m.ready, true);
  assert.equal(m.text, '9 tasks done · +240 pts this month · ~3 min saved');
  const empty = lib.monthReport({ days: {} }, {}, '2026-12-25', null);
  assert.equal(empty.ready, false);
  assert.equal(empty.text, '');
  assert.equal(empty.actions, 0);
  assert.equal(empty.pts, null);
  const bad = lib.monthReport(wk, hist, 'bad', rep);
  assert.equal(bad.ready, false);
});

test('3.10.0: the panel has the month view and the copy button in the report card', () => {
  assert.match(source, /const RECAP_VIEW_KEY = 'ra_recap_view_v1';/);
  assert.match(source, /let recapView = 'week';/);
  assert.match(source, /const wrView = el\('button', \{ class: 'wr-view', type: 'button', text: 'month', title: 'Show the monthly report', 'aria-label': 'Show the monthly report', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); toggleRecapView\(\); \} \} \}\);/);
  assert.match(source, /const wrCopy = el\('button', \{ class: 'wr-copy', type: 'button', text: 'copy week', title: 'Copy the weekly report', 'aria-label': 'Copy the weekly report', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); copyRecap\(\); \} \} \}\);/);
  assert.match(source, /const wrSay = el\('span', \{ class: 'wr-say', role: 'status', 'aria-live': 'polite', text: '' \}\);/);
  assert.match(source, /el\('div', \{ class: 'wr-head' \}, wrTitle, wrView, wrRange, wrDelta\),/);
  assert.match(source, /el\('div', \{ class: 'wr-foot' \}, wrTasks, wrCopy, wrSave, wrSay, wrCsv\)\);/);
  assert.match(source, /refs\.wrTitle = wrTitle;\n\s*refs\.wrView = wrView;/);
  assert.match(source, /refs\.wrCopy = wrCopy;\n\s*refs\.wrSay = wrSay;/);
  assert.match(source, /function toggleRecapView\(\) \{\n\s*recapView = recapView === 'week' \? 'month' : \(recapView === 'month' \? 'year' : 'week'\);\n\s*try \{ if \(typeof GM_setValue === 'function'\) GM_setValue\(RECAP_VIEW_KEY, recapView\); \} catch \(e\) \{ \/\* storage blocked \*\/ \}\n\s*weekRecapSig = '';\n\s*try \{ paintWeekRecap\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*\}/);
  assert.match(source, /function copyRecap\(\) \{/);
  assert.match(source, /const text = recapText\(d\.rec, readWeekLog\(\), d\.money, d\.view\);/);
  assert.match(source, /function recapData\(\) \{/);
  assert.match(source, /const month = signedOut \? null : monthRecap\(hist, today, info, goalIn\);/);
  assert.match(source, /const view = recapView === 'year' && year \? 'year' : \(recapView === 'month' && month \? 'month' : 'week'\);/);
  assert.match(source, /refs\.wrTitle\.textContent = yearView \? 'Yearly report' : \(monthView \? 'Monthly report' : 'Weekly report'\);/);
  assert.match(source, /refs\.wrView\.textContent = yearView \? 'week' : \(monthView \? 'year' : 'month'\);/);
  assert.match(source, /refs\.wrThisLabel\.textContent = yearView \? 'this year' : \(monthView \? 'this month' : 'this week'\);/);
  assert.match(source, /refs\.wrPrevLabel\.textContent = yearView \? 'last year' : \(monthView \? 'last month' : 'last week'\);/);
  assert.match(source, /refs\.wrCopy\.textContent = flashOn \? wrCopyFlashText : \(yearView \? 'copy year' : \(monthView \? 'copy month' : 'copy week'\)\);/);
  assert.match(source, /refs\.wrCopy\.setAttribute\('data-copied', flashOn \? \(wrCopyFlashText === 'copied' \? 'yes' : 'no'\) : ''\);/);
  assert.match(source, /if \(refs\.wrSay\) refs\.wrSay\.textContent = flashOn \? \(wrCopyFlashText === 'copied' \? 'Report copied' : 'Copy failed'\) : '';/);
  assert.match(source, /'\.wr-view\{flex:0 0 auto;border:1px solid color-mix\(in srgb,var\(--brass\) 40%,var\(--line\)\);background:color-mix\(in srgb,var\(--brass\) 8%,transparent\);color:var\(--brass\);border-radius:8px;padding:1px 6px;font-size:9\.5px;font-weight:800;cursor:pointer;transition:border-color \.15s ease,color \.15s ease,transform \.15s ease\}',/);
  assert.match(source, /'\.wr-copy\[data-copied="yes"\]\{color:var\(--ok\);border-color:color-mix\(in srgb,var\(--ok\) 45%,var\(--line\)\)\}',/);
  assert.match(source, /'\.wr-say\{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect\(0 0 0 0\);white-space:nowrap\}',/);
  const css = source.slice(source.indexOf("'.agentcard{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css.slice(0, css.indexOf("].join('\\n')"))), false, 'the report CSS has no hex colors');
});

test('3.10.0: the hook payload carries month, weekDays and goal money, and the agent exports the helpers', () => {
  assert.match(source, /month: \(typeof monthRecap === 'function' && stats\.signedIn !== false\) \? monthRecap\(readPtsHistory\(\), todayKey\(\), recapInfo\(\), recapGoal\(\)\) : null,/);
  assert.match(source, /weekDays: \(function \(\) \{\n\s*if \(typeof readWeekLog !== 'function'\) return \{\};\n\s*const log = readWeekLog\(\);\n\s*const out = \{\};\n\s*Object\.keys\(log\.days \|\| \{\}\)\.forEach\(function \(k\) \{\n\s*const row = log\.days\[k\] \|\| \{\};\n\s*out\[k\] = \{ actions: Math\.max\(0, Number\(row\.actions\) \|\| 0\), savedSec: Math\.max\(0, Number\(row\.savedSec\) \|\| 0\) \};\n\s*\}\);\n\s*return out;\n\s*\}\)\(\),/);
  assert.match(source, /const money = rate && !m\.reached \? worthText\(m\.missing, rate\) : '';/);
  assert.match(source, /return \{ title: goalTitleLive\(g\), missing: m\.missing, need: m\.need, percent: m\.percent, reached: m\.reached, forecast: fc \? fc\.text : '', moneyText: money \};/);
  assert.match(source, /monthRecap: monthRecap,\n\s*yearRecap: yearRecap,\n\s*goalTracker: goalTracker,\n\s*goalCelebrate: goalCelebrate,\n\s*yearHeatmap: yearHeatmap,\n\s*inQuietHours: inQuietHours,\n\s*quietEndAt: quietEndAt,\n\s*quietNow: quietNow,\n\s*distractionPause: distractionPause,\n\s*recapText: recapText,\n\s*weekReport: weekReport,\n\s*monthReport: monthReport,\n\s*yearReport: yearReport,/);
  assert.match(source, /scrollPlan: scrollPlan,\n\s*mousePath: mousePath,\n\s*resultCount: resultCount,\n\s*readDelay: readDelay,\n\s*typingPlan: typingPlan,\n\s*typoOf: typoOf,/);
});

test('3.10.0: human search extras: scroll plan with an up step, mouse path, read delay, typing plan with a typo', () => {
  const lib = humanLib();
  assert.deepEqual(lib.scrollPlan(() => 0.1), [50, 100, 62]);
  assert.deepEqual(lib.scrollPlan(() => 0.9), [33, 67, 100]);
  assert.deepEqual(lib.scrollPlan(() => 0.4), [50, 100], 'no up step at 0.4');
  const mp = lib.mousePath({ left: 100, top: 200, width: 200, height: 40 }, () => 0.5);
  assert.equal(mp.length, 4);
  assert.deepEqual(mp[3], { x: 200, y: 222 });
  assert.deepEqual(lib.mousePath(null, () => 0.5).slice(-1)[0], { x: 60, y: 11 });
  const html = '<ol id="b_results"><li class="b_algo"><h2><a href="https://www.example.com/guide">Example</a></h2></li><li class="b_algo"><h2><a href="https://second.example.org/page">Second</a></h2></li><li class="b_algo"><h2><a href="https://third.example.net/x">Third</a></h2></li></ol>';
  assert.equal(lib.resultCount(html), 3);
  assert.equal(lib.resultCount(''), 0);
  assert.equal(lib.resultCount('<div class="b_algo">x</div>'), 1);
  assert.equal(lib.readDelay(html, () => 0.5), 1370);
  assert.equal(lib.readDelay('', () => 0), 900);
  assert.equal(lib.readDelay(html, () => 0), 1170);
  assert.equal(lib.readDelay('<li class="b_algo">1</li><li class="b_algo">2</li><li class="b_algo">3</li><li class="b_algo">4</li><li class="b_algo">5</li><li class="b_algo">6</li><li class="b_algo">7</li><li class="b_algo">8</li><li class="b_algo">9</li><li class="b_algo">10</li>', () => 0), 1620, 'the read pause stops growing at 8 results');
  assert.equal(lib.typoOf('weather t'), 'weather u');
  assert.equal(lib.typoOf('abc'), 'abd');
  assert.equal(lib.typoOf('zzz'), 'zza');
  assert.equal(lib.typoOf(''), '');
  assert.equal(lib.typoOf('123'), '');
  assert.deepEqual(lib.typingPlan('weather today', () => 0.1), ['weath', 'weather u', 'weather t', 'weather today']);
  assert.deepEqual(lib.typingPlan('weather today', () => 0.9), ['weath', 'weather t', 'weather today']);
  assert.deepEqual(lib.typingPlan('news', () => 0.1), ['ne', 'nex', 'new', 'news']);
  assert.deepEqual(lib.typingPlan('', () => 0.1), []);
});

test('3.10.0: the frame runner uses the scroll plan and moves the mouse before the click', () => {
  const make = (opts) => {
    const calls = { credit: [], scroll: [], events: [], click: 0 };
    const link = {
      getBoundingClientRect: () => ({ left: 100, top: 200, width: 200, height: 40 }),
      dispatchEvent: (ev) => { calls.events.push(ev.type + ':' + ev.clientX + ',' + ev.clientY); return true; },
      click: () => { calls.click += 1; }
    };
    const doc = { documentElement: { scrollHeight: 2000 }, querySelector: (sel) => (sel === 'li.b_algo h2 a' ? link : null) };
    const win = { scrollTo: (x, y) => { calls.scroll.push(y); }, MouseEvent: function (type, init) { this.type = type; this.clientX = init.clientX; this.clientY = init.clientY; } };
    const state = { running: true, paused: '', pending: opts.pending || null, nextAt: 0, breakUntil: 0 };
    const code = [
      'let iframeRun = true;',
      'let searchFrame = { contentWindow: win };',
      'let frameScrollQ = "";',
      'let frameScrollDone = false;',
      'const HUMAN_SCROLL_MS = 700;',
      'const HUMAN_SCROLL_CHANCE = 0.45;',
      'const HUMAN_OPEN_CHANCE = 0.22;',
      extractFn('shouldOpenResult'),
      extractFn('scrollSteps'),
      extractFn('scrollPlan'),
      extractFn('mousePath'),
      extractFn('frameScroll'),
      extractFn('frameOpenResult'),
      extractFn('tickFrame'),
      'return { tickFrame: tickFrame, frameScroll: frameScroll, frameOpenResult: frameOpenResult };'
    ].join('\n');
    const fn = new Function('pull', 'state', 'endFrameRun', 'render', 'frameDoc', 'isChallenge', 'frameInfo', 'frameLoadedAt', 'hasResults', 'creditPending', 'pauseRun', 'save', 'startNextSearch', 'SEARCH_ACCEPT_MS', 'win', 'setTimeout', 'Math', code)(
      () => {}, state, () => {}, () => {}, () => doc, () => false, () => opts.info || null, opts.loadedAt == null ? 1200 : opts.loadedAt,
      () => !!opts.results, (p, why) => { calls.credit.push({ p, why }); state.pending = null; }, () => {}, () => {}, () => {}, 15000,
      win, (f) => { f(); return 1; }, (function () { const m = Object.create(Math); m.random = () => opts.rnd; return m; })());
    return { fn, calls, state, doc };
  };
  const p = { query: 'weather today', phase: 'desktop', at: 1000, deadlineAt: 46000, credited: false };
  const low = make({ pending: p, info: { q: 'weather today' }, results: true, rnd: 0.1 });
  low.fn.tickFrame(2000);
  assert.deepEqual(low.calls.scroll, [1000, 2000, 1240], 'scrolls down in 2 steps and back up a bit');
  assert.equal(low.calls.credit.length, 0, 'no credit while the scroll runs');
  low.fn.tickFrame(3000);
  assert.equal(low.calls.credit.length, 1);
  assert.equal(low.calls.click, 1, 'opens the first result after the credit');
  assert.deepEqual(low.calls.events, ['mousemove:125,236', 'mousemove:147,225', 'mousemove:176,217', 'mouseover:176,217'], 'moves the mouse along a short path and hovers the link before the click');
  const high = make({ pending: p, info: { q: 'weather today' }, results: true, rnd: 0.9 });
  high.fn.tickFrame(2000);
  assert.deepEqual(high.calls.scroll, [660, 1340, 2000], 'scrolls down in 3 steps');
  high.fn.tickFrame(3000);
  assert.equal(high.calls.credit.length, 1);
  assert.equal(high.calls.click, 0, 'no result opened on this search');
  assert.deepEqual(high.calls.events, []);
  const noLink = make({ pending: p, info: { q: 'weather today' }, results: true, rnd: 0.1 });
  noLink.doc.querySelector = () => null;
  assert.equal(noLink.fn.frameOpenResult(noLink.doc), false, 'no link: no click');
});

test('3.10.0: the HTTP runner uses the typing plan and the read delay', () => {
  const make = (opts) => {
    const calls = [];
    const timers = [];
    let now = 0;
    const fakeSetTimeout = (fn, ms) => { const id = timers.length + 1; timers.push({ id, fn, at: now + (Number(ms) || 0) }); return id; };
    const fakeClearTimeout = (id) => { const t = timers.find((x) => x.id === id); if (t) t.fn = null; };
    const flush = () => {
      let guard = 0;
      while (guard < 500) {
        guard += 1;
        const live = timers.filter((t) => t.fn);
        if (!live.length) break;
        live.sort((a, b) => a.at - b.at || a.id - b.id);
        const t = live[0];
        now = t.at;
        const fn = t.fn;
        t.fn = null;
        fn();
      }
    };
    const fakeMath = Object.create(Math); fakeMath.random = () => opts.rnd;
    const gm = (o) => {
      calls.push({ method: o.method, url: o.url, headers: o.headers || {}, data: o.data || '' });
      if (o.method === 'GET') {
        if (/osjson\.aspx/.test(o.url)) { o.onload({ status: 200, responseText: '["x",["y"]]' }); return; }
        if (/first=11/.test(o.url)) { o.onload({ status: 200, responseText: '<html>page 2</html>' }); return; }
        if (/example\.com/.test(o.url)) { o.onload({ status: 200, responseText: '<html>result page</html>' }); return; }
        o.onload({ status: 200, responseText: '<html>IG:"0123456789abcdef0123456789abcdef"<ol id="b_results"><li class="b_algo"><h2><a href="https://www.example.com/guide">Example</a></h2></li></ol></html>' });
        return;
      }
      o.onload({ status: 200, responseText: 'ok' });
    };
    const code = [
      "const MOBILE_SEARCH_UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0';",
      "const SUGGEST_URL = 'https://api.bing.com/osjson.aspx?query=';",
      'const HUMAN_TYPE_GAP_MS = 90;',
      'const HUMAN_READ_MS = 900;',
      'const HUMAN_SCROLL_MS = 700;',
      'const HUMAN_RESULT_MS = 1500;',
      'const HUMAN_SCROLL_CHANCE = 0.45;',
      'const HUMAN_OPEN_CHANCE = 0.22;',
      'const THINKING_MIN_MS = 200;',
      'const THINKING_MAX_MS = 600;',
      extractFn('cleanQuery'),
      extractFn('suggestUrl'),
      extractFn('httpSearchUrl'),
      extractFn('searchIgFromHtml'),
      extractFn('httpPost'),
      extractFn('httpSearchCredit'),
      extractFn('typingChunks'),
      extractFn('typingDelays'),
      extractFn('resultHost'),
      extractFn('pickResultLink'),
      extractFn('shouldScroll'),
      extractFn('shouldOpenResult'),
      extractFn('scrollSteps'),
      extractFn('resultCount'),
      extractFn('readDelay'),
      extractFn('typoOf'),
      extractFn('typingPlan'),
      extractFn('thinkingPause'),
      extractFn('httpScrollUrl'),
      extractFn('humanGet'),
      extractFn('humanType'),
      extractFn('humanAfterSearch'),
      extractFn('httpSearchStep'),
      'return { step: httpSearchStep, type: humanType, after: humanAfterSearch };'
    ].join('\n');
    const fns = new Function('GM_xmlhttpRequest', 'setTimeout', 'clearTimeout', 'Math', code)(gm, fakeSetTimeout, fakeClearTimeout, fakeMath);
    return { fns, calls, flush };
  };
  const typo = make({ rnd: 0.1 });
  let ok = null;
  typo.fns.step('weather today', 'desktop', (v) => { ok = v; });
  typo.flush();
  assert.equal(ok, true);
  assert.equal(typo.calls.filter((c) => /osjson/.test(c.url)).length, 4, '4 typed steps: the typo and the fix');
  assert.equal(typo.calls[1].url, 'https://api.bing.com/osjson.aspx?query=weather%20u');
  assert.equal(typo.calls[2].url, 'https://api.bing.com/osjson.aspx?query=weather%20t');
  assert.equal(typo.calls[3].url, 'https://api.bing.com/osjson.aspx?query=weather%20today');
  assert.equal(typo.calls[4].url, 'https://www.bing.com/search?q=weather%20today&form=QBLH', 'the search still goes out with the real query');
  assert.match(source, /const chunks = typingPlan\(query\);/);
  assert.match(source, /const read = readDelay\(body\);/);
  assert.match(source, /const steps = scrollPlan\(\);/);
  assert.match(source, /const path = mousePath\(a\.getBoundingClientRect\(\)\);/);
  const plain = make({ rnd: 0.9 });
  let ok2 = null;
  plain.fns.step('weather today', 'desktop', (v) => { ok2 = v; });
  plain.flush();
  assert.equal(ok2, true);
  assert.equal(plain.calls.filter((c) => /osjson/.test(c.url)).length, 3, 'no typo at 0.9: 3 typed steps');
  assert.equal(plain.calls.filter((c) => /\/search\?q=/.test(c.url)).length, 1);
});

test('3.10.0: the extension version is 3.10.0 everywhere', () => {
  const manifest = JSON.parse(ext('manifest.json'));
  assert.equal(manifest.version, '3.49.0');
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('update.js'), /Rewards Automator 3\.49\.0 - update page\./);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0 - Edge extension background/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0 - Edge extension content script/);
  assert.match(ext('popup.html'), /v3\.49\.0/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  const copy = fs.readFileSync(path.join(root, 'extension', 'rewards-automator.user.js'), 'utf8');
  assert.match(copy, /\/\/ @version\s+3\.49\.0/);
  assert.match(copy, /const VERSION = '3\.49\.0';/);
});

test('3.10.0: the extension popup shows the month view and copies the report', () => {
  const html = ext('popup.html');
  assert.match(html, /<p class="status" id="status">Open bing\.com to start\.<\/p>\n\s*<div class="actions">/);
  assert.match(html, /<div class="week-head"><span class="week-title" id="weekTitle">Weekly report<\/span><span class="week-range" id="weekRange"><\/span><span class="week-delta" id="weekDelta" data-kind="same"><\/span><\/div>/);
  assert.match(html, /<span class="week-label" id="weekThisLabel">this week<\/span>/);
  assert.match(html, /<span class="week-label" id="weekPrevLabel">last week<\/span>/);
  assert.match(html, /<div class="week-foot"><button class="week-view" id="weekView" type="button" title="Show the monthly report" aria-label="Show the monthly report">month ›<\/button><button class="week-copy" id="weekCopy" type="button" title="Copy the weekly report" aria-label="Copy the weekly report">copy week<\/button><span class="week-say" id="weekSay" role="status" aria-live="polite"><\/span><\/div>/);
  const js = ext('popup.js');
  assert.match(js, /let weekView = 'week';/);
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
  assert.match(js, /function recapText\(rec, days, money, view\) \{/);
  assert.match(js, /const savedView = await storageGet\(\['ra_week_view_v1'\]\);\n\s*weekView = savedView && \(savedView\.ra_week_view_v1 === 'month' \|\| savedView\.ra_week_view_v1 === 'year'\) \? savedView\.ra_week_view_v1 : 'week';/);
  assert.match(js, /\$\('weekView'\)\.addEventListener\('click', function \(\) \{\n\s*weekView = weekView === 'week' \? 'month' : \(weekView === 'month' \? 'year' : 'week'\);\n\s*try \{ chrome\.storage\.local\.set\(\{ ra_week_view_v1: weekView \}\); \} catch \(e\) \{ \/\* ignore \*\/ \}\n\s*paint\(\);\n\}\);/);
  assert.match(js, /\$\('weekCopy'\)\.addEventListener\('click', async function \(\) \{/);
  assert.match(js, /const text = recapText\(rec, st\.weekDays \|\| \{\}, st\.money \|\| null, yearView \? 'year' : \(monthView \? 'month' : 'week'\)\);/);
  assert.match(js, /weekCopyFlashUntil = Date\.now\(\) \+ 1800;\n\s*weekCopyFlashText = ok \? 'copied' : 'failed';/);
  assert.match(js, /\$\('weekTitle'\)\.textContent = yearView \? 'Yearly report' : \(monthView \? 'Monthly report' : 'Weekly report'\);/);
  assert.match(js, /\$\('weekThisLabel'\)\.textContent = yearView \? 'this year' : \(monthView \? 'this month' : 'this week'\);/);
  assert.match(js, /\$\('weekPrevLabel'\)\.textContent = yearView \? 'last year' : \(monthView \? 'last month' : 'last week'\);/);
  assert.match(js, /vBtn\.textContent = yearView \? '‹ week' : \(monthView \? 'year ›' : 'month ›'\);/);
  assert.match(js, /cBtn\.textContent = flashOn \? weekCopyFlashText : \(yearView \? 'copy year' : \(monthView \? 'copy month' : 'copy week'\)\);/);
  assert.match(js, /\$\('goalLine'\)\.textContent = gl\.reached \? 'goal reached · ' \+ fmt\(gl\.need\) \+ ' pts' : fmt\(gl\.missing\) \+ ' pts to go' \+ \(gl\.moneyText \? ' ' \+ gl\.moneyText : ''\) \+ ' · ' \+ fmt\(gl\.need\) \+ ' pts' \+ \(gl\.forecast \? ' · ' \+ gl\.forecast : ''\);/);
  const css = ext('popup.css');
  assert.match(css, /\.week-foot \{ display: flex; align-items: center; gap: 6px; margin-top: 6px; padding-top: 6px; border-top: 1px solid var\(--line-soft\); \}/);
  assert.match(css, /\.week-view \{ color: var\(--brass\); border: 1px solid rgba\(233, 176, 74, \.42\); \}/);
  assert.match(css, /\.week-copy\[data-copied="yes"\] \{ color: var\(--ok\); border-color: rgba\(103, 211, 145, \.45\); background: rgba\(103, 211, 145, \.1\); \}/);
  assert.match(css, /\.week-say \{ position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect\(0 0 0 0\); white-space: nowrap; border: 0; \}/);
});

test('3.10.0: the docs cover 3.10.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs/SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs/AGENT.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.10.0.md'), 'utf8');
  assert.match(readme, /## What 3\.10\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(readme, /Monthly report, copy report, goal in dollars/);
  assert.match(readme, /monthRecap\(history, today, streak, goal\)/);
  assert.match(readme, /goalTracker\(goal, day\)/);
  assert.match(readme, /recapText\(rec, wk, money, view\)/);
  assert.match(readme, /monthReport\(wk, history, today, todayRep\)/);
  assert.match(readme, /scrollPlan\(rnd\)/);
  assert.match(readme, /mousePath\(rect, rnd\)/);
  assert.match(readme, /New in 3\.10\.0: daily target, weekend off, pause until tomorrow, polish · quiet hours, year in points, polish · yearly report, related searches, polish/);
  assert.match(readme, /tests\/round370\.test\.js/);
  assert.match(readme, /\d+ checks/);
  assert.match(changelog, /^## 3\.10\.0 - 2026-12-26/m);
  assert.match(changelog, /monthRecap\(history, today, streak, goal\)/);
  assert.match(changelog, /goalTracker\(goal, day\)/);
  assert.match(changelog, /recapText\(rec, wk, money, view\)/);
  assert.match(safety, /## Monthly report, copy report and goal in dollars/);
  assert.match(safety, /ra_recap_view_v1/);
  assert.match(safety, /ra_week_view_v1/);
  assert.match(safety, /62 days/);
  assert.match(agentDoc, /## Daily target, weekend off and pause until tomorrow \(3\.10\.0\)/);
  assert.match(agentDoc, /monthRecap\(history, today, streak, goal\)/);
  assert.match(agentDoc, /goalTracker\(goal, day\)/);
  assert.match(agentDoc, /recapText\(rec, wk, money, view\)/);
  assert.match(agentDoc, /monthReport\(wk, history, today, todayRep\)/);
  assert.match(agentDoc, /scrollPlan\(rnd\)/);
  assert.match(doc, /# Round 3\.10\.0 — daily target, weekend off, pause until tomorrow, quiet presets/);
  assert.match(doc, /## 1\. Research/);
  assert.match(doc, /## 2\. Design/);
  assert.match(doc, /### Daily target/);
  assert.match(doc, /### UI and docs/);
  assert.match(doc, /### Pause until tomorrow/);
  assert.match(doc, /### Quiet hours presets/);
  assert.match(doc, /tools\/agent-gate\.mjs/);
});

test('3.10.0: the Edge gate tool covers the month report, copy, goal dollars and human mouse', () => {
  const tool = fs.readFileSync(path.join(root, 'tools/agent-gate.mjs'), 'utf8');
  assert.match(tool, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(tool, /add\('monthRecap',/);
  assert.match(tool, /add\('monthCard',/);
  assert.match(tool, /add\('copyRecap',/);
  assert.match(tool, /add\('humanMouse',/);
  assert.match(tool, /add\('goalMoney',/);
  assert.match(tool, /A\.monthRecap\(wHist, wToday, \{ days: 111, atRisk: false \}, moGoal\)/);
  assert.match(tool, /A\.goalTracker\(\{ title: '1 month Game Pass Ultimate', have: 9346, need: 15000, pace: 120, coupon: 0, rate: \{ perDollar: 1200, symbol: '\$' \} \}, '2026-12-25'\)/);
  assert.match(tool, /A\.scrollPlan\(\(\) => 0\.1\)/);
  assert.match(tool, /A\.mousePath\(\{ left: 100, top: 200, width: 200, height: 40 \}, \(\) => 0\.5\)/);
  assert.match(tool, /A\.typingPlan\('weather today', \(\) => 0\.1\)/);
  assert.match(tool, /A\.recapText\(A\.weekRecap\(wHist, wToday, \{ days: 111, atRisk: false \}, null\), \{ days: \{\} \}, cMoney, 'week'\)/);
  assert.match(tool, /const cMoney = A\.moneySummary\(wHist, wToday, A\.stats, null\);/);
  assert.match(tool, /ext\.version === '3\.49\.0'/);
  assert.match(tool, /A\.version === '3\.49\.0'/);
  const gate = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  assert.equal(gate.ok, true);
  assert.equal(gate.edge, '159.0.4402.78');
  assert.equal(gate.version, '3.49.0');
  assert.deepEqual(gate.errors, []);
  const names = gate.checks.map((c) => c.name);
  for (const n of ['monthRecap', 'monthCard', 'copyRecap', 'humanMouse', 'goalMoney']) assert.ok(names.includes(n), 'gate check ' + n);
  assert.ok(gate.checks.every((c) => c.ok === true), 'every gate check passes');
  assert.ok(gate.checks.length >= 48, 'at least 36 gate checks');
});

test('3.10.0: the popup gate tool checks the month view and the copy button in Edge', () => {
  const tool = fs.readFileSync(path.join(root, 'tools/popup-gate.mjs'), 'utf8');
  assert.match(tool, /msedge\.exe/);
  assert.match(tool, /popup-gate\.json/);
  assert.match(tool, /extension', 'popup\.html'/);
  assert.match(tool, /window\.__RA_EXT_HOOK__\.status\(\)/);
  assert.match(tool, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(tool, /add\('popupMonth',/);
  assert.match(tool, /add\('popupCopy',/);
  assert.match(tool, /payload\.month\.thisMonth === 1680/);
  assert.match(tool, /payload\.weekDays && typeof payload\.weekDays === 'object'/);
  assert.match(tool, /payload\.goal\.moneyText === '≈ \$4\.71'/);
  assert.match(tool, /pm\.weekTitle === 'Monthly report'/);
  assert.match(tool, /pc\.label === 'copied'/);
  const gate = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(gate.ok, true);
  assert.equal(gate.edge, '159.0.4402.78');
  assert.equal(gate.browser, '159.0.4402.78');
  assert.equal(gate.version, '3.49.0');
  assert.deepEqual(gate.errors, []);
  assert.deepEqual(gate.checks.map((c) => c.name), ['payload', 'payloadForecast', 'payloadRisk', 'payloadSuspended', 'popup', 'popupPlan', 'popupDone', 'popupTrend', 'popupCompact', 'popupSmall', 'popupTier', 'popupTierNext', 'popupQuiet', 'popupTarget', 'popupWeekend', 'popupSnooze', 'popupSnooze15', 'popupWeekTarget', 'popupWeekTargetLine', 'popupWarmup', 'popupHealth', 'popupForecast', 'popupGoal', 'popupWeek', 'popupWeekBars', 'popupWeekGoal', 'popupMoney', 'popupQuick', 'popupQuickClick', 'popupSourcesCopy', 'popupRestore', 'popupRestoreCopy', 'popupRestoreClose', 'popupSmallFixes', 'popupMonth', 'popupCopy', 'popupYear', 'popupCopyYear', 'popupAgent', 'popupRepoAgent', 'popupRisk', 'popupRiskCta', 'popupBadge', 'popupPause', 'popupOnboard', 'popupUpdateIdle', 'popupOnboardOpen', 'popupUpdate', 'popupUpdateCheck', 'popupUpdateReady', 'popupUpdateNow', 'popupSuspended', 'popupAppealCopy', 'popupBack']);
  assert.ok(gate.checks.every((c) => c.ok === true), 'every popup gate check passes');
});

test('3.10.0: the render tool covers the month view', () => {
  const render = fs.readFileSync(path.join(root, 'tools/render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /weekRecapTitleTxt: sh\.querySelector\('\.weekrecap \.wr-title'\) && sh\.querySelector\('\.weekrecap \.wr-title'\)\.textContent,/);
  assert.match(render, /weekRecapView: sh\.querySelector\('\.weekrecap \.wr-view'\) && sh\.querySelector\('\.weekrecap \.wr-view'\)\.textContent,/);
  assert.match(render, /weekRecapCopy: sh\.querySelector\('\.weekrecap \.wr-copy'\) && sh\.querySelector\('\.weekrecap \.wr-copy'\)\.textContent,/);
  assert.match(render, /panel-weekrecap-month-1440x900\.png/);
  assert.match(render, /result\.weekRecap\.month\.title === 'Monthly report'/);
  assert.match(render, /result\.weekRecap\.month\.thisMonth === '\+1,860 pts'/);
  assert.match(render, /result\.weekRecap\.month\.prevMonth === '\+0 pts'/);
  assert.match(render, /result\.weekRecap\.month\.delta === 'first month'/);
  assert.match(render, /result\.weekRecap\.month\.view === 'year'/);
  assert.match(render, /result\.weekRecap\.month\.copy === 'copy month'/);
  assert.match(render, /result\.weekRecap\.month\.goalLine === '5,654 pts to go ≈ \$4\.71 · ~48 days at 120\/day'/);
  assert.match(render, /result\.weekRecap\.simple\.goalLine === '5,654 pts to go ≈ \$4\.71 · ~48 days at 120\/day'/);
  assert.match(render, /result\.weekRecap\.none\.goalLine === '2,654 pts to go ≈ \$2\.21 · ~23 days at 120\/day'/);
});

test('3.10.0: the package covers 3.10.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.10.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(sums, /rewards-automator\.user\.js/);
});
