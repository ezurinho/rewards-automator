'use strict';

// 2.97.0 checks (no browser, no network):
// 1) punchWaitNow includes the saved app quest wait (with its quest id), and
//    the earlier of the two waits wins;
// 2) the app quest wait keeps its quest id across a rewrite and another day
//    is ignored;
// 3) questStepsFromOffers / questStepsNow keep the steps of a quest page and
//    pick the next step (open first, else the first locked one);
// 4) goalsForDisplay attaches the next step to the quest goal with that id;
// 5) flyoutProtection keeps the flyout promo hash when the account can turn
//    streak protection on (not used up), and drops it when used up or off;
// 6) maybeEnableStreakProtection reports the promo once per Bing day only
//    when the toggle is off and the account is eligible;
// 7) version pins and wiring.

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

const hashOf = (c) => c.repeat(64);
const flightHtml = (objs) => '<script>self.__next_f.push([1,' + JSON.stringify(JSON.stringify(objs)) + '])</script>';

const makeClock = (start) => {
  const RealDate = Date;
  let now = start;
  class FakeDate extends RealDate {
    constructor(...args) { if (args.length) super(...args); else super(now); }
    static now() { return now; }
  }
  return { Date: FakeDate, set: (t) => { now = t; }, add: (ms) => { now += ms; } };
};

test('2.97.0: punchWaitNow includes the app quest wait and the earlier wait wins', () => {
  const clock = makeClock(1798040000000);
  const store = {};
  const now = clock.Date.now();
  store.ra_punch_wait_v1 = JSON.stringify({ day: '2026-12-23', at: { a: now + 60000, weekly: now + 30 * 60000 } });
  store.ra_appquest_wait_v1 = JSON.stringify({ day: '2026-12-23', at: now + 15 * 60000, id: 'weekly' });
  const code = [
    'const PUNCH_WAIT_KEY = "ra_punch_wait_v1";',
    'const APP_QUEST_WAIT_KEY = "ra_appquest_wait_v1";',
    'const GM_getValue = deps.get;',
    'const dailyDayKey = () => deps.day || "2026-12-23";',
    extractFn('readPunchWait'),
    extractFn('readAppQuestWait'),
    extractFn('readAppQuestWaitId'),
    extractFn('punchWaitNow'),
    'return { punchWaitNow: punchWaitNow };'
  ].join('\n');
  const fns = new Function('deps', 'Date', code)({ get: (k, d) => (k in store ? store[k] : d), day: '2026-12-23' }, clock.Date);
  const out = fns.punchWaitNow();
  assert.equal(out.a, now + 60000, 'the punch wait stays');
  assert.equal(out.weekly, now + 15 * 60000, 'the app quest wait joins the map and the earlier wait wins');
  store.ra_appquest_wait_v1 = JSON.stringify({ day: '2026-12-23', at: now - 1000, id: 'weekly' });
  assert.equal(fns.punchWaitNow().weekly, now + 30 * 60000, 'a past app wait is ignored, the punch wait stays');
  store.ra_appquest_wait_v1 = JSON.stringify({ day: '2026-12-23', at: now + 15 * 60000 });
  assert.equal(fns.punchWaitNow().weekly, now + 30 * 60000, 'an app wait with no quest id is not shown');
  store.ra_appquest_wait_v1 = JSON.stringify({ day: '2026-12-22', at: now + 15 * 60000, id: 'weekly' });
  assert.equal(fns.punchWaitNow().weekly, now + 30 * 60000, 'an app wait from another day is ignored');
});

test('2.97.0: the app quest wait keeps its quest id and another day is ignored', () => {
  const store = {};
  const code = [
    'const APP_QUEST_WAIT_KEY = "ra_appquest_wait_v1";',
    'const GM_getValue = deps.get;',
    'const GM_setValue = deps.set;',
    'const dailyDayKey = () => deps.day || "2026-12-23";',
    extractFn('readAppQuestWait'),
    extractFn('writeAppQuestWait'),
    extractFn('readAppQuestWaitId'),
    extractFn('writeAppQuestWaitId'),
    'return { readAppQuestWait: readAppQuestWait, writeAppQuestWait: writeAppQuestWait, readAppQuestWaitId: readAppQuestWaitId, writeAppQuestWaitId: writeAppQuestWaitId };'
  ].join('\n');
  const deps = { get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; }, day: '2026-12-23' };
  const fns = new Function('deps', code)(deps);
  fns.writeAppQuestWaitId('WW_pcparent_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard');
  fns.writeAppQuestWait(1798040000000 + 15 * 60000);
  const rec = JSON.parse(store.ra_appquest_wait_v1);
  assert.equal(rec.id, 'WW_pcparent_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard', 'the quest id is kept');
  assert.equal(rec.at, 1798040000000 + 15 * 60000);
  assert.equal(fns.readAppQuestWait(), 1798040000000 + 15 * 60000);
  assert.equal(fns.readAppQuestWaitId(), 'WW_pcparent_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard');
  fns.writeAppQuestWait(0);
  assert.equal(JSON.parse(store.ra_appquest_wait_v1).id, 'WW_pcparent_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard', 'clearing the wait keeps the id');
  deps.day = '2026-12-24';
  assert.equal(fns.readAppQuestWait(), 0, 'another day: no wait');
  assert.equal(fns.readAppQuestWaitId(), '', 'another day: no quest id');
});

test('2.97.0: questStepsFromOffers and questStepsNow keep the steps and pick the next one', () => {
  const code = [
    'const QUEST_STEPS_KEY = "ra_quest_steps_v1";',
    'const GM_getValue = deps.get;',
    'const GM_setValue = deps.set;',
    'const dailyDayKey = () => deps.day || "2026-12-23";',
    extractFn('flightText'),
    extractFn('normalizeOfferDate'),
    extractFn('parseOffersRsc'),
    extractFn('stepTitle'),
    extractFn('questStepsFromOffers'),
    extractFn('readQuestSteps'),
    extractFn('writeQuestSteps'),
    extractFn('noteQuestSteps'),
    extractFn('questStepsNow'),
    'return { parseOffersRsc: parseOffersRsc, questStepsFromOffers: questStepsFromOffers, noteQuestSteps: noteQuestSteps, questStepsNow: questStepsNow };'
  ].join('\n');
  const store = {};
  const deps = { get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; }, day: '2026-12-23' };
  const fns = new Function('deps', 'normalizeOfferDate', code)(deps, () => '');
  const html = flightHtml({
    a: { ariaLabel: 'Search on Bing, Love it live? Get tickets in time...', hash: hashOf('1'), isCompleted: false, isLocked: false, offerId: 'WW_evergreen_pcchild2_Spotify_punchcard' },
    b: { ariaLabel: 'Ask away, What\'s on your mind?', hash: hashOf('2'), isCompleted: false, isLocked: true, offerId: 'WW_evergreen_pcchild3_Spotify_punchcard' },
    c: { ariaLabel: 'Search best-selling books, Test your taste', hash: hashOf('3'), isCompleted: true, isLocked: false, offerId: 'WW_evergreen_pcchild4_Spotify_punchcard' }
  });
  const steps = fns.questStepsFromOffers(fns.parseOffersRsc(html));
  assert.equal(steps.length, 3);
  assert.deepEqual(steps.map((s) => s.status), ['open', 'locked', 'done']);
  assert.equal(steps[0].title, 'Love it live? Get tickets in time...', 'the step name comes from the ariaLabel');
  assert.equal(steps[1].title, 'What\'s on your mind?');
  fns.noteQuestSteps('WW_evergreen_pcparent_Spotify_punchcard', steps);
  const now = fns.questStepsNow();
  const info = now.WW_evergreen_pcparent_Spotify_punchcard;
  assert.deepEqual(info, { done: 1, open: 1, locked: 1, next: 'Love it live? Get tickets in time...' }, 'an open step is the next one');
  const lockedOnly = fns.questStepsFromOffers(fns.parseOffersRsc(flightHtml({
    a: { ariaLabel: 'Rewards App exclusive, Secrets of the Arctic', hash: hashOf('4'), isCompleted: false, isLocked: true, offerId: 'WW_pcchild6_urlreward_Thursday_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard' }
  })));
  fns.noteQuestSteps('WW_pcparent_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard', lockedOnly);
  assert.equal(fns.questStepsNow().WW_pcparent_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard.next, 'Secrets of the Arctic', 'no open step: the first locked step is the next one');
  deps.day = '2026-12-24';
  assert.deepEqual(fns.questStepsNow(), {}, 'steps from another Bing day are ignored');
});

test('2.97.0: goalsForDisplay attaches the next step to the quest goal', () => {
  const code = [
    'const POINTS_PER_SEARCH = 5;',
    extractFn('fmtPts'),
    extractFn('pointsPerSearchOf'),
    extractFn('searchesLeft'),
    extractFn('goalsForDisplay'),
    'return { goalsForDisplay: goalsForDisplay };'
  ].join('\n');
  const fns = new Function(code)();
  const st = {
    desktop: 200, desktopMax: 200, dailySetDone: 3, dailySetMax: 3, claimable: 0,
    goals: [
      { id: 'earn-nitro', title: "It's on us: 3-month trial of Discord Nitro", points: null, progress: { done: 2, max: 4 }, status: 'pending', group: 'Quests', offerId: 'WW_pcparent_DiscordNitro3M_punchcard' },
      { id: 'earn-december', title: 'December trends to explore', points: 50, progress: { done: 1, max: 5 }, status: 'pending', group: 'Quests', offerId: 'ENWW_pcparent_FY27_BingMonthlyPC_Dec_punchcard' },
      { id: 'earn-hiphop', title: 'The roots of hip hop', points: 15, progress: null, status: 'done', group: 'Keep earning' }
    ],
    questSteps: {
      WW_pcparent_DiscordNitro3M_punchcard: { done: 1, open: 1, locked: 1, next: 'Search on Bing on 5 of 7 days' }
    }
  };
  const list = fns.goalsForDisplay(st);
  const nitro = list.find((g) => /Discord Nitro/.test(g.title));
  assert.equal(nitro.nextStep, 'Search on Bing on 5 of 7 days', 'the next step is attached to the quest goal');
  assert.deepEqual(nitro.stepCounts, { done: 1, open: 1, locked: 1 });
  const monthly = list.find((g) => /December trends/.test(g.title));
  assert.equal(monthly.nextStep, undefined, 'a quest with no steps read has no next step');
  const hip = list.find((g) => /roots of hip hop/.test(g.title));
  assert.equal(hip.nextStep, undefined, 'a goal with no quest id has no next step');
  const none = fns.goalsForDisplay(Object.assign({}, st, { questSteps: null }));
  assert.equal(none.find((g) => /Discord Nitro/.test(g.title)).nextStep, undefined, 'no steps map: no next step');
});

test('2.97.0: flyoutProtection keeps the promo hash only when the account can turn protection on', () => {
  const code = [
    extractFn('flyoutNum'),
    extractFn('flyoutTrue'),
    extractFn('flyoutProtection'),
    'return { flyoutProtection: flyoutProtection };'
  ].join('\n');
  const fns = new Function(code)();
  const eligible = [{
    name: 'StreakProtection_Activities_Promotion',
    hash: hashOf('a'),
    activityType: 'streakprotection',
    attributes: { type: 'StreakProtection', streakProtectionStatus: 'False', remainingDays: '0', streakCount: '110', isTodayStreakComplete: 'True', isStreakProtectionOnEligible: 'True' }
  }];
  const out = fns.flyoutProtection(eligible);
  assert.equal(out.on, false);
  assert.equal(out.eligible, true, 'the account can turn the toggle on');
  assert.equal(out.offerId, 'StreakProtection_Activities_Promotion');
  assert.equal(out.hash, hashOf('a'));
  assert.equal(out.activityType, 'streakprotection');
  const usedUp = fns.flyoutProtection(eligible.concat([{ name: 'HVA_StreakProtectionUsedUp', attributes: { type: 'urlreward', max: '0' } }]));
  assert.equal(usedUp.usedUp, true);
  assert.equal(usedUp.eligible, undefined, 'used up: no auto turn on');
  assert.equal(usedUp.hash, undefined);
  const notEligible = fns.flyoutProtection([{ name: 'StreakProtection_Activities_Promotion', hash: hashOf('b'), attributes: { type: 'StreakProtection', streakProtectionStatus: 'False', remainingDays: '0', isStreakProtectionOnEligible: 'False' } }]);
  assert.equal(notEligible.eligible, undefined, 'not eligible: no auto turn on');
  const on = fns.flyoutProtection([{ attributes: { type: 'StreakProtection', streakProtectionStatus: 'True', remainingDays: '14', streakCount: '105', isTodayStreakComplete: 'False' } }]);
  assert.deepEqual(on, { days: 14, streak: 105, todayDone: false }, 'the on state is unchanged');
});

test('2.97.0: maybeEnableStreakProtection reports the promo once per Bing day when eligible', async () => {
  const code = [
    'const PROTECT_TRIED_KEY = "ra_protect_tried_v1";',
    'let protectBusy = false;',
    'const stats = deps.stats;',
    'const flyoutCtx = { channel: "BingFlyout", partnerId: "BingRewards", userId: "u1" };',
    'const readTriedIds = (k) => deps.tried.slice();',
    'const writeTriedIds = (k, ids) => { deps.tried = ids.slice(); };',
    'const reportFlyoutActivity = (win, entry, ctx) => deps.report(entry, ctx);',
    'const flashStatus = (t) => { deps.flashes.push(t); };',
    'const fetchFlyoutStats = (f) => { deps.refreshes += 1; };',
    extractFn('protectEligible'),
    extractFn('maybeEnableStreakProtection'),
    'return { maybeEnableStreakProtection: maybeEnableStreakProtection, protectEligible: protectEligible };'
  ].join('\n');
  const make = (stats, report) => {
    const deps = { stats: stats, tried: [], flashes: [], refreshes: 0, report: report || (async () => true) };
    const fns = new Function('deps', 'window', code)(deps, {});
    return { fns: fns, deps: deps };
  };
  const prot = { on: false, eligible: true, offerId: 'StreakProtection_Activities_Promotion', hash: hashOf('a'), activityType: 'streakprotection' };
  const calls = [];
  const run = make({ streakProtection: prot }, async (entry, ctx) => { calls.push({ entry: entry, ctx: ctx }); return true; });
  assert.equal(run.fns.protectEligible({ streakProtection: prot }), true);
  assert.equal(run.fns.protectEligible({ streakProtection: { on: false, eligible: true, usedUp: true, offerId: 'x', hash: 'h' } }), false, 'used up is never eligible');
  assert.equal(run.fns.protectEligible({ streakProtection: { on: true, eligible: true, offerId: 'x', hash: 'h' } }), false, 'already on is not eligible');
  assert.equal(run.fns.protectEligible({ streakProtection: { on: false, eligible: true, offerId: 'x' } }), false, 'no hash: not eligible');
  const ok = await run.fns.maybeEnableStreakProtection();
  assert.equal(ok, true, 'the report is sent');
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].entry, { offerId: 'StreakProtection_Activities_Promotion', hash: hashOf('a'), activityType: 'streakprotection' });
  assert.equal(calls[0].ctx.userId, 'u1');
  assert.deepEqual(run.deps.tried, ['protect'], 'the day is marked');
  assert.deepEqual(run.deps.flashes, ['Streak protection is on']);
  assert.equal(run.deps.refreshes, 1, 'the flyout is read again');
  const again = await run.fns.maybeEnableStreakProtection();
  assert.equal(again, false, 'once per Bing day');
  assert.equal(calls.length, 1);
  const used = make({ streakProtection: Object.assign({}, prot, { usedUp: true }) });
  assert.equal(await used.fns.maybeEnableStreakProtection(), false, 'used up: nothing sent');
  const on = make({ streakProtection: { on: true, days: 14 } });
  assert.equal(await on.fns.maybeEnableStreakProtection(), false, 'already on: nothing sent');
  const fail = make({ streakProtection: prot }, async () => false);
  assert.equal(await fail.fns.maybeEnableStreakProtection(), false, 'a failed report is not marked');
  assert.deepEqual(fail.deps.tried, []);
  assert.deepEqual(fail.deps.flashes, []);
});

test('2.97.0: exploreBgSearch sends the search page report rounds in the background', async () => {
  const code = [
    extractFn('exploreSearchUrl'),
    extractFn('explorePageInfo'),
    extractFn('exploreGet'),
    extractFn('explorePost'),
    extractFn('exploreBgSearch'),
    'return { exploreSearchUrl: exploreSearchUrl, explorePageInfo: explorePageInfo, exploreBgSearch: exploreBgSearch };'
  ].join('\n');
  const calls = [];
  const html1 = '<script>window._G={IG:"AAAA1111BBBB2222"};window.data_iid = "SERP.5064";window["rw_mqs_cg"] = "news,beautyproducts";</script>';
  const html2 = '<script>window._G={IG:"CCCC3333DDDD4444"};window.data_iid = "SERP.5060";</script>';
  const gm = (o) => {
    calls.push({ method: o.method, url: o.url, data: o.data || '' });
    if (o.method === 'GET' && /panelflyout/.test(o.url)) { o.onload({ status: 200, responseText: '{}' }); return; }
    if (o.method === 'GET') { o.onload({ status: 200, responseText: /rdr=1/.test(o.url) ? html2 : html1 }); return; }
    o.onload({ status: 200, responseText: 'ok' });
  };
  const fns = new Function('GM_xmlhttpRequest', code)(gm);
  assert.equal(fns.exploreSearchUrl('best beauty products', 'IG1', true), 'https://www.bing.com/search?q=best%20beauty%20products&form=QBLH&rdr=1&rdrig=IG1&ra=work');
  assert.equal(fns.exploreSearchUrl('best beauty products'), 'https://www.bing.com/search?q=best%20beauty%20products&form=QBLH');
  assert.deepEqual(fns.explorePageInfo(html1), { ig: 'AAAA1111BBBB2222', iid: 'SERP.5064', cg: 'news,beautyproducts' });
  assert.deepEqual(fns.explorePageInfo(html2), { ig: 'CCCC3333DDDD4444', iid: 'SERP.5060', cg: '' });
  const out = await fns.exploreBgSearch('best beauty products');
  assert.deepEqual(out, { ok: true, ig: 'AAAA1111BBBB2222' }, 'the first page IG is kept for the page fallback');
  assert.equal(calls.length, 6, 'GET page, ncheader, report, GET rdr page, ncheader, report');
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url, 'https://www.bing.com/search?q=best%20beauty%20products&form=QBLH');
  assert.equal(calls[1].method, 'POST');
  assert.match(calls[1].url, /\/rewardsapp\/ncheader\?ver=78994489&IID=SERP\.5054&IG=AAAA1111BBBB2222&ajaxreq=1$/);
  assert.match(calls[2].url, /\/rewardsapp\/reportActivity\?IG=AAAA1111BBBB2222&IID=SERP\.5064&q=best%20beauty%20products&form=QBLH&cg=news%2Cbeautyproducts&ajaxreq=1$/);
  assert.equal(calls[2].data, 'url=' + encodeURIComponent('https://www.bing.com/search?q=best%20beauty%20products&form=QBLH') + '&V=web');
  assert.equal(calls[3].url, 'https://www.bing.com/search?q=best%20beauty%20products&form=QBLH&rdr=1&rdrig=AAAA1111BBBB2222');
  assert.match(calls[4].url, /\/rewardsapp\/ncheader\?ver=78994489&IID=SERP\.5054&IG=CCCC3333DDDD4444&ajaxreq=1$/);
  assert.match(calls[5].url, /\/rewardsapp\/reportActivity\?IG=CCCC3333DDDD4444&IID=SERP\.5060&q=best%20beauty%20products&form=QBLH&rdr=1&rdrig=AAAA1111BBBB2222&cg=news%2Cbeautyproducts&ajaxreq=1$/);
  assert.equal(calls[5].data, 'url=' + encodeURIComponent('https://www.bing.com/search?q=best%20beauty%20products&form=QBLH&rdr=1&rdrig=AAAA1111BBBB2222') + '&V=web');
  const noIg = new Function('GM_xmlhttpRequest', code)((o) => { o.onload({ status: 200, responseText: '<html>no ig</html>' }); });
  assert.deepEqual(await noIg.exploreBgSearch('x'), { ok: false, ig: '' }, 'no IG in the page: no report');
});

test('2.97.0: exploreFlyoutState finds the card and the points', () => {
  const code = [
    extractFn('flyoutNum'),
    extractFn('flyoutTrue'),
    extractFn('flyoutExploreReport'),
    extractFn('exploreFlyoutState'),
    extractFn('exploreCardCredited'),
    'return { exploreFlyoutState: exploreFlyoutState, exploreCardCredited: exploreCardCredited };'
  ].join('\n');
  const fns = new Function(code)();
  const data = {
    userInfo: { balance: 11461 },
    flyoutResult: {
      exploreOnBingPromotions: [
        { name: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', activityType: 'bingredirect', hash: hashOf('a'), attributes: { title: 'Freshen up your routine', complete: 'True', is_unlocked: 'True', isInProgress: 'True', max: '10' } },
        { name: 'ENUS_cruises_exploreonbing_activation_Evergreen', attributes: { title: 'Set sail', complete: 'False', is_unlocked: 'True', max: '10' } }
      ]
    }
  };
  const done = fns.exploreFlyoutState(data, { title: 'Freshen up your routine', offerId: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen' });
  assert.equal(done.card.complete, true);
  assert.equal(done.points, 11461);
  assert.equal(fns.exploreCardCredited(done, 11451), true, 'a complete card is credited');
  const open = fns.exploreFlyoutState(data, { title: 'Set sail' });
  assert.equal(open.card.complete, false);
  assert.equal(fns.exploreCardCredited(open, 11451), true, 'points up also counts');
  assert.equal(fns.exploreCardCredited(open, 11461), false, 'no change: not credited');
  assert.equal(fns.exploreCardCredited(null, 11451), false);
  assert.equal(fns.exploreFlyoutState(null, { title: 'Set sail' }).card, null);
});

const quietHarness = (deps) => {
  const code = [
    extractFn('flyoutNum'),
    extractFn('flyoutTrue'),
    extractFn('flyoutExploreReport'),
    extractFn('exploreSearchUrl'),
    extractFn('explorePageInfo'),
    extractFn('exploreGet'),
    extractFn('explorePost'),
    extractFn('exploreWait'),
    extractFn('exploreBgSearch'),
    extractFn('fetchFlyoutJson'),
    extractFn('exploreFlyoutState'),
    extractFn('exploreCardCredited'),
    'let exploreQuietBusy = false;',
    'let explorePageCheck = null;',
    extractFn('exploreQuietCard'),
    extractFn('maybeExploreQuiet'),
    'return { maybeExploreQuiet: maybeExploreQuiet, exploreQuietCard: exploreQuietCard };'
  ].join('\n');
  const params = ['state', 'stats', 'document', 'location', 'window', 'GM_getValue', 'GM_setValue', 'GM_xmlhttpRequest', 'dailyDayKey', 'dailySetResting', 'onDashboardPage', 'exploreTodo', 'exploreQueryFor', 'exploreReportFor', 'exploreAltFor', 'writeExplore', 'readExplore', 'save', 'render', 'reportFlyoutActivity', 'reportBonusOfferAction', 'discoverReportAction', 'exploreOfferFor', 'fetchFlyoutStats', 'openWorkTab', 'ROOT_KEY', 'setTimeout'];
  const args = [deps.state, deps.stats, deps.document || {}, deps.location || {}, deps.window || {}, deps.get, deps.set, deps.gm, () => '2026-12-23', () => true, () => true, () => deps.todo, () => ({ query: 'best beauty products', key: 'beauty' }), deps.reportFor || (() => null), () => '', deps.writeExplore, deps.readExplore, () => {}, () => {}, deps.report || (async () => true), async () => false, async () => '', () => null, deps.refresh || (() => {}), deps.openWorkTab || (() => true), 'ra_state', (fn) => { fn(); return 0; }];
  return new Function(...params, code)(...args);
};

test('2.97.0: maybeExploreQuiet does the Explore card with background calls and no tab', async () => {
  const store = {};
  const calls = [];
  let flyoutReads = 0;
  const html1 = '<script>window._G={IG:"AAAA1111BBBB2222"};window.data_iid = "SERP.5064";window["rw_mqs_cg"] = "news,beautyproducts";</script>';
  const html2 = '<script>window._G={IG:"CCCC3333DDDD4444"};window.data_iid = "SERP.5060";</script>';
  const flyout = (complete, balance) => JSON.stringify({ userInfo: { balance: balance }, flyoutResult: { exploreOnBingPromotions: [{ name: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', activityType: 'bingredirect', hash: hashOf('a'), attributes: { title: 'Freshen up your routine', complete: complete ? 'True' : 'False', is_unlocked: 'True', isInProgress: 'True', max: '10' } }] } });
  const gm = (o) => {
    calls.push({ method: o.method, url: o.url, data: o.data || '' });
    if (o.method === 'GET' && /panelflyout/.test(o.url)) { flyoutReads += 1; o.onload({ status: 200, responseText: flyout(true, 11461) }); return; }
    if (o.method === 'GET') { o.onload({ status: 200, responseText: /rdr=1/.test(o.url) ? html2 : html1 }); return; }
    o.onload({ status: 200, responseText: 'ok' });
  };
  const reports = [];
  const deps = {
    state: { dailyOnly: false, dailyOnlyAt: 0, workTabPing: 0 },
    stats: { points: 11451, exploreReport: { channel: 'BingFlyout', partnerId: 'BingRewards', userId: 'u1', cards: [{ offerId: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', title: 'Freshen up your routine', hash: hashOf('a'), unlocked: true, complete: false, points: 10 }] } },
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; },
    gm: gm,
    todo: { ex: { day: '2026-12-23', done: [], tried: [], current: null }, cards: [], todo: [{ id: 'freshen-up-your-routine', title: 'Freshen up your routine', desc: 'Search on Bing for your next beauty product', href: 'https://www.bing.com/?rwAutoFlyout=exb' }] },
    reportFor: () => ({ offerId: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', title: 'Freshen up your routine', hash: hashOf('a'), activityType: 'bingredirect', unlocked: true, complete: false }),
    report: async (w, entry, rep) => { reports.push({ entry: entry, rep: rep }); return true; },
    writeExplore: (ex) => { store.ra_explore_v1 = JSON.stringify(ex); },
    readExplore: () => JSON.parse(store.ra_explore_v1 || 'null') || { day: '2026-12-23', done: [], tried: [], current: null },
    refresh: () => { deps.refreshed += 1; },
    openWorkTab: () => { deps.opened += 1; return true; },
    refreshed: 0,
    opened: 0
  };
  const fns = quietHarness(deps);
  assert.equal(fns.maybeExploreQuiet(1000), true, 'the quiet path handles the card');
  let ex = deps.readExplore();
  assert.equal(ex.current.stage, 'bg', 'the card starts in the background stage');
  assert.equal(ex.current.query, 'best beauty products');
  assert.equal(ex.current.offerId, 'ENUS_beautyproducts_exploreonbing_activation_Evergreen');
  await new Promise((res) => setTimeout(res, 30));
  assert.equal(reports.length, 1, 'the flyout report starts the card');
  assert.equal(reports[0].entry.hash, hashOf('a'));
  const posts = calls.filter((c) => c.method === 'POST');
  assert.equal(posts.length, 4, 'two ncheader and two reportActivity calls');
  assert.ok(posts.some((c) => /reportActivity\?IG=AAAA1111BBBB2222&IID=SERP\.5064&q=best%20beauty%20products&form=QBLH&cg=news%2Cbeautyproducts/.test(c.url)), 'the first report carries the page category list');
  assert.ok(posts.some((c) => /reportActivity\?IG=CCCC3333DDDD4444&IID=SERP\.5060&q=best%20beauty%20products&form=QBLH&rdr=1&rdrig=AAAA1111BBBB2222&cg=news%2Cbeautyproducts/.test(c.url)), 'the rdr report carries rdrig and the category list');
  assert.ok(flyoutReads >= 1, 'the flyout JSON is read in the background');
  ex = deps.readExplore();
  assert.equal(ex.current, null, 'the card is done');
  assert.deepEqual(ex.done, ['freshen-up-your-routine']);
  assert.deepEqual(ex.tried, []);
  assert.equal(deps.opened, 0, 'no worker tab and no navigation');
  assert.equal(deps.refreshed, 1, 'the flyout numbers are read again');
  assert.equal(deps.state.dailyOnly, false);
});

test('2.97.0: maybeExploreQuiet opens the search page once when the background calls do not credit', async () => {
  const store = {};
  const calls = [];
  const html1 = '<script>window._G={IG:"AAAA1111BBBB2222"};window.data_iid = "SERP.5064";window["rw_mqs_cg"] = "news,beautyproducts";</script>';
  const html2 = '<script>window._G={IG:"CCCC3333DDDD4444"};window.data_iid = "SERP.5060";</script>';
  const flyout = JSON.stringify({ userInfo: { balance: 11451 }, flyoutResult: { exploreOnBingPromotions: [{ name: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', attributes: { title: 'Freshen up your routine', complete: 'False', is_unlocked: 'True', isInProgress: 'True', max: '10' } }] } });
  const gm = (o) => {
    calls.push({ method: o.method, url: o.url });
    if (o.method === 'GET' && /panelflyout/.test(o.url)) { o.onload({ status: 200, responseText: flyout }); return; }
    if (o.method === 'GET') { o.onload({ status: 200, responseText: /rdr=1/.test(o.url) ? html2 : html1 }); return; }
    o.onload({ status: 200, responseText: 'ok' });
  };
  const opened = [];
  const deps = {
    state: { dailyOnly: false, dailyOnlyAt: 0, workTabPing: 0 },
    stats: { points: 11451, exploreReport: { channel: 'BingFlyout', partnerId: 'BingRewards', userId: 'u1', cards: [{ offerId: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', title: 'Freshen up your routine', hash: hashOf('a'), unlocked: true, complete: false, points: 10 }] } },
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; },
    gm: gm,
    todo: { ex: { day: '2026-12-23', done: [], tried: [], current: null }, cards: [], todo: [{ id: 'freshen-up-your-routine', title: 'Freshen up your routine', desc: 'Search on Bing for your next beauty product', href: 'https://www.bing.com/?rwAutoFlyout=exb' }] },
    reportFor: () => ({ offerId: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', title: 'Freshen up your routine', hash: hashOf('a'), activityType: 'bingredirect', unlocked: true, complete: false }),
    writeExplore: (ex) => { store.ra_explore_v1 = JSON.stringify(ex); },
    readExplore: () => JSON.parse(store.ra_explore_v1 || 'null') || { day: '2026-12-23', done: [], tried: [], current: null },
    openWorkTab: (force, url) => { opened.push({ force: force, url: url }); return true; }
  };
  const fns = quietHarness(deps);
  assert.equal(fns.maybeExploreQuiet(1000), true);
  await new Promise((res) => setTimeout(res, 30));
  const ex = deps.readExplore();
  assert.equal(ex.current.stage, 'page', 'the card waits for the search page');
  assert.equal(ex.current.ig, 'AAAA1111BBBB2222', 'the first page IG is saved for the rdr URL');
  assert.equal(opened.length, 1, 'one worker tab, one navigation');
  assert.equal(opened[0].force, true);
  assert.equal(opened[0].url, 'https://www.bing.com/search?q=best%20beauty%20products&form=QBLH&rdr=1&rdrig=AAAA1111BBBB2222&ra=work', 'the worker opens the search page directly, never /earn');
  assert.equal(deps.state.dailyOnly, true);
  assert.ok(deps.state.workTabPing > 0);
  assert.deepEqual(ex.done, []);
  assert.deepEqual(ex.tried, []);
});

test('2.97.0: tickExplore page stage waits, checks the flyout JSON and closes the worker', async () => {
  const store = {};
  const loc = { href: 'https://www.bing.com/search?q=best%20beauty%20products&form=QBLH&ra=work', pathname: '/search', assign: (u) => { loc.last = u; } };
  const state = { workTab: true, running: false };
  let results = false;
  let flyoutComplete = true;
  let shut = 0;
  const html = '<script>window._G={IG:"AAAA1111BBBB2222"};window.data_iid = "SERP.5064";window["rw_mqs_cg"] = "news,beautyproducts";</script>';
  const flyout = () => JSON.stringify({ userInfo: { balance: flyoutComplete ? 11461 : 11451 }, flyoutResult: { exploreOnBingPromotions: [{ name: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', attributes: { title: 'Freshen up your routine', complete: flyoutComplete ? 'True' : 'False', is_unlocked: 'True', isInProgress: 'True', max: '10' } }] } });
  const gm = (o) => {
    if (o.method === 'GET' && /panelflyout/.test(o.url)) { o.onload({ status: 200, responseText: flyout() }); return; }
    if (o.method === 'GET') { o.onload({ status: 200, responseText: html }); return; }
    o.onload({ status: 200, responseText: 'ok' });
  };
  const code = [
    source.match(/const EXPLORE_KEY = 'ra_explore_v1';/)[0],
    source.match(/const EXPLORE_RULES = \[[\s\S]*?\n    \];/)[0],
    extractFn('flyoutNum'),
    extractFn('flyoutTrue'),
    extractFn('flyoutExploreReport'),
    extractFn('exploreSearchUrl'),
    extractFn('explorePageInfo'),
    extractFn('exploreGet'),
    extractFn('explorePost'),
    extractFn('exploreWait'),
    extractFn('exploreBgSearch'),
    extractFn('fetchFlyoutJson'),
    extractFn('exploreFlyoutState'),
    extractFn('exploreCardCredited'),
    'let explorePageCheck = null;',
    extractFn('exploreQueryFor'),
    extractFn('exploreAltFor'),
    extractFn('exploreCardInfo'),
    extractFn('exploreCardsFrom'),
    extractFn('readExplore'),
    extractFn('writeExplore'),
    extractFn('exploreTodo'),
    extractFn('dailySetResting'),
    extractFn('exploreOfferFor'),
    extractFn('exploreReportFor'),
    extractFn('exploreHome'),
    'let exploreActivate = null;',
    extractFn('tickExplore'),
    'return { tickExplore: tickExplore, readExplore: readExplore, writeExplore: writeExplore };'
  ].join('\n');
  const params = ['state', 'location', 'document', 'stats', 'GM_getValue', 'GM_setValue', 'GM_xmlhttpRequest', 'dailyDayKey', 'dailySetToday', 'dailySetCollect', 'onDashboardPage', 'searchInfo', 'hasResults', 'rewardsBase', 'save', 'render', 'window', 'exploreReportFor', 'reportFlyoutActivity', 'reportBonusOfferAction', 'discoverReportAction', 'shutdownWorker', 'setTimeout'];
  const args = [state, loc, { querySelectorAll: () => [], readyState: 'complete' }, { points: 11451 }, (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, gm, () => '2026-12-23', () => ({ finished: true, giveUpAt: 0, current: null }), () => [], () => false, () => ({ q: 'best beauty products' }), () => results, () => 'https://rewards.bing.com', () => {}, () => {}, {}, null, async () => true, async () => false, async () => '', () => { shut += 1; }, (fn) => { fn(); return 0; }];
  const fn = new Function(...params, code)(...args);
  fn.writeExplore({ day: '2026-12-23', done: [], tried: [], current: { id: 'freshen-up-your-routine', title: 'Freshen up your routine', offerId: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', query: 'best beauty products', key: 'beauty', alt: '', retried: false, ig: 'AAAA1111BBBB2222', at: 1000, stage: 'page', beforePoints: 11451 } });
  assert.equal(fn.tickExplore(2000), true, 'waits for the results');
  assert.equal(fn.tickExplore(5000), true, 'results are in but the page still reports');
  results = true;
  assert.equal(fn.tickExplore(7000), true, 'after 6 s: check the flyout JSON in the background');
  await new Promise((res) => setTimeout(res, 20));
  assert.equal(fn.tickExplore(8000), true, 'the check is done: mark the card done');
  const ex = fn.readExplore();
  assert.equal(ex.current, null);
  assert.deepEqual(ex.done, ['freshen-up-your-routine']);
  assert.deepEqual(ex.tried, []);
  assert.equal(shut, 1, 'the worker tab closes itself');
  assert.equal(loc.last, undefined, 'no navigation at all on the page stage');
  assert.equal(fn.tickExplore(9000), false, 'nothing left: no loop');

  // The card stays open: the second term is tried once, then the card is tried.
  shut = 0;
  flyoutComplete = false;
  results = true;
  fn.writeExplore({ day: '2026-12-23', done: [], tried: [], current: { id: 'learn-song-lyrics', title: 'Learn song lyrics', offerId: 'ENUS_lyrics_exploreonbing_activation_Evergreen', query: 'lyrics of Shape of You', key: 'lyrics', alt: 'Bing Lyrics Shape of You', retried: false, ig: '', at: 1000, stage: 'page', beforePoints: 11451 } });
  assert.equal(fn.tickExplore(7000), true, 'start the check');
  await new Promise((res) => setTimeout(res, 20));
  assert.equal(fn.tickExplore(8000), true, 'not credited: try the second term');
  let cur = fn.readExplore().current;
  assert.equal(cur.query, 'Bing Lyrics Shape of You');
  assert.equal(cur.retried, true);
  assert.equal(cur.stage, 'page');
  assert.equal(loc.last, 'https://www.bing.com/search?q=Bing%20Lyrics%20Shape%20of%20You&form=QBLH&ra=work', 'one navigation to the second term');
  assert.equal(fn.tickExplore(9000), true, 'waits on the second search page');
  assert.equal(fn.tickExplore(16000), true, 'start the second check');
  await new Promise((res) => setTimeout(res, 20));
  assert.equal(fn.tickExplore(17000), true, 'still open: mark the card tried');
  const ex2 = fn.readExplore();
  assert.equal(ex2.current, null);
  assert.deepEqual(ex2.tried, ['learn-song-lyrics']);
  assert.deepEqual(ex2.done, []);
  assert.equal(shut, 1, 'the worker tab closes itself');
});

test('2.97.0: maybeExploreCards uses the quiet path before the old worker', () => {
  const code = [
    'const state = { autoDaily: true, autoPaused: false, running: false, workTab: false, paused: "", dailyOnly: false, dailyOnlyAt: 0, workTabPing: 0 };',
    'const t = deps.todo;',
    'const exploreTodo = () => t;',
    'const writeExplore = (v) => { deps.writes.push(v); };',
    'const onDashboardPage = () => true;',
    'const openWorkTab = () => { deps.opened += 1; return true; };',
    'const exploreHome = () => "https://rewards.bing.com/earn?ra=work";',
    'const maybeExploreQuiet = (now) => { deps.quiet += 1; return deps.quietOk; };',
    'const save = () => {}; const render = () => {};',
    'const GM_setValue = () => {};',
    'const ROOT_KEY = "ra_state";',
    extractFn('maybeExploreCards'),
    'return maybeExploreCards;'
  ].join('\n');
  const now = 1000000;
  const deps = { todo: { ex: { current: null }, todo: [{ id: 'x' }] }, writes: [], opened: 0, quiet: 0, quietOk: true };
  const fn = new Function('deps', 'document', code)(deps, {});
  assert.equal(fn(now), true, 'the quiet path handles the card');
  assert.equal(deps.quiet, 1);
  assert.equal(deps.opened, 0, 'no worker tab when the quiet path runs');
  deps.quietOk = false;
  assert.equal(fn(now), true, 'no background calls: the old worker path stays');
  assert.equal(deps.opened, 1);
  deps.todo.todo = [];
  assert.equal(fn(now), false, 'no cards: nothing opens, no loop');
  assert.equal(deps.opened, 1);
});

test('2.97.0: version pins and wiring', () => {
  assert.match(source, /@version\s+2\.97\.0/);
  assert.match(source, /const VERSION = '2\.97\.0';/);
  assert.match(source, /const QUEST_STEPS_KEY = 'ra_quest_steps_v1';/);
  assert.match(source, /function readAppQuestWaitId\(day\)/);
  assert.match(source, /function writeAppQuestWaitId\(id, day\)/);
  assert.match(source, /if \(aw > t && aid && \(!out\[aid\] \|\| aw < out\[aid\]\)\) out\[aid\] = aw;/);
  assert.match(source, /function questStepsFromOffers\(offers\)/);
  assert.match(source, /function questStepsFromKids\(kids\)/);
  assert.match(source, /function noteQuestSteps\(parentId, steps\)/);
  assert.match(source, /function questStepsNow\(\)/);
  assert.match(source, /try \{ stats\.questSteps = questStepsNow\(\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
  assert.match(source, /if \(info\.next\) g\.nextStep = String\(info\.next\)\.slice\(0, 80\);/);
  assert.match(source, /g\.nextStep \? el\('span', \{ class: 'gnext', text: 'next: ' \+ g\.nextStep \}\) : null,/);
  assert.match(source, /\.gitem \.gnext\{/);
  assert.match(source, /const PROTECT_TRIED_KEY = 'ra_protect_tried_v1';/);
  assert.match(source, /function protectEligible\(st\)/);
  assert.match(source, /async function maybeEnableStreakProtection\(\)/);
  assert.match(source, /if \(!usedUp && flyoutTrue\(p\.attributes\.isStreakProtectionOnEligible\) && p\.hash\) \{/);
  assert.match(source, /if \(typeof maybeEnableStreakProtection === 'function'\) maybeEnableStreakProtection\(\);/);
  assert.match(source, /function exploreSearchUrl\(query, ig, work\)/);
  assert.match(source, /function explorePageInfo\(html\)/);
  assert.match(source, /async function exploreBgSearch\(query\)/);
  assert.match(source, /function fetchFlyoutJson\(\)/);
  assert.match(source, /function exploreFlyoutState\(data, cur\)/);
  assert.match(source, /function exploreCardCredited\(st, beforePoints\)/);
  assert.match(source, /async function exploreQuietCard\(cur, entry, rep\)/);
  assert.match(source, /function maybeExploreQuiet\(now\)/);
  assert.match(source, /if \(typeof maybeExploreQuiet === 'function' && maybeExploreQuiet\(now\)\) return true;/);
  assert.match(source, /if \(cur && cur\.stage === 'page'\) \{/);
  assert.match(source, /const opened = openWorkTab\(true, exploreSearchUrl\(c\.query, c\.ig, true\)\);/);
  assert.match(source, /if \(typeof shutdownWorker === 'function'\) shutdownWorker\(\);/);
});
