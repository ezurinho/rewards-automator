'use strict';

// 3.13.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) WORD_PACKS: 6 packs of 8 words;
// 3) wordPackWords and wordPackAt;
// 4) tierInfo: the 2026 caps and the coupon;
// 5) runDoneText: the searches and today's points;
// 6) the panel has the word count, the word pack select and the level card;
// 7) the word count updates as you type;
// 8) the level card hides in Simple and when the level is off;
// 9) the finish notification uses runDoneText;
// 10) the hook payload carries tier and the agent exports the helpers;
// 11) the extension version is 3.13.0 everywhere;
// 12) the extension popup shows the level in the header;
// 13) the docs cover 3.13.0;
// 14) the Edge gate tool covers the new checks;
// 15) the popup gate tool checks the level in the header;
// 16) the render tool covers the new case;
// 17) the package covers 3.13.0.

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

function packLib() {
  const packs = source.match(/const WORD_PACKS = \[[\s\S]*?\n    \];/);
  assert.ok(packs, 'WORD_PACKS is in the userscript');
  const body = [
    packs[0],
    extractFn('wordPackWords'),
    extractFn('wordPackAt'),
    'return { WORD_PACKS, wordPackWords, wordPackAt };'
  ].join('\n');
  return new Function(body)();
}

function tierLib() {
  const caps = source.match(/const TIER_CAPS = \{[^}]*\};/);
  const coupon = source.match(/const TIER_COUPON = \{[^}]*\};/);
  assert.ok(caps, 'TIER_CAPS is in the userscript');
  assert.ok(coupon, 'TIER_COUPON is in the userscript');
  const body = [
    caps[0],
    coupon[0],
    extractFn('tierOf'),
    extractFn('tierInfo'),
    'return { TIER_CAPS, TIER_COUPON, tierOf, tierInfo };'
  ].join('\n');
  return new Function(body)();
}

function doneLib() {
  const body = [
    extractFn('fmtPts'),
    extractFn('runDoneText'),
    'return { fmtPts, runDoneText };'
  ].join('\n');
  return new Function(body)();
}

test('3.13.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.equal(whats[1].text, 'repo agent: observe, decide, act, learn');
  assert.equal(whats[2].text, 'goal milestones, copy sources, small fixes');
});

test('3.13.0: WORD_PACKS: 6 packs of 8 words', () => {
  const lib = packLib();
  assert.equal(lib.WORD_PACKS.length, 6);
  assert.deepEqual(lib.WORD_PACKS.map((p) => p[0]), ['food', 'travel', 'tech', 'sports', 'movies', 'nature']);
  assert.deepEqual(lib.WORD_PACKS.map((p) => p[1]), ['Food', 'Travel', 'Tech', 'Sports', 'Movies', 'Nature']);
  lib.WORD_PACKS.forEach((p) => {
    const words = p[2].split(', ');
    assert.equal(words.length, 8, p[0] + ' has 8 words');
    assert.equal(new Set(words.map((w) => w.toLowerCase())).size, 8, p[0] + ' has no repeats');
    words.forEach((w) => assert.match(w, /^[a-z0-9 ]+$/, p[0] + ' word is plain lowercase: ' + w));
  });
  assert.equal(lib.WORD_PACKS[0][2], 'pasta recipes, street food, coffee beans, quick dinner, chocolate cake, sushi near me, taco recipe, breakfast ideas');
  assert.equal(lib.WORD_PACKS[1][2], 'cheap flights, beach towns, road trip ideas, train travel, city guide, packing list, national parks, island hopping');
  assert.equal(lib.WORD_PACKS[5][2], 'hiking trails, bird watching, garden ideas, house plants, weather forecast, mountain views, ocean facts, wildlife photos');
});

test('3.13.0: wordPackWords and wordPackAt', () => {
  const lib = packLib();
  assert.equal(lib.wordPackWords(0), lib.WORD_PACKS[0][2]);
  assert.equal(lib.wordPackWords(1), lib.WORD_PACKS[1][2]);
  assert.equal(lib.wordPackWords('2'), lib.WORD_PACKS[2][2], 'number strings count');
  assert.equal(lib.wordPackWords(5), lib.WORD_PACKS[5][2]);
  assert.equal(lib.wordPackWords(6), '');
  assert.equal(lib.wordPackWords(-1), '');
  assert.equal(lib.wordPackWords(null), '');
  assert.equal(lib.wordPackWords(undefined), '');
  assert.equal(lib.wordPackWords('x'), '');
  assert.equal(lib.wordPackAt(lib.WORD_PACKS[0][2]), 0);
  assert.equal(lib.wordPackAt(lib.WORD_PACKS[3][2]), 3);
  assert.equal(lib.wordPackAt('  ' + lib.WORD_PACKS[1][2].toUpperCase().replace(/, /g, ' ,  ') + ' '), 1, 'any case and spacing');
  assert.equal(lib.wordPackAt(lib.WORD_PACKS[2][2].replace(/, /g, '; ')), 2, 'semicolons split too');
  assert.equal(lib.wordPackAt(lib.WORD_PACKS[4][2].replace(/, /g, '\n')), 4, 'new lines split too');
  assert.equal(lib.wordPackAt('recipes, football, python'), -1);
  assert.equal(lib.wordPackAt('pasta recipes'), -1, 'a part of a pack is not the pack');
  assert.equal(lib.wordPackAt(''), -1);
  assert.equal(lib.wordPackAt(null), -1);
  assert.equal(lib.wordPackAt(undefined), -1);
});

test('3.13.0: tierInfo: the 2026 caps and the coupon', () => {
  const lib = tierLib();
  assert.deepEqual(lib.TIER_CAPS, { 1: 15, 2: 30, 3: 60 });
  assert.deepEqual(lib.TIER_COUPON, { 1: 0, 2: 100, 3: 200 });
  assert.deepEqual(lib.tierInfo('Gold'), { on: true, name: 'Gold', level: 3, cap: 60, coupon: 200, line: '60 pts/day from searches · coupon 200 pts off one reward this month' });
  assert.deepEqual(lib.tierInfo('Silver'), { on: true, name: 'Silver', level: 2, cap: 30, coupon: 100, line: '30 pts/day from searches · coupon 100 pts off one reward this month' });
  assert.deepEqual(lib.tierInfo('Member'), { on: true, name: 'Member', level: 1, cap: 15, coupon: 0, line: '15 pts/day from searches' });
  assert.equal(lib.tierInfo('gold').name, 'Gold', 'any case');
  assert.equal(lib.tierInfo('newLevel3').name, 'Gold');
  assert.equal(lib.tierInfo('', 3).name, 'Gold', 'the level number works too');
  assert.equal(lib.tierInfo(null, 2).name, 'Silver');
  assert.equal(lib.tierInfo(null, 1).name, 'Member');
  assert.equal(lib.tierInfo('Gold', 1).name, 'Gold', 'the tier name wins over the number');
  assert.deepEqual(lib.tierInfo(null), { on: false, name: '', level: 0, cap: 0, coupon: 0, line: '' });
  assert.equal(lib.tierInfo('').on, false);
  assert.equal(lib.tierInfo('junk').on, false);
  assert.equal(lib.tierInfo(undefined).on, false);
  assert.equal(lib.tierInfo(null, 9).on, false);
  assert.match(source, /\/\/ 3\.13\.0: the 2026 status levels: Member 15, Silver 30, Gold 60 points a day\n\s*\/\/ from searches \(Microsoft Rewards status levels page\)\.\n\s*const TIER_CAPS = \{ 1: 15, 2: 30, 3: 60 \};/);
});

test('3.13.0: runDoneText: the searches and today\'s points', () => {
  const lib = doneLib();
  assert.equal(lib.runDoneText(5, 5, 120), 'Run finished: 5/5 searches · +120 pts today.');
  assert.equal(lib.runDoneText(3, 5, 1234), 'Run finished: 3/5 searches · +1,234 pts today.');
  assert.equal(lib.runDoneText(5, 5, null), 'Run finished: 5/5 searches.');
  assert.equal(lib.runDoneText(5, 5, 0), 'Run finished: 5/5 searches.');
  assert.equal(lib.runDoneText(5, 5, -10), 'Run finished: 5/5 searches.');
  assert.equal(lib.runDoneText(5, 5, 'abc'), 'Run finished: 5/5 searches.');
  assert.equal(lib.runDoneText(5, 5, '120'), 'Run finished: 5/5 searches · +120 pts today.', 'number strings count');
  assert.equal(lib.runDoneText(0, 0, 0), 'Run finished: 0/0 searches.');
  assert.equal(lib.runDoneText('x', null, 'abc'), 'Run finished: 0/0 searches.');
  assert.equal(lib.runDoneText(-2, -3, 50), 'Run finished: 0/0 searches · +50 pts today.');
  assert.equal(lib.runDoneText(5, 5, 119.6), 'Run finished: 5/5 searches · +120 pts today.', 'points round');
});

test('3.13.0: the panel has the word count, the word pack select and the level card', () => {
  assert.match(source, /const customCount = el\('span', \{ class: 'customq-count', text: '' \}\);/);
  assert.match(source, /const wordPackSel = el\('select', \{ class: 'wordpack', 'aria-label': 'Word pack', title: 'Fill the field with a pack of search words' \},\n\s*el\('option', \{ value: 'custom', text: 'custom' \}\),\n\s*WORD_PACKS\.map\(function \(p, i\) \{ return el\('option', \{ value: String\(i\), text: p\[1\] \}\); \}\)\);/);
  assert.match(source, /const customField = el\('div', \{ class: 'field custom' \}, el\('label', \{\}, icon\('globe', 13\), el\('span', \{ text: 'My search words' \}\), customCount, clearWordsBtn\), customInput, wordPackSel\);/);
  assert.match(source, /const tierName = el\('span', \{ class: 'tier-name', text: '' \}\);\n\s*const tierLine = el\('div', \{ class: 'tier-line', text: '' \}\);\n\s*const tierNextLine = el\('div', \{ class: 'tier-next', text: '' \}\);\n\s*const tierPerksLine = el\('div', \{ class: 'tier-perks', text: '' \}\);\n\s*const tierStampsLine = el\('div', \{ class: 'tier-stamps', text: '' \}\);\n\s*const tierCard = el\('section', \{ class: 'tiercard', hidden: true, 'aria-label': 'Your level' \},\n\s*el\('div', \{ class: 'tier-head' \}, el\('span', \{ class: 'tier-title', text: 'Your level' \}\), tierName\),\n\s*tierLine, tierNextLine, tierPerksLine, tierStampsLine\);/);
  assert.match(source, /card\.insertBefore\(tierCard, valueHead\);/);
  assert.match(source, /refs\.customQueries = customInput;\n\s*refs\.customCount = customCount;\n\s*refs\.clearWords = clearWordsBtn;\n\s*refs\.wordPack = wordPackSel;\n\s*refs\.tierCard = tierCard;\n\s*refs\.tierName = tierName;\n\s*refs\.tierLine = tierLine;/);
  assert.match(source, /wordPackSel\.addEventListener\('change', function \(\) \{\n\s*if \(wordPackSel\.value === 'custom'\) return;\n\s*const words = wordPackWords\(Number\(wordPackSel\.value\)\);\n\s*if \(!words\) return;\n\s*state\.customQueries = words;\n\s*save\(\);\n\s*render\(\);\n\s*flashStatus\('Word pack added'\);\n\s*\}\);/);
  assert.match(source, /if \(refs\.customCount\) \{\n\s*const cw = parseCustomQueries\(state\.customQueries\)\.length;\n\s*refs\.customCount\.textContent = cw === 0 \? 'no words' : \(cw \+ \(cw === 1 \? ' word' : ' words'\)\);\n\s*if \(refs\.clearWords\) refs\.clearWords\.hidden = cw === 0;\n\s*\}\n\s*if \(refs\.wordPack\) \{\n\s*const wi = wordPackAt\(state\.customQueries\);\n\s*refs\.wordPack\.value = wi >= 0 \? String\(wi\) : 'custom';\n\s*\}\n\s*if \(refs\.tierCard\) \{\n\s*const ti = tierInfo\(stats\.tier, stats\.tierLevel\);\n\s*refs\.tierCard\.hidden = !ti\.on;\n\s*if \(ti\.on\) \{\n\s*refs\.tierName\.textContent = ti\.name;\n\s*refs\.tierLine\.textContent = ti\.line;\n\s*refs\.tierCard\.setAttribute\('data-level', String\(ti\.level\)\);\n\s*const tn = tierNext\(stats\.tier, stats\.month, stats\.tierLevel\);\n\s*if \(refs\.tierNext\) refs\.tierNext\.textContent = tn\.on \? tn\.line : '';\n\s*const tp = tierPerks\(stats\.tier, stats\.tierLevel, stats\.monthlyBonuses\);\n\s*if \(refs\.tierPerks\) refs\.tierPerks\.textContent = tp\.on \? tp\.line : '';\n\s*const ts = stampLine\(stats\.stamps\);\n\s*if \(refs\.tierStamps\) refs\.tierStamps\.textContent = ts\.on \? ts\.line : '';\n\s*\}\n\s*\}/);
  assert.match(source, /'\.customq-count\{margin-left:auto;font-size:10px;font-weight:700;color:var\(--dim\);white-space:nowrap\}',/);
  assert.match(source, /'\.wordpack\{width:100%;padding:8px 10px;border-radius:10px;border:1px solid var\(--line\);background:color-mix\(in srgb,var\(--panel\) 70%,transparent\);color:var\(--ink\);font-size:12px;font-weight:700;cursor:pointer;outline:none;transition:border-color \.16s ease,box-shadow \.16s ease\}',/);
  assert.match(source, /'\.wordpack:focus\{border-color:var\(--brass\);box-shadow:0 0 0 3px color-mix\(in srgb,var\(--brass\) 16%,transparent\)\}',/);
  assert.match(source, /'\.tiercard\{margin:10px 14px 0;padding:10px 12px;border:1px solid var\(--line\);border-radius:14px;background:color-mix\(in srgb,var\(--panel\) 70%,transparent\)\}',/);
  assert.match(source, /'\.tier-head\{display:flex;align-items:center;gap:8px\}',/);
  assert.match(source, /'\.tier-title\{flex:1;min-width:0;font-size:10\.5px;font-weight:800;letter-spacing:\.08em;text-transform:uppercase;color:var\(--dim\)\}',/);
  assert.match(source, /'\.tier-name\{font:800 12px\/1\.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var\(--brass\)\}',/);
  assert.match(source, /'\.tier-line\{margin-top:4px;font-size:11px;font-weight:700;line-height:1\.35;color:var\(--dim\);text-wrap:pretty\}',/);
});

test('3.13.0: the word count updates as you type', () => {
  assert.match(source, /customInput\.addEventListener\('input', function \(\) \{\n\s*state\.customQueries = String\(customInput\.value \|\| ''\)\.slice\(0, 300\);\n\s*save\(\);\n\s*if \(refs\.customCount\) \{\n\s*const cw = parseCustomQueries\(state\.customQueries\)\.length;\n\s*refs\.customCount\.textContent = cw === 0 \? 'no words' : \(cw \+ \(cw === 1 \? ' word' : ' words'\)\);\n\s*if \(refs\.clearWords\) refs\.clearWords\.hidden = cw === 0;\n\s*\}\n\s*if \(refs\.wordPack\) \{\n\s*const wi = wordPackAt\(state\.customQueries\);\n\s*refs\.wordPack\.value = wi >= 0 \? String\(wi\) : 'custom';\n\s*\}\n\s*\}\);/);
  const lib = new Function(extractFn('parseCustomQueries') + '\nreturn parseCustomQueries;')();
  const count = (t) => { const cw = lib(t).length; return cw === 0 ? 'no words' : (cw + (cw === 1 ? ' word' : ' words')); };
  assert.equal(count(''), 'no words');
  assert.equal(count(' , '), 'no words');
  assert.equal(count('alpha'), '1 word');
  assert.equal(count('alpha, beta'), '2 words');
  assert.equal(count('recipes, football, python'), '3 words');
  assert.equal(count('a, b, c, d, e, f, g, h'), '8 words');
});

test('3.13.0: the level card hides in Simple and when the level is off', () => {
  assert.match(source, /'\.tiercard\[hidden\]\{display:none\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.tiercard\{display:none\}',/);
  assert.match(source, /refs\.tierCard\.hidden = !ti\.on;/);
  assert.match(source, /if \(ti\.on\) \{\n\s*refs\.tierName\.textContent = ti\.name;/);
  const lib = tierLib();
  assert.equal(lib.tierInfo(null).on, false, 'no level: the card stays hidden');
  assert.equal(lib.tierInfo('Gold').on, true, 'Gold: the card shows in Advanced');
});

test('3.13.0: the finish notification uses runDoneText', () => {
  assert.match(source, /notify\('Rewards Automator', runDoneText\(totalDone\(\), totalPlanned\(\), stats\.today\)\);/);
  assert.doesNotMatch(source, /notify\('Rewards Automator', 'Run finished: ' \+ totalDone\(\) \+ '\/' \+ totalPlanned\(\) \+ ' searches\.'\);/);
});

test('3.13.0: the hook payload carries tier and the agent exports the helpers', () => {
  assert.match(source, /tier: \(typeof tierInfo === 'function' \? tierInfo\(stats\.tier, stats\.tierLevel\) : null\),/);
  assert.match(source, /parseCustomQueries: parseCustomQueries,\n\s*WORD_PACKS: WORD_PACKS,\n\s*wordPackWords: wordPackWords,\n\s*wordPackAt: wordPackAt,\n\s*tierInfo: tierInfo,\n\s*tierNext: tierNext,\n\s*tierPerks: tierPerks,\n\s*streakRiskNote: streakRiskNote,\n\s*stampLine: stampLine,\n\s*streakBest: streakBest,\n\s*leftTodayNote: leftTodayNote,\n\s*quizNewNote: quizNewNote,\n\s*targetDoneNote: targetDoneNote,\n\s*levelUpNote: levelUpNote,\n\s*doneChime: doneChime,\n\s*chime: chime,\n\s*travelHour: travelHour,\n\s*weekSummaryNote: weekSummaryNote,\n\s*weekEndNote: weekEndNote,\n\s*summaryCardSvg: summaryCardSvg,\n\s*streakMilestone: streakMilestone,\n\s*goalNote: goalNote,\n\s*testNotify: testNotify,\n\s*runDoneText: runDoneText,/);
});

test('3.13.0: the extension version is 3.13.0 everywhere', () => {
  assert.match(ext('manifest.json'), /"version": "3\.49\.0"/);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="ver">v3\.49\.0</);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0/);
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension userscript copy is current');
});

test('3.13.0: the extension popup shows the level in the header', () => {
  const js = ext('popup.js');
  const html = ext('popup.html');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
  assert.match(js, /const tierEl = \$\('tier'\);\n\s*if \(tierEl\) \{\n\s*const ti = st && st\.tier && st\.tier\.on \? st\.tier : null;\n\s*const tn = st && st\.tierNext && st\.tierNext\.on \? st\.tierNext : null;\n\s*const tp = st && st\.tierPerks && st\.tierPerks\.on \? st\.tierPerks : null;\n\s*const ts = st && st\.stamps && st\.stamps\.on \? st\.stamps : null;\n\s*tierEl\.hidden = !ti;\n\s*tierEl\.textContent = ti \? ti\.name : '';\n\s*if \(ti\) tierEl\.title = \(ti\.line \|\| ''\) \+ \(tn \? ' · ' \+ tn\.line : ''\) \+ \(tp \? ' · ' \+ tp\.line : ''\) \+ \(ts \? ' · ' \+ ts\.line : ''\);\n\s*\}/);
  assert.match(html, /<span class="sub" id="tier" hidden><\/span>/);
});

test('3.13.0: the docs cover 3.13.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.13.0.md'), 'utf8');
  assert.match(readme, /\*\*Word packs, your level, run done note\*\* \(3\.13\.0\)/);
  assert.match(readme, /## What 3\.13\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /WORD_PACKS/);
  assert.match(changelog, /wordPackWords\(i\)/);
  assert.match(changelog, /wordPackAt\(text\)/);
  assert.match(changelog, /tierInfo\(tier, level\)/);
  assert.match(changelog, /runDoneText\(done, planned, today\)/);
  assert.match(safety, /## Word packs, your level and the run done note/);
  assert.match(agentDoc, /## Word packs, your level and the run done note \(3\.13\.0\)/);
  assert.match(agentDoc, /WORD_PACKS/);
  assert.match(agentDoc, /wordPackWords\(i\)/);
  assert.match(agentDoc, /wordPackAt\(text\)/);
  assert.match(agentDoc, /tierInfo\(tier, level\)/);
  assert.match(agentDoc, /runDoneText\(done, planned, today\)/);
  assert.match(research, /# Round 3\.13\.0/);
});

test('3.13.0: the Edge gate tool covers the new checks', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /A\.WORD_PACKS/);
  assert.match(gate, /A\.wordPackWords\(0\)/);
  assert.match(gate, /A\.wordPackAt\(/);
  assert.match(gate, /A\.tierInfo\('Gold'\)/);
  assert.match(gate, /A\.runDoneText\(5, 5, 120\)/);
  assert.match(gate, /add\('wordPacks',/);
  assert.match(gate, /add\('tierInfo',/);
  assert.match(gate, /add\('runDoneText',/);
  assert.match(gate, /wpList === 'food:Food\|travel:Travel\|tech:Tech\|sports:Sports\|movies:Movies\|nature:Nature'/);
  assert.match(gate, /wpBefore\.opts\.join\('\|'\) === 'custom\|Food\|Travel\|Tech\|Sports\|Movies\|Nature'/);
  assert.match(gate, /tiGold\.line === '60 pts\/day from searches · coupon 200 pts off one reward this month'/);
  assert.match(gate, /rd1 === 'Run finished: 5\/5 searches · \+120 pts today\.'/);
});

test('3.13.0: the popup gate tool checks the level in the header', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(gate, /payload\.version === '3\.49\.0'/);
  assert.match(gate, /payload\.tier\.on === false/);
  assert.match(gate, /tierShown: shown\('tier'\)/);
  assert.match(gate, /add\('popupTier',/);
  assert.match(gate, /ptr\.tier === 'Gold'/);
  assert.match(gate, /ptr\.tierTitle === '60 pts\/day from searches · coupon 200 pts off one reward this month'/);
});

test('3.13.0: the render tool covers the new case', () => {
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /Rewards Automator v3\\\.49\\\.0/);
  assert.match(render, /panel-level-advanced-1440x900\.png/);
  assert.match(render, /panel-word-packs-advanced-1440x900\.png/);
  assert.match(render, /result\.wordPacksLevel = \{/);
  assert.match(render, /result\.wordPacksLevel\.advanced\.tierLine === '60 pts\/day from searches · coupon 200 pts off one reward this month'/);
  assert.match(render, /result\.wordPacksLevel\.advanced\.wordPackOptions\.join\('\|'\) === 'custom\|Food\|Travel\|Tech\|Sports\|Movies\|Nature'/);
  assert.match(render, /result\.wordPacksLevel\.pack\.status === 'Word pack added'/);
  assert.match(render, /result\.wordPacksLevel\.simpleGold\.tierCardShown === false/);
});

test('3.13.0: the package covers 3.13.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.13.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.12.0.zip')), false, 'the old zip is gone');
});
