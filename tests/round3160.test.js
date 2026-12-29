'use strict';

// 3.16.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the userscript pushes today's points to the extension icon;
// 3) the shim sends the ra-badge message;
// 4) the popup pushes the badge after each status read;
// 5) paintBadge: suspended, update, points, paused and empty;
// 6) setBadgeStatus: today, the daily set, the streak and the icon tooltip;
// 7) refreshBadge: the alarm, the bing tab load and install/startup;
// 8) the background takes the ra-badge message;
// 9) the icon menu: the items, the click and the command;
// 10) the manifest adds the contextMenus permission;
// 11) the extension version is 3.39.0 everywhere;
// 12) the extension popup shows the 3.39.0 what's new;
// 13) the docs cover 3.39.0;
// 14) the Edge gate tool covers the new check;
// 15) the popup gate tool checks the badge push;
// 16) the render tool moves the version pins;
// 17) the package covers 3.39.0;
// 18) the what's new note stays short.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

test('3.16.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.equal(whats.length, 3);
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
});

test('3.16.0: the userscript pushes today\'s points to the extension icon', () => {
  assert.match(source, /let extBadgeKey = '';\n\s*function pushExtBadge\(\) \{\n\s*if \(typeof window === 'undefined' \|\| !window\.__RA_EXT__ \|\| typeof window\.__RA_EXT_BADGE__ !== 'function'\) return;\n\s*if \(stats\.today == null\) return;/);
  assert.match(source, /const b = \{\n\s*today: Number\(stats\.today\) \|\| 0,\n\s*dailySetDone: stats\.dailySetDone != null \? Number\(stats\.dailySetDone\) : null,\n\s*dailySetMax: stats\.dailySetMax != null \? Number\(stats\.dailySetMax\) : null,\n\s*streak: stats\.streak != null \? Number\(stats\.streak\) : null,\n\s*autoPaused: !!state\.autoPaused,\n\s*planLeft: \(typeof todayPlan === 'function' \? todayPlan\(stats, null\)\.left : null\)\n\s*\};/);
  assert.match(source, /const key = \[b\.today, b\.dailySetDone, b\.dailySetMax, b\.streak, b\.autoPaused \? 1 : 0, b\.planLeft\]\.join\('\|'\);\n\s*if \(key === extBadgeKey\) return;\n\s*extBadgeKey = key;\n\s*try \{ window\.__RA_EXT_BADGE__\(b\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
  assert.match(source, /statusEl\.setAttribute\('data-tone', tone\);\n\s*pushExtBadge\(\);\n\s*\}/);
});

test('3.16.0: the shim sends the ra-badge message', () => {
  const shim = ext('shim.js');
  assert.match(shim, /globalThis\.__RA_EXT_BADGE__ = function \(st\) \{\n\s*try \{ chrome\.runtime\.sendMessage\(\{ t: 'ra-badge', status: st \}\)\.catch\(function \(\) \{ \/\* ignore \*\/ \}\); \} catch \(e\) \{ \/\* ignore \*\/ \}\n\s*\};/);
});

test('3.16.0: the popup pushes the badge after each status read', () => {
  const js = ext('popup.js');
  assert.match(js, /let badgeKey = '';\nfunction pushBadge\(\) \{\n  const st = status;\n  if \(!st \|\| st\.today == null \|\| !tab \|\| !injected\) return;\n  const b = \{ today: st\.today, dailySetDone: st\.dailySetDone, dailySetMax: st\.dailySetMax, streak: st\.streak, autoPaused: !!st\.autoPaused, planLeft: st\.plan && typeof st\.plan\.left === 'number' \? st\.plan\.left : null \};/);
  assert.match(js, /const key = \[b\.today, b\.dailySetDone, b\.dailySetMax, b\.streak, b\.autoPaused \? 1 : 0, b\.planLeft\]\.join\('\|'\);\n  if \(key === badgeKey\) return;\n  badgeKey = key;\n  bg\(\{ t: 'ra-badge', status: b \}\);/);
  assert.match(js, /suspended = !!\(sus && sus\.suspended\) \|\| !!\(status && status\.suspended\);\n  paint\(\);\n  pushBadge\(\);/);
});

test('3.16.0: paintBadge: suspended, update, points, paused and empty', () => {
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
  assert.deepEqual(run(true, true, 120, false), { text: '!', color: '#ef7b6b' });
  assert.deepEqual(run(false, true, 120, false), { text: '1', color: '#e9b04a' });
  assert.deepEqual(run(false, false, 120, false), { text: '120', color: '#e9b04a' });
  assert.deepEqual(run(false, false, 120, true), { text: '120', color: '#6f7787' });
  assert.deepEqual(run(false, false, 120, false, true), { text: '120', color: '#5fd08a' });
  assert.deepEqual(run(false, false, 0, false, true), { text: '', color: null });
  assert.deepEqual(run(false, false, 0, false), { text: '', color: null });
  assert.deepEqual(run(false, false, null, false), { text: '', color: null });
  assert.deepEqual(run(false, false, 123456, false), { text: '9999', color: '#e9b04a' });
  assert.match(bg, /const BADGE_ALARM = 'ra-badge';/);
  assert.match(bg, /const BADGE_COLOR = '#e9b04a';/);
  assert.match(bg, /const BADGE_PAUSED_COLOR = '#6f7787';/);
});

test('3.16.0: setBadgeStatus: today, the daily set, the streak and the icon tooltip', () => {
  const bg = ext('background.js');
  assert.match(bg, /function setBadgeStatus\(st\) \{\n\s*if \(!st \|\| st\.today == null\) return;\n\s*const n = Math\.max\(0, Math\.floor\(Number\(st\.today\) \|\| 0\)\);\n\s*badgeToday = n;\n\s*badgePaused = !!\(st\.paused \|\| st\.autoPaused\);\n\s*badgeDone = n > 0 && st\.planLeft === 0;\n\s*paintBadge\(\);/);
  assert.match(bg, /const bits = \['today ' \+ n \+ ' pts'\];/);
  assert.match(bg, /if \(st\.dailySetDone != null && st\.dailySetMax != null\) bits\.push\('daily set ' \+ Number\(st\.dailySetDone\) \+ '\/' \+ Number\(st\.dailySetMax\)\);/);
  assert.match(bg, /if \(st\.streak != null\) bits\.push\('streak ' \+ Number\(st\.streak\) \+ ' days'\);/);
  assert.match(bg, /chrome\.action\.setTitle\(\{ title: 'Rewards Automator — ' \+ bits\.join\(' · '\) \}\);/);
});

test('3.16.0: refreshBadge: the alarm, the bing tab load and install/startup', () => {
  const bg = ext('background.js');
  assert.match(bg, /function refreshBadge\(\) \{\n\s*if \(suspendedFlag\) \{ paintBadge\(\); return Promise\.resolve\(false\); \}\n\s*return bingTabs\(\)\.then\(function \(tabs\) \{\n\s*return Promise\.all\(tabs\.map\(function \(t\) \{ return tabStatus\(t\.id\); \}\)\);/);
  assert.match(bg, /const st = \(all \|\| \[\]\)\.find\(function \(s\) \{ return s && s\.today != null; \}\);\n\s*if \(st\) setBadgeStatus\(st\);/);
  assert.match(bg, /chrome\.tabs\.sendMessage\(tabId, \{ t: 'ra-status' \}, function \(res\) \{\n\s*if \(chrome\.runtime\.lastError\) \{ resolve\(null\); return; \}\n\s*resolve\(res && res\.ok \? res\.status : null\);/);
  assert.match(bg, /if \(info && info\.status === 'complete' && \/\^https:\\\/\\\/\(\[a-z0-9-\]\+\\\.\)\?bing\\\.com\\\/\/i\.test\(String\(url\)\)\) refreshBadge\(\);/);
  assert.match(bg, /chrome\.alarms\.create\(BADGE_ALARM, \{ periodInMinutes: 5 \}\)/);
  assert.match(bg, /if \(alarm && alarm\.name === BADGE_ALARM\) refreshBadge\(\);/);
});

test('3.16.0: the background takes the ra-badge message', () => {
  const bg = ext('background.js');
  assert.match(bg, /if \(m\.t === 'ra-badge'\) \{\n\s*if \(m\.status && typeof m\.status === 'object'\) setBadgeStatus\(m\.status\);\n\s*send\(\{ ok: true \}\);\n\s*return true;\n\s*\}/);
  assert.match(bg, /updateNewer = out\.state === 'newer';\n\s*paintBadge\(\);\n\s*return out;/);
  assert.match(bg, /suspendedFlag = true;\n\s*const rec = \{ at: Date\.now\(\), where: String\(where \|\| 'page'\) \};/);
  assert.match(bg, /chrome\.action\.setTitle\(\{ title: 'Account suspended — automation stopped' \}\); \} catch \(e\) \{ \/\* ignore \*\/ \}\n\s*paintBadge\(\);/);
});

test('3.16.0: the icon menu: the items, the click and the command', () => {
  const bg = ext('background.js');
  assert.match(bg, /const MENU_ITEMS = \[\n\s*\['ra-start', 'Start', 'start'\],\n\s*\['ra-stop', 'Stop', 'stop'\],\n\s*\['ra-daily', 'Daily tasks', 'daily'\],\n\s*\['ra-pause-hour', 'Pause 1 hour', 'snooze'\],\n\s*\['ra-pause-tomorrow', 'Pause until tomorrow', 'tomorrow'\]\n\];/);
  assert.match(bg, /function installMenu\(\) \{\n\s*try \{\n\s*chrome\.contextMenus\.removeAll\(function \(\) \{\n\s*MENU_ITEMS\.forEach\(function \(it\) \{\n\s*try \{ chrome\.contextMenus\.create\(\{ id: it\[0\], title: it\[1\], contexts: \['action'\] \}\); \} catch \(e\) \{ \/\* ignore \*\/ \}/);
  assert.match(bg, /function sendCommand\(cmd\) \{/);
  assert.match(bg, /chrome\.tabs\.sendMessage\(t\.id, \{ t: 'ra-cmd', cmd: cmd \}, function \(res\)/);
  assert.match(bg, /chrome\.contextMenus\.onClicked\.addListener\(function \(info\) \{\n\s*const it = MENU_ITEMS\.find\(function \(x\) \{ return x\[0\] === \(info && info\.menuItemId\); \}\);\n\s*if \(it\) sendCommand\(it\[2\]\);/);
  assert.match(bg, /installMenu\(\);\n\s*checkUpdate\(false\);/);
});

test('3.16.0: the manifest adds the contextMenus permission', () => {
  const man = ext('manifest.json');
  assert.match(man, /"alarms",\n    "notifications",\n    "contextMenus",/);
  assert.match(man, /"version": "3\.49\.0"/);
});

test('3.16.0: the extension version is 3.39.0 everywhere', () => {
  assert.match(ext('manifest.json'), /"version": "3\.49\.0"/);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="ver">v3\.49\.0</);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0/);
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension userscript copy is current');
});

test('3.16.0: the extension popup shows the 3.39.0 what\'s new', () => {
  const js = ext('popup.js');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
});

test('3.16.0: the docs cover 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.16.0.md'), 'utf8');
  assert.match(readme, /\*\*Today's points on the icon, icon menu\*\* \(3\.16\.0\)/);
  assert.match(readme, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /paintBadge/);
  assert.match(changelog, /contextMenus/);
  assert.match(safety, /## Today's points on the icon and the icon menu/);
  assert.match(agentDoc, /## Today's points on the icon and the icon menu \(3\.16\.0\)/);
  assert.match(agentDoc, /pushExtBadge\(\)/);
  assert.match(agentDoc, /__RA_EXT_BADGE__/);
  assert.match(agentDoc, /ra-badge/);
  assert.match(agentDoc, /sendCommand/);
  assert.match(research, /# Round 3\.16\.0/);
});

test('3.16.0: the Edge gate tool covers the new check', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /window\.__RA_EXT_BADGE__ = function \(b\) \{ ibLog\.push\(b\); \};/);
  assert.match(gate, /add\('iconBadge', ibLog\.length === 1 && ibLog\[0\]\.today === 120 && ibLog\[0\]\.dailySetDone === 1 && ibLog\[0\]\.dailySetMax === 3 && ibLog\[0\]\.streak === 111 && ibLog\[0\]\.autoPaused === false,/);
  assert.match(gate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
});

test('3.16.0: the popup gate tool checks the badge push', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(gate, /payload\.version === '3\.49\.0'/);
  assert.match(gate, /add\('popupBadge', Array\.isArray\(pa\.badge\) && pa\.badge\.length === 1 && pa\.badge\[0\]\.today === 120 && pa\.badge\[0\]\.dailySetDone === 1 && pa\.badge\[0\]\.dailySetMax === 3 && pa\.badge\[0\]\.streak === 111 && pa\.badge\[0\]\.autoPaused === false,/);
  assert.match(gate, /badge: \(window\.__popupLog \|\| \[\]\)\.filter\(\(m\) => m && m\.t === 'ra-badge'\)\.map\(\(m\) => m\.status\)/);
  assert.match(gate, /po\.updateWhats\[0\] === '3\.49\.0repo agent: header fix, cooldown, context rates, explore' && po\.updateWhats\[1\] === '3\.48\.0repo agent: observe, decide, act, learn' && po\.updateWhats\[2\] === '3\.47\.0goal milestones, copy sources, small fixes'/);
});

test('3.16.0: the render tool moves the version pins', () => {
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /Rewards Automator v3\\\.49\\\.0/);
  assert.match(render, /v\.simple\.whatsNewTitle === 'New in 3\.49\.0'/);
});

test('3.16.0: the package covers 3.39.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.39.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.15.0.zip')), false, 'the old zip is gone');
  assert.match(ext('manifest.json'), /"description": "Full-auto Microsoft Rewards in Edge: searches, Daily set, Explore, claims and the Bing app offers\. No visible tabs\."/);
});

test('3.16.0: the what\'s new note stays short', () => {
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  const note = 'New in 3.49.0: ' + whats.map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});

const extractTop = (name) => {
  const m = source.match(new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}'));
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

test('3.16.0: stampLine: the stamp card line and the bonus', () => {
  const stampLine = new Function(extractTop('fmtPts') + '\n' + extractTop('stampLine') + '\nreturn stampLine;')();
  assert.deepEqual(stampLine({ done: 7, max: 12, points: 1000 }), { on: true, done: 7, max: 12, points: 1000, line: 'stamps 7/12 · 1,000 pts bonus' });
  assert.equal(stampLine({ done: 3, max: 12, points: 0 }).line, 'stamps 3/12');
  assert.equal(stampLine({ done: 0, max: 12 }).line, 'stamps 0/12');
  assert.equal(stampLine({ done: 'x', max: 'y' }).on, false);
  assert.equal(stampLine({ done: 2, max: 0, points: 500 }).on, false);
  assert.equal(stampLine(null).on, false);
  assert.equal(stampLine(undefined).line, '');
  assert.match(source, /\/\/ 3\.16\.0: the stamp card: 7 days in a row gives a stamp, 12 stamps give the bonus\.\n\s*function stampLine\(st\) \{/);
});

test('3.16.0: the panel shows the stamps line in the level card', () => {
  assert.match(source, /const tierStampsLine = el\('div', \{ class: 'tier-stamps', text: '' \}\);/);
  assert.match(source, /tierLine, tierNextLine, tierPerksLine, tierStampsLine\);/);
  assert.match(source, /refs\.tierPerks = tierPerksLine;\n\s*refs\.tierStamps = tierStampsLine;/);
  assert.match(source, /const ts = stampLine\(stats\.stamps\);\n\s*if \(refs\.tierStamps\) refs\.tierStamps\.textContent = ts\.on \? ts\.line : '';/);
  assert.match(source, /'\.tier-stamps\{margin-top:2px;font-size:11px;font-weight:700;line-height:1\.35;color:var\(--dim\);text-wrap:pretty\}',/);
});

test('3.16.0: the hook payload adds the today plan and the stamps', () => {
  assert.match(source, /tierPerks: \(typeof tierPerks === 'function' \? tierPerks\(stats\.tier, stats\.tierLevel, stats\.monthlyBonuses\) : null\),\n\s*plan: \(typeof todayPlan === 'function' \? \(function \(\) \{ const p = todayPlan\(stats, null\); return \{ left: p\.left, text: p\.text, ready: p\.ready \}; \}\)\(\) : null\),/);
  assert.match(source, /return \{ left: p\.left, text: p\.text, ready: p\.ready \}; \}\)\(\) : null\),\n\s*stamps: \(typeof stampLine === 'function' \? stampLine\(stats\.stamps\) : null\),/);
  assert.match(source, /streakRiskNote: streakRiskNote,\n\s*stampLine: stampLine,\n\s*streakBest: streakBest,\n\s*leftTodayNote: leftTodayNote,\n\s*quizNewNote: quizNewNote,\n\s*targetDoneNote: targetDoneNote,\n\s*levelUpNote: levelUpNote,\n\s*doneChime: doneChime,\n\s*chime: chime,\n\s*travelHour: travelHour,\n\s*weekSummaryNote: weekSummaryNote,\n\s*weekEndNote: weekEndNote,\n\s*summaryCardSvg: summaryCardSvg,\n\s*streakMilestone: streakMilestone,\n\s*goalNote: goalNote,\n\s*testNotify: testNotify,/);
});

test('3.16.0: the extension keyboard shortcuts', () => {
  const man = JSON.parse(ext('manifest.json'));
  assert.deepEqual(man.commands['ra-start'], { suggested_key: { default: 'Alt+Shift+S' }, description: 'Start the run' });
  assert.deepEqual(man.commands['ra-stop'], { suggested_key: { default: 'Alt+Shift+X' }, description: 'Stop the run' });
  assert.deepEqual(man.commands['ra-daily'], { suggested_key: { default: 'Alt+Shift+D' }, description: 'Run the daily tasks' });
  assert.deepEqual(man.commands['ra-pause-hour'], { suggested_key: { default: 'Alt+Shift+P' }, description: 'Pause 1 hour' });
  assert.deepEqual(man.commands['ra-pause-tomorrow'], { suggested_key: { default: 'Alt+Shift+T' }, description: 'Pause until tomorrow' });
  assert.equal(Object.keys(man.commands).length, 5);
  const bg = ext('background.js');
  assert.match(bg, /chrome\.commands\.onCommand\.addListener\(function \(cmd\) \{\n\s*const it = MENU_ITEMS\.find\(function \(x\) \{ return x\[0\] === cmd; \}\);\n\s*if \(it\) sendCommand\(it\[2\]\);/);
});

test('3.16.0: the popup shows the today plan and the tooltip adds perks and stamps', () => {
  const html = ext('popup.html');
  assert.match(html, /<div class="rail" id="rail" hidden><span class="rail-fill" id="railFill"><\/span><\/div>\n  <p class="plan" id="plan" hidden title="What is left today"><\/p>/);
  const js = ext('popup.js');
  assert.match(js, /const planEl = \$\('plan'\);\n  if \(planEl\) \{\n    const p = st && st\.plan \? st\.plan : null;\n    const pDone = !!\(p && p\.ready && p\.left === 0\);\n    const ptxt = pDone \? '✓ all done today' : \(p && p\.text \? String\(p\.text\) : ''\);\n    planEl\.hidden = !ptxt;\n    planEl\.textContent = ptxt;\n    planEl\.setAttribute\('data-done', pDone \? 'true' : 'false'\);\n  \}/);
  assert.match(js, /const tp = st && st\.tierPerks && st\.tierPerks\.on \? st\.tierPerks : null;\n    const ts = st && st\.stamps && st\.stamps\.on \? st\.stamps : null;/);
  assert.match(js, /tierEl\.title = \(ti\.line \|\| ''\) \+ \(tn \? ' · ' \+ tn\.line : ''\) \+ \(tp \? ' · ' \+ tp\.line : ''\) \+ \(ts \? ' · ' \+ ts\.line : ''\);/);
  const css = ext('popup.css');
  assert.match(css, /\.plan \{\n  margin: 8px 14px 0;/);
});

test('3.16.0: the popup weekly bars', () => {
  const html = ext('popup.html');
  assert.match(html, /<div class="week-bars" id="weekBars" aria-hidden="true"><\/div>\n    <div class="week-target" id="weekTarget" hidden data-hit="false">/);
  const js = ext('popup.js');
  assert.match(js, /const wbars = \$\('weekBars'\);\n      if \(wbars\) \{\n        wbars\.textContent = '';\n        const list = Array\.isArray\(rec\.days7\) \? rec\.days7 : \[\];/);
  assert.match(js, /bar\.className = 'week-bar' \+ \(d\.today \? ' now' : ''\) \+ \(d\.recorded \? ' rec' : ''\);/);
  assert.match(js, /fill\.style\.height = d\.recorded \|\| Number\(d\.earned\) > 0 \? Math\.max\(10, Math\.round\(\(Number\(d\.earned\) \|\| 0\) \/ maxE \* 100\)\) \+ '%' : '0%';/);
  const css = ext('popup.css');
  assert.match(css, /\.week-bars \{\n  display: flex;\n  align-items: flex-end;\n  gap: 4px;\n  height: 34px;/);
  assert.match(css, /\.week-bar\.now i \{ background: #e9b04a; \}/);
  const gate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(gate, /add\('popupWeekBars', Array\.isArray\(pa\.weekBars\) && pa\.weekBars\.length === 8/);
});
