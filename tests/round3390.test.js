'use strict';

// 3.39.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the small-size popup CSS;
// 3) the sticky header;
// 4) the rate helper and the payload field;
// 5) the pace line in the popup;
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
const css = ext('popup.css');
const whats = () => new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();

test('3.39.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const w = whats();
  assert.equal(w.length, 3);
  assert.deepEqual(w.map((x) => x.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(w[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.39.0: the small-size popup CSS', () => {
  assert.match(css, /body \{\n  width: 360px;\n  max-width: 100vw;\n  scrollbar-width: thin;/);
  assert.match(css, /@media \(max-width: 344px\) \{\n  \.wrap > \* \{ margin-left: 10px; margin-right: 10px; \}/);
  assert.match(css, /@media \(max-height: 560px\) \{\n  \.wrap \{ padding-bottom: 8px; \}/);
  assert.match(css, /\.foot \{ display: flex; align-items: center; gap: 6px 8px; flex-wrap: wrap;/);
  assert.match(css, /\.link \{\n  border: 0; background: none; padding: 0; cursor: pointer;\n  font: 700 11\.5px\/1\.2/);
});

test('3.39.0: the sticky header', () => {
  assert.match(css, /\.head \{\n  position: sticky; top: 0; z-index: 7;\n  display: flex;/);
  assert.match(css, /background: linear-gradient\(180deg, rgba\(255, 255, 255, \.05\), rgba\(255, 255, 255, 0\)\), #141925;/);
});

test('3.39.0: the rate helper and the payload field', () => {
  assert.match(source, /\/\/ 3\.39\.0: points per minute today, from the journal\.\n    function rateToday\(now\) \{/);
  assert.match(source, /return \{ pts: pts, min: min, perMin: Math\.round\(pts \/ min \* 10\) \/ 10 \};/);
  assert.match(source, /rate: \(typeof rateToday === 'function' \? rateToday\(Date\.now\(\)\) : null\),/);
});

test('3.39.0: the pace line in the popup', () => {
  const html = ext('popup.html');
  const js = ext('popup.js');
  assert.match(html, /  <p class="setline" id="setline" hidden><\/p>\n  <p class="rateline" id="rateline" hidden><\/p>\n/);
  assert.match(css, /\.rateline \{\n  margin: 6px 14px 0;/);
  assert.match(js, /const rtEl = \$\('rateline'\);/);
  assert.match(js, /bits\.push\(Number\(rt\.perMin\)\.toFixed\(1\) \+ ' pts\/min · ' \+ fmt\(rt\.pts\) \+ ' pts in ' \+ rt\.min \+ ' min'\);/);
  assert.match(js, /bits\.push\(savedMinText\(savedSec\) \+ ' saved today'\);/);
  assert.match(js, /function savedMinText\(sec\) \{/);
  assert.equal(ext('rewards-automator.user.js'), source);
});

test('3.39.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.39.0.md'), 'utf8');
  assert.match(readme, /\*\*Small popup, pace line\*\* \(3\.39\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /pts\/min/);
  assert.match(safety, /## The small popup and the pace line/);
  assert.match(agentDoc, /## The small popup and the pace line \(3\.39\.0\)/);
  assert.match(research, /# Round 3\.39\.0/);
});

test('3.39.0: the gates move the version pins', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
  assert.match(gate, /add\('hookRate',/);
  const popup = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(popup, /payload\.version === '3\.49\.0'/);
  assert.match(popup, /viewport: \{ width: 320, height: 480 \}/);
  assert.match(popup, /add\('popupSmall',/);
});

test('3.39.0: the package covers 3.39.0 and the note stays short', () => {
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.39.0 extension zip');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.38.0.zip')), false, 'the old zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  const note = 'New in 3.49.0: ' + whats().map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
