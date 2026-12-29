'use strict';

// 3.0.3 checks (no browser, no network):
// 1) points history by day and by week (historyDays, historyWeeks,
//    historySummary);
// 2) the best value reward list (rewardDollars, bestValueRewards, valueTip,
//    valueNote);
// 3) the Simple lines and the Advanced blocks are wired and styled;
// 4) the daily reset clears the app numbers and follows the day key;
// 5) version pins.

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

const fns = new Function(
  extractFn('fmtPts') + '\n' + extractFn('dayEarned') + '\n' + extractFn('historyDays') + '\n' + extractFn('historyWeeks') + '\n' +
  extractFn('historySummary') + '\n' + extractFn('rewardDollars') + '\n' + extractFn('bestValueRewards') + '\n' +
  extractFn('valueTip') + '\n' + extractFn('valueNote') +
  '\nreturn { fmtPts, dayEarned, historyDays, historyWeeks, historySummary, rewardDollars, bestValueRewards, valueTip, valueNote };'
)();

const dayKeyOf = (back, today) => {
  const d = new Date(today + 'T12:00:00');
  d.setDate(d.getDate() - back);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

const TODAY = '2026-12-24';

test('3.0.3: historyDays lists the last days oldest first with earned points', () => {
  const h = {};
  for (let b = 14; b >= 1; b -= 1) h[dayKeyOf(b, TODAY)] = { points: 9346 - b * 120, lifetime: 50120 - b * 120, today: b === 9 ? 180 : 120 };
  h[TODAY] = { points: 9346, lifetime: 50120, today: 120 };
  const days = fns.historyDays(h, TODAY, 14);
  assert.equal(days.length, 14);
  assert.equal(days[0].key, dayKeyOf(13, TODAY));
  assert.equal(days[0].label, '12/11');
  assert.equal(days[13].key, TODAY);
  assert.equal(days[13].label, '12/24');
  assert.equal(days[13].today, true);
  assert.equal(days[12].today, false);
  assert.ok(days.every((d) => d.recorded === true));
  assert.equal(days[13].earned, 120);
  assert.equal(days[4].earned, 180, 'the bigger day keeps its own figure');
  assert.equal(days.reduce((n, d) => n + d.earned, 0), 1740);
});

test('3.0.3: historyDays marks missing days and falls back to the lifetime gain', () => {
  const h = {};
  h[dayKeyOf(3, TODAY)] = { points: 9000, lifetime: 50000, today: 0 };
  h[dayKeyOf(2, TODAY)] = { points: 9120, lifetime: 50120, today: 0 };
  h[TODAY] = { points: 9300, lifetime: 50300, today: 60 };
  const days = fns.historyDays(h, TODAY, 5);
  assert.equal(days.length, 5);
  assert.deepEqual(days.map((d) => d.recorded), [false, true, true, false, true]);
  assert.equal(days[0].earned, 0);
  assert.equal(days[1].earned, 0, 'the first recorded day has no earlier day to compare');
  assert.equal(days[2].earned, 120, 'lifetime gain over the previous recorded day');
  assert.equal(days[3].earned, 0, 'a missing day earns nothing');
  assert.equal(days[4].earned, 60, 'the day own figure wins when it is above zero');
  assert.deepEqual(fns.historyDays(null, TODAY, 3).map((d) => d.recorded), [false, false, false]);
  assert.deepEqual(fns.historyDays(h, 'not-a-day', 3), []);
});

test('3.0.3: historyWeeks groups the last four rolling weeks newest first', () => {
  const h = {};
  for (let b = 14; b >= 1; b -= 1) h[dayKeyOf(b, TODAY)] = { points: 9346 - b * 120, lifetime: 50120 - b * 120, today: b === 9 ? 180 : 120 };
  h[TODAY] = { points: 9346, lifetime: 50120, today: 120 };
  const weeks = fns.historyWeeks(h, TODAY, 4);
  assert.equal(weeks.length, 4);
  assert.deepEqual(weeks.map((w) => w.label), ['This week', 'Last week', '2 weeks ago', '3 weeks ago']);
  assert.deepEqual(weeks[0], { label: 'This week', pts: 840, days: 7 });
  assert.deepEqual(weeks[1], { label: 'Last week', pts: 900, days: 7 });
  assert.deepEqual(weeks[2], { label: '2 weeks ago', pts: 120, days: 1 });
  assert.deepEqual(weeks[3], { label: '3 weeks ago', pts: 0, days: 0 });
  assert.deepEqual(fns.historyWeeks(null, TODAY, 2).map((w) => w.days), [0, 0]);
});

test('3.0.3: historySummary totals the recorded days, the average and the best day', () => {
  const h = {};
  for (let b = 14; b >= 1; b -= 1) h[dayKeyOf(b, TODAY)] = { points: 9346 - b * 120, lifetime: 50120 - b * 120, today: b === 9 ? 180 : 120 };
  h[TODAY] = { points: 9346, lifetime: 50120, today: 120 };
  const sum = fns.historySummary(h, TODAY, 14);
  assert.equal(sum.total, 1740);
  assert.equal(sum.days, 14);
  assert.equal(sum.avg, 124);
  assert.equal(sum.best.earned, 180);
  assert.equal(sum.best.key, dayKeyOf(9, TODAY));
  assert.equal(sum.best.label, '12/15');
  const week = fns.historySummary(h, TODAY, 7);
  assert.equal(week.total, 840);
  assert.equal(week.days, 7);
  assert.equal(week.avg, 120);
  assert.equal(week.best.earned, 120);
  assert.equal(fns.historySummary({}, TODAY, 14), null);
  assert.equal(fns.historySummary(null, TODAY, 14), null);
});

test('3.0.3: rewardDollars reads the dollar amount of a reward title', () => {
  assert.deepEqual(fns.rewardDollars('$10 Amazon.com Gift Card'), { dollars: 10, symbol: '$' });
  assert.deepEqual(fns.rewardDollars('$1.25 Microsoft/XBOX Gift Card'), { dollars: 1.25, symbol: '$' });
  assert.deepEqual(fns.rewardDollars('Xbox gift card $5'), { dollars: 5, symbol: '$' });
  assert.deepEqual(fns.rewardDollars('£5 gift card'), { dollars: 5, symbol: '£' });
  assert.deepEqual(fns.rewardDollars('€10 gift card'), { dollars: 10, symbol: '€' });
  assert.deepEqual(fns.rewardDollars('10 USD gift card'), { dollars: 10, symbol: '$' });
  assert.deepEqual(fns.rewardDollars('5 dollars gift card'), { dollars: 5, symbol: '$' });
  assert.equal(fns.rewardDollars('Roblox 1050 Robux'), null);
  assert.equal(fns.rewardDollars('1 month Game Pass Ultimate'), null);
  assert.equal(fns.rewardDollars('${0} gift card'), null);
  assert.equal(fns.rewardDollars('$0 gift card'), null);
  assert.equal(fns.rewardDollars(''), null);
  assert.equal(fns.rewardDollars(null), null);
});

test('3.0.3: bestValueRewards picks the fewest points per dollar, one per brand', () => {
  const items = [
    { id: 'x1', title: '$1.25 Microsoft/XBOX Gift Card', points: 1465 },
    { id: 'x3', title: '$3 Microsoft/XBOX Gift Card', points: 3000 },
    { id: 'x5', title: '$5 Microsoft/XBOX Gift Card', points: 5000 },
    { id: 'x10', title: '$10 Microsoft/XBOX Gift Card', points: 10000 },
    { id: 'x25', title: '$25 Microsoft/XBOX Gift Card', points: 25000 },
    { id: 'a5', title: '$5 Amazon.com Gift Card', points: 6500 },
    { id: 'a10', title: '$10 Amazon.com Gift Card', points: 13000 },
    { id: 's5', title: '$5 Starbucks Gift Card', points: 7000 },
    { id: 'r', title: 'Roblox 1050 Robux', points: 16750 },
    { id: 'gp', title: '1 month Game Pass Ultimate', points: 15000 },
    { id: 'c', title: '${0} gift card', points: 5000 }
  ];
  const rows = fns.bestValueRewards(items, 3);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.id), ['x3', 'a5', 's5']);
  assert.deepEqual(rows.map((r) => r.perDollar), [1000, 1300, 1400]);
  assert.equal(rows[0].dollars, 3);
  assert.equal(rows[0].points, 3000);
  assert.equal(rows[0].symbol, '$');
  const all = fns.bestValueRewards(items, 10);
  assert.equal(all.filter((r) => /xbox/i.test(r.title)).length, 1, 'one Xbox row, not six');
  assert.equal(all[0].title, '$3 Microsoft/XBOX Gift Card', 'the cheapest card at the best rate wins the brand');
  assert.deepEqual(fns.bestValueRewards([], 3), []);
  assert.deepEqual(fns.bestValueRewards(null, 3), []);
  assert.deepEqual(fns.bestValueRewards([{ id: 'z', title: 'Roblox 1050 Robux', points: 16750 }], 3), []);
});

test('3.0.3: bestValueRewards breaks a points-per-dollar tie by the lower price', () => {
  const rows = fns.bestValueRewards([
    { id: 'b', title: '$10 Xbox gift card', points: 10000 },
    { id: 'a', title: '$5 Xbox gift card', points: 5000 },
    { id: 'c', title: '$5 Amazon gift card', points: 5500 }
  ], 3);
  assert.deepEqual(rows.map((r) => r.id), ['a', 'c']);
});

test('3.0.3: valueTip names the best reward and the next different one', () => {
  const rows = [
    { title: '$10 Xbox gift card', perDollar: 1200, symbol: '$' },
    { title: '$5 gift card', perDollar: 1300, symbol: '$' },
    { title: '$5 Starbucks gift card', perDollar: 1400, symbol: '$' }
  ];
  assert.equal(fns.valueTip(rows), 'Best value: $10 Xbox gift card (1,200 pts per $1). Next: $5 gift card (1,300 pts per $1).');
  assert.equal(fns.valueTip([rows[0]]), 'Best value: $10 Xbox gift card (1,200 pts per $1).');
  assert.equal(fns.valueTip([rows[0], { title: 'Same rate', perDollar: 1200, symbol: '$' }]), 'Best value: $10 Xbox gift card (1,200 pts per $1).');
  assert.equal(fns.valueTip([]), '');
  assert.equal(fns.valueTip(null), '');
});

test('3.0.3: valueNote is data driven and always warns about sweepstakes', () => {
  const xbox = [{ title: '$10 Xbox gift card', perDollar: 1200, symbol: '$' }];
  const amazon = [{ title: '$5 Amazon gift card', perDollar: 1300, symbol: '$' }];
  assert.equal(fns.valueNote(xbox, [{ title: '$10 Xbox gift card' }]), 'Xbox and Microsoft gift cards give the most value. Game Pass is not a direct reward now: buy a gift card first. Sweepstakes have no guaranteed value.');
  assert.equal(fns.valueNote(xbox, [{ title: '$10 Xbox gift card' }, { title: '1 month Game Pass Ultimate' }]), 'Xbox and Microsoft gift cards give the most value. Sweepstakes have no guaranteed value.');
  assert.equal(fns.valueNote(amazon, [{ title: '$5 Amazon gift card' }]), '$5 Amazon gift card gives the most value. Game Pass is not a direct reward now: buy a gift card first. Sweepstakes have no guaranteed value.');
  assert.equal(fns.valueNote([], []), '');
  assert.equal(fns.valueNote(null), '');
});

test('3.0.3: the Simple lines and the Advanced blocks are wired', () => {
  assert.match(source, /const weekLine = el\('div', \{ class: 'weekline', hidden: true, text: '', title: 'Points earned on the days this script recorded in the last 7 days' \}\);/);
  assert.match(source, /const valueLine = el\('div', \{ class: 'valueline', hidden: true, text: '', title: 'The reward with the fewest points per dollar from your live catalog' \}\);/);
  assert.match(source, /const historyHead = el\('div', \{ class: 'section-label', text: 'Points history' \}\);/);
  assert.match(source, /const historyNode = el\('div', \{ class: 'history', hidden: true, role: 'group', 'aria-label': 'Points history' \}\);/);
  assert.match(source, /const valueHead = el\('div', \{ class: 'section-label', text: 'Best value' \}\);/);
  assert.match(source, /const valueNode = el\('div', \{ class: 'valuebox', hidden: true, role: 'group', 'aria-label': 'Best value rewards' \}\);/);
  assert.match(source, /card\.insertBefore\(weekLine, lastAct\);\s*card\.insertBefore\(valueLine, lastAct\);\s*card\.insertBefore\(paceLine, lastAct\);\s*card\.insertBefore\(forecastCard, valueLine\);\s*card\.insertBefore\(historyHead, dailyNode\);\s*card\.insertBefore\(historyNode, dailyNode\);\s*card\.insertBefore\(valueHead, settingsHead\);\s*card\.insertBefore\(valueNode, settingsHead\);/);
  assert.match(source, /refs\.weekLine = weekLine;\s*refs\.valueLine = valueLine;\s*refs\.paceLine = paceLine;\s*refs\.history = historyNode;\s*refs\.valueBox = valueNode;/);
  assert.match(source, /paintWeek\(\);\s*paintHistory\(\);\s*paintDaily\(\);/);
  assert.match(source, /refs\.weekLine\.textContent = 'this week \+' \+ fmtPts\(wk\) \+ ' pts';/);
  assert.match(source, /refs\.valueLine\.textContent = 'best value: ' \+ b\.title \+ ' · ' \+ fmtPts\(b\.perDollar\) \+ ' pts per ' \+ b\.symbol \+ '1';/);
  assert.match(source, /refs\.history\.appendChild\(el\('div', \{ class: 'hsum', text: '14 days: \+' \+ fmtPts\(sum\.total\) \+ ' pts · avg \+' \+ fmtPts\(sum\.avg\) \+ '\/day'/);
  assert.match(source, /refs\.valueBox\.appendChild\(el\('div', \{ class: 'vtip', text: valueTip\(rows\) \+ ' ' \+ valueNote\(rows, catalog\) \}\)\);/);
});

test('3.0.3: the new blocks have their styles and stay in their own mode', () => {
  assert.match(source, /'\.weekline,\.valueline\{display:flex;width:fit-content;max-width:calc\(100% - 28px\);align-items:center;margin:6px 14px 0;font-size:11px;font-weight:700;color:var\(--dim\);line-height:1\.35;text-wrap:pretty\}'/);
  assert.match(source, /'\.card\[data-ui="advanced"\] \.weekline,\.card\[data-ui="advanced"\] \.valueline\{display:none\}'/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.history,\.card\[data-ui="simple"\] \.valuebox\{display:none\}'/);
  assert.match(source, /'\.hchart\{display:flex;align-items:flex-end;gap:3px;height:54px\}'/);
  assert.match(source, /'\.hbar\.hit i\{background:var\(--brass\)\}'/);
  assert.match(source, /'\.valuebox\{margin:8px 14px 0;padding:10px 12px;border:1px solid var\(--line\);border-radius:14px;background:color-mix\(in srgb,var\(--panel2\) 55%,transparent\);display:flex;flex-direction:column;gap:6px\}'/);
  assert.match(source, /'\.vrate\{flex:0 0 auto;font-weight:700;color:var\(--brass\);font-variant-numeric:tabular-nums\}'/);
});

test('3.0.3: the daily reset clears the app numbers and follows the day key', () => {
  assert.match(source, /stats\.goals = \[\]; stats\.activities = \[\]; stats\.claimable = null;\s*\/\/ 2\.90\.0: the app numbers are day scoped too \(read to earn 30 a day\)\.\s*stats\.dapi = null;/);
  assert.match(source, /if \(!dailyDaySeen\) \{ rolloverDailySet\(t\); return false; \}\s*\/\/ 2\.90\.0: the day key itself also triggers the rollover, so a clock jump\s*\/\/ or a late timer never keeps yesterday's day alive\.\s*if \(t < dailyRolloverAt && dailyDayKey\(t\) === dailyDaySeen\) return false;/);
});

test('3.0.3: maybeDailyRollover fires when the day key changes even before the reset time', () => {
  const code = [
    "const DAILY_RESET_TZ = 'America/Los_Angeles';",
    'var rscDaily = null;',
    'var rscTriedAt = 0;',
    'var dailyDaySeen = "";',
    'var dailyRolloverAt = 0;',
    'var state = { dailySet: null, pending: null, failStreak: 0, autoCooldownUntil: 0 };',
    'var stats = { dailySetDone: 0, dailySetMax: 3, dailySetLocal: true, today: 45, dapi: { read: { done: 1, max: 3 } } };',
    'var calls = { save: 0, render: 0, rsc: 0 };',
    'var todayKey = function () { return "2026-12-21"; };',
    'var save = function () { calls.save += 1; };',
    'var render = function () { calls.render += 1; };',
    'var onDashboardPage = function () { return false; };',
    'var maybeCompleteDailySetRsc = function () { calls.rsc += 1; };',
    'var window = { document: {} };',
    'var staleOfferIds = []; var staleOfferDay = "";',
    'var readOfferIds = function () { return null; };',
    'var rolloverReload = function () { return false; };',
    extractFn('dailyDayKey'),
    extractFn('dailyDayResetAt'),
    extractFn('rolloverDailySet'),
    extractFn('maybeDailyRollover'),
    'return { maybeDailyRollover, stats, calls, getSeen: function () { return dailyDaySeen; }, getRolloverAt: function () { return dailyRolloverAt; } };'
  ].join('\n');
  const s = new Function(code)();
  const t = Date.parse('2026-12-21T09:00:00Z');
  assert.equal(s.maybeDailyRollover(t), false, 'first call only records the day');
  assert.equal(s.getSeen(), '2026-12-21');
  assert.equal(s.maybeDailyRollover(t + 30000), false, 'same day and before the reset time');
  assert.equal(s.maybeDailyRollover(Date.parse('2026-12-22T07:00:00Z')), false, 'still Dec 21 in Pacific, before the reset');
  assert.equal(s.maybeDailyRollover(Date.parse('2026-12-20T09:00:00Z')), true, 'a different day key fires even before the scheduled reset time');
  assert.equal(s.getSeen(), '2026-12-20');
  assert.equal(s.stats.dapi, null, 'the app numbers are cleared with the new day');
  assert.equal(s.stats.today, 0);
  assert.equal(s.calls.save, 1);
  assert.equal(s.maybeDailyRollover(Date.parse('2026-12-20T09:00:00Z') + 1000), false, 'the same new day does not roll twice');
});

test('3.0.3: the research doc covers the 2026 redemption values', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-2.90.0.md'), 'utf8');
  for (const word of ['Xbox', 'Microsoft', 'Amazon', 'Game Pass', 'points per $1', 'gift card', 'history', 'reset']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
  assert.match(doc, /2\.90\.0/);
});

test('3.0.3: version pins', () => {
  assert.match(source, /@version\s+3\.47\.0/);
  assert.match(source, /const VERSION = '3\.47\.0';/);
});
