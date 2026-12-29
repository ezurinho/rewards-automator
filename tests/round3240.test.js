'use strict';

// 3.24.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) travelHour: the hour shifted around the clock;
// 3) leftTodayNote uses the travel shift;
// 4) the menu items set and clear the travel shift;
// 5) the month line in the popup;
// 6) the extension version is 3.39.0 everywhere and the popup what's new;
// 7) the docs cover 3.39.0;
// 8) the gates move the version pins;
// 9) the package covers 3.39.0 and the note stays short.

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
const travelLib = () => new Function(extractFn('travelHour') + '\nreturn travelHour;')();
const noteLib = () => new Function(extractFn('travelHour') + '\n' + extractFn('leftTodayNote') + '\nreturn leftTodayNote;')();

test('3.24.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.equal(whats.length, 3);
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.24.0: travelHour: the hour shifted around the clock', () => {
  const th = travelLib();
  assert.equal(th(20, 0), 20);
  assert.equal(th(19, 1), 20);
  assert.equal(th(1, -3), 22);
  assert.equal(th(23, 2), 1);
  assert.equal(th(5, 20), 1);
  assert.equal(th('21', '1'), 22);
  assert.equal(th(null, 0), 0);
  assert.equal(th(23, -24), 23);
  assert.match(source, /\/\/ 3\.24\.0: travel mode: shift the note hour to your time zone\.\n\s*function travelHour\(h, shift\) \{/);
});

test('3.24.0: leftTodayNote uses the travel shift', () => {
  const note = noteLib();
  const at = (h) => new Date('2026-12-25T' + String(h).padStart(2, '0') + ':00:00').getTime();
  assert.equal(note({ left: 1 }, { notify: true }, '2026-12-25', at(21)), true);
  assert.equal(note({ left: 1 }, { notify: true, travelShift: -2 }, '2026-12-25', at(21)), false, 'shifted back before 20:00');
  assert.equal(note({ left: 1 }, { notify: true, travelShift: 2 }, '2026-12-25', at(19)), true, 'shifted forward to 21:00');
  assert.equal(note({ left: 1 }, { notify: true, travelShift: 0 }, '2026-12-25', at(10)), false);
  assert.match(source, /const h0 = new Date\(now == null \? Date\.now\(\) : now\)\.getHours\(\);\n\s*return \(typeof travelHour === 'function' \? travelHour\(h0, st\.travelShift\) : h0\) >= 20;/);
});

test('3.24.0: the menu items set and clear the travel shift', () => {
  assert.match(source, /GM_registerMenuCommand\('Travel mode: note 1 hour later', function \(\) \{\n\s*state\.travelShift = \(Number\(state\.travelShift\) \|\| 0\) \+ 1;\n\s*if \(state\.travelShift > 12\) state\.travelShift = -12;\n\s*try \{ save\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*flashStatus\('Travel mode: ' \+ \(state\.travelShift > 0 \? '\+' : ''\) \+ state\.travelShift \+ ' h'\);\n\s*\}\);/);
  assert.match(source, /GM_registerMenuCommand\('Travel mode: off', function \(\) \{\n\s*state\.travelShift = 0;\n\s*try \{ save\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n\s*flashStatus\('Travel mode: off'\);\n\s*\}\);/);
  assert.match(source, /chime: chime,\n\s*travelHour: travelHour,/);
});

test('3.24.0: the month line in the popup', () => {
  const html = ext('popup.html');
  assert.match(html, /<div class="meta" id="meta" hidden><\/div>\n  <div class="badges" id="badges" hidden><\/div>\n  <button class="copyday" id="copyday" type="button" hidden title="Copy today's numbers">copy today<\/button>\n  <p class="monthmini" id="monthmini" hidden><\/p>/);
  const js = ext('popup.js');
  assert.match(js, /const mmEl = \$\('monthmini'\);\n  if \(mmEl\) \{\n    const mo2 = st && st\.month \? st\.month : null;\n    let mm = '';\n    if \(mo2 && mo2\.thisMonth != null\) \{\n      mm = 'this month ' \+ fmt\(mo2\.thisMonth\) \+ ' pts';\n      if \(st\.goal && st\.goal\.need\) mm \+= ' · ' \+ Math\.round\(Number\(st\.goal\.percent\) \|\| 0\) \+ '% of ' \+ fmt\(st\.goal\.need\) \+ ' pts goal';\n    \}\n    mmEl\.hidden = !mm;\n    mmEl\.textContent = mm;\n    mmEl\.setAttribute\('data-good', st && st\.goal && st\.goal\.reached \? 'true' : 'false'\);\n  \}/);
  const css = ext('popup.css');
  assert.match(css, /\.monthmini \{\n  margin: 6px 14px 0;/);
});

test('3.24.0: the extension version is 3.39.0 everywhere and the popup what\'s new', () => {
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

test('3.24.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.24.0.md'), 'utf8');
  assert.match(readme, /\*\*Travel mode, month line\*\* \(3\.24\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /travelHour\(h, shift\)/);
  assert.match(safety, /## Travel mode and the month line/);
  assert.match(agentDoc, /## Travel mode and the month line \(3\.24\.0\)/);
  assert.match(research, /# Round 3\.24\.0/);
});

test('3.24.0: the gates move the version pins', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /add\('travelHour', thA === 20 && thB === 20 && thC === 22 && thD === 1 && thE === 1,/);
  const popup = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(popup, /payload\.version === '3\.49\.0'/);
  assert.match(popup, /payload\.whatsNew\[0\]\.v === '3\.49\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: header fix, cooldown, context rates, explore'/);
});

test('3.24.0: the package covers 3.39.0 and the note stays short', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.39.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.23.0.zip')), false, 'the old zip is gone');
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
