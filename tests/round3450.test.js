'use strict';

// 3.49.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) streakRestore gives the line, the steps and the link;
// 3) noteStreak and readStreakLog keep the best, the last and the day;
// 4) dismissStreakRestore saves today's Bing day;
// 5) the panel shows the restore card, the steps and the link;
// 6) the popup shows the restore card, the steps and the link;
// 7) the hook payload, the restoreSeen command and the exports;
// 8) the docs cover 3.49.0;
// 9) the gates move the version pins and check the restore helper;
// 10) the package covers 3.49.0 and the note stays short.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');
const whats = () => new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();

const restoreConstSrc = source.slice(source.indexOf('    const STREAK_RESTORE_URL = '), source.indexOf('    const APPEAL_STEPS = ['));
const restoreSrc = source.slice(source.indexOf('    function streakRestore(st, stored, day, dismissed) {'), source.indexOf('    // 3.15.0: one note a day when the streak is at risk and notes are on.'));
const streakLogSrc = source.slice(source.indexOf('    function readStreakLog() {'), source.indexOf('    // 2.92.0: daily task retries.'));
const dismissSrc = source.slice(source.indexOf('    function dismissStreakRestore() {'), source.indexOf('    // The Daily set disclosure starts collapsed'));

function restoreLib() {
  const body = restoreConstSrc + '\n' + restoreSrc + '\nreturn { streakRestore, STREAK_RESTORE_URL, STREAK_RESTORE_STEPS };';
  return new Function(body)();
}

function streakLogLib(over) {
  const o = over || {};
  const store = o.store || {};
  const log = { writes: 0 };
  const deps = {
    STREAK_KEY: 'ra_streak_v1',
    readJsonKey: (k, d) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : d),
    writeJsonKey: (k, v) => { store[k] = v; log.writes += 1; },
    todayKey: () => o.today || '2026-12-25'
  };
  const names = Object.keys(deps);
  const body = streakLogSrc + '\nreturn { readStreakLog, noteStreak };';
  return { lib: new Function(...names, body)(...names.map((n) => deps[n])), store, log };
}

function dismissLib(over) {
  const o = over || {};
  const log = { save: 0, render: 0 };
  const state = o.state || {};
  const deps = {
    state,
    dailyDayKey: () => o.day || '2026-12-25',
    todayKey: () => '2026-12-24',
    save: () => { log.save += 1; },
    render: () => { log.render += 1; }
  };
  const names = Object.keys(deps);
  const body = dismissSrc + '\nreturn { dismissStreakRestore };';
  return { lib: new Function(...names, body)(...names.map((n) => deps[n])), log, state };
}

test('3.45.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const w = whats();
  assert.equal(w.length, 3);
  assert.deepEqual(w.map((x) => x.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(w[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.equal(w[1].text, 'repo agent: observe, decide, act, learn');
  assert.equal(w[2].text, 'goal milestones, copy sources, small fixes');
  const note = 'New in 3.49.0: ' + w.map((x) => x.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' chars');
  assert.equal(JSON.parse(ext('manifest.json')).version, '3.49.0');
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.html'), /<span class="sub" id="ver">v3\.49\.0<\/span>/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.js'), /\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n  \{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n  \{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}/);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0 - Edge extension background/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0 - Edge extension content script/);
  assert.match(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), /rewards-automator-extension-3\.49\.0\.zip/);
});

test('3.45.0: streakRestore gives the line, the steps and the link', () => {
  const lib = restoreLib();
  const long = lib.streakRestore({ streak: 0 }, { best: 111, last: 111, day: '2026-12-24' }, '2026-12-25', '');
  assert.equal(long.on, true);
  assert.equal(long.broken, true);
  assert.equal(long.long, true);
  assert.equal(long.best, 111);
  assert.equal(long.cur, 0);
  assert.equal(long.line, 'streak broken after 111 days · Microsoft may restore it once a month');
  assert.equal(long.url, 'https://rewards.microsoft.com/support');
  assert.deepEqual(long.steps, ['Open the Rewards support page and sign in.', 'Pick Earning points, then Broken Streak.', 'Describe the missed day and send the form.']);
  const short = lib.streakRestore({ streak: 1 }, { best: 12, last: 12, day: '2026-12-24' }, '2026-12-25', '');
  assert.equal(short.on, true);
  assert.equal(short.broken, true);
  assert.equal(short.long, false);
  assert.equal(short.line, 'streak broken after 12 days · Microsoft may restore it once every 60 days');
  const back = lib.streakRestore({ streak: 2 }, { best: 12, last: 12, day: '2026-12-24' }, '2026-12-25', '');
  assert.equal(back.on, false);
  assert.equal(back.broken, false);
  assert.equal(back.line, '');
  const seen = lib.streakRestore({ streak: 0 }, { best: 12, last: 12, day: '2026-12-24' }, '2026-12-25', '2026-12-25');
  assert.equal(seen.on, false);
  assert.equal(seen.broken, true);
  const otherDay = lib.streakRestore({ streak: 0 }, { best: 12, last: 12, day: '2026-12-24' }, '2026-12-25', '2026-12-24');
  assert.equal(otherDay.on, true, 'a new day shows the card again');
  const none = lib.streakRestore({ streak: 0 }, { best: 0, last: 0, day: '' }, '2026-12-25', '');
  assert.equal(none.on, false);
  assert.equal(none.broken, false);
  const oneDay = lib.streakRestore({ streak: 0 }, { best: 1, last: 1, day: '2026-12-24' }, '2026-12-25', '');
  assert.equal(oneDay.broken, false, 'a 1 day best is not a broken streak');
  const lastOnly = lib.streakRestore({ streak: 0 }, { last: 50 }, '2026-12-25', '');
  assert.equal(lastOnly.best, 50);
  assert.equal(lastOnly.on, true);
  const noCur = lib.streakRestore({}, { best: 12, last: 12 }, '2026-12-25', '');
  assert.equal(noCur.on, false);
  assert.equal(noCur.broken, false);
  const hundred = lib.streakRestore({ streak: 0 }, { best: 100, last: 100 }, '2026-12-25', '');
  assert.equal(hundred.long, true, '100 days counts as a long streak');
  const ninetyNine = lib.streakRestore({ streak: 0 }, { best: 99, last: 99 }, '2026-12-25', '');
  assert.equal(ninetyNine.long, false);
});

test('3.45.0: noteStreak and readStreakLog keep the best, the last and the day', () => {
  const { lib, store, log } = streakLogLib();
  assert.deepEqual(lib.readStreakLog(), { best: 0, last: 0, day: '' });
  const a = lib.noteStreak(12, '2026-12-25');
  assert.deepEqual(a, { best: 12, last: 12, day: '2026-12-25' });
  assert.deepEqual(store.ra_streak_v1, { best: 12, last: 12, day: '2026-12-25' });
  assert.equal(log.writes, 1);
  const b = lib.noteStreak(5, '2026-12-26');
  assert.deepEqual(b, { best: 12, last: 5, day: '2026-12-26' });
  assert.equal(log.writes, 2);
  const c = lib.noteStreak(0, '2026-12-27');
  assert.deepEqual(c, { best: 12, last: 5, day: '2026-12-27' });
  assert.equal(log.writes, 3, 'a zero streak keeps the last positive streak');
  const d = lib.noteStreak(0, '2026-12-27');
  assert.equal(log.writes, 3, 'no write when nothing changed');
  assert.deepEqual(d, c);
  const e = lib.noteStreak(-3, '2026-12-27');
  assert.deepEqual(e, { best: 12, last: 5, day: '2026-12-27' });
  assert.equal(log.writes, 3, 'a negative streak is ignored');
  const bad = streakLogLib({ store: { ra_streak_v1: [] } });
  assert.deepEqual(bad.lib.readStreakLog(), { best: 0, last: 0, day: '' });
  const text = streakLogLib({ store: { ra_streak_v1: { best: '7', last: '3', day: 'x'.repeat(40) } } });
  assert.deepEqual(text.lib.readStreakLog(), { best: 7, last: 3, day: 'x'.repeat(20) });
  const def = streakLogLib({ today: '2026-12-25' });
  assert.deepEqual(def.lib.noteStreak(4), { best: 4, last: 4, day: '2026-12-25' });
});

test('3.45.0: dismissStreakRestore saves today\'s Bing day', () => {
  const d = dismissLib();
  assert.equal(d.lib.dismissStreakRestore(), '2026-12-25');
  assert.equal(d.state.streakRestoreDay, '2026-12-25');
  assert.equal(d.log.save, 1);
  assert.equal(d.log.render, 1);
  const d2 = dismissLib({ day: '2026-12-26' });
  assert.equal(d2.lib.dismissStreakRestore(), '2026-12-26');
  assert.equal(d2.state.streakRestoreDay, '2026-12-26');
  assert.match(source, /function dismissStreakRestore\(\) \{\n\s*state\.streakRestoreDay = typeof dailyDayKey === 'function' \? dailyDayKey\(\) : todayKey\(\);/);
});

test('3.45.0: the panel shows the restore card, the steps and the link', () => {
  assert.match(source, /const srLine = el\('div', \{ class: 'sr-line', text: '' \}\);/);
  assert.match(source, /const srSteps = el\('ol', \{ class: 'sr-steps' \}, STREAK_RESTORE_STEPS\.map\(function \(st\) \{ return el\('li', \{ text: st \}\); \}\)\);/);
  assert.match(source, /const srClose = el\('button', \{ class: 'sr-close', type: 'button', text: 'got it', title: 'Hide the streak restore note for today', 'aria-label': 'Hide the streak restore note for today', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); dismissStreakRestore\(\); \} \} \}\);/);
  assert.match(source, /const restoreCard = el\('section', \{ class: 'restorecard', hidden: true, 'aria-label': 'Streak restore' \},/);
  assert.match(source, /el\('div', \{ class: 'sr-head' \}, el\('span', \{ class: 'sr-title', text: 'Streak broken\?' \}\), srClose\),/);
  assert.match(source, /el\('a', \{ class: 'sr-link', href: STREAK_RESTORE_URL, target: '_blank', rel: 'noopener', text: 'open support page →' \}\)/);
  assert.match(source, /card\.insertBefore\(restoreCard, riskLine\);/);
  assert.match(source, /refs\.restoreCard = restoreCard;\n\s*refs\.srLine = srLine;/);
  assert.match(source, /function paintStreakRestore\(\) \{/);
  assert.match(source, /paintStreakAlert\(\);\n\s*paintStreakRestore\(\);/);
  assert.match(source, /if \(!refs\.restoreCard\) return;/);
  assert.match(source, /refs\.restoreCard\.hidden = !show;/);
  assert.match(source, /refs\.srLine\.textContent = rs\.line;/);
  assert.match(source, /'\.restorecard\{[^']*\}',/);
  assert.match(source, /'\.restorecard\[hidden\]\{display:none\}',/);
  assert.match(source, /'\.sr-head\{[^']*\}',/);
  assert.match(source, /'\.sr-title\{[^']*\}',/);
  assert.match(source, /'\.sr-close\{[^']*\}',/);
  assert.match(source, /'\.sr-line\{[^']*\}',/);
  assert.match(source, /'\.sr-steps\{[^']*\}',/);
  assert.match(source, /'\.sr-link\{[^']*\}',/);
  const css = source.slice(source.indexOf("'.agentcard{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css.slice(0, css.indexOf("].join('\\n')"))), false, 'the panel CSS has no hex colors');
});

test('3.45.0: the popup shows the restore card, the steps and the link', () => {
  const html = ext('popup.html');
  const js = ext('popup.js');
  const css = ext('popup.css');
  assert.match(html, /<section class="restore" id="restore" hidden aria-label="Streak restore">\n\s*<div class="restore-head"><span class="restore-title">Streak broken\?<\/span><button class="restore-close" id="restoreClose" type="button">got it<\/button><\/div>\n\s*<div class="restore-line" id="restoreLine"><\/div>\n\s*<ol class="restore-steps" id="restoreSteps"><\/ol>\n\s*<div class="restore-actions"><button class="restore-copy" id="restoreCopy" type="button">copy restore text<\/button><span class="restore-say" id="restoreSay" role="status" aria-live="polite"><\/span><a class="restore-link" href="https:\/\/rewards\.microsoft\.com\/support" target="_blank" rel="noopener">open support page →<\/a><\/div>\n\s*<\/section>/);
  assert.match(js, /const STREAK_RESTORE_STEPS = \[\n  'Open the Rewards support page and sign in\.',\n  'Pick Earning points, then Broken Streak\.',\n  'Describe the missed day and send the form\.'\n\];/);
  assert.match(js, /const rsEl = \$\('restore'\);\n\s*if \(rsEl\) \{\n\s*const rs = st && st\.streakRestore \? st\.streakRestore : null;\n\s*const showRs = !!\(rs && rs\.on && !suspended\);\n\s*rsEl\.hidden = !showRs;\n\s*if \(showRs\) \$\('restoreLine'\)\.textContent = rs\.line \|\| '';\n\s*\}/);
  assert.match(js, /\$\('restoreClose'\)\.addEventListener\('click', function \(\) \{ command\('restoreSeen'\); \}\);/);
  assert.match(js, /const box = \$\('restoreSteps'\);\n\s*if \(!box\) return;\n\s*STREAK_RESTORE_STEPS\.forEach\(function \(s\) \{ const li = document\.createElement\('li'\); li\.textContent = s; box\.appendChild\(li\); \}\);/);
  assert.match(css, /\.restore \{ margin: 8px 14px 0;/);
  assert.match(css, /\.restore\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.restore-head \{ display: flex;/);
  assert.match(css, /\.restore-title \{/);
  assert.match(css, /\.restore-close \{/);
  assert.match(css, /\.restore-line \{/);
  assert.match(css, /\.restore-steps \{/);
  assert.match(css, /\.restore-link \{/);
});

test('3.45.0: the hook payload, the restoreSeen command and the exports', () => {
  assert.match(source, /streakRestore: \(typeof streakRestore === 'function' && stats\.signedIn !== false\) \? streakRestore\(stats, readStreakLog\(\), dailyDayKey\(\), state\.streakRestoreDay\) : null,/);
  assert.match(source, /restoreSeen: function \(\) \{ dismissStreakRestore\(\); return true; \},/);
  assert.match(source, /streakRestore: streakRestore,\n\s*noteStreak: noteStreak,\n\s*readStreakLog: readStreakLog,\n\s*dismissStreakRestore: dismissStreakRestore,/);
  assert.match(source, /dailyDayKey: dailyDayKey,/);
});

test('3.45.0: the docs cover 3.49.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const features = fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8');
  const changes = fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.45.0.md'), 'utf8');
  assert.match(features, /\*\*Streak restore helper\*\* \(3\.45\.0\)/);
  assert.match(changes, /## What 3\.49\.0 changes/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(readme, /The latest round is 3\.49\.0\./);
  assert.match(safety, /## The streak restore helper/);
  assert.match(agentDoc, /## The streak restore helper \(3\.45\.0\)/);
  assert.match(research, /# Round 3\.45\.0/);
  assert.match(research, /Broken Streak/);
  assert.match(research, /once every 60 days/);
  assert.match(research, /once a month/);
  assert.match(research, /14 days a year/);
});

test('3.45.0: the gates move the version pins and check the restore helper', () => {
  const agentGate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  const popupGate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(agentGate, /A\.version === '3\.49\.0'/);
  assert.match(agentGate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
  assert.match(agentGate, /add\('restoreHelper'/);
  assert.match(popupGate, /payload\.version === '3\.49\.0'/);
  assert.match(popupGate, /payload\.whatsNew\[0\]\.v === '3\.49\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: header fix, cooldown, context rates, explore'/);
  assert.match(popupGate, /add\('popupRestore'/);
  assert.match(popupGate, /add\('popupRestoreClose'/);
  assert.match(render, /ra_whatsnew_v1: JSON\.stringify\('3\.49\.0'\)/);
  assert.match(render, /New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes/);
  const ag = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  const pg = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(ag.version, '3.49.0');
  assert.equal(ag.ok, true);
  assert.equal(ag.checks.find((c) => c.name === 'restoreHelper').ok, true);
  assert.equal(pg.version, '3.49.0');
  assert.equal(pg.ok, true);
  assert.equal(pg.checks.find((c) => c.name === 'popupRestore').ok, true);
  assert.equal(pg.checks.find((c) => c.name === 'popupRestoreClose').ok, true);
});

test('3.45.0: the package covers 3.49.0 and the note stays short', () => {
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.49.0 extension zip');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.46.0.zip')), false, 'the old zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  const note = 'New in 3.49.0: ' + whats().map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension carries the same userscript');
});
