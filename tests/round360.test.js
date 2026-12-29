'use strict';

// 3.10.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) moneySummary: month, week and total in dollars with the live rate or the default 1,000 pts = $1;
// 3) moneySummary edge cases (no rate, no month, balance fallback, nothing to show);
// 4) the panel has the money row in the weekly report card (Simple and Advanced);
// 5) the hook payload carries money and the agent exports the money and human search helpers;
// 6) the extension version is 3.10.0 everywhere;
// 7) the extension popup shows the points value card;
// 8) human search helpers: typing steps, pauses, scroll, result pick, no repeats;
// 9) the HTTP runner types the query in small steps, reads, scrolls and sometimes opens a result;
// 10) the frame runner scrolls the results and sometimes opens the first result;
// 11) queries never repeat across days and vary when the corpus runs out;
// 12) the docs cover 3.10.0;
// 13) the Edge gate tool covers the money row and the human search helpers;
// 14) the popup gate tool checks the points value card in Edge;
// 15) the render tool covers the money row;
// 16) the package covers 3.10.0.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

const keyOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function mkHist(today, n, fn) {
  const out = {};
  const base = new Date(today + 'T12:00:00');
  for (let b = n - 1; b >= 0; b -= 1) {
    const d = new Date(base.getTime());
    d.setDate(d.getDate() - b);
    const row = fn(b, d);
    if (row) out[keyOf(d)] = row;
  }
  return out;
}

function moneyLib() {
  const deps = { todayKey: () => '2026-12-25' };
  const names = Object.keys(deps);
  const body = [
    'const DEFAULT_PTS_PER_DOLLAR = 1000;',
    extractFn('dayEarned'),
    extractFn('periodTotals'),
    extractFn('weekPts'),
    extractFn('worthText'),
    extractFn('fmtPts'),
    extractFn('moneyRate'),
    extractFn('moneyRateText'),
    extractFn('moneySummary'),
    'return { moneySummary, moneyRateText, moneyRate, worthText, periodTotals, weekPts };'
  ].join('\n');
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

function humanLib() {
  const code = [
    'const HUMAN_TYPE_GAP_MS = 90;',
    'const HUMAN_READ_MS = 900;',
    'const HUMAN_SCROLL_MS = 700;',
    'const HUMAN_RESULT_MS = 1500;',
    'const HUMAN_SCROLL_CHANCE = 0.45;',
    'const HUMAN_OPEN_CHANCE = 0.22;',
    extractFn('cleanQuery'),
    extractFn('typingChunks'),
    extractFn('typingDelays'),
    extractFn('resultHost'),
    extractFn('pickResultLink'),
    extractFn('shouldScroll'),
    extractFn('shouldOpenResult'),
    extractFn('scrollSteps'),
    extractFn('scrollPlan'),
    extractFn('mousePath'),
    extractFn('resultCount'),
    extractFn('readDelay'),
    extractFn('typoOf'),
    extractFn('typingPlan'),
    extractFn('httpScrollUrl'),
    'return { typingChunks, typingDelays, pickResultLink, shouldScroll, shouldOpenResult, scrollSteps, scrollPlan, mousePath, resultCount, readDelay, typoOf, typingPlan, httpScrollUrl };'
  ].join('\n');
  return new Function(code)();
}

test('3.10.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.match(source, /function whatsNewText\(\) \{\n\s*return 'New in ' \+ VERSION \+ ': ' \+ WHATS_NEW\.map\(function \(it\) \{ return it\.text; \}\)\.join\(' · '\);/);
});

test('3.10.0: moneySummary shows this month, this week and total in dollars', () => {
  const lib = moneyLib();
  const hist = mkHist('2026-12-25', 14, (b) => ({ points: 3200, lifetime: 40000, today: b >= 7 ? 100 : (b === 3 ? 180 : 120) }));
  const stats = { month: 1860, lifetime: 50120, points: 9346 };
  const rate = { perDollar: 1300, symbol: '$' };
  const m = lib.moneySummary(hist, '2026-12-25', stats, rate);
  assert.equal(m.rate.perDollar, 1300);
  assert.equal(m.rate.symbol, '$');
  assert.equal(m.rate.live, true);
  assert.equal(m.rate.text, '1,300 pts ≈ $1');
  assert.equal(m.month.points, 1860);
  assert.equal(m.month.text, '≈ $1.43');
  assert.equal(m.week.points, 900);
  assert.equal(m.week.text, '≈ $0.69');
  assert.equal(m.total.points, 50120);
  assert.equal(m.total.text, '≈ $38.55');
  assert.equal(m.text, 'this month ≈ $1.43 · this week ≈ $0.69 · total ≈ $38.55 · 1,300 pts ≈ $1');

  const def = lib.moneySummary(hist, '2026-12-25', stats, null);
  assert.equal(def.rate.perDollar, 1000);
  assert.equal(def.rate.live, false);
  assert.equal(def.rate.text, '1,000 pts ≈ $1');
  assert.equal(def.month.text, '≈ $1.86');
  assert.equal(def.week.text, '≈ $0.90');
  assert.equal(def.total.text, '≈ $50.12');
  assert.equal(def.text, 'this month ≈ $1.86 · this week ≈ $0.90 · total ≈ $50.12 · 1,000 pts ≈ $1');

  const badRate = lib.moneySummary(hist, '2026-12-25', stats, { perDollar: 0, symbol: '$' });
  assert.equal(badRate.rate.perDollar, 1000, 'a bad rate falls back to the default');
  assert.equal(lib.moneyRateText(rate), '1,300 pts ≈ $1');
  assert.equal(lib.moneyRateText(null), '1,000 pts ≈ $1');
  assert.equal(lib.moneyRateText({ perDollar: 1000, symbol: '£' }), '1,000 pts ≈ £1');
  const pound = lib.moneySummary(hist, '2026-12-25', stats, { perDollar: 1000, symbol: '£' });
  assert.equal(pound.month.text, '≈ £1.86');
  assert.equal(pound.rate.text, '1,000 pts ≈ £1');
});

test('3.10.0: moneySummary edge cases', () => {
  const lib = moneyLib();
  const hist = mkHist('2026-12-25', 14, (b) => ({ points: 3200, lifetime: 40000, today: b >= 7 ? 100 : (b === 3 ? 180 : 120) }));
  const noMonth = lib.moneySummary(hist, '2026-12-25', { lifetime: 50120, points: 9346 }, null);
  assert.equal(noMonth.month.points, 1600, 'month comes from the recorded days when the dashboard has no month');
  assert.equal(noMonth.month.text, '≈ $1.60');
  assert.equal(noMonth.week.points, 900);
  assert.equal(noMonth.total.points, 50120);

  const noLife = lib.moneySummary(hist, '2026-12-25', { month: 0, points: 9346 }, null);
  assert.equal(noLife.month.points, 0);
  assert.equal(noLife.month.text, '≈ $0.00');
  assert.equal(noLife.total.points, 9346, 'total falls back to the balance');
  assert.equal(noLife.total.text, '≈ $9.35');

  assert.equal(lib.moneySummary({}, '2026-12-25', {}, null), null, 'nothing to show: null');
  assert.equal(lib.moneySummary(null, '2026-12-25', null, null), null);
  const onlyPts = lib.moneySummary({}, '2026-12-25', { points: 2500 }, null);
  assert.equal(onlyPts.month, null);
  assert.equal(onlyPts.week, null);
  assert.equal(onlyPts.total.points, 2500);
  assert.equal(onlyPts.total.text, '≈ $2.50');
  assert.equal(onlyPts.text, 'total ≈ $2.50 · 1,000 pts ≈ $1');
  const onlyHist = lib.moneySummary({ '2026-12-25': { today: 300 } }, '2026-12-25', {}, null);
  assert.equal(onlyHist.month.points, 300);
  assert.equal(onlyHist.week.points, 300);
  assert.equal(onlyHist.total, null);
  assert.equal(onlyHist.text, 'this month ≈ $0.30 · this week ≈ $0.30 · 1,000 pts ≈ $1');
});

test('3.10.0: the panel has the money row in the weekly report card', () => {
  assert.match(source, /const wrMoneyMonth = el\('b', \{ class: 'wr-money-v', text: '—' \}\);/);
  assert.match(source, /const wrMoneyWeek = el\('b', \{ class: 'wr-money-v', text: '—' \}\);/);
  assert.match(source, /const wrMoneyTotal = el\('b', \{ class: 'wr-money-v', text: '—' \}\);/);
  assert.match(source, /const wrMoneyRate = el\('span', \{ class: 'wr-money-rate', text: '' \}\);/);
  assert.match(source, /const wrMoney = el\('div', \{ class: 'wr-money', title: '' \},\n\s*el\('span', \{ class: 'wr-money-item' \}, el\('span', \{ class: 'wr-money-k', text: 'month' \}\), wrMoneyMonth\),\n\s*el\('span', \{ class: 'wr-money-item' \}, el\('span', \{ class: 'wr-money-k', text: 'week' \}\), wrMoneyWeek\),\n\s*el\('span', \{ class: 'wr-money-item' \}, el\('span', \{ class: 'wr-money-k', text: 'total' \}\), wrMoneyTotal\),\n\s*wrMoneyRate\);/);
  assert.match(source, /wrMoney,\n\s*wrTarget,\n\s*wrGoal,\n\s*el\('div', \{ class: 'wr-foot' \}, wrTasks, wrCopy, wrSave, wrSay, wrCsv\)\);/);
  assert.match(source, /refs\.wrMoney = wrMoney;\n\s*refs\.wrMoneyMonth = wrMoneyMonth;\n\s*refs\.wrMoneyWeek = wrMoneyWeek;\n\s*refs\.wrMoneyTotal = wrMoneyTotal;\n\s*refs\.wrMoneyRate = wrMoneyRate;/);
  assert.match(source, /const money = signedOut \? null : moneySummary\(hist, today, stats, rate\);/);
  assert.match(source, /const sig = JSON\.stringify\(\[d\.view, rec\.range, rec\.thisWeek, rec\.lastWeek, rec\.thisMonth, rec\.lastMonth, rec\.thisYear, rec\.lastYear, rec\.deltaText, rec\.best, rec\.bestMonth, rec\.streakDays, rec\.atRisk, rec\.days7 \? rec\.days7\.map\(function \(x\) \{ return x\.earned; \}\) : null, rec\.monthDays \? rec\.monthDays\.map\(function \(x\) \{ return x\.earned; \}\) : null, rec\.yearMonths \? rec\.yearMonths\.map\(function \(x\) \{ return x\.earned; \}\) : null, rec\.goal, state\.weeklyTarget, d\.money, tasks && tasks\.actions, tasks && tasks\.savedText, Date\.now\(\) < csvFlashUntil \? csvFlashText : '', flashOn \? wrCopyFlashText : ''\]\);/);
  assert.match(source, /if \(refs\.wrMoney\) \{\n\s*refs\.wrMoney\.hidden = !d\.money;\n\s*if \(d\.money\) \{\n\s*refs\.wrMoneyMonth\.textContent = d\.money\.month \? d\.money\.month\.text : '—';\n\s*refs\.wrMoneyWeek\.textContent = d\.money\.week \? d\.money\.week\.text : '—';\n\s*refs\.wrMoneyTotal\.textContent = d\.money\.total \? d\.money\.total\.text : '—';\n\s*refs\.wrMoneyRate\.textContent = d\.money\.rate\.text;\n\s*refs\.wrMoney\.title = d\.money\.text;/);
  assert.match(source, /'\.wr-money\{display:flex;align-items:center;gap:5px;min-width:0;padding:2px 7px;border-radius:9px;border:1px solid color-mix\(in srgb,var\(--ok\) 22%,var\(--line-soft\)\);background:color-mix\(in srgb,var\(--ok\) 6%,transparent\)\}',/);
  assert.match(source, /'\.wr-money\[hidden\]\{display:none\}',/);
  assert.match(source, /'\.wr-money-item\{display:inline-flex;align-items:baseline;gap:2px;min-width:0;white-space:nowrap\}',/);
  assert.match(source, /'\.wr-money-k\{font-size:8\.5px;font-weight:800;letter-spacing:\.04em;text-transform:uppercase;color:var\(--dim\)\}',/);
  assert.match(source, /'\.wr-money-v\{font:800 10\.5px\/1\.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var\(--ok\);font-variant-numeric:tabular-nums\}',/);
  assert.match(source, /'\.wr-money-rate\{margin-left:auto;font:700 9px\/1\.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var\(--dim\);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.wr-money\{padding:0 6px;gap:5px\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.reportcard\{padding:3px 11px;gap:1px\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.todayplan\{padding:2px 10px;gap:1px\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.goal\{padding:5px 11px\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.forecastcard\{padding:2px 10px 1px\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.head\{padding:5px 10px 4px 12px\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.meter\{padding:3px 14px 0\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.cta\{margin-top:2px\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.pills\{margin-top:2px\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.streakbar\{margin-top:2px\}',/);
  const css = source.slice(source.indexOf("'.agentcard{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css.slice(0, css.indexOf("].join('\\n')"))), false, 'the money row CSS has no hex colors');
});

test('3.10.0: the hook payload carries money and the agent exports the helpers', () => {
  assert.match(source, /money: \(typeof moneySummary === 'function' && stats\.signedIn !== false\) \? moneySummary\(readPtsHistory\(\), todayKey\(\), stats, catalogDollarRate\(catalog\)\) : null,/);
  assert.match(source, /moneySummary: moneySummary,\n\s*moneyRateText: moneyRateText,\n\s*typingChunks: typingChunks,\n\s*typingDelays: typingDelays,\n\s*pickResultLink: pickResultLink,\n\s*shouldScroll: shouldScroll,\n\s*shouldOpenResult: shouldOpenResult,\n\s*scrollSteps: scrollSteps,\n\s*scrollPlan: scrollPlan,\n\s*mousePath: mousePath,\n\s*resultCount: resultCount,\n\s*readDelay: readDelay,\n\s*typingPlan: typingPlan,\n\s*typoOf: typoOf,\n\s*thinkingPause: thinkingPause,\n\s*relatedQueries: relatedQueries,\n\s*noteRelated: noteRelated,\n\s*takeRelated: takeRelated,\n\s*pickQueryNow: pickQueryNow,\n\s*httpScrollUrl: httpScrollUrl,\n\s*queryKey: queryKey,\n\s*querySeen: querySeen,/);
});

test('3.10.0: the extension version is 3.10.0 everywhere', () => {
  const manifest = JSON.parse(ext('manifest.json'));
  assert.equal(manifest.version, '3.49.0');
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('update.js'), /Rewards Automator 3\.49\.0 - update page\./);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0 - Edge extension background/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0 - Edge extension content script/);
  assert.match(ext('popup.html'), /v3\.49\.0/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  const copy = fs.readFileSync(path.join(root, 'extension', 'rewards-automator.user.js'), 'utf8');
  assert.match(copy, /\/\/ @version\s+3\.49\.0/);
  assert.match(copy, /const VERSION = '3\.49\.0';/);
});

test('3.10.0: the extension popup shows the points value card', () => {
  const html = ext('popup.html');
  assert.match(html, /<section class="money" id="money" hidden aria-label="Points value">/);
  assert.match(html, /<div class="money-head"><span class="money-title">Points value<\/span><span class="money-rate" id="moneyRate">1,000 pts ≈ \$1<\/span><\/div>/);
  assert.match(html, /<b class="money-val" id="moneyMonth">–<\/b><span class="money-label">this month<\/span>/);
  assert.match(html, /<b class="money-val" id="moneyWeek">–<\/b><span class="money-label">this week<\/span>/);
  assert.match(html, /<b class="money-val" id="moneyTotal">–<\/b><span class="money-label">total<\/span>/);
  const js = ext('popup.js');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
  assert.match(js, /const mn = st && st\.money \? st\.money : null;\n\s*const mnBox = \$\('money'\);\n\s*if \(mnBox\) \{\n\s*mnBox\.hidden = !mn;\n\s*if \(mn\) \{\n\s*\$\('moneyRate'\)\.textContent = mn\.rate \? mn\.rate\.text : '';\n\s*\$\('moneyMonth'\)\.textContent = mn\.month \? mn\.month\.text : '–';\n\s*\$\('moneyWeek'\)\.textContent = mn\.week \? mn\.week\.text : '–';\n\s*\$\('moneyTotal'\)\.textContent = mn\.total \? mn\.total\.text : '–';/);
  const css = ext('popup.css');
  assert.match(css, /\.money \{ margin: 8px 14px 0; padding: 10px 11px 9px; border-radius: 13px; border: 1px solid rgba\(103, 211, 145, \.3\); background: linear-gradient\(160deg, rgba\(103, 211, 145, \.08\) 0%, var\(--panel\) 62%\); \}/);
  assert.match(css, /\.money\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.money-val \{ font: 800 12px\/1\.15 ui-monospace, SFMono-Regular, Consolas, monospace; color: var\(--ok\); font-variant-numeric: tabular-nums; white-space: nowrap; \}/);
  assert.match(css, /\.money-label \{ font-size: 8px; font-weight: 700; letter-spacing: \.03em; text-transform: uppercase; color: var\(--dim\); line-height: 1\.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; \}/);
});

test('3.10.0: human search helpers: typing steps, pauses, scroll, result pick', () => {
  const lib = humanLib();
  assert.deepEqual(lib.typingChunks('weather today'), ['weath', 'weather t', 'weather today']);
  assert.deepEqual(lib.typingChunks('how to make pizza'), ['how', 'how to', 'how to make', 'how to make pizza']);
  assert.deepEqual(lib.typingChunks('news'), ['ne', 'new', 'news']);
  assert.deepEqual(lib.typingChunks(''), []);
  assert.deepEqual(lib.typingChunks('  weather   today  '), ['weath', 'weather t', 'weather today']);
  assert.deepEqual(lib.typingDelays(3, () => 0.5), [150, 150, 150]);
  assert.deepEqual(lib.typingDelays(2, () => 0.1), [242, 242]);
  assert.deepEqual(lib.typingDelays(0, () => 0.5), []);
  const html = '<ol id="b_results"><li class="b_algo"><h2><a href="https://www.bing.com/ck/a?u=x">ad</a></h2></li><li class="b_algo"><h2><a href="https://www.example.com/guide?x=1&amp;y=2">Example guide</a></h2></li><li class="b_algo"><h2><a href="https://second.example.org/page">Second</a></h2></li></ol>';
  assert.equal(lib.pickResultLink(html), 'https://www.example.com/guide?x=1&y=2');
  assert.equal(lib.pickResultLink('<li class="b_algo"><h2><a href="https://www.microsoft.com/rewards">rewards</a></h2></li>'), '', 'microsoft links are skipped');
  assert.equal(lib.pickResultLink('<html><body>no results</body></html>'), '');
  assert.equal(lib.pickResultLink(''), '');
  assert.equal(lib.shouldScroll(() => 0.44), true);
  assert.equal(lib.shouldScroll(() => 0.45), false);
  assert.equal(lib.shouldOpenResult(() => 0.21), true);
  assert.equal(lib.shouldOpenResult(() => 0.22), false);
  assert.deepEqual(lib.scrollSteps(() => 0.1), [50, 100]);
  assert.deepEqual(lib.scrollSteps(() => 0.9), [33, 67, 100]);
  assert.equal(lib.httpScrollUrl('weather today'), 'https://www.bing.com/search?q=weather%20today&first=11&FORM=PERE');
});

test('3.10.0: the HTTP runner types the query in small steps, reads, scrolls and sometimes opens a result', () => {
  const make = (opts) => {
    const calls = [];
    const timers = [];
    let now = 0;
    const fakeSetTimeout = (fn, ms) => { const id = timers.length + 1; timers.push({ id, fn, at: now + (Number(ms) || 0) }); return id; };
    const fakeClearTimeout = (id) => { const t = timers.find((x) => x.id === id); if (t) t.fn = null; };
    const flush = () => {
      let guard = 0;
      while (guard < 500) {
        guard += 1;
        const live = timers.filter((t) => t.fn);
        if (!live.length) break;
        live.sort((a, b) => a.at - b.at || a.id - b.id);
        const t = live[0];
        now = t.at;
        const fn = t.fn;
        t.fn = null;
        fn();
      }
    };
    const fakeMath = Object.create(Math); fakeMath.random = () => opts.rnd;
    const gm = (o) => {
      calls.push({ method: o.method, url: o.url, headers: o.headers || {}, data: o.data || '' });
      if (o.method === 'GET') {
        if (/osjson\.aspx/.test(o.url)) {
          if (opts.stuck) return;
          o.onload({ status: 200, responseText: '["x",["y"]]' });
          return;
        }
        if (/first=11/.test(o.url)) { o.onload({ status: 200, responseText: '<html>page 2</html>' }); return; }
        if (/example\.com/.test(o.url)) { o.onload({ status: 200, responseText: '<html>result page</html>' }); return; }
        o.onload({ status: 200, responseText: '<html>IG:"0123456789abcdef0123456789abcdef"<ol id="b_results"><li class="b_algo"><h2><a href="https://www.example.com/guide">Example</a></h2></li></ol></html>' });
        return;
      }
      o.onload({ status: 200, responseText: 'ok' });
    };
    const code = [
      "const MOBILE_SEARCH_UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0';",
      "const SUGGEST_URL = 'https://api.bing.com/osjson.aspx?query=';",
      'const HUMAN_TYPE_GAP_MS = 90;',
      'const HUMAN_READ_MS = 900;',
      'const HUMAN_SCROLL_MS = 700;',
      'const HUMAN_RESULT_MS = 1500;',
      'const HUMAN_SCROLL_CHANCE = 0.45;',
      'const HUMAN_OPEN_CHANCE = 0.22;',
      'const THINKING_MIN_MS = 200;',
      'const THINKING_MAX_MS = 600;',
      extractFn('cleanQuery'),
      extractFn('suggestUrl'),
      extractFn('httpSearchUrl'),
      extractFn('searchIgFromHtml'),
      extractFn('httpPost'),
      extractFn('httpSearchCredit'),
      extractFn('typingChunks'),
      extractFn('typingDelays'),
      extractFn('resultHost'),
      extractFn('pickResultLink'),
      extractFn('shouldScroll'),
      extractFn('shouldOpenResult'),
      extractFn('scrollSteps'),
      extractFn('resultCount'),
      extractFn('readDelay'),
      extractFn('typoOf'),
      extractFn('typingPlan'),
      extractFn('thinkingPause'),
      extractFn('httpScrollUrl'),
      extractFn('humanGet'),
      extractFn('humanType'),
      extractFn('humanAfterSearch'),
      extractFn('httpSearchStep'),
      'return { step: httpSearchStep, type: humanType, after: humanAfterSearch };'
    ].join('\n');
    const fns = new Function('GM_xmlhttpRequest', 'setTimeout', 'clearTimeout', 'Math', code)(gm, fakeSetTimeout, fakeClearTimeout, fakeMath);
    return { fns, calls, flush };
  };

  const full = make({ rnd: 0.1 });
  let ok = null;
  full.fns.step('weather today', 'desktop', (v) => { ok = v; });
  full.flush();
  assert.equal(ok, true);
  assert.equal(full.calls.length, 9, '4 typed steps (one typo fixed), the search, the scroll, the result and the 2 report calls');
  assert.equal(full.calls[0].url, 'https://api.bing.com/osjson.aspx?query=weath');
  assert.equal(full.calls[1].url, 'https://api.bing.com/osjson.aspx?query=weather%20u');
  assert.equal(full.calls[2].url, 'https://api.bing.com/osjson.aspx?query=weather%20t');
  assert.equal(full.calls[3].url, 'https://api.bing.com/osjson.aspx?query=weather%20today');
  assert.equal(full.calls[4].method, 'GET');
  assert.equal(full.calls[4].url, 'https://www.bing.com/search?q=weather%20today&form=QBLH');
  assert.equal(full.calls[5].url, 'https://www.bing.com/search?q=weather%20today&first=11&FORM=PERE');
  assert.equal(full.calls[6].url, 'https://www.example.com/guide');
  assert.match(full.calls[7].url, /\/rewardsapp\/ncheader\?/);
  assert.match(full.calls[8].url, /\/rewardsapp\/reportActivity\?/);
  assert.equal(full.calls[8].data, 'url=' + encodeURIComponent('https://www.bing.com/search?q=weather%20today&form=QBLH'));

  const plain = make({ rnd: 0.9 });
  let ok2 = null;
  plain.fns.step('weather today', 'desktop', (v) => { ok2 = v; });
  plain.flush();
  assert.equal(ok2, true);
  assert.equal(plain.calls.length, 6, '3 typed steps, the search and the 2 report calls: no scroll, no result');
  assert.equal(plain.calls[3].url, 'https://www.bing.com/search?q=weather%20today&form=QBLH');
  assert.match(plain.calls[4].url, /\/rewardsapp\/ncheader\?/);

  const mobile = make({ rnd: 0.9 });
  let ok3 = null;
  mobile.fns.step('weather today', 'mobile', (v) => { ok3 = v; });
  mobile.flush();
  assert.equal(ok3, true);
  assert.match(mobile.calls[0].headers['user-agent'], /Android 15.*EdgA\/143/, 'typed steps carry the phone user agent');
  assert.match(mobile.calls[3].headers['user-agent'], /Android 15.*EdgA\/143/);

  const stuck = make({ rnd: 0.9, stuck: true });
  let ok4 = null;
  stuck.fns.step('weather today', 'desktop', (v) => { ok4 = v; });
  stuck.flush();
  assert.equal(ok4, true, 'a stuck suggestion request never blocks the search');
  assert.equal(stuck.calls.filter((c) => /osjson/.test(c.url)).length, 1, 'the typing stops on a stuck suggestion request');
  assert.equal(stuck.calls.filter((c) => /\/search\?q=/.test(c.url)).length, 1);
  assert.match(source, /if \(typeof humanType === 'function'\) humanType\(query, phase, run\);\n\s*else run\(\);/);
  assert.match(source, /if \(typeof humanAfterSearch === 'function'\) \{\n\s*humanAfterSearch\(query, phase, body, function \(\) \{ httpSearchCredit\(query, ig, phase, finish\); \}\);/);
});

test('3.10.0: the frame runner scrolls the results and sometimes opens the first result', () => {
  const make = (opts) => {
    const calls = { credit: [], scroll: [], click: 0 };
    const doc = {
      documentElement: { scrollHeight: 2000 },
      querySelector: (sel) => (sel === 'li.b_algo h2 a' ? { click: () => { calls.click += 1; } } : null)
    };
    const win = { scrollTo: (x, y) => { calls.scroll.push(y); } };
    const state = { running: true, paused: '', pending: opts.pending || null, nextAt: 0, breakUntil: 0 };
    const code = [
      'let iframeRun = true;',
      'let searchFrame = { contentWindow: win };',
      'let frameScrollQ = "";',
      'let frameScrollDone = false;',
      'const HUMAN_SCROLL_MS = 700;',
      'const HUMAN_SCROLL_CHANCE = 0.45;',
      'const HUMAN_OPEN_CHANCE = 0.22;',
      extractFn('shouldOpenResult'),
      extractFn('scrollSteps'),
      extractFn('scrollPlan'),
      extractFn('mousePath'),
      extractFn('frameScroll'),
      extractFn('frameOpenResult'),
      extractFn('tickFrame'),
      'return { tickFrame: tickFrame, frameScroll: frameScroll, frameOpenResult: frameOpenResult };'
    ].join('\n');
    const fn = new Function('pull', 'state', 'endFrameRun', 'render', 'frameDoc', 'isChallenge', 'frameInfo', 'frameLoadedAt', 'hasResults', 'creditPending', 'pauseRun', 'save', 'startNextSearch', 'SEARCH_ACCEPT_MS', 'win', 'setTimeout', 'Math', code)(
      () => {}, state, () => {}, () => {}, () => doc, () => false, () => opts.info || null, opts.loadedAt == null ? 1200 : opts.loadedAt,
      () => !!opts.results, (p, why) => { calls.credit.push({ p, why }); state.pending = null; }, () => {}, () => {}, () => {}, 15000,
      win, (f) => { f(); return 1; }, (function () { const m = Object.create(Math); m.random = () => opts.rnd; return m; })());
    return { fn, calls, state, doc };
  };
  const p = { query: 'weather today', phase: 'desktop', at: 1000, deadlineAt: 46000, credited: false };
  const low = make({ pending: p, info: { q: 'weather today' }, results: true, rnd: 0.1 });
  low.fn.tickFrame(2000);
  assert.deepEqual(low.calls.scroll, [1000, 2000, 1240], 'scrolls down in 2 steps and back up a bit before the credit');
  assert.equal(low.calls.credit.length, 0, 'no credit while the scroll runs');
  low.fn.tickFrame(3000);
  assert.equal(low.calls.credit.length, 1);
  assert.equal(low.calls.credit[0].why, 'results');
  assert.equal(low.calls.click, 1, 'opens the first result after the credit');

  const high = make({ pending: p, info: { q: 'weather today' }, results: true, rnd: 0.9 });
  high.fn.tickFrame(2000);
  assert.deepEqual(high.calls.scroll, [660, 1340, 2000], 'scrolls down in 3 steps');
  high.fn.tickFrame(3000);
  assert.equal(high.calls.credit.length, 1);
  assert.equal(high.calls.click, 0, 'no result opened on this search');

  const timeout = make({ pending: p, info: { q: 'weather today' }, results: false, rnd: 0.1 });
  timeout.fn.tickFrame(1000 + 15001);
  assert.equal(timeout.calls.credit.length, 1);
  assert.equal(timeout.calls.credit[0].why, 'timeout');
  assert.deepEqual(timeout.calls.scroll, [], 'no scroll when the page has no results');
  assert.match(source, /if \(typeof frameScroll === 'function' && frameScroll\(doc, p\.query\)\) return;\n\s*if \(typeof noteRelated === 'function' && doc\.documentElement && typeof doc\.documentElement\.innerHTML === 'string'\) noteRelated\(doc\.documentElement\.innerHTML\);\n\s*creditPending\(p, 'results'\);\n\s*if \(typeof creditSearchReport === 'function'\) creditSearchReport\(doc, p\.query\);\n\s*if \(typeof frameOpenResult === 'function'\) frameOpenResult\(doc\);/);
});

test('3.10.0: queries never repeat across days and vary when the corpus runs out', () => {
  const make = (state) => {
    const prefetched = [];
    const code = [
      'let suggestBusy = false;',
      'const SUGGEST_URL = "https://api.bing.com/osjson.aspx?query=";',
      'const SUGGEST_MAX = 10;',
      'const SUGGEST_QUEUE_MAX = 24;',
      'const CORPUS = ["weather today", "news today", "sports scores"];',
      'const CATEGORY_HINTS = [];',
      'const CORPUS_ES = ["clima hoy"];',
      'const CATEGORY_HINTS_ES = [];',
      'function todayKey() { return "2026-12-25"; }',
      'function randInt(a, b) { return a; }',
      'function queryLang() { return "en"; }',
      extractFn('queryKey'),
      extractFn('querySeen'),
      extractFn('recentQueries'),
      extractFn('rememberQuery'),
      extractFn('queryVariant'),
      extractFn('corpusFor'),
      extractFn('cleanQuery'),
      extractFn('rotateUsed'),
      extractFn('corpusPick'),
      extractFn('cleanSuggestion'),
      extractFn('parseSuggestions'),
      extractFn('suggestUrl'),
      extractFn('queueSuggestions'),
      extractFn('takeSuggestion'),
      extractFn('prefetchSuggestions'),
      extractFn('pickQueryNow'),
      'return { pickQueryNow, corpusPick, takeSuggestion, queueSuggestions, queryKey, querySeen, queryVariant, rememberQuery, recentQueries };'
    ].join('\n');
    const fns = new Function('state', 'save', 'GM_xmlhttpRequest', 'fetch', code)(state, () => {}, (o) => { prefetched.push(o.url); o.onload({ status: 200, responseText: '[]' }); }, undefined);
    return { fns, prefetched };
  };

  const lib = make({ used: { date: '2026-12-25', queries: [] }, suggestQueue: [] }).fns;
  assert.equal(lib.queryKey('Weather, today!'), 'weather today');
  assert.equal(lib.querySeen('weather today', ['Weather Today!']), true);
  assert.equal(lib.querySeen('weather today 2026', ['weather today']), true, 'a longer query with the same words is a repeat');
  assert.equal(lib.querySeen('news today', ['weather today']), false);
  assert.equal(lib.queryVariant('weather today', ['weather today', 'weather today 2026']), 'weather today tips');
  assert.equal(lib.queryVariant('weather today', ['weather today', 'weather today 2026', 'weather today tips', 'weather today for beginners', 'weather today near me', 'weather today review', 'weather today ideas', 'weather today guide', 'weather today 2026 guide']), '');

  const st = { used: { date: '2026-12-24', queries: ['old query'] }, recentQueries: ['weather today', 'news today'], suggestQueue: [] };
  const a = make(st);
  assert.equal(a.fns.pickQueryNow(), 'sports scores', 'yesterday queries are skipped too');
  assert.deepEqual(st.used.queries, ['sports scores']);
  assert.ok(st.recentQueries.includes('sports scores'), 'the query is remembered for the next days');
  assert.equal(st.used.date, '2026-12-25');

  const all = { used: { date: '2026-12-25', queries: [] }, recentQueries: ['weather today', 'news today', 'sports scores'], suggestQueue: [] };
  const b = make(all);
  const v = b.fns.pickQueryNow();
  assert.equal(v, 'weather today tips', 'when the corpus runs out a natural variant is used');
  assert.equal(all.recentQueries.length, 4);

  const q = { used: { date: '2026-12-25', queries: [] }, recentQueries: ['weather today'], suggestQueue: ['weather today', 'sports scores'] };
  const c = make(q);
  assert.equal(c.fns.takeSuggestion(), 'sports scores', 'a suggestion seen on an earlier day is skipped');
  assert.deepEqual(q.suggestQueue, []);

  const d = make({ used: { date: '2026-12-25', queries: [] }, recentQueries: ['weather today'], suggestQueue: [] });
  assert.equal(d.fns.queueSuggestions(['weather today', 'weather today 2026', 'news today']), 1, 'recent queries and near repeats are not queued');
  assert.deepEqual(d.fns.recentQueries(), ['weather today']);
});

test('3.10.0: the docs cover 3.10.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs/SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs/AGENT.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.10.0.md'), 'utf8');
  assert.match(readme, /## What 3\.10\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(readme, /Points value, human searches/);
  assert.match(readme, /moneySummary\(history, today, stats, rate\)/);
  assert.match(readme, /typingChunks\(query\)/);
  assert.match(readme, /pickResultLink\(html\)/);
  assert.match(readme, /New in 3\.10\.0: daily target, weekend off, pause until tomorrow, polish · quiet hours, year in points, polish · yearly report, related searches, polish/);
  assert.match(readme, /tests\/round360\.test\.js/);
  assert.match(readme, /\d+ checks/);
  assert.match(changelog, /^## 3\.10\.0 - 2026-12-26/m);
  assert.match(changelog, /moneySummary\(history, today, stats, rate\)/);
  assert.match(changelog, /typingChunks\(query\)/);
  assert.match(changelog, /pickResultLink\(html\)/);
  assert.match(safety, /## Points value and human searches/);
  assert.match(safety, /ra_pts_v1/);
  assert.match(safety, /1,000 pts ≈ \$1/);
  assert.match(agentDoc, /## Points value and human searches \(3\.6\.0\)/);
  assert.match(agentDoc, /moneySummary\(history, today, stats, rate\)/);
  assert.match(agentDoc, /typingChunks\(query\)/);
  assert.match(agentDoc, /pickResultLink\(html\)/);
  assert.match(doc, /# Round 3\.10\.0 — daily target, weekend off, pause until tomorrow, quiet presets/);
  assert.match(doc, /## 1\. Research/);
  assert.match(doc, /## 2\. Design/);
  assert.match(doc, /### Daily target/);
  assert.match(doc, /### UI and docs/);
  assert.match(doc, /### Pause until tomorrow/);
  assert.match(doc, /### Quiet hours presets/);
  assert.match(doc, /tools\/agent-gate\.mjs/);
});

test('3.10.0: the Edge gate tool covers the money row and the human search helpers', () => {
  const tool = fs.readFileSync(path.join(root, 'tools/agent-gate.mjs'), 'utf8');
  assert.match(tool, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(tool, /add\('money',/);
  assert.match(tool, /add\('moneyCard',/);
  assert.match(tool, /add\('humanSearch',/);
  assert.match(tool, /A\.moneySummary\(wHist, wToday, mSt, mRate\)/);
  assert.match(tool, /A\.moneySummary\(wHist, wToday, mSt, null\)/);
  assert.match(tool, /A\.moneySummary\(\{\}, '2026-12-25', \{\}, null\)/);
  assert.match(tool, /A\.typingChunks\('weather today'\)/);
  assert.match(tool, /A\.pickResultLink\(rHtml\)/);
  assert.match(tool, /A\.httpScrollUrl\('weather today'\)/);
  assert.match(tool, /ext\.version === '3\.49\.0'/);
  assert.match(tool, /A\.version === '3\.49\.0'/);
  const gate = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  assert.equal(gate.ok, true);
  assert.equal(gate.edge, '159.0.4402.78');
  assert.equal(gate.version, '3.49.0');
  assert.deepEqual(gate.errors, []);
  const names = gate.checks.map((c) => c.name);
  for (const n of ['money', 'moneyCard', 'humanSearch']) assert.ok(names.includes(n), 'gate check ' + n);
  assert.ok(gate.checks.every((c) => c.ok === true), 'every gate check passes');
  assert.ok(gate.checks.length >= 48, 'at least 31 gate checks');
});

test('3.10.0: the popup gate tool checks the points value card in Edge', () => {
  const tool = fs.readFileSync(path.join(root, 'tools/popup-gate.mjs'), 'utf8');
  assert.match(tool, /msedge\.exe/);
  assert.match(tool, /popup-gate\.json/);
  assert.match(tool, /extension', 'popup\.html'/);
  assert.match(tool, /window\.__RA_EXT_HOOK__\.status\(\)/);
  assert.match(tool, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(tool, /add\('popupMoney',/);
  assert.match(tool, /payload\.money\.month\.text === '≈ \$1\.40'/);
  const gate = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(gate.ok, true);
  assert.equal(gate.edge, '159.0.4402.78');
  assert.equal(gate.browser, '159.0.4402.78');
  assert.equal(gate.version, '3.49.0');
  assert.deepEqual(gate.errors, []);
  assert.deepEqual(gate.checks.map((c) => c.name), ['payload', 'payloadForecast', 'payloadRisk', 'payloadSuspended', 'popup', 'popupPlan', 'popupDone', 'popupTrend', 'popupCompact', 'popupSmall', 'popupTier', 'popupTierNext', 'popupQuiet', 'popupTarget', 'popupWeekend', 'popupSnooze', 'popupSnooze15', 'popupWeekTarget', 'popupWeekTargetLine', 'popupWarmup', 'popupHealth', 'popupForecast', 'popupGoal', 'popupWeek', 'popupWeekBars', 'popupWeekGoal', 'popupMoney', 'popupQuick', 'popupQuickClick', 'popupSourcesCopy', 'popupRestore', 'popupRestoreCopy', 'popupRestoreClose', 'popupSmallFixes', 'popupMonth', 'popupCopy', 'popupYear', 'popupCopyYear', 'popupAgent', 'popupRepoAgent', 'popupRisk', 'popupRiskCta', 'popupBadge', 'popupPause', 'popupOnboard', 'popupUpdateIdle', 'popupOnboardOpen', 'popupUpdate', 'popupUpdateCheck', 'popupUpdateReady', 'popupUpdateNow', 'popupSuspended', 'popupAppealCopy', 'popupBack']);
  assert.ok(gate.checks.every((c) => c.ok === true), 'every popup gate check passes');
});

test('3.10.0: the render tool covers the money row', () => {
  const render = fs.readFileSync(path.join(root, 'tools/render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /weekRecapMoneyShown: shown\(sh\.querySelector\('\.weekrecap \.wr-money'\)\),/);
  assert.match(render, /weekRecapMoneyMonth: sh\.querySelectorAll\('\.weekrecap \.wr-money-v'\)\[0\] && sh\.querySelectorAll\('\.weekrecap \.wr-money-v'\)\[0\]\.textContent,/);
  assert.match(render, /weekRecapMoneyRate: sh\.querySelector\('\.weekrecap \.wr-money-rate'\) && sh\.querySelector\('\.weekrecap \.wr-money-rate'\)\.textContent,/);
  assert.match(render, /result\.weekRecap\.simple\.moneyMonth === '≈ \$1\.55'/);
  assert.match(render, /result\.weekRecap\.simple\.moneyWeek === '≈ \$0\.70'/);
  assert.match(render, /result\.weekRecap\.simple\.moneyTotal === '≈ \$41\.77'/);
  assert.match(render, /result\.weekRecap\.simple\.moneyRate === '1,200 pts ≈ \$1'/);
  assert.match(render, /result\.weekRecap\.advanced\.moneyMonth === '≈ \$1\.55'/);
  assert.match(render, /result\.weekRecap\.none\.moneyTotal === '≈ \$41\.77'/);
  assert.match(render, /Rewards Automator v3\\\.49\\\.0/);
});

test('3.10.0: the package covers 3.10.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.10.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(sums, /rewards-automator\.user\.js/);
});
