'use strict';

// 3.12.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) parseCustomQueries: split, trim, no repeats, limits;
// 3) corpusPick mixes the user's own search words into the pool;
// 4) weeklyTargetInfo: the weekly target progress for the report card;
// 5) resetSettings: back to the defaults, the goal and the progress stay;
// 6) snooze presets: the list, the label, the ms and the index;
// 7) snoozeAuto uses the snooze length and the status lines use the label;
// 8) settingsExport and settingsImport carry snoozeMin and customQueries;
// 9) the panel has the search words field, the snooze select, the reset button and the target block;
// 10) the hook payload carries snoozeMin and the agent exports the helpers;
// 11) the extension version is 3.12.0 everywhere;
// 12) the extension popup shows the snooze pill by length and the weekly target line;
// 13) the docs cover 3.12.0;
// 14) the Edge gate tool covers the new checks;
// 15) the popup gate tool checks the new popup parts in Edge;
// 16) the render tool covers the new case;
// 17) the package covers 3.12.0.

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

function customLib() {
  const body = [
    'const CUSTOM_QUERY_CHANCE = 0.35;',
    extractFn('parseCustomQueries'),
    extractFn('corpusPick'),
    'return { parseCustomQueries, corpusPick };'
  ].join('\n');
  return new Function('state', 'rotateUsed', 'recentQueries', 'querySeen', 'randInt', 'rand', 'corpusFor', 'queryLang', 'queryVariant', 'cleanQuery', body);
}

function snoozeLib() {
  const presets = source.match(/const SNOOZE_PRESETS = \[\[15, '15 min'\], \[60, '1 hour'\], \[240, '4 hours'\]\];/);
  assert.ok(presets, 'SNOOZE_PRESETS is in the userscript');
  const body = [
    presets[0],
    extractFn('clampInt'),
    extractFn('snoozeMs'),
    extractFn('snoozeLabel'),
    extractFn('snoozePresetAt'),
    'return { SNOOZE_PRESETS, snoozeMs, snoozeLabel, snoozePresetAt };'
  ].join('\n');
  return new Function(body)();
}

function pauseLib(state) {
  const body = [
    'const SNOOZE_MS = 3600000;',
    extractFn('clampInt'),
    extractFn('snoozeMs'),
    extractFn('pauseUntil'),
    extractFn('snoozeAuto'),
    'return { pauseUntil, snoozeAuto, SNOOZE_MS };'
  ].join('\n');
  return new Function('state', 'suspendedNow', 'stopRun', 'save', 'render', 'flashStatus', body)(
    state, () => false, () => {}, () => {}, () => {}, () => {});
}

function settingsLib() {
  const keys = source.match(/const SETTINGS_KEYS = \[[^\]]*\];/);
  assert.ok(keys, 'SETTINGS_KEYS is in the userscript');
  const body = [
    "const VERSION = '3.49.0';",
    'const MIN_DELAY = 45000;',
    'const MAX_COUNT = 100;',
    keys[0],
    extractFn('clampInt'),
    extractFn('settingsExport'),
    extractFn('settingsImport'),
    'return { SETTINGS_KEYS, settingsExport, settingsImport };'
  ].join('\n');
  return new Function(body)();
}

test('3.12.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.match(source, /snoozeMin: 60,\s*\/\/ 3\.12\.0: snooze length in minutes \(15, 60 or 240; 5 to 720\)/);
  assert.match(source, /customQueries: '',\s*\/\/ 3\.12\.0: the user's own search words, comma separated, mixed into the searches/);
  assert.match(source, /out\.snoozeMin = clampInt\(s && typeof s === 'object' && s\.snoozeMin != null \? s\.snoozeMin : 60, 5, 720, 60\);/);
  assert.match(source, /out\.customQueries = s && typeof s === 'object' && typeof s\.customQueries === 'string' \? s\.customQueries\.slice\(0, 300\) : '';/);
});

test('3.12.0: parseCustomQueries: split, trim, no repeats, limits', () => {
  const lib = customLib()({ customQueries: '', used: { date: '', queries: [] } }, () => {}, () => [], () => false, (a) => a, (a, b) => a, () => ({ corpus: [], hints: [] }), () => 'en', () => '', (s) => s);
  assert.deepEqual(lib.parseCustomQueries('recipes, football, python'), ['recipes', 'football', 'python']);
  assert.deepEqual(lib.parseCustomQueries('  a  b ,  c ; d\ne '), ['a b', 'c', 'd', 'e'], 'commas, semicolons and new lines split; spaces collapse');
  assert.deepEqual(lib.parseCustomQueries('Recipes, recipes, RECIPES'), ['Recipes'], 'no repeats, any case');
  assert.deepEqual(lib.parseCustomQueries(' , , '), []);
  assert.deepEqual(lib.parseCustomQueries(''), []);
  assert.deepEqual(lib.parseCustomQueries(null), []);
  assert.deepEqual(lib.parseCustomQueries(undefined), []);
  const long = lib.parseCustomQueries('x'.repeat(80));
  assert.equal(long[0].length, 60, 'a word is capped at 60 characters');
  const many = lib.parseCustomQueries(Array.from({ length: 25 }, (_, i) => 'word' + i).join(','));
  assert.equal(many.length, 20, 'up to 20 words');
  assert.equal(many[19], 'word19');
});

test('3.12.0: corpusPick mixes the user\'s own search words into the pool', () => {
  const state = { customQueries: 'recipes, football', used: { date: '', queries: [] } };
  const rnd = { v: 0.01 };
  const make = (seen) => customLib()(
    state, () => {}, () => seen, (q, list) => list.indexOf(q) >= 0, (a) => a, (a, b) => a + rnd.v * (b - a),
    () => ({ corpus: ['builtin one', 'builtin two'], hints: [] }), () => 'en', () => '', (s) => s);
  assert.equal(make([]).corpusPick(), 'recipes', 'a fresh custom word comes first');
  rnd.v = 0.9;
  assert.equal(make([]).corpusPick(), 'builtin one', 'most of the time the built-in pool wins');
  rnd.v = 0.01;
  assert.equal(make(['recipes']).corpusPick(), 'football', 'a seen custom word is skipped');
  assert.equal(make(['recipes', 'football']).corpusPick(), 'builtin one', 'all custom words seen: the pool');
  state.customQueries = '';
  assert.equal(make([]).corpusPick(), 'builtin one', 'no custom words: the pool');
  assert.match(source, /\/\/ 3\.12\.0: how often the user's own search words win over the built-in pool\.\n\s*const CUSTOM_QUERY_CHANCE = 0\.35;/);
  assert.match(source, /const custom = typeof parseCustomQueries === 'function' \? parseCustomQueries\(state\.customQueries\) : \[\];\n\s*if \(custom\.length > 0 && rand\(0, 1\) < CUSTOM_QUERY_CHANCE\) \{/);
});

test('3.12.0: weeklyTargetInfo: the weekly target progress for the report card', () => {
  const lib = new Function(extractFn('fmtPts') + '\n' + extractFn('weeklyTargetInfo') + '\nreturn weeklyTargetInfo;')();
  const low = lib(840, 900);
  assert.deepEqual(low, { on: true, hit: false, left: 60, pct: 93, pctText: '93%', line: '840 of 900 pts · 60 to go' });
  const hit = lib(900, 900);
  assert.deepEqual(hit, { on: true, hit: true, left: 0, pct: 100, pctText: '100%', line: '900 of 900 pts · hit' });
  const over = lib(1000, 900);
  assert.equal(over.hit, true);
  assert.equal(over.pct, 100, 'the bar stops at 100');
  assert.equal(over.pctText, '111%', 'the percent tells the truth');
  assert.equal(over.line, '1,000 of 900 pts · hit');
  const off = lib(840, 0);
  assert.deepEqual(off, { on: false, hit: false, left: 0, pct: 0, pctText: '', line: '' });
  assert.equal(lib(840, -5).on, false);
  assert.equal(lib(null, 900).line, '0 of 900 pts · 900 to go');
  assert.equal(lib(undefined, 900).pct, 0);
  assert.equal(lib('x', 900).pct, 0);
  assert.equal(lib('840', '900').pct, 93, 'number strings count');
  assert.equal(lib(0, 900).pct, 0);
  assert.equal(lib(1, 3).pctText, '33%');
});

test('3.12.0: resetSettings: back to the defaults, the goal and the progress stay', () => {
  const keys = ['autoDaily', 'dailyTarget', 'weeklyTarget', 'weekendOff', 'quietHours', 'quietFrom', 'quietTo', 'minMs', 'maxMs', 'desktopCount', 'mobileCount', 'tabTitle', 'showGoals', 'hideDone', 'notify', 'snoozeMin', 'customQueries'];
  const defaults = { autoDaily: true, dailyTarget: 0, weeklyTarget: 0, weekendOff: false, quietHours: false, quietFrom: 0, quietTo: 7, minMs: 45000, maxMs: 150000, desktopCount: 5, mobileCount: 0, tabTitle: false, showGoals: true, hideDone: false, notify: false, snoozeMin: 60, customQueries: '' };
  const state = { autoDaily: false, dailyTarget: 300, weeklyTarget: 900, weekendOff: true, quietHours: true, quietFrom: 22, quietTo: 6, minMs: 90000, maxMs: 180000, desktopCount: 8, mobileCount: 2, tabTitle: true, showGoals: false, hideDone: true, notify: true, snoozeMin: 15, customQueries: 'recipes', running: true, progress: { desktop: 3, mobile: 1 }, used: { date: '2026-12-25', queries: ['a'] }, goalCelebrated: 'g1', pos: { x: 1 }, panelOpen: true, theme: 'light' };
  const calls = [];
  const body = [
    'const SETTINGS_KEYS = ' + JSON.stringify(keys) + ';',
    'const DEFAULTS = ' + JSON.stringify(defaults) + ';',
    extractFn('resetSettings'),
    'return resetSettings;'
  ].join('\n');
  const reset = new Function('state', 'save', 'render', 'flashStatus', body)(state, () => calls.push('save'), () => calls.push('render'), (t) => calls.push('flash:' + t));
  reset();
  keys.forEach((k) => assert.deepEqual(state[k], defaults[k], k + ' is back to the default'));
  assert.deepEqual(state.progress, { desktop: 3, mobile: 1 }, 'the progress stays');
  assert.deepEqual(state.used, { date: '2026-12-25', queries: ['a'] }, 'the history stays');
  assert.equal(state.running, true, 'a run is not touched');
  assert.equal(state.goalCelebrated, 'g1', 'the goal note stays');
  assert.deepEqual(state.pos, { x: 1 });
  assert.equal(state.panelOpen, true);
  assert.equal(state.theme, 'light', 'the theme is not a setting key');
  assert.deepEqual(calls, ['save', 'render', 'flash:Settings reset']);
  assert.match(source, /\/\/ 3\.12\.0: reset the settings to the defaults\. The goal, the progress and\n\s*\/\/ the history stay\.\n\s*function resetSettings\(\) \{\n\s*SETTINGS_KEYS\.forEach\(function \(k\) \{ if \(DEFAULTS\[k\] !== undefined\) state\[k\] = DEFAULTS\[k\]; \}\);\n\s*save\(\);\n\s*render\(\);\n\s*flashStatus\('Settings reset'\);\n\s*\}/);
  assert.match(source, /resetSettingsBtn\.addEventListener\('click', function \(\) \{\n\s*if \(Date\.now\(\) < resetArmUntil\) \{\n\s*resetArmUntil = 0;\n\s*if \(resetArmTimer\) \{ clearTimeout\(resetArmTimer\); resetArmTimer = 0; \}\n\s*resetSettings\(\);\n\s*return;\n\s*\}\n\s*resetArmUntil = Date\.now\(\) \+ 3000;/);
  assert.match(source, /let resetArmUntil = 0;\n\s*let resetArmTimer = 0;/);
});

test('3.12.0: snooze presets: the list, the label, the ms and the index', () => {
  const lib = snoozeLib();
  assert.equal(lib.SNOOZE_PRESETS.length, 3);
  assert.deepEqual(lib.SNOOZE_PRESETS[0], [15, '15 min']);
  assert.deepEqual(lib.SNOOZE_PRESETS[1], [60, '1 hour']);
  assert.deepEqual(lib.SNOOZE_PRESETS[2], [240, '4 hours']);
  assert.equal(lib.snoozeLabel(15), '15 min');
  assert.equal(lib.snoozeLabel(60), '1 hour');
  assert.equal(lib.snoozeLabel(240), '4 hours');
  assert.equal(lib.snoozeLabel(120), '2 hours');
  assert.equal(lib.snoozeLabel(45), '45 min');
  assert.equal(lib.snoozeLabel(5), '5 min');
  assert.equal(lib.snoozeLabel(720), '12 hours');
  assert.equal(lib.snoozeLabel(1), '5 min', 'clamped up to 5 minutes');
  assert.equal(lib.snoozeLabel(9999), '12 hours', 'clamped down to 12 hours');
  assert.equal(lib.snoozeLabel(undefined), '1 hour', 'the default is 1 hour');
  assert.equal(lib.snoozeMs(15), 900000);
  assert.equal(lib.snoozeMs(60), 3600000);
  assert.equal(lib.snoozeMs(240), 14400000);
  assert.equal(lib.snoozeMs(1), 300000);
  assert.equal(lib.snoozeMs(9999), 43200000);
  assert.equal(lib.snoozeMs(undefined), 3600000);
  assert.equal(lib.snoozePresetAt(15), 0);
  assert.equal(lib.snoozePresetAt(60), 1);
  assert.equal(lib.snoozePresetAt(240), 2);
  assert.equal(lib.snoozePresetAt(45), -1);
  assert.equal(lib.snoozePresetAt(undefined), 1);
});

test('3.12.0: snoozeAuto uses the snooze length and the status lines use the label', () => {
  const state = { autoDaily: true, running: false, dailyOnly: false, workTab: false, autoPaused: false, pausedUntil: 0, pausedKind: '', paused: '', pausedAt: 0, snoozeMin: 15 };
  const lib = pauseLib(state);
  assert.equal(lib.snoozeAuto(5000), 905000, '15 minutes after now');
  assert.equal(state.pausedKind, 'snooze');
  state.snoozeMin = 240;
  assert.equal(lib.snoozeAuto(5000), 14405000, '4 hours after now');
  state.snoozeMin = 60;
  assert.equal(lib.snoozeAuto(5000), 3605000, '1 hour after now');
  delete state.snoozeMin;
  assert.equal(lib.snoozeAuto(5000), 3605000, 'no snooze length: 1 hour');
  assert.match(source, /return pauseUntil\(t \+ snoozeMs\(state\.snoozeMin\), 'snooze', t\);/);
  assert.match(source, /if \(state\.pausedUntil && now < state\.pausedUntil\) return \(state\.pausedKind === 'snooze' \? 'Paused for ' \+ snoozeLabel\(state\.snoozeMin\) : 'Paused until tomorrow'\) \+ ' · resumes at '/);
  assert.match(source, /if \(state\.paused \|\| state\.autoPaused\) return \(state\.autoPaused && state\.pausedUntil && Date\.now\(\) < state\.pausedUntil\) \? \(state\.pausedKind === 'snooze' \? 'Paused for ' \+ snoozeLabel\(state\.snoozeMin\) : 'Paused until tomorrow'\) : 'Paused';/);
  assert.match(source, /if \(sl\) sl\.textContent = 'pause ' \+ snoozeLabel\(state\.snoozeMin\);/);
});

test('3.12.0: settingsExport and settingsImport carry snoozeMin and customQueries', () => {
  const lib = settingsLib();
  assert.equal(lib.SETTINGS_KEYS.join(','), 'autoDaily,dailyTarget,weeklyTarget,weekendOff,quietHours,quietFrom,quietTo,minMs,maxMs,desktopCount,mobileCount,tabTitle,showGoals,hideDone,notify,snoozeMin,customQueries');
  const st = { autoDaily: true, dailyTarget: 150, weeklyTarget: 900, weekendOff: true, quietHours: true, quietFrom: 22, quietTo: 6, minMs: 60000, maxMs: 120000, desktopCount: 5, mobileCount: 0, tabTitle: false, showGoals: true, hideDone: false, notify: false, snoozeMin: 15, customQueries: 'recipes, football' };
  const text = lib.settingsExport(st, null, { theme: 'dark', ui: 'simple', rgb: 'off' });
  const o = JSON.parse(text);
  assert.equal(o.version, '3.49.0');
  assert.equal(o.state.snoozeMin, 15);
  assert.equal(o.state.customQueries, 'recipes, football');
  const r = lib.settingsImport(text);
  assert.equal(r.ok, true);
  assert.equal(r.state.snoozeMin, 15);
  assert.equal(r.state.customQueries, 'recipes, football');
  const clamped = lib.settingsImport(JSON.stringify({ app: 'rewards-automator', v: 1, state: { snoozeMin: 1, customQueries: 'y'.repeat(400) } }));
  assert.equal(clamped.ok, true);
  assert.equal(clamped.state.snoozeMin, 5, 'snoozeMin floor is 5 minutes');
  assert.equal(clamped.state.customQueries.length, 300, 'customQueries is capped at 300 characters');
  const high = lib.settingsImport(JSON.stringify({ app: 'rewards-automator', v: 1, state: { snoozeMin: 9999 } }));
  assert.equal(high.state.snoozeMin, 720, 'snoozeMin cap is 12 hours');
  const bad = lib.settingsImport(JSON.stringify({ app: 'rewards-automator', v: 1, state: { snoozeMin: 'x', customQueries: 5 } }));
  assert.equal(bad.state.snoozeMin, 60, 'a bad number falls back to 1 hour');
  assert.equal(bad.state.customQueries, undefined, 'a non-string is dropped');
  assert.match(source, /if \(src\.snoozeMin != null\) st\.snoozeMin = clampInt\(src\.snoozeMin, 5, 720, 60\);/);
  assert.match(source, /if \(typeof src\.customQueries === 'string'\) st\.customQueries = src\.customQueries\.slice\(0, 300\);/);
});

test('3.12.0: the panel has the search words field, the snooze select, the reset button and the target block', () => {
  assert.match(source, /const customInput = el\('input', \{ class: 'customq', type: 'text', autocomplete: 'off', maxlength: '300', placeholder: 'e\.g\. recipes, football, python', title: 'Your own search words, comma separated\. They mix with the built-in searches\.', value: state\.customQueries \|\| '' \}\);/);
  assert.match(source, /const customField = el\('div', \{ class: 'field custom' \}, el\('label', \{\}, icon\('globe', 13\), el\('span', \{ text: 'My search words' \}\), customCount, clearWordsBtn\), customInput, wordPackSel\);/);
  assert.match(source, /dailyField,\n\s*weeklyField,\n\s*gapField,\n\s*customField\n\s*\);/);
  assert.match(source, /const snoozeBtn = el\('button', \{ class: 'autoday snooze', type: 'button', 'aria-pressed': 'false', title: 'Stop auto for a while; it turns back on by itself after that' \},\n\s*el\('span', \{ class: 'dot', 'aria-hidden': 'true' \}\), el\('span', \{ class: 'sn-label', text: 'pause ' \+ snoozeLabel\(state\.snoozeMin\) \}\)\);/);
  assert.match(source, /const snoozeWin = el\('select', \{ class: 'snoozewin', 'aria-label': 'Snooze length', title: 'How long the snooze lasts: 15 minutes, 1 hour or 4 hours' \},\n\s*SNOOZE_PRESETS\.map\(function \(p, i\) \{ return el\('option', \{ value: String\(i\), text: p\[1\] \}\); \}\)\);/);
  assert.match(source, /const resetSettingsBtn = el\('button', \{ class: 'autoday resetsettings', type: 'button', 'aria-pressed': 'false', title: 'Reset the settings to the defaults: targets, quiet hours, gaps, counts and toggles\. The goal and the progress stay\.' \},\n\s*el\('span', \{ class: 'dot', 'aria-hidden': 'true' \}\), el\('span', \{ class: 'rs-label', text: 'reset settings' \}\)\);/);
  assert.match(source, /pauseUntil, snoozeBtn, snoozeWin, copySettingsBtn, pasteSettingsBtn, resetSettingsBtn, debugLine, changelog, foot\);/);
  assert.match(source, /refs\.snoozeBtn = snoozeBtn;\n\s*refs\.snoozeWin = snoozeWin;\n\s*refs\.copySettingsBtn = copySettingsBtn;\n\s*refs\.pasteSettingsBtn = pasteSettingsBtn;\n\s*refs\.resetSettingsBtn = resetSettingsBtn;\n\s*refs\.gapPreset = gapSel;\n\s*refs\.customQueries = customInput;/);
  assert.match(source, /refs\.wrGoalLine = wrGoalLine;\n\s*refs\.wrTarget = wrTarget;\n\s*refs\.wrTargetPct = wrTargetPct;\n\s*refs\.wrTargetFill = wrTargetFill;\n\s*refs\.wrTargetLine = wrTargetLine;/);
  assert.match(source, /const wrTarget = el\('div', \{ class: 'wr-target', hidden: true, 'data-hit': 'false' \},\n\s*el\('div', \{ class: 'wr-target-head' \}, wrTargetTitle, wrTargetPct\),\n\s*el\('div', \{ class: 'wr-target-bar' \}, wrTargetFill\),\n\s*wrTargetLine\);/);
  assert.match(source, /wrMoney,\n\s*wrTarget,\n\s*wrGoal,/);
  assert.match(source, /const wt = weeklyTargetInfo\(rec\.thisWeek, state\.weeklyTarget\);\n\s*const wtShow = wt\.on && !yearView && !monthView;\n\s*refs\.wrTarget\.hidden = !wtShow;\n\s*if \(wtShow\) \{\n\s*refs\.wrTarget\.setAttribute\('data-hit', wt\.hit \? 'true' : 'false'\);\n\s*refs\.wrTargetPct\.textContent = wt\.pctText;\n\s*refs\.wrTargetFill\.style\.width = wt\.pct \+ '%';\n\s*refs\.wrTargetLine\.textContent = wt\.line;\n\s*\}/);
  assert.match(source, /snoozeWin\.addEventListener\('change', function \(\) \{\n\s*if \(snoozeWin\.value === 'custom'\) return;\n\s*const p = SNOOZE_PRESETS\[Number\(snoozeWin\.value\)\] \|\| SNOOZE_PRESETS\[1\];\n\s*state\.snoozeMin = p\[0\];\n\s*save\(\);\n\s*render\(\);\n\s*\}\);/);
  assert.match(source, /customInput\.addEventListener\('input', function \(\) \{\n\s*state\.customQueries = String\(customInput\.value \|\| ''\)\.slice\(0, 300\);\n\s*save\(\);\n\s*if \(refs\.customCount\) \{/);
  assert.match(source, /if \(refs\.resetSettingsBtn\) \{\n\s*const armed = Date\.now\(\) < resetArmUntil;\n\s*refs\.resetSettingsBtn\.classList\.toggle\('armed', armed\);\n\s*refs\.resetSettingsBtn\.setAttribute\('aria-pressed', armed \? 'true' : 'false'\);\n\s*const rl = refs\.resetSettingsBtn\.querySelector\('\.rs-label'\);\n\s*if \(rl\) rl\.textContent = armed \? 'press again to reset' : 'reset settings';\n\s*\}/);
  assert.match(source, /if \(refs\.customQueries && refs\.customQueries\.value !== \(state\.customQueries \|\| ''\)\) refs\.customQueries\.value = state\.customQueries \|\| '';/);
  assert.match(source, /'\.grid \.field\.custom\{grid-column:1\/-1\}',/);
  assert.match(source, /'\.customq\{width:100%;padding:9px 10px;border-radius:10px;border:1px solid var\(--line\);background:color-mix\(in srgb,var\(--panel\) 70%,transparent\);color:var\(--ink\);font-size:12\.5px;font-weight:700;outline:none;transition:border-color \.16s ease,box-shadow \.16s ease\}',/);
  assert.match(source, /'\.snoozewin\{width:calc\(100% - 28px\);margin:8px 14px 0;padding:9px 12px;border-radius:12px;border:1px solid var\(--line\);background:color-mix\(in srgb,var\(--panel\) 70%,transparent\);color:var\(--ink\);font-size:12px;font-weight:700;cursor:pointer;outline:none;transition:border-color \.16s ease,box-shadow \.16s ease\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.snoozewin\{display:none\}',/);
  assert.match(source, /'\.autoday\.armed\{border-color:color-mix\(in srgb,var\(--warn\) 55%,var\(--line\)\);background:color-mix\(in srgb,var\(--warn\) 10%,var\(--panel\)\);color:var\(--ink\)\}',/);
  assert.match(source, /'\.wr-target\{display:flex;flex-direction:column;gap:2px\}',/);
  assert.match(source, /'\.wr-target\[hidden\]\{display:none\}',/);
  assert.match(source, /'\.wr-target\[data-hit="true"\] \.wr-target-fill\{background:var\(--ok\)\}',/);
  assert.match(source, /'@media \(prefers-reduced-motion:reduce\)\{\.wr-target-fill\{transition:none\}\}',/);
});

test('3.12.0: the hook payload carries snoozeMin and the agent exports the helpers', () => {
  assert.match(source, /pausedKind: state\.pausedKind \|\| '',\n\s*snoozeMin: clampInt\(state\.snoozeMin, 5, 720, 60\),/);
  assert.match(source, /gapPresetText: gapPresetText,\n\s*SNOOZE_PRESETS: SNOOZE_PRESETS,\n\s*snoozeMs: snoozeMs,\n\s*snoozeLabel: snoozeLabel,\n\s*snoozePresetAt: snoozePresetAt,\n\s*parseCustomQueries: parseCustomQueries,\n\s*WORD_PACKS: WORD_PACKS,\n\s*wordPackWords: wordPackWords,\n\s*wordPackAt: wordPackAt,\n\s*tierInfo: tierInfo,\n\s*tierNext: tierNext,\n\s*tierPerks: tierPerks,\n\s*streakRiskNote: streakRiskNote,\n\s*stampLine: stampLine,\n\s*streakBest: streakBest,\n\s*leftTodayNote: leftTodayNote,\n\s*quizNewNote: quizNewNote,\n\s*targetDoneNote: targetDoneNote,\n\s*levelUpNote: levelUpNote,\n\s*doneChime: doneChime,\n\s*chime: chime,\n\s*travelHour: travelHour,\n\s*weekSummaryNote: weekSummaryNote,\n\s*weekEndNote: weekEndNote,\n\s*summaryCardSvg: summaryCardSvg,\n\s*streakMilestone: streakMilestone,\n\s*goalNote: goalNote,\n\s*testNotify: testNotify,\n\s*runDoneText: runDoneText,\n\s*weeklyTargetInfo: weeklyTargetInfo,\n\s*resetSettings: resetSettings,\n\s*state: state,/);
  assert.match(source, /const GAP_PRESETS = \[\[45000, 90000\], \[60000, 120000\], \[90000, 180000\], \[45000, 150000\]\];/);
});

test('3.12.0: the extension version is 3.12.0 everywhere', () => {
  assert.match(ext('manifest.json'), /"version": "3\.49\.0"/);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="ver">v3\.49\.0</);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0/);
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension userscript copy is current');
});

test('3.12.0: the extension popup shows the snooze pill by length and the weekly target line', () => {
  const js = ext('popup.js');
  const html = ext('popup.html');
  const css = ext('popup.css');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
  assert.match(js, /const snoozeMin = st && st\.snoozeMin != null \? Number\(st\.snoozeMin\) \|\| 60 : 60;/);
  assert.match(js, /const snoozeTxt = snoozeMin >= 60 \? 'paused ' \+ Math\.round\(snoozeMin \/ 60\) \+ 'h' : 'paused ' \+ snoozeMin \+ 'm';/);
  assert.match(js, /snooze \? snoozeTxt : state === 'running' \? 'running'/);
  assert.match(js, /const wtBox = \$\('weekTarget'\);\n\s*if \(wtBox\) \{\n\s*const wt = st && st\.weekTarget && st\.weekTarget\.on && !yearView && !monthView \? st\.weekTarget : null;\n\s*wtBox\.hidden = !wt;/);
  assert.match(js, /\$\('weekTargetLine'\)\.textContent = fmt\(pts\) \+ ' of ' \+ fmt\(t\) \+ ' pts · ' \+ \(hit \? 'hit' : fmt\(left\) \+ ' to go'\);/);
  assert.match(html, /<div class="week-target" id="weekTarget" hidden data-hit="false">/);
  assert.match(html, /<span class="week-target-pct" id="weekTargetPct"><\/span>/);
  assert.match(html, /<span class="week-target-fill" id="weekTargetFill"><\/span>/);
  assert.match(html, /<div class="week-target-line" id="weekTargetLine"><\/div>/);
  assert.match(css, /\.week-target \{ margin-top: 6px; padding-top: 6px; border-top: 1px solid var\(--line-soft\); display: flex; flex-direction: column; gap: 3px; \}/);
  assert.match(css, /\.week-target\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.week-target\[data-hit="true"\] \.week-target-fill \{ background: var\(--ok\); \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.week-target-fill \{ transition: none; \} \}/);
});

test('3.12.0: the docs cover 3.12.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.12.0.md'), 'utf8');
  assert.match(readme, /\*\*My search words, weekly target progress, reset settings, snooze presets\*\* \(3\.12\.0\)/);
  assert.match(readme, /## What 3\.12\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.12\.0 - 2026-12-26/);
  assert.match(changelog, /parseCustomQueries\(text\)/);
  assert.match(changelog, /weeklyTargetInfo\(weekPoints, target\)/);
  assert.match(changelog, /resetSettings/);
  assert.match(changelog, /SNOOZE_PRESETS/);
  assert.match(safety, /## My search words, weekly target progress, reset settings and snooze presets/);
  assert.match(agentDoc, /## My search words, weekly target progress, reset settings and snooze presets \(3\.12\.0\)/);
  assert.match(agentDoc, /parseCustomQueries\(text\)/);
  assert.match(agentDoc, /weeklyTargetInfo\(weekPoints, target\)/);
  assert.match(agentDoc, /resetSettings\(\)/);
  assert.match(research, /# Round 3\.12\.0/);
});

test('3.12.0: the Edge gate tool covers the new checks', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /A\.parseCustomQueries\(/);
  assert.match(gate, /A\.weeklyTargetInfo\(/);
  assert.match(gate, /A\.resetSettings|resetSettings/);
  assert.match(gate, /A\.SNOOZE_PRESETS/);
  assert.match(gate, /A\.snoozeLabel\(/);
  assert.match(gate, /add\('customQueries',/);
  assert.match(gate, /add\('weeklyTargetInfo',/);
  assert.match(gate, /add\('resetSettings',/);
  assert.match(gate, /add\('snoozePresets',/);
  assert.match(gate, /gpList === '45000-90000\|60000-120000\|90000-180000\|45000-150000'/);
  assert.match(gate, /gpBefore\.opts\.join\('\|'\) === 'custom\|45–90 s\|60–120 s\|90–180 s\|45–150 s'/);
});

test('3.12.0: the popup gate tool checks the new popup parts in Edge', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(gate, /payload\.version === '3\.49\.0'/);
  assert.match(gate, /payload\.snoozeMin === 60/);
  assert.match(gate, /weekTargetShown: shown\('weekTarget'\)/);
  assert.match(gate, /add\('popupSnooze15',/);
  assert.match(gate, /ps15\.pill === 'paused 15m'/);
  assert.match(gate, /add\('popupWeekTargetLine',/);
  assert.match(gate, /pwl\.weekTargetLine === '840 of 900 pts · 60 to go'/);
  assert.match(gate, /pwh\.weekTargetLine === '900 of 900 pts · hit'/);
});

test('3.12.0: the render tool covers the new case', () => {
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /panel-search-words-advanced-1440x900\.png/);
  assert.match(render, /panel-reset-settings-advanced-1440x900\.png/);
  assert.match(render, /result\.customSnooze = \{/);
  assert.match(render, /result\.customSnooze\.simple\.wrTargetLine === '840 of 900 pts · 60 to go'/);
  assert.match(render, /result\.customSnooze\.advanced\.customFieldLabel === 'My search words'/);
  assert.match(render, /result\.customSnooze\.snoozePick\.snoozeBtnText === 'pause 15 min'/);
  assert.match(render, /result\.customSnooze\.armed\.resetSettingsText === 'press again to reset'/);
  assert.match(render, /result\.customSnooze\.reset\.statusSync === 'Settings reset'/);
  assert.match(render, /result\.snoozeWeekly\.advanced\.gapPresetValue === '3'/);
});

test('3.12.0: the package covers 3.12.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.12.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.11.0.zip')), false, 'the old zip is gone');
});
