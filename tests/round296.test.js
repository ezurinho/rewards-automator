'use strict';

// 2.96.0 checks (no browser, no network):
// 1) todayPlanPoints reads the points each task still gives today from live
//    numbers only (searches, Daily set, More activities, punch cards, Explore
//    on Bing, Keep earning, claim, Read to earn);
// 2) planByPoints sorts biggest points first and keeps the order of the tasks
//    with no live points;
// 3) todayPlan shows the points of every task, sorts by points, adds Read to
//    earn, keeps the top 4 goals by points and joins the points in the text;
// 4) paintTodayPlan draws the points badge, the data-pts mark and the title;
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
const SEARCH_LEFT = 'const searchPointsLeft = (st) => { let pts = 0; let known = false; if (st && st.desktop != null && st.desktopMax != null) { pts += Math.max(0, Number(st.desktopMax) - Number(st.desktop)); known = true; } if (st && st.mobile != null && st.mobileMax != null) { pts += Math.max(0, Number(st.mobileMax) - Number(st.mobile)); known = true; } return known && Number.isFinite(pts) ? pts : null; };';
const SEARCHES = 'const searchesLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Math.round((Number(st.desktopMax) - Number(st.desktop)) / 5)) : null);';
const GOALS = 'const goalsForDisplay = (s) => (Array.isArray(s && s.goals) ? s.goals : []).map((g) => Object.assign({ group: "" }, g));';
const BONUS_BASE = 'const bonusOfferBase = (o) => !!o && o.promotionType === "urlreward";';

test('2.96.0: todayPlanPoints reads the points each task still gives today', () => {
  const code = [
    SEARCH_LEFT,
    BONUS_BASE,
    extractFn('todayPlanPoints'),
    'return { todayPlanPoints: todayPlanPoints };'
  ].join('\n');
  const fns = new Function(code)();
  const empty = fns.todayPlanPoints({});
  assert.deepEqual(empty, { searches: null, dailySet: null, bonus: null, punch: null, explore: null, keep: null, claim: null, read: null }, 'no live numbers: every task is null');
  assert.deepEqual(fns.todayPlanPoints(null), empty, 'null stats: every task is null');
  const full = fns.todayPlanPoints({
    desktop: 10, desktopMax: 200, mobile: 0, mobileMax: 50,
    dailySetPointsLeft: 40,
    bonusOffers: [
      { offerId: 'a', promotionType: 'urlreward', points: 10, complete: false },
      { offerId: 'b', promotionType: 'urlreward', points: 5, complete: true },
      { offerId: 'c', promotionType: 'other', points: 50, complete: false }
    ],
    punchCards: [
      { points: 50, complete: false, locked: false },
      { points: 100, complete: false, locked: true },
      { points: 10, complete: true, locked: false }
    ],
    exploreCards: [
      { points: 10, complete: false, unlocked: true },
      { points: 10, complete: false, unlocked: false },
      { points: 10, complete: true, unlocked: true },
      { points: 10, complete: false }
    ],
    moreOffers: [{ points: 15, complete: false }, { points: 5, complete: true }],
    claimable: 423,
    dapi: { read: { max: 30, done: 12 } }
  });
  assert.equal(full.searches, 240, 'desktop and mobile search points left');
  assert.equal(full.dailySet, 40, 'the Daily set points left from the flyout');
  assert.equal(full.bonus, 10, 'only open More activities with a real offer');
  assert.equal(full.punch, 50, 'only open punch cards that are not locked');
  assert.equal(full.explore, 20, 'only open Explore cards that are not locked');
  assert.equal(full.keep, 15, 'only open Keep earning cards');
  assert.equal(full.claim, 423, 'the ready-to-claim points');
  assert.equal(full.read, 18, 'the Read to earn points left');
  const cards = fns.todayPlanPoints({ dailySetCards: [{ points: 10, done: false }, { points: 30, done: false }, { points: 10, done: true }] });
  assert.equal(cards.dailySet, 40, 'no flyout points: the open Daily set cards add up');
  assert.equal(fns.todayPlanPoints({ dailySetCards: [{ points: 10, done: true }] }).dailySet, null, 'all Daily set cards done: no points');
  assert.equal(fns.todayPlanPoints({ dailySetPointsLeft: 0, dailySetCards: [{ points: 10, done: false }] }).dailySet, null, 'the flyout says zero: no points');
  assert.equal(fns.todayPlanPoints({ claimable: 0 }).claim, null, 'nothing to claim: no points');
  assert.equal(fns.todayPlanPoints({ dapi: { read: { max: 30, done: 30 } } }).read, null, 'Read to earn done: no points');
  assert.equal(fns.todayPlanPoints({ dapi: { read: { max: 0, done: 0 } } }).read, null, 'no Read to earn task: no points');
  const bad = fns.todayPlanPoints({ desktop: 'x', desktopMax: 200, claimable: 'abc', bonusOffers: [{ offerId: 'a', promotionType: 'urlreward', points: 'abc', complete: false }], exploreCards: [{ points: -5, complete: false }] });
  assert.equal(bad.searches, null, 'bad search numbers: null');
  assert.equal(bad.claim, null, 'bad claim number: null');
  assert.equal(bad.bonus, null, 'bad offer points: null');
  assert.equal(bad.explore, null, 'negative card points: null');
});

test('2.96.0: planByPoints sorts biggest points first and keeps the order of the rest', () => {
  const fns = new Function(extractFn('planByPoints') + '\nreturn { planByPoints: planByPoints };')();
  const items = [
    { key: 'a', pts: 10 },
    { key: 'b', pts: null },
    { key: 'c', pts: 423 },
    { key: 'd', pts: 190 },
    { key: 'e', pts: null }
  ];
  assert.deepEqual(fns.planByPoints(items).map((it) => it.key), ['c', 'd', 'a', 'b', 'e'], 'biggest points first, the rest keep their order');
  assert.deepEqual(fns.planByPoints([{ key: 'x', pts: 0 }, { key: 'y', pts: -5 }, { key: 'z', pts: 5 }]).map((it) => it.key), ['z', 'x', 'y'], 'zero and negative points count as no points');
  assert.deepEqual(fns.planByPoints([]), [], 'no items: empty list');
  assert.deepEqual(fns.planByPoints(null), [], 'bad input: empty list');
  assert.deepEqual(items.map((it) => it.key), ['a', 'b', 'c', 'd', 'e'], 'the input list is not changed');
});

test('2.96.0: todayPlan shows the points of every task and sorts by points', () => {
  const code = [
    FMT,
    SEARCHES,
    SEARCH_LEFT,
    GOALS,
    BONUS_BASE,
    extractFn('todayPlanPoints'),
    extractFn('planByPoints'),
    extractFn('todayPlan'),
    'return { todayPlan: todayPlan };'
  ].join('\n');
  const fns = new Function(code)();
  const st = {
    points: 9346, desktop: 10, desktopMax: 200, dailySetDone: 0, dailySetMax: 3, dailySetPointsLeft: 40, claimable: 423,
    exploreCards: [{ complete: false, unlocked: true, points: 10 }, { complete: false, unlocked: true, points: 10 }, { complete: false, unlocked: true, points: 10 }, { complete: false, unlocked: true, points: 10 }],
    dapi: { read: { max: 30, done: 12 } },
    goals: [
      { id: 'bing-star', title: 'Bing Star', status: 'pending', points: 50 },
      { id: 'monthly-level-up', title: 'Monthly level-up', status: 'pending' },
      { id: 'default-search', title: 'Default search', status: 'pending', points: 100 },
      { id: 'explore-bing', title: 'Explore on Bing', status: 'pending', group: 'Explore on Bing' },
      { id: 'done-one', title: 'Done one', status: 'done', points: 999 }
    ]
  };
  const open = fns.todayPlan(st, { name: '1 month Game Pass Ultimate', missing: 5654, days: 48, pace: 120, percent: 62, reached: false, coupon: 0, reachedWithCoupon: false });
  assert.deepEqual(open.items.map((it) => it.text), ['claim points', '38 searches', 'Default search', 'Bing Star', '3 daily set cards', '4 explore cards', 'read to earn', 'Monthly level-up'], 'biggest points first, tasks with no points last');
  assert.deepEqual(open.items.map((it) => it.pts), [423, 190, 100, 50, 40, 40, 18, null], 'the points of every task');
  assert.deepEqual(open.items.map((it) => it.ptsText), ['+423 pts', '+190 pts', '+100 pts', '+50 pts', '+40 pts', '+40 pts', '+18 pts', ''], 'the points text');
  assert.equal(open.left, 8, 'the count of open tasks');
  assert.equal(open.text, 'claim points +423 pts · 38 searches +190 pts · Default search +100 pts · Bing Star +50 pts · 3 daily set cards +40 pts · 4 explore cards +40 pts · read to earn +18 pts · Monthly level-up', 'the plain text carries the points too');
  assert.equal(open.goal.text, '5,654 pts to go', 'the goal line stays');
  const many = fns.todayPlan({
    points: 100, desktop: 200, desktopMax: 200, dailySetDone: 3, dailySetMax: 3, claimable: 0,
    goals: [
      { id: 'g1', title: 'Goal one', status: 'pending', points: 10 },
      { id: 'g2', title: 'Goal two', status: 'pending', points: 50 },
      { id: 'g3', title: 'Goal three', status: 'pending' },
      { id: 'g4', title: 'Goal four', status: 'pending', points: 100 },
      { id: 'g5', title: 'Goal five', status: 'pending', points: 20 }
    ]
  }, null);
  assert.deepEqual(many.items.map((it) => it.text), ['Goal four', 'Goal two', 'Goal five', 'Goal one'], 'only the top 4 goals show, biggest points first');
  assert.deepEqual(many.items.map((it) => it.pts), [100, 50, 20, 10]);
  const noPts = fns.todayPlan({ points: 100, desktop: 200, desktopMax: 200, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [{ id: 'g1', title: 'Bing Star', status: 'pending' }] }, null);
  assert.deepEqual(noPts.items, [{ key: 'goal-g1', text: 'Bing Star', pts: null, ptsText: '' }], 'a task with no live points has no points text');
  const noPercent = fns.todayPlan({ points: 100, desktop: 200, desktopMax: 200, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [] }, { name: 'My goal', missing: 500, days: null, pace: null, percent: null, reached: false, coupon: 0, reachedWithCoupon: false });
  assert.equal(noPercent.goal.sub, '', 'no days and no percent: no bad percent text');
  const done = fns.todayPlan({ points: 200, desktop: 200, desktopMax: 200, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [] }, null);
  assert.deepEqual(done.items, [], 'nothing left');
  assert.equal(done.text, 'all done for today');
  const out = fns.todayPlan({ signedIn: false, desktop: 0, desktopMax: 200 }, null);
  assert.deepEqual(out.items, [], 'signed out: nothing to plan');
  assert.equal(out.text, '');
});

test('2.96.0: paintTodayPlan draws the points badge and the title', () => {
  const doc = makeDoc();
  const refs = {
    todayPlan: doc.createElement('section'),
    tpSum: doc.createElement('span'),
    tpList: doc.createElement('div'),
    tpGoal: doc.createElement('div'),
    tpGoalText: doc.createElement('span'),
    tpGoalSub: doc.createElement('span')
  };
  refs.todayPlan.hidden = true;
  refs.tpGoal.hidden = true;
  const code = [
    'const refs = deps.refs;',
    'let stats = deps.stats;',
    'const goalTitleLive = (g) => g.title;',
    FMT,
    SEARCHES,
    SEARCH_LEFT,
    GOALS,
    BONUS_BASE,
    extractFn('el'),
    extractFn('todayPlanPoints'),
    extractFn('planByPoints'),
    extractFn('todayPlan'),
    extractFn('paintTodayPlan'),
    'return { paintTodayPlan: paintTodayPlan, setStats: (s) => { stats = s; } };'
  ].join('\n');
  const deps = { refs: refs, stats: { points: 9346, desktop: 10, desktopMax: 200, dailySetDone: 0, dailySetMax: 3, claimable: 423, goals: [{ id: 'bing-star', title: 'Bing Star', status: 'pending' }] } };
  const fns = new Function('deps', 'document', code)(deps, doc);
  fns.paintTodayPlan({ missing: 5654, days: 48, pace: 120, percent: 62, reached: false, coupon: 0, reachedWithCoupon: false }, { title: '1 month Game Pass Ultimate' });
  assert.equal(refs.todayPlan.hidden, false, 'the today plan shows');
  assert.equal(refs.tpSum.textContent, '4 left', 'the count of open items');
  assert.equal(refs.tpList.children.length, 4, 'one chip per open item');
  const first = refs.tpList.children[0];
  assert.equal(first.className, 'tp-item');
  assert.equal(first.attrs['data-pts'], '423', 'the chip carries its points');
  assert.equal(first.attrs.title, 'claim points · +423 pts', 'the chip title shows the points');
  assert.equal(first.children[1].textContent, 'claim points', 'the task text');
  assert.equal(first.children[3].className, 'tp-pts', 'the points badge');
  assert.equal(first.children[3].textContent, '+423 pts', 'the points badge text');
  const second = refs.tpList.children[1];
  assert.equal(second.attrs['data-pts'], '190');
  assert.equal(second.attrs.title, '38 searches · +190 pts');
  assert.equal(second.children[1].textContent, '38 searches');
  assert.equal(second.children[3].textContent, '+190 pts');
  const third = refs.tpList.children[2];
  assert.equal(third.attrs['data-pts'], undefined, 'no points: no data-pts');
  assert.equal(third.attrs.title, '3 daily set cards', 'no points: the title is the task text');
  assert.equal(third.children.length, 2, 'no points: no badge');
  assert.equal(refs.tpList.children[3].attrs.title, 'Bing Star');
  assert.equal(refs.todayPlan.title, 'claim points +423 pts · 38 searches +190 pts · 3 daily set cards · Bing Star', 'the section title carries the points');
  fns.setStats({ points: 200, desktop: 200, desktopMax: 200, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [] });
  fns.paintTodayPlan(null, null);
  assert.equal(refs.tpSum.textContent, 'all done');
  assert.equal(refs.tpList.children[0].className, 'tp-done');
  fns.setStats({ signedIn: false, points: null });
  fns.paintTodayPlan(null, null);
  assert.equal(refs.todayPlan.hidden, true, 'signed out: the today plan hides');
});

test('2.96.0: the today plan points are wired', () => {
  assert.match(source, /function todayPlanPoints\(st\) \{/);
  assert.match(source, /function planByPoints\(items\) \{/);
  assert.match(source, /const pts = todayPlanPoints\(s\);/);
  assert.match(source, /out\.items = planByPoints\(out\.items\);/);
  assert.match(source, /add\('claim', 'claim points', pts\.claim\);/);
  assert.match(source, /if \(pts\.read != null\) add\('read', 'read to earn', pts\.read\);/);
  assert.match(source, /out\.items\.push\(\{ key: key, text: text, pts: p, ptsText: p != null \? '\+' \+ fmtPts\(p\) \+ ' pts' : '' \}\);/);
  assert.match(source, /title: it\.pts != null \? it\.text \+ ' · ' \+ it\.ptsText : it\.text, 'data-pts': it\.pts != null \? String\(it\.pts\) : null/);
  assert.match(source, /it\.pts != null \? el\('b', \{ class: 'tp-pts', text: it\.ptsText \}\) : null/);
  assert.match(source, /out\.text = out\.items\.length \? out\.items\.map\(function \(it\) \{ return it\.text \+ \(it\.pts != null \? ' ' \+ it\.ptsText : ''\); \}\)\.join\(' · '\)/);
});

test('2.96.0: the today plan points have their styles', () => {
  assert.match(source, /'\.tp-pts\{font:800 10px\/1\.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var\(--brass\);letter-spacing:\.01em;font-variant-numeric:tabular-nums\}'/);
  assert.match(source, /'\.tp-item\[data-pts\]\{border-color:color-mix\(in srgb,var\(--brass\) 30%,var\(--line\)\)\}'/);
});

test('2.96.0: the research doc covers the today plan points', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-2.96.0.md'), 'utf8');
  for (const word of ['points', 'sort', 'biggest', 'Daily set', 'Explore on Bing', 'Read to earn', 'Simple', 'live', '2.96.0']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('2.96.0: version pins', () => {
  assert.match(source, /@version\s+2\.96\.0/);
  assert.match(source, /const VERSION = '2\.96\.0';/);
});
