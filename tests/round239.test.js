'use strict';

// 2.41.1 checks (no browser, no network): RGB accent toggle now drives the
// --brass custom property from JS every 90 ms, so every accent piece cycles.
// Off by default, remembered in GM storage, static under prefers-reduced-motion.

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

test('2.41.1: rgbModeOf accepts only on and falls back to off', () => {
  const { rgbModeOf } = rgbScope();
  assert.equal(rgbModeOf('on'), 'on');
  assert.equal(rgbModeOf('off'), 'off');
  assert.equal(rgbModeOf('ON'), 'off');
  assert.equal(rgbModeOf(''), 'off');
  assert.equal(rgbModeOf(null), 'off');
  assert.equal(rgbModeOf(undefined), 'off');
  assert.equal(rgbModeOf(1), 'off');
});

test('2.41.1: nextRgbMode toggles on and off', () => {
  const { nextRgbMode } = rgbScope();
  assert.equal(nextRgbMode('off'), 'on');
  assert.equal(nextRgbMode('on'), 'off');
  assert.equal(nextRgbMode(undefined), 'on');
  assert.equal(nextRgbMode('junk'), 'on');
});

test('2.41.1: header button, storage key and paint wiring are present', () => {
  assert.match(source, /const RGB_KEY = 'ra_rgb_v1';/);
  assert.match(source, /const rgbBtn = el\('button', \{ class: 'rgbbtn', type: 'button', 'aria-pressed': 'false'/);
  assert.match(source, /rgbBtn,\n            uiBtn,\n            minBtn/);
  assert.match(source, /rgbBtn: rgbBtn/);
  assert.match(source, /rgbBtn\.addEventListener\('click', function \(\) \{\n            rgbMode = nextRgbMode\(rgbMode\);/);
  assert.match(source, /GM_setValue\(RGB_KEY, rgbMode\)/);
  assert.match(source, /refs\.card\.setAttribute\('data-rgb', rgbModeOf\(rgbMode\) === 'on' \? 'on' : 'off'\);/);
  assert.match(source, /startRgbLoop\(\);/);
  assert.match(source, /refs\.rgbBtn\.setAttribute\('aria-pressed', rgbModeOf\(rgbMode\) === 'on' \? 'true' : 'false'\);/);
});

test('2.41.1: RGB drives the --brass variable from JS and keeps cycling under reduced motion', () => {
  const fns = new Function('RGB_PERIOD_MS', extractFn('rgbHue') + '\n' + extractFn('rgbAccent') + '\nreturn { rgbHue, rgbAccent };')(10000);
  assert.equal(fns.rgbHue(0), 0);
  assert.equal(fns.rgbHue(2500), 90);
  assert.equal(fns.rgbHue(5000), 180);
  assert.equal(fns.rgbHue(10000), 0);
  assert.equal(fns.rgbHue(-2500), 270, 'negative time still maps into the wheel');
  assert.equal(fns.rgbAccent(2500), 'hsl(90, 76%, 59%)');
  const mkCard = () => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, style: { props: {}, setProperty(k, v) { this.props[k] = v; }, removeProperty(k) { delete this.props[k]; } } });
  const mk = (mode, reduce, card, btn) => new Function('refs', 'rgbMode', 'rgbReduced', 'RGB_PERIOD_MS',
    extractFn('rgbModeOf') + '\n' + extractFn('rgbHue') + '\n' + extractFn('rgbAccent') + '\n' + extractFn('paintRgb') + '\nreturn paintRgb;')({ card, rgbBtn: btn }, mode, () => reduce, 10000);
  const cardOn = mkCard(); const btnOn = { textContent: 'rgb' };
  mk('on', false, cardOn, btnOn)(2500);
  assert.equal(cardOn.attrs['data-rgb'], 'on');
  assert.equal(cardOn.style.props['--brass'], 'hsl(90, 76%, 59%)', 'the accent variable itself changes hue');
  assert.equal(cardOn.style.props['--brass-ink'], '#141005');
  assert.equal(btnOn.textContent, 'rgb on');
  const cardOff = mkCard(); cardOff.style.props['--brass'] = 'stale'; const btnOff = { textContent: 'rgb on' };
  mk('off', false, cardOff, btnOff)(2500);
  assert.equal(cardOff.attrs['data-rgb'], 'off');
  assert.equal(cardOff.style.props['--brass'], undefined, 'off restores the brass theme');
  assert.equal(btnOff.textContent, 'rgb');
  const cardR = mkCard(); const btnR = { textContent: 'rgb' };
  mk('on', true, cardR, btnR)(2500);
  assert.equal(cardR.style.props['--brass'], 'hsl(90, 76%, 59%)', '2.50.0: RGB keeps cycling under reduced motion, never a fixed violet');
  assert.equal(btnR.textContent, 'rgb on');
  assert.equal(cardR.attrs['data-rgb'], 'on');
  const wrapR = mkCard(); const cardW = mkCard();
  new Function('refs', 'rgbMode', 'RGB_PERIOD_MS', extractFn('rgbModeOf') + '\n' + extractFn('rgbHue') + '\n' + extractFn('rgbAccent') + '\n' + extractFn('paintRgb') + '\nreturn paintRgb;')({ card: cardW, wrap: wrapR, rgbBtn: { textContent: 'rgb' } }, 'on', 10000)(2500);
  assert.equal(wrapR.style.props['--brass'], 'hsl(90, 76%, 59%)', 'the chip follows the RGB accent too');
  assert.ok(!/@keyframes ra-hue|animation:ra-hue/.test(source), 'the old filter animation is gone');
  assert.match(source, /\.rgbbtn\[aria-pressed="true"\]\{border-color:transparent;color:#141005;background:linear-gradient\(90deg,#ff6b6b,#f7c948,#67d391,#5aa9f7,#b07cf7\)/);
  assert.match(source, /if \(rgbModeOf\(rgbMode\) !== 'on' \|\| typeof setInterval !== 'function'\) return;/);
});

test('2.41.1: version pins', () => {
  assert.match(source, /@version\s+2\.97\.0/);
  assert.match(source, /const VERSION = '2.97.0';/);
});
