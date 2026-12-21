'use strict';

// 2.39.0 checks (no browser, no network): RGB accent toggle. The panel header
// gains an `rgb` button that turns on a hue cycle on the accent pieces (mark,
// Start button, progress fills, goal bars). Off by default, remembered in GM
// storage, ignored under prefers-reduced-motion.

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

const rgbScope = () => new Function(
  extractFn('rgbModeOf') + '\n' + extractFn('nextRgbMode') + '\nreturn { rgbModeOf, nextRgbMode };'
)();

test('2.39.0: rgbModeOf accepts only on and falls back to off', () => {
  const { rgbModeOf } = rgbScope();
  assert.equal(rgbModeOf('on'), 'on');
  assert.equal(rgbModeOf('off'), 'off');
  assert.equal(rgbModeOf('ON'), 'off');
  assert.equal(rgbModeOf(''), 'off');
  assert.equal(rgbModeOf(null), 'off');
  assert.equal(rgbModeOf(undefined), 'off');
  assert.equal(rgbModeOf(1), 'off');
});

test('2.39.0: nextRgbMode toggles on and off', () => {
  const { nextRgbMode } = rgbScope();
  assert.equal(nextRgbMode('off'), 'on');
  assert.equal(nextRgbMode('on'), 'off');
  assert.equal(nextRgbMode(undefined), 'on');
  assert.equal(nextRgbMode('junk'), 'on');
});

test('2.39.0: header button, storage key and paint wiring are present', () => {
  assert.match(source, /const RGB_KEY = 'ra_rgb_v1';/);
  assert.match(source, /const rgbBtn = el\('button', \{ class: 'rgbbtn', type: 'button', 'aria-pressed': 'false'/);
  assert.match(source, /rgbBtn,\n            uiBtn,\n            minBtn/);
  assert.match(source, /rgbBtn: rgbBtn/);
  assert.match(source, /rgbBtn\.addEventListener\('click', function \(\) \{\n            rgbMode = nextRgbMode\(rgbMode\);/);
  assert.match(source, /GM_setValue\(RGB_KEY, rgbMode\)/);
  assert.match(source, /refs\.card\.setAttribute\('data-rgb', rgbModeOf\(rgbMode\)\);/);
  assert.match(source, /refs\.rgbBtn\.setAttribute\('aria-pressed', rgbModeOf\(rgbMode\) === 'on' \? 'true' : 'false'\);/);
});

test('2.39.0: hue cycle runs only with data-rgb on and stops under reduced motion', () => {
  assert.match(source, /@keyframes ra-hue\{from\{filter:hue-rotate\(0deg\)\}to\{filter:hue-rotate\(360deg\)\}\}/);
  assert.match(source, /\.card\[data-rgb="on"\] \.mark,\.card\[data-rgb="on"\] \.cta,\.card\[data-rgb="on"\] \.fill,\.card\[data-rgb="on"\] \.goal-fill,\.card\[data-rgb="on"\] \.gbar i\{animation:ra-hue 6s linear infinite\}/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.card\[data-rgb="on"\] \.mark,[^}]*\{animation:none\}\}/);
  assert.ok(!/\.mark\{[^}]*animation:ra-hue/.test(source), 'the mark does not cycle without the toggle');
});

test('2.39.0: version pins', () => {
  assert.match(source, /@version\s+2\.39\.0/);
  assert.match(source, /const VERSION = '2\.39\.0';/);
});
