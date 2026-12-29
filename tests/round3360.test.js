'use strict';

// 3.36.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the badges markup and CSS;
// 3) the badges script;
// 4) the extension version is 3.39.0 everywhere and the popup what's new;
// 5) the docs cover 3.39.0;
// 6) the gates move the version pins;
// 7) the package covers 3.39.0;
// 8) the what's new note stays short.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

test('3.36.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.equal(whats.length, 3);
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.36.0: the badges markup and CSS', () => {
  const html = ext('popup.html');
  assert.match(html, /<div class="meta" id="meta" hidden><\/div>\n  <div class="badges" id="badges" hidden><\/div>/);
  const css = ext('popup.css');
  assert.match(css, /\.badges \{\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n  margin: 6px 14px 0;\n\}/);
  assert.match(css, /\.badge \{\n  padding: 2px 7px;\n  border-radius: 999px;/);
});

test('3.36.0: the badges script', () => {
  const js = ext('popup.js');
  assert.match(js, /const bdEl = \$\('badges'\);\n  if \(bdEl\) \{\n    const chips = \[\];/);
  assert.match(js, /if \(st\.tier && st\.tier\.name\) chips\.push\(st\.tier\.name \+ \(st\.tierNext && st\.tierNext\.on \? ' ' \+ Math\.round\(Number\(st\.tierNext\.pct\) \|\| 0\) \+ '%' : ''\)\);/);
  assert.match(js, /if \(st\.points != null && Number\(st\.points\) >= 10000\) chips\.push\('10k pts'\);\n      else if \(st\.points != null && Number\(st\.points\) >= 1000\) chips\.push\('1k pts'\);/);
  assert.match(js, /if \(st\.streak != null && Number\(st\.streak\) >= 100\) chips\.push\('100 days'\);\n      else if \(st\.streak != null && Number\(st\.streak\) >= 30\) chips\.push\('30 days'\);\n      else if \(st\.streak != null && Number\(st\.streak\) >= 7\) chips\.push\('7 days'\);/);
  assert.match(js, /chips\.slice\(0, 3\)\.forEach\(function \(t\) \{/);
  assert.match(js, /bdEl\.hidden = chips\.length === 0;/);
});

test('3.36.0: the extension version is 3.39.0 everywhere and the popup what\'s new', () => {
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

test('3.36.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.36.0.md'), 'utf8');
  assert.match(readme, /\*\*Achievement badges\*\* \(3\.36\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /#badges/);
  assert.match(safety, /## Achievement badges/);
  assert.match(agentDoc, /## Achievement badges \(3\.36\.0\)/);
  assert.match(research, /# Round 3\.36\.0/);
});

test('3.36.0: the gates move the version pins', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
  const popup = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(popup, /payload\.version === '3\.49\.0'/);
  assert.match(popup, /payload\.whatsNew\[0\]\.v === '3\.49\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: header fix, cooldown, context rates, explore'/);
});

test('3.36.0: the package covers 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.39.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.35.0.zip')), false, 'the old zip is gone');
});

test('3.36.0: the what\'s new note stays short', () => {
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
