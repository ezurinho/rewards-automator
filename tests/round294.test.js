'use strict';

// 2.94.0 checks (no browser, no network):
// 1) dailySetLeft counts the open Daily set cards from the live numbers or the
//    flyout card list;
// 2) protectionNote gives one short line about the streak protection days;
// 3) streakGuard warns when the streak is at risk or the Daily set is not done
//    and the Bing day is almost over;
// 4) historySpark builds the 14-day sparkline (line, area, base, best day);
// 5) the guard and the sparkline are wired, styled and the research doc and
//    version pins are in place.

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
const dayKey = (back) => { const d = new Date(TODAY + 'T12:00:00'); d.setDate(d.getDate() - back); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
// 2026-12-24T07:30:00Z is 23:30 PST on 12/23: 30 minutes before the Bing day ends.
const NEAR = Date.parse('2026-12-24T07:30:00Z');
// 2026-12-24T20:00:00Z is 12:00 PST on 12/24: 12 hours before the reset.
const FAR = Date.parse('2026-12-24T20:00:00Z');

const guardFns = () => new Function(
  "const DAILY_RESET_TZ = 'America/Los_Angeles';\nconst STREAK_RISK_MS = 6 * 3600 * 1000;\n" +
  extractFn('dailyDayKey') + '\n' + extractFn('dailyDayResetAt') + '\n' + extractFn('fmtResetIn') + '\n' +
  extractFn('streakInfo') + '\n' + extractFn('dailySetLeft') + '\n' + extractFn('protectionNote') + '\n' + extractFn('streakGuard') + '\n' +
  'return { dailyDayKey, dailyDayResetAt, fmtResetIn, streakInfo, dailySetLeft, protectionNote, streakGuard };'
)();

const sparkFns = () => new Function(
  extractFn('fmtPts') + '\n' + extractFn('dayEarned') + '\n' + extractFn('historyDays') + '\n' + extractFn('historySpark') + '\n' +
  'return { fmtPts, dayEarned, historyDays, historySpark };'
)();

test('2.94.0: dailySetLeft counts the open Daily set cards', () => {
  const fns = guardFns();
  assert.deepEqual(fns.dailySetLeft({ dailySetDone: 1, dailySetMax: 3 }), { known: true, done: 1, max: 3, left: 2 });
  assert.deepEqual(fns.dailySetLeft({ dailySetDone: 3, dailySetMax: 3 }), { known: true, done: 3, max: 3, left: 0 });
  assert.deepEqual(fns.dailySetLeft({ dailySetCards: [{ done: true }, { done: false }] }), { known: true, done: 1, max: 2, left: 1 });
  assert.deepEqual(fns.dailySetLeft({ dailySetDone: 0, dailySetMax: 0, dailySetCards: [{ done: false }, { done: false }, { done: false }] }), { known: true, done: 0, max: 3, left: 3 });
  assert.deepEqual(fns.dailySetLeft({}), { known: false, done: 0, max: 0, left: 0 });
  assert.deepEqual(fns.dailySetLeft(null), { known: false, done: 0, max: 0, left: 0 });
});

test('2.94.0: protectionNote gives one short line about the protection days', () => {
  const fns = guardFns();
  assert.equal(fns.protectionNote({ days: 14 }), 'protection: 14 days left');
  assert.equal(fns.protectionNote({ days: 1 }), 'protection: 1 day left');
  assert.equal(fns.protectionNote({ days: 0, usedUp: true }), 'protection used up');
  assert.equal(fns.protectionNote({ days: 0, on: false }), 'protection is off');
  assert.equal(fns.protectionNote({ days: 0 }), '');
  assert.equal(fns.protectionNote(null), '');
});

test('2.94.0: streakGuard warns when the streak is at risk', () => {
  const fns = guardFns();
  const st = { streak: 105, dailySetDone: 1, dailySetMax: 3, streakProtection: { days: 14, streak: 105, todayDone: false } };
  const g = fns.streakGuard(st, NEAR, false);
  assert.equal(g.level, 'risk');
  assert.equal(g.title, 'streak at risk');
  assert.match(g.time, /^resets in 30m 0[01]s$/);
  assert.equal(g.time, 'resets in ' + fns.fmtResetIn(fns.dailyDayResetAt(NEAR) - NEAR));
  assert.equal(g.sub, 'do 1 search or the daily set to keep it');
  assert.equal(g.cards, 'daily set: 2 cards left');
  assert.equal(g.prot, 'protection: 14 days left');
  assert.equal(g.protWarn, false);
  assert.equal(g.cardsLeft, 2);
  assert.ok(g.resetIn >= 30 * 60000 && g.resetIn <= 30 * 60000 + 1000);
  const off = fns.streakGuard({ streak: 105, dailySetDone: 1, dailySetMax: 3, streakProtection: { days: 0, streak: 105, todayDone: false, on: false } }, NEAR, false);
  assert.equal(off.level, 'risk');
  assert.equal(off.prot, 'protection is off');
  assert.equal(off.protWarn, true);
  const up = fns.streakGuard({ streak: 105, dailySetDone: 3, dailySetMax: 3, streakProtection: { days: 0, streak: 105, todayDone: false, usedUp: true } }, NEAR, false);
  assert.equal(up.level, 'risk');
  assert.equal(up.cards, '');
  assert.equal(up.prot, 'protection used up');
  assert.equal(up.protWarn, true);
  const one = fns.streakGuard({ streak: 105, dailySetDone: 2, dailySetMax: 3 }, NEAR, false);
  assert.equal(one.cards, 'daily set: 1 card left');
  const cards = fns.streakGuard({ streak: 105, dailySetCards: [{ done: true }, { done: false }, { done: false }] }, NEAR, false);
  assert.equal(cards.level, 'risk');
  assert.equal(cards.cards, 'daily set: 2 cards left');
  const noCards = fns.streakGuard({ streak: 105 }, NEAR, false);
  assert.equal(noCards.level, 'risk');
  assert.equal(noCards.cards, '');
});

test('2.94.0: streakGuard warns when the Daily set is not done and time is short', () => {
  const fns = guardFns();
  const st = { streak: 105, dailySetDone: 1, dailySetMax: 3, streakProtection: { days: 14, streak: 105, todayDone: true } };
  const d = fns.streakGuard(st, NEAR, true);
  assert.equal(d.level, 'dset');
  assert.equal(d.title, 'daily set not done');
  assert.match(d.time, /^resets in 30m 0[01]s$/);
  assert.equal(d.sub, 'finish the daily set for the points');
  assert.equal(d.cards, '2 cards left');
  assert.equal(d.prot, 'protection: 14 days left');
  assert.equal(d.protWarn, false);
  const noStreak = fns.streakGuard({ dailySetDone: 1, dailySetMax: 3 }, NEAR, false);
  assert.equal(noStreak.level, 'dset');
  assert.equal(noStreak.title, 'daily set not done');
  assert.equal(noStreak.cards, '2 cards left');
  assert.equal(noStreak.prot, '');
});

test('2.94.0: streakGuard stays hidden when there is nothing to warn about', () => {
  const fns = guardFns();
  assert.equal(fns.streakGuard({ streak: 105, dailySetDone: 3, dailySetMax: 3 }, NEAR, true), null);
  assert.equal(fns.streakGuard({ streak: 105, dailySetDone: 1, dailySetMax: 3 }, FAR, false), null);
  assert.equal(fns.streakGuard({ streak: 105, dailySetDone: 1, dailySetMax: 3 }, FAR, true), null);
  assert.equal(fns.streakGuard({ streak: 105, dailySetDone: 3, dailySetMax: 3 }, NEAR, true), null);
  assert.equal(fns.streakGuard({}, NEAR, false), null);
  assert.equal(fns.streakGuard(null, NEAR, false), null);
  assert.equal(fns.streakGuard({ streak: 105, dailySetDone: 1, dailySetMax: 3 }, NEAR, true).level, 'dset');
});

test('2.94.0: historySpark builds the 14-day sparkline', () => {
  const fns = sparkFns();
  const h = {};
  for (let b = 14; b >= 1; b -= 1) h[dayKey(b)] = { points: 9346 - b * 120, lifetime: 50120 - b * 120, today: b === 9 ? 180 : 120 };
  h[TODAY] = { points: 9346, lifetime: 50120, today: 120 };
  const sp = fns.historySpark(h, TODAY, 14);
  assert.equal(sp.points.length, 14);
  assert.equal(sp.max, 180);
  assert.equal(sp.base, 96);
  assert.equal(sp.best.earned, 180);
  assert.equal(sp.best.key, dayKey(9));
  assert.equal(sp.points[0].x, 4);
  assert.equal(sp.points[13].x, 96);
  assert.equal(sp.points[4].earned, 180);
  assert.equal(sp.points[4].y, 8);
  assert.equal(sp.points[13].y, 37.3);
  assert.match(sp.d, /^M4 [\d.]+( C[\d.]+ [\d.]+ [\d.]+ [\d.]+ [\d.]+ [\d.]+){13}$/);
  assert.match(sp.area, / L96 96 L4 96 Z$/);
  assert.equal(sp.points.filter((p) => p.earned > 0).length, 14);
  assert.equal(fns.historySpark({}, TODAY, 14), null);
  assert.equal(fns.historySpark(null, TODAY, 14), null);
  const one = fns.historySpark({ [TODAY]: { points: 9346, lifetime: 50120, today: 120 } }, TODAY, 14);
  assert.equal(one.max, 120);
  assert.equal(one.points[13].y, 8);
  assert.equal(one.points[0].y, 96);
  assert.equal(one.best.key, TODAY);
  assert.equal(one.points.filter((p) => p.earned > 0).length, 1);
  const zero = fns.historySpark({ [TODAY]: { points: 9346, lifetime: 50120, today: 0 } }, TODAY, 14);
  assert.equal(zero.max, 1);
  assert.equal(zero.best, null);
  assert.equal(zero.points.every((p) => p.y === 96), true);
});

test('2.94.0: the Simple streak guard is wired and replaces the risk pill', () => {
  assert.match(source, /function streakGuard\(st, now, doneToday, info\) \{/);
  assert.match(source, /const guardLine = el\('div', \{ class: 'guardline', hidden: true, 'data-level': 'risk' \}\);/);
  assert.match(source, /card\.insertBefore\(guardLine, riskLine\);/);
  assert.match(source, /refs\.guardLine = guardLine;/);
  assert.match(source, /const guard = signedOut \? null : streakGuard\(stats, Date\.now\(\), doneToday, info\);/);
  assert.match(source, /refs\.guardLine\.hidden = !guard;\s*refs\.guardLine\.textContent = '';\s*if \(guard\) \{\s*if \(refs\.riskLine\) refs\.riskLine\.hidden = true;\s*refs\.guardLine\.setAttribute\('data-level', guard\.level\);/);
  assert.match(source, /el\('span', \{ class: 'guard-icon', 'aria-hidden': 'true', text: '!' \}\),\s*el\('b', \{ class: 'guard-title', text: guard\.title \}\),\s*el\('span', \{ class: 'guard-time', text: guard\.time \}\)/);
  assert.match(source, /refs\.guardLine\.appendChild\(el\('div', \{ class: 'guard-sub', text: guard\.sub \}\)\);/);
  assert.match(source, /if \(guard\.cards\) note\.appendChild\(el\('span', \{ class: 'guard-cards', text: guard\.cards \}\)\);/);
  assert.match(source, /if \(guard\.prot\) note\.appendChild\(el\('span', \{ class: 'guard-prot' \+ \(guard\.protWarn \? ' warn' : ''\), text: guard\.prot \}\)\);/);
  assert.match(source, /const timeNode = refs\.guardLine\.querySelector\('\.guard-time'\);/);
  assert.match(source, /const t = 'resets in ' \+ fmtResetIn\(at - now\);/);
});

test('2.94.0: the history sparkline is wired into paintHistory', () => {
  assert.match(source, /const spark = historySpark\(hist, today, 14\);/);
  assert.match(source, /svg\.setAttribute\('class', 'hspark'\);/);
  assert.match(source, /svg\.setAttribute\('viewBox', '0 0 100 100'\);/);
  assert.match(source, /svg\.setAttribute\('preserveAspectRatio', 'none'\);/);
  assert.match(source, /area\.setAttribute\('fill', 'url\(#ra-hspark-fill\)'\);/);
  assert.match(source, /line\.setAttribute\('class', 'hline'\);/);
  assert.match(source, /fill\.style\.height = Math\.max\(4, Math\.round\(4 \+ \(d\.earned \/ max\) \* 88\)\) \+ '%';/);
  assert.match(source, /const dot = el\('i', \{ class: 'hdot' \+ \(p\.today \? ' today' : ''\) \+ \(spark\.best && p\.key === spark\.best\.key \? ' best' : ''\) \}\);/);
  assert.match(source, /dot\.style\.left = p\.x \+ '%';\s*dot\.style\.top = p\.y \+ '%';/);
  assert.match(source, /refs\.history\.appendChild\(el\('div', \{ class: 'haxis' \}, el\('span', \{ text: days\[0\]\.label \}\), el\('span', \{ text: 'today' \}\)\)\);/);
});

test('2.94.0: the streak guard and the sparkline have their styles', () => {
  assert.match(source, /'\.guardline\{display:flex;flex-direction:column;gap:3px;margin:8px 14px 0;padding:9px 11px;border-radius:14px;border:1px solid color-mix\(in srgb,var\(--warn\) 55%,var\(--line\)\);background:color-mix\(in srgb,var\(--warn\) 10%,var\(--panel\)\);font-size:11\.5px;font-weight:700;line-height:1\.35;text-wrap:pretty\}'/);
  assert.match(source, /'\.guardline\[hidden\]\{display:none\}'/);
  assert.match(source, /'\.card\[data-ui="advanced"\] \.guardline\{display:none\}'/);
  assert.match(source, /'\.guardline\[data-level="dset"\]\{border-color:color-mix\(in srgb,var\(--brass\) 55%,var\(--line\)\);background:color-mix\(in srgb,var\(--brass\) 10%,var\(--panel\)\)\}'/);
  assert.match(source, /'\.guard-prot\.warn\{color:var\(--warn\)\}'/);
  assert.match(source, /'\.hchart\{position:relative;display:flex;align-items:flex-end;gap:3px;height:58px\}'/);
  assert.match(source, /'\.hspark\{position:absolute;inset:0;z-index:2;width:100%;height:100%;overflow:visible;pointer-events:none\}'/);
  assert.match(source, /'\.hspark \.hline\{fill:none;stroke:var\(--brass\);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke\}'/);
  assert.match(source, /'\.hdot\{position:absolute;z-index:3;width:5px;height:5px;border-radius:50%;background:var\(--brass\);transform:translate\(-50%,-50%\);pointer-events:none;box-shadow:0 0 0 2px color-mix\(in srgb,var\(--panel\) 80%,transparent\)\}'/);
  assert.match(source, /'\.hdot\.today\{width:8px;height:8px;background:var\(--ink\);box-shadow:0 0 0 2px var\(--brass\)\}'/);
  assert.match(source, /'\.haxis\{display:flex;justify-content:space-between;margin-top:3px;font-size:10px;font-weight:700;color:var\(--dim\);font-variant-numeric:tabular-nums\}'/);
});

test('2.94.0: the research doc covers streak protection, the guard and the sparkline', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-2.94.0.md'), 'utf8');
  for (const word of ['streak protection', '14 protection days', 'Pacific', 'streak guard', 'sparkline', 'historySpark', '2.94.0']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('2.94.0: version pins', () => {
  assert.match(source, /@version\s+2\.94\.0/);
  assert.match(source, /const VERSION = '2\.94\.0';/);
});
