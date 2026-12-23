'use strict';

// 2.56.0 checks (no browser, no network): the Bing flyout endpoint as a live
// stats source, plus stamps, streak protection, streak bonus and the daily
// check-in partners.
// 1) flyout parsers: search progress, Daily set, level_info (today, tier,
//    claimable, level progress), stamps, protection, streak bonus, check-in;
// 2) flyoutStatsFrom and fetchFlyoutStats: merge, catalog, throttle, host;
// 3) streakSummary falls back to the check-in partners; streakExtras builds
//    the stamps, streak bonus and protection chips;
// 4) wiring: refreshStats calls the flyout on Bing pages, the streak row shows
//    the extra chips, the debug line shows the level progress, rollover clears
//    the check-in list.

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
  'return { flyoutNum: flyoutNum, flyoutTrue: flyoutTrue, flyoutSearchProgress: flyoutSearchProgress, flyoutDailySet: flyoutDailySet, flyoutLevel: flyoutLevel, flyoutStamps: flyoutStamps, flyoutProtection: flyoutProtection, flyoutStreakBonus: flyoutStreakBonus, flyoutCheckIn: flyoutCheckIn, flyoutStatsFrom: flyoutStatsFrom };'
].join('\n');

test('2.56.0: flyout search progress and Daily set parsers read the string attributes', () => {
  const fns = new Function(flyoutCode)();
  assert.equal(fns.flyoutNum('65'), 65);
  assert.equal(fns.flyoutNum('abc'), 0);
  assert.equal(fns.flyoutTrue('True'), true);
  assert.equal(fns.flyoutTrue('False'), false);
  assert.deepEqual(fns.flyoutSearchProgress([{ attributes: { type: 'search', progress: '65', max: '200', complete: 'False' } }]), { progress: 65, max: 200, complete: false });
  assert.deepEqual(fns.flyoutSearchProgress([{ attributes: { type: 'search', progress: '200', max: '200', complete: 'True' } }]), { progress: 200, max: 200, complete: true });
  assert.deepEqual(fns.flyoutSearchProgress([{ attributes: { type: 'search', progress: '10', originalmax: '30' } }]), { progress: 10, max: 30, complete: false });
  assert.equal(fns.flyoutSearchProgress([{ attributes: { type: 'search', progress: '0', max: '0' } }]), null);
  assert.equal(fns.flyoutSearchProgress([{ attributes: { type: 'urlreward' } }]), null);
  const promos = [
    { attributes: { daily_set_date: '12/22/2026', complete: 'True', max: '10', title: 'A' } },
    { attributes: { daily_set_date: '12/22/2026', complete: 'False', max: '10', title: 'B' } },
    { attributes: { daily_set_date: '12/23/2026', complete: 'False', max: '10', title: 'C' } },
    { attributes: { daily_set_date: '12/22/2026', complete: 'False', max: '10', hidden: 'True', title: 'Hidden' } }
  ];
  const dsToday = { done: 1, max: 2, pointsLeft: 10, cards: [{ id: 'flyout-0', title: 'A', points: 10, done: true }, { id: 'flyout-1', title: 'B', points: 10, done: false }] };
  assert.deepEqual(fns.flyoutDailySet(promos, '12/22/2026'), dsToday, 'today only, hidden skipped');
  assert.deepEqual(fns.flyoutDailySet(promos, '12/25/2026'), dsToday, 'no exact date: the earliest day is used');
  assert.equal(fns.flyoutDailySet([{ attributes: { type: 'search' } }], '12/22/2026'), null);
});

test('2.56.0: flyout level_info gives today, tier, claimable, points per search and level progress', () => {
  const fns = new Function(flyoutCode)();
  const promos = [{
    name: 'level_info',
    attributes: {
      todays_points: '45',
      points_per_pc_search: '5',
      claimable_points_breakdown: '{"TotalClaimablePoints":10,"ds":10}',
      level: 'newLevel2',
      level_keys: 'newLevel1;newLevel2;newLevel3',
      level_values: 'Member;Silver;Gold',
      progress: '620',
      max: '500'
    }
  }];
  const out = fns.flyoutLevel(promos);
  assert.equal(out.today, 45);
  assert.equal(out.pointsPerSearch, 5);
  assert.equal(out.claimable, 10);
  assert.equal(out.tier, 'Silver');
  assert.equal(out.tierLevel, 2);
  assert.deepEqual(out.levelProgress, { progress: 620, max: 500, name: 'Silver' });
  const byIndex = fns.flyoutLevel([{ name: 'level_info', attributes: { level: 'b', level_keys: 'a;b;c', level_values: 'One;Two;Three', progress: '900', max: '750' } }]);
  assert.equal(byIndex.tier, 'Silver', 'unknown key: the index maps to the tier');
  assert.equal(byIndex.levelProgress.name, 'Two');
  const noJson = fns.flyoutLevel([{ name: 'level_info', attributes: { claimable_points_breakdown: 'No Points Claim Data for this user', todays_points: '0' } }]);
  assert.equal(noJson.claimable, undefined);
  assert.equal(noJson.today, 0);
  assert.equal(fns.flyoutLevel([{ attributes: { type: 'search' } }]), null);
});

test('2.56.0: flyout stamps, streak protection and streak bonus parsers', () => {
  const fns = new Function(flyoutCode)();
  const checkIn = [{ attributes: { type: 'daily_checkin', activityProgress: '10', activity_max: '12', point_max: '1000' } }];
  assert.deepEqual(fns.flyoutStamps(checkIn), { done: 10, max: 12, points: 1000 });
  assert.equal(fns.flyoutStamps([{ attributes: { type: 'search' } }]), null);
  assert.equal(fns.flyoutStamps([{ attributes: { type: 'daily_checkin', activity_max: '0' } }]), null);
  const prot = [{ attributes: { type: 'StreakProtection', streakProtectionStatus: 'True', remainingDays: '14', streakCount: '105', isTodayStreakComplete: 'False' } }];
  assert.deepEqual(fns.flyoutProtection(prot), { days: 14, streak: 105, todayDone: false });
  assert.deepEqual(fns.flyoutProtection([{ attributes: { type: 'StreakProtection', streakProtectionStatus: 'False', remainingDays: '14' } }]), { days: 0, streak: 0, todayDone: false, on: false });
  assert.equal(fns.flyoutProtection([{ attributes: { type: 'StreakProtection', streakProtectionStatus: 'True', remainingDays: '0' } }]), null);
  const bonus = [
    { attributes: { type: 'streakbonus', activity_max: '7', activity_progress: '241', description: 'Bonus earned' } },
    { attributes: { type: 'streakbonus', activity_max: '7', activity_progress: '4', description: '<b>Faltan 3 días</b> para desbloquear tu bonificación de 105 puntos' } }
  ];
  const b = fns.flyoutStreakBonus(bonus);
  assert.equal(b.done, 4);
  assert.equal(b.total, 7);
  assert.equal(b.points, 105, 'the prize is the largest number in the text');
  assert.equal(b.text, 'Faltan 3 días para desbloquear tu bonificación de 105 puntos');
  assert.equal(fns.flyoutStreakBonus([{ attributes: { type: 'streakbonus', activity_max: '7', activity_progress: '8' } }]), null);
});

test('2.56.0: flyout check-in partners read labels, steps, prizes and enabled', () => {
  const fns = new Function(flyoutCode)();
  const promos = [{
    attributes: {
      type: 'daily_checkin',
      partner_bing_completed: 'True',
      partner_bing_currentStep: '3',
      partner_bing_totalSteps: '7',
      partner_bing_points: '[3,3,3,3,3,3,100]',
      partner_bing_title: 'DailyCheckIn_Bing_Title',
      partner_bing_titleArg0: '0',
      partner_bing_titleArg1: '30',
      partner_bing_streakEnabled: 'True',
      partner_bing_destinationUrl: 'https://www.bing.com/',
      partner_edge_completed: 'False',
      partner_edge_currentStep: '1',
      partner_edge_totalSteps: '7',
      partner_edge_points: '[5,10,20,30,40,80,120]',
      partner_edge_title: 'DailyCheckIn_Edge_Title',
      partner_edge_streakEnabled: 'False'
    }
  }];
  const strings = { DailyCheckIn_Bing_Title: 'Search with Bing ({0}/{1})', DailyCheckIn_Edge_Title: 'Browse with Edge ({0}/{1} min)' };
  const list = fns.flyoutCheckIn(promos, strings);
  assert.equal(list.length, 2);
  const bing = list.find((p) => p.key === 'bing');
  assert.equal(bing.label, 'Search with Bing (0/30)');
  assert.equal(bing.done, true);
  assert.equal(bing.step, 3);
  assert.equal(bing.total, 7);
  assert.equal(bing.prize, 100);
  assert.equal(bing.enabled, true);
  const edge = list.find((p) => p.key === 'edge');
  assert.equal(edge.done, false);
  assert.equal(edge.prize, 120);
  assert.equal(edge.enabled, false, 'streakEnabled False is the only off switch');
  assert.equal(fns.flyoutCheckIn([{ attributes: { type: 'search' } }], strings), null);
});

test('2.56.0: flyoutStatsFrom builds the stats object from the flyout JSON', () => {
  const fns = new Function(flyoutCode)();
  const data = {
    isRewardsUser: true,
    localizedStrings: { DailyCheckIn_Bing_Title: 'Search with Bing ({0}/{1})' },
    userInfo: {
      balance: '9346',
      promotions: [
        { name: 'level_info', attributes: { todays_points: '45', points_per_pc_search: '5', claimable_points_breakdown: '{"TotalClaimablePoints":10}', level: 'Silver', level_keys: 'Member;Silver;Gold', level_values: 'Member;Silver;Gold', progress: '620', max: '500' } },
        { attributes: { type: 'search', progress: '65', max: '200' } },
        { attributes: { daily_set_date: '12/22/2026', complete: 'True', max: '10' } },
        { attributes: { daily_set_date: '12/22/2026', complete: 'False', max: '10' } },
        { attributes: { type: 'daily_checkin', activityProgress: '10', activity_max: '12', point_max: '1000', partner_bing_completed: 'True', partner_bing_currentStep: '3', partner_bing_totalSteps: '7', partner_bing_points: '[3,3,3,3,3,3,100]' } },
        { attributes: { type: 'StreakProtection', streakProtectionStatus: 'True', remainingDays: '14', streakCount: '105', isTodayStreakComplete: 'False' } },
        { attributes: { type: 'streakbonus', activity_max: '7', activity_progress: '4', description: '3 days left for your 105 point bonus' } }
      ],
      catalogItems: [{ title: 'Gift card', price: 15000 }]
    }
  };
  const out = fns.flyoutStatsFrom(data, '12/22/2026');
  assert.equal(out.points, 9346);
  assert.equal(out.signedIn, true);
  assert.equal(out.desktop, 65);
  assert.equal(out.desktopMax, 200);
  assert.equal(out.dailySetDone, 1);
  assert.equal(out.dailySetMax, 2);
  assert.equal(out.today, 45);
  assert.equal(out.claimable, 10);
  assert.equal(out.tier, 'Silver');
  assert.equal(out.tierLevel, 2);
  assert.equal(out.pointsPerSearch, 5);
  assert.deepEqual(out.levelProgress, { progress: 620, max: 500, name: 'Silver' });
  assert.deepEqual(out.stamps, { done: 10, max: 12, points: 1000 });
  assert.deepEqual(out.streakProtection, { days: 14, streak: 105, todayDone: false });
  assert.equal(out.streakBonus.done, 4);
  assert.equal(out.streakBonus.points, 105);
  assert.equal(out.checkIn.length, 1);
  assert.equal(out.catalogItems.length, 1);
  assert.deepEqual(fns.flyoutStatsFrom({ isRewardsUser: false }, '12/22/2026'), { signedIn: false });
  assert.deepEqual(fns.flyoutStatsFrom({ isRewardsUser: true, userInfo: { errorCode: 5 } }, '12/22/2026'), { signedIn: false });
  assert.deepEqual(fns.flyoutStatsFrom(null, '12/22/2026'), {});
});

test('2.56.0: fetchFlyoutStats merges the flyout data, notes the catalog and throttles', async () => {
  const code = [
    'let flyoutBusy = false; let flyoutTriedAt = 0;',
    'const FLYOUT_API = "/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards";',
    'const location = deps.location;',
    'const stats = { signedIn: null };',
    'let catalog = []; let catalogAt = 0;',
    'const CATALOG_TTL_MS = 6 * 3600 * 1000;',
    'const CATALOG_KEY = "ra_catalog_v1";',
    'const noteCatalog = (items) => { deps.notes.push(items); };',
    'const writeJsonKey = () => {};',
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
    'return { fetchFlyoutStats: fetchFlyoutStats, stats: stats, getCatalog: () => catalog };'
  ].join('\n');
  const payload = {
    isRewardsUser: true,
    userInfo: {
      balance: '9346',
      promotions: [
        { name: 'level_info', attributes: { todays_points: '45', level: 'Silver', level_keys: 'Member;Silver;Gold', level_values: 'Member;Silver;Gold', progress: '620', max: '500' } },
        { attributes: { type: 'search', progress: '65', max: '200' } },
        { attributes: { type: 'daily_checkin', activityProgress: '10', activity_max: '12', point_max: '1000', partner_bing_totalSteps: '7', partner_bing_currentStep: '3', partner_bing_completed: 'True', partner_bing_points: '[3,3,3,3,3,3,100]' } }
      ],
      catalogItems: [{ title: 'Gift card', price: 15000 }]
    }
  };
  const calls = [];
  const deps = { location: { hostname: 'www.bing.com' }, merges: [], notes: [], renders: 0 };
  const fetchStub = async (url, opts) => { calls.push({ url: url, opts: opts }); return { ok: true, json: async () => payload }; };
  const flush = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };
  const scope = new Function('deps', 'fetch', code)(deps, fetchStub);
  scope.fetchFlyoutStats(true);
  await flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards');
  assert.equal(calls[0].opts.credentials, 'same-origin');
  assert.equal(deps.merges.length, 1);
  assert.equal(deps.merges[0].from, 'flyout');
  assert.equal(deps.merges[0].out.points, 9346);
  assert.equal(deps.merges[0].out.desktop, 65);
  assert.equal(deps.merges[0].out.desktopMax, 200);
  assert.equal(deps.merges[0].out.today, 45);
  assert.equal(deps.merges[0].out.tier, 'Silver');
  assert.equal(deps.merges[0].out.stamps.done, 10);
  assert.equal(deps.merges[0].out.catalogItems, undefined, 'the catalog is not merged as a stat');
  assert.equal(deps.notes.length, 1, 'catalog noted');
  assert.equal(scope.getCatalog().length, 1);
  assert.equal(deps.renders, 1);
  scope.fetchFlyoutStats(false);
  await Promise.resolve();
  assert.equal(calls.length, 1, 'throttled for 15 s');
  scope.fetchFlyoutStats(true);
  await flush();
  assert.equal(calls.length, 2, 'force bypasses the throttle');
  const deps2 = { location: { hostname: 'rewards.bing.com' }, merges: [], notes: [], renders: 0 };
  const calls2 = [];
  const scope2 = new Function('deps', 'fetch', code)(deps2, async (u) => { calls2.push(u); return { ok: true, json: async () => payload }; });
  scope2.fetchFlyoutStats(true);
  await Promise.resolve();
  assert.equal(calls2.length, 1, '2.58.0: the flyout also answers on rewards.bing.com');
});

test('2.56.0: streakSummary falls back to the check-in partners and streakExtras builds the chips', () => {
  const code = [
    'const fmtPts = (n) => String(Math.round(n)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",");',
    extractFn('streakLabel'),
    extractFn('checkInLabel'),
    extractFn('streakSummary'),
    extractFn('streakExtras'),
    'return { streakSummary: streakSummary, streakExtras: streakExtras, checkInLabel: checkInLabel };'
  ].join('\n');
  const fns = new Function(code)();
  const checkIn = [
    { key: 'bing', label: 'Search with Bing (0/30)', done: true, step: 3, total: 7, prize: 100, enabled: true },
    { key: 'dset', label: 'Daily set (3/3)', done: true, step: 2, total: 7, prize: 100, enabled: true },
    { key: 'edge', label: 'Browse with Edge (0/30 min)', done: false, step: 1, total: 7, prize: 120, enabled: false },
    { key: 'sapphire', label: 'Bing app', done: false, step: 0, total: 7, prize: 50, enabled: true }
  ];
  const sum = fns.streakSummary([], checkIn);
  // 2.77.0: the Edge partner with the toggle off is skipped, like the RSC
  // streaks on /earn.
  assert.equal(sum.items.length, 3);
  assert.equal(sum.items[0].label, 'search');
  assert.equal(sum.items[0].text, 'search 3/7');
  assert.equal(sum.items[0].done, true);
  assert.equal(sum.items[0].prize, 100);
  assert.equal(sum.items[1].label, 'daily set');
  assert.equal(sum.items[2].label, 'app');
  assert.equal(sum.text, '✓ search 3/7 · ✓ daily set 2/7 · ○ app 0/7');
  const rsc = fns.streakSummary([{ partner: 'BingSearch', completedDays: 3, totalDays: 7, isCurrentDayCompleted: true }], checkIn);
  assert.equal(rsc.items.length, 1, 'RSC streaks win when present');
  assert.equal(rsc.items[0].text, 'search 3/7');
  assert.equal(fns.streakSummary([], []), null);
  assert.equal(fns.streakSummary(null, null), null);
  assert.equal(fns.checkInLabel('ntp', ''), 'new tab');
  assert.equal(fns.checkInLabel('outlook', ''), 'outlook');
  assert.equal(fns.checkInLabel('visualsearch', ''), 'visual');
  assert.equal(fns.checkInLabel('other', 'Some Partner (2/5)'), 'some partner');
  const extras = fns.streakExtras({
    stamps: { done: 10, max: 12, points: 1000 },
    streakBonus: { done: 4, total: 7, points: 105, text: '3 days left for your 105 point bonus' },
    streakProtection: { days: 14, streak: 105, todayDone: false }
  });
  assert.equal(extras.length, 3);
  assert.equal(extras[0].key, 'stamps');
  assert.equal(extras[0].text, 'stamps 10/12 · 1,000 pts');
  assert.equal(extras[0].done, false);
  assert.equal(extras[1].key, 'bonus');
  assert.equal(extras[1].text, 'streak bonus 4/7 · 105 pts');
  assert.equal(extras[1].title, '3 days left for your 105 point bonus');
  assert.equal(extras[2].key, 'protection');
  assert.equal(extras[2].text, 'protection 14 days');
  assert.equal(extras[2].title, 'Streak protection: 14 days left this year · streak 105 days');
  const full = fns.streakExtras({ stamps: { done: 12, max: 12, points: 1000 } });
  assert.equal(full[0].done, true);
  assert.deepEqual(fns.streakExtras({}), []);
});

test('2.56.0: wiring: flyout on Bing pages, extra chips, level debug, rollover clears check-in', () => {
  assert.match(source, /if \(flyoutHostOk\(\)\) fetchFlyoutStats\(!!force\);/);
  assert.match(source, /const FLYOUT_API = '\/rewards\/panelflyout\/getuserinfo\?channel=BingFlyout&partnerId=BingRewards';/);
  assert.match(source, /const sum = signedOut \? null : streakSummary\(stats\.streaks, stats\.checkIn\);/);
  assert.match(source, /const extra = signedOut \? \[\] : streakExtras\(stats\);/);
  assert.match(source, /refs\.streakRow\.hidden = !sum && !extra\.length;/);
  assert.match(source, /el\('b', \{ text: \(x\.done \? '\\u2713' : '\\u2731'\) \+ ' ' \}\),/);
  assert.match(source, /if \(stats\.levelProgress\) bits\.push\('level ' \+ fmtPts\(stats\.levelProgress\.progress\) \+ ' pts'\);/);
  assert.match(extractFn('rolloverDailySet'), /stats\.checkIn = null;/);
  assert.match(source, /'tier', 'tierLevel', 'stamps', 'streakProtection', 'streakBonus', 'checkIn', 'levelProgress', 'moreOffers', 'levelTasks', 'monthlyBonuses'\]/);
  assert.match(source, /tier: null, tierLevel: null, stamps: null, streakProtection: null, streakBonus: null, checkIn: null, levelProgress: null, signedIn: null/);
});
