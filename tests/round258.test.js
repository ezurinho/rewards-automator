'use strict';

// 2.58.0 checks (no browser, no network): the invisible HTTP search runner,
// the slow-credit grace, the flyout on rewards.bing.com, the balance/today
// split, the clean /earn goals and the optional goals list.
// 1) the HTTP runner sends the search page and the two report calls, fails
//    cleanly and falls back after two fails;
// 2) startRun picks the HTTP runner first; tick, watchdog and shutdown use it;
// 3) a credit that shows up late is not counted as no credit;
// 4) the flyout works on rewards.bing.com, claimable 0 on "No Points Claim
//    Data" and SearchMultiplier does not change the points per search;
// 5) readSearchCounter ignores the streak line; parsePointsCounters reads the
//    balance and today apart; mergeStats ignores empty lists;
// 6) maybeDailySet waits for the live numbers and marks a finished set;
//    maybeClaimWorker waits for the live numbers;
// 7) readEarnGoals reads every /earn section with clean titles, progress and
//    status; readGoalsFromPage skips the text parser when they exist;
// 8) goalsForDisplay shows all goals: streaks, stamps, streak bonus and the
//    page goals, without duplicates; planActions skips grouped goals;
// 9) the Goals button hides and shows the list; Simple hides the goal box
//    until a goal is set; version pins.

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

const httpCode = [
  'let httpRun = false;',
  'let httpStep = null;',
  'const state = { running: true, paused: "", workTab: false, runner: "", pending: null, pendingSince: 0, nextAt: 0, workTabPing: 0, dailyOnly: false, dailyOnlyAt: 0 };',
  'const save = () => {};',
  'const render = () => {};',
  extractFn('canHttpSearch'),
  extractFn('httpSearchUrl'),
  extractFn('searchIgFromHtml'),
  extractFn('httpPost'),
  extractFn('httpSearchCredit'),
  extractFn('httpSearchStep'),
  extractFn('startHttpRun'),
  extractFn('endHttpRun'),
  extractFn('resumeHttpRun'),
  'return { canHttpSearch: canHttpSearch, httpSearchUrl: httpSearchUrl, searchIgFromHtml: searchIgFromHtml, httpPost: httpPost, httpSearchCredit: httpSearchCredit, httpSearchStep: httpSearchStep, startHttpRun: startHttpRun, endHttpRun: endHttpRun, resumeHttpRun: resumeHttpRun, state: state, isRun: function () { return httpRun; } };'
].join('\n');

test('2.58.0: the invisible HTTP search runner sends the search and the two report calls', () => {
  const calls = [];
  const fake = (opts) => {
    calls.push({ method: opts.method, url: opts.url, data: opts.data || '', headers: opts.headers || {} });
    if (opts.method === 'GET') opts.onload({ status: 200, responseText: '<html>IG:"0123456789abcdef0123456789abcdef"</html>' });
    else opts.onload({ status: 200, responseText: 'ok' });
  };
  const fns = new Function('GM_xmlhttpRequest', httpCode)(fake);
  assert.equal(fns.canHttpSearch(), true);
  assert.equal(fns.httpSearchUrl('weather today'), 'https://www.bing.com/search?q=weather%20today&form=QBLH');
  assert.equal(fns.searchIgFromHtml('x IG:"0123456789abcdef0123456789abcdef" y'), '0123456789abcdef0123456789abcdef');
  assert.equal(fns.searchIgFromHtml('no ig here'), '');
  let result = null;
  fns.httpSearchStep('weather today', 'desktop', (ok) => { result = ok; });
  assert.equal(result, true);
  assert.equal(calls.length, 3, 'one search page and two report calls');
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url, 'https://www.bing.com/search?q=weather%20today&form=QBLH');
  assert.equal(calls[1].method, 'POST');
  assert.match(calls[1].url, /\/rewardsapp\/ncheader\?ver=78994489&IID=SERP\.5050&IG=0123456789abcdef0123456789abcdef&ajaxreq=1$/);
  assert.equal(calls[1].data, 'wb=1');
  assert.equal(calls[2].method, 'POST');
  assert.match(calls[2].url, /\/rewardsapp\/reportActivity\?IG=0123456789abcdef0123456789abcdef&IID=SERP\.5060&q=weather%20today&form=QBLH&ajaxreq=$/);
  assert.equal(calls[2].data, 'url=' + encodeURIComponent('https://www.bing.com/search?q=weather%20today&form=QBLH'));
});

test('2.58.0: the HTTP runner reports a failed search and needs both report calls', () => {
  const bad = new Function('GM_xmlhttpRequest', httpCode)((opts) => { opts.onload({ status: 500, responseText: '' }); });
  let r1 = null;
  bad.httpSearchStep('q', 'desktop', (ok) => { r1 = ok; });
  assert.equal(r1, false, 'a 500 search page fails');
  const noIg = new Function('GM_xmlhttpRequest', httpCode)((opts) => { opts.onload({ status: 200, responseText: '<html>no ig</html>' }); });
  let r2 = null;
  noIg.httpSearchStep('q', 'desktop', (ok) => { r2 = ok; });
  assert.equal(r2, false, 'no IG in the page fails');
  const half = new Function('GM_xmlhttpRequest', httpCode)((opts) => {
    if (opts.method === 'GET') opts.onload({ status: 200, responseText: 'IG:"0123456789abcdef0123456789abcdef"' });
    else if (/ncheader/.test(opts.url)) opts.onload({ status: 200, responseText: 'ok' });
    else opts.onerror();
  });
  let r3 = null;
  half.httpSearchStep('q', 'desktop', (ok) => { r3 = ok; });
  assert.equal(r3, false, 'one report call failing fails the step');
  const noGm = new Function('GM_xmlhttpRequest', httpCode)(undefined);
  assert.equal(noGm.canHttpSearch(), false, 'no GM_xmlhttpRequest: no HTTP runner');
});

test('2.58.0: startHttpRun marks the run as the invisible HTTP runner and resume restores it', () => {
  const fns = new Function('GM_xmlhttpRequest', httpCode)(() => {});
  assert.equal(fns.startHttpRun(), true);
  assert.equal(fns.isRun(), true);
  assert.equal(fns.state.runner, 'http');
  assert.equal(fns.state.workTab, true);
  assert.equal(fns.startHttpRun(), false, 'never starts twice');
  fns.endHttpRun();
  assert.equal(fns.isRun(), false);
  assert.equal(fns.state.runner, '');
  assert.equal(fns.state.workTab, false);
  fns.state.runner = 'http';
  assert.equal(fns.resumeHttpRun(), true, 'a saved http run resumes after a reload');
  assert.equal(fns.isRun(), true);
  fns.endHttpRun();
  fns.state.runner = 'frame';
  assert.equal(fns.resumeHttpRun(), false, 'only an http run resumes');
});

test('2.58.0: startRun picks the HTTP runner first and tick, watchdog and shutdown use it', () => {
  assert.match(source, /if \(canHttpSearch\(\)\) \{\s*startHttpRun\(\);\s*startNextSearch\(\);/);
  assert.match(source, /if \(httpRun\) \{\s*const p = state\.pending;/);
  assert.match(source, /httpSearchStep\(query, phase, function \(ok\) \{/);
  assert.match(source, /if \(httpRun\) \{ tickHttp\(now\); return; \}/);
  assert.match(source, /if \(httpRun\) \{ watchdogHttp\(\); return; \}/);
  assert.match(source, /if \(typeof httpRun !== 'undefined' && httpRun\) \{\s*if \(typeof endHttpRun === 'function'\) endHttpRun\(\);/);
  assert.match(source, /resumeFrameRun\(\);\s*resumeHttpRun\(\);/);
  assert.match(source, /if \(state\.failStreak >= 2\) fallbackFromHttp\(\);/);
});

const creditCode = [
  'const CREDIT_GRACE_MS = 2500;',
  'const NO_CREDIT_STOP = 3;',
  'const NO_CREDIT_COOLDOWN_MS = 30 * 60000;',
  'const state = { running: true, workTab: true, dailyOnly: false, pending: null, pendingSince: 0, nextAt: 0, progress: { desktop: 0, mobile: 0 }, failStreak: 0, recovered: 0, stagnant: 0, creditCheck: null, runStartPoints: 100, runStartDesktop: 10, runStartToday: 10, lastNoCreditAt: 0, autoCooldownUntil: 0, breakUntil: 0 };',
  'let stats = { points: 100, desktop: 10, today: 10, at: 0, liveAt: 0 };',
  'let refreshed = 0;',
  'const save = () => {};',
  'const render = () => {};',
  'const closeWorkTab = () => {};',
  'const shutdownWorker = () => {};',
  'const recordRun = () => {};',
  'const runExtra = () => ({});',
  'const totalDone = () => 0;',
  'const totalPlanned = () => 10;',
  'const phaseTotal = () => 10;',
  'const planAfterCredit = () => {};',
  'const simulateActivity = () => {};',
  'const refreshStats = () => { refreshed += 1; };',
  'const setTimeout = (fn) => { fn(); return 1; };',
  "const dailyDayKey = () => '2026-12-24';",
  extractFn('fallbackMobilePlan'),
  extractFn('creditMoved'),
  extractFn('creditPending'),
  extractFn('checkCreditFresh'),
  extractFn('stopNoCredit'),
  'return { creditPending: creditPending, checkCreditFresh: checkCreditFresh, stopNoCredit: stopNoCredit, state: state, setStats: function (s) { stats = Object.assign(stats, s); }, getRefreshed: function () { return refreshed; } };'
].join('\n');

test('2.58.0: a credit that shows up late is not counted as no credit', () => {
  const fns = new Function(creditCode)();
  const t0 = 100000;
  // A search credited at t0 while the last stats read is older: wait for a
  // fresh read after the grace window instead of counting a miss.
  fns.setStats({ at: t0 - 5000, liveAt: t0 - 5000, points: 100, desktop: 10, today: 10 });
  fns.creditPending({ query: 'q', phase: 'desktop', at: t0, credited: false }, 'http');
  assert.equal(fns.state.stagnant, 0, 'no miss on a stale read');
  assert.ok(fns.state.creditCheck, 'a credit check is waiting');
  assert.equal(fns.state.creditCheck.dueAt, t0 + 2500);
  assert.equal(fns.getRefreshed(), 1, 'a fresh stats read is asked right away');
  // A read taken inside the grace window is too soon: still no miss.
  fns.setStats({ at: t0 + 1000, liveAt: t0 + 1000, points: 100, desktop: 10, today: 10 });
  fns.checkCreditFresh();
  assert.equal(fns.state.stagnant, 0, 'a read inside the grace window is not proof');
  assert.ok(fns.state.creditCheck, 'the check waits for a later read');
  // A read after the grace window with no move: one miss.
  fns.setStats({ at: t0 + 3000, liveAt: t0 + 3000, points: 100, desktop: 10, today: 10 });
  fns.checkCreditFresh();
  assert.equal(fns.state.stagnant, 1);
  assert.equal(fns.state.creditCheck, null);
  // A read after the grace window with a move: the search counted.
  fns.state.stagnant = 0;
  fns.setStats({ at: t0 - 100, liveAt: t0 - 100, points: 100, desktop: 10, today: 10 });
  fns.creditPending({ query: 'q2', phase: 'desktop', at: t0, credited: false }, 'http');
  fns.setStats({ at: t0 + 4000, liveAt: t0 + 4000, points: 105, desktop: 15, today: 15 });
  fns.checkCreditFresh();
  assert.equal(fns.state.stagnant, 0);
  assert.equal(fns.state.runStartPoints, 105);
  assert.equal(fns.state.runStartDesktop, 15);
  // Three misses in a row stop the run for 30 minutes.
  fns.state.stagnant = 2;
  fns.setStats({ at: t0 - 100, liveAt: t0 - 100, points: 105, desktop: 15, today: 15 });
  fns.creditPending({ query: 'q3', phase: 'desktop', at: t0, credited: false }, 'http');
  fns.setStats({ at: t0 + 4000, liveAt: t0 + 4000, points: 105, desktop: 15, today: 15 });
  fns.checkCreditFresh();
  assert.equal(fns.state.running, false, 'three misses stop the run');
  assert.ok(fns.state.autoCooldownUntil > Date.now(), 'auto waits 30 minutes');
});

test('2.58.0: the RSC copy from page load never overwrites a live flyout read', () => {
  const code = [
    'let stats = { points: null, today: null, desktop: null, desktopMax: null, streak: null, offers: null, goals: [], at: 0, liveAt: 0, source: "" };',
    'let pageStats = null; let pageStatsAt = 0; let claimClickedAt = 0;',
    'const liveAt = {};',
    'const noteGoals = () => {};',
    'const checkCreditFresh = () => {};',
    extractFn('mergeStats'),
    'return { mergeStats: mergeStats, stats: stats };'
  ].join('\n');
  let now = 1000000;
  const fns = new Function('Date', code)({ now: () => now });
  // The page loads: the RSC copy says 75/200 and 125 today.
  fns.mergeStats({ points: 10719, today: 125, desktop: 75, desktopMax: 200, streak: 109, rscKeys: { points: true, today: true, desktop: true, desktopMax: true } }, 'page');
  assert.equal(fns.stats.desktop, 75);
  assert.equal(fns.stats.liveAt, 0, 'the RSC copy is not a live read');
  // The flyout answers with the live numbers: 95/200 and 145 today.
  now = 1001000;
  fns.mergeStats({ points: 10739, today: 145, desktop: 95, desktopMax: 200 }, 'flyout');
  assert.equal(fns.stats.desktop, 95);
  assert.equal(fns.stats.today, 145);
  assert.equal(fns.stats.points, 10739);
  assert.equal(fns.stats.liveAt, 1001000, 'the flyout is a live read');
  // The next page read still has the old RSC copy: it must not win.
  now = 1006000;
  fns.mergeStats({ points: 10719, today: 125, desktop: 75, desktopMax: 200, streak: 109, rscKeys: { points: true, today: true, desktop: true, desktopMax: true } }, 'page');
  assert.equal(fns.stats.desktop, 95, 'the live flyout value stays');
  assert.equal(fns.stats.today, 145);
  assert.equal(fns.stats.points, 10739);
  assert.equal(fns.stats.liveAt, 1001000, 'a stale page read is not a live read');
  // A live page text value (not from the RSC copy) still wins over the flyout.
  now = 1011000;
  fns.mergeStats({ desktop: 100, desktopMax: 200 }, 'page');
  assert.equal(fns.stats.desktop, 100, 'a live page value wins');
  assert.equal(fns.stats.liveAt, 1011000);
  // The flyout can update again after 15 s.
  now = 1030000;
  fns.mergeStats({ desktop: 105, desktopMax: 200 }, 'flyout');
  assert.equal(fns.stats.desktop, 105);
});

const flyoutCode = [
  'const TIER_CAPS = { 1: 25, 2: 50, 3: 100 };',
  extractFn('tierOf'),
  extractFn('flyoutNum'),
  extractFn('flyoutTrue'),
  extractFn('flyoutPromotions'),
  extractFn('flyoutSearchProgress'),
  extractFn('flyoutExploreOffers'),
  extractFn('flyoutDailySet'),
  extractFn('flyoutLevel'),
  extractFn('flyoutStamps'),
  extractFn('flyoutProtection'),
  extractFn('flyoutStreakBonus'),
  extractFn('flyoutStarBonus'),
  extractFn('flyoutMoreOffers'),
  extractFn('flyoutLevelTasks'),
  extractFn('flyoutExploreReport'),
  extractFn('flyoutCheckIn'),
  extractFn('catalogItemsFrom'),
  extractFn('flyoutMonthlyBonuses'), extractFn('flyoutStatsFrom'),
  'return { flyoutStatsFrom: flyoutStatsFrom };'
].join('\n');

test('2.58.0: the flyout works on rewards.bing.com, claimable 0 and no multiplier boost', () => {
  const hostOk = new Function('location', extractFn('flyoutHostOk') + '\nreturn flyoutHostOk;');
  assert.equal(hostOk({ hostname: 'www.bing.com' })(), true);
  assert.equal(hostOk({ hostname: 'rewards.bing.com' })(), true, 'the flyout answers on rewards.bing.com too');
  assert.equal(hostOk({ hostname: 'bing.com' })(), true);
  assert.equal(hostOk({ hostname: 'example.com' })(), false);
  assert.equal(hostOk({ hostname: 'bing.com.evil.com' })(), false);
  const fns = new Function(flyoutCode)();
  const data = {
    isRewardsUser: true,
    userInfo: {
      balance: '10719',
      promotions: [
        { name: 'level_info', attributes: { points_per_pc_search: '5', todays_points: '65', claimable_points_breakdown: 'No Points Claim Data for this user' } },
        { attributes: { type: 'search', progress: '65', max: '200', originalmax: '100', SearchMultiplier: '2' } }
      ]
    }
  };
  const out = fns.flyoutStatsFrom(data, '12/22/2026');
  assert.equal(out.claimable, 0, 'no claim data means nothing to claim');
  assert.equal(out.pointsPerSearch, 5, 'each search adds 5 points');
  assert.equal(out.desktopMax, 200, 'the multiplier doubles the daily cap');
  assert.equal(out.desktop, 65);
  assert.equal(out.points, 10719);
  const withJson = fns.flyoutStatsFrom({ isRewardsUser: true, userInfo: { balance: '100', promotions: [{ name: 'level_info', attributes: { claimable_points_breakdown: '{"TotalClaimablePoints":10}' } }] } }, '12/22/2026');
  assert.equal(withJson.claimable, 10);
});

test('2.58.0: readSearchCounter ignores the streak line and parsePointsCounters splits balance and today', () => {
  const counter = new Function('document', extractFn('readSearchCounter') + '\nreturn readSearchCounter;');
  const doc = (text) => ({ body: { innerText: text }, querySelectorAll: () => [] });
  assert.equal(counter(doc('Bing Search Streak Day 1 of 7\nDaily Set Streak Day 5 of 7'))(), null, 'a streak is not the search counter');
  assert.deepEqual(counter(doc('Desktop 15/200\nMobile 0/0'))(), { done: 15, max: 200 });
  assert.deepEqual(counter(doc('Bing search 15/200'))(), { done: 15, max: 200 });
  const pc = new Function(extractFn('parsePointsCounters') + '\nreturn parsePointsCounters;')();
  const html = '{"pointsCounters":{"pc":{"progress":75,"max":200},"mobile":{"progress":0,"max":0},"dailyOffer":50,"totalPoints":125},"balance":10719,"pointsPerSearch":5}';
  const out = pc(html);
  assert.equal(out.points, 10719, 'points is the real balance');
  assert.equal(out.today, 125, 'today is the daily total');
  assert.equal(out.desktop, 75);
  assert.equal(out.desktopMax, 200);
  assert.equal(out.pointsPerSearch, 5);
  const noBal = pc('{"pointsCounters":{"totalPoints":65}}');
  assert.equal(noBal.today, 65);
  assert.equal(noBal.points, 65, 'no balance: today is the fallback');
});

test('2.58.0: mergeStats ignores empty lists and stays fresh only on real values', () => {
  const code = [
    'let stats = { points: null, today: null, desktop: null, desktopMax: null, goals: [], activities: [], at: 1000, source: "" };',
    'let pageStats = null; let pageStatsAt = 0; let claimClickedAt = 0;',
    'const liveAt = {};',
    'const noteGoals = () => {};',
    'const checkCreditFresh = () => {};',
    extractFn('mergeStats'),
    'return { mergeStats: mergeStats, stats: stats };'
  ].join('\n');
  const fns = new Function(code)();
  fns.mergeStats({ activities: [], goals: [] }, 'page');
  assert.equal(fns.stats.at, 1000, 'empty lists are not a live read');
  fns.mergeStats({ points: 100, desktop: 20 }, 'page');
  assert.ok(fns.stats.at > 1000);
  assert.equal(fns.stats.points, 100);
  const at = fns.stats.at;
  fns.mergeStats({ activities: [] }, 'flyout');
  assert.equal(fns.stats.at, at, 'an empty list never marks the stats fresh');
});

const dailyCode = [
  'const ROOT_KEY = "ra_v1";',
  'let dailyCheckAt = 0;',
  'let opened = 0;',
  'const state = { autoDaily: true, autoPaused: false, workTab: false, running: false, paused: "", dailyOnly: false, workTabPing: 0, dailyOnlyAt: 0 };',
  'let stats = { at: 0, dailySetDone: null, dailySetMax: null, dailySetPointsLeft: null, dailySetCards: null };',
  'let bootAt = 0;',
  'let ds = { date: "2026-12-22", done: [], finished: false, tries: {}, startedAt: 0, giveUpAt: 0 };',
  'let cards = [];',
  'let prog = null;',
  'let host = "www.bing.com";',
  'let dash = false;',
  'const onRewardsHost = () => host === "rewards.bing.com";',
  'const isBingHost = () => host === "www.bing.com";',
  'const onDashboardPage = () => dash;',
  'const dailySetToday = () => ds;',
  'const dailySetCount = () => prog;',
  'const dailySetCollect = () => cards;',
  'const dailySetExpand = () => false;',
  'const save = () => {};',
  'const render = () => {};',
  'const openWorkTab = () => { opened += 1; return true; };',
  'const maybeClaimWorker = () => {};',
  'const maybeExploreCards = () => {};',
  'const maybeVisualSearch = () => {};',
  'const maybeCompleteDailySetRsc = () => {};',
  'const maybeCompleteExtrasRsc = () => {};',
  'const GM_setValue = () => {};',
  extractFn('maybeDailySet'),
  'return { maybeDailySet: maybeDailySet, state: state, getDs: function () { return ds; }, setDs: function (d) { ds = d; }, setStats: function (s) { stats = Object.assign(stats, s); }, setBoot: function (b) { bootAt = b; }, setHost: function (h) { host = h; }, setDash: function (d) { dash = d; }, setCards: function (c) { cards = c; }, setProg: function (p) { prog = p; }, resetCheck: function () { dailyCheckAt = 0; }, getOpened: function () { return opened; } };'
].join('\n');

test('2.58.0: maybeDailySet waits for live numbers on Bing and marks a finished set', () => {
  const fns = new Function('document', dailyCode)({});
  const now = Date.now();
  fns.setHost('www.bing.com'); fns.setDash(false); fns.setBoot(now - 1000); fns.setStats({ at: 0 });
  fns.maybeDailySet();
  assert.equal(fns.getOpened(), 0, 'no worker before the live numbers arrive');
  fns.resetCheck();
  fns.setStats({ at: now, dailySetDone: 3, dailySetMax: 3, dailySetPointsLeft: 0, dailySetCards: [{ id: 'a', done: true }, { id: 'b', done: true }, { id: 'c', done: true }] });
  fns.maybeDailySet();
  assert.equal(fns.getDs().finished, true, 'the live 3/3 marks the set finished');
  assert.deepEqual(fns.getDs().done, ['a', 'b', 'c']);
  assert.equal(fns.getOpened(), 0, 'nothing to do: no worker tab');
  fns.resetCheck();
  fns.setDs({ date: '2026-12-22', done: [], finished: false, tries: {}, startedAt: 0, giveUpAt: 0 });
  fns.setStats({ at: now, dailySetDone: 1, dailySetMax: 3, dailySetPointsLeft: 20, dailySetCards: null });
  fns.setCards([{ id: 'x' }, { id: 'y' }]);
  fns.maybeDailySet();
  assert.equal(fns.getOpened(), 1, 'pending cards open the hidden worker');
  assert.equal(fns.state.dailyOnly, true);
});

test('2.58.0: maybeClaimWorker waits for the live numbers', () => {
  const code = [
    'const ROOT_KEY = "ra_v1";',
    'const DAILY_URL = "https://rewards.bing.com/dashboard";',
    'let opened = 0;',
    'const state = { autoDaily: true, autoPaused: false, workTab: false, running: false, paused: "", dailyOnly: false, workTabPing: 0, dailyOnlyAt: 0, claimWorkerAt: 0, claimCheckDay: "" };',
    'let stats = { at: 0, claimable: null };',
    'const todayKey = () => "2026-12-22";',
    'const save = () => {};',
    'const render = () => {};',
    'const openWorkTab = () => { opened += 1; return true; };',
    'const GM_setValue = () => {};',
    extractFn('maybeClaimWorker'),
    'return { maybeClaimWorker: maybeClaimWorker, state: state, setStats: function (s) { stats = Object.assign(stats, s); }, getOpened: function () { return opened; } };'
  ].join('\n');
  const fns = new Function(code)();
  assert.equal(fns.maybeClaimWorker(1000), false, 'no live numbers: no claim worker');
  assert.equal(fns.getOpened(), 0);
  fns.setStats({ at: 1000, claimable: null });
  assert.equal(fns.maybeClaimWorker(2000), true, 'live numbers without a claimable value: one check');
  assert.equal(fns.getOpened(), 1);
  assert.equal(fns.state.claimCheckDay, '2026-12-22');
  fns.state.dailyOnly = false; fns.state.workTabPing = 0;
  fns.setStats({ at: 1000, claimable: 0 });
  assert.equal(fns.maybeClaimWorker(3000), false, 'nothing to claim: no worker');
  fns.setStats({ at: 1000, claimable: 10 });
  assert.equal(fns.maybeClaimWorker(700000), true, 'claimable points open the worker');
});

// ---- fake DOM for the /earn goals ------------------------------------------
const matchOne = (el, sel) => {
  const s = sel.trim();
  if (!s) return false;
  let m = s.match(/^([a-z0-9]+)/i);
  if (m && el.tag !== m[1].toLowerCase()) return false;
  m = s.match(/#([a-z0-9_-]+)/i);
  if (m && el.id !== m[1]) return false;
  const classes = s.match(/\.[a-zA-Z0-9_-]+/g) || [];
  for (const c of classes) { if (!el.classes.includes(c.slice(1))) return false; }
  const attrs = s.match(/\[[^\]]+\]/g) || [];
  for (const a of attrs) {
    const inner = a.slice(1, -1);
    const am = inner.match(/^([a-z0-9_-]+)\s*(\*?=)\s*"([^"]*)"\s*(i?)$/i);
    if (!am) return false;
    const name = am[1];
    const op = am[2];
    let val = am[3];
    const ci = !!am[4];
    let got = name === 'class' ? el.className : (el.attrs[name] || '');
    if (ci) { got = got.toLowerCase(); val = val.toLowerCase(); }
    if (op === '*=' ? !got.includes(val) : got !== val) return false;
  }
  return true;
};
class El {
  constructor(tag, opts) {
    const o = opts || {};
    this.tag = tag.toLowerCase();
    this.id = o.id || '';
    this.className = o.cls || '';
    this.classes = this.className.split(/\s+/).filter(Boolean);
    this.attrs = o.attrs || {};
    this.ownText = o.text || '';
    this.children = [];
    this.parent = null;
  }
  add() {
    for (const k of arguments) { if (k) { k.parent = this; this.children.push(k); } }
    return this;
  }
  get textContent() { return this.ownText + this.children.map((c) => c.textContent).join(''); }
  get innerText() { return this.textContent; }
  getAttribute(k) { if (k === 'class') return this.className; if (k === 'id') return this.id; return this.attrs[k] != null ? this.attrs[k] : null; }
  closest(sel) { let n = this; while (n) { if (matchOne(n, sel)) return n; n = n.parent; } return null; }
  querySelectorAll(sel) {
    const parts = sel.split(',').map((x) => x.trim()).filter(Boolean);
    const out = [];
    const walk = (n) => { for (const c of n.children) { if (parts.some((p) => matchOne(c, p))) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

const earnDom = () => {
  const doc = new El('body');
  const streaks = new El('section', { id: 'streaks' }).add(
    new El('button', { cls: 'group/ctrl text-start' }).add(
      new El('p', { cls: 'bg-rewardsBgBonusGradient', text: '1,000 BONUS' }),
      new El('p', { cls: 'mt-2', text: 'Earn 12 stamps for big bonus points' }),
      new El('div', { attrs: { role: 'progressbar', 'aria-valuenow': '8', 'aria-valuemax': '12' } })
    ),
    new El('button', { cls: 'group/ctrl text-start' }).add(
      new El('p', { cls: 'text-globalBody2Strong', text: 'Bing Search Streak' }),
      new El('div', { text: 'Day 1 of 7 streak completed. Complete the next day to earn 5 points.' }),
      new El('p', { cls: 'text-metadata', text: '5' }),
      new El('p', { cls: 'text-metadata', text: 'Day 1/7' }),
      new El('p', { cls: 'text-metadata', text: 'Search: 1/1' })
    ),
    new El('button', { cls: 'group/ctrl text-start' }).add(
      new El('p', { cls: 'text-globalBody2Strong', text: 'Bing App Streak' }),
      new El('div', { text: 'Day 0 of 7 streak completed. Complete the next day to earn 5 points.' }),
      new El('p', { cls: 'text-metadata', text: '+5' }),
      new El('p', { cls: 'text-metadata', text: 'Day 1/7' }),
      new El('p', { cls: 'text-metadata', text: 'Check-in: 0/1' })
    )
  );
  const explore = new El('section', { id: 'exploreonbing' }).add(
    new El('a', { cls: 'group/ctrl cursor-pointer' }).add(
      new El('p', { cls: 'line-clamp-3 text-globalBody2Strong', text: 'Set sail\u200b' }),
      new El('p', { cls: 'line-clamp-3 text-fgCtrlNeutralSecondaryRest', text: 'Search on Bing to explore cruise deals and destinations' }),
      new El('p', { cls: 'text-metadata', text: '+10' })
    )
  );
  const quests = new El('section', { id: 'quests' }).add(
    new El('a', { cls: 'group/ctrl cursor-pointer' }).add(
      new El('h3', { cls: 'text-globalBody2Strong', text: 'Spotify playlists on the house' }),
      new El('div', { cls: 'line-clamp-2 text-metadata', text: '1/6 tasks' })
    ),
    new El('a', { cls: 'group/ctrl cursor-pointer' }).add(
      new El('h3', { cls: 'text-globalBody2Strong', text: 'Get 100 points. Use the search box' }),
      new El('p', { cls: 'text-metadata', text: '100' }),
      new El('div', { cls: 'line-clamp-2 text-metadata', text: '4/4 tasks' })
    )
  );
  const more = new El('section', { id: 'moreactivities' }).add(
    new El('a', { cls: 'group/ctrl cursor-pointer' }).add(
      new El('p', { cls: 'line-clamp-3 text-globalBody2Strong', text: 'The roots of hip hop' }),
      new El('p', { cls: 'line-clamp-3 text-fgCtrlNeutralSecondaryRest', text: 'Explore hip hop' }),
      new El('p', { cls: 'text-metadata', text: '+15' })
    ),
    new El('a', { cls: 'group/ctrl cursor-pointer' }).add(
      new El('p', { cls: 'line-clamp-3 text-globalBody2Strong', text: 'Know your celebrity news?' }),
      new El('p', { cls: 'text-metadata', text: '10' }),
      new El('div', { cls: 'line-clamp-2 text-metadata', text: 'Completed' })
    ),
    new El('button', { cls: 'group/ctrl', text: 'Show more' })
  );
  doc.add(streaks, explore, quests, more);
  doc.body = { innerText: 'Bing Star 50 pts pending\nWarpspeed quiz 3 answers = 30 points pending' };
  return doc;
};

test('2.58.0: readEarnGoals reads every /earn section with clean titles, progress and status', () => {
  const code = [
    'const EARN_SECTIONS = ' + source.match(/const EARN_SECTIONS = \[[\s\S]*?\];/)[0].replace('const EARN_SECTIONS = ', '') + ';',
    extractFn('earnCardHva'),
    extractFn('earnCardTitle'),
    extractFn('earnCardPoints'),
    extractFn('earnSectionProgress'),
    extractFn('readEarnGoals'),
    'return readEarnGoals;'
  ].join('\n');
  const readEarnGoals = new Function(code)();
  const goals = readEarnGoals(earnDom());
  const byId = {};
  goals.forEach((g) => { byId[g.id] = g; });
  assert.equal(goals.length, 8, 'every card with a title, Show more skipped');
  const stamps = byId['earn-stamp-bonus'];
  assert.equal(stamps.title, 'Stamp bonus');
  assert.deepEqual(stamps.progress, { done: 8, max: 12 });
  assert.equal(stamps.status, 'pending');
  assert.equal(stamps.group, 'Streaks');
  const bing = byId['earn-bing-search-streak-5'];
  assert.equal(bing.title, 'Bing Search Streak');
  assert.deepEqual(bing.progress, { done: 1, max: 7 });
  assert.equal(bing.status, 'done');
  assert.equal(bing.points, 5);
  const app = byId['earn-bing-app-streak-5'];
  assert.deepEqual(app.progress, { done: 0, max: 7 });
  assert.equal(app.status, 'pending', 'the template "streak completed" does not mark 0 days done');
  const sail = byId['earn-set-sail-10'];
  assert.equal(sail.title, 'Set sail', 'zero-width space trimmed');
  assert.equal(sail.points, 10);
  assert.equal(sail.group, 'Explore on Bing');
  const spotify = byId['earn-spotify-playlists-on-the-house'];
  assert.deepEqual(spotify.progress, { done: 1, max: 6 });
  assert.equal(spotify.status, 'pending');
  assert.equal(spotify.group, 'Quests');
  const hundred = byId['earn-get-100-points-use-the-search-box-100'];
  assert.deepEqual(hundred.progress, { done: 4, max: 4 });
  assert.equal(hundred.status, 'done');
  assert.equal(hundred.points, 100);
  const hiphop = byId['earn-the-roots-of-hip-hop-15'];
  assert.equal(hiphop.points, 15);
  assert.equal(hiphop.group, 'Keep earning');
  const celeb = byId['earn-know-your-celebrity-news-10'];
  assert.equal(celeb.status, 'done', '"10Completed" with no space still counts as done');
});

test('2.58.0: readGoalsFromPage uses the earn sections and skips the text parser', () => {
  const code = [
    'const EARN_SECTIONS = ' + source.match(/const EARN_SECTIONS = \[[\s\S]*?\];/)[0].replace('const EARN_SECTIONS = ', '') + ';',
    'const GOAL_DEFS = ' + source.match(/const GOAL_DEFS = \[[\s\S]*?\];/)[0].replace('const GOAL_DEFS = ', '') + ';',
    extractFn('goalStatusOf'),
    extractFn('goalFromCardText'),
    extractFn('parseGoalsFromText'),
    extractFn('earnCardHva'),
    extractFn('earnCardTitle'),
    extractFn('earnCardPoints'),
    extractFn('earnSectionProgress'),
    extractFn('readEarnGoals'),
    extractFn('readGoalsFromPage'),
    'return readGoalsFromPage;'
  ].join('\n');
  const readGoalsFromPage = new Function(code)();
  const goals = readGoalsFromPage(earnDom());
  assert.equal(goals.length, 8);
  assert.ok(!goals.some((g) => /bing-star|warpspeed/i.test(g.id)), 'no junk goal from the plain text');
  // Old dashboard shape: no earn sections, the goal cards and the text parser
  // still work.
  const card = { textContent: 'Bing Star Earn 50 pts 1/3 Pending', closest: () => null, querySelector: () => null };
  const oldDoc = {
    querySelector: () => null,
    querySelectorAll: () => [card],
    body: { innerText: '' }
  };
  const old = readGoalsFromPage(oldDoc);
  assert.equal(old.length, 1);
  assert.equal(old[0].id, 'bing-star');
  assert.deepEqual(old[0].progress, { done: 1, max: 3 });
});

test('2.58.0: goalsForDisplay shows all goals and planActions skips grouped goals', () => {
  const code = [
    'const fmtPts = (n) => String(n);',
    'const searchesLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Number(st.desktopMax) - Number(st.desktop)) : null);',
    'const searchPointsLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Number(st.desktopMax) - Number(st.desktop)) : null);',
    extractFn('goalsForDisplay'),
    extractFn('planActions'),
    'return { goalsForDisplay: goalsForDisplay, planActions: planActions };'
  ].join('\n');
  const fns = new Function(code)();
  const st = {
    goals: [
      { id: 'earn-bing-search-streak-5', title: 'Bing Search Streak', points: 5, progress: { done: 1, max: 7 }, status: 'done', group: 'Streaks' },
      { id: 'earn-the-roots-of-hip-hop-15', title: 'The roots of hip hop', points: 15, progress: null, status: 'pending', group: 'Keep earning' }
    ],
    dailySetDone: 3, dailySetMax: 3,
    streaks: [
      { partner: 'bing', completedDays: 1, totalDays: 7, currentDay: 1, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 100] },
      { partner: 'edge', completedDays: 0, totalDays: 7, currentDay: 1, isCurrentDayCompleted: false, isEnabled: false, dailyPoints: [] }
    ],
    stamps: { done: 8, max: 12, points: 1000 },
    streakBonus: { done: 5, total: 10, points: 150, text: 'Keep going' }
  };
  const list = fns.goalsForDisplay(st);
  assert.equal(list[0].id, 'daily-set');
  assert.ok(list.find((g) => g.id === 'earn-bing-search-streak-5'));
  assert.ok(!list.find((g) => g.id === 'streak-bing'), 'the page card wins over the flyout streak');
  const edge = list.find((g) => g.id === 'streak-edge');
  assert.equal(edge.status, 'off');
  assert.equal(edge.group, 'Streaks');
  assert.deepEqual(edge.progress, { done: 0, max: 7 });
  const stamps = list.find((g) => g.id === 'stamps');
  assert.deepEqual(stamps.progress, { done: 8, max: 12 });
  assert.equal(stamps.points, 1000);
  assert.equal(stamps.group, 'Streaks');
  const bonus = list.find((g) => g.id === 'streak-bonus');
  assert.deepEqual(bonus.progress, { done: 5, max: 10 });
  assert.equal(bonus.points, 150);
  const ci = fns.goalsForDisplay({ goals: [], checkIn: [
    { key: 'bing', label: 'Bing Search', done: true, step: 3, total: 7, prize: 5, enabled: true },
    { key: 'edge', label: 'Edge', done: false, step: 2, total: 7, prize: 0, enabled: false }
  ] });
  assert.equal(ci.find((g) => g.id === 'streak-bing').progress.done, 3);
  assert.equal(ci.find((g) => g.id === 'streak-bing').status, 'done');
  assert.equal(ci.find((g) => g.id === 'streak-edge').progress.done, 1);
  assert.equal(ci.find((g) => g.id === 'streak-edge').status, 'off');
  const plain = fns.goalsForDisplay({ goals: [], dailySetDone: 3, dailySetMax: 3 });
  assert.equal(plain.length, 1, 'no extra fields: only the Daily set row');
  const plan = fns.planActions({ signedIn: true, points: 100, desktop: 20, desktopMax: 20, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [{ id: 'earn-x', title: 'X', status: 'pending', group: 'Quests' }] });
  assert.equal(plan.text, 'all done for today', 'grouped goals stay out of the plan line');
});

test('2.58.0: goals are optional: the Goals button hides and shows the list', () => {
  assert.match(source, /showGoals: true,\s*\/\/ 2\.58\.0/);
  assert.match(source, /out\.showGoals = s && typeof s === 'object' \? s\.showGoals !== false : true;/);
  assert.match(source, /st\.showGoals = saved\.showGoals !== false;/);
  assert.match(source, /'\.card:not\(\.show-goals\) \.goals-list\{display:none\}'/);
  assert.match(source, /'\.card\.show-goals \.goals-list\{display:flex\}'/);
  assert.match(source, /'\.card\.show-goals\[data-ui="simple"\] \.goals-list\{display:flex\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\]:not\(\.has-goal\) \.goal\{display:none\}'/);
  assert.match(source, /const goalsBtn = el\('button', \{ class: 'goalsbtn', type: 'button', 'aria-pressed': 'true'/);
  assert.match(source, /goalsBtn\.addEventListener\('click', function \(\) \{\s*state\.showGoals = state\.showGoals === false;/);
  assert.match(source, /refs\.card\.classList\.toggle\('show-goals', state\.showGoals !== false\);/);
  assert.match(source, /if \(refs\.card\) refs\.card\.classList\.toggle\('has-goal', !!goal\);/);
  assert.match(source, /refs\.goalsBtn\.textContent = shown \? 'hide goals' : 'show goals \(' \+ n \+ '\)';/);
  assert.match(source, /refs\.goalsBtn\.hidden = !n;/);
  assert.match(source, /\.card\[data-ui="simple"\] \.modes,\.card\[data-ui="simple"\] \.phases,\.card\[data-ui="simple"\] \.rgbbtn,\.card\[data-ui="simple"\] \.lastrun,\.card\[data-ui="simple"\] \.goals-list,\.card\[data-ui="simple"\] \.goal-worth\{display:none\}/);
});

test('2.58.0: version pins and the Bing connect grant', () => {
  assert.match(source, /@version\s+3\.11\.0/);
  assert.match(source, /const VERSION = '3\.11\.0';/);
  assert.match(source, /@connect\s+www\.bing\.com/);
});
