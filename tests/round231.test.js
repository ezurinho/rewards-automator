'use strict';

// 2.31.0 checks (no browser, no network):
// 1) metadata and version pin are 2.31.0;
// 2) the quiz answer is looked up, not guessed: options are ranked against
//    Bing result text (token hits + verbatim phrase), a marked correct option
//    wins first, and nothing found keeps the plain order;
// 3) the activity solver follows the ranked order: a wrong answer gets the
//    next ranked option right away, a marked correct option is clicked first,
//    and the search callback re-orders the picks;
// 4) the search text carries the question and the options, and result HTML is
//    reduced to plain text.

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
const quizConst = source.slice(source.indexOf('const QUIZ_STOP'), source.indexOf('\n', source.indexOf('const QUIZ_STOP')));

function quizFns() {
  return new Function(
    quizConst + '\n'
    + extractFn('activityOptions') + '\n' + extractFn('activitySubmit') + '\n' + extractFn('activitySolved') + '\n'
    + extractFn('activityOptionText') + '\n' + extractFn('activityWrong') + '\n' + extractFn('quizTokens') + '\n'
    + extractFn('rankQuizOptions') + '\n' + extractFn('quizHintIndex') + '\n' + extractFn('quizSearchText') + '\n'
    + extractFn('quizSnippetText') + '\n' + extractFn('askQuizAnswer') + '\n' + extractFn('activityQuestion') + '\n' + extractFn('solveDailyActivity')
    + '\nreturn { activityOptions, activitySubmit, activitySolved, activityOptionText, activityWrong, quizTokens, rankQuizOptions, quizHintIndex, quizSearchText, quizSnippetText, activityQuestion, solveDailyActivity };')();
}

test('2.31.0: metadata and version pin', () => {
  assert.match(source, /@version\s+2\.31\.0/);
  assert.match(source, /const VERSION = '2\.31\.0';/);
});

test('2.31.0: rankQuizOptions puts the option the results back first', () => {
  const { rankQuizOptions } = quizFns();
  const opts = ['Mercury', 'Venus', 'Mars', 'Jupiter'];
  const results = 'The Red Planet: Mars is often called the Red Planet because of iron oxide on its surface. Other planets include gas giants far away from the sun.';
  const r = rankQuizOptions('Which planet is known as the Red Planet?', opts, results);
  assert.equal(r.found, true);
  assert.equal(r.order[0], 2, 'Mars first');
  // verbatim phrase bonus
  const r2 = rankQuizOptions('Who wrote Hamlet?', ['Charles Dickens', 'William Shakespeare', 'Mark Twain'], 'Hamlet was written by William Shakespeare around 1600.');
  assert.equal(r2.order[0], 1);
  // nothing matches: plain order, found false
  const r3 = rankQuizOptions('What is the capital of Peru?', ['Lima', 'Quito', 'Bogota'], 'Completely unrelated text about engines and tires.');
  assert.equal(r3.found, false);
  assert.deepEqual(r3.order, [0, 1, 2]);
  // empty option texts never win
  const r4 = rankQuizOptions('Q?', ['', ''], 'anything');
  assert.equal(r4.found, false);
});

test('2.31.0: quizHintIndex reads a marked correct option from the page', () => {
  const { quizHintIndex } = quizFns();
  const plain = (text) => ({ textContent: text, className: '', getAttribute: () => null, closest: () => null });
  const marked = { textContent: 'Mars', className: 'btoption correct', getAttribute: () => null, closest: () => null };
  assert.equal(quizHintIndex({}, [plain('Venus'), marked, plain('Mercury')]), 1);
  assert.equal(quizHintIndex({}, [plain('Venus'), plain('Mercury')]), -1);
  const wrongMark = { textContent: 'x', className: 'incorrect', getAttribute: () => null, closest: () => null };
  assert.equal(quizHintIndex({}, [wrongMark, plain('y')]), -1, 'an incorrect mark is not a hint');
  const withParent = { textContent: 'z', className: '', getAttribute: () => null, closest: () => ({ className: 'correct' }) };
  assert.equal(quizHintIndex({}, [plain('a'), withParent]), 1);
});

test('2.31.0: quizSearchText carries question and options, quizSnippetText strips HTML', () => {
  const { quizSearchText, quizSnippetText } = quizFns();
  const s = quizSearchText('Which planet is the Red Planet?', ['Venus', 'Mars', 'Mercury']);
  assert.match(s.url, /^https:\/\/www\.bing\.com\/search\?q=/);
  assert.match(decodeURIComponent(s.url), /Red Planet/);
  assert.match(decodeURIComponent(s.url), /Mars/);
  assert.match(decodeURIComponent(s.url), /answer/);
  const txt = quizSnippetText('<html><script>var x=1;</script><style>.a{}</style><body><li class="b_algo"><h2>Mars</h2><p>The Red Planet &amp; more</p></li></body></html>');
  assert.equal(txt.indexOf('var x'), -1, 'scripts removed');
  assert.equal(txt.indexOf('.a{}'), -1, 'styles removed');
  assert.ok(txt.indexOf('The Red Planet') >= 0);
  assert.equal(txt.indexOf('<'), -1);
});

test('2.31.0: activityWrong detects a wrong-answer page and never fights the success marker', () => {
  const { activityWrong } = quizFns();
  const doc = (t) => ({ body: { innerText: t, textContent: t } });
  assert.equal(activityWrong(doc('Sorry, that\'s not right. Try again.')), true);
  assert.equal(activityWrong(doc('Incorrect')), true);
  assert.equal(activityWrong(doc('Thank you for playing')), false);
  assert.equal(activityWrong(doc('That\'s right! You earned 10 points. Try again tomorrow')), false, 'success wins');
});

test('2.31.0: the solver follows the ranked order, prefers the hinted option and skips fast on a wrong answer', () => {
  const fns = quizFns();
  const mk = (name, text, cls) => ({ name, textContent: text || '', value: '', className: cls || '', clicks: 0, disabled: false, tagName: 'BUTTON', labels: [], closest: () => null, getAttribute: () => null, click() { this.clicks += 1; } });
  let bodyText = '';
  let optNodes = [];
  const sub = mk('submit', 'Submit');
  const doc = {
    body: { get innerText() { return bodyText; }, get textContent() { return bodyText; } },
    querySelectorAll(sel) {
      if (/radio|role="radio"|btoption|option/.test(sel)) return optNodes;
      if (/button|submit/.test(sel)) return [sub];
      return [];
    },
    querySelector(sel) {
      if (/h1|question|title/.test(sel)) return { textContent: 'Which planet is the Red Planet?' };
      return null;
    }
  };
  // 1) ranked order: Mars (index 2) is the answer found by the search
  optNodes = [mk('a', 'Mercury'), mk('b', 'Venus'), mk('c', 'Mars')];
  const cur = { at: 1000, dwellMs: 3000, q: 'Which planet is the Red Planet?', order: [2, 0, 1] };
  assert.equal(fns.solveDailyActivity(doc, cur, 1100), true);
  assert.equal(optNodes[2].clicks, 1, 'best-ranked option clicked first');
  assert.equal(optNodes[0].clicks, 0);
  assert.equal(fns.solveDailyActivity(doc, cur, 1200), true);
  assert.equal(sub.clicks, 1);
  // wrong answer shows up: next pick comes after 700 ms (not the full 1800 ms)
  bodyText = 'Not quite. That\'s not right.';
  assert.equal(fns.solveDailyActivity(doc, cur, 1500), true, 'still inside the 700 ms grace');
  assert.equal(fns.solveDailyActivity(doc, cur, 2000), true);
  assert.equal(cur.phase, 'pick');
  assert.equal(cur.tried, 1);
  bodyText = '';
  assert.equal(fns.solveDailyActivity(doc, cur, 2100), true);
  assert.equal(optNodes[0].clicks, 1, 'second-ranked option next (index 0)');
  assert.equal(optNodes[1].clicks, 0);
  // 2) a page-marked correct option wins over any order
  optNodes = [mk('a', 'Venus'), mk('b', 'Mars', 'correct'), mk('c', 'Mercury')];
  const cur2 = { at: 5000, dwellMs: 3000 };
  assert.equal(fns.solveDailyActivity(doc, cur2, 5100), true);
  assert.equal(optNodes[1].clicks, 1, 'hinted option clicked first');
  assert.deepEqual(cur2.order.slice(0, 1), [1]);
});

test('2.31.0: solveDailyActivity asks for the searched answer and re-orders when it arrives', () => {
  // the source wires the search: askQuizAnswer(q, texts, cb) sets cur.order
  const solve = extractFn('solveDailyActivity');
  assert.match(solve, /askQuizAnswer\(q, texts, function \(found\) \{/);
  assert.match(solve, /if \(found && found\.length === options\.length\) \{\s*cur\.order = found;/);
  assert.match(solve, /quizHintIndex\(doc, options\)/);
  assert.match(solve, /activityWrong\(doc\)/);
  assert.match(extractFn('askQuizAnswer'), /fetch\(s\.url, \{ credentials: 'include' \}\)/);
  assert.match(extractFn('askQuizAnswer'), /setTimeout\(function \(\) \{ finish\(null\); \}, 6000\)/);
});
