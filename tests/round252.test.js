'use strict';

// 2.52.0 checks (no browser, no network): real fixes from the 2026-12 site
// and the community scripts.
// 1) streaks from the RSC payload and the streak chips;
// 2) Explore on Bing: report the card through the server action first;
// 3) Visual Search: activation offer first, streak as source of truth;
// 4) quest parents from /earn/quest links and ids, safer punch child skip;
// 5) stop the run when searches stop counting;
// 6) long-tail human delay;
// 7) statsFromFlight carries streaks, Explore offers and the activation offer;
// 8) panel wiring and version pins.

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

const cssStart = source.indexOf('const CSS = [');
const cssEnd = source.indexOf("].join('\\n');", cssStart);
const css = source.slice(cssStart, cssEnd);

const flightHtml = (obj) => 'self.__next_f.push([1,' + JSON.stringify(JSON.stringify(obj)) + '])';
const hashOf = (ch) => ch.repeat(64);

const exploreRules = () => source.match(/const EXPLORE_KEY = 'ra_explore_v1';/)[0] + '\n' + source.match(/const EXPLORE_RULES = \[[\s\S]*?\n    \];/)[0];
const visualConsts = () => source.match(/const VISUAL_KEY = 'ra_visual_v1';/)[0] + '\n' + source.match(/const VISUAL_SAMPLE = '[^']+';/)[0];

const mkNode = (opts) => ({
  textContent: opts.text || '',
  getAttribute: (k) => {
    if (k === 'href') return opts.href || '';
    if (k === 'aria-label') return opts.label || '';
    if (k === 'aria-disabled') return opts.disabled ? 'true' : null;
    return null;
  },
  closest: (sel) => (opts.inHost && sel === '#ra-host' ? {} : null),
  querySelectorAll: () => (opts.kids || []).map((t) => ({ textContent: t })),
});

test('2.52.0: parseStreaksRsc reads streaks from RSC chunks and plain JSON', () => {
  const f = new Function(extractFn('flightText') + '\n' + extractFn('parseStreaksRsc') + '\nreturn parseStreaksRsc;')();
  const payload = {
    streaks: [
      { partner: 'BingSearch', activitiesCompleted: 3, activitiesTotal: 7, completedDays: 3, currentDay: 4, totalDays: 7, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 5, 0, 0, 0, 0] },
      { partner: 'DailySet', activitiesCompleted: 5, activitiesTotal: 7, completedDays: 5, currentDay: 6, totalDays: 7, isCurrentDayCompleted: false, isEnabled: true, dailyPoints: [5, 5, 5, 5, 5, 0, 0] },
      { partner: 'VisualSearch', completedDays: 1, currentDay: 2, totalDays: 7, isCurrentDayCompleted: false, isEnabled: true, dailyPoints: [5, 0, 0, 0, 0, 0, 0] }
    ]
  };
  const list = f(flightHtml(payload));
  assert.equal(list.length, 3);
  assert.equal(list[0].partner, 'BingSearch');
  assert.equal(list[0].completedDays, 3);
  assert.equal(list[0].totalDays, 7);
  assert.equal(list[0].isCurrentDayCompleted, true);
  assert.equal(list[0].dailyPoints.length, 7);
  assert.equal(list[1].isCurrentDayCompleted, false);
  const plain = f(JSON.stringify({ partner: 'EdgeBrowse', completedDays: 2, totalDays: 7, isCurrentDayCompleted: false, dailyPoints: [1, 1] }));
  assert.equal(plain.length, 1);
  assert.equal(plain[0].partner, 'EdgeBrowse');
  assert.deepEqual(f(''), []);
  assert.deepEqual(f(null), []);
  assert.deepEqual(f(JSON.stringify({ partner: 'NoPoints' })), [], 'a streak needs a dailyPoints list');
});

test('2.52.0: streakLabel and streakSummary build compact chips', () => {
  const f = new Function(extractFn('streakLabel') + '\n' + extractFn('streakSummary') + '\nreturn { streakLabel: streakLabel, streakSummary: streakSummary };')();
  assert.equal(f.streakLabel('BingSearch'), 'search');
  assert.equal(f.streakLabel('DailySet'), 'daily set');
  assert.equal(f.streakLabel('VisualSearch'), 'visual');
  assert.equal(f.streakLabel('EdgeBrowse'), 'edge');
  assert.equal(f.streakLabel('BingAppCheckIn'), 'app');
  assert.equal(f.streakLabel('Mystery'), 'mystery');
  assert.equal(f.streakSummary(null), null);
  assert.equal(f.streakSummary([]), null);
  const sum = f.streakSummary([
    { partner: 'BingSearch', completedDays: 3, totalDays: 7, isCurrentDayCompleted: true, isEnabled: true },
    { partner: 'DailySet', completedDays: 5, totalDays: 7, isCurrentDayCompleted: false, isEnabled: true },
    { partner: 'VisualSearch', completedDays: 1, totalDays: 7, isCurrentDayCompleted: false, isEnabled: false },
    { partner: 'EdgeBrowse', currentDay: 2, isCurrentDayCompleted: false, isEnabled: true }
  ]);
  assert.equal(sum.items.length, 3, 'a disabled streak is not shown');
  assert.equal(sum.done, 1);
  assert.equal(sum.total, 3);
  assert.equal(sum.items[0].text, 'search 3/7');
  assert.equal(sum.items[0].done, true);
  assert.equal(sum.items[1].text, 'daily set 5/7');
  assert.equal(sum.items[1].done, false);
  assert.equal(sum.items[2].text, 'edge day 2');
  assert.equal(sum.text, '\u2713 search 3/7 \u00b7 \u25cb daily set 5/7 \u00b7 \u25cb edge day 2');
});

test('2.52.0: Explore offers are read from the RSC payload and matched to a card', () => {
  const f = new Function(extractFn('exploreOffersFromRsc') + '\n' + extractFn('exploreOfferFor') + '\nreturn { exploreOffersFromRsc: exploreOffersFromRsc, exploreOfferFor: exploreOfferFor };')();
  const offers = [
    { offerId: 'ENUS_ExploreOnBing_Books', hash: hashOf('a'), title: 'Find your next read', name: 'exploreonbing', points: 10, activityType: 11, isCompleted: false },
    { offerId: 'ENUS_ExploreOnBing_Done', hash: hashOf('b'), title: 'Done card', name: 'exploreonbing', points: 10, isCompleted: true },
    { offerId: 'ENUS_MoreActivity_Quiz', hash: hashOf('c'), title: 'Fun quiz', points: 10 }
  ];
  const list = f.exploreOffersFromRsc(offers);
  assert.equal(list.length, 1);
  assert.equal(list[0].offerId, 'ENUS_ExploreOnBing_Books');
  assert.equal(list[0].activityType, 11);
  assert.equal(f.exploreOfferFor('Find your next read', list).offerId, 'ENUS_ExploreOnBing_Books');
  assert.equal(f.exploreOfferFor('Other card', list).offerId, 'ENUS_ExploreOnBing_Books', 'falls back to the first open Explore offer');
  assert.equal(f.exploreOfferFor('Any card', []), null);
});

test('2.52.0: tickExplore reports the card through the server action, then opens it', async () => {
  const store = {};
  const loc = { href: 'https://rewards.bing.com/', pathname: '/', assign: (u) => { loc.last = u; } };
  const state = { workTab: true, running: false };
  const stats = { points: 9000, exploreReport: { cards: [] }, exploreOffers: [{ offerId: 'ENUS_ExploreOnBing_Books', hash: hashOf('a'), title: 'Find your next read', activityType: 11 }] };
  const nodes = [mkNode({ text: 'Find your next read Earn 10 points Pending', href: 'https://www.bing.com/search?q=read&rwAutoFlyout=exb', kids: ['Find your next read', 'Earn 10 points', 'Pending'] })];
  const doc = { querySelectorAll: () => nodes };
  const reports = [];
  const win = { location: { origin: 'https://rewards.bing.com' } };
  const fn = new Function('state', 'location', 'document', 'stats', 'GM_getValue', 'GM_setValue', 'dailyDayKey', 'dailySetToday', 'dailySetCollect', 'onDashboardPage', 'searchInfo', 'hasResults', 'rewardsBase', 'save', 'render', 'window', 'discoverReportAction', 'reportBonusOfferAction',
    exploreRules() + '\n' + extractFn('exploreQueryFor') + '\n' + extractFn('exploreCardInfo') + '\n' + extractFn('exploreCardsFrom') + '\n' + extractFn('readExplore') + '\n' + extractFn('writeExplore') + '\n' + extractFn('exploreTodo') + '\n' + extractFn('dailySetResting') + '\n' + extractFn('exploreOfferFor') + '\n' + extractFn('exploreHome') + '\n' + extractFn('tickExplore')
    + '\nreturn { tickExplore: tickExplore, readExplore: readExplore };'
  )(state, loc, doc, stats, (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, () => '2026-12-22', () => ({ finished: true, giveUpAt: 0, current: null }), () => [], () => true, () => null, () => false, () => 'https://rewards.bing.com', () => {}, () => {},
    win, async () => 'act123', async (w, item, actionId) => { reports.push({ item: item, actionId: actionId }); return true; });

  assert.equal(fn.tickExplore(1000), true, 'starts the card in the activate stage');
  assert.equal(loc.last, undefined, 'no navigation before the report');
  let ex = fn.readExplore();
  assert.equal(ex.current.stage, 'activate');
  await new Promise((res) => setTimeout(res, 5));
  assert.equal(reports.length, 1, 'the card is reported through the server action');
  assert.equal(reports[0].item.offerId, 'ENUS_ExploreOnBing_Books');
  assert.equal(reports[0].item.hash, hashOf('a'));
  assert.equal(reports[0].item.activityType, 11);
  assert.equal(reports[0].actionId, 'act123');
  assert.equal(fn.tickExplore(2000), true, 'report done: open the card');
  assert.equal(loc.last, 'https://www.bing.com/search?q=read&rwAutoFlyout=exb');
  ex = fn.readExplore();
  assert.equal(ex.current.stage, 'open');
  assert.equal(fn.tickExplore(6500), true, 'then search the mapped term');
  assert.equal(loc.last, 'https://www.bing.com/search?q=book%20stores%20near%20me&form=QBLH');
  assert.equal(fn.readExplore().current.stage, 'search');
});

test('2.52.0: Visual Search activation offer is reported first and the streak decides pending', async () => {
  const f = new Function(extractFn('visualActivationFromOffers') + '\nreturn visualActivationFromOffers;')();
  const offers = [
    { offerId: 'visualsearch_streak_activation_v2', hash: hashOf('a'), activityType: 11, isCompleted: false },
    { offerId: 'Other', hash: hashOf('b') }
  ];
  const act = f(offers);
  assert.equal(act.offerId, 'visualsearch_streak_activation_v2');
  assert.equal(act.hash, hashOf('a'));
  assert.equal(f([{ offerId: 'visualsearch_streak_activation_v2', hash: hashOf('a'), isCompleted: true }]), null, 'a done activation is skipped');
  assert.equal(f([{ offerId: 'X_visualsearch_activation', hash: hashOf('b') }]).offerId, 'X_visualsearch_activation');

  const pending = new Function(visualConsts() + '\n' + extractFn('visualSearchPending') + '\nreturn visualSearchPending;')();
  assert.equal(pending({ streaks: [{ partner: 'VisualSearch', isCurrentDayCompleted: true, isEnabled: true }], goals: [{ id: 'visual-search', status: 'pending' }] }), false, 'streak done today: nothing to do');
  assert.equal(pending({ streaks: [{ partner: 'VisualSearch', isCurrentDayCompleted: false, isEnabled: true }] }), true, 'streak open: pending even without a goal card');
  assert.equal(pending({ streaks: [{ partner: 'BingSearch', isCurrentDayCompleted: false }], goals: [{ id: 'visual-search', status: 'pending' }] }), true, 'other streak: goal card decides');
  assert.equal(pending({ streaks: [{ partner: 'VisualSearch', isCurrentDayCompleted: false, isEnabled: false }], goals: [] }), false, 'disabled streak: no work');

  const store = {};
  const loc = { href: 'https://rewards.bing.com/', pathname: '/', assign: (u) => { loc.last = u; } };
  const state = { workTab: true, running: false };
  const stats = { points: 9000, goals: [{ id: 'visual-search', title: 'Visual Search', status: 'pending' }], visualActivation: { offerId: 'visualsearch_streak_activation_v2', hash: hashOf('a'), activityType: 11 } };
  const doc = { querySelector: () => null };
  const reports = [];
  const win = { location: { origin: 'https://rewards.bing.com' } };
  const fn = new Function('state', 'location', 'document', 'stats', 'GM_getValue', 'GM_setValue', 'dailyDayKey', 'dailySetToday', 'dailySetCollect', 'onDashboardPage', 'rewardsBase', 'save', 'render', 'window', 'discoverReportAction', 'reportBonusOfferAction',
    visualConsts() + '\n' + extractFn('visualSearchPending') + '\n' + extractFn('visualSearchUrlFrom') + '\n' + extractFn('readVisual') + '\n' + extractFn('writeVisual') + '\n' + extractFn('dailySetResting') + '\n' + extractFn('tickVisual')
    + '\nreturn { tickVisual: tickVisual, readVisual: readVisual };'
  )(state, loc, doc, stats, (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, () => '2026-12-22', () => ({ finished: true, giveUpAt: 0, current: null }), () => [], () => loc.pathname === '/', () => 'https://rewards.bing.com', () => {}, () => {},
    win, async () => 'act9', async (w, item, actionId) => { reports.push({ item: item, actionId: actionId }); return true; });

  assert.equal(fn.tickVisual(1000), true, 'starts in the activate stage');
  assert.equal(loc.last, undefined, 'no camera navigation before the report');
  assert.equal(fn.readVisual().stage, 'activate');
  await new Promise((res) => setTimeout(res, 5));
  assert.equal(reports.length, 1);
  assert.equal(reports[0].item.offerId, 'visualsearch_streak_activation_v2');
  assert.equal(fn.readVisual().activation, 'sent');
  assert.equal(fn.tickVisual(2000), true, 'report done: open the camera page');
  assert.equal(loc.last, 'https://www.bing.com/camera');
  assert.equal(fn.readVisual().stage, 'camera');
});

test('2.52.0: quest parents come from /earn/quest links and ids; punch children skip quotas and rewards', () => {
  const f = new Function(extractFn('flightText') + '\n' + extractFn('questsFromHtml') + '\n' + extractFn('mergePunchCards') + '\nreturn { questsFromHtml: questsFromHtml, mergePunchCards: mergePunchCards };')();
  const html = flightHtml({
    cards: [
      { href: '/earn/quest/ENUS_pcparent_holiday_movie', alt: 'Your holiday movie night', points: ['+', '500'], tasks: '1/5 tasks' },
      { id: 'quest_ENUS_pcparent_books', title: 'Book club', points: ['+', '1,000'], tasks: '5/5 tasks' },
      { href: '/earn/quest/ENUS_pcchild_holiday_movie_1', alt: 'Watch a movie' }
    ]
  });
  const quests = f.questsFromHtml(html);
  assert.equal(quests.length, 2);
  assert.equal(quests[0].offerId, 'ENUS_pcparent_holiday_movie');
  assert.equal(quests[0].title, 'Your holiday movie night');
  assert.equal(quests[0].points, 500);
  assert.equal(quests[0].complete, false);
  assert.equal(quests[1].offerId, 'ENUS_pcparent_books');
  assert.equal(quests[1].title, 'Book club');
  assert.equal(quests[1].points, 1000);
  assert.equal(quests[1].complete, true);
  assert.deepEqual(f.questsFromHtml(''), []);

  const merged = f.mergePunchCards(
    [{ offerId: 'ENUS_pcparent_holiday_movie', title: 'ENUS_pcparent_holiday_movie', points: 0, complete: false, children: [] }],
    quests
  );
  assert.equal(merged.length, 2, 'the same quest is not listed twice');
  assert.equal(merged[0].title, 'Your holiday movie night', 'the link fills the missing title');
  assert.equal(merged[0].points, 500, 'the link fills the missing points');
  assert.equal(merged[1].offerId, 'ENUS_pcparent_books');

  const blocked = new Function(extractFn('punchChildBlocked') + '\nreturn punchChildBlocked;')();
  assert.equal(blocked({ offerId: 'ENUS_pcchild_search_30', points: 30 }, null), true, 'a search quota step is skipped');
  assert.equal(blocked({ offerId: 'ENUS_pcchild_quiz', points: 10 }, null), false, 'a one-click quiz step is allowed');
  assert.equal(blocked({ offerId: 'ENUS_pcchild_claim_reward', points: 50 }, null), true, 'a reward step is skipped');
  assert.equal(blocked({ offerId: 'ENUS_pcchild_urlreward', points: 10 }, null), false, 'urlreward in the id is not a reward step');
  assert.equal(blocked({ offerId: 'ENUS_pcchild_x', points: 10, destination: 'https://rewards.bing.com/redeem/x' }, null), true);
});

test('2.52.0: creditMoved and creditPending stop the run when searches stop counting', () => {
  const moved = new Function(extractFn('creditMoved') + '\nreturn creditMoved;')();
  assert.equal(moved({ points: 9005, desktop: 20, today: 60 }, { points: 9000, desktop: 20, today: 60 }), true);
  assert.equal(moved({ points: 9000, desktop: 25, today: 60 }, { points: 9000, desktop: 20, today: 60 }), true);
  assert.equal(moved({ points: 9000, desktop: 20, today: 65 }, { points: 9000, desktop: 20, today: 60 }), true);
  assert.equal(moved({ points: 9000, desktop: 20, today: 60 }, { points: 9000, desktop: 20, today: 60 }), false);
  assert.equal(moved({}, { points: 9000 }), null, 'no numbers: cannot tell');

  const runs = [];
  const state = { running: true, workTab: false, progress: { desktop: 0, mobile: 0 }, runStartedAt: 1000, runStartPoints: 9000, runStartDesktop: 20, runStartToday: 60, stagnant: 0, failStreak: 0, creditCheck: null };
  const stats = { points: 9000, desktop: 20, today: 60, at: 20000, liveAt: 20000 };
  let closed = 0;
  let saved = 0;
  let refreshed = 0;
  const fn = new Function('state', 'stats', 'NO_CREDIT_STOP', 'NO_CREDIT_COOLDOWN_MS', 'phaseTotal', 'planAfterCredit', 'save', 'render', 'simulateActivity', 'recordRun', 'totalDone', 'totalPlanned', 'runExtra', 'closeWorkTab', 'shutdownWorker', 'refreshStats', 'CREDIT_GRACE_MS', 'fallbackMobilePlan', 'dailyDayKey',
    extractFn('creditMoved') + '\n' + extractFn('creditPending') + '\n' + extractFn('checkCreditFresh') + '\n' + extractFn('stopNoCredit') + '\nreturn { creditPending: creditPending, checkCreditFresh: checkCreditFresh, stopNoCredit: stopNoCredit };'
  )(state, stats, 3, 30 * 60000, () => 20, () => {}, () => { saved += 1; }, () => {}, () => {}, (d, p, ex) => runs.push({ d: d, p: p, ex: ex }), () => 2, () => 5, () => ({ earned: 0, ms: 1000, at: 30000 }), () => { closed += 1; }, () => {}, () => { refreshed += 1; }, 2500, () => false, () => '2026-12-24');

  fn.creditPending({ phase: 'desktop', credited: false, at: 19000 }, 'results');
  assert.equal(state.stagnant, 1, 'first credited search with fresh numbers and no move');
  assert.equal(state.running, true);
  fn.creditPending({ phase: 'desktop', credited: false, at: 19000 }, 'results');
  assert.equal(state.stagnant, 2);
  assert.equal(state.running, true);
  fn.creditPending({ phase: 'desktop', credited: false, at: 19000 }, 'results');
  assert.equal(state.running, false, 'third one stops the run');
  assert.equal(state.workTab, false);
  assert.equal(state.stagnant, 0);
  assert.ok(state.lastNoCreditAt > 0);
  assert.equal(state.autoCooldownUntil, state.lastNoCreditAt + 30 * 60000, 'auto tries again after 30 minutes');
  assert.equal(runs.length, 1, 'the partial run is recorded');
  assert.equal(closed, 1, 'the hidden worker is closed');
  assert.ok(saved >= 1);

  const state2 = { running: true, workTab: false, progress: { desktop: 0, mobile: 0 }, runStartedAt: 1000, runStartPoints: 9000, runStartDesktop: 20, runStartToday: 60, stagnant: 2, failStreak: 0, creditCheck: null };
  const stats2 = { points: 9005, desktop: 25, today: 65, at: 20000, liveAt: 20000 };
  const fn2 = new Function('state', 'stats', 'NO_CREDIT_STOP', 'NO_CREDIT_COOLDOWN_MS', 'phaseTotal', 'planAfterCredit', 'save', 'render', 'simulateActivity', 'recordRun', 'totalDone', 'totalPlanned', 'runExtra', 'closeWorkTab', 'shutdownWorker', 'refreshStats', 'CREDIT_GRACE_MS',
    extractFn('creditMoved') + '\n' + extractFn('creditPending') + '\n' + extractFn('checkCreditFresh') + '\n' + extractFn('stopNoCredit') + '\nreturn { creditPending: creditPending };'
  )(state2, stats2, 3, 30 * 60000, () => 20, () => {}, () => {}, () => {}, () => {}, () => {}, () => 2, () => 5, () => ({ earned: 5, ms: 1000, at: 30000 }), () => {}, () => {}, () => {}, 2500);
  fn2.creditPending({ phase: 'desktop', credited: false, at: 19000 }, 'results');
  assert.equal(state2.running, true, 'points moved: the run keeps going');
  assert.equal(state2.stagnant, 0, 'the stagnant count resets');
  assert.equal(state2.runStartPoints, 9005);
  assert.equal(state2.runStartDesktop, 25);

  // 2.54.0: a snapshot older than the pending search never counts. The check
  // waits for the next fresh read (checkCreditFresh) and then counts it.
  const state3 = { running: true, workTab: false, progress: { desktop: 0, mobile: 0 }, runStartedAt: 1000, runStartPoints: 9000, runStartDesktop: 20, runStartToday: 60, stagnant: 2, failStreak: 0, creditCheck: null };
  const stats3 = { points: 9000, desktop: 20, today: 60, at: 5000, liveAt: 5000 };
  const fn3 = new Function('state', 'stats', 'NO_CREDIT_STOP', 'NO_CREDIT_COOLDOWN_MS', 'phaseTotal', 'planAfterCredit', 'save', 'render', 'simulateActivity', 'recordRun', 'totalDone', 'totalPlanned', 'runExtra', 'closeWorkTab', 'shutdownWorker', 'refreshStats', 'CREDIT_GRACE_MS', 'fallbackMobilePlan', 'dailyDayKey',
    extractFn('creditMoved') + '\n' + extractFn('creditPending') + '\n' + extractFn('checkCreditFresh') + '\n' + extractFn('stopNoCredit') + '\nreturn { creditPending: creditPending, checkCreditFresh: checkCreditFresh };'
  )(state3, stats3, 3, 30 * 60000, () => 20, () => {}, () => {}, () => {}, () => {}, () => {}, () => 2, () => 5, () => ({ earned: 0, ms: 1000, at: 30000 }), () => {}, () => {}, () => { refreshed += 1; }, 2500, () => false, () => '2026-12-24');
  fn3.creditPending({ phase: 'desktop', credited: false, at: 6000 }, 'results');
  assert.equal(state3.stagnant, 2, 'stale numbers (older than the pending search) do not count');
  assert.equal(state3.running, true);
  assert.ok(state3.creditCheck && state3.creditCheck.at === 6000, 'the check waits for a fresh read');
  assert.equal(refreshed, 1, 'a fresh stats read is requested');
  stats3.at = 21000;
  stats3.liveAt = 21000;
  fn3.checkCreditFresh();
  assert.equal(state3.running, false, 'the fresh read with no move counts: third one stops the run');
  assert.ok(state3.lastNoCreditAt > 0, 'the no-credit stop ran');
  assert.equal(state3.creditCheck, null);

  assert.match(source, /state\.runStartDesktop = stats\.desktop != null \? Number\(stats\.desktop\) : null;/);
  assert.match(source, /state\.runStartToday = stats\.today != null \? Number\(stats\.today\) : null;/);
  assert.match(source, /state\.stagnant = 0;/);
  assert.match(source, /if \(Number\(state\.stagnant\) >= NO_CREDIT_STOP\) \{ stopNoCredit\(\); return; \}/);
  assert.match(source, /const noCreditNow = Date\.now\(\);\n        try \{ journalNote\('search', false, 0, 'page', 'no-credit'\); \} catch \(e\) \{ \/\* optional \*\/ \}\n        state\.lastNoCreditAt = noCreditNow;\n        state\.autoCooldownUntil = noCreditNow \+ NO_CREDIT_COOLDOWN_MS;/);
});

test('2.52.0: statusText tells the truth after a no-credit stop', () => {
  const now = Date.now();
  const state = { running: false, autoDaily: true, autoPaused: false, paused: '', dailyOnly: false, lastNoCreditAt: now - 60000, autoCooldownUntil: now + 29 * 60000, dailySet: { date: '', done: [], finished: false, current: null } };
  const stats = { points: 9000, desktop: 20, desktopMax: 30, mobile: 0, mobileMax: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [] };
  const fn = new Function('state', 'stats', 'NO_CREDIT_COOLDOWN_MS', 'totalDone', 'totalPlanned', 'searchesLeft', 'dayWorkLeft', 'dayDoneToday', 'pendingTaskNames', 'formatTime', 'fmtClock', 'todayKey', 'dailyDayKey', 'searchPointsLeft', 'fmtPts',
    extractFn('statusText') + '\nreturn statusText;'
  )(state, stats, 30 * 60000, () => 2, () => 5, () => 2, () => ({ any: true, goals: [], extras: false }), () => false, () => [], (ts) => { const d = new Date(ts); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }, () => '0:00', () => '2026-12-22', () => '2026-12-22', () => null, (n) => String(n));
  const text = fn();
  assert.match(text, /^Searches are not counting now\. Auto tries again at \d\d:\d\d\.$/);
  state.lastNoCreditAt = now - 31 * 60000;
  state.autoCooldownUntil = now - 60000;
  assert.doesNotMatch(fn(), /not counting/, 'after the cooldown the normal status is back');
  assert.match(source, /return 'Searches are not counting now\. Auto tries again at ' \+ formatTime\(state\.autoCooldownUntil\) \+ '\.';/);
  assert.match(source, /\(\/\^Searches are not counting\/\.test\(statusEl\.textContent\) \? 'warn' : 'idle'\)/);
});

test('2.52.0: delayForNext is a long-tail human delay inside Min/Max', () => {
  const fn = new Function('state', extractFn('delayForNext') + '\nreturn delayForNext;')({ minMs: 8000, maxMs: 16000 });
  const real = Math.random;
  try {
    Math.random = () => 0;
    assert.equal(fn(), 8000, 'lowest value is Min');
    Math.random = () => 0.999999;
    assert.equal(fn(), 16000, 'highest value is Max');
    Math.random = () => 0.4;
    assert.equal(fn(), 8000 + Math.round(0.3 * 8000), 'most waits stay in the lower part');
    Math.random = () => 0.9;
    assert.equal(fn(), 8000 + Math.round(0.8 * 8000), 'a few waits are long');
    let seed = 12345;
    Math.random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    let sum = 0;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < 4000; i += 1) { const d = fn(); sum += d; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    const mean = sum / 4000;
    assert.ok(lo >= 8000 && hi <= 16000, 'every delay stays inside Min/Max');
    assert.ok(mean < 8000 + 0.45 * 8000, 'the mean is below the midpoint (long tail), got ' + mean);
    assert.ok(mean > 8000 + 0.3 * 8000, 'the mean is not too low, got ' + mean);
  } finally {
    Math.random = real;
  }
});

test('2.52.0: statsFromFlight carries streaks, Explore offers, the activation offer and quest links', () => {
  const code = [
    extractFn('flightText'), extractFn('jsonBlockAt'), extractFn('claimableFromText'), extractFn('normalizeOfferDate'), extractFn('parseOffersRsc'),
    extractFn('parsePointsCounters'), extractFn('bonusOfferBase'), extractFn('bonusOffersFromRsc'), extractFn('punchStem'), extractFn('punchCardsFromOffers'),
    extractFn('parseStreaksRsc'), extractFn('exploreOffersFromRsc'), extractFn('visualActivationFromOffers'), extractFn('questsFromHtml'), extractFn('mergePunchCards'), extractFn('statsFromFlight'),
    'return statsFromFlight;'
  ].join('\n');
  const statsFromFlight = new Function(code)();
  const html = flightHtml({
    availablePoints: 9346,
    streaks: [{ partner: 'BingSearch', completedDays: 3, totalDays: 7, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 5, 0, 0, 0, 0] }],
    offers: [
      { offerId: 'ENUS_ExploreOnBing_Books', hash: hashOf('a'), title: 'Find your next read', name: 'exploreonbing', points: 10, activityType: 11, isCompleted: false },
      { offerId: 'visualsearch_streak_activation_v2', hash: hashOf('b'), activityType: 11, isCompleted: false },
      { offerId: 'ENUS_pcparent_holiday_movie', hash: hashOf('c'), title: 'Your holiday movie night', points: 500, promotionType: 'punchcard', isCompleted: false }
    ],
    questLink: '/earn/quest/ENUS_pcparent_holiday_movie'
  });
  const out = statsFromFlight(html);
  assert.equal(out.points, 9346);
  assert.equal(out.streaks.length, 1);
  assert.equal(out.streaks[0].partner, 'BingSearch');
  assert.equal(out.exploreOffers.length, 1);
  assert.equal(out.exploreOffers[0].offerId, 'ENUS_ExploreOnBing_Books');
  assert.equal(out.visualActivation.offerId, 'visualsearch_streak_activation_v2');
  assert.equal(out.punchCards.length, 1);
  assert.equal(out.punchCards[0].offerId, 'ENUS_pcparent_holiday_movie');
  assert.match(source, /const punch = mergePunchCards\(punchCardsFromOffers\(offers\), questsFromHtml\(html\)\);/);
  assert.match(source, /if \(explore.length\) out\.exploreOffers = explore;/);
  assert.match(source, /if \(activation\) out\.visualActivation = activation;/);
  assert.match(source, /if \(streaks\.length\) out\.streaks = streaks;/);
  assert.match(source, /const streaks = parseStreaksRsc\(html\);\s*if \(streaks\.length\) out\.streaks = streaks;/);
});

test('2.52.0: panel shows the streak chips in Advanced only, Simple stays clean', () => {
  assert.match(source, /const streakRow = el\('div', \{ class: 'streakrow', hidden: true, role: 'list', 'aria-label': 'Rewards streaks' \}\);/);
  assert.match(source, /el\('div', \{ class: 'today-head' \}, el\('div', \{ class: 'today-top' \}, todayTitle, goalsBtn\), planLine\), todayMeta, lastRun, streakRow, dailyItems, goalItems, goalNews\);/);
  assert.match(source, /lastRun: lastRun, streakRow: streakRow, dailyItems: dailyItems/);
  assert.match(source, /if \(refs\.streakRow\) \{/);
  assert.match(source, /const sum = signedOut \? null : streakSummary\(stats\.streaks, stats\.checkIn\);/);
  assert.match(source, /refs\.streakRow\.hidden = !sum && !extra\.length;/);
  assert.match(source, /const chip = el\('span', \{ class: 'st' \+ \(it\.done \? ' done' : ''\), role: 'listitem'/);
  assert.match(source, /el\('b', \{ text: \(it\.done \? '\\u2713' : '\\u25cb'\) \+ ' ' \}\),/);
  assert.match(css, /\.streakrow\{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px\}/);
  assert.match(css, /\.streakrow\[hidden\]\{display:none\}/);
  assert.match(css, /\.st\{display:inline-flex;align-items:center;gap:4px;border:1px solid var\(--line\);border-radius:99px;padding:3px 8px;font-size:11px;font-weight:700;color:var\(--dim\);background:var\(--panel\)\}/);
  assert.match(css, /\.st\.done b\{color:var\(--ok\)\}/);
  assert.match(css, /\.card\[data-ui="simple"\] \.streakrow\{display:none\}/);
  assert.match(css, /\.card\[data-ui="advanced"\] \.streakrow\{animation:ra-reveal \.16s ease both\}/);
  assert.match(source, /'streaks', 'exploreOffers', 'visualActivation', 'tier', 'tierLevel', 'stamps', 'streakProtection', 'streakBonus', 'checkIn', 'levelProgress', 'moreOffers', 'levelTasks', 'monthlyBonuses'\]/);
  assert.match(source, /streaks: null, exploreOffers: null, visualActivation: null, tier: null, tierLevel: null, stamps: null, streakProtection: null, streakBonus: null, checkIn: null, levelProgress: null, signedIn: null/);
});

test('2.52.0: version pins', () => {
  assert.match(source, /@version\s+3\.10\.0/);
  assert.match(source, /const VERSION = '3\.10\.0';/);
  assert.match(source, /const NO_CREDIT_STOP = 3;/);
  assert.match(source, /const NO_CREDIT_COOLDOWN_MS = 30 \* 60000;/);
});
