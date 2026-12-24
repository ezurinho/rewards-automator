'use strict';

// 2.63.0 checks (no browser, no network):
// 1) dapiCodeFrom reads the OAuth code from the redirect URL;
// 2) dapiHeaders and dapiActivityBody build the app channel request;
// 3) dapiPromos reads the app promotions and dapiCountry the country;
// 4) dapiClaimable picks the open urlreward cards and skips the rest;
// 5) dapiCheckInDue and dapiReadLeft;
// 6) dapiToken: silent authorize -> code -> token exchange, refresh, expiry;
// 7) completeDapiOffers: check-in, claims, read loop, tried list, stats.dapi;
// 8) goalsForDisplay and pointsLeftToday read the app read-to-earn task;
// 9) version pins and the new @connect grants.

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

const dapiConsts = () => {
  const m = source.match(/const DAPI_KEY = 'ra_dapi_v1';[\s\S]*?const DAPI_READ_PER_PASS = 3;/);
  assert.ok(m, 'the dapi constants are in the userscript');
  return m[0];
};

const dapiCode = () => [
  dapiConsts(),
  extractFn('flyoutNum'),
  extractFn('dapiCodeFrom'),
  extractFn('dapiHeaders'),
  extractFn('dapiActivityBody'),
  extractFn('dapiJson'),
  extractFn('dapiPromos'),
  extractFn('dapiCountry'),
  extractFn('dapiClaimable'),
  extractFn('dapiCheckInDue'),
  extractFn('dapiReadOffer'),
  extractFn('dapiReadLeft'),
  extractFn('dapiLoad'),
  extractFn('dapiSave'),
  extractFn('dapiXhr'),
  extractFn('dapiToken'),
  extractFn('dapiMe'),
  extractFn('dapiClaim'),
  extractFn('dapiUuid'),
  extractFn('dapiSleep'),
  extractFn('completeDapiOffers'),
  'return { dapiCodeFrom: dapiCodeFrom, dapiHeaders: dapiHeaders, dapiActivityBody: dapiActivityBody, dapiJson: dapiJson, dapiPromos: dapiPromos, dapiCountry: dapiCountry, dapiClaimable: dapiClaimable, dapiCheckInDue: dapiCheckInDue, dapiReadLeft: dapiReadLeft, dapiLoad: dapiLoad, dapiSave: dapiSave, dapiToken: dapiToken, dapiMe: dapiMe, dapiClaim: dapiClaim, completeDapiOffers: completeDapiOffers };'
].join('\n');

const makeFns = (deps) => {
  const d = Object.assign({
    GM_getValue: () => '',
    GM_setValue: () => {},
    GM_xmlhttpRequest: null,
    dailyDayKey: () => '2026-12-23',
    flashStatus: () => {},
    readTriedIds: () => [],
    writeTriedIds: () => {},
    save: () => {},
    render: () => {},
    stats: {},
    setTimeout: (fn) => fn(),
    crypto: { randomUUID: () => '11111111-2222-4333-8444-555555555555' }
  }, deps || {});
  return new Function(
    'GM_getValue', 'GM_setValue', 'GM_xmlhttpRequest', 'dailyDayKey', 'flashStatus', 'readTriedIds', 'writeTriedIds', 'save', 'render', 'stats', 'setTimeout', 'crypto',
    dapiCode() + '\nreturn { dapiCodeFrom: dapiCodeFrom, dapiHeaders: dapiHeaders, dapiActivityBody: dapiActivityBody, dapiPromos: dapiPromos, dapiCountry: dapiCountry, dapiClaimable: dapiClaimable, dapiCheckInDue: dapiCheckInDue, dapiReadLeft: dapiReadLeft, dapiLoad: dapiLoad, dapiToken: dapiToken, completeDapiOffers: completeDapiOffers };'
  )(d.GM_getValue, d.GM_setValue, d.GM_xmlhttpRequest, d.dailyDayKey, d.flashStatus, d.readTriedIds, d.writeTriedIds, d.save, d.render, d.stats, d.setTimeout, d.crypto);
};

const meJson = (promos) => ({ code: 0, response: { balance: 10962, profile: { attributes: { country: 'us' } }, promotions: promos } });
const promo = (offerid, extra) => ({ name: offerid, attributes: Object.assign({ offerid: offerid, title: offerid, type: 'urlreward', max: '10', progress: '0', complete: 'False' }, extra || {}) });

test('2.63.0: dapiCodeFrom reads the OAuth code from the redirect URL', () => {
  const f = makeFns();
  assert.equal(f.dapiCodeFrom('https://login.live.com/oauth20_desktop.srf?code=M.C555_BL2.2.U.MsaArtifacts.abc*def!ghi'), 'M.C555_BL2.2.U.MsaArtifacts.abc*def!ghi');
  assert.equal(f.dapiCodeFrom('https://login.live.com/oauth20_desktop.srf?removed=true'), '');
  assert.equal(f.dapiCodeFrom('https://login.live.com/oauth20_desktop.srf?x=1&code=abc%2Fdef&y=2'), 'abc/def');
  assert.equal(f.dapiCodeFrom(''), '');
  assert.equal(f.dapiCodeFrom(null), '');
});

test('2.63.0: dapiHeaders and dapiActivityBody build the app channel request', () => {
  const f = makeFns();
  const h = f.dapiHeaders('tok123', 'US');
  assert.equal(h.authorization, 'Bearer tok123');
  assert.equal(h['x-rewards-appid'], 'SAAndroid/34.3.441014006');
  assert.equal(h['x-rewards-ismobile'], 'true');
  assert.equal(h['x-rewards-country'], 'us');
  assert.equal(h['x-rewards-partnerid'], 'startapp');
  assert.equal(h['x-rewards-flights'], 'rwgobig');
  assert.match(h['user-agent'], /BingSapphire\/34\.3\.441014006/);
  assert.equal(h['content-type'], 'application/json; charset=UTF-8');
  const b = f.dapiActivityBody('ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', 101, 'us', 'id-1');
  assert.deepEqual(b, { amount: 1, country: 'us', id: 'id-1', type: 101, channel: 'SAAndroid', attributes: { offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday' } });
  const c = f.dapiActivityBody('Gamification_Sapphire_DailyCheckIn', 103, 'gb', 'id-2');
  assert.equal(c.type, 103);
  assert.equal(c.country, 'gb');
});

test('2.63.0: dapiPromos reads the app promotions and dapiCountry the country', () => {
  const f = makeFns();
  const me = meJson([
    promo('ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', { title: 'Quote of the day', max: '5', progress: '0', complete: 'False' }),
    promo('Gamification_DailySet_20261222_Child1', { title: 'Upcoming events near me', max: '10', progress: '10', complete: 'True' }),
    promo('ENUS_readarticle3_30points', { title: 'Read and You Shall Be Rewarded', type: 'msnreadearn', max: '30', progress: '12', complete: 'False' }),
    promo('Gamification_Sapphire_DailyCheckIn', { title: 'Daily check-in', type: 'checkin', max: '11760', progress: '1', complete: 'False' }),
    { name: 'no_attrs' }
  ]);
  const list = f.dapiPromos(me);
  assert.equal(list.length, 4);
  assert.deepEqual(list[0], { offerId: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', title: 'Quote of the day', points: 5, progress: 0, complete: false, type: 'urlreward', destination: '' });
  assert.equal(list[1].complete, true, 'progress >= max is complete');
  assert.equal(list[2].type, 'msnreadearn');
  assert.equal(list[2].progress, 12);
  assert.equal(list[3].type, 'checkin');
  assert.equal(f.dapiPromos(null).length, 0);
  assert.equal(f.dapiCountry(me), 'us');
  assert.equal(f.dapiCountry({ response: { profile: { attributes: { country: 'GB' } } } }), 'gb');
  assert.equal(f.dapiCountry({}), 'us');
});

test('2.63.0: dapiClaimable picks the open urlreward cards and skips the rest', () => {
  const f = makeFns();
  const promos = [
    { offerId: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', title: 'Quote of the day', points: 5, progress: 0, complete: false, type: 'urlreward', destination: 'https://www.bing.com/search?q=Quote+of+the+day' },
    { offerId: 'WW_Bing_MonthlyFeaturedTopic_20261222_31', title: 'Ancient remedies', points: 10, progress: 0, complete: false, type: 'urlreward', destination: 'https://www.bing.com/search?q=Traditional+Chinese+Medicine' },
    { offerId: 'Gamification_DailySet_20261217_Child2', title: 'Warpspeed quiz', points: 30, progress: 0, complete: false, type: 'urlreward', destination: '' },
    { offerId: 'Gamification_DailySet_20261223_Child1', title: 'Upcoming live music events', points: 10, progress: 0, complete: false, type: 'urlreward', destination: '' },
    { offerId: 'Gamification_DailySet_20261224_Child1', title: 'Upcoming sporting events', points: 10, progress: 0, complete: false, type: 'urlreward', destination: '' },
    { offerId: 'Sapphire_AppNewBonus_trending_offer', title: 'Trending on Bing', points: 10, progress: 0, complete: false, type: 'sapphire', destination: '' },
    { offerId: 'Sapphire_AppNewBonus_addWidget_offer', title: 'Add the widget', points: 50, progress: 50, complete: true, type: 'sapphire', destination: '' },
    { offerId: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', title: 'Bank smarter', points: 10, progress: 0, complete: false, type: 'urlreward', destination: '' },
    { offerId: 'ENUS_readarticle3_30points', title: 'Read', points: 30, progress: 0, complete: false, type: 'msnreadearn', destination: '' },
    { offerId: 'Gamification_Sapphire_DailyCheckIn', title: 'Daily check-in', points: 11760, progress: 1, complete: false, type: 'checkin', destination: '' },
    { offerId: 'done_card', title: 'Done', points: 10, progress: 10, complete: true, type: 'urlreward', destination: '' },
    { offerId: 'zero_card', title: 'Zero', points: 0, progress: 0, complete: false, type: 'urlreward', destination: '' },
    { offerId: 'ENUS_redeem_card', title: 'Redeem', points: 10, progress: 0, complete: false, type: 'urlreward', destination: 'https://rewards.bing.com/redeem/sku/000400000415' },
    { offerId: 'ENUS_pcparent_holiday_movie', title: 'Quest', points: 50, progress: 0, complete: false, type: 'urlreward', destination: '' },
    { offerId: 'ENUS_Install_RewardsApp', title: 'Install', points: 10, progress: 0, complete: false, type: 'urlreward', destination: '' },
    { offerId: 'ENUS_search_streak_7x', title: 'Search streak', points: 10, progress: 0, complete: false, type: 'urlreward', destination: '' }
  ];
  const list = f.dapiClaimable(promos, '20261223');
  assert.deepEqual(list.map((o) => o.offerId), [
    'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday',
    'WW_Bing_MonthlyFeaturedTopic_20261222_31',
    'Gamification_DailySet_20261217_Child2',
    'Sapphire_AppNewBonus_trending_offer'
  ], '2.86.0: old Daily set quizzes and the open app bonus offers are claimed; today\'s and future Daily set cards stay for the website flow');
  assert.equal(f.dapiClaimable(promos, '').length, 3, 'no day: only the non Daily set cards');
  assert.equal(f.dapiClaimable([], '20261223').length, 0);
  assert.equal(f.dapiClaimable([{ offerId: 'Gamification_DailySet_20261223_Child1', points: 10, complete: false, type: 'urlreward' }], '20261223').length, 0, 'today is not claimed by the app');
  assert.equal(f.dapiClaimable([{ offerId: 'Gamification_DailySet_20261222_Child1', points: 10, complete: false, type: 'urlreward' }], '20261223').length, 1, 'yesterday is an old quiz');
  assert.equal(f.dapiClaimable([{ offerId: 'Gamification_DailySet_20261224_Child1', points: 10, complete: false, type: 'urlreward' }], '20261223').length, 0, 'tomorrow is not');
});

test('2.63.0: dapiCheckInDue and dapiReadLeft', () => {
  const f = makeFns();
  const promos = [
    { offerId: 'Gamification_Sapphire_DailyCheckIn', title: 'Daily check-in', points: 11760, progress: 1, complete: false, type: 'checkin' },
    { offerId: 'ENUS_readarticle3_30points', title: 'Read', points: 30, progress: 12, complete: false, type: 'msnreadearn' }
  ];
  assert.equal(f.dapiCheckInDue(promos, '', '2026-12-23'), true);
  assert.equal(f.dapiCheckInDue(promos, '2026-12-23', '2026-12-23'), false, 'already checked in today');
  assert.equal(f.dapiCheckInDue(promos, '2026-12-22', '2026-12-23'), true, 'a new Bing day');
  assert.equal(f.dapiCheckInDue([], '', '2026-12-23'), false);
  assert.equal(f.dapiCheckInDue([{ offerId: 'Gamification_Sapphire_DailyCheckIn', complete: true }], '', '2026-12-23'), false);
  assert.equal(f.dapiReadLeft(promos), 6, '(30 - 12) / 3');
  assert.equal(f.dapiReadLeft([{ offerId: 'ENUS_readarticle3_30points', points: 30, progress: 0, complete: false }]), 10);
  assert.equal(f.dapiReadLeft([{ offerId: 'ENUS_readarticle3_30points', points: 30, progress: 30, complete: true }]), 0);
  assert.equal(f.dapiReadLeft([]), 0);
});

test('2.63.0: dapiToken gets the code silently, exchanges it and refreshes it', async () => {
  const store = {};
  const calls = [];
  const GM_getValue = (k, d) => (k in store ? store[k] : d);
  const GM_setValue = (k, v) => { store[k] = v; };
  const GM_xmlhttpRequest = (o) => {
    calls.push({ method: o.method, url: o.url, data: o.data || '', headers: o.headers || {} });
    if (o.url.includes('oauth20_authorize')) {
      return setTimeout(() => o.onload({ status: 200, finalUrl: 'https://login.live.com/oauth20_desktop.srf?code=CODE123', responseText: '<html></html>' }), 0);
    }
    if (o.url.includes('oauth20_token')) {
      if (String(o.data).includes('grant_type=refresh_token')) {
        return setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify({ access_token: 'access-2', refresh_token: 'refresh-2', expires_in: 86400 }) }), 0);
      }
      return setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify({ access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 86400 }) }), 0);
    }
    return setTimeout(() => o.onerror(), 0);
  };
  const f = makeFns({ GM_getValue, GM_setValue, GM_xmlhttpRequest });
  const tok = await f.dapiToken(false);
  assert.equal(tok, 'access-1');
  assert.equal(calls[0].url.includes('oauth20_authorize.srf?client_id=0000000040170455'), true);
  assert.equal(calls[1].url, 'https://login.live.com/oauth20_token.srf');
  assert.match(calls[1].data, /grant_type=authorization_code/);
  assert.match(calls[1].data, /code=CODE123/);
  assert.match(calls[1].data, /redirect_uri=https%3A%2F%2Flogin\.live\.com%2Foauth20_desktop\.srf/);
  const saved = JSON.parse(store.ra_dapi_v1);
  assert.equal(saved.access, 'access-1');
  assert.equal(saved.refresh, 'refresh-1');
  assert.ok(saved.exp > Date.now() + 3600000);
  // A fresh access token is used as is: no new request.
  const n = calls.length;
  assert.equal(await f.dapiToken(false), 'access-1');
  assert.equal(calls.length, n);
  // An expired access token is refreshed with the refresh token.
  saved.exp = Date.now() - 1000;
  store.ra_dapi_v1 = JSON.stringify(saved);
  assert.equal(await f.dapiToken(false), 'access-2');
  assert.match(calls[calls.length - 1].data, /grant_type=refresh_token/);
  assert.match(calls[calls.length - 1].data, /refresh_token=refresh-1/);
  assert.equal(JSON.parse(store.ra_dapi_v1).refresh, 'refresh-2');
  // No code in the redirect: no token, no crash.
  const f2 = makeFns({ GM_getValue: () => '', GM_setValue: () => {}, GM_xmlhttpRequest: (o) => setTimeout(() => o.onload({ status: 200, finalUrl: 'https://login.live.com/oauth20_desktop.srf?removed=true', responseText: '' }), 0) });
  assert.equal(await f2.dapiToken(false), '');
});

test('2.63.0: completeDapiOffers claims the check-in, the cards and the read task', async () => {
  const store = { ra_dapi_v1: JSON.stringify({ access: 'tok', refresh: 'ref', exp: Date.now() + 3600000 }) };
  const GM_getValue = (k, d) => (k in store ? store[k] : d);
  const GM_setValue = (k, v) => { store[k] = v; };
  const posts = [];
  const flashes = [];
  const tried = [];
  let meCalls = 0;
  const todayCard = 'Gamification_DailySet_20261223_Child1';
  const futureCard = 'Gamification_DailySet_20261224_Child1';
  const promos = () => [
    { name: 'Gamification_Sapphire_DailyCheckIn_Promotion', attributes: { offerid: 'Gamification_Sapphire_DailyCheckIn', title: 'Daily check-in', type: 'checkin', max: '11760', progress: '1', complete: 'False' } },
    { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', attributes: { offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', title: 'Quote of the day', type: 'urlreward', max: '5', progress: '0', complete: 'False' } },
    { name: 'WW_Bing_MonthlyFeaturedTopic_20261222_31', attributes: { offerid: 'WW_Bing_MonthlyFeaturedTopic_20261222_31', title: 'Ancient remedies', type: 'urlreward', max: '10', progress: '0', complete: 'False' } },
    { name: todayCard, attributes: { offerid: todayCard, title: 'Upcoming live music events', type: 'urlreward', max: '10', progress: '0', complete: 'False' } },
    { name: futureCard, attributes: { offerid: futureCard, title: 'Upcoming sporting events', type: 'urlreward', max: '10', progress: '0', complete: 'False' } },
    { name: 'Sapphire_AppNewBonus_trending_offer', attributes: { offerid: 'Sapphire_AppNewBonus_trending_offer', title: 'Trending on Bing', type: 'sapphire', max: '10', progress: '0', complete: 'False' } },
    { name: 'ENUS_readarticle3_30points_Default', attributes: { offerid: 'ENUS_readarticle3_30points', title: 'Read and You Shall Be Rewarded', type: 'msnreadearn', max: '30', progress: '12', complete: 'False' } }
  ];
  const GM_xmlhttpRequest = (o) => {
    if (o.url.includes('dapi/me?')) {
      meCalls += 1;
      return setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify(meJson(promos())) }), 0);
    }
    if (o.url.includes('dapi/me/activities')) {
      const body = JSON.parse(o.data);
      posts.push(body);
      const id = body.attributes.offerid;
      const p = id === 'Gamification_Sapphire_DailyCheckIn' ? 5 : (id === 'ENUS_readarticle3_30points' ? 3 : (id === 'WW_Bing_MonthlyFeaturedTopic_20261222_31' || id === todayCard || id === 'Sapphire_AppNewBonus_trending_offer' ? 10 : 5));
      return setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify({ code: 0, response: { balance: 10962 + p, activity: { p: p }, isDuplicate: false } }) }), 0);
    }
    return setTimeout(() => o.onerror(), 0);
  };
  const stats = {};
  const f = makeFns({
    GM_getValue, GM_setValue, GM_xmlhttpRequest, stats,
    flashStatus: (t) => flashes.push(t),
    readTriedIds: () => tried.slice(),
    writeTriedIds: (k, ids) => { tried.length = 0; ids.forEach((x) => tried.push(x)); },
    setTimeout: (fn) => fn()
  });
  const ok = await f.completeDapiOffers(true);
  assert.equal(ok, true);
  const ids = posts.map((b) => b.attributes.offerid);
  assert.deepEqual(ids, [
    'Gamification_Sapphire_DailyCheckIn',
    'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday',
    'WW_Bing_MonthlyFeaturedTopic_20261222_31',
    'Sapphire_AppNewBonus_trending_offer',
    'ENUS_readarticle3_30points',
    'ENUS_readarticle3_30points',
    'ENUS_readarticle3_30points'
  ], '2.86.0: check-in, the two open cards, the app bonus offer (today\'s and the future Daily set cards stay for the website flow), then 3 read calls');
  assert.equal(posts[0].type, 103, 'the check-in uses type 103');
  assert.equal(posts[1].type, 101);
  assert.equal(posts[1].channel, 'SAAndroid');
  assert.equal(posts[1].amount, 1);
  assert.equal(posts[1].country, 'us');
  assert.equal(store.ra_dapi_checkin_v1, '2026-12-23', 'the check-in day is saved');
  assert.deepEqual(tried, ['ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', 'WW_Bing_MonthlyFeaturedTopic_20261222_31', 'Sapphire_AppNewBonus_trending_offer']);
  assert.equal(flashes.some((t) => /App check-in done \+5 pts/.test(t)), true);
  assert.equal(flashes.some((t) => /Keep earning done: Quote of the day \+5 pts/.test(t)), true);
  assert.equal(flashes.some((t) => /Keep earning done: Ancient remedies \+10 pts/.test(t)), true);
  assert.equal(flashes.some((t) => /App bonus done: Trending on Bing \+10 pts/.test(t)), true);
  assert.equal(flashes.some((t) => /Read to earn \+9 pts/.test(t)), true);
  assert.equal(flashes.some((t) => /Daily set done/.test(t)), false, 'today\'s Daily set cards are not claimed by the app');
  assert.equal(stats.dapi.ok, true);
  assert.deepEqual(stats.dapi.read, { done: 12, max: 30 });
  assert.equal(stats.dapi.gained, 5 + 5 + 10 + 10 + 9);
  assert.equal(meCalls, 2, 'one read before the claims and one after');
  // A second pass the same day: no check-in, no tried cards, only the read task.
  posts.length = 0;
  await f.completeDapiOffers(true);
  assert.deepEqual(posts.map((b) => b.attributes.offerid), ['ENUS_readarticle3_30points', 'ENUS_readarticle3_30points', 'ENUS_readarticle3_30points']);
});

test('2.63.0: goalsForDisplay and pointsLeftToday read the app read-to-earn task', () => {
  const goalsForDisplay = new Function(extractFn('goalsForDisplay') + '\nreturn goalsForDisplay;')();
  const list = goalsForDisplay({ dapi: { ok: true, read: { done: 12, max: 30 } } });
  const read = list.find((g) => g.id === 'dapi-read');
  assert.ok(read, 'the read-to-earn goal is in the list');
  assert.equal(read.title, 'Read to earn');
  assert.equal(read.points, 30);
  assert.deepEqual(read.progress, { done: 12, max: 30 });
  assert.equal(read.status, 'pending');
  assert.equal(read.group, 'Keep earning');
  const done = goalsForDisplay({ dapi: { ok: true, read: { done: 30, max: 30 } } }).find((g) => g.id === 'dapi-read');
  assert.equal(done.status, 'done');
  assert.equal(goalsForDisplay({ dapi: { ok: true, read: null } }).some((g) => g.id === 'dapi-read'), false);
  const pointsLeftToday = new Function('bonusOfferBase', extractFn('pointsLeftToday') + '\nreturn pointsLeftToday;')(() => true);
  assert.equal(pointsLeftToday({ dapi: { ok: true, read: { done: 12, max: 30 } } }), 18);
  assert.equal(pointsLeftToday({ dapi: { ok: true, read: { done: 30, max: 30 } } }), 0);
  assert.equal(pointsLeftToday({ desktop: 65, desktopMax: 200, dapi: { ok: true, read: { done: 12, max: 30 } } }), 135 + 18);
});

const workerSrc = () => [
  "const WORK_NAME = 'rewards_automator_work';",
  extractFn('isWorkTab'),
  extractFn('clearWorkMarks'),
  extractFn('adoptWorkTab'),
  extractFn('clearEngineTimers'),
  extractFn('shutdownWorker')
].join('\n');

const makeWorkerTab = (opts) => {
  const hooks = { saved: 0, rendered: 0, removed: [], set: [], replaced: null, closed: 0, ran: 0 };
  const fn = new Function('hooks', `
    const ROOT_KEY = 'ra_state';
    let state = { running: ${opts.running ? 'true' : 'false'}, dailyOnly: ${opts.dailyOnly ? 'true' : 'false'}, workTab: false, workTabPing: 0, pending: null, pendingSince: 0, nextAt: 0, closeRequested: 0 };
    const window = { name: ${JSON.stringify(opts.name == null ? 'rewards_automator_work' : opts.name)}, closed: false, close() { hooks.closed += 1; } };
    const sessionStorage = { getItem: (k) => (k === 'ra_work' && ${opts.session !== false ? 'true' : 'false'} ? '1' : null), setItem: (k, v) => { hooks.set.push([k, v]); }, removeItem: (k) => { hooks.removed.push(k); } };
    const document = { hidden: ${opts.hidden ? 'true' : 'false'} };
    const location = { search: ${JSON.stringify(opts.search || '')}, pathname: '/', hostname: 'rewards.bing.com', href: 'https://rewards.bing.com/', replace(u) { hooks.replaced = u; } };
    const pull = () => {};
    const save = () => { hooks.saved += 1; };
    const render = () => { hooks.rendered += 1; };
    const searchInfo = () => null;
    const clearInterval = () => {};
    const setTimeout = (cb) => { hooks.ran += 1; cb(); };
    const BroadcastChannel = undefined;
    const GM_setValue = () => {};
    let timer = null, wdTimer = null, statsTimer = null, wdOpenTimer = null, autoTimer = null;
    let activityToken = 0; let workerShut = false;
    ${workerSrc()}
    return { adoptWorkTab, shutdownWorker, isWorkTab, clearWorkMarks, get state() { return state; } };
  `)(hooks);
  return { fn, hooks };
};

test('2.63.0: a stale work tab is a normal tab again (no about:blank)', () => {
  // A tab that was a worker in the past keeps window.name and sessionStorage.
  // With no run open it must not be adopted as a hidden worker.
  const stale = makeWorkerTab({ running: false, dailyOnly: false, hidden: false });
  assert.equal(stale.fn.isWorkTab(), true, 'the old marks still say work tab');
  stale.fn.adoptWorkTab();
  assert.equal(stale.fn.state.workTab, false, 'no run: the tab is not a worker');
  assert.equal(stale.hooks.saved, 0);
  assert.equal(stale.hooks.rendered, 0);
  assert.deepEqual(stale.hooks.removed.sort(), ['ra_frame_runner', 'ra_work'], 'the marks are cleared');
  // With a run open the same tab is adopted as the worker.
  const live = makeWorkerTab({ running: true, hidden: true });
  live.fn.adoptWorkTab();
  assert.equal(live.fn.state.workTab, true, 'a real run is adopted');
  assert.equal(live.hooks.saved, 1);
  assert.equal(live.hooks.rendered, 1);
  assert.deepEqual(live.hooks.set, [['ra_work', '1']]);
  // A daily-only worker is adopted too.
  const daily = makeWorkerTab({ running: false, dailyOnly: true, hidden: true });
  daily.fn.adoptWorkTab();
  assert.equal(daily.fn.state.workTab, true);
});

test('2.63.0: shutdownWorker never blanks a visible tab or a normal tab', () => {
  // Visible tab with the old marks: no close, no about:blank, marks cleared.
  const visible = makeWorkerTab({ running: true, hidden: false });
  visible.fn.state.workTab = true;
  visible.fn.shutdownWorker();
  assert.equal(visible.hooks.closed, 0, 'a visible tab is not closed');
  assert.equal(visible.hooks.replaced, null, 'a visible tab never goes to about:blank');
  assert.equal(visible.fn.state.workTab, false);
  assert.deepEqual(visible.hooks.removed.sort(), ['ra_frame_runner', 'ra_work'], 'the marks are cleared');
  assert.equal(visible.hooks.saved, 1);
  // Hidden tab that is not a work tab (no marks, no ?ra=work): no blank either.
  const normal = makeWorkerTab({ running: true, hidden: true, name: '', session: false });
  normal.fn.state.workTab = true;
  normal.fn.shutdownWorker();
  assert.equal(normal.hooks.closed, 0);
  assert.equal(normal.hooks.replaced, null, 'a normal hidden tab never goes to about:blank');
  // Hidden work tab: it closes, and a refused close blanks it.
  const worker = makeWorkerTab({ running: true, hidden: true });
  worker.fn.state.workTab = true;
  worker.fn.shutdownWorker();
  assert.equal(worker.hooks.closed, 1, 'the hidden worker closes itself');
  assert.equal(worker.hooks.replaced, 'about:blank', 'a refused close blanks the hidden worker');
  assert.equal(worker.hooks.ran, 1);
  assert.deepEqual(worker.hooks.removed.sort(), ['ra_frame_runner', 'ra_work']);
});

test('2.63.0: the about:blank navigation is guarded and the work marks are cleared', () => {
  const sw = extractFn('shutdownWorker');
  assert.match(sw, /const hiddenWorker = \(typeof isWorkTab === 'function' \? isWorkTab\(\) : false\) && typeof document !== 'undefined' && document\.hidden === true;/);
  assert.match(sw, /if \(typeof clearWorkMarks === 'function'\) clearWorkMarks\(\);\s*if \(!hiddenWorker\) return;/);
  assert.match(sw, /if \(!window\.closed && typeof document !== 'undefined' && document\.hidden === true\) location\.replace\('about:blank'\)/);
  assert.equal((source.match(/location\.replace\('about:blank'\)/g) || []).length, 1, 'only one about:blank navigation in the whole script');
  assert.match(extractFn('clearWorkMarks'), /window\.name = ''/);
  assert.match(extractFn('clearWorkMarks'), /sessionStorage\.removeItem\('ra_work'\)/);
  assert.match(extractFn('adoptWorkTab'), /if \(!state\.running && !state\.dailyOnly\) \{ clearWorkMarks\(\); return; \}/);
  assert.match(source, /function clearWorkMarks\(\)/);
});

test('2.63.0: version pins and the new @connect grants', () => {
  assert.match(source, /@version\s+2\.86\.0/);
  assert.match(source, /const VERSION = '2\.86\.0';/);
  assert.match(source, /@connect\s+login\.live\.com/);
  assert.match(source, /@connect\s+prod\.rewardsplatform\.microsoft\.com/);
  assert.match(source, /signedIn: null, starBonus: null, moreOffers: null, levelTasks: null, monthlyBonuses: null, dapi: null, liveAt: 0/);
  assert.match(source, /function completeDapiOffers\(force\)/);
  assert.match(source, /if \(typeof completeDapiOffers === 'function'\) completeDapiOffers\(false\);/);
  assert.match(source, /const DAPI_CHECKIN_ID = 'Gamification_Sapphire_DailyCheckIn';/);
  assert.match(source, /const DAPI_READ_ID = 'ENUS_readarticle3_30points';/);
});
