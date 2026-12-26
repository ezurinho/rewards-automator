'use strict';

// 2.47.0 checks (no browser, no network): keep the Next.js server action id
// fresh across site builds.
// 1) the action id parser reads createServerReference and registerServerReference;
// 2) the cache stores the id with the build id and refreshes when the build moves;
// 3) a stale action response ("Failed to find Server Action") gets a new id and
//    one retry, and a card is not marked tried when the id stays stale;
// 4) wiring and version pins.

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

const hashOf = (ch) => ch.repeat(32);
const flightHtml = (obj) => '<script>self.__next_f.push([1,' + JSON.stringify('x' + JSON.stringify(obj) + 'y') + '])</script>';

test('2.47.0: reportActionFromChunks reads createServerReference and registerServerReference', () => {
  const fn = new Function(extractFn('reportActionFromChunks') + '\nreturn reportActionFromChunks;')();
  const hex = 'a'.repeat(40);
  assert.equal(fn(['let c=(0,b.createServerReference)("' + hex + '",b.callServer,void 0,b.findSourceMapURL,"reportActivity");']), hex);
  assert.equal(fn(['createServerReference("' + hex + '", callServer, void 0, findSourceMapURL, "reportActivity")']), hex);
  assert.equal(fn(['registerServerReference("' + hex + '", callServer, "reportActivity")']), hex);
  assert.equal(fn(['createServerReference("' + hex + '", callServer.bind(null), void 0, findSourceMapURL, "reportActivity")']), hex);
  assert.equal(fn(['createServerReference("' + hex + '",x,"other")']), '');
  assert.equal(fn(['const x = "reportActivity"; const id = "' + hex + '";']), hex);
  assert.equal(fn([]), '');
  assert.equal(fn(null), '');
});

test('2.47.0: actionStaleResponse spots a missing action id', () => {
  const fn = new Function(extractFn('actionStaleResponse') + '\nreturn actionStaleResponse;')();
  assert.equal(fn(404, ''), true);
  assert.equal(fn(500, 'Error: Failed to find Server Action "x"'), true);
  assert.equal(fn(400, 'Server Reference ID did not match the expected format'), true);
  assert.equal(fn(200, '1:true'), false);
  assert.equal(fn(undefined, '<html>error</html>'), false);
  assert.equal(fn(500, 'boom'), false);
});

test('2.47.0: the action cache stores the id with the build id and reads old plain ids', () => {
  const store = {};
  const code = [
    'const REPORT_ACTION_KEY = "ra_reportAction_v1";',
    'let reportActionMem = null;',
    'const GM_getValue = deps.get;',
    'const GM_setValue = deps.set;',
    extractFn('readReportActionCache'),
    extractFn('writeReportActionCache'),
    extractFn('forgetReportAction'),
    'return { read: readReportActionCache, write: writeReportActionCache, forget: forgetReportAction, mem: () => reportActionMem };'
  ].join('\n');
  const fns = new Function('deps', code)({
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; }
  });
  assert.equal(fns.read(), null);
  store.ra_reportAction_v1 = 'a'.repeat(40);
  assert.deepEqual(fns.read(), { id: 'a'.repeat(40), build: '', at: 0 });
  store.ra_reportAction_v1 = JSON.stringify({ id: 'b'.repeat(40), build: 'build-1', at: 123 });
  assert.deepEqual(fns.read(), { id: 'b'.repeat(40), build: 'build-1', at: 123 });
  fns.write({ id: 'c'.repeat(40), build: 'build-2', at: 456 });
  assert.deepEqual(JSON.parse(store.ra_reportAction_v1), { id: 'c'.repeat(40), build: 'build-2', at: 456 });
  fns.forget();
  assert.equal(store.ra_reportAction_v1, '');
  assert.equal(fns.mem(), null);
});

test('2.47.0: discoverReportAction refreshes the id when the build changes or force is set', async () => {
  const makeScope = (store) => {
    const code = [
      'const REPORT_ACTION_KEY = "ra_reportAction_v1";',
      'let reportActionMem = null;',
      'const GM_getValue = deps.get;',
      'const GM_setValue = deps.set;',
      extractFn('readReportActionCache'),
      extractFn('writeReportActionCache'),
      extractFn('forgetReportAction'),
      extractFn('reportActionFromChunks'),
      extractFn('parseBuildId'),
      extractFn('discoverReportAction'),
      'return { discover: discoverReportAction, mem: () => reportActionMem };'
    ].join('\n');
    return new Function('deps', code)({
      get: (k, d) => (k in store ? store[k] : d),
      set: (k, v) => { store[k] = v; }
    });
  };
  const makeWin = (state) => ({
    location: { origin: 'https://rewards.bing.com' },
    document: { scripts: state.scripts || [] },
    performance: { getEntriesByType: () => state.resources || [] },
    fetch: async (url, opts) => {
      state.calls.push({ url: url, opts: opts });
      if (url === 'https://rewards.bing.com/dashboard') {
        if (state.html === null) return { ok: false, text: async () => '' };
        return { ok: true, text: async () => state.html };
      }
      if (/_next\/static\/chunks\/.*\.js$/.test(url)) {
        return { ok: true, text: async () => 'createServerReference("' + state.chunkId + '", callServer, void 0, findSourceMapURL, "reportActivity")' };
      }
      return { ok: false, text: async () => '' };
    }
  });
  const htmlFor = (build) => '<html><script src="/_next/static/chunks/app.js"></script><script>{"buildId":"' + build + '"}</script></html>';

  const store = {};
  const fns = makeScope(store);
  const state = { html: htmlFor('build-247'), chunkId: 'f'.repeat(40), calls: [], scripts: [], resources: [] };
  const win = makeWin(state);

  assert.equal(await fns.discover(win), 'f'.repeat(40));
  assert.deepEqual(JSON.parse(store.ra_reportAction_v1), { id: 'f'.repeat(40), build: 'build-247', at: JSON.parse(store.ra_reportAction_v1).at });
  assert.equal(state.calls.length, 2, 'dashboard html plus one chunk');

  state.calls = [];
  assert.equal(await fns.discover(win), 'f'.repeat(40));
  assert.equal(state.calls.length, 1, 'same build: only the dashboard html is read');

  state.html = htmlFor('build-248');
  state.chunkId = 'e'.repeat(40);
  state.calls = [];
  assert.equal(await fns.discover(win), 'e'.repeat(40));
  assert.equal(JSON.parse(store.ra_reportAction_v1).build, 'build-248');
  assert.equal(state.calls.length, 2, 'new build: chunks are read again');

  state.chunkId = 'd'.repeat(40);
  state.calls = [];
  assert.equal(await fns.discover(win, true), 'd'.repeat(40));
  assert.equal(JSON.parse(store.ra_reportAction_v1).id, 'd'.repeat(40));
  assert.equal(state.calls.length, 2, 'force: chunks are read again');

  const legacyStore = { ra_reportAction_v1: 'a'.repeat(40) };
  const legacy = makeScope(legacyStore);
  const legacyState = { html: htmlFor('build-247'), chunkId: 'c'.repeat(40), calls: [], scripts: [], resources: [] };
  assert.equal(await legacy.discover(makeWin(legacyState)), 'c'.repeat(40), 'old plain id is refreshed when the build is known');

  const fallbackStore = {};
  const fallback = makeScope(fallbackStore);
  const fallbackState = {
    html: null, chunkId: 'b'.repeat(40), calls: [],
    scripts: [{ src: 'https://rewards.bing.com/_next/static/chunks/page.js' }], resources: []
  };
  assert.equal(await fallback.discover(makeWin(fallbackState)), 'b'.repeat(40), 'page scripts are used when the dashboard html fails');
  assert.equal(JSON.parse(fallbackStore.ra_reportAction_v1).build, '');
  assert.equal(await fallback.discover({}), '');
});

test('2.47.0: reportDailyCardAction marks a stale action response', async () => {
  const code = [
    'let reportActionStale = false;',
    extractFn('actionStaleResponse'),
    extractFn('serverActionResult'),
    extractFn('reportDailyCardAction'),
    'return { report: reportDailyCardAction, stale: () => reportActionStale, reset: () => { reportActionStale = false; } };'
  ].join('\n');
  const fns = new Function(code)();
  const staleWin = { location: { origin: 'https://rewards.bing.com' }, fetch: async () => ({ ok: false, status: 404, text: async () => 'Failed to find Server Action "x"' }) };
  assert.equal(await fns.report(staleWin, { offerId: 'A', hash: 'h' }, 'old'), false);
  assert.equal(fns.stale(), true);
  fns.reset();
  const okWin = { location: { origin: 'https://rewards.bing.com' }, fetch: async () => ({ ok: true, text: async () => '1:true\n' }) };
  assert.equal(await fns.report(okWin, { offerId: 'A', hash: 'h' }, 'new'), true);
  assert.equal(fns.stale(), false);
});

test('2.47.0: completeDailySetRsc gets a new action id, retries once and saves to the live state', async () => {
  const box = { state: { dailySet: { date: '2026-12-22', done: [], finished: false, current: null, nextClickAt: 0, tries: {} } } };
  const stats = {};
  const server = [
    { offerId: 'Gamification_DailySet_20261222_Child1', hash: hashOf('1'), isCompleted: false },
    { offerId: 'Gamification_DailySet_20261222_Child2', hash: hashOf('2'), isCompleted: false }
  ];
  const posts = [];
  const discoveries = [];
  const win = {
    document: {},
    location: { origin: 'https://rewards.bing.com' },
    fetch: async (url, opts) => {
      if (opts && opts.method === 'POST') {
        const id = opts.headers['Next-Action'];
        posts.push(id);
        if (id === 'stale-id') return { ok: false, status: 404, text: async () => 'Failed to find Server Action "stale-id"' };
        const body = JSON.parse(opts.body);
        const item = server.find((x) => x.hash === body[0]);
        if (item) item.isCompleted = true;
        return { ok: true, text: async () => '1:true\n' };
      }
      return { ok: false, text: async () => '' };
    }
  };
  const code = [
    'let reportActionStale = false;',
    'const stats = deps.stats;',
    'const document = {};',
    'let state = deps.state;',
    'const onDashboardPage = () => true;',
    'const dailyDayKey = () => "2026-12-22";',
    'const todayKey = () => "2026-12-22";',
    'const dailySetToday = () => {',
    '  if (!state.dailySet || state.dailySet.date !== "2026-12-22") state.dailySet = { date: "2026-12-22", done: [], finished: false, current: null, nextClickAt: 0, tries: {} };',
    '  return state.dailySet;',
    '};',
    'const dailySetCollect = () => [{ id: "card-1" }, { id: "card-2" }];',
    'const dailySetSlug = (s) => String(s || "").toLowerCase();',
    'const fetchDailySetRsc = async () => deps.server.map((x) => Object.assign({}, x));',
    'const discoverReportAction = async (w, force) => {',
    '  deps.discoveries.push(!!force);',
    '  if (deps.pullOnDiscover) { state = deps.state = { dailySet: JSON.parse(JSON.stringify(state.dailySet)) }; }',
    '  return force ? "fresh-id" : "stale-id";',
    '};',
    'const save = () => {};',
    'const render = () => {};',
    'const setTimeout = (fn) => fn();',
    extractFn('actionStaleResponse'),
    extractFn('serverActionResult'),
    extractFn('reportDailyCardAction'),
    extractFn('rscCardIds'),
    extractFn('completeDailySetRsc'),
    'return { run: completeDailySetRsc, stale: () => reportActionStale };'
  ].join('\n');
  const deps = { stats: stats, state: box.state, server: server, discoveries: discoveries, pullOnDiscover: true };
  const scope = new Function('deps', code)(deps);
  assert.equal(await scope.run(win), true);
  assert.equal(deps.state.dailySet.finished, true, 'the finished flag lands on the state pulled during the network calls');
  assert.deepEqual(deps.state.dailySet.done, ['card-1', 'card-2']);
  assert.equal(stats.dailySetDone, 2);
  assert.equal(stats.dailySetMax, 2);
  assert.deepEqual(posts, ['stale-id', 'fresh-id', 'fresh-id']);
  assert.deepEqual(discoveries, [false, true]);
  assert.equal(scope.stale(), false);
});

test('2.47.0: completeBonusOffersRsc retries a stale action and never burns the card when it stays stale', async () => {
  const makeScope = (store, discoveries, alwaysStale) => {
    const code = [
      'let bonusBusy = false;',
      'let reportActionStale = false;',
      'const stats = { bonusOffers: deps.api, bonusMax: 2, bonusDone: 0, bonusOpen: 2 };',
      'const BONUS_TRIED_KEY = "ra_bonus_tried_v1";',
      'const BONUS_MAX_PER_PASS = 6;',
      'const GM_getValue = deps.get;',
      'const GM_setValue = deps.set;',
      'const onDashboardPage = () => true;',
      'const dailyDayKey = () => "2026-12-22";',
      'const todayKey = () => "2026-12-22";',
      'const discoverReportAction = async (w, force) => { deps.discoveries.push(!!force); if (deps.alwaysStale) return "stale-id"; return force ? "fresh-id" : "stale-id"; };',
      'const nextRouterStateTree = (seg) => "TREE:" + seg;',
      'const flashStatus = () => {};',
      'const save = () => {};',
      'const render = () => {};',
      'const setTimeout = (fn) => fn();',
      extractFn('actionStaleResponse'),
      extractFn('flightText'),
      extractFn('normalizeOfferDate'),
      extractFn('parseOffersRsc'),
      extractFn('bonusOfferBase'),
      extractFn('bonusOfferEligible'),
      extractFn('pickBonusOffers'),
      extractFn('bonusOfferPayload'),
      extractFn('readTriedIds'),
      extractFn('writeTriedIds'),
      extractFn('reportBonusOfferAction'),
      extractFn('fetchBonusOffersRsc'),
      extractFn('completeBonusOffersRsc'),
      'return { run: completeBonusOffersRsc, stats: stats };'
    ].join('\n');
    return new Function('deps', code)({
      api: [
        { offerId: 'A', title: 'Activity A', points: 10, promotionType: 'urlreward', priority: 0, complete: false, locked: false, promotional: false, destination: '' },
        { offerId: 'B', title: 'Activity B', points: 20, promotionType: 'urlreward', priority: 0, complete: false, locked: false, promotional: false, destination: '' }
      ],
      get: (k, d) => (k in store ? store[k] : d),
      set: (k, v) => { store[k] = v; },
      discoveries: discoveries,
      alwaysStale: alwaysStale
    });
  };
  const makeWin = (posts, done) => ({
    document: {},
    location: { origin: 'https://rewards.bing.com' },
    fetch: async (url, opts) => {
      if (opts && opts.method === 'POST') {
        const id = opts.headers['Next-Action'];
        posts.push(id);
        if (id === 'stale-id') return { ok: false, status: 404, text: async () => 'Failed to find Server Action "stale-id"' };
        const body = JSON.parse(opts.body);
        done[body[2].offerid] = true;
        return { ok: true, text: async () => '1:true\n' };
      }
      return {
        ok: true,
        text: async () => flightHtml({
          a: { offerId: 'A', hash: hashOf('a'), title: 'Activity A', points: 10, isCompleted: !!done.A, isLocked: false, isPromotional: false, activityType: 11 },
          b: { offerId: 'B', hash: hashOf('b'), title: 'Activity B', points: 20, isCompleted: !!done.B, isLocked: false, isPromotional: false, activityType: 11 }
        })
      };
    }
  });

  const store = {};
  const discoveries = [];
  const posts = [];
  const done = {};
  const scope = makeScope(store, discoveries, false);
  assert.equal(await scope.run(makeWin(posts, done)), true);
  assert.deepEqual(posts, ['stale-id', 'fresh-id', 'fresh-id']);
  assert.deepEqual(discoveries, [false, true]);
  assert.deepEqual(JSON.parse(store.ra_bonus_tried_v1).ids, ['A', 'B']);
  assert.equal(scope.stats.bonusDone, 2);
  assert.equal(scope.stats.bonusOpen, 0);

  const staleStore = {};
  const staleDiscoveries = [];
  const stalePosts = [];
  const staleScope = makeScope(staleStore, staleDiscoveries, true);
  assert.equal(await staleScope.run(makeWin(stalePosts, {})), false);
  assert.deepEqual(stalePosts, ['stale-id']);
  assert.equal(staleStore.ra_bonus_tried_v1, undefined, 'a stale action does not burn the card for the day');
  assert.equal(staleScope.stats.bonusDone, 0);
});

test('2.47.0: completePunchCardsRsc retries a stale action and reports the step', async () => {
  const store = {};
  const posts = [];
  const discoveries = [];
  const parentId = 'WW_pcparent_1';
  const questHtml = flightHtml({
    a: { offerId: 'WW_pcchild_1', hash: hashOf('1'), isCompleted: false, isLocked: false }
  });
  const win = {
    document: {},
    location: { origin: 'https://rewards.bing.com' },
    fetch: async (url, opts) => {
      if (opts && opts.method === 'POST') {
        const id = opts.headers['Next-Action'];
        posts.push(id);
        if (id === 'stale-id') return { ok: false, status: 404, text: async () => 'Failed to find Server Action "stale-id"' };
        return { ok: true, text: async () => '1:true\n' };
      }
      return { ok: true, text: async () => questHtml };
    }
  };
  const code = [
    'let punchBusy = false;',
    'let reportActionStale = false;',
    'const stats = { punchCards: deps.cards };',
    'const PUNCH_TRIED_KEY = "ra_punch_tried_v1";',
    'const PUNCH_WAIT_KEY = "ra_punch_wait_v1";',
    'const PUNCH_WAIT_MS = 30 * 60000;',
    'const PUNCH_MAX_PARENTS = 2;',
    'const PUNCH_MAX_CHILDREN = 4;',
    'const GM_getValue = deps.get;',
    'const GM_setValue = deps.set;',
    'const onDashboardPage = () => true;',
    'const dailyDayKey = () => "2026-12-22";',
    'const discoverReportAction = async (w, force) => { deps.discoveries.push(!!force); return force ? "fresh-id" : "stale-id"; };',
    'const flashStatus = () => {};',
    'const save = () => {};',
    'const render = () => {};',
    'const setTimeout = (fn) => fn();',
    extractFn('actionStaleResponse'),
    extractFn('flightText'),
    extractFn('normalizeOfferDate'),
    extractFn('parseOffersRsc'),
    extractFn('punchChildBlocked'),
    extractFn('stepTitle'),
    extractFn('pickPunchChildren'),
    extractFn('questRouterStateTree'),
    extractFn('readTriedIds'),
    extractFn('writeTriedIds'),
    extractFn('reportPunchChildAction'),
    extractFn('fetchQuestOffers'),
    extractFn('readPunchWait'),
    extractFn('writePunchWait'),
    extractFn('completePunchCardsRsc'),
    'return { run: completePunchCardsRsc };'
  ].join('\n');
  const scope = new Function('deps', code)({
    cards: [{
      offerId: parentId, title: 'Weekly card', points: 100, progress: 0, complete: false, locked: false,
      children: [{ offerId: 'WW_pcchild_1', title: 'Step 1', promotionType: 'urlreward', destination: '', attributes: {}, points: 1, complete: false, locked: false }]
    }],
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; },
    discoveries: discoveries
  });
  assert.equal(await scope.run(win), true);
  assert.deepEqual(posts, ['stale-id', 'fresh-id']);
  assert.deepEqual(discoveries, [false, true]);
  assert.deepEqual(JSON.parse(store.ra_punch_tried_v1).ids, ['WW_pcchild_1', 'parent:' + parentId]);
});

test('2.47.0: wiring and version pins', () => {
  const header = source.slice(0, source.indexOf('// ==/UserScript=='));
  assert.match(header, /@version\s+3\.11\.0/);
  assert.match(source, /const VERSION = '3\.11\.0';/);
  assert.match(source, /const REPORT_ACTION_KEY = 'ra_reportAction_v1';/);
  assert.match(source, /function readReportActionCache\(\)/);
  assert.match(source, /function writeReportActionCache\(entry\)/);
  assert.match(source, /function forgetReportAction\(\)/);
  assert.match(source, /function actionStaleResponse\(status, text\)/);
  assert.match(source, /function discoverReportAction\(win, force\)/);
  assert.match(source, /const build = parseBuildId\(html\);/);
  assert.match(source, /if \(fresh && fresh !== id\)/);
  assert.match(source, /if \(fresh && fresh !== actionId\)/);
  assert.match(source, /discoverReportAction\(w, true\)/);
  assert.doesNotMatch(source, /reportActionId/);
});
