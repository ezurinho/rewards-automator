'use strict';

// 2.38.0 checks (no browser, no network): after the Bing day moves, the
// dashboard tab keeps yesterday's cards mounted and the server (or a cached
// copy) can still answer with yesterday's offers. Crediting or marking that
// payload put yesterday's 3/3 on the new day. This version remembers the
// offerIds of the last payload, refuses a payload made only of those offers
// after a rollover, and reloads the dashboard tab once per Bing day so the
// new cards mount.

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

// Enough of the module scope to exercise the rollover guard with a fake
// dashboard page, a fake fetch and an in-memory GM store.
const guardScope = () => {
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
    'var state = { dailySet: null, pending: null, failStreak: 0, autoCooldownUntil: 0 };',
    'var stats = { dailySetDone: 0, dailySetMax: 3, dailySetLocal: true, today: 45 };',
    'var calls = { save: 0, render: 0, rsc: 0 };',
    'var gmStore = {};',
    'var GM_getValue = function (k, d) { return Object.prototype.hasOwnProperty.call(gmStore, k) ? gmStore[k] : d; };',
    'var GM_setValue = function (k, v) { gmStore[k] = String(v); };',
    'var PAGE_HTML = "";',
    'var reloads = 0;',
    'var sess = {};',
    'var fakeWin = { document: {}, location: { origin: "https://rewards.bing.com", reload: function () { reloads += 1; } }, sessionStorage: { getItem: function (k) { return Object.prototype.hasOwnProperty.call(sess, k) ? sess[k] : null; }, setItem: function (k, v) { sess[k] = String(v); } }, fetch: async function () { return { ok: true, text: async function () { return PAGE_HTML; } }; } };',
    'var window = fakeWin;',
    'var todayKey = function () { return "2026-12-21"; };',
    'var save = function () { calls.save += 1; };',
    'var render = function () { calls.render += 1; };',
    'var log = function () {};',
    'var onDashboardPage = function () { return true; };',
    'var reportActionFromChunks = function () { return ""; };',
    'var discoverReportAction = async function () { return ""; };',
    'var reportDailyCardAction = async function () { return false; };',
    'var rscCardIds = function (items) { return items.map(function (it) { return String(it.offerId).replace(/^Gamification_DailySet_/, ""); }); };',
    'var dailySetCollect = function () { return []; };',
    'var dailySetSlug = function (s) { return String(s || ""); };',
    'var maybeCompleteDailySetRsc = function () { calls.rsc += 1; };',
    extractFn('dailyDayKey'),
    extractFn('readOfferIds'),
    extractFn('syncStaleOffers'),
    extractFn('rscPayloadStale'),
    extractFn('rememberOfferIds'),
    extractFn('rolloverReload'),
    extractFn('parseDailySetRsc'),
    extractFn('fetchDailySetRsc'),
    'return { dailyDayKey, readOfferIds, syncStaleOffers, rscPayloadStale, rememberOfferIds, rolloverReload, fetchDailySetRsc, state, stats, calls, fakeWin, gmStore, sess, getReloads: function () { return reloads; }, setPage: function (h) { PAGE_HTML = h; }, getRsc: function () { return rscDaily; }, getStale: function () { return staleOfferIds; }, getStaleDay: function () { return staleOfferDay; } };'
  ].join('\n');
  return new Function(code)();
};

const offers = (ids) => ids.map((id) => ({ offerId: 'Gamification_DailySet_' + id }));
const rscHtml = (ids, done) => ids.map((id, i) => `{\\"offerId\\":\\"Gamification_DailySet_${id}\\",\\"hash\\":\\"${String(i + 1).repeat(32)}\\",\\"isCompleted\\":${done ? 'true' : 'false'}}`).join(',');

test('2.38.0: a payload made only of yesterday offers is stale after the rollover, a new day payload is not', () => {
  const s = guardScope();
  const yday = ['Child1', 'Child2', 'Child3'];
  const today = ['Child1', 'Child5', 'Child6'];
  const now = Date.parse('2026-12-21T08:00:05Z');
  s.rememberOfferIds(offers(yday), Date.parse('2026-12-21T07:00:00Z'));
  // Nothing is stale while the stored set belongs to the current Bing day.
  assert.equal(s.rscPayloadStale(offers(yday), now), false);
  // A fresh page after the day moved seeds the stale list from the stored older day.
  s.gmStore['ra_offerIds_v1'] = JSON.stringify({ day: '2026-12-20', ids: offers(yday).map((it) => it.offerId) });
  assert.equal(s.syncStaleOffers(now), true);
  assert.equal(s.getStaleDay(), s.dailyDayKey(now));
  assert.equal(s.rscPayloadStale(offers(yday), now), true, 'yesterday offers are stale');
  assert.equal(s.rscPayloadStale(offers(today), now), false, 'one new offer makes it the new day');
  // A payload with a missing offerId is never treated as stale.
  assert.equal(s.rscPayloadStale([{ offerId: '' }, { offerId: 'Gamification_DailySet_Child2' }], now), false);
  // Accepting a new payload clears the stale list and stores the new ids.
  s.rememberOfferIds(offers(today), now);
  assert.deepEqual(s.getStale(), []);
  assert.equal(JSON.parse(s.gmStore['ra_offerIds_v1']).day, s.dailyDayKey(now));
  assert.equal(JSON.parse(s.gmStore['ra_offerIds_v1']).ids[1], 'Gamification_DailySet_Child5');
  // The next day the stored set is stale again.
  assert.equal(s.syncStaleOffers(Date.parse('2026-12-22T08:00:05Z')), true);
});

test('2.38.0: fetchDailySetRsc refuses yesterday payload after the rollover and accepts the new one', async () => {
  const s = guardScope();
  const yday = ['Child1', 'Child2', 'Child3'];
  const today = ['Child4', 'Child5', 'Child6'];
  s.setPage(rscHtml(yday, true));
  const before = await s.fetchDailySetRsc(s.fakeWin);
  assert.equal(before.length, 3, 'first look accepts the payload');
  assert.equal(s.getRsc().day, s.dailyDayKey());
  assert.equal(JSON.parse(s.gmStore['ra_offerIds_v1']).ids.length, 3);

  // The Bing day moved: yesterday's offers are now the stale set.
  s.gmStore['ra_offerIds_v1'] = JSON.stringify({ day: '2026-12-20', ids: offers(yday).map((it) => it.offerId) });
  assert.equal(s.syncStaleOffers(), true);
  // The page (and the edge) still answers with yesterday's payload.
  s.setPage(rscHtml(yday, true));
  const beforeAt = s.getRsc().at;
  const stale = await s.fetchDailySetRsc(s.fakeWin);
  assert.equal(stale, null, 'yesterday payload is refused');
  assert.equal(s.getRsc().at, beforeAt, 'the refused payload does not replace the cache');
  // The new day's payload passes and is remembered.
  s.setPage(rscHtml(today, false));
  const fresh = await s.fetchDailySetRsc(s.fakeWin);
  assert.equal(fresh.length, 3);
  assert.equal(fresh.every((it) => it.isCompleted === false), true);
  assert.equal(JSON.parse(s.gmStore['ra_offerIds_v1']).ids[0], 'Gamification_DailySet_Child4');
  assert.deepEqual(s.getStale(), []);
});

test('2.38.0: rolloverReload reloads the dashboard once per Bing day', () => {
  const s = guardScope();
  const t1 = Date.parse('2026-12-21T08:00:00Z');
  assert.equal(s.rolloverReload(s.fakeWin, t1), true, 'first reload of the new Bing day');
  assert.equal(s.getReloads(), 1);
  assert.equal(s.rolloverReload(s.fakeWin, t1 + 60000), false, 'no second reload the same Bing day');
  assert.equal(s.getReloads(), 1);
  assert.equal(s.gmStore['ra_rollover_reload_v1'], '2026-12-21');
  assert.equal(s.rolloverReload(s.fakeWin, Date.parse('2026-12-22T08:00:00Z')), true, 'next Bing day reloads again');
  assert.equal(s.getReloads(), 2);
  // A page that is not the dashboard is never reloaded.
  const other = { document: {}, location: { reload: function () { throw new Error('must not reload'); } } };
  assert.equal(s.rolloverReload(other, t1), false);
});

test('2.38.0: rollover keeps yesterday offers, the RSC pass refuses them, and the reload runs once; version pins', () => {
  assert.match(source, /const prevOffers = readOfferIds\(\);\n        staleOfferIds = \(prevOffers && prevOffers\.day !== day\) \? prevOffers\.ids\.map\(String\) : \[\];/);
  assert.match(source, /if \(rscPayloadStale\(items\)\) return null;\n        rememberOfferIds\(items\);/);
  assert.match(source, /reloaded = rolloverReload\(window, t\);/);
  assert.match(source, /try \{ syncStaleOffers\(\); \} catch \(e\)/);
  assert.match(source, /@version\s+2\.40\.0/);
  assert.match(source, /const VERSION = '2\.40\.0';/);
});
