'use strict';

// 3.18.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) streakBest: current and best runs;
// 3) streakBest: gaps and empty history;
// 4) leftTodayNote: evening, tasks left, notes on and the same day;
// 5) the hook payload adds streakBest and the agent exports the helpers;
// 6) the panel sends the left today note once;
// 7) the popup meta adds the best streak;
// 8) the extension version is 3.39.0 everywhere;
// 9) the extension popup shows the 3.39.0 what's new;
// 10) the docs cover 3.39.0;
// 11) the Edge gate tool covers the new checks;
// 12) the popup gate tool moves the version pins;
// 13) the render tool moves the version pins;
// 14) the package covers 3.39.0;
// 15) the what's new note stays short.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

const extractFn = (name) => {
  const m = source.match(new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}'));
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};
const streakLib = () => new Function(extractFn('dayEarned') + '\n' + extractFn('streakBest').replace(/todayKey\(\)/g, "'2026-12-25'") + '\nreturn streakBest;')();
const noteLib = () => new Function(extractFn('leftTodayNote') + '\nreturn leftTodayNote;')();

test('3.18.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.equal(whats.length, 3);
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.18.0: streakBest: current and best runs', () => {
  const streakBest = streakLib();
  const a = streakBest({ '2026-12-22': { today: 120 }, '2026-12-23': { today: 100 }, '2026-12-24': { today: 90 }, '2026-12-25': { today: 50 } }, '2026-12-25');
  assert.deepEqual(a, { current: 4, best: 4 });
  const b = streakBest({ '2026-12-10': { today: 10 }, '2026-12-11': { today: 10 }, '2026-12-12': { today: 10 }, '2026-12-24': { today: 5 }, '2026-12-25': { today: 5 } }, '2026-12-25');
  assert.deepEqual(b, { current: 2, best: 3 });
  const c = streakBest({ '2026-12-24': { today: 5 } }, '2026-12-25');
  assert.deepEqual(c, { current: 1, best: 1 }, 'today not recorded yet: the run ends yesterday');
});

test('3.18.0: streakBest: gaps and empty history', () => {
  const streakBest = streakLib();
  assert.deepEqual(streakBest({}, '2026-12-25'), { current: 0, best: 0 });
  assert.deepEqual(streakBest(null, '2026-12-25'), { current: 0, best: 0 });
  assert.deepEqual(streakBest({ '2026-12-20': { today: 10 }, '2026-12-21': { today: 20 } }, '2026-12-25'), { current: 0, best: 2 });
  assert.deepEqual(streakBest({ '2026-12-01': { today: 0 }, '2026-12-02': { today: 0 } }, '2026-12-25'), { current: 0, best: 0 }, 'zero days do not count');
  assert.match(source, /\/\/ 3\.18\.0: the best streak on record and the current run, from the points history\.\n\s*function streakBest\(history, today\) \{/);
});

test('3.18.0: leftTodayNote: evening, tasks left, notes on and the same day', () => {
  const note = noteLib();
  const nine = new Date('2026-12-25T21:00:00').getTime();
  const ten = new Date('2026-12-25T10:00:00').getTime();
  assert.equal(note({ left: 2, text: 'x' }, { notify: true }, '2026-12-25', nine), true);
  assert.equal(note({ left: 2 }, { notify: true }, '2026-12-25', ten), false, 'not in the morning');
  assert.equal(note({ left: 0 }, { notify: true }, '2026-12-25', nine), false, 'nothing left');
  assert.equal(note({ left: 2 }, { notify: true, leftNoteDay: '2026-12-25' }, '2026-12-25', nine), false, 'one note a day');
  assert.equal(note({ left: 2 }, { notify: true, leftNoteDay: '2026-12-24' }, '2026-12-25', nine), true, 'a new day sends again');
  assert.equal(note({ left: 2 }, { notify: false }, '2026-12-25', nine), false, 'notes off');
  assert.equal(note(null, { notify: true }, '2026-12-25', nine), false);
  assert.equal(note({ left: 2 }, { notify: true }, '', nine), false, 'no day');
  assert.match(source, /\/\/ 3\.18\.0: one note in the evening when the day still has tasks left\.\n\s*function leftTodayNote\(plan, st, day, now\) \{/);
});

test('3.18.0: the hook payload adds streakBest and the agent exports the helpers', () => {
  assert.match(source, /streak: stats\.streak != null \? Number\(stats\.streak\) : null,\n\s*streakBest: \(typeof streakBest === 'function' \? streakBest\(readPtsHistory\(\), todayKey\(\)\) : null\),/);
  assert.match(source, /stampLine: stampLine,\n\s*streakBest: streakBest,\n\s*leftTodayNote: leftTodayNote,\n\s*quizNewNote: quizNewNote,\n\s*targetDoneNote: targetDoneNote,\n\s*levelUpNote: levelUpNote,\n\s*doneChime: doneChime,\n\s*chime: chime,\n\s*travelHour: travelHour,\n\s*weekSummaryNote: weekSummaryNote,\n\s*weekEndNote: weekEndNote,\n\s*summaryCardSvg: summaryCardSvg,\n\s*streakMilestone: streakMilestone,\n\s*goalNote: goalNote,\n\s*testNotify: testNotify,/);
});

test('3.18.0: the panel sends the left today note once', () => {
  assert.match(source, /if \(plan && !signedOut && typeof leftTodayNote === 'function' && leftTodayNote\(plan, state, dailyDayKey\(\), Date\.now\(\)\)\) \{\n\s*state\.leftNoteDay = dailyDayKey\(\);\n\s*try \{ save\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*try \{ notify\('Rewards Automator', 'Left today: ' \+ plan\.left \+ \(plan\.left === 1 \? ' task' : ' tasks'\) \+ '\. ' \+ plan\.text\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*\}/);
});

test('3.18.0: the popup meta adds the best streak', () => {
  const js = ext('popup.js');
  assert.match(js, /if \(st && st\.streakBest && Number\(st\.streakBest\.best\) > Number\(st\.streak\)\) parts\.push\('best ' \+ fmt\(st\.streakBest\.best\)\);/);
});

test('3.18.0: the extension version is 3.39.0 everywhere', () => {
  assert.match(ext('manifest.json'), /"version": "3\.49\.0"/);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="ver">v3\.49\.0</);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0/);
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension userscript copy is current');
});

test('3.18.0: the extension popup shows the 3.39.0 what\'s new', () => {
  const js = ext('popup.js');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
});

test('3.18.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.18.0.md'), 'utf8');
  assert.match(readme, /\*\*Best streak, left today note\*\* \(3\.18\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /streakBest\(history, today\)/);
  assert.match(changelog, /leftTodayNote/);
  assert.match(safety, /## Best streak and the left today note/);
  assert.match(agentDoc, /## Best streak and the left today note \(3\.18\.0\)/);
  assert.match(agentDoc, /streakBest\(history, today\)/);
  assert.match(agentDoc, /leftTodayNote/);
  assert.match(research, /# Round 3\.18\.0/);
});

test('3.18.0: the Edge gate tool covers the new checks', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /add\('streakBest', sbA\.current === 4 && sbA\.best === 4 && sbB\.current === 0 && sbB\.best === 2 && sbC\.current === 0 && sbC\.best === 0,/);
  assert.match(gate, /add\('leftTodayNote', ltA === true && ltB === false && ltC === false && ltD === false && ltE === false,/);
});

test('3.18.0: the popup gate tool moves the version pins', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(gate, /payload\.version === '3\.49\.0'/);
  assert.match(gate, /payload\.whatsNew\[0\]\.v === '3\.49\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: header fix, cooldown, context rates, explore'/);
});

test('3.18.0: the render tool moves the version pins', () => {
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /Rewards Automator v3\\\.49\\\.0/);
});

test('3.18.0: the package covers 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.39.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.17.0.zip')), false, 'the old zip is gone');
});

test('3.18.0: the what\'s new note stays short', () => {
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
