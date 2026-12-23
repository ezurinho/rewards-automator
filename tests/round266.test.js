'use strict';

// 2.81.0 checks (no browser, no network):
// 1) flyoutMonthlyBonuses reads the level bonus, the default search engine
//    bonus, the Star bonus and the level-up actions from level_info;
// 2) flyoutStatsFrom stores monthlyBonuses, month and year from level_info;
// 3) goalsForDisplay adds the Level bonus and Default search engine bonus
//    goals and falls back to level_info for the Star bonus;
// 4) readEarnGoals skips the HVA cards (the wallpaper card) on /earn;
// 5) version pins and wiring.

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

const levelInfo = (extra) => ({
  name: 'level_info',
  attributes: Object.assign({
    todays_points: '260',
    points_per_pc_search: '5',
    claimable_points_breakdown: '{"TotalClaimablePoints":5}',
    level: 'newLevel3',
    level_keys: 'newLevel1;newLevel2;newLevel3',
    level_values: 'Member;Silver Member;Gold Member',
    progress: '6366',
    max: '750',
    current_year_progress: '64160',
    level_up_actions_progress: '6',
    level_tasks: 'Earn at least 500 points each month to reach Silver Member (see https://aka.ms/3L);Earn at least 750 points and complete 2 level-up activities to reach Gold Member (see https://aka.ms/3L);Earn at least 750 points and complete 2 level-up activities to keep Gold Member (see https://aka.ms/3L)',
    program_restructure_monthly_level_bonus_max: '700',
    program_restructure_monthly_level_bonus_state: 'COMPLETE',
    pointclaim_progress_levelbonus: '700',
    program_restructure_monthly_dse_bonus_max: '350',
    program_restructure_monthly_dse_bonus_state: 'PENDING',
    pointclaim_progress_dsebonus: '0',
    program_restructure_good_user_bonus_max: '3500',
    program_restructure_good_user_bonus_progress: '50',
    program_restructure_good_user_bonus_state: 'COMPLETE',
    program_restructure_good_user_bonus_prediction: '50'
  }, extra || {})
});

const flyoutCode = [
  'const TIER_CAPS = { 1: 25, 2: 50, 3: 100 };',
  "const DAILY_RESET_TZ = 'America/Los_Angeles';",
  extractFn('dailyDayKey'),
  extractFn('tierOf'),
  extractFn('flyoutNum'),
  extractFn('flyoutTrue'),
  extractFn('flyoutPromotions'),
  extractFn('flyoutSearchProgress'),
  extractFn('flyoutExploreOffers'),
  extractFn('flyoutExploreReport'),
  extractFn('flyoutMoreOffers'),
  extractFn('flyoutLevelTasks'),
  extractFn('flyoutMonthlyBonuses'),
  extractFn('flyoutDailySet'),
  extractFn('flyoutLevel'),
  extractFn('flyoutStamps'),
  extractFn('flyoutProtection'),
  extractFn('flyoutStreakBonus'),
  extractFn('flyoutStarBonus'),
  extractFn('flyoutCheckIn'),
  extractFn('flyoutTodaySlash'),
  extractFn('catalogItemsFrom'),
  extractFn('flyoutStatsFrom'),
  'return { flyoutNum: flyoutNum, flyoutTrue: flyoutTrue, flyoutLevel: flyoutLevel, flyoutMonthlyBonuses: flyoutMonthlyBonuses, flyoutStatsFrom: flyoutStatsFrom };'
].join('\n');

const flyoutFns = () => new Function(flyoutCode)();

test('2.81.0: flyoutMonthlyBonuses reads the level bonus, the default search engine bonus, the Star bonus and the level-up actions', () => {
  const f = flyoutFns();
  const mb = f.flyoutMonthlyBonuses([levelInfo()]);
  assert.deepEqual(mb.level, { points: 700, done: true, state: 'COMPLETE' });
  assert.deepEqual(mb.dse, { points: 350, done: false, state: 'PENDING' });
  assert.deepEqual(mb.star, { points: 3500, progress: 50, done: true, state: 'COMPLETE' });
  assert.deepEqual(mb.actions, { done: 6, need: 2 });
  const dseDone = f.flyoutMonthlyBonuses([levelInfo({ program_restructure_monthly_dse_bonus_state: 'COMPLETE' })]);
  assert.equal(dseDone.dse.done, true, 'a COMPLETE state is done');
  const claimed = f.flyoutMonthlyBonuses([levelInfo({ program_restructure_monthly_level_bonus_state: 'CLAIMED' })]);
  assert.equal(claimed.level.done, true, 'a CLAIMED state is done too');
  const noBonus = f.flyoutMonthlyBonuses([{ name: 'level_info', attributes: { progress: '0', max: '750' } }]);
  assert.equal(noBonus, null, 'no bonus fields and no actions: no field');
  const zeroActions = f.flyoutMonthlyBonuses([{ name: 'level_info', attributes: { level_up_actions_progress: '0', level_tasks: 'Earn at least 750 points and complete 2 level-up activities to keep Gold Member' } }]);
  assert.deepEqual(zeroActions, { actions: { done: 0, need: 2 } }, 'zero actions still shows the need');
  assert.equal(f.flyoutMonthlyBonuses([]), null);
  assert.equal(f.flyoutMonthlyBonuses(null), null);
  assert.equal(f.flyoutMonthlyBonuses([{ attributes: { type: 'search' } }]), null);
});

test('2.81.0: flyoutStatsFrom stores monthlyBonuses, month and year from level_info', () => {
  const f = flyoutFns();
  const data = { isRewardsUser: true, userInfo: { balance: '11301', promotions: [levelInfo()] }, flyoutResult: {} };
  const out = f.flyoutStatsFrom(data, '12/23/2026');
  assert.equal(out.points, 11301);
  assert.equal(out.month, 6366, 'progress is the points earned this month');
  assert.equal(out.year, 64160, 'current_year_progress is the points earned this year');
  assert.equal(out.monthlyBonuses.level.points, 700);
  assert.equal(out.monthlyBonuses.level.done, true);
  assert.equal(out.monthlyBonuses.dse.points, 350);
  assert.equal(out.monthlyBonuses.dse.done, false);
  assert.equal(out.monthlyBonuses.star.points, 3500);
  assert.equal(out.monthlyBonuses.star.progress, 50);
  assert.deepEqual(out.monthlyBonuses.actions, { done: 6, need: 2 });
  assert.equal(out.tier, 'Gold');
  assert.equal(out.tierLevel, 3);
  assert.deepEqual(out.levelProgress, { progress: 6366, max: 750, name: 'Gold Member' });
  const plain = f.flyoutStatsFrom({ isRewardsUser: true, userInfo: { balance: '10', promotions: [{ attributes: { type: 'search', progress: '0', max: '200' } }] } }, '12/23/2026');
  assert.equal(plain.month, undefined, 'no level_info: no month');
  assert.equal(plain.year, undefined, 'no level_info: no year');
  assert.equal(plain.monthlyBonuses, undefined, 'no level_info: no monthly bonuses');
  const lvl = f.flyoutLevel([levelInfo()]);
  assert.equal(lvl.month, 6366);
  assert.equal(lvl.year, 64160);
  const noYear = f.flyoutLevel([{ name: 'level_info', attributes: { progress: '12', max: '750' } }]);
  assert.equal(noYear.month, 12);
  assert.equal(noYear.year, undefined, 'no current_year_progress: no year');
  const empty = f.flyoutLevel([{ name: 'level_info', attributes: { progress: '', max: '750' } }]);
  assert.equal(empty.month, undefined, 'an empty progress is not a month');
});

test('2.81.0: goalsForDisplay adds the Level bonus and Default search engine bonus goals and falls back to level_info for the Star bonus', () => {
  const goalsForDisplay = new Function(extractFn('goalsForDisplay') + '\nreturn goalsForDisplay;')();
  const st = {
    levelTasks: [{ key: 'dailyset', title: 'Complete the Daily Set for 7 days in a row', done: 5, max: 7, complete: false }],
    monthlyBonuses: {
      level: { points: 700, done: true, state: 'COMPLETE' },
      dse: { points: 350, done: false, state: 'PENDING' },
      star: { points: 3500, progress: 50, done: true, state: 'COMPLETE' },
      actions: { done: 6, need: 2 }
    }
  };
  const list = goalsForDisplay(st);
  const level = list.filter((g) => g.group === 'Level up');
  assert.deepEqual(level.map((g) => g.id), ['level-dailyset', 'level-bonus', 'dse-bonus', 'star-bonus', 'level-actions'], 'the bonuses come after the Level up tasks and the activities goal closes the group');
  assert.equal(level[1].title, 'Level bonus');
  assert.equal(level[1].points, 700);
  assert.equal(level[1].status, 'done');
  assert.equal(level[2].title, 'Default search engine bonus');
  assert.equal(level[2].points, 350);
  assert.equal(level[2].status, 'pending');
  assert.equal(level[3].title, 'Star bonus');
  assert.deepEqual(level[3].progress, { done: 50, max: 3500 }, 'the Star bonus falls back to level_info');
  assert.equal(level[3].points, 3500);
  assert.equal(level[3].status, 'done', 'a COMPLETE Star bonus is done even under the max');
  assert.equal(level[4].title, 'Level up activities');
  assert.deepEqual(level[4].progress, { done: 6, max: 2 });
  assert.equal(level[4].status, 'done');
  const card = goalsForDisplay({ monthlyBonuses: st.monthlyBonuses, starBonus: { done: 20, max: 3500, text: 'Star bonus' } });
  const star = card.find((g) => g.id === 'star-bonus');
  assert.deepEqual(star.progress, { done: 20, max: 3500 }, 'the flyout Star bonus card wins');
  const page = goalsForDisplay({
    goals: [{ id: 'earn-level-bonus', title: 'Level bonus', points: null, status: 'pending', group: 'Level up' }],
    monthlyBonuses: { level: { points: 700, done: true } }
  });
  assert.equal(page.filter((g) => g.title === 'Level bonus').length, 1, 'no duplicate Level bonus goal');
  assert.equal(page.find((g) => g.title === 'Level bonus').points, 700, 'the page goal gets the points');
  assert.equal(page.find((g) => g.title === 'Level bonus').status, 'done', 'the page goal gets the done state');
  const none = goalsForDisplay({ monthlyBonuses: { level: { points: 0, done: false } } });
  assert.equal(none.some((g) => g.id === 'level-bonus'), false, 'no points: no goal');
});

test('2.81.0: readEarnGoals skips the HVA cards (the wallpaper card) and keeps the Keep earning cards', () => {
  const code = [
    "const EARN_SECTIONS = [{ sel: '#moreactivities', group: 'Keep earning' }];",
    extractFn('earnCardHva'),
    extractFn('earnCardTitle'),
    extractFn('earnCardPoints'),
    extractFn('earnSectionProgress'),
    extractFn('readEarnGoals'),
    'return readEarnGoals;'
  ].join('\n');
  const readEarnGoals = new Function(code)();
  const card = (title, pts, href, done) => ({
    textContent: title + ' ' + pts + ' pts' + (done ? ' Completed' : ''),
    getAttribute: (n) => (n === 'href' ? href : null),
    closest: () => null,
    querySelector: (sel) => {
      if (/h3|h2|text-globalBody2Strong|line-clamp|img/.test(sel)) return { textContent: title, getAttribute: () => null };
      return null;
    },
    querySelectorAll: (sel) => {
      if (/text-metadata/.test(sel)) return [{ textContent: '+' + pts + ' pts' }];
      return [];
    }
  });
  const sec = (cards) => ({ querySelectorAll: (sel) => (/group\/ctrl/.test(sel) ? cards : []) });
  const doc = (map) => ({ querySelector: (sel) => map[sel] || null });
  const wallpaper = card('Make the new year yours', 20, 'https://www.bing.com/search?q=Create+a+New+Year+wallpaper&form=airwpc&hva=20', false);
  const hiphop = card('The roots of hip hop', 15, 'https://www.bing.com/search?q=history+of+hip+hop&form=ML2W4J', false);
  const quiz = card('Warpspeed quiz', 30, 'https://www.bing.com/rewards/checkuser?rabruid=0', true);
  const goals = readEarnGoals(doc({ '#moreactivities': sec([wallpaper, hiphop, quiz]) }));
  assert.deepEqual(goals.map((g) => g.title), ['The roots of hip hop', 'Warpspeed quiz'], 'the HVA card is skipped');
  assert.equal(goals[0].points, 15);
  assert.equal(goals[0].status, 'pending');
  assert.equal(goals[0].group, 'Keep earning');
  assert.equal(goals[1].status, 'done');
  const hva = new Function(extractFn('earnCardHva') + '\nreturn earnCardHva;')();
  assert.equal(hva(wallpaper), true, 'the hva= link marks an HVA card');
  assert.equal(hva(hiphop), false, 'a normal Keep earning card is not HVA');
  assert.equal(hva({ getAttribute: () => null, closest: () => null, querySelectorAll: () => [] }), false);
  assert.equal(hva(null), false);
  const nested = { getAttribute: () => null, closest: () => null, querySelectorAll: (sel) => (/a\[href\]/.test(sel) ? [{ getAttribute: () => 'https://www.bing.com/search?q=x&hva=20' }] : []) };
  assert.equal(hva(nested), true, 'an HVA link inside the card counts too');
});

test('2.81.0: version pins and wiring', () => {
  assert.match(source, /@version\s+2\.81\.0/);
  assert.match(source, /const VERSION = '2\.81\.0';/);
  assert.match(source, /function earnCardHva\(card\)/);
  assert.match(source, /if \(earnCardHva\(card\)\) continue;/);
  assert.match(source, /function flyoutMonthlyBonuses\(promos\)/);
  assert.match(source, /const monthly = flyoutMonthlyBonuses\(promos\);/);
  assert.match(source, /if \(monthly\) out\.monthlyBonuses = monthly;/);
  assert.match(source, /levelTasks: null, monthlyBonuses: null, dapi: null/);
  assert.match(source, /'moreOffers', 'levelTasks', 'monthlyBonuses'\]/);
  assert.match(source, /addBonus\('level-bonus', 'Level bonus'/);
  assert.match(source, /addBonus\('dse-bonus', 'Default search engine bonus'/);
  assert.match(source, /if \(stats\.levelProgress\) bits\.push\('level ' \+ fmtPts\(stats\.levelProgress\.progress\) \+ ' pts'\);/);
  assert.match(source, /bits\.push\('actions ' \+ \(Number\(stats\.monthlyBonuses\.actions\.done\) \|\| 0\) \+ '\/' \+ Number\(stats\.monthlyBonuses\.actions\.need\)\);/);
});
