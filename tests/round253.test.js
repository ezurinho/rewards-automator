'use strict';

// 2.53.0 checks (no browser, no network): esteban's report.
// "dice 20/20 cuando me faltan muchos puntos, voy 65 de 200, no continua" and
// "quiero el ui mas simple".
// 1) the hero ring shows the real daily points (65 of 200 pts), not the plan;
// 2) the plan line and the status line show the real points left;
// 3) auto plans every missing search (65 of 200 -> 27 searches), no 20 cap;
// 4) Simple mode hides the extras (mode picker, phase chips, RGB, pills,
//    last run, goal list, worth line); Advanced keeps everything;
// 5) version pins.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

const cssStart = source.indexOf('const CSS = [');
const cssEnd = source.indexOf("].join('\\n');", cssStart);
const css = source.slice(cssStart, cssEnd);

test('2.53.0: heroProgress shows the real daily points, not the planned searches', () => {
  const f = new Function('pointsPerSearchOf', 'totalPlanned', 'totalDone', extractFn('heroProgress') + '\nreturn heroProgress;')(() => 5, () => 20, () => 20);
  const hp = f({ desktop: 65, desktopMax: 200, mobile: 0, mobileMax: 0 });
  assert.equal(hp.kind, 'points');
  assert.equal(hp.done, 65);
  assert.equal(hp.max, 200);
  assert.equal(hp.pct, 33);
  assert.equal(hp.left, 135);
  assert.equal(hp.leftSearches, 27);
  assert.equal(hp.num, '65');
  assert.equal(hp.of, 'of 200 pts');
  assert.equal(hp.pctText, '33%');
  assert.equal(hp.label, 'Points today');
  const both = f({ desktop: 65, desktopMax: 200, mobile: 10, mobileMax: 50 });
  assert.equal(both.done, 75);
  assert.equal(both.max, 250);
  assert.equal(both.left, 175);
  assert.equal(both.leftSearches, 35);
  const done = f({ desktop: 200, desktopMax: 200, mobile: 0, mobileMax: 0 });
  assert.equal(done.pct, 100);
  assert.equal(done.left, 0);
  assert.equal(done.leftSearches, 0);
  const plan = f({});
  assert.equal(plan.kind, 'plan');
  assert.equal(plan.num, '20');
  assert.equal(plan.of, 'of 20');
  assert.equal(plan.pct, 100);
  assert.equal(plan.label, 'Searches today');
  const out = f({ desktop: 65, desktopMax: 200, signedIn: false });
  assert.equal(out.kind, 'plan', 'signed out: no points, plan fallback');
  const pps = new Function('pointsPerSearchOf', 'totalPlanned', 'totalDone', extractFn('heroProgress') + '\nreturn heroProgress;')(() => 10, () => 0, () => 0);
  assert.equal(pps({ desktop: 65, desktopMax: 200 }).leftSearches, 14, '10 pts a search: 135 pts = 14 searches');
});

test('2.53.0: searchPointsLeft and planActions show the real points left', () => {
  const sp = new Function(extractFn('searchPointsLeft') + '\nreturn searchPointsLeft;')();
  assert.equal(sp({ desktop: 65, desktopMax: 200 }), 135);
  assert.equal(sp({ desktop: 65, desktopMax: 200, mobile: 10, mobileMax: 50 }), 175);
  assert.equal(sp({ desktop: 200, desktopMax: 200 }), 0);
  assert.equal(sp({}), null);
  assert.equal(sp(null), null);

  const fns = new Function('pointsPerSearchOf', 'searchesLeft', 'fmtPts', 'goalStatusOf', 'goalFromCardText', 'parseGoalsFromText', 'goalsForDisplay', 'dailySetItems', 'searchPointsLeft',
    'const POINTS_PER_SEARCH = 5;\n' + extractFn('pointsPerSearchOf') + '\n' + extractFn('searchesLeft') + '\n' + extractFn('fmtPts') + '\n' + extractFn('searchPointsLeft') + '\n' + extractFn('planActions') + '\nreturn { planActions: planActions };'
  )(() => 5, (s) => Math.ceil(((s.desktopMax - s.desktop) + ((s.mobileMax || 0) - (s.mobile || 0))) / 5), (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','), () => 'pending', () => null, () => [], () => [], () => [], (s) => (s.desktop != null && s.desktopMax != null ? Math.max(0, s.desktopMax - s.desktop) : null));
  const plan = fns.planActions({ signedIn: true, points: 9000, desktop: 65, desktopMax: 200, mobile: 0, mobileMax: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [] });
  assert.equal(plan.pointsLeft, 135);
  assert.equal(plan.searches, 27);
  assert.equal(plan.text, '135 pts left · 27 searches');
  const done = fns.planActions({ signedIn: true, points: 9000, desktop: 200, desktopMax: 200, mobile: 0, mobileMax: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [] });
  assert.equal(done.pointsLeft, 0);
  assert.equal(done.text, 'all done for today');
});

test('2.53.0: statusText shows the real points left while idle and while running', () => {
  const make = (state, stats) => new Function('state', 'stats', 'NO_CREDIT_COOLDOWN_MS', 'totalDone', 'totalPlanned', 'searchesLeft', 'dayWorkLeft', 'dayDoneToday', 'pendingTaskNames', 'formatTime', 'fmtClock', 'todayKey', 'dailyDayKey', 'searchPointsLeft', 'fmtPts',
    extractFn('statusText') + '\nreturn statusText;'
  )(state, stats, 30 * 60000, () => state.done || 0, () => state.total || 0, (s) => s.left, () => ({ any: true, goals: [], extras: false }), () => false, () => [], () => '12:00', () => '0:08', () => '2026-12-22', () => '2026-12-22', (s) => (s.desktop != null && s.desktopMax != null ? Math.max(0, s.desktopMax - s.desktop) : null), (n) => String(n));
  const idle = { running: false, autoDaily: true, autoPaused: false, paused: '', dailyOnly: false, workTab: false, done: 0, total: 27 };
  assert.equal(make(idle, { left: 27, desktop: 65, desktopMax: 200, mobile: 0, mobileMax: 0 })(), 'Starting automatically: 135 pts left (27 searches).');
  assert.equal(make(Object.assign({}, idle, { autoDaily: false }), { left: 27, desktop: 65, desktopMax: 200, mobile: 0, mobileMax: 0 })(), 'Auto is off. Switch it on: 135 pts left (27 searches).');
  assert.equal(make(idle, { left: 1, desktop: 195, desktopMax: 200, mobile: 0, mobileMax: 0 })(), 'Starting automatically: 5 pts left (1 search).');
  assert.equal(make(idle, { left: 20, dailySetDone: 3, dailySetMax: 3, claimable: 0 })(), 'Starting automatically on this tab: 20 searches left.', 'no counters: the old search text stays');
  const run = { running: true, autoDaily: true, autoPaused: false, paused: '', dailyOnly: false, workTab: true, done: 12, total: 27, nextAt: 0, breakUntil: 0 };
  assert.equal(make(run, { left: 27, desktop: 65, desktopMax: 200, mobile: 0, mobileMax: 0 })(), 'Searching… 135 pts left · 12/27 done.');
  assert.equal(make(Object.assign({}, run, { nextAt: Date.now() + 8000 }), { left: 27, desktop: 65, desktopMax: 200, mobile: 0, mobileMax: 0 })(), 'Next search in 0:08 · 135 pts left · 12/27 done.');
  assert.match(source, /return state\.autoDaily \? 'Starting automatically: ' \+ n \+ '\.' : 'Auto is off\. Switch it on: ' \+ n \+ '\.';/);
  assert.match(source, /const leftTxt = ptsLeft != null && ptsLeft > 0 \? fmtPts\(ptsLeft\) \+ ' pts left · ' : '';/);
});

test('2.53.0: auto plans every missing search (65 of 200 -> 27 searches), not a flat 20', () => {
  const auto = new Function('todayKey', 'dailyDayKey', 'dailyDoneToday', extractFn('autoStartPlan') + '\nreturn autoStartPlan;')(() => '2026-12-22', () => '2026-12-22', () => false);
  const now = 1000000;
  const st = { autoDaily: true, autoPaused: false, workTab: false, running: false, paused: '', autoCooldownUntil: 0, goalSearchDay: '' };
  assert.deepEqual(auto(now, 'rewards.bing.com', { at: now, left: 27, desktopLeft: 27, mobileLeft: 0 }, st), { searches: 27, desktop: 14, mobile: 13 }, '65 of 200 pts: 27 searches, not 20');
  assert.deepEqual(auto(now, 'rewards.bing.com', { at: now, left: 40, desktopLeft: 40, mobileLeft: 0 }, st), { searches: 40, desktop: 20, mobile: 20 }, '0 of 200 pts: 40 searches');
  assert.deepEqual(auto(now, 'rewards.bing.com', { at: now, left: 27, desktopLeft: 19, mobileLeft: 8 }, st), { searches: 27, desktop: 19, mobile: 8 }, 'desktop and mobile both planned');
  assert.deepEqual(auto(now, 'rewards.bing.com', { at: now, left: 200, desktopLeft: 200, mobileLeft: 0 }, st), { searches: 100, desktop: 50, mobile: 50 }, 'one phase never plans more than 100');
  assert.equal(auto(now, 'rewards.bing.com', { at: now, left: 0, desktopLeft: 0, mobileLeft: 0 }, st), null, 'nothing left: no start');
  assert.equal(auto(now, 'rewards.bing.com', { at: now, left: 27, desktopLeft: 27, mobileLeft: 0 }, Object.assign({}, st, { autoRuns: 6, autoRunsDay: '2026-12-22' })), null, 'still at most 6 auto starts a day');
  assert.doesNotMatch(extractFn('autoStartPlan'), /const cap = 20/, 'the flat 20 cap is gone');
  assert.match(source, /const AUTO_FALLBACK_SEARCHES = 40;/);
  assert.match(source, /let d = Math\.min\(Math\.floor\(desktopLeft\), 100\);/);
  assert.match(source, /let m = Math\.min\(Math\.floor\(mobileLeft\), 100\);/);
});

test('2.53.0: the panel uses the real points in the ring, the label and the phase chips', () => {
  assert.match(source, /const heroLabel = el\('span', \{ class: 'hero-label', text: 'Searches today' \}\);/);
  assert.match(source, /el\('div', \{ class: 'meter-head' \}, heroLabel, meterPct\)/);
  assert.match(source, /heroLabel: heroLabel, ringFill: ringFill, rail: rail/);
  assert.match(source, /const hp = heroProgress\(stats\);/);
  assert.match(source, /refs\.meterNum\.textContent = hp\.num;/);
  assert.match(source, /refs\.meterOf\.textContent = hp\.of;/);
  assert.match(source, /refs\.meterPct\.textContent = hp\.pctText;/);
  assert.match(source, /refs\.heroLabel\.textContent = hp\.label;/);
  assert.match(source, /const liveMax = stats\[key \+ 'Max'\] != null \? Number\(stats\[key \+ 'Max'\]\) : null;/);
  assert.match(source, /const hasLive = liveGot != null && liveMax != null && liveMax > 0 && stats\.signedIn !== false;/);
  assert.match(source, /if \(b\) b\.textContent = got \+ '\/' \+ max;/);
  assert.match(source, /const needNow = searchesLeft\(stats\);/);
  assert.match(source, /if \(!simpleUi && needNow != null && total - done > needNow \+ 1\) over = 'More searches than you need today \(' \+ needNow \+ ' left\)\. Extra searches may not count\.';/);
  assert.doesNotMatch(source, /Above the usual daily cap/);
  assert.match(source, /'aria-label': 'Today progress'/);
});

test('2.53.0: Simple mode hides the extras, Advanced keeps everything', () => {
  assert.match(css, /\.card\[data-ui="simple"\] \.modes,\.card\[data-ui="simple"\] \.phases,\.card\[data-ui="simple"\] \.rgbbtn,\.card\[data-ui="simple"\] \.lastrun,\.card\[data-ui="simple"\] \.goals-list,\.card\[data-ui="simple"\] \.goal-worth\{display:none\}/);
  assert.match(css, /\[data-ui="simple"\] \.today-meta\{display:none\}/);
  assert.match(css, /\.card\[data-ui="simple"\] \.streakrow\{display:none\}/);
  assert.match(css, /\.card\[data-ui="simple"\] \.section-label,\.card\[data-ui="simple"\] \.grid,\.card\[data-ui="simple"\] \.autoday,\.card\[data-ui="simple"\] \.socials,\.card\[data-ui="simple"\] \.debugline\{display:none\}/);
  assert.match(source, /uiMode = String\(GM_getValue\(UI_MODE_KEY, 'simple'\)\) === 'advanced' \? 'advanced' : 'simple';/);
  // 2.61.0: Simple is only the basics: the Today box, the reset countdown,
  // the claim pill, the daily set chips and the update card are Advanced only.
  const simple261 = css.slice(css.indexOf('.card[data-ui="simple"] .autopill'), css.indexOf('}', css.indexOf('.card[data-ui="simple"] .autopill')));
  assert.ok(simple261.includes('.card[data-ui="simple"] .today'), 'the today box is hidden in Simple');
  assert.ok(simple261.includes('.card[data-ui="simple"] .resetline'), 'the reset countdown is hidden in Simple');
  assert.ok(simple261.includes('.card[data-ui="simple"] .goal-claim'), 'the claim pill is hidden in Simple');
  assert.ok(simple261.includes('.card[data-ui="simple"] .changelog'), 'the update card is hidden in Simple');
  assert.ok(simple261.includes('.card[data-ui="simple"] .goal-sub'), 'the goal sub line is hidden in Simple');
  assert.ok(simple261.includes('.card[data-ui="simple"] .meter-pct'), 'the percent chip is hidden in Simple');
  assert.ok(simple261.includes('.card[data-ui="simple"] .autopill'), 'the auto pill is hidden in Simple');
  assert.ok(simple261.includes('.card[data-ui="simple"] .subtitle'), 'the subtitle is hidden in Simple');
  assert.ok(simple261.includes('.card[data-ui="simple"] .goal-edit'), 'the change goal button is hidden in Simple');
  assert.ok(simple261.includes('.card[data-ui="simple"] .goal-label'), 'the Goal label is hidden in Simple');
  assert.match(css, /\.card\[data-ui="simple"\] \.goal\{background:none;border:0;box-shadow:none;padding:2px 0 0\}/);
});

test('2.53.0: version pins', () => {
  assert.match(source, /@version\s+3\.11\.0/);
  assert.match(source, /const VERSION = '3\.11\.0';/);
  assert.match(source, /const AUTO_FALLBACK_SEARCHES = 40;/);
});
