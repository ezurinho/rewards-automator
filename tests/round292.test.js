'use strict';

// 2.96.0 checks (no browser, no network):
// 1) retryWait and retryWaitText grow the wait: 1 min, 2 min, 5 min, 10 min;
// 2) noteRetry writes a retry note in today's log, drops a repeat within five
//    minutes and actLogSummary counts actions and retries apart;
// 3) paintActLog shows retry rows with a retry tag and a warn last line;
// 4) exploreRetry notes a failed Explore card and exploreTodo brings it back
//    after the wait (max 3 tries);
// 5) todayPlan lists what is left today and how much is left for the goal;
// 6) paintTodayPlan fills the Simple today plan and hides it when signed out;
// 7) tickDailySet notes a card that did not count, the rest and the retry;
// 8) tickExplore notes a failed card and schedules the retry;
// 9) the wiring, the styles, the research doc and the version pins.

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

test('2.96.0: retryWait grows the wait and retryWaitText reads in minutes', () => {
  const code = [
    'const RETRY_WAIT_MS = [60000, 120000, 300000, 600000];',
    extractFn('retryWait'),
    extractFn('retryWaitText'),
    'return { retryWait: retryWait, retryWaitText: retryWaitText };'
  ].join('\n');
  const fns = new Function(code)();
  assert.equal(fns.retryWait(1), 60000, 'first try: 1 min');
  assert.equal(fns.retryWait(2), 120000, 'second try: 2 min');
  assert.equal(fns.retryWait(3), 300000, 'third try: 5 min');
  assert.equal(fns.retryWait(4), 600000, 'fourth try: 10 min');
  assert.equal(fns.retryWait(9), 600000, 'the wait is capped at 10 min');
  assert.equal(fns.retryWait(0), 60000, 'zero tries: 1 min');
  assert.equal(fns.retryWait(-3), 60000, 'a negative count: 1 min');
  assert.equal(fns.retryWait('x'), 60000, 'a bad count: 1 min');
  assert.equal(fns.retryWaitText(1000), '1s');
  assert.equal(fns.retryWaitText(45000), '45s');
  assert.equal(fns.retryWaitText(60000), '1 min');
  assert.equal(fns.retryWaitText(120000), '2 min');
  assert.equal(fns.retryWaitText(300000), '5 min');
  assert.equal(fns.retryWaitText(600000), '10 min');
  assert.equal(fns.retryWaitText(0), '1s', 'never zero');
});

test('2.96.0: noteRetry writes a retry note, drops repeats and the summary counts retries apart', () => {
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
    extractFn('noteRetry'),
    extractFn('actLogSummary'),
    'return { readActLog: readActLog, noteAct: noteAct, noteRetry: noteRetry, actLogSummary: actLogSummary };'
  ].join('\n');
  const deps = { get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; }, day: '2026-12-23', renders: 0 };
  const fns = new Function('deps', 'Date', code)(deps, clock.Date);
  fns.noteAct('Explore: Bank smarter', 10);
  fns.noteRetry('Explore: Park with ease failed, retry in 1 min');
  let log = fns.readActLog();
  assert.equal(log.items.length, 2);
  assert.equal(log.items[1].kind, 'retry', 'the note is marked as a retry');
  assert.equal(log.items[1].pts, 0, 'a retry note has no points');
  assert.equal(log.items[1].text, 'Explore: Park with ease failed, retry in 1 min');
  assert.equal(deps.renders, 2, 'the panel repaints for the note');
  clock.add(61000);
  fns.noteRetry('Explore: Park with ease failed, retry in 1 min');
  assert.equal(fns.readActLog().items.length, 2, 'the same note within five minutes is dropped');
  clock.add(240000);
  fns.noteRetry('Explore: Park with ease failed, retry in 1 min');
  assert.equal(fns.readActLog().items.length, 3, 'after five minutes the note is kept again');
  fns.noteRetry('   ');
  fns.noteRetry('x'.repeat(200));
  log = fns.readActLog();
  assert.equal(log.items.length, 4, 'an empty note is ignored');
  assert.equal(log.items[3].text.length, 90, 'a long note is cut at 90 chars');
  const sum = fns.actLogSummary({ items: [
    { at: 1, text: 'Daily set: Daily poll', pts: 10 },
    { at: 2, text: 'Daily set: Daily poll did not count, retry #1', pts: 0, kind: 'retry' },
    { at: 3, text: 'Claim', pts: 423 },
    { at: 4, text: 'Searches: retry worked', pts: 0, kind: 'retry' }
  ] });
  assert.equal(sum.count, 4, 'every line counts');
  assert.equal(sum.actions, 2, 'two real actions');
  assert.equal(sum.retries, 2, 'two retry notes');
  assert.equal(sum.pts, 433, 'only the actions add points');
  assert.equal(sum.last.text, 'Searches: retry worked', 'the last line can be a retry note');
  deps.day = '2026-12-24';
  assert.deepEqual(fns.readActLog().items, [], 'a new Bing day starts an empty log');
});

test('2.96.0: paintActLog shows retry rows with a tag and a warn last line', () => {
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
  const items = [
    { at: clock.Date.now(), text: 'Daily set: Daily poll', pts: 10 },
    { at: clock.Date.now() + 1000, text: 'Daily set: Daily poll did not count, retry #1', pts: 0, kind: 'retry' },
    { at: clock.Date.now() + 2000, text: 'Claim', pts: 5 }
  ];
  store.ra_actlog_v1 = JSON.stringify({ day: '2026-12-23', items: items });
  fns.paintActLog();
  let kids = deps.refs.actLog.children;
  assert.equal(kids[0].children[1].textContent, '2 actions · +15 pts · 1 retry', 'the header counts actions, points and retries');
  assert.equal(kids[1].children[1].textContent, 'Claim', 'the newest line is first');
  assert.equal(kids[1].className, 'actrow', 'a normal row keeps its class');
  assert.equal(kids[2].className, 'actrow retry', 'the retry row has its own class');
  assert.equal(kids[2].children[1].textContent, 'Daily set: Daily poll did not count, retry #1');
  assert.equal(kids[2].children[2].textContent, 'retry', 'the retry tag shows');
  assert.equal(kids[2].children[2].className, 'actr');
  assert.equal(kids[3].children[2].textContent, '+10', 'a normal row still shows its points');
  // A retry note as the newest line: the Simple last line turns into a warn note.
  store.ra_actlog_v1 = JSON.stringify({ day: '2026-12-23', items: [
    { at: clock.Date.now(), text: 'Daily set: Daily poll', pts: 10 },
    { at: clock.Date.now() + 1000, text: 'Daily set: Daily poll did not count, retry #1', pts: 0, kind: 'retry' }
  ] });
  fns.paintActLog();
  assert.match(deps.refs.lastAct.textContent, /^last: Daily set: Daily poll did not count, retry #1 · \d\d:\d\d$/, 'the last line shows the retry note');
  assert.equal(deps.refs.lastAct.attrs['data-kind'], 'retry', 'the last line is marked as a retry');
  assert.match(deps.refs.lastAct.title, /try again by itself/);
  // Only retry notes: the log still shows, with no points part.
  store.ra_actlog_v1 = JSON.stringify({ day: '2026-12-23', items: [
    { at: clock.Date.now(), text: 'Explore: Park with ease failed, retry in 1 min', pts: 0, kind: 'retry' }
  ] });
  fns.paintActLog();
  kids = deps.refs.actLog.children;
  assert.equal(kids[0].children[1].textContent, '0 actions · 1 retry', 'no points part when nothing was earned');
  assert.equal(deps.refs.actLog.hidden, false, 'the log shows the retry note');
});

test('2.96.0: exploreRetry notes a failed card and exploreTodo brings it back after the wait', () => {
  const store = {};
  const notes = [];
  const code = [
    'const EXPLORE_KEY = "ra_explore_v1";',
    'const stats = {};',
    'const GM_getValue = deps.get;',
    'const GM_setValue = deps.set;',
    'const dailyDayKey = () => "2026-12-23";',
    'const noteRetry = (t) => { deps.notes.push(t); };',
    extractFn('readExplore'),
    extractFn('writeExplore'),
    extractFn('exploreRetry'),
    extractFn('exploreCardInfo'),
    extractFn('exploreCardsFrom'),
    extractFn('exploreTodo'),
    'return { readExplore: readExplore, writeExplore: writeExplore, exploreRetry: exploreRetry, exploreTodo: exploreTodo };'
  ].join('\n');
  const fns = new Function('deps', code)({ get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; }, notes: notes });
  const nodes = [
    { textContent: 'Park with ease Search on Bing for a park near you Earn 10 points Pending', getAttribute: (k) => (k === 'href' ? 'https://www.bing.com/?rwAutoFlyout=exb' : null), closest: () => null, querySelectorAll: () => ['Park with ease', 'Earn 10 points', 'Pending'].map((t) => ({ textContent: t })) }
  ];
  const doc = { querySelectorAll: () => nodes };
  let ex = fns.readExplore();
  assert.deepEqual(ex.retry, {}, 'a fresh day has no retries');
  assert.deepEqual(fns.exploreTodo(doc, 1000).todo.map((c) => c.id), ['park-with-ease'], 'the card is work at first');
  fns.exploreRetry(ex, 'park-with-ease', 'Park with ease', 1000);
  assert.deepEqual(ex.tried, ['park-with-ease'], 'the card is tried for the day');
  assert.deepEqual(ex.retry['park-with-ease'], { tries: 1, at: 61000 }, 'the first retry waits 1 min');
  assert.deepEqual(notes, ['Explore: Park with ease failed, retry in 1 min']);
  fns.writeExplore(ex);
  assert.deepEqual(fns.exploreTodo(doc, 30000).todo, [], 'the card waits for its retry');
  assert.deepEqual(fns.exploreTodo(doc, 61000).todo.map((c) => c.id), ['park-with-ease'], 'after 1 min the card is work again');
  ex = fns.readExplore();
  assert.equal(ex.retry['park-with-ease'].tries, 1, 'the retry state is saved');
  fns.exploreRetry(ex, 'park-with-ease', 'Park with ease', 61000);
  assert.deepEqual(ex.retry['park-with-ease'], { tries: 2, at: 181000 }, 'the second retry waits 2 min');
  assert.equal(notes[1], 'Explore: Park with ease failed, retry in 2 min');
  fns.writeExplore(ex);
  assert.deepEqual(fns.exploreTodo(doc, 120000).todo, [], 'still waiting');
  assert.deepEqual(fns.exploreTodo(doc, 181000).todo.map((c) => c.id), ['park-with-ease'], 'after 2 min it comes back');
  fns.exploreRetry(ex, 'park-with-ease', 'Park with ease', 181000);
  assert.deepEqual(ex.retry['park-with-ease'], { tries: 3, at: 0 }, 'the third miss rests the card for the day');
  assert.equal(notes[2], 'Explore: Park with ease failed 3 times, skipped today');
  fns.writeExplore(ex);
  assert.deepEqual(fns.exploreTodo(doc, 99999999).todo, [], 'a card that failed 3 times is skipped today');
  ex.done.push('park-with-ease');
  assert.deepEqual(fns.exploreTodo(doc, 99999999).todo, [], 'a done card is never work');
  store.ra_explore_v1 = JSON.stringify({ day: '2026-12-22', done: [], tried: ['park-with-ease'], retry: { 'park-with-ease': { tries: 1, at: 61000 } }, current: null });
  assert.deepEqual(fns.readExplore().retry, {}, 'a new day clears the retry state');
});

test('2.96.0: todayPlan lists what is left today and how much is left for the goal', () => {
  const code = [
    'const fmtPts = (n) => (n == null || !Number.isFinite(Number(n)) ? "—" : String(Math.round(Number(n))).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","));',
    'const searchesLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Math.round((Number(st.desktopMax) - Number(st.desktop)) / 5)) : null);',
    'const searchPointsLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Number(st.desktopMax) - Number(st.desktop)) : null);',
    'const goalsForDisplay = (s) => (Array.isArray(s && s.goals) ? s.goals : []).map((g) => Object.assign({ group: "" }, g));',
    extractFn('todayPlanPoints'),
    extractFn('planByPoints'),
    extractFn('todayPlan'),
    'return { todayPlan: todayPlan };'
  ].join('\n');
  const fns = new Function(code)();
  const st = {
    points: 9346, desktop: 10, desktopMax: 200, dailySetDone: 0, dailySetMax: 3, claimable: 423,
    goals: [
      { id: 'bing-star', title: 'Bing Star', status: 'pending' },
      { id: 'monthly-level-up', title: 'Monthly level-up', status: 'pending' },
      { id: 'default-search', title: 'Default search', status: 'pending' },
      { id: 'explore-bing', title: 'Explore on Bing', status: 'pending', group: 'Explore on Bing' },
      { id: 'done-one', title: 'Done one', status: 'done' }
    ]
  };
  const open = fns.todayPlan(st, { name: '1 month Game Pass Ultimate', missing: 5654, days: 48, pace: 120, percent: 62, reached: false, coupon: 0, reachedWithCoupon: false });
  assert.deepEqual(open.items.map((it) => it.text), ['claim points', '38 searches', '3 daily set cards', 'Bing Star', 'Monthly level-up', 'Default search'], 'the open tasks of the day, biggest points first');
  assert.deepEqual(open.items.map((it) => it.pts), [423, 190, null, null, null, null], 'the points of each task');
  assert.equal(open.left, 6);
  assert.deepEqual(open.goal, { kind: 'open', text: '5,654 pts to go', sub: '~48 days at 120/day' }, 'the goal line shows the points left and the pace');
  assert.equal(open.text, 'claim points +423 pts · 38 searches +190 pts · 3 daily set cards · Bing Star · Monthly level-up · Default search');
  const withCoupon = fns.todayPlan(st, { name: 'My goal', missing: 5654, days: 48, pace: 120, percent: 62, reached: false, coupon: 200, reachedWithCoupon: false });
  assert.equal(withCoupon.goal.sub, '~48 days at 120/day · 200 pts coupon', 'an open goal shows the monthly coupon');
  const couponReady = fns.todayPlan(st, { name: 'My goal', missing: 154, days: 2, pace: 120, percent: 98, reached: false, coupon: 200, reachedWithCoupon: true });
  assert.deepEqual(couponReady.goal, { kind: 'coupon', text: '154 pts to go', sub: 'ready with your 200 pts coupon' }, 'the coupon covers the last points');
  const reached = fns.todayPlan(st, { name: 'My goal', missing: 0, days: 0, pace: 120, percent: 100, reached: true, coupon: 0, reachedWithCoupon: false });
  assert.deepEqual(reached.goal, { kind: 'reached', text: 'Goal reached', sub: 'you can redeem it now' }, 'a reached goal says so');
  const noPace = fns.todayPlan(st, { name: 'My goal', missing: 500, days: null, pace: null, percent: 90, reached: false, coupon: 0, reachedWithCoupon: false });
  assert.equal(noPace.goal.sub, '90%', 'no pace: the percent shows instead');
  const noGoal = fns.todayPlan(st, null);
  assert.equal(noGoal.goal, null, 'no goal: no goal line');
  const more = fns.todayPlan({
    points: 100, desktop: 200, desktopMax: 200, dailySetDone: 3, dailySetMax: 3, claimable: 0,
    bonusOpen: 2, punchOpen: 1,
    exploreCards: [{ complete: false, unlocked: true }, { complete: false, unlocked: true }, { complete: true, unlocked: true }, { complete: false, unlocked: false }],
    moreOffers: [{ complete: false }, { complete: true }]
  }, null);
  assert.deepEqual(more.items.map((it) => it.text), ['2 more activities', '1 punch card', '2 explore cards', '1 keep earning card'], 'the other daily tasks show too');
  const done = fns.todayPlan({ points: 200, desktop: 200, desktopMax: 200, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [] }, null);
  assert.deepEqual(done.items, [], 'nothing left');
  assert.equal(done.text, 'all done for today');
  assert.equal(done.ready, true);
  const out = fns.todayPlan({ signedIn: false, desktop: 0, desktopMax: 200 }, null);
  assert.deepEqual(out.items, [], 'signed out: nothing to plan');
  assert.equal(out.text, '');
  const reading = fns.todayPlan({ points: null, at: 0 }, null);
  assert.equal(reading.ready, false, 'no live numbers yet: not ready');
});

test('2.96.0: paintTodayPlan fills the Simple today plan and hides it when signed out', () => {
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
    'const fmtPts = (n) => (n == null || !Number.isFinite(Number(n)) ? "—" : String(Math.round(Number(n))).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","));',
    'const searchesLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Math.round((Number(st.desktopMax) - Number(st.desktop)) / 5)) : null);',
    'const searchPointsLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Number(st.desktopMax) - Number(st.desktop)) : null);',
    'const goalsForDisplay = (s) => (Array.isArray(s && s.goals) ? s.goals : []).map((g) => Object.assign({ group: "" }, g));',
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
  assert.equal(refs.tpSum.attrs['data-done'], 'false');
  assert.equal(refs.tpList.children.length, 4, 'one chip per open item');
  assert.equal(refs.tpList.children[0].className, 'tp-item');
  assert.equal(refs.tpList.children[0].children[1].textContent, 'claim points');
  assert.equal(refs.tpList.children[0].children[3].textContent, '+423 pts');
  assert.equal(refs.tpList.children[1].children[1].textContent, '38 searches');
  assert.equal(refs.tpList.children[1].children[3].textContent, '+190 pts');
  assert.equal(refs.tpList.children[3].children[1].textContent, 'Bing Star');
  assert.equal(refs.tpGoal.hidden, false, 'the goal line shows');
  assert.equal(refs.tpGoal.attrs['data-kind'], 'open');
  assert.equal(refs.tpGoalText.textContent, '5,654 pts to go');
  assert.equal(refs.tpGoalSub.textContent, '~48 days at 120/day');
  assert.match(refs.todayPlan.title, /^claim points \+423 pts · 38 searches \+190 pts · 3 daily set cards · Bing Star$/);
  fns.paintTodayPlan({ missing: 154, days: 2, pace: 120, percent: 98, reached: false, coupon: 200, reachedWithCoupon: true }, { title: 'My goal' });
  assert.equal(refs.tpGoal.attrs['data-kind'], 'coupon');
  assert.equal(refs.tpGoalText.textContent, '154 pts to go');
  assert.equal(refs.tpGoalSub.textContent, 'ready with your 200 pts coupon');
  fns.paintTodayPlan({ missing: 0, days: 0, pace: 120, percent: 100, reached: true, coupon: 0, reachedWithCoupon: false }, { title: 'My goal' });
  assert.equal(refs.tpGoal.attrs['data-kind'], 'reached');
  assert.equal(refs.tpGoalText.textContent, 'Goal reached');
  fns.setStats({ points: 200, desktop: 200, desktopMax: 200, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [] });
  fns.paintTodayPlan(null, null);
  assert.equal(refs.todayPlan.hidden, false, 'all done: the plan still shows');
  assert.equal(refs.tpSum.textContent, 'all done');
  assert.equal(refs.tpSum.attrs['data-done'], 'true');
  assert.equal(refs.tpList.children.length, 1);
  assert.equal(refs.tpList.children[0].className, 'tp-done');
  assert.equal(refs.tpList.children[0].textContent, 'all done for today');
  assert.equal(refs.tpGoal.hidden, true, 'no goal: no goal line');
  fns.setStats({ signedIn: false, points: null });
  fns.paintTodayPlan(null, null);
  assert.equal(refs.todayPlan.hidden, true, 'signed out: the today plan hides');
  fns.setStats({ points: null, at: 0 });
  fns.paintTodayPlan(null, null);
  assert.equal(refs.todayPlan.hidden, true, 'no live numbers yet: the today plan hides');
});

test('2.96.0: tickDailySet notes a card that did not count, the rest and the retry', () => {
  const src = extractFn('dailySetToday') + '\n' + extractFn('tickDailySet');
  const world = {
    now: 1000,
    host: 'rewards.bing.com',
    page: 'dashboard',
    cnt: { done: 0, max: 3 },
    cards: [
      { id: 'azule', title: 'Whisunday Islands Azure', href: 'https://www.bing.com/search?q=azule' },
      { id: 'a-b-or-c', title: 'A, B, or C?', href: 'https://www.bing.com/quiz/abc' },
      { id: 'daily-poll', title: 'Daily poll', href: 'https://www.bing.com/poll/today' }
    ],
    credit: { azule: 1, 'a-b-or-c': 0, 'daily-poll': 1 },
    solved: {},
    visits: [],
    nav: [],
    answer: {},
    notes: []
  };
  const state = { dailySet: { date: '2026-12-20', done: [], finished: false, current: null, nextClickAt: 0, tries: {}, startedAt: 0, giveUpAt: 0 } };
  const deps = {
    state,
    document: {},
    location: {
      assign: (u) => {
        world.nav.push(u);
        if (u.indexOf('https://rewards.bing.com') === 0) {
          if (world.page === 'bing' && world.current) {
            world.creditedAt = world.creditedAt || {};
            if (!world.creditedAt[world.current]) {
              world.creditedAt[world.current] = true;
              world.cnt.done += Number(world.credit[world.current]) || 0;
            }
          }
          world.host = 'rewards.bing.com';
          world.page = 'dashboard';
          return;
        }
        if (u.indexOf('https://www.bing.com') === 0) {
          world.host = 'www.bing.com';
          const card = world.cards.find((c) => u === c.href + (c.href.indexOf('?') >= 0 ? '&ra=work' : '?ra=work'));
          if (card) {
            world.page = /bing\.com\/search/.test(u) ? 'bing' : 'activity';
            world.current = card.id;
            world.visits.push(card.id);
          } else {
            world.page = 'bing';
          }
          return;
        }
        world.host = 'www.bing.com';
        world.page = 'bing';
      }
    },
    save: () => {},
    render: () => {},
    randInt: () => 1500,
    todayKey: () => '2026-12-20',
    dailyDayKey: () => '2026-12-20',
    onRewardsHost: () => world.host === 'rewards.bing.com',
    onDashboardPage: () => world.host === 'rewards.bing.com' && world.page === 'dashboard',
    rewardsBase: () => 'https://rewards.bing.com',
    withWorkMarker: (href) => href + (href.indexOf('?') >= 0 ? '&ra=work' : '?ra=work'),
    dailySetCount: () => (world.page === 'dashboard' && world.cnt ? { done: world.cnt.done, max: world.cnt.max } : null),
    dailySetExpand: () => false,
    dailySetCollect: () => (world.page === 'dashboard' ? world.cards : []),
    isActivityPage: () => world.page === 'activity',
    solveDailyActivity: (doc, cur, now) => {
      const id = cur.id;
      world.answer[id] = world.answer[id] || [];
      if (!world.answer[id].length) { world.answer[id].push('answer', 'submit'); return true; }
      if (world.answer[id].length < 4) { world.answer[id].push('next'); return true; }
      world.solved[id] = true;
      if (!world.creditedAt || !world.creditedAt[id]) {
        world.creditedAt = world.creditedAt || {};
        world.creditedAt[id] = true;
        world.cnt.done += Number(world.credit[id]) || 0;
      }
      return false;
    },
    activitySolved: (doc) => !!world.solved[world.current],
    noteAct: () => {},
    noteRetry: (t) => { world.notes.push(t); },
    formatTime: () => '12:34'
  };
  const names = Object.keys(deps);
  const fns = new Function(...names, src + '\nreturn { tickDailySet, dailySetToday };')(...names.map((n) => deps[n]));
  world.tick = () => { world.now += 1000; return fns.tickDailySet(world.now); };
  world.run = (ms) => { const end = world.now + ms; while (world.now < end) world.tick(); };
  world.run(200000);
  const ds = state.dailySet;
  assert.equal(world.visits.filter((v) => v === 'a-b-or-c').length, 3, 'the failing card is tried 3 times');
  assert.ok(world.notes.includes('Daily set: A, B, or C? did not count, retry #1'), 'the first miss is noted');
  assert.ok(world.notes.includes('Daily set: A, B, or C? did not count, retry #2'), 'the second miss is noted');
  assert.ok(world.notes.includes('Daily set: A, B, or C? did not count, retry #3'), 'the third miss is noted');
  assert.ok(world.notes.includes('Daily set: resting 5 min, retry at 12:34'), 'the rest is noted');
  assert.equal(ds.finished, false, 'the set is not finished while a card is missing');
  ds.giveUpAt = world.now - 1000;
  world.run(300000);
  assert.ok(world.notes.includes('Daily set: trying again now'), 'the retry round is noted');
  assert.ok(world.visits.filter((v) => v === 'a-b-or-c').length > 3, 'the card is tried again after the rest');
});

test('2.96.0: tickExplore notes a failed card and schedules the retry', async () => {
  const store = {};
  const notes = [];
  const loc = { href: 'https://rewards.bing.com/earn', pathname: '/earn', assign: (u) => { loc.last = u; } };
  const state = { workTab: true, running: false };
  const stats = { points: 100, exploreReport: { channel: 'BingFlyout', partnerId: 'BingRewards', userId: 'U1', cards: [{ offerId: 'ENUS_lyrics_exploreonbing_activation_Evergreen', title: 'Learn song lyrics', activityType: 'bingredirect', hash: 'h'.repeat(64), unlocked: true, complete: false, inProgress: false, points: 10, destination: 'https://www.bing.com/?rwAutoFlyout=exb' }] } };
  const nodes = [{ textContent: 'Learn song lyrics Search on Bing for the lyrics of your favorite song Earn 10 points Pending', getAttribute: (k) => (k === 'href' ? 'https://www.bing.com/?form=ML2PCR&rwAutoFlyout=exb' : (k === 'aria-label' ? '' : null)), closest: () => null, querySelectorAll: () => ['Learn song lyrics', 'Search on Bing for the lyrics of your favorite song', 'Earn 10 points', 'Pending'].map((t) => ({ textContent: t })) }];
  const doc = { querySelectorAll: () => nodes };
  const win = { location: { origin: 'https://rewards.bing.com' } };
  const code = [
    source.match(/const EXPLORE_KEY = 'ra_explore_v1';/)[0],
    source.match(/const EXPLORE_RULES = \[[\s\S]*?\n    \];/)[0],
    source.match(/const EXPLORE_ALTS = \{[\s\S]*?\n    \};/)[0],
    extractFn('exploreQueryFor'),
    extractFn('exploreAltFor'),
    extractFn('exploreCardInfo'),
    extractFn('exploreCardsFrom'),
    extractFn('readExplore'),
    extractFn('writeExplore'),
    extractFn('exploreRetry'),
    extractFn('exploreTodo'),
    extractFn('dailySetResting'),
    extractFn('exploreOfferFor'),
    extractFn('exploreReportFor'),
    extractFn('exploreHome'),
    extractFn('tickExplore'),
    'return { tickExplore: tickExplore, readExplore: readExplore, writeExplore: writeExplore, exploreTodo: exploreTodo };'
  ].join('\n');
  const fn = new Function('state', 'location', 'document', 'stats', 'GM_getValue', 'GM_setValue', 'dailyDayKey', 'dailySetToday', 'dailySetCollect', 'onDashboardPage', 'searchInfo', 'hasResults', 'rewardsBase', 'save', 'render', 'window', 'exploreReportFor', 'reportFlyoutActivity', 'noteRetry',
    code)(state, loc, doc, stats, (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, () => '2026-12-23', () => ({ finished: true, giveUpAt: 0, current: null }), () => [], () => true, () => null, () => false, () => 'https://rewards.bing.com', () => {}, () => {}, win, null, async () => true, (t) => { notes.push(t); });
  fn.writeExplore({ day: '2026-12-23', done: [], tried: [], current: { id: 'learn-song-lyrics', title: 'Learn song lyrics', query: 'Bing Lyrics Shape of You', key: 'lyrics', alt: 'Bing Lyrics Shape of You', retried: true, href: 'https://www.bing.com/?form=ML2PCR&rwAutoFlyout=exb', at: 1000, stage: 'verify', beforePoints: 100 } });
  assert.equal(fn.tickExplore(40000), true);
  let ex = fn.readExplore();
  assert.equal(ex.current, null, 'the card is closed after the second miss');
  assert.deepEqual(ex.tried, ['learn-song-lyrics'], 'the card is tried for the day');
  assert.deepEqual(ex.retry['learn-song-lyrics'], { tries: 1, at: 100000 }, 'the retry waits 1 min');
  assert.deepEqual(notes, ['Explore: Learn song lyrics failed, retry in 1 min']);
  assert.deepEqual(fn.exploreTodo(doc, 99999).todo, [], 'the card waits for its retry');
  assert.deepEqual(fn.exploreTodo(doc, 100000).todo.map((c) => c.id), ['learn-song-lyrics'], 'after the wait the card is work again');
});

test('2.96.0: the retry notes and the today plan are wired', () => {
  assert.match(source, /const RETRY_WAIT_MS = \[60000, 120000, 300000, 600000\];/);
  assert.match(source, /function retryWait\(tries\) \{/);
  assert.match(source, /function retryWaitText\(ms\) \{/);
  assert.match(source, /function noteRetry\(text\) \{/);
  assert.match(source, /const item = \{ at: Date\.now\(\), text: t, pts: 0, kind: 'retry' \};/);
  assert.match(source, /function actLogSummary\(log\) \{[\s\S]*?retries: retries/);
  assert.match(source, /function exploreRetry\(ex, id, title, now\) \{/);
  assert.match(source, /function exploreTodo\(doc, now\) \{/);
  assert.match(source, /function todayPlan\(st, goalInfo\) \{/);
  assert.match(source, /function paintTodayPlan\(reached, goal\) \{/);
  assert.match(source, /paintTodayPlan\(reached, goal\);\n    \}/, 'paintGoal calls paintTodayPlan');
  assert.match(source, /const todayPlanNode = el\('section', \{ class: 'todayplan', hidden: true, 'aria-label': 'Today plan' \},/);
  assert.match(source, /card\.insertBefore\(todayPlanNode, todayBox\);/);
  assert.match(source, /refs\.todayPlan = todayPlanNode;\s*refs\.tpSum = tpSum;\s*refs\.tpList = tpList;\s*refs\.tpGoal = tpGoal;\s*refs\.tpGoalText = tpGoalText;\s*refs\.tpGoalSub = tpGoalSub;/);
  // daily set notes
  assert.match(source, /noteRetry\('Daily set: ' \+ \(cur\.title \|\| 'card'\) \+ ' did not count, retry #' \+ tries\[key\]\)/);
  assert.match(source, /noteRetry\('Daily set: cards not found, retry in 5 min'\)/);
  assert.match(source, /noteRetry\('Daily set: resting 5 min, retry at ' \+ formatTime\(ds\.giveUpAt\)\)/);
  assert.match(source, /noteRetry\('Daily set: trying again now'\)/);
  assert.match(source, /noteRetry\('Daily set: ' \+ \(dsx\.current\.title \|\| 'card'\) \+ ' went silent, retry #' \+ dsx\.tries\[dsx\.current\.id\]\)/);
  // explore notes
  assert.match(source, /noteRetry\('Explore: ' \+ \(title \|\| 'card'\) \+ ' failed, retry in ' \+ Math\.round\(wait \/ 60000\) \+ ' min'\)/);
  assert.match(source, /noteRetry\('Explore: ' \+ \(title \|\| 'card'\) \+ ' failed ' \+ tries \+ ' times, skipped today'\)/);
  assert.match(source, /try \{ exploreRetry\(ex, cur\.id, cur\.title, now\); \} catch \(e\) \{ if \(ex\.tried\.indexOf\(cur\.id\) < 0\) ex\.tried\.push\(cur\.id\); \}/);
  // search, claim, app and extras notes
  assert.match(source, /noteRetry\('Searches: search did not finish, retry #' \+ state\.failStreak \+ ' in ' \+ Math\.max\(1, Math\.round\(backoff \/ 1000\)\) \+ 's'\)/);
  assert.match(source, /noteRetry\('Searches: retry worked'\)/);
  assert.match(source, /noteRetry\('Claim: still pending, retry in 1 min'\)/);
  assert.match(source, /noteRetry\('Claim: no button found, retry in 1 min'\)/);
  assert.match(source, /noteRetry\('Claim: not confirmed, retry in 1 min'\)/);
  assert.match(source, /noteRetry\('Bing app: sign-in failed, retry in 30 min'\)/);
  assert.match(source, /noteRetry\('Bing app: list failed, retry in 5 min'\)/);
  assert.match(source, /noteRetry\('Bing app: request failed, retry in 1 min'\)/);
  assert.match(source, /noteRetry\('Keep earning: report failed, retry in 5 min'\)/);
  assert.match(source, /noteRetry\('More activity: page changed, retry in 45s'\)/);
  assert.match(source, /noteRetry\('More activity: ' \+ item\.title \+ ' failed, retry in 45s'\)/);
  assert.match(source, /noteRetry\('Punch card: page changed, retry in 45s'\)/);
  assert.match(source, /noteRetry\('Punch card: ' \+ \(child\.title \|\| card\.title \|\| 'step'\) \+ ' failed, retry in 45s'\)/);
  // act log rows and last line
  assert.match(source, /const retry = it\.kind === 'retry';/);
  assert.match(source, /class: 'actrow' \+ \(retry \? ' retry' : ''\)/);
  assert.match(source, /\(retry \? el\('span', \{ class: 'actr', text: 'retry' \}\) : null\)/);
  assert.match(source, /refs\.lastAct\.setAttribute\('data-kind', last\.kind === 'retry' \? 'retry' : ''\);/);
});

test('2.96.0: the retry notes and the today plan have their styles', () => {
  assert.match(source, /'\.actrow\.retry \.actx\{color:var\(--warn\)\}'/);
  assert.match(source, /'\.actrow \.actr\{[^']*color:var\(--warn\)/);
  assert.match(source, /'\.lastact\[data-kind="retry"\]\{color:var\(--warn\)\}'/);
  assert.match(source, /'\.todayplan\{margin:8px 14px 0;padding:9px 11px;border:1px solid var\(--line\);border-radius:14px;/);
  assert.match(source, /'\.todayplan\[hidden\]\{display:none\}'/);
  assert.match(source, /'\.card\[data-ui="advanced"\] \.todayplan\{display:none\}'/);
  assert.match(source, /'\.tp-item\{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:99px;/);
  assert.match(source, /'\.tp-sum\[data-done="true"\]\{color:var\(--ok\)\}'/);
  assert.match(source, /'\.tp-goal\[data-kind="reached"\] \.tp-goal-text\{color:var\(--ok\)\}'/);
  assert.match(source, /'\.tp-goal\[data-kind="coupon"\] \.tp-goal-text\{color:var\(--brass\)\}'/);
});

test('2.96.0: the research doc covers the retries and the today plan', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-2.92.0.md'), 'utf8');
  for (const word of ['retry', 'backoff', 'Daily set', 'Explore', 'today plan', 'Simple', 'history', '2.92.0']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('2.96.0: version pins', () => {
  assert.match(source, /@version\s+2\.96\.0/);
  assert.match(source, /const VERSION = '2\.96\.0';/);
});
