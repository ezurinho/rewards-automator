'use strict';

// 2.91.0 checks (no browser, no network):
// 1) readEarnGoals keeps the quest id from the card link (/earn/quest/<id>);
// 2) goalsForDisplay shows a quest as waiting (with the next look time) when
//    the punch card wait is still in the future, and a waiting quest is not
//    work left today;
// 3) punchWaitNow keeps only the waits still in the future, per Bing day;
// 4) the app quest wait is saved per Bing day: a page reload does not read
//    the app quest page again while it waits, and a done step clears it;
// 5) a quest step title comes from the ariaLabel ("Search on Bing, Love it
//    live? ..." -> "Love it live? ...");
// 6) version pins and wiring.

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

// ---- tiny DOM stub for readEarnGoals ---------------------------------------
const matchOne = (el, sel) => {
  if (!el || !el.tag) return false;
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

const earnDom = () => {
  const doc = new El('body');
  const quests = new El('section', { id: 'quests' }).add(
    new El('a', { cls: 'group/ctrl cursor-pointer', attrs: { href: '/earn/quest/WW_pcparent_DiscordNitro3M_punchcard' } }).add(
      new El('h3', { cls: 'text-globalBody2Strong', text: "It's on us: 3-month trial of Discord Nitro" }),
      new El('div', { cls: 'line-clamp-2 text-metadata', text: '2/4 tasks' })
    ),
    new El('a', { cls: 'group/ctrl cursor-pointer', attrs: { href: '/earn/quest/ENWW_pcparent_FY27_BingMonthlyPC_Dec_punchcard' } }).add(
      new El('h3', { cls: 'text-globalBody2Strong', text: 'December trends to explore' }),
      new El('p', { cls: 'text-metadata', text: '50' }),
      new El('div', { cls: 'line-clamp-2 text-metadata', text: '1/5 tasks' })
    ),
    new El('a', { cls: 'group/ctrl cursor-pointer', attrs: { href: '/earn/quest/ENstar_pcparent_FY26_WSB_Dec_punchcard' } }).add(
      new El('h3', { cls: 'text-globalBody2Strong', text: 'Get 100 points. Use the search box' }),
      new El('p', { cls: 'text-metadata', text: '100' }),
      new El('div', { cls: 'line-clamp-2 text-metadata', text: '4/4 tasks' })
    )
  );
  const more = new El('section', { id: 'moreactivities' }).add(
    new El('a', { cls: 'group/ctrl cursor-pointer' }).add(
      new El('p', { cls: 'line-clamp-3 text-globalBody2Strong', text: 'The roots of hip hop' }),
      new El('p', { cls: 'text-metadata', text: '+15' })
    )
  );
  doc.add(quests, more);
  return doc;
};

const readEarnGoalsFn = () => {
  const code = [
    'const EARN_SECTIONS = ' + source.match(/const EARN_SECTIONS = \[[\s\S]*?\];/)[0].replace('const EARN_SECTIONS = ', '') + ';',
    extractFn('earnCardHva'),
    extractFn('earnCardTitle'),
    extractFn('earnCardPoints'),
    extractFn('earnSectionProgress'),
    extractFn('readEarnGoals'),
    'return readEarnGoals;'
  ].join('\n');
  return new Function(code)();
};

test('2.91.0: readEarnGoals keeps the quest id from the card link', () => {
  const goals = readEarnGoalsFn()(earnDom());
  const nitro = goals.find((g) => /Discord Nitro/.test(g.title));
  assert.ok(nitro, 'the Nitro quest goal is read');
  assert.equal(nitro.offerId, 'WW_pcparent_DiscordNitro3M_punchcard', 'the quest id comes from the card link');
  assert.equal(nitro.status, 'pending');
  const monthly = goals.find((g) => /December trends/.test(g.title));
  assert.equal(monthly.offerId, 'ENWW_pcparent_FY27_BingMonthlyPC_Dec_punchcard');
  assert.equal(monthly.points, 50);
  const hip = goals.find((g) => /roots of hip hop/.test(g.title));
  assert.equal(hip.offerId, undefined, 'a Keep earning card has no quest id');
});

test('2.91.0: goalsForDisplay shows a waiting quest with its next look time', () => {
  const code = [
    'const POINTS_PER_SEARCH = 5;',
    extractFn('fmtPts'),
    extractFn('pointsPerSearchOf'),
    extractFn('searchesLeft'),
    extractFn('goalsForDisplay'),
    extractFn('dayWorkLeft'),
    'return { goalsForDisplay: goalsForDisplay, dayWorkLeft: dayWorkLeft };'
  ].join('\n');
  const fns = new Function(code)();
  const until = 1798050000000;
  const st = {
    desktop: 200, desktopMax: 200, dailySetDone: 3, dailySetMax: 3, claimable: 0,
    goals: [
      { id: 'earn-it-s-on-us-3-month-trial-of-discord-nitro', title: "It's on us: 3-month trial of Discord Nitro", points: null, progress: { done: 2, max: 4 }, status: 'pending', group: 'Quests', offerId: 'WW_pcparent_DiscordNitro3M_punchcard' },
      { id: 'earn-december-trends-to-explore', title: 'December trends to explore', points: 50, progress: { done: 1, max: 5 }, status: 'pending', group: 'Quests', offerId: 'ENWW_pcparent_FY27_BingMonthlyPC_Dec_punchcard' },
      { id: 'earn-get-100-points', title: 'Get 100 points. Use the search box', points: 100, progress: { done: 4, max: 4 }, status: 'done', group: 'Quests', offerId: 'ENstar_pcparent_FY26_WSB_Dec_punchcard' }
    ],
    punchWait: { WW_pcparent_DiscordNitro3M_punchcard: until, ENstar_pcparent_FY26_WSB_Dec_punchcard: until }
  };
  const list = fns.goalsForDisplay(st);
  const nitro = list.find((g) => /Discord Nitro/.test(g.title));
  assert.equal(nitro.status, 'waiting', 'a quest with a future wait shows as waiting');
  assert.equal(nitro.waitAt, until, 'the next look time is kept');
  assert.equal(nitro.offerId, 'WW_pcparent_DiscordNitro3M_punchcard');
  const monthly = list.find((g) => /December trends/.test(g.title));
  assert.equal(monthly.status, 'pending', 'a quest with no wait stays pending');
  assert.equal(monthly.waitAt, undefined);
  const done = list.find((g) => /Get 100 points/.test(g.title));
  assert.equal(done.status, 'done', 'a done quest stays done');
  assert.equal(done.waitAt, undefined);
  const left = fns.dayWorkLeft(st);
  assert.equal(left.any, false, 'a waiting quest is not work left today');
  const noWait = fns.goalsForDisplay(Object.assign({}, st, { punchWait: null }));
  assert.equal(noWait.find((g) => /Discord Nitro/.test(g.title)).status, 'pending', 'no wait map: pending again');
});

test('2.91.0: punchWaitNow keeps only the waits still in the future', () => {
  const clock = makeClock(1798040000000);
  const store = {};
  store.ra_punch_wait_v1 = JSON.stringify({ day: '2026-12-23', at: { a: clock.Date.now() + 60000, b: clock.Date.now() - 60000 } });
  const code = [
    'const PUNCH_WAIT_KEY = "ra_punch_wait_v1";',
    'const GM_getValue = deps.get;',
    'const dailyDayKey = () => deps.day || "2026-12-23";',
    extractFn('readPunchWait'),
    extractFn('punchWaitNow'),
    'return { punchWaitNow: punchWaitNow };'
  ].join('\n');
  const fns = new Function('deps', 'Date', code)({ get: (k, d) => (k in store ? store[k] : d), day: '2026-12-23' }, clock.Date);
  const now = fns.punchWaitNow();
  assert.deepEqual(Object.keys(now), ['a'], 'only the future wait is kept');
  assert.equal(now.a, clock.Date.now() + 60000);
  clock.add(2 * 60000);
  assert.deepEqual(fns.punchWaitNow(), {}, 'after the wait it is gone');
  store.ra_punch_wait_v1 = JSON.stringify({ day: '2026-12-22', at: { a: clock.Date.now() + 60000 } });
  assert.deepEqual(fns.punchWaitNow(), {}, 'a wait from another Bing day is ignored');
});

const APP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) MSRewards/Desktop/1.4.56';
const PARENT = 'WW_pcparent_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard';
const esc = (obj) => JSON.stringify(obj).replace(/"/g, '\\"');
const kidsHtml = (objs) => '<script>self.__next_f.push([1,"' + objs.map(esc).join(' ') + '"])</script>';
const thu = {
  ariaLabel: '10 points, Secrets of the Arctic',
  hash: hashOf('e'),
  href: 'https://www.bing.com/search?q=Arctic+Ocean+life+cycle&form=ML2Y2H',
  edgeAction: '$undefined',
  isCompleted: false,
  isLocked: false,
  linkText: '10 points',
  offerId: 'WW_pcchild6_urlreward_Thursday_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard'
};
const fri = {
  ariaLabel: '10 points, A new lunch favorite',
  hash: hashOf('f'),
  href: 'https://www.bing.com/search?q=authentic+caprese+salad+recipe&form=ML2Y2H',
  edgeAction: '$undefined',
  isCompleted: false,
  isLocked: true,
  linkText: '10 points',
  offerId: 'WW_pcchild7_urlreward_Friday_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard'
};
const earnHtml = '<a href="/earn/quest/' + PARENT + '">Weekly</a><script src="/_next/static/chunks/main-abc.js?dpl=20261218-3"></script>';

const appQuestFns = (deps) => {
  const code = [
    "const APP_QUEST_UA = '" + APP_UA + "';",
    "const APP_QUEST_TRIED_KEY = 'ra_appquest_tried_v1';",
    "const APP_QUEST_WAIT_KEY = 'ra_appquest_wait_v1';",
    'const APP_QUEST_WAIT_MS = 15 * 60000;',
    'let appQuestBusy = false;',
    'let appQuestNextAt = 0;',
    extractFn('appQuestHeaders'),
    extractFn('gmRequestText'),
    extractFn('appQuestParentIds'),
    extractFn('appQuestDeployId'),
    extractFn('appQuestEarnTree'),
    extractFn('appQuestKids'),
    extractFn('readAppQuestWait'),
    extractFn('writeAppQuestWait'),
    extractFn('readTriedIds'),
    extractFn('writeTriedIds'),
    extractFn('completeAppQuest'),
    'return { completeAppQuest: completeAppQuest };'
  ].join('\n');
  const names = ['window', 'document', 'onDashboardPage', 'discoverReportAction', 'dailyDayKey', 'GM_getValue', 'GM_setValue', 'GM_xmlhttpRequest', 'flashStatus', 'save', 'render', 'setTimeout', 'Date'];
  return new Function(...names, code)(...names.map((n) => deps[n]));
};

const makeAppRun = (replies, store, clock) => {
  const calls = [];
  const flashes = [];
  const fns = appQuestFns({
    window: { document: {} },
    document: {},
    onDashboardPage: () => true,
    discoverReportAction: async () => 'a'.repeat(40),
    dailyDayKey: () => '2026-12-23',
    GM_getValue: (k, d) => (k in store ? store[k] : d),
    GM_setValue: (k, v) => { store[k] = v; },
    GM_xmlhttpRequest: (o) => {
      const method = o.method || 'GET';
      calls.push({ method: method, url: o.url, headers: o.headers || {}, data: o.data || '' });
      const text = replies(method, o.url);
      if (text == null) { if (o.onerror) o.onerror({}); return; }
      o.onload({ status: 200, responseText: text });
    },
    flashStatus: (t) => flashes.push(t),
    save: () => {},
    render: () => {},
    setTimeout: (fn) => { fn(); return 0; },
    Date: clock.Date
  });
  return { fns: fns, calls: calls, flashes: flashes };
};

test('2.91.0: the app quest wait is saved per Bing day and cleared when a step is done', async () => {
  const clock = makeClock(1798040000000);
  const store = {};
  let open = false;
  let posted = false;
  const replies = (method, url) => {
    if (url.includes('/earn/quest/')) return kidsHtml(open && !posted ? [thu, fri] : [fri]);
    if (url === 'https://rewards.bing.com/earn') {
      if (method === 'POST') { posted = true; return '1:true\n'; }
      return earnHtml;
    }
    if (url.includes('/rewardsapp/')) return 'ok';
    return '';
  };
  const run = makeAppRun(replies, store, clock);
  const first = await run.fns.completeAppQuest({ document: {}, location: { origin: 'https://rewards.bing.com' } });
  assert.equal(first, false, 'no open step: nothing done');
  assert.equal(run.calls.filter((c) => c.url.includes('/earn/quest/')).length, 1, 'the quest page is read once');
  const wait = JSON.parse(store.ra_appquest_wait_v1);
  assert.equal(wait.day, '2026-12-23');
  assert.equal(wait.at, clock.Date.now() + 15 * 60000, 'the wait is saved for 15 minutes');
  // a page reload: a new script instance with the same store
  const run2 = makeAppRun(replies, store, clock);
  const second = await run2.fns.completeAppQuest({ document: {}, location: { origin: 'https://rewards.bing.com' } });
  assert.equal(second, false);
  assert.equal(run2.calls.length, 0, 'while it waits the app quest page is not read again after a reload');
  clock.add(16 * 60000);
  open = true;
  const run3 = makeAppRun(replies, store, clock);
  const third = await run3.fns.completeAppQuest({ document: {}, location: { origin: 'https://rewards.bing.com' } });
  assert.equal(third, true, 'after the wait the open step is done');
  assert.deepEqual(run3.flashes, ['App quest step done: Secrets of the Arctic (+10 pts)']);
  assert.equal(JSON.parse(store.ra_appquest_wait_v1).at, 0, 'the wait is cleared when the step is done');
  assert.ok(JSON.parse(store.ra_appquest_tried_v1).ids.includes('parent:' + PARENT));
});

test('2.91.0: an app quest wait from another Bing day is ignored', async () => {
  const clock = makeClock(1798040000000);
  const store = { ra_appquest_wait_v1: JSON.stringify({ day: '2026-12-22', at: clock.Date.now() + 60 * 60000 }) };
  const replies = (method, url) => {
    if (url.includes('/earn/quest/')) return kidsHtml([fri]);
    if (url === 'https://rewards.bing.com/earn') return earnHtml;
    return '';
  };
  const run = makeAppRun(replies, store, clock);
  await run.fns.completeAppQuest({ document: {}, location: { origin: 'https://rewards.bing.com' } });
  assert.equal(run.calls.filter((c) => c.url.includes('/earn/quest/')).length, 1, 'yesterday wait does not stop today look');
  const wait = JSON.parse(store.ra_appquest_wait_v1);
  assert.equal(wait.day, '2026-12-23');
  assert.equal(wait.at, clock.Date.now() + 15 * 60000, 'the wait is set for today');
});

test('2.91.0: a quest step title comes from the ariaLabel', () => {
  const code = [
    'const PUNCH_MAX_CHILDREN = 4;',
    extractFn('flightText'),
    extractFn('normalizeOfferDate'),
    extractFn('parseOffersRsc'),
    extractFn('punchChildBlocked'),
    extractFn('stepTitle'),
    extractFn('pickPunchChildren'),
    'return { parseOffersRsc: parseOffersRsc, pickPunchChildren: pickPunchChildren, stepTitle: stepTitle };'
  ].join('\n');
  const fns = new Function('normalizeOfferDate', code)(() => '');
  const html = flightHtml({
    a: { ariaLabel: 'Search on Bing, Love it live? Get tickets in time...', hash: hashOf('1'), href: 'https://www.bing.com?form=ML2X8X', isCompleted: false, isLocked: false, linkText: 'Search on Bing', offerId: 'WW_evergreen_pcchild2_Spotify_punchcard' },
    b: { ariaLabel: 'Watch on YouTube, Stay tapped in to Microsoft Rewards', hash: hashOf('2'), href: 'https://www.youtube.com/@microsoftrewards', isCompleted: false, isLocked: false, linkText: 'Watch on YouTube', offerId: 'WW_evergreen_pcchild7_Spotify_punchcard' }
  });
  const offers = fns.parseOffersRsc(html);
  assert.equal(offers.length, 2);
  assert.equal(offers[0].title, 'Search on Bing, Love it live? Get tickets in time...', 'the step title comes from the ariaLabel');
  assert.equal(fns.stepTitle(offers[0].title), 'Love it live? Get tickets in time...', 'the part after the first comma is the step name');
  assert.equal(fns.stepTitle('December trends to explore'), 'December trends to explore', 'a title with no comma stays');
  const picked = fns.pickPunchChildren(offers, { offerId: 'WW_evergreen_pcparent_Spotify_punchcard', children: [] }, []);
  assert.equal(picked.length, 2);
  assert.equal(picked[0].title, 'Love it live? Get tickets in time...');
  assert.equal(picked[1].title, 'Stay tapped in to Microsoft Rewards');
});

test('2.91.0: version pins and wiring', () => {
  assert.match(source, /@version\s+2\.91\.0/);
  assert.match(source, /const VERSION = '2\.91\.0';/);
  assert.match(source, /const APP_QUEST_WAIT_KEY = 'ra_appquest_wait_v1';/);
  assert.match(source, /function readAppQuestWait\(day\)/);
  assert.match(source, /function writeAppQuestWait\(at, day\)/);
  assert.match(source, /const waitAt = readAppQuestWait\(\);/);
  assert.match(source, /if \(waitAt > now\) \{ appQuestNextAt = waitAt; return false; \}/);
  assert.match(source, /if \(done > 0\) \{ appQuestNextAt = 0; writeAppQuestWait\(0\); save\(\); render\(\); \}/);
  assert.match(source, /function punchWaitNow\(now\)/);
  assert.match(source, /try \{ stats\.punchWait = punchWaitNow\(\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
  assert.match(source, /if \(g\.status === 'waiting'\) meta\.push\('waiting' \+ \(g\.waitAt \? ' · next look ' \+ formatTime\(g\.waitAt\) : ''\)\);/);
  assert.match(source, /const qm = \/\\\/earn\\\/quest\\\/\(\[A-Za-z0-9_%\.\-\]\+\)\/\.exec\(href\);/);
  assert.match(source, /if \(offerId\) goal\.offerId = offerId;/);
  assert.match(source, /if \(g\.offerId\) o\.offerId = String\(g\.offerId\);/);
  assert.match(source, /if \(at > 0\) \{ g\.status = 'waiting'; g\.waitAt = at; \}/);
  assert.match(source, /title: String\(obj\.title \|\| obj\.name \|\| obj\.ariaLabel \|\| ''\)\.slice\(0, 120\),/);
  assert.match(source, /function stepTitle\(t\)/);
});
