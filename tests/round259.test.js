'use strict';

// 2.59.0 checks (no browser, no network):
// 1) the Web Worker tick keeps the 1 s beat in a hidden tab (and falls back
//    when a Worker is blocked);
// 2) Explore on Bing: "Unlocks tomorrow" cards are skipped, the live topics
//    map to real queries, the flyout cards give the lock state and the clean
//    description, and a locked or done card is never work;
// 3) goalsForDisplay adds the flyout Explore cards when the page has none;
//    pointsLeftToday counts the open Explore cards;
// 4) parseOffersRsc trusts isLocked / isUnlocked over the id name;
// 5) the goals list shows a group label when the group changes;
// 6) version pins.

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

test('2.59.0: the Web Worker tick keeps the 1 s beat in a hidden tab', () => {
  const calls = { tick: 0, paint: 0, wd: 0, stats: 0, auto: 0 };
  const code = [
    'let tickWorker = null;',
    'const tick = () => { calls.tick += 1; };',
    'const paintReset = () => { calls.paint += 1; };',
    'const watchdog = () => { calls.wd += 1; };',
    'const refreshStats = () => { calls.stats += 1; };',
    'const autoRetryPaused = () => { calls.auto += 1; };',
    'const autoStartDue = () => false;',
    'const startRun = () => {};',
    extractFn('startTickWorker'),
    extractFn('stopTickWorker'),
    'return { startTickWorker: startTickWorker, stopTickWorker: stopTickWorker, getWorker: () => tickWorker };'
  ].join('\n');
  const made = [];
  class FakeWorker {
    constructor(url) { this.url = url; made.push(this); }
    terminate() { this.dead = true; }
  }
  const urls = [];
  const FakeURL = { createObjectURL: (b) => { urls.push(b); return 'blob:ra-tick'; } };
  const FakeBlob = function (parts, opts) { this.parts = parts; this.opts = opts; };
  const fns = new Function('Worker', 'Blob', 'URL', 'calls', code)(FakeWorker, FakeBlob, FakeURL, calls);
  assert.equal(fns.startTickWorker(), true, 'the worker starts');
  assert.equal(made.length, 1);
  assert.equal(made[0].url, 'blob:ra-tick');
  assert.match(urls[0].parts[0], /setInterval\(function \(\) \{ postMessage\(1\); \}, 1000\);/);
  assert.equal(fns.startTickWorker(), true, 'a second call reuses the same worker');
  assert.equal(made.length, 1);
  for (let i = 0; i < 6; i += 1) made[0].onmessage();
  assert.equal(calls.tick, 6, 'every beat runs tick');
  assert.equal(calls.paint, 6, 'every beat paints the reset line');
  assert.equal(calls.wd, 6, 'every beat runs the watchdog');
  assert.equal(calls.stats, 1, 'the stats refresh runs every 5 beats');
  assert.equal(calls.auto, 1, 'the auto check runs every 6 beats');
  fns.stopTickWorker();
  assert.equal(made[0].dead, true, 'stop terminates the worker');
  // No Worker (blocked or missing): the plain intervals stay as the fallback.
  const noWorker = new Function('Worker', 'Blob', 'URL', 'calls', code)(undefined, FakeBlob, FakeURL, calls);
  assert.equal(noWorker.startTickWorker(), false);
  assert.match(source, /startTickWorker\(\);\s*if \(wdTimer\) clearInterval\(wdTimer\);/);
  assert.match(source, /timer = setInterval\(function \(\) \{ tick\(\); paintReset\(\); \}, 1000\);/);
});

const exploreRules = () => source.match(/const EXPLORE_KEY = 'ra_explore_v1';/)[0] + '\n' + source.match(/const EXPLORE_RULES = \[[\s\S]*?\n    \];/)[0];
const exploreFns = () => new Function(exploreRules() + '\n' + extractFn('exploreQueryFor') + '\nreturn exploreQueryFor;')();

test('2.59.0: Explore on Bing skips the cards that unlock tomorrow and maps the live topics', () => {
  const q = exploreFns();
  assert.deepEqual(q('Freshen up your routine', 'Search on Bing for your next beauty, haircare, or fragrance product.'), { query: 'best beauty products', key: 'beauty' });
  assert.deepEqual(q('Bank smarter', 'Search on Bing to compare checking and savings account options'), { query: 'checking account options', key: 'bank' });
  assert.deepEqual(q('Catch the show', 'Search on Bing to find tickets for concerts near you'), { query: 'shows near me', key: 'show' });
  assert.deepEqual(q('Drive your way', 'Search on Bing to find rental car deals for your next trip'), { query: 'rental cars near me', key: 'rental' });
  assert.deepEqual(q('Learn song lyrics', 'Search on Bing to find the lyrics to your favorite song'), { query: 'lyrics of Shape of You', key: 'lyrics' });
  assert.deepEqual(q('Talk, text, save', 'Search on Bing to find cell phone plans that fit your lifestyle'), { query: 'cell phone plans', key: 'phone' });
  assert.deepEqual(q('Set sail', 'Search on Bing to explore cruise deals and destinations'), { query: 'cruise deals and locations', key: 'cruise' });
  assert.deepEqual(q('Check options', 'Search on Bing to compare internet plans in your area'), { query: 'internet plans near me', key: 'internet' });
  const info = new Function(extractFn('exploreCardInfo') + '\nreturn exploreCardInfo;')();
  const node = (text, kids) => ({ textContent: text, getAttribute: () => '', querySelectorAll: () => (kids || []).map((t) => ({ textContent: t })) });
  assert.equal(info(node('Bank smarter\u200b Search on Bing to compare checking and savings account options +10 Unlocks tomorrow', ['Bank smarter\u200b', 'Search on Bing to compare checking and savings account options', '+10', 'Unlocks tomorrow'])), null, 'a card that unlocks tomorrow is not work');
  assert.equal(info(node('Catch the show Search on Bing to find tickets for concerts near you +10 Unlocks tomorrow')), null);
  const open = info(node('Freshen up your routine\u200b Search on Bing for your next beauty, haircare, or fragrance product. +10', ['Freshen up your routine\u200b', 'Search on Bing for your next beauty, haircare, or fragrance product.', '+10']));
  assert.ok(open, 'an open card is work');
  assert.equal(open.title, 'Freshen up your routine', 'the zero-width char is gone from the title');
  assert.equal(open.points, 10);
});

const flyoutCode = [
  'const TIER_CAPS = { 1: 25, 2: 50, 3: 100 };',
  extractFn('tierOf'),
  extractFn('flyoutNum'),
  extractFn('flyoutTrue'),
  extractFn('flyoutPromotions'),
  extractFn('flyoutSearchProgress'),
  extractFn('exploreUnlockNote'),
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
  'return { flyoutStatsFrom: flyoutStatsFrom, flyoutExploreOffers: flyoutExploreOffers };'
].join('\n');

test('2.59.0: the flyout Explore cards carry the clean title, the hint and the lock state', () => {
  const fns = new Function(flyoutCode)();
  const data = {
    isRewardsUser: true,
    userInfo: {
      balance: '10764',
      promotions: [
        { name: 'level_info', attributes: { points_per_pc_search: '5', todays_points: '170' } },
        { name: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', attributes: { offerid: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', title: 'Freshen up your routine\u200b', description: 'Search on Bing for your next beauty, haircare, or fragrance product', searchHintCategory: 'Beauty picks', max: '10', is_unlocked: 'True', isInProgress: 'False', complete: 'False', destination: 'https://www.bing.com/?form=ML2PCR&rwAutoFlyout=exb' } },
        { name: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', attributes: { offerid: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', title: 'Bank smarter\u200b', description: 'Search on Bing to compare checking and savings account options', searchHintCategory: 'Compare accounts', max: '10', is_unlocked: 'False', isInProgress: 'False', complete: 'False' } },
        { name: 'ENUS_cruises_exploreonbing_activation_Evergreen', attributes: { offerid: 'ENUS_cruises_exploreonbing_activation_Evergreen', title: 'Set sail', description: 'Search on Bing to explore cruise deals and destinations', max: '10', is_unlocked: 'True', isInProgress: 'True', complete: 'True' } },
        { name: 'ExploreOnBing_info', attributes: { hidden: 'True' } },
        { name: 'WW_NewLevel3_search_PC', attributes: { type: 'search', progress: '170', max: '200' } }
      ]
    }
  };
  const out = fns.flyoutStatsFrom(data, '12/23/2026');
  assert.equal(out.exploreCards.length, 3, 'only the explore activation cards');
  assert.equal(out.exploreCards[0].title, 'Freshen up your routine', 'zero-width char trimmed');
  assert.equal(out.exploreCards[0].description, 'Search on Bing for your next beauty, haircare, or fragrance product');
  assert.equal(out.exploreCards[0].hint, 'Beauty picks');
  assert.equal(out.exploreCards[0].points, 10);
  assert.equal(out.exploreCards[0].unlocked, true);
  assert.equal(out.exploreCards[0].complete, false);
  assert.equal(out.exploreCards[1].unlocked, false, 'locked until tomorrow');
  assert.equal(out.exploreCards[2].complete, true);
  assert.equal(out.exploreCards[2].inProgress, true);
  assert.match(out.exploreCards[0].destination, /rwAutoFlyout=exb/);
});

test('2.59.0: a locked or done Explore card is never work, and the flyout cards fill the goals', () => {
  const code = [
    'let stats = { exploreCards: [',
    '  { offerId: "ENUS_beautyproducts_exploreonbing_activation_Evergreen", title: "Freshen up your routine", unlocked: true, complete: false, points: 10 },',
    '  { offerId: "ENUS_bankaccounts_exploreonbing_activation_Evergreen", title: "Bank smarter", unlocked: false, complete: false, points: 10 },',
    '  { offerId: "ENUS_cruises_exploreonbing_activation_Evergreen", title: "Set sail", unlocked: true, complete: true, points: 10 }',
    '] };',
    'const store = {};',
    'const GM_getValue = (k, d) => (k in store ? store[k] : d);',
    'const GM_setValue = (k, v) => { store[k] = v; };',
    'const dailyDayKey = () => "2026-12-23";',
    extractFn('readExplore'),
    extractFn('writeExplore'),
    extractFn('exploreCardInfo'),
    extractFn('exploreCardsFrom'),
    extractFn('exploreTodo'),
    extractFn('goalsForDisplay'),
    extractFn('pointsLeftToday'),
    'return { exploreTodo: exploreTodo, goalsForDisplay: goalsForDisplay, pointsLeftToday: pointsLeftToday, stats: stats };'
  ].join('\n');
  const fns = new Function('document', code)({});
  const doc = { querySelectorAll: () => [
    { textContent: 'Freshen up your routine Search on Bing for your next beauty, haircare, or fragrance product. +10', getAttribute: () => 'https://www.bing.com/?rwAutoFlyout=exb', querySelectorAll: () => [{ textContent: 'Freshen up your routine' }] },
    { textContent: 'Bank smarter Search on Bing to compare checking and savings account options +10', getAttribute: () => 'https://www.bing.com/?rwAutoFlyout=exb', querySelectorAll: () => [{ textContent: 'Bank smarter' }] },
    { textContent: 'Set sail Search on Bing to explore cruise deals and destinations +10', getAttribute: () => 'https://www.bing.com/?rwAutoFlyout=exb', querySelectorAll: () => [{ textContent: 'Set sail' }] }
  ] };
  const t = fns.exploreTodo(doc);
  assert.equal(t.cards.length, 3);
  assert.deepEqual(t.todo.map((c) => c.id), ['freshen-up-your-routine'], 'only the open card is work');
  const goals = fns.goalsForDisplay({ exploreCards: fns.stats.exploreCards });
  const ex = goals.filter((g) => g.group === 'Explore on Bing');
  assert.equal(ex.length, 3, 'the flyout Explore cards fill the goals when the page has none');
  assert.equal(ex[0].status, 'pending');
  assert.equal(ex[0].points, 10);
  assert.equal(ex[1].status, 'locked');
  assert.equal(ex[2].status, 'done');
  // A page goal with the same title wins: nothing shows twice.
  const withPage = fns.goalsForDisplay({ goals: [{ id: 'earn-freshen-up-your-routine-10', title: 'Freshen up your routine', points: 10, status: 'pending', group: 'Explore on Bing' }], exploreCards: fns.stats.exploreCards });
  assert.equal(withPage.filter((g) => g.title === 'Freshen up your routine').length, 1, 'no duplicate title');
  // Points left today counts the open Explore cards only.
  assert.equal(fns.pointsLeftToday({ desktop: 170, desktopMax: 200, exploreCards: fns.stats.exploreCards }), 30 + 10, '30 search points + the open card');
});

test('2.59.0: parseOffersRsc trusts isLocked and isUnlocked over the offer id name', () => {
  const code = [
    'const flightText = (html) => String(html || "");',
    extractFn('normalizeOfferDate'),
    extractFn('parseOffersRsc'),
    'return parseOffersRsc;'
  ].join('\n');
  const parse = new Function(code)();
  const offer = (id, extra) => JSON.stringify(Object.assign({ offerId: id, hash: 'a'.repeat(64), points: 15, title: 'T', isCompleted: false }, extra || {}));
  const html = '[' + [
    offer('WW_Rewards_locked_level2_Dec26w4_offer1', { isLocked: false, isUnlocked: true, unlockCriteria: 'newLevel2' }),
    offer('ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2', { isLocked: true, isUnlocked: false }),
    offer('WW_Rewards_locked_level2_Dec26w4_offer2', { unlockCriteria: 'newLevel2' }),
    offer('ENstar_Rewards_DailyGlobalOffer_Evergreen_Monday', {})
  ].join(',') + ']';
  const out = parse(html);
  const byId = {};
  out.forEach((o) => { byId[o.offerId] = o; });
  assert.equal(byId['WW_Rewards_locked_level2_Dec26w4_offer1'].levelLocked, false, 'isLocked false + isUnlocked true: open for this account');
  assert.equal(byId['ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2'].levelLocked, true, 'isLocked true: locked');
  assert.equal(byId['WW_Rewards_locked_level2_Dec26w4_offer2'].levelLocked, true, 'no flags: the old id rule still locks it');
  assert.equal(byId['ENstar_Rewards_DailyGlobalOffer_Evergreen_Monday'].levelLocked, false, 'a plain offer is open');
});

test('2.59.0: the goals list shows a group label when the group changes', () => {
  assert.match(source, /if \(g\.group && g\.group !== lastGroup\) \{\s*lastGroup = g\.group;\s*refs\.goalItems\.appendChild\(el\('div', \{ class: 'ggroup', role: 'presentation', text: g\.group \}\)\);\s*\}/);
  assert.match(source, /\.ggroup\{font-size:10px;font-weight:800;letter-spacing:\.08em;text-transform:uppercase;color:var\(--dim\);padding:7px 2px 2px;border:0;background:transparent\}/);
  assert.match(source, /let lastGroup = '';/);
});

test('2.59.0: version pins', () => {
  assert.match(source, /@version\s+2\.96\.0/);
  assert.match(source, /const VERSION = '2\.96\.0';/);
  assert.match(source, /const src = 'setInterval\(function \(\) \{ postMessage\(1\); \}, 1000\);';/);
  assert.match(source, /if \(typeof Worker !== 'function' \|\| typeof Blob !== 'function'/);
});
