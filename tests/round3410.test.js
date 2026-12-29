'use strict';

// 3.41.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the target ETA helper and the payload field;
// 3) the popup pace line ETA and tooltip;
// 4) the panel pace line ETA;
// 5) the docs cover 3.41.0;
// 6) the gates move the version pins;
// 7) the package covers 3.41.0;
// 8) the note stays short.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');
const whats = () => new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();

test('3.41.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const w = whats();
  assert.equal(w.length, 3);
  assert.deepEqual(w.map((x) => x.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(w[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.41.0: the target ETA helper and the payload field', () => {
  assert.match(source, /\/\/ 3\.41\.0: minutes to today's target at today's pace\.\n    function targetEta\(now\) \{/);
  assert.match(source, /const left = t - today;\n        if \(left <= 0\) return null;/);
  assert.match(source, /return \{ left: left, min: Math\.max\(1, Math\.ceil\(left \/ r\.perMin\)\) \};/);
  assert.match(source, /eta: \(typeof targetEta === 'function' \? targetEta\(Date\.now\(\)\) : null\),/);
});

test('3.41.0: the popup pace line ETA and tooltip', () => {
  const js = ext('popup.js');
  assert.match(js, /if \(st && st\.eta && Number\(st\.eta\.min\) > 0\) bits\.push\('~' \+ Number\(st\.eta\.min\) \+ ' min to target'\);/);
  assert.match(js, /rtEl\.title = 'Points per minute today, the time saved today and the minutes to the daily target at this pace';/);
});

test('3.41.0: the panel pace line ETA', () => {
  assert.match(source, /const et = \(typeof targetEta === 'function'\) \? targetEta\(Date\.now\(\)\) : null;\n            if \(et && et\.min > 0\) bits\.push\('~' \+ et\.min \+ ' min to target'\);/);
});

test('3.41.0: the docs cover 3.41.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.41.0.md'), 'utf8');
  assert.match(readme, /\*\*Target ETA\*\* \(3\.41\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /min to target/);
  assert.match(safety, /## Target ETA/);
  assert.match(agentDoc, /## Target ETA \(3\.41\.0\)/);
  assert.match(research, /# Round 3\.41\.0/);
});

test('3.41.0: the gates move the version pins', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
  assert.match(gate, /add\('hookEta',/);
  const popup = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(popup, /payload\.version === '3\.49\.0'/);
});

test('3.41.0: the package covers 3.41.0', () => {
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.41.0 extension zip');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.40.0.zip')), false, 'the old zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
});

test('3.41.0: the note stays short', () => {
  const note = 'New in 3.49.0: ' + whats().map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
