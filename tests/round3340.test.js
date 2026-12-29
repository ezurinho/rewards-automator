'use strict';

// 3.34.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) summaryCardSvg: the SVG card with the numbers;
// 3) summaryCardSvg: the escaping and the empty data;
// 4) the save image button, the function and the export;
// 5) the extension version is 3.39.0 everywhere and the popup what's new;
// 6) the docs cover 3.39.0;
// 7) the Edge gate and the package cover 3.34.0;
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
const svgLib = () => new Function(extractFn('fmtPts') + '\n' + extractFn('summaryCardSvg') + '\nreturn summaryCardSvg;')();

test('3.34.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.equal(whats.length, 3);
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.34.0: summaryCardSvg: the SVG card with the numbers', () => {
  const svg = svgLib();
  const out = svg({ title: 'Monthly report', range: 'Dec 1 – Dec 25', thisLabel: 'this month', thisPts: 1860, prevPts: 1500, best: { earned: 180, label: '12/16' }, streakDays: 111, goalPct: 62 });
  assert.match(out, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="400" height="356" viewBox="0 0 400 356">/);
  assert.match(out, /<\/svg>$/);
  assert.ok(out.indexOf('Monthly report') >= 0);
  assert.ok(out.indexOf('Dec 1 – Dec 25') >= 0);
  assert.ok(out.indexOf('this month') >= 0);
  assert.ok(out.indexOf('+1,860 pts') >= 0);
  assert.ok(out.indexOf('last month') >= 0);
  assert.ok(out.indexOf('+1,500 pts') >= 0);
  assert.ok(out.indexOf('180 pts') >= 0);
  assert.ok(out.indexOf('111 days') >= 0);
  assert.ok(out.indexOf('goal 62%') >= 0);
  assert.ok(out.indexOf('REWARDS AUTOMATOR') >= 0);
});

test('3.34.0: summaryCardSvg: the escaping and the empty data', () => {
  const svg = svgLib();
  const out = svg({ title: '<Monthly> & "report"', range: '', thisLabel: 'this year', thisPts: 1680, prevPts: 100, best: null, streakDays: 1, goalPct: null });
  assert.ok(out.indexOf('&lt;Monthly&gt; &amp; &quot;report&quot;') >= 0, 'the title is escaped');
  assert.ok(out.indexOf('this year') >= 0);
  assert.ok(out.indexOf('last year') >= 0);
  assert.ok(out.indexOf('best day') >= 0);
  assert.ok(out.indexOf('1 day') >= 0);
  assert.equal(out.indexOf('goal'), -1, 'no goal text without a percent');
  const empty = svg(null);
  assert.match(empty, /^<svg /);
  assert.ok(empty.indexOf('Monthly report') >= 0, 'the default title');
  assert.match(source, /\/\/ 3\.34\.0: the summary card as an image \(SVG, saved as PNG\)\.\n\s*function summaryCardSvg\(d\) \{/);
});

test('3.34.0: the save image button, the function and the export', () => {
  assert.match(source, /const wrSave = el\('button', \{ class: 'wr-save', type: 'button', text: 'save image', title: 'Save the summary as a PNG image'/);
  assert.match(source, /el\('div', \{ class: 'wr-foot' \}, wrTasks, wrCopy, wrSave, wrSay, wrCsv\)\);/);
  assert.match(source, /function saveSummaryImage\(\) \{\n\s*try \{\n\s*if \(!lastSummary\) return;\n\s*const svg = summaryCardSvg\(lastSummary\);/);
  assert.match(source, /a\.download = 'rewards-' \+ todayKey\(\) \+ '\.png';/);
  assert.match(source, /flashStatus\('Image saved'\);/);
  assert.match(source, /let lastSummary = null;/);
  assert.match(source, /weekEndNote: weekEndNote,\n\s*summaryCardSvg: summaryCardSvg,/);
});

test('3.34.0: the extension version is 3.39.0 everywhere and the popup what\'s new', () => {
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

test('3.34.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.34.0.md'), 'utf8');
  assert.match(readme, /\*\*Save the summary as an image\*\* \(3\.34\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /summaryCardSvg/);
  assert.match(safety, /## Save the summary as an image/);
  assert.match(agentDoc, /## Save the summary as an image \(3\.34\.0\)/);
  assert.match(research, /# Round 3\.34\.0/);
});

test('3.34.0: the Edge gate and the package cover 3.34.0', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /add\('summaryCardSvg',/);
  assert.match(gate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
  const popup = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(popup, /payload\.version === '3\.49\.0'/);
  assert.match(popup, /payload\.whatsNew\[0\]\.v === '3\.49\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: header fix, cooldown, context rates, explore'/);
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.39.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.33.0.zip')), false, 'the old zip is gone');
});

test('3.34.0: the what\'s new note stays short', () => {
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
