'use strict';

// 2.93.0 checks (no browser, no network):
// 1) Simple mode shows one small pill under the status: today's points and
//    the streak. When the streak is at risk the warn pill takes its place;
// 2) long goal titles are cut at a word, not in the middle of one;
// 3) version pins.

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

test('2.93.0: Simple shows today\'s points and the streak in one small pill', () => {
  assert.match(source, /const simpleStat = el\('div', \{ class: 'simplestat', hidden: true, text: '', title: "Today's points and your daily streak from your Rewards account" \}\);/);
  assert.match(source, /card\.insertBefore\(riskLine, lastAct\);\n        card\.insertBefore\(simpleStat, lastAct\);/);
  assert.match(source, /refs\.doneBtn = doneBtn;\n        refs\.simpleStat = simpleStat;/);
  assert.match(source, /if \(refs\.simpleStat\) \{\s*const bits = \[\];\s*if \(stats\.today != null\) bits\.push\(fmtPts\(stats\.today\) \+ ' pts earned today'\);\s*if \(info && !info\.atRisk\) bits\.push\(info\.text\);\s*const showStat = bits\.length > 0 && !\(info && info\.atRisk\);\s*refs\.simpleStat\.hidden = !showStat;\s*if \(showStat\) refs\.simpleStat\.textContent = bits\.join\(' · '\);\s*\}/);
});

test('2.93.0: the Simple pill is hidden in Advanced and has its own style', () => {
  assert.match(css, /'\.simplestat\{display:flex;width:fit-content;max-width:calc\(100% - 28px\);align-items:center;margin:6px 14px 0;padding:4px 10px;border-radius:99px;border:1px solid var\(--line\);background:color-mix\(in srgb,var\(--panel2\) 60%,transparent\);font-size:11\.5px;font-weight:700;color:var\(--dim\);line-height:1\.35;text-wrap:pretty\}'/);
  assert.match(css, /'\.simplestat\[hidden\]\{display:none\}'/);
  assert.match(css, /'\.card\[data-ui="advanced"\] \.simplestat\{display:none\}'/);
});

test('2.93.0: cutTitle cuts a long title at a word, not in the middle of one', () => {
  const cutTitle = new Function(extractFn('cutTitle') + '\nreturn cutTitle;')();
  assert.equal(cutTitle('Bing Star'), 'Bing Star');
  assert.equal(cutTitle(''), '');
  assert.equal(cutTitle(null), '');
  assert.equal(cutTitle('  a   b  '), 'a b');
  const long = 'Get 100 points. Use the search box on the Windows taskbar to search the web, fin';
  assert.equal(long.length, 80);
  assert.equal(cutTitle(long, 59), 'Get 100 points. Use the search box on the Windows taskbar…');
  assert.ok(cutTitle(long, 59).length <= 59);
  assert.ok(!/fin/.test(cutTitle(long, 59)), 'the cut word is gone');
  const quest = 'December trends to explore: shopping, seasonal essentials, tech, an';
  assert.equal(cutTitle(quest, 59), 'December trends to explore: shopping, seasonal…');
  const word = 'a'.repeat(80);
  assert.equal(cutTitle(word, 59), 'a'.repeat(58) + '…');
  assert.equal(cutTitle('short title', 59), 'short title');
});

test('2.93.0: the goal row shows the word-cut title and keeps the full text in the tooltip', () => {
  assert.match(source, /el\('span', \{ class: 'gt', text: g\.title, title: g\.title \}\),/);
  assert.match(source, /const gt = row\.querySelector\('\.gt'\);\n                    if \(gt\) gt\.textContent = cutTitle\(g\.title, 59\);/);
});

test('2.93.0: version pins', () => {
  assert.match(source, /@version\s+2\.93\.0/);
  assert.match(source, /const VERSION = '2\.93\.0';/);
});
