'use strict';

// 2.36.0 checks (no browser, no network): Bing-day rollover.
// Bing rolls the Daily set over at midnight Pacific time (08:00 UTC in winter,
// 07:00 UTC in summer). A tab left open across that boundary kept yesterday's
// ds.finished, the chips (derived from ds.done), the current card and the RSC
// cache, so the panel showed "3/3 done" for the new day. This version adds
// dailyDayKey / dailyDayResetAt (the Bing day and the next boundary),
// rolloverDailySet (drop the stale set, chips, caches and throttle, then re-run
// the RSC pass on the dashboard) and maybeDailyRollover (tick hook).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

// The rollover functions share module vars; rebuild just enough of the scope.
const rolloverScope = () => {
  const code = [
    "const DAILY_RESET_TZ = 'America/Los_Angeles';",
    'var rscDaily = null;',
    'var rscTriedAt = 0;',
    'var dailyDaySeen = "";',
    'var dailyRolloverAt = 0;',
    'var state = { dailySet: null, pending: null, failStreak: 0, autoCooldownUntil: 0 };',
    'var stats = { dailySetDone: 0, dailySetMax: 3, dailySetLocal: true, today: 45 };',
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
    extractFn('maybeDailyRollover'),
    'return { dailyDayKey, dailyDayResetAt, rolloverDailySet, maybeDailyRollover, state, stats, calls, getRsc: function () { return rscDaily; }, setRsc: function (v) { rscDaily = v; }, getTried: function () { return rscTriedAt; }, setTried: function (v) { rscTriedAt = v; }, getSeen: function () { return dailyDaySeen; }, getRolloverAt: function () { return dailyRolloverAt; } };'
  ].join('\n');
  return new Function(code)();
};

test('2.36.0: dailyDayKey follows the Pacific calendar (08:00 UTC in winter, 07:00 UTC in summer)', () => {
  const { dailyDayKey } = rolloverScope();
  // Winter (PST, UTC-8): 07:59:59 UTC is still the previous Bing day.
  assert.equal(dailyDayKey(Date.parse('2026-12-21T07:59:59Z')), '2026-12-20');
  assert.equal(dailyDayKey(Date.parse('2026-12-21T08:00:00Z')), '2026-12-21');
  assert.equal(dailyDayKey(Date.parse('2026-12-21T23:30:00Z')), '2026-12-21');
  // Summer (PDT, UTC-7): the boundary is 07:00 UTC.
  assert.equal(dailyDayKey(Date.parse('2026-07-01T06:59:59Z')), '2026-06-30');
  assert.equal(dailyDayKey(Date.parse('2026-07-01T07:00:00Z')), '2026-07-01');
  // Just before the winter boundary is still the 20th, one hour later the 21st.
  assert.equal(dailyDayKey(Date.parse('2026-12-20T23:00:00Z')), '2026-12-20');
  assert.equal(dailyDayKey(Date.parse('2026-12-21T00:30:00Z')), '2026-12-20');
});

test('2.36.0: dailyDayResetAt lands on the next 08:00 UTC boundary within a second', () => {
  const { dailyDayResetAt } = rolloverScope();
  const b = Date.parse('2026-12-21T08:00:00Z');
  const at = dailyDayResetAt(Date.parse('2026-12-21T03:12:00Z'));
  assert.ok(at >= b && at < b + 1000, 'within one second after 08:00:00 UTC');
  // Just past the boundary: the next one is 24 h later (same one second window).
  const next = dailyDayResetAt(b + 1000);
  assert.ok(next >= b + 24 * 3600000 && next < b + 24 * 3600000 + 1000);
  // Summer: 07:00 UTC.
  const sb = Date.parse('2026-07-01T07:00:00Z');
  const sat = dailyDayResetAt(Date.parse('2026-07-01T03:00:00Z'));
  assert.ok(sat >= sb && sat < sb + 1000);
});

test('2.36.0: rolloverDailySet drops the stale set, chips, RSC cache and throttle at the boundary', () => {
  const s = rolloverScope();
  const t1 = Date.parse('2026-12-21T07:00:00Z'); // 2026-12-20 in Pacific
  // First look only records the Bing day.
  assert.equal(s.rolloverDailySet(t1), false);
  assert.equal(s.getSeen(), '2026-12-20');
  const rb = s.getRolloverAt();
  assert.ok(rb >= Date.parse('2026-12-21T08:00:00Z') + 50 && rb < Date.parse('2026-12-21T08:00:00Z') + 1050);

  // State left from yesterday: finished 3/3 with chips and a cached payload.
  s.state.dailySet = { date: '2026-12-21', done: ['whitsunday-islands-azure', 'a-b-or-c', 'daily-poll'], finished: true, current: { title: 'Daily poll' }, tries: { 'daily-poll': 3 }, startedAt: 123, giveUpAt: 999 };
  s.state.pending = { query: 'q' };
  s.state.failStreak = 4;
  s.state.autoCooldownUntil = t1 + 60000;
  s.setRsc({ at: t1, day: '2026-12-20', items: [{ isCompleted: true }, { isCompleted: true }, { isCompleted: true }] });
  s.setTried(t1);

  // 07:59:59 UTC: still the same Bing day, nothing changes.
  assert.equal(s.rolloverDailySet(Date.parse('2026-12-21T07:59:59Z')), false);
  assert.equal(s.state.dailySet.finished, true);
  assert.equal(s.state.dailySet.done.length, 3);

  // 08:00:00 UTC: the Bing day moved.
  assert.equal(s.rolloverDailySet(Date.parse('2026-12-21T08:00:00Z')), true);
  assert.equal(s.getSeen(), '2026-12-21');
  assert.equal(s.state.dailySet.finished, false);
  assert.deepEqual(s.state.dailySet.done, []);
  assert.equal(s.state.dailySet.current, null);
  assert.deepEqual(s.state.dailySet.tries, {});
  assert.equal(s.state.dailySet.startedAt, 0);
  assert.equal(s.state.dailySet.giveUpAt, 0);
  assert.equal(s.state.dailySet.date, '2026-12-21');
  assert.equal(s.state.pending, null);
  assert.equal(s.state.failStreak, 0);
  assert.equal(s.state.autoCooldownUntil, 0);
  assert.equal(s.getRsc(), null);
  assert.equal(s.getTried(), 0);
  assert.equal(s.stats.dailySetDone, 0);
  assert.equal(s.stats.dailySetMax, null);
  assert.equal(s.stats.dailySetLocal, false);
  assert.equal(s.stats.today, 0);
  assert.equal(s.calls.save, 1);
  assert.equal(s.calls.render, 1);
  assert.equal(s.calls.rsc, 1, 'RSC pass runs again on the dashboard');
  assert.ok(s.getRolloverAt() >= Date.parse('2026-12-22T08:00:00Z') + 50 && s.getRolloverAt() < Date.parse('2026-12-22T08:00:00Z') + 1050);

  // A second call the same day is a no-op.
  assert.equal(s.rolloverDailySet(Date.parse('2026-12-21T09:00:00Z')), false);
  assert.equal(s.calls.save, 1);
});

test('2.36.0: maybeDailyRollover checks the clock and fires at the scheduled boundary', () => {
  const s = rolloverScope();
  const t = Date.parse('2026-12-21T07:59:00Z');
  // First call records the day and schedules the boundary.
  assert.equal(s.maybeDailyRollover(t), false);
  assert.equal(s.getSeen(), '2026-12-20');
  s.state.dailySet = { date: '2026-12-21', done: ['a', 'b', 'c'], finished: true, current: null, tries: {}, startedAt: 1, giveUpAt: 0 };
  // Before the boundary: cheap, no work.
  assert.equal(s.maybeDailyRollover(t + 30000), false);
  assert.equal(s.state.dailySet.finished, true);
  // One millisecond before: still nothing.
  assert.equal(s.maybeDailyRollover(Date.parse('2026-12-21T08:00:00Z') - 1), false);
  assert.equal(s.state.dailySet.finished, true);
  // At the boundary: resets.
  assert.equal(s.maybeDailyRollover(Date.parse('2026-12-21T08:00:00Z') + 1100), true);
  assert.equal(s.state.dailySet.finished, false);
  assert.deepEqual(s.state.dailySet.done, []);
  assert.equal(s.calls.rsc, 1);
});

test('2.36.0: the flow is wired: tick hook, RSC day stamp, and version pins', () => {
  const tick = extractFn('tick');
  const hook = tick.indexOf('maybeDailyRollover(now)');
  const daily = tick.indexOf('tickDailySet(now)');
  assert.ok(hook > 0 && daily > 0 && hook < daily, 'rollover runs before the daily work');
  assert.match(source, /if \(rscDaily\.day && rscDaily\.day !== dailyDayKey\(t\)\) return null;/);
  assert.match(source, /rscDaily = \{ at: Date\.now\(\), day: dailyDayKey\(\), items: items \};/);
  assert.match(source, /window\.addEventListener\('focus'/);
  assert.match(source, /@version\s+2\.41\.0/);
  assert.match(source, /const VERSION = '2\.41\.0';/);
});
