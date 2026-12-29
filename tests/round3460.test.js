'use strict';

// 3.49.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) streakRestore gives the ready-to-copy support text;
// 3) pointsBySource uses the real calendar month and week and gives each row its share;
// 4) flatDays counts real calendar days and stops at a gap;
// 5) streakAlert says 1 day, not 1 days;
// 6) the popup footer lists the Q quick key;
// 7) the panel restore card adds the copy button and the copied line;
// 8) the popup restore card adds the copy button and the copied line;
// 9) the hook payload, the exports and the new helpers;
// 10) the docs, the gates and the package cover 3.49.0.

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
const flatSrc = source.slice(source.indexOf('    function flatDays() {'), source.indexOf('    // 3.41.0: minutes to today\'s target'));

const resetSrc = source.slice(source.indexOf('    const DAILY_RESET_TZ = '), source.indexOf('    function resetCountdownText(now) {'));
const constSrc = source.slice(source.indexOf('    const STREAK_RISK_MS = '), source.indexOf('\n', source.indexOf('    const STREAK_RISK_MS = ')) + 1);
const giftConsts = source.slice(source.indexOf('    const NEXT_GIFT_PTS = '), source.indexOf('\n', source.indexOf('    const NEXT_GIFT_TITLE = ')) + 1);
const histSrc = source.slice(source.indexOf('    function dayEarned(history, key) {'), source.indexOf('    // 2.93.0: the Simple weekly summary'));
const fmtSrc = source.slice(source.indexOf('    function fmtPts(n) {'), source.indexOf('    // 2.51.0: what the points are worth in dollars'));
const guardSrc = source.slice(source.indexOf('    function streakInfo(st, now, doneToday) {'), source.indexOf('    // 2.52.0: one short label per Rewards streak partner.'));

function restoreLib() {
  const body = restoreConstSrc + '\n' + restoreSrc + '\nreturn { streakRestore, STREAK_RESTORE_URL, STREAK_RESTORE_STEPS, STREAK_RESTORE_TEXT };';
  return new Function(body)();
}

function statsLib(over) {
  const o = over || {};
  const deps = {
    todayKey: () => '2026-12-25',
    readSrcLog: o.readSrcLog || (() => ({}))
  };
  const names = Object.keys(deps);
  const body = constSrc + '\n' + giftConsts + '\n' + resetSrc + '\n' + histSrc + '\n' + fmtSrc + '\nreturn { pointsBySource, SRC_LABELS, fmtPts };';
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

function flatLib(history, today) {
  const body = flatSrc + '\nreturn { flatDays };';
  return new Function('readPtsHistory', 'todayKey', body)(() => history, () => today || '2026-12-25');
}

function alertLib(over) {
  const o = over || {};
  const deps = {
    state: {},
    stats: {},
    suspendedNow: () => null,
    dailyDoneToday: () => false,
    searchesLeft: () => null,
    Date: o.Date || Date
  };
  const names = Object.keys(deps);
  const body = constSrc + '\n' + resetSrc + '\n' + guardSrc + '\nreturn { streakInfo, dailySetLeft, protectionNote, streakGuard, streakAlert, dailyDayKey, dailyDayResetAt, fmtResetIn };';
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

test('3.46.0: the version and the what\'s new list', () => {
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
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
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

test('3.46.0: streakRestore gives the ready-to-copy support text', () => {
  const lib = restoreLib();
  const expected = [
    'Hello Microsoft Rewards Support,',
    '',
    'My Microsoft Rewards Daily Set streak of [DAYS] days broke on or around [DATE]. I would like to ask for a streak restore.',
    '',
    'I do the Daily set every day. I missed that day by mistake. Please check my account and restore my streak.',
    '',
    'Thank you for your time,',
    '[YOUR NAME]',
    '[THE EMAIL OF THE ACCOUNT]'
  ].join('\n');
  assert.equal(lib.STREAK_RESTORE_TEXT, expected);
  assert.match(lib.STREAK_RESTORE_TEXT, /\[DAYS\]/);
  assert.match(lib.STREAK_RESTORE_TEXT, /\[DATE\]/);
  assert.match(lib.STREAK_RESTORE_TEXT, /\[YOUR NAME\]/);
  assert.match(lib.STREAK_RESTORE_TEXT, /\[THE EMAIL OF THE ACCOUNT\]/);
  const long = lib.streakRestore({ streak: 0 }, { best: 111, last: 111, day: '2026-12-24' }, '2026-12-25', '');
  assert.equal(long.on, true);
  assert.equal(long.broken, true);
  assert.equal(long.text, expected.replace(/\[DAYS\]/g, '111'));
  assert.match(long.text, /streak of 111 days/);
  assert.match(long.text, /broke on or around \[DATE\]/);
  assert.equal(long.text.indexOf('[DAYS]'), -1, 'the day count is filled in');
  assert.ok(long.text.length > 200, 'the text is ready to paste');
  assert.equal(long.line, 'streak broken after 111 days · Microsoft may restore it once a month');
  const short = lib.streakRestore({ streak: 1 }, { best: 12, last: 12, day: '2026-12-24' }, '2026-12-25', '');
  assert.match(short.text, /streak of 12 days/);
  const back = lib.streakRestore({ streak: 2 }, { best: 12, last: 12, day: '2026-12-24' }, '2026-12-25', '');
  assert.equal(back.broken, false);
  assert.equal(back.text, '');
  const seen = lib.streakRestore({ streak: 0 }, { best: 12, last: 12, day: '2026-12-24' }, '2026-12-25', '2026-12-25');
  assert.equal(seen.on, false);
  assert.equal(seen.broken, true);
  assert.match(seen.text, /streak of 12 days/, 'the copy text stays ready after got it');
  const none = lib.streakRestore({ streak: 0 }, { best: 0, last: 0, day: '' }, '2026-12-25', '');
  assert.equal(none.broken, false);
  assert.equal(none.text, '');
  const oneDay = lib.streakRestore({ streak: 0 }, { best: 1, last: 1, day: '2026-12-24' }, '2026-12-25', '');
  assert.equal(oneDay.broken, false);
  assert.equal(oneDay.text, '');
});

test('3.46.0: pointsBySource uses the real calendar month and week and gives each row its share', () => {
  const log = {
    '2026-11-30': { searches: 999 },
    '2026-12-01': { searches: 100 },
    '2026-12-25': { searches: 50, dailySet: 10 }
  };
  const lib = statsLib({ readSrcLog: () => log });
  const dec1 = lib.pointsBySource(new Date(2026, 11, 1, 15, 0, 0).getTime());
  assert.equal(dec1.on, true);
  assert.equal(dec1.today, 100);
  assert.equal(dec1.week, 100);
  assert.equal(dec1.month, 100, 'Nov 30 is not part of December');
  assert.equal(dec1.list.length, 1);
  assert.deepEqual([dec1.list[0].key, dec1.list[0].today, dec1.list[0].week, dec1.list[0].month, dec1.list[0].share], ['searches', 100, 100, 100, 100]);
  assert.equal(dec1.line, 'searches 100');
  const dec25 = lib.pointsBySource(new Date(2026, 11, 25, 15, 0, 0).getTime());
  assert.equal(dec25.today, 60);
  assert.equal(dec25.week, 60);
  assert.equal(dec25.month, 160, 'Dec 1 counts for the month, not for the week');
  const byKey = {};
  dec25.list.forEach((r) => { byKey[r.key] = r; });
  assert.deepEqual([byKey.searches.today, byKey.searches.week, byKey.searches.month, byKey.searches.share], [50, 50, 150, 83]);
  assert.deepEqual([byKey.dailySet.today, byKey.dailySet.week, byKey.dailySet.month, byKey.dailySet.share], [10, 10, 10, 17]);
  assert.equal(byKey.searches.share + byKey.dailySet.share, 100);
  assert.equal(dec25.line, 'searches 50 · daily set 10');
  const empty = statsLib({ readSrcLog: () => ({}) }).pointsBySource(new Date(2026, 11, 25, 15, 0, 0).getTime());
  assert.equal(empty.on, false);
  assert.equal(empty.week, 0);
  assert.equal(empty.line, '');
  const oldMonth = statsLib({ readSrcLog: () => ({ '2026-12-01': { searches: 100 } }) }).pointsBySource(new Date(2026, 11, 25, 15, 0, 0).getTime());
  assert.equal(oldMonth.week, 0);
  assert.equal(oldMonth.month, 100);
  assert.equal(oldMonth.list[0].share, 0, 'no week points means 0 percent');
});

test('3.46.0: flatDays counts real calendar days and stops at a gap', () => {
  const flat = { '2026-12-22': { points: 10 }, '2026-12-23': { points: 10 }, '2026-12-24': { points: 10 }, '2026-12-25': { points: 10 } };
  assert.equal(flatLib(flat, '2026-12-25').flatDays(), 3);
  const gap = { '2026-12-20': { points: 10 }, '2026-12-21': { points: 10 }, '2026-12-24': { points: 10 }, '2026-12-25': { points: 10 } };
  assert.equal(flatLib(gap, '2026-12-25').flatDays(), 1, 'a missing day stops the count');
  const rise = { '2026-12-22': { points: 10 }, '2026-12-23': { points: 20 }, '2026-12-24': { points: 30 }, '2026-12-25': { points: 40 } };
  assert.equal(flatLib(rise, '2026-12-25').flatDays(), 0);
  const two = { '2026-12-24': { points: 10 }, '2026-12-25': { points: 10 } };
  assert.equal(flatLib(two, '2026-12-25').flatDays(), 0, 'two days is not enough');
  const bad = { '2026-12-22': { points: 10 }, '2026-12-23': { points: 10 }, '2026-13-40': { points: 10 } };
  assert.equal(flatLib(bad, '2026-12-25').flatDays(), 0, 'a bad last date returns 0');
  const future = { '2026-12-24': { points: 10 }, '2026-12-25': { points: 10 }, '2026-12-26': { points: 10 } };
  assert.equal(flatLib(future, '2026-12-25').flatDays(), 0, 'future days are left out');
  const long = {};
  for (let d = 16; d <= 25; d += 1) long['2026-12-' + String(d).padStart(2, '0')] = { points: 5 };
  assert.equal(flatLib(long, '2026-12-25').flatDays(), 9);
});

test('3.46.0: streakAlert says 1 day, not 1 days', () => {
  const lib = alertLib();
  const now = new Date(2026, 11, 25, 12, 0, 0).getTime();
  const off1 = lib.streakAlert({ streak: 1, streakProtection: { on: false } }, now, true);
  assert.equal(off1.level, 'off');
  assert.equal(off1.text, 'streak 1 day · protection is off');
  const off2 = lib.streakAlert({ streak: 2, streakProtection: { on: false } }, now, true);
  assert.equal(off2.text, 'streak 2 days · protection is off');
  const risk1 = lib.streakAlert({ streak: 1, streakProtection: { on: false } }, now, false, { days: 1, atRisk: true, doneToday: false });
  assert.equal(risk1.level, 'risk');
  assert.match(risk1.text, /^streak 1 day at risk · resets in /);
  assert.equal(risk1.text.indexOf('1 days'), -1);
  const today1 = lib.streakAlert({ streak: 1, streakProtection: { on: false } }, new Date(2026, 11, 25, 19, 0, 0).getTime(), false, { days: 1, atRisk: false, doneToday: false });
  assert.equal(today1.level, 'today');
  assert.equal(today1.text, 'streak 1 day · today not done yet');
  const twelve = lib.streakAlert({ streak: 12, streakProtection: { on: false } }, now, true);
  assert.equal(twelve.text, 'streak 12 days · protection is off');
  assert.match(source, /const dw = inf\.days === 1 \? ' day' : ' days';/);
  assert.match(source, /if \(stats\.streak != null\) head\.push\('streak ' \+ stats\.streak \+ \(Number\(stats\.streak\) === 1 \? ' day' : ' days'\)\);/);
  assert.match(ext('popup.js'), /if \(st && st\.streak != null\) parts\.push\('streak ' \+ fmt\(st\.streak\) \+ \(Number\(st\.streak\) === 1 \? ' day' : ' days'\)\);/);
});

test('3.46.0: the popup footer lists the Q quick key', () => {
  const html = ext('popup.html');
  const js = ext('popup.js');
  const changes = fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const features = fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.46.0.md'), 'utf8');
  assert.match(html, /title="Popup keys: S start, X stop, D daily tasks, Q quick tasks, P pause 1 hour, T pause until tomorrow, C copy today">keys: S start · X stop · D daily · Q quick · P pause · T tomorrow · C copy<\/span>/);
  assert.match(js, /const map = \{ s: 'start', x: 'stop', d: 'daily', q: 'quick', p: 'snooze', t: 'tomorrow' \};/);
  assert.match(changes, /Q quick/);
  assert.match(features, /Q quick/);
  assert.match(research, /Q quick/);
});

test('3.46.0: the panel restore card adds the copy button and the copied line', () => {
  assert.match(source, /const srSay = el\('span', \{ class: 'sr-say', role: 'status', 'aria-live': 'polite', text: '' \}\);/);
  assert.match(source, /const srCopy = el\('button', \{ class: 'sr-copy', type: 'button', text: 'copy restore text', title: 'Copy the restore request text', 'aria-label': 'Copy the restore request text', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); copyRestoreText\(\); \} \} \}\);/);
  assert.match(source, /el\('div', \{ class: 'sr-actions' \}, srCopy, srSay,/);
  assert.match(source, /function copyRestoreText\(\) \{/);
  assert.match(source, /const rs = streakRestore\(stats, readStreakLog\(\), dailyDayKey\(\), state\.streakRestoreDay\);/);
  assert.match(source, /const text = rs && rs\.text \? rs\.text : '';/);
  assert.match(source, /if \(refs\.srSay\) refs\.srSay\.textContent = ok \? 'copied' : 'copy failed';/);
  assert.match(source, /if \(p && typeof p\.then === 'function'\) \{ p\.then\(flash, function \(\) \{ flash\(false\); \}\); return p; \}/);
  assert.match(source, /refs\.srSay = srSay;\n\s*refs\.srCopy = srCopy;/);
  assert.match(source, /'\.sr-actions\{[^']*\}',/);
  assert.match(source, /'\.sr-copy\{[^']*\}',/);
  assert.match(source, /'\.sr-copy:hover\{[^']*\}',/);
  assert.match(source, /'\.sr-say\{[^']*\}',/);
  const css = source.slice(source.indexOf("'.agentcard{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css.slice(0, css.indexOf("].join('\\n')"))), false, 'the panel CSS has no hex colors');
});

test('3.46.0: the popup restore card adds the copy button and the copied line', () => {
  const html = ext('popup.html');
  const js = ext('popup.js');
  const css = ext('popup.css');
  assert.match(html, /<div class="restore-actions"><button class="restore-copy" id="restoreCopy" type="button">copy restore text<\/button><span class="restore-say" id="restoreSay" role="status" aria-live="polite"><\/span><a class="restore-link" href="https:\/\/rewards\.microsoft\.com\/support" target="_blank" rel="noopener">open support page →<\/a><\/div>/);
  assert.match(js, /\$\('restoreCopy'\)\.addEventListener\('click', async function \(\) \{/);
  assert.match(js, /const rs = status && status\.streakRestore \? status\.streakRestore : null;/);
  assert.match(js, /const text = rs && rs\.text \? String\(rs\.text\) : '';/);
  assert.match(js, /await navigator\.clipboard\.writeText\(text\); ok = true;/);
  assert.match(js, /ta\.value = text;/);
  assert.match(js, /ok = !!document\.execCommand\('copy'\);/);
  assert.match(js, /btn\.textContent = ok \? 'copied ✓' : 'copy failed';/);
  assert.match(js, /if \(say\) say\.textContent = ok \? 'restore text copied' : 'copy failed';/);
  assert.match(js, /setTimeout\(function \(\) \{ btn\.textContent = 'copy restore text'; if \(say\) say\.textContent = ''; \}, 1800\);/);
  assert.match(css, /\.restore-actions \{ display: flex; align-items: center; gap: 8px; flex-wrap: wrap; \}/);
  assert.match(css, /\.restore-copy \{/);
  assert.match(css, /\.restore-copy:hover \{/);
  assert.match(css, /\.restore-copy:focus-visible \{/);
  assert.match(css, /\.restore-say \{/);
});

test('3.46.0: the hook payload, the exports and the new helpers', () => {
  assert.match(source, /streakRestore: \(typeof streakRestore === 'function' && stats\.signedIn !== false\) \? streakRestore\(stats, readStreakLog\(\), dailyDayKey\(\), state\.streakRestoreDay\) : null,/);
  assert.match(source, /streakRestore: streakRestore,\n\s*noteStreak: noteStreak,\n\s*readStreakLog: readStreakLog,\n\s*dismissStreakRestore: dismissStreakRestore,/);
  assert.match(source, /pointsBySource: pointsBySource,/);
  assert.match(source, /streakAlert: streakAlert,/);
  assert.match(source, /const w0 = new Date\(d\.getFullYear\(\), d\.getMonth\(\), d\.getDate\(\) - 6\)\.getTime\(\);/);
  assert.match(source, /const m0 = new Date\(d\.getFullYear\(\), d\.getMonth\(\), 1\)\.getTime\(\);/);
  assert.match(source, /const d1 = new Date\(d\.getFullYear\(\), d\.getMonth\(\), d\.getDate\(\) \+ 1\)\.getTime\(\);/);
  assert.match(source, /r\.share = week > 0 \? Math\.round\(r\.week \/ week \* 100\) : 0;/);
  assert.match(source, /\/\/ 3\.46\.0: real calendar days in a row; a missing day stops the count\.\n\s*if \(typeof readPtsHistory !== 'function' \|\| typeof todayKey !== 'function'\) return 0;/);
  assert.match(source, /row\.title = r\.label \+ ': today \+' \+ fmtPts\(r\.today\) \+ ' · this week \+' \+ fmtPts\(r\.week\) \+ ' \(' \+ \(Number\(r\.share\) \|\| 0\) \+ '%\) · this month \+' \+ fmtPts\(r\.month\);/);
  assert.match(ext('popup.js'), /row\.title = r\.label \+ ': today \+' \+ fmt\(r\.today\) \+ ' · this week \+' \+ fmt\(r\.week\) \+ ' \(' \+ \(Number\(r\.share\) \|\| 0\) \+ '%\) · this month \+' \+ fmt\(r\.month\);/);
  assert.match(source, /text: text \};/);
});

test('3.46.0: the docs, the gates and the package cover 3.49.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const features = fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8');
  const changes = fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.46.0.md'), 'utf8');
  assert.match(features, /\*\*Restore text, real month sources, small fixes\*\* \(3\.46\.0\)/);
  assert.match(changes, /## What 3\.49\.0 changes/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(readme, /The latest round is 3\.49\.0\./);
  assert.match(readme, /1324 checks/);
  assert.match(readme, /metadata 3\.49\.0/);
  assert.match(safety, /## The restore text and small fixes/);
  assert.match(agentDoc, /## The restore text and small fixes \(3\.46\.0\)/);
  assert.match(research, /# Round 3\.46\.0/);
  assert.match(research, /no new web sources/);
  assert.match(research, /quota/);
  assert.match(research, /streak of 111 days|copy restore text/);
  const agentGate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  const popupGate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(agentGate, /A\.version === '3\.49\.0'/);
  assert.match(agentGate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
  assert.match(agentGate, /add\('restoreCopy'/);
  assert.match(agentGate, /add\('round3460'/);
  assert.match(popupGate, /payload\.version === '3\.49\.0'/);
  assert.match(popupGate, /payload\.whatsNew\[0\]\.v === '3\.49\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: header fix, cooldown, context rates, explore'/);
  assert.match(popupGate, /add\('popupRestoreCopy'/);
  assert.match(render, /ra_whatsnew_v1: JSON\.stringify\('3\.49\.0'\)/);
  assert.match(render, /New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes/);
  const ag = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  const pg = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(ag.version, '3.49.0');
  assert.equal(ag.ok, true);
  assert.equal(ag.checks.find((c) => c.name === 'restoreCopy').ok, true);
  assert.equal(ag.checks.find((c) => c.name === 'round3460').ok, true);
  assert.equal(pg.version, '3.49.0');
  assert.equal(pg.ok, true);
  assert.equal(pg.checks.find((c) => c.name === 'popupRestoreCopy').ok, true);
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
