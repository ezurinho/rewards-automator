'use strict';

// 2.55.0 checks (no browser, no network): the 2026 Rewards level, level-locked
// cards and the kblob Visual Search fallback.
// 1) tierOf / parseLevelInfo / parseRewardsText / statsFromFlight / mergeStats
//    read the tier (Member, Silver, Gold) and the panel shows it in Advanced;
// 2) level-locked cards (locked_levelN, exclusiveLockedFeatureStatus,
//    unlockCriteria newLevel, contentaccess) are skipped by More activities,
//    punch cards, Explore and Visual Search, and locked goals are not work;
// 3) Visual Search: kblob endpoint URL, multipart body, bcid redirect parse,
//    the camera page fallback and the stale-stage reset;
// 4) the streak chip title shows the stamp hint.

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

test('2.55.0: tierOf and parseLevelInfo read the 2026 Rewards level', () => {
  const fns = new Function('const TIER_CAPS = { 1: 25, 2: 50, 3: 100 };\n' + extractFn('tierOf') + '\n' + extractFn('parseLevelInfo') + '\nreturn { tierOf: tierOf, parseLevelInfo: parseLevelInfo };')();
  assert.deepEqual(fns.tierOf('Gold'), { level: 3, name: 'Gold', cap: 100 });
  assert.deepEqual(fns.tierOf('Silver'), { level: 2, name: 'Silver', cap: 50 });
  assert.deepEqual(fns.tierOf('Member'), { level: 1, name: 'Member', cap: 25 });
  assert.equal(fns.tierOf('newLevel2').name, 'Silver');
  assert.equal(fns.tierOf('Level3').name, 'Gold');
  assert.equal(fns.tierOf('2').name, 'Silver');
  assert.equal(fns.tierOf('Bronze').name, 'Member');
  assert.equal(fns.tierOf(''), null);
  assert.equal(fns.tierOf('something'), null);
  assert.equal(fns.parseLevelInfo('{"levelInfo":{"activeLevel":"Gold","x":1}}').name, 'Gold');
  assert.equal(fns.parseLevelInfo('{"activeLevel":"Silver"}').name, 'Silver');
  assert.equal(fns.parseLevelInfo('{"userStatus":{"country":"US","level":"newLevel2"}}').name, 'Silver');
  assert.equal(fns.parseLevelInfo('{"userStatus":{"country":"US","level":3}}').name, 'Gold');
  assert.equal(fns.parseLevelInfo('{"level":"Level3"}').name, 'Gold');
  assert.equal(fns.parseLevelInfo('{\\"levelInfo\\":{\\"activeLevel\\":\\"Gold\\"}}').name, 'Gold');
  assert.equal(fns.parseLevelInfo('{"points":10}'), null);
  assert.equal(fns.parseLevelInfo(''), null);
});

test('2.55.0: parseRewardsText reads the tier from the page text', () => {
  const code = [
    'const toInt = (t) => { const n = parseInt(String(t == null ? "" : t).replace(/,/g, ""), 10); return Number.isFinite(n) ? n : null; };',
    'const TIER_CAPS = { 1: 25, 2: 50, 3: 100 };',
    extractFn('tierOf'),
    extractFn('parseRewardsText'),
    'return parseRewardsText;'
  ].join('\n');
  const fn = new Function(code)();
  assert.equal(fn('Silver benefits through August 31\nAvailable points\n9,000').tier, 'Silver');
  assert.equal(fn('Status: Gold\nAvailable points\n9,000').tier, 'Gold');
  assert.equal(fn('Gold medal reward\nAvailable points\n9,000').tier, undefined);
});

test('2.55.0: statsFromFlight and mergeStats store the tier', () => {
  const code = [
    'const TIER_CAPS = { 1: 25, 2: 50, 3: 100 };',
    extractFn('flightText'), extractFn('normalizeOfferDate'), extractFn('claimableFromText'), extractFn('jsonBlockAt'),
    extractFn('tierOf'), extractFn('parseLevelInfo'), extractFn('parsePointsCounters'), extractFn('parseOffersRsc'),
    extractFn('bonusOfferBase'), extractFn('bonusOffersFromRsc'), extractFn('punchStem'), extractFn('punchCardsFromOffers'),
    extractFn('mergePunchCards'), extractFn('questsFromHtml'), extractFn('exploreOffersFromRsc'), extractFn('visualActivationFromOffers'),
    extractFn('parseStreaksRsc'), extractFn('statsFromFlight'),
    'return statsFromFlight;'
  ].join('\n');
  const fn = new Function(code)();
  const out = fn(flightHtml({ levelInfo: { activeLevel: 'Gold' }, availablePoints: 9000 }));
  assert.equal(out.tier, 'Gold');
  assert.equal(out.tierLevel, 3);
  assert.equal(out.points, 9000);
  assert.equal(fn(flightHtml({ availablePoints: 9000 })).tier, undefined);

  const mergeCode = [
    'let stats = { points: null, at: 0, source: "", signedIn: null, tier: null, tierLevel: null };',
    'let pageStats = null; let pageStatsAt = 0; let claimClickedAt = 0;',
    'const liveAt = {};',
    'const noteGoals = () => {};',
    'const checkCreditFresh = () => {};',
    extractFn('mergeStats'),
    'return { mergeStats: mergeStats, stats: stats };'
  ].join('\n');
  const scope = new Function(mergeCode)();
  scope.mergeStats({ tier: 'Silver', tierLevel: 2 }, 'flight');
  assert.equal(scope.stats.tier, 'Silver');
  assert.equal(scope.stats.tierLevel, 2);
  scope.mergeStats({ points: 9000 }, 'api');
  assert.equal(scope.stats.tier, 'Silver', 'a read without a tier keeps the old one');
  assert.match(source, /if \(stats\.tier\) more\.push\('tier ' \+ stats\.tier\);/);
  assert.match(source, /if \(stats\.tier\) bits\.push\('tier ' \+ stats\.tier\);/);
  assert.match(source, /const lvlRaw = us\.levelInfo && us\.levelInfo\.activeLevel != null \? us\.levelInfo\.activeLevel : \(us\.level != null \? us\.level : null\);/);
  assert.match(source, /const tier = parseLevelInfo\(html\);\s*if \(tier\) \{ out\.tier = tier\.name; out\.tierLevel = tier\.level; \}/);
});

test('2.55.0: parseOffersRsc marks level-locked cards and bonus, punch, explore skip them', () => {
  const code = [
    extractFn('flightText'), extractFn('normalizeOfferDate'), extractFn('parseOffersRsc'),
    extractFn('bonusOfferBase'), extractFn('bonusOfferEligible'), extractFn('bonusOffersFromRsc'),
    extractFn('punchStem'), extractFn('punchCardsFromOffers'), extractFn('exploreOffersFromRsc'), extractFn('visualActivationFromOffers'),
    'return { parseOffersRsc: parseOffersRsc, bonusOfferBase: bonusOfferBase, bonusOffersFromRsc: bonusOffersFromRsc, punchCardsFromOffers: punchCardsFromOffers, exploreOffersFromRsc: exploreOffersFromRsc, visualActivationFromOffers: visualActivationFromOffers };'
  ].join('\n');
  const fns = new Function(code)();
  const html = flightHtml({
    a: { offerId: 'ENUS_locked_level2_activity', hash: hashOf('a'), title: 'Locked', points: 50, promotionType: 'urlreward', isCompleted: false, isLocked: false, isPromotional: false, activityType: 11 },
    b: { offerId: 'ENUS_activity_locked', hash: hashOf('b'), title: 'Locked 2', points: 50, promotionType: 'urlreward', exclusiveLockedFeatureStatus: 'locked', isCompleted: false, isLocked: false, isPromotional: false, activityType: 11 },
    c: { offerId: 'ENUS_activity_newlevel', hash: hashOf('c'), title: 'Locked 3', points: 50, promotionType: 'urlreward', unlockCriteria: 'newLevel2', isCompleted: false, isLocked: false, isPromotional: false, activityType: 11 },
    d: { offerId: 'ENUS_activity_content', hash: hashOf('d'), title: 'Locked 4', points: 50, promotionType: 'contentaccess', isCompleted: false, isLocked: false, isPromotional: false, activityType: 11 },
    e: { offerId: 'ENUS_activity_open', hash: hashOf('e'), title: 'Open', points: 50, promotionType: 'urlreward', isCompleted: false, isLocked: false, isPromotional: false, activityType: 11 },
    f: { offerId: 'ENUS_pcparent_locked_card', hash: hashOf('f'), title: 'Punch', points: 50, promotionType: 'punchcard', exclusiveLockedFeatureStatus: 'locked', isCompleted: false, isLocked: false, isPromotional: false, activityType: 11 },
    g: { offerId: 'ENUS_pcchild_locked_card_1', hash: hashOf('g'), title: 'Step', points: 10, isCompleted: false, isLocked: false, isPromotional: false },
    h: { offerId: 'ENUS_pcparent_open_card', hash: hashOf('h'), title: 'Punch 2', points: 50, promotionType: 'punchcard', isCompleted: false, isLocked: false, isPromotional: false, activityType: 11 },
    i: { offerId: 'ENUS_pcchild_open_card_1', hash: hashOf('i'), title: 'Step 2', points: 10, isCompleted: false, isLocked: false, isPromotional: false },
    j: { offerId: 'ENUS_exploreonbing_locked', hash: hashOf('j'), title: 'Explore', points: 10, promotionType: 'urlreward', exclusiveLockedFeatureStatus: 'locked', isCompleted: false, isLocked: false, isPromotional: false, activityType: 11 },
    k: { offerId: 'visualsearch_streak_activation_v2', hash: hashOf('k'), title: 'Visual', points: 5, promotionType: 'urlreward', exclusiveLockedFeatureStatus: 'locked', isCompleted: false, isLocked: false, isPromotional: false, activityType: 11 }
  });
  const offers = fns.parseOffersRsc(html);
  const byId = {};
  offers.forEach((o) => { byId[o.offerId] = o; });
  assert.equal(byId.ENUS_locked_level2_activity.levelLocked, true, 'locked_levelN id');
  assert.equal(byId.ENUS_activity_locked.levelLocked, true, 'exclusiveLockedFeatureStatus');
  assert.equal(byId.ENUS_activity_newlevel.levelLocked, true, 'unlockCriteria newLevel');
  assert.equal(byId.ENUS_activity_content.levelLocked, true, 'contentaccess type');
  assert.equal(byId.ENUS_activity_open.levelLocked, false, 'open card is not locked');
  const bonus = fns.bonusOffersFromRsc(offers);
  const openBonus = bonus.filter(fns.bonusOfferBase).map((o) => o.offerId);
  assert.deepEqual(openBonus, ['ENUS_activity_open'], 'only the open activity counts');
  const punch = fns.punchCardsFromOffers(offers);
  assert.deepEqual(punch.map((c) => c.offerId), ['ENUS_pcparent_open_card'], 'locked punch card is skipped');
  assert.deepEqual(punch[0].children.map((k) => k.offerId), ['ENUS_pcchild_open_card_1']);
  assert.deepEqual(fns.exploreOffersFromRsc(offers), [], 'locked explore card is skipped');
  assert.equal(fns.visualActivationFromOffers(offers), null, 'locked visual activation is skipped');
});

test('2.55.0: locked goals are not work for today', () => {
  const status = new Function(extractFn('goalStatusOf') + '\nreturn goalStatusOf;')();
  assert.equal(status('Locked'), 'locked');
  assert.equal(status('Unlock at Silver'), 'locked');
  assert.equal(status('Requires Gold'), 'locked');
  assert.equal(status('Completed'), 'done');
  assert.equal(status('Pending'), 'pending');
  const code = [
    extractFn('goalStatusOf'),
    'const GOAL_DEFS = [];',
    extractFn('goalFromCardText'),
    extractFn('goalsForDisplay'),
    'const searchesLeft = () => 0;',
    'const fmtPts = (n) => String(n);',
    extractFn('dayWorkLeft'),
    'return { goalFromCardText: goalFromCardText, dayWorkLeft: dayWorkLeft };'
  ].join('\n');
  const fns = new Function(code)();
  const locked = fns.goalFromCardText('Gold bonus 50 pts locked');
  assert.equal(locked.status, 'locked');
  const pending = fns.goalFromCardText('Explore on Bing 0/40 10 pts pending');
  assert.equal(pending.status, 'pending');
  assert.equal(fns.dayWorkLeft({ desktop: 200, desktopMax: 200, goals: [locked] }).any, false, 'a locked goal is not work');
  assert.equal(fns.dayWorkLeft({ desktop: 200, desktopMax: 200, goals: [pending] }).any, true, 'a pending goal is work');
});

test('2.55.0: parseVisualSearchRedirect reads the bcid URL from JSON or text', () => {
  const fn = new Function(extractFn('parseVisualSearchRedirect') + '\nreturn parseVisualSearchRedirect;')();
  const a = fn('{"redirectUrl":"https://www.bing.com/images/search?q=cat&bcid=abc"}');
  assert.equal(a.bcid, 'abc');
  assert.equal(a.query, 'cat');
  assert.equal(a.url, 'https://www.bing.com/images/search?q=cat&bcid=abc');
  const b = fn('x"redirectUrl":"https:\\u002f\\u002fwww.bing.com\\u002fimages\\u002fsearch?q=dog&bcid=xyz"y');
  assert.equal(b.bcid, 'xyz');
  assert.equal(b.query, 'dog');
  assert.equal(fn('{"redirectUrl":"https://www.bing.com/images/search?q=cat"}'), null, 'no bcid: null');
  assert.equal(fn('not json'), null);
  assert.equal(fn(''), null);
  assert.equal(fn(null), null);
});

test('2.55.0: visualSearchKblobUrl and visualSearchKblobBody build the kblob call', () => {
  const fns = new Function(extractFn('visualSearchKblobUrl') + '\n' + extractFn('visualSearchKblobBody') + '\nreturn { url: visualSearchKblobUrl, body: visualSearchKblobBody };')();
  const url = fns.url('https://r.bing.com/rp/sample.jpg');
  assert.equal(url, 'https://www.bing.com/images/kblob?iss=sbi&form=SBIHMP&sbisrc=UrlPaste&vsimg=https%3A%2F%2Fr.bing.com%2Frp%2Fsample.jpg&imgurl=https%3A%2F%2Fr.bing.com%2Frp%2Fsample.jpg');
  const body = fns.body('BOUND');
  assert.match(body, /^--BOUND\r\nContent-Disposition: form-data; name="cbir"\r\n\r\nsbi\r\n/);
  assert.match(body, /name="imageBin"\r\n\r\n\r\n/);
  assert.match(body, /name="imgurl"\r\n\r\n\r\n/);
  assert.match(body, /--BOUND--\r\n$/);
});

test('2.55.0: visualSearchFromKblob posts the form and reads the bcid redirect', async () => {
  const code = [
    'const VISUAL_SAMPLE = "https://r.bing.com/rp/sample.jpg";',
    'const location = deps.location;',
    'const GM_xmlhttpRequest = deps.gm;',
    'const fetch = deps.fetch;',
    extractFn('visualSearchKblobUrl'),
    extractFn('visualSearchKblobBody'),
    extractFn('parseVisualSearchRedirect'),
    extractFn('visualSearchFromKblob'),
    'return visualSearchFromKblob;'
  ].join('\n');
  const calls = [];
  const fetchStub = async (url, opts) => { calls.push({ url: url, opts: opts }); return { ok: true, text: async () => JSON.stringify({ redirectUrl: 'https://www.bing.com/images/search?q=cat&bcid=abc123' }) }; };
  const fn = new Function('deps', code)({ location: { hostname: 'www.bing.com' }, gm: () => { throw new Error('gm should not be used on bing.com'); }, fetch: fetchStub });
  const hit = await fn('https://r.bing.com/rp/sample.jpg');
  assert.equal(hit.bcid, 'abc123');
  assert.equal(hit.query, 'cat');
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /^https:\/\/www\.bing\.com\/images\/kblob\?iss=sbi&form=SBIHMP&sbisrc=UrlPaste&vsimg=/);
  assert.match(calls[0].opts.body, /name="cbir"\r\n\r\nsbi/);
  assert.equal(calls[0].opts.headers['Content-Type'].indexOf('multipart/form-data; boundary='), 0);
  const gmCalls = [];
  const gm = (o) => { gmCalls.push(o); o.onload({ status: 200, responseText: '{"redirectUrl":"https:\\/\\/www.bing.com\\/images\\/search?q=dog&bcid=xyz"}' }); };
  const fn2 = new Function('deps', code)({ location: { hostname: 'rewards.bing.com' }, gm: gm, fetch: fetchStub });
  const hit2 = await fn2('https://r.bing.com/rp/sample.jpg');
  assert.equal(gmCalls.length, 1, 'cross-origin from rewards.bing.com uses GM_xmlhttpRequest');
  assert.equal(hit2.bcid, 'xyz');
  assert.equal(hit2.query, 'dog');
  const fn3 = new Function('deps', code)({ location: { hostname: 'www.bing.com' }, gm: () => {}, fetch: async () => ({ ok: true, text: async () => '{"redirectUrl":"https://www.bing.com/images/search?q=cat"}' }) });
  assert.equal(await fn3('x'), null, 'no bcid: null');
});

test('2.55.0: tickVisual uses the kblob visual search when the camera page has no sample link', async () => {
  const code = [
    'const state = { workTab: true, running: false };',
    'const v = deps.v;',
    'const readVisual = () => v;',
    'const writeVisual = () => {};',
    'const visualActivate = null;',
    'const visualSearchPending = () => true;',
    'const dailySetResting = () => true;',
    'const onDashboardPage = () => true;',
    'const document = { querySelector: () => null };',
    'const location = { pathname: "/camera", assign: (u) => { deps.navs.push(u); } };',
    'const stats = { points: 9000, at: 1000 };',
    'const save = () => {}; const render = () => {};',
    'const VISUAL_SAMPLE = "https://r.bing.com/rp/sample.jpg";',
    'const rewardsBase = () => "https://rewards.bing.com";',
    'const visualSearchUrlFrom = () => "https://www.bing.com/images/search?q=sample";',
    'const visualSearchFromKblob = (img) => { deps.kblob.push(img); return Promise.resolve(deps.hit); };',
    extractFn('tickVisual'),
    'return tickVisual;'
  ].join('\n');
  const now = 1000000;
  const deps = { v: { day: '2026-12-22', stage: 'camera', at: now - 10000, tried: false, done: false, beforePoints: 9000, activation: '', kblobTried: false }, navs: [], kblob: [], hit: { url: 'https://www.bing.com/images/search?q=cat&bcid=abc', bcid: 'abc', query: 'cat' } };
  const fn = new Function('deps', code)(deps);
  assert.equal(fn(now), true);
  assert.equal(deps.v.kblobTried, true);
  assert.equal(deps.kblob.length, 1);
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(deps.v.stage, 'result');
  assert.equal(deps.navs[0], 'https://www.bing.com/images/search?q=cat&bcid=abc');
  deps.v.stage = 'camera';
  deps.v.at = now - 10000;
  deps.v.kblobTried = true;
  deps.navs.length = 0;
  assert.equal(fn(now), true);
  assert.equal(deps.kblob.length, 1, 'kblob is not called twice');
  assert.equal(deps.v.stage, 'result');
  assert.equal(deps.navs[0], 'https://www.bing.com/images/search?q=sample');
});

test('2.55.0: readVisual keeps kblobTried and the streak chip shows the stamp hint', () => {
  const store = {};
  const code = [
    'const VISUAL_KEY = "ra_visual_v1";',
    'const GM_getValue = (k, d) => (k in deps.store ? deps.store[k] : d);',
    'const dailyDayKey = () => "2026-12-22";',
    extractFn('readVisual'),
    'return readVisual;'
  ].join('\n');
  const fn = new Function('deps', code)({ store: store });
  assert.equal(fn().kblobTried, false, 'default false');
  store.ra_visual_v1 = JSON.stringify({ day: '2026-12-22', stage: 'camera', at: 5, kblobTried: true });
  assert.equal(fn().kblobTried, true, 'stored value read back');
  assert.match(source, /v\.kblobTried = false;/);
  assert.match(source, /if \(!ready && !v\.kblobTried && typeof visualSearchFromKblob === 'function'\) \{/);
  assert.ok(source.includes("' \\u00b7 stamp in ' + (it.total - it.days) + (it.total - it.days === 1 ? ' day' : ' days') : ' \\u00b7 stamp earned'"), 'streak chip stamp hint');
});
