'use strict';

// 2.40.0 checks (no browser, no network): the whole rollover flow of a tab
// left open across the Bing midnight, end to end. Day one credits its set and
// remembers its offers; the tab then hits yesterday's 10-minute "nothing to
// claim" backoff; at 08:00 UTC (winter) the tick rolls the day over once:
//   - the stale set, chips, caches, pending work and stats are dropped,
//   - the claim gate is reset (backoff, extra-pass count, note) so the new
//     day's Ready to claim card is not blocked by yesterday's pause,
//   - the dashboard reloads once per Bing day (never twice),
//   - the old day's payload is refused, so nothing is credited twice,
//   - the new day's payload is accepted and remembered,
//   - the next Bing boundary rolls over again with one new reload.
// The same suite also pins the CI step that now runs these tests on every
// push (`node --test tests/*.test.js`).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'check.yml'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

// Enough of the module scope to run the rollover path with a fake dashboard
// page, a fake fetch, an in-memory GM store and a controllable clock.
const flowScope = () => {
  const code = [
    'var staleOfferIds = [];',
    'var staleOfferDay = "";',
    "const DAILY_RESET_TZ = 'America/Los_Angeles';",
    "const OFFER_IDS_KEY = 'ra_offerIds_v1';",
    "const ROLLOVER_RELOAD_KEY = 'ra_rollover_reload_v1';",
    'var rscDaily = null;',
    'var rscTriedAt = 0;',
    'var dailyDaySeen = "";',
    'var dailyRolloverAt = 0;',
    'var claimTriedAt = 0;',
    'var claimPasses = 0;',
    'var claimNote = "";',
    'var claimClickedAt = 0;',
    'var state = { dailySet: null, pending: null, failStreak: 0, autoCooldownUntil: 0 };',
    'var stats = { dailySetDone: 0, dailySetMax: 3, dailySetLocal: true, today: 45 };',
    'var calls = { save: 0, render: 0, rsc: 0 };',
    'var gmStore = {};',
    'var GM_getValue = function (k, d) { return Object.prototype.hasOwnProperty.call(gmStore, k) ? gmStore[k] : d; };',
    'var GM_setValue = function (k, v) { gmStore[k] = String(v); };',
    'var PAGE_HTML = "";',
    'var reloads = 0;',
    'var sess = {};',
    'var dashboard = true;',
    'var reloadBroken = false;',
    'var fakeWin = { document: {}, location: { origin: "https://rewards.bing.com", reload: function () { if (reloadBroken) throw new Error("blocked"); reloads += 1; } }, sessionStorage: { getItem: function (k) { return Object.prototype.hasOwnProperty.call(sess, k) ? sess[k] : null; }, setItem: function (k, v) { sess[k] = String(v); } }, fetch: async function () { return { ok: true, text: async function () { return PAGE_HTML; } }; } };',
    'var window = fakeWin;',
    'var todayKey = function () { return "2026-12-21"; };',
    'var save = function () { calls.save += 1; };',
    'var render = function () { calls.render += 1; };',
    'var log = function () {};',
    'var onDashboardPage = function () { return dashboard; };',
    'var reportActionFromChunks = function () { return ""; };',
    'var discoverReportAction = async function () { return ""; };',
    'var reportDailyCardAction = async function () { return false; };',
    'var rscCardIds = function (items) { return items.map(function (it) { return String(it.offerId).replace(/^Gamification_DailySet_/, ""); }); };',
    'var dailySetCollect = function () { return []; };',
    'var dailySetSlug = function (s) { return String(s || ""); };',
    'var maybeCompleteDailySetRsc = function () { calls.rsc += 1; };',
    extractFn('dailyDayKey'),
    extractFn('dailyDayResetAt'),
    extractFn('readOfferIds'),
    extractFn('syncStaleOffers'),
    extractFn('rscPayloadStale'),
    extractFn('rememberOfferIds'),
    extractFn('rolloverReload'),
    extractFn('parseDailySetRsc'),
    extractFn('fetchDailySetRsc'),
    extractFn('rolloverDailySet'),
    extractFn('maybeDailyRollover'),
    extractFn('resetClaimForNewDay'),
    'return { dailyDayKey, rolloverDailySet, maybeDailyRollover, resetClaimForNewDay, fetchDailySetRsc, state, stats, calls, fakeWin, gmStore, sess, getReloads: function () { return reloads; }, setDashboard: function (v) { dashboard = !!v; }, breakReload: function (v) { reloadBroken = !!v; }, setPage: function (h) { PAGE_HTML = h; }, getRsc: function () { return rscDaily; }, getStale: function () { return staleOfferIds; }, getSeen: function () { return dailyDaySeen; }, getRolloverAt: function () { return dailyRolloverAt; }, getClaim: function () { return { tried: claimTriedAt, passes: claimPasses, note: claimNote, clicked: claimClickedAt }; }, setClaim: function (v) { claimTriedAt = v.tried; claimPasses = v.passes; claimNote = v.note; claimClickedAt = v.clicked; } };'
  ].join('\n');
  const RealDate = Date;
  let fakeNow = 0;
  function FakeDate(...args) {
    return args.length ? new RealDate(...args) : new RealDate(fakeNow);
  }
  FakeDate.now = () => fakeNow;
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.prototype = RealDate.prototype;
  const scope = new Function('Date', code)(FakeDate);
  scope.setNow = (t) => { fakeNow = t; };
  return scope;
};

const offers = (ids) => ids.map((id) => ({ offerId: 'Gamification_DailySet_' + id }));
const rscHtml = (ids, done) => ids.map((id, i) => `{\\"offerId\\":\\"Gamification_DailySet_${id}\\",\\"hash\\":\\"${String(i + 1).repeat(32)}\\",\\"isCompleted\\":${done ? 'true' : 'false'}}`).join(',');

const DAY1 = ['Child1', 'Child2', 'Child3'];
const DAY2 = ['Child4', 'Child5', 'Child6'];
const T0 = Date.parse('2026-12-21T07:00:00Z'); // 2026-12-20 23:00 in Pacific
const T1 = Date.parse('2026-12-21T08:00:05Z'); // 2026-12-21 00:00:05 in Pacific
const T2 = Date.parse('2026-12-22T08:00:02Z'); // 2026-12-22 00:00:02 in Pacific
const T3 = Date.parse('2026-12-22T12:00:00Z');

test('2.40.0: day one credits its set, remembers its offers and enters the claim backoff', async () => {
  const s = flowScope();
  s.setNow(T0);
  assert.equal(s.maybeDailyRollover(T0), false, 'first tick only records the Bing day');
  assert.equal(s.getSeen(), '2026-12-20');
  s.setPage(rscHtml(DAY1, true));
  const items = await s.fetchDailySetRsc(s.fakeWin);
  assert.equal(items.length, 3);
  assert.equal(items.every((it) => it.isCompleted === true), true);
  assert.equal(s.getRsc().day, '2026-12-20');
  assert.equal(JSON.parse(s.gmStore['ra_offerIds_v1']).day, '2026-12-20');
  // The set finished 3/3 and the claim gate hit yesterday's 10-minute pause.
  s.state.dailySet = { date: '2026-12-21', done: DAY1, finished: true, current: null, tries: {}, startedAt: 1, giveUpAt: 0 };
  s.state.pending = { query: 'q' };
  s.stats.dailySetDone = 3;
  s.stats.today = 120;
  s.setClaim({ tried: T0 + 600000, passes: 1, note: 'nothing to claim', clicked: T0 });
  // One second before the boundary nothing moves.
  assert.equal(s.maybeDailyRollover(T1 - 6000), false, '07:59:59 UTC is still the same Bing day');
  assert.equal(s.state.dailySet.finished, true);
  assert.equal(s.getReloads(), 0);
  assert.equal(s.getClaim().tried, T0 + 600000, 'the backoff still holds inside the same Bing day');
});

test('2.40.0: the boundary tick rolls the day over once, clears the claim gate and reloads once', () => {
  const s = flowScope();
  s.setNow(T0);
  s.maybeDailyRollover(T0);
  s.state.dailySet = { date: '2026-12-21', done: DAY1, finished: true, current: { title: 'Daily poll' }, tries: { x: 3 }, startedAt: 1, giveUpAt: 2 };
  s.state.pending = { query: 'q' };
  s.state.failStreak = 2;
  s.state.autoCooldownUntil = T0 + 60000;
  s.stats.dailySetDone = 3;
  s.stats.today = 120;
  s.setClaim({ tried: T1 + 600000, passes: 1, note: 'nothing to claim', clicked: T0 });
  s.gmStore['ra_offerIds_v1'] = JSON.stringify({ day: '2026-12-20', ids: offers(DAY1).map((it) => it.offerId) });
  s.setNow(T1);

  const savedBefore = s.calls.save;
  const renderedBefore = s.calls.render;
  assert.equal(s.maybeDailyRollover(T1), true, 'the tick after 08:00 UTC rolls over');

  // Stale set, chips, caches, pending work and stats are gone.
  assert.equal(s.getSeen(), '2026-12-21');
  assert.equal(s.state.dailySet.finished, false);
  assert.deepEqual(s.state.dailySet.done, []);
  assert.equal(s.state.dailySet.current, null);
  assert.deepEqual(s.state.dailySet.tries, {});
  assert.equal(s.state.dailySet.date, '2026-12-21');
  assert.equal(s.state.pending, null);
  assert.equal(s.state.failStreak, 0);
  assert.equal(s.state.autoCooldownUntil, 0);
  assert.equal(s.getRsc(), null);
  assert.equal(s.stats.dailySetDone, 0);
  assert.equal(s.stats.today, 0);
  assert.ok(s.calls.save > savedBefore);
  assert.ok(s.calls.render > renderedBefore);

  // The new day opens with a clean claim gate, not yesterday's pause.
  assert.deepEqual(s.getClaim(), { tried: 0, passes: 0, note: '', clicked: 0 });

  // The dashboard reloaded once; the reload flag is stored for the whole day.
  assert.equal(s.getReloads(), 1);
  assert.equal(s.gmStore['ra_rollover_reload_v1'], '2026-12-21');
  assert.equal(s.sess['ra_rollover_reload_v1'], '2026-12-21');

  // Same day: no second rollover, no second reload, a new claim backoff stays.
  s.setClaim({ tried: T1 + 120000, passes: 0, note: '', clicked: T1 });
  assert.equal(s.maybeDailyRollover(T1 + 60000), false);
  assert.equal(s.getReloads(), 1, 'never reloads twice in a Bing day');
  assert.equal(s.getClaim().tried, T1 + 120000, 'the new day claim gate is not wiped again');
  const nextMidnight = Date.parse('2026-12-22T08:00:00Z');
  assert.ok(s.getRolloverAt() >= nextMidnight + 50 && s.getRolloverAt() < nextMidnight + 1050, 'next boundary is the next Pacific midnight');
});

test('2.40.0: yesterday payload is refused after the rollover, the new day payload is accepted and remembered', async () => {
  const s = flowScope();
  s.setNow(T0);
  s.maybeDailyRollover(T0);
  s.setPage(rscHtml(DAY1, true));
  const day1 = await s.fetchDailySetRsc(s.fakeWin);
  assert.equal(day1.length, 3);
  const rscCallsBefore = s.calls.rsc;

  // Rollover with a page that still serves yesterday's payload.
  s.setNow(T1);
  s.setPage(rscHtml(DAY1, true));
  assert.equal(s.maybeDailyRollover(T1), true);
  assert.equal(s.getRsc(), null, 'the cache dropped yesterday payload');
  const stale = await s.fetchDailySetRsc(s.fakeWin);
  assert.equal(stale, null, 'the old day payload is refused and never credited again');
  assert.equal(s.getRsc(), null, 'the refused payload does not replace the cache');
  assert.equal(s.calls.rsc, rscCallsBefore, 'no completion pass ran on the refused payload');
  assert.equal(JSON.parse(s.gmStore['ra_offerIds_v1']).day, '2026-12-20', 'the remembered day did not move');

  // The new day's payload passes, is stored with the new day and clears the stale list.
  s.setPage(rscHtml(DAY2, false));
  const day2 = await s.fetchDailySetRsc(s.fakeWin);
  assert.equal(day2.length, 3);
  assert.equal(day2.every((it) => it.isCompleted === false), true);
  assert.equal(s.getRsc().day, '2026-12-21');
  const stored = JSON.parse(s.gmStore['ra_offerIds_v1']);
  assert.equal(stored.day, '2026-12-21');
  assert.deepEqual(stored.ids, offers(DAY2).map((it) => it.offerId));
  assert.deepEqual(s.getStale(), []);
});

test('2.40.0: the next Bing midnight rolls over again with one new reload and a fresh stale set', async () => {
  const s = flowScope();
  s.setNow(T0);
  s.maybeDailyRollover(T0);
  s.setPage(rscHtml(DAY1, true));
  await s.fetchDailySetRsc(s.fakeWin);
  s.setNow(T1);
  s.setPage(rscHtml(DAY2, false));
  assert.equal(s.maybeDailyRollover(T1), true);
  await s.fetchDailySetRsc(s.fakeWin);
  assert.equal(s.getReloads(), 1);

  // New day: claims blocked in the evening, then the next midnight resets it.
  s.setClaim({ tried: T2 + 600000, passes: 1, note: 'nothing to claim', clicked: T1 });
  s.setNow(T2);
  s.setPage(rscHtml(DAY2, true));
  const roll = s.maybeDailyRollover(T2);
  assert.equal(roll, true);
  assert.equal(s.getReloads(), 2);
  assert.equal(s.gmStore['ra_rollover_reload_v1'], '2026-12-22');
  assert.deepEqual(s.getStale(), offers(DAY2).map((it) => it.offerId), 'the ended day offers are the stale set');
  assert.deepEqual(s.getClaim(), { tried: 0, passes: 0, note: '', clicked: 0 });
  assert.equal(await s.fetchDailySetRsc(s.fakeWin), null, 'yesterday payload refused again');
});

test('2.40.0: no reload outside the dashboard; a blocked reload falls back to the payload pass', () => {
  const other = flowScope();
  other.setNow(T0);
  other.maybeDailyRollover(T0);
  other.setDashboard(false);
  other.state.dailySet = { date: '2026-12-21', done: DAY1, finished: true, current: null, tries: {}, startedAt: 1, giveUpAt: 0 };
  other.setNow(T1);
  assert.equal(other.maybeDailyRollover(T1), true);
  assert.equal(other.getReloads(), 0, 'no reload outside the dashboard');
  assert.equal(other.calls.rsc, 0, 'no payload pass outside the dashboard');
  assert.equal(other.state.dailySet.finished, false, 'the stale set is still dropped');
  assert.equal(other.getClaim().tried, 0, 'the claim gate still resets');

  // Dashboard tab whose reload is blocked: the payload pass runs instead.
  const blocked = flowScope();
  blocked.setNow(T0);
  blocked.maybeDailyRollover(T0);
  blocked.breakReload(true);
  blocked.setNow(T3);
  assert.equal(blocked.maybeDailyRollover(T3), true);
  assert.equal(blocked.getReloads(), 0);
  assert.equal(blocked.calls.rsc, 1, 'the payload pass runs when the reload cannot');
  assert.equal(blocked.gmStore['ra_rollover_reload_v1'], '2026-12-22');
});

test('2.40.0: wiring, CI runs the tests on every push, and version pins', () => {
  const maybe = extractFn('maybeDailyRollover');
  assert.match(maybe, /if \(rolled\) \{ try \{ if \(typeof resetClaimForNewDay === 'function'\) resetClaimForNewDay\(\); \} catch \(e\) \{ \/\* optional \*\/ \} \}/);
  const reset = extractFn('resetClaimForNewDay');
  assert.match(reset, /claimTriedAt = 0;/);
  assert.match(reset, /claimPasses = 0;/);
  assert.match(reset, /claimNote = '';/);
  assert.match(reset, /claimClickedAt = 0;/);
  const tick = extractFn('tick');
  const hook = tick.indexOf('maybeDailyRollover(now)');
  const daily = tick.indexOf('tickDailySet(now)');
  assert.ok(hook > 0 && daily > 0 && hook < daily, 'rollover runs before the daily work');
  assert.match(workflow, /- name: Run tests\n\s+run: node --test tests\/\*\.test\.js/);
  assert.match(source, /@version\s+2\.40\.0/);
  assert.match(source, /const VERSION = '2\.40\.0';/);
});
