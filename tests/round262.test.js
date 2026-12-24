'use strict';

// 2.62.0 checks (no browser, no network):
// 1) flyoutMoreOffers reads the Keep earning cards from the flyout and skips
//    the Daily set, Explore, Star bonus, hidden and zero-point cards;
// 2) flyoutLevelTasks reads the six Level up tasks from level_info (hva_*);
// 3) flyoutStatsFrom stores moreOffers and levelTasks;
// 4) flyoutProtection marks the used-up state and streakExtras shows the
//    neutral chip instead of the "turn it on" warning;
// 5) flyoutTodaySlash follows the Bing day (Pacific), not the local date;
// 6) goalsForDisplay adds the Keep earning and Level up goals, a page goal
//    with the same title wins, and the Star bonus stays after the Level up
//    tasks;
// 7) pointsLeftToday counts the open Keep earning points;
// 8) planActions adds the keep earning step;
// 9) dayWorkLeft ignores the multi-day progress goals;
// 10) version pins.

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
  "const DAILY_RESET_TZ = 'America/Los_Angeles';",
  extractFn('dailyDayKey'),
  extractFn('tierOf'),
  extractFn('flyoutNum'),
  extractFn('flyoutTrue'),
  extractFn('flyoutPromotions'),
  extractFn('flyoutSearchProgress'),
  extractFn('exploreUnlockNote'),
  extractFn('flyoutExploreOffers'),
  extractFn('flyoutExploreReport'),
  extractFn('flyoutMoreOffers'),
  extractFn('flyoutLevelTasks'),
  extractFn('flyoutDailySet'),
  extractFn('flyoutLevel'),
  extractFn('flyoutStamps'),
  extractFn('flyoutProtection'),
  extractFn('flyoutStreakBonus'),
  extractFn('flyoutStarBonus'),
  extractFn('flyoutCheckIn'),
  extractFn('flyoutTodaySlash'),
  extractFn('catalogItemsFrom'),
  extractFn('flyoutMonthlyBonuses'), extractFn('flyoutStatsFrom'),
  'return { flyoutNum: flyoutNum, flyoutTrue: flyoutTrue, flyoutMoreOffers: flyoutMoreOffers, flyoutLevelTasks: flyoutLevelTasks, flyoutProtection: flyoutProtection, flyoutTodaySlash: flyoutTodaySlash, flyoutStatsFrom: flyoutStatsFrom };'
].join('\n');

const flyoutFns = () => new Function(flyoutCode)();

const morePromos = () => [
  { name: 'WW_Rewards_locked_level2_Dec26w4_offer1', attributes: { type: 'urlreward', offerid: 'WW_Rewards_locked_level2_Dec26w4_offer1', title: 'The roots of hip hop', max: '15', complete: 'False', is_unlocked: 'True', destination: 'https://www.bing.com/search?q=history+of+hip+hop&form=ML2W4J' } },
  { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', attributes: { type: 'urlreward', offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', title: 'Quote of the day', max: '5', complete: 'False', destination: 'https://www.bing.com/search?q=Quote%20of%20the%20day&form=ML2BFU' } },
  { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Monday', attributes: { type: 'urlreward', offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Monday', title: 'Complete this puzzle', max: '5', complete: 'False', destination: 'https://www.bing.com/spotlight/imagepuzzle?form=ML2BF0' } },
  { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2', attributes: { type: 'urlreward', offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2', title: 'Complete this puzzle', max: '10', complete: 'False', destination: 'https://www.bing.com/spotlight/imagepuzzle?form=ML2UXJ' } },
  { name: 'WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout', attributes: { type: 'urlreward', offerid: 'WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout', title: 'Make the new year yours', max: '20', complete: 'False', destination: 'https://www.bing.com/search?q=Create+a+New+Year+desktop+wallpaper&form=airwfy' } },
  { name: 'Gamification_DailySet_20261223_Child1', attributes: { type: 'urlreward', offerid: 'Gamification_DailySet_20261223_Child1', title: 'Upcoming live music events', max: '10', complete: 'False' } },
  { name: 'Gamification_DailySet_20261217_Child2', attributes: { type: 'urlreward', offerid: 'Gamification_DailySet_20261217_Child2', title: 'Warpspeed quiz', max: '30', complete: 'False' } },
  { name: 'ENUS_cruises_exploreonbing_activation_Evergreen', attributes: { type: 'urlreward', offerid: 'ENUS_cruises_exploreonbing_activation_Evergreen', title: 'Set sail', max: '10', complete: 'False' } },
  { name: 'Restructure_Weekly_Bonus_Flyout_HVA', attributes: { type: 'urlreward', offerid: 'Restructure_Weekly_Bonus_Flyout_HVA', title: 'Bing Star bonus', max: '3500', complete: 'False', progress: '50' } },
  { name: 'ENStar_TodayInHistory_Info', attributes: { type: 'urlreward', offerid: 'ENStar_TodayInHistory_Info', title: 'Today in History answer in Bing', max: '20', complete: 'False', hidden: 'True' } },
  { name: 'HVA_StreakProtectionUsedUp', attributes: { type: 'urlreward', offerid: 'HVA_StreakProtectionUsedUp_offer', title: 'HVA_StreakProtectionOn_UsedUpTitle', max: '0', complete: 'False' } },
  { name: 'ENUS_redeem_card', attributes: { type: 'urlreward', offerid: 'ENUS_redeem_card', title: 'Redeem this', max: '10', complete: 'False', destination: 'https://rewards.bing.com/redeem/sku/000400000415' } },
  { name: 'Gamification_DailySet_20261222_Child1', attributes: { daily_set_date: '12/22/2026', type: 'urlreward', offerid: 'Gamification_DailySet_20261222_Child1', title: 'Upcoming events near me', max: '10', complete: 'True' } },
  { name: 'ENUS_pcparent_holiday_movie', attributes: { type: 'urlreward', offerid: 'ENUS_pcparent_holiday_movie', title: 'Holiday movie quest', max: '50', complete: 'False' } },
  { name: 'ENUS_Install_RewardsApp', attributes: { type: 'urlreward', offerid: 'ENUS_Install_RewardsApp', title: 'Install the app', max: '10', complete: 'False' } }
];

const levelInfo = (extra) => ({
  name: 'level_info',
  attributes: Object.assign({
    todays_points: '290',
    points_per_pc_search: '5',
    claimable_points_breakdown: 'No Points Claim Data for this user',
    level: 'newLevel3',
    level_keys: 'newLevel1;newLevel2;newLevel3',
    level_values: 'Member;Silver Member;Gold Member',
    progress: '5949',
    max: '750',
    hva_dailyset_display: 'True', hva_dailyset_days: '5', hva_dailyset_days_max: '7', hva_dailyset_completed_amount: '3', hva_dailyset_completed_max: '4',
    hva_dailystreaks_bing_display: 'True', hva_dailystreaks_bing_days: '1', hva_dailystreaks_bing_days_max: '7', hva_dailystreaks_bing_completed_amount: '3', hva_dailystreaks_bing_completed_max: '4',
    hva_dailystreaks_mobile_display: 'True', hva_dailystreaks_mobile_days: '0', hva_dailystreaks_mobile_days_max: '7', hva_dailystreaks_mobile_completed_amount: '0', hva_dailystreaks_mobile_completed_max: '4',
    hva_dse_display: 'True', hva_dse_days: '0', hva_dse_days_max: '14', hva_dse_completed_amount: '0', hva_dse_completed_max: '1',
    hva_gamepass_display: 'True', hva_gamepass_completed: 'False', hva_gamepass_completed_amount: '0', hva_gamepass_completed_max: '1',
    hva_mastercard_display: 'True', hva_mastercard_completed: 'False', hva_mastercard_completed_amount: '0', hva_mastercard_completed_max: '1',
    hva_puzzle_pieces_completed_amount: '8'
  }, extra || {})
});

test('2.62.0: flyoutMoreOffers reads the Keep earning cards and skips the rest', () => {
  const f = flyoutFns();
  const list = f.flyoutMoreOffers(morePromos());
  assert.equal(list.length, 4, 'four open Keep earning cards (HVA cards are skipped)');
  assert.deepEqual(list.map((o) => o.offerId), [
    'WW_Rewards_locked_level2_Dec26w4_offer1',
    'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday',
    'ENstar_Rewards_DailyGlobalOffer_Evergreen_Monday',
    'ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2'
  ]);
  assert.equal(list[0].title, 'The roots of hip hop');
  assert.equal(list[0].points, 15);
  assert.equal(list[0].complete, false);
  assert.equal(list[2].points, 5);
  assert.equal(list[3].points, 10, 'the second "Complete this puzzle" keeps its own points');
  assert.equal(list.reduce((s, o) => s + o.points, 0), 35);
  assert.equal(f.flyoutMoreOffers([{ name: 'WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout', attributes: { type: 'urlreward', offerid: 'WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout', title: 'Make the new year yours', max: '20', complete: 'False' } }]).length, 0, 'HVA cards are skipped');
  assert.equal(f.flyoutMoreOffers([]).length, 0);
  assert.equal(f.flyoutMoreOffers(null).length, 0);
  const done = f.flyoutMoreOffers([{ name: 'x', attributes: { type: 'urlreward', offerid: 'x', title: 'Done card', max: '10', complete: 'True' } }]);
  assert.equal(done.length, 1);
  assert.equal(done[0].complete, true);
});

test('2.62.0: flyoutLevelTasks reads the six Level up tasks from level_info', () => {
  const f = flyoutFns();
  const tasks = f.flyoutLevelTasks([levelInfo()]);
  assert.equal(tasks.length, 6);
  assert.deepEqual(tasks.map((t) => t.key), ['dailyset', 'dailystreaks_bing', 'dailystreaks_mobile', 'dse', 'gamepass', 'mastercard']);
  assert.deepEqual(tasks[0], { key: 'dailyset', title: 'Complete the Daily Set for 7 days in a row', done: 5, max: 7, complete: false });
  assert.deepEqual(tasks[1], { key: 'dailystreaks_bing', title: 'Search with Bing for 7 days in a row', done: 1, max: 7, complete: false });
  assert.deepEqual(tasks[2], { key: 'dailystreaks_mobile', title: 'Check in to Bing app for 7 days in a row', done: 0, max: 7, complete: false });
  assert.deepEqual(tasks[3], { key: 'dse', title: 'Set Bing as your default search engine for 14 days', done: 0, max: 14, complete: false });
  assert.deepEqual(tasks[4], { key: 'gamepass', title: 'Get XBOX Game Pass Ultimate', done: 0, max: 1, complete: false });
  assert.deepEqual(tasks[5], { key: 'mastercard', title: 'Get Gold with Xbox Mastercard', done: 0, max: 1, complete: false });
  assert.equal(f.flyoutLevelTasks([levelInfo({ hva_gamepass_completed: 'True', hva_gamepass_completed_amount: '1' })]).find((t) => t.key === 'gamepass').complete, true);
  assert.equal(f.flyoutLevelTasks([levelInfo({ hva_dse_display: 'False' })]).some((t) => t.key === 'dse'), false, 'a hidden task is skipped');
  assert.equal(f.flyoutLevelTasks([levelInfo({ hva_dailyset_days: '7' })]).find((t) => t.key === 'dailyset').complete, true, '7 of 7 days is done');
  assert.equal(f.flyoutLevelTasks([{ name: 'level_info', attributes: {} }]), null, 'no hva fields: no tasks');
  assert.equal(f.flyoutLevelTasks([]), null);
});

test('2.62.0: flyoutStatsFrom stores moreOffers and levelTasks', () => {
  const f = flyoutFns();
  const data = {
    isRewardsUser: true,
    userInfo: { balance: '10884', promotions: [levelInfo()].concat(morePromos()) },
    flyoutResult: {}
  };
  const out = f.flyoutStatsFrom(data, '12/22/2026');
  assert.equal(out.points, 10884);
  assert.equal(out.moreOffers.length, 4);
  assert.equal(out.moreOffers[0].offerId, 'WW_Rewards_locked_level2_Dec26w4_offer1');
  assert.equal(out.levelTasks.length, 6);
  assert.equal(out.levelTasks[0].done, 5);
  assert.equal(out.levelTasks[0].max, 7);
  const plain = f.flyoutStatsFrom({ isRewardsUser: true, userInfo: { balance: '10', promotions: [{ attributes: { type: 'search', progress: '0', max: '200' } }] } }, '12/22/2026');
  assert.equal(plain.moreOffers, undefined, 'no Keep earning cards: no field');
  assert.equal(plain.levelTasks, undefined, 'no level_info: no field');
});

test('2.62.0: flyoutProtection marks the used-up state and streakExtras shows a neutral chip', () => {
  const f = flyoutFns();
  const prot = [{ attributes: { type: 'StreakProtection', streakProtectionStatus: 'False', remainingDays: '0', streakCount: '109', isTodayStreakComplete: 'True' } }];
  const off = f.flyoutProtection(prot);
  assert.deepEqual(off, { days: 0, streak: 109, todayDone: true, on: false }, 'no used-up card: the plain off state');
  const used = f.flyoutProtection(prot.concat([{ name: 'HVA_StreakProtectionUsedUp', attributes: { type: 'urlreward', offerid: 'HVA_StreakProtectionUsedUp_offer', max: '0' } }]));
  assert.deepEqual(used, { days: 0, streak: 109, todayDone: true, on: false, usedUp: true });
  const extras = new Function('fmtPts', extractFn('streakExtras') + '\nreturn streakExtras;')((n) => String(n));
  const chips = extras({ streakProtection: used });
  assert.equal(chips.length, 1);
  assert.equal(chips[0].text, 'protection used up');
  assert.equal(chips[0].warn, undefined, 'used up is not a warning');
  assert.match(chips[0].title, /used up all your streak protection days/);
  const offChips = extras({ streakProtection: off });
  assert.equal(offChips[0].text, 'protection off');
  assert.equal(offChips[0].warn, true);
});

test('2.62.0: flyoutTodaySlash follows the Bing day (Pacific), not the local date', () => {
  const f = flyoutFns();
  // 2026-12-23 06:30 UTC is 22:30 Pacific on Dec 22 and 00:30 Central on Dec 23.
  assert.equal(f.flyoutTodaySlash(Date.parse('2026-12-23T06:30:00Z')), '12/22/2026');
  assert.equal(f.flyoutTodaySlash(Date.parse('2026-12-23T09:00:00Z')), '12/23/2026');
  assert.equal(f.flyoutTodaySlash(Date.parse('2026-12-22T20:00:00Z')), '12/22/2026');
  // The Daily set picks the Pacific day's cards, not the next day's.
  const promos = [
    { attributes: { daily_set_date: '12/22/2026', complete: 'True', max: '10', title: 'This or that' } },
    { attributes: { daily_set_date: '12/22/2026', complete: 'True', max: '10', title: 'Daily poll' } },
    { attributes: { daily_set_date: '12/22/2026', complete: 'True', max: '30', title: 'Bing homepage quiz' } },
    { attributes: { daily_set_date: '12/23/2026', complete: 'False', max: '10', title: 'Upcoming live music events' } },
    { attributes: { daily_set_date: '12/23/2026', complete: 'False', max: '10', title: 'Know your celebrity news?' } },
    { attributes: { daily_set_date: '12/23/2026', complete: 'False', max: '10', title: 'Daily poll' } }
  ];
  const ds = new Function('flyoutNum', 'flyoutTrue', extractFn('flyoutDailySet') + '\nreturn flyoutDailySet;')(f.flyoutNum, f.flyoutTrue);
  const today = ds(promos, f.flyoutTodaySlash(Date.parse('2026-12-23T06:30:00Z')));
  assert.equal(today.done, 3, 'the Dec 22 Bing day is done');
  assert.equal(today.max, 3);
  assert.equal(today.pointsLeft, 0);
});

test('2.62.0: goalsForDisplay adds the Keep earning and Level up goals', () => {
  const goalsForDisplay = new Function(extractFn('goalsForDisplay') + '\nreturn goalsForDisplay;')();
  const st = {
    moreOffers: [
      { offerId: 'WW_Rewards_locked_level2_Dec26w4_offer1', title: 'The roots of hip hop', points: 15, complete: false },
      { offerId: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Monday', title: 'Complete this puzzle', points: 5, complete: false },
      { offerId: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2', title: 'Complete this puzzle', points: 10, complete: false },
      { offerId: 'done_card', title: 'Done card', points: 10, complete: true }
    ],
    levelTasks: [
      { key: 'dailyset', title: 'Complete the Daily Set for 7 days in a row', done: 5, max: 7, complete: false },
      { key: 'gamepass', title: 'Get XBOX Game Pass Ultimate', done: 0, max: 1, complete: false }
    ],
    starBonus: { done: 50, max: 3500, text: 'Star bonus' }
  };
  const list = goalsForDisplay(st);
  const more = list.filter((g) => g.group === 'Keep earning');
  assert.equal(more.length, 4);
  assert.equal(more[0].id, 'more-ww-rewards-locked-level2-dec26w4-offer1');
  assert.equal(more[0].title, 'The roots of hip hop');
  assert.equal(more[0].points, 15);
  assert.equal(more[0].status, 'pending');
  assert.equal(more[1].id, 'more-enstar-rewards-dailyglobaloffer-evergreen-monday');
  assert.equal(more[2].id, 'more-enstar-rewards-dailyglobaloffer-evergreen-verb-locked-level2');
  assert.equal(more[2].points, 10, 'the two "Complete this puzzle" cards keep their own ids');
  assert.equal(more[3].status, 'done');
  const level = list.filter((g) => g.group === 'Level up');
  assert.equal(level.length, 3, 'two level tasks and the Star bonus');
  assert.equal(level[0].id, 'level-dailyset');
  assert.deepEqual(level[0].progress, { done: 5, max: 7 });
  assert.equal(level[0].status, 'pending');
  assert.equal(level[1].id, 'level-gamepass');
  assert.deepEqual(level[1].progress, { done: 0, max: 1 });
  assert.equal(level[2].id, 'star-bonus', 'the Star bonus stays after the Level up tasks');
  assert.deepEqual(level[2].progress, { done: 50, max: 3500 });
  // A page goal with the same title and points wins (no duplicate on /earn).
  const page = goalsForDisplay({
    goals: [
      { id: 'earn-the-roots-of-hip-hop-15', title: 'The roots of hip hop', points: 15, status: 'pending', group: 'Keep earning' },
      { id: 'earn-complete-the-daily-set-for-7-days-in-a-row', title: 'Complete the Daily Set for 7 days in a row', points: null, status: 'pending', group: 'Level up' }
    ],
    moreOffers: [{ offerId: 'WW_Rewards_locked_level2_Dec26w4_offer1', title: 'The roots of hip hop', points: 15, complete: true }],
    levelTasks: [{ key: 'dailyset', title: 'Complete the Daily Set for 7 days in a row', done: 5, max: 7, complete: false }]
  });
  assert.equal(page.filter((g) => g.title === 'The roots of hip hop').length, 1, 'no duplicate Keep earning goal');
  assert.equal(page.find((g) => g.title === 'The roots of hip hop').status, 'done', 'the flyout done state fills the page goal');
  const pageTask = page.find((g) => g.title === 'Complete the Daily Set for 7 days in a row');
  assert.deepEqual(pageTask.progress, { done: 5, max: 7 }, 'the page Level up goal gets the progress');
});

test('2.62.0: pointsLeftToday counts the open Keep earning points', () => {
  const pointsLeftToday = new Function('bonusOfferBase', extractFn('pointsLeftToday') + '\nreturn pointsLeftToday;')(() => true);
  assert.equal(pointsLeftToday({ desktop: 65, desktopMax: 200, moreOffers: [{ points: 15, complete: false }, { points: 5, complete: false }, { points: 10, complete: true }] }), 135 + 20);
  assert.equal(pointsLeftToday({ moreOffers: [{ points: 15, complete: false }] }), 15);
  assert.equal(pointsLeftToday({ moreOffers: [] }), 0);
  assert.equal(pointsLeftToday({}), null);
});

test('2.62.0: planActions adds the keep earning step', () => {
  const planActions = new Function('searchesLeft', 'searchPointsLeft', 'fmtPts', 'goalsForDisplay', extractFn('planActions') + '\nreturn planActions;')(
    (st) => (st.desktop != null && st.desktopMax != null ? Math.max(0, Math.ceil((st.desktopMax - st.desktop) / 5)) : null),
    (st) => (st.desktop != null && st.desktopMax != null ? Math.max(0, st.desktopMax - st.desktop) : null),
    (n) => String(n), () => []
  );
  const plan = planActions({ desktop: 65, desktopMax: 200, dailySetDone: 1, dailySetMax: 3, moreOffers: [{ points: 15, complete: false }, { points: 5, complete: false }, { points: 10, complete: true }] });
  assert.equal(plan.text, '135 pts left · 27 searches · 2 daily set cards · 2 keep earning cards');
  const one = planActions({ desktop: 200, desktopMax: 200, moreOffers: [{ points: 15, complete: false }] });
  assert.equal(one.text, '1 keep earning card');
  const none = planActions({ points: 100, desktop: 200, desktopMax: 200, moreOffers: [{ points: 15, complete: true }] });
  assert.equal(none.text, 'all done for today');
});

test('2.62.0: dayWorkLeft ignores the multi-day progress goals', () => {
  const dayWorkLeft = new Function('searchesLeft', 'goalsForDisplay', extractFn('dayWorkLeft') + '\nreturn dayWorkLeft;')(() => 0, (s) => s.goals || []);
  const streaks = dayWorkLeft({ goals: [
    { id: 'streak-edge', title: 'Edge Browsing Streak', status: 'pending', group: 'Streaks' },
    { id: 'stamps', title: 'Stamp bonus', status: 'pending', group: 'Streaks' },
    { id: 'star-bonus', title: 'Star bonus', status: 'pending', group: 'Level up' },
    { id: 'level-dse', title: 'Set Bing as your default search engine for 14 days', status: 'pending', group: 'Level up' },
    { id: 'more-x', title: 'The roots of hip hop', status: 'pending', group: 'Keep earning' }
  ] });
  assert.equal(streaks.any, false, 'multi-day goals are not work a run can finish today');
  assert.equal(streaks.goals.length, 0);
  const page = dayWorkLeft({ goals: [{ id: 'wrapped-quiz', title: 'Wrapped quiz', status: 'pending' }] });
  assert.equal(page.any, true, 'a pending page goal is still work');
  const explore = dayWorkLeft({ goals: [{ id: 'explore-cruises', title: 'Set sail', status: 'pending', group: 'Explore on Bing' }] });
  assert.equal(explore.any, true, 'an open Explore card is still work');
});

test('2.62.0: version pins', () => {
  assert.match(source, /@version\s+2\.86\.0/);
  assert.match(source, /const VERSION = '2\.86\.0';/);
  assert.match(source, /signedIn: null, starBonus: null, moreOffers: null, levelTasks: null, monthlyBonuses: null, dapi: null, liveAt: 0/);
  assert.match(source, /'streakBonus', 'checkIn', 'levelProgress', 'moreOffers', 'levelTasks', 'monthlyBonuses'\]/);
  assert.match(source, /function flyoutMoreOffers\(promos, morePromos\)/);
  assert.match(source, /function flyoutLevelTasks\(promos\)/);
  assert.match(source, /const usedUp = list\.some\(function \(x\) \{ return x && \/StreakProtectionUsedUp\/i\.test\(String\(x\.name \|\| ''\)\); \}\);/);
  assert.match(source, /if \(g\.group === 'Streaks' \|\| g\.group === 'Level up' \|\| g\.group === 'Keep earning'\) return false;/);
});
