'use strict';

// 3.27.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) goalNote: reached, once a day, notes on, the goal title;
// 3) the render sends the goal note and the agent exports it;
// 4) the extension version is 3.39.0 everywhere and the popup what's new;
// 5) the docs cover 3.39.0;
// 6) the gates move the version pins;
// 7) the package covers 3.39.0 and the note stays short;
// 8) the 3.27.0 gate check.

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
const goalLib = () => new Function(extractFn('goalNote') + '\nreturn goalNote;')();

test('3.27.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.equal(whats.length, 3);
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.27.0: goalNote: reached, once a day, notes on, the goal title', () => {
  const note = goalLib();
  assert.equal(note({ reached: true, percent: 100 }, { title: '1 month Game Pass Ultimate' }, { notify: true }, '2026-12-25'), 'Goal reached: 1 month Game Pass Ultimate');
  assert.equal(note({ reached: true }, { title: 'x' }, { notify: true, goalDoneDay: '2026-12-25' }, '2026-12-25'), '', 'once a day');
  assert.equal(note({ reached: true }, { title: 'x' }, { notify: false }, '2026-12-25'), '', 'notes off');
  assert.equal(note({ reached: false, percent: 62 }, { title: 'x' }, { notify: true }, '2026-12-25'), '', 'not reached');
  assert.equal(note(null, { title: 'x' }, { notify: true }, '2026-12-25'), '');
  assert.equal(note({ reached: true }, null, { notify: true }, '2026-12-25'), '');
  assert.equal(note({ reached: true }, { title: 'x' }, { notify: true }, ''), '', 'no day');
  assert.equal(note({ reached: true }, { title: '   ' }, { notify: true }, '2026-12-25'), 'Goal reached: your goal');
  assert.match(source, /\/\/ 3\.27\.0: one note when the goal is reached\.\n\s*function goalNote\(reached, goal, st, day\) \{/);
});

test('3.27.0: the render sends the goal note and the agent exports it', () => {
  assert.match(source, /const gNote = goalNote\(reached, goal, state, dailyDayKey\(\)\);\n\s*if \(gNote\) \{\n\s*state\.goalDoneDay = dailyDayKey\(\);\n\s*try \{ save\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*try \{ notify\('Rewards Automator', gNote\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*\}/);
  assert.match(source, /weekEndNote: weekEndNote,\n\s*summaryCardSvg: summaryCardSvg,\n\s*streakMilestone: streakMilestone,\n\s*goalNote: goalNote,/);
});

test('3.27.0: the extension version is 3.39.0 everywhere and the popup what\'s new', () => {
  assert.match(ext('manifest.json'), /"version": "3\.49\.0"/);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="ver">v3\.49\.0</);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0/);
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension userscript copy is current');
  const js = ext('popup.js');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
});

test('3.27.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.27.0.md'), 'utf8');
  assert.match(readme, /\*\*Goal note\*\* \(3\.27\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /goalNote\(reached, goal, st, day\)/);
  assert.match(safety, /## The goal note/);
  assert.match(agentDoc, /## The goal note \(3\.27\.0\)/);
  assert.match(research, /# Round 3\.27\.0/);
});

test('3.27.0: the gates move the version pins', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
  const popup = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(popup, /payload\.version === '3\.49\.0'/);
  assert.match(popup, /payload\.whatsNew\[0\]\.v === '3\.49\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: header fix, cooldown, context rates, explore'/);
});

test('3.27.0: the Edge gate covers the goal note', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /add\('goalNote', gnA === 'Goal reached: 1 month Game Pass Ultimate' && gnB === '' && gnC === '' && gnD === '' && gnE === '',/);
});

test('3.27.0: the package covers 3.39.0 and the note stays short', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.39.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.26.0.zip')), false, 'the old zip is gone');
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
