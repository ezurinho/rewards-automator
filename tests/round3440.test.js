'use strict';

// 3.49.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) pointsProjection gives the 7 and 30 day points;
// 3) pointsBySource adds up today, this week and this month;
// 4) noteSource logs points by source and keeps 60 days;
// 5) streakAlert says when today is not done and when protection is off;
// 6) quick tasks only stops searches, Explore, punch cards and agent rounds;
// 7) the panel shows the projection, the streak alert, the sources and the quick button;
// 8) the popup shows the quick button, the streak line, the projection and the sources;
// 9) the hook payload, the quick command and the exports;
// 10) the docs, the gates and the package cover 3.49.0.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');
const whats = () => new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();

const resetSrc = source.slice(source.indexOf('    const DAILY_RESET_TZ = '), source.indexOf('    function resetCountdownText(now) {'));
const constSrc = source.slice(source.indexOf('    const STREAK_RISK_MS = '), source.indexOf('\n', source.indexOf('    const STREAK_RISK_MS = ')) + 1);
const giftConsts = source.slice(source.indexOf('    const NEXT_GIFT_PTS = '), source.indexOf('\n', source.indexOf('    const NEXT_GIFT_TITLE = ')) + 1);
const histSrc = source.slice(source.indexOf('    function dayEarned(history, key) {'), source.indexOf('    // 2.93.0: the Simple weekly summary'));
const fmtSrc = source.slice(source.indexOf('    function fmtPts(n) {'), source.indexOf('    // 2.51.0: what the points are worth in dollars'));
const guardSrc = source.slice(source.indexOf('    function streakInfo(st, now, doneToday) {'), source.indexOf('    // 2.52.0: one short label per Rewards streak partner.'));
const srcLogSrc = source.slice(source.indexOf('    function readSrcLog() {'), source.indexOf('    // 2.92.0: daily task retries.'));
const toggleSrc = source.slice(source.indexOf('    function toggleQuickOnly() {'), source.indexOf('    // The Daily set disclosure starts collapsed'));

const keyOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function mkHist(today, n, fn) {
  const out = {};
  const base = new Date(today + 'T12:00:00');
  for (let b = n - 1; b >= 0; b -= 1) {
    const d = new Date(base.getTime());
    d.setDate(d.getDate() - b);
    const row = fn(b, d);
    if (row) out[keyOf(d)] = row;
  }
  return out;
}

function statsLib(over) {
  const o = over || {};
  const deps = {
    todayKey: () => '2026-12-25',
    readSrcLog: o.readSrcLog || (() => ({}))
  };
  const names = Object.keys(deps);
  const body = constSrc + '\n' + giftConsts + '\n' + resetSrc + '\n' + histSrc + '\n' + fmtSrc + '\nreturn { pointsProjection, pointsBySource, SRC_LABELS, fmtPts, historySummary };';
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

function srcLogLib(over) {
  const o = over || {};
  const store = o.store || {};
  const deps = {
    SRC_KEY: 'ra_src_v1',
    readJsonKey: (k, d) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : d),
    writeJsonKey: (k, v) => { store[k] = v; },
    todayKey: () => o.today || '2026-12-25',
    actKind: o.actKind || ((t) => (/^Searches:/i.test(t) ? 'searches' : (/^Daily set/i.test(t) ? 'dailySet' : 'other')))
  };
  const names = Object.keys(deps);
  const body = srcLogSrc + '\nreturn { readSrcLog, noteSource };';
  return { lib: new Function(...names, body)(...names.map((n) => deps[n])), store };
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

function toggleLib(over) {
  const o = over || {};
  const log = { save: 0, stop: 0, daily: 0, render: 0, flash: [] };
  const deps = {
    state: o.state || { quickOnly: false, running: false, dailyOnly: false },
    suspendedNow: () => !!o.suspended,
    flashStatus: (t) => { log.flash.push(t); },
    save: () => { log.save += 1; },
    stopRun: () => { log.stop += 1; },
    runDailyNow: () => { log.daily += 1; },
    render: () => { log.render += 1; }
  };
  const names = Object.keys(deps);
  const body = toggleSrc + '\nreturn { toggleQuickOnly };';
  return { lib: new Function(...names, body)(...names.map((n) => deps[n])), log, state: deps.state };
}

test('3.44.0: the version and the what\'s new list', () => {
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

test('3.44.0: pointsProjection gives the 7 and 30 day points', () => {
  const lib = statsLib();
  const flat = mkHist('2026-12-25', 14, () => ({ points: 3200, lifetime: 40000, today: 120 }));
  const p = lib.pointsProjection(flat, '2026-12-25', 9346);
  assert.equal(p.on, true);
  assert.equal(p.avg, 120);
  assert.equal(p.add7, 840);
  assert.equal(p.add30, 3600);
  assert.equal(p.d7, 10186);
  assert.equal(p.d30, 12946);
  assert.equal(p.line, 'in 7 days 10,186 pts (+840) · in 30 days 12,946 pts (+3,600)');
  const none = lib.pointsProjection({}, '2026-12-25', 9346);
  assert.equal(none.on, false);
  assert.equal(none.line, '');
  assert.equal(none.d7, null);
  const noPts = lib.pointsProjection(flat, '2026-12-25', null);
  assert.equal(noPts.on, false);
  const zero = lib.pointsProjection(mkHist('2026-12-25', 14, () => ({ points: 3200, lifetime: 40000, today: 0 })), '2026-12-25', 3200);
  assert.equal(zero.on, false);
  const one = lib.pointsProjection(mkHist('2026-12-25', 1, () => ({ points: 3200, lifetime: 40000, today: 50 })), '2026-12-25', 1000);
  assert.equal(one.on, true);
  assert.equal(one.avg, 50);
  assert.equal(one.d7, 1350);
  assert.equal(one.d30, 2500);
});

test('3.44.0: pointsBySource adds up today, this week and this month', () => {
  const log = {
    '2026-12-25': { searches: 100, dailySet: 20 },
    '2026-12-20': { searches: 50, explore: 10 },
    '2026-12-01': { searches: 200, bonus: 30 },
    '2026-11-20': { searches: 999 }
  };
  const lib = statsLib({ readSrcLog: () => log });
  const now = new Date(2026, 11, 25, 15, 0, 0).getTime();
  const s = lib.pointsBySource(now);
  assert.equal(s.on, true);
  assert.equal(s.today, 120);
  assert.equal(s.week, 180);
  assert.equal(s.month, 410);
  assert.deepEqual(s.list.map((r) => r.key), ['searches', 'bonus', 'dailySet', 'explore']);
  assert.deepEqual(s.list.map((r) => r.label), ['Searches', 'More activities', 'Daily set', 'Explore']);
  const byKey = {};
  s.list.forEach((r) => { byKey[r.key] = r; });
  assert.deepEqual([byKey.searches.today, byKey.searches.week, byKey.searches.month], [100, 150, 350]);
  assert.deepEqual([byKey.dailySet.today, byKey.dailySet.week, byKey.dailySet.month], [20, 20, 20]);
  assert.deepEqual([byKey.explore.today, byKey.explore.week, byKey.explore.month], [0, 10, 10]);
  assert.deepEqual([byKey.bonus.today, byKey.bonus.week, byKey.bonus.month], [0, 0, 30]);
  assert.equal(s.top.length, 4);
  assert.equal(s.line, 'searches 150 · more activities 0 · daily set 20 · explore 10');
  const empty = statsLib({ readSrcLog: () => ({}) }).pointsBySource(now);
  assert.equal(empty.on, false);
  assert.equal(empty.line, '');
  assert.deepEqual(empty.top, []);
  const many = statsLib({ readSrcLog: () => ({ '2026-12-25': { searches: 5, dailySet: 5, explore: 5, keep: 5, bonus: 5, punch: 5 } }) }).pointsBySource(now);
  assert.equal(many.list.length, 6);
  assert.equal(many.top.length, 4, 'the card shows the top 4 sources');
});

test('3.44.0: noteSource logs points by source and keeps 60 days', () => {
  const { lib, store } = srcLogLib();
  lib.noteSource('Searches: 5', 5);
  assert.deepEqual(store.ra_src_v1, { '2026-12-25': { searches: 5 } });
  lib.noteSource('Searches: 5', 5);
  assert.equal(store.ra_src_v1['2026-12-25'].searches, 10);
  lib.noteSource('Daily set done: 3 cards', 30);
  assert.equal(store.ra_src_v1['2026-12-25'].dailySet, 30);
  lib.noteSource('Searches: 0', 0);
  lib.noteSource('Searches: 0', null);
  assert.equal(store.ra_src_v1['2026-12-25'].searches, 10, 'zero points are not logged');
  const big = {};
  for (let i = 0; i < 61; i += 1) {
    const d = new Date(2026, 0, 1 + i);
    big[keyOf(d)] = { searches: 5 };
  }
  const r2 = srcLogLib({ store: { ra_src_v1: big }, today: '2026-03-02' });
  r2.lib.noteSource('Searches: 5', 5);
  const keys = Object.keys(r2.store.ra_src_v1).sort();
  assert.equal(keys.length, 60);
  assert.equal(keys[0], keyOf(new Date(2026, 0, 2)));
  assert.equal(keys[keys.length - 1], '2026-03-02');
  const bad = srcLogLib({ store: { ra_src_v1: [] } });
  assert.deepEqual(bad.lib.readSrcLog(), {});
  assert.match(source, /try \{ noteSource\(text, pts\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
});

test('3.44.0: streakAlert says when today is not done and when protection is off', () => {
  class HourDate extends Date {
    getHours() { return 20; }
  }
  class MorningDate extends Date {
    getHours() { return 10; }
  }
  const lib = alertLib({ Date: HourDate });
  const t = Date.UTC(2026, 11, 25, 20, 0, 0);
  const resetIn = lib.dailyDayResetAt(t) - t;
  assert.ok(resetIn > 6 * 3600000, 'the test time is not at risk: ' + resetIn);
  const a = lib.streakAlert({ streak: 12, dailySetDone: 1, dailySetMax: 3 }, t, false);
  assert.equal(a.on, true);
  assert.equal(a.level, 'today');
  assert.equal(a.text, 'streak 12 days · today not done yet · daily set 2 left');
  assert.equal(a.days, 12);
  assert.equal(a.cards, 2);
  const tRisk = lib.dailyDayResetAt(t) - 3600000;
  const r = lib.streakAlert({ streak: 12, dailySetDone: 1, dailySetMax: 3 }, tRisk, false);
  assert.equal(r.on, true);
  assert.equal(r.level, 'risk');
  assert.equal(r.text, 'streak 12 days at risk · resets in 1h 00m · daily set 2 left');
  const off = lib.streakAlert({ streak: 12, dailySetDone: 3, dailySetMax: 3, streakProtection: { on: false } }, t, true);
  assert.equal(off.on, true);
  assert.equal(off.level, 'off');
  assert.equal(off.text, 'streak 12 days · protection is off');
  const used = lib.streakAlert({ streak: 12, dailySetDone: 3, dailySetMax: 3, streakProtection: { usedUp: true } }, t, true);
  assert.equal(used.level, 'off');
  assert.equal(used.text, 'streak 12 days · protection used up');
  const ok = lib.streakAlert({ streak: 12, dailySetDone: 3, dailySetMax: 3, streakProtection: { on: true, days: 2 } }, t, true);
  assert.equal(ok.on, false);
  assert.equal(ok.level, '');
  const none = lib.streakAlert({}, t, false);
  assert.equal(none.on, false);
  const morning = alertLib({ Date: MorningDate }).streakAlert({ streak: 12, dailySetDone: 1, dailySetMax: 3 }, t, false);
  assert.equal(morning.on, false, 'early in the day with today not done: no alert');
});

test('3.44.0: quick tasks only stops searches, Explore, punch cards and agent rounds', () => {
  assert.match(source, /quickOnly: false,    \/\/ 3\.44\.0: only the fast tasks/);
  assert.match(source, /out\.quickOnly = s && typeof s === 'object' \? s\.quickOnly === true : false;/);
  assert.match(source, /if \(typeof state !== 'undefined' && state\.quickOnly\) \{ runDailyNow\(\); return; \}/);
  assert.match(source, /if \(!\(typeof state !== 'undefined' && state\.quickOnly\)\) \{ try \{ maybeExploreQuiet\(Date\.now\(\)\); \} catch \(e\) \{ \/\* optional \*\/ \} \}/);
  assert.match(source, /const exOpen = !\(typeof state !== 'undefined' && state\.quickOnly\) && !!/);
  assert.match(source, /const vOpen = !\(typeof state !== 'undefined' && state\.quickOnly\) && !!/);
  assert.match(source, /function maybeExploreQuiet\(now\) \{\n\s*if \(typeof state !== 'undefined' && state\.quickOnly\) return false;/);
  assert.match(source, /function tickExplore\(now\) \{\n\s*if \(typeof state !== 'undefined' && state\.quickOnly\) return false;/);
  assert.match(source, /function tickVisual\(now\) \{\n\s*if \(typeof state !== 'undefined' && state\.quickOnly\) return false;/);
  assert.match(source, /async function completePunchCardsRsc\(win\) \{\n\s*if \(typeof state !== 'undefined' && state\.quickOnly\) return false;/);
  assert.match(source, /async function completeAppQuest\(win\) \{\n\s*if \(typeof state !== 'undefined' && state\.quickOnly\) return false;/);
  assert.match(source, /if \(typeof state !== 'undefined' && state\.quickOnly\) return \{ skipped: 'quick' \};/);
  assert.match(source, /\.then\(function \(\) \{ return \(\(typeof state !== 'undefined' && state\.quickOnly\) \|\| \(typeof warmupBlocks === 'function' && warmupBlocks\('punch'\)\)\) \? false : completePunchCardsRsc\(window\); \}\)/);
  assert.match(source, /\.then\(function \(\) \{ return \(\(typeof state !== 'undefined' && state\.quickOnly\) \|\| \(typeof warmupBlocks === 'function' && warmupBlocks\('quest'\)\)\) \? false : completeAppQuest\(window\); \}\)/);
  const t1 = toggleLib();
  assert.equal(t1.lib.toggleQuickOnly(), true);
  assert.equal(t1.state.quickOnly, true);
  assert.equal(t1.log.save, 1);
  assert.equal(t1.log.daily, 1);
  assert.equal(t1.log.render, 1);
  assert.equal(t1.lib.toggleQuickOnly(), false);
  assert.equal(t1.state.quickOnly, false);
  assert.equal(t1.log.daily, 1, 'turning it off does not run the daily tasks');
  assert.equal(t1.log.render, 2);
  const t2 = toggleLib({ state: { quickOnly: false, running: true, dailyOnly: true } });
  assert.equal(t2.lib.toggleQuickOnly(), true);
  assert.equal(t2.log.stop, 1, 'a running search run stops');
  assert.equal(t2.log.daily, 0, 'a daily run already on is not started again');
  const t3 = toggleLib({ state: { quickOnly: false, running: false, dailyOnly: false }, suspended: true });
  assert.equal(t3.lib.toggleQuickOnly(), false);
  assert.equal(t3.state.quickOnly, false);
  assert.equal(t3.log.save, 0);
  assert.equal(t3.log.flash[0], 'Account suspended — automation stopped');
});

test('3.44.0: the panel shows the projection, the streak alert, the sources and the quick button', () => {
  assert.match(source, /const quickPill = el\('span', \{ class: 'quickpill', hidden: true, text: 'QUICK ONLY', title: 'Quick tasks only: Daily set, claims, Read to earn and check-in\. No searches\.' \}\);/);
  assert.match(source, /el\('div', \{ class: 'subrow' \}, autoPill, quickPill, el\('span', \{ class: 'subtitle', text: 'runs by itself' \}\), edgePill\)/);
  assert.match(source, /const fcProj = el\('div', \{ class: 'fc-proj', hidden: true, text: '' \}\);/);
  assert.match(source, /fcBars, fcLine, fcProj\);/);
  assert.match(source, /const quickBtn = el\('button', \{ class: 'autoday quickonly', type: 'button', 'aria-pressed': 'false', title: 'Quick tasks only: Daily set, claims, Read to earn, check-in and More activities\. No searches, no Explore cards, no punch cards\.' \},/);
  assert.match(source, /const streakAlertLine = el\('div', \{ class: 'streakalert', hidden: true, 'data-level': 'today', text: '' \}\);/);
  assert.match(source, /const sourceCard = el\('section', \{ class: 'sourcecard', hidden: true, 'aria-label': 'Points by source' \},/);
  assert.match(source, /card\.insertBefore\(streakAlertLine, riskLine\);/);
  assert.match(source, /card\.insertBefore\(quickBtn, autoDay\);/);
  assert.match(source, /card\.insertBefore\(sourceCard, todayBox\);/);
  assert.match(source, /Object\.assign\(refs, \{ forecastCard: forecastCard, fcAvg: fcAvg, fcBars: fcBars, fcLine: fcLine, fcProj: fcProj \}\);/);
  assert.match(source, /refs\.quickBtn = quickBtn;\n\s*refs\.quickPill = quickPill;/);
  assert.match(source, /refs\.streakAlertLine = streakAlertLine;\n\s*refs\.restoreCard = restoreCard;\n\s*refs\.srLine = srLine;\n\s*refs\.sourceCard = sourceCard;\n\s*refs\.srcSum = srcSum;\n\s*refs\.srcList = srcList;\n\s*refs\.srcFoot = srcFoot;/);
  assert.match(source, /quickBtn\.addEventListener\('click', function \(\) \{\n\s*toggleQuickOnly\(\);\n\s*\}\);/);
  assert.match(source, /if \(refs\.quickPill\) refs\.quickPill\.hidden = !state\.quickOnly;/);
  assert.match(source, /refs\.quickBtn\.setAttribute\('aria-pressed', state\.quickOnly \? 'true' : 'false'\);/);
  assert.match(source, /refs\.card\.setAttribute\('data-quick', state\.quickOnly \? 'true' : 'false'\);/);
  assert.match(source, /paintForecast\(\);\n\s*paintSources\(\);\n\s*paintStreakAlert\(\);\n\s*paintStreakRestore\(\);\n\s*paintWeekRecap\(\);/);
  assert.match(source, /const proj = signedOut \? null : pointsProjection\(readPtsHistory\(\), todayKey\(\), stats\.points\);/);
  assert.match(source, /refs\.fcProj\.textContent = showProj \? proj\.line : '';/);
  assert.match(source, /function paintSources\(\) \{/);
  assert.match(source, /function paintStreakAlert\(\) \{/);
  assert.match(source, /refs\.srcSum\.textContent = 'this week \+' \+ fmtPts\(so\.week\) \+ ' pts';/);
  assert.match(source, /refs\.srcFoot\.textContent = 'today \+' \+ fmtPts\(so\.today\) \+ ' pts · this month \+' \+ fmtPts\(so\.month\) \+ ' pts';/);
  assert.match(source, /const show = !!\(alert && alert\.on && !guard\);/);
  assert.match(source, /'\.quickpill\{[^']*color:var\(--brass\)[^']*\}',/);
  assert.match(source, /'\.quickpill\[hidden\]\{display:none\}',/);
  assert.match(source, /'\.streakalert\{[^']*\}',/);
  assert.match(source, /'\.streakalert\[hidden\]\{display:none\}',/);
  assert.match(source, /'\.streakalert\[data-level="off"\]\{[^']*\}',/);
  assert.match(source, /'\.sourcecard\{[^']*\}',/);
  assert.match(source, /'\.sourcecard\[hidden\]\{display:none\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.sourcecard\{display:none\}',/);
  assert.match(source, /'\.fc-proj\{[^']*\}',/);
  assert.match(source, /'\.fc-proj\[hidden\]\{display:none\}',/);
  const css = source.slice(source.indexOf("'.agentcard{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css.slice(0, css.indexOf("].join('\\n')"))), false, 'the panel CSS has no hex colors');
});

test('3.44.0: the popup shows the quick button, the streak line, the projection and the sources', () => {
  const html = ext('popup.html');
  const js = ext('popup.js');
  const css = ext('popup.css');
  assert.match(html, /<button id="quick" class="btn" type="button" title="Quick tasks only: Daily set, claims, Read to earn and check-in\. No searches \(Alt\+Shift\+Q\)" aria-pressed="false">Quick tasks<\/button>/);
  assert.match(html, /<p class="streakline" id="streakline" hidden><\/p>/);
  assert.match(html, /<div class="forecast-proj" id="forecastProj" hidden><\/div>/);
  assert.match(html, /<section class="sources" id="sources" hidden aria-label="Points by source">\n\s*<div class="sources-head"><span class="sources-title">Points by source<\/span><span class="sources-sum" id="sourcesSum"><\/span><\/div>\n\s*<div class="sources-list" id="sourcesList" role="list"><\/div>\n\s*<div class="sources-footrow"><div class="sources-foot" id="sourcesFoot"><\/div><button class="sources-copy" id="sourcesCopy" type="button">copy sources<\/button><span class="sources-say" id="sourcesSay" role="status" aria-live="polite"><\/span><\/div>\n\s*<\/section>/);
  assert.match(js, /if \(st && st\.quick\) bits\.push\('quick tasks only'\);/);
  assert.match(js, /const skEl = \$\('streakline'\);\n\s*if \(skEl\) \{\n\s*const sk = st && st\.streakAlert \? st\.streakAlert : null;\n\s*const showSk = !!\(sk && sk\.on && !\(st && st\.guard\)\);/);
  assert.match(js, /const prEl = \$\('forecastProj'\);\n\s*if \(prEl\) \{\n\s*const pr = st && st\.projection \? st\.projection : null;\n\s*prEl\.hidden = !\(pr && pr\.on\);\n\s*prEl\.textContent = pr && pr\.on \? pr\.line : '';/);
  assert.match(js, /const sr = st && st\.sources \? st\.sources : null;\n\s*const srBox = \$\('sources'\);/);
  assert.match(js, /\$\('sourcesSum'\)\.textContent = 'this week \+' \+ fmt\(sr\.week\) \+ ' pts';/);
  assert.match(js, /\$\('sourcesFoot'\)\.textContent = 'today \+' \+ fmt\(sr\.today\) \+ ' pts · this month \+' \+ fmt\(sr\.month\) \+ ' pts';/);
  assert.match(js, /\$\('quick'\)\.setAttribute\('aria-pressed', st && st\.quick \? 'true' : 'false'\);/);
  assert.match(js, /\$\('quick'\)\.classList\.toggle\('on', !!\(st && st\.quick\)\);/);
  assert.match(js, /\$\('quick'\)\.disabled = !tab \|\| !injected \|\| blocked \|\| suspended;/);
  assert.match(js, /const map = \{ s: 'start', x: 'stop', d: 'daily', q: 'quick', p: 'snooze', t: 'tomorrow' \};/);
  assert.match(js, /\$\('quick'\)\.addEventListener\('click', function \(\) \{ command\('quick'\); \}\);/);
  assert.match(css, /\.streakline \{\n  margin: 6px 14px 0;/);
  assert.match(css, /\.streakline\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.forecast-proj \{ margin-top: 4px;/);
  assert.match(css, /\.forecast-proj\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.sources \{ margin: 8px 14px 0;/);
  assert.match(css, /\.sources\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.btn\.on \{ border-color: rgba\(233, 176, 74, \.6\); background: rgba\(233, 176, 74, \.14\); color: #f3d08a; \}/);
  assert.match(css, /\.wrap\.compact \.money, \.wrap\.compact \.sources, \.wrap\.compact \.goal/);
});

test('3.44.0: the hook payload, the quick command and the exports', () => {
  assert.match(source, /projection: \(typeof pointsProjection === 'function' && stats\.signedIn !== false\) \? pointsProjection\(readPtsHistory\(\), todayKey\(\), stats\.points\) : null,/);
  assert.match(source, /sources: \(typeof pointsBySource === 'function' && stats\.signedIn !== false\) \? pointsBySource\(Date\.now\(\)\) : null,/);
  assert.match(source, /streakAlert: \(typeof streakAlert === 'function' && stats\.signedIn !== false\) \? \(function \(\) \{/);
  assert.match(source, /quick: !!state\.quickOnly,/);
  assert.match(source, /quick: function \(\) \{ toggleQuickOnly\(\); return true; \},/);
  assert.match(source, /pointsProjection: pointsProjection,\n\s*pointsBySource: pointsBySource,\n\s*nextGiftCard: nextGiftCard,/);
  assert.match(source, /streakAlert: streakAlert,\n\s*streakRestore: streakRestore,\n\s*noteStreak: noteStreak,\n\s*readStreakLog: readStreakLog,\n\s*dismissStreakRestore: dismissStreakRestore,\n\s*toggleQuickOnly: toggleQuickOnly,\n\s*streakDailyDue: streakDailyDue,/);
});

test('3.44.0: the docs, the gates and the package cover 3.49.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const features = fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8');
  const changes = fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.44.0.md'), 'utf8');
  assert.match(features, /\*\*Forecast 7-30, streak alert, points by source, quick tasks\*\* \(3\.44\.0\)/);
  assert.match(changes, /## What 3\.49\.0 changes/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(safety, /## The forecast, the streak alert, the sources and quick tasks/);
  assert.match(agentDoc, /## The forecast, the streak alert, the sources and quick tasks \(3\.44\.0\)/);
  assert.match(research, /# Round 3\.44\.0/);
  assert.match(research, /25 \/ 50 \/ 100 pts/);
  assert.match(research, /STAR bonus/);
  assert.match(research, /Stamp bonus/);
  assert.match(research, /Default search engine bonus/);
  const agentGate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  const popupGate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(agentGate, /add\('hookQuick'/);
  assert.match(agentGate, /add\('quickMode'/);
  assert.match(agentGate, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(popupGate, /add\('popupQuick'/);
  assert.match(popupGate, /add\('popupQuickClick'/);
  assert.match(popupGate, /payload\.version === '3\.49\.0'/);
  assert.match(render, /ra_whatsnew_v1: JSON\.stringify\('3\.49\.0'\)/);
  assert.match(render, /New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes/);
  assert.ok(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip')), 'the 3.49.0 zip exists');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension carries the same userscript');
});
