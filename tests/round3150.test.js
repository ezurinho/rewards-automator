'use strict';

// 3.15.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) tierPerks: Member, Silver and Gold lines;
// 3) tierPerks: the level-up activities, bad input and no level;
// 4) tierPerks: the monthly bonus numbers;
// 5) streakRiskNote: risk, daily set, notes off and the same day;
// 6) the panel has the perks line;
// 7) the streak risk note in render;
// 8) the hook adds snooze and tomorrow, the payload adds tierPerks and the agent exports the helpers;
// 9) the popup has the pause buttons;
// 10) the popup pause buttons are disabled when there is no tab;
// 11) the extension version is 3.39.0 everywhere;
// 12) the extension popup shows the 3.39.0 what's new;
// 13) the docs cover 3.39.0;
// 14) the Edge gate tool covers the new checks;
// 15) the popup gate tool checks the pause buttons;
// 16) the render tool covers the new case;
// 17) the package covers 3.39.0;
// 18) the what's new note stays short.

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

function perksLib() {
  const need = source.match(/const TIER_NEED = \{[^}]*\};/);
  const bonus = source.match(/const TIER_BONUS = \{[^}]*\};/);
  assert.ok(need, 'TIER_NEED is in the userscript');
  assert.ok(bonus, 'TIER_BONUS is in the userscript');
  const body = [
    'const TIER_CAPS = { 1: 15, 2: 30, 3: 60 };',
    need[0],
    bonus[0],
    extractFn('fmtPts'),
    extractFn('tierOf'),
    extractFn('tierPerks'),
    'return { TIER_NEED, TIER_BONUS, tierPerks };'
  ].join('\n');
  return new Function(body)();
}

function noteLib() {
  return new Function(extractFn('streakRiskNote') + '\nreturn streakRiskNote;')();
}

test('3.15.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.equal(whats[1].text, 'repo agent: observe, decide, act, learn');
  assert.equal(whats[2].text, 'goal milestones, copy sources, small fixes');
});

test('3.15.0: tierPerks: Member, Silver and Gold lines', () => {
  const lib = perksLib();
  assert.deepEqual(lib.tierPerks('Member', 1, null), { on: true, bonus: 60, acts: null, line: 'monthly bonus +60 pts' });
  assert.deepEqual(lib.tierPerks('Silver', 2, null), { on: true, bonus: 180, acts: null, line: 'monthly bonus +180 pts' });
  assert.deepEqual(lib.tierPerks('Gold', 3, null), { on: true, bonus: 420, acts: null, line: 'monthly bonus +420 pts' });
  assert.equal(lib.tierPerks('', 1, null).line, 'monthly bonus +60 pts', 'the level number works too');
  assert.equal(lib.tierPerks(null, 2, null).line, 'monthly bonus +180 pts');
});

test('3.15.0: tierPerks: the level-up activities, bad input and no level', () => {
  const lib = perksLib();
  assert.deepEqual(lib.tierPerks('Silver', 2, { actions: { done: 1, need: 2 } }), { on: true, bonus: 180, acts: { done: 1, need: 2 }, line: 'monthly bonus +180 pts · level-up activities 1/2' });
  assert.equal(lib.tierPerks('Gold', 3, { actions: { done: 2, need: 2 } }).line, 'monthly bonus +420 pts · level-up activities 2/2');
  assert.equal(lib.tierPerks('Member', 1, { actions: { done: 0, need: 2 } }).line, 'monthly bonus +60 pts · level-up activities 0/2');
  assert.equal(lib.tierPerks('Silver', 2, { actions: { done: 5, need: 2 } }).line, 'monthly bonus +180 pts · level-up activities 5/2');
  assert.equal(lib.tierPerks('Silver', 2, { actions: { done: 'x', need: 'y' } }).acts, null, 'bad numbers drop the activities');
  assert.equal(lib.tierPerks('Silver', 2, { actions: { done: 1, need: 0 } }).acts, null, 'need 0 drops the activities');
  assert.equal(lib.tierPerks('Silver', 2, { actions: { done: -3, need: 2 } }).acts.done, 0, 'done never goes below 0');
  assert.equal(lib.tierPerks('Silver', 2, {}).line, 'monthly bonus +180 pts');
  assert.equal(lib.tierPerks('Silver', 2, null).line, 'monthly bonus +180 pts');
  assert.deepEqual(lib.tierPerks(null), { on: false, bonus: 0, acts: null, line: '' });
  assert.equal(lib.tierPerks('').on, false);
  assert.equal(lib.tierPerks('junk').on, false);
  assert.equal(lib.tierPerks(undefined).on, false);
  assert.equal(lib.tierPerks(null, 9).on, false);
});

test('3.15.0: tierPerks: the monthly bonus numbers', () => {
  const lib = perksLib();
  assert.deepEqual(lib.TIER_BONUS, { 1: 60, 2: 180, 3: 420 });
  assert.equal(lib.tierPerks('Member', 1).bonus, 60);
  assert.equal(lib.tierPerks('Silver', 2).bonus, 180);
  assert.equal(lib.tierPerks('Gold', 3).bonus, 420);
  assert.match(source, /\/\/ 3\.15\.0: the level perks line: the monthly level bonus and the level-up\n\s*\/\/ activities done this month \(Gold needs 2\)\.\n\s*function tierPerks\(tier, level, mb\) \{/);
});

test('3.15.0: streakRiskNote: risk, daily set, notes off and the same day', () => {
  const note = noteLib();
  const risk = { level: 'risk' };
  const dset = { level: 'dset' };
  assert.equal(note(risk, { notify: true }, '2026-12-25'), true);
  assert.equal(note(risk, { notify: true, streakRiskDay: '2026-12-25' }, '2026-12-25'), false, 'one note a day');
  assert.equal(note(risk, { notify: true, streakRiskDay: '2026-12-24' }, '2026-12-25'), true, 'a new day sends again');
  assert.equal(note(risk, { notify: false }, '2026-12-25'), false, 'notes off');
  assert.equal(note(risk, {}, '2026-12-25'), false, 'notes missing');
  assert.equal(note(dset, { notify: true }, '2026-12-25'), false, 'only the streak at risk');
  assert.equal(note(null, { notify: true }, '2026-12-25'), false);
  assert.equal(note(risk, null, '2026-12-25'), false);
  assert.equal(note(risk, { notify: true }, ''), false, 'no day');
  assert.match(source, /\/\/ 3\.15\.0: one note a day when the streak is at risk and notes are on\.\n\s*function streakRiskNote\(guard, st, day\) \{\n\s*if \(!guard \|\| guard\.level !== 'risk'\) return false;\n\s*if \(!st \|\| !st\.notify\) return false;\n\s*if \(!day\) return false;\n\s*if \(st\.streakRiskDay === day\) return false;\n\s*return true;\n\s*\}/);
});

test('3.15.0: the panel has the perks line', () => {
  assert.match(source, /const tierPerksLine = el\('div', \{ class: 'tier-perks', text: '' \}\);/);
  assert.match(source, /const tierCard = el\('section', \{ class: 'tiercard', hidden: true, 'aria-label': 'Your level' \},\n\s*el\('div', \{ class: 'tier-head' \}, el\('span', \{ class: 'tier-title', text: 'Your level' \}\), tierName\),\n\s*tierLine, tierNextLine, tierPerksLine, tierStampsLine\);/);
  assert.match(source, /refs\.tierNext = tierNextLine;\n\s*refs\.tierPerks = tierPerksLine;/);
  assert.match(source, /const tp = tierPerks\(stats\.tier, stats\.tierLevel, stats\.monthlyBonuses\);\n\s*if \(refs\.tierPerks\) refs\.tierPerks\.textContent = tp\.on \? tp\.line : '';/);
  assert.match(source, /'\.tier-perks\{margin-top:2px;font-size:11px;font-weight:700;line-height:1\.35;color:var\(--dim\);text-wrap:pretty\}',/);
});

test('3.15.0: the streak risk note in render', () => {
  assert.match(source, /const guard = signedOut \? null : streakGuard\(stats, Date\.now\(\), doneToday, info\);\n\s*if \(guard && streakRiskNote\(guard, state, dailyDayKey\(\)\)\) \{\n\s*state\.streakRiskDay = dailyDayKey\(\);\n\s*try \{ save\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*try \{ notify\('Rewards Automator', 'Streak at risk: do 1 search or the daily set to keep it\.'\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*\}/);
});

test('3.15.0: the hook adds snooze and tomorrow, the payload adds tierPerks and the agent exports the helpers', () => {
  assert.match(source, /daily: function \(\) \{ runDailyNow\(\); return true; \},\n\s*quick: function \(\) \{ toggleQuickOnly\(\); return true; \},\n\s*restoreSeen: function \(\) \{ dismissStreakRestore\(\); return true; \},\n\s*snooze: function \(\) \{ snoozeAuto\(\); return true; \},\n\s*tomorrow: function \(\) \{ pauseUntilTomorrow\(\); return true; \},/);
  assert.match(source, /tierNext: \(typeof tierNext === 'function' \? tierNext\(stats\.tier, stats\.month, stats\.tierLevel\) : null\),\n\s*tierPerks: \(typeof tierPerks === 'function' \? tierPerks\(stats\.tier, stats\.tierLevel, stats\.monthlyBonuses\) : null\),/);
  assert.match(source, /tierNext: tierNext,\n\s*tierPerks: tierPerks,\n\s*streakRiskNote: streakRiskNote,\n\s*stampLine: stampLine,\n\s*streakBest: streakBest,\n\s*leftTodayNote: leftTodayNote,\n\s*quizNewNote: quizNewNote,\n\s*targetDoneNote: targetDoneNote,\n\s*levelUpNote: levelUpNote,\n\s*doneChime: doneChime,\n\s*chime: chime,\n\s*travelHour: travelHour,\n\s*weekSummaryNote: weekSummaryNote,\n\s*weekEndNote: weekEndNote,\n\s*summaryCardSvg: summaryCardSvg,\n\s*streakMilestone: streakMilestone,\n\s*goalNote: goalNote,\n\s*testNotify: testNotify,/);
});

test('3.15.0: the popup has the pause buttons', () => {
  const html = ext('popup.html');
  assert.match(html, /<div class="actions pause">\n\s*<button id="snooze" class="btn small" type="button" title="Pause 1 hour \(Alt\+Shift\+P\)">pause 1 hour<\/button>\n\s*<button id="tomorrow" class="btn small" type="button" title="Pause until tomorrow \(Alt\+Shift\+T\)">pause until tomorrow<\/button>\n\s*<\/div>/);
  const js = ext('popup.js');
  assert.match(js, /\$\('snooze'\)\.addEventListener\('click', function \(\) \{ command\('snooze'\); \}\);\n\$\('tomorrow'\)\.addEventListener\('click', function \(\) \{ command\('tomorrow'\); \}\);/);
  const css = ext('popup.css');
  assert.match(css, /\.actions\.pause \{ margin-top: 8px; \}\n\.btn\.small \{ height: 32px; font-size: 11\.5px; \}/);
});

test('3.15.0: the popup pause buttons are disabled when there is no tab', () => {
  const js = ext('popup.js');
  assert.match(js, /\$\('snooze'\)\.disabled = !tab \|\| !injected \|\| blocked \|\| suspended;\n\s*\$\('snooze'\)\.style\.opacity = \(!tab \|\| !injected \|\| blocked \|\| suspended\) \? '\.55' : '';\n\s*\$\('tomorrow'\)\.disabled = !tab \|\| !injected \|\| blocked \|\| suspended;\n\s*\$\('tomorrow'\)\.style\.opacity = \(!tab \|\| !injected \|\| blocked \|\| suspended\) \? '\.55' : '';/);
});

test('3.15.0: the extension version is 3.39.0 everywhere', () => {
  assert.match(ext('manifest.json'), /"version": "3\.49\.0"/);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="ver">v3\.49\.0</);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0/);
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension userscript copy is current');
});

test('3.15.0: the extension popup shows the 3.39.0 what\'s new', () => {
  const js = ext('popup.js');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
});

test('3.15.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.15.0.md'), 'utf8');
  assert.match(readme, /\*\*Pause from the popup, level perks, streak risk note\*\* \(3\.15\.0\)/);
  assert.match(readme, /## What 3\.15\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /tierPerks\(tier, level, mb\)/);
  assert.match(changelog, /streakRiskNote\(guard, st, day\)/);
  assert.match(safety, /## Pause from the popup, level perks and streak risk note/);
  assert.match(agentDoc, /## Pause from the popup, level perks and streak risk note \(3\.15\.0\)/);
  assert.match(agentDoc, /tierPerks\(tier, level, mb\)/);
  assert.match(agentDoc, /streakRiskNote\(guard, st, day\)/);
  assert.match(agentDoc, /snooze\(\)/);
  assert.match(agentDoc, /tomorrow\(\)/);
  assert.match(research, /# Round 3\.15\.0/);
});

test('3.15.0: the Edge gate tool covers the new checks', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /A\.tierPerks\('Silver', 2, \{ actions: \{ done: 1, need: 2 \} \}\)/);
  assert.match(gate, /add\('tierPerks',/);
  assert.match(gate, /add\('hookPause',/);
  assert.match(gate, /add\('streakRiskNote',/);
  assert.match(gate, /tpS\.line === 'monthly bonus \+180 pts · level-up activities 1\/2'/);
  assert.match(gate, /tpG\.line === 'monthly bonus \+420 pts · level-up activities 2\/2'/);
  assert.match(gate, /window\.__RA_EXT_HOOK__\.snooze\(\)/);
  assert.match(gate, /window\.__RA_EXT_HOOK__\.tomorrow\(\)/);
  assert.match(gate, /hpSnoozeState\.kind === 'snooze'/);
  assert.match(gate, /hpTomState\.kind === 'tomorrow'/);
  assert.match(gate, /A\.streakRiskNote\(srnRisk, \{ notify: true \}, '2026-12-25'\)/);
});

test('3.15.0: the popup gate tool checks the pause buttons', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(gate, /payload\.version === '3\.49\.0'/);
  assert.match(gate, /add\('popupPause',/);
  assert.match(gate, /pzRead\.snooze === 'pause 1 hour' && pzRead\.tomorrow === 'pause until tomorrow'/);
  assert.match(gate, /pzLog\[0\]\.cmd === 'snooze' && pzLog\[1\]\.cmd === 'tomorrow'/);
});

test('3.15.0: the render tool covers the new case', () => {
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /Rewards Automator v3\\\.49\\\.0/);
  assert.match(render, /panel-level-perks-advanced-1440x900\.png/);
  assert.match(render, /result\.levelProgress\.advanced\.tierPerksShown === true && result\.levelProgress\.advanced\.tierPerksText === 'monthly bonus \+180 pts · level-up activities 1\/2'/);
  assert.match(render, /result\.levelProgress\.info\.perks\.line === 'monthly bonus \+180 pts · level-up activities 1\/2'/);
  assert.match(render, /result\.levelProgress\.info\.srnA === true && result\.levelProgress\.info\.srnB === false/);
});

test('3.15.0: the package covers 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.39.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.14.0.zip')), false, 'the old zip is gone');
});

test('3.15.0: the what\'s new note stays short', () => {
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
