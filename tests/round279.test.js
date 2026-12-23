'use strict';

// 2.79.0 checks (no browser, no network):
// 1) claimWhen adds the date to a claim from an earlier day and keeps
//    "at HH:MM" for today;
// 2) paintActLog: the "+N earlier today" row is a button that shows the whole
//    day (up to 40 rows) and "show less" goes back to the newest 8;
// 3) the week strip chip title and label show the points earned that day;
// 4) a quest row in the goals list has an "open" link to its quest page;
// 5) "run daily tasks now" also clears the claim cooldown;
// 6) the version pins are 2.79.0.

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

test('2.79.0: claimWhen adds the date to a claim from an earlier day', () => {
  const fns = new Function(extractFn('formatTime') + '\n' + extractFn('claimWhen') + '\nreturn { claimWhen: claimWhen };')();
  const day = new Date(2026, 11, 23, 15, 30, 0);
  const today = '2026-12-23';
  assert.equal(fns.claimWhen(day.getTime(), today), 'at 15:30', 'a claim from today has no date');
  assert.equal(fns.claimWhen(day.getTime(), ''), 'at 15:30', 'no today key: plain time');
  const old = new Date(2026, 11, 22, 23, 58, 0);
  assert.equal(fns.claimWhen(old.getTime(), today), 'on 12-22 at 23:58', 'a claim from yesterday shows the date');
  const older = new Date(2026, 11, 1, 8, 5, 0);
  assert.equal(fns.claimWhen(older.getTime(), today), 'on 12-01 at 08:05', 'the month and day are padded');
  assert.equal(fns.claimWhen('not a time', today), '', 'a bad time gives an empty string');
  assert.equal(fns.claimWhen(NaN, today), '', 'NaN gives an empty string');
  // The claim line uses the date form only when the claim is not from today.
  assert.match(source, /claimTxt = pts \+ ' at ' \+ formatTime\(last\.at\) \+ bal;/);
  assert.match(source, /const when = claimWhen\(last\.at, todayKey\(\)\);/);
  assert.match(source, /if \(when\.indexOf\('on '\) === 0\) claimTxt = pts \+ ' ' \+ when \+ bal;/);
});

test('2.79.0: the earlier-today row opens the whole log and goes back', () => {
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

  const items = [];
  for (let i = 0; i < 8; i += 1) { clock.add(61000); items.push({ at: clock.Date.now(), text: 'Action ' + i, pts: 10 }); }
  store.ra_actlog_v1 = JSON.stringify({ day: '2026-12-23', items: items });
  fns.paintActLog();
  let kids = deps.refs.actLog.children;
  assert.equal(kids.length, 9, '8 actions or less: no more row');
  assert.notEqual(kids[8].className, 'actrow more', 'no button when nothing is hidden');

  clock.add(61000); items.push({ at: clock.Date.now(), text: 'Action 8', pts: 10 });
  clock.add(61000); items.push({ at: clock.Date.now(), text: 'Action 9', pts: 25 });
  store.ra_actlog_v1 = JSON.stringify({ day: '2026-12-23', items: items });
  fns.paintActLog();
  kids = deps.refs.actLog.children;
  assert.equal(kids.length, 10, 'header + 8 rows + the more button');
  const more = kids[9];
  assert.equal(more.tag, 'button', 'the more row is a real button');
  assert.equal(more.className, 'actrow more');
  assert.equal(more.attrs.type, 'button');
  assert.equal(more.attrs['aria-expanded'], 'false', 'closed at first');
  assert.equal(more.children[0].textContent, '+2 earlier today');
  assert.equal(typeof more.handlers.click, 'function', 'the more row has a click handler');
  assert.equal(kids[8].children[1].textContent, 'Action 2', 'the 8th newest row is the last one shown');
  assert.equal(deps.refs.actLog._open, undefined, 'closed state is the default');

  more.handlers.click();
  kids = deps.refs.actLog.children;
  assert.equal(kids.length, 12, 'header + 10 rows + the less button');
  assert.equal(kids[1].children[1].textContent, 'Action 9', 'newest first');
  assert.equal(kids[10].children[1].textContent, 'Action 0', 'the oldest action is shown too');
  assert.equal(kids[11].children[0].textContent, 'show less');
  assert.equal(kids[11].attrs['aria-expanded'], 'true', 'open now');
  assert.equal(deps.refs.actLog._open, true);

  kids[11].handlers.click();
  kids = deps.refs.actLog.children;
  assert.equal(kids.length, 10, 'back to 8 rows + the more button');
  assert.equal(kids[9].children[0].textContent, '+2 earlier today');
  assert.equal(kids[9].attrs['aria-expanded'], 'false');
  assert.equal(deps.refs.actLog._open, false);

  // A new day with no actions closes the state.
  deps.refs.actLog._open = true;
  store.ra_actlog_v1 = JSON.stringify({ day: '2026-12-23', items: [] });
  fns.paintActLog();
  assert.equal(deps.refs.actLog.hidden, true, 'no actions: the log is hidden');
  assert.equal(deps.refs.actLog._open, false, 'the open state resets on an empty log');
});

test('2.79.0: the week strip chip title shows the points earned that day', () => {
  const code = [
    'const refs = deps.refs;',
    'const readRuns = () => deps.runs;',
    'const readPtsHistory = () => deps.hist;',
    'const todayKey = () => "2026-12-23";',
    extractFn('weekStrip'),
    extractFn('streakOf'),
    extractFn('weekBest'),
    extractFn('weekBestStreak'),
    extractFn('weekPts'),
    extractFn('fmtPts'),
    extractFn('el'),
    extractFn('paintWeek'),
    'return { paintWeek: paintWeek };'
  ].join('\n');
  const doc = makeDoc();
  const runs = { '2026-12-22': { done: 5, planned: 5 }, '2026-12-23': { done: 3, planned: 5 } };
  const hist = { '2026-12-22': { today: 120 }, '2026-12-23': { today: 60 }, '2026-12-20': { today: 0 } };
  const deps = { runs: runs, hist: hist, refs: { week: doc.createElement('div'), weekNote: doc.createElement('div') } };
  const fns = new Function('deps', 'document', code)(deps, doc);
  fns.paintWeek();
  const chips = deps.refs.week.children;
  assert.equal(chips.length, 7, 'seven chips');
  const byKey = {};
  chips.forEach((c) => { byKey[c.attrs.title.split(':')[0]] = c; });
  assert.equal(byKey['2026-12-23'].attrs.title, '2026-12-23: 3/5 searches (today) · +60 pts', 'today shows its points');
  assert.equal(byKey['2026-12-22'].attrs.title, '2026-12-22: 5/5 searches · +120 pts', 'an earlier day shows its points');
  assert.equal(byKey['2026-12-20'].attrs.title, '2026-12-20: no run', 'a recorded day with 0 points adds nothing');
  assert.equal(byKey['2026-12-19'].attrs.title, '2026-12-19: no run', 'a day with no history adds nothing');
  assert.equal(byKey['2026-12-23'].attrs['aria-label'], 'Wed 2026-12-23: 3 searches, +60 pts', 'the label has the points too');
  assert.equal(byKey['2026-12-19'].attrs['aria-label'], 'Sat 2026-12-19: no run', 'no points in the label without history');
  assert.equal(deps.refs.week.title, 'Last 7 days: 2 active, streak 2, +180 pts', 'the strip title still adds the week points');
  assert.match(source, /const hist = readPtsHistory\(\);\s*\n\s*const node = refs\.week;/);
  assert.match(source, /const dayPts = hist\[day\.key\] && Number\(hist\[day\.key\]\.today\) > 0 \? Number\(hist\[day\.key\]\.today\) : 0;/);
  assert.match(source, /\(dayPts > 0 \? ' · \+' \+ fmtPts\(dayPts\) \+ ' pts' : ''\)/);
});

test('2.79.0: quest rows in the goals list have an open link to the quest page', () => {
  assert.match(source, /g\.offerId && g\.status !== 'done' \? el\('a', \{ class: 'gopen', href: rewardsBase\(\) \+ '\/earn\/quest\/' \+ encodeURIComponent\(g\.offerId\), target: '_blank', rel: 'noreferrer noopener', text: 'open', title: 'Open the quest page to do the steps by hand' \}\) : null,/);
  assert.match(source, /\.gitem \.gopen\{[^}]*color:var\(--brass\)[^}]*text-decoration:none/);
  assert.match(source, /\.gitem \.gopen:hover,\.gitem \.gopen:focus-visible\{/);
  // The link sits in the first line, after the meta text, before the next step.
  const row = source.slice(source.indexOf("const row = el('div', { class: 'gitem'"), source.indexOf('refs.goalItems.appendChild(row);'));
  assert.ok(row.indexOf("class: 'gm'") < row.indexOf("class: 'gopen'"), 'the open link comes after the meta text');
  assert.ok(row.indexOf("class: 'gopen'") < row.indexOf("class: 'gnext'"), 'the open link comes before the next step');
  // goalsForDisplay keeps the quest id of a waiting quest.
  const mod = new Function('rewardsBase', extractFn('goalsForDisplay') + '\nreturn { goalsForDisplay: goalsForDisplay };')('https://rewards.bing.com');
  const list = mod.goalsForDisplay({ goals: [{ id: 'earn-quest', title: 'Quest', points: 50, status: 'waiting', offerId: 'WW_pcparent_DiscordNitro3M_punchcard' }] });
  assert.equal(list[0].offerId, 'WW_pcparent_DiscordNitro3M_punchcard', 'the quest id is kept for the link');
  // The link hides the \u201copen\u201d text only: the label stays short and the title explains it.
  assert.match(source, /title: 'Open the quest page to do the steps by hand'/);
});

test('2.79.0: run daily tasks now also clears the claim cooldown', () => {
  const fn = extractFn('runDailyNow');
  assert.ok(fn.includes('\n            claimTriedAt = 0;'), 'claimTriedAt resets in runDailyNow');
  assert.ok(fn.indexOf('writeAppQuestWait(0);') < fn.indexOf('claimTriedAt = 0;'), 'the reset comes with the other cooldown resets');
  assert.ok(fn.indexOf('claimTriedAt = 0;') < fn.indexOf('maybeClaim()'), 'the reset comes before the claim check');
});

test('2.79.0: version pins', () => {
  assert.match(source, /@version\s+2\.79\.0/);
  assert.match(source, /const VERSION = '2\.79\.0';/);
});
