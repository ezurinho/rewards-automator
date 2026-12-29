'use strict';

// 3.17.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the level bar in the popup;
// 3) the all done today line in the popup;
// 4) the shortcut hints on the popup buttons;
// 5) pushExtBadge carries planLeft;
// 6) paintBadge: the green all done state;
// 7) setBadgeStatus: the done flag and the all done tooltip;
// 8) the extension version is 3.39.0 everywhere;
// 9) the extension popup shows the 3.39.0 what's new;
// 10) the docs cover 3.39.0;
// 11) the Edge gate tool covers the new check;
// 12) the popup gate tool checks the level bar and the done state;
// 13) the render tool moves the version pins;
// 14) the package covers 3.39.0;
// 15) the what's new note stays short.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

test('3.17.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.equal(whats.length, 3);
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.17.0: the level bar in the popup', () => {
  const html = ext('popup.html');
  assert.match(html, /<div class="tierbar" id="tierBar" hidden aria-hidden="true"><span class="tierbar-fill" id="tierBarFill"><\/span><\/div>/);
  const js = ext('popup.js');
  assert.match(js, /const tierBar = \$\('tierBar'\);\n  if \(tierBar\) \{\n    const tb = st && st\.tierNext && st\.tierNext\.on \? st\.tierNext : null;\n    tierBar\.hidden = !tb;\n    if \(tb\) \$\('tierBarFill'\)\.style\.width = Math\.max\(0, Math\.min\(100, Math\.round\(Number\(tb\.pct\) \|\| 0\)\)\) \+ '%';\n  \}/);
  const css = ext('popup.css');
  assert.match(css, /\.tierbar \{\n  height: 4px;\n  margin: 0 14px 8px;/);
  assert.match(css, /\.tierbar\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.tierbar-fill \{\n  display: block;\n  height: 100%;\n  border-radius: 999px;\n  background: #e9b04a;\n\}/);
});

test('3.17.0: the all done today line in the popup', () => {
  const js = ext('popup.js');
  assert.match(js, /const p = st && st\.plan \? st\.plan : null;\n    const pDone = !!\(p && p\.ready && p\.left === 0\);\n    const ptxt = pDone \? '✓ all done today' : \(p && p\.text \? String\(p\.text\) : ''\);\n    planEl\.hidden = !ptxt;\n    planEl\.textContent = ptxt;\n    planEl\.setAttribute\('data-done', pDone \? 'true' : 'false'\);/);
  const css = ext('popup.css');
  assert.match(css, /\.plan\[data-done="true"\] \{ color: #5fd08a; \}/);
});

test('3.17.0: the shortcut hints on the popup buttons', () => {
  const html = ext('popup.html');
  assert.match(html, /<button id="start" class="btn primary" type="button" title="Start \(Alt\+Shift\+S\)">Start<\/button>/);
  assert.match(html, /<button id="stop" class="btn" type="button" hidden title="Stop \(Alt\+Shift\+X\)">Stop<\/button>/);
  assert.match(html, /<button id="daily" class="btn" type="button" title="Daily tasks \(Alt\+Shift\+D\)">Daily tasks<\/button>/);
  assert.match(html, /<button id="snooze" class="btn small" type="button" title="Pause 1 hour \(Alt\+Shift\+P\)">pause 1 hour<\/button>/);
  assert.match(html, /<button id="tomorrow" class="btn small" type="button" title="Pause until tomorrow \(Alt\+Shift\+T\)">pause until tomorrow<\/button>/);
});

test('3.17.0: pushExtBadge carries planLeft', () => {
  assert.match(source, /autoPaused: !!state\.autoPaused,\n\s*planLeft: \(typeof todayPlan === 'function' \? todayPlan\(stats, null\)\.left : null\)\n\s*\};/);
  assert.match(source, /const key = \[b\.today, b\.dailySetDone, b\.dailySetMax, b\.streak, b\.autoPaused \? 1 : 0, b\.planLeft\]\.join\('\|'\);/);
  const js = ext('popup.js');
  assert.match(js, /planLeft: st\.plan && typeof st\.plan\.left === 'number' \? st\.plan\.left : null \};/);
});

test('3.17.0: paintBadge: the green all done state', () => {
  const bg = ext('background.js');
  const m = bg.match(/function paintBadge\(\) \{[\s\S]*?\n\}/);
  assert.ok(m, 'paintBadge is in background.js');
  const paint = new Function('suspendedFlag', 'updateNewer', 'badgeToday', 'badgePaused', 'badgeDone', 'BADGE_COLOR', 'BADGE_PAUSED_COLOR', 'BADGE_DONE_COLOR', 'chrome', m[0] + '\nreturn paintBadge;');
  const mk = () => {
    const out = { text: null, color: null };
    const chrome = { action: { setBadgeText: (o) => { out.text = o.text; }, setBadgeBackgroundColor: (o) => { out.color = o.color; } } };
    return { out, chrome };
  };
  const run = (suspendedFlag, updateNewer, badgeToday, badgePaused, badgeDone) => {
    const { out, chrome } = mk();
    paint(suspendedFlag, updateNewer, badgeToday, badgePaused, !!badgeDone, '#e9b04a', '#6f7787', '#5fd08a', chrome)();
    return out;
  };
  assert.deepEqual(run(false, false, 120, false, true), { text: '120', color: '#5fd08a' });
  assert.deepEqual(run(false, false, 120, true, false), { text: '120', color: '#6f7787' });
  assert.deepEqual(run(false, false, 0, false, true), { text: '', color: null });
  assert.match(bg, /const BADGE_DONE_COLOR = '#5fd08a';/);
});

test('3.17.0: setBadgeStatus: the done flag and the all done tooltip', () => {
  const bg = ext('background.js');
  assert.match(bg, /badgePaused = !!\(st\.paused \|\| st\.autoPaused\);\n\s*badgeDone = n > 0 && st\.planLeft === 0;\n\s*paintBadge\(\);/);
  assert.match(bg, /if \(badgeDone\) bits\.push\('all done'\);\n\s*try \{ chrome\.action\.setTitle\(\{ title: 'Rewards Automator — ' \+ bits\.join\(' · '\) \}\);/);
});

test('3.17.0: the extension version is 3.39.0 everywhere', () => {
  assert.match(ext('manifest.json'), /"version": "3\.49\.0"/);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="ver">v3\.49\.0</);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0/);
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension userscript copy is current');
});

test('3.17.0: the extension popup shows the 3.39.0 what\'s new', () => {
  const js = ext('popup.js');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
});

test('3.17.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.17.0.md'), 'utf8');
  assert.match(readme, /\*\*Level bar, all done today, shortcut hints\*\* \(3\.17\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /tierBar/);
  assert.match(changelog, /badgeDone|#5fd08a/);
  assert.match(safety, /## The level bar and the all done state/);
  assert.match(agentDoc, /## The level bar and the all done state \(3\.17\.0\)/);
  assert.match(agentDoc, /planLeft/);
  assert.match(agentDoc, /#5fd08a/);
  assert.match(research, /# Round 3\.17\.0/);
});

test('3.17.0: the Edge gate tool covers the new check', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /add\('badgeDone', \('planLeft' in ibLog\[0\]\)/);
  assert.match(gate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
});

test('3.17.0: the popup gate tool checks the level bar and the done state', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(gate, /payload\.version === '3\.49\.0'/);
  assert.match(gate, /tierBarShown: shown\('tierBar'\), tierBarWidth: \$\('tierBarFill'\) \? \$\('tierBarFill'\)\.style\.width : ''/);
  assert.match(gate, /ptn\.tierBarShown === true && ptn\.tierBarWidth === '32%'/);
  assert.match(gate, /add\('popupDone', pdRead\.planShown === true && pdRead\.plan === '✓ all done today' && pdRead\.planDone === 'true' && pdRead\.tierBarShown === false,/);
});

test('3.17.0: the render tool moves the version pins', () => {
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /Rewards Automator v3\\\.49\\\.0/);
});

test('3.17.0: the package covers 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.39.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.16.0.zip')), false, 'the old zip is gone');
});

test('3.17.0: the what\'s new note stays short', () => {
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
