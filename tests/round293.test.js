'use strict';

// 2.97.0 checks (no browser, no network):
// 1) weekSummary gives the points of the week, the best day and the streak;
// 2) historyCsv writes one row per recorded day, oldest first, with the earned
//    points and the raw snapshots;
// 3) historyCsvName gives rewards-history-YYYY-MM-DD.csv;
// 4) downloadTextFile and exportHistoryCsv download the CSV, with a clipboard
//    fallback and a short button feedback;
// 5) paintHistory builds the weekly summary card and the CSV buttons;
// 6) the styles, the research doc, the new bonus readiness and the version pins.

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

const historyFns = () => new Function(
  extractFn('fmtPts') + '\n' + extractFn('dayEarned') + '\n' + extractFn('historyDays') + '\n' +
  extractFn('historySummary') + '\n' + extractFn('weekPts') + '\n' + extractFn('weekSummary') + '\n' +
  extractFn('historyCsv') + '\n' + extractFn('historyCsvName') + '\n' +
  'return { fmtPts, dayEarned, historyDays, historySummary, weekPts, weekSummary, historyCsv, historyCsvName };'
)();

test('2.97.0: weekSummary gives the points of the week, the best day and the streak', () => {
  const fns = historyFns();
  const h = {};
  for (let b = 14; b >= 1; b -= 1) h[dayKey(b)] = { points: 9346 - b * 120, lifetime: 50120 - b * 120, today: b === 9 ? 180 : 120 };
  h[TODAY] = { points: 9346, lifetime: 50120, today: 120 };
  const ws = fns.weekSummary(h, TODAY, { days: 110, atRisk: false });
  assert.equal(ws.pts, 840);
  assert.equal(ws.best.earned, 120);
  assert.equal(ws.best.key, dayKey(6));
  assert.equal(ws.best.label, '12/18');
  assert.equal(ws.streakDays, 110);
  assert.equal(ws.atRisk, false);
  const risk = fns.weekSummary(h, TODAY, { days: 3, atRisk: true });
  assert.equal(risk.streakDays, 3);
  assert.equal(risk.atRisk, true);
  const noStreak = fns.weekSummary(h, TODAY, null);
  assert.equal(noStreak.streakDays, null);
  assert.equal(noStreak.atRisk, false);
  assert.equal(fns.weekSummary({}, TODAY, null), null);
  const onlyStreak = fns.weekSummary({}, TODAY, { days: 5, atRisk: false });
  assert.equal(onlyStreak.pts, null);
  assert.equal(onlyStreak.best, null);
  assert.equal(onlyStreak.streakDays, 5);
  assert.equal(fns.weekSummary(null, TODAY, { days: 0 }), null);
});

test('2.97.0: historyCsv writes one row per recorded day, oldest first', () => {
  const fns = historyFns();
  const h = {
    '2026-12-22': { points: 9106, lifetime: 49880, today: 120 },
    '2026-12-23': { points: 9226, lifetime: 50000, today: null },
    '2026-12-24': { points: 9346, lifetime: 50120, today: 120 }
  };
  const csv = fns.historyCsv(h);
  const lines = csv.split('\r\n');
  assert.equal(lines[0], 'date,earned,points,lifetime,today');
  assert.equal(lines[1], '2026-12-22,120,9106,49880,120');
  assert.equal(lines[2], '2026-12-23,120,9226,50000,');
  assert.equal(lines[3], '2026-12-24,120,9346,50120,120');
  assert.equal(lines[4], '');
  assert.equal(csv.endsWith('\r\n'), true);
  assert.equal(fns.historyCsv({}), 'date,earned,points,lifetime,today\r\n');
  assert.equal(fns.historyCsv(null), 'date,earned,points,lifetime,today\r\n');
  const sparse = fns.historyCsv({ '2026-12-21': { today: 0 } });
  assert.equal(sparse.split('\r\n')[1], '2026-12-21,0,,,0');
});

test('2.97.0: historyCsvName gives a dated CSV file name', () => {
  const fns = historyFns();
  assert.equal(fns.historyCsvName('2026-12-24'), 'rewards-history-2026-12-24.csv');
  assert.match(source, /return 'rewards-history-' \+ String\(today \|\| todayKey\(\)\) \+ '\.csv';/);
});

test('2.97.0: downloadTextFile and exportHistoryCsv download the CSV with a clipboard fallback', () => {
  assert.match(source, /function downloadTextFile\(name, text, mime\) \{/);
  assert.match(source, /const blob = new Blob\(\[text\], \{ type: mime \|\| 'text\/plain;charset=utf-8' \}\);/);
  assert.match(source, /a\.download = name;/);
  assert.match(source, /a\.click\(\);/);
  assert.match(source, /URL\.revokeObjectURL\(url\)/);
  assert.match(source, /function exportHistoryCsv\(\) \{/);
  assert.match(source, /const csv = historyCsv\(readPtsHistory\(\)\);/);
  assert.match(source, /const name = historyCsvName\(todayKey\(\)\);/);
  assert.match(source, /downloadTextFile\(name, '\\ufeff' \+ csv, 'text\/csv;charset=utf-8'\)/);
  assert.match(source, /navigator\.clipboard\.writeText\(csv\)/);
  assert.match(source, /csvFlashUntil = Date\.now\(\) \+ 1800;/);
  assert.match(source, /function csvButton\(extraClass\) \{/);
  assert.match(source, /text: Date\.now\(\) < csvFlashUntil \? csvFlashText : 'export CSV'/);
  assert.match(source, /on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); exportHistoryCsv\(\); \} \}/);
});

test('2.97.0: paintHistory builds the weekly summary card and the CSV buttons', () => {
  assert.match(source, /const ws = weekSummary\(hist, today, info\);/);
  assert.match(source, /const row = el\('div', \{ class: 'ws-row' \}\);/);
  assert.match(source, /el\('span', \{ class: 'ws-best' \}, el\('b', \{ text: 'best day ' \}\), el\('span', \{ class: 'ws-val', text: fmtPts\(ws\.best\.earned\) \+ ' pts · ' \+ ws\.best\.label \}\)\)/);
  assert.match(source, /el\('span', \{ class: 'ws-streak', 'data-risk': ws\.atRisk \? 'true' : 'false' \}, el\('b', \{ text: 'streak ' \}\), el\('span', \{ class: 'ws-val', text: ws\.streakDays \+ \(ws\.streakDays === 1 \? ' day' : ' days'\) \}\)\)/);
  assert.match(source, /row\.appendChild\(csvButton\('ws-csv'\)\);/);
  assert.match(source, /refs\.weekLine\.appendChild\(row\);/);
  assert.match(source, /refs\.history\.appendChild\(csvButton\(''\)\);/);
  assert.match(source, /refs\.weekLine\.textContent = 'this week \+' \+ fmtPts\(wk\) \+ ' pts';/);
});

test('2.97.0: the weekly summary and the CSV button have their styles', () => {
  assert.match(source, /'\.card\[data-ui="simple"\] \.weekline\{display:flex;flex-direction:column;align-items:flex-start;gap:4px;width:auto;max-width:none;margin:8px 14px 0;padding:9px 11px;border:1px solid var\(--line\);border-radius:14px;background:color-mix\(in srgb,var\(--panel2\) 55%,transparent\);font-size:11\.5px;font-weight:700;color:var\(--ink\);line-height:1\.35\}'/);
  assert.match(source, /'\.ws-row\{display:flex;flex-wrap:wrap;align-items:center;gap:3px 10px;font-size:11px;font-weight:700;color:var\(--dim\);line-height:1\.35\}'/);
  assert.match(source, /'\.ws-val\{font-weight:800;color:var\(--ink\);font-variant-numeric:tabular-nums\}'/);
  assert.match(source, /'\.ws-streak\[data-risk="true"\] \.ws-val\{color:var\(--warn\)\}'/);
  assert.match(source, /'\.csvexport\{display:inline-flex;align-items:center;gap:5px;margin-top:8px;padding:4px 9px;border-radius:9px;border:1px solid var\(--line\);background:color-mix\(in srgb,var\(--bg\) 40%,transparent\);color:var\(--dim\);font-size:11px;font-weight:700;cursor:pointer;transition:border-color \.15s ease,color \.15s ease,transform \.15s ease\}'/);
  assert.match(source, /'\.ws-csv\{margin-top:0;padding:2px 8px;font-size:10\.5px\}'/);
});

test('2.97.0: the research doc covers the new bonuses, the weekly summary and the CSV export', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-2.93.0.md'), 'utf8');
  for (const word of ['Explore on Outlook', 'December quests', 'Rewards App weekly Exclusive Quest', 'Total Prize Drop', 'New Year wallpaper', 'Microsoft 365', 'Search for Microsoft products', 'redemption cap', 'weekly summary', 'CSV', '2.93.0']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('2.97.0: a new urlreward promo like Explore on Outlook is picked up by flyoutMoreOffers', () => {
  const code = extractFn('flyoutNum') + '\n' + extractFn('flyoutTrue') + '\n' + extractFn('flyoutMoreOffers') + '\nreturn flyoutMoreOffers;';
  const flyoutMoreOffers = new Function(code)();
  const promos = [
    { name: 'ExploreOnOutlook_OutOfOffice', attributes: { type: 'urlreward', offerid: 'ExploreOnOutlook_OutOfOffice', title: 'Out of office, covered', max: '10', complete: 'False', destination: 'https://www.bing.com/search?q=outlook' } },
    { name: 'ExploreOnOutlook_Inbox', attributes: { type: 'urlreward', offerid: 'ExploreOnOutlook_Inbox', title: 'An inbox without the noise', max: '10', complete: 'False', destination: 'https://www.microsoft.com/microsoft-365' } },
    { name: 'ENUS_airlinetickets_exploreonbing_activation_Evergreen', attributes: { type: 'urlreward', offerid: 'ENUS_airlinetickets_exploreonbing_activation_Evergreen', title: 'Take off soon', max: '10', complete: 'False' } },
    { name: 'WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout', attributes: { type: 'urlreward', offerid: 'WW_HVA_BICNewYearWallpaperDec26_Activation_Flyout', title: 'Make the new year yours', max: '20', complete: 'False' } }
  ];
  const more = flyoutMoreOffers(promos, [{ name: 'ExploreOnOutlook_OutOfOffice', hash: 'h-outlook', attributes: { offerid: 'ExploreOnOutlook_OutOfOffice' } }]);
  assert.equal(more.length, 2);
  assert.equal(more[0].offerId, 'ExploreOnOutlook_OutOfOffice');
  assert.equal(more[0].points, 10);
  assert.equal(more[0].hash, 'h-outlook');
  assert.equal(more[1].offerId, 'ExploreOnOutlook_Inbox');
  assert.equal(more.some((o) => /exploreonbing/i.test(o.offerId)), false);
  assert.equal(more.some((o) => /HVA/i.test(o.offerId)), false);
});

test('2.97.0: version pins', () => {
  assert.match(source, /@version\s+2\.97\.0/);
  assert.match(source, /const VERSION = '2\.97\.0';/);
});
