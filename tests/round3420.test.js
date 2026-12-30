'use strict';

// 3.51.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the flat days helper and the payload field;
// 3) the popup flat notice;
// 4) copy today adds the ETA;
// 5) the docs cover 3.51.0;
// 6) the gates move the version pins;
// 7) the package covers 3.51.0;
// 8) the note stays short.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');
const whats = () => new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();

test('3.42.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.51\.0/);
  assert.match(source, /const VERSION = '3\.51\.0';/);
  const w = whats();
  assert.equal(w.length, 3);
  assert.deepEqual(w.map((x) => x.v), ['3.51.0', '3.50.0', '3.49.0']);
  assert.equal(w[0].text, 'repo agent: links, fading retry, explore');
});

test('3.42.0: the flat days helper and the payload field', () => {
  assert.match(source, /\/\/ 3\.42\.0: days in a row with no new points \(a quiet account or a broken run\)\.\n    function flatDays\(\) \{/);
  assert.match(source, /if \(keys\.length < 3\) return 0;/);
  assert.match(source, /if \(cur <= prev\) n \+= 1; else break;/);
  assert.match(source, /flat: \(typeof flatDays === 'function' \? flatDays\(\) : 0\),/);
});

test('3.42.0: the popup flat notice', () => {
  const html = ext('popup.html');
  const js = ext('popup.js');
  const css = ext('popup.css');
  assert.match(html, /  <p class="rateline" id="rateline" hidden><\/p>\n  <p class="flatline" id="flatline" hidden><\/p>\n/);
  assert.match(js, /const flEl = \$\('flatline'\);/);
  assert.match(js, /const showFlat = flatN >= 3;/);
  assert.match(js, /flEl\.textContent = showFlat \? 'points flat ' \+ flatN \+ ' days — check your account' : '';/);
  assert.match(css, /\.flatline \{\n  margin: 6px 14px 0;/);
  assert.match(css, /\.flatline\[hidden\] \{ display: none; \}/);
});

test('3.42.0: copy today adds the ETA', () => {
  const js = ext('popup.js');
  assert.match(js, /if \(st\.eta && Number\(st\.eta\.min\) > 0\) text \+= ' · ~' \+ Number\(st\.eta\.min\) \+ ' min to target';/);
});

test('3.42.0: the docs cover 3.51.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.42.0.md'), 'utf8');
  assert.match(readme, /\*\*Flat points notice\*\* \(3\.42\.0\)/);
  assert.match(readme, /## What 3\.51\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.51\.0\.zip/);
  assert.match(changelog, /## 3\.51\.0 - 2026-12-30/);
  assert.match(changelog, /points flat/);
  assert.match(safety, /## The flat points notice/);
  assert.match(agentDoc, /## The flat points notice \(3\.42\.0\)/);
  assert.match(research, /# Round 3\.42\.0/);
});

test('3.42.0: the gates move the version pins', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.51\.0'/);
  assert.match(gate, /wWhats === '3\.51\.0:repo agent: links, fading retry, explore\|3\.50\.0:repo agent: zip check, workflow, explore\|3\.49\.0:repo agent: header fix, cooldown, context rates, explore'/);
  assert.match(gate, /add\('hookFlat',/);
  const popup = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(popup, /payload\.version === '3\.51\.0'/);
});

test('3.42.0: the package covers 3.51.0', () => {
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.51.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.51.0 extension zip');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.41.0.zip')), false, 'the old zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.51\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
});

test('3.42.0: the note stays short', () => {
  const note = 'New in 3.51.0: ' + whats().map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.51.0: repo agent: links, fading retry, explore · repo agent: zip check, workflow, explore · repo agent: header fix, cooldown, context rates, explore');
});
