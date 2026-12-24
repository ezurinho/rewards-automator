'use strict';

// 2.92.0 checks (no browser, no network):
// 1) the punch card pass cap counts the cards that need a look, not the list
//    index: a tried or waiting card no longer uses a slot, so the quests
//    after the first four are reached too;
// 2) a punch card or quest with nothing open waits 30 minutes and is looked
//    at again (the steps unlock 24 hours after the step before), instead of
//    being skipped for the whole day;
// 3) the wait is per Bing day and is cleared when the card is looked at
//    again;
// 4) version pins and wiring.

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

const hashOf = (c) => c.repeat(64);
const flightHtml = (objs) => '<script>self.__next_f.push([1,' + JSON.stringify(JSON.stringify(objs)) + '])</script>';

const makeClock = (start) => {
  const RealDate = Date;
  let now = start;
  class FakeDate extends RealDate {
    constructor(...args) { if (args.length) super(...args); else super(now); }
    static now() { return now; }
  }
  return { Date: FakeDate, set: (t) => { now = t; }, add: (ms) => { now += ms; } };
};

const punchScope = (deps) => {
  const code = [
    'let punchBusy = false;',
    'let reportActionStale = false;',
    'let reportActionAnswered = false;',
    'const stats = { punchCards: deps.cards };',
    'const PUNCH_TRIED_KEY = "ra_punch_tried_v1";',
    'const PUNCH_WAIT_KEY = "ra_punch_wait_v1";',
    'const PUNCH_WAIT_MS = 30 * 60000;',
    'const PUNCH_MAX_PARENTS = 4;',
    'const PUNCH_MAX_CHILDREN = 4;',
    'const GM_getValue = deps.get;',
    'const GM_setValue = deps.set;',
    'const onDashboardPage = () => true;',
    'const dailyDayKey = () => deps.day || "2026-12-23";',
    'const discoverReportAction = async () => "act1";',
    'const flashStatus = (t) => deps.flash(t);',
    'const save = () => {};',
    'const render = () => {};',
    'const setTimeout = (fn) => fn();',
    extractFn('actionStaleResponse'),
    extractFn('flightText'),
    extractFn('normalizeOfferDate'),
    extractFn('parseOffersRsc'),
    extractFn('punchChildBlocked'),
    extractFn('stepTitle'),
    extractFn('pickPunchChildren'),
    extractFn('questRouterStateTree'),
    extractFn('readTriedIds'),
    extractFn('writeTriedIds'),
    extractFn('readPunchWait'),
    extractFn('writePunchWait'),
    extractFn('reportPunchChildAction'),
    extractFn('fetchQuestOffers'),
    extractFn('completePunchCardsRsc'),
    'return { completePunchCardsRsc: completePunchCardsRsc };'
  ].join('\n');
  return new Function('deps', 'Date', code)(deps, deps.Date || Date);
};

const makeWin = (calls, htmlFor) => ({
  document: {},
  location: { origin: 'https://rewards.bing.com' },
  fetch: async (url, opts) => {
    if (opts && opts.method === 'POST') {
      calls.posts.push({ url: url, body: JSON.parse(opts.body) });
      return { ok: true, text: async () => '1:true\n' };
    }
    calls.gets.push(url);
    return { ok: true, text: async () => htmlFor(url) };
  }
});

test('2.92.0: the pass cap counts the cards that need a look, so the quests after the first four are reached', async () => {
  const store = {};
  const flashes = [];
  const calls = { gets: [], posts: [] };
  const cards = [];
  for (let i = 1; i <= 2; i += 1) {
    cards.push({ offerId: 'ENWW_pcparent_Points' + i + '_punchcard', title: 'Point card ' + i, points: 50, progress: 0, complete: false, locked: false, children: [] });
  }
  for (let i = 1; i <= 6; i += 1) {
    cards.push({ offerId: 'WW_pcparent_Quest' + i + '_punchcard', title: 'Quest ' + i, points: 0, progress: 0, complete: false, locked: false, children: [] });
  }
  const openHtml = (parentId) => flightHtml({ a: { offerId: parentId.replace('pcparent', 'pcchild1_urlreward'), hash: hashOf('a'), isCompleted: false, isLocked: false } });
  const scope = punchScope({
    cards: cards,
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; },
    flash: (t) => flashes.push(t)
  });
  const win = makeWin(calls, (url) => {
    const parentId = decodeURIComponent(String(url).split('/earn/quest/')[1] || '');
    // the quest page after the action: the step is gone
    if (calls.posts.some((p) => p.url === url)) return flightHtml({ b: { offerId: 'WW_pcchild9_urlreward_Other_punchcard', hash: hashOf('b'), isCompleted: false, isLocked: true } });
    return openHtml(parentId);
  });
  const first = await scope.completePunchCardsRsc(win);
  assert.equal(first, true);
  assert.equal(calls.posts.length, 4, 'the first pass looks at 4 cards: 2 point cards and 2 quests');
  assert.deepEqual(calls.posts.map((p) => p.body[2].offerid), [
    'ENWW_pcchild1_urlreward_Points1_punchcard',
    'ENWW_pcchild1_urlreward_Points2_punchcard',
    'WW_pcchild1_urlreward_Quest1_punchcard',
    'WW_pcchild1_urlreward_Quest2_punchcard'
  ]);
  assert.equal(flashes.length, 4);
  const tried = JSON.parse(store.ra_punch_tried_v1).ids;
  assert.ok(tried.includes('parent:ENWW_pcparent_Points1_punchcard') && tried.includes('parent:WW_pcparent_Quest2_punchcard'));
  calls.posts.length = 0;
  calls.gets.length = 0;
  flashes.length = 0;
  const second = await scope.completePunchCardsRsc(win);
  assert.equal(second, true, 'the second pass reaches the other 4 quests');
  assert.equal(calls.posts.length, 4);
  assert.deepEqual(calls.posts.map((p) => p.body[2].offerid), [
    'WW_pcchild1_urlreward_Quest3_punchcard',
    'WW_pcchild1_urlreward_Quest4_punchcard',
    'WW_pcchild1_urlreward_Quest5_punchcard',
    'WW_pcchild1_urlreward_Quest6_punchcard'
  ]);
  assert.deepEqual(flashes, ['Quest step done: Quest 3', 'Quest step done: Quest 4', 'Quest step done: Quest 5', 'Quest step done: Quest 6']);
  calls.posts.length = 0;
  calls.gets.length = 0;
  const third = await scope.completePunchCardsRsc(win);
  assert.equal(third, false, 'every card is tried: nothing left to look at');
  assert.equal(calls.gets.length, 0);
});

test('2.92.0: a card with nothing open waits 30 minutes and is looked at again', async () => {
  const clock = makeClock(1798040000000);
  const store = {};
  const flashes = [];
  const calls = { gets: [], posts: [] };
  const parentId = 'ENWW_pcparent_FY27_BingMonthlyPC_Dec_punchcard';
  let open = false;
  const scope = punchScope({
    cards: [{ offerId: parentId, title: 'December trends to explore', points: 50, progress: 1, complete: false, locked: false, children: [] }],
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; },
    flash: (t) => flashes.push(t),
    Date: clock.Date
  });
  const win = makeWin(calls, () => flightHtml({
    a: { offerId: 'ENWW_pcchild2_urlreward_FY27_BingMonthlyPC_Dec_punchcard', hash: hashOf('c'), isCompleted: false, isLocked: !open }
  }));
  const first = await scope.completePunchCardsRsc(win);
  assert.equal(first, false);
  assert.equal(calls.posts.length, 0, 'a locked step is not posted');
  assert.equal(calls.gets.length, 1);
  assert.equal(store.ra_punch_tried_v1, undefined, 'the card is not marked tried for the day');
  const wait = JSON.parse(store.ra_punch_wait_v1);
  assert.equal(wait.day, '2026-12-23');
  assert.equal(wait.at[parentId], clock.Date.now() + 30 * 60000, 'the card waits 30 minutes');
  const again = await scope.completePunchCardsRsc(win);
  assert.equal(again, false);
  assert.equal(calls.gets.length, 1, 'while it waits the quest page is not read again');
  clock.add(29 * 60000);
  await scope.completePunchCardsRsc(win);
  assert.equal(calls.gets.length, 1, 'still waiting at 29 minutes');
  clock.add(2 * 60000);
  open = true;
  const later = await scope.completePunchCardsRsc(win);
  assert.equal(later, true, 'after 30 minutes the card is looked at again and the open step is done');
  assert.equal(calls.gets.length, 2, 'the quest page is read again after the wait');
  assert.equal(calls.posts.length, 1);
  assert.equal(calls.posts[0].body[2].offerid, 'ENWW_pcchild2_urlreward_FY27_BingMonthlyPC_Dec_punchcard');
  assert.deepEqual(flashes, ['Punch card step done: December trends to explore']);
  const after = JSON.parse(store.ra_punch_wait_v1);
  assert.equal(after.at[parentId], undefined, 'the wait entry is cleared when the card is looked at again');
  assert.ok(JSON.parse(store.ra_punch_tried_v1).ids.includes('parent:' + parentId), 'the card is tried for the day after the step');
});

test('2.92.0: a wait from another Bing day is ignored', async () => {
  const clock = makeClock(1798040000000);
  const store = {};
  const calls = { gets: [], posts: [] };
  const parentId = 'WW_pcparent_Quest1_punchcard';
  store.ra_punch_wait_v1 = JSON.stringify({ day: '2026-12-22', at: { [parentId]: clock.Date.now() + 60 * 60000 } });
  const scope = punchScope({
    cards: [{ offerId: parentId, title: 'Quest 1', points: 0, progress: 0, complete: false, locked: false, children: [] }],
    get: (k, d) => (k in store ? store[k] : d),
    set: (k, v) => { store[k] = v; },
    flash: () => {},
    Date: clock.Date
  });
  const win = makeWin(calls, () => flightHtml({
    a: { offerId: 'WW_pcchild1_urlreward_Quest1_punchcard', hash: hashOf('d'), isCompleted: false, isLocked: true }
  }));
  await scope.completePunchCardsRsc(win);
  assert.equal(calls.gets.length, 1, 'yesterday wait does not stop today look');
  const wait = JSON.parse(store.ra_punch_wait_v1);
  assert.equal(wait.day, '2026-12-23');
  assert.equal(wait.at[parentId], clock.Date.now() + 30 * 60000, 'the wait is set for today');
});

test('2.92.0: version pins and wiring', () => {
  assert.match(source, /@version\s+2\.92\.0/);
  assert.match(source, /const VERSION = '2\.92\.0';/);
  assert.match(source, /const PUNCH_WAIT_KEY = 'ra_punch_wait_v1';/);
  assert.match(source, /const PUNCH_WAIT_MS = 30 \* 60000;/);
  assert.match(source, /function readPunchWait\(day\)/);
  assert.match(source, /function writePunchWait\(at, day\)/);
  assert.match(source, /for \(let i = 0; i < cards\.length && looked < PUNCH_MAX_PARENTS; i \+= 1\) \{/);
  assert.match(source, /looked \+= 1;/);
  assert.match(source, /if \(Number\(waitAt\[card\.offerId\]\) > Date\.now\(\)\) continue;/);
  assert.match(source, /waitAt\[card\.offerId\] = Date\.now\(\) \+ PUNCH_WAIT_MS;/);
  assert.match(source, /if \(waitDirty\) writePunchWait\(waitAt\);/);
});
