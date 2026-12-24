'use strict';

// 2.94.0 checks (no browser, no network):
// 1) dayEarned gives the points of one recorded day with the same earned rule
//    as weekPts (today, else the lifetime or balance gain), and the week strip
//    chip uses it;
// 2) paintDaily says "done" when the live numbers say the Daily set is done,
//    even when the script did not run it;
// 3) the rich flyout catalog replaces a redeem page list, and the redeem page
//    list never replaces a rich catalog;
// 4) the Done button hides the done goals and saves the choice;
// 5) the version pins are 2.94.0.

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

const makeDoc = () => ({
  createElement: (tag) => {
    const node = {
      tag: tag, className: '', attrs: {}, children: [], hidden: false, title: '', handlers: {}, _text: '',
      setAttribute(k, v) { this.attrs[k] = v; },
      appendChild(c) { this.children.push(c); return c; },
      addEventListener(ev, fn) { this.handlers[ev] = fn; }
    };
    Object.defineProperty(node, 'textContent', {
      get() { return this._text; },
      set(v) { this._text = v; if (v === '') this.children = []; }
    });
    return node;
  },
  createTextNode: (t) => ({ text: t })
});

test('2.94.0: dayEarned gives one day with the same earned rule as weekPts', () => {
  const fns = new Function(extractFn('dayEarned') + '\n' + extractFn('weekPts') + '\nreturn { dayEarned: dayEarned, weekPts: weekPts };')();
  const hist = {
    '2026-12-16': { points: 9100, lifetime: 40100, today: 100 },
    '2026-12-17': { points: 9300, lifetime: 40300, today: 200 },
    '2026-12-18': { points: 9300, lifetime: 40450 },
    '2026-12-19': { points: 9400, lifetime: 40450, today: 0 },
    '2026-12-20': { points: 9500, lifetime: 40550, today: 100 },
    '2026-12-23': { points: 9800, lifetime: 40850, today: 100 }
  };
  assert.equal(fns.dayEarned(hist, '2026-12-17'), 200, 'the day own figure wins');
  assert.equal(fns.dayEarned(hist, '2026-12-18'), 150, 'no today: the lifetime gain over the previous recorded day');
  assert.equal(fns.dayEarned(hist, '2026-12-19'), 0, 'today 0 and no gain: 0');
  assert.equal(fns.dayEarned(hist, '2026-12-16'), 100, 'the first recorded day uses its own figure');
  assert.equal(fns.dayEarned(hist, '2026-12-21'), 0, 'a day with no snapshot is 0');
  assert.equal(fns.dayEarned(hist, 'nope'), 0, 'a bad key is 0');
  assert.equal(fns.dayEarned(null, '2026-12-17'), 0, 'no history is 0');
  // Balance gain when there is no lifetime figure.
  assert.equal(fns.dayEarned({ '2026-12-22': { points: 1000 }, '2026-12-23': { points: 1120 } }, '2026-12-23'), 120);
  // The week total is the sum of the day values in the window.
  const days = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'];
  const sum = days.reduce((n, k) => n + fns.dayEarned(hist, k), 0);
  assert.equal(fns.weekPts(hist, '2026-12-23'), sum, 'weekPts adds the same day values');
  assert.equal(sum, 200 + 150 + 0 + 100 + 0 + 0 + 100);
  // The week strip chip uses dayEarned, so a lifetime-gain day shows its points.
  assert.match(source, /const dayPts = dayEarned\(hist, day\.key\);/);
});

test('2.94.0: the week strip chip shows a lifetime-gain day too', () => {
  const code = [
    'const refs = deps.refs;',
    'const readRuns = () => deps.runs;',
    'const readPtsHistory = () => deps.hist;',
    'const todayKey = () => "2026-12-23";',
    extractFn('weekStrip'),
    extractFn('streakOf'),
    extractFn('weekBest'),
    extractFn('weekBestStreak'),
    extractFn('dayEarned'),
    extractFn('weekPts'),
    extractFn('fmtPts'),
    extractFn('el'),
    extractFn('paintWeek'),
    'return { paintWeek: paintWeek };'
  ].join('\n');
  const doc = makeDoc();
  const hist = { '2026-12-22': { lifetime: 1000 }, '2026-12-23': { lifetime: 1150 } };
  const deps = { runs: {}, hist: hist, refs: { week: doc.createElement('div'), weekNote: doc.createElement('div') } };
  const fns = new Function('deps', 'document', code)(deps, doc);
  fns.paintWeek();
  const chips = deps.refs.week.children;
  const byKey = {};
  chips.forEach((c) => { byKey[c.attrs.title.split(':')[0]] = c; });
  assert.equal(byKey['2026-12-23'].attrs.title, '2026-12-23: no run (today) · +150 pts', 'the lifetime gain shows on the chip');
  assert.equal(byKey['2026-12-22'].attrs.title, '2026-12-22: no run', 'the first recorded day has no gain');
  assert.equal(deps.refs.week.title, 'Last 7 days: 0 active, streak 0, +150 pts', 'the strip title agrees');
});

test('2.94.0: paintDaily says done when the live numbers say the Daily set is done', () => {
  const code = [
    'const refs = deps.refs;',
    'const state = deps.state;',
    'const stats = deps.stats;',
    'const dailyDayKey = () => "2026-12-23";',
    extractFn('formatTime'),
    extractFn('paintDaily'),
    'return { paintDaily: paintDaily };'
  ].join('\n');
  const doc = makeDoc();
  const run = (state, stats) => {
    const refs = { dailyLine: doc.createElement('div') };
    const fns = new Function('deps', 'document', code)({ refs: refs, state: state, stats: stats }, doc);
    fns.paintDaily();
    return { text: refs.dailyLine.textContent, kind: refs.dailyLine.attrs['data-daily'] };
  };
  const liveDone = run({}, { dailySetDone: 3, dailySetMax: 3 });
  assert.equal(liveDone.text, 'daily set · done · 3/3 today', 'live 3/3: done, not "not run yet"');
  assert.equal(liveDone.kind, 'done');
  const liveOpen = run({}, { dailySetDone: 1, dailySetMax: 3 });
  assert.equal(liveOpen.text, 'daily set · not run yet', 'live 1/3: the script did not run it');
  assert.equal(liveOpen.kind, 'idle');
  const noStats = run({}, {});
  assert.equal(noStats.text, 'daily set · not run yet', 'no live numbers: the old line');
  const finished = run({ dailySet: { date: '2026-12-23', finished: true, done: ['a', 'b'] } }, { dailySetDone: 3, dailySetMax: 3 });
  assert.equal(finished.text, 'daily set · finished · 2 verified today', 'a finished run keeps its own line');
  assert.equal(finished.kind, 'done');
  const running = run({ dailySet: { date: '2026-12-23', done: ['a'], current: { title: 'Daily poll', stage: 'verify' } } }, { dailySetDone: 3, dailySetMax: 3 });
  assert.equal(running.text, 'daily set · 1 verified · Daily poll · checking…', 'a running card keeps its line');
  assert.equal(running.kind, 'active');
  const oldDay = run({ dailySet: { date: '2026-12-22', finished: true, done: ['a'] } }, { dailySetDone: 3, dailySetMax: 3 });
  assert.equal(oldDay.text, 'daily set · done · 3/3 today', 'a run from another day does not count');
  assert.equal(oldDay.kind, 'done');
});

test('2.94.0: the flyout catalog replaces a redeem page list, the redeem list never replaces it', async () => {
  // fetchFlyoutStats: a poor redeem list is replaced right away.
  const flyCode = [
    'let flyoutBusy = false; let flyoutTriedAt = 0;',
    'const FLYOUT_API = "/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards";',
    'const location = deps.location;',
    'const stats = { signedIn: null };',
    'let catalog = deps.catalog; let catalogAt = deps.catalogAt;',
    'const CATALOG_TTL_MS = 6 * 3600 * 1000;',
    'const CATALOG_KEY = "ra_catalog_v1";',
    'const noteCatalog = (items) => { deps.notes.push(items); };',
    'const writeJsonKey = (k, v) => { deps.writes.push(v); };',
    'const autoPickGoal = () => {};',
    'const mergeStats = (out, from) => { deps.merges.push({ out: out, from: from }); };',
    'const recordPointsSnapshot = () => {};',
    'const maybeClaim = () => {};',
    'const render = () => { deps.renders += 1; };',
    'const TIER_CAPS = { 1: 25, 2: 50, 3: 100 };',
    extractFn('tierOf'),
    extractFn('catalogItemsFrom'),
    extractFn('flyoutHostOk'),
    "const DAILY_RESET_TZ = 'America/Los_Angeles';",
    extractFn('dailyDayKey'),
    extractFn('flyoutTodaySlash'),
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
    extractFn('flyoutMonthlyBonuses'), extractFn('flyoutStatsFrom'),
    extractFn('fetchFlyoutStats'),
    'return { fetchFlyoutStats: fetchFlyoutStats, getCatalog: () => catalog };'
  ].join('\n');
  const payload = { isRewardsUser: true, userInfo: { balance: '9346', promotions: [], catalogItems: [{ title: '$5 gift card', price: 5000 }] } };
  const flush = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };
  const flyRun = async (catalog, catalogAt) => {
    const deps = { location: { hostname: 'rewards.bing.com' }, catalog: catalog, catalogAt: catalogAt, merges: [], notes: [], writes: [], renders: 0 };
    const scope = new Function('deps', 'fetch', flyCode)(deps, async () => ({ ok: true, json: async () => payload }));
    scope.fetchFlyoutStats(true);
    await flush();
    return { deps: deps, catalog: scope.getCatalog() };
  };
  const poor = [{ id: 'redeem-1', title: 'Microsoft Gift Cards – buy devices, games, and more! 5,500', points: 5000 }];
  poor.source = 'redeem';
  const a = await flyRun(poor, Date.now() - 1000);
  assert.equal(a.catalog.length, 1);
  assert.equal(a.catalog[0].title, '$5 gift card', 'the flyout list replaces the redeem list');
  assert.equal(a.catalog.source, 'flyout');
  assert.equal(a.deps.notes.length, 1, 'the new catalog is noted');
  assert.equal(a.deps.writes[0].source, 'flyout', 'the cache keeps the source');
  const rich = [{ id: 'fly-1', title: '$5 gift card', points: 5000 }];
  rich.source = 'flyout';
  const b = await flyRun(rich, Date.now() - 1000);
  assert.equal(b.catalog[0].id, 'fly-1', 'a fresh flyout list is not fetched again');
  assert.equal(b.deps.notes.length, 0);
  const c = await flyRun([], 0);
  assert.equal(c.catalog.length, 1, 'an empty catalog is filled');
  assert.equal(c.deps.notes.length, 1);

  // fetchCatalog: the redeem page list never replaces a rich catalog.
  const catCode = [
    'let catalog = deps.catalog;',
    'let catalogAt = deps.catalogAt;',
    'let catalogTriedAt = 0;',
    'const CATALOG_TTL_MS = 6 * 3600 * 1000;',
    'const CATALOG_KEY = "ra_catalog_v1";',
    'const rewardsBase = () => "https://rewards.bing.com";',
    'const noteCatalog = (items) => { deps.notes.push(items); };',
    'const catalogItemsFromPage = () => deps.items;',
    'const catalogFromFlight = () => [];',
    'const writeJsonKey = (k, v) => { deps.writes.push(v); };',
    'const autoPickGoal = () => {};',
    'const render = () => {};',
    'const GM_xmlhttpRequest = (o) => { o.onload({ status: 200, responseText: "<html></html>" }); };',
    'const DOMParser = function () { this.parseFromString = () => ({}); };',
    extractFn('fetchCatalog'),
    'return { fetchCatalog: fetchCatalog, getCatalog: () => catalog };'
  ].join('\n');
  const redeemItems = [{ id: '/redeem/sku/1', title: 'Microsoft Gift Cards – buy devices, games, and more! 5,500', points: 5000 }];
  const catRun = (catalog, catalogAt) => {
    const deps = { catalog: catalog, catalogAt: catalogAt, items: redeemItems, notes: [], writes: [] };
    const scope = new Function('deps', 'Date', catCode)(deps, Date);
    scope.fetchCatalog();
    return { deps: deps, catalog: scope.getCatalog() };
  };
  const richCat = [{ id: 'fly-1', title: '$5 gift card', points: 5000 }];
  richCat.source = 'flyout';
  const r1 = catRun(richCat, Date.now() - 7 * 3600 * 1000);
  assert.equal(r1.deps.notes.length, 0, 'a rich catalog is never replaced by the redeem page list');
  assert.equal(r1.catalog[0].id, 'fly-1');
  assert.equal(r1.catalog.source, 'flyout');
  const r2 = catRun([], 0);
  assert.equal(r2.deps.notes.length, 1, 'an empty catalog takes the redeem page list');
  assert.equal(r2.catalog[0].id, '/redeem/sku/1');
  assert.equal(r2.catalog.source, 'redeem');
  assert.equal(r2.deps.writes[0].source, 'redeem');
  const poorCat = [{ id: '/redeem/sku/1', title: 'Microsoft Gift Cards', points: 5000 }];
  poorCat.source = 'redeem';
  const r3 = catRun(poorCat, Date.now() - 7 * 3600 * 1000);
  assert.equal(r3.deps.notes.length, 1, 'a stale redeem list refreshes from the redeem page');
  assert.equal(r3.catalog.source, 'redeem');
  // The cache load tells old caches apart by the dollar titles.
  assert.match(source, /catalog\.source = cached\.source \|\| \(catalogDollarRate\(cached\.items\) \? 'flyout' : 'redeem'\);/);
});

test('2.94.0: the Done button hides the done goals and saves the choice', () => {
  assert.match(source, /hideDone: false,\s*\/\/ 2\.80\.0: hide the goals that are already done/);
  assert.match(source, /out\.hideDone = s && typeof s === 'object' \? s\.hideDone === true : false;/);
  assert.match(source, /st\.hideDone = saved\.hideDone === true;/);
  assert.match(source, /const doneBtn = el\('button', \{ class: 'goalsbtn donebtn', type: 'button', 'aria-pressed': 'false', title: 'Show or hide the goals that are already done', text: 'hide done' \}\);/);
  assert.match(source, /goalsBtn\.parentNode\.insertBefore\(doneBtn, goalsBtn\.nextSibling\);/);
  assert.match(source, /refs\.doneBtn = doneBtn;/);
  assert.match(source, /doneBtn\.addEventListener\('click', function \(\) \{\s*state\.hideDone = state\.hideDone !== true;\s*save\(\);\s*render\(\);\s*\}\);/);
  assert.match(source, /refs\.doneBtn\.hidden = !doneN;/);
  assert.match(source, /refs\.doneBtn\.textContent = \(hideDone \? 'show done' : 'hide done'\) \+ ' \(' \+ doneN \+ '\)';/);
  assert.match(source, /refs\.doneBtn\.setAttribute\('aria-pressed', hideDone \? 'true' : 'false'\);/);
  assert.match(source, /const shownGoals = hideDone \? goals\.filter\(function \(g\) \{ return g\.status !== 'done'; \}\) : goals;/);
  assert.match(source, /const sig = JSON\.stringify\(shownGoals\) \+ '\|' \+ \(hideDone \? 'h' : 'a'\);/);
  assert.match(source, /shownGoals\.forEach\(function \(g\) \{/);
  assert.match(source, /\.today-top \.goalsbtn\{margin-left:auto\}/);
  // The Done button sits after the Goals button in the Today header.
  const top = source.slice(source.indexOf("const todayTitle = el('span', { class: 'today-title'"), source.indexOf('todayBox.insertBefore(actLog, goalItems);'));
  assert.ok(top.indexOf('const goalsBtn = el(') < top.indexOf('const doneBtn = el('), 'the Done button is created after the Goals button');
});

test('2.94.0: version pins', () => {
  assert.match(source, /@version\s+2\.94\.0/);
  assert.match(source, /const VERSION = '2\.94\.0';/);
});
