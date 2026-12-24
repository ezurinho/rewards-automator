'use strict';

// 2.87.0 checks (no browser, no network):
// 1) goalsForDisplay keeps one group order on every page: the flyout on Bing
//    pages pushed Explore on Bing, Keep earning, Streaks and Level up in a
//    different order than /earn. The list now always reads Daily set,
//    Streaks, Explore on Bing, Level up, Quests, Keep earning, Microsoft,
//    and any other group last; the goals inside a group keep their order;
// 2) the /earn list stays in the same order and the synthetic More
//    activities and Punch cards rows sit right under Daily set;
// 3) streakSummary skips the check-in partners with the toggle off (Edge,
//    Outlook, Visual Search), like the RSC streaks do on /earn;
// 4) version pins and wiring.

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

const goalsFn = () => new Function(extractFn('goalsForDisplay') + '\nreturn goalsForDisplay;')();

// The live flyout stats of 2026-12-23 (trimmed): the flyout lists the
// Explore cards first, then the Keep earning cards, then the streaks and
// the Level up tasks.
const flyoutOnly = () => ({
  goals: [],
  dailySetDone: 3,
  dailySetMax: 3,
  exploreCards: [
    { offerId: 'ENUS_explore_takeoff', title: 'Take off soon', points: 10, complete: false, unlocked: false },
    { offerId: 'ENUS_explore_bank', title: 'Bank smarter', points: 10, complete: true, unlocked: true }
  ],
  moreOffers: [
    { offerId: 'WW_more_hiphop', title: 'The roots of hip hop', points: 15, complete: true },
    { offerId: 'WW_more_puzzle', title: 'Complete this puzzle', points: 10, complete: true }
  ],
  checkIn: [
    { key: 'bing', label: 'Search with Bing', done: true, step: 2, total: 7, prize: 100, enabled: true },
    { key: 'dset', label: 'Daily Set', done: false, step: 6, total: 7, prize: 100, enabled: true },
    { key: 'sapphire', label: 'Check in to Bing App', done: true, step: 2, total: 7, prize: 50, enabled: true },
    { key: 'edge', label: 'Browse with Edge', done: false, step: 1, total: 7, prize: 120, enabled: false },
    { key: 'outlook', label: 'Read Outlook emails', done: false, step: 1, total: 7, prize: 100, enabled: false },
    { key: 'visualsearch', label: 'Complete a Visual Search', done: false, step: 1, total: 7, prize: 100, enabled: false }
  ],
  stamps: { done: 8, max: 12, points: 1000 },
  streakBonus: { done: 6, total: 10, points: 150, text: 'Nice work!' },
  starBonus: { done: 50, max: 3500, text: 'Star bonus' },
  levelTasks: [
    { key: 'dailyset', title: 'Complete the Daily Set for 7 days in a row', done: 5, max: 7, complete: false }
  ],
  monthlyBonuses: {
    level: { points: 700, done: true, state: 'COMPLETE' },
    dse: { points: 350, done: false, state: 'PENDING' },
    star: { points: 3500, progress: 50, done: true, state: 'COMPLETE' },
    actions: { done: 6, need: 2 }
  }
});

const groupSeq = (list) => {
  const out = [];
  let last = '%%';
  list.forEach((g) => { const key = g.group || ''; if (key !== last) { out.push(key); last = key; } });
  return out;
};

test('2.87.0: goalsForDisplay keeps one group order on the Bing pages too', () => {
  const goalsForDisplay = goalsFn();
  const list = goalsForDisplay(flyoutOnly());
  assert.deepEqual(groupSeq(list), ['', 'Streaks', 'Explore on Bing', 'Level up', 'Keep earning'], 'Daily set, Streaks, Explore on Bing, Level up, Keep earning: the same order as /earn');
  assert.equal(list[0].id, 'daily-set');
  assert.equal(list[0].status, 'done');
  assert.equal(list[0].progress.done, 3);
  const streaks = list.filter((g) => g.group === 'Streaks');
  assert.deepEqual(streaks.map((g) => g.id), ['streak-bing', 'streak-dset', 'streak-sapphire', 'streak-edge', 'streak-outlook', 'streak-visualsearch', 'stamps', 'streak-bonus'], 'the goals inside a group keep their order');
  assert.equal(streaks[3].status, 'off', 'the off streaks stay off');
  assert.equal(streaks[0].points, 100, 'the streak prize stays');
  assert.equal(streaks[6].points, 1000, 'the Stamp bonus keeps its points');
  const explore = list.filter((g) => g.group === 'Explore on Bing');
  assert.deepEqual(explore.map((g) => g.title), ['Take off soon', 'Bank smarter'], 'the Explore cards keep their order');
  assert.equal(explore[0].status, 'locked');
  assert.equal(explore[1].status, 'done');
  const level = list.filter((g) => g.group === 'Level up');
  assert.deepEqual(level.map((g) => g.id), ['level-dailyset', 'level-bonus', 'dse-bonus', 'star-bonus', 'level-actions']);
  const keep = list.filter((g) => g.group === 'Keep earning');
  assert.deepEqual(keep.map((g) => g.title), ['The roots of hip hop', 'Complete this puzzle']);
});

test('2.87.0: the /earn order, the synthetic rows and unknown groups', () => {
  const goalsForDisplay = goalsFn();
  const page = {
    goals: [
      { id: 'earn-bing-search-streak-5', title: 'Bing Search Streak', points: 5, progress: { done: 2, max: 7 }, status: 'done', group: 'Streaks' },
      { id: 'earn-bank-smarter-10', title: 'Bank smarter', points: 10, status: 'done', group: 'Explore on Bing' },
      { id: 'earn-level-bonus', title: 'Level bonus', points: 700, status: 'done', group: 'Level up' },
      { id: 'earn-spotify', title: 'Spotify playlists on the house', status: 'pending', group: 'Quests' },
      { id: 'earn-hip-hop-15', title: 'The roots of hip hop', points: 15, status: 'pending', group: 'Keep earning' },
      { id: 'earn-microsoft-something', title: 'Microsoft something', points: 5, status: 'pending', group: 'Microsoft' },
      { id: 'earn-other-something', title: 'Other something', points: 5, status: 'pending', group: 'Other' }
    ]
  };
  const list = goalsForDisplay(page);
  assert.deepEqual(list.map((g) => g.id), ['earn-bing-search-streak-5', 'earn-bank-smarter-10', 'earn-level-bonus', 'earn-spotify', 'earn-hip-hop-15', 'earn-microsoft-something', 'earn-other-something'], 'the /earn order stays, Microsoft before an unknown group');
  assert.deepEqual(groupSeq(list), ['Streaks', 'Explore on Bing', 'Level up', 'Quests', 'Keep earning', 'Microsoft', 'Other']);
  const mixed = goalsForDisplay(Object.assign({}, flyoutOnly(), { goals: page.goals }));
  assert.deepEqual(groupSeq(mixed), ['', 'Streaks', 'Explore on Bing', 'Level up', 'Quests', 'Keep earning', 'Microsoft', 'Other'], 'the page goals and the flyout goals mix in one group order');
  assert.equal(mixed[0].id, 'daily-set');
  assert.equal(mixed.filter((g) => g.title === 'Bank smarter').length, 1, 'the page Explore card wins over the flyout one');
  const synthetic = goalsForDisplay(Object.assign({}, flyoutOnly(), { bonusMax: 2, bonusDone: 1, bonusOpen: 1, punchMax: 1, punchDone: 0, punchOpen: 1 }));
  assert.deepEqual(synthetic.slice(0, 3).map((g) => g.id), ['daily-set', 'more-activities', 'punch-cards'], 'More activities and Punch cards sit right under Daily set');
  assert.deepEqual(synthetic.slice(3).map((g) => g.group).filter((v, i, a) => i === 0 || a[i - 1] !== v), ['Streaks', 'Explore on Bing', 'Level up', 'Keep earning']);
});

test('2.87.0: streakSummary skips the off check-in partners', () => {
  const code = [
    'const fmtPts = (n) => String(Math.round(n)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",");',
    extractFn('streakLabel'),
    extractFn('checkInLabel'),
    extractFn('streakSummary'),
    'return streakSummary;'
  ].join('\n');
  const streakSummary = new Function(code)();
  const checkIn = flyoutOnly().checkIn;
  const sum = streakSummary([], checkIn);
  assert.deepEqual(sum.items.map((it) => it.label), ['search', 'daily set', 'app'], 'the Edge, Outlook and Visual Search streaks are off: no open chips');
  assert.equal(sum.text, '✓ search 2/7 · ○ daily set 5/7 · ✓ app 2/7');
  assert.equal(sum.done, 2);
  assert.equal(sum.total, 3);
  const onlyOff = streakSummary([], checkIn.filter((p) => p.enabled === false));
  assert.equal(onlyOff, null, 'only off streaks: no chips');
  const noFlag = streakSummary([], [{ key: 'bing', done: true, step: 2, total: 7, prize: 100 }]);
  assert.equal(noFlag.items.length, 1, 'a partner with no toggle flag stays');
  const rsc = streakSummary([{ partner: 'BingSearch', completedDays: 3, totalDays: 7, isCurrentDayCompleted: true }, { partner: 'Edge', completedDays: 0, totalDays: 7, isCurrentDayCompleted: false, isEnabled: false }], checkIn);
  assert.equal(rsc.items.length, 1, 'the RSC streaks still win and still skip the off ones');
});

test('2.87.0: version pins and wiring', () => {
  assert.match(source, /@version\s+2\.87\.0/);
  assert.match(source, /const VERSION = '2\.87\.0';/);
  assert.match(source, /const groupOrder = \['', 'Streaks', 'Explore on Bing', 'Level up', 'Quests', 'Keep earning', 'Microsoft'\];/);
  assert.match(source, /const groupRank = function \(g\) \{ const at = groupOrder\.indexOf\(String\(\(g && g\.group\) \|\| ''\)\); return at < 0 \? groupOrder\.length : at; \};/);
  assert.match(source, /list\.sort\(function \(a, b\) \{ return groupRank\(a\) - groupRank\(b\); \}\);/);
  assert.match(source, /if \(p\.enabled === false\) return;/);
  assert.match(source, /const sum = signedOut \? null : streakSummary\(stats\.streaks, stats\.checkIn\);/);
});
