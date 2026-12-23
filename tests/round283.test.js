'use strict';

// 2.83.0 checks (no browser, no network):
// 1) readEarnGoals skips the dashboard "Your activity" check-in partner cards
//    (Bing, Daily Set, Edge, Mobile App) and keeps the /earn streak cards;
// 2) readGoalsFromPage returns no goals on the 2026 dashboard (#streaks +
//    #dailyset) and still reads the old dashboard shape;
// 3) readRewardsFromPage drops activity names that are already goals on the
//    page (Explore on Bing, Level up activities);
// 4) the version pins are 2.83.0.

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

// ---- fake DOM for the earn sections ----------------------------------------
const matchOne = (el, sel) => {
  const s = sel.trim();
  if (!s) return false;
  let m = s.match(/^([a-z0-9]+)/i);
  if (m && el.tag !== m[1].toLowerCase()) return false;
  m = s.match(/#([a-z0-9_-]+)/i);
  if (m && el.id !== m[1]) return false;
  const classes = s.match(/\.[a-zA-Z0-9_-]+/g) || [];
  for (const c of classes) { if (!el.classes.includes(c.slice(1))) return false; }
  const attrs = s.match(/\[[^\]]+\]/g) || [];
  for (const a of attrs) {
    const inner = a.slice(1, -1);
    const am = inner.match(/^([a-z0-9_-]+)\s*(\*?=)\s*"([^"]*)"\s*(i?)$/i);
    if (!am) return false;
    const name = am[1];
    const op = am[2];
    let val = am[3];
    const ci = !!am[4];
    let got = name === 'class' ? el.className : (el.attrs[name] || '');
    if (ci) { got = got.toLowerCase(); val = val.toLowerCase(); }
    if (op === '*=' ? !got.includes(val) : got !== val) return false;
  }
  return true;
};
class El {
  constructor(tag, opts) {
    const o = opts || {};
    this.tag = tag.toLowerCase();
    this.id = o.id || '';
    this.className = o.cls || '';
    this.classes = this.className.split(/\s+/).filter(Boolean);
    this.attrs = o.attrs || {};
    this.ownText = o.text || '';
    this.children = [];
    this.parent = null;
  }
  add() {
    for (const k of arguments) { if (k) { k.parent = this; this.children.push(k); } }
    return this;
  }
  get textContent() { return this.ownText + this.children.map((c) => c.textContent).join(''); }
  get innerText() { return this.textContent; }
  getAttribute(k) { if (k === 'class') return this.className; if (k === 'id') return this.id; return this.attrs[k] != null ? this.attrs[k] : null; }
  closest(sel) { let n = this; while (n) { if (matchOne(n, sel)) return n; n = n.parent; } return null; }
  querySelectorAll(sel) {
    const parts = sel.split(',').map((x) => x.trim()).filter(Boolean);
    const out = [];
    const walk = (n) => { for (const c of n.children) { if (parts.some((p) => matchOne(c, p))) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

const readEarnGoalsCode = () => [
  'const EARN_SECTIONS = ' + source.match(/const EARN_SECTIONS = \[[\s\S]*?\];/)[0].replace('const EARN_SECTIONS = ', '') + ';',
  extractFn('earnCardHva'),
  extractFn('earnCardTitle'),
  extractFn('earnCardPoints'),
  extractFn('earnSectionProgress'),
  extractFn('readEarnGoals'),
  'return readEarnGoals;'
].join('\n');

// The dashboard "Your activity" cards: a partner name and a day count, no
// points word.
const dashDom = () => {
  const doc = new El('body');
  const streaks = new El('section', { id: 'streaks' }).add(
    new El('button', { cls: 'group/ctrl' }).add(
      new El('p', { cls: 'text-globalBody2Strong', text: 'Bing' }),
      new El('p', { cls: 'text-metadata', text: 'Search: 1/1' }),
      new El('p', { cls: 'text-metadata', text: '2' })
    ),
    new El('button', { cls: 'group/ctrl' }).add(
      new El('p', { cls: 'text-globalBody2Strong', text: 'Daily Set' }),
      new El('p', { cls: 'text-metadata', text: 'Activity: 0/3' }),
      new El('p', { cls: 'text-metadata', text: '5' })
    ),
    new El('button', { cls: 'group/ctrl' }).add(
      new El('p', { cls: 'text-globalBody2Strong', text: 'Edge' }),
      new El('p', { cls: 'text-metadata', text: 'How to activate' })
    ),
    new El('button', { cls: 'group/ctrl' }).add(
      new El('p', { cls: 'text-globalBody2Strong', text: 'Mobile App' }),
      new El('p', { cls: 'text-metadata', text: 'Check-in: 1/1' }),
      new El('p', { cls: 'text-metadata', text: '2' })
    )
  );
  const dailyset = new El('section', { id: 'dailyset' }).add(
    new El('a', { cls: 'group/ctrl' }).add(
      new El('p', { cls: 'line-clamp-3 text-globalBody2Strong', text: 'Upcoming live music events' }),
      new El('p', { cls: 'text-metadata', text: '10' }),
      new El('div', { cls: 'line-clamp-2 text-metadata', text: 'Completed' })
    )
  );
  const offers = new El('section', { id: 'offers' }).add(
    new El('div', { cls: 'react-aria-Disclosure' }).add(
      new El('p', { text: 'Up to 3,500 Points' }),
      new El('p', { text: 'Bing Star bonus' }),
      new El('p', { text: 'Earned last month: 50/3,500' })
    )
  );
  doc.add(streaks, dailyset, offers);
  doc.body = { innerText: 'Bing Star 50 pts pending\nMonthly level up bonus 700 pts pending\nDefault search bonus 350 pts pending' };
  return doc;
};

// The /earn "Streaks" cards: real titles and a points word in the text.
const earnDom = () => {
  const doc = new El('body');
  const streaks = new El('section', { id: 'streaks' }).add(
    new El('button', { cls: 'group/ctrl' }).add(
      new El('p', { cls: 'text-globalBody2Strong', text: 'Bing Search Streak' }),
      new El('div', { text: 'Day 2 of 7 streak completed. Complete the next day to earn 5 points.' }),
      new El('p', { cls: 'text-metadata', text: '5' }),
      new El('p', { cls: 'text-metadata', text: '100' }),
      new El('p', { cls: 'text-metadata', text: 'Day 2/7' }),
      new El('p', { cls: 'text-metadata', text: 'Search: 1/1' })
    ),
    new El('button', { cls: 'group/ctrl' }).add(
      new El('p', { cls: 'text-globalBody2Strong', text: 'Daily Set Streak' }),
      new El('div', { text: 'Day 5 of 7 streak completed. Complete the next day to earn 30 points.' }),
      new El('p', { cls: 'text-metadata', text: '+30' }),
      new El('p', { cls: 'text-metadata', text: '100' }),
      new El('p', { cls: 'text-metadata', text: 'Day 6/7' }),
      new El('p', { cls: 'text-metadata', text: 'Activity: 0/3' })
    ),
    new El('button', { cls: 'group/ctrl' }).add(
      new El('p', { cls: 'text-globalBody2Strong', text: 'Edge Browsing Streak' }),
      new El('p', { cls: 'text-metadata', text: 'How to activate' })
    ),
    new El('button', { cls: 'group/ctrl' }).add(
      new El('p', { cls: 'text-globalBody2Strong', text: 'Bing App Streak' }),
      new El('div', { text: 'Day 2 of 7 streak completed. Complete the next day to earn 10 points.' }),
      new El('p', { cls: 'text-metadata', text: '5' }),
      new El('p', { cls: 'text-metadata', text: '50' }),
      new El('p', { cls: 'text-metadata', text: 'Day 2/7' }),
      new El('p', { cls: 'text-metadata', text: 'Check-in: 1/1' })
    )
  );
  doc.add(streaks);
  doc.body = { innerText: '' };
  return doc;
};

test('2.83.0: readEarnGoals skips the dashboard Your activity cards and keeps the /earn streak cards', () => {
  const readEarnGoals = new Function(readEarnGoalsCode())();
  const dash = readEarnGoals(dashDom());
  assert.deepEqual(dash, [], 'the dashboard check-in partner cards are not goals');
  const earn = readEarnGoals(earnDom());
  assert.equal(earn.length, 4, 'the four /earn streak cards stay');
  const byId = {};
  earn.forEach((g) => { byId[g.id] = g; });
  const bing = byId['earn-bing-search-streak-5'];
  assert.equal(bing.title, 'Bing Search Streak');
  assert.deepEqual(bing.progress, { done: 2, max: 7 });
  assert.equal(bing.status, 'done');
  assert.equal(bing.group, 'Streaks');
  const dset = byId['earn-daily-set-streak-30'];
  assert.equal(dset.title, 'Daily Set Streak');
  assert.deepEqual(dset.progress, { done: 5, max: 7 });
  assert.equal(dset.status, 'pending', 'today is 0/3');
  const edge = byId['earn-edge-browsing-streak'];
  assert.equal(edge.title, 'Edge Browsing Streak', 'a card with no points word and a real title stays');
  assert.equal(edge.status, 'pending');
  const app = byId['earn-bing-app-streak-5'];
  assert.equal(app.title, 'Bing App Streak');
  assert.equal(app.status, 'done');
  assert.ok(extractFn('readEarnGoals').includes("def.sel === '#streaks'"), 'the skip only runs in the Streaks section');
});

test('2.83.0: readGoalsFromPage returns no goals on the 2026 dashboard and still reads the old shape', () => {
  const code = [
    'const EARN_SECTIONS = ' + source.match(/const EARN_SECTIONS = \[[\s\S]*?\];/)[0].replace('const EARN_SECTIONS = ', '') + ';',
    'const GOAL_DEFS = ' + source.match(/const GOAL_DEFS = \[[\s\S]*?\];/)[0].replace('const GOAL_DEFS = ', '') + ';',
    extractFn('goalStatusOf'),
    extractFn('goalFromCardText'),
    extractFn('parseGoalsFromText'),
    extractFn('earnCardHva'),
    extractFn('earnCardTitle'),
    extractFn('earnCardPoints'),
    extractFn('earnSectionProgress'),
    extractFn('readEarnGoals'),
    extractFn('readGoalsFromPage'),
    'return readGoalsFromPage;'
  ].join('\n');
  const readGoalsFromPage = new Function(code)();
  const dash = readGoalsFromPage(dashDom());
  assert.deepEqual(dash, [], 'no junk goals from the dashboard cards or the page text');
  const card = { textContent: 'Bing Star Earn 50 pts 1/3 Pending', closest: () => null, querySelector: () => null };
  const oldDoc = {
    querySelector: () => null,
    querySelectorAll: () => [card],
    body: { innerText: '' }
  };
  const old = readGoalsFromPage(oldDoc);
  assert.equal(old.length, 1);
  assert.equal(old[0].id, 'bing-star');
  assert.ok(extractFn('readGoalsFromPage').includes("d.querySelector('#streaks') && d.querySelector('#dailyset')"), 'the 2026 dashboard check is in readGoalsFromPage');
});

test('2.83.0: readRewardsFromPage drops activity names that are already goals', () => {
  const code = [
    'const onRewardsHost = () => true;',
    'const location = { hostname: "rewards.bing.com" };',
    'const document = deps.doc;',
    'const parseRewardsText = () => ({ points: 11453, today: 412, activities: ["Explore on Bing", "Level up activities"] });',
    'const toInt = (t) => { const n = parseInt(String(t == null ? "" : t).replace(/,/g, ""), 10); return Number.isFinite(n) ? n : null; };',
    'const readPointsByLabel = () => null;',
    'const LBL_AVAILABLE = "available"; const LBL_TODAY = "today";',
    'const readSearchCounter = () => null;',
    'const parsePointsCounters = () => ({});',
    'const parseStreaksRsc = () => [];',
    'const readOffers = () => null;',
    'const readGoalsFromPage = () => deps.goals;',
    'const readClaimableFromPage = () => null;',
    extractFn('readRewardsFromPage'),
    'return readRewardsFromPage;'
  ].join('\n');
  const run = (goals) => new Function('deps', code)({ doc: { body: { innerText: 'Available points 11,453' }, querySelector: () => null, documentElement: { innerHTML: '' } }, goals })();
  const covered = run([
    { id: 'earn-level-up-activities', title: 'Level up activities', group: 'Level up' },
    { id: 'earn-bank-smarter-10', title: 'Bank smarter', group: 'Explore on Bing' }
  ]);
  assert.deepEqual(covered.activities, [], 'both activity names are goals on the page');
  const partial = run([{ id: 'earn-bank-smarter-10', title: 'Bank smarter', group: 'Explore on Bing' }]);
  assert.deepEqual(partial.activities, ['Level up activities'], 'only the covered name is dropped');
  const groupOnly = run([{ id: 'earn-complete-the-daily-set', title: 'Complete the Daily Set for 7 days in a row', group: 'Level up' }]);
  assert.deepEqual(groupOnly.activities, ['Explore on Bing'], 'the Level up group covers "Level up activities"');
  const none = run([]);
  assert.deepEqual(none.activities, ['Explore on Bing', 'Level up activities'], 'no page goals: the parsed activities stay');
  assert.equal(covered.points, 11453);
});

test('2.83.0: version pins', () => {
  assert.match(source, /@version\s+2\.83\.0/);
  assert.match(source, /const VERSION = '2\.83\.0';/);
});
