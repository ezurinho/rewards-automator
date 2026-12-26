'use strict';

// 3.0.3 checks (no browser, no network):
// 1) actLabel gives the plain words for a task count;
// 2) weekReport adds up the last 7 days: points of the week, tasks done and
//    time saved;
// 3) noteWeekDay / readWeekLog / writeWeekLog store today's report and keep
//    the last 14 days;
// 4) paintWeekCard fills the weekly report card and hides it when there is
//    nothing to show;
// 5) the wiring, the styles, the research doc and the version pins.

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

const SAVED_SEC_SRC = source.match(/const SAVED_SEC = \{[^}]*\};/)[0];
const FMT = 'const fmtPts = (n) => (n == null || !Number.isFinite(Number(n)) ? "—" : String(Math.round(Number(n))).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","));';
const DAY_EARNED = 'const dayEarned = (history, key) => { const h = history || {}; const row = h[key] || {}; return Number(row.today) > 0 ? Number(row.today) : 0; };';

test('3.0.3: actLabel gives the plain words for a task count', () => {
  const fns = new Function(extractFn('actLabel') + '\nreturn { actLabel: actLabel };')();
  assert.equal(fns.actLabel('searches', 1), '1 search');
  assert.equal(fns.actLabel('searches', 40), '40 searches');
  assert.equal(fns.actLabel('dailySet', 1), '1 daily set card');
  assert.equal(fns.actLabel('dailySet', 3), '3 daily set cards');
  assert.equal(fns.actLabel('explore', 1), '1 explore card');
  assert.equal(fns.actLabel('explore', 4), '4 explore cards');
  assert.equal(fns.actLabel('keep', 2), '2 keep earning cards');
  assert.equal(fns.actLabel('bonus', 1), '1 more activity');
  assert.equal(fns.actLabel('bonus', 2), '2 more activities');
  assert.equal(fns.actLabel('punch', 1), '1 punch card');
  assert.equal(fns.actLabel('claim', 1), 'claim');
  assert.equal(fns.actLabel('claim', 2), '2 claims');
  assert.equal(fns.actLabel('read', 1), 'read to earn');
  assert.equal(fns.actLabel('read', 3), '3 read to earn');
  assert.equal(fns.actLabel('app', 1), 'app check-in');
  assert.equal(fns.actLabel('app', 2), '2 app check-ins');
  assert.equal(fns.actLabel('appBonus', 1), 'app bonus');
  assert.equal(fns.actLabel('discovery', 1), 'discovery');
  assert.equal(fns.actLabel('protection', 1), 'streak protection on');
  assert.equal(fns.actLabel('other', 1), 'other task');
  assert.equal(fns.actLabel('other', 2), '2 other tasks');
  assert.equal(fns.actLabel('nope', 1), 'other task', 'unknown kind: other task');
  assert.equal(fns.actLabel(null, 0), '0 other tasks');
});

test('3.0.3: weekReport adds up the last 7 days', () => {
  const code = [
    FMT,
    DAY_EARNED,
    extractFn('weekPts'),
    extractFn('actLabel'),
    extractFn('savedTimeText'),
    extractFn('weekReport'),
    'return { weekReport: weekReport };'
  ].join('\n');
  const fns = new Function(code)();
  const empty = fns.weekReport(null, null, '2026-12-24', null);
  assert.equal(empty.ready, false, 'nothing: not ready');
  assert.deepEqual(empty.items, []);
  assert.equal(empty.actions, 0);
  assert.equal(empty.pts, null);
  assert.equal(empty.savedText, '');
  assert.equal(empty.days, 0);
  assert.equal(empty.dateLabel, 'Dec 18 – Dec 24');
  assert.equal(empty.text, '');
  const wk = { days: {
    '2026-12-17': { actions: 99, savedSec: 999, items: [{ key: 'searches', count: 99, pts: 999 }] },
    '2026-12-22': { actions: 10, savedSec: 300, items: [{ key: 'searches', count: 10, pts: 50 }] },
    '2026-12-23': { actions: 5, savedSec: 150, items: [{ key: 'dailySet', count: 3, pts: 30 }, { key: 'searches', count: 2, pts: 10 }] },
    '2026-12-24': { actions: 1, savedSec: 20, items: [{ key: 'searches', count: 1, pts: 5 }] }
  } };
  const todayRep = { ready: true, actions: 4, savedSec: 120, items: [{ key: 'explore', count: 4, pts: 40 }] };
  const history = { '2026-12-20': { today: 100 }, '2026-12-24': { today: 200 }, '2026-12-10': { today: 999 } };
  const r = fns.weekReport(wk, history, '2026-12-24', todayRep);
  assert.equal(r.ready, true);
  assert.equal(r.actions, 19, '10 + 5 + 4: the day outside the window is ignored and today uses the live report');
  assert.equal(r.savedSec, 570);
  assert.equal(r.savedText, '~10 min');
  assert.equal(r.pts, 300, '100 + 200: the points of the week from the history');
  assert.equal(r.days, 3, 'three days with tasks');
  assert.equal(r.dateLabel, 'Dec 18 – Dec 24');
  assert.deepEqual(r.items.map((it) => it.text), ['12 searches', '4 explore cards', '3 daily set cards'], 'biggest count first');
  assert.deepEqual(r.items.map((it) => it.count), [12, 4, 3]);
  assert.deepEqual(r.items.map((it) => it.pts), [60, 40, 30]);
  assert.deepEqual(r.items.map((it) => it.ptsText), ['+60 pts', '+40 pts', '+30 pts']);
  assert.equal(r.text, '19 tasks done · +300 pts this week · ~10 min saved');
  const stored = fns.weekReport(wk, history, '2026-12-24', null);
  assert.equal(stored.actions, 16, 'no live report: the stored day is used');
  assert.equal(stored.savedSec, 470);
  assert.equal(stored.savedText, '~8 min');
  assert.equal(stored.pts, 300);
  assert.equal(stored.days, 3);
  assert.deepEqual(stored.items.map((it) => it.text), ['13 searches', '3 daily set cards']);
  assert.deepEqual(stored.items.map((it) => it.pts), [65, 30]);
  const noHist = fns.weekReport({ days: { '2026-12-24': { actions: 2, savedSec: 40, items: [{ key: 'claim', count: 1, pts: 5 }] } } }, null, '2026-12-24', null);
  assert.equal(noHist.pts, null, 'no history: no points');
  assert.equal(noHist.ready, true);
  assert.equal(noHist.text, '2 tasks done · ~40s saved');
  const histOnly = fns.weekReport({ days: {} }, { '2026-12-24': { today: 88 } }, '2026-12-24', null);
  assert.equal(histOnly.ready, true);
  assert.equal(histOnly.pts, 88);
  assert.equal(histOnly.actions, 0);
  assert.equal(histOnly.savedText, '');
  assert.equal(histOnly.text, '+88 pts this week');
  assert.deepEqual(histOnly.items, []);
  const one = fns.weekReport({ days: { '2026-12-24': { actions: 1, savedSec: 20, items: [{ key: 'searches', count: 1, pts: 5 }] } } }, null, '2026-12-24', null);
  assert.equal(one.text, '1 task done · ~20s saved');
  assert.deepEqual(one.items.map((it) => it.text), ['1 search']);
  const bad = fns.weekReport(null, null, 'bad-date', null);
  assert.equal(bad.ready, false, 'bad date: not ready');
  assert.equal(bad.dateLabel, '');
});

test('3.0.3: noteWeekDay stores today and writeWeekLog keeps the last 366 days', () => {
  const code = [
    'const WEEK_KEY = "ra_week_v1";',
    'const store = deps.store;',
    'const readJsonKey = (k, d) => (k in store ? store[k] : d);',
    'const writeJsonKey = (k, v) => { store[k] = v; deps.writes.push(JSON.parse(JSON.stringify(v))); };',
    'const todayKey = () => "2026-12-24";',
    extractFn('readWeekLog'),
    extractFn('writeWeekLog'),
    extractFn('noteWeekDay'),
    'return { readWeekLog: readWeekLog, writeWeekLog: writeWeekLog, noteWeekDay: noteWeekDay };'
  ].join('\n');
  const deps = { store: {}, writes: [] };
  const fns = new Function('deps', code)(deps);
  assert.deepEqual(fns.readWeekLog(), { days: {} }, 'empty store: no days');
  const rep = { ready: true, actions: 5, savedSec: 100, items: [{ key: 'searches', count: 5, pts: null, text: '5 searches' }] };
  fns.noteWeekDay(rep, '2026-12-24');
  assert.equal(deps.writes.length, 1, 'the day is stored once');
  assert.deepEqual(deps.store.ra_week_v1.days['2026-12-24'], { actions: 5, savedSec: 100, items: [{ key: 'searches', count: 5, pts: null }] });
  fns.noteWeekDay(rep, '2026-12-24');
  assert.equal(deps.writes.length, 1, 'the same report does not write again');
  fns.noteWeekDay({ ready: true, actions: 6, savedSec: 120, items: [{ key: 'searches', count: 6, pts: 30 }] }, '2026-12-24');
  assert.equal(deps.writes.length, 2, 'a changed report writes again');
  assert.equal(deps.store.ra_week_v1.days['2026-12-24'].actions, 6);
  fns.noteWeekDay(null, '2026-12-24');
  fns.noteWeekDay({ ready: false, actions: 0, savedSec: 0, items: [] }, '2026-12-24');
  assert.equal(deps.writes.length, 2, 'a report that is not ready is not stored');
  deps.store.ra_week_v1 = { days: {
    '2025-12-01': { actions: 9, savedSec: 10, items: [] },
    '2026-12-10': { actions: 1, savedSec: 20, items: [] },
    '2026-12-11': { actions: 2, savedSec: 40, items: [] },
    '2026-12-24': { actions: 3, savedSec: 60, items: [] },
    '2026-12-25': { actions: 4, savedSec: 80, items: [] }
  } };
  const pruned = fns.writeWeekLog(deps.store.ra_week_v1, '2026-12-24');
  assert.deepEqual(Object.keys(pruned.days).sort(), ['2026-12-10', '2026-12-11', '2026-12-24'], 'days older than 366 days and future days are dropped');
  deps.store.ra_week_v1 = 'oops';
  assert.deepEqual(fns.readWeekLog(), { days: {} }, 'bad data: no days');
  deps.store.ra_week_v1 = { days: 'x' };
  assert.deepEqual(fns.readWeekLog(), { days: {} }, 'bad days: no days');
});

test('3.0.3: paintWeekCard fills the weekly report card', () => {
  const mk = (tag) => ({ tag: tag, hidden: false, textContent: '', title: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } });
  const refs = { weekCard: mk('section'), wrPtsStat: mk('div'), wrPts: mk('b'), wrDoneStat: mk('div'), wrDone: mk('b'), wrSavedStat: mk('div'), wrSaved: mk('b') };
  refs.weekCard.hidden = true;
  refs.wrPtsStat.hidden = true;
  const code = [
    'const refs = deps.refs;',
    'let stats = deps.stats;',
    'const readJsonKey = (k, d) => (k in deps.store ? deps.store[k] : d);',
    'const writeJsonKey = (k, v) => { deps.store[k] = v; };',
    'const WEEK_KEY = "ra_week_v1";',
    'const todayKey = () => "2026-12-24";',
    'const readActLog = () => deps.log;',
    'const readRuns = () => deps.runs;',
    'const readClaims = () => deps.claims;',
    'const readPtsHistory = () => deps.history;',
    FMT,
    DAY_EARNED,
    extractFn('weekPts'),
    extractFn('planByPoints'),
    SAVED_SEC_SRC,
    extractFn('actKind'),
    extractFn('actLabel'),
    extractFn('savedTimeText'),
    extractFn('dayReport'),
    extractFn('readWeekLog'),
    extractFn('writeWeekLog'),
    extractFn('noteWeekDay'),
    extractFn('weekReport'),
    extractFn('paintWeekCard'),
    'return { paintWeekCard: paintWeekCard, setStats: (s) => { stats = s; } };'
  ].join('\n');
  const deps = {
    refs: refs,
    stats: { today: 310, dailySetDone: 3 },
    store: {},
    log: { day: '2026-12-24', items: [{ at: 1, text: 'Searches: 40 searches', pts: 200 }, { at: 2, text: 'Claim', pts: 5 }] },
    runs: {},
    claims: [],
    history: { '2026-12-23': { today: 100 }, '2026-12-24': { today: 310 } }
  };
  const fns = new Function('deps', code)(deps);
  fns.paintWeekCard();
  assert.equal(refs.weekCard.hidden, false, 'the weekly card shows');
  assert.equal(refs.wrPtsStat.hidden, false, 'the points box shows');
  assert.equal(refs.wrPts.textContent, '+410 pts', 'the points of the week');
  assert.equal(refs.wrDoneStat.hidden, false);
  assert.equal(refs.wrDone.textContent, '44', 'the tasks done this week');
  assert.equal(refs.wrSavedStat.hidden, false);
  assert.equal(refs.wrSaved.textContent, '~16 min', 'the time saved this week');
  assert.equal(refs.weekCard.title, '44 tasks done · +410 pts this week · ~16 min saved · Dec 18 – Dec 24');
  assert.deepEqual(deps.store.ra_week_v1.days['2026-12-24'].actions, 44, 'today is stored for the week');
  fns.setStats({ signedIn: false, today: 100 });
  fns.paintWeekCard();
  assert.equal(refs.weekCard.hidden, true, 'signed out: the weekly card hides');
  deps.log = { day: '2026-12-24', items: [] };
  deps.runs = {};
  deps.claims = [];
  deps.history = {};
  deps.store = {};
  fns.setStats({ today: 0, dailySetDone: 0 });
  fns.paintWeekCard();
  assert.equal(refs.weekCard.hidden, true, 'nothing done and no points: the weekly card hides');
  deps.history = { '2026-12-24': { today: 88 } };
  fns.paintWeekCard();
  assert.equal(refs.weekCard.hidden, false, 'points only: the card shows');
  assert.equal(refs.wrPts.textContent, '+88 pts');
  assert.equal(refs.wrDoneStat.hidden, true, 'no tasks: the tasks box hides');
  assert.equal(refs.wrSavedStat.hidden, true, 'no tasks: the time saved box hides');
  assert.equal(refs.weekCard.title, '+88 pts this week · Dec 18 – Dec 24');
  deps.store = { ra_week_v1: { days: { '2026-12-22': { actions: 10, savedSec: 300, items: [{ key: 'searches', count: 10, pts: 50 }] } } } };
  deps.history = { '2026-12-22': { today: 50 }, '2026-12-24': { today: 40 } };
  fns.paintWeekCard();
  assert.equal(refs.wrPts.textContent, '+90 pts', 'the stored day adds its points');
  assert.equal(refs.wrDone.textContent, '10', 'the stored day adds its tasks');
  assert.equal(refs.wrSaved.textContent, '~5 min', 'the stored day adds its time saved');
  assert.equal(refs.weekCard.title, '10 tasks done · +90 pts this week · ~5 min saved · Dec 18 – Dec 24');
});

test('3.0.3: the weekly report card is wired', () => {
  assert.match(source, /function actLabel\(key, n\) \{/);
  assert.match(source, /function readWeekLog\(\) \{/);
  assert.match(source, /function writeWeekLog\(wk, today\) \{/);
  assert.match(source, /function noteWeekDay\(rep, today\) \{/);
  assert.match(source, /function weekReport\(wk, history, today, todayRep\) \{/);
  assert.match(source, /function paintWeekCard\(\) \{/);
  assert.match(source, /const WEEK_KEY = 'ra_week_v1';/);
  assert.match(source, /text: actLabel\(key, g\.count\)/);
  assert.match(source, /const weekCard = el\('section', \{ class: 'reportcard weekcard', hidden: true, 'aria-label': 'Weekly report' \},/);
  assert.match(source, /el\('div', \{ class: 'rc-stats' \}, wrPtsStat, wrDoneStat, wrSavedStat\)\);/);
  assert.match(source, /el\('span', \{ class: 'rc-label', text: 'this week' \}\)/);
  assert.match(source, /card\.insertBefore\(weekCard, todayBox\);/);
  assert.match(source, /refs\.weekCard = weekCard;\n        refs\.wrPtsStat = wrPtsStat;\n        refs\.wrPts = wrPts;\n        refs\.wrDoneStat = wrDoneStat;\n        refs\.wrDone = wrDone;\n        refs\.wrSavedStat = wrSavedStat;\n        refs\.wrSaved = wrSaved;/);
  assert.match(source, /paintWeekCard\(\);\n        paintLive\(\);\n        paintReportCard\(\);\n    \}/);
  assert.match(source, /if \(rep && rep\.ready\) noteWeekDay\(rep, today\);/);
  assert.match(source, /const wk = signedOut \? null : weekReport\(readWeekLog\(\), readPtsHistory\(\), today, rep\);/);
  assert.match(source, /refs\.wrPts\.textContent = '\+' \+ fmtPts\(wk\.pts\) \+ ' pts';/);
  assert.match(source, /refs\.wrDoneStat\.hidden = wk\.actions <= 0;/);
  assert.match(source, /refs\.wrSavedStat\.hidden = wk\.actions <= 0;/);
  assert.match(source, /refs\.weekCard\.title = wk\.text \? wk\.text \+ \(wk\.dateLabel \? ' · ' \+ wk\.dateLabel : ''\) : '';/);
});

test('3.0.3: the weekly report card has its styles', () => {
  assert.match(source, /'\.weekcard\{margin:6px 14px 0;padding:8px 12px;border-color:color-mix\(in srgb,var\(--brass\) 26%,var\(--line\)\);background:linear-gradient\(155deg,color-mix\(in srgb,var\(--brass\) 8%,var\(--panel2\)\) 0%,color-mix\(in srgb,var\(--panel2\) 55%,transparent\) 60%\)\}'/);
  assert.match(source, /'\.weekcard \.rc-stat\{padding:4px 8px\}'/);
  assert.match(source, /'\.weekcard \.rc-val\{font-size:13px\}'/);
  assert.match(source, /'\.weekcard \.rc-label\{font-size:9px\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.hero\{padding:6px\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.cta\{margin-top:4px;padding:7px 14px\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.status\{margin-top:3px;padding:4px 11px 4px 29px\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.simplestat,\.card\[data-ui="simple"\] \.leftstat\{margin-top:4px\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.valueline\{margin-top:4px\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.lastact\{margin-top:3px\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.goal\{margin-top:2px\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.todayplan\{margin-top:6px\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.foot\{margin-top:2px;padding-top:2px\}'/);
});

test('3.0.3: the research doc covers the weekly report card', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-2.99.0.md'), 'utf8');
  for (const word of ['weekly report card', 'points of the week', 'tasks done', 'time saved', 'ra_week_v1', 'weekReport', 'Simple', '2.99.0']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('3.0.3: version pins', () => {
  assert.match(source, /@version\s+3\.10\.0/);
  assert.match(source, /const VERSION = '3\.10\.0';/);
});
