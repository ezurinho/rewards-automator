'use strict';

// 2.99.0 checks (no browser, no network):
// 1) Simple mode shows the points left today in one more small pill;
// 2) the pill is hidden in Advanced, when nothing is left, when signed out
//    and when the streak warning pill shows;
// 3) the research doc lists the 2026 ways to earn points;
// 4) version pins.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const cssMatch = source.match(/const CSS = \[([\s\S]*?)\]\.join\('\\n'\);/);
assert.ok(cssMatch, 'the CSS array is in the userscript');
const css = cssMatch[1];

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

const LEFT_BLOCK = source.match(/if \(refs\.leftStat\) \{[\s\S]*?\n            \}/);
assert.ok(LEFT_BLOCK, 'the left pill render block is in the userscript');
const fmtPts = new Function(extractFn('fmtPts') + '\nreturn fmtPts;')();
const paintLeft = new Function('refs', 'signedOut', 'info', 'pointsLeftToday', 'fmtPts', 'stats', LEFT_BLOCK[0]);

const runLeft = (left, opts) => {
  const o = opts || {};
  const refs = { leftStat: { hidden: true, textContent: '' } };
  paintLeft(refs, o.signedOut === true, o.info || null, () => left, fmtPts, {});
  return refs.leftStat;
};

test('2.99.0: Simple shows the points left today in one more small pill', () => {
  assert.match(source, /const leftStat = el\('div', \{ class: 'leftstat', hidden: true, text: '', title: 'Points you can still get today: searches, Daily set, Explore on Bing, Keep earning cards, Read to earn and ready-to-claim points' \}\);/);
  assert.match(source, /card\.insertBefore\(simpleStat, lastAct\);\n        card\.insertBefore\(leftStat, lastAct\);/);
  assert.match(source, /refs\.simpleStat = simpleStat;\n        refs\.leftStat = leftStat;/);
  assert.match(source, /if \(refs\.leftStat\) \{\s*const leftNow = signedOut \? null : pointsLeftToday\(stats\);\s*const showLeft = leftNow != null && leftNow > 0 && !\(info && info\.atRisk\);\s*refs\.leftStat\.hidden = !showLeft;\s*if \(showLeft\) refs\.leftStat\.textContent = fmtPts\(leftNow\) \+ ' pts left today';\s*\}/);
});

test('2.99.0: the Simple left pill is hidden in Advanced and has its own style', () => {
  assert.match(css, /'\.leftstat\{display:flex;width:fit-content;max-width:calc\(100% - 28px\);align-items:center;margin:6px 14px 0;padding:4px 10px;border-radius:99px;border:1px solid color-mix\(in srgb,var\(--brass\) 45%,var\(--line\)\);background:var\(--panel\);font-size:11\.5px;font-weight:700;color:var\(--brass\);line-height:1\.35;text-wrap:pretty\}'/);
  assert.match(css, /'\.leftstat\[hidden\]\{display:none\}'/);
  assert.match(css, /'\.card\[data-ui="advanced"\] \.leftstat\{display:none\}'/);
});

test('2.99.0: the left pill shows only when points are left and the streak is safe', () => {
  const shown = runLeft(613);
  assert.equal(shown.hidden, false);
  assert.equal(shown.textContent, '613 pts left today');
  const big = runLeft(1234);
  assert.equal(big.hidden, false);
  assert.equal(big.textContent, '1,234 pts left today');
  assert.equal(runLeft(0).hidden, true);
  assert.equal(runLeft(null).hidden, true);
  assert.equal(runLeft(613, { signedOut: true }).hidden, true);
  assert.equal(runLeft(613, { info: { atRisk: true } }).hidden, true);
  assert.equal(runLeft(613, { info: { atRisk: false } }).hidden, false);
});

test('2.99.0: the left pill and the Advanced chip read the same live numbers', () => {
  assert.match(source, /if \(refs\.todayPts\) \{\s*const left = signedOut \? null : pointsLeftToday\(stats\);\s*refs\.todayPts\.hidden = left == null \|\| left <= 0;\s*if \(left != null && left > 0\) \{\s*refs\.todayPts\.textContent = '~' \+ fmtPts\(left\) \+ ' pts left today';/);
  assert.match(LEFT_BLOCK[0], /pointsLeftToday\(stats\)/);
});

test('2.99.0: the research doc lists the 2026 ways to earn points', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-2.89.0.md'), 'utf8');
  for (const word of ['Bing search', 'Daily set', 'Explore on Bing', 'Keep earning', 'Read to earn', 'check-in', 'punch card', 'Xbox', 'Edge', 'default search', 'Image Creator', 'Today in History']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
  assert.match(doc, /2\.89\.1/);
});

test('2.99.0: version pins', () => {
  assert.match(source, /@version\s+2\.99\.0/);
  assert.match(source, /const VERSION = '2\.99\.0';/);
});
