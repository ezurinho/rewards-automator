'use strict';

// 2.92.0 checks (no browser, no network):
// 1) autoPickGoal waits for the real balance (a catalog read that lands first
//    must not pick the cheapest reward from a zero balance);
// 2) parseRewardsText skips the dashboard "Daily Set Activity: 0/3" streak
//    card and keeps a real "Daily set 3/3";
// 3) the dashboard Daily set cards carry the "Completed" flag, and the live
//    flyout cards fill the done chips when the page has no mark;
// 4) readRewardsFromPage reads the RSC daily set cards (done and max);
// 5) streakLabel maps the "bing" partner to "search";
// 6) the 2x search cap chip from the flyout SearchMultiplier;
// 7) tomorrow's Daily set preview from the flyout (count and points);
// 8) mergeStats stores the multiplier and the tomorrow preview, the rollover
//    clears them, and paintDaily shows the preview in the tooltip;
// 9) the version pins are 2.92.0.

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

const toInt = (v) => { const n = parseInt(String(v == null ? '' : v).replace(/[^\d-]/g, ''), 10); return Number.isFinite(n) ? n : null; };

test('2.92.0: autoPickGoal waits for the real balance', () => {
  const f = extractFn('autoPickGoal');
  const run = (have, catalog) => {
    let saved = null;
    const stats = { points: have };
    const fn = new Function('goalState', 'stats', 'catalog', 'writeGoal', f + '\nreturn autoPickGoal();');
    const out = fn(null, stats, catalog, (g) => { saved = g; });
    return { out, saved };
  };
  const cat = [{ id: 'ms125', title: '$1.25 Microsoft Gift Card', points: 1465 }, { id: 'amz10', title: '$10 Amazon.com Gift Card', points: 13000 }];
  const none = run(null, cat);
  assert.equal(none.out, false, 'no balance yet: no pick');
  assert.equal(none.saved, null, 'nothing saved from a zero balance');
  const live = run(11453, cat);
  assert.equal(live.out, true);
  assert.equal(live.saved.id, 'amz10', 'the cheapest reward above the real balance');
  assert.equal(live.saved.points, 13000);
  assert.match(source, /if \(stats\.points == null\) return false;/);
  assert.match(source, /const have = Number\(stats\.points\) \|\| 0;/);
});

test('2.92.0: parseRewardsText skips the Daily Set streak card', () => {
  const fn = new Function('toInt', extractFn('parseRewardsText') + '\nreturn parseRewardsText;')(toInt);
  const dash = fn('Daily Set\n\nActivity: 0/3\n\nBing\n\nSearch: 1/1');
  assert.equal(dash.dailySetDone, undefined, 'the streak card is not the Daily set');
  assert.equal(dash.dailySetMax, undefined);
  const both = fn('Daily Set\n\nActivity: 0/3\n\nDaily set\n\nDaily poll 10\n\nDaily set 2/3');
  assert.equal(both.dailySetDone, 2, 'a real Daily set counter later in the page still counts');
  assert.equal(both.dailySetMax, 3);
  const plain = fn('Daily set 3/3');
  assert.equal(plain.dailySetDone, 3);
  assert.equal(plain.dailySetMax, 3);
});

test('2.92.0: the dashboard Daily set cards carry the Completed flag', () => {
  const makeLink = (title, allTxt, href) => ({
    closest: () => null,
    querySelector: (sel) => {
      if (sel.indexOf('line-clamp') >= 0 || sel.indexOf('text-body') >= 0 || sel === 'p') return { textContent: title };
      if (sel.indexOf('caption') >= 0) return { textContent: '10' };
      return null;
    },
    getAttribute: () => href || '/earn/offerid=1',
    textContent: allTxt
  });
  const links = [
    makeLink('Upcoming live music events', 'Upcoming live music events Rock, pop, jazz, and more 10 Completed', 'https://www.bing.com/search?q=Concerts+near+me'),
    makeLink('Know your celebrity news?', 'Know your celebrity news? Test your pop culture IQ 10 Completed', 'https://www.bing.com/rewards/checkuser?ru=quiz'),
    makeLink('Daily poll', 'Daily poll Pick your preference 10', 'https://www.bing.com/search?q=poll')
  ];
  const doc = { querySelectorAll: (sel) => (sel.indexOf('section#dailyset') >= 0 ? links : []) };
  const code = [
    'const dailySetSlug = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");',
    'const dailySetTitleOf = () => null;',
    extractFn('dailySetCardsFromLinks'),
    'return dailySetCardsFromLinks;'
  ].join('\n');
  const cards = new Function(code)()(doc);
  assert.equal(cards.length, 3);
  assert.deepEqual(cards.map((c) => c.done), [true, true, false], 'Completed marks the card done');
  assert.equal(cards[2].id, 'daily-poll');
});

test('2.92.0: dailySetDoneIds uses the page flag and the live flyout cards', () => {
  const fn = new Function(extractFn('dailySetDoneIds') + '\nreturn dailySetDoneIds;')();
  const page = [
    { id: 'upcoming-live-music-events', title: 'Upcoming live music events', done: false },
    { id: 'know-your-celebrity-news', title: 'Know your celebrity news?', done: false },
    { id: 'daily-poll', title: 'Daily poll', done: false }
  ];
  const live = [
    { id: 'flyout-0', title: 'Upcoming live music events', done: true },
    { id: 'flyout-1', title: 'Know your celebrity news?', done: true },
    { id: 'flyout-2', title: 'Daily poll', done: true }
  ];
  assert.deepEqual(fn(page, live, []), ['upcoming-live-music-events', 'know-your-celebrity-news', 'daily-poll'], 'the live cards fill the done ids by title');
  assert.deepEqual(fn(page, [{ id: 'flyout-0', title: 'Other title', done: true }], []), ['upcoming-live-music-events'], 'no title match: the order decides');
  assert.deepEqual(fn([{ id: 'a', title: 'A', done: true }], null, []), ['a'], 'the page flag works without live cards');
  assert.deepEqual(fn([{ id: 'a', title: 'A', done: false }], null, ['a']), ['a'], 'the verified ids stay');
  assert.deepEqual(fn([], live, []), [], 'no page cards: nothing to add');
  assert.match(source, /if \(cards\.length\) doneIds = dailySetDoneIds\(cards, stats\.dailySetCards, doneIds\);/);
});

test('2.92.0: readRewardsFromPage reads the RSC daily set cards', () => {
  const code = [
    'const onRewardsHost = () => true;',
    'const location = { hostname: "rewards.bing.com" };',
    'const document = deps.doc;',
    'const parseRewardsText = () => ({});',
    'const toInt = (t) => { const n = parseInt(String(t == null ? "" : t).replace(/,/g, ""), 10); return Number.isFinite(n) ? n : null; };',
    'const readPointsByLabel = () => null;',
    'const LBL_AVAILABLE = "available"; const LBL_TODAY = "today";',
    'const readSearchCounter = () => null;',
    'const parsePointsCounters = () => ({});',
    'const parseStreaksRsc = () => [];',
    'const parseDailySetRsc = () => deps.ds;',
    'const readOffers = () => null;',
    'const readGoalsFromPage = () => [];',
    'const readClaimableFromPage = () => null;',
    extractFn('readRewardsFromPage'),
    'return readRewardsFromPage;'
  ].join('\n');
  const doc = { body: { innerText: 'Daily Set\n\nActivity: 0/3' }, querySelector: () => null, documentElement: { innerHTML: '<html></html>' } };
  const done = new Function('deps', code)({ doc: doc, ds: [{ offerId: 'a', isCompleted: true }, { offerId: 'b', isCompleted: true }, { offerId: 'c', isCompleted: false }] })();
  assert.equal(done.dailySetDone, 2);
  assert.equal(done.dailySetMax, 3);
  assert.equal(done.rscKeys.dailySetDone, true, 'the RSC copy is marked as page-load data');
  assert.equal(done.rscKeys.dailySetMax, true);
  const one = new Function('deps', code)({ doc: doc, ds: [{ offerId: 'a', isCompleted: true }] })();
  assert.equal(one.dailySetDone, undefined, 'a one-item summary is not the set');
  const none = new Function('deps', code)({ doc: doc, ds: [] })();
  assert.equal(none.dailySetMax, undefined);
});

test('2.92.0: streakLabel maps the bing partner to search', () => {
  const fn = new Function(extractFn('streakLabel') + '\nreturn streakLabel;')();
  assert.equal(fn('bing'), 'search', 'the RSC partner "bing" is the search streak');
  assert.equal(fn('BingSearch'), 'search');
  assert.equal(fn('dailyset'), 'daily set');
  assert.equal(fn('sapphire'), 'app');
  assert.equal(fn('edge'), 'edge');
});

test('2.92.0: the 2x search cap chip', () => {
  const code = [
    'const fmtPts = (n) => String(Math.round(n)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",");',
    extractFn('streakExtras'),
    'return streakExtras;'
  ].join('\n');
  const extras = new Function(code)();
  const chips = extras({ multiplier: 2, desktopMax: 200, pointsPerSearch: 5 });
  assert.equal(chips.length, 1);
  assert.equal(chips[0].key, 'multiplier');
  assert.equal(chips[0].text, '2x search cap');
  assert.match(chips[0].title, /2x the search points/);
  assert.match(chips[0].title, /up to 200 pts instead of 100 pts/);
  assert.match(chips[0].title, /5 points per search/);
  assert.deepEqual(extras({ multiplier: 1, desktopMax: 100 }), [], 'no multiplier: no chip');
  assert.deepEqual(extras({ multiplier: null }), []);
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
  extractFn('flyoutDailySetNext'),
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
  extractFn('flyoutMonthlyBonuses'),
  extractFn('flyoutStatsFrom'),
  'return { flyoutDailySetNext: flyoutDailySetNext, flyoutStatsFrom: flyoutStatsFrom };'
].join('\n');

test('2.92.0: flyoutDailySetNext reads tomorrow cards and points', () => {
  const fns = new Function(flyoutCode)();
  const promos = [
    { attributes: { daily_set_date: '12/23/2026', complete: 'True', max: '10', title: 'Upcoming live music events' } },
    { attributes: { daily_set_date: '12/23/2026', complete: 'True', max: '10', title: 'Know your celebrity news?' } },
    { attributes: { daily_set_date: '12/23/2026', complete: 'True', max: '10', title: 'Daily poll' } },
    { attributes: { daily_set_date: '12/24/2026', complete: 'False', max: '10', title: 'Upcoming sporting events' } },
    { attributes: { daily_set_date: '12/24/2026', complete: 'False', max: '30', title: 'Warpspeed quiz' } },
    { attributes: { daily_set_date: '12/24/2026', complete: 'False', max: '10', title: 'Daily poll' } },
    { attributes: { daily_set_date: '12/24/2026', complete: 'False', max: '50', title: 'Hidden', hidden: 'True' } }
  ];
  assert.deepEqual(fns.flyoutDailySetNext(promos, '12/23/2026'), { date: '12/24/2026', cards: 3, points: 50 }, 'tomorrow: 3 cards, 50 pts, hidden skipped');
  assert.equal(fns.flyoutDailySetNext(promos, '12/24/2026'), null, 'no day after tomorrow in the list');
  assert.equal(fns.flyoutDailySetNext([{ attributes: { type: 'search' } }], '12/23/2026'), null);
  assert.deepEqual(fns.flyoutDailySetNext(promos, '12/25/2026'), { date: '12/24/2026', cards: 3, points: 50 }, 'no exact today: the earliest day is today, the next day is tomorrow');
});

test('2.92.0: flyoutStatsFrom stores the multiplier and tomorrow preview', () => {
  const fns = new Function(flyoutCode)();
  const data = {
    isRewardsUser: true,
    userInfo: {
      balance: '11453',
      promotions: [
        { attributes: { type: 'search', progress: '200', max: '200', originalmax: '100', complete: 'True', SearchMultiplier: '2' } },
        { attributes: { daily_set_date: '12/23/2026', complete: 'True', max: '10', title: 'Daily poll' } },
        { attributes: { daily_set_date: '12/24/2026', complete: 'False', max: '10', title: 'Upcoming sporting events' } },
        { attributes: { daily_set_date: '12/24/2026', complete: 'False', max: '30', title: 'Warpspeed quiz' } }
      ]
    }
  };
  const out = fns.flyoutStatsFrom(data, '12/23/2026');
  assert.equal(out.multiplier, 2, 'SearchMultiplier 2 reaches the stats');
  assert.deepEqual(out.dailySetTomorrow, { date: '12/24/2026', cards: 2, points: 40 });
  const plain = fns.flyoutStatsFrom({ isRewardsUser: true, userInfo: { balance: '10', promotions: [{ attributes: { type: 'search', progress: '0', max: '100' } }] } }, '12/23/2026');
  assert.equal(plain.multiplier, undefined, 'no multiplier: no field');
  assert.equal(plain.dailySetTomorrow, undefined, 'no next day: no field');
});

test('2.92.0: mergeStats stores the multiplier and tomorrow preview, rollover clears them', () => {
  const code = [
    'let stats = { points: null, today: null, desktop: null, desktopMax: null, dailySetDone: null, dailySetMax: null, dailySetCards: null, dailySetTomorrow: null, multiplier: null, at: 0, liveAt: 0, source: "" };',
    'let pageStats = null; let pageStatsAt = 0; let claimClickedAt = 0;',
    'const liveAt = {};',
    'const noteGoals = () => {};',
    'const checkCreditFresh = () => {};',
    extractFn('mergeStats'),
    'return { mergeStats: mergeStats, stats: stats };'
  ].join('\n');
  const fns = new Function('Date', code)({ now: () => 1000000 });
  fns.mergeStats({ multiplier: 2, desktopMax: 200, dailySetTomorrow: { date: '12/24/2026', cards: 3, points: 50 } }, 'flyout');
  assert.equal(fns.stats.multiplier, 2);
  assert.deepEqual(fns.stats.dailySetTomorrow, { date: '12/24/2026', cards: 3, points: 50 });
  assert.match(source, /if \(src\.multiplier != null\) keys\.push\('multiplier'\);/);
  assert.match(source, /if \(src\.dailySetTomorrow != null\) keys\.push\('dailySetTomorrow'\);/);
  assert.match(source, /source: '', multiplier: null, dailySetTomorrow: null \};/);
  assert.match(source, /stats\.dailySetPointsLeft = null; stats\.dailySetCards = null;\s*stats\.dailySetTomorrow = null; stats\.multiplier = null;/);
});

test('2.92.0: paintDaily shows tomorrow in the tooltip', () => {
  const code = [
    'const refs = deps.refs;',
    'const state = deps.state;',
    'const stats = deps.stats;',
    'const dailyDayKey = () => "2026-12-23";',
    extractFn('formatTime'),
    extractFn('paintDaily'),
    'return { paintDaily: paintDaily };'
  ].join('\n');
  const run = (stats) => {
    const line = { textContent: '', title: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
    const fns = new Function('deps', code)({ refs: { dailyLine: line }, state: {}, stats: stats });
    fns.paintDaily();
    return line;
  };
  const tm = run({ dailySetDone: 3, dailySetMax: 3, dailySetTomorrow: { date: '12/24/2026', cards: 3, points: 50 } });
  assert.equal(tm.textContent, 'daily set · done · 3/3 today');
  assert.equal(tm.title, 'Tomorrow: 3 cards · 50 pts');
  const one = run({ dailySetTomorrow: { date: '12/24/2026', cards: 1, points: 10 } });
  assert.equal(one.title, 'Tomorrow: 1 card · 10 pts');
  const none = run({});
  assert.equal(none.title, '', 'no preview: no tooltip');
});

test('2.92.0: version pins', () => {
  assert.match(source, /@version\s+2\.92\.0/);
  assert.match(source, /const VERSION = '2\.92\.0';/);
});
