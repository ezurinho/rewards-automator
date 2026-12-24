'use strict';

// 2.94.0 checks (no browser, no network):
// 1) completePunchCardsRsc completes the zero-point quests too (free trials,
//    movies, bonus entries) and checks the quest page again: a step counts
//    only when it is gone or completed;
// 2) a zero-point quest step that still needs real work (search on 5 days)
//    is tried for the day and does not flash "done";
// 3) a quest with nothing open today is skipped for the day;
// 4) point cards go before the zero-point quests;
// 5) goalsForDisplay: the /earn streak cards get the prize points, a turned
//    off streak shows as off, new streaks stay in the Streaks group, and the
//    Stamp bonus card gets its points from the flyout;
// 6) version pins and wiring.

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

const punchScope = (deps) => {
  const code = [
    'let punchBusy = false;',
    'let reportActionStale = false;',
    'let reportActionAnswered = false;',
    'const stats = { punchCards: deps.cards };',
    'const PUNCH_TRIED_KEY = "ra_punch_tried_v1";',
    'const PUNCH_WAIT_KEY = "ra_punch_wait_v1";',
    'const PUNCH_WAIT_MS = 30 * 60000;',
    'const PUNCH_MAX_PARENTS = 4;',
    'const PUNCH_MAX_CHILDREN = 4;',
    'const GM_getValue = deps.get;',
    'const GM_setValue = deps.set;',
    'const onDashboardPage = () => true;',
    'const dailyDayKey = () => "2026-12-23";',
    'const discoverReportAction = async () => "act1";',
    'const flashStatus = (t) => deps.flash(t);',
    'const save = () => {};',
    'const render = () => {};',
    'const setTimeout = (fn) => fn();',
    extractFn('actionStaleResponse'),
    extractFn('flightText'),
    extractFn('normalizeOfferDate'),
    extractFn('parseOffersRsc'),
    extractFn('punchChildBlocked'),
    extractFn('stepTitle'),
    extractFn('pickPunchChildren'),
    extractFn('questRouterStateTree'),
    extractFn('readTriedIds'),
    extractFn('writeTriedIds'),
    extractFn('reportPunchChildAction'),
    extractFn('fetchQuestOffers'),
    extractFn('readPunchWait'),
    extractFn('writePunchWait'),
    extractFn('completePunchCardsRsc'),
    'return { completePunchCardsRsc: completePunchCardsRsc };'
  ].join('\n');
  return new Function('deps', code)(deps);
};

const questWin = (beforeHtml, afterHtml, calls) => ({
  document: {},
  location: { origin: 'https://rewards.bing.com' },
  fetch: async (url, opts) => {
    if (opts && opts.method === 'POST') {
      calls.posts.push({ url: url, body: JSON.parse(opts.body) });
      return { ok: true, text: async () => '1:true\n' };
    }
    calls.gets.push(url);
    const html = calls.gets.length === 1 ? beforeHtml : afterHtml;
    return { ok: true, text: async () => html };
  }
});

test('2.94.0: a zero-point quest step that is gone after the action counts as done', async () => {
  const store = {};
  const flashes = [];
  const calls = { gets: [], posts: [] };
  const parentId = 'WW_pcparent_FreeTrial_punchcard';
  const before = flightHtml({
    a: { offerId: 'WW_pcchild1_urlreward_FreeTrial_punchcard', hash: hashOf('1'), isCompleted: false, isLocked: false },
    b: { offerId: 'WW_pcchild2_urlreward_FreeTrial_punchcard', hash: hashOf('2'), isCompleted: false, isLocked: true }
  });
  const after = flightHtml({
    b: { offerId: 'WW_pcchild2_urlreward_FreeTrial_punchcard', hash: hashOf('2'), isCompleted: false, isLocked: false }
  });
  const scope = punchScope({
    cards: [{ offerId: parentId, title: 'Free trial quest', points: 0, progress: 0, complete: false, locked: false, children: [] }],
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; },
    flash: (t) => flashes.push(t)
  });
  const ok = await scope.completePunchCardsRsc(questWin(before, after, calls));
  assert.equal(ok, true, 'the verified quest step counts as done');
  assert.equal(calls.posts.length, 1);
  assert.equal(calls.posts[0].body[2].offerid, 'WW_pcchild1_urlreward_FreeTrial_punchcard');
  assert.equal(calls.gets.length, 2, 'the quest page is read again to verify the step');
  assert.deepEqual(flashes, ['Quest step done: Free trial quest']);
  const tried = JSON.parse(store.ra_punch_tried_v1);
  assert.deepEqual(tried.ids, ['WW_pcchild1_urlreward_FreeTrial_punchcard', 'parent:' + parentId]);
});

test('2.94.0: a zero-point quest step that still needs real work is tried but not done', async () => {
  const store = {};
  const flashes = [];
  const calls = { gets: [], posts: [] };
  const parentId = 'WW_pcparent_FreeTrial_punchcard';
  const before = flightHtml({
    a: { offerId: 'WW_pcchild2_urlreward_FreeTrial_punchcard', hash: hashOf('3'), isCompleted: false, isLocked: false }
  });
  const scope = punchScope({
    cards: [{ offerId: parentId, title: 'Search days quest', points: 0, progress: 0, complete: false, locked: false, children: [] }],
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; },
    flash: (t) => flashes.push(t)
  });
  const ok = await scope.completePunchCardsRsc(questWin(before, before, calls));
  assert.equal(ok, false, 'the server said true but the step is still open');
  assert.equal(calls.posts.length, 1);
  assert.equal(calls.gets.length, 2);
  assert.deepEqual(flashes, [], 'no false done flash');
  const tried = JSON.parse(store.ra_punch_tried_v1);
  assert.deepEqual(tried.ids, ['WW_pcchild2_urlreward_FreeTrial_punchcard', 'parent:' + parentId], 'the step and the quest are tried for the day');
});

test('2.94.0: a quest with nothing open waits 30 minutes instead of skipping the day', async () => {
  const store = {};
  const flashes = [];
  const calls = { gets: [], posts: [] };
  const parentId = 'WW_pcparent_AppOnly_punchcard';
  const before = flightHtml({
    a: { offerId: 'WW_pcchild1_urlreward_Install_RewardsApp_AppOnly_punchcard', hash: hashOf('4'), isCompleted: false, isLocked: false },
    b: { offerId: 'WW_pcchild2_urlreward_Sunday_AppOnly_punchcard', hash: hashOf('5'), isCompleted: false, isLocked: true }
  });
  const scope = punchScope({
    cards: [{ offerId: parentId, title: 'App only quest', points: 0, progress: 0, complete: false, locked: false, children: [] }],
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; },
    flash: (t) => flashes.push(t)
  });
  const ok = await scope.completePunchCardsRsc(questWin(before, before, calls));
  assert.equal(ok, false);
  assert.equal(calls.posts.length, 0, 'the app install step and the locked steps are not posted');
  assert.equal(calls.gets.length, 1);
  assert.deepEqual(flashes, []);
  // 2.94.0: the quest is not skipped for the whole day: it waits 30 minutes
  // and is looked at again (the steps unlock 24 hours after the step before).
  assert.equal(store.ra_punch_tried_v1, undefined, 'no tried mark: the quest is not skipped for the day');
  const wait = JSON.parse(store.ra_punch_wait_v1);
  assert.equal(wait.day, '2026-12-23');
  assert.ok(wait.at[parentId] > Date.now() + 29 * 60000 && wait.at[parentId] <= Date.now() + 31 * 60000, 'the quest waits 30 minutes');
});

test('2.94.0: point cards go before the zero-point quests', async () => {
  const store = {};
  const flashes = [];
  const calls = { gets: [], posts: [] };
  const questId = 'WW_pcparent_Zero_punchcard';
  const pointId = 'ENWW_pcparent_Fifty_punchcard';
  const questBefore = flightHtml({
    a: { offerId: 'WW_pcchild1_urlreward_Zero_punchcard', hash: hashOf('6'), isCompleted: false, isLocked: false }
  });
  const pointBefore = flightHtml({
    a: { offerId: 'ENWW_pcchild1_urlreward_Fifty_punchcard', hash: hashOf('7'), isCompleted: false, isLocked: false }
  });
  const win = {
    document: {},
    location: { origin: 'https://rewards.bing.com' },
    fetch: async (url, opts) => {
      if (opts && opts.method === 'POST') {
        calls.posts.push({ url: url, body: JSON.parse(opts.body) });
        return { ok: true, text: async () => '1:true\n' };
      }
      calls.gets.push(url);
      return { ok: true, text: async () => (/Zero_punchcard/.test(url) ? questBefore : pointBefore) };
    }
  };
  const scope = punchScope({
    cards: [
      { offerId: questId, title: 'Zero quest', points: 0, progress: 0, complete: false, locked: false, children: [] },
      { offerId: pointId, title: 'Fifty card', points: 50, progress: 0, complete: false, locked: false, children: [] }
    ],
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; },
    flash: (t) => flashes.push(t)
  });
  const ok = await scope.completePunchCardsRsc(win);
  assert.equal(ok, true);
  assert.match(calls.gets[0], /Fifty_punchcard/, 'the point card is opened first');
  assert.match(calls.posts[0].url, /Fifty_punchcard/);
  assert.deepEqual(flashes, ['Punch card step done: Fifty card'], 'the point card keeps its flash');
});

test('2.94.0: goalsForDisplay fixes the /earn streak cards and the Stamp bonus card', () => {
  const code = [
    'const fmtPts = (n) => String(n);',
    'const searchesLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Math.round((Number(st.desktopMax) - Number(st.desktop)) / 5)) : null);',
    'const searchPointsLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Number(st.desktopMax) - Number(st.desktop)) : null);',
    extractFn('goalsForDisplay'),
    extractFn('planActions'),
    'return { goalsForDisplay: goalsForDisplay };'
  ].join('\n');
  const fns = new Function(code)();
  const st = {
    goals: [
      { id: 'earn-stamp-bonus', title: 'Stamp bonus', points: null, progress: { done: 8, max: 12 }, status: 'pending', group: 'Streaks' },
      { id: 'earn-bing-search-streak-5', title: 'Bing Search Streak', points: 5, progress: { done: 2, max: 7 }, status: 'done', group: 'Streaks' },
      { id: 'earn-daily-set-streak-30', title: 'Daily Set Streak', points: 30, progress: { done: 5, max: 7 }, status: 'pending', group: 'Streaks' },
      { id: 'earn-edge-browsing-streak', title: 'Edge Browsing Streak', points: null, progress: null, status: 'pending', group: 'Streaks' },
      { id: 'earn-bing-app-streak-5', title: 'Bing App Streak', points: 5, progress: { done: 2, max: 7 }, status: 'done', group: 'Streaks' },
      { id: 'earn-quest-x', title: 'December trends to explore', points: 50, progress: { done: 1, max: 5 }, status: 'pending', group: 'Quests' }
    ],
    streaks: [
      { partner: 'edge', completedDays: 0, totalDays: 7, currentDay: 0, isCurrentDayCompleted: false, isEnabled: false, dailyPoints: [5, 10, 20, 30, 40, 80, 120] },
      { partner: 'bing', completedDays: 2, totalDays: 7, currentDay: 1, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 5, 5, 5, 5, 100] },
      { partner: 'dailyset', completedDays: 5, totalDays: 7, currentDay: 5, isCurrentDayCompleted: false, isEnabled: true, dailyPoints: [30, 30, 30, 30, 30, 30, 100] },
      { partner: 'bingapp', completedDays: 2, totalDays: 7, currentDay: 1, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 10, 10, 15, 15, 50] }
    ],
    stamps: { done: 8, max: 12, points: 1000 },
    streakBonus: { done: 6, total: 10, points: 150, text: 'Nice work!' }
  };
  const list = fns.goalsForDisplay(st);
  const bing = list.find((g) => g.title === 'Bing Search Streak');
  assert.equal(bing.points, 100, 'the streak prize wins over the next step points');
  assert.equal(list.find((g) => g.title === 'Daily Set Streak').points, 100);
  assert.equal(list.find((g) => g.title === 'Bing App Streak').points, 50);
  const edge = list.find((g) => g.title === 'Edge Browsing Streak');
  assert.equal(edge.status, 'off', 'a turned off streak shows as off on /earn too');
  assert.equal(edge.points, 120);
  assert.deepEqual(edge.progress, { done: 0, max: 7 });
  const stamp = list.find((g) => g.title === 'Stamp bonus');
  assert.equal(stamp.points, 1000, 'the Stamp bonus card gets the flyout points');
  assert.equal(list.filter((g) => g.title === 'Stamp bonus').length, 1, 'no duplicate');
  const withCheckIn = fns.goalsForDisplay({
    goals: [
      { id: 'earn-bing-search-streak-5', title: 'Bing Search Streak', points: 5, progress: { done: 2, max: 7 }, status: 'done', group: 'Streaks' },
      { id: 'earn-quest-x', title: 'December trends to explore', points: 50, progress: { done: 1, max: 5 }, status: 'pending', group: 'Quests' }
    ],
    streaks: [],
    checkIn: [
      { key: 'bing', label: 'Search with Bing (1/1 searches)', done: true, step: 2, total: 7, prize: 100, enabled: true },
      { key: 'outlook', label: 'Read Outlook emails (0/3 emails)', done: false, step: 1, total: 7, prize: 100, enabled: false },
      { key: 'visualsearch', label: 'Complete a Visual Search', done: false, step: 1, total: 7, prize: 100, enabled: false }
    ],
    streakBonus: { done: 6, total: 10, points: 150, text: 'Nice work!' }
  });
  const groups = withCheckIn.map((g) => g.group);
  const lastStreak = groups.lastIndexOf('Streaks');
  const questAt = groups.indexOf('Quests');
  assert.ok(lastStreak < questAt, 'the added streaks stay in the Streaks group, before Quests');
  assert.equal(withCheckIn[lastStreak].title, 'Streak bonus', 'the Streak bonus closes the Streaks group');
  assert.equal(withCheckIn.filter((g) => g.title === 'Outlook Streak').length, 1);
  assert.equal(withCheckIn.find((g) => g.title === 'Outlook Streak').status, 'off');
  assert.equal(withCheckIn.find((g) => g.title === 'Outlook Streak').group, 'Streaks');
  assert.equal(withCheckIn.find((g) => g.title === 'Bing Search Streak').points, 100);
});

test('2.94.0: version pins and wiring', () => {
  assert.match(source, /@version\s+2\.94\.0/);
  assert.match(source, /const VERSION = '2\.94\.0';/);
  assert.match(source, /const PUNCH_MAX_PARENTS = 4;/);
  assert.match(source, /const isQuest = function \(c\) \{ return \/\(pcparent\|punchcard\|punch_card\|punch-card\)\/i\.test/);
  assert.match(source, /cards\.sort\(function \(a, b\) \{ return \(Number\(b\.points\) > 0 \? 1 : 0\) - \(Number\(a\.points\) > 0 \? 1 : 0\); \}\);/);
  assert.match(source, /flashStatus\('Quest step done: ' \+ name\)/);
  assert.match(source, /if \(after\.length && !open\[child\.offerId\]\)/);
  assert.match(source, /if \(prize > 0 && \(hit\.points == null \|\| Number\(hit\.points\) < prize\)\) hit\.points = prize;/);
  assert.match(source, /if \(status === 'off' && hit\.status !== 'done'\) hit\.status = 'off';/);
  assert.match(source, /const hitS = list\.find\(function \(g\) \{ return String\(g\.title \|\| ''\)\.toLowerCase\(\) === 'stamp bonus'; \}\);/);
});
