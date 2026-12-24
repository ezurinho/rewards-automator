'use strict';

// 2.61.0 checks (no browser, no network):
// 1) flyoutExploreReport reads the Explore on Bing cards with their report
//    hash from flyoutResult.exploreOnBingPromotions;
// 2) flyoutStatsFrom stores exploreReport next to exploreCards;
// 3) exploreReportFor matches a page card by title and skips done or locked;
// 4) reportFlyoutActivity posts the flyout report body and checks ErrorCode 0;
// 5) tickExplore reports through the flyout endpoint, opens the card, waits
//    4 s on the homepage and searches the mapped term;
// 6) exploreTodo and goalsForDisplay read the flyout report cards;
// 7) version pins.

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
  extractFn('exploreUnlockNote'),
  extractFn('flyoutExploreOffers'),
  extractFn('flyoutExploreReport'),
  extractFn('flyoutDailySet'),
  extractFn('flyoutLevel'),
  extractFn('flyoutStamps'),
  extractFn('flyoutProtection'),
  extractFn('flyoutStreakBonus'),
  extractFn('flyoutStarBonus'),
  extractFn('flyoutMoreOffers'),
  extractFn('flyoutLevelTasks'),
  extractFn('flyoutCheckIn'),
  extractFn('catalogItemsFrom'),
  extractFn('flyoutMonthlyBonuses'), extractFn('flyoutStatsFrom'),
  'return { flyoutStatsFrom: flyoutStatsFrom, flyoutExploreReport: flyoutExploreReport };'
].join('\n');

const reportData = () => ({
  isRewardsUser: true,
  channel: 'BingFlyout',
  partnerId: 'BingRewards',
  userId: 'B7520FEA20A1CA75506343B2FFFFFFFF',
  userInfo: {
    balance: '10829',
    promotions: [
      { name: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', attributes: { offerid: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', title: 'Freshen up your routine\u200b', description: 'Search on Bing for your next beauty, haircare, or fragrance product', searchHintCategory: 'Beauty picks', max: '10', is_unlocked: 'True', complete: 'False', isInProgress: 'False', destination: 'https://www.bing.com/?form=ML2PCR&OCID=ML2PCR&PUBL=RewardsDO&CREA=ML2PCR&PC=ML2PCR&rwAutoFlyout=exb' } },
      { name: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', attributes: { offerid: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', title: 'Bank smarter', max: '10', is_unlocked: 'False', complete: 'False', isInProgress: 'False' } }
    ]
  },
  flyoutResult: {
    exploreOnBingPromotions: [
      { name: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', priority: 1, isRewardable: true, activityType: 'bingredirect', hash: 'a'.repeat(64), attributes: { complete: 'False', is_unlocked: 'True', isInProgress: 'False', progress: '0', max: '10', title: 'Freshen up your routine\u200b', description: 'Search on Bing for your next beauty, haircare, or fragrance product', destination: 'https://www.bing.com/?form=ML2PCR&OCID=ML2PCR&PUBL=RewardsDO&CREA=ML2PCR&PC=ML2PCR&rwAutoFlyout=exb' } },
      { name: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', priority: 2, isRewardable: true, activityType: 'bingredirect', hash: 'b'.repeat(64), attributes: { complete: 'False', is_unlocked: 'False', isInProgress: 'False', progress: '0', max: '10', title: 'Bank smarter', description: 'Search on Bing for bank accounts', destination: 'https://www.bing.com/?rwAutoFlyout=exb' } },
      { name: 'ENUS_cellphoneplans_exploreonbing_activation_Evergreen', priority: 3, isRewardable: true, activityType: 'bingredirect', hash: 'c'.repeat(64), attributes: { complete: 'True', is_unlocked: 'True', isInProgress: 'True', progress: '10', max: '10', title: 'Talk, text, save\u200b', description: 'Search on Bing for cell phone plans', destination: 'https://www.bing.com/?rwAutoFlyout=exb' } }
    ]
  }
});

test('2.61.0: flyoutExploreReport reads the Explore cards with their report hash', () => {
  const fns = new Function(flyoutCode)();
  const rep = fns.flyoutExploreReport(reportData());
  assert.equal(rep.channel, 'BingFlyout');
  assert.equal(rep.partnerId, 'BingRewards');
  assert.equal(rep.userId, 'B7520FEA20A1CA75506343B2FFFFFFFF');
  assert.equal(rep.cards.length, 3);
  assert.equal(rep.cards[0].offerId, 'ENUS_beautyproducts_exploreonbing_activation_Evergreen');
  assert.equal(rep.cards[0].title, 'Freshen up your routine', 'zero-width char trimmed');
  assert.equal(rep.cards[0].activityType, 'bingredirect');
  assert.equal(rep.cards[0].hash, 'a'.repeat(64));
  assert.equal(rep.cards[0].isRewardable, true);
  assert.equal(rep.cards[0].unlocked, true);
  assert.equal(rep.cards[0].complete, false);
  assert.equal(rep.cards[0].inProgress, false);
  assert.equal(rep.cards[0].points, 10);
  assert.match(rep.cards[0].destination, /rwAutoFlyout=exb/);
  assert.equal(rep.cards[1].unlocked, false, 'locked until tomorrow');
  assert.equal(rep.cards[2].complete, true);
  assert.equal(rep.cards[2].inProgress, true);
  assert.equal(fns.flyoutExploreReport({ userInfo: {} }), null, 'no report list: null');
  assert.equal(fns.flyoutExploreReport(null), null);
  assert.equal(fns.flyoutExploreReport({ flyoutResult: { exploreOnBingPromotions: [] } }), null);
});

test('2.61.0: flyoutStatsFrom stores exploreReport next to exploreCards', () => {
  const fns = new Function(flyoutCode)();
  const out = fns.flyoutStatsFrom(reportData(), '12/23/2026');
  assert.equal(out.points, 10829);
  assert.equal(out.exploreCards.length, 2, 'the promotions list still fills exploreCards');
  assert.equal(out.exploreReport.cards.length, 3, 'the report list fills exploreReport');
  assert.equal(out.exploreReport.cards[0].hash, 'a'.repeat(64));
  assert.equal(out.exploreReport.channel, 'BingFlyout');
  const plain = fns.flyoutStatsFrom({ isRewardsUser: true, userInfo: { balance: '10', promotions: [] } }, '12/23/2026');
  assert.equal(plain.exploreReport, undefined, 'no report list: no exploreReport key');
});

test('2.61.0: exploreReportFor matches by title and skips done or locked cards', () => {
  const f = new Function(extractFn('exploreReportFor') + '\nreturn exploreReportFor;')();
  const cards = [
    { offerId: 'A', title: 'Freshen up your routine', hash: 'h1', unlocked: true, complete: false },
    { offerId: 'B', title: 'Bank smarter', hash: 'h2', unlocked: false, complete: false },
    { offerId: 'C', title: 'Talk, text, save', hash: 'h3', unlocked: true, complete: true },
    { offerId: 'D', title: 'Set sail', hash: 'h4', unlocked: true, complete: false }
  ];
  assert.equal(f(undefined, cards).offerId, 'A', 'no title: first open card');
  assert.equal(f('Freshen up your routine', cards).offerId, 'A');
  assert.equal(f('Set sail', cards).offerId, 'D', 'title match');
  assert.equal(f('Bank smarter', cards).offerId, 'A', 'a locked card is skipped');
  assert.equal(f('Talk, text, save', cards).offerId, 'A', 'a done card is skipped');
  assert.equal(f('Unknown card', cards).offerId, 'A', 'unknown title: first open card');
  assert.equal(f('Any', [{ offerId: 'X', title: 'X', hash: '', unlocked: true, complete: false }]), null, 'no hash: null');
  assert.equal(f('Any', []), null);
});

test('2.61.0: reportFlyoutActivity posts the flyout report body and checks ErrorCode 0', async () => {
  const calls = [];
  let reply = { status: 200, responseText: '{"OfferComplete":false,"EarnedCredits":0,"Balance":{"Available":10829.0},"ErrorDetail":{"ErrorCode":0,"Message":"I_SUCCESS","Retryable":false}}' };
  const gm = (opts) => { calls.push(opts); opts.onload(reply); };
  const fn = new Function('GM_xmlhttpRequest', extractFn('reportFlyoutActivity') + '\nreturn reportFlyoutActivity;')(gm);
  const entry = { offerId: 'ENUS_cellphoneplans_exploreonbing_activation_Evergreen', activityType: 'bingredirect', hash: 'h'.repeat(64) };
  const rep = { channel: 'BingFlyout', partnerId: 'BingRewards', userId: 'U1' };
  assert.equal(await fn(null, entry, rep), true, 'ErrorCode 0 is a good report');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].url, 'https://www.bing.com/msrewards/api/v1/reportactivity');
  assert.equal(calls[0].headers['Content-Type'], 'application/json');
  const body = JSON.parse(calls[0].data);
  assert.deepEqual(body, { ActivityType: 'bingredirect', ActivitySubType: '', OfferId: 'ENUS_cellphoneplans_exploreonbing_activation_Evergreen', Channel: 'BingFlyout', PartnerId: 'BingRewards', UserId: 'U1', AuthKey: 'h'.repeat(64), ActivityCount: 1 });
  reply = { status: 200, responseText: '{"ErrorDetail":{"ErrorCode":5,"Message":"I_ERROR"}}' };
  assert.equal(await fn(null, entry, rep), false, 'a real error code is a failed report');
  reply = { status: 500, responseText: '' };
  assert.equal(await fn(null, entry, rep), false, 'a bad status is a failed report');
  assert.equal(await fn(null, { offerId: 'X', hash: '' }, rep), false, 'no hash: no call');
  assert.equal(calls.length, 3, 'no call without a hash');
  const fetchFn = new Function('GM_xmlhttpRequest', extractFn('reportFlyoutActivity') + '\nreturn reportFlyoutActivity;')(undefined);
  const seen = [];
  const win = { fetch: (url, opts) => { seen.push({ url: url, opts: opts }); return Promise.resolve({ ok: true, text: () => Promise.resolve('{"ErrorDetail":{"ErrorCode":0}}') }); } };
  assert.equal(await fetchFn(win, entry, rep), true, 'fetch fallback when GM_xmlhttpRequest is missing');
  assert.equal(seen[0].url, 'https://www.bing.com/msrewards/api/v1/reportactivity');
  assert.equal(seen[0].opts.credentials, 'include');
  assert.equal(JSON.parse(seen[0].opts.body).AuthKey, 'h'.repeat(64));
  const badWin = { fetch: () => Promise.reject(new Error('net')) };
  assert.equal(await fetchFn(badWin, entry, rep), false, 'network error: false');
});

test('2.61.0: tickExplore reports through the flyout endpoint, opens the card, waits 4 s and searches', async () => {
  const store = {};
  const loc = { href: 'https://rewards.bing.com/', pathname: '/', assign: (u) => { loc.last = u; } };
  const state = { workTab: true, running: false };
  const stats = { points: 10829, exploreReport: { channel: 'BingFlyout', partnerId: 'BingRewards', userId: 'U1', cards: [{ offerId: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', title: 'Freshen up your routine', activityType: 'bingredirect', hash: 'h'.repeat(64), unlocked: true, complete: false, inProgress: false, points: 10, destination: 'https://www.bing.com/?rwAutoFlyout=exb' }] } };
  const nodes = [{ textContent: 'Freshen up your routine Search on Bing for your next beauty, haircare, or fragrance product Earn 10 points Pending', getAttribute: (k) => (k === 'href' ? 'https://www.bing.com/?form=ML2PCR&rwAutoFlyout=exb' : (k === 'aria-label' ? '' : null)), closest: () => null, querySelectorAll: () => ['Freshen up your routine', 'Search on Bing for your next beauty, haircare, or fragrance product', 'Earn 10 points', 'Pending'].map((t) => ({ textContent: t })) }];
  const doc = { querySelectorAll: () => nodes };
  const reports = [];
  const win = { location: { origin: 'https://rewards.bing.com' } };
  const fn = new Function('state', 'location', 'document', 'stats', 'GM_getValue', 'GM_setValue', 'dailyDayKey', 'dailySetToday', 'dailySetCollect', 'onDashboardPage', 'searchInfo', 'hasResults', 'rewardsBase', 'save', 'render', 'window', 'exploreReportFor', 'reportFlyoutActivity',
    source.match(/const EXPLORE_KEY = 'ra_explore_v1';/)[0] + '\n' + source.match(/const EXPLORE_RULES = \[[\s\S]*?\n    \];/)[0] + '\n' + extractFn('exploreQueryFor') + '\n' + extractFn('exploreCardInfo') + '\n' + extractFn('exploreCardsFrom') + '\n' + extractFn('readExplore') + '\n' + extractFn('writeExplore') + '\n' + extractFn('exploreTodo') + '\n' + extractFn('dailySetResting') + '\n' + extractFn('exploreOfferFor') + '\n' + extractFn('exploreReportFor') + '\n' + extractFn('exploreHome') + '\n' + extractFn('tickExplore')
    + '\nreturn { tickExplore: tickExplore, readExplore: readExplore };'
  )(state, loc, doc, stats, (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, () => '2026-12-23', () => ({ finished: true, giveUpAt: 0, current: null }), () => [], () => true, () => null, () => false, () => 'https://rewards.bing.com', () => {}, () => {},
    win, null, async (w, entry, rep) => { reports.push({ entry: entry, rep: rep }); return true; });

  assert.equal(fn.tickExplore(1000), true, 'starts the card in the activate stage');
  assert.equal(loc.last, undefined, 'no navigation before the report');
  let ex = fn.readExplore();
  assert.equal(ex.current.stage, 'activate');
  await new Promise((res) => setTimeout(res, 5));
  assert.equal(reports.length, 1, 'the card is reported through the flyout endpoint');
  assert.equal(reports[0].entry.offerId, 'ENUS_beautyproducts_exploreonbing_activation_Evergreen');
  assert.equal(reports[0].entry.hash, 'h'.repeat(64));
  assert.equal(reports[0].rep.channel, 'BingFlyout');
  assert.equal(fn.tickExplore(2000), true, 'report done: open the card');
  assert.equal(loc.last, 'https://www.bing.com/?form=ML2PCR&rwAutoFlyout=exb');
  ex = fn.readExplore();
  assert.equal(ex.current.stage, 'open');
  assert.equal(fn.tickExplore(5000), true, 'still waiting on the homepage after 3 s');
  assert.equal(loc.last, 'https://www.bing.com/?form=ML2PCR&rwAutoFlyout=exb', 'no search before the homepage reports');
  assert.equal(fn.tickExplore(6500), true, 'after 4 s: search the mapped term');
  assert.equal(loc.last, 'https://www.bing.com/search?q=best%20beauty%20products&form=QBLH');
  assert.equal(fn.readExplore().current.stage, 'search');
});

test('2.61.0: exploreTodo skips cards that the flyout report says are complete or locked', () => {
  const store = {};
  const stats = { exploreReport: { cards: [
    { offerId: 'A', title: 'Freshen up your routine', hash: 'h1', unlocked: true, complete: true },
    { offerId: 'B', title: 'Bank smarter', hash: 'h2', unlocked: false, complete: false },
    { offerId: 'C', title: 'Set sail', hash: 'h3', unlocked: true, complete: false }
  ] } };
  const nodes = [
    { textContent: 'Freshen up your routine Earn 10 points Pending', getAttribute: (k) => (k === 'href' ? 'https://www.bing.com/?rwAutoFlyout=exb' : null), closest: () => null, querySelectorAll: () => ['Freshen up your routine', 'Earn 10 points', 'Pending'].map((t) => ({ textContent: t })) },
    { textContent: 'Bank smarter Earn 10 points Pending', getAttribute: (k) => (k === 'href' ? 'https://www.bing.com/?rwAutoFlyout=exb' : null), closest: () => null, querySelectorAll: () => ['Bank smarter', 'Earn 10 points', 'Pending'].map((t) => ({ textContent: t })) },
    { textContent: 'Set sail Earn 10 points Pending', getAttribute: (k) => (k === 'href' ? 'https://www.bing.com/?rwAutoFlyout=exb' : null), closest: () => null, querySelectorAll: () => ['Set sail', 'Earn 10 points', 'Pending'].map((t) => ({ textContent: t })) }
  ];
  const doc = { querySelectorAll: () => nodes };
  const fn = new Function('stats', 'GM_getValue', 'GM_setValue', 'dailyDayKey', extractFn('exploreCardInfo') + '\n' + extractFn('exploreCardsFrom') + '\n' + extractFn('readExplore') + '\n' + extractFn('writeExplore') + '\n' + extractFn('exploreTodo') + '\nreturn exploreTodo;')(stats, (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, () => '2026-12-23');
  const t = fn(doc);
  assert.equal(t.cards.length, 3);
  assert.deepEqual(t.todo.map((c) => c.title), ['Set sail'], 'done and locked cards are not work');
});

test('2.61.0: goalsForDisplay uses the flyout report cards when exploreCards is missing', () => {
  const code = [
    'const fmtPts = (n) => String(n);',
    'const searchesLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Math.round((Number(st.desktopMax) - Number(st.desktop)) / 5)) : null);',
    'const searchPointsLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Number(st.desktopMax) - Number(st.desktop)) : null);',
    extractFn('goalsForDisplay'),
    'return { goalsForDisplay: goalsForDisplay };'
  ].join('\n');
  const fns = new Function(code)();
  const list = fns.goalsForDisplay({ exploreReport: { cards: [
    { offerId: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', title: 'Bank smarter', unlocked: false, complete: false, points: 10 },
    { offerId: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', title: 'Freshen up your routine', unlocked: true, complete: false, points: 10 },
    { offerId: 'ENUS_cruises_exploreonbing_activation_Evergreen', title: 'Set sail', unlocked: true, complete: true, points: 10 }
  ] } });
  assert.equal(list.find((g) => g.title === 'Bank smarter').status, 'locked');
  assert.equal(list.find((g) => g.title === 'Freshen up your routine').status, 'pending');
  assert.equal(list.find((g) => g.title === 'Set sail').status, 'done');
});

test('2.61.0: the Explore worker goes to /earn when the dashboard page has no Explore cards', () => {
  const store = {};
  const loc = { href: 'https://rewards.bing.com/dashboard?ra=work', pathname: '/dashboard', assign: (u) => { loc.last = u; } };
  const state = { workTab: true, running: false };
  const stats = { points: 9000 };
  const doc = { querySelectorAll: () => [] };
  const fn = new Function('state', 'location', 'document', 'stats', 'GM_getValue', 'GM_setValue', 'dailyDayKey', 'dailySetToday', 'dailySetCollect', 'onDashboardPage', 'searchInfo', 'hasResults', 'rewardsBase', 'save', 'render',
    source.match(/const EXPLORE_KEY = 'ra_explore_v1';/)[0] + '\n' + source.match(/const EXPLORE_RULES = \[[\s\S]*?\n    \];/)[0] + '\n' + extractFn('exploreQueryFor') + '\n' + extractFn('exploreCardInfo') + '\n' + extractFn('exploreCardsFrom') + '\n' + extractFn('readExplore') + '\n' + extractFn('writeExplore') + '\n' + extractFn('exploreTodo') + '\n' + extractFn('dailySetResting') + '\n' + extractFn('exploreOfferFor') + '\n' + extractFn('exploreReportFor') + '\n' + extractFn('exploreHome') + '\n' + extractFn('tickExplore')
    + '\nreturn { tickExplore: tickExplore, readExplore: readExplore };'
  )(state, loc, doc, stats, (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, () => '2026-12-23', () => ({ finished: true, giveUpAt: 0, current: null }), () => [], () => true, () => null, () => false, () => 'https://rewards.bing.com', () => {}, () => {});
  assert.equal(fn.tickExplore(1000), true, 'no Explore cards on /dashboard: go to /earn');
  assert.equal(loc.last, 'https://rewards.bing.com/earn?ra=work');
  loc.pathname = '/earn';
  assert.equal(fn.tickExplore(2000), false, 'on /earn with no cards: nothing to do, no reload loop');
});

test('2.61.0: Simple mode status says only searching or not', () => {
  const make = (state, done) => new Function('state', 'stats', 'NO_CREDIT_COOLDOWN_MS', 'dayDoneToday',
    extractFn('simpleStatusText') + '\nreturn simpleStatusText;'
  )(state, {}, 30 * 60000, () => !!done);
  const idle = { running: false, autoDaily: false, autoPaused: false, paused: '', dailyOnly: false, lastNoCreditAt: 0, autoCooldownUntil: 0 };
  assert.equal(make(idle, false)(), 'Not searching');
  assert.equal(make(Object.assign({}, idle, { running: true }), false)(), 'Searching…');
  assert.equal(make(Object.assign({}, idle, { dailyOnly: true }), false)(), 'Working…');
  assert.equal(make(Object.assign({}, idle, { autoPaused: true }), false)(), 'Paused');
  assert.equal(make(Object.assign({}, idle, { paused: 'captcha' }), false)(), 'Paused: check Bing');
  assert.equal(make(Object.assign({}, idle, { paused: 'signin' }), false)(), 'Paused: sign in to Bing');
  assert.equal(make(idle, true)(), 'Done for today');
  const now = Date.now();
  assert.equal(make(Object.assign({}, idle, { lastNoCreditAt: now, autoCooldownUntil: now + 60000 }), false)(), 'Searches are not counting now.');
  assert.equal(make(Object.assign({}, idle, { lastNoCreditAt: now - 31 * 60000, autoCooldownUntil: now - 60000 }), false)(), 'Not searching');
});

test('2.61.0: Simple mode shows only points today, the goal, Start/Stop and the status', () => {
  const cssStart = source.indexOf('const CSS = [');
  const cssEnd = source.indexOf("].join('\\n');", cssStart);
  const css = source.slice(cssStart, cssEnd);
  const rule = css.slice(css.indexOf('.card[data-ui="simple"] .autopill'), css.indexOf('}', css.indexOf('.card[data-ui="simple"] .autopill')));
  for (const sel of ['.autopill', '.subtitle', '.meter-pct', '.today', '.resetline', '.changelog', '.goal-sub', '.goal-claim', '.goal-label', '.goal-edit', '.goal-head>svg']) {
    assert.ok(rule.includes('.card[data-ui="simple"] ' + sel), 'Simple hides ' + sel);
  }
  assert.match(css, /\.card\[data-ui="simple"\] \.goal\{background:none;border:0;box-shadow:none;padding:2px 0 0\}/);
  assert.match(css, /\.card\[data-ui="simple"\] \.goal-name-text\{font-size:11\.5px;font-weight:700;color:var\(--dim\)\}/);
  assert.doesNotMatch(rule, /\.hero\b|\.cta\b|\.status\b|\.ring\b|\.goal-rail\b/, 'the essentials stay visible in Simple');
  assert.match(source, /function simpleStatusText\(\)/);
  assert.match(source, /const simpleUi = uiMode === 'simple';/);
  assert.match(source, /if \(!simpleUi && needNow != null && total - done > needNow \+ 1\) over = 'More searches than you need today \(' \+ needNow \+ ' left\)\. Extra searches may not count\.';/);
  assert.match(source, /statusEl\.appendChild\(document\.createTextNode\(simpleUi \? simpleStatusText\(\) : statusText\(\)\)\);/);
});

test('2.61.0: version pins', () => {
  assert.match(source, /@version\s+2\.86\.0/);
  assert.match(source, /const VERSION = '2\.86\.0';/);
  assert.match(source, /function flyoutExploreReport\(data\)/);
  assert.match(source, /function exploreReportFor\(title, cards\)/);
  assert.match(source, /function reportFlyoutActivity\(win, entry, report\)/);
  assert.match(source, /function exploreHome\(\)/);
  assert.match(source, /if \(rep\) out\.exploreReport = rep;/);
  assert.match(source, /'exploreReport', 'exploreCards', 'starBonus', 'streaks'/);
  assert.match(source, /exploreCards: null, exploreReport: null, streaks: null/);
  assert.match(source, /if \(now - \(Number\(cur\.at\) \|\| now\) < 4000\) return true;/);
  assert.match(source, /const ready = \(info && hasResults\(\) && waited >= 3500\) \|\| waited > 9000;/);
  assert.match(source, /const opened = openWorkTab\(true, exploreHome\(\)\);/);
  assert.match(source, /if \(state\.workTab && !state\.dailyOnly\) \{ state\.running = true; state\.nextAt = Date\.now\(\) \+ 400; save\(\); \}/);
  assert.match(source, /if \(\/\^\\\/dashboard\\\/\?\$\/i\.test\(String\(location\.pathname \|\| ''\)\) && !exploreCardsFrom\(document\)\.length\)/);
  assert.match(source, /function simpleStatusText\(\)/);
  assert.match(source, /\.card\[data-ui="simple"\] \.autopill,\.card\[data-ui="simple"\] \.subtitle,\.card\[data-ui="simple"\] \.meter-pct,\.card\[data-ui="simple"\] \.today,/);
});
