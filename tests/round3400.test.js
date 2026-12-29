'use strict';

// 3.40.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the saved-today helper and the panel pace line;
// 3) the panel pace line render and CSS;
// 4) copy today adds the pace and the green pace line;
// 5) the docs cover 3.40.0;
// 6) the gates move the version pins;
// 7) the package covers 3.40.0;
// 8) the note stays short.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');
const css = ext('popup.css');
const whats = () => new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();

test('3.40.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const w = whats();
  assert.equal(w.length, 3);
  assert.deepEqual(w.map((x) => x.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(w[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.40.0: the saved-today helper and the panel pace line', () => {
  assert.match(source, /\/\/ 3\.40\.0: seconds saved today, from the week log\.\n    function savedTodaySec\(\) \{/);
  assert.match(source, /const row = \(readWeekLog\(\)\.days \|\| \{\}\)\[todayKey\(\)\];/);
  assert.match(source, /\/\/ 3\.40\.0: Simple shows today's pace: points per minute and the time saved today\.\n        const paceLine = el\('div', \{ class: 'paceline', hidden: true, text: ''/);
  assert.match(source, /card\.insertBefore\(paceLine, lastAct\);/);
  assert.match(source, /refs\.paceLine = paceLine;/);
});

test('3.40.0: the panel pace line render and CSS', () => {
  assert.match(source, /if \(refs\.paceLine\) \{\n            const rt = \(typeof rateToday === 'function'\) \? rateToday\(Date\.now\(\)\) : null;/);
  assert.match(source, /if \(rt && rt\.perMin > 0\) bits\.push\(rt\.perMin\.toFixed\(1\) \+ ' pts\/min'\);/);
  assert.match(source, /if \(ss >= 5 && typeof savedTimeText === 'function'\) bits\.push\(savedTimeText\(ss\) \+ ' saved today'\);/);
  assert.match(source, /\s*'\.paceline\{display:flex;width:fit-content;max-width:calc\(100% - 28px\);/);
  assert.match(source, /\s*'\.card\[data-ui="advanced"\] \.paceline\{display:none\}',/);
});

test('3.40.0: copy today adds the pace and the green pace line', () => {
  const js = ext('popup.js');
  assert.match(js, /let text = 'today ' \+ \(st\.today != null \? fmt\(st\.today\) : '–'\)/);
  assert.match(js, /if \(st\.rate && Number\(st\.rate\.perMin\) > 0\) text \+= ' · ' \+ Number\(st\.rate\.perMin\)\.toFixed\(1\) \+ ' pts\/min';/);
  assert.match(js, /rtEl\.setAttribute\('data-good', st && st\.target && st\.target\.on && st\.target\.hit \? 'true' : 'false'\);/);
  assert.match(css, /\.rateline\[data-good="true"\] \{ color: var\(--ok\); \}/);
});

test('3.40.0: the docs cover 3.40.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.40.0.md'), 'utf8');
  assert.match(readme, /\*\*Panel pace, copy pace\*\* \(3\.40\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /copy today/);
  assert.match(safety, /## The panel pace line/);
  assert.match(agentDoc, /## The panel pace line \(3\.40\.0\)/);
  assert.match(research, /# Round 3\.40\.0/);
});

test('3.40.0: the gates move the version pins', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
  assert.match(gate, /add\('paceLine',/);
  const popup = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(popup, /payload\.version === '3\.49\.0'/);
  assert.match(popup, /add\('popupSmall',/);
});

test('3.40.0: the package covers 3.40.0', () => {
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.40.0 extension zip');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.39.0.zip')), false, 'the old zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
});

test('3.40.0: the note stays short', () => {
  const note = 'New in 3.49.0: ' + whats().map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
