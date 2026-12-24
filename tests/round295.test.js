'use strict';

// 2.96.0 checks (no browser, no network):
// 1) goalForecast gives the date the goal is reached at today's pace and the
//    days left, with the year only when it changes;
// 2) it stays hidden when the goal is reached, the coupon covers it, or there
//    is no daily pace yet;
// 3) the forecast is wired in the goal box, the chip title and the styles;
// 4) the research doc and the version pins.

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

const TODAY = '2026-12-24';
const forecastFns = () => new Function(
  "const todayKey = () => '2026-12-24';\n" +
  extractFn('fmtPts') + '\n' + extractFn('goalMath') + '\n' + extractFn('goalForecast') + '\n' +
  'return { fmtPts, goalMath, goalForecast };'
)();

test('2.96.0: goalForecast gives the date and the days left', () => {
  const fns = forecastFns();
  const g = fns.goalMath(9346, 15000, 120);
  assert.equal(g.days, 48);
  const fc = fns.goalForecast(g, TODAY);
  assert.equal(fc.days, 48);
  assert.equal(fc.key, '2027-02-10');
  assert.equal(fc.label, 'Feb 10, 2027');
  assert.equal(fc.need, 15000);
  assert.equal(fc.pace, 120);
  assert.equal(fc.text, 'at this pace: 15,000 pts on Feb 10, 2027 · 48 days to go');
  const live = fns.goalForecast(fns.goalMath(11778, 13000, 310), TODAY);
  assert.equal(live.days, 4);
  assert.equal(live.key, '2026-12-28');
  assert.equal(live.label, 'Dec 28');
  assert.equal(live.text, 'at this pace: 13,000 pts on Dec 28 · 4 days to go');
  const one = fns.goalForecast(fns.goalMath(9900, 10000, 100), TODAY);
  assert.equal(one.days, 1);
  assert.equal(one.label, 'Dec 25');
  assert.equal(one.text, 'at this pace: 10,000 pts on Dec 25 · 1 day to go');
  const nextYear = fns.goalForecast({ need: 10000, days: 8, pace: 100 }, TODAY);
  assert.equal(nextYear.key, '2027-01-01');
  assert.equal(nextYear.label, 'Jan 1, 2027');
  const newYear = fns.goalForecast({ need: 10000, days: 1, pace: 100 }, '2026-12-31');
  assert.equal(newYear.key, '2027-01-01');
  assert.equal(newYear.label, 'Jan 1, 2027');
  const leap = fns.goalForecast({ need: 10000, days: 1, pace: 100 }, '2028-02-28');
  assert.equal(leap.key, '2028-02-29');
  assert.equal(leap.label, 'Feb 29');
});

test('2.96.0: goalForecast stays hidden when there is nothing to forecast', () => {
  const fns = forecastFns();
  assert.equal(fns.goalForecast(null, TODAY), null);
  assert.equal(fns.goalForecast(fns.goalMath(15000, 15000, 120), TODAY), null);
  assert.equal(fns.goalForecast(fns.goalMath(15000, 15000, 120), TODAY), null);
  const coupon = fns.goalMath(14800, 15000, 120, 200);
  assert.equal(coupon.reachedWithCoupon, true);
  assert.equal(fns.goalForecast(coupon, TODAY), null);
  assert.equal(fns.goalForecast(fns.goalMath(9346, 15000, null), TODAY), null);
  assert.equal(fns.goalForecast(fns.goalMath(9346, 15000, 0), TODAY), null);
  assert.equal(fns.goalForecast({ need: 15000, days: null, pace: 120 }, TODAY), null);
  assert.equal(fns.goalForecast({ need: 15000, days: NaN, pace: 120 }, TODAY), null);
  assert.equal(fns.goalForecast({ need: 15000, days: 0, pace: 120 }, TODAY), null);
  assert.equal(fns.goalForecast({ need: 15000, days: 48, pace: 120 }, 'not-a-date'), null);
  const fallback = fns.goalForecast({ need: 15000, days: 48, pace: 120 }, '');
  assert.equal(fallback.text, 'at this pace: 15,000 pts on Feb 10, 2027 · 48 days to go');
});

test('2.96.0: the forecast is wired in the goal box and the chip title', () => {
  assert.match(source, /function goalForecast\(g, today\) \{/);
  assert.match(source, /const goalForecast = el\('div', \{ class: 'goal-forecast', hidden: true, text: '' \}\);/);
  assert.match(source, /goalBox\.insertBefore\(goalForecast, goalCoupon\);/);
  assert.match(source, /refs\.goalForecast = goalForecast;/);
  assert.match(source, /const fc = signedOut \? null : goalForecast\(reached, todayKey\(\)\);/);
  assert.match(source, /refs\.goalForecast\.hidden = !fc;\s*refs\.goalForecast\.textContent = '';/);
  assert.match(source, /refs\.goalForecast\.appendChild\(el\('span', \{ class: 'gf-lead', text: 'at this pace: ' \}\)\);/);
  assert.match(source, /refs\.goalForecast\.appendChild\(el\('b', \{ class: 'gf-date', text: fmtPts\(fc\.need\) \+ ' pts on ' \+ fc\.label \}\)\);/);
  assert.match(source, /refs\.goalForecast\.appendChild\(el\('span', \{ class: 'gf-days', text: ' \\u00b7 ' \+ fc\.days \+ \(fc\.days === 1 \? ' day' : ' days'\) \+ ' to go' \}\)\);/);
  assert.match(source, /refs\.goalForecast\.title = 'At ' \+ fmtPts\(fc\.pace\) \+ ' pts a day, the goal is reached on ' \+ fc\.label/);
  assert.match(source, /const fcBall = reached && goal && !signedOut \? goalForecast\(reached, todayKey\(\)\) : null;/);
  assert.match(source, /\(fcBall \? ' · on ' \+ fcBall\.label : ''\)/);
});

test('2.96.0: the forecast has its styles', () => {
  assert.match(source, /'\.goal-forecast\{margin-top:5px;font-size:11px;font-weight:700;color:var\(--dim\);line-height:1\.35;text-wrap:pretty;overflow-wrap:anywhere\}'/);
  assert.match(source, /'\.goal-forecast\[hidden\]\{display:none\}'/);
  assert.match(source, /'\.goal-forecast \.gf-date\{font-weight:800;color:var\(--brass\);font-variant-numeric:tabular-nums\}'/);
  assert.match(source, /'\.goal-forecast \.gf-days\{color:var\(--dim\);font-variant-numeric:tabular-nums\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.goal-forecast\{margin-top:3px;font-size:10\.5px;line-height:1\.3\}'/);
});

test('2.96.0: the research doc covers the forecast', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-2.95.0.md'), 'utf8');
  for (const word of ['goalForecast', 'at this pace', 'Feb 10, 2027', 'paceOf', '2.95.0']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('2.96.0: version pins', () => {
  assert.match(source, /@version\s+2\.96\.0/);
  assert.match(source, /const VERSION = '2\.96\.0';/);
});
