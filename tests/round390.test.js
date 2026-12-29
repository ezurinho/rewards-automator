'use strict';

// 3.10.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) inQuietHours, quietEndAt and quietNow: the quiet window;
// 3) quiet hours hold searches and show in the status lines;
// 4) yearHeatmap: 53 weeks of cells colored by the points earned;
// 5) yearHeatmap edge cases;
// 6) the panel has the year in points box and the quiet hours toggle;
// 7) goalCelebrate celebrates once per goal;
// 8) the goal glow and the note;
// 9) distractionPause: 0 most of the time, 60 to 180 seconds now and then;
// 10) planAfterCredit adds the distraction pause;
// 11) the hook payload carries quiet and the agent exports the helpers;
// 12) the extension version is 3.10.0 everywhere;
// 13) the extension popup shows quiet hours in the pill;
// 14) the docs cover 3.10.0;
// 15) the Edge gate tool covers quiet hours, the year map, the goal glow and the distraction pause;
// 16) the popup gate tool checks quiet hours in Edge;
// 17) the render tool covers the year map and quiet hours;
// 18) the package covers 3.10.0.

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

function quietLib() {
  const body = [
    extractFn('inQuietHours'),
    extractFn('quietEndAt'),
    extractFn('quietNow'),
    'return { inQuietHours, quietEndAt, quietNow };'
  ].join('\n');
  return new Function(body)();
}

function heatLib() {
  const body = [
    extractFn('dayEarned'),
    extractFn('fmtPts'),
    extractFn('yearHeatmap'),
    'return { yearHeatmap };'
  ].join('\n');
  return new Function('todayKey', body)(() => '2026-12-25');
}

test('3.10.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.match(source, /const DISTRACTION_CHANCE = 0\.08;/);
  assert.match(source, /const DISTRACTION_MIN_MS = 60000;/);
  assert.match(source, /const DISTRACTION_MAX_MS = 180000;/);
  assert.match(source, /quietHours: false,\s*\/\/ 3\.9\.0: no searches at night/);
  assert.match(source, /quietFrom: 0,\s*\/\/ 3\.9\.0: quiet hours start/);
  assert.match(source, /quietTo: 7,\s*\/\/ 3\.9\.0: quiet hours end/);
  assert.match(source, /goalCelebrated: '',\s*\/\/ 3\.9\.0: the goal id already celebrated/);
});

test('3.10.0: inQuietHours, quietEndAt and quietNow: the quiet window', () => {
  const lib = quietLib();
  const at = (h, m) => new Date(2026, 11, 25, h, m || 0, 0, 0).getTime();
  assert.equal(lib.inQuietHours(at(3, 30), 0, 7), true);
  assert.equal(lib.inQuietHours(at(7, 0), 0, 7), false, 'the end hour is not quiet');
  assert.equal(lib.inQuietHours(at(12), 0, 7), false);
  assert.equal(lib.inQuietHours(at(23), 22, 6), true, 'a window that wraps midnight');
  assert.equal(lib.inQuietHours(at(2), 22, 6), true);
  assert.equal(lib.inQuietHours(at(12), 22, 6), false);
  assert.equal(lib.inQuietHours(at(3), 5, 5), false, 'an empty window is never quiet');
  assert.equal(lib.quietEndAt(at(3, 30), 0, 7), at(7));
  assert.equal(lib.quietEndAt(at(23), 22, 6), new Date(2026, 11, 26, 6, 0, 0, 0).getTime(), 'wraps to tomorrow');
  assert.equal(lib.quietEndAt(at(2), 22, 6), at(6));
  assert.equal(lib.quietNow(at(3, 30), { quietHours: true, quietFrom: 0, quietTo: 7 }), at(7));
  assert.equal(lib.quietNow(at(3, 30), { quietHours: false, quietFrom: 0, quietTo: 7 }), 0, 'off: no quiet');
  assert.equal(lib.quietNow(at(12), { quietHours: true, quietFrom: 0, quietTo: 7 }), 0, 'outside the window: no quiet');
  assert.equal(lib.quietNow(at(3, 30), {}), 0);
});

test('3.10.0: quiet hours hold searches and show in the status lines', () => {
  assert.match(source, /if \(typeof quietNow === 'function'\) \{\n\s*const quietUntil = quietNow\(now, state\);\n\s*if \(quietUntil\) \{\n\s*state\.nextAt = quietUntil;\n\s*save\(\);\n\s*render\(\);\n\s*return;\n\s*\}\n\s*\}/);
  assert.match(source, /return 'Quiet hours · resumes at ' \+ formatTime\(quietUntil\) \+ ' \(' \+ fmtClock\(quietUntil - now\) \+ '\)\.';/);
  assert.match(source, /if \(state\.running\) \{\n\s*if \(typeof quietNow === 'function' && quietNow\(Date\.now\(\), state\)\) return 'Quiet hours';\n\s*if \(state\.nextAt && Date\.now\(\) < state\.nextAt\) return 'Next search in ' \+ fmtClock\(state\.nextAt - Date\.now\(\)\);\n\s*return 'Searching…';\n\s*\}/);
  assert.match(source, /out\.quietHours = s && typeof s === 'object' \? s\.quietHours === true : false;/);
  assert.match(source, /out\.quietFrom = clampInt\(s && typeof s === 'object' && s\.quietFrom != null \? s\.quietFrom : 0, 0, 23, 0\);/);
  assert.match(source, /out\.quietTo = clampInt\(s && typeof s === 'object' && s\.quietTo != null \? s\.quietTo : 7, 0, 24, 7\);/);
  assert.match(source, /quietBtn\.addEventListener\('click', function \(\) \{\n\s*state\.quietHours = !state\.quietHours;\n\s*save\(\);\n\s*render\(\);\n\s*\}\);/);
  assert.match(source, /refs\.quietBtn\.setAttribute\('aria-pressed', state\.quietHours \? 'true' : 'false'\);/);
  assert.match(source, /refs\.quietBtn\.classList\.toggle\('on', !!state\.quietHours\);/);
  assert.match(source, /refs\.quietLabel\.textContent = 'quiet hours ' \+ String\(state\.quietFrom\)\.padStart\(2, '0'\) \+ '–' \+ String\(state\.quietTo\)\.padStart\(2, '0'\);/);
});

test('3.10.0: yearHeatmap: 53 weeks of cells colored by the points earned', () => {
  const lib = heatLib();
  const hist = { '2026-12-25': { today: 120 }, '2026-12-24': { today: 240 }, '2026-12-20': { today: 60 }, '2026-06-15': { today: 180 }, '2025-12-28': { today: 30 } };
  const map = lib.yearHeatmap(hist, '2026-12-25');
  assert.equal(map.weeks.length, 53);
  assert.equal(map.cells.length, map.weeks.reduce((n, w) => n + w.length, 0));
  assert.ok(map.cells.length >= 365 && map.cells.length <= 371);
  assert.equal(map.start, '2025-12-21');
  assert.equal(map.end, '2026-12-25');
  assert.equal(map.total, 630);
  assert.equal(map.days, 5);
  assert.equal(map.max, 240);
  assert.deepEqual(map.best, { key: '2026-12-24', label: 'Dec 24', earned: 240 });
  const byKey = {};
  map.cells.forEach((c) => { byKey[c.key] = c; });
  assert.equal(byKey['2026-12-25'].today, true);
  assert.equal(byKey['2026-12-25'].level, 2);
  assert.equal(byKey['2026-12-25'].title, 'Dec 25: today · +120 pts');
  assert.equal(byKey['2026-12-24'].level, 4);
  assert.equal(byKey['2026-12-24'].title, 'Dec 24: +240 pts');
  assert.equal(byKey['2026-12-24'].recorded, true);
  assert.equal(byKey['2026-12-20'].level, 1);
  assert.equal(byKey['2026-06-15'].level, 3);
  assert.equal(byKey['2025-12-28'].level, 1);
  assert.equal(byKey['2026-12-23'].level, 0);
  assert.equal(byKey['2026-12-23'].recorded, false);
  assert.equal(byKey['2026-12-23'].title, 'Dec 23: no data');
  assert.equal(map.months[0].label, 'Jan');
  assert.ok(map.months.length >= 12);
  assert.ok(map.months.every((m) => m.col >= 0 && m.col < 53));
  assert.equal(map.weeks[0].length, 7);
  assert.equal(map.weeks[0][0].key, '2025-12-21');
  assert.equal(map.weeks[52][map.weeks[52].length - 1].key, '2026-12-25');
});

test('3.10.0: yearHeatmap edge cases', () => {
  const lib = heatLib();
  assert.equal(lib.yearHeatmap({}, '2026-12-25'), null, 'no day earned points: null');
  assert.equal(lib.yearHeatmap(null, '2026-12-25'), null);
  assert.equal(lib.yearHeatmap({ '2026-12-25': { today: 0 } }, '2026-12-25'), null, 'zero points: null');
  assert.equal(lib.yearHeatmap({ '2026-12-25': { today: 10 } }, 'bad'), null, 'bad date: null');
  const one = lib.yearHeatmap({ '2026-12-25': { today: 50 } }, '2026-12-25');
  assert.equal(one.days, 1);
  assert.equal(one.total, 50);
  assert.equal(one.max, 50);
  assert.equal(one.best.key, '2026-12-25');
  assert.equal(one.cells.filter((c) => c.level === 4).length, 1);
  assert.equal(one.cells.filter((c) => c.level > 0).length, 1);
  assert.equal(one.cells.find((c) => c.today).title, 'Dec 25: today · +50 pts');
  assert.equal(lib.yearHeatmap({ '2024-01-01': { today: 100 } }, '2026-12-25'), null, 'a day older than the 53 weeks is out');
  const gain = lib.yearHeatmap({ '2026-12-24': { lifetime: 1000 }, '2026-12-25': { lifetime: 1120 } }, '2026-12-25');
  assert.equal(gain.total, 120, 'lifetime gain counts when today is missing');
  assert.equal(gain.days, 1);
});

test('3.10.0: the panel has the year in points box and the quiet hours toggle', () => {
  assert.match(source, /const yearMapHead = el\('div', \{ class: 'section-label yearmap-head', text: 'Year in points' \}\);/);
  assert.match(source, /const yearMap = el\('section', \{ class: 'yearmap', hidden: true, 'aria-label': 'Year in points' \},/);
  assert.match(source, /el\('div', \{ class: 'ym-top' \}, el\('span', \{ class: 'ym-title', text: 'Last 53 weeks' \}\), yearMapSum\),/);
  assert.match(source, /const yearMapGrid = el\('div', \{ class: 'ym-grid', role: 'img', 'aria-label': 'Points earned on the last 53 weeks' \}\);/);
  assert.match(source, /const quietBtn = el\('button', \{ class: 'autoday quiethours', type: 'button', 'aria-pressed': 'false', title: 'Do not search at night: searches wait until the quiet hours end \(the daily set and the claims still run\)' \},/);
  assert.match(source, /function paintYearMap\(\) \{/);
  assert.match(source, /const map = \(uiMode === 'advanced' && !signedOut\) \? yearHeatmap\(hist, todayKey\(\)\) : null;/);
  assert.match(source, /refs\.yearMapSum\.textContent = fmtPts\(map\.total\) \+ ' pts · ' \+ map\.days \+ \(map\.days === 1 \? ' day' : ' days'\) \+ ' · best ' \+ fmtPts\(map\.best\.earned\);/);
  assert.match(source, /refs\.yearMapGrid\.appendChild\(el\('span', \{ class: 'ym-cell' \+ \(c\.today \? ' today' : ''\), 'data-level': String\(c\.level\), title: c\.title, 'aria-label': c\.title \}\)\);/);
  assert.match(source, /paintStreakCal\(\);\n        paintYearMap\(\);\n        paintDiag\(\);/);
  assert.match(source, /'\.yearmap\{margin:8px 14px 0;padding:10px 10px 9px;border-radius:16px;border:1px solid var\(--line\);background:var\(--panel\)\}',/);
  assert.match(source, /'\.yearmap\[hidden\]\{display:none\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.yearmap,\.card\[data-ui="simple"\] \.yearmap-head\{display:none\}',/);
  assert.match(source, /'\.ym-grid\{display:grid;grid-template-rows:repeat\(7,5px\);grid-auto-flow:column;grid-auto-columns:5px;gap:1px;width:max-content\}',/);
  assert.match(source, /'\.ym-cell\[data-level="4"\]\{background:var\(--brass\)\}',/);
});

test('3.10.0: goalCelebrate celebrates once per goal', () => {
  const goalCelebrate = new Function(extractFn('goalCelebrate') + '\nreturn goalCelebrate;')();
  const st = { goalCelebrated: '' };
  const goal = { id: 'gp1', title: '1 month Game Pass Ultimate' };
  const hit = { reached: true, percent: 100 };
  assert.equal(goalCelebrate(st, goal, hit), true);
  assert.equal(st.goalCelebrated, 'gp1');
  assert.equal(goalCelebrate(st, goal, hit), false, 'the same goal is celebrated once');
  assert.equal(goalCelebrate(st, goal, { reached: false, percent: 80 }), false);
  assert.equal(st.goalCelebrated, '', 'not reached: the memory resets');
  assert.equal(goalCelebrate(st, goal, hit), true, 'reached again: celebrate again');
  assert.equal(goalCelebrate(st, { id: 'g2', title: 'Other' }, hit), true, 'a new goal celebrates');
  assert.equal(st.goalCelebrated, 'g2');
  assert.equal(goalCelebrate(st, null, hit), false);
  assert.equal(goalCelebrate(st, { title: 'No id' }, hit), true, 'title is the key when there is no id');
  assert.equal(st.goalCelebrated, 'No id');
  assert.equal(goalCelebrate(st, { title: 'No id' }, { reached: true, reachedWithCoupon: true }), false, 'the same goal is not celebrated twice');
});

test('3.10.0: the goal glow and the note', () => {
  assert.match(source, /if \(typeof goalCelebrate === 'function' && goalCelebrate\(state, goal, reached\)\) \{\n\s*try \{ notify\('Goal reached', goalTitleLive\(goal\) \+ ' — you can redeem it now\.'\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*try \{ save\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*\}/);
  assert.match(source, /'\.goal\.reached\{box-shadow:inset 0 1px 0 rgba\(255,255,255,\.06\),0 0 0 1px color-mix\(in srgb,var\(--ok\) 40%,transparent\),0 0 18px color-mix\(in srgb,var\(--ok\) 22%,transparent\);transition:box-shadow \.45s ease\}',/);
  assert.match(source, /'@keyframes goalPop\{0%\{transform:scale\(1\)\}35%\{transform:scale\(1\.08\)\}100%\{transform:scale\(1\)\}\}',/);
  assert.match(source, /'\.goal\.reached \.goal-ready\{animation:goalPop \.5s ease-out\}',/);
  assert.match(source, /'@media \(prefers-reduced-motion:reduce\)\{\.goal\.reached\{transition:none\}\.goal\.reached \.goal-ready\{animation:none\}\}',/);
  assert.match(source, /out\.goalCelebrated = s && typeof s === 'object' && typeof s\.goalCelebrated === 'string' \? s\.goalCelebrated\.slice\(0, 80\) : '';/);
});

test('3.10.0: distractionPause: 0 most of the time, 60 to 180 seconds now and then', () => {
  const code = [
    'const DISTRACTION_CHANCE = 0.08;',
    'const DISTRACTION_MIN_MS = 60000;',
    'const DISTRACTION_MAX_MS = 180000;',
    extractFn('distractionPause'),
    'return distractionPause;'
  ].join('\n');
  const distractionPause = new Function(code)();
  assert.equal(distractionPause(() => 0.5), 0);
  assert.equal(distractionPause(() => 0.08), 0, 'the chance edge is not a pause');
  const seq = (a, b) => { let i = 0; return () => (i++ === 0 ? a : b); };
  assert.equal(distractionPause(seq(0.079, 0)), 60000, 'the shortest pause is 60 s');
  assert.equal(distractionPause(seq(0.01, 0)), 60000);
  assert.equal(distractionPause(seq(0.01, 0.5)), 120000);
  assert.equal(distractionPause(seq(0.01, 1)), 180000);
  const r = distractionPause();
  assert.ok(r === 0 || (r >= 60000 && r <= 180000), 'default random stays in range');
});

test('3.10.0: planAfterCredit adds the distraction pause', () => {
  assert.match(source, /const extra = typeof distractionPause === 'function' \? distractionPause\(\) : 0;/);
  assert.match(source, /state\.nextAt = now \+ Math\.max\(delayForNext\(\), nextDelay\) \+ extra;/);
  assert.match(source, /state\.nextAt = now \+ delayForNext\(\) \+ extra;/);
});

test('3.10.0: the hook payload carries quiet and the agent exports the helpers', () => {
  assert.match(source, /quiet: \(function \(\) \{\n\s*const now = Date\.now\(\);\n\s*const until = \(typeof quietNow === 'function' \? quietNow\(now, state\) : 0\);\n\s*return \{ on: !!state\.quietHours, from: state\.quietFrom, to: state\.quietTo, active: !!until, until: until \};\n\s*\}\)\(\),/);
  assert.match(source, /goalCelebrate: goalCelebrate,\n\s*yearHeatmap: yearHeatmap,\n\s*inQuietHours: inQuietHours,\n\s*quietEndAt: quietEndAt,\n\s*quietNow: quietNow,\n\s*distractionPause: distractionPause,/);
});

test('3.10.0: the extension version is 3.10.0 everywhere', () => {
  const manifest = JSON.parse(ext('manifest.json'));
  assert.equal(manifest.version, '3.49.0');
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.html'), /<span class="sub" id="ver">v3\.49\.0<\/span>/);
  assert.match(ext('popup.html'), /<div class="update-line" id="updateLine">v3\.49\.0<\/div>/);
  assert.match(ext('popup.html'), /<span class="upd" id="upd">v3\.49\.0<\/span>/);
  const js = ext('popup.js');
  assert.match(js, /let version = '3\.49\.0';/);
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
  assert.match(ext('update.js'), /\/\/ Rewards Automator 3\.49\.0 - update page\./);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /^\/\/ Rewards Automator 3\.49\.0 - Edge extension background/);
  assert.match(ext('bridge.js'), /^\/\/ Rewards Automator 3\.49\.0 - Edge extension content script/);
  assert.equal(ext('rewards-automator.user.js'), fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8'), 'the extension userscript copy matches the userscript');
});

test('3.10.0: the extension popup shows quiet hours in the pill', () => {
  const js = ext('popup.js');
  assert.match(js, /const quiet = !!\(state === 'running' && st && st\.quiet && st\.quiet\.active\);/);
  assert.match(js, /const pillState = \(suspended \|\| blocked \|\| !tab \|\| !injected\) \? state : weekend \? 'weekend' : targetHit \? 'target' : weekHit \? 'week' : quiet \? 'quiet' : snooze \? 'snooze' : state;/);
  assert.match(js, /weekHit \? 'weekly target' : quiet \? 'quiet hours' : snooze \? snoozeTxt : state === 'running' \? 'running'/);
  const css = ext('popup.css');
  assert.match(css, /\.pill\[data-state="quiet"\] \{ color: #9db8ff; border-color: rgba\(157, 184, 255, \.45\); background: rgba\(157, 184, 255, \.12\); \}/);
  assert.match(css, /\.pill\[data-state="quiet"\]::before \{ box-shadow: 0 0 0 3px rgba\(157, 184, 255, \.18\); \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.pill\[data-state="running"\]::before \{ animation: none; \} \.btn, \.rail-fill \{ transition: none; \} \}/);
});

test('3.10.0: the docs cover 3.10.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs/SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs/AGENT.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.10.0.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(readme, /\*\*Daily target, weekend off, pause until tomorrow\*\* \(3\.10\.0\)/);
  assert.match(readme, /## What 3\.10\.0 changes/);
  assert.match(readme, /inQuietHours\(now, from, to\)/);
  assert.match(readme, /quietEndAt\(now, from, to\)/);
  assert.match(readme, /quietNow\(now, st\)/);
  assert.match(readme, /yearHeatmap\(history, today\)/);
  assert.match(readme, /goalCelebrate\(st, goal, reached\)/);
  assert.match(readme, /distractionPause\(rnd\)/);
  assert.match(readme, /New in 3\.10\.0: daily target, weekend off, pause until tomorrow, polish · quiet hours, year in points, polish · yearly report, related searches, polish/);
  assert.match(readme, /908 checks \(18 new in `tests\/round3100\.test\.js`\)/);
  assert.match(changelog, /## 3\.10\.0 - 2026-12-26/);
  assert.match(changelog, /inQuietHours\(now, from, to\)/);
  assert.match(changelog, /yearHeatmap\(history, today\)/);
  assert.match(changelog, /goalCelebrate\(st, goal, reached\)/);
  assert.match(changelog, /distractionPause\(rnd\)/);
  assert.match(changelog, /quiet: \{ on, from, to, active, until \}/);
  assert.match(safety, /## Daily target, weekend off and pause until tomorrow/);
  assert.match(safety, /Quiet hours/);
  assert.match(safety, /Year in points/);
  assert.match(safety, /distraction pause/);
  assert.match(agentDoc, /## Daily target, weekend off and pause until tomorrow \(3\.10\.0\)/);
  assert.match(agentDoc, /inQuietHours\(now, from, to\)/);
  assert.match(agentDoc, /quietEndAt\(now, from, to\)/);
  assert.match(agentDoc, /quietNow\(now, st\)/);
  assert.match(agentDoc, /yearHeatmap\(history, today\)/);
  assert.match(agentDoc, /goalCelebrate\(st, goal, reached\)/);
  assert.match(agentDoc, /distractionPause\(rnd\)/);
  assert.match(doc, /# Round 3\.10\.0 — daily target, weekend off, pause until tomorrow, quiet presets/);
  assert.match(doc, /## 1\. Research/);
  assert.match(doc, /## 2\. Design/);
  assert.match(doc, /### Daily target/);
  assert.match(doc, /### Weekend off/);
  assert.match(doc, /### Pause until tomorrow/);
  assert.match(doc, /### Quiet hours presets/);
  assert.match(doc, /### UI and docs/);
});

test('3.10.0: the Edge gate tool covers quiet hours, the year map, the goal glow and the distraction pause', () => {
  const gate = fs.readFileSync(path.join(root, 'tools/agent-gate.mjs'), 'utf8');
  assert.match(gate, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /ext\.version === '3\.49\.0'/);
  assert.match(gate, /add\('quietHours',/);
  assert.match(gate, /add\('yearMap',/);
  assert.match(gate, /add\('goalGlow',/);
  assert.match(gate, /add\('distraction',/);
  assert.match(gate, /A\.inQuietHours\(qNow, 0, 7\)/);
  assert.match(gate, /A\.quietEndAt\(qNow, 0, 7\)/);
  assert.match(gate, /A\.quietNow\(qNow, \{ quietHours: true, quietFrom: 0, quietTo: 7 \}\)/);
  assert.match(gate, /A\.yearHeatmap\(ymHist, '2026-12-25'\)/);
  assert.match(gate, /A\.goalCelebrate\(ggState, ggGoal, ggHit\)/);
  assert.match(gate, /A\.distractionPause\(\(\) => 0\.5\)/);
  const out = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  assert.equal(out.ok, true);
  assert.equal(out.version, '3.49.0');
  assert.ok(out.checks.length >= 56, 'the gate has at least 56 checks');
  assert.deepEqual(out.checks.filter((c) => !c.ok), []);
  for (const name of ['quietHours', 'yearMap', 'goalGlow', 'distraction']) assert.ok(out.checks.some((c) => c.name === name && c.ok), name + ' passed in Edge');
});

test('3.10.0: the popup gate tool checks quiet hours in Edge', () => {
  const gate = fs.readFileSync(path.join(root, 'tools/popup-gate.mjs'), 'utf8');
  assert.match(gate, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(gate, /add\('popupQuiet',/);
  assert.match(gate, /payload\.quiet\.on === false/);
  assert.match(gate, /payload\.quiet\.from === 0/);
  assert.match(gate, /payload\.quiet\.to === 7/);
  assert.match(gate, /payload\.quiet\.active === false/);
  assert.match(gate, /payload\.quiet\.until === 0/);
  assert.match(gate, /pq\.pill === 'quiet hours'/);
  assert.match(gate, /pq\.pillState === 'quiet'/);
  const out = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(out.ok, true);
  assert.equal(out.version, '3.49.0');
  assert.ok(out.checks.length >= 36, 'the popup gate has at least 36 checks');
  assert.deepEqual(out.checks.filter((c) => !c.ok), []);
  assert.ok(out.checks.some((c) => c.name === 'popupQuiet' && c.ok), 'popupQuiet passed in Edge');
});

test('3.10.0: the render tool covers the year map and quiet hours', () => {
  const render = fs.readFileSync(path.join(root, 'tools/render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /panel-yearmap-advanced-1440x900\.png/);
  assert.match(render, /result\.weekRecap\.advanced\.yearMap\.shown === true/);
  assert.match(render, /result\.weekRecap\.advanced\.yearMap\.sum === '1,860 pts · 15 days · best 180'/);
  assert.match(render, /result\.weekRecap\.advanced\.yearMap\.gridW === 317/);
  assert.match(render, /result\.weekRecap\.advanced\.yearMap\.gridH === 41/);
  assert.match(render, /result\.weekRecap\.advanced\.yearMap\.inside === true/);
  assert.match(render, /result\.weekRecap\.advanced\.quiet\.text === 'quiet hours 00–07'/);
  assert.match(render, /v\.advanced\.yearMapShown === true/);
  assert.match(render, /v\.simple\.yearMapShown === false/);
});

test('3.10.0: the package covers 3.10.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.10.0 extension zip');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.8.0.zip')), false, 'the old 3.8.0 zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(sums, /rewards-automator\.user\.js/);
  const relSums = fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8');
  assert.equal(relSums, sums);
  const relScript = fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8');
  assert.equal(relScript, fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8'));
  assert.match(relScript, /\/\/ @version\s+3\.49\.0/);
});
