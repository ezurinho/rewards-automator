'use strict';

// 2.99.0 checks (no browser, no network):
// 1) reportText turns the report of the day into plain text;
// 2) copyText uses the clipboard API first and falls back to a hidden textarea;
// 3) copyReport copies the report text and flashes copied or failed;
// 4) paintReportCard sets the copy button label, the data-copied flag and the
//    live region text;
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

test('2.99.0: reportText turns the report of the day into plain text', () => {
  const fns = new Function(extractFn('reportText') + '\nreturn { reportText: reportText };')();
  const rep = { dateLabel: 'Dec 24', text: '53 tasks done · +771 pts earned today · ~21 min saved', items: [
    { text: 'claim', pts: 423, ptsText: '+423 pts' },
    { text: '40 searches', pts: 200, ptsText: '+200 pts' },
    { text: '3 daily set cards', pts: null, ptsText: '' }
  ] };
  assert.equal(fns.reportText(rep), "Today's report · Dec 24\n53 tasks done · +771 pts earned today · ~21 min saved\n\nclaim +423 pts\n40 searches +200 pts\n3 daily set cards");
  assert.equal(fns.reportText({ dateLabel: 'Dec 24', text: '+88 pts earned today', items: [] }), "Today's report · Dec 24\n+88 pts earned today", 'no items: no blank line');
  assert.equal(fns.reportText({ dateLabel: '', text: '', items: [] }), "Today's report", 'empty report: the title only');
  assert.equal(fns.reportText(null), "Today's report", 'null: the title only');
  assert.equal(fns.reportText({ dateLabel: 'Dec 24', text: 'x', items: [{ text: '' }, null, { text: 'read to earn', ptsText: '+15 pts' }] }), "Today's report · Dec 24\nx\n\nread to earn +15 pts", 'bad rows are skipped');
});

test('2.99.0: copyText uses the clipboard API first', async () => {
  let got = null;
  const nav = { clipboard: { writeText: (t) => { got = t; return Promise.resolve(); } } };
  const fns = new Function('navigator', 'document', extractFn('copyFallback') + '\n' + extractFn('copyText') + '\nreturn { copyText: copyText };')(nav, undefined);
  assert.equal(await fns.copyText('hello'), true);
  assert.equal(got, 'hello');
  assert.equal(await fns.copyText(null), true);
  assert.equal(got, '', 'null text copies an empty string');
});

test('2.99.0: copyText falls back to the hidden textarea', async () => {
  const makeDoc = (execOk) => {
    const appended = [];
    const doc = {
      activeElement: { focus: () => { doc.focused = true; } },
      body: { appendChild: (n) => { appended.push(n); return n; } },
      createElement: (tag) => ({ tag: tag, value: '', style: {}, attrs: {}, removed: false, setAttribute(k, v) { this.attrs[k] = v; }, focus() {}, select() {}, setSelectionRange() {}, remove() { this.removed = true; } }),
      execCommand: (cmd) => { doc.cmd = cmd; return execOk; }
    };
    return { doc: doc, appended: appended };
  };
  const a = makeDoc(true);
  const navA = { clipboard: { writeText: () => Promise.reject(new Error('denied')) } };
  const fnsA = new Function('navigator', 'document', extractFn('copyFallback') + '\n' + extractFn('copyText') + '\nreturn { copyText: copyText };')(navA, a.doc);
  assert.equal(await fnsA.copyText('report text'), true, 'rejected clipboard: the textarea fallback copies');
  assert.equal(a.doc.cmd, 'copy');
  assert.equal(a.appended.length, 1);
  assert.equal(a.appended[0].tag, 'textarea');
  assert.equal(a.appended[0].value, 'report text');
  assert.equal(a.appended[0].attrs.readonly, '', 'the textarea is readonly');
  assert.equal(a.appended[0].removed, true, 'the textarea is removed');
  assert.equal(a.doc.focused, true, 'focus goes back to the button');
  const b = makeDoc(false);
  const fnsB = new Function('navigator', 'document', extractFn('copyFallback') + '\n' + extractFn('copyText') + '\nreturn { copyText: copyText };')({}, b.doc);
  assert.equal(await fnsB.copyText('x'), false, 'no clipboard API and execCommand fails: false');
  assert.equal(b.appended[0].removed, true, 'the textarea is removed on failure too');
  const fnsC = new Function('navigator', 'document', extractFn('copyFallback') + '\n' + extractFn('copyText') + '\nreturn { copyText: copyText };')({}, undefined);
  assert.equal(await fnsC.copyText('x'), false, 'no document: false');
});

test('2.99.0: copyReport copies the report text and flashes copied or failed', async () => {
  const code = [
    'const refs = deps.refs;',
    'let stats = deps.stats;',
    'const Date = deps.Date;',
    'const setTimeout = (fn, ms) => { deps.timers.push({ fn: fn, ms: ms }); return deps.timers.length; };',
    'const clearTimeout = (id) => { deps.cleared.push(id); };',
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
    extractFn('reportText'),
    'let rcCopyFlashUntil = 0;',
    'let rcCopyFlashText = "";',
    'let rcCopyTimer = 0;',
    extractFn('copyFallback'),
    extractFn('copyText'),
    'const paintReportCard = () => { deps.paints.push(1); };',
    extractFn('copyReport'),
    'return { copyReport: copyReport, flash: () => ({ until: rcCopyFlashUntil, text: rcCopyFlashText }) };'
  ].join('\n');
  const RealDate = Date;
  const FakeDate = function () { return new RealDate(...arguments); };
  FakeDate.now = () => deps.now;
  const deps = {
    refs: {},
    stats: { today: 310, dailySetDone: 3 },
    Date: FakeDate,
    now: 1000000,
    log: { day: '2026-12-24', items: [{ at: 1, text: 'Searches: 40 searches', pts: 200 }, { at: 2, text: 'Claim', pts: 5 }] },
    runs: {},
    claims: [],
    history: {},
    paints: [],
    timers: [],
    cleared: [],
    copied: []
  };
  const nav = { clipboard: { writeText: (t) => { deps.copied.push(t); return Promise.resolve(); } } };
  const fns = new Function('deps', 'navigator', 'document', code)(deps, nav, undefined);
  await fns.copyReport();
  assert.equal(deps.copied.length, 1, 'the report text is copied once');
  assert.equal(deps.copied[0], "Today's report · Dec 24\n44 tasks done · +310 pts earned today · ~16 min saved\n\n40 searches +200 pts\nclaim +5 pts\n3 daily set cards");
  const fl = fns.flash();
  assert.equal(fl.text, 'copied', 'the flash reads copied');
  assert.equal(fl.until, 1001800, 'the flash lasts 1.8 s');
  assert.equal(deps.paints.length, 1, 'the card repaints');
  assert.equal(deps.timers.length, 1);
  assert.equal(deps.timers[0].ms, 1900, 'the reset timer is 1.9 s');
  await fns.copyReport();
  assert.equal(deps.cleared.length, 1, 'a repeat click clears the pending timer');
  assert.equal(deps.timers.length, 2, 'a repeat click starts a fresh timer');
  deps.now = 1001900;
  deps.timers[1].fn();
  assert.equal(deps.paints.length, 3, 'the timer repaints the card back to idle');
  const doc = { activeElement: null, body: { appendChild: () => {} }, createElement: () => ({ value: '', style: {}, setAttribute() {}, focus() {}, select() {}, setSelectionRange() {}, remove() {} }), execCommand: () => false };
  const deps2 = Object.assign({}, deps, { paints: [], timers: [], cleared: [], copied: [] });
  const fns2 = new Function('deps', 'navigator', 'document', code)(deps2, { clipboard: { writeText: () => Promise.reject(new Error('denied')) } }, doc);
  await fns2.copyReport();
  assert.equal(fns2.flash().text, 'failed', 'a blocked copy reads failed');
  assert.equal(deps2.paints.length, 1);
});

test('2.99.0: paintReportCard sets the copy button label and the live region', () => {
  const doc = {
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
  };
  const refs = {
    reportCard: doc.createElement('section'),
    rcBadge: doc.createElement('span'),
    rcPtsStat: doc.createElement('div'),
    rcPts: doc.createElement('b'),
    rcDone: doc.createElement('b'),
    rcSaved: doc.createElement('b'),
    rcList: doc.createElement('div'),
    rcCopy: doc.createElement('button'),
    rcSay: doc.createElement('span')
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
    'return { paintReportCard: paintReportCard, flash: (until, text) => { rcCopyFlashUntil = until; rcCopyFlashText = text; } };'
  ].join('\n');
  const deps = {
    refs: refs,
    stats: { today: 310, dailySetDone: 3 },
    log: { day: '2026-12-24', items: [{ at: 1, text: 'Searches: 40 searches', pts: 200 }] },
    runs: {},
    claims: [],
    history: {}
  };
  const fns = new Function('deps', 'document', code)(deps, doc);
  fns.paintReportCard();
  assert.equal(refs.rcCopy.textContent, 'copy report', 'idle label');
  assert.equal(refs.rcCopy.attrs['data-copied'], '', 'idle: no copied flag');
  assert.equal(refs.rcSay.textContent, '', 'idle: the live region is empty');
  fns.flash(Date.now() + 1000, 'copied');
  fns.paintReportCard();
  assert.equal(refs.rcCopy.textContent, 'copied', 'copied label');
  assert.equal(refs.rcCopy.attrs['data-copied'], 'yes', 'copied flag');
  assert.equal(refs.rcSay.textContent, 'Report copied', 'the live region says it was copied');
  fns.flash(Date.now() + 1000, 'failed');
  fns.paintReportCard();
  assert.equal(refs.rcCopy.textContent, 'failed', 'failed label');
  assert.equal(refs.rcCopy.attrs['data-copied'], 'no', 'failed flag');
  assert.equal(refs.rcSay.textContent, 'Copy failed', 'the live region says it failed');
  fns.flash(Date.now() - 1, 'copied');
  fns.paintReportCard();
  assert.equal(refs.rcCopy.textContent, 'copy report', 'after the flash: back to idle');
  assert.equal(refs.rcCopy.attrs['data-copied'], '', 'after the flash: no flag');
  assert.equal(refs.rcSay.textContent, '', 'after the flash: the live region is empty');
});

test('2.99.0: the copy report button is wired', () => {
  assert.match(source, /function reportText\(rep\) \{/);
  assert.match(source, /function copyFallback\(text\) \{/);
  assert.match(source, /function copyText\(text\) \{/);
  assert.match(source, /function copyReport\(\) \{/);
  assert.match(source, /let rcCopyFlashUntil = 0;\n    let rcCopyFlashText = '';\n    let rcCopyTimer = 0;/);
  assert.match(source, /const rcCopy = el\('button', \{ class: 'rc-copy', type: 'button', text: 'copy report', title: 'Copy the report of the day', 'aria-label': 'Copy the report of the day', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); copyReport\(\); \} \} \}\);/);
  assert.match(source, /const rcSay = el\('span', \{ class: 'rc-say', role: 'status', 'aria-live': 'polite', text: '' \}\);/);
  assert.match(source, /el\('div', \{ class: 'rc-head' \}, el\('span', \{ class: 'rc-title', text: "Today's report" \}\), rcBadge, rcCopy, rcSay\),/);
  assert.match(source, /refs\.rcCopy = rcCopy;\n        refs\.rcSay = rcSay;/);
  assert.match(source, /el\('div', \{ class: 'rc-stat', title: 'Rough estimate: how long each task takes by hand' \}, rcSaved, el\('span', \{ class: 'rc-label', text: 'time saved' \}\)\)/);
  assert.match(source, /refs\.rcCopy\.textContent = flashOn \? rcCopyFlashText : 'copy report';/);
  assert.match(source, /refs\.rcCopy\.setAttribute\('data-copied', flashOn \? \(rcCopyFlashText === 'copied' \? 'yes' : 'no'\) : ''\);/);
  assert.match(source, /refs\.rcSay\.textContent = flashOn \? \(rcCopyFlashText === 'copied' \? 'Report copied' : 'Copy failed'\) : '';/);
  assert.match(source, /if \(rcCopyTimer\) \{ try \{ clearTimeout\(rcCopyTimer\); \} catch \(e\) \{ \/\* optional \*\/ \} \}/);
  assert.match(source, /rcCopyTimer = setTimeout\(function \(\) \{ rcCopyTimer = 0; try \{ paintReportCard\(\); \} catch \(e\) \{ \/\* optional \*\/ \} \}, 1900\);/);
  assert.match(source, /navigator\.clipboard\.writeText\(t\)/);
  assert.match(source, /document\.execCommand\('copy'\)/);
  assert.match(source, /ta\.setSelectionRange\(0, ta\.value\.length\)/);
  assert.match(source, /prev\.focus\(\{ preventScroll: true \}\)/);
});

test('2.99.0: the copy report button has its styles', () => {
  assert.match(source, /'\.rc-head\{display:flex;align-items:center;gap:8px\}'/);
  assert.match(source, /'\.rc-badge\{margin-left:auto;font:700 10\.5px\/1\.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var\(--dim\)\}'/);
  assert.match(source, /'\.rc-copy\{display:inline-flex;align-items:center;padding:2px 7px;border-radius:8px;border:1px solid var\(--line\);background:color-mix\(in srgb,var\(--bg\) 40%,transparent\);color:var\(--dim\);font-size:10px;font-weight:700;cursor:pointer;transition:border-color \.15s ease,color \.15s ease,transform \.15s ease\}'/);
  assert.match(source, /'@media \(hover:hover\)\{\.rc-copy:hover\{border-color:color-mix\(in srgb,var\(--brass\) 55%,var\(--line\)\);color:var\(--ink\);background:var\(--panel2\);transform:translateY\(-1px\)\}\}'/);
  assert.match(source, /'\.rc-copy:active\{transform:scale\(\.96\)\}'/);
  assert.match(source, /'\.rc-copy\[data-copied="yes"\]\{color:var\(--ok\);border-color:color-mix\(in srgb,var\(--ok\) 45%,var\(--line\)\)\}'/);
  assert.match(source, /'\.rc-copy\[data-copied="no"\]\{color:var\(--warn\);border-color:color-mix\(in srgb,var\(--warn\) 45%,var\(--line\)\)\}'/);
  assert.match(source, /'\.rc-say\{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect\(0 0 0 0\);white-space:nowrap\}'/);
});

test('2.99.0: the research doc covers the copy report button', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-2.98.0.md'), 'utf8');
  for (const word of ['copy report', 'clipboard', 'execCommand', 'copied', 'failed', 'plain text', 'live region', '2.98.0']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('2.99.0: version pins', () => {
  assert.match(source, /@version\s+2\.99\.0/);
  assert.match(source, /const VERSION = '2\.99\.0';/);
});
