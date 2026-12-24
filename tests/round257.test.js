'use strict';

// 2.57.0 checks (no browser, no network): the flyout catalog fix, the doubled
// search promo, the Daily set cards on Bing pages, the streak protection off
// warning, the check-in order and the Rewards site goal.
// 1) flyoutSearchProgress reads SearchMultiplier and flyoutStatsFrom boosts
//    pointsPerSearch;
// 2) flyoutDailySet returns pointsLeft and cards; flyoutStatsFrom stores them;
// 3) flyoutProtection returns the off state; streakExtras adds the warn chip;
//    flyoutStatsFrom fills streak from streakCount;
// 4) flyoutCheckIn sorts enabled ladders first, then bing/dset/sapphire/edge;
// 5) catalogItemsFrom reads the flyout attributes.title and filters the
//    sweepstakes, hidden, non-Shop and {0} items; catalogDollarRate uses the
//    exact ratio and the currency from the title;
// 6) parseSiteGoal, applySiteGoal and fetchSiteGoal read the goal the user set
//    on the Rewards site;
// 7) wiring: pointsLeftToday adds the Daily set points left, the panel shows
//    the flyout cards and the protection off chip, rollover clears the day
//    fields, the stats fetch calls the site goal.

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
  'return { flyoutSearchProgress: flyoutSearchProgress, flyoutDailySet: flyoutDailySet, flyoutProtection: flyoutProtection, flyoutCheckIn: flyoutCheckIn, flyoutStatsFrom: flyoutStatsFrom, catalogItemsFrom: catalogItemsFrom };'
].join('\n');

test('2.57.0: a doubled search promo raises the points each search pays', () => {
  const fns = new Function(flyoutCode)();
  const plain = fns.flyoutSearchProgress([{ attributes: { type: 'search', progress: '65', max: '200' } }]);
  assert.deepEqual(plain, { progress: 65, max: 200, complete: false }, 'no multiplier: same shape as before');
  const boosted = fns.flyoutSearchProgress([{ attributes: { type: 'search', progress: '65', max: '200', SearchMultiplier: '2' } }]);
  assert.equal(boosted.multiplier, 2);
  const data = {
    isRewardsUser: true,
    userInfo: {
      balance: '9346',
      promotions: [
        { name: 'level_info', attributes: { points_per_pc_search: '5' } },
        { attributes: { type: 'search', progress: '65', max: '200', SearchMultiplier: '2' } }
      ]
    }
  };
  const out = fns.flyoutStatsFrom(data, '12/22/2026');
  // 2.58.0 live check: SearchMultiplier doubles the daily cap (max 200 vs
  // originalmax 100), not the points each search pays: each search adds 5.
  assert.equal(out.pointsPerSearch, 5, 'the multiplier does not change the points per search');
  assert.equal(out.desktopMax, 200, 'the doubled cap is the max');
  const normal = fns.flyoutStatsFrom({ isRewardsUser: true, userInfo: { promotions: [{ name: 'level_info', attributes: { points_per_pc_search: '5' } }, { attributes: { type: 'search', progress: '65', max: '200' } }] } }, '12/22/2026');
  assert.equal(normal.pointsPerSearch, 5);
});

test('2.57.0: the flyout Daily set gives the points left and the cards', () => {
  const fns = new Function(flyoutCode)();
  const promos = [
    { attributes: { daily_set_date: '12/22/2026', complete: 'True', max: '10', title: 'This or that' } },
    { attributes: { daily_set_date: '12/22/2026', complete: 'False', max: '10', title: 'Daily poll' } },
    { attributes: { daily_set_date: '12/22/2026', complete: 'False', max: '30', title: 'Quiz' } },
    { attributes: { daily_set_date: '12/23/2026', complete: 'False', max: '10', title: 'Tomorrow' } }
  ];
  const ds = fns.flyoutDailySet(promos, '12/22/2026');
  assert.equal(ds.done, 1);
  assert.equal(ds.max, 3);
  assert.equal(ds.pointsLeft, 40, 'only the open cards of today');
  assert.deepEqual(ds.cards.map((c) => c.title), ['This or that', 'Daily poll', 'Quiz']);
  assert.deepEqual(ds.cards.map((c) => c.done), [true, false, false]);
  const data = {
    isRewardsUser: true,
    userInfo: { balance: '9346', promotions: promos }
  };
  const out = fns.flyoutStatsFrom(data, '12/22/2026');
  assert.equal(out.dailySetPointsLeft, 40);
  assert.equal(out.dailySetCards.length, 3);
  assert.equal(out.dailySetCards[1].points, 10);
});

test('2.57.0: streak protection off state, warn chip and streak from streakCount', () => {
  const fns = new Function(flyoutCode)();
  const off = fns.flyoutProtection([{ attributes: { type: 'StreakProtection', streakProtectionStatus: 'False', remainingDays: '14', streakCount: '105', isTodayStreakComplete: 'True' } }]);
  assert.deepEqual(off, { days: 0, streak: 105, todayDone: true, on: false });
  const data = {
    isRewardsUser: true,
    userInfo: { balance: '9346', promotions: [{ attributes: { type: 'StreakProtection', streakProtectionStatus: 'True', remainingDays: '14', streakCount: '105', isTodayStreakComplete: 'False' } }] }
  };
  const out = fns.flyoutStatsFrom(data, '12/22/2026');
  assert.equal(out.streak, 105, 'the real streak in days comes from the protection card');
  const code = [
    'const fmtPts = (n) => String(Math.round(n)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",");',
    extractFn('streakExtras'),
    'return streakExtras;'
  ].join('\n');
  const extras = new Function(code)();
  const chips = extras({ streakProtection: { days: 0, streak: 105, todayDone: false, on: false } });
  assert.equal(chips.length, 1);
  assert.equal(chips[0].key, 'protection');
  assert.equal(chips[0].text, 'protection off');
  assert.equal(chips[0].warn, true);
  assert.match(chips[0].title, /Streak protection is off/);
  assert.equal(extras({ streakProtection: { days: 14, streak: 105, todayDone: false } })[0].text, 'protection 14 days');
});

test('2.57.0: check-in partners sort enabled first, then bing, daily set, app and Edge', () => {
  const fns = new Function(flyoutCode)();
  const promos = [{
    attributes: {
      type: 'daily_checkin',
      partner_edge_totalSteps: '7', partner_edge_currentStep: '1', partner_edge_streakEnabled: 'False', partner_edge_cardPriority: '1',
      partner_ntp_totalSteps: '7', partner_ntp_currentStep: '1', partner_ntp_streakEnabled: 'True', partner_ntp_cardPriority: '5',
      partner_outlook_totalSteps: '7', partner_outlook_currentStep: '1', partner_outlook_streakEnabled: 'True', partner_outlook_cardPriority: '6',
      partner_sapphire_totalSteps: '7', partner_sapphire_currentStep: '1', partner_sapphire_streakEnabled: 'True', partner_sapphire_cardPriority: '4',
      partner_bing_totalSteps: '7', partner_bing_currentStep: '3', partner_bing_streakEnabled: 'True', partner_bing_cardPriority: '2',
      partner_dset_totalSteps: '7', partner_dset_currentStep: '2', partner_dset_streakEnabled: 'True', partner_dset_cardPriority: '3'
    }
  }];
  const list = fns.flyoutCheckIn(promos, {});
  assert.deepEqual(list.map((p) => p.key), ['bing', 'dset', 'sapphire', 'ntp', 'outlook', 'edge']);
  assert.equal(list[list.length - 1].enabled, false, 'the disabled ladder goes last');
});

test('2.57.0: the flyout catalog reads attributes.title, filters junk and keeps the ratio', () => {
  const fns = new Function(flyoutCode)();
  const items = fns.catalogItemsFrom({ catalog: { catalogItems: [
    { name: '000418000051', price: 16750, attributes: { title: 'Roblox 1050 Robux', category: 'Shop' } },
    { name: '000418000023', price: 4895, attributes: { title: 'Xbox gift card MXN 100', category: 'Shop', variableItemPointsToCurrencyConversionRatio: '48.94' } },
    { name: '000418000099', price: 0, attributes: { title: 'Sweepstakes', category: 'Shop' }, isWinnerItem: true },
    { name: '000418000098', price: 500, attributes: { title: 'Hidden item', category: 'Shop' }, isHidden: true },
    { name: '000418000097', price: 500, attributes: { title: 'Game perk', category: 'Games' } },
    { name: '000418000096', price: 4895, attributes: { title: 'Custom amount {0}', category: 'Shop' } },
    { offerId: 'gc5', title: '$5 gift card', price: 6500 }
  ] } });
  assert.deepEqual(items.map((x) => x.title), ['Xbox gift card MXN 100', '$5 gift card', 'Roblox 1050 Robux']);
  const xbox = items.find((x) => x.id === '000418000023');
  assert.equal(xbox.ratio, 48.94);
  assert.equal(items.find((x) => x.id === 'gc5').ratio, undefined);
  assert.equal(items.find((x) => x.id === '000418000051').points, 16750);
});

test('2.57.0: the worth line uses the exact ratio and the currency from the title', () => {
  const f = new Function(extractFn('catalogDollarRate') + '\n' + extractFn('worthText') + '\nreturn { catalogDollarRate: catalogDollarRate, worthText: worthText };')();
  const usd = f.catalogDollarRate([{ title: '$5 gift card', points: 6500, ratio: 1300 }]);
  assert.equal(usd.perDollar, 1300);
  assert.equal(usd.symbol, '$');
  assert.equal(f.worthText(6500, usd), '\u2248 $5.00');
  const mxn = f.catalogDollarRate([{ title: 'Xbox gift card MXN 100', points: 4895, ratio: 48.94 }]);
  assert.equal(mxn.perDollar, 48.94);
  assert.equal(mxn.symbol, 'MXN');
  assert.equal(f.worthText(4895, mxn), '\u2248 MXN 100.02');
  const plain = f.catalogDollarRate([{ title: '$5 gift card', points: 6500 }]);
  assert.equal(f.worthText(9346, plain), '\u2248 $7.19');
  assert.equal(f.catalogDollarRate([{ title: 'Sweepstakes entry', points: 500 }]), null);
});

const siteGoalHtml = (opts) => {
  const o = opts || {};
  const href = o.noGoal ? '/redeem/mx?section=shop' : '/redeem/sku/000418000051?section=shop';
  const signed = o.signedOut ? 'false' : 'true';
  const card = '"instrument":{"name":"RedeemGoalCard","data":{"isSignedIn":' + signed + ',"children":"Your goal"}}'
    + ',"children":"' + (o.title || 'Roblox 1050 Robux') + '","value":' + (o.value != null ? o.value : 6159) + ',"maxValue":' + (o.price != null ? o.price : 16750) + ',"alt":"' + (o.title || 'Roblox 1050 Robux') + '"';
  const next = '"instrument":{"name":"OtherCard","value":999,"maxValue":99999}';
  const raw = 'self.__next_f.push([1,"{\\"href\\":\\"' + href + '\\",' + card.replace(/"/g, '\\"') + ',' + next.replace(/"/g, '\\"') + '}"])';
  return '<!doctype html><html><body><script>' + raw + '</script></body></html>';
};

test('2.57.0: parseSiteGoal reads the RedeemGoalCard payload', () => {
  const parse = new Function(extractFn('parseSiteGoal') + '\nreturn parseSiteGoal;')();
  const goal = parse(siteGoalHtml());
  assert.deepEqual(goal, { state: 'goal', sku: '000418000051', title: 'Roblox 1050 Robux', price: 16750, value: 6159 });
  assert.deepEqual(parse(siteGoalHtml({ noGoal: true })), { state: 'none' });
  assert.deepEqual(parse(siteGoalHtml({ signedOut: true })), { state: 'unknown' });
  assert.deepEqual(parse('<html>no card</html>'), { state: 'unknown' });
  assert.deepEqual(parse(''), { state: 'unknown' });
  const capped = parse(siteGoalHtml({ value: 20000, price: 16750 }));
  assert.equal(capped.value, 20000, 'the balance can pass the price');
});

test('2.57.0: applySiteGoal fills an empty or auto goal and respects a manual pick', () => {
  const code = [
    'let goalState = deps.goalState;',
    'const writeGoal = (g) => { deps.writes.push(g); };',
    'const autoPickGoal = () => { deps.autoPicks += 1; return true; };',
    extractFn('applySiteGoal'),
    'return { applySiteGoal: applySiteGoal, getGoal: () => goalState };'
  ].join('\n');
  const run = (goalState, g) => {
    const deps = { goalState: goalState, writes: [], autoPicks: 0 };
    const scope = new Function('deps', code)(deps);
    const changed = scope.applySiteGoal(g);
    return { changed: changed, goal: scope.getGoal(), writes: deps.writes, autoPicks: deps.autoPicks };
  };
  const site = { state: 'goal', sku: '000418000051', title: 'Roblox 1050 Robux', price: 16750, value: 6159 };
  const empty = run(null, site);
  assert.equal(empty.changed, true);
  assert.deepEqual(empty.goal, { kind: 'reward', id: '000418000051', title: 'Roblox 1050 Robux', points: 16750, site: true });
  assert.equal(empty.writes.length, 1);
  const auto = run({ kind: 'reward', id: 'gc5', title: '$5 gift card', points: 6500, auto: true }, site);
  assert.equal(auto.changed, true, 'the auto pick yields to the site goal');
  assert.equal(auto.goal.id, '000418000051');
  const manual = run({ kind: 'reward', id: 'gp1', title: 'Game Pass', points: 15000 }, site);
  assert.equal(manual.changed, false, 'a goal picked by hand wins');
  assert.equal(manual.goal.id, 'gp1');
  const custom = run({ kind: 'custom', id: '', title: 'My goal', points: 20000 }, site);
  assert.equal(custom.changed, false);
  const same = run({ kind: 'reward', id: '000418000051', title: 'Roblox 1050 Robux', points: 16750, site: true }, site);
  assert.equal(same.changed, false);
  const moved = run({ kind: 'reward', id: '000418000051', title: 'Roblox 1050 Robux', points: 16750, site: true }, { state: 'goal', sku: '000418000052', title: 'Other', price: 9000, value: 6159 });
  assert.equal(moved.changed, true, 'a goal changed on the site follows');
  assert.equal(moved.goal.id, '000418000052');
  const cleared = run({ kind: 'reward', id: '000418000051', title: 'Roblox 1050 Robux', points: 16750, site: true }, { state: 'none' });
  assert.equal(cleared.changed, true);
  assert.equal(cleared.goal, null);
  assert.equal(cleared.autoPicks, 1, 'the auto pick fills the empty goal again');
  const kept = run({ kind: 'reward', id: 'gp1', title: 'Game Pass', points: 15000 }, { state: 'none' });
  assert.equal(kept.changed, false);
  assert.equal(kept.goal.id, 'gp1');
});

test('2.57.0: fetchSiteGoal checks the account, throttles and reads the redeem page', async () => {
  const code = [
    'const SITE_GOAL_URL = "https://rewards.bing.com/redeem";',
    'const SITE_GOAL_TTL_MS = 30 * 60 * 1000;',
    'let siteGoalBusy = false; let siteGoalTriedAt = 0;',
    'let goalState = deps.goalState;',
    'const stats = deps.stats;',
    'const writeGoal = (g) => { deps.writes.push(g); };',
    'const autoPickGoal = () => { deps.autoPicks += 1; return true; };',
    'const render = () => { deps.renders += 1; };',
    'const onRewardsHost = () => deps.rewardsHost === true;',
    'const isBingHost = () => deps.bingHost === true;',
    'const location = deps.location;',
    'const document = deps.document;',
    extractFn('parseSiteGoal'),
    extractFn('applySiteGoal'),
    extractFn('siteGoalPageHtml'),
    extractFn('fetchSiteGoal'),
    'return { fetchSiteGoal: fetchSiteGoal, getGoal: () => goalState };'
  ].join('\n');
  const make = (deps, gm, fetchStub) => new Function('deps', 'GM_xmlhttpRequest', 'fetch', code)(deps, gm, fetchStub);
  const baseDeps = (over) => Object.assign({ goalState: null, stats: { points: 6159, signedIn: true }, writes: [], autoPicks: 0, renders: 0, rewardsHost: false, bingHost: true, location: { hostname: 'www.bing.com', pathname: '/search' }, document: { documentElement: { innerHTML: '' } } }, over || {});
  const tick = () => new Promise((r) => setTimeout(r, 5));

  const calls = [];
  const gm = (o) => { calls.push(o); setTimeout(() => o.onload && o.onload({ status: 200, responseText: siteGoalHtml() }), 0); };
  const deps = baseDeps();
  const scope = make(deps, gm, () => Promise.reject(new Error('no fetch')));
  scope.fetchSiteGoal(false);
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://rewards.bing.com/redeem');
  assert.equal(scope.getGoal().id, '000418000051');
  assert.equal(scope.getGoal().site, true);
  assert.equal(deps.renders, 1);
  scope.fetchSiteGoal(false);
  await tick();
  assert.equal(calls.length, 1, 'throttled for 30 minutes');
  scope.fetchSiteGoal(true);
  await tick();
  assert.equal(calls.length, 2, 'force bypasses the throttle');

  const mismatchDeps = baseDeps({ stats: { points: 9000, signedIn: true } });
  const mismatch = make(mismatchDeps, gm, () => Promise.reject(new Error('no fetch')));
  mismatch.fetchSiteGoal(true);
  await tick();
  assert.equal(mismatch.getGoal(), null, 'a page from another account is ignored');

  const pageDeps = baseDeps({ rewardsHost: true, bingHost: false, location: { hostname: 'rewards.bing.com', pathname: '/redeem' }, document: { documentElement: { innerHTML: siteGoalHtml() } } });
  let gmCalls = 0;
  const pageScope = make(pageDeps, () => { gmCalls += 1; }, () => Promise.reject(new Error('no fetch')));
  pageScope.fetchSiteGoal(true);
  assert.equal(gmCalls, 0, 'the redeem page itself is read without a request');
  assert.equal(pageScope.getGoal().id, '000418000051');

  const outDeps = baseDeps({ stats: { points: null, signedIn: false } });
  let outCalls = 0;
  const outScope = make(outDeps, () => { outCalls += 1; }, () => Promise.reject(new Error('no fetch')));
  outScope.fetchSiteGoal(true);
  assert.equal(outCalls, 0, 'no points yet: wait for the live numbers');

  const otherDeps = baseDeps({ bingHost: false, rewardsHost: false, location: { hostname: 'example.com', pathname: '/' } });
  let otherCalls = 0;
  const otherScope = make(otherDeps, () => { otherCalls += 1; }, () => Promise.reject(new Error('no fetch')));
  otherScope.fetchSiteGoal(true);
  assert.equal(otherCalls, 0, 'other sites do nothing');
});

test('2.57.0: wiring: points left, flyout cards, protection chip, rollover and site goal calls', () => {
  const left = new Function(extractFn('bonusOfferBase') + '\n' + extractFn('pointsLeftToday') + '\nreturn pointsLeftToday;')();
  assert.equal(left({ desktop: 10, desktopMax: 200, dailySetPointsLeft: 40, claimable: 10 }), 240);
  assert.equal(left({ dailySetPointsLeft: 0 }), 0);
  assert.match(source, /if \(s\.dailySetPointsLeft != null\) \{/);
  assert.match(source, /const doneToday = dailyDoneToday\(\) \|\| searchesLeft\(stats\) === 0 \|\| dsDone \|\| !!\(stats\.streakProtection && stats\.streakProtection\.todayDone\);/);
  assert.match(source, /if \(!cards\.length && Array\.isArray\(stats\.dailySetCards\) && stats\.dailySetCards\.length\) \{/);
  assert.match(source, /doneIds = cards\.filter\(function \(c\) \{ return c && c\.done; \}\)\.map\(function \(c\) \{ return c\.id; \}\);/);
  assert.match(source, /const chip = el\('span', \{ class: 'st' \+ \(x\.done \? ' done' : ''\) \+ \(x\.warn \? ' warn' : ''\), role: 'listitem', title: x\.title \},/);
  assert.match(source, /\.st\.warn\{border-color:color-mix\(in srgb,var\(--warn\) 55%,var\(--line\)\);color:var\(--warn\)\}/);
  assert.match(source, /\.st\.warn b\{color:var\(--warn\)\}/);
  assert.match(source, /stats\.dailySetPointsLeft = null; stats\.dailySetCards = null;/);
  assert.match(source, /'dailySetDone', 'dailySetPointsLeft', 'dailySetCards', 'bonusOffers'/);
  assert.match(source, /dailySetDone: null, dailySetMax: null, dailySetPointsLeft: null, dailySetCards: null, bonusOffers: null/);
  assert.match(source, /goalState = \{ kind: 'reward', id: pick\.id, title: pick\.title, points: pick\.points, auto: true \};/);
  assert.match(source, /site: g\.site === true, auto: g\.auto === true \};/);
  assert.match(source, /render\(\);\s*fetchSiteGoal\(false\);\s*\}\s*\}\s*catch \(e\) \{ \/\* unexpected shape \*\/ \}/);
  assert.match(source, /maybeClaim\(\);\s*render\(\);\s*fetchSiteGoal\(false\);\s*if \(out\.points == null\) fetchFlightStats\(\);/);
  assert.match(source, /maybeClaim\(\);\s*render\(\);\s*fetchSiteGoal\(false\);\s*\}\s*\};/);
  assert.match(source, /@version\s+2\.95\.0/);
  assert.match(source, /const VERSION = '2\.95\.0';/);
});
