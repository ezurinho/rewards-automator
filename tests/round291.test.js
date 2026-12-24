'use strict';

// 2.91.0 checks (no browser, no network):
// 1) the redeem goal: goalMath with the monthly coupon, the reached notice,
//    the coupon line, the percent and the pick reward button in Simple;
// 2) the 2026 redemption discount coupon from the flyout (Silver 100, Gold 200);
// 3) the wiring, the styles and the version pins.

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

const goalFns = new Function(extractFn('goalMath') + '\nreturn { goalMath: goalMath };')();

const flyoutCode = [
  'const TIER_CAPS = { 1: 25, 2: 50, 3: 100 };',
  'const TIER_COUPON = { 1: 0, 2: 100, 3: 200 };',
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
  extractFn('flyoutMonthlyBonuses'),
  extractFn('flyoutCoupon'),
  extractFn('flyoutStatsFrom'),
  'return { flyoutCoupon: flyoutCoupon, flyoutStatsFrom: flyoutStatsFrom };'
].join('\n');
const flyoutFns = new Function(flyoutCode)();

const benefits = (rows) => JSON.stringify(rows);
const couponRow = (levels) => ({ key: 'RedemptionDiscountCoupons', text: 'benefits_new_redemption_discount_coupons', supportedLevels: levels });
const flyoutWith = (levelInfo, benefitsRows) => ({
  isRewardsUser: true,
  userInfo: {
    balance: '9346',
    promotions: [
      { name: 'level_info', attributes: Object.assign({ todays_points: '120', points_per_pc_search: '5', level: 'newLevel3', level_keys: 'newLevel1;newLevel2;newLevel3', level_values: 'Member;Silver;Gold' }, levelInfo || {}) },
      { name: 'level_benefits', attributes: { activeLevel: 'newLevel3', benefits: benefits(benefitsRows || [couponRow({ newLevel2: '100', newLevel3: '200' })]) } }
    ]
  }
});

test('2.91.0: goalMath marks a goal ready with the monthly coupon', () => {
  const g = goalFns.goalMath(9346, 9500, 120, 200);
  assert.equal(g.missing, 154);
  assert.equal(g.reached, false);
  assert.equal(g.coupon, 200);
  assert.equal(g.missingAfterCoupon, 0);
  assert.equal(g.reachedWithCoupon, true);
  assert.equal(g.percent, 98.4);
  const far = goalFns.goalMath(9346, 15000, 120, 200);
  assert.equal(far.missing, 5654);
  assert.equal(far.missingAfterCoupon, 5454);
  assert.equal(far.reachedWithCoupon, false);
  const done = goalFns.goalMath(9500, 9500, 120, 200);
  assert.equal(done.reached, true);
  assert.equal(done.reachedWithCoupon, false, 'already reached without the coupon');
  const noCoupon = goalFns.goalMath(9346, 9500, 120);
  assert.equal(noCoupon.coupon, undefined, 'no coupon: the old shape stays');
  assert.equal(noCoupon.reachedWithCoupon, undefined);
  assert.equal(goalFns.goalMath(9346, 9500, 120, 0).coupon, undefined);
  assert.equal(goalFns.goalMath(null, 9500, 120, 200), null);
});

test('2.91.0: flyoutCoupon reads the 2026 redemption discount coupon', () => {
  const gold = flyoutFns.flyoutCoupon(flyoutWith({ last_month_level_estimate: 'newLevel3' }).userInfo.promotions);
  assert.deepEqual(gold, { points: 200, level: 'Gold' });
  const silver = flyoutFns.flyoutCoupon(flyoutWith({ last_month_level_estimate: 'newLevel2' }).userInfo.promotions);
  assert.deepEqual(silver, { points: 100, level: 'Silver' });
  const member = flyoutFns.flyoutCoupon(flyoutWith({ last_month_level_estimate: 'newLevel1' }).userInfo.promotions);
  assert.equal(member, null, 'Member has no coupon');
  const active = flyoutFns.flyoutCoupon(flyoutWith({ level: 'newLevel3' }).userInfo.promotions);
  assert.deepEqual(active, { points: 200, level: 'Gold' }, 'no last month level: the active level is used');
  const noBenefits = flyoutFns.flyoutCoupon([{ name: 'level_info', attributes: { last_month_level_estimate: 'newLevel3' } }]);
  assert.deepEqual(noBenefits, { points: 200, level: 'Gold' }, 'no benefits list: the tier table is used');
  const badJson = flyoutFns.flyoutCoupon([
    { name: 'level_info', attributes: { last_month_level_estimate: 'newLevel2' } },
    { name: 'level_benefits', attributes: { benefits: '{not json' } }
  ]);
  assert.deepEqual(badJson, { points: 100, level: 'Silver' }, 'bad benefits JSON: the tier table is used');
  assert.equal(flyoutFns.flyoutCoupon([]), null);
  assert.equal(flyoutFns.flyoutCoupon(null), null);
});

test('2.91.0: flyoutStatsFrom stores the coupon next to the monthly bonuses', () => {
  const out = flyoutFns.flyoutStatsFrom(flyoutWith({ last_month_level_estimate: 'newLevel3' }), '12/24/2026');
  assert.equal(out.points, 9346);
  assert.deepEqual(out.coupon, { points: 200, level: 'Gold' });
  assert.equal(out.tier, 'Gold');
  const plain = flyoutFns.flyoutStatsFrom({ isRewardsUser: true, userInfo: { balance: '10', promotions: [] } }, '12/24/2026');
  assert.equal(plain.coupon, undefined, 'no level data: no coupon key');
});

test('2.91.0: the goal box has the percent, the pick button, the notice and the coupon', () => {
  assert.match(source, /const TIER_COUPON = \{ 1: 0, 2: 100, 3: 200 \};/);
  assert.match(source, /function flyoutCoupon\(promos\) \{/);
  assert.match(source, /const coupon = flyoutCoupon\(promos\);\s*if \(coupon\) out\.coupon = coupon;/);
  assert.match(source, /if \(src\.coupon != null\) keys\.push\('coupon'\);/);
  assert.match(source, /const couponPts = !signedOut && stats\.coupon && Number\(stats\.coupon\.points\) > 0 \? Number\(stats\.coupon\.points\) : 0;/);
  assert.match(source, /reached = goalMath\(stats\.points, goalPointsLive\(goal\), paceOf\(readPtsHistory\(\), stats\.today, todayKey\(\)\), couponPts\);/);
  assert.match(source, /const readyTxt = reached && reached\.reached \? 'you can redeem it now' : \(reached && reached\.reachedWithCoupon \? 'ready with your ' \+ fmtPts\(reached\.coupon\) \+ ' pts coupon' : ''\);/);
  assert.match(source, /refs\.goalReady\.setAttribute\('data-ready', reached && reached\.reached \? 'yes' : \(readyTxt \? 'coupon' : ''\)\);/);
  assert.match(source, /const showCouponLink = !!\(reached && reached\.reachedWithCoupon && !reached\.reached && !signedOut\);/);
  assert.match(source, /refs\.goalCoupon\.textContent = lvl \+ 'coupon: ' \+ fmtPts\(couponPts\) \+ ' pts off one reward this month';/);
  assert.match(source, /refs\.goalPct\.textContent = Math\.round\(reached\.percent\) \+ '%';/);
});

test('2.91.0: the new goal elements are built, inserted and wired', () => {
  assert.match(source, /const goalPct = el\('span', \{ class: 'goal-pct', hidden: true, text: '', title: 'Progress toward the goal' \}\);/);
  assert.match(source, /const goalPick = el\('button', \{ class: 'goal-pick', type: 'button', text: 'pick reward', title: 'Pick the reward you want to redeem from your live catalog' \}\);/);
  assert.match(source, /const goalReady = el\('span', \{ class: 'goal-ready', hidden: true, role: 'status', text: '' \}\);/);
  assert.match(source, /const goalRedeemCoupon = el\('a', \{ class: 'goal-redeem-coupon', hidden: true, target: '_blank', rel: 'noreferrer noopener', text: 'open redeem page', title: 'Open the Rewards redeem page to pick this reward with your coupon' \}\);/);
  assert.match(source, /const goalCoupon = el\('div', \{ class: 'goal-coupon', hidden: true, text: '' \}\);/);
  assert.match(source, /el\('div', \{ class: 'goal-head' \}, icon\('flag', 13\), el\('span', \{ class: 'goal-label', text: 'Goal' \}\), goalName, goalPct, goalPick, goalBtnEdit\),/);
  assert.match(source, /goalBox\.insertBefore\(goalReady, goalRedeem\);\s*goalBox\.insertBefore\(goalRedeemCoupon, liveNode\);\s*goalBox\.insertBefore\(goalCoupon, goalReady\);/);
  assert.match(source, /refs\.goalReady = goalReady;\s*refs\.goalRedeemCoupon = goalRedeemCoupon;\s*refs\.goalCoupon = goalCoupon;\s*refs\.goalPct = goalPct;\s*refs\.goalPick = goalPick;/);
  assert.match(source, /goalPick\.addEventListener\('click', function \(\) \{ goalBtnEdit\.click\(\); \}\);/);
});

test('2.91.0: the new goal styles stay in their own mode', () => {
  assert.match(source, /'\.goal-pct\{flex:0 0 auto;font-size:11px;font-weight:800;color:var\(--brass\);font-variant-numeric:tabular-nums\}'/);
  assert.match(source, /'\.goal-pick\{flex:0 0 auto;border:1px solid var\(--line\);/);
  assert.match(source, /'\.goal-ready\{display:inline-flex;align-items:center;gap:6px;margin-top:7px;margin-right:6px;padding:5px 10px;border-radius:999px;/);
  assert.match(source, /'\.goal-ready\[data-ready="coupon"\]\{color:var\(--brass\);/);
  assert.match(source, /'\.goal-redeem-coupon\{[^}]*text-decoration:none/);
  assert.match(source, /'\.goal-redeem-coupon\[hidden\]\{display:none\}'/);
  assert.match(source, /'\.goal-coupon\{margin-top:4px;font-size:11px;font-weight:700;color:var\(--brass\);line-height:1\.35\}'/);
  assert.match(source, /'\.card\[data-ui="advanced"\] \.goal-pct,\.card\[data-ui="advanced"\] \.goal-pick\{display:none\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.goal-coupon\{display:none\}'/);
});

test('2.91.0: the research doc covers the 2026 Rewards changes', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-2.91.0.md'), 'utf8');
  for (const word of ['Member', 'Silver', 'Gold', 'coupon', 'STAR', 'search cap', 'stamps', 'streak protection', 'Xbox', 'Game Pass', '2.91.0']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('2.91.0: version pins', () => {
  assert.match(source, /@version\s+2\.91\.0/);
  assert.match(source, /const VERSION = '2\.91\.0';/);
});
