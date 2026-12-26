'use strict';

// 2.46.0 checks (no browser, no network): More activities, punch card steps and
// the Bing sign-in check.
// 1) the dashboard payload parser reads every offer (offerId + hash), not only
//    the Daily set cards;
// 2) More activities come from the live API list and only safe urlreward cards
//    are reported through the page's own reportActivity server action;
// 3) punch card steps open the quest page and report safe children only;
// 4) the panel shows More activities and Punch cards from live numbers;
// 5) a signed-out Bing header pauses the run, shows a Sign in bar and resumes
//    after login;
// 6) wiring, menu commands and version pins.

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

const flightHtml = (obj) => '<script>self.__next_f.push([1,' + JSON.stringify('x' + JSON.stringify(obj) + 'y') + '])</script>';
const hashOf = (ch) => ch.repeat(32);

test('2.46.0: parseOffersRsc reads offers from flight chunks, plain JSON and escaped fragments', () => {
  const fn = new Function(extractFn('flightText') + '\n' + extractFn('normalizeOfferDate') + '\n' + extractFn('parseOffersRsc')
    + '\nreturn { parseOffersRsc: parseOffersRsc, normalizeOfferDate: normalizeOfferDate };')();
  const offer = {
    offerId: 'ENUS_readarticle3_30points', hash: hashOf('a'), title: 'Read an article', points: 30,
    promotionType: 'urlreward', isCompleted: false, isLocked: false, isPromotional: false,
    activityType: 11, attributes: { promotional: 'false' }, date: '12/20/2026'
  };
  const offers = fn.parseOffersRsc(flightHtml(offer));
  assert.equal(offers.length, 1);
  assert.equal(offers[0].offerId, 'ENUS_readarticle3_30points');
  assert.equal(offers[0].hash, hashOf('a'));
  assert.equal(offers[0].points, 30);
  assert.equal(offers[0].isCompleted, false);
  assert.equal(offers[0].activityType, 11);
  assert.equal(offers[0].date, '2026-12-20');
  assert.equal(fn.normalizeOfferDate('12/20/2026'), '2026-12-20');
  assert.equal(fn.normalizeOfferDate('bad'), '');

  const plain = fn.parseOffersRsc(JSON.stringify({ offerId: 'X', hash: hashOf('b'), isCompleted: true }));
  assert.equal(plain.length, 1);
  assert.equal(plain[0].isCompleted, true);

  const frag = fn.parseOffersRsc('{\\"offerId\\":\\"Y\\",\\"hash\\":\\"' + hashOf('c') + '\\",\\"isCompleted\\":false}');
  assert.equal(frag.length, 1);
  assert.equal(frag[0].offerId, 'Y');

  const withAttr = fn.parseOffersRsc(JSON.stringify({ offerId: 'Z', hash: hashOf('d'), isPromotional: '$undefined', attributes: { promotional: 'true', activity_type: '11' } }));
  assert.equal(withAttr[0].isPromotional, true);
  assert.equal(withAttr[0].activityType, 11);

  const nested = fn.parseOffersRsc(flightHtml({ a: { offerId: 'N1', hash: hashOf('e'), attributes: { title: 'Nested' } }, b: { offerId: 'N2', hash: hashOf('f'), isLocked: true } }));
  assert.deepEqual(nested.map((o) => o.offerId), ['N1', 'N2']);
  assert.equal(nested[1].isLocked, true);
  assert.deepEqual(fn.parseOffersRsc(''), []);
  assert.deepEqual(fn.parseOffersRsc(null), []);
});

test('2.46.0: bonusOffersFromApi reads morePromotions and bonusOfferBase/Eligible filter unsafe cards', () => {
  const fn = new Function(extractFn('bonusOffersFromApi') + '\n' + extractFn('bonusOfferBase') + '\n' + extractFn('bonusOfferEligible')
    + '\nreturn { bonusOffersFromApi: bonusOffersFromApi, bonusOfferBase: bonusOfferBase, bonusOfferEligible: bonusOfferEligible };')();
  const dash = {
    morePromotions: [
      { offerId: 'ENUS_readarticle3_30points', title: 'Read article', pointProgressMax: 30, pointProgress: 0, promotionType: 'urlreward', priority: 1, attributes: { promotional: 'false' } },
      { offerId: 'Gamification_DailySet_20261222_Child1', pointProgressMax: 10, promotionType: 'urlreward' },
      { offerId: 'WW_pcparent_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard', pointProgressMax: 500, promotionType: 'urlreward' },
      { offerId: 'ENUS_ExploreOnBing_123', name: 'ExploreOnBing', pointProgressMax: 10, promotionType: 'urlreward' },
      { offerId: 'ENUS_search_3day', pointProgressMax: 15, promotionType: 'urlreward' },
      { offerId: 'X_claim_reward', pointProgressMax: 10, promotionType: 'urlreward', destinationUrl: 'https://rewards.bing.com/redeem' },
      { offerId: 'X_locked', pointProgressMax: 10, promotionType: 'urlreward', exclusiveLockedFeatureStatus: 'locked' },
      { offerId: 'X_neg', pointProgressMax: 10, promotionType: 'urlreward', priority: -1 },
      { offerId: 'X_promo', pointProgressMax: 10, promotionType: 'urlreward', attributes: { promotional: 'true' } },
      { offerId: 'X_searchtype', pointProgressMax: 10, promotionType: 'search' },
      { offerId: 'X_done', pointProgressMax: 10, pointProgress: 10, promotionType: 'urlreward' },
      { offerId: 'Install_RewardsApp', pointProgressMax: 10, promotionType: 'urlreward' }
    ],
    morePromotionsWithoutPromotionalItems: [
      { offerId: 'ENUS_readarticle3_30points', title: 'dup', pointProgressMax: 30, promotionType: 'urlreward' },
      { offerId: 'Gamification_Sapphire_DailyCheckIn', title: 'Daily check in', pointProgressMax: 15, promotionType: 'urlreward', priority: 0 }
    ]
  };
  const list = fn.bonusOffersFromApi(dash);
  assert.equal(list.length, 13, 'duplicate offerId is kept once');
  const eligible = list.filter(fn.bonusOfferEligible).map((o) => o.offerId).sort();
  assert.deepEqual(eligible, ['ENUS_readarticle3_30points', 'Gamification_Sapphire_DailyCheckIn']);
  assert.equal(fn.bonusOfferBase({ offerId: 'X_unlocked', promotionType: 'urlreward', priority: -1, unlocked: true }), true);
  assert.equal(fn.bonusOfferEligible({ offerId: 'X_zero', promotionType: 'urlreward', priority: 0, points: 0 }), false);
  assert.equal(fn.bonusOfferEligible({ offerId: 'X_done', promotionType: 'urlreward', priority: 0, points: 10, complete: true }), false);
  assert.deepEqual(fn.bonusOffersFromApi(null), []);
});

test('2.46.0: pickBonusOffers picks only live offers, skips tried and bad cards, caps the pass', () => {
  const fn = new Function('BONUS_MAX_PER_PASS', extractFn('bonusOfferBase') + '\n' + extractFn('bonusOfferEligible') + '\n' + extractFn('pickBonusOffers')
    + '\nreturn pickBonusOffers;')(6);
  const api = [
    { offerId: 'A', title: 'A', points: 10, promotionType: 'urlreward', priority: 0, complete: false, locked: false, promotional: false, destination: '' },
    { offerId: 'B', title: 'B', points: 10, promotionType: 'urlreward', priority: 0, complete: false, locked: false, promotional: false, destination: '' },
    { offerId: 'C', title: 'C', points: 10, promotionType: 'urlreward', priority: 0, complete: false, locked: false, promotional: false, destination: '' }
  ];
  const live = [
    { offerId: 'A', hash: hashOf('a'), isCompleted: false, isLocked: false, isDisabled: false, isPromotional: false, activityType: 11, date: '' },
    { offerId: 'B', hash: 'short', isCompleted: false },
    { offerId: 'C', hash: hashOf('c'), isCompleted: false, isLocked: false, isDisabled: false, isPromotional: false, activityType: 7, date: '2026-12-31' }
  ];
  const picked = fn(live, api, ['C'], '2026-12-22');
  assert.deepEqual(picked.map((p) => p.offerId), ['A']);
  assert.equal(picked[0].hash, hashOf('a'));
  assert.equal(picked[0].activityType, 11);
  const later = fn(live, api, [], '2027-01-01');
  assert.deepEqual(later.map((p) => p.offerId), ['A', 'C']);
  assert.equal(later[1].activityType, 7);
  const many = Array.from({ length: 10 }, (_, i) => ({ offerId: 'O' + i, title: 'O' + i, points: 5, promotionType: 'urlreward', priority: 0, complete: false, locked: false, promotional: false, destination: '' }));
  const manyLive = many.map((o) => ({ offerId: o.offerId, hash: hashOf('e'), isCompleted: false, isLocked: false, isDisabled: false, isPromotional: false }));
  assert.equal(fn(manyLive, many, [], '2026-12-22').length, 6);
});

test('2.46.0: bonusOfferPayload and reportBonusOfferAction post the reportActivity body and fall back to /earn', async () => {
  const fns = new Function('nextRouterStateTree', extractFn('bonusOfferPayload') + '\n' + extractFn('actionStaleResponse') + '\n' + extractFn('reportBonusOfferAction')
    + '\nreturn { bonusOfferPayload: bonusOfferPayload, reportBonusOfferAction: reportBonusOfferAction };')((seg) => 'TREE:' + seg);
  assert.deepEqual(fns.bonusOfferPayload({ offerId: 'A', hash: 'h', activityType: 0, isPromotional: false }, 300), ['h', 11, { offerid: 'A', timezoneOffset: '300' }]);
  assert.deepEqual(fns.bonusOfferPayload({ offerId: 'A', hash: 'h', activityType: 12, isPromotional: true }, 0), ['h', 12, { offerid: 'A', timezoneOffset: '0', isPromotional: true }]);
  const calls = [];
  const win = {
    location: { origin: 'https://rewards.bing.com' },
    fetch: async (url, opts) => {
      calls.push({ url: url, opts: opts });
      if (url.endsWith('/dashboard')) return { ok: false, text: async () => '<html>error</html>' };
      return { ok: true, text: async () => '1:true\n' };
    }
  };
  const ok = await fns.reportBonusOfferAction(win, { offerId: 'A', hash: 'h', activityType: 11, isPromotional: false }, 'act123');
  assert.equal(ok, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://rewards.bing.com/dashboard');
  assert.equal(calls[0].opts.headers['Next-Action'], 'act123');
  assert.equal(calls[1].url, 'https://rewards.bing.com/earn');
  assert.equal(calls[1].opts.headers['Next-Router-State-Tree'], 'TREE:earn');
  assert.equal(JSON.parse(calls[1].opts.body)[2].offerid, 'A');
  const bad = { location: { origin: 'https://rewards.bing.com' }, fetch: async () => ({ ok: true, text: async () => '0:false' }) };
  assert.equal(await fns.reportBonusOfferAction(bad, { offerId: 'A', hash: 'h' }, 'act'), false);
  assert.equal(await fns.reportBonusOfferAction(null, { offerId: 'A', hash: 'h' }, 'act'), false);
});

test('2.46.0: completeBonusOffersRsc credits More activities, marks them tried and updates the count', async () => {
  const store = {};
  const calls = { posts: [], save: 0, render: 0, flash: [] };
  let getCount = 0;
  const api = [
    { offerId: 'A', title: 'Activity A', points: 10, promotionType: 'urlreward', priority: 0, complete: false, locked: false, promotional: false, destination: '' },
    { offerId: 'B', title: 'Activity B', points: 20, promotionType: 'urlreward', priority: 0, complete: false, locked: false, promotional: false, destination: '' },
    { offerId: 'C', title: 'Activity C', points: 5, promotionType: 'urlreward', priority: 0, complete: false, locked: false, promotional: false, destination: '' }
  ];
  const livePayload = (done) => flightHtml({
    a: { offerId: 'A', hash: hashOf('a'), title: 'Activity A', points: 10, isCompleted: !!done, isLocked: false, isPromotional: false, activityType: 11 },
    b: { offerId: 'B', hash: hashOf('b'), title: 'Activity B', points: 20, isCompleted: !!done, isLocked: false, isPromotional: false, activityType: 11 },
    d: { offerId: 'Gamification_DailySet_20261222_Child1', hash: hashOf('d'), isCompleted: false }
  });
  const win = {
    document: {},
    location: { origin: 'https://rewards.bing.com' },
    fetch: async (url, opts) => {
      if (opts && opts.method === 'POST') {
        calls.posts.push({ url: url, body: JSON.parse(opts.body), headers: opts.headers });
        return { ok: true, text: async () => '1:true\n' };
      }
      getCount += 1;
      return { ok: true, text: async () => livePayload(getCount > 1) };
    }
  };
  const code = [
    'let bonusBusy = false;',
    'const stats = { bonusOffers: deps.api, bonusMax: 3, bonusDone: 0, bonusOpen: 3 };',
    'const state = {};',
    'const BONUS_TRIED_KEY = "ra_bonus_tried_v1";',
    'const BONUS_MAX_PER_PASS = 6;',
    'const GM_getValue = deps.get;',
    'const GM_setValue = deps.set;',
    'const onDashboardPage = () => true;',
    'const dailyDayKey = () => "2026-12-22";',
    'const todayKey = () => "2026-12-22";',
    'const discoverReportAction = async () => "act1";',
    'const nextRouterStateTree = (seg) => "TREE:" + seg;',
    'const flashStatus = (t) => deps.flash(t);',
    'const save = () => { deps.save(); };',
    'const render = () => { deps.render(); };',
    'const setTimeout = (fn) => fn();',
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
    'return { completeBonusOffersRsc: completeBonusOffersRsc, stats: stats, state: state };'
  ].join('\n');
  const deps = {
    api: api,
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; },
    flash: (t) => calls.flash.push(t),
    save: () => { calls.save += 1; },
    render: () => { calls.render += 1; }
  };
  const scope = new Function('deps', code)(deps);
  const ok = await scope.completeBonusOffersRsc(win);
  assert.equal(ok, true);
  assert.deepEqual(calls.posts.map((p) => p.body[2].offerid), ['A', 'B'], 'C has no hash in the payload: not reported');
  assert.equal(calls.posts[0].url, 'https://rewards.bing.com/dashboard');
  assert.equal(calls.posts[0].headers['Next-Action'], 'act1');
  assert.equal(calls.posts[0].body[1], 11);
  const tried = JSON.parse(store.ra_bonus_tried_v1);
  assert.equal(tried.day, '2026-12-22');
  assert.deepEqual(tried.ids, ['A', 'B']);
  assert.equal(scope.stats.bonusDone, 2);
  assert.equal(scope.stats.bonusOpen, 1);
  assert.equal(scope.stats.bonusOffers.find((o) => o.offerId === 'A').complete, true);
  assert.equal(calls.flash.length, 2);
  assert.ok(calls.save >= 1 && calls.render >= 1);

  const quiet = new Function('deps', code.replace('bonusOffers: deps.api', 'bonusOffers: []'))(deps);
  assert.equal(await quiet.completeBonusOffersRsc(win), false, 'no open offers: nothing to report');
});

test('2.46.0: punchCardsFromApi, pickPunchChildren and questRouterStateTree handle punch card steps', () => {
  const fns = new Function('PUNCH_MAX_CHILDREN', extractFn('punchCardsFromApi') + '\n' + extractFn('punchChildBlocked') + '\n' + extractFn('stepTitle') + '\n' + extractFn('pickPunchChildren') + '\n' + extractFn('questRouterStateTree')
    + '\nreturn { punchCardsFromApi: punchCardsFromApi, pickPunchChildren: pickPunchChildren, questRouterStateTree: questRouterStateTree };')(4);
  const dash = {
    punchCards: [{
      parentPromotion: { offerId: 'WW_pcparent_Decw4_punchcard', title: 'Weekly card', pointProgressMax: 100, pointProgress: 0, complete: false },
      childPromotions: [
        { offerId: 'WW_pcchild_1', title: 'Step 1', promotionType: 'urlreward', pointProgressMax: 1 },
        { offerId: 'WW_pcchild_search_day', title: 'Search day', promotionType: 'urlreward' },
        { offerId: 'WW_pcchild_claim', title: 'Claim', destinationUrl: 'https://rewards.bing.com/redeem' }
      ]
    }]
  };
  const cards = fns.punchCardsFromApi(dash);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].offerId, 'WW_pcparent_Decw4_punchcard');
  assert.equal(cards[0].children.length, 3);
  const offers = [
    { offerId: 'WW_pcchild_1', hash: hashOf('1'), isCompleted: false },
    { offerId: 'WW_pcchild_2', hash: hashOf('2'), isCompleted: false },
    { offerId: 'WW_pcchild_search_day', hash: hashOf('3'), isCompleted: false },
    { offerId: 'WW_pcchild_claim', hash: hashOf('4'), isCompleted: false },
    { offerId: 'WW_pcparent_Decw4_punchcard', hash: hashOf('5'), isCompleted: false },
    { offerId: 'WW_pcchild_done', hash: hashOf('6'), isCompleted: true }
  ];
  const picked = fns.pickPunchChildren(offers, cards[0], []);
  assert.deepEqual(picked.map((p) => p.offerId), ['WW_pcchild_1', 'WW_pcchild_2']);
  assert.equal(picked[0].activityType, 11);
  assert.deepEqual(fns.pickPunchChildren(offers, cards[0], ['WW_pcchild_1']).map((p) => p.offerId), ['WW_pcchild_2']);
  const tree = JSON.parse(decodeURIComponent(fns.questRouterStateTree('WW_pcparent_Decw4_punchcard')));
  assert.equal(tree[1].children[1].children[0], 'earn');
  assert.equal(tree[1].children[1].children[1].children[0], 'quest');
  const questNode = tree[1].children[1].children[1].children[1];
  assert.equal(questNode.children[0][0], 'questId');
  assert.equal(questNode.children[0][1], 'WW_pcparent_Decw4_punchcard');
  assert.equal(questNode.children[1].children[0], '__PAGE__');
  assert.deepEqual(fns.punchCardsFromApi(null), []);
});

test('2.46.0: completePunchCardsRsc opens the quest page and reports safe steps only', async () => {
  const store = {};
  const calls = { gets: [], posts: [] };
  const parentId = 'WW_pcparent_Decw4_punchcard';
  const questHtml = flightHtml({
    a: { offerId: 'WW_pcchild_1', hash: hashOf('1'), isCompleted: false, isLocked: false },
    b: { offerId: 'WW_pcchild_search_day', hash: hashOf('3'), isCompleted: false },
    c: { offerId: 'WW_pcchild_claim', hash: hashOf('4'), isCompleted: false },
    d: { offerId: 'WW_pcparent_Decw4_punchcard', hash: hashOf('5'), isCompleted: false }
  });
  const win = {
    document: {},
    location: { origin: 'https://rewards.bing.com' },
    fetch: async (url, opts) => {
      if (opts && opts.method === 'POST') {
        calls.posts.push({ url: url, body: JSON.parse(opts.body), headers: opts.headers });
        return { ok: true, text: async () => '1:true\n' };
      }
      calls.gets.push(url);
      return { ok: true, text: async () => questHtml };
    }
  };
  const cards = [{
    offerId: parentId, title: 'Weekly card', points: 100, progress: 0, complete: false, locked: false,
    children: [
      { offerId: 'WW_pcchild_1', title: 'Step 1', promotionType: 'urlreward', destination: '', attributes: {}, points: 1, complete: false, locked: false },
      { offerId: 'WW_pcchild_search_day', title: 'Search day', promotionType: 'urlreward', destination: '', attributes: {}, points: 0, complete: false, locked: false },
      { offerId: 'WW_pcchild_claim', title: 'Claim', promotionType: 'urlreward', destination: 'https://rewards.bing.com/redeem', attributes: {}, points: 0, complete: false, locked: false }
    ]
  }];
  const code = [
    'let punchBusy = false;',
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
    'const discoverReportAction = async () => "act1";',
    'const flashStatus = () => {};',
    'const save = () => {};',
    'const render = () => {};',
    'const setTimeout = (fn) => fn();',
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
    'return { completePunchCardsRsc: completePunchCardsRsc };'
  ].join('\n');
  const scope = new Function('deps', code)({
    cards: cards,
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; }
  });
  const ok = await scope.completePunchCardsRsc(win);
  assert.equal(ok, true);
  assert.deepEqual(calls.gets, ['https://rewards.bing.com/earn/quest/' + parentId]);
  assert.equal(calls.posts.length, 1);
  assert.equal(calls.posts[0].url, 'https://rewards.bing.com/earn/quest/' + parentId);
  assert.equal(calls.posts[0].headers['Next-Action'], 'act1');
  const expectedTree = new Function('PUNCH_MAX_CHILDREN', extractFn('questRouterStateTree') + '\nreturn questRouterStateTree;')(4)(parentId);
  assert.equal(calls.posts[0].headers['Next-Router-State-Tree'], expectedTree);
  assert.equal(calls.posts[0].body[0], hashOf('1'));
  assert.equal(calls.posts[0].body[1], 11);
  assert.equal(calls.posts[0].body[2].offerid, 'WW_pcchild_1');
  const tried = JSON.parse(store.ra_punch_tried_v1);
  assert.equal(tried.day, '2026-12-22');
  assert.deepEqual(tried.ids, ['WW_pcchild_1', 'parent:' + parentId]);
});

test('2.46.0: goalsForDisplay and planActions show More activities and Punch cards from live numbers', () => {
  const searchesLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Number(st.desktopMax) - Number(st.desktop)) : null);
  const searchPointsLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Number(st.desktopMax) - Number(st.desktop)) : null);
  const fns = new Function('searchesLeft', 'searchPointsLeft', extractFn('fmtPts') + '\n' + extractFn('goalsForDisplay') + '\n' + extractFn('planActions')
    + '\nreturn { goalsForDisplay: goalsForDisplay, planActions: planActions };')(searchesLeft, searchPointsLeft);
  const st = {
    signedIn: true, points: 1000, desktop: 20, desktopMax: 20, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [],
    bonusMax: 2, bonusDone: 1, bonusOpen: 1, punchMax: 1, punchDone: 0, punchOpen: 1
  };
  const goals = fns.goalsForDisplay(st);
  const more = goals.find((g) => g.id === 'more-activities');
  assert.deepEqual(more.progress, { done: 1, max: 2 });
  assert.equal(more.status, 'pending');
  const punch = goals.find((g) => g.id === 'punch-cards');
  assert.deepEqual(punch.progress, { done: 0, max: 1 });
  assert.equal(punch.status, 'pending');
  const plan = fns.planActions(st);
  assert.match(plan.text, /1 more activity/);
  assert.match(plan.text, /1 punch card/);
  const doneSt = Object.assign({}, st, { bonusDone: 2, bonusOpen: 0, punchDone: 1, punchOpen: 0 });
  assert.equal(fns.goalsForDisplay(doneSt).find((g) => g.id === 'more-activities').status, 'done');
  assert.equal(fns.planActions(doneSt).text, 'all done for today');
  const plain = fns.goalsForDisplay({ goals: [], dailySetDone: 3, dailySetMax: 3 });
  assert.equal(plain.length, 1, 'no bonus fields: only the Daily set row');
  assert.equal(fns.planActions({ signedIn: true, points: 10, desktop: 20, desktopMax: 20, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [] }).text, 'all done for today');
});

test('2.46.0: bingSignInState reads signed in and signed out Bing headers', () => {
  const fn = new Function('atob', extractFn('bingSignInState') + '\nreturn bingSignInState;')(globalThis.atob);
  const node = (attrs, text) => ({
    textContent: text || '',
    getAttribute: (k) => (attrs && Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
    hasAttribute: (k) => !!(attrs && Object.prototype.hasOwnProperty.call(attrs, k))
  });
  const doc = (map) => ({
    querySelector: (sel) => {
      for (const key of String(sel).split(',').map((x) => x.trim())) {
        if (Object.prototype.hasOwnProperty.call(map, key)) return map[key];
      }
      return null;
    }
  });
  const b64 = (obj) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64');
  assert.equal(fn(doc({ '#id_n': node({}, 'Esteban') })), 'in');
  assert.equal(fn(doc({ '#id_n': node({ 'aria-hidden': 'true' }, 'Esteban') })), 'unknown');
  assert.equal(fn(doc({ '#id_a': node({ 'aria-label': 'Sign in', 'aria-hidden': 'false' }, '') })), 'out');
  assert.equal(fn(doc({ '#id_a': node({ 'aria-label': 'Sign in', 'aria-hidden': 'true' }, '') })), 'unknown');
  assert.equal(fn(doc({ '#id_s': node({}, 'Sign in') })), 'out');
  assert.equal(fn(doc({ '#id_s': node({ class: 'b_hide' }, 'Sign in') })), 'unknown');
  assert.equal(fn(doc({ '#rh_rwm': node({ 'data-content': b64({ isRewardsUser: true, isAccountLogin: true }) }, '') })), 'in');
  assert.equal(fn(doc({ '#rh_rwm': node({ 'data-content': b64({ isRewardsUser: false }) }, ''), '#id_a': node({ 'aria-label': 'Sign in' }, '') })), 'out');
  assert.equal(fn(doc({ 'a[href*="login.live.com"]': node({ href: 'https://login.live.com/x' }, 'Sign in') })), 'out');
  assert.equal(fn(doc({ 'a[href*="/fd/auth/signin"]': node({ href: '/fd/auth/signin' }, 'Sign in') })), 'out');
  assert.equal(fn(doc({})), 'unknown');
  assert.equal(fn(null), 'unknown');
});

test('2.46.0: pauseForSignIn stops the run and noteBingSignIn resumes after login', () => {
  const calls = [];
  const state = { paused: '', pausedAt: 0, nextAt: 5, pending: { a: 1 }, pendingSince: 5, running: true, dailyOnly: true, workTab: true, autoCooldownUntil: 999 };
  const pause = new Function('state', 'iframeRun', 'closeWorkTab', 'shutdownWorker', 'save', 'render', 'flashStatus', 'Date',
    extractFn('pauseForSignIn') + '\nreturn pauseForSignIn;')(
    state, false,
    () => calls.push('close'),
    () => { calls.push('shutdown'); calls.push('save'); },
    () => calls.push('save'),
    () => calls.push('render'),
    (t) => calls.push('flash:' + t),
    { now: () => 5000 }
  );
  pause();
  assert.equal(state.paused, 'signin');
  assert.equal(state.pausedAt, 5000);
  assert.equal(state.running, false);
  assert.equal(state.dailyOnly, false);
  assert.equal(state.workTab, false);
  assert.equal(state.pending, null);
  assert.equal(state.nextAt, 0);
  assert.ok(calls.includes('close') && calls.includes('shutdown'));
  assert.ok(calls.includes('save') && calls.includes('render'));
  assert.ok(calls.some((c) => c.indexOf('flash:Bing is signed out') === 0));
  pause();
  assert.equal(calls.filter((c) => c === 'shutdown').length, 1, 'second call is a no-op');

  let signed = 'in';
  const st2 = { paused: 'signin', pausedAt: 123, autoCooldownUntil: 999 };
  const note = new Function('state', 'bingSignedOut', 'bingSignInState', 'save', 'render', 'flashStatus',
    extractFn('noteBingSignIn') + '\nreturn { note: noteBingSignIn, get: () => bingSignedOut };')(
    st2, false, () => signed,
    () => calls.push('save2'),
    () => calls.push('render2'),
    (t) => calls.push('flash2:' + t)
  );
  assert.equal(note.note({}), 'in');
  assert.equal(st2.paused, '');
  assert.equal(st2.pausedAt, 0);
  assert.equal(st2.autoCooldownUntil, 0);
  assert.equal(note.get(), false);
  assert.ok(calls.includes('flash2:Bing is signed in. Auto is back on.'));
  signed = 'out';
  assert.equal(note.note({}), 'out');
  assert.equal(note.get(), true);
  signed = 'in';
  assert.equal(note.note({}), 'in');
  assert.equal(note.get(), false);

  const noWork = new Function('stats', 'searchesLeft', 'state', 'dailyDayKey', 'todayKey',
    extractFn('noWorkLeft') + '\nreturn noWorkLeft;')(
    {}, () => 0, { bonusDay: '', dailySet: { date: '2026-12-22', finished: true } }, () => '2026-12-22', () => '2026-12-22'
  );
  assert.equal(noWork({ bonusOpen: 1, dailySetDone: 3, dailySetMax: 3 }), false, 'open More activities keeps the worker for the pass');
  assert.equal(noWork({ punchOpen: 1, dailySetDone: 3, dailySetMax: 3 }), false, 'open punch cards keep the worker for the pass');
  assert.equal(noWork({ bonusOpen: 0, punchOpen: 0, dailySetDone: 3, dailySetMax: 3 }), true);
});

test('2.46.0: wiring, menu commands and version pins', () => {
  const header = source.slice(0, source.indexOf('// ==/UserScript=='));
  assert.match(header, /@version\s+3\.10\.0/);
  assert.match(source, /const VERSION = '3\.10\.0';/);
  assert.match(source, /@updateURL\s+https:\/\/github\.com\/ezurinho\/rewards-automator\/releases\/latest\/download\/rewards-automator\.user\.js/);
  assert.match(source, /function parseOffersRsc\(html\)/);
  assert.match(source, /function completeBonusOffersRsc\(win\)/);
  assert.match(source, /function completePunchCardsRsc\(win\)/);
  assert.match(source, /function maybeCompleteExtrasRsc\(now\)/);
  assert.match(source, /function runDailyNow\(\)/);
  assert.match(source, /function bingSignInState\(doc\)/);
  assert.match(source, /function pauseForSignIn\(\)/);
  assert.match(source, /function openBingSignIn\(\)/);
  assert.match(source, /GM_registerMenuCommand\('Run daily tasks now', function \(\) \{ runDailyNow\(\); \}\);/);
  assert.match(source, /GM_registerMenuCommand\('Open Bing sign in', function \(\) \{ openBingSignIn\(\); \}\);/);
  assert.match(source, /if \(\(typeof rewardsApiMode === 'function' \? rewardsApiMode\(\) : onDashboardPage\(document\)\) && typeof maybeCompleteExtrasRsc === 'function'\) maybeCompleteExtrasRsc\(now\);/);
  assert.match(source, /if \(doc && typeof bingSignInState === 'function' && bingSignInState\(doc\) === 'out'\)/);
  assert.match(source, /if \(typeof bingSignInState === 'function' && bingSignInState\(document\) === 'out'\)/);
  assert.match(source, /noteBingSignIn\(document\)/);
  assert.match(source, /class: 'signinwarn'/);
  assert.match(source, /Bing search is signed out\. Searches will not count\./);
  assert.match(source, /Bing is signed out\. Sign in on bing\.com; auto runs again after that\./);
  assert.match(source, /location\.assign\(BING_SIGNIN_URL\)/);
  assert.match(source, /out\.bonusOffers = bonus;/);
  assert.match(source, /out\.punchCards = punch;/);
  assert.match(source, /const keys = \[[^\]]*'bonusOffers'[^\]]*'punchCards'/);
  assert.match(source, /const BONUS_TRIED_KEY = 'ra_bonus_tried_v1';/);
  assert.match(source, /const PUNCH_TRIED_KEY = 'ra_punch_tried_v1';/);
  assert.doesNotMatch(source, /window\.open\(/);
  assert.doesNotMatch(source, /GM_openInTab\([^)]*active:\s*true/);
  assert.match(source, /\.signinwarn\{display:flex/);
  assert.match(source, /\.signinbtn\{/);
});
