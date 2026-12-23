'use strict';

// 2.42.0 checks (no browser, no network): audit fixes.
// 1) autoStartPlan never restarts a day that already finished;
// 2) update checksum is fail-closed (no checksum or mismatch never installs);
// 3) state.recovered counts successful watchdog retries;
// 4) toInt keeps decimals from turning into 15x;
// 5) catalogFromFlight ignores brackets inside JSON strings;
// 6) dead helpers are gone.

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

const TODAY = '2026-12-22';
const HASH = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);
const SUM = HASH + ' *rewards-automator.user.js\n';

test('2.42.0: autoStartPlan never restarts a day that already finished, even after the cooldown', () => {
  const make = (doneToday) => new Function('todayKey', 'dailyDayKey', 'dailyDoneToday',
    extractFn('autoStartPlan') + '\nreturn autoStartPlan;')(() => TODAY, () => TODAY, () => !!doneToday);
  const st = { autoDaily: true, autoPaused: false, workTab: false, running: false, paused: '', autoCooldownUntil: 0, goalSearchDay: '' };
  const live = { at: 1000, left: 5, desktopLeft: 5, mobileLeft: 0 };
  assert.deepEqual(make(false)(2000, 'rewards.bing.com', live, st), { searches: 5, desktop: 5, mobile: 0 });
  assert.equal(make(true)(2000, 'rewards.bing.com', live, st), null, 'finished day with no work left: no restart on stale counters');
  assert.equal(make(true)(9999999, 'rewards.bing.com', live, st), null, 'cooldown expiry does not bypass the daily gate');
  const goalLive = { at: 1000, left: 0, desktopLeft: 0, mobileLeft: 0, goalSearches: 15 };
  assert.equal(make(true)(2000, 'rewards.bing.com', goalLive, st), null, 'the goal-only push also waits for the next day');
  assert.deepEqual(make(false)(2000, 'rewards.bing.com', goalLive, st), { searches: 15, desktop: 15, mobile: 0, goal: true });
  // 2.50.0: a finished run with real work left (searches, Daily set, goals, claims) keeps auto going.
  const workLive = { at: 1000, left: 2, desktopLeft: 2, mobileLeft: 0, workLeft: true };
  assert.deepEqual(make(true)(2000, 'rewards.bing.com', workLive, st), { searches: 2, desktop: 2, mobile: 0 }, 'pending searches restart auto');
  const goalWork = { at: 1000, left: 0, desktopLeft: 0, mobileLeft: 0, goalSearches: 20, workLeft: true };
  assert.deepEqual(make(true)(2000, 'rewards.bing.com', goalWork, st), { searches: 20, desktop: 20, mobile: 0, goal: true }, 'pending goal cards restart auto');
  const capped = Object.assign({}, st, { autoRuns: 6, autoRunsDay: TODAY });
  assert.equal(make(true)(2000, 'rewards.bing.com', workLive, capped), null, 'at most 6 auto starts a day');
  assert.match(source, /function finishRun\(\) \{[\s\S]*markDailyDone\(\);/);
  assert.match(source, /if \(dailyDoneToday\(\) && !\(live && live\.workLeft\)\) return null;/);
  assert.match(source, /if \(runs >= 6\) return null;/);
});

const SCRIPT = '// ==UserScript==\n// @name Rewards Automator\n// @version      9.9.9\n// ==/UserScript==\n';
const BUF = new Uint8Array(Buffer.from(SCRIPT, 'utf8'));
const bufOf = (version) => new Uint8Array(Buffer.from('// ==UserScript==\n// @version      ' + version + '\n// ==/UserScript==\n', 'utf8'));

const makeUpdate = (opts) => {
  const calls = { assign: [], open: [], text: [], buf: [] };
  const asset = 'https://example.test/release/rewards-automator.user.js';
  const updateState = {
    state: 'newer', latest: '9.9.9', url: 'https://example.test/release',
    asset: asset, sums: 'https://example.test/release/SHA256SUMS.txt', notes: '', via: 'api'
  };
  const deps = {
    updateState: updateState,
    updateShown: () => true,
    paintUpdate: () => {},
    fetchTextRetry: (url, tries, done) => {
      calls.text.push(url);
      const r = opts.text ? opts.text(url, calls.text.length) : null;
      if (r && r.ok) done(true, r.text); else done(false, '');
    },
    fetchBufferRetry: (url, tries, onProgress, done) => {
      calls.buf.push(url);
      const r = opts.buf ? opts.buf(url) : null;
      if (r && r.ok) { if (onProgress) onProgress(1, 2); done(true, r.buf, ''); }
      else done(false, null, (r && r.err) || 'network error');
    },
    sha256Hex: (buf, done) => done(opts.hash ? opts.hash(buf) : HASH),
    location: { assign: (u) => calls.assign.push(u) },
    window: { open: (u) => calls.open.push(u) }
  };
  const factory = new Function('deps', `
    let updateDownload = { state: 'idle', got: 0, total: 0, note: '' };
    const updateState = deps.updateState;
    const UPDATE_ASSET = 'https://example.test/default/rewards-automator.user.js';
    const UPDATE_SUMS = 'https://example.test/default/SHA256SUMS.txt';
    const UPDATE_RAW_BASE = 'https://raw.example.test/';
    const UPDATE_RAW = UPDATE_RAW_BASE + 'main/rewards-automator.user.js';
    const updateShown = deps.updateShown;
    const paintUpdate = deps.paintUpdate;
    const fetchTextRetry = deps.fetchTextRetry;
    const fetchBufferRetry = deps.fetchBufferRetry;
    const sha256Hex = deps.sha256Hex;
    const location = deps.location;
    const window = deps.window;
    ${extractFn('compareVersions')}
    ${extractFn('releaseUrl')}
    ${extractFn('rawTagUrl')}
    ${extractFn('versionInMeta')}
    ${extractFn('bufText')}
    ${extractFn('parseShaSums')}
    ${extractFn('startUpdateDownload')}
    return { start: startUpdateDownload, get: () => updateDownload };
  `);
  const api = factory(deps);
  api.start(opts.target);
  return { dl: api.get(), calls: calls, asset: asset };
};

test('2.42.0: update installs only when the SHA-256 matches the checksum file', () => {
  const ok = makeUpdate({
    text: () => ({ ok: true, text: SUM }),
    buf: () => ({ ok: true, buf: BUF })
  });
  assert.equal(ok.dl.state, 'ok');
  assert.match(ok.dl.note, /^sha256 aaaaaaaaaaaa/);
  assert.deepEqual(ok.calls.assign, [ok.asset]);
  assert.deepEqual(ok.calls.open, []);

  const bad = makeUpdate({
    text: () => ({ ok: true, text: SUM }),
    buf: () => ({ ok: true, buf: BUF }),
    hash: () => OTHER
  });
  assert.equal(bad.dl.state, 'error');
  assert.equal(bad.dl.note, 'checksum mismatch · download again');
  assert.deepEqual(bad.calls.assign, [], 'mismatch never navigates to the install page');
});

test('2.42.0: update fails closed when the checksum file or the local hash is unavailable', () => {
  const noSums = makeUpdate({
    text: () => ({ ok: false }),
    buf: () => ({ ok: true, buf: BUF })
  });
  assert.equal(noSums.dl.state, 'error');
  assert.equal(noSums.dl.note, 'checksum unavailable · retry');
  assert.deepEqual(noSums.calls.buf, [], 'no checksum: the asset is not even downloaded');
  assert.deepEqual(noSums.calls.assign, []);

  const noHash = makeUpdate({
    text: () => ({ ok: true, text: SUM }),
    buf: () => ({ ok: true, buf: BUF }),
    hash: () => ''
  });
  assert.equal(noHash.dl.state, 'error');
  assert.equal(noHash.dl.note, 'checksum unavailable · retry');
  assert.deepEqual(noHash.calls.assign, []);
});

test('2.42.0: raw fallback is verified against the tag SHA256SUMS.txt and installs the exact verified tag URL', () => {
  const rawBase = 'https://raw.example.test/v9.9.9/rewards-automator.user.js';
  const isRaw = (url) => url.indexOf(rawBase) >= 0;
  const ok = makeUpdate({
    text: (url) => (url.indexOf('raw.example.test') >= 0 ? { ok: true, text: SUM } : { ok: false }),
    buf: (url) => (isRaw(url) ? { ok: true, buf: BUF } : { ok: false, err: 'HTTP 404' })
  });
  assert.equal(ok.dl.state, 'ok');
  assert.equal(ok.calls.assign.length, 1);
  assert.ok(ok.calls.assign[0].startsWith(rawBase + '?t='), 'installs the tag-pinned URL, not mutable main');
  assert.equal(ok.calls.assign[0], ok.calls.buf[ok.calls.buf.length - 1], 'the install URL is the exact URL that was fetched');
  assert.ok(ok.calls.text.some((u) => u.indexOf('https://raw.example.test/v9.9.9/SHA256SUMS.txt?t=') === 0), 'checksum comes from the same tag');

  const noRawSums = makeUpdate({
    text: (url, n) => (n === 1 ? { ok: true, text: SUM } : { ok: false }),
    buf: (url) => (isRaw(url) ? { ok: true, buf: BUF } : { ok: false, err: 'HTTP 404' })
  });
  assert.equal(noRawSums.dl.state, 'error');
  assert.equal(noRawSums.dl.note, 'checksum unavailable · retry');
  assert.deepEqual(noRawSums.calls.assign, [], 'raw fallback without its checksum never installs');

  const rawMismatch = makeUpdate({
    text: (url) => (url.indexOf('raw.example.test') >= 0 ? { ok: true, text: OTHER + ' *rewards-automator.user.js\n' } : { ok: true, text: SUM }),
    buf: (url) => (isRaw(url) ? { ok: true, buf: BUF } : { ok: false, err: 'HTTP 404' })
  });
  assert.equal(rawMismatch.dl.state, 'error');
  assert.equal(rawMismatch.dl.note, 'checksum mismatch · download again');
  assert.deepEqual(rawMismatch.calls.assign, []);
});

test('2.42.0: daily completion marker follows the Bing day, not the local date', () => {
  let day = '2026-12-21';
  const store = {};
  const fns = new Function('GM_getValue', 'GM_setValue', 'DAILY_DONE_KEY', 'dailyDayKey', 'todayKey',
    extractFn('markDailyDone') + '\n' + extractFn('dailyDoneToday') + '\nreturn { markDailyDone, dailyDoneToday };')(
    (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, 'ra_done_v1', () => day, () => '2026-12-22');
  fns.markDailyDone();
  assert.equal(store.ra_done_v1, '2026-12-21', 'stored with the Bing-day key');
  assert.equal(fns.dailyDoneToday(), true);
  day = '2026-12-22';
  assert.equal(fns.dailyDoneToday(), false, 'Bing-day rollover clears the gate even when the local date is unchanged');
  assert.match(source, /GM_setValue\(DAILY_DONE_KEY, dailyDayKey\(\)\)/);
  assert.match(source, /GM_getValue\(DAILY_DONE_KEY, ''\) \|\| ''\) === dailyDayKey\(\)/);
});

test('2.42.0: a watchdog retry that credits increments state.recovered and resets failStreak', () => {
  const st = { progress: { desktop: 0, mobile: 0 }, pending: { query: 'x' }, pendingSince: 5, failStreak: 2, recovered: 0, nextAt: 0, running: false };
  const credit = new Function('state', 'phaseTotal', 'planAfterCredit', 'save', 'render', 'simulateActivity',
    extractFn('creditPending') + '\nreturn creditPending;')(st, () => 5, () => {}, () => {}, () => {}, () => {});
  credit({ phase: 'desktop', credited: false }, 'results');
  assert.equal(st.progress.desktop, 1);
  assert.equal(st.recovered, 1, 'one successful retry counted');
  assert.equal(st.failStreak, 0, 'the consecutive-failure streak resets after a credit');
  assert.equal(st.pending, null);
  credit({ phase: 'desktop', credited: false }, 'results');
  assert.equal(st.recovered, 1, 'a normal credit is not a retry');
  st.failStreak = 1;
  st.recovered = undefined;
  credit({ phase: 'desktop', credited: false }, 'results');
  assert.equal(st.recovered, 1, 'missing counter starts at zero');
  assert.match(source, /state\.failStreak = 0;\s*state\.recovered = 0;\s*state\.nextAt = Date\.now\(\) \+ 600;/);
});

test('2.42.0: toInt keeps decimals from becoming 15x and still reads locale thousands', () => {
  const toInt = new Function(extractFn('toInt') + '\nreturn toInt;')();
  assert.equal(toInt('1.5'), 1);
  assert.equal(toInt('1.50'), 1);
  assert.equal(toInt('1,5'), 1);
  assert.equal(toInt('-3.7'), -3);
  assert.equal(toInt('1,234'), 1234);
  assert.equal(toInt('1.234'), 1234);
  assert.equal(toInt('1.234.567'), 1234567);
  assert.equal(toInt('1,234,567'), 1234567);
  assert.equal(toInt('1,234.56'), 1234);
  assert.equal(toInt('1.234,56'), 1234);
  assert.equal(toInt('9,346'), 9346);
  assert.equal(toInt('abc'), null);
  assert.equal(toInt(null), null);
  assert.equal(toInt(''), null);
});

test('2.42.0: catalogFromFlight handles ] and escaped quotes inside JSON strings', () => {
  const flightHtml = (chunks) => chunks.map((c) => '<script>self.__next_f.push([1,' + JSON.stringify(c) + '])</script>').join('');
  const fn = new Function(extractFn('flightText') + '\n' + extractFn('catalogItemsFrom') + '\n' + extractFn('catalogFromFlight')
    + '\nreturn catalogFromFlight;')();
  const html = flightHtml([
    '{"catalog":{"catalogItems":[{"offerId":"bracket","title":"$5 [gift] card","price":6500},{"offerId":"quote","title":"Xbox \\"Ultimate\\" [3 months]","price":12000},{"offerId":"off","title":"Off","price":100,"disabled":true}]}}'
  ]);
  const items = fn(html);
  assert.equal(items.length, 2);
  assert.equal(items[0].id, 'bracket');
  assert.equal(items[0].title, '$5 [gift] card');
  assert.equal(items[1].id, 'quote');
  assert.equal(items[1].title, 'Xbox "Ultimate" [3 months]');
  assert.deepEqual(fn(''), []);
});

test('2.42.0: dead helpers and unused locals are gone', () => {
  assert.doesNotMatch(source, /function sync\(\)/);
  assert.doesNotMatch(source, /function fetchSuggestions\(/);
  assert.doesNotMatch(source, /function pickQuery\(/);
  assert.doesNotMatch(source, /const wanted = true;/);
  assert.match(source, /function pickQueryNow\(\)/);
});
