'use strict';

// 2.32.0 checks (no browser, no network). Real markup from the live Bing
// Rewards pages (research 2026-12):
// - Daily set quiz is a widget on a bing.com/search page: options are
//   .btq_opt a[href*="WQCI"] / a[href*="WQSCORE"]; the right answer carries
//   WQSCORE:"1"; after an answer .btq_card.btq_ansP holds the Next button
//   (.btq_nxtQues button) or the "View results" link (href with WQOskey/WQId).
// - Daily poll: anchors #btoption0 / #btoption1, one click credits.
// - Older rq quiz: #rqStartQuiz, #rqAnswerOptionN[iscorrectoption="true"].
// - A Daily set counter of "0/1" (API summary) is never shown: the cards on
//   the page give the real total; points are the second verification truth.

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

function quizFns() {
  const quizConst = source.slice(source.indexOf('const QUIZ_STOP'), source.indexOf('\n', source.indexOf('const QUIZ_STOP')));
  return new Function(
    quizConst + '\n'
    + extractFn('activityOptionText') + '\n'
    + extractFn('bingQuizOptionScore') + '\n' + extractFn('bingQuizOptions') + '\n'
    + extractFn('bingQuizBest') + '\n' + extractFn('bingQuizControl') + '\n'
    + extractFn('rqQuizStart') + '\n' + extractFn('rqQuizCorrect') + '\n'
    + extractFn('activityOptions') + '\n' + extractFn('activitySubmit') + '\n' + extractFn('activitySolved') + '\n'
    + extractFn('activityWrong') + '\n' + extractFn('quizTokens') + '\n'
    + extractFn('rankQuizOptions') + '\n' + extractFn('quizHintIndex') + '\n' + extractFn('quizSearchText') + '\n'
    + extractFn('quizSnippetText') + '\n' + extractFn('askQuizAnswer') + '\n' + extractFn('activityQuestion') + '\n'
    + extractFn('solveDailyActivity')
    + '\nreturn { bingQuizOptionScore, bingQuizOptions, bingQuizBest, bingQuizControl, rqQuizStart, rqQuizCorrect, activityOptions, activityOptionText, solveDailyActivity };')();
}

function node(tag, text, href) {
  return {
    tagName: tag, textContent: text || '', value: '', className: '', disabled: false, clicks: 0,
    getAttribute: (k) => (k === 'href' ? (href || null) : null),
    labels: [], closest: () => null,
    click() { this.clicks += 1; }
  };
}

function bingDoc(opts) {
  const links = opts.links || [];
  const ans = opts.ans || null;
  const txt = opts.text || '';
  return {
    body: { innerText: txt, textContent: txt },
    querySelectorAll(sel) {
      if (/WQCI|WQSCORE/.test(sel)) return links;
      return [];
    },
    querySelector(sel) {
      if (/btq_ansP/.test(sel)) return ans;
      if (/^\.btq_card, \.btq_opt/.test(sel)) return (links.length || ans) ? {} : null;
      if (/h1|question|title/.test(sel)) return { textContent: opts.question || 'Question?' };
      return null;
    }
  };
}

test('2.32.0: bingQuizOptionScore reads WQSCORE:1 and picks the correct option', () => {
  const f = quizFns();
  assert.equal(f.bingQuizOptionScore('https://www.bing.com/search?q=x&filters=WQSCORE%3A%221%22+WQCI%3A%22abc%22'), 1);
  assert.equal(f.bingQuizOptionScore('https://www.bing.com/search?q=x&filters=WQSCORE%3A%220%22'), 0);
  assert.equal(f.bingQuizOptionScore('https://www.bing.com/search?q=x&filters=WQSCORE:"1"'), 1);
  assert.equal(f.bingQuizOptionScore('/search?q=x&WQCI=1'), 0);
  // real option list: the second one is the right answer
  const links = [
    node('A', 'Venus', '/search?q=q1&filters=WQSCORE%3A%220%22'),
    node('A', 'Mars', '/search?q=q1&filters=WQSCORE%3A%221%22'),
    node('A', 'Mercury', '/search?q=q1&filters=WQSCORE%3A%220%22')
  ];
  const doc = bingDoc({ links });
  const best = f.bingQuizBest(doc);
  assert.ok(best, 'a marked option is found');
  assert.equal(best.node, links[1]);
  const allZero = [node('A', 'a', '/search?WQSCORE%3A%220%22'), node('A', 'b', '/search?WQSCORE%3A%220%22')];
  assert.equal(f.bingQuizBest(bingDoc({ links: allZero })), null, 'no marker: no best');
});

test('2.32.0: the solver clicks the WQSCORE:1 option, then Next, then View results', () => {
  const f = quizFns();
  // question page: option 0 wrong, option 1 right
  const links = [
    node('A', 'Venus', '/search?q=q&filters=WQSCORE%3A%220%22'),
    node('A', 'Mars', '/search?q=q&filters=WQSCORE%3A%221%22'),
    node('A', 'Mercury', '/search?q=q&filters=WQSCORE%3A%220%22')
  ];
  const qdoc = bingDoc({ links, text: 'Bing quiz' });
  const cur = { at: 1000, dwellMs: 3000 };
  assert.equal(f.solveDailyActivity(qdoc, cur, 1100), true);
  assert.equal(links[1].clicks, 1, 'the option whose link says WQSCORE:"1" is clicked');
  assert.equal(links[0].clicks, 0, 'the first option is never clicked blindly');
  assert.equal(links[2].clicks, 0);
  // same page again inside the grace window: no double click while the page loads
  assert.equal(f.solveDailyActivity(qdoc, cur, 2000), true);
  assert.equal(links[1].clicks, 1, 'no second click inside 3.2 s');

  // answer page: Next button wins over everything (even a "That's right" line)
  const nextBtn = node('BUTTON', 'Next');
  const ansPanel = { querySelector: (sel) => (/btq_nxtQues/.test(sel) ? nextBtn : null), querySelectorAll: () => [] };
  const adoc = bingDoc({ links: [], ans: ansPanel, text: 'That\'s right! You earned 10 points. Next' });
  assert.equal(f.solveDailyActivity(adoc, cur, 6000), true);
  assert.equal(nextBtn.clicks, 1, 'Next question clicked');
  assert.equal(f.solveDailyActivity(adoc, cur, 7000), true);
  assert.equal(nextBtn.clicks, 1, 'no double click on Next inside 2.6 s');

  // last question: no Next button, the "View results" link is used
  const results = node('A', 'View results', '/search?q=q&filters=WQOskey%3A%22X%22+WQId%3A%222%22');
  const ansPanel2 = { querySelector: () => null, querySelectorAll: (sel) => (/WQId|WQOskey/.test(sel) ? [results] : []) };
  const rdoc = bingDoc({ links: [], ans: ansPanel2, text: 'Great job! View results' });
  assert.equal(f.solveDailyActivity(rdoc, cur, 12000), true);
  assert.equal(results.clicks, 1, 'View results link clicked');
});

test('2.32.0: poll anchors (#btoption0) and rq quiz answers are real options', () => {
  const f = quizFns();
  const pollA = node('A', 'Option A'); pollA.id = 'btoption0';
  const pollB = node('A', 'Option B'); pollB.id = 'btoption1';
  const pollDoc = {
    body: { innerText: 'Daily poll\nWhich do you prefer?', textContent: 'Daily poll' },
    querySelectorAll(sel) {
      if (/btoption/.test(sel)) return [pollA, pollB];
      return [];
    },
    querySelector: () => null
  };
  const opts = f.activityOptions(pollDoc);
  assert.equal(opts.length, 2, '#btoption0 and #btoption1 are options');
  const cur = { at: 1000, dwellMs: 3000 };
  assert.equal(f.solveDailyActivity(pollDoc, cur, 1100), true);
  assert.equal(pollA.clicks, 1, 'a poll option is clicked (any vote counts)');
  assert.equal(pollB.clicks, 0);
  assert.ok(f.activityOptions.toString().indexOf('id^="btoption"') >= 0);
  // isActivityPage sees the quiz widget, the poll and the rq quiz on a search page
  const isAct = new Function('location', extractFn('activityOptions') + '\n' + extractFn('bingQuizOptionScore') + '\n' + extractFn('bingQuizOptions') + '\n' + extractFn('isActivityPage') + '\nreturn isActivityPage;')({ pathname: '/search' });
  assert.equal(isAct(bingDoc({ links: [node('A', 'x', '/search?WQSCORE%3A%221%22')] })), true, 'quiz widget on /search');
  assert.equal(isAct(pollDoc), true, 'poll on /search');
  assert.equal(isAct({ querySelector: (sel) => (/rqStartQuiz/.test(sel) ? {} : null), querySelectorAll: () => [] }), true, 'rq quiz on /search');
  assert.equal(isAct({ querySelector: () => null, querySelectorAll: () => [] }), false, 'a plain search page is not an activity');
  // rq quiz: correct option is marked iscorrectoption="true"
  const rq0 = node('DIV', 'A'); rq0.getAttribute = (k) => (k === 'iscorrectoption' ? 'false' : null);
  const rq1 = node('DIV', 'B'); rq1.getAttribute = (k) => (k === 'iscorrectoption' ? 'true' : null);
  const rqDoc = { querySelectorAll: (sel) => (/rqAnswerOption/.test(sel) ? [rq0, rq1] : []), querySelector: () => null };
  assert.equal(f.rqQuizCorrect(rqDoc), rq1);
  const rqCur = { at: 20000, dwellMs: 3000 };
  assert.equal(f.solveDailyActivity(rqDoc, rqCur, 20100), true);
  assert.equal(rq1.clicks, 1, 'iscorrectoption=true answer clicked');
});

test('2.32.0: dailySetCount never reports the 0/1 summary; cards and points give the truth', () => {
  const countFn = (collect, statsObj, prog) => new Function('dailySetCollect', 'stats', 'dailySetProgress', 'toInt', extractFn('dailySetCount') + '\nreturn dailySetCount;')(collect, statsObj, prog || (() => null), (v) => (v == null || v === '' ? null : parseInt(v, 10)));
  const cards3 = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const doc = (txt) => ({ body: { innerText: txt, textContent: txt }, querySelectorAll: () => [] });
  // the 2026-12 API summary "0/1" with 3 cards on the page: not a real count
  assert.equal(countFn(() => cards3, { at: Date.now(), dailySetDone: 0, dailySetMax: 1 })(doc('Daily set\nResets in 13h')), null, '0/1 summary ignored');
  // a one-item ring is ignored too
  assert.equal(countFn(() => cards3, null, () => ({ done: 0, max: 1 }))(doc('Daily set')), null, '0/1 ring ignored');
  // a real "Daily set 1/3" text is used, and 3 cards keep the total at 3
  assert.deepEqual(countFn(() => cards3, null)(doc('Your progress\nDaily set 1/3')), { done: 1, max: 3 });
  // API with a real multi-card set: used, and widened to the cards on the page
  assert.deepEqual(countFn(() => cards3, { at: Date.now(), dailySetDone: 1, dailySetMax: 3 })(doc('Daily set\nResets in 13h')), { done: 1, max: 3 });
  assert.deepEqual(countFn(() => [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], { at: Date.now(), dailySetDone: 1, dailySetMax: 3 })(doc('')), { done: 1, max: 4 }, 'cards widen the total');
  // no source at all: null, never invented
  assert.equal(countFn(() => [], { at: Date.now(), dailySetDone: 0, dailySetMax: 1 })(doc('Daily set company')), null);
});

test('2.32.0: the panel never shows a 1-card Daily set (mergeStats, goalsForDisplay)', () => {
  const merge = extractFn('mergeStats');
  assert.match(merge, /const skipDs = src\.dailySetMax != null && Number\(src\.dailySetMax\) < 2;/);
  assert.match(merge, /if \(skipDs\) \{ src\.dailySetDone = null; src\.dailySetMax = null; src\.dailySet = null; \}/);
  assert.match(source, /const max = st && st\.dailySetMax != null \? Number\(st\.dailySetMax\) : null;\s*if \(max && max >= 2\) \{/);
  // wiring: the generic card path reads the clean title and dedupes on it, the
  // structured link path covers the real containers
  assert.match(source, /#daily_set_card a\[href\], \[id\*="daily_set" i\] a\[href\], \[id\*="dailySet" i\] a\[href\]/);
  assert.match(source, /const id = clean \? dailySetSlug\(clean\) : info\.id;\s*if \(!id \|\| seen\[id\]\) continue;/);
});

test('2.32.0: a pending Default search without a percent still gets its bounded push', () => {
  const live = extractFn('livePlanFromStats');
  assert.match(live, /const needOf = function \(g, fallback\) \{/);
  assert.match(live, /if \(g\.progress && g\.progress\.max > 0\) \{/);
  assert.match(live, /goalSearches = Math\.max\(needOf\(def, 15\), needOf\(exp, 10\)\);/);
  const tick = extractFn('tickDailySet');
  assert.match(tick, /if \(now - cur\.verifyAt < 6500\) \{ render\(\); return true; \}/);
  assert.match(tick, /const ptsUp = \(cur\.beforePoints != null && stNow\.points != null && Number\(stNow\.points\) > Number\(cur\.beforePoints\)\)\s*\|\| \(cur\.beforeToday != null && stNow\.today != null && Number\(stNow\.today\) > Number\(cur\.beforeToday\)\);/);
  assert.match(tick, /cardsNow\.every\(function \(c\) \{ return ds\.done\.indexOf\(c\.id\) >= 0; \}\)\) \{\s*ds\.finished = true;/);
  assert.match(source, /function onDashboardPage\(doc\) \{/);
  assert.match(tick, /if \(!onDashboardPage\(document\)\) \{/);
  assert.match(source, /stats\.dailySetLocal = true/);
  assert.match(source, /stats\.dailySetLocal !== true/);
  assert.match(tick, /beforePoints: \(typeof stats === 'object' && stats && stats\.points != null\) \? Number\(stats\.points\) : null/);
});
