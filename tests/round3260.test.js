'use strict';

// 3.26.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) weekSummaryNote: Monday, last week's points, once a day;
// 3) weekEndNote: the weekly target inside the last 24 h;
// 4) the render sends both notes and the agent exports them;
// 5) the extension version is 3.39.0 everywhere and the popup what's new;
// 6) the docs cover 3.39.0;
// 7) the gates move the version pins;
// 8) the package covers 3.39.0 and the note stays short.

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
const sumLib = () => new Function(extractFn('fmtPts') + '\n' + extractFn('weekSummaryNote') + '\nreturn weekSummaryNote;')();

test('3.26.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.equal(whats.length, 3);
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.26.0: weekSummaryNote: Monday, last week points, once a day', () => {
  const note = sumLib();
  const mon = new Date('2026-12-28T09:00:00').getTime();
  const tue = new Date('2026-12-29T09:00:00').getTime();
  assert.equal(note({ lastWeek: 840 }, { notify: true }, '2026-12-28', mon), 'Last week: 840 pts');
  assert.equal(note({ lastWeek: 1234 }, { notify: true }, '2026-12-28', mon), 'Last week: 1,234 pts');
  assert.equal(note({ lastWeek: 840 }, { notify: true }, '2026-12-29', tue), '', 'only on Monday');
  assert.equal(note({ lastWeek: 840 }, { notify: false }, '2026-12-28', mon), '', 'notes off');
  assert.equal(note({ lastWeek: 840 }, { notify: true, weekSumDay: '2026-12-28' }, '2026-12-28', mon), '', 'once a day');
  assert.equal(note({}, { notify: true }, '2026-12-28', mon), '', 'no last week');
  assert.equal(note(null, { notify: true }, '2026-12-28', mon), '');
  assert.equal(note({ lastWeek: 840 }, { notify: true }, '', mon), '', 'no day');
  assert.match(source, /\/\/ 3\.26\.0: one note on Monday with last week's points\.\n\s*function weekSummaryNote\(week, st, day, now\) \{/);
});

test('3.26.0: weekEndNote: the weekly target inside the last 24 h', () => {
  assert.match(source, /\/\/ 3\.26\.0: one note when the weekly target is still short and the week ends in 24 h\.\n\s*function weekEndNote\(st, now\) \{/);
  assert.match(source, /if \(!\(until > t0\) \|\| until - t0 > 24 \* 3600000\) return '';\n\s*if \(st\.weekEndDay === String\(until\)\) return '';\n\s*return 'Weekly target: ' \+ fmtPts\(left\) \+ ' pts to go';/);
  assert.match(source, /if \(!st \|\| !st\.notify\) return '';\n\s*const t = Math\.max\(0, Number\(st\.weeklyTarget\) \|\| 0\);\n\s*if \(!\(t > 0\)\) return '';/);
});

test('3.26.0: the render sends both notes and the agent exports them', () => {
  assert.match(source, /const wsNote = weekSummaryNote\(week, state, dailyDayKey\(\), Date\.now\(\)\);\n\s*if \(wsNote\) \{\n\s*state\.weekSumDay = dailyDayKey\(\);\n\s*try \{ save\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*try \{ notify\('Rewards Automator', wsNote\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*\}/);
  assert.match(source, /const weNote = weekEndNote\(state, Date\.now\(\)\);\n\s*if \(weNote\) \{\n\s*state\.weekEndDay = String\(typeof weekResetAt === 'function' \? weekResetAt\(Date\.now\(\)\) : 0\);/);
  assert.match(source, /weekSummaryNote: weekSummaryNote,\n\s*weekEndNote: weekEndNote,/);
});

test('3.26.0: the extension version is 3.39.0 everywhere and the popup what\'s new', () => {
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

test('3.26.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.26.0.md'), 'utf8');
  assert.match(readme, /\*\*Weekly notes\*\* \(3\.26\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /weekSummaryNote\(week, st, day, now\)/);
  assert.match(safety, /## The weekly notes/);
  assert.match(agentDoc, /## The weekly notes \(3\.26\.0\)/);
  assert.match(research, /# Round 3\.26\.0/);
});

test('3.26.0: the gates move the version pins', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /add\('weekSummaryNote', wsA === 'Last week: 840 pts' && wsB === '' && wsC === '' && wsD === '',/);
  assert.match(gate, /add\('weekEndNote',/);
  const popup = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(popup, /payload\.version === '3\.49\.0'/);
  assert.match(popup, /payload\.whatsNew\[0\]\.v === '3\.49\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: header fix, cooldown, context rates, explore'/);
});

test('3.26.0: the package covers 3.39.0 and the note stays short', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.39.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.25.0.zip')), false, 'the old zip is gone');
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
