'use strict';

// 3.19.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the compact toggle in the popup markup;
// 3) the compact toggle in the popup script;
// 4) the compact view CSS;
// 5) the trend line markup;
// 6) the trend line script;
// 7) the extension version is 3.39.0 everywhere;
// 8) the extension popup shows the 3.39.0 what's new;
// 9) the docs cover 3.39.0;
// 10) the popup gate tool checks the compact view and the trend line;
// 11) the Edge gate tool moves the what's new list;
// 12) the render tool moves the version pins;
// 13) the package covers 3.39.0;
// 14) the what's new note stays short.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

test('3.19.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.equal(whats.length, 3);
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.19.0: the compact toggle in the popup markup', () => {
  const html = ext('popup.html');
  assert.match(html, /<div class="subrow"><span class="pill" id="pill" data-state="idle">checking<\/span><button class="mini" id="mini" type="button" title="Compact view" aria-pressed="false">▾<\/button>/);
});

test('3.19.0: the compact toggle in the popup script', () => {
  const js = ext('popup.js');
  assert.match(js, /let compactView = false;/);
  assert.match(js, /\$\('wrap'\)\.classList\.toggle\('compact', compactView\);\n  \$\('mini'\)\.setAttribute\('aria-pressed', compactView \? 'true' : 'false'\);\n  \$\('mini'\)\.title = compactView \? 'Full view' : 'Compact view';/);
  assert.match(js, /const savedMini = await storageGet\(\['ra_popup_compact_v1'\]\);\n  compactView = !!\(savedMini && savedMini\.ra_popup_compact_v1\);/);
  assert.match(js, /\$\('mini'\)\.addEventListener\('click', function \(\) \{\n  compactView = !compactView;\n  try \{ chrome\.storage\.local\.set\(\{ ra_popup_compact_v1: compactView \}\); \} catch \(e\) \{ \/\* ignore \*\/ \}\n  paint\(\);\n\}\);/);
});

test('3.19.0: the compact view CSS', () => {
  const css = ext('popup.css');
  assert.match(css, /\.wrap\.compact \.warmup, \.wrap\.compact \.health, \.wrap\.compact \.forecast, \.wrap\.compact \.week, \.wrap\.compact \.money, \.wrap\.compact \.sources, \.wrap\.compact \.goal, \.wrap\.compact \.agent, \.wrap\.compact \.more, \.wrap\.compact \.update \{ display: none; \}/);
  assert.match(css, /\.mini \{ margin-left: auto; height: 22px; min-width: 22px;/);
});

test('3.19.0: the trend line markup', () => {
  const html = ext('popup.html');
  assert.match(html, /<div class="forecast-graph">\n      <div class="forecast-bars" id="forecastBars"><\/div>\n      <svg class="trend" id="trend" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline id="trendLine" points=""><\/polyline><\/svg>\n    <\/div>/);
  const css = ext('popup.css');
  assert.match(css, /\.forecast-graph \{ position: relative; \}\n\.forecast-graph \.trend \{ position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; \}/);
  assert.match(css, /\.trend polyline \{ fill: none; stroke: #e9b04a; stroke-width: 1\.5;/);
});

test('3.19.0: the trend line script', () => {
  const js = ext('popup.js');
  assert.match(js, /const trendLine = \$\('trendLine'\);\n      if \(trendLine\) \{\n        const rec = \(fc\.days \|\| \[\]\)\.filter\(function \(d\) \{ return d\.recorded; \}\);/);
  assert.match(js, /const win = Math\.min\(7, n\);/);
  assert.match(js, /const y = 29 - Math\.max\(0, Math\.min\(1, avg \/ maxV\)\) \* 27;/);
  assert.match(js, /trendLine\.setAttribute\('points', pts\);/);
});

test('3.19.0: the extension version is 3.39.0 everywhere', () => {
  assert.match(ext('manifest.json'), /"version": "3\.49\.0"/);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="ver">v3\.49\.0</);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0/);
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension userscript copy is current');
});

test('3.19.0: the extension popup shows the 3.39.0 what\'s new', () => {
  const js = ext('popup.js');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
});

test('3.19.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.19.0.md'), 'utf8');
  assert.match(readme, /\*\*Compact popup, trend line\*\* \(3\.19\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /ra_popup_compact_v1/);
  assert.match(changelog, /#trendLine/);
  assert.match(safety, /## Compact popup and the trend line/);
  assert.match(agentDoc, /## Compact popup and the trend line \(3\.19\.0\)/);
  assert.match(agentDoc, /ra_popup_compact_v1/);
  assert.match(research, /# Round 3\.19\.0/);
});

test('3.19.0: the popup gate tool checks the compact view and the trend line', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(gate, /payload\.version === '3\.49\.0'/);
  assert.match(gate, /compact: \$\('wrap'\) \? \$\('wrap'\)\.classList\.contains\('compact'\) : false, miniPressed: \$\('mini'\) \? \$\('mini'\)\.getAttribute\('aria-pressed'\) : '', trend: \$\('trendLine'\) \? \$\('trendLine'\)\.getAttribute\('points'\) : ''/);
  assert.match(gate, /add\('popupTrend', !!pa\.trend && pa\.trend\.split\(' '\)\.length >= 10 && \/\^\\d\/\.test\(pa\.trend\),/);
  assert.match(gate, /add\('popupCompact', cmOn\.compact === true && cmOn\.miniPressed === 'true' && cmOff\.compact === false && cmOff\.miniPressed === 'false'/);
});

test('3.19.0: the Edge gate tool moves the what\'s new list', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
});

test('3.19.0: the render tool moves the version pins', () => {
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /Rewards Automator v3\\\.49\\\.0/);
});

test('3.19.0: the package covers 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.39.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.18.0.zip')), false, 'the old zip is gone');
});

test('3.19.0: the what\'s new note stays short', () => {
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
