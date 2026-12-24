'use strict';

// 2.54.0 checks (no browser, no network): fixes from the read-only review
// HOME-120. Each test runs the real function from the userscript.
// 1) no-credit: mergeStats marks every live read fresh and the check waits for
//    a read newer than the pending search;
// 2) claims: verified only on an exact match or a covered drop, a click is a
//    sent claim, the card number never comes from a list or page header;
// 3) catalog TTL, Bing day for the Daily set and the auto caps, rollover clears
//    the day stats;
// 4) punch cards and quests: children by stem or payload link, real pcparent
//    ids only, negative goal text, Mobile search goal, points label only;
// 5) Explore/Visual stale state, tried only on ok, empty API list fallback;
// 6) update fallback tag check, link always verifies, UX: mobile counters,
//    paused points, chip badge, Turn auto on, done tone.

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

const flightHtml = (obj) => '<script>self.__next_f.push([1,' + JSON.stringify('x' + JSON.stringify(obj) + 'y') + '])</script>';
const hashOf = (ch) => ch.repeat(32);

test('2.54.0: mergeStats marks every live read as fresh and runs the no-credit check', () => {
  const code = [
    'let stats = { points: null, desktop: null, at: 0, source: "", signedIn: null };',
    'let pageStats = null; let pageStatsAt = 0; let claimClickedAt = 0;',
    'const liveAt = {};',
    'let creditChecks = 0;',
    'const noteGoals = () => {};',
    'const checkCreditFresh = () => { creditChecks += 1; };',
    extractFn('mergeStats'),
    'return { mergeStats: mergeStats, stats: stats, getChecks: () => creditChecks };'
  ].join('\n');
  let now = 1000000;
  const scope = new Function('Date', code)({ now: () => now });
  scope.mergeStats({ points: 9000, desktop: 20 }, 'api');
  assert.equal(scope.stats.at, 1000000, 'first read sets at');
  now = 1005000;
  scope.mergeStats({ points: 9000, desktop: 20 }, 'api');
  assert.equal(scope.stats.at, 1005000, 'same values still refresh at');
  now = 1010000;
  scope.mergeStats({}, 'page');
  assert.equal(scope.stats.at, 1005000, 'an empty read does not refresh at');
  assert.equal(scope.getChecks(), 3, 'every merge runs the no-credit check');
  assert.match(source, /if \(changed \|\| fresh \|\| !stats\.at\) \{ stats\.at = Date\.now\(\); stats\.source = from \|\| stats\.source; \}/);
  assert.match(source, /try \{ if \(typeof checkCreditFresh === 'function'\) checkCreditFresh\(\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
});

test('2.54.0: claimBalanceCheck verifies only an exact match or a covered drop', () => {
  const fn = new Function('fmtPts', extractFn('claimBalanceCheck') + '\nreturn claimBalanceCheck;')((n) => String(n));
  const exact = fn(9000, 9010, 10, false);
  assert.equal(exact.ok, true);
  assert.equal(exact.verified, true);
  assert.equal(exact.exact, true);
  assert.equal(exact.text, 'balance +10 · matches 10 pending');
  const other = fn(9000, 9005, 10, false);
  assert.equal(other.ok, true);
  assert.equal(other.verified, false, 'a search credit is not proof of the claim');
  assert.equal(other.text, 'balance +5 · 10 was pending, does not match');
  const covered = fn(9000, 9015, 10, true);
  assert.equal(covered.verified, true, 'covers the pending points and the claimable counter dropped');
  assert.equal(covered.text, 'balance +15 · covers 10 pending');
  const coveredNoDrop = fn(9000, 9015, 10, false);
  assert.equal(coveredNoDrop.verified, false, 'no drop: not verified');
  const unknown = fn(9000, 9005, null, false);
  assert.equal(unknown.ok, true);
  assert.equal(unknown.verified, false);
  assert.equal(unknown.text, 'balance +5 · pending unknown');
  const same = fn(9000, 9000, 10, false);
  assert.equal(same.ok, false);
  assert.equal(same.verified, false);
  assert.equal(same.text, 'balance unchanged');
  const none = fn(null, 9000, 10, false);
  assert.equal(none.ok, false);
  assert.equal(none.verified, false);
  assert.equal(none.text, 'balance not read');

  assert.match(source, /const ok = grew \|\| zero;\s*const sent = clicked > 0 && !ok;/);
  assert.match(source, /l2\[i\]\.sent = sent;/);
  assert.match(source, /const pts = last\.ok === false \? \(last\.sent \? 'claim sent' : 'claim not confirmed'\) : \(last\.points != null \? 'claimed \+' \+ fmtPts\(last\.points\) : 'claim sent'\);/);
  assert.match(source, /if \(\/\^claimed\/\.test\(claimTxt\)\) claimKind = 'ok';/);
  assert.match(source, /else if \(\/\^claim sent\/\.test\(claimTxt\)\) claimKind = 'info';/);
  assert.match(source, /else if \(\/\^claim not confirmed\/\.test\(claimTxt\)\) claimKind = 'warn';/);
});

test('2.54.0: fetchCatalog refreshes after 6 hours and keeps the 5 minute throttle', () => {
  const code = [
    'let catalog = deps.catalog;',
    'let catalogAt = deps.catalogAt;',
    'let catalogTriedAt = 0;',
    'const CATALOG_TTL_MS = 6 * 3600 * 1000;',
    'const rewardsBase = () => "https://rewards.bing.com";',
    'const noteCatalog = () => {};',
    'const catalogItemsFromPage = () => [];',
    'const catalogFromFlight = () => [];',
    'const writeJsonKey = () => {};',
    'const autoPickGoal = () => {};',
    'const render = () => {};',
    'const GM_xmlhttpRequest = (o) => { deps.calls.push(o.url); };',
    extractFn('fetchCatalog'),
    'return fetchCatalog;'
  ].join('\n');
  const now = 100000000;
  const calls = [];
  const fresh = new Function('deps', 'Date', code)({ catalog: [{ id: 'x' }], catalogAt: now - 3600000, calls: calls }, { now: () => now });
  fresh();
  assert.equal(calls.length, 0, 'fresh catalog: no request');
  const stale = new Function('deps', 'Date', code)({ catalog: [{ id: 'x' }], catalogAt: now - 7 * 3600000, calls: calls }, { now: () => now });
  stale();
  assert.equal(calls.length, 1, 'catalog older than 6 hours: refresh');
  assert.equal(calls[0], 'https://rewards.bing.com/redeem');
  stale();
  assert.equal(calls.length, 1, '5 minute throttle holds');
  const empty = new Function('deps', 'Date', code)({ catalog: [], catalogAt: 0, calls: calls }, { now: () => now });
  empty();
  assert.equal(calls.length, 2, 'empty catalog: load');
  assert.match(source, /const CATALOG_TTL_MS = 6 \* 3600 \* 1000;/);
  assert.match(source, /if \(catalog\.length && catalogAt && now - catalogAt < CATALOG_TTL_MS\) return;/);
  assert.match(source, /if \(items\.length && \(!catalog\.length \|\| \(catalogAt && Date\.now\(\) - catalogAt > CATALOG_TTL_MS\)\)\) \{/);
  assert.match(source, /if \(onRewardsHost\(\) && \(!catalog\.length \|\| \(catalogAt && Date\.now\(\) - catalogAt > CATALOG_TTL_MS\)\)\) fetchCatalog\(\);/);
});

test('2.54.0: dailySetToday follows the Bing day, not the local day', () => {
  let day = '2026-12-22';
  const state = { dailySet: { date: '2026-12-22', done: ['a'], finished: true, current: { id: 'a' }, tries: { a: 1 }, startedAt: 5, giveUpAt: 9 } };
  const fn = new Function('state', 'dailyDayKey', extractFn('dailySetToday') + '\nreturn dailySetToday;')(state, () => day);
  const same = fn();
  assert.equal(same.done.length, 1, 'same Bing day: keep progress');
  assert.equal(same.finished, true);
  day = '2026-12-23';
  const next = fn();
  assert.deepEqual(next.done, []);
  assert.equal(next.finished, false);
  assert.equal(next.date, '2026-12-23');
  assert.equal(next.current, null);
  assert.match(source, /if \(!state\.dailySet \|\| state\.dailySet\.date !== dailyDayKey\(\)\) \{/);
  assert.match(source, /state\.dailySet = \{ date: dailyDayKey\(\), done: \[\], finished: false, current: null, nextClickAt: 0 \};/);
});

test('2.54.0: rolloverDailySet clears the day stats and uses the Bing day for the set', () => {
  const code = [
    "const DAILY_RESET_TZ = 'America/Los_Angeles';",
    'var rscDaily = null; var rscTriedAt = 0; var dailyDaySeen = ""; var dailyRolloverAt = 0;',
    'var state = { dailySet: null, pending: null, failStreak: 0, autoCooldownUntil: 0 };',
    'var stats = { dailySetDone: 3, dailySetMax: 3, dailySetLocal: false, today: 45, points: 9000, lifetime: 20000, month: 300, year: 900, bonusOffers: [{ offerId: "A" }], bonusDone: 1, bonusMax: 2, bonusOpen: 1, punchCards: [{ offerId: "P" }], punchDone: 1, punchMax: 2, punchOpen: 1, exploreOffers: [{ id: "x" }], visualActivation: true, streaks: [{ partner: "x" }], goals: [{ id: "g" }], activities: [{ id: "a" }], claimable: 10 };',
    'var calls = { save: 0, render: 0, rsc: 0 };',
    'var todayKey = function () { return "2026-12-21"; };',
    'var save = function () { calls.save += 1; };',
    'var render = function () { calls.render += 1; };',
    'var onDashboardPage = function () { return true; };',
    'var maybeCompleteDailySetRsc = function () { calls.rsc += 1; };',
    'var window = { document: {} };',
    'var staleOfferIds = []; var staleOfferDay = "";',
    'var readOfferIds = function () { return null; };',
    'var rolloverReload = function () { return false; };',
    extractFn('dailyDayKey'),
    extractFn('dailyDayResetAt'),
    extractFn('rolloverDailySet'),
    'return { rolloverDailySet: rolloverDailySet, state: state, stats: stats };'
  ].join('\n');
  const s = new Function(code)();
  assert.equal(s.rolloverDailySet(Date.parse('2026-12-21T07:00:00Z')), false);
  assert.equal(s.rolloverDailySet(Date.parse('2026-12-21T08:00:00Z')), true);
  assert.equal(s.state.dailySet.date, '2026-12-21', 'the set date is the Bing day');
  assert.equal(s.stats.dailySetDone, 0);
  assert.equal(s.stats.dailySetMax, null);
  assert.equal(s.stats.today, 0);
  assert.equal(s.stats.bonusOffers, null);
  assert.equal(s.stats.bonusDone, null);
  assert.equal(s.stats.bonusMax, null);
  assert.equal(s.stats.bonusOpen, null);
  assert.equal(s.stats.punchCards, null);
  assert.equal(s.stats.punchDone, null);
  assert.equal(s.stats.punchMax, null);
  assert.equal(s.stats.punchOpen, null);
  assert.equal(s.stats.exploreOffers, null);
  assert.equal(s.stats.visualActivation, null);
  assert.equal(s.stats.streaks, null);
  assert.deepEqual(s.stats.goals, []);
  assert.deepEqual(s.stats.activities, []);
  assert.equal(s.stats.claimable, null);
  assert.equal(s.stats.points, 9000, 'account totals stay');
  assert.equal(s.stats.lifetime, 20000);
  assert.equal(s.stats.month, 300);
  assert.equal(s.stats.year, 900);
});

test('2.54.0: the auto caps follow the Bing day, not the local day', () => {
  const code = [
    'const state = deps.state;',
    'const stats = {};',
    'const bootAt = 0;',
    'const AUTO_FALLBACK_DELAY_MS = 9000;',
    'const AUTO_FALLBACK_SEARCHES = 40;',
    'const dailyDoneToday = () => false;',
    'const livePlanFromStats = () => deps.live;',
    'const otherWorkerFresh = () => false;',
    'const dailyDayKey = () => deps.day;',
    extractFn('autoStartPlan'),
    extractFn('autoFallbackPlan'),
    extractFn('autoStartDue'),
    'return { autoStartDue: autoStartDue, autoStartPlan: autoStartPlan, autoFallbackPlan: autoFallbackPlan };'
  ].join('\n');
  const deps = {
    day: '2026-12-22',
    live: { at: 1000, left: 10, desktopLeft: 10, mobileLeft: 0, signedIn: true },
    state: { autoDaily: true, autoPaused: false, workTab: false, running: false, paused: '', autoCooldownUntil: 0, autoRuns: 5, autoRunsDay: '2026-12-22', goalSearchDay: '', fallbackDay: '' }
  };
  const fns = new Function('deps', code)(deps);
  const now = 1000000;
  assert.equal(fns.autoStartDue(now, 'rewards.bing.com'), true, '5 runs today: one more start');
  assert.equal(deps.state.autoRuns, 6);
  assert.equal(deps.state.autoRunsDay, '2026-12-22');
  assert.equal(fns.autoStartDue(now, 'rewards.bing.com'), false, '6 runs today: no more starts');
  deps.day = '2026-12-23';
  assert.equal(fns.autoStartDue(now, 'rewards.bing.com'), true, 'new Bing day: the cap resets');
  assert.equal(deps.state.autoRuns, 1);
  assert.equal(deps.state.autoRunsDay, '2026-12-23');

  deps.live = { at: 1000, left: 0, goalSearches: 5, signedIn: true };
  deps.day = '2026-12-22';
  deps.state.goalSearchDay = '2026-12-22';
  assert.equal(fns.autoStartPlan(now, 'rewards.bing.com', deps.live, deps.state), null, 'goal push already used this Bing day');
  deps.day = '2026-12-23';
  assert.deepEqual(fns.autoStartPlan(now, 'rewards.bing.com', deps.live, deps.state), { searches: 5, desktop: 5, mobile: 0, goal: true });

  deps.live = null;
  deps.state.fallbackDay = '2026-12-22';
  deps.day = '2026-12-22';
  assert.equal(fns.autoFallbackPlan(now, 'rewards.bing.com', null, deps.state, 1), null, 'fallback already used this Bing day');
  deps.day = '2026-12-23';
  assert.deepEqual(fns.autoFallbackPlan(now, 'rewards.bing.com', null, deps.state, 1), { searches: 40, desktop: 20, mobile: 20, fallback: true });
  assert.match(source, /const day = dailyDayKey\(\);\s*const runs = st\.autoRunsDay === day \? Number\(st\.autoRuns\) \|\| 0 : 0;/);
  assert.match(source, /if \(need <= 0 \|\| st\.goalSearchDay === dailyDayKey\(\)\) return null;/);
  assert.match(source, /if \(st\.fallbackDay === dailyDayKey\(\)\) return null;/);
});

test('2.54.0: punchCardsFromOffers links children by stem or payload link, never all to all', () => {
  const fns = new Function(extractFn('punchStem') + '\n' + extractFn('punchCardsFromOffers') + '\nreturn { punchStem: punchStem, punchCardsFromOffers: punchCardsFromOffers };')();
  assert.equal(fns.punchStem('ENUS_pcparent_holiday_movie'), 'enus_holiday_movie');
  assert.equal(fns.punchStem('ENUS_pcchild_holiday_movie_1'), 'enus_holiday_movie_1');
  const offers = [
    { offerId: 'ENUS_pcparent_holiday_movie', title: 'Movie', points: 50, promotionType: 'punchcard' },
    { offerId: 'ENUS_pcparent_holiday_music', title: 'Music', points: 50, promotionType: 'punchcard' },
    { offerId: 'ENUS_pcparent_holiday_books', title: 'Books', points: 50, promotionType: 'punchcard' },
    { offerId: 'ENUS_pcchild_holiday_movie_1', title: 'Movie 1', points: 10 },
    { offerId: 'ENUS_pcchild_holiday_movie_2', title: 'Movie 2', points: 10 },
    { offerId: 'ENUS_pcchild_holiday_music_1', title: 'Music 1', points: 10 },
    { offerId: 'ENUS_pcchild_other_1', title: 'Other', points: 10 }
  ];
  const cards = fns.punchCardsFromOffers(offers);
  assert.equal(cards.length, 3);
  const movie = cards.find((c) => c.offerId === 'ENUS_pcparent_holiday_movie');
  assert.deepEqual(movie.children.map((k) => k.offerId), ['ENUS_pcchild_holiday_movie_1', 'ENUS_pcchild_holiday_movie_2']);
  const music = cards.find((c) => c.offerId === 'ENUS_pcparent_holiday_music');
  assert.deepEqual(music.children.map((k) => k.offerId), ['ENUS_pcchild_holiday_music_1']);
  const books = cards.find((c) => c.offerId === 'ENUS_pcparent_holiday_books');
  assert.deepEqual(books.children, [], 'no matching child: empty, never every child');
  const linked = fns.punchCardsFromOffers([
    { offerId: 'ENUS_pcparent_alpha', title: 'Alpha', points: 50, childOfferIds: ['ENUS_pcchild_zzz_9'] },
    { offerId: 'ENUS_pcchild_zzz_9', title: 'Z', points: 10 },
    { offerId: 'ENUS_pcchild_alpha_1', title: 'A1', points: 10 }
  ]);
  assert.deepEqual(linked[0].children.map((k) => k.offerId), ['ENUS_pcchild_zzz_9'], 'declared children win');
  const parentLink = fns.punchCardsFromOffers([
    { offerId: 'ENUS_pcparent_beta', title: 'Beta', points: 50 },
    { offerId: 'ENUS_pcchild_qqq_1', title: 'Q', points: 10, parentOfferId: 'ENUS_pcparent_beta' }
  ]);
  assert.deepEqual(parentLink[0].children.map((k) => k.offerId), ['ENUS_pcchild_qqq_1'], 'parent link works');
  assert.doesNotMatch(extractFn('punchCardsFromOffers'), /if \(!kids\.length\) kids = list\.filter/);
});

test('2.54.0: questsFromHtml ignores JSON keys with pcparent and keeps real punch card ids', () => {
  const fn = new Function('flightText', extractFn('questsFromHtml') + '\nreturn questsFromHtml;')(() => '');
  const junk = fn('{"pcparentId":"abc","pcparentType":"punchcard","pcparentTitle":"Movie","pcparentName":"x","pcparentKey":"k"}');
  assert.deepEqual(junk, [], 'JSON keys are not offers');
  const keys = fn('{"ENUS_pcparent_Id":"x","ENUS_pcparent_Type":"y","ENUS_pcparent_Title":"z"}');
  assert.deepEqual(keys, [], 'ids that end in Id, Type or Title are rejected');
  const real = fn('{"offerId":"ENUS_pcparent_holiday_movie","alt":"Holiday movie","x":["+","50"]}');
  assert.equal(real.length, 1);
  assert.equal(real[0].offerId, 'ENUS_pcparent_holiday_movie');
  assert.equal(real[0].points, 50);
  assert.equal(real[0].title, 'Holiday movie');
  assert.match(source, /\\b\(\[A-Za-z0-9\]\{2,10\}_pcparent_\[A-Za-z0-9_\]\+\)/);
  assert.match(source, /if \(\/\(\?:id\|type\|title\|name\|key\|url\|href\)\$\/i\.test\(a\.id\)\) continue;/);
});

test('2.54.0: goalStatusOf reads negative phrases as pending and claimed as done', () => {
  const fn = new Function(extractFn('goalStatusOf') + '\nreturn goalStatusOf;')();
  assert.equal(fn('Not completed'), 'pending');
  assert.equal(fn('Not yet completed'), 'pending');
  assert.equal(fn('Not done'), 'pending');
  assert.equal(fn('Incomplete'), 'pending');
  assert.equal(fn('Unfinished'), 'pending');
  assert.equal(fn('Not started'), 'pending');
  assert.equal(fn('Completed'), 'done');
  assert.equal(fn('Done'), 'done');
  assert.equal(fn('Earned'), 'done');
  assert.equal(fn('Claimed'), 'done');
  assert.equal(fn('Ready to claim'), 'claim');
  assert.equal(fn('Claimable'), 'claim');
  assert.equal(fn('Pending'), 'pending');
  assert.equal(fn('In progress'), 'pending');
  assert.equal(fn(''), '');
});

test('2.54.0: parseGoalsFromText reads the Mobile search goal', () => {
  const code = [
    extractFn('goalStatusOf'),
    'const GOAL_DEFS = [',
    "  { id: 'mobile-search', title: 'Mobile search', re: /mobile search/i },",
    "  { id: 'daily-set', title: 'Daily set', re: /daily set/i },",
    '];',
    extractFn('goalFromCardText'),
    extractFn('parseGoalsFromText'),
    'return parseGoalsFromText;'
  ].join('\n');
  const fn = new Function(code)();
  const goals = fn('Mobile search\n0/1 pending\n+10 pts');
  assert.equal(goals.length, 1);
  assert.equal(goals[0].id, 'mobile-search');
  assert.equal(goals[0].status, 'pending');
  assert.equal(goals[0].points, 10);
  assert.doesNotMatch(extractFn('parseGoalsFromText'), /mobile search\|/);
  assert.match(source, /const stopRe = \/\^\(available points\|today'\?s points\|daily streak\|bing search\|searches today\|this month\|this year\|lifetime\|ready to claim\|desktop\|mobile\(\?!\\s\*search\)\)\\b\/i;/);
});

test('2.54.0: dailySetCardsFromLinks reads points only from a points label or a bare badge', () => {
  const makeLink = (title, badgeTxt, allTxt, href) => ({
    closest: () => null,
    querySelector: (sel) => {
      if (sel.indexOf('line-clamp') >= 0 || sel.indexOf('text-body') >= 0 || sel === 'p') return { textContent: title };
      if (sel.indexOf('caption') >= 0) return badgeTxt == null ? null : { textContent: badgeTxt };
      return null;
    },
    getAttribute: () => href || '/earn/offerid=1',
    textContent: allTxt
  });
  const links = [
    makeLink('Read the news', '3 answers', 'Read the news 3 answers', '/earn/offerid=a'),
    makeLink('Take the quiz', '2 min', 'Take the quiz 2 min', '/earn/offerid=b'),
    makeLink('Daily poll', '10', 'Daily poll 10', '/earn/offerid=c'),
    makeLink('Bonus card', null, 'Bonus card +15 pts', '/earn/offerid=d')
  ];
  const doc = { querySelectorAll: (sel) => (sel.indexOf('section#dailyset') >= 0 ? links : []) };
  const code = [
    'const dailySetSlug = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");',
    'const dailySetTitleOf = () => null;',
    extractFn('dailySetCardsFromLinks'),
    'return dailySetCardsFromLinks;'
  ].join('\n');
  const fn = new Function(code)();
  const out = fn(doc);
  assert.equal(out.length, 4);
  assert.equal(out.find((c) => c.id === 'read-the-news').points, null, '"3 answers" is not 3 points');
  assert.equal(out.find((c) => c.id === 'take-the-quiz').points, null, '"2 min" is not 2 points');
  assert.equal(out.find((c) => c.id === 'daily-poll').points, 10, 'a bare badge number is points');
  assert.equal(out.find((c) => c.id === 'bonus-card').points, 15, 'a points label is points');
  assert.ok(source.includes('const pm = allTxt.match(/(\\d{1,4})\\s*(?:pts?|points?|puntos?)\\b/i) || badgeTxt.match(/(\\d{1,4})\\s*(?:pts?|points?|puntos?)\\b/i);'), 'points only from a points label');
  assert.ok(source.includes('const bm = badgeTxt.match(/^\\+?\\s*(\\d{1,4})$/);'), 'bare badge number only');
});

test('2.54.0: otherWorkerFresh reads the shared ping and resumeAuto never starts a second worker', () => {
  const fresh = new Function('GM_getValue', 'ROOT_KEY', extractFn('otherWorkerFresh') + '\nreturn otherWorkerFresh;')((k, d) => (k === 'ra_state_ping' ? 995000 : d), 'ra_state');
  assert.equal(fresh(1000000), true, 'ping 5 s ago: another tab is working');
  assert.equal(fresh(1040000), false, 'ping 45 s ago: stale');
  const none = new Function('GM_getValue', 'ROOT_KEY', extractFn('otherWorkerFresh') + '\nreturn otherWorkerFresh;')(() => 0, 'ra_state');
  assert.equal(none(1000000), false);
  assert.match(source, /if \(otherWorkerFresh\(now\)\) \{ render\(\); return; \}/);
  assert.match(source, /if \(otherWorkerFresh\(now\)\) return false;/);
  assert.match(source, /if \(ping && now - ping < 30000\) return true;/);
});

test('2.54.0: maybeExploreCards drops a stale current card and retries', () => {
  const code = [
    'const state = { autoDaily: true, autoPaused: false, running: false, workTab: false, paused: "", dailyOnly: false, dailyOnlyAt: 0, workTabPing: 0 };',
    'const t = deps.todo;',
    'const exploreTodo = () => t;',
    'const writeExplore = (v) => { deps.writes.push(v); };',
    'const onDashboardPage = () => true;',
    'const openWorkTab = () => { deps.opened += 1; return true; };',
    'const exploreHome = () => "https://rewards.bing.com/earn?ra=work";',
    'const save = () => {}; const render = () => {};',
    'const GM_setValue = () => {};',
    'const ROOT_KEY = "ra_state";',
    extractFn('maybeExploreCards'),
    'return maybeExploreCards;'
  ].join('\n');
  const now = 1000000;
  const deps = { todo: { ex: { current: { id: 'x', at: now - 60000 } }, todo: [{ id: 'x' }] }, writes: [], opened: 0 };
  const fn = new Function('deps', 'document', code)(deps, {});
  assert.equal(fn(now), false, 'fresh current: wait');
  assert.equal(deps.opened, 0);
  deps.todo.ex.current.at = now - 6 * 60000;
  assert.equal(fn(now), true, 'stale current: drop it and open the worker');
  assert.equal(deps.todo.ex.current, null);
  assert.equal(deps.writes.length, 1);
  assert.equal(deps.opened, 1);
  assert.match(source, /if \(curAt && now - curAt > 5 \* 60000\) \{/);
});

test('2.54.0: maybeVisualSearch drops a stale stage and retries', () => {
  const code = [
    'const state = { autoDaily: true, autoPaused: false, running: false, workTab: false, paused: "", dailyOnly: false, dailyOnlyAt: 0, workTabPing: 0 };',
    'const v = deps.v;',
    'const readVisual = () => v;',
    'const writeVisual = (x) => { deps.writes.push(x); };',
    'const visualSearchPending = () => true;',
    'const onDashboardPage = () => true;',
    'const openWorkTab = () => { deps.opened += 1; return true; };',
    'const exploreHome = () => "https://rewards.bing.com/earn?ra=work";',
    'const save = () => {}; const render = () => {};',
    'const GM_setValue = () => {};',
    'const ROOT_KEY = "ra_state";',
    'const stats = {};',
    extractFn('maybeVisualSearch'),
    'return maybeVisualSearch;'
  ].join('\n');
  const now = 1000000;
  const deps = { v: { done: false, tried: false, stage: 'open', at: now - 60000 }, writes: [], opened: 0 };
  const fn = new Function('deps', 'document', code)(deps, {});
  assert.equal(fn(now), false, 'fresh stage: wait');
  deps.v.at = now - 6 * 60000;
  assert.equal(fn(now), true, 'stale stage: clear it and open the worker');
  assert.equal(deps.v.stage, '');
  assert.equal(deps.v.at, 0);
  assert.equal(deps.writes.length, 1);
  assert.equal(deps.opened, 1);
  assert.match(source, /if \(v\.at && now - v\.at > 5 \* 60000\) \{ v\.stage = ''; v\.at = 0; writeVisual\(v\); \}/);
});

const bonusCode = [
  'let bonusBusy = false; let reportActionStale = false;',
  'const stats = { bonusOffers: deps.api, bonusMax: 1, bonusDone: 0, bonusOpen: 1 };',
  'const BONUS_TRIED_KEY = "ra_bonus_tried_v1";',
  'const BONUS_MAX_PER_PASS = 6;',
  'const GM_getValue = deps.get; const GM_setValue = deps.set;',
  'const onDashboardPage = () => true;',
  'const dailyDayKey = () => "2026-12-22"; const todayKey = () => "2026-12-22";',
  'const discoverReportAction = async () => "act1";',
  'const nextRouterStateTree = (seg) => "TREE:" + seg;',
  'const flashStatus = () => {}; const save = () => {}; const render = () => {};',
  'const setTimeout = (fn) => fn();',
  extractFn('actionStaleResponse'),
  extractFn('flightText'),
  extractFn('normalizeOfferDate'),
  extractFn('parseOffersRsc'),
  extractFn('bonusOfferBase'),
  extractFn('bonusOfferEligible'),
  extractFn('bonusOffersFromRsc'),
  extractFn('pickBonusOffers'),
  extractFn('bonusOfferPayload'),
  extractFn('readTriedIds'),
  extractFn('writeTriedIds'),
  extractFn('reportBonusOfferAction'),
  extractFn('fetchBonusOffersRsc'),
  extractFn('completeBonusOffersRsc'),
  'return { run: completeBonusOffersRsc };'
].join('\n');

const bonusOffer = { offerId: 'A', title: 'Activity A', points: 10, promotionType: 'urlreward', priority: 0, complete: false, locked: false, promotional: false, destination: '' };

test('2.54.0: completeBonusOffersRsc keeps a failed card for the next pass', async () => {
  const store = {};
  const scope = new Function('deps', bonusCode)({ api: [bonusOffer], get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; } });
  const win = {
    document: {},
    location: { origin: 'https://rewards.bing.com' },
    fetch: async (url, opts) => {
      if (opts && opts.method === 'POST') return { ok: false, status: 500, text: async () => 'server error' };
      return { ok: true, text: async () => flightHtml({ a: { offerId: 'A', hash: hashOf('a'), title: 'Activity A', points: 10, isCompleted: false, isLocked: false, isPromotional: false, activityType: 11 } }) };
    }
  };
  const ok = await scope.run(win);
  assert.equal(ok, false, 'the failed card is not done');
  assert.equal(store.ra_bonus_tried_v1, undefined, 'nothing marked tried');
  assert.match(source, /if \(ok\) \{\s*if \(nowTried\.indexOf\(item\.offerId\) < 0\) nowTried\.push\(item\.offerId\);/);
  assert.match(source, /if \(ok\) \{\s*if \(nowTried\.indexOf\(child\.offerId\) < 0\) nowTried\.push\(child\.offerId\);/);
  assert.match(source, /const allKidsDone = card\.children\.length > 0 && card\.children\.every\(function \(k\) \{ return nowTried\.indexOf\(k\.offerId\) >= 0; \}\);/);
  assert.match(source, /if \(doneThisCard > 0 \|\| allKidsDone\) \{/);
});

test('2.54.0: an empty API list falls back to the RSC offers', async () => {
  const store = {};
  const posts = [];
  const scope = new Function('deps', bonusCode)({ api: [], get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; } });
  const win = {
    document: {},
    location: { origin: 'https://rewards.bing.com' },
    fetch: async (url, opts) => {
      if (opts && opts.method === 'POST') {
        posts.push(JSON.parse(opts.body));
        return { ok: true, text: async () => '1:true\n' };
      }
      return { ok: true, text: async () => flightHtml({ a: { offerId: 'A', hash: hashOf('a'), title: 'Activity A', points: 10, promotionType: 'urlreward', isCompleted: false, isLocked: false, isPromotional: false, activityType: 11 } }) };
    }
  };
  const ok = await scope.run(win);
  assert.equal(ok, true, 'the RSC offer was reported');
  assert.equal(posts.length, 1);
  assert.equal(posts[0][2].offerid, 'A');
  assert.match(source, /let apiList = Array\.isArray\(stats\.bonusOffers\) && stats\.bonusOffers\.length \? stats\.bonusOffers : null;/);
  assert.match(source, /let cardList = Array\.isArray\(stats\.punchCards\) && stats\.punchCards\.length \? stats\.punchCards : null;/);
  assert.match(source, /if \(bonus\.length\) out\.bonusOffers = bonus;/);
  assert.match(source, /if \(punch\.length\) out\.punchCards = punch;/);
});

test('2.54.0: claimCardInfo stops at the card and never reads a list or page number', () => {
  const makeNode = (props) => Object.assign({
    textContent: '',
    parentElement: null,
    querySelector: () => null,
    querySelectorAll: () => [],
    contains: function (n) { let x = n; while (x) { if (x === this) return true; x = x.parentElement; } return false; }
  }, props);
  const balance = makeNode({ textContent: '10,239' });
  const label = makeNode({ textContent: 'Ready to claim' });
  const otherLabel = makeNode({ textContent: 'Ready to claim' });
  const card = makeNode({ textContent: 'Ready to claim Claim', querySelectorAll: () => [label] });
  const list = makeNode({ textContent: '...', querySelector: (sel) => (sel.indexOf('text-title1') >= 0 ? balance : null), querySelectorAll: () => [label, otherLabel] });
  label.parentElement = card;
  card.parentElement = list;
  const code = [
    'const claimLabelNode = () => deps.label;',
    'const claimCtaNode = () => null;',
    'const CLAIM_CTA = /^(claim|reclamar)$/i;',
    'const toInt = (t) => { const n = parseInt(String(t == null ? "" : t).replace(/,/g, ""), 10); return Number.isFinite(n) ? n : null; };',
    extractFn('claimOwnNumber'),
    extractFn('claimCardInfo'),
    'return claimCardInfo;'
  ].join('\n');
  const fn = new Function('deps', code)({ label: label });
  const info = fn({});
  assert.equal(info.points, null, 'the balance in the list container is not this card number');
  const num = makeNode({ textContent: '10' });
  card.querySelector = (sel) => (sel.indexOf('text-title1') >= 0 ? num : null);
  const info2 = fn({});
  assert.equal(info2.points, 10, 'a real number inside the card is read');
  assert.match(source, /if \(typeof box\.contains === 'function' && !box\.contains\(label\)\) break;/);
  assert.match(source, /if \(labels > 1\) break;/);
});

test('2.54.0: postClaimServerAction posts to the route where the action was found', async () => {
  const calls = [];
  const code = [
    'const onRewardsHost = () => true;',
    'const rewardsBase = () => "https://rewards.bing.com";',
    'const claimActionMem = deps.mem;',
    'const discoverClaimActionId = async () => "act1";',
    'const nextRouterStateTree = (seg) => "TREE:" + seg;',
    'const parseServerActionAck = () => ({ ok: true, availablePoints: 9010 });',
    extractFn('postClaimServerAction'),
    'return postClaimServerAction;'
  ].join('\n');
  const fetchStub = async (url, opts) => { calls.push({ url: url, opts: opts }); return { ok: true, status: 200, text: async () => '1:true' }; };
  const earn = new Function('deps', 'fetch', code)({ mem: { id: 'act1', route: 'earn' } }, fetchStub);
  const res = await earn();
  assert.equal(res.ok, true);
  assert.equal(calls[0].url, 'https://rewards.bing.com/earn');
  assert.equal(calls[0].opts.headers['Next-Router-State-Tree'], 'TREE:earn');
  calls.length = 0;
  const dash = new Function('deps', 'fetch', code)({ mem: { id: 'act1', route: 'dashboard' } }, fetchStub);
  await dash();
  assert.equal(calls[0].url, 'https://rewards.bing.com/dashboard');
  assert.equal(calls[0].opts.headers['Next-Router-State-Tree'], 'TREE:dashboard');
  assert.match(source, /const routes = claimActionMem && claimActionMem\.route === 'earn' \? \['earn', 'dashboard'\] : \['dashboard', 'earn'\];/);
  assert.match(source, /claimActionMem = \{ id: id, build: build, route: route, at: Date\.now\(\) \};/);
  assert.match(source, /const route = claimActionMem && claimActionMem\.route === 'earn' \? 'earn' : 'dashboard';/);
});

test('2.54.0: readRewardsFromPage keeps the parsed today value when the label reader misses', () => {
  const code = [
    'const onRewardsHost = () => true;',
    'const location = { hostname: "rewards.bing.com" };',
    'const document = deps.doc;',
    'const parseRewardsText = () => ({ points: 9000, today: 45 });',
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
  const fn = new Function('deps', code)({ doc: { body: { innerText: 'Available points 9,000 Today\'s points 45' }, querySelector: () => null, documentElement: { innerHTML: '' } } });
  const out = fn();
  assert.equal(out.today, 45, 'parsed today is kept');
  assert.equal(out.points, 9000);
  assert.match(source, /const todayLabel = readPointsByLabel\(LBL_TODAY\);\s*if \(todayLabel != null\) out\.today = todayLabel;/);
});

test('2.54.0: priceDropNote expires after 7 days in an open tab', () => {
  assert.match(source, /let priceDropNoteAt = 0;/);
  assert.match(source, /if \(recent\.length\) \{ priceDropNote = priceDropText\(recent\[0\]\); priceDropNoteAt = Date\.now\(\); \}/);
  assert.match(source, /const noteFresh = priceDropNote && priceDropNoteAt && Date\.now\(\) - priceDropNoteAt < 7 \* 24 \* 3600 \* 1000;/);
  assert.match(source, /const drop = \(noteFresh \? priceDropNote : ''\) \|\| \(pds &&/);
});

test('2.54.0: update fallback checks the release tag and the link always verifies', () => {
  assert.match(source, /if \(st && st\.state === 'newer' && st\.latest\) \{\s*fetchTextRetry\(rawTagUrl\(st\.latest, 'SHA256SUMS\.txt'\) \+ '\?t=' \+ Date\.now\(\), 1, function \(okTag\) \{\s*apply\(okTag \? st : \{ state: 'latest', latest: st\.latest, url: st\.url, asset: st\.asset, sums: st\.sums, notes: '', via: 'raw' \}\);\s*\}\);\s*return;\s*\}/);
  assert.match(source, /if \(updateState\.state === 'newer' && updateState\.url\) \{\s*startUpdateDownload\(\);\s*\}/);
  assert.match(source, /if \(!a \|\| !updateShown\(\)\) return;[\s\S]{0,220}ev\.preventDefault\(\);\s*startUpdateDownload\(\);/);
  assert.doesNotMatch(source, /if \(typeof GM_xmlhttpRequest === 'function'\) \{ startUpdateDownload\(\); return; \}/);
});

test('2.54.0: mobile-only counters drive the ring, the badge and the paused status', () => {
  const sp = new Function(extractFn('searchPointsLeft') + '\nreturn searchPointsLeft;')();
  assert.equal(sp({ mobile: 10, mobileMax: 50 }), 40, 'mobile only');
  assert.equal(sp({ desktop: 65, desktopMax: 200, mobile: 10, mobileMax: 50 }), 175, 'both');
  assert.equal(sp({}), null);
  const hp = new Function('pointsPerSearchOf', 'totalPlanned', 'totalDone', extractFn('heroProgress') + '\nreturn heroProgress;')(() => 5, () => 0, () => 0);
  const mob = hp({ mobile: 10, mobileMax: 50 });
  assert.equal(mob.kind, 'points');
  assert.equal(mob.num, '10');
  assert.equal(mob.max, 50);
  assert.equal(mob.left, 40);
  const both = hp({ desktop: 65, desktopMax: 200, mobile: 10, mobileMax: 50 });
  assert.equal(both.num, '75');
  assert.equal(both.max, 250);
  const make = (state, stats) => new Function('state', 'stats', 'NO_CREDIT_COOLDOWN_MS', 'totalDone', 'totalPlanned', 'searchesLeft', 'dayWorkLeft', 'dayDoneToday', 'pendingTaskNames', 'formatTime', 'fmtClock', 'todayKey', 'dailyDayKey', 'searchPointsLeft', 'fmtPts',
    extractFn('statusText') + '\nreturn statusText;'
  )(state, stats, 30 * 60000, () => 0, () => 27, (s) => s.left, () => ({ any: true, goals: [], extras: false }), () => false, () => [], () => '12:00', () => '0:08', () => '2026-12-22', () => '2026-12-22', (s) => (s.desktop != null && s.desktopMax != null ? Math.max(0, s.desktopMax - s.desktop) : 0) + (s.mobile != null && s.mobileMax != null ? Math.max(0, s.mobileMax - s.mobile) : 0), (n) => String(n));
  const paused = { running: false, autoDaily: true, autoPaused: true, paused: '', dailyOnly: false, workTab: false };
  assert.equal(make(paused, { left: 27, desktop: 65, desktopMax: 200, mobile: 0, mobileMax: 0 })(), 'Auto paused. Press Resume auto: 135 pts left (27 searches).');
  assert.equal(make(paused, { left: 27 })(), 'Auto paused. Press Resume auto: 0/27 done today.');
  assert.match(source, /refs\.ballBadge\.textContent = ballHp\.kind === 'points' \? ballHp\.num \+ '\/' \+ ballHp\.max : done \+ '\/' \+ total;/);
  assert.match(source, /if \(refs\.ballBadge\) refs\.ballBadge\.textContent = hp\.kind === 'points' \? hp\.num \+ '\/' \+ hp\.max : done \+ '\/' \+ total;/);
  assert.match(source, /refs\.ctaLabel\.textContent = state\.autoPaused \? 'Resume auto' : \(autoOff \? 'Turn auto on' : 'Pause auto'\);/);
  assert.match(source, /if \(state\.autoPaused \|\| !state\.autoDaily\) resumeAuto\(\); else pauseAuto\(\);/);
  assert.match(source, /\/\^\(nothing to claim\|Run done\|Done for today\)\/\.test\(statusEl\.textContent\) \? 'ok'/);
});
