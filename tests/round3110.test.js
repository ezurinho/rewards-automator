'use strict';

// 3.11.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) weeklyTargetHit: the target is hit when the week reaches it;
// 3) weekResetAt: next Monday 00:00 local;
// 4) the weekly target holds searches and shows in the status lines;
// 5) snoozeAuto and pauseUntil: pause for 1 hour, kind snooze, auto comes back;
// 6) the snooze status lines and the Simple next search countdown;
// 7) gap presets: the list, the text and the index;
// 8) settingsExport and settingsImport: round trip, clamp and bad text;
// 9) the panel has the weekly field, the gap preset select, snooze and the settings buttons;
// 10) the hook payload carries pausedKind and weekTarget and the agent exports the helpers;
// 11) the extension version is 3.11.0 everywhere;
// 12) the extension popup shows the snooze and weekly target pills;
// 13) the docs cover 3.11.0;
// 14) the Edge gate tool covers snooze, weekly target, settings backup and gap presets;
// 15) the popup gate tool checks snooze and weekly target in Edge;
// 16) the render tool covers snooze, weekly target, settings backup and gap presets;
// 17) the package covers 3.11.0.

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

function weekLib() {
  return new Function(extractFn('weeklyTargetHit') + '\n' + extractFn('weekResetAt') + '\nreturn { weeklyTargetHit, weekResetAt };')();
}

function gapLib() {
  const presets = source.match(/const GAP_PRESETS = \[\[45000, 90000\], \[60000, 120000\], \[90000, 180000\], \[45000, 150000\]\];/);
  assert.ok(presets, 'GAP_PRESETS is in the userscript');
  const body = [
    presets[0],
    extractFn('gapPresetText'),
    extractFn('gapPresetAt'),
    'return { GAP_PRESETS, gapPresetText, gapPresetAt };'
  ].join('\n');
  return new Function(body)();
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

function pauseLib(state) {
  const body = [
    'const SNOOZE_MS = 3600000;',
    extractFn('clampInt'),
    extractFn('snoozeMs'),
    extractFn('pauseUntil'),
    extractFn('pauseUntilTomorrow'),
    extractFn('snoozeAuto'),
    'return { pauseUntil, pauseUntilTomorrow, snoozeAuto, SNOOZE_MS };'
  ].join('\n');
  return new Function('state', 'suspendedNow', 'stopRun', 'dailyDayResetAt', 'save', 'render', 'flashStatus', body)(
    state, () => false, () => {}, (t) => t + 3600000, () => {}, () => {}, () => {});
}

test('3.11.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.match(source, /pausedKind: '',\s*\/\/ 3\.11\.0: 'tomorrow' or 'snooze': what the pausedUntil pause is/);
  assert.match(source, /weeklyTarget: 0,\s*\/\/ 3\.11\.0: stop searching when this week's points reach this number \(0 = off\)/);
  assert.match(source, /out\.pausedKind = s && typeof s === 'object' && \(s\.pausedKind === 'tomorrow' \|\| s\.pausedKind === 'snooze'\) \? s\.pausedKind : '';/);
  assert.match(source, /out\.weeklyTarget = clampInt\(s && typeof s === 'object' && s\.weeklyTarget != null \? s\.weeklyTarget : 0, 0, 5000, 0\);/);
});

test('3.11.0: weeklyTargetHit: the target is hit when the week reaches it', () => {
  const lib = weekLib();
  assert.equal(lib.weeklyTargetHit(840, 900), false);
  assert.equal(lib.weeklyTargetHit(900, 900), true, 'the target itself is a hit');
  assert.equal(lib.weeklyTargetHit(950, 900), true);
  assert.equal(lib.weeklyTargetHit(0, 900), false);
  assert.equal(lib.weeklyTargetHit(840, 0), false, '0 means off');
  assert.equal(lib.weeklyTargetHit(840, -5), false);
  assert.equal(lib.weeklyTargetHit(null, 900), false, 'no week points yet: no hit');
  assert.equal(lib.weeklyTargetHit(undefined, 900), false);
  assert.equal(lib.weeklyTargetHit('900', 900), true, 'a number string counts');
  assert.equal(lib.weeklyTargetHit(840, '900'), false);
});

test('3.11.0: weekResetAt: next Monday 00:00 local', () => {
  const lib = weekLib();
  const mon = new Date(2026, 11, 28, 10, 30, 0, 0).getTime();
  const nextMon = new Date(2027, 0, 4, 0, 0, 0, 0).getTime();
  assert.equal(lib.weekResetAt(mon), nextMon, 'Monday: next Monday is 7 days later');
  const sun = new Date(2026, 11, 27, 23, 30, 0, 0).getTime();
  assert.equal(lib.weekResetAt(sun), new Date(2026, 11, 28, 0, 0, 0, 0).getTime(), 'Sunday night: Monday 00:00');
  const sat = new Date(2026, 11, 26, 12, 0, 0, 0).getTime();
  assert.equal(lib.weekResetAt(sat), new Date(2026, 11, 28, 0, 0, 0, 0).getTime(), 'Saturday: Monday 00:00');
  const tue = new Date(2026, 11, 29, 8, 0, 0, 0).getTime();
  assert.equal(lib.weekResetAt(tue), new Date(2027, 0, 4, 0, 0, 0, 0).getTime(), 'Tuesday: next Monday');
});

test('3.11.0: the weekly target holds searches and shows in the status lines', () => {
  assert.match(source, /\/\/ 3\.11\.0: weekly target: no more searches once this week's points reach it\.\n\s*if \(typeof weeklyTargetHit === 'function' && weeklyTargetHit\(weekPts\(readPtsHistory\(\), todayKey\(\)\), state\.weeklyTarget\)\) \{\n\s*state\.nextAt = weekResetAt\(now\);\n\s*save\(\);\n\s*render\(\);\n\s*return;\n\s*\}/);
  assert.match(source, /if \(typeof weeklyTargetHit === 'function' && weeklyTargetHit\(weekPts\(readPtsHistory\(\), todayKey\(\)\), state\.weeklyTarget\)\) \{ flashStatus\('Weekly target reached · resumes Monday'\); return; \}/);
  assert.match(source, /return 'Weekly target reached · ' \+ fmtPts\(state\.weeklyTarget\) \+ ' pts · resumes ' \+ formatDayTime\(weekUntil\) \+ ' \(' \+ fmtWait\(weekUntil - now\) \+ '\)\.';/);
  assert.match(source, /if \(state\.running && typeof weeklyTargetHit === 'function' && weeklyTargetHit\(weekPts\(readPtsHistory\(\), todayKey\(\)\), state\.weeklyTarget\)\) return 'Weekly target reached';/);
  assert.match(source, /if \(typeof weeklyTargetHit === 'function' && weeklyTargetHit\(weekPts\(readPtsHistory\(\), todayKey\(\)\), state\.weeklyTarget\)\) return 'Weekly target reached';/);
  assert.match(source, /if \(typeof weeklyTargetHit === 'function' && weeklyTargetHit\(weekPts\(readPtsHistory\(\), todayKey\(\)\), state\.weeklyTarget\)\) \{\n\s*if \(typeof dayWorkLeft === 'function' && dayWorkLeft\(stats\)\.any && typeof runDailyNow === 'function'\) \{ runDailyNow\(\); return; \}\n\s*render\(\); return;\n\s*\}/);
});

test('3.11.0: snoozeAuto and pauseUntil: pause for 1 hour, kind snooze, auto comes back', () => {
  const state = { autoDaily: true, running: false, dailyOnly: false, workTab: false, autoPaused: false, pausedUntil: 0, pausedKind: '', paused: '', pausedAt: 0 };
  const lib = pauseLib(state);
  assert.equal(lib.SNOOZE_MS, 3600000);
  const until = lib.snoozeAuto(5000);
  assert.equal(until, 3605000, 'one hour after now');
  assert.equal(state.autoPaused, true);
  assert.equal(state.pausedUntil, 3605000);
  assert.equal(state.pausedKind, 'snooze');
  assert.equal(state.paused, '');
  const tom = lib.pauseUntilTomorrow(6000);
  assert.equal(tom, 3606000, 'tomorrow uses the day reset');
  assert.equal(state.pausedKind, 'tomorrow');
  assert.equal(lib.pauseUntil(9000, 'snooze', 1000), 9000, 'an explicit until is kept');
  assert.equal(state.pausedKind, 'snooze');
  assert.equal(lib.pauseUntil(500, 'tomorrow', 1000), 2000, 'never less than one second');
  state.autoDaily = false;
  assert.equal(lib.snoozeAuto(5000), 0, 'auto off: nothing to pause');
  assert.match(source, /state\.pausedKind = '';\n\s*state\.paused = '';\n\s*state\.pausedAt = 0;\n\s*save\(\);\n\s*render\(\);\n\s*\}\n\s*\/\/ 3\.11\.0: pause auto until a timestamp/);
  assert.match(source, /state\.autoPaused = false;\n\s*state\.pausedUntil = 0;\n\s*state\.pausedKind = '';\n\s*state\.autoDaily = true;/);
  assert.match(source, /if \(state\.autoPaused && state\.pausedUntil && now >= state\.pausedUntil\) \{\n\s*state\.autoPaused = false;\n\s*state\.pausedUntil = 0;\n\s*state\.pausedKind = '';\n\s*state\.autoDaily = true;/);
  assert.match(source, /snoozeBtn\.addEventListener\('click', function \(\) \{\n\s*if \(state\.autoPaused && state\.pausedKind === 'snooze' && state\.pausedUntil && Date\.now\(\) < state\.pausedUntil\) \{\n\s*resumeAuto\(\);\n\s*return;\n\s*\}\n\s*snoozeAuto\(\);\n\s*\}\);/);
  assert.match(source, /GM_registerMenuCommand\('Pause for 1 hour', function \(\) \{ snoozeAuto\(\); \}\);/);
});

test('3.11.0: the snooze status lines and the Simple next search countdown', () => {
  assert.match(source, /if \(state\.pausedUntil && now < state\.pausedUntil\) return \(state\.pausedKind === 'snooze' \? 'Paused for ' \+ snoozeLabel\(state\.snoozeMin\) : 'Paused until tomorrow'\) \+ ' · resumes at ' \+ formatTime\(state\.pausedUntil\) \+ ' \(' \+ \(typeof fmtWait === 'function' \? fmtWait\(state\.pausedUntil - now\) : fmtClock\(state\.pausedUntil - now\)\) \+ '\)\.';/);
  assert.match(source, /if \(state\.paused \|\| state\.autoPaused\) return \(state\.autoPaused && state\.pausedUntil && Date\.now\(\) < state\.pausedUntil\) \? \(state\.pausedKind === 'snooze' \? 'Paused for ' \+ snoozeLabel\(state\.snoozeMin\) : 'Paused until tomorrow'\) : 'Paused';/);
  assert.match(source, /if \(state\.running\) \{\n\s*if \(typeof quietNow === 'function' && quietNow\(Date\.now\(\), state\)\) return 'Quiet hours';\n\s*if \(state\.nextAt && Date\.now\(\) < state\.nextAt\) return 'Next search in ' \+ fmtClock\(state\.nextAt - Date\.now\(\)\);\n\s*return 'Searching…';\n\s*\}/);
  assert.match(source, /refs\.snoozeBtn\.setAttribute\('aria-pressed', sn \? 'true' : 'false'\);/);
  assert.match(source, /refs\.snoozeBtn\.classList\.toggle\('on', sn\);/);
});

test('3.11.0: gap presets: the list, the text and the index', () => {
  const lib = gapLib();
  assert.equal(lib.GAP_PRESETS.length, 4);
  assert.deepEqual(lib.GAP_PRESETS[0], [45000, 90000]);
  assert.deepEqual(lib.GAP_PRESETS[1], [60000, 120000]);
  assert.deepEqual(lib.GAP_PRESETS[2], [90000, 180000]);
  assert.deepEqual(lib.GAP_PRESETS[3], [45000, 150000]);
  assert.equal(lib.gapPresetText(45000, 90000), '45–90 s');
  assert.equal(lib.gapPresetText(60000, 120000), '60–120 s');
  assert.equal(lib.gapPresetText(90000, 180000), '90–180 s');
  assert.equal(lib.gapPresetText(45000, 150000), '45–150 s', 'a custom gap still reads well');
  assert.equal(lib.gapPresetAt(45000, 90000), 0);
  assert.equal(lib.gapPresetAt(60000, 120000), 1);
  assert.equal(lib.gapPresetAt(90000, 180000), 2);
  assert.equal(lib.gapPresetAt(45000, 150000), 3, 'the default gap is a preset');
  assert.equal(lib.gapPresetAt(0, 0), -1);
  assert.match(source, /gapSel\.addEventListener\('change', function \(\) \{\n\s*if \(gapSel\.value === 'custom'\) return;\n\s*const p = GAP_PRESETS\[Number\(gapSel\.value\)\] \|\| GAP_PRESETS\[0\];\n\s*state\.minMs = p\[0\];\n\s*state\.maxMs = p\[1\];\n\s*save\(\);\n\s*render\(\);\n\s*\}\);/);
  assert.match(source, /if \(refs\.gapPreset\) \{\n\s*const gi = gapPresetAt\(state\.minMs, state\.maxMs\);\n\s*refs\.gapPreset\.value = gi >= 0 \? String\(gi\) : 'custom';\n\s*\}/);
});

test('3.11.0: settingsExport and settingsImport: round trip, clamp and bad text', () => {
  const lib = settingsLib();
  const st = { autoDaily: true, dailyTarget: 150, weeklyTarget: 900, weekendOff: true, quietHours: true, quietFrom: 22, quietTo: 6, minMs: 60000, maxMs: 120000, desktopCount: 5, mobileCount: 0, tabTitle: false, showGoals: true, hideDone: false, notify: false, running: true, progress: { desktop: 3, mobile: 0 } };
  const goal = { kind: 'reward', id: 'gp1', title: '1 month Game Pass Ultimate', points: 15000 };
  const text = lib.settingsExport(st, goal, { theme: 'light', ui: 'advanced', rgb: 'off' });
  const o = JSON.parse(text);
  assert.equal(o.app, 'rewards-automator');
  assert.equal(o.v, 1);
  assert.equal(o.version, '3.49.0');
  assert.equal(o.state.dailyTarget, 150);
  assert.equal(o.state.weeklyTarget, 900);
  assert.equal(o.state.weekendOff, true);
  assert.equal(o.state.running, undefined, 'progress is not in the backup');
  assert.equal(o.state.progress, undefined);
  assert.equal(o.goal.title, '1 month Game Pass Ultimate');
  assert.equal(o.theme, 'light');
  assert.equal(o.ui, 'advanced');
  const r = lib.settingsImport(text);
  assert.equal(r.ok, true);
  assert.equal(r.state.dailyTarget, 150);
  assert.equal(r.state.weeklyTarget, 900);
  assert.equal(r.state.weekendOff, true);
  assert.equal(r.state.quietFrom, 22);
  assert.equal(r.state.quietTo, 6);
  assert.equal(r.state.minMs, 60000);
  assert.equal(r.state.maxMs, 120000);
  assert.equal(r.goal.title, '1 month Game Pass Ultimate');
  assert.equal(r.goal.points, 15000);
  assert.equal(r.extra.theme, 'light');
  assert.equal(r.extra.ui, 'advanced');
  const bad = lib.settingsImport('not json');
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'Not rewards-automator settings');
  assert.equal(lib.settingsImport('{"app":"other","v":1}').ok, false);
  assert.equal(lib.settingsImport('{"app":"rewards-automator","v":2}').ok, false);
  assert.equal(lib.settingsImport('').ok, false);
  const clamped = lib.settingsImport(JSON.stringify({ app: 'rewards-automator', v: 1, state: { dailyTarget: 99999, weeklyTarget: -5, quietFrom: 99, quietTo: 99, minMs: 1, maxMs: 999999, desktopCount: 999, mobileCount: -3, autoDaily: 'yes' }, goal: { title: 'x', points: -1 } }));
  assert.equal(clamped.ok, true);
  assert.equal(clamped.state.dailyTarget, 1000);
  assert.equal(clamped.state.weeklyTarget, 0);
  assert.equal(clamped.state.quietFrom, 23);
  assert.equal(clamped.state.quietTo, 24);
  assert.equal(clamped.state.minMs, 45000);
  assert.equal(clamped.state.maxMs, 300000);
  assert.equal(clamped.state.desktopCount, 100);
  assert.equal(clamped.state.mobileCount, 0);
  assert.equal(clamped.state.autoDaily, undefined, 'a non-boolean is dropped');
  assert.equal(clamped.goal, null, 'a goal without points is dropped');
  const swapped = lib.settingsImport(JSON.stringify({ app: 'rewards-automator', v: 1, state: { minMs: 90000, maxMs: 60000 } }));
  assert.equal(swapped.state.maxMs, 90000, 'max never goes under min');
  assert.match(source, /copySettingsBtn\.addEventListener\('click', function \(\) \{\n\s*const txt = settingsExport\(state, goalState, \{ theme: themeMode, ui: uiMode, rgb: rgbMode \}\);\n\s*copyText\(txt\)\.then\(function \(ok\) \{ flashStatus\(ok \? 'Settings copied' : 'Copy failed'\); \}\);\n\s*\}\);/);
  assert.match(source, /pasteSettingsBtn\.addEventListener\('click', function \(\) \{/);
  assert.match(source, /flashStatus\('Settings restored'\);/);
});

test('3.11.0: the panel has the weekly field, the gap preset select, snooze and the settings buttons', () => {
  assert.match(source, /const weeklyField = field\('Weekly target \(0 = off\)', 'calendar', 'weeklyTarget', \{ min: '0', max: '5000', step: '50', title: "Stop searching when this week's points reach this number \(0 = off\)" \}\);/);
  assert.match(source, /weeklyField\.classList\.add\('weekly'\);/);
  assert.match(source, /const gapSel = el\('select', \{ class: 'gappreset', 'aria-label': 'Search gap preset', title: 'Pick a search gap preset: it sets Min \(ms\) and Max \(ms\)' \},/);
  assert.match(source, /el\('option', \{ value: 'custom', text: 'custom' \}\),\n\s*GAP_PRESETS\.map\(function \(p, i\) \{ return el\('option', \{ value: String\(i\), text: gapPresetText\(p\[0\], p\[1\]\) \}\); \}\)\);/);
  assert.match(source, /const gapField = el\('div', \{ class: 'field gap' \}, el\('label', \{\}, icon\('hourglass', 13\), el\('span', \{ text: 'Gap preset' \}\)\), gapSel\);/);
  assert.match(source, /dailyField,\n\s*weeklyField,\n\s*gapField,\n\s*customField\n\s*\);/);
  assert.match(source, /const snoozeBtn = el\('button', \{ class: 'autoday snooze', type: 'button', 'aria-pressed': 'false', title: 'Stop auto for a while; it turns back on by itself after that' \},/);
  assert.match(source, /const copySettingsBtn = el\('button', \{ class: 'autoday copysettings', type: 'button', title: 'Copy the settings as text: paste them on another browser or PC' \},/);
  assert.match(source, /const pasteSettingsBtn = el\('button', \{ class: 'autoday pastesettings', type: 'button', title: 'Paste settings text from another browser or PC' \},/);
  assert.match(source, /pauseUntil, snoozeBtn, snoozeWin, copySettingsBtn, pasteSettingsBtn, resetSettingsBtn, debugLine, changelog, foot\);/);
  assert.match(source, /refs\.snoozeBtn = snoozeBtn;\n\s*refs\.snoozeWin = snoozeWin;\n\s*refs\.copySettingsBtn = copySettingsBtn;\n\s*refs\.pasteSettingsBtn = pasteSettingsBtn;\n\s*refs\.resetSettingsBtn = resetSettingsBtn;\n\s*refs\.gapPreset = gapSel;\n\s*refs\.customQueries = customInput;/);
  assert.match(source, /\['desktopCount', 'mobileCount', 'minMs', 'maxMs', 'dailyTarget', 'weeklyTarget'\]\.forEach\(function \(key\) \{/);
  assert.match(source, /key === 'dailyTarget' \? 1000 : \(key === 'weeklyTarget' \? 5000 : 300000\)/);
  assert.match(source, /'\.grid \.field\.weekly\{grid-column:1\/-1\}',/);
  assert.match(source, /'\.grid \.field\.gap\{grid-column:1\/-1\}',/);
  assert.match(source, /'\.gappreset\{width:100%;padding:9px 10px;border-radius:10px;border:1px solid var\(--line\);background:color-mix\(in srgb,var\(--panel\) 70%,transparent\);color:var\(--ink\);font-size:12\.5px;font-weight:700;cursor:pointer;outline:none;transition:border-color \.16s ease,box-shadow \.16s ease\}',/);
});

test('3.11.0: the hook payload carries pausedKind and weekTarget and the agent exports the helpers', () => {
  assert.match(source, /pausedKind: state\.pausedKind \|\| '',/);
  assert.match(source, /weekTarget: \(function \(\) \{\n\s*const t = Math\.max\(0, Number\(state\.weeklyTarget\) \|\| 0\);\n\s*const pts = \(typeof weekPts === 'function'\) \? weekPts\(readPtsHistory\(\), todayKey\(\)\) : null;\n\s*const hit = \(typeof weeklyTargetHit === 'function'\) \? weeklyTargetHit\(pts, t\) : false;\n\s*return \{ on: t > 0, points: t, hit: !!hit, weekPoints: pts \};\n\s*\}\)\(\),/);
  assert.match(source, /formatDayTime: formatDayTime,\n\s*snoozeAuto: snoozeAuto,\n\s*pauseUntil: pauseUntil,\n\s*SNOOZE_MS: SNOOZE_MS,\n\s*weeklyTargetHit: weeklyTargetHit,\n\s*weekResetAt: weekResetAt,\n\s*settingsExport: settingsExport,\n\s*settingsImport: settingsImport,\n\s*SETTINGS_KEYS: SETTINGS_KEYS,\n\s*GAP_PRESETS: GAP_PRESETS,\n\s*gapPresetAt: gapPresetAt,\n\s*gapPresetText: gapPresetText,\n\s*SNOOZE_PRESETS: SNOOZE_PRESETS,\n\s*snoozeMs: snoozeMs,\n\s*snoozeLabel: snoozeLabel,\n\s*snoozePresetAt: snoozePresetAt,\n\s*parseCustomQueries: parseCustomQueries,\n\s*WORD_PACKS: WORD_PACKS,\n\s*wordPackWords: wordPackWords,\n\s*wordPackAt: wordPackAt,\n\s*tierInfo: tierInfo,\n\s*tierNext: tierNext,\n\s*tierPerks: tierPerks,\n\s*streakRiskNote: streakRiskNote,\n\s*stampLine: stampLine,\n\s*streakBest: streakBest,\n\s*leftTodayNote: leftTodayNote,\n\s*quizNewNote: quizNewNote,\n\s*targetDoneNote: targetDoneNote,\n\s*levelUpNote: levelUpNote,\n\s*doneChime: doneChime,\n\s*chime: chime,\n\s*travelHour: travelHour,\n\s*weekSummaryNote: weekSummaryNote,\n\s*weekEndNote: weekEndNote,\n\s*summaryCardSvg: summaryCardSvg,\n\s*streakMilestone: streakMilestone,\n\s*goalNote: goalNote,\n\s*testNotify: testNotify,\n\s*runDoneText: runDoneText,\n\s*weeklyTargetInfo: weeklyTargetInfo,\n\s*resetSettings: resetSettings,\n\s*state: state,/);
});

test('3.11.0: the extension version is 3.11.0 everywhere', () => {
  assert.match(ext('manifest.json'), /"version": "3\.49\.0"/);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="ver">v3\.49\.0</);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0/);
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension userscript copy is current');
});

test('3.11.0: the extension popup shows the snooze and weekly target pills', () => {
  const js = ext('popup.js');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
  assert.match(js, /else if \(st && \(st\.paused \|\| st\.autoPaused\)\) state = 'paused';/);
  assert.match(js, /const snooze = !!\(state === 'paused' && st && st\.autoPaused && st\.pausedKind === 'snooze'\);/);
  assert.match(js, /const weekHit = !!\(st && st\.weekTarget && st\.weekTarget\.on && st\.weekTarget\.hit\);/);
  assert.match(js, /const pillState = \(suspended \|\| blocked \|\| !tab \|\| !injected\) \? state : weekend \? 'weekend' : targetHit \? 'target' : weekHit \? 'week' : quiet \? 'quiet' : snooze \? 'snooze' : state;/);
  assert.match(js, /weekHit \? 'weekly target' : quiet \? 'quiet hours' : snooze \? snoozeTxt :/);
  const css = ext('popup.css');
  assert.match(css, /\.pill\[data-state="snooze"\] \{ color: var\(--warn\); border-color: rgba\(240, 197, 90, \.45\); background: rgba\(240, 197, 90, \.12\); \}/);
  assert.match(css, /\.pill\[data-state="week"\] \{ color: var\(--brass\); border-color: rgba\(233, 176, 74, \.45\); background: rgba\(233, 176, 74, \.12\); \}/);
});

test('3.11.0: the docs cover 3.11.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.11.0.md'), 'utf8');
  assert.match(readme, /\*\*Snooze, weekly target, settings backup, gap presets\*\* \(3\.11\.0\)/);
  assert.match(readme, /## What 3\.11\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.11\.0 - 2026-12-26/);
  assert.match(changelog, /snoozeAuto\(now\)/);
  assert.match(changelog, /weeklyTargetHit\(weekPoints, target\)/);
  assert.match(changelog, /settingsExport\(st, goal, extra\)/);
  assert.match(changelog, /GAP_PRESETS/);
  assert.match(safety, /## Snooze, weekly target and settings backup/);
  assert.match(agentDoc, /## Snooze, weekly target, settings backup and gap presets \(3\.11\.0\)/);
  assert.match(agentDoc, /weeklyTargetHit\(weekPoints, target\)/);
  assert.match(agentDoc, /settingsImport\(text\)/);
  assert.match(research, /# Round 3\.11\.0/);
});

test('3.11.0: the Edge gate tool covers snooze, weekly target, settings backup and gap presets', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /A\.snoozeAuto\(\)/);
  assert.match(gate, /A\.weeklyTargetHit\(/);
  assert.match(gate, /A\.settingsExport\(/);
  assert.match(gate, /A\.settingsImport\(/);
  assert.match(gate, /A\.gapPresetAt\(/);
  assert.match(gate, /add\('snooze',/);
  assert.match(gate, /add\('weeklyTarget',/);
  assert.match(gate, /add\('settingsBackup',/);
  assert.match(gate, /add\('gapPresets',/);
});

test('3.11.0: the popup gate tool checks snooze and weekly target in Edge', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(gate, /payload\.version === '3\.49\.0'/);
  assert.match(gate, /payload\.pausedKind === ''/);
  assert.match(gate, /!!payload\.weekTarget && payload\.weekTarget\.on === false/);
  assert.match(gate, /add\('popupSnooze',/);
  assert.match(gate, /add\('popupWeekTarget',/);
  assert.match(gate, /ps\.pillState === 'snooze'/);
  assert.match(gate, /pwh\.pillState === 'week'/);
});

test('3.11.0: the render tool covers snooze, weekly target, settings backup and gap presets', () => {
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /panel-snooze-weekly-advanced-1440x900\.png/);
  assert.match(render, /panel-settings-backup-advanced-1440x900\.png/);
  assert.match(render, /result\.snoozeWeekly = \{/);
  assert.match(render, /result\.snoozeWeekly\.snooze\.status/);
  assert.match(render, /result\.snoozeWeekly\.advanced\.status/);
  assert.match(render, /result\.snoozeWeekly\.gap\.gapPresetValue === '1'/);
  assert.match(render, /result\.snoozeWeekly\.backup\.copied === 'Settings copied'/);
});

test('3.11.0: the package covers 3.11.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.11.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.11.0.zip')), false, 'the old zip is gone');
});
