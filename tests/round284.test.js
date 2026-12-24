'use strict';

// 2.85.0 checks (no browser, no network):
// 1) the dashboard "Your activity" card "Mobile App / Check-in: 1/1" is not
//    the mobile search counter: parseRewardsText and readRewardsFromPage skip
//    it, so the dashboard ring reads 200 of 200 pts and Mobile 0/0;
// 2) the flyout Explore cards carry locked_category_criteria ("tomorrow") as
//    unlockNote, and goalsForDisplay shows "unlocks tomorrow" on the locked
//    Explore goals on every page (dashboard, /redeem, Bing, /earn);
// 3) the Daily Set Streak goal gets a "cards done" note when the 3 Daily set
//    cards are done and the check-in partner is still pending;
// 4) streakSummary reads the streak prize from the RSC dailyPoints;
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

const goalsFn = () => new Function(extractFn('goalsForDisplay') + '\nreturn goalsForDisplay;')();

test('2.85.0: parseRewardsText skips the Mobile App check-in card and keeps the mobile search counter', () => {
  const toInt = (t) => { const n = parseInt(String(t == null ? '' : t).replace(/,/g, ''), 10); return Number.isFinite(n) ? n : null; };
  const parseRewardsText = new Function('deps', 'const toInt = deps.toInt;\n' + extractFn('parseRewardsText') + '\nreturn parseRewardsText;')({ toInt });
  const dash = parseRewardsText('Available points\n11,453\nBing search 200/200\nMobile App\nCheck-in: 1/1');
  assert.equal(dash.mobile, undefined, 'the Mobile App card is not the mobile search counter');
  assert.equal(dash.mobileMax, undefined);
  assert.equal(dash.desktop, 200);
  assert.equal(dash.desktopMax, 200);
  const oneLine = parseRewardsText('Mobile App 1/1');
  assert.equal(oneLine.mobile, undefined, 'a one-line Mobile App card is skipped too');
  const real = parseRewardsText('Mobile search 0/0');
  assert.equal(real.mobile, 0);
  assert.equal(real.mobileMax, 0);
  const plain = parseRewardsText('Mobile 0/0');
  assert.equal(plain.mobile, 0);
  assert.equal(plain.mobileMax, 0);
  const both = parseRewardsText('Mobile App\nCheck-in: 1/1\nMobile search 10/20');
  assert.equal(both.mobile, 10, 'the real mobile counter after the card still wins');
  assert.equal(both.mobileMax, 20);
});

test('2.85.0: readRewardsFromPage skips the Mobile App card text and reads the real mobile counter', () => {
  const code = [
    'const onRewardsHost = () => true;',
    'const location = { hostname: "rewards.bing.com" };',
    'const document = deps.doc;',
    'const parseRewardsText = () => ({ desktop: 200, desktopMax: 200 });',
    'const toInt = (t) => { const n = parseInt(String(t == null ? "" : t).replace(/,/g, ""), 10); return Number.isFinite(n) ? n : null; };',
    'const readPointsByLabel = () => null;',
    'const LBL_AVAILABLE = "available"; const LBL_TODAY = "today";',
    'const readSearchCounter = () => null;',
    'const parsePointsCounters = () => ({});',
    'const parseStreaksRsc = () => [];',
    'const readOffers = () => null;',
    'const readGoalsFromPage = () => [];',
    'const readClaimableFromPage = () => null;',
    extractFn('readRewardsFromPage'),
    'return readRewardsFromPage;'
  ].join('\n');
  const run = (text) => new Function('deps', code)({
    doc: { body: { innerText: text }, querySelector: () => null, documentElement: { innerHTML: '' } }
  })();
  const dash = run('Available points\n11,453\nBing search 200/200\nMobile App\nCheck-in: 1/1');
  assert.equal(dash.mobile, null, 'the dashboard Mobile App card is not a mobile counter');
  assert.equal(dash.mobileMax, null);
  assert.equal(dash.desktop, 200);
  assert.equal(dash.desktopMax, 200);
  const real = run('Available points\n11,453\nBing search 200/200\nMobile search 0/0');
  assert.equal(real.mobile, 0);
  assert.equal(real.mobileMax, 0);
  const both = run('Mobile App\nCheck-in: 1/1\nMobile search 10/20');
  assert.equal(both.mobile, 10);
  assert.equal(both.mobileMax, 20);
  assert.ok(extractFn('readRewardsFromPage').includes('if (!/app|check-?in/i.test(mb[0])) mob = mb;'), 'the skip is in readRewardsFromPage');
  assert.ok(extractFn('parseRewardsText').includes('if (!/app|check-?in/i.test(mbx[0])) mbm = mbx;'), 'the skip is in parseRewardsText');
});

test('2.85.0: the flyout Explore cards carry the unlock note from locked_category_criteria', () => {
  const code = [
    extractFn('flyoutNum'),
    extractFn('flyoutTrue'),
    extractFn('exploreUnlockNote'),
    extractFn('flyoutExploreOffers'),
    extractFn('flyoutExploreReport'),
    'return { exploreUnlockNote: exploreUnlockNote, flyoutExploreOffers: flyoutExploreOffers, flyoutExploreReport: flyoutExploreReport };'
  ].join('\n');
  const f = new Function(code)();
  assert.equal(f.exploreUnlockNote({ locked_category_criteria: 'tomorrow' }), 'unlocks tomorrow');
  assert.equal(f.exploreUnlockNote({ locked_category_criteria: 'in 2 days' }), 'unlocks in 2 days');
  assert.equal(f.exploreUnlockNote({ locked_category_criteria: '2 days' }), 'unlocks in 2 days');
  assert.equal(f.exploreUnlockNote({ locked_category_criteria: 'in 1 day' }), 'unlocks in 1 day');
  assert.equal(f.exploreUnlockNote({ locked_category_criteria: 'newLevel2' }), '', 'a level lock is not a day lock');
  assert.equal(f.exploreUnlockNote({}), '');
  const promos = [
    { name: 'ENUS_airlinetickets_exploreonbing_activation_Evergreen', attributes: { offerid: 'ENUS_airlinetickets_exploreonbing_activation_Evergreen', title: 'Take off soon\u200b', max: '10', is_unlocked: 'False', complete: 'False', locked_category_criteria: 'tomorrow' } },
    { name: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', attributes: { offerid: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', title: 'Bank smarter\u200b', max: '10', is_unlocked: 'True', complete: 'True', locked_category_criteria: 'tomorrow' } }
  ];
  const offers = f.flyoutExploreOffers(promos);
  assert.equal(offers.length, 2);
  assert.equal(offers[0].unlockNote, 'unlocks tomorrow', 'a locked card says when it opens');
  assert.equal(offers[1].unlockNote, '', 'an open card has no unlock note');
  const report = f.flyoutExploreReport({
    channel: 'BingFlyout',
    flyoutResult: {
      exploreOnBingPromotions: [
        { name: 'ENUS_airlinetickets_exploreonbing_activation_Evergreen', hash: 'h1', activityType: 'bingredirect', attributes: { title: 'Take off soon\u200b', max: '10', is_unlocked: 'False', complete: 'False', locked_category_criteria: 'tomorrow' } },
        { name: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', hash: 'h2', activityType: 'bingredirect', attributes: { title: 'Bank smarter\u200b', max: '10', is_unlocked: 'True', complete: 'True', locked_category_criteria: 'tomorrow' } }
      ]
    }
  });
  assert.equal(report.cards[0].unlockNote, 'unlocks tomorrow');
  assert.equal(report.cards[1].unlockNote, '');
});

test('2.85.0: goalsForDisplay shows unlocks tomorrow on the locked Explore goals on every page', () => {
  const goalsForDisplay = goalsFn();
  const newGoals = goalsForDisplay({
    goals: [],
    exploreCards: [
      { offerId: 'ENUS_airlinetickets_exploreonbing_activation_Evergreen', title: 'Take off soon', points: 10, complete: false, unlocked: false, unlockNote: 'unlocks tomorrow' },
      { offerId: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', title: 'Bank smarter', points: 10, complete: true, unlocked: true, unlockNote: '' }
    ]
  });
  const locked = newGoals.find((g) => g.title === 'Take off soon');
  assert.equal(locked.status, 'locked');
  assert.equal(locked.unlockNote, 'unlocks tomorrow', 'a new locked Explore goal gets the note');
  const done = newGoals.find((g) => g.title === 'Bank smarter');
  assert.equal(done.status, 'done');
  assert.equal(done.unlockNote, undefined);
  const withPage = goalsForDisplay({
    goals: [
      { id: 'explore-take-off-soon', title: 'Take off soon', points: 10, progress: null, status: 'locked', group: 'Explore on Bing' },
      { id: 'explore-park-with-ease', title: 'Park with ease', points: 10, progress: null, status: 'locked', group: 'Explore on Bing' }
    ],
    exploreCards: [
      { offerId: 'ENUS_airlinetickets_exploreonbing_activation_Evergreen', title: 'Take off soon', points: 10, complete: false, unlocked: false, unlockNote: 'unlocks tomorrow' },
      { offerId: 'ENUS_airportparking_exploreonbing_activation_Evergreen', title: 'Park with ease', points: 10, complete: false, unlocked: true, unlockNote: '' }
    ]
  });
  const hit = withPage.find((g) => g.title === 'Take off soon');
  assert.equal(hit.status, 'locked');
  assert.equal(hit.unlockNote, 'unlocks tomorrow', 'a locked page goal gets the note from the flyout card');
  const open = withPage.find((g) => g.title === 'Park with ease');
  assert.equal(open.unlockNote, undefined, 'an open card adds no note');
  const fromReport = goalsForDisplay({
    goals: [],
    exploreReport: { cards: [{ offerId: 'ENUS_flowerdelivery_exploreonbing_activation_Evergreen', title: 'Send a smile', points: 10, complete: false, unlocked: false, unlockNote: 'unlocks tomorrow' }] }
  });
  assert.equal(fromReport[0].unlockNote, 'unlocks tomorrow', 'the report cards work too');
});

test('2.85.0: goalsForDisplay marks the Daily Set Streak goal when the cards are done', () => {
  const goalsForDisplay = goalsFn();
  const streaks = [
    { partner: 'bing', completedDays: 2, totalDays: 7, currentDay: 2, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 5, 5, 5, 5, 100] },
    { partner: 'dailyset', completedDays: 5, totalDays: 7, currentDay: 5, isCurrentDayCompleted: false, isEnabled: true, dailyPoints: [30, 30, 30, 30, 30, 30, 100] }
  ];
  const done = goalsForDisplay({ goals: [], dailySetDone: 3, dailySetMax: 3, streaks: streaks });
  const dset = done.find((g) => g.id === 'streak-dailyset');
  assert.equal(dset.status, 'pending');
  assert.equal(dset.note, 'cards done');
  assert.match(dset.noteTitle, /Daily set cards are done today/);
  assert.equal(done.find((g) => g.id === 'streak-bing').note, undefined, 'other streaks get no note');
  const notDone = goalsForDisplay({ goals: [], dailySetDone: 1, dailySetMax: 3, streaks: streaks });
  assert.equal(notDone.find((g) => g.id === 'streak-dailyset').note, undefined, 'cards not done: no note');
  const streakDone = goalsForDisplay({ goals: [], dailySetDone: 3, dailySetMax: 3, streaks: [{ partner: 'dailyset', completedDays: 6, totalDays: 7, currentDay: 6, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [30, 30, 30, 30, 30, 30, 100] }] });
  assert.equal(streakDone.find((g) => g.id === 'streak-dailyset').status, 'done');
  assert.equal(streakDone.find((g) => g.id === 'streak-dailyset').note, undefined, 'a done streak gets no note');
  const checkIn = goalsForDisplay({
    goals: [],
    dailySetDone: 3,
    dailySetMax: 3,
    checkIn: [{ key: 'dset', label: 'Daily Set', done: false, step: 6, total: 7, prize: 100, enabled: true }]
  });
  const ci = checkIn.find((g) => g.id === 'streak-dset');
  assert.equal(ci.status, 'pending');
  assert.equal(ci.note, 'cards done', 'the check-in fallback goal gets the note too');
  const earnPage = goalsForDisplay({
    goals: [{ id: 'earn-daily-set-streak-30', title: 'Daily Set Streak', points: 100, progress: { done: 5, max: 7 }, status: 'pending', group: 'Streaks' }],
    dailySetDone: 3,
    dailySetMax: 3
  });
  assert.equal(earnPage.find((g) => g.title === 'Daily Set Streak').note, 'cards done', 'the /earn page goal gets the note');
});

test('2.85.0: streakSummary reads the streak prize from the RSC dailyPoints', () => {
  const code = [
    extractFn('streakLabel'),
    extractFn('checkInLabel'),
    extractFn('streakSummary'),
    'return streakSummary;'
  ].join('\n');
  const streakSummary = new Function(code)();
  const sum = streakSummary([
    { partner: 'BingSearch', completedDays: 2, totalDays: 7, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 5, 5, 5, 5, 100] },
    { partner: 'DailySet', completedDays: 5, totalDays: 7, isCurrentDayCompleted: false, isEnabled: true, dailyPoints: [30, 30, 30, 30, 30, 30, 100] },
    { partner: 'BingAppCheckIn', completedDays: 2, totalDays: 7, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 10, 10, 15, 15, 50] },
    { partner: 'EdgeBrowse', completedDays: 0, totalDays: 7, isCurrentDayCompleted: false, isEnabled: true }
  ]);
  assert.equal(sum.items[0].prize, 100, 'the last dailyPoints value is the prize');
  assert.equal(sum.items[1].prize, 100);
  assert.equal(sum.items[2].prize, 50);
  assert.equal(sum.items[3].prize, 0, 'no dailyPoints: no prize');
  const fallback = streakSummary([], [{ key: 'bing', label: 'Search with Bing', done: true, step: 2, total: 7, prize: 100, enabled: true }]);
  assert.equal(fallback.items[0].prize, 100, 'the check-in prize stays');
});

test('2.85.0: the goal row shows the note and the tooltip', () => {
  const row = source.slice(source.indexOf("const row = el('div', { class: 'gitem'"), source.indexOf('refs.goalItems.appendChild(row);'));
  assert.ok(row.includes("title: g.noteTitle || null"), 'the row has the note tooltip');
  const meta = source.slice(source.indexOf('const meta = [];', source.indexOf('shownGoals.forEach(function (g) {')), source.indexOf('refs.goalItems.appendChild(row);'));
  assert.ok(meta.includes("if (g.note) meta.push(g.note);"), 'the row meta shows the note');
  assert.ok(meta.indexOf("if (g.note) meta.push(g.note);") < meta.indexOf("meta.join(' \u00b7 ')"), 'the note is in the meta text');
  assert.ok(source.includes("unlockNote: flyoutTrue(a.is_unlocked) ? '' : exploreUnlockNote(a)"), 'both flyout Explore lists read the unlock note');
  assert.equal((source.match(/unlockNote: flyoutTrue\(a\.is_unlocked\) \? '' : exploreUnlockNote\(a\)/g) || []).length, 2, 'offers and report');
});

test('2.85.0: version pins', () => {
  assert.match(source, /@version\s+2\.85\.0/);
  assert.match(source, /const VERSION = '2\.85\.0';/);
});
