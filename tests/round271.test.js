'use strict';

// 2.96.0 checks (no browser, no network):
// 1) dayWorkLeft ignores the Quests group: the multi-day quests and the
//    monthly punch cards are not work a run can finish today, so the /earn
//    page says "done for today" and the status line stops listing quests;
// 2) the flight cards search "affordable flights to new york" (the community
//    term for "Take off soon") and keep "cheap flights to new york" as the
//    second term;
// 3) the Level up activities goal sits inside the Level up group (one group
//    header in the panel, not a second one after Keep earning);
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

const rulesCode = () => source.match(/const EXPLORE_RULES = \[[\s\S]*?\n    \];/)[0];
const altsCode = () => source.match(/const EXPLORE_ALTS = \{[\s\S]*?\n    \};/)[0];
const queryFns = () => new Function(rulesCode() + '\n' + extractFn('exploreQueryFor') + '\nreturn exploreQueryFor;')();
const altFns = () => new Function(altsCode() + '\n' + extractFn('exploreAltFor') + '\nreturn exploreAltFor;')();

test('2.96.0: dayWorkLeft ignores the Quests group (quests and monthly punch cards)', () => {
  const work = new Function('searchesLeft', 'goalsForDisplay', 'dailyDoneToday', 'fmtPts',
    extractFn('dayWorkLeft') + '\n' + extractFn('dayDoneToday') + '\n' + extractFn('pendingTaskNames')
    + '\nreturn { dayWorkLeft: dayWorkLeft, dayDoneToday: dayDoneToday, pendingTaskNames: pendingTaskNames };'
  )(() => 0, (s) => s.goals || [], () => true, (n) => String(n));
  const quests = [
    { id: 'earn-spotify-playlists-on-the-house', title: 'Spotify playlists on the house', status: 'pending', progress: { done: 1, max: 6 }, group: 'Quests' },
    { id: 'earn-it-s-on-us-3-month-trial-of-discord-nitro', title: "It's on us: 3-month trial of Discord Nitro", status: 'pending', progress: { done: 1, max: 4 }, group: 'Quests' },
    { id: 'earn-december-trends-to-explore-shopping-seasonal-ess', title: 'December trends to explore: shopping, seasonal essentials, tech, and AI', points: 50, progress: { done: 1, max: 5 }, status: 'pending', group: 'Quests' },
    { id: 'earn-make-the-most-of-december-digital-picks-year-end', title: 'Make the most of December: digital picks, year-end deals, New Year plans, and tr', points: 50, progress: { done: 1, max: 4 }, status: 'pending', group: 'Quests' }
  ];
  const st = { left: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: quests };
  const w = work.dayWorkLeft(st);
  assert.equal(w.any, false, 'quests and monthly punch cards are not work a run can finish today');
  assert.equal(w.goals.length, 0);
  assert.equal(work.dayDoneToday(st), true, 'a finished run with only quests left is done for today');
  assert.deepEqual(work.pendingTaskNames(st), [], 'the status line does not list the quests');
  const mixed = work.dayWorkLeft({ left: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: quests.concat([
    { id: 'explore-take-off-soon', title: 'Take off soon', points: 10, status: 'pending', group: 'Explore on Bing' },
    { id: 'wrapped-quiz', title: 'Wrapped quiz', points: 30, status: 'pending' }
  ]) });
  assert.equal(mixed.any, true, 'an open Explore card or a pending page goal is still work');
  assert.deepEqual(mixed.goals.map((g) => g.title), ['Take off soon', 'Wrapped quiz'], 'only the real work goals stay');
  const claim = work.dayWorkLeft({ left: 0, dailySetDone: 3, dailySetMax: 3, claimable: 30, goals: quests });
  assert.equal(claim.any, true, 'a claim is still work');
  assert.equal(work.dayDoneToday({ left: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: quests.concat([{ id: 'wrapped-quiz', title: 'Wrapped quiz', status: 'pending' }]) }), false, 'a pending goal keeps the day open');
});

test('2.96.0: the flight cards search "affordable flights to new york" and keep "cheap flights to new york" as the second term', () => {
  const q = queryFns();
  const alt = altFns();
  const takeoff = q('Take off soon', 'Search on Bing to book affordable flights for your next trip');
  assert.deepEqual(takeoff, { query: 'affordable flights to new york', key: 'flight' });
  assert.ok(takeoff.query.includes('affordable flights'), 'the community term for Take off soon');
  assert.ok(takeoff.query.includes('flights to new york'), 'still the flights to [city] term for Plan a quick getaway');
  const getaway = q('Plan a quick getaway', 'Search on Bing for flights to new york');
  assert.deepEqual(getaway, { query: 'affordable flights to new york', key: 'flight' });
  assert.equal(alt('flight'), 'cheap flights to new york', 'the old term is the second try');
  assert.equal(alt('parking'), '', 'a key with no second term');
  assert.match(source, /flight: 'cheap flights to new york'/, 'the flight second term is in EXPLORE_ALTS');
});

test('2.96.0: the Level up activities goal sits inside the Level up group', () => {
  const goalsForDisplay = new Function(extractFn('goalsForDisplay') + '\nreturn goalsForDisplay;')();
  const page = {
    goals: [
      { id: 'earn-stamp-bonus', title: 'Stamp bonus', points: 1000, progress: { done: 8, max: 12 }, status: 'pending', group: 'Streaks' },
      { id: 'earn-complete-the-daily-set-for-7-days-in-a-row', title: 'Complete the Daily Set for 7 days in a row', status: 'pending', group: 'Level up' },
      { id: 'earn-spotify-playlists-on-the-house', title: 'Spotify playlists on the house', status: 'pending', group: 'Quests' },
      { id: 'earn-the-roots-of-hip-hop-15', title: 'The roots of hip hop', points: 15, status: 'done', group: 'Keep earning' }
    ],
    monthlyBonuses: { level: { points: 700, done: true }, actions: { done: 6, need: 2 } }
  };
  const list = goalsForDisplay(page);
  assert.deepEqual(list.map((g) => g.id), [
    'earn-stamp-bonus',
    'earn-complete-the-daily-set-for-7-days-in-a-row',
    'level-bonus',
    'level-actions',
    'earn-spotify-playlists-on-the-house',
    'earn-the-roots-of-hip-hop-15'
  ], 'the Level up goals and the activities goal stay together, before Quests');
  const groups = list.map((g) => g.group).join('|');
  assert.equal(groups, 'Streaks|Level up|Level up|Level up|Quests|Keep earning', 'one Level up group, no second header at the end');
  const empty = goalsForDisplay({ monthlyBonuses: { actions: { done: 1, need: 2 } } });
  assert.deepEqual(empty.map((g) => g.id), ['level-actions'], 'no Level up goal yet: it is added');
  const star = goalsForDisplay({ monthlyBonuses: { star: { points: 3500, progress: 50, done: false }, actions: { done: 2, need: 2 } } });
  assert.deepEqual(star.map((g) => g.id), ['star-bonus', 'level-actions'], 'it comes after the Star bonus');
  assert.equal(star[1].status, 'done');
});

test('2.96.0: version pins and wiring', () => {
  assert.match(source, /@version\s+2\.96\.0/);
  assert.match(source, /const VERSION = '2\.96\.0';/);
  assert.match(source, /if \(g\.group === 'Quests'\) return false;/);
  assert.match(source, /\{ key: 'flight', words: \[[^\]]*\], query: function \(\) \{ return 'affordable flights to new york'; \} \}/);
  assert.match(source, /const actGoal = \{ id: 'level-actions', title: 'Level up activities', points: null, progress: \{ done: ad, max: an \}, status: ad >= an \? 'done' : 'pending', group: 'Level up' \};/);
  assert.match(source, /if \(at >= 0\) list\.splice\(at \+ 1, 0, actGoal\); else list\.push\(actGoal\);/);
  assert.match(source, /flight: 'cheap flights to new york'/);
});
