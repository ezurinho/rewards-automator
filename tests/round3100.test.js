'use strict';

// 3.10.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) dailyTargetHit: the target is hit when today reaches it;
// 3) the daily target caps the plan and holds searches;
// 4) weekendOffNow: Saturday and Sunday wait for Monday 00:00;
// 5) weekend off holds searches and shows in the status lines;
// 6) quiet hours presets: the window text, the preset index and the select;
// 7) pauseUntilTomorrow and autoRetryPaused: auto comes back by itself;
// 8) fmtWait and formatDayTime: waits that pass a day;
// 9) heroProgress shows the daily target ring and the hit flag;
// 10) the panel has the daily target field, the quiet window select, weekend off and pause until tomorrow;
// 11) the hook payload carries target, weekend and pausedUntil and the agent exports the helpers;
// 12) the extension version is 3.10.0 everywhere;
// 13) the extension popup shows weekend off and target reached;
// 14) the docs cover 3.10.0;
// 15) the Edge gate tool covers the daily target, weekend off, quiet presets and pause until tomorrow;
// 16) the popup gate tool checks the daily target and weekend off in Edge;
// 17) the render tool covers the daily target, weekend off and pause until tomorrow;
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

function targetLib() {
  return new Function(extractFn('dailyTargetHit') + '\nreturn { dailyTargetHit };')();
}

function weekendLib() {
  return new Function(extractFn('weekendOffNow') + '\nreturn { weekendOffNow };')();
}

function quietPresetLib() {
  const presets = source.match(/const QUIET_PRESETS = \[\[0, 7\], \[22, 6\], \[23, 7\], \[21, 8\]\];/);
  assert.ok(presets, 'QUIET_PRESETS is in the userscript');
  const body = [
    presets[0],
    extractFn('quietWindowText'),
    extractFn('quietPresetAt'),
    'return { QUIET_PRESETS, quietWindowText, quietPresetAt };'
  ].join('\n');
  return new Function(body)();
}

function waitLib() {
  const body = [
    extractFn('fmtResetIn'),
    extractFn('fmtWait'),
    extractFn('formatTime'),
    extractFn('formatDayTime'),
    'return { fmtWait, formatDayTime };'
  ].join('\n');
  return new Function(body)();
}

test('3.10.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.match(source, /dailyTarget: 0,\s*\/\/ 3\.10\.0: stop searching when today's points reach this number \(0 = off\)/);
  assert.match(source, /weekendOff: false,\s*\/\/ 3\.10\.0: no searches on Saturday and Sunday \(daily set and claims still run\)/);
  assert.match(source, /pausedUntil: 0,\s*\/\/ 3\.10\.0: pause until tomorrow: auto comes back by itself after this time/);
  assert.match(source, /out\.dailyTarget = clampInt\(s && typeof s === 'object' && s\.dailyTarget != null \? s\.dailyTarget : 0, 0, 1000, 0\);/);
  assert.match(source, /out\.weekendOff = s && typeof s === 'object' \? s\.weekendOff === true : false;/);
  assert.match(source, /out\.pausedUntil = s && typeof s === 'object' \? Math\.max\(0, Number\(s\.pausedUntil\) \|\| 0\) : 0;/);
  assert.match(source, /out\.dailyTarget = state\.dailyTarget;\n\s*out\.weekendOff = state\.weekendOff;/);
});

test('3.10.0: dailyTargetHit: the target is hit when today reaches it', () => {
  const lib = targetLib();
  assert.equal(lib.dailyTargetHit(120, 150), false);
  assert.equal(lib.dailyTargetHit(150, 150), true, 'the target itself is a hit');
  assert.equal(lib.dailyTargetHit(160, 150), true);
  assert.equal(lib.dailyTargetHit(0, 150), false);
  assert.equal(lib.dailyTargetHit(120, 0), false, '0 means off');
  assert.equal(lib.dailyTargetHit(120, -5), false);
  assert.equal(lib.dailyTargetHit(null, 150), false, 'no points yet: no hit');
  assert.equal(lib.dailyTargetHit(undefined, 150), false);
  assert.equal(lib.dailyTargetHit('150', 150), true, 'a number string counts');
  assert.equal(lib.dailyTargetHit(120, '150'), false);
});

test('3.10.0: the daily target caps the plan and holds searches', () => {
  const st = { dailyTarget: 0, weekendOff: false };
  const stubWeekend = (now, s) => (s.weekendOff ? 12345 : 0);
  const lib = new Function('POINTS_PER_SEARCH', 'state', 'weekendOffNow',
    extractFn('pointsPerSearchOf') + '\n' + extractFn('searchesLeft') + '\n' + extractFn('searchPointsLeft') + '\nreturn { searchesLeft, searchPointsLeft };')(5, st, stubWeekend);
  const stats = { desktop: 40, desktopMax: 200, mobile: 0, mobileMax: 0, today: 120 };
  assert.equal(lib.searchesLeft(stats), 32, 'no target: the full plan');
  assert.equal(lib.searchPointsLeft(stats), 160);
  st.dailyTarget = 150;
  assert.equal(lib.searchesLeft(stats), 6, 'target 150 with 120 today: 30 pts = 6 searches');
  assert.equal(lib.searchPointsLeft(stats), 30);
  st.dailyTarget = 100;
  assert.equal(lib.searchesLeft(stats), 0, 'target reached: no searches left');
  assert.equal(lib.searchPointsLeft(stats), 0);
  st.dailyTarget = 150;
  assert.equal(lib.searchesLeft({ desktop: 40, desktopMax: 200, mobile: 0, mobileMax: 0, today: null }), 32, 'no today: no cap');
  st.weekendOff = true;
  assert.equal(lib.searchesLeft(stats), 0, 'weekend off: no searches today');
  assert.equal(lib.searchPointsLeft(stats), 0);
  st.weekendOff = false;
  st.dailyTarget = 0;
  const live = new Function('SOFT_DAILY_CAP', 'searchesLeft', 'goalsForDisplay', 'dayWorkLeft', 'pointsPerSearchOf', 'state', 'weekendOffNow',
    extractFn('livePlanFromStats') + '\nreturn livePlanFromStats;')(20, lib.searchesLeft, () => [], () => ({ any: true }), () => 5, st, stubWeekend);
  const base = { at: 1, points: 9346, desktop: 40, desktopMax: 200, mobile: 0, mobileMax: 0, today: 120, dailySetDone: 1, dailySetMax: 3, claimable: 0, signedIn: true };
  const full = live(base);
  assert.equal(full.desktopLeft, 32);
  assert.equal(full.left, 32);
  assert.equal(full.goalSearches, 0);
  st.dailyTarget = 150;
  const capped = live(base);
  assert.equal(capped.desktopLeft, 6, 'the plan is capped to the target');
  assert.equal(capped.left, 6);
  st.dailyTarget = 100;
  const done = live(base);
  assert.equal(done.desktopLeft, 0, 'target reached: no plan');
  assert.equal(done.left, 0);
  assert.equal(done.goalSearches, 0);
  st.dailyTarget = 150;
  const goals = new Function('SOFT_DAILY_CAP', 'searchesLeft', 'goalsForDisplay', 'dayWorkLeft', 'pointsPerSearchOf', 'state', 'weekendOffNow',
    extractFn('livePlanFromStats') + '\nreturn livePlanFromStats;')(20, lib.searchesLeft, () => [{ id: 'default-search', status: 'pending', progress: { done: 0, max: 100 } }], () => ({ any: true }), () => 5, st, stubWeekend);
  assert.equal(goals(base).goalSearches, 6, 'the goal push is capped to the target too');
  st.weekendOff = true;
  const off = live(base);
  assert.equal(off.desktopLeft, 0, 'weekend off: no plan');
  assert.equal(off.left, 0);
  assert.equal(off.goalSearches, 0);
  assert.match(source, /if \(typeof weekendOffNow === 'function'\) \{\n\s*const weekendUntil = weekendOffNow\(now, state\);\n\s*if \(weekendUntil\) \{\n\s*state\.nextAt = weekendUntil;\n\s*save\(\);\n\s*render\(\);\n\s*return;\n\s*\}\n\s*\}/);
  assert.match(source, /if \(typeof dailyTargetHit === 'function' && dailyTargetHit\(stats\.today, state\.dailyTarget\)\) \{\n\s*state\.nextAt = dailyDayResetAt\(now\);\n\s*save\(\);\n\s*render\(\);\n\s*return;\n\s*\}/);
  assert.match(source, /flashStatus\('Weekend off · resumes Monday'\)/);
  assert.match(source, /flashStatus\('Daily target reached · resumes after reset'\)/);
  assert.match(source, /return 'Daily target reached · ' \+ fmtPts\(state\.dailyTarget\) \+ ' pts · resumes after reset\.';/);
  assert.match(source, /if \(state\.running && typeof dailyTargetHit === 'function' && dailyTargetHit\(stats\.today, state\.dailyTarget\)\) return 'Target reached';/);
  assert.match(source, /if \(typeof dailyTargetHit === 'function' && dailyTargetHit\(stats\.today, state\.dailyTarget\)\) return 'Target reached';/);
});

test('3.10.0: weekendOffNow: Saturday and Sunday wait for Monday 00:00', () => {
  const lib = weekendLib();
  const sat = new Date(2026, 11, 26, 12, 0, 0, 0).getTime();
  const sun = new Date(2026, 11, 27, 23, 30, 0, 0).getTime();
  const fri = new Date(2026, 11, 25, 12, 0, 0, 0).getTime();
  const mon = new Date(2026, 11, 28, 0, 0, 0, 0).getTime();
  assert.equal(lib.weekendOffNow(sat, { weekendOff: true }), mon, 'Saturday waits for Monday 00:00');
  assert.equal(lib.weekendOffNow(sun, { weekendOff: true }), mon, 'Sunday waits for Monday 00:00');
  assert.equal(lib.weekendOffNow(fri, { weekendOff: true }), 0, 'Friday is a normal day');
  assert.equal(lib.weekendOffNow(sat, { weekendOff: false }), 0, 'off: no weekend off');
  assert.equal(lib.weekendOffNow(sat, {}), 0);
  assert.equal(lib.weekendOffNow(sat, null), 0);
  const satEarly = new Date(2026, 11, 26, 0, 0, 0, 0).getTime();
  assert.equal(lib.weekendOffNow(satEarly, { weekendOff: true }), mon, 'Saturday 00:00 is the weekend');
  const monEarly = new Date(2026, 11, 28, 0, 0, 0, 0).getTime();
  assert.equal(lib.weekendOffNow(monEarly, { weekendOff: true }), 0, 'Monday 00:00 is a normal day');
});

test('3.10.0: weekend off holds searches and shows in the status lines', () => {
  assert.match(source, /return 'Weekend off · resumes ' \+ \(typeof formatDayTime === 'function' \? formatDayTime\(weekendUntil\) : formatTime\(weekendUntil\)\) \+ ' \(' \+ \(typeof fmtWait === 'function' \? fmtWait\(weekendUntil - now\) : fmtClock\(weekendUntil - now\)\) \+ '\)\.';/);
  assert.match(source, /if \(state\.running && typeof weekendOffNow === 'function' && weekendOffNow\(Date\.now\(\), state\)\) return 'Weekend off';/);
  assert.match(source, /if \(typeof weekendOffNow === 'function' && weekendOffNow\(now, state\)\) return 'Weekend off';/);
  assert.match(source, /weekendBtn\.addEventListener\('click', function \(\) \{\n\s*state\.weekendOff = !state\.weekendOff;\n\s*save\(\);\n\s*render\(\);\n\s*\}\);/);
  assert.match(source, /refs\.weekendBtn\.setAttribute\('aria-pressed', state\.weekendOff \? 'true' : 'false'\);/);
  assert.match(source, /refs\.weekendBtn\.classList\.toggle\('on', !!state\.weekendOff\);/);
});

test('3.10.0: quiet hours presets: the window text, the preset index and the select', () => {
  const lib = quietPresetLib();
  assert.deepEqual(lib.QUIET_PRESETS, [[0, 7], [22, 6], [23, 7], [21, 8]]);
  assert.equal(lib.quietWindowText(0, 7), '00–07');
  assert.equal(lib.quietWindowText(22, 6), '22–06');
  assert.equal(lib.quietWindowText(1, 5), '01–05');
  assert.equal(lib.quietPresetAt(0, 7), 0);
  assert.equal(lib.quietPresetAt(22, 6), 1);
  assert.equal(lib.quietPresetAt(23, 7), 2);
  assert.equal(lib.quietPresetAt(21, 8), 3);
  assert.equal(lib.quietPresetAt(1, 5), -1, 'a custom window has no preset');
  assert.match(source, /const quietWin = el\('select', \{ class: 'quietwin', 'aria-label': 'Quiet hours window', title: 'Quiet hours window: while quiet hours are on, searches wait until this time' \},\n\s*QUIET_PRESETS\.map\(function \(p, i\) \{ return el\('option', \{ value: String\(i\), text: quietWindowText\(p\[0\], p\[1\]\) \}\); \}\)\);/);
  assert.match(source, /quietWin\.addEventListener\('change', function \(\) \{\n\s*if \(quietWin\.value === 'custom'\) return;\n\s*const p = QUIET_PRESETS\[Number\(quietWin\.value\)\] \|\| QUIET_PRESETS\[0\];\n\s*state\.quietFrom = p\[0\];\n\s*state\.quietTo = p\[1\];\n\s*save\(\);\n\s*render\(\);\n\s*\}\);/);
  assert.match(source, /refs\.quietWin\.value = String\(pi\);/);
  assert.match(source, /refs\.quietWin\.appendChild\(el\('option', \{ value: 'custom', text: quietWindowText\(state\.quietFrom, state\.quietTo\) \}\)\);/);
});

test('3.10.0: pauseUntilTomorrow and autoRetryPaused: auto comes back by itself', () => {
  const state = { autoDaily: true, running: false, dailyOnly: false, workTab: false, autoPaused: false, pausedUntil: 0, paused: '', pausedAt: 0, autoCooldownUntil: 0 };
  let stopped = 0, saved = 0, rendered = 0, flashed = '';
  const pauseUntilTomorrow = new Function('state', 'suspendedNow', 'stopRun', 'dailyDayResetAt', 'save', 'render', 'flashStatus',
    extractFn('pauseUntil') + '\n' + extractFn('pauseUntilTomorrow') + '\nreturn pauseUntilTomorrow;')(state, () => false, () => { stopped += 1; }, (t) => t + 3600000, () => { saved += 1; }, () => { rendered += 1; }, (m) => { flashed = m; });
  const until = pauseUntilTomorrow(5000);
  assert.equal(until, 3605000);
  assert.equal(state.autoPaused, true);
  assert.equal(state.pausedUntil, 3605000);
  assert.equal(state.paused, '');
  assert.equal(state.pausedAt, 0);
  assert.equal(saved, 1);
  assert.equal(rendered, 1);
  state.autoDaily = false;
  assert.equal(pauseUntilTomorrow(6000), 0, 'auto off: nothing to pause');
  assert.equal(flashed, 'Auto is off');
  state.autoDaily = true;
  state.autoPaused = true;
  state.pausedUntil = 1000;
  state.paused = '';
  state.pausedAt = 0;
  state.autoCooldownUntil = 5;
  let saved2 = 0, rendered2 = 0;
  const autoRetryPaused = new Function('state', 'save', 'render', 'AUTO_CAPTCHA_RETRY_MS',
    extractFn('autoRetryPaused') + '\nreturn autoRetryPaused;')(state, () => { saved2 += 1; }, () => { rendered2 += 1; }, 600000);
  assert.equal(autoRetryPaused(999), false, 'before the reset: still paused');
  assert.equal(state.autoPaused, true);
  assert.equal(autoRetryPaused(1000), true, 'at the reset: auto comes back');
  assert.equal(state.autoPaused, false);
  assert.equal(state.pausedUntil, 0);
  assert.equal(state.autoDaily, true);
  assert.equal(state.autoCooldownUntil, 0);
  assert.equal(saved2, 1);
  assert.equal(rendered2, 1);
  assert.equal(autoRetryPaused(1000), false, 'only once');
  assert.match(source, /pauseUntil\.addEventListener\('click', function \(\) \{\n\s*if \(state\.autoPaused && state\.pausedUntil && Date\.now\(\) < state\.pausedUntil\) \{\n\s*resumeAuto\(\);\n\s*return;\n\s*\}\n\s*pauseUntilTomorrow\(\);\n\s*\}\);/);
  assert.match(source, /GM_registerMenuCommand\('Pause until tomorrow', function \(\) \{ pauseUntilTomorrow\(\); \}\);/);
  assert.match(source, /return \(state\.pausedKind === 'snooze' \? 'Paused for ' \+ snoozeLabel\(state\.snoozeMin\) : 'Paused until tomorrow'\) \+ ' · resumes at ' \+ formatTime\(state\.pausedUntil\) \+ ' \(' \+ \(typeof fmtWait === 'function' \? fmtWait\(state\.pausedUntil - now\) : fmtClock\(state\.pausedUntil - now\)\) \+ '\)\.';/);
  assert.match(source, /return \(state\.autoPaused && state\.pausedUntil && Date\.now\(\) < state\.pausedUntil\) \? \(state\.pausedKind === 'snooze' \? 'Paused for ' \+ snoozeLabel\(state\.snoozeMin\) : 'Paused until tomorrow'\) : 'Paused';/);
  assert.match(source, /refs\.pauseUntil\.setAttribute\('aria-pressed', pu \? 'true' : 'false'\);/);
  assert.match(source, /refs\.pauseUntil\.classList\.toggle\('on', pu\);/);
});

test('3.10.0: fmtWait and formatDayTime: waits that pass a day', () => {
  const lib = waitLib();
  assert.equal(lib.fmtWait(4 * 3600000 + 12 * 60000), '4h 12m');
  assert.equal(lib.fmtWait(36 * 3600000), '1d 12h 00m');
  assert.equal(lib.fmtWait(24 * 3600000 + 5 * 60000), '1d 0h 05m');
  assert.equal(lib.fmtWait(12 * 60000 + 5000), '12m 05s');
  assert.equal(lib.fmtWait(0), '0s');
  assert.equal(lib.fmtWait(-5000), '0s');
  assert.equal(lib.formatDayTime(new Date(2026, 11, 28, 0, 0, 0, 0).getTime()), 'Mon 00:00');
  assert.equal(lib.formatDayTime(new Date(2026, 11, 26, 7, 5, 0, 0).getTime()), 'Sat 07:05');
});

test('3.10.0: heroProgress shows the daily target ring and the hit flag', () => {
  const st = { dailyTarget: 0 };
  const hero = new Function('pointsPerSearchOf', 'totalPlanned', 'totalDone', 'state',
    extractFn('heroProgress') + '\nreturn heroProgress;')(() => 5, () => 20, () => 20, st);
  const stats = { desktop: 40, desktopMax: 200, mobile: 0, mobileMax: 0, signedIn: true };
  const off = hero(stats);
  assert.equal(off.kind, 'points');
  assert.equal(off.max, 200);
  assert.equal(off.label, 'Points today');
  assert.equal(off.target, undefined);
  st.dailyTarget = 150;
  const on = hero(stats);
  assert.equal(on.kind, 'points');
  assert.equal(on.done, 40);
  assert.equal(on.max, 150);
  assert.equal(on.pct, 27);
  assert.equal(on.left, 110);
  assert.equal(on.leftSearches, 22);
  assert.equal(on.num, '40');
  assert.equal(on.of, 'of 150 pts');
  assert.equal(on.pctText, '27%');
  assert.equal(on.label, 'Daily target');
  assert.equal(on.target, true);
  assert.equal(on.hit, false);
  st.dailyTarget = 40;
  const hit = hero(stats);
  assert.equal(hit.pct, 100);
  assert.equal(hit.left, 0);
  assert.equal(hit.hit, true);
  st.dailyTarget = 30;
  const over = hero(stats);
  assert.equal(over.pct, 100, 'the percent never passes 100');
  assert.equal(over.left, 0);
  assert.equal(over.hit, true);
  assert.match(source, /if \(refs\.progress\) refs\.progress\.setAttribute\('data-hit', hp\.hit \? 'true' : 'false'\);/);
});

test('3.10.0: the panel has the daily target field, the quiet window select, weekend off and pause until tomorrow', () => {
  assert.match(source, /const dailyField = field\('Daily target \(0 = off\)', 'flame', 'dailyTarget', \{ min: '0', max: '1000', step: '10', title: "Stop searching when today's points reach this number \(0 = off\)" \}\);/);
  assert.match(source, /dailyField\.classList\.add\('daily'\);/);
  assert.match(source, /field\('Max \(ms\)', 'hourglass', 'maxMs', \{ min: String\(MIN_DELAY\), max: '300000', step: '500' \}\),\n\s*dailyField,\n\s*weeklyField,\n\s*gapField,\n\s*customField\n\s*\);/);
  assert.match(source, /const weekendBtn = el\('button', \{ class: 'autoday weekendoff', type: 'button', 'aria-pressed': 'false', title: 'Do not search on Saturday and Sunday: searches wait for Monday \(the daily set and the claims still run\)' \},/);
  assert.match(source, /const pauseUntil = el\('button', \{ class: 'autoday pauseuntil', type: 'button', 'aria-pressed': 'false', title: 'Stop auto for the rest of the Bing day; it turns back on by itself after the reset' \},/);
  assert.match(source, /quietBtn, quietWin, weekendBtn, pauseUntil, snoozeBtn, snoozeWin, copySettingsBtn, pasteSettingsBtn, resetSettingsBtn, debugLine, changelog, foot\);/);
  assert.match(source, /refs\.quietWin = quietWin;\n\s*refs\.weekendBtn = weekendBtn;\n\s*refs\.pauseUntil = pauseUntil;\n\s*refs\.snoozeBtn = snoozeBtn;\n\s*refs\.snoozeWin = snoozeWin;\n\s*refs\.copySettingsBtn = copySettingsBtn;\n\s*refs\.pasteSettingsBtn = pasteSettingsBtn;\n\s*refs\.resetSettingsBtn = resetSettingsBtn;\n\s*refs\.gapPreset = gapSel;\n\s*refs\.customQueries = customInput;/);
  assert.match(source, /\['desktopCount', 'mobileCount', 'minMs', 'maxMs', 'dailyTarget', 'weeklyTarget'\]\.forEach\(function \(key\) \{/);
  assert.match(source, /key === 'dailyTarget' \? 1000 : \(key === 'weeklyTarget' \? 5000 : 300000\)/);
  assert.match(source, /'\.meter\[data-hit="true"\] \.ring-fill\{stroke:var\(--ok\)\}',/);
  assert.match(source, /'\.meter\[data-hit="true"\] \.fill\{background:linear-gradient\(90deg,color-mix\(in srgb,var\(--ok\) 70%,transparent\) 0%,var\(--ok\) 100%\)\}',/);
  assert.match(source, /'\.grid \.field\.daily\{grid-column:1\/-1\}',/);
  assert.match(source, /'\.quietwin\{width:calc\(100% - 28px\);margin:8px 14px 0;padding:9px 12px;border-radius:12px;border:1px solid var\(--line\);background:color-mix\(in srgb,var\(--panel\) 70%,transparent\);color:var\(--ink\);font-size:12px;font-weight:700;cursor:pointer;outline:none;transition:border-color \.16s ease,box-shadow \.16s ease\}',/);
  assert.match(source, /'\.quietwin:focus\{border-color:var\(--brass\);box-shadow:0 0 0 3px color-mix\(in srgb,var\(--brass\) 16%,transparent\)\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.quietwin\{display:none\}',/);
});

test('3.10.0: the hook payload carries target, weekend and pausedUntil and the agent exports the helpers', () => {
  assert.match(source, /target: \(function \(\) \{\n\s*const t = Math\.max\(0, Number\(state\.dailyTarget\) \|\| 0\);\n\s*const hit = \(typeof dailyTargetHit === 'function'\) \? dailyTargetHit\(stats\.today, t\) : false;\n\s*return \{ on: t > 0, points: t, hit: !!hit \};\n\s*\}\)\(\),/);
  assert.match(source, /weekend: \(function \(\) \{\n\s*const now = Date\.now\(\);\n\s*const until = \(typeof weekendOffNow === 'function' \? weekendOffNow\(now, state\) : 0\);\n\s*return \{ on: !!state\.weekendOff, active: !!until, until: until \};\n\s*\}\)\(\),/);
  assert.match(source, /pausedUntil: Math\.max\(0, Number\(state\.pausedUntil\) \|\| 0\),/);
  assert.match(source, /extStatus: function \(\) \{ return \(typeof window !== 'undefined' && window\.__RA_EXT_HOOK__ && typeof window\.__RA_EXT_HOOK__\.status === 'function'\) \? window\.__RA_EXT_HOOK__\.status\(\) : null; \},\n\s*dailyTargetHit: dailyTargetHit,\n\s*weekendOffNow: weekendOffNow,\n\s*quietWindowText: quietWindowText,\n\s*quietPresetAt: quietPresetAt,\n\s*QUIET_PRESETS: QUIET_PRESETS,\n\s*pauseUntilTomorrow: pauseUntilTomorrow,\n\s*autoRetryPaused: autoRetryPaused,\n\s*fmtWait: fmtWait,\n\s*formatDayTime: formatDayTime,\n\s*snoozeAuto: snoozeAuto,\n\s*pauseUntil: pauseUntil,\n\s*SNOOZE_MS: SNOOZE_MS,\n\s*weeklyTargetHit: weeklyTargetHit,\n\s*weekResetAt: weekResetAt,\n\s*settingsExport: settingsExport,\n\s*settingsImport: settingsImport,\n\s*SETTINGS_KEYS: SETTINGS_KEYS,\n\s*GAP_PRESETS: GAP_PRESETS,\n\s*gapPresetAt: gapPresetAt,\n\s*gapPresetText: gapPresetText,\n\s*SNOOZE_PRESETS: SNOOZE_PRESETS,\n\s*snoozeMs: snoozeMs,\n\s*snoozeLabel: snoozeLabel,\n\s*snoozePresetAt: snoozePresetAt,\n\s*parseCustomQueries: parseCustomQueries,\n\s*WORD_PACKS: WORD_PACKS,\n\s*wordPackWords: wordPackWords,\n\s*wordPackAt: wordPackAt,\n\s*tierInfo: tierInfo,\n\s*tierNext: tierNext,\n\s*tierPerks: tierPerks,\n\s*streakRiskNote: streakRiskNote,\n\s*stampLine: stampLine,\n\s*streakBest: streakBest,\n\s*leftTodayNote: leftTodayNote,\n\s*quizNewNote: quizNewNote,\n\s*targetDoneNote: targetDoneNote,\n\s*levelUpNote: levelUpNote,\n\s*doneChime: doneChime,\n\s*chime: chime,\n\s*travelHour: travelHour,\n\s*weekSummaryNote: weekSummaryNote,\n\s*weekEndNote: weekEndNote,\n\s*summaryCardSvg: summaryCardSvg,\n\s*streakMilestone: streakMilestone,\n\s*goalNote: goalNote,\n\s*testNotify: testNotify,\n\s*runDoneText: runDoneText,\n\s*weeklyTargetInfo: weeklyTargetInfo,\n\s*resetSettings: resetSettings,\n\s*state: state,/);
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

test('3.10.0: the extension popup shows weekend off and target reached', () => {
  const js = ext('popup.js');
  assert.match(js, /const weekend = !!\(state === 'running' && st && st\.weekend && st\.weekend\.active\);/);
  assert.match(js, /const targetHit = !!\(st && st\.target && st\.target\.on && st\.target\.hit\);/);
  assert.match(js, /const pillState = \(suspended \|\| blocked \|\| !tab \|\| !injected\) \? state : weekend \? 'weekend' : targetHit \? 'target' : weekHit \? 'week' : quiet \? 'quiet' : snooze \? 'snooze' : state;/);
  assert.match(js, /weekend \? 'weekend off' : targetHit \? 'target reached' : weekHit \? 'weekly target' : quiet \? 'quiet hours' : snooze \? snoozeTxt/);
  assert.match(js, /const targetN = st && st\.target && st\.target\.on \? Number\(st\.target\.points\) \|\| 0 : 0;/);
  assert.match(js, /const totalN = todayN != null && leftN != null \? todayN \+ leftN : 0;/);
  assert.match(js, /const railTotal = targetN > 0 \? targetN : totalN;/);
  assert.match(js, /rail\.classList\.toggle\('hit', targetN > 0 && todayN != null && todayN >= targetN\);/);
  assert.match(js, /rail\.title = 'today ' \+ fmt\(todayN\) \+ ' of ' \+ fmt\(totalN\) \+ ' pts';\n\s*if \(targetN > 0\) rail\.title \+= ' · daily target';/);
  const css = ext('popup.css');
  assert.match(css, /\.pill\[data-state="weekend"\] \{ color: #9db8ff; border-color: rgba\(157, 184, 255, \.45\); background: rgba\(157, 184, 255, \.12\); \}/);
  assert.match(css, /\.pill\[data-state="weekend"\]::before \{ box-shadow: 0 0 0 3px rgba\(157, 184, 255, \.18\); \}/);
  assert.match(css, /\.pill\[data-state="target"\] \{ color: var\(--ok\); border-color: rgba\(103, 211, 145, \.45\); background: rgba\(103, 211, 145, \.12\); \}/);
  assert.match(css, /\.pill\[data-state="target"\]::before \{ box-shadow: 0 0 0 3px rgba\(103, 211, 145, \.18\); \}/);
  assert.match(css, /\.rail\.hit \.rail-fill \{ background: var\(--ok\); \}/);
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
  assert.match(readme, /dailyTargetHit\(today, target\)/);
  assert.match(readme, /weekendOffNow\(now, st\)/);
  assert.match(readme, /pauseUntilTomorrow\(now\)/);
  assert.match(readme, /QUIET_PRESETS/);
  assert.match(readme, /New in 3\.10\.0: daily target, weekend off, pause until tomorrow, polish · quiet hours, year in points, polish · yearly report, related searches, polish/);
  assert.match(readme, /908 checks \(18 new in `tests\/round3100\.test\.js`\)/);
  assert.match(changelog, /## 3\.10\.0 - 2026-12-26/);
  assert.match(changelog, /dailyTargetHit\(today, target\)/);
  assert.match(changelog, /weekendOffNow\(now, st\)/);
  assert.match(changelog, /pauseUntilTomorrow\(now\)/);
  assert.match(changelog, /target: \{ on, points, hit \}/);
  assert.match(changelog, /weekend: \{ on, active, until \}/);
  assert.match(changelog, /pausedUntil/);
  assert.match(safety, /## Daily target, weekend off and pause until tomorrow/);
  assert.match(safety, /daily target/);
  assert.match(safety, /Weekend off/);
  assert.match(safety, /Pause until tomorrow/);
  assert.match(agentDoc, /## Daily target, weekend off and pause until tomorrow \(3\.10\.0\)/);
  assert.match(agentDoc, /dailyTargetHit\(today, target\)/);
  assert.match(agentDoc, /weekendOffNow\(now, st\)/);
  assert.match(agentDoc, /quietWindowText\(from, to\)/);
  assert.match(agentDoc, /quietPresetAt\(from, to\)/);
  assert.match(agentDoc, /QUIET_PRESETS = \[\[0, 7\], \[22, 6\], \[23, 7\], \[21, 8\]\]/);
  assert.match(agentDoc, /pauseUntilTomorrow\(now\)/);
  assert.match(agentDoc, /fmtWait\(ms\)/);
  assert.match(agentDoc, /formatDayTime\(ts\)/);
  assert.match(doc, /# Round 3\.10\.0 — daily target, weekend off, pause until tomorrow, quiet presets/);
  assert.match(doc, /## 1\. Research/);
  assert.match(doc, /## 2\. Design/);
  assert.match(doc, /### Daily target/);
  assert.match(doc, /### Weekend off/);
  assert.match(doc, /### Pause until tomorrow/);
  assert.match(doc, /### Quiet hours presets/);
  assert.match(doc, /### UI and docs/);
});

test('3.10.0: the Edge gate tool covers the daily target, weekend off, quiet presets and pause until tomorrow', () => {
  const gate = fs.readFileSync(path.join(root, 'tools/agent-gate.mjs'), 'utf8');
  assert.match(gate, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /ext\.version === '3\.49\.0'/);
  assert.match(gate, /add\('dailyTarget',/);
  assert.match(gate, /add\('weekendOff',/);
  assert.match(gate, /add\('quietPresets',/);
  assert.match(gate, /add\('pauseUntil',/);
  assert.match(gate, /A\.dailyTargetHit\(120, 150\)/);
  assert.match(gate, /A\.weekendOffNow\(wkSat, \{ weekendOff: true \}\)/);
  assert.match(gate, /A\.quietPresetAt\(23, 7\)/);
  assert.match(gate, /A\.pauseUntilTomorrow\(\)/);
  const out = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  assert.equal(out.ok, true);
  assert.equal(out.version, '3.49.0');
  assert.ok(out.checks.length >= 56, 'the gate has at least 56 checks');
  assert.deepEqual(out.checks.filter((c) => !c.ok), []);
  for (const name of ['dailyTarget', 'weekendOff', 'quietPresets', 'pauseUntil']) assert.ok(out.checks.some((c) => c.name === name && c.ok), name + ' passed in Edge');
});

test('3.10.0: the popup gate tool checks the daily target and weekend off in Edge', () => {
  const gate = fs.readFileSync(path.join(root, 'tools/popup-gate.mjs'), 'utf8');
  assert.match(gate, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(gate, /add\('popupTarget',/);
  assert.match(gate, /add\('popupWeekend',/);
  assert.match(gate, /payload\.target\.on === false/);
  assert.match(gate, /payload\.target\.points === 0/);
  assert.match(gate, /payload\.target\.hit === false/);
  assert.match(gate, /payload\.weekend\.on === false/);
  assert.match(gate, /payload\.weekend\.active === false/);
  assert.match(gate, /payload\.weekend\.until === 0/);
  assert.match(gate, /payload\.pausedUntil === 0/);
  assert.match(gate, /pt\.pill === 'target reached'/);
  assert.match(gate, /pt\.pillState === 'target'/);
  assert.match(gate, /pt\.railTitle === 'today 160 of 150 pts · daily target'/);
  assert.match(gate, /pt\.railHit === true/);
  assert.match(gate, /pw\.pill === 'weekend off'/);
  assert.match(gate, /pw\.pillState === 'weekend'/);
  const out = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(out.ok, true);
  assert.equal(out.version, '3.49.0');
  assert.ok(out.checks.length >= 36, 'the popup gate has at least 36 checks');
  assert.deepEqual(out.checks.filter((c) => !c.ok), []);
  assert.ok(out.checks.some((c) => c.name === 'popupTarget' && c.ok), 'popupTarget passed in Edge');
  assert.ok(out.checks.some((c) => c.name === 'popupWeekend' && c.ok), 'popupWeekend passed in Edge');
});

test('3.10.0: the render tool covers the daily target, weekend off and pause until tomorrow', () => {
  const render = fs.readFileSync(path.join(root, 'tools/render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /panel-target-weekend-advanced-1440x900\.png/);
  assert.match(render, /panel-target-hit-advanced-1440x900\.png/);
  assert.match(render, /panel-pause-until-advanced-1440x900\.png/);
  assert.match(render, /result\.targetWeekend\.simple\.meterNum === '120'/);
  assert.match(render, /result\.targetWeekend\.simple\.meterOf === 'of 150 pts'/);
  assert.match(render, /result\.targetWeekend\.simple\.heroLabel === 'Daily target'/);
  assert.match(render, /result\.targetWeekend\.simple\.dailyFieldShown === false/);
  assert.match(render, /result\.targetWeekend\.advanced\.dailyFieldLabel === 'Daily target \(0 = off\)'/);
  assert.match(render, /result\.targetWeekend\.advanced\.quietWinText === '22–06'/);
  assert.match(render, /result\.targetWeekend\.advanced\.weekendBtnText === 'weekend off'/);
  assert.match(render, /result\.targetWeekend\.advanced\.pauseUntilText === 'pause until tomorrow'/);
  assert.match(render, /result\.targetWeekend\.hit\.meterHit === 'true'/);
  assert.match(render, /result\.targetWeekend\.hit\.ringStroke === 'rgb\(103, 211, 145\)'/);
  assert.match(render, /result\.targetWeekend\.preset\.quietBtnText === 'quiet hours 23–07'/);
  assert.match(render, /result\.targetWeekend\.paused\.pauseUntilPressed === 'true'/);
});

test('3.10.0: the package covers 3.10.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.10.0 extension zip');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.9.0.zip')), false, 'the old 3.9.0 zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(sums, /rewards-automator\.user\.js/);
  const relSums = fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8');
  assert.equal(relSums, sums);
  const relScript = fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8');
  assert.equal(relScript, fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8'));
  assert.match(relScript, /\/\/ @version\s+3\.49\.0/);
});
