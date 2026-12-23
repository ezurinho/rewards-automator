'use strict';

// 2.79.0 checks (no browser, no network):
// 1) noteAct keeps today's actions with time, text and points, drops a repeat
//    within a minute, trims to 40 lines and resets on a new Bing day;
// 2) actLogSummary counts the actions and adds the points;
// 3) unlockNoteOf reads "Unlocks tomorrow" / "Unlocks in 2 days" and nothing
//    else;
// 4) goalsForDisplay keeps the unlock note of a locked goal;
// 5) overSearchWarning stays quiet when no searches are left today;
// 6) paintActLog shows the newest 8 rows, the count and the last action line;
// 7) the credit sites write the log, the panel has the log nodes, and the
//    version pins are 2.79.0.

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

const makeClock = (start) => {
  const RealDate = Date;
  let now = start;
  class FakeDate extends RealDate {
    constructor(...args) { if (args.length) super(...args); else super(now); }
    static now() { return now; }
  }
  return { Date: FakeDate, set: (t) => { now = t; }, add: (ms) => { now += ms; } };
};

const makeDoc = () => ({
  createElement: (tag) => ({
    tag: tag, className: '', textContent: '', attrs: {}, children: [], hidden: false, title: '',
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(c) { this.children.push(c); return c; }
  }),
  createTextNode: (t) => ({ text: t })
});

test('2.79.0: noteAct keeps today\'s actions, drops repeats and resets on a new Bing day', () => {
  const clock = makeClock(1798040000000);
  const store = {};
  const code = [
    'const ACTLOG_KEY = "ra_actlog_v1";',
    'const ACTLOG_MAX = 40;',
    'const GM_getValue = deps.get;',
    'const GM_setValue = deps.set;',
    'const dailyDayKey = () => deps.day || "2026-12-23";',
    'const render = () => { deps.renders += 1; };',
    extractFn('readJsonKey'),
    extractFn('writeJsonKey'),
    extractFn('readActLog'),
    extractFn('writeActLog'),
    extractFn('noteAct'),
    extractFn('actLogSummary'),
    'return { readActLog: readActLog, writeActLog: writeActLog, noteAct: noteAct, actLogSummary: actLogSummary };'
  ].join('\n');
  const deps = { get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; }, day: '2026-12-23', renders: 0 };
  const fns = new Function('deps', 'Date', code)(deps, clock.Date);
  fns.noteAct('Explore: Bank smarter', 10);
  fns.noteAct('Explore: Bank smarter', 10);
  assert.equal(fns.readActLog().items.length, 1, 'a repeat within a minute is dropped');
  assert.equal(deps.renders, 1, 'the panel repaints once');
  clock.add(61000);
  fns.noteAct('Explore: Bank smarter', 10);
  assert.equal(fns.readActLog().items.length, 2, 'the same action after a minute is kept');
  fns.noteAct('Claim', 423);
  fns.noteAct('Streak protection on', 0);
  fns.noteAct('   ', 5);
  const log = fns.readActLog();
  assert.equal(log.items.length, 4, 'an empty text is ignored');
  assert.deepEqual(log.items.map((it) => it.text), ['Explore: Bank smarter', 'Explore: Bank smarter', 'Claim', 'Streak protection on']);
  assert.deepEqual(log.items.map((it) => it.pts), [10, 10, 423, 0]);
  assert.equal(log.items[0].at, 1798040000000, 'the time is saved');
  const sum = fns.actLogSummary(log);
  assert.equal(sum.count, 4);
  assert.equal(sum.pts, 443, 'the points add up');
  assert.equal(sum.last.text, 'Streak protection on');
  for (let i = 0; i < 45; i += 1) { clock.add(61000); fns.noteAct('More activity: item ' + i, 5); }
  assert.equal(fns.readActLog().items.length, 40, 'the log keeps the last 40 lines');
  assert.equal(fns.readActLog().items[39].text, 'More activity: item 44');
  deps.day = '2026-12-24';
  assert.deepEqual(fns.readActLog().items, [], 'a new Bing day starts an empty log');
  fns.noteAct('Daily set: Daily poll', 10);
  assert.equal(fns.readActLog().items.length, 1);
  assert.equal(JSON.parse(store.ra_actlog_v1).day, '2026-12-24');
  assert.equal(fns.actLogSummary({ items: null }).count, 0, 'no items: empty summary');
});

test('2.79.0: unlockNoteOf reads the unlock text of a locked card', () => {
  const fns = new Function(extractFn('unlockNoteOf') + '\nreturn { unlockNoteOf: unlockNoteOf };')();
  assert.equal(fns.unlockNoteOf('+10Unlocks tomorrow'), 'unlocks tomorrow');
  assert.equal(fns.unlockNoteOf('Unlocks in 2 days'), 'unlocks in 2 days');
  assert.equal(fns.unlockNoteOf('10Completed'), '');
  assert.equal(fns.unlockNoteOf(''), '');
  assert.equal(fns.unlockNoteOf('Unlocks at Gold'), '', 'a level lock is not a date');
});

test('2.79.0: goalsForDisplay keeps the unlock note of a locked goal', () => {
  const code = [
    'const POINTS_PER_SEARCH = 5;',
    extractFn('fmtPts'),
    extractFn('pointsPerSearchOf'),
    extractFn('searchesLeft'),
    extractFn('goalsForDisplay'),
    'return { goalsForDisplay: goalsForDisplay };'
  ].join('\n');
  const fns = new Function(code)();
  const st = {
    desktop: 200, desktopMax: 200, dailySetDone: 3, dailySetMax: 3, claimable: 0,
    goals: [
      { id: 'earn-take-off-soon', title: 'Take off soon', points: 10, progress: null, status: 'locked', group: 'Explore on Bing', unlockNote: 'unlocks tomorrow' },
      { id: 'earn-park', title: 'Park with ease', points: 10, progress: null, status: 'locked', group: 'Explore on Bing' }
    ]
  };
  const list = fns.goalsForDisplay(st);
  const take = list.find((g) => /Take off soon/.test(g.title));
  assert.equal(take.status, 'locked');
  assert.equal(take.unlockNote, 'unlocks tomorrow', 'the unlock note is kept');
  const park = list.find((g) => /Park with ease/.test(g.title));
  assert.equal(park.unlockNote, undefined, 'a locked goal with no note stays plain');
});

test('2.79.0: overSearchWarning stays quiet when no searches are left', () => {
  const fns = new Function(extractFn('overSearchWarning') + '\nreturn { overSearchWarning: overSearchWarning };')();
  assert.equal(fns.overSearchWarning(40, 0, 0), '', '0 left: no warning');
  assert.equal(fns.overSearchWarning(40, 0, null), '', 'no counters: no warning');
  assert.match(fns.overSearchWarning(40, 0, 5), /More searches than you need today \(5 left\)/, 'a bigger plan warns');
  assert.equal(fns.overSearchWarning(40, 40, 5), '', 'the plan matches the searches left');
  assert.equal(fns.overSearchWarning(40, 36, 5), '', 'within one search: no warning');
});

test('2.79.0: paintActLog shows the newest 8 rows, the count and the last action', () => {
  const clock = makeClock(1798040000000);
  const store = {};
  const code = [
    'const ACTLOG_KEY = "ra_actlog_v1";',
    'const ACTLOG_MAX = 40;',
    'const GM_getValue = deps.get;',
    'const GM_setValue = deps.set;',
    'const dailyDayKey = () => "2026-12-23";',
    'const refs = deps.refs;',
    'let todayActSig = "";',
    extractFn('readJsonKey'),
    extractFn('writeJsonKey'),
    extractFn('readActLog'),
    extractFn('writeActLog'),
    extractFn('actLogSummary'),
    extractFn('formatTime'),
    extractFn('fmtPts'),
    extractFn('el'),
    extractFn('paintActLog'),
    'return { paintActLog: paintActLog };'
  ].join('\n');
  const doc = makeDoc();
  const deps = { get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; }, refs: { actLog: doc.createElement('div'), lastAct: doc.createElement('div') } };
  const fns = new Function('deps', 'Date', 'document', code)(deps, clock.Date, doc);
  fns.paintActLog();
  assert.equal(deps.refs.actLog.hidden, true, 'no actions: the log is hidden');
  assert.equal(deps.refs.lastAct.hidden, true, 'no actions: no last line');
  const items = [];
  for (let i = 0; i < 10; i += 1) { clock.add(61000); items.push({ at: clock.Date.now(), text: 'Action ' + i, pts: i === 9 ? 25 : 10 }); }
  store.ra_actlog_v1 = JSON.stringify({ day: '2026-12-23', items: items });
  fns.paintActLog();
  assert.equal(deps.refs.actLog.hidden, false, 'the log shows');
  const kids = deps.refs.actLog.children;
  assert.equal(kids.length, 10, 'header + 8 rows + the earlier line');
  assert.equal(kids[0].children[0].textContent, "Today's log");
  assert.equal(kids[0].children[1].textContent, '10 actions · +115 pts', 'the count and the points add up');
  assert.equal(kids[1].children[1].textContent, 'Action 9', 'the newest action is first');
  assert.equal(kids[1].children[2].textContent, '+25', 'the points show');
  assert.equal(kids[8].children[1].textContent, 'Action 2', 'the 8th newest row');
  assert.equal(kids[9].children[0].textContent, '+2 earlier today', 'the older rows are counted');
  assert.equal(deps.refs.lastAct.hidden, false);
  assert.match(deps.refs.lastAct.textContent, /^last: Action 9 \+25 · \d\d:\d\d$/, 'the last action line has the text, points and time');
});

test('2.79.0: the credit sites write the log and the panel has the log nodes', () => {
  assert.match(source, /const ACTLOG_KEY = 'ra_actlog_v1';/);
  assert.match(source, /function noteAct\(text, pts\)/);
  assert.match(source, /function readActLog\(\)/);
  assert.match(source, /function actLogSummary\(log\)/);
  assert.match(source, /function paintActLog\(\)/);
  assert.match(source, /paintActLog\(\);\n    \}/, 'paintToday calls paintActLog');
  assert.match(source, /noteAct\('Searches: ' \+ done/);
  assert.match(source, /noteAct\('More activity: ' \+ item\.title, item\.points\)/);
  assert.match(source, /noteAct\('Punch card: ' \+ stepName, child\.points\)/);
  assert.match(source, /noteAct\('Quest: ' \+ name, child\.points\)/);
  assert.match(source, /noteAct\('App quest: ' \+ kid\.title, kid\.points\)/);
  assert.match(source, /noteAct\('Explore: ' \+ card\.title, card\.points \|\| 10\)/);
  assert.match(source, /noteAct\('Explore: ' \+ cur\.title, cur\.points \|\| 10\)/);
  assert.match(source, /noteAct\('Discovery', pick\.points\)/);
  assert.match(source, /noteAct\('Streak protection on', 0\)/);
  assert.match(source, /noteAct\('App check-in', r\.p\)/);
  assert.match(source, /noteAct\(label\.replace\(\/ done: \$\/, ''\) \+ ': ' \+ o\.title, r\.p\)/);
  assert.match(source, /noteAct\('Read to earn', readGained\)/);
  assert.match(source, /noteAct\('Keep earning: ' \+ o\.title, r\.earned\)/);
  assert.match(source, /noteAct\('Claim', rec\.points\)/);
  assert.match(source, /noteAct\('Claim', last\.points\)/);
  assert.match(source, /noteAct\('Daily set: ' \+ \(it\.title \|\| 'card'\), it\.points\)/);
  assert.match(source, /noteAct\('Daily set: ' \+ \(cur\.title \|\| 'card'\), cur\.points\)/);
  assert.match(source, /const actLog = el\('div', \{ class: 'actlog'/);
  assert.match(source, /const lastAct = el\('div', \{ class: 'lastact'/);
  assert.match(source, /todayBox\.insertBefore\(actLog, goalItems\);/);
  assert.match(source, /card\.insertBefore\(lastAct, goalBox\);/);
  assert.match(source, /refs\.actLog = actLog;/);
  assert.match(source, /refs\.lastAct = lastAct;/);
  assert.match(source, /\.actlog\{margin-top:8px/);
  assert.match(source, /\.lastact\{margin:4px 14px 0/);
  assert.match(source, /\.card\[data-ui="advanced"\] \.lastact\{display:none\}/);
  assert.match(source, /function unlockNoteOf\(text\)/);
  assert.match(source, /const unlockNote = typeof unlockNoteOf === 'function' \? unlockNoteOf\(raw\) : '';/);
  assert.match(source, /if \(g\.unlockNote\) o\.unlockNote = String\(g\.unlockNote\);/);
  assert.match(source, /else if \(g\.status === 'locked' && g\.unlockNote\) meta\.push\(g\.unlockNote\);/);
  assert.match(source, /function overSearchWarning\(total, done, needNow\)/);
  assert.match(source, /if \(over\) over = overSearchWarning\(total, done, needNow\);/);
  assert.match(source, /@version\s+2\.79\.0/);
  assert.match(source, /const VERSION = '2\.79\.0';/);
});
