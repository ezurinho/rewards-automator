'use strict';

// 2.37.0 checks (no browser, no network): live countdown to the next Bing-day
// reset. The panel now shows "next daily reset in 7h 12m" under the daily line,
// visible in Simple and Advanced, refreshed every tick. The text comes from
// dailyDayResetAt (2.36.0), so it follows the Pacific midnight boundary
// (08:00 UTC in winter, 07:00 UTC in summer) and never goes negative.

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

const resetScope = () => {
  const code = [
    "const DAILY_RESET_TZ = 'America/Los_Angeles';",
    extractFn('dailyDayKey'),
    extractFn('dailyDayResetAt'),
    extractFn('fmtResetIn'),
    extractFn('resetCountdownText'),
    'return { dailyDayResetAt, fmtResetIn, resetCountdownText };'
  ].join('\n');
  return new Function(code)();
};

test('2.37.0: fmtResetIn shows hours+minutes, minutes+seconds, seconds and clamps negative input', () => {
  const { fmtResetIn } = resetScope();
  assert.equal(fmtResetIn(7 * 3600000 + 12 * 60000 + 40000), '7h 12m');
  assert.equal(fmtResetIn(24 * 3600000), '24h 00m');
  assert.equal(fmtResetIn(3600000), '1h 00m');
  assert.equal(fmtResetIn(59 * 60000 + 59000), '59m 59s');
  assert.equal(fmtResetIn(61000), '1m 01s');
  assert.equal(fmtResetIn(9000), '9s');
  assert.equal(fmtResetIn(0), '0s');
  assert.equal(fmtResetIn(-5000), '0s', 'never negative');
});

test('2.37.0: resetCountdownText follows the 08:00 UTC winter boundary and the 07:00 UTC summer one', () => {
  const { resetCountdownText } = resetScope();
  // Winter, 03:12 UTC -> next boundary 08:00 UTC, 4h 48m away.
  assert.equal(resetCountdownText(Date.parse('2026-12-21T03:12:00Z')), 'next daily reset in 4h 48m');
  // 07:59:50 UTC -> 10-11 s left (seconds form under a minute; the boundary is detected within 1 s).
  assert.match(resetCountdownText(Date.parse('2026-12-21T07:59:50Z')), /^next daily reset in (10|11)s$/);
  // At the boundary the new Bing day starts: next reset is 24 h later.
  assert.equal(resetCountdownText(Date.parse('2026-12-21T08:00:00Z')), 'next daily reset in 24h 00m');
  // Summer (PDT, UTC-7): boundary at 07:00 UTC, 2h left from 05:00 UTC.
  assert.equal(resetCountdownText(Date.parse('2026-07-01T05:00:00Z')), 'next daily reset in 2h 00m');
  // 40 s before: seconds form.
  assert.match(resetCountdownText(Date.parse('2026-07-01T06:59:20Z')), /^next daily reset in (40|41)s$/);
});

test('2.37.0: the countdown is visible in Simple and Advanced and painted on every tick', () => {
  // A dedicated line, not part of the Advanced-only daily line.
  assert.match(source, /const resetNode = el\('div', \{ class: 'resetline', role: 'timer'/);
  assert.match(source, /todayBox, resetNode, statsLineNode/);
  assert.match(source, /resetLine: resetNode/);
  // Simple/Advanced hide rules list .dailyline only, never .resetline.
  for (const ui of ['simple', 'advanced']) {
    const start = source.indexOf('.card[data-ui="' + ui + '"] .statsline');
    assert.ok(start > 0, ui + ' hide rule exists');
    const block = source.slice(start, source.indexOf('}', start));
    assert.ok(block.includes('.dailyline'), ui + ' hides the daily line');
    assert.ok(!block.includes('.resetline'), ui + ': countdown is not hidden with the daily line');
  }
  // Paint helper wired into render and into the 1 s tick interval.
  assert.match(source, /function paintReset\(\)/);
  assert.match(source, /paintDaily\(\);\n        paintReset\(\);/);
  assert.match(source, /timer = setInterval\(function \(\) \{ tick\(\); paintReset\(\); \}, 1000\);/);
});

test('2.37.0: version pins', () => {
  assert.match(source, /@version\s+2\.57\.0/);
  assert.match(source, /const VERSION = '2.57.0';/);
});
