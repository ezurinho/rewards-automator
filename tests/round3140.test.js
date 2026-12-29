'use strict';

// 3.14.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) tierNext: Member, Silver and Gold lines;
// 3) tierNext: done, over, missing and bad input;
// 4) TIER_NEED and TIER_BONUS: the 2026 monthly numbers;
// 5) testNotify: sends one test note and says so;
// 6) the panel has the level progress line, the clear button and the test notification button;
// 7) the clear button empties My search words and hides when empty;
// 8) the diagnose box copies its text on click;
// 9) the hook payload carries tierNext and the agent exports the helpers;
// 10) the extension version is 3.14.0 everywhere;
// 11) the extension popup shows the level progress in the title;
// 12) the docs cover 3.14.0;
// 13) the Edge gate tool covers the new checks;
// 14) the popup gate tool checks the level progress in the header;
// 15) the render tool covers the new case;
// 16) the package covers 3.14.0;
// 17) the what's new note stays short;
// 18) the Daily set visit waits while the payload pass is posting the cards.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

function nextLib() {
  const need = source.match(/const TIER_NEED = \{[^}]*\};/);
  const bonus = source.match(/const TIER_BONUS = \{[^}]*\};/);
  assert.ok(need, 'TIER_NEED is in the userscript');
  assert.ok(bonus, 'TIER_BONUS is in the userscript');
  const body = [
    'const TIER_CAPS = { 1: 15, 2: 30, 3: 60 };',
    need[0],
    bonus[0],
    extractFn('fmtPts'),
    extractFn('tierOf'),
    extractFn('tierNext'),
    'return { TIER_NEED, TIER_BONUS, tierNext };'
  ].join('\n');
  return new Function(body)();
}

function notifyLib(gm) {
  const body = [
    'const GM_notification = gm;',
    'const calls = [];',
    'function flashStatus(t) { calls.push(t); }',
    extractFn('testNotify'),
    'return { testNotify, calls };'
  ].join('\n');
  return new Function('gm', body)(gm);
}

test('3.14.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.equal(whats[1].text, 'repo agent: observe, decide, act, learn');
  assert.equal(whats[2].text, 'goal milestones, copy sources, small fixes');
});

test('3.14.0: tierNext: Member, Silver and Gold lines', () => {
  const lib = nextLib();
  assert.deepEqual(lib.tierNext('Member', 160), { on: true, next: 'Silver', need: 500, have: 160, left: 340, pct: 32, bonus: 60, line: 'Silver at 500 pts this month · 340 to go' });
  assert.deepEqual(lib.tierNext('Silver', 600), { on: true, next: 'Gold', need: 750, have: 600, left: 150, pct: 80, bonus: 180, line: 'Gold at 750 pts this month · 150 to go' });
  assert.deepEqual(lib.tierNext('Gold', 900), { on: true, next: '', need: 0, have: 900, left: 0, pct: 100, bonus: 420, line: 'Gold kept · 750 pts a month' });
  assert.equal(lib.tierNext('Member', 0).line, 'Silver at 500 pts this month · 500 to go');
  assert.equal(lib.tierNext('Member', 0).pct, 0);
  assert.equal(lib.tierNext('Silver', 0).line, 'Gold at 750 pts this month · 750 to go');
  assert.equal(lib.tierNext('Silver', 375).pct, 50);
  assert.equal(lib.tierNext('Member', 250).pct, 50);
});

test('3.14.0: tierNext: done, over, missing and bad input', () => {
  const lib = nextLib();
  assert.equal(lib.tierNext('Member', 500).left, 0);
  assert.equal(lib.tierNext('Member', 500).pct, 100);
  assert.equal(lib.tierNext('Member', 500).line, 'Silver at 500 pts this month · done');
  assert.equal(lib.tierNext('Member', 1234).line, 'Silver at 500 pts this month · done');
  assert.equal(lib.tierNext('Silver', 750).line, 'Gold at 750 pts this month · done');
  assert.equal(lib.tierNext('Silver', 900).pct, 100, 'the bar stops at 100');
  assert.equal(lib.tierNext('Silver', null).have, 0);
  assert.equal(lib.tierNext('Silver', null).line, 'Gold at 750 pts this month · 750 to go');
  assert.equal(lib.tierNext('Member', 'x').have, 0);
  assert.equal(lib.tierNext('Member', -50).have, 0);
  assert.equal(lib.tierNext('Member', '160').have, 160, 'number strings count');
  assert.equal(lib.tierNext('Member', 159.6).have, 160, 'points round');
  assert.equal(lib.tierNext('', 100, 2).line, 'Gold at 750 pts this month · 650 to go', 'the level number works too');
  assert.equal(lib.tierNext(null, 100, 1).line, 'Silver at 500 pts this month · 400 to go');
  assert.deepEqual(lib.tierNext(null), { on: false, next: '', need: 0, have: 0, left: 0, pct: 0, bonus: 0, line: '' });
  assert.equal(lib.tierNext('').on, false);
  assert.equal(lib.tierNext('junk').on, false);
  assert.equal(lib.tierNext(undefined).on, false);
  assert.equal(lib.tierNext(null, 100, 9).on, false);
});

test('3.14.0: TIER_NEED and TIER_BONUS: the 2026 monthly numbers', () => {
  const lib = nextLib();
  assert.deepEqual(lib.TIER_NEED, { 1: 500, 2: 750, 3: 0 });
  assert.deepEqual(lib.TIER_BONUS, { 1: 60, 2: 180, 3: 420 });
  assert.match(source, /\/\/ 3\.14\.0: the monthly level requirements \(Microsoft Rewards status levels\n\s*\/\/ page\): Silver at 500 points a month, Gold at 750 points a month\.\n\s*const TIER_NEED = \{ 1: 500, 2: 750, 3: 0 \};\n\s*const TIER_BONUS = \{ 1: 60, 2: 180, 3: 420 \};/);
});

test('3.14.0: testNotify: sends one test note and says so', () => {
  const sent = [];
  const lib = notifyLib((o) => sent.push(o));
  assert.equal(lib.testNotify(), true);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0], { title: 'Rewards Automator', text: 'Test notification: this is how a run note looks.', timeout: 6000, silent: true });
  assert.deepEqual(lib.calls, ['Test notification sent']);
  const none = notifyLib(undefined);
  assert.equal(none.testNotify(), false);
  assert.deepEqual(none.calls, ['Notifications not available']);
  const bad = notifyLib(() => { throw new Error('blocked'); });
  assert.equal(bad.testNotify(), false);
  assert.deepEqual(bad.calls, ['Notifications not available']);
  assert.match(source, /function testNotify\(\) \{\n\s*if \(typeof GM_notification !== 'function'\) \{ flashStatus\('Notifications not available'\); return false; \}/);
});

test('3.14.0: the panel has the level progress line, the clear button and the test notification button', () => {
  assert.match(source, /const tierNextLine = el\('div', \{ class: 'tier-next', text: '' \}\);/);
  assert.match(source, /const tierCard = el\('section', \{ class: 'tiercard', hidden: true, 'aria-label': 'Your level' \},\n\s*el\('div', \{ class: 'tier-head' \}, el\('span', \{ class: 'tier-title', text: 'Your level' \}\), tierName\),\n\s*tierLine, tierNextLine, tierPerksLine, tierStampsLine\);/);
  assert.match(source, /refs\.tierLine = tierLine;\n\s*refs\.tierNext = tierNextLine;\n\s*refs\.tierPerks = tierPerksLine;/);
  assert.match(source, /const tn = tierNext\(stats\.tier, stats\.month, stats\.tierLevel\);\n\s*if \(refs\.tierNext\) refs\.tierNext\.textContent = tn\.on \? tn\.line : '';\n\s*const tp = tierPerks\(stats\.tier, stats\.tierLevel, stats\.monthlyBonuses\);\n\s*if \(refs\.tierPerks\) refs\.tierPerks\.textContent = tp\.on \? tp\.line : '';/);
  assert.match(source, /const clearWordsBtn = el\('button', \{ class: 'clearwords', type: 'button', hidden: true, title: 'Clear My search words' \}, el\('span', \{ text: 'clear' \}\)\);/);
  assert.match(source, /const customField = el\('div', \{ class: 'field custom' \}, el\('label', \{\}, icon\('globe', 13\), el\('span', \{ text: 'My search words' \}\), customCount, clearWordsBtn\), customInput, wordPackSel\);/);
  assert.match(source, /refs\.customCount = customCount;\n\s*refs\.clearWords = clearWordsBtn;/);
  assert.match(source, /const testNotifyBtn = el\('button', \{ class: 'autoday testnotify', type: 'button', title: 'Send a test notification to check the browser allows them' \},\n\s*el\('span', \{ class: 'dot', 'aria-hidden': 'true' \}\), el\('span', \{ text: 'test notification' \}\)\);/);
  assert.match(source, /card\.insertBefore\(runNow, autoDay\);\n\s*card\.insertBefore\(testNotifyBtn, autoDay\);/);
  assert.match(source, /refs\.runNow = runNow;\n\s*refs\.testNotify = testNotifyBtn;/);
  assert.match(source, /testNotifyBtn\.addEventListener\('click', function \(\) \{\n\s*testNotify\(\);\n\s*\}\);/);
  assert.match(source, /'\.tier-next\{margin-top:3px;font-size:11px;font-weight:800;line-height:1\.35;color:var\(--ink\);text-wrap:pretty\}',/);
  assert.match(source, /'\.clearwords\{margin-left:6px;padding:2px 8px;border-radius:999px;border:1px solid var\(--line\);background:transparent;color:var\(--dim\);font-size:10px;font-weight:800;line-height:1\.4;cursor:pointer\}',/);
  assert.match(source, /'\.clearwords:hover\{color:var\(--ink\);border-color:var\(--brass\)\}',/);
  assert.match(source, /'\.clearwords\[hidden\]\{display:none\}',/);
});

test('3.14.0: the clear button empties My search words and hides when empty', () => {
  assert.match(source, /clearWordsBtn\.addEventListener\('click', function \(\) \{\n\s*state\.customQueries = '';\n\s*save\(\);\n\s*render\(\);\n\s*flashStatus\('Search words cleared'\);\n\s*\}\);/);
  assert.match(source, /if \(refs\.customCount\) \{\n\s*const cw = parseCustomQueries\(state\.customQueries\)\.length;\n\s*refs\.customCount\.textContent = cw === 0 \? 'no words' : \(cw \+ \(cw === 1 \? ' word' : ' words'\)\);\n\s*if \(refs\.clearWords\) refs\.clearWords\.hidden = cw === 0;\n\s*\}\n\s*if \(refs\.wordPack\) \{\n\s*const wi = wordPackAt\(state\.customQueries\);\n\s*refs\.wordPack\.value = wi >= 0 \? String\(wi\) : 'custom';\n\s*\}\n\s*\}\);/);
  assert.match(source, /if \(refs\.customCount\) \{\n\s*const cw = parseCustomQueries\(state\.customQueries\)\.length;\n\s*refs\.customCount\.textContent = cw === 0 \? 'no words' : \(cw \+ \(cw === 1 \? ' word' : ' words'\)\);\n\s*if \(refs\.clearWords\) refs\.clearWords\.hidden = cw === 0;\n\s*\}\n\s*if \(refs\.wordPack\) \{\n\s*const wi = wordPackAt\(state\.customQueries\);\n\s*refs\.wordPack\.value = wi >= 0 \? String\(wi\) : 'custom';\n\s*\}\n\s*if \(refs\.tierCard\) \{/);
});

test('3.14.0: the diagnose box copies its text on click', () => {
  assert.match(source, /const diagBox = el\('div', \{ class: 'diagbox', hidden: true, role: 'status', 'aria-live': 'polite', text: '' \}\);\n\s*diagBox\.title = 'Click to copy';\n\s*diagBox\.addEventListener\('click', function \(\) \{\n\s*if \(!diagOpen\) return;\n\s*copyText\(diagLines\(\)\.join\('\\n'\)\)\.then\(function \(ok\) \{ flashStatus\(ok \? 'Diagnose copied' : 'Copy failed'\); \}\);\n\s*\}\);/);
  assert.match(source, /function copyText\(text\) \{/);
});

test('3.14.0: the hook payload carries tierNext and the agent exports the helpers', () => {
  assert.match(source, /tier: \(typeof tierInfo === 'function' \? tierInfo\(stats\.tier, stats\.tierLevel\) : null\),\n\s*tierNext: \(typeof tierNext === 'function' \? tierNext\(stats\.tier, stats\.month, stats\.tierLevel\) : null\),/);
  assert.match(source, /tierInfo: tierInfo,\n\s*tierNext: tierNext,\n\s*tierPerks: tierPerks,\n\s*streakRiskNote: streakRiskNote,\n\s*stampLine: stampLine,\n\s*streakBest: streakBest,\n\s*leftTodayNote: leftTodayNote,\n\s*quizNewNote: quizNewNote,\n\s*targetDoneNote: targetDoneNote,\n\s*levelUpNote: levelUpNote,\n\s*doneChime: doneChime,\n\s*chime: chime,\n\s*travelHour: travelHour,\n\s*weekSummaryNote: weekSummaryNote,\n\s*weekEndNote: weekEndNote,\n\s*summaryCardSvg: summaryCardSvg,\n\s*streakMilestone: streakMilestone,\n\s*goalNote: goalNote,\n\s*testNotify: testNotify,\n\s*runDoneText: runDoneText,/);
});

test('3.14.0: the extension version is 3.14.0 everywhere', () => {
  assert.match(ext('manifest.json'), /"version": "3\.49\.0"/);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="ver">v3\.49\.0</);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0/);
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension userscript copy is current');
});

test('3.14.0: the extension popup shows the level progress in the title', () => {
  const js = ext('popup.js');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
  assert.match(js, /const tierEl = \$\('tier'\);\n\s*if \(tierEl\) \{\n\s*const ti = st && st\.tier && st\.tier\.on \? st\.tier : null;\n\s*const tn = st && st\.tierNext && st\.tierNext\.on \? st\.tierNext : null;\n\s*const tp = st && st\.tierPerks && st\.tierPerks\.on \? st\.tierPerks : null;\n\s*const ts = st && st\.stamps && st\.stamps\.on \? st\.stamps : null;\n\s*tierEl\.hidden = !ti;\n\s*tierEl\.textContent = ti \? ti\.name : '';\n\s*if \(ti\) tierEl\.title = \(ti\.line \|\| ''\) \+ \(tn \? ' · ' \+ tn\.line : ''\) \+ \(tp \? ' · ' \+ tp\.line : ''\) \+ \(ts \? ' · ' \+ ts\.line : ''\);\n\s*\}/);
});

test('3.14.0: the docs cover 3.14.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.14.0.md'), 'utf8');
  assert.match(readme, /\*\*Level progress, clear words, test notification, copy diagnose\*\* \(3\.14\.0\)/);
  assert.match(readme, /## What 3\.14\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /tierNext\(tier, monthPoints, level\)/);
  assert.match(changelog, /TIER_NEED/);
  assert.match(changelog, /TIER_BONUS/);
  assert.match(changelog, /testNotify\(\)/);
  assert.match(safety, /## Level progress, clear words, test notification and copy diagnose/);
  assert.match(agentDoc, /## Level progress, clear words, test notification and copy diagnose \(3\.14\.0\)/);
  assert.match(agentDoc, /tierNext\(tier, monthPoints, level\)/);
  assert.match(agentDoc, /TIER_NEED = \{ 1: 500, 2: 750, 3: 0 \}/);
  assert.match(agentDoc, /TIER_BONUS = \{ 1: 60, 2: 180, 3: 420 \}/);
  assert.match(agentDoc, /testNotify\(\)/);
  assert.match(research, /# Round 3\.14\.0/);
});

test('3.14.0: the Edge gate tool covers the new checks', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /A\.tierNext\('Member', 160\)/);
  assert.match(gate, /A\.tierNext\('Silver', 600\)/);
  assert.match(gate, /A\.tierNext\('Gold', 900\)/);
  assert.match(gate, /A\.testNotify\(\)/);
  assert.match(gate, /add\('tierNext',/);
  assert.match(gate, /add\('clearWords',/);
  assert.match(gate, /add\('testNotify',/);
  assert.match(gate, /add\('diagCopy',/);
  assert.match(gate, /tnM\.line === 'Silver at 500 pts this month · 340 to go'/);
  assert.match(gate, /tnS\.line === 'Gold at 750 pts this month · 150 to go'/);
  assert.match(gate, /tnG\.line === 'Gold kept · 750 pts a month'/);
  assert.match(gate, /cwAfter\.status === 'Search words cleared'/);
  assert.match(gate, /dgStatus === 'Diagnose copied'/);
});

test('3.14.0: the popup gate tool checks the level progress in the header', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(gate, /payload\.version === '3\.49\.0'/);
  assert.match(gate, /add\('popupTierNext',/);
  assert.match(gate, /ptn\.tierTitle === '15 pts\/day from searches · Silver at 500 pts this month · 340 to go'/);
});

test('3.14.0: the render tool covers the new case', () => {
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /Rewards Automator v3\\\.49\\\.0/);
  assert.match(render, /panel-level-progress-advanced-1440x900\.png/);
  assert.match(render, /panel-clear-words-advanced-1440x900\.png/);
  assert.match(render, /result\.levelProgress = \{/);
  assert.match(render, /result\.levelProgress\.advanced\.tierNextText === 'Gold at 750 pts this month · 150 to go' && result\.levelProgress\.advanced\.tierPerksShown === true && result\.levelProgress\.advanced\.tierPerksText === 'monthly bonus \+180 pts · level-up activities 1\/2'/);
  assert.match(render, /result\.levelProgress\.cleared\.status === 'Search words cleared'/);
  assert.match(render, /result\.levelProgress\.diag\.status === 'Diagnose copied'/);
  assert.match(render, /result\.levelProgress\.info\.m\.line === 'Silver at 500 pts this month · 340 to go'/);
});

test('3.14.0: the package covers 3.14.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.14.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.13.0.zip')), false, 'the old zip is gone');
});

test('3.14.0: the what\'s new note stays short', () => {
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});

test('3.14.0: the render tool reads the copy and paste flashes with a MutationObserver', () => {
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(render, /const copied = await page\.evaluate\(\(\) => new Promise\(\(resolve\) => \{\n\s*const sh = document\.querySelector\('#ra-host'\)\.shadowRoot;\n\s*const st = sh\.querySelector\('\.status'\);\n\s*const b = sh\.querySelector\('\.copysettings'\);\n\s*let done = false;\n\s*const obs = new MutationObserver\(\(\) => \{\n\s*const t = st\.textContent;\n\s*if \(!done && \(t === 'Settings copied' \|\| t === 'Copy failed'\)\) \{ done = true; obs\.disconnect\(\); resolve\(t\); \}\n\s*\}\);\n\s*obs\.observe\(st, \{ childList: true, characterData: true, subtree: true \}\);\n\s*if \(b\) b\.click\(\);\n\s*setTimeout\(\(\) => \{ if \(!done\) \{ done = true; obs\.disconnect\(\); resolve\(st\.textContent\); \} \}, 3000\);\n\s*\}\)\);/);
  assert.match(render, /const restored = await page\.evaluate\(\(\) => new Promise\(\(resolve\) => \{/);
  assert.match(render, /t === 'Settings restored' \|\| t === 'Clipboard blocked' \|\| t === 'Not rewards-automator settings'/);
  assert.match(render, /result\.snoozeWeekly\.backup\.copied === 'Settings copied' && result\.snoozeWeekly\.backup\.restored === 'Settings restored'/);
});

test('3.14.0: the Daily set visit waits while the payload pass is posting the cards', async () => {
  assert.match(source, /let rscTriedAt = 0;\n    \/\/ 3\.14\.0: while the payload pass is posting the Daily set cards, the visit\n    \/\/ path waits: a visit would navigate away and lose the answer\.\n    let rscDailyBusy = 0;/);
  assert.match(source, /rscDailyBusy = t \+ 15000;\n        try \{\n            completeDailySetRsc\(window\)\.then\(function \(\) \{ rscDailyBusy = 0; \}, function \(\) \{ rscDailyBusy = 0; \}\);\n        \} catch \(e\) \{ rscDailyBusy = 0; \}/);
  assert.match(source, /if \(typeof rscDailyBusy === 'number' && rscDailyBusy && now < rscDailyBusy\) \{ render\(\); return true; \}\n        if \(!ds\.nextClickAt\) \{/);
  const fn = source.match(/function maybeCompleteDailySetRsc\(now\) \{[\s\S]*?\n    \}/)[0];
  let resolveIt = null;
  const make = (complete) => new Function('window', 'complete', [
    'let rscTriedAt = 0;',
    'let rscDailyBusy = 0;',
    'const agentVia = () => "";',
    'const completeDailySetRsc = complete;',
    fn,
    'return { run: maybeCompleteDailySetRsc, busy: () => rscDailyBusy };'
  ].join('\n'))(null, complete);
  const lib = make(() => new Promise((res) => { resolveIt = res; }));
  lib.run(50000);
  assert.equal(lib.busy(), 65000, 'the busy window is 15 s');
  lib.run(60000);
  assert.equal(lib.busy(), 65000, 'a second call keeps the window');
  resolveIt();
  await new Promise((r) => setImmediate(r));
  assert.equal(lib.busy(), 0, 'the window clears when the pass settles');
  const bad = make(() => Promise.reject(new Error('offline')));
  bad.run(50000);
  await new Promise((r) => setImmediate(r));
  assert.equal(bad.busy(), 0, 'the window clears when the pass fails');
});
