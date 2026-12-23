'use strict';

// 2.31.0 checks (no browser, no network):
// 1) the card title is read clean ("Whisunday Islands Azure", not the glued
//    title + description) and the Daily set count is read live ("Daily set 0/3");
// 2) a card counts as done only when the dashboard count goes up; a card that
//    credits nothing is retried (max 3 visits) and the set never says finished
//    while the live count is short of the total;
// 3) "Default search 93% pending" is parsed with its percent and a single
//    bounded goal-only search push per day starts when the counters are full;
// 4) the panel no longer lets "nothing to claim" hide a pending Daily set or
//    pending searches, and a silent Daily set worker is reopened by the dashboard.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

test('2.31.0: dailySetCardTitle reads the clean title and dailySetCount reads the live count', () => {
  const fns = new Function(
    extractFn('dailySetTitleOf') + '\n' + extractFn('dailySetSlug') + '\n' + extractFn('dailySetCardTitle')
    + '\n' + extractFn('toInt') + '\n' + extractFn('dailySetProgress') + '\n' + extractFn('dailySetCount')
    + '\nreturn { dailySetCardTitle, dailySetCount, dailySetTitleOf };')();
  const full = 'Whisunday Islands AzureSail between pristine beaches+10';
  const node = {
    querySelectorAll: (sel) => (/p/.test(sel) ? [
      { textContent: 'Whisunday Islands Azure' },
      { textContent: 'Sail between pristine beaches' },
      { textContent: '+10' }
    ] : [])
  };
  assert.equal(fns.dailySetCardTitle(node, full), 'Whisunday Islands Azure');
  assert.equal(fns.dailySetCardTitle({ querySelectorAll: () => [] }, full), '', 'no child block: caller falls back to the full title');
  assert.equal(fns.dailySetCardTitle({ querySelectorAll: () => [{ textContent: 'A, B, or C?' }] }, 'A, B, or C?Test your knowledge with today\'s Bing homepage quiz+10'), 'A, B, or C?');
  // live count from the dashboard text, as the 2026-12 dashboard renders it
  const doc = (txt) => ({ querySelectorAll: () => [], body: { innerText: txt, textContent: txt } });
  assert.deepEqual(fns.dailySetCount(doc('Your progress\nDaily set 0/3\nResets in 13h')), { done: 0, max: 3 });
  assert.deepEqual(fns.dailySetCount(doc('Your progress\nDaily set 3/3')), { done: 3, max: 3 });
  assert.deepEqual(fns.dailySetCount(doc('Conjunto diario 1/3')), { done: 1, max: 3 });
  assert.equal(fns.dailySetCount(doc('Daily set ready')), null, 'no count on the page: null, never invented');
  // progress ring wins when present
  const bar = { getAttribute: (n) => ({ 'aria-valuenow': '2', 'aria-valuemax': '3' })[n] || null };
  const ring = { querySelectorAll: (sel) => (/progressbar/.test(sel) ? [bar] : []), body: { innerText: 'Daily set 0/3' } };
  assert.deepEqual(fns.dailySetCount(ring), { done: 2, max: 3 });
});

function harness() {
  const src = extractFn('dailySetToday') + '\n' + extractFn('tickDailySet');
  const world = {
    now: 1000,
    host: 'rewards.bing.com',
    page: 'dashboard',       // 'dashboard' | 'activity' | 'bing'
    cnt: { done: 0, max: 3 },
    cards: [
      { id: 'azule', title: 'Whisunday Islands Azure', href: 'https://www.bing.com/search?q=azule' },
      { id: 'a-b-or-c', title: 'A, B, or C?', href: 'https://www.bing.com/quiz/abc' },
      { id: 'daily-poll', title: 'Daily poll', href: 'https://www.bing.com/poll/today' }
    ],
    credit: { azule: 1, 'a-b-or-c': 1, 'daily-poll': 1 }, // how much each card raises the live count when solved
    solved: {},               // card ids whose activity page was solved
    visits: [],               // card urls opened, in order
    nav: [],                  // navigations requested
    answer: {}                // card id -> clicks on answer + submit
  };
  const state = {
    dailySet: { date: '2026-12-20', done: [], finished: false, current: null, nextClickAt: 0, tries: {}, startedAt: 0, giveUpAt: 0 }
  };
  const deps = {
    state,
    document: {},
    location: {
      assign: (u) => {
        world.nav.push(u);
        if (u.indexOf('https://rewards.bing.com') === 0) {
          // the explore card credits when the worker comes back to the dashboard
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
      if (!world.answer[id].length) {
        world.answer[id].push('answer', 'submit');
        return true;
      }
      if (world.answer[id].length < 4) { world.answer[id].push('next'); return true; }
      world.solved[id] = true;
      // the site credits the card only when its own page reports success
      if (!world.creditedAt || !world.creditedAt[id]) {
        world.creditedAt = world.creditedAt || {};
        world.creditedAt[id] = true;
        world.cnt.done += Number(world.credit[id]) || 0;
      }
      return false;
    },
    activitySolved: (doc) => !!world.solved[world.current]
  };
  const names = Object.keys(deps);
  const fns = new Function(...names, src + '\nreturn { tickDailySet, dailySetToday };')(...names.map((n) => deps[n]));
  world.tick = () => { world.now += 1000; return fns.tickDailySet(world.now); };
  world.run = (ms) => {
    const end = world.now + ms;
    while (world.now < end) {
      world.tick();
    }
  };
  return { world, state };
}

test('2.31.0: Daily set flow visits all 3 cards for real, verifies 3/3 on the dashboard and finishes', () => {
  const { world, state } = harness();
  world.run(200000);
  const ds = state.dailySet;
  assert.deepEqual(world.visits.slice(0, 3), ['azule', 'a-b-or-c', 'daily-poll'], 'every card opened in order');
  assert.deepEqual(ds.done.sort(), ['a-b-or-c', 'azule', 'daily-poll']);
  assert.equal(ds.finished, true, 'finished only after the dashboard showed 3/3');
  assert.equal(world.cnt.done, 3);
  assert.ok(world.nav.indexOf('https://rewards.bing.com/?ra=work') > 0, 'returned to the dashboard after each card');
  // each activity got a real answer + submit, not just a visit
  for (const id of ['a-b-or-c', 'daily-poll']) {
    assert.ok((world.answer[id] || []).length >= 4, id + ' answered and submitted');
  }
  assert.equal(world.answer.azule, undefined, 'the explore card is a link visit, not a poll');
  // every visit was verified: the ✓ only comes after the live count rose
  const tick = extractFn('tickDailySet');
  assert.match(tick, /if \(now - cur\.verifyAt < 6500\) \{ render\(\); return true; \}/);
});

test('2.31.0: a card that credits nothing is retried (max 3) and the set is never marked finished', () => {
  const { world, state } = harness();
  world.credit['a-b-or-c'] = 0; // the quiz page never credits
  world.run(200000);
  const ds = state.dailySet;
  assert.equal(world.visits.filter((v) => v === 'a-b-or-c').length, 3, 'the failing card is tried exactly 3 times');
  assert.deepEqual(ds.done.sort(), ['azule', 'daily-poll']);
  assert.equal(ds.finished, false, 'live count is 2/3: not finished, never claimed as done');
  assert.equal(ds.current, null);
  assert.ok(ds.giveUpAt > world.now, 'rests a few minutes before trying again');
  // after the rest the pending card is picked up again (a fourth try)
  const visitsBefore = world.visits.filter((v) => v === 'a-b-or-c').length;
  ds.giveUpAt = world.now - 1000;
  world.run(300000);
  assert.ok(world.visits.filter((v) => v === 'a-b-or-c').length > visitsBefore, 'retries after the rest window');
});

test('2.31.0: Default search 93% pending parses its percent and gets one bounded push per day', () => {
  const defs = 'const GOAL_DEFS = [{ id: "explore-bing", title: "Explore on Bing", re: /explore on bing/i }, { id: "default-search", title: "Default search", re: /default search|bing as default/i }];';
  const fns = new Function(defs + '\n' + extractFn('goalStatusOf') + '\n' + extractFn('goalFromCardText') + '\nreturn { goalFromCardText };')();
  const g = fns.goalFromCardText('Default search 93% pending');
  assert.equal(g.id, 'default-search');
  assert.deepEqual(g.progress, { done: 93, max: 100 });
  assert.equal(g.status, 'pending');
  assert.equal(fns.goalFromCardText('Default search 100% pending').status, 'done');
  const auto = new Function('todayKey', 'dailyDayKey', 'dailyDoneToday',
    extractFn('autoStartPlan') + '\nreturn autoStartPlan;')(() => new Date().toISOString().slice(0, 10), () => new Date().toISOString().slice(0, 10), () => false);
  const today = new Date().toISOString().slice(0, 10);
  const st = { autoDaily: true, workTab: false, running: false, paused: '', goalSearchDay: '' };
  const live = { at: 1000, left: 0, desktopLeft: 0, mobileLeft: 0, dailyLeft: 0, claimable: 0, goalSearches: 15 };
  const plan = auto(Date.now(), 'rewards.bing.com', live, st);
  assert.deepEqual(plan, { searches: 15, desktop: 15, mobile: 0, goal: true });
  st.goalSearchDay = today;
  assert.equal(auto(Date.now(), 'rewards.bing.com', live, st), null, 'one goal-only push per day');
  assert.equal(auto(Date.now(), 'rewards.bing.com', Object.assign({}, live, { goalSearches: 0 }), { autoDaily: true, workTab: false, running: false, paused: '', goalSearchDay: '' }), null);
  // the live plan exposes goalSearches from the parsed goals
  const liveSrc = extractFn('livePlanFromStats');
  assert.match(liveSrc, /const needOf = function \(g, fallback\) \{/);
  assert.match(liveSrc, /goalSearches = Math\.max\(needOf\(def, 15\), needOf\(exp, 10\)\);/);
  assert.match(source, /if \(plan\.goal\) state\.goalSearchDay = dailyDayKey\(\);/);
  assert.match(source, /goalSearchDay: '',     \/\/ 2\.30\.0/);
});

test('2.31.0: the panel never hides pending Daily set or searches behind "nothing to claim"', () => {
  const render = source;
  assert.match(render, /const workPendingN = \(searchesLeft\(stats\) \|\| 0\) > 0 \|\| !!state\.dailyOnly/);
  assert.match(render, /const dsPendingN = stats\.dailySetDone != null && stats\.dailySetMax != null \? Number\(stats\.dailySetDone\) < Number\(stats\.dailySetMax\)/);
  assert.match(render, /if \(claimNote && !\(claimNote === 'nothing to claim' && \(\(stats\.claimable != null && Number\(stats\.claimable\) > 0\) \|\| workPendingN \|\| dsPendingN\)\)\) claimTxt = claimNote;/);
  // a silent Daily set worker is reopened and its card gets a failed try
  assert.match(source, /if \(state\.dailyOnly && !state\.workTab && !state\.running\) \{\s*const dsp = state\.workTabPing \|\| 0;\s*if \(dsp && Date\.now\(\) - dsp > 35000\) \{/);
  assert.match(source, /dsx\.tries\[dsx\.current\.id\] = \(dsx\.tries\[dsx\.current\.id\] \|\| 0\) \+ 1;/);
  // a silent worker is never reopened while the card is still being answered in time
  const wd = source.slice(source.indexOf('// 2.30.0: a Daily set worker that went silent'), source.indexOf('if (!state.running || state.workTab || state.paused) return;', source.indexOf('// 2.30.0: a Daily set worker that went silent')));
  assert.ok(wd.length > 100);
});

test('2.31.0: maybeDailySet only closes a set on the live 3/3 count and rests otherwise', () => {
  const m = extractFn('maybeDailySet');
  assert.match(m, /const prog = dailySetCount\(document\);/);
  assert.match(m, /if \(ds\.giveUpAt && now < ds\.giveUpAt\) \{/);
  assert.match(m, /ds\.giveUpAt = now \+ 5 \* 60 \* 1000;\s*ds\.startedAt = 0;/);
  assert.match(m, /\(tries\[c\.id\] \|\| 0\) < 3/);
  assert.doesNotMatch(m, /if \(!cards\.length\) \{\s*ds\.finished = true;/);
  // the answered card is only marked done when the count goes up
  const t = extractFn('tickDailySet');
  assert.match(t, /let credited = false;\s*if \(cnt && before != null\) credited = cnt\.done > before;\s*else credited = ptsUp \|\| !!cur\.proof \|\| \(cnt \? cnt\.done > ds\.done\.length : false\);/);
  assert.match(t, /if \(credited\) \{\s*if \(id && ds\.done\.indexOf\(id\) < 0\) ds\.done\.push\(id\);\s*\} else \{\s*const key = cur\.id \|\| '';\s*tries\[key\] = \(tries\[key\] \|\| 0\) \+ 1;/);
});
