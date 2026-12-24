'use strict';

// 2.64.0 / 2.89.1 checks (no browser, no network):
// 1) dapiClaimable claims the old Daily set quizzes and the app bonus offers
//    and skips today's and future Daily set cards (the website flow marks the
//    Daily Set check-in partner);
// 2) flyoutMoreOffers keeps the hash from flyoutResult.morePromotions and
//    skips the HVA cards (the wallpaper card);
// 3) flyoutStatsFrom passes that list;
// 4) flyoutReportCtx and flyoutCardReport build the report body and read
//    EarnedCredits / ErrorCode;
// 5) completeFlyoutMoreOffers claims the Keep earning cards the app list
//    does not have, skips the tried and the dapi ones, marks them done;
// 6) flyoutDoneToday and markFlyoutDone keep the credited cards for the day;
// 7) completeDapiOffers refreshes the flyout after the claims, calls the
//    flyout report pass and flashes the read points;
// 8) maybeDailySet does not wait for the app pass;
// 9) streakSummary shows the days done for the check-in partners and
//    goalsForDisplay shows the Daily Set Streak goal;
// 10) version pins and wiring.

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

const flyoutFns = () => {
  const src = [
    "const FLYOUT_TRIED_KEY = 'ra_flyout_tried_v1';",
    "const FLYOUT_DONE_KEY = 'ra_flyout_done_v1';",
    "const DAPI_TRIED_KEY = 'ra_dapi_tried_v1';",
    'let flyoutCtx = null;',
    'let flyoutMoreBusy = false;',
    'let flyoutMoreTriedAt = 0;',
    'let flyoutMoreOffUntil = 0;',
    extractFn('flyoutNum'),
    extractFn('flyoutTrue'),
    extractFn('flyoutMoreOffers'),
    extractFn('flyoutDoneToday'),
    extractFn('markFlyoutDone'),
    extractFn('flyoutReportCtx'),
    extractFn('flyoutCardReport'),
    extractFn('dapiSleep'),
    extractFn('completeFlyoutMoreOffers'),
    'return { flyoutMoreOffers: flyoutMoreOffers, flyoutReportCtx: flyoutReportCtx, flyoutCardReport: flyoutCardReport, completeFlyoutMoreOffers: completeFlyoutMoreOffers, flyoutDoneToday: flyoutDoneToday, markFlyoutDone: markFlyoutDone, setCtx: function (c) { flyoutCtx = c; }, getCtx: function () { return flyoutCtx; }, getBusy: function () { return flyoutMoreBusy; }, getOff: function () { return flyoutMoreOffUntil; } };'
  ].join('\n');
  return (deps) => new Function('GM_xmlhttpRequest', 'readTriedIds', 'writeTriedIds', 'stats', 'save', 'render', 'flashStatus', 'fetchFlyoutStats', 'setTimeout', src)(
    deps.GM_xmlhttpRequest, deps.readTriedIds, deps.writeTriedIds, deps.stats, deps.save, deps.render, deps.flashStatus, deps.fetchFlyoutStats, deps.setTimeout
  );
};

test('2.89.1: dapiClaimable claims old quizzes and app bonus offers, not today\'s Daily set cards', () => {
  const f = new Function(extractFn('dapiClaimable') + '\nreturn dapiClaimable;')();
  const promos = [
    { offerId: 'Gamification_DailySet_20261223_Child1', title: 'Upcoming live music events', points: 10, progress: 0, complete: false, type: 'urlreward', destination: '' },
    { offerId: 'Gamification_DailySet_20261224_Child1', title: 'Upcoming sporting events', points: 10, progress: 0, complete: false, type: 'urlreward', destination: '' },
    { offerId: 'Gamification_DailySet_20261217_Child2', title: 'Warpspeed quiz', points: 30, progress: 0, complete: false, type: 'urlreward', destination: '' },
    { offerId: 'Sapphire_AppNewBonus_addWidget_offer', title: 'Add the widget', points: 50, progress: 0, complete: false, type: 'sapphire', destination: '' },
    { offerId: 'Sapphire_AppNewBonus_dailyset_offer', title: 'Daily set app', points: 20, progress: 20, complete: true, type: 'sapphire', destination: '' },
    { offerId: 'Bing_Sapphire_AppMigration_progress_info', title: 'Migration', points: 1, progress: 0, complete: false, type: '', destination: '' },
    { offerId: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', title: 'Bank smarter', points: 10, progress: 0, complete: false, type: 'urlreward', destination: '' }
  ];
  const list = f(promos, '20261223');
  assert.deepEqual(list.map((o) => o.offerId), [
    'Gamification_DailySet_20261217_Child2',
    'Sapphire_AppNewBonus_addWidget_offer'
  ], 'old quiz + open app bonus offer; today, tomorrow, done, empty type and Explore are skipped');
  assert.equal(f(promos, '20261224').length, 3, 'a day later: the 20261223 card is an old quiz too');
});

test('2.64.0: flyoutMoreOffers keeps the hash from flyoutResult.morePromotions and skips HVA cards', () => {
  const f = new Function(extractFn('flyoutNum') + '\n' + extractFn('flyoutTrue') + '\n' + extractFn('flyoutMoreOffers') + '\nreturn flyoutMoreOffers;')();
  const promos = [
    { name: 'WW_Rewards_locked_level2_Dec26w4_offer1', attributes: { type: 'urlreward', offerid: 'WW_Rewards_locked_level2_Dec26w4_offer1', title: 'The roots of hip hop', max: '15', complete: 'False', destination: 'https://www.bing.com/search?q=history+of+hip+hop' } },
    { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', attributes: { type: 'urlreward', offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', title: 'Quote of the day', max: '5', complete: 'False' } },
    { name: 'WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout', attributes: { type: 'urlreward', offerid: 'WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout', title: 'Make the new year yours', max: '20', complete: 'False' } }
  ];
  const more = [
    { name: 'WW_Rewards_locked_level2_Dec26w4_offer1', hash: '07ac542851c1031a6b568e2462fe3def2099fa5a31f9147217393238f0cf9473', attributes: { offerid: 'WW_Rewards_locked_level2_Dec26w4_offer1' } },
    { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', hash: '0b0ec0954e', attributes: { offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday' } }
  ];
  const list = f(promos, more);
  assert.equal(list.length, 2, 'the HVA wallpaper card is not a Keep earning card');
  assert.equal(list[0].hash, '07ac542851c1031a6b568e2462fe3def2099fa5a31f9147217393238f0cf9473');
  assert.equal(list[1].hash, '0b0ec0954e');
  assert.equal(f(promos).length, 2, 'no more list: the cards still show');
  assert.equal(f(promos)[0].hash, '', 'no more list: no hash');
  assert.equal(f(promos, [{ name: 'x', hash: 'h1', attributes: { offerid: 'x' } }])[0].hash, '', 'a hash for another card is not used');
});

test('2.64.0: flyoutStatsFrom passes flyoutResult.morePromotions to flyoutMoreOffers', () => {
  const src = [
    extractFn('flyoutNum'), extractFn('flyoutTrue'), extractFn('flyoutPromotions'), extractFn('flyoutSearchProgress'),
    extractFn('flyoutDailySet'), extractFn('flyoutLevel'), extractFn('flyoutStamps'), extractFn('flyoutProtection'),
    extractFn('flyoutStreakBonus'), extractFn('flyoutStarBonus'), extractFn('flyoutCheckIn'), extractFn('flyoutExploreOffers'),
    extractFn('flyoutExploreReport'), extractFn('flyoutMoreOffers'), extractFn('flyoutLevelTasks'), extractFn('flyoutMonthlyBonuses'), extractFn('flyoutStatsFrom'),
    'return flyoutStatsFrom;'
  ].join('\n');
  const f = new Function('catalogItemsFrom', src)(() => []);
  const data = {
    isRewardsUser: true,
    channel: 'BingFlyout',
    partnerId: 'BingRewards',
    userId: 'B7520F',
    userInfo: { balance: '11011', promotions: [
      { name: 'WW_Rewards_locked_level2_Dec26w4_offer1', attributes: { type: 'urlreward', offerid: 'WW_Rewards_locked_level2_Dec26w4_offer1', title: 'The roots of hip hop', max: '15', complete: 'False' } }
    ] },
    flyoutResult: { morePromotions: [
      { name: 'WW_Rewards_locked_level2_Dec26w4_offer1', hash: '07ac542851c1031a6b568e2462fe3def2099fa5a31f9147217393238f0cf9473', attributes: { offerid: 'WW_Rewards_locked_level2_Dec26w4_offer1' } }
    ] }
  };
  const out = f(data, '12/23/2026');
  assert.equal(out.moreOffers.length, 1);
  assert.equal(out.moreOffers[0].hash, '07ac542851c1031a6b568e2462fe3def2099fa5a31f9147217393238f0cf9473');
});

test('2.64.0: flyoutReportCtx and flyoutCardReport build the report body and read EarnedCredits', async () => {
  const ctx = new Function(extractFn('flyoutReportCtx') + '\nreturn flyoutReportCtx;')()({ channel: 'BingFlyout', partnerId: 'BingRewards', userId: 'B7520F' });
  assert.deepEqual(ctx, { channel: 'BingFlyout', partnerId: 'BingRewards', userId: 'B7520F' });
  assert.equal(new Function(extractFn('flyoutReportCtx') + '\nreturn flyoutReportCtx;')()(null), null);
  const calls = [];
  const gm = (o) => {
    calls.push({ url: o.url, method: o.method, data: o.data, headers: o.headers });
    if (String(o.data).includes('WW_Rewards_locked_level2_Dec26w4_offer1')) {
      return setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify({ OfferComplete: false, EarnedCredits: 15, ActivityComplete: true, ErrorDetail: { ErrorCode: 0, Message: 'I_SUCCESS' } }) }), 0);
    }
    if (String(o.data).includes('bad_card')) {
      return setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify({ EarnedCredits: 0, ErrorDetail: { ErrorCode: 1, Message: 'NO' } }) }), 0);
    }
    return setTimeout(() => o.onerror(), 0);
  };
  const report = new Function('GM_xmlhttpRequest', extractFn('flyoutCardReport') + '\nreturn flyoutCardReport;')(gm);
  const r = await report({ offerId: 'WW_Rewards_locked_level2_Dec26w4_offer1', hash: '07ac542851c1031a6b568e2462fe3def2099fa5a31f9147217393238f0cf9473', activityType: 'bingredirect' }, ctx);
  assert.deepEqual(r, { ok: true, earned: 15, complete: true });
  assert.equal(calls[0].url, 'https://www.bing.com/msrewards/api/v1/reportactivity');
  assert.equal(calls[0].method, 'POST');
  const body = JSON.parse(calls[0].data);
  assert.equal(body.ActivityType, 'bingredirect');
  assert.equal(body.OfferId, 'WW_Rewards_locked_level2_Dec26w4_offer1');
  assert.equal(body.AuthKey, '07ac542851c1031a6b568e2462fe3def2099fa5a31f9147217393238f0cf9473');
  assert.equal(body.Channel, 'BingFlyout');
  assert.equal(body.PartnerId, 'BingRewards');
  assert.equal(body.UserId, 'B7520F');
  assert.equal(body.ActivityCount, 1);
  assert.equal(await report({ offerId: 'bad_card', hash: 'h' }, ctx), null, 'a non-zero ErrorCode is a failure');
  assert.equal(await report({ offerId: 'x', hash: '' }, ctx), null, 'no hash: no request');
  assert.equal(calls.length, 2, 'no request without a hash');
});

test('2.64.0: completeFlyoutMoreOffers claims the Keep earning cards the app list does not have', async () => {
  const tried = [];
  const done = [];
  const flashes = [];
  const hooks = { saved: 0, rendered: 0, flyoutRefresh: 0 };
  const stats = { moreOffers: [
    { offerId: 'WW_Rewards_locked_level2_Dec26w4_offer1', title: 'The roots of hip hop', points: 15, complete: false, hash: 'h1' },
    { offerId: 'WW_Rewards_locked_level2_Dec26w4_offer2', title: 'Natural wonders', points: 15, complete: false, hash: 'h2' },
    { offerId: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', title: 'Quote of the day', points: 5, complete: false, hash: 'h3' },
    { offerId: 'no_hash_card', title: 'No hash', points: 10, complete: false, hash: '' },
    { offerId: 'done_card', title: 'Done', points: 10, complete: true, hash: 'h4' }
  ] };
  const posts = [];
  const gm = (o) => {
    const body = JSON.parse(o.data);
    posts.push(body);
    if (body.OfferId === 'WW_Rewards_locked_level2_Dec26w4_offer2') {
      return setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify({ EarnedCredits: 0, ActivityComplete: false, ErrorDetail: { ErrorCode: 1 } }) }), 0);
    }
    return setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify({ EarnedCredits: 15, ActivityComplete: true, ErrorDetail: { ErrorCode: 0 } }) }), 0);
  };
  const make = flyoutFns();
  const f = make({
    GM_xmlhttpRequest: gm,
    readTriedIds: (k) => (k === 'ra_dapi_tried_v1' ? ['ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday'] : (k === 'ra_flyout_done_v1' ? done.slice() : tried.slice())),
    writeTriedIds: (k, ids) => { if (k === 'ra_flyout_done_v1') { done.length = 0; ids.forEach((x) => done.push(x)); return; } tried.length = 0; ids.forEach((x) => tried.push(x)); },
    stats, save: () => { hooks.saved += 1; }, render: () => { hooks.rendered += 1; },
    flashStatus: (t) => flashes.push(t), fetchFlyoutStats: () => { hooks.flyoutRefresh += 1; }, setTimeout: (fn) => fn()
  });
  f.setCtx({ channel: 'BingFlyout', partnerId: 'BingRewards', userId: 'B7520F' });
  const ok = await f.completeFlyoutMoreOffers(true);
  assert.equal(ok, true);
  assert.deepEqual(posts.map((b) => b.OfferId), ['WW_Rewards_locked_level2_Dec26w4_offer1', 'WW_Rewards_locked_level2_Dec26w4_offer2'], 'only the open cards with a hash that the app list did not claim');
  assert.equal(posts[0].AuthKey, 'h1');
  assert.equal(posts[0].Channel, 'BingFlyout');
  assert.equal(stats.moreOffers[0].complete, true, 'the claimed card is done in the goals');
  assert.equal(stats.moreOffers[1].complete, false, 'the failed card stays open');
  assert.deepEqual(tried, ['WW_Rewards_locked_level2_Dec26w4_offer1', 'WW_Rewards_locked_level2_Dec26w4_offer2'], 'both cards are tried for the day');
  assert.deepEqual(done, ['WW_Rewards_locked_level2_Dec26w4_offer1'], 'the credited card is kept done for the day');
  assert.equal(flashes.some((t) => /Keep earning done: The roots of hip hop \+15 pts/.test(t)), true);
  assert.equal(hooks.saved, 1);
  assert.equal(hooks.rendered, 1);
  assert.equal(hooks.flyoutRefresh, 1, 'the flyout is refreshed after a claim');
  // A second pass: nothing open left (tried + complete).
  posts.length = 0;
  assert.equal(await f.completeFlyoutMoreOffers(true), false);
  assert.equal(posts.length, 0);
  // No context: nothing happens.
  f.setCtx(null);
  assert.equal(await f.completeFlyoutMoreOffers(true), false);
});

test('2.64.0: flyoutDoneToday and markFlyoutDone keep the credited cards for the day', () => {
  const store = {};
  const GM_getValue = (k, d) => (k in store ? store[k] : d);
  const GM_setValue = (k, v) => { store[k] = v; };
  const f = new Function('GM_getValue', 'GM_setValue', 'dailyDayKey', "const FLYOUT_DONE_KEY = 'ra_flyout_done_v1';\n" + extractFn('readTriedIds') + '\n' + extractFn('writeTriedIds') + '\n' + extractFn('flyoutDoneToday') + '\n' + extractFn('markFlyoutDone') + '\nreturn { flyoutDoneToday: flyoutDoneToday, markFlyoutDone: markFlyoutDone };')(GM_getValue, GM_setValue, () => '2026-12-23');
  assert.deepEqual(f.flyoutDoneToday(), []);
  f.markFlyoutDone('card-1');
  f.markFlyoutDone('card-1');
  f.markFlyoutDone('card-2');
  f.markFlyoutDone('');
  assert.deepEqual(f.flyoutDoneToday(), ['card-1', 'card-2']);
  store.ra_flyout_done_v1 = JSON.stringify({ day: '2026-12-22', ids: ['old'] });
  assert.deepEqual(f.flyoutDoneToday(), [], 'yesterday list is not used');
});

test('2.64.0: completeDapiOffers refreshes the flyout, calls the flyout report pass and flashes the read points', async () => {
  const store = { ra_dapi_v1: JSON.stringify({ access: 'tok', refresh: 'ref', exp: Date.now() + 3600000 }) };
  const GM_getValue = (k, d) => (k in store ? store[k] : d);
  const GM_setValue = (k, v) => { store[k] = v; };
  const hooks = { flyout: 0, more: 0, daily: 0 };
  const flashes = [];
  const promos = [
    { name: 'Gamification_DailySet_20261217_Child2', attributes: { offerid: 'Gamification_DailySet_20261217_Child2', title: 'Warpspeed quiz', type: 'urlreward', max: '30', progress: '0', complete: 'False' } },
    { name: 'Gamification_DailySet_20261223_Child1', attributes: { offerid: 'Gamification_DailySet_20261223_Child1', title: 'Upcoming live music events', type: 'urlreward', max: '10', progress: '0', complete: 'False' } },
    { name: 'ENUS_readarticle3_30points_Default', attributes: { offerid: 'ENUS_readarticle3_30points', title: 'Read and You Shall Be Rewarded', type: 'msnreadearn', max: '30', progress: '12', complete: 'False' } }
  ];
  const GM_xmlhttpRequest = (o) => {
    if (o.url.includes('dapi/me?')) return setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify({ code: 0, response: { balance: 11000, profile: { attributes: { country: 'us' } }, promotions: promos } }) }), 0);
    if (o.url.includes('dapi/me/activities')) {
      const id = JSON.parse(o.data).attributes.offerid;
      const p = id === 'ENUS_readarticle3_30points' ? 3 : 10;
      return setTimeout(() => o.onload({ status: 200, responseText: JSON.stringify({ code: 0, response: { balance: 11000 + p, activity: { p: p }, isDuplicate: false } }) }), 0);
    }
    return setTimeout(() => o.onerror(), 0);
  };
  const src = [
    "const DAPI_KEY = 'ra_dapi_v1';",
    "const DAPI_TRIED_KEY = 'ra_dapi_tried_v1';",
    "const DAPI_CHECKIN_KEY = 'ra_dapi_checkin_v1';",
    "const DAPI_CLIENT_ID = '0000000040170455';",
    "const DAPI_REDIRECT = 'https://login.live.com/oauth20_desktop.srf';",
    "const DAPI_SCOPE = 'service::prod.rewardsplatform.microsoft.com::MBI_SSL';",
    "const DAPI_AUTH_URL = 'https://login.live.com/oauth20_authorize.srf';",
    "const DAPI_TOKEN_URL = 'https://login.live.com/oauth20_token.srf';",
    "const DAPI_ME_URL = 'https://prod.rewardsplatform.microsoft.com/dapi/me?channel=SAAndroid&options=613';",
    "const DAPI_ACT_URL = 'https://prod.rewardsplatform.microsoft.com/dapi/me/activities';",
    "const DAPI_APPID = 'SAAndroid/34.3.441014006';",
    "const DAPI_UA = 'ua';",
    "const DAPI_CHECKIN_ID = 'Gamification_Sapphire_DailyCheckIn';",
    "const DAPI_READ_ID = 'ENUS_readarticle3_30points';",
    'const DAPI_READ_MAX = 10;',
    'const DAPI_READ_STEP = 3;',
    'const DAPI_READ_PER_PASS = 3;',
    'let dapiBusy = false;',
    'let dapiTriedAt = 0;',
    'let dapiOffUntil = 0;',
    extractFn('flyoutNum'), extractFn('dapiCodeFrom'), extractFn('dapiHeaders'), extractFn('dapiActivityBody'), extractFn('dapiJson'),
    extractFn('dapiPromos'), extractFn('dapiCountry'), extractFn('dapiClaimable'), extractFn('dapiCheckInDue'),
    extractFn('dapiReadOffer'), extractFn('dapiReadLeft'), extractFn('dapiLoad'), extractFn('dapiSave'), extractFn('dapiXhr'), extractFn('dapiToken'), extractFn('dapiMe'),
    extractFn('dapiClaim'), extractFn('dapiUuid'), 'function dapiSleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }', extractFn('completeDapiOffers'),
    'return { completeDapiOffers: completeDapiOffers, getBusy: function () { return dapiBusy; } };'
  ].join('\n');
  const f = new Function('GM_getValue', 'GM_setValue', 'GM_xmlhttpRequest', 'dailyDayKey', 'flashStatus', 'readTriedIds', 'writeTriedIds', 'save', 'render', 'stats', 'setTimeout', 'crypto', 'fetchFlyoutStats', 'completeFlyoutMoreOffers', 'maybeDailySet', src)(
    GM_getValue, GM_setValue, GM_xmlhttpRequest, () => '2026-12-23', (t) => flashes.push(t), () => [], () => {}, () => {}, () => {}, {}, (fn) => fn(), { randomUUID: () => 'id-1' },
    () => { hooks.flyout += 1; }, () => { hooks.more += 1; }, () => { hooks.daily += 1; }
  );
  assert.equal(await f.completeDapiOffers(true), true);
  assert.equal(hooks.flyout, 1, 'the flyout is refreshed right after the claims');
  assert.equal(hooks.more, 1, 'the flyout report pass runs after the app pass');
  assert.equal(hooks.daily, 0, 'the app pass does not run the Daily set check');
  assert.equal(flashes.some((t) => /Read to earn \+9 pts/.test(t)), true, 'the read points are flashed');
  assert.equal(flashes.some((t) => /Daily set done: Warpspeed quiz \+10 pts/.test(t)), true, 'the old quiz is claimed');
  assert.equal(flashes.some((t) => /Daily set done: Upcoming live music events/.test(t)), false, 'today\'s Daily set card is not claimed by the app');
  assert.equal(f.getBusy(), false);
});

test('2.89.1: maybeDailySet does not wait for the app pass', () => {
  const src = extractFn('maybeDailySet');
  assert.equal(/dapiBusy/.test(src), false, 'no dapiBusy guard in maybeDailySet');
  const make = (busy) => {
    const calls = { open: 0 };
    const state = { autoDaily: true, autoPaused: false, workTab: false, running: false, paused: '', dailyOnly: false, workTabPing: 0, dailyOnlyAt: 0 };
    const stats = { dailySetDone: 0, dailySetMax: 3, dailySetPointsLeft: 30 };
    const fn = new Function('state', 'stats', 'dapiBusy', 'document', 'onRewardsHost', 'isBingHost', 'dailySetToday', 'dailySetCount', 'dailySetCollect', 'dailySetExpand', 'onDashboardPage', 'openWorkTab', 'save', 'render', 'GM_setValue', 'ROOT_KEY', 'dailyDayKey', 'dailyCheckAt', 'Date', src + '\nreturn maybeDailySet;')(
      state, stats, busy, {}, () => true, () => false, () => ({ finished: false, done: [], tries: {} }), () => null, () => [{ id: 'c1', title: 'Card' }], () => false, () => true, () => { calls.open += 1; return true; }, () => {}, () => {}, () => {}, 'ra_state', () => '2026-12-23', 0, Date
    );
    fn();
    return calls.open;
  };
  assert.equal(make(true), 1, 'the app pass does not block the Daily set worker');
  assert.equal(make(false), 1, 'no app pass: the worker opens as before');
});

test('2.89.1: streakSummary shows the days done for the check-in partners', () => {
  const code = [
    extractFn('streakLabel'),
    extractFn('checkInLabel'),
    extractFn('streakSummary'),
    'return streakSummary;'
  ].join('\n');
  const streakSummary = new Function(code)();
  const checkIn = [
    { key: 'bing', label: 'Search with Bing (1/1)', done: true, step: 2, total: 7, prize: 100, enabled: true },
    { key: 'dset', label: 'Daily Set (0/3 activities)', done: false, step: 6, total: 7, prize: 100, enabled: true },
    { key: 'edge', label: 'Browse with Edge (0/30 min)', done: false, step: 1, total: 7, prize: 120, enabled: true },
    { key: 'sapphire', label: 'Check in to Bing App', done: false, step: 0, total: 7, prize: 50, enabled: true }
  ];
  const sum = streakSummary([], checkIn);
  assert.equal(sum.items[0].text, 'search 2/7', 'done: the step is the day done');
  assert.equal(sum.items[1].text, 'daily set 5/7', 'open: step 6 means 5 days done');
  assert.equal(sum.items[2].text, 'edge 0/7', 'open: step 1 means 0 days done');
  assert.equal(sum.items[3].text, 'app 0/7');
  assert.equal(sum.text, '✓ search 2/7 · ○ daily set 5/7 · ○ edge 0/7 · ○ app 0/7');
});

test('2.89.1: goalsForDisplay shows the Daily Set Streak goal from the check-in partner', () => {
  const goalsForDisplay = new Function(extractFn('goalsForDisplay') + '\nreturn goalsForDisplay;')();
  const list = goalsForDisplay({
    dailySetDone: 3, dailySetMax: 3,
    checkIn: [
      { key: 'dset', label: 'Daily Set (0/3 activities)', done: false, step: 6, total: 7, prize: 100, enabled: true },
      { key: 'bing', label: 'Search with Bing (1/1)', done: true, step: 2, total: 7, prize: 100, enabled: true }
    ]
  });
  const daily = list.find((g) => g.id === 'daily-set');
  assert.equal(daily.points, null, 'the Daily set goal does not take the streak prize');
  const streak = list.find((g) => g.title === 'Daily Set Streak');
  assert.ok(streak, 'the Daily Set Streak goal is in the list');
  assert.equal(streak.group, 'Streaks');
  assert.deepEqual(streak.progress, { done: 5, max: 7 });
  assert.equal(streak.points, 100);
  assert.equal(streak.status, 'pending');
});

test('2.89.1: version pins and wiring', () => {
  assert.match(source, /@version\s+2\.89\.1/);
  assert.match(source, /const VERSION = '2\.89\.1';/);
  assert.equal(/function dapiUtcYmd\(\)/.test(source), false, 'dapiUtcYmd is gone');
  assert.match(source, /if \(dm && \(!today \|\| dm\[1\] >= today\)\) return;/);
  assert.match(source, /const todayYmd = day\.replace\(\/-\/g, ''\);/);
  assert.match(source, /if \(\/HVA\/i\.test\(id\)\) return;/);
  assert.match(source, /dset: 'Daily Set Streak'/);
  assert.match(source, /const days = done \? step : Math\.max\(0, step - 1\);/);
  assert.match(source, /if \(readGained > 0\) \{ try \{ flashStatus\('Read to earn \+' \+ readGained \+ ' pts'\); \} catch \(e\) \{ \/\* optional \*\/ \} \}/);
  assert.match(source, /function flyoutMoreOffers\(promos, morePromos\)/);
  assert.match(source, /function flyoutReportCtx\(data\)/);
  assert.match(source, /function flyoutCardReport\(entry, ctx\)/);
  assert.match(source, /async function completeFlyoutMoreOffers\(force\)/);
  assert.match(source, /const FLYOUT_TRIED_KEY = 'ra_flyout_tried_v1';/);
  assert.match(source, /const FLYOUT_DONE_KEY = 'ra_flyout_done_v1';/);
  assert.match(source, /function flyoutDoneToday\(\) \{ return readTriedIds\(FLYOUT_DONE_KEY\); \}/);
  assert.match(source, /if \(Array\.isArray\(out\.moreOffers\) && typeof flyoutDoneToday === 'function'\)/);
  assert.match(source, /if \(typeof markFlyoutDone === 'function'\) markFlyoutDone\(o\.offerId\);/);
  assert.match(source, /const moreList = data\.flyoutResult && Array\.isArray\(data\.flyoutResult\.morePromotions\) \? data\.flyoutResult\.morePromotions : null;/);
  assert.match(source, /if \(typeof flyoutReportCtx === 'function'\) flyoutCtx = flyoutReportCtx\(data\);/);
  assert.match(source, /if \(typeof completeFlyoutMoreOffers === 'function'\) completeFlyoutMoreOffers\(false\);/);
  assert.match(source, /if \(typeof fetchFlyoutStats === 'function'\) fetchFlyoutStats\(true\);/);
  assert.match(source, /for \(let i = 0; i < open\.length && i < 16; i \+= 1\)/);
  assert.match(source, /const label = \/\^Gamification_DailySet_\/i\.test\(o\.offerId\) \? 'Daily set done: ' : \(o\.type === 'sapphire' \? 'App bonus done: ' : 'Keep earning done: '\);/);
});
