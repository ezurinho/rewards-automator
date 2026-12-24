'use strict';

// 2.99.0 checks (no browser, no network):
// 1) actKind maps every action line of the today log to its task;
// 2) savedTimeText reads the time saved in seconds, minutes and hours;
// 3) dayReport builds the report card of the day: what was done today, the
//    points earned and the time saved, from the log, the run, the live
//    numbers and today's claims;
// 4) paintReportCard fills the Simple report card and hides it when signed
//    out or when nothing was done yet;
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

const makeDoc = () => ({
  createElement: (tag) => {
    const node = {
      tag: tag, className: '', attrs: {}, children: [], hidden: false, title: '', handlers: {}, _text: '',
      setAttribute(k, v) { this.attrs[k] = v; },
      appendChild(c) { this.children.push(c); return c; },
      addEventListener(ev, fn) { this.handlers[ev] = fn; }
    };
    Object.defineProperty(node, 'textContent', {
      get() { return this._text; },
      set(v) { this._text = v; if (v === '') this.children = []; }
    });
    return node;
  },
  createTextNode: (t) => ({ text: t })
});

const FMT = 'const fmtPts = (n) => (n == null || !Number.isFinite(Number(n)) ? "—" : String(Math.round(Number(n))).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","));';
const DAY_EARNED = 'const dayEarned = (history, key) => { const h = history || {}; const row = h[key] || {}; return Number(row.today) > 0 ? Number(row.today) : 0; };';

test('2.99.0: actKind maps every action line of the today log to its task', () => {
  const fns = new Function(extractFn('actKind') + '\nreturn { actKind: actKind };')();
  assert.equal(fns.actKind('Searches: 40 searches'), 'searches');
  assert.equal(fns.actKind('Searches: 1 search'), 'searches');
  assert.equal(fns.actKind('Daily set: Daily poll'), 'dailySet');
  assert.equal(fns.actKind('Daily set done: Daily poll'), 'dailySet');
  assert.equal(fns.actKind('Explore: Park with ease'), 'explore');
  assert.equal(fns.actKind('Keep earning: Quote of the day'), 'keep');
  assert.equal(fns.actKind('Keep earning done: Quote of the day'), 'keep');
  assert.equal(fns.actKind('More activity: Quote of the day'), 'bonus');
  assert.equal(fns.actKind('Punch card: Search on Bing'), 'punch');
  assert.equal(fns.actKind('Quest: December trends'), 'punch');
  assert.equal(fns.actKind('App quest: Daily check-in'), 'punch');
  assert.equal(fns.actKind('Claim'), 'claim');
  assert.equal(fns.actKind('Read to earn'), 'read');
  assert.equal(fns.actKind('App check-in'), 'app');
  assert.equal(fns.actKind('App bonus done: Trending on Bing'), 'appBonus');
  assert.equal(fns.actKind('Discovery'), 'discovery');
  assert.equal(fns.actKind('Streak protection on'), 'protection');
  assert.equal(fns.actKind('Something else'), 'other');
  assert.equal(fns.actKind(''), 'other');
  assert.equal(fns.actKind(null), 'other');
});

test('2.99.0: savedTimeText reads the time saved in seconds, minutes and hours', () => {
  const fns = new Function(extractFn('savedTimeText') + '\nreturn { savedTimeText: savedTimeText };')();
  assert.equal(fns.savedTimeText(0), '');
  assert.equal(fns.savedTimeText(-5), '');
  assert.equal(fns.savedTimeText('abc'), '');
  assert.equal(fns.savedTimeText(null), '');
  assert.equal(fns.savedTimeText(45), '~45s');
  assert.equal(fns.savedTimeText(59), '~59s');
  assert.equal(fns.savedTimeText(60), '~1 min');
  assert.equal(fns.savedTimeText(100), '~2 min');
  assert.equal(fns.savedTimeText(135), '~2 min');
  assert.equal(fns.savedTimeText(1145), '~19 min');
  assert.equal(fns.savedTimeText(3540), '~59 min');
  assert.equal(fns.savedTimeText(3600), '~1 h');
  assert.equal(fns.savedTimeText(3900), '~1 h 5 min');
  assert.equal(fns.savedTimeText(7200), '~2 h');
});

test('2.99.0: dayReport builds the report card of the day', () => {
  const code = [
    FMT,
    'const todayKey = () => "2026-12-24";',
    DAY_EARNED,
    extractFn('planByPoints'),
    SAVED_SEC_SRC,
    extractFn('actKind'),
    extractFn('savedTimeText'),
    extractFn('actLabel'),
    extractFn('dayReport'),
    'return { dayReport: dayReport };'
  ].join('\n');
  const fns = new Function(code)();
  const empty = fns.dayReport({}, null, null, null, null, '2026-12-24');
  assert.equal(empty.ready, false, 'nothing done: not ready');
  assert.deepEqual(empty.items, []);
  assert.equal(empty.actions, 0);
  assert.equal(empty.pts, null);
  assert.equal(empty.savedText, '');
  assert.equal(empty.dateLabel, 'Dec 24');
  assert.equal(empty.text, '');
  const out = fns.dayReport({ signedIn: false, today: 100 }, { day: '2026-12-24', items: [{ at: 1, text: 'Claim', pts: 5 }] }, null, null, null, '2026-12-24');
  assert.equal(out.ready, false, 'signed out: not ready');
  const log = { day: '2026-12-24', items: [
    { at: 1, text: 'Searches: 40 searches', pts: 200 },
    { at: 2, text: 'Daily set: This or that', pts: 10 },
    { at: 3, text: 'Daily set: Bing homepage quiz', pts: 30 },
    { at: 4, text: 'Daily set: Daily poll', pts: 10 },
    { at: 5, text: 'Explore: Take off soon', pts: 10 },
    { at: 6, text: 'Explore: Park with ease', pts: 10 },
    { at: 7, text: 'Explore: Send a smile', pts: 10 },
    { at: 8, text: 'Explore: Stream your favorites', pts: 10 },
    { at: 9, text: 'Keep earning: Quote of the day', pts: 15 },
    { at: 10, text: 'Keep earning: Ancient remedies', pts: 15 },
    { at: 11, text: 'Claim', pts: 423 },
    { at: 12, text: 'Read to earn', pts: 18 },
    { at: 13, text: 'App check-in', pts: 5 },
    { at: 14, text: 'More activity: Trending on Bing', pts: 5 },
    { at: 15, text: 'Explore: Park with ease failed, retry in 1 min', pts: 0, kind: 'retry' }
  ] };
  const rep = fns.dayReport({ today: 771, dailySetDone: 3 }, log, null, null, null, '2026-12-24');
  assert.equal(rep.ready, true);
  assert.deepEqual(rep.items.map((it) => it.text), ['claim', '40 searches', '3 daily set cards', '4 explore cards', '2 keep earning cards', 'read to earn', '1 more activity', 'app check-in'], 'what was done today, biggest points first');
  assert.deepEqual(rep.items.map((it) => it.pts), [423, 200, 50, 40, 30, 18, 5, 5], 'the points of each task');
  assert.deepEqual(rep.items.map((it) => it.ptsText), ['+423 pts', '+200 pts', '+50 pts', '+40 pts', '+30 pts', '+18 pts', '+5 pts', '+5 pts']);
  assert.equal(rep.actions, 53, 'the count of tasks done');
  assert.equal(rep.savedSec, 1235, 'the time saved in seconds');
  assert.equal(rep.savedText, '~21 min');
  assert.equal(rep.pts, 771, 'the live points earned today');
  assert.equal(rep.dateLabel, 'Dec 24');
  assert.equal(rep.text, '53 tasks done · +771 pts earned today · ~21 min saved');
  const fallback = fns.dayReport({ today: 120, dailySetDone: 3 }, { day: '2026-12-24', items: [] }, { '2026-12-24': { done: 5, planned: 5 } }, [{ at: new Date('2026-12-24T10:00:00').getTime(), points: 50, ok: true }, { at: new Date('2026-12-23T10:00:00').getTime(), points: 99, ok: true }], null, '2026-12-24');
  assert.deepEqual(fallback.items.map((it) => it.text), ['claim', '5 searches', '3 daily set cards'], 'the run, the Daily set and today\'s claim fill the card when the log is empty');
  assert.deepEqual(fallback.items.map((it) => it.pts), [50, null, null], 'only the claim has points');
  assert.equal(fallback.actions, 9);
  assert.equal(fallback.savedSec, 250);
  assert.equal(fallback.savedText, '~4 min');
  assert.equal(fallback.pts, 120);
  assert.equal(fallback.text, '9 tasks done · +120 pts earned today · ~4 min saved');
  const maxed = fns.dayReport({ dailySetDone: 3 }, { day: '2026-12-24', items: [{ at: 1, text: 'Daily set: Daily poll', pts: 10 }, { at: 2, text: 'Searches: 5 searches', pts: 25 }] }, { '2026-12-24': { done: 10, planned: 10, earned: 50 } }, null, null, '2026-12-24');
  assert.deepEqual(maxed.items.map((it) => it.text), ['10 searches', '3 daily set cards'], 'the live count wins when it is bigger');
  assert.deepEqual(maxed.items.map((it) => it.pts), [25, 10]);
  assert.equal(maxed.actions, 13);
  assert.equal(maxed.pts, 35, 'no live today points: the log points');
  assert.equal(maxed.savedText, '~6 min');
  const hist = fns.dayReport({}, { day: '2026-12-24', items: [] }, null, null, { '2026-12-24': { today: 88 } }, '2026-12-24');
  assert.equal(hist.pts, 88, 'no live today points and no log: the history gain');
  assert.equal(hist.ready, true);
  assert.deepEqual(hist.items, []);
  assert.equal(hist.text, '+88 pts earned today');
  const zero = fns.dayReport({ today: 0 }, { day: '2026-12-24', items: [{ at: 1, text: 'Claim', pts: 5 }] }, null, null, null, '2026-12-24');
  assert.equal(zero.pts, 5, 'a zero live today falls back to the log');
  const other = fns.dayReport({}, { day: '2026-12-24', items: [{ at: 1, text: 'Something new', pts: 7 }] }, null, null, null, '2026-12-24');
  assert.deepEqual(other.items.map((it) => it.text), ['other task']);
  assert.equal(other.items[0].pts, 7);
  const bad = fns.dayReport(null, { items: 'x' }, 'bad', 'bad', 'bad', 'bad-date');
  assert.equal(bad.ready, false, 'bad input: not ready');
  assert.equal(bad.dateLabel, '');
  assert.deepEqual(bad.items, []);
});

test('2.99.0: paintReportCard fills the Simple report card', () => {
  const doc = makeDoc();
  const refs = {
    reportCard: doc.createElement('section'),
    rcBadge: doc.createElement('span'),
    rcPtsStat: doc.createElement('div'),
    rcPts: doc.createElement('b'),
    rcDone: doc.createElement('b'),
    rcSaved: doc.createElement('b'),
    rcList: doc.createElement('div'),
    rcCopy: doc.createElement('button')
  };
  refs.reportCard.hidden = true;
  refs.rcPtsStat.hidden = true;
  const code = [
    'const refs = deps.refs;',
    'let stats = deps.stats;',
    'const todayKey = () => "2026-12-24";',
    'const readActLog = () => deps.log;',
    'const readRuns = () => deps.runs;',
    'const readClaims = () => deps.claims;',
    'const readPtsHistory = () => deps.history;',
    FMT,
    DAY_EARNED,
    extractFn('planByPoints'),
    SAVED_SEC_SRC,
    extractFn('actKind'),
    extractFn('savedTimeText'),
    extractFn('actLabel'),
    extractFn('dayReport'),
    extractFn('el'),
    'let rcCopyFlashUntil = 0;',
    'let rcCopyFlashText = "";',
    extractFn('paintReportCard'),
    'return { paintReportCard: paintReportCard, setStats: (s) => { stats = s; } };'
  ].join('\n');
  const deps = {
    refs: refs,
    stats: { today: 310, dailySetDone: 3 },
    log: { day: '2026-12-24', items: [
      { at: 1, text: 'Searches: 40 searches', pts: 200 },
      { at: 2, text: 'Daily set: This or that', pts: 10 },
      { at: 3, text: 'Daily set: Bing homepage quiz', pts: 30 },
      { at: 4, text: 'Daily set: Daily poll', pts: 10 },
      { at: 5, text: 'Claim', pts: 5 }
    ] },
    runs: {},
    claims: [],
    history: {}
  };
  const fns = new Function('deps', 'document', code)(deps, doc);
  fns.paintReportCard();
  assert.equal(refs.reportCard.hidden, false, 'the report card shows');
  assert.equal(refs.rcBadge.textContent, 'Dec 24', 'the date label');
  assert.equal(refs.rcPtsStat.hidden, false, 'the points stat shows');
  assert.equal(refs.rcPts.textContent, '+310 pts', 'the points earned today');
  assert.equal(refs.rcDone.textContent, '44', 'the count of tasks done');
  assert.equal(refs.rcSaved.textContent, '~16 min', 'the time saved');
  assert.equal(refs.rcList.children.length, 3, 'one chip per task done');
  const first = refs.rcList.children[0];
  assert.equal(first.className, 'rc-item');
  assert.equal(first.attrs['data-pts'], '200');
  assert.equal(first.attrs.title, '40 searches · +200 pts');
  assert.equal(first.children[0].textContent, '40 searches');
  assert.equal(first.children[2].className, 'rc-pts');
  assert.equal(first.children[2].textContent, '+200 pts');
  const second = refs.rcList.children[1];
  assert.equal(second.attrs['data-pts'], '50');
  assert.equal(second.attrs.title, '3 daily set cards · +50 pts');
  assert.equal(second.children[0].textContent, '3 daily set cards');
  const third = refs.rcList.children[2];
  assert.equal(third.attrs['data-pts'], '5');
  assert.equal(third.attrs.title, 'claim · +5 pts');
  assert.equal(refs.reportCard.title, '44 tasks done · +310 pts earned today · ~16 min saved', 'the section title');
  fns.setStats({ signedIn: false, today: 100 });
  fns.paintReportCard();
  assert.equal(refs.reportCard.hidden, true, 'signed out: the report card hides');
  deps.log = { day: '2026-12-24', items: [] };
  deps.runs = {};
  deps.claims = [];
  deps.history = {};
  fns.setStats({ today: 0, dailySetDone: 0 });
  fns.paintReportCard();
  assert.equal(refs.reportCard.hidden, true, 'nothing done yet: the report card hides');
  deps.log = { day: '2026-12-24', items: [{ at: 1, text: 'Daily set: Daily poll', pts: 0 }] };
  fns.setStats({ dailySetDone: 1 });
  fns.paintReportCard();
  assert.equal(refs.reportCard.hidden, false, 'a task with no live points still shows');
  assert.equal(refs.rcPtsStat.hidden, true, 'no points today: the points stat hides');
  assert.equal(refs.rcDone.textContent, '1');
  assert.equal(refs.rcSaved.textContent, '~45s');
  assert.equal(refs.rcList.children.length, 1);
  assert.equal(refs.rcList.children[0].attrs['data-pts'], undefined, 'no points: no data-pts');
  assert.equal(refs.rcList.children[0].children.length, 1, 'no points: no badge');
  assert.equal(refs.rcList.children[0].attrs.title, '1 daily set card');
});

test('2.99.0: the report card is wired', () => {
  assert.match(source, /function actKind\(text\) \{/);
  assert.match(source, /function savedTimeText\(sec\) \{/);
  assert.match(source, /function dayReport\(st, log, runs, claims, history, today\) \{/);
  assert.match(source, /function paintReportCard\(\) \{/);
  assert.match(source, /const SAVED_SEC = \{ searches: 20, dailySet: 45, explore: 30, keep: 30, bonus: 45, punch: 45, claim: 15, read: 30, app: 30, appBonus: 30, discovery: 30, protection: 15, other: 30 \};/);
  assert.match(source, /const reportCard = el\('section', \{ class: 'reportcard', hidden: true, 'aria-label': "Today's report" \},/);
  assert.match(source, /el\('span', \{ class: 'rc-title', text: "Today's report" \}\)/);
  assert.match(source, /el\('span', \{ class: 'rc-label', text: 'earned today' \}\)/);
  assert.match(source, /el\('span', \{ class: 'rc-label', text: 'tasks done' \}\)/);
  assert.match(source, /el\('span', \{ class: 'rc-label', text: 'time saved' \}\)/);
  assert.match(source, /card\.insertBefore\(reportCard, todayBox\);/);
  assert.match(source, /refs\.reportCard = reportCard;\s*refs\.rcBadge = rcBadge;\s*refs\.rcPtsStat = rcPtsStat;\s*refs\.rcPts = rcPts;\s*refs\.rcDone = rcDone;\s*refs\.rcSaved = rcSaved;\s*refs\.rcList = rcList;/);
  assert.match(source, /paintLive\(\);\n        paintReportCard\(\);\n    \}/);
  assert.match(source, /paintToday\(\);\n        paintGoal\(\);\n        paintUpdate\(\);/);
  assert.match(source, /refs\.rcPts\.textContent = '\+' \+ fmtPts\(rep\.pts\) \+ ' pts';/);
  assert.match(source, /refs\.rcDone\.textContent = String\(rep\.actions\);/);
  assert.match(source, /refs\.rcSaved\.textContent = rep\.savedText \|\| '—';/);
  assert.match(source, /el\('b', \{ class: 'rc-pts', text: it\.ptsText \}\)/);
  assert.match(source, /refs\.reportCard\.title = rep\.text \|\| '';/);
});

test('2.99.0: the report card has its styles', () => {
  assert.match(source, /'\.reportcard\{margin:8px 14px 0;padding:10px 12px;border:1px solid color-mix\(in srgb,var\(--ok\) 26%,var\(--line\)\);border-radius:14px;background:linear-gradient\(155deg,color-mix\(in srgb,var\(--ok\) 9%,var\(--panel2\)\) 0%,color-mix\(in srgb,var\(--panel2\) 55%,transparent\) 60%\);display:flex;flex-direction:column;gap:8px\}'/);
  assert.match(source, /'\.reportcard\[hidden\]\{display:none\}'/);
  assert.match(source, /'\.card\[data-ui="advanced"\] \.reportcard\{display:none\}'/);
  assert.match(source, /'\.rc-val\{font:800 15px\/1\.15 ui-monospace,SFMono-Regular,Consolas,monospace;color:var\(--ink\);font-variant-numeric:tabular-nums;white-space:nowrap\}'/);
  assert.match(source, /'\.rc-val\.pts\{color:var\(--ok\)\}'/);
  assert.match(source, /'\.rc-val\.saved\{color:var\(--brass\)\}'/);
  assert.match(source, /'\.rc-item::before\{content:"\\\\2713";font-weight:800;font-size:10px;color:var\(--ok\);line-height:1\}'/);
  assert.match(source, /'\.rc-pts\{font:800 10px\/1\.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var\(--brass\);letter-spacing:\.01em;font-variant-numeric:tabular-nums\}'/);
});

test('2.99.0: the research doc covers the report card', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-2.97.0.md'), 'utf8');
  for (const word of ['report card', 'time saved', 'points', 'tasks done', 'Simple', 'Daily set', 'Explore on Bing', '2.97.0']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('2.99.0: version pins', () => {
  assert.match(source, /@version\s+2\.99\.0/);
  assert.match(source, /const VERSION = '2\.99\.0';/);
});
