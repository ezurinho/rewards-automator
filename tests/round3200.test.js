'use strict';

// 3.20.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) quizNewNote: one note a day with the cards;
// 3) quizNewNote: notes off, no cards, empty day;
// 4) the render sends the quiz note and the agent exports it;
// 5) the extension version is 3.39.0 everywhere;
// 6) the extension popup shows the 3.39.0 what's new;
// 7) the docs cover 3.39.0;
// 8) the Edge gate tool covers the new check;
// 9) the popup gate tool moves the version pins;
// 10) the render tool moves the version pins;
// 11) the package covers 3.39.0 and the note stays short.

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
const quizLib = () => new Function(extractFn('quizNewNote') + '\nreturn quizNewNote;')();

test('3.20.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.equal(whats.length, 3);
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.20.0: quizNewNote: one note a day with the cards', () => {
  const note = quizLib();
  assert.equal(note([{ id: 'a', title: 'Warpspeed quiz' }, { id: 'b', title: 'Poll' }], { notify: true }, '2026-12-25'), 'New quiz today: Warpspeed quiz (+1 more)');
  assert.equal(note([{ id: 'a', title: 'Warpspeed quiz' }], { notify: true }, '2026-12-25'), 'New quiz today: Warpspeed quiz');
  assert.equal(note([{ id: 'a', title: 'Warpspeed quiz' }], { notify: true, quizSeenDay: '2026-12-24' }, '2026-12-25'), 'New quiz today: Warpspeed quiz');
  assert.equal(note([{ id: 'a', title: '  Two   spaces ' }], { notify: true }, '2026-12-25'), 'New quiz today: Two spaces');
  assert.equal(note([{ id: 'a' }], { notify: true }, '2026-12-25'), 'New quiz today: Daily set');
});

test('3.20.0: quizNewNote: notes off, no cards, empty day', () => {
  const note = quizLib();
  assert.equal(note([{ id: 'a', title: 'x' }], { notify: true, quizSeenDay: '2026-12-25' }, '2026-12-25'), '', 'one note a day');
  assert.equal(note([{ id: 'a', title: 'x' }], { notify: false }, '2026-12-25'), '', 'notes off');
  assert.equal(note([], { notify: true }, '2026-12-25'), '', 'no cards');
  assert.equal(note(null, { notify: true }, '2026-12-25'), '', 'no list');
  assert.equal(note([{ title: 'x' }], { notify: true }, '2026-12-25'), '', 'cards without an id');
  assert.equal(note([{ id: 'a' }], { notify: true }, ''), '', 'no day');
  assert.equal(note([{ id: 'a' }], null, '2026-12-25'), '', 'no state');
  assert.match(source, /\/\/ 3\.20\.0: one note when the daily set has new cards for the day\.\n\s*function quizNewNote\(cards, st, day\) \{/);
});

test('3.20.0: the render sends the quiz note and the agent exports it', () => {
  assert.match(source, /const quizNote = quizNewNote\(stats\.dailySetCards, state, dailyDayKey\(\)\);\n\s*if \(quizNote\) \{\n\s*state\.quizSeenDay = dailyDayKey\(\);\n\s*try \{ save\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*try \{ notify\('Rewards Automator', quizNote\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*\}/);
  assert.match(source, /leftTodayNote: leftTodayNote,\n\s*quizNewNote: quizNewNote,\n\s*targetDoneNote: targetDoneNote,\n\s*levelUpNote: levelUpNote,\n\s*doneChime: doneChime,\n\s*chime: chime,\n\s*travelHour: travelHour,\n\s*weekSummaryNote: weekSummaryNote,\n\s*weekEndNote: weekEndNote,\n\s*summaryCardSvg: summaryCardSvg,\n\s*streakMilestone: streakMilestone,\n\s*goalNote: goalNote,\n\s*testNotify: testNotify,/);
});

test('3.20.0: the extension version is 3.39.0 everywhere', () => {
  assert.match(ext('manifest.json'), /"version": "3\.49\.0"/);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="ver">v3\.49\.0</);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0/);
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension userscript copy is current');
});

test('3.20.0: the extension popup shows the 3.39.0 what\'s new', () => {
  const js = ext('popup.js');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
});

test('3.20.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.20.0.md'), 'utf8');
  assert.match(readme, /\*\*New quiz note\*\* \(3\.20\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /quizNewNote\(cards, st, day\)/);
  assert.match(safety, /## The new quiz note/);
  assert.match(agentDoc, /## The new quiz note \(3\.20\.0\)/);
  assert.match(agentDoc, /quizNewNote\(cards, st, day\)/);
  assert.match(research, /# Round 3\.20\.0/);
});

test('3.20.0: the Edge gate tool covers the new check', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /add\('quizNewNote', qnA === 'New quiz today: Warpspeed quiz \(\+1 more\)' && qnB === '' && qnC === '' && qnD === '' && qnE === 'New quiz today: Warpspeed quiz',/);
});

test('3.20.0: the popup gate tool moves the version pins', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(gate, /payload\.version === '3\.49\.0'/);
  assert.match(gate, /payload\.whatsNew\[0\]\.v === '3\.49\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: header fix, cooldown, context rates, explore'/);
});

test('3.20.0: the render tool moves the version pins', () => {
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /Rewards Automator v3\\\.49\\\.0/);
});

test('3.20.0: the package covers 3.39.0 and the note stays short', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.39.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.19.0.zip')), false, 'the old zip is gone');
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
