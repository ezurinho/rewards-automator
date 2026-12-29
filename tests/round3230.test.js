'use strict';

// 3.23.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) doneChime: sound on, plan done, once a day;
// 3) the render plays the chime and the menu toggles the sound;
// 4) the agent exports the helpers;
// 5) the extension version is 3.39.0 everywhere and the popup what's new;
// 6) the docs cover 3.39.0;
// 7) the package covers 3.39.0;
// 8) the what's new note stays short.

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
const chimeLib = () => new Function(extractFn('doneChime') + '\nreturn doneChime;')();

test('3.23.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.equal(whats.length, 3);
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.23.0: doneChime: sound on, plan done, once a day', () => {
  const chime = chimeLib();
  const done = { ready: true, left: 0 };
  assert.equal(chime({ soundOn: true }, done, '2026-12-25'), true);
  assert.equal(chime({ soundOn: false }, done, '2026-12-25'), false, 'sound off');
  assert.equal(chime({ soundOn: true, chimeDay: '2026-12-25' }, done, '2026-12-25'), false, 'once a day');
  assert.equal(chime({ soundOn: true, chimeDay: '2026-12-24' }, done, '2026-12-25'), true, 'a new day chimes again');
  assert.equal(chime({ soundOn: true }, { ready: true, left: 2 }, '2026-12-25'), false, 'not done');
  assert.equal(chime({ soundOn: true }, { ready: false, left: 0 }, '2026-12-25'), false, 'not ready');
  assert.equal(chime({ soundOn: true }, null, '2026-12-25'), false);
  assert.equal(chime(null, done, '2026-12-25'), false);
  assert.equal(chime({ soundOn: true }, done, ''), false, 'no day');
  assert.match(source, /\/\/ 3\.23\.0: a short chime when the day is done \(sound setting on\)\.\n\s*function chime\(\) \{/);
  assert.match(source, /function doneChime\(st, plan, day\) \{\n\s*if \(!st \|\| !st\.soundOn\) return false;/);
});

test('3.23.0: the render plays the chime and the menu toggles the sound', () => {
  assert.match(source, /if \(typeof doneChime === 'function' && doneChime\(state, plan, dailyDayKey\(\)\)\) \{\n\s*state\.chimeDay = dailyDayKey\(\);\n\s*try \{ save\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*try \{ chime\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*\}/);
  assert.match(source, /GM_registerMenuCommand\('Turn the done sound on or off', function \(\) \{\n\s*state\.soundOn = !state\.soundOn;\n\s*try \{ save\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*flashStatus\('Done sound: ' \+ \(state\.soundOn \? 'on' : 'off'\)\);\n\s*\}\);/);
});

test('3.23.0: the agent exports the helpers', () => {
  assert.match(source, /levelUpNote: levelUpNote,\n\s*doneChime: doneChime,\n\s*chime: chime,/);
});

test('3.23.0: the extension version is 3.39.0 everywhere and the popup what\'s new', () => {
  assert.match(ext('manifest.json'), /"version": "3\.49\.0"/);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="ver">v3\.49\.0</);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0/);
  const js = ext('popup.js');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
});

test('3.23.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.23.0.md'), 'utf8');
  assert.match(readme, /\*\*Done sound\*\* \(3\.23\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /doneChime\(st, plan, day\)/);
  assert.match(safety, /## The done sound/);
  assert.match(agentDoc, /## The done sound \(3\.23\.0\)/);
  assert.match(research, /# Round 3\.23\.0/);
});

test('3.23.0: the package covers 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
});

test('3.23.0: the what\'s new note stays short', () => {
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
