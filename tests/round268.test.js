'use strict';

// 2.97.0 checks (no browser, no network):
// 1) the Star bonus goal is done when the month's Star bonus is COMPLETE
//    (level_info state COMPLETE), also on a page goal and on the star chip;
// 2) the Edge Browsing Streak shows as off on Bing pages too when its toggle
//    is deactivated (the flyout check-in partner toggleDescription);
// 3) the Level up activities goal comes from level_info (6/2 done);
// 4) the /earn card status reads labels that follow a number with no space
//    ("+10Unlocks tomorrow", "10Completed", "10Claim", "10In progress");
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

test('2.97.0: the Star bonus goal is done when the month Star bonus is COMPLETE', () => {
  const goalsForDisplay = new Function(extractFn('goalsForDisplay') + '\nreturn goalsForDisplay;')();
  const mb = {
    level: { points: 700, done: true, state: 'COMPLETE' },
    dse: { points: 350, done: false, state: 'PENDING' },
    star: { points: 3500, progress: 50, done: true, state: 'COMPLETE' }
  };
  const live = goalsForDisplay({ monthlyBonuses: mb, starBonus: { done: 50, max: 3500, text: 'Earn up to 3500 bonus points' } });
  const star = live.find((g) => g.id === 'star-bonus');
  assert.equal(star.status, 'done', 'COMPLETE means the month Star bonus is final');
  assert.deepEqual(star.progress, { done: 50, max: 3500 });
  assert.equal(star.points, 3500);
  const pending = goalsForDisplay({ monthlyBonuses: { star: { points: 3500, progress: 50, done: false, state: 'PENDING' } } });
  assert.equal(pending.find((g) => g.id === 'star-bonus').status, 'pending', 'PENDING stays pending');
  const noMb = goalsForDisplay({ starBonus: { done: 50, max: 3500 } });
  assert.equal(noMb.find((g) => g.id === 'star-bonus').status, 'pending', 'no monthlyBonuses: the old rule stays');
  const page = goalsForDisplay({
    goals: [{ id: 'earn-star-bonus', title: 'Star bonus', points: 3500, progress: { done: 50, max: 3500 }, status: 'pending', group: 'Level up' }],
    monthlyBonuses: mb,
    starBonus: { done: 50, max: 3500 }
  });
  assert.equal(page.filter((g) => g.title === 'Star bonus').length, 1, 'no duplicate Star bonus goal');
  assert.equal(page.find((g) => g.title === 'Star bonus').status, 'done', 'the page goal gets the done state');
  const chip = new Function('fmtPts', extractFn('streakExtras') + '\nreturn streakExtras;')((n) => String(n));
  const chips = chip({ starBonus: { done: 50, max: 3500, text: 'Earn up to 3500 bonus points' }, monthlyBonuses: mb });
  assert.equal(chips[0].key, 'star');
  assert.equal(chips[0].text, 'star 50/3500');
  assert.equal(chips[0].done, true, 'the star chip is done when the month Star bonus is COMPLETE');
  const chipOff = chip({ starBonus: { done: 50, max: 3500, text: 'Earn up to 3500 bonus points' } });
  assert.equal(chipOff[0].done, false, 'no monthlyBonuses: the chip stays open');
});

test('2.97.0: the Edge Browsing Streak is off on Bing pages too when its toggle is deactivated', () => {
  const code = [
    'const TIER_CAPS = { 1: 25, 2: 50, 3: 100 };',
    "const DAILY_RESET_TZ = 'America/Los_Angeles';",
    extractFn('dailyDayKey'),
    extractFn('tierOf'),
    extractFn('flyoutNum'),
    extractFn('flyoutTrue'),
    extractFn('flyoutCheckIn'),
    'return { flyoutCheckIn: flyoutCheckIn };'
  ].join('\n');
  const fns = new Function(code)();
  const promos = [{
    attributes: {
      type: 'daily_checkin',
      partner_bing_completed: 'True',
      partner_bing_currentStep: '2',
      partner_bing_totalSteps: '7',
      partner_bing_points: '[5,5,5,5,5,5,100]',
      partner_bing_title: 'DailyCheckIn_Bing_Title',
      partner_bing_streakEnabled: 'True',
      partner_edge_completed: 'False',
      partner_edge_currentStep: '1',
      partner_edge_totalSteps: '7',
      partner_edge_points: '[5,10,20,30,40,80,120]',
      partner_edge_title: 'DailyCheckIn_Edge_Title',
      partner_edge_streakEnabled: 'True',
      partner_edge_hasToggle: 'True',
      partner_edge_toggleDescription: 'DailyCheckIn_Edge_tooltipDescription_Deactivated',
      partner_outlook_completed: 'False',
      partner_outlook_currentStep: '1',
      partner_outlook_totalSteps: '7',
      partner_outlook_points: '[5,5,5,5,5,5,100]',
      partner_outlook_title: 'DailyCheckIn_Outlook_Title',
      partner_outlook_streakEnabled: 'False',
      partner_outlook_toggleDescription: 'DailyCheckIn_Outlook_toggleDescription'
    }
  }];
  const list = fns.flyoutCheckIn(promos, {});
  const bing = list.find((p) => p.key === 'bing');
  assert.equal(bing.enabled, true, 'a partner with no toggle stays enabled');
  assert.equal(bing.done, true);
  const edge = list.find((p) => p.key === 'edge');
  assert.equal(edge.enabled, false, 'the deactivated toggle turns the Edge streak off');
  assert.equal(edge.prize, 120);
  const outlook = list.find((p) => p.key === 'outlook');
  assert.equal(outlook.enabled, false, 'streakEnabled False still turns a partner off');
  const goalsForDisplay = new Function(extractFn('goalsForDisplay') + '\nreturn goalsForDisplay;')();
  const goals = goalsForDisplay({ goals: [], checkIn: list });
  const edgeGoal = goals.find((g) => g.id === 'streak-edge');
  assert.equal(edgeGoal.status, 'off', 'the Edge goal shows as off on Bing pages');
  assert.equal(edgeGoal.points, 120);
  assert.equal(goals.find((g) => g.id === 'streak-bing').status, 'done');
});

test('2.97.0: the Level up activities goal comes from level_info', () => {
  const goalsForDisplay = new Function(extractFn('goalsForDisplay') + '\nreturn goalsForDisplay;')();
  const list = goalsForDisplay({ monthlyBonuses: { actions: { done: 6, need: 2 } } });
  const goal = list.find((g) => g.id === 'level-actions');
  assert.ok(goal, 'the Level up activities goal is in the list');
  assert.equal(goal.title, 'Level up activities');
  assert.deepEqual(goal.progress, { done: 6, max: 2 });
  assert.equal(goal.status, 'done', '6 of 2 needed is done');
  assert.equal(goal.group, 'Level up');
  assert.equal(goal.points, null);
  const open = goalsForDisplay({ monthlyBonuses: { actions: { done: 1, need: 2 } } });
  assert.equal(open.find((g) => g.id === 'level-actions').status, 'pending');
  const none = goalsForDisplay({ monthlyBonuses: { level: { points: 700, done: true } } });
  assert.equal(none.some((g) => g.id === 'level-actions'), false, 'no actions: no goal');
  const zero = goalsForDisplay({ monthlyBonuses: { actions: { done: 0, need: 0 } } });
  assert.equal(zero.some((g) => g.id === 'level-actions'), false, 'no need: no goal');
  const page = goalsForDisplay({
    goals: [{ id: 'earn-level-up-activities', title: 'Level up activities', points: null, progress: { done: 1, max: 2 }, status: 'pending', group: 'Level up' }],
    monthlyBonuses: { actions: { done: 6, need: 2 } }
  });
  assert.equal(page.filter((g) => g.title === 'Level up activities').length, 1, 'a page goal wins');
});

test('2.97.0: readEarnGoals reads status labels that follow a number with no space', () => {
  const code = [
    "const EARN_SECTIONS = [{ sel: '#exploreonbing', group: 'Explore on Bing' }];",
    extractFn('earnCardHva'),
    extractFn('earnCardTitle'),
    extractFn('earnCardPoints'),
    extractFn('earnSectionProgress'),
    extractFn('readEarnGoals'),
    'return readEarnGoals;'
  ].join('\n');
  const readEarnGoals = new Function(code)();
  const card = (title, raw) => ({
    textContent: raw,
    getAttribute: () => null,
    closest: () => null,
    querySelector: (sel) => {
      if (/h3|h2|text-globalBody2Strong|line-clamp|img/.test(sel)) return { textContent: title, getAttribute: () => null };
      return null;
    },
    querySelectorAll: (sel) => {
      if (/text-metadata/.test(sel)) return [{ textContent: '+10' }];
      return [];
    }
  });
  const sec = (cards) => ({ querySelectorAll: (sel) => (/group\/ctrl/.test(sel) ? cards : []) });
  const doc = (map) => ({ querySelector: (sel) => map[sel] || null });
  const goals = readEarnGoals(doc({ '#exploreonbing': sec([
    card('Take off soon', 'Take off soon Search on Bing to book affordable flights for your next trip +10Unlocks tomorrow'),
    card('Bank smarter', 'Bank smarter Search on Bing to compare checking and savings account options 10Completed'),
    card('Claim card', 'Claim card 10Claim'),
    card('Started card', 'Started card 10In progress'),
    card('Done card', 'Done card 10Done')
  ]) }));
  const byTitle = {};
  goals.forEach((g) => { byTitle[g.title] = g; });
  assert.equal(byTitle['Take off soon'].status, 'locked', '+10Unlocks tomorrow is locked');
  assert.equal(byTitle['Take off soon'].points, 10);
  assert.equal(byTitle['Bank smarter'].status, 'done', '10Completed is done');
  assert.equal(byTitle['Claim card'].status, 'claim', '10Claim is claim');
  assert.equal(byTitle['Started card'].status, 'pending', '10In progress is pending');
  assert.equal(byTitle['Done card'].status, 'done', '10Done is done');
});

test('2.97.0: version pins and wiring', () => {
  assert.match(source, /@version\s+2\.97\.0/);
  assert.match(source, /const VERSION = '2\.97\.0';/);
  assert.match(source, /const starDone = !!\(mb && mb\.star && mb\.star\.done === true\);/);
  assert.match(source, /status: \(sd >= sm \|\| starDone\) \? 'done' : 'pending'/);
  assert.match(source, /const starDone = !!\(s\.monthlyBonuses && s\.monthlyBonuses\.star && s\.monthlyBonuses\.star\.done === true\);/);
  assert.match(source, /done: done >= max \|\| starDone/);
  assert.match(source, /!\/deactivated\/i\.test\(String\(a\['partner_' \+ k \+ '_toggleDescription'\] \|\| ''\)\)/);
  assert.match(source, /if \(mb && mb\.actions && Number\(mb\.actions\.need\) > 0 && !has\('level-actions'\) && !hasTitle\('Level up activities'\)\)/);
  assert.match(source, /const actGoal = \{ id: 'level-actions', title: 'Level up activities', points: null, progress: \{ done: ad, max: an \}, status: ad >= an \? 'done' : 'pending', group: 'Level up' \};/);
  assert.match(source, /if \(at >= 0\) list\.splice\(at \+ 1, 0, actGoal\); else list\.push\(actGoal\);/);
  assert.ok(source.includes("const wb = '(?:^|[^a-z])';"), 'the label word start is any non-letter');
  assert.ok(source.includes("wb + 'unlocks? tomorrow\\\\b|' + wb + 'blocked\\\\b|' + wb + 'unlock (?:at|with|by|when)\\\\b'"), 'the locked labels read after a number too');
});
