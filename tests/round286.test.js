'use strict';

// 2.96.0 checks (no browser, no network):
// 1) fetchFlightStats reads /dashboard directly: the flyout answer clears the
//    Rewards session cookie (rn_S), and then / redirects to /about with no
//    data and /dashboard redirects to the sign-in page;
// 2) refreshStats reads the flight before the flyout fetch when the lifetime
//    total is still missing, so /earn, /redeem and Bing get the lifetime;
// 3) fetchFlyoutStats reads the flyout from www.bing.com with
//    GM_xmlhttpRequest on rewards.bing.com pages: the same-origin answer
//    clears rn_S and the next click on the Rewards site does a full sign-in
//    redirect;
// 4) the goal row progress has thousands separators (50/3,500);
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

test('2.96.0: fetchFlightStats reads /dashboard directly', () => {
  const code = [
    'let flightBusy = false; let flightTriedAt = 0;',
    'const stats = {};',
    'const rewardsBase = () => "https://rewards.bing.com";',
    'let catalog = []; let catalogAt = 0;',
    'const CATALOG_TTL_MS = 6 * 3600 * 1000;',
    'const CATALOG_KEY = "ra_catalog_v1";',
    'const statsFromFlight = (html) => ({ lifetime: 99208, points: 11458 });',
    'const catalogFromFlight = () => [];',
    'const noteCatalog = () => {};',
    'const writeJsonKey = () => {};',
    'const autoPickGoal = () => {};',
    'const mergeStats = (out, from) => { deps.merges.push({ out: out, from: from }); };',
    'const recordPointsSnapshot = () => {};',
    'const maybeClaim = () => {};',
    'const render = () => { deps.renders += 1; };',
    'const fetchSiteGoal = () => {};',
    extractFn('fetchFlightStats'),
    'return { fetchFlightStats: fetchFlightStats };'
  ].join('\n');
  const calls = [];
  const deps = { merges: [], renders: 0 };
  const gm = (o) => { calls.push(o.url); o.onload({ status: 200, responseText: '<html>dashboard</html>' }); };
  const scope = new Function('deps', 'GM_xmlhttpRequest', code)(deps, gm);
  scope.fetchFlightStats();
  assert.deepEqual(calls, ['https://rewards.bing.com/dashboard'], 'the flight XHR goes to /dashboard, not /');
  assert.equal(deps.merges.length, 1);
  assert.equal(deps.merges[0].from, 'flight');
  assert.equal(deps.merges[0].out.lifetime, 99208);
  assert.equal(deps.renders, 1);
  scope.fetchFlightStats();
  assert.equal(calls.length, 1, 'throttled for 60 s');
  assert.match(source, /url: rewardsBase\(\) \+ '\/dashboard', timeout: 8000,/);
  assert.match(source, /fetch\(rewardsBase\(\) \+ '\/dashboard', \{ credentials: 'include', cache: 'no-store' \}\)/);
});

test('2.96.0: refreshStats reads the flight before the flyout fetch when lifetime is missing', () => {
  const code = [
    'const stats = deps.stats;',
    'const state = {};',
    'const document = deps.doc;',
    'const catalog = []; let catalogAt = 0;',
    'const CATALOG_TTL_MS = 6 * 3600 * 1000;',
    'const onRewardsHost = () => true;',
    'const isBingHost = () => false;',
    'const hasSignInPrompt = () => false;',
    'const readRewardsFromPage = () => ({});',
    'const mergeStats = () => {};',
    'const onDashboardPage = () => false;',
    'const dailySetCollect = () => [];',
    'const dailyDayKey = () => "2026-12-23";',
    'const recordPointsSnapshot = () => {};',
    'const fetchStatsApi = () => { deps.order.push("api"); };',
    'const fetchFlightStats = () => { deps.order.push("flight"); };',
    'const flyoutHostOk = () => true;',
    'const fetchFlyoutStats = () => { deps.order.push("flyout"); };',
    'const completeDapiOffers = () => {};',
    'const fetchCatalog = () => {};',
    'const maybeClaim = () => {};',
    'const maybeDailySet = () => {};',
    'const noteGoals = () => {};',
    'const render = () => {};',
    'let pageStats = null; let pageStatsAt = 0;',
    extractFn('refreshStats'),
    'return refreshStats;'
  ].join('\n');
  const deps = { stats: { at: 0, lifetime: null }, doc: {}, order: [] };
  const refreshStats = new Function('deps', code)(deps);
  refreshStats(true);
  assert.deepEqual(deps.order, ['api', 'flight', 'flyout'], 'the flight read goes out before the flyout fetch');
  deps.order.length = 0;
  deps.stats.lifetime = 99208;
  refreshStats(true);
  assert.deepEqual(deps.order, ['api', 'flyout'], 'no flight read when the lifetime is already known');
  const refresh = extractFn('refreshStats');
  const flightAt = refresh.indexOf('if (stats.lifetime == null) fetchFlightStats();');
  const flyoutAt = refresh.indexOf('if (flyoutHostOk()) fetchFlyoutStats(!!force);');
  assert.ok(flightAt > 0, 'refreshStats reads the flight when lifetime is missing');
  assert.ok(flyoutAt > flightAt, 'the flight read is before the flyout fetch');
});

test('2.96.0: fetchFlyoutStats reads the flyout from www.bing.com on Rewards pages', async () => {
  const code = [
    'let flyoutBusy = false; let flyoutTriedAt = 0;',
    'const FLYOUT_API = "/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards";',
    'const location = deps.location;',
    'const stats = { signedIn: null };',
    'let catalog = deps.catalog || []; let catalogAt = deps.catalogAt || 0;',
    'let goalState = deps.goalState || null;',
    'const CATALOG_TTL_MS = 6 * 3600 * 1000;',
    'const CATALOG_KEY = "ra_catalog_v1";',
    'const noteCatalog = () => {};',
    'const writeJsonKey = () => {};',
    'const writeGoal = (g) => { deps.goalWrites.push(g); };',
    'const autoPickGoal = () => { deps.picks.push({ goal: goalState, source: catalog.source, first: catalog[0] && catalog[0].title }); };',
    'const mergeStats = (out, from) => { deps.merges.push({ out: out, from: from }); };',
    'const recordPointsSnapshot = () => {};',
    'const maybeClaim = () => {};',
    'const render = () => { deps.renders += 1; };',
    'const fetchSiteGoal = () => {};',
    'const flyoutHostOk = () => true;',
    'const flyoutTodaySlash = () => "12/23/2026";',
    'const flyoutStatsFrom = (data) => ({ points: Number(data.userInfo.balance), catalogItems: data.userInfo.catalogItems });',
    extractFn('fetchFlyoutJson'),
    extractFn('fetchFlyoutStats'),
    'return { fetchFlyoutStats: fetchFlyoutStats };'
  ].join('\n');
  const payload = { isRewardsUser: true, userInfo: { balance: '11458', promotions: [], catalogItems: [{ name: 'f1', title: '$10 Amazon.com Gift Card', price: 13000 }] } };
  const flush = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };
  const run = async (hostname, withGm, extra) => {
    const deps = Object.assign({ location: { hostname: hostname }, merges: [], renders: 0, goalWrites: [], picks: [] }, extra || {});
    const gmCalls = []; const fetchCalls = [];
    const gm = (o) => { gmCalls.push({ url: o.url, headers: o.headers }); o.onload({ status: 200, responseText: JSON.stringify(payload) }); };
    const fetchStub = async (u, opts) => { fetchCalls.push({ url: u, opts: opts }); return { ok: true, json: async () => payload }; };
    const scope = new Function('deps', 'fetch', 'GM_xmlhttpRequest', code)(deps, fetchStub, withGm ? gm : undefined);
    scope.fetchFlyoutStats(true);
    await flush();
    return { deps: deps, gmCalls: gmCalls, fetchCalls: fetchCalls };
  };
  const rewards = await run('rewards.bing.com', true);
  assert.equal(rewards.gmCalls.length, 1, 'GM_xmlhttpRequest reads the flyout on rewards.bing.com');
  assert.equal(rewards.gmCalls[0].url, 'https://www.bing.com/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards');
  assert.equal(rewards.fetchCalls.length, 0, 'no same-origin flyout fetch on rewards.bing.com');
  assert.equal(rewards.deps.merges.length, 1);
  assert.equal(rewards.deps.merges[0].from, 'flyout');
  assert.equal(rewards.deps.merges[0].out.points, 11458);
  assert.equal(rewards.deps.renders, 1);
  const bing = await run('www.bing.com', true);
  assert.equal(bing.gmCalls.length, 0, 'www.bing.com keeps the same-origin fetch');
  assert.equal(bing.fetchCalls.length, 1);
  assert.equal(bing.fetchCalls[0].url, '/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards');
  assert.equal(bing.fetchCalls[0].opts.credentials, 'same-origin');
  assert.equal(bing.deps.merges.length, 1);
  const noGm = await run('rewards.bing.com', false);
  assert.equal(noGm.fetchCalls.length, 1, 'without GM the same-origin fetch is the fallback');
  assert.equal(noGm.deps.merges.length, 1);
  const fn = extractFn('fetchFlyoutStats');
  assert.ok(fn.includes("if (rewardsHost && typeof GM_xmlhttpRequest === 'function') {"), 'the Rewards host branch is wired');
  assert.ok(fn.includes('fetchFlyoutJson().then(function (d) { done(!!d, d); });'), 'it reuses fetchFlyoutJson');
  const redeemCat = [{ id: '/redeem/sku/1', title: '30 Total Prize Drop Sweepstakes Entries', points: 10000 }];
  redeemCat.source = 'redeem';
  const re = await run('rewards.bing.com', true, { catalog: redeemCat, catalogAt: Date.now(), goalState: { kind: 'reward', id: '/redeem/sku/1', title: '30 Total Prize Drop Sweepstakes Entries', points: 10000, auto: true } });
  assert.deepEqual(re.deps.goalWrites, [null], 'the auto goal from the poor redeem list is cleared');
  assert.equal(re.deps.picks.length, 1, 'autoPickGoal picks again from the rich flyout list');
  assert.equal(re.deps.picks[0].source, 'flyout');
  assert.equal(re.deps.picks[0].goal, null, 'the goal is empty when it picks again');
  const flyCat = [{ id: 'f1', title: '$10 Amazon.com Gift Card', points: 13000 }];
  flyCat.source = 'flyout';
  const keep = await run('rewards.bing.com', true, { catalog: flyCat, catalogAt: Date.now(), goalState: { kind: 'reward', id: 'f1', title: '$10 Amazon.com Gift Card', points: 13000, auto: true } });
  assert.equal(keep.deps.goalWrites.length, 0, 'a fresh flyout list keeps the auto goal');
  assert.equal(keep.deps.picks.length, 0);
});

test('2.96.0: the goal row progress has thousands separators', () => {
  assert.ok(source.includes("meta.push(fmtPts(g.progress.done) + '/' + fmtPts(g.progress.max));"), 'the goal progress uses fmtPts');
  const fmtPts = new Function(extractFn('fmtPts') + '\nreturn fmtPts;')();
  assert.equal(fmtPts(50) + '/' + fmtPts(3500), '50/3,500', 'the Star bonus row reads 50/3,500');
  assert.equal(fmtPts(8) + '/' + fmtPts(12), '8/12', 'small rows stay the same');
});

test('2.96.0: version pins', () => {
  assert.match(source, /@version\s+2\.96\.0/);
  assert.match(source, /const VERSION = '2\.96\.0';/);
});
