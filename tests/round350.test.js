'use strict';

// 3.5.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) weekRecap gives this week vs last week, the best day, the streak and the goal tracker;
// 3) weekRecap handles the goal edge cases (reached, coupon, no pace, one day);
// 4) the panel has the weekly report card and the goal picker button;
// 5) openGoalPicker opens the goal form from the weekly card;
// 6) the hook payload carries the week report, the what's new list and the goal command;
// 7) the extension version is 3.5.0 everywhere;
// 8) the extension popup shows the weekly report and the update card;
// 9) the popup update card reads the update state and the what's new list;
// 10) the docs cover 3.5.0;
// 11) the Edge gate tool covers the weekly report and the update card;
// 12) the popup gate tool checks the weekly report and the update card in Edge;
// 13) the render tool covers the weekly report card;
// 14) the package covers 3.5.0.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

const histSrc = source.slice(source.indexOf('    function dayEarned(history, key) {'), source.indexOf('    // 3.0.2: the streak calendar'));
const goalSrc = source.slice(source.indexOf('    function goalMath(have, need, pace, coupon) {'), source.indexOf('    // 2.51.0: what the points are worth in dollars'));

function recapLib() {
  const deps = { todayKey: () => '2026-12-25' };
  const names = Object.keys(deps);
  const body = histSrc + '\n' + goalSrc + '\nreturn { weekRecap, historyWeeks, historySummary, historyDays, goalMath, goalForecast, fmtPts };';
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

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

test('3.5.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.match(source, /function whatsNewText\(\) \{\n\s*return 'New in ' \+ VERSION \+ ': ' \+ WHATS_NEW\.map\(function \(it\) \{ return it\.text; \}\)\.join\(' · '\);/);
});

test('3.5.0: weekRecap gives this week vs last week, the best day, the streak and the goal tracker', () => {
  const lib = recapLib();
  const wHist = mkHist('2026-12-25', 14, (b) => ({ points: 3200, lifetime: 40000, today: b >= 7 ? 100 : (b === 3 ? 180 : 120) }));
  const rec = lib.weekRecap(wHist, '2026-12-25', { days: 111, atRisk: false }, { title: '1 month Game Pass Ultimate', have: 3200, need: 15000, pace: 120, coupon: 0 });
  assert.equal(rec.range, 'Dec 19 – Dec 25');
  assert.equal(rec.thisWeek, 900);
  assert.equal(rec.lastWeek, 700);
  assert.equal(rec.days, 7);
  assert.equal(rec.prevDays, 7);
  assert.equal(rec.delta, 200);
  assert.equal(rec.deltaKind, 'up');
  assert.equal(rec.deltaText, '+200 pts vs last week');
  assert.equal(rec.deltaPct, 29);
  assert.deepEqual(rec.best, { key: '2026-12-22', label: '12/22', earned: 180 });
  assert.equal(rec.streakDays, 111);
  assert.equal(rec.atRisk, false);
  assert.equal(rec.days7.length, 7);
  assert.equal(rec.days7[6].key, '2026-12-25');
  assert.equal(rec.days7[6].today, true);
  assert.equal(rec.goal.title, '1 month Game Pass Ultimate');
  assert.equal(rec.goal.have, 3200);
  assert.equal(rec.goal.need, 15000);
  assert.equal(rec.goal.missing, 11800);
  assert.equal(rec.goal.percent, 21.3);
  assert.equal(rec.goal.days, 99);
  assert.equal(rec.goal.pace, 120);
  assert.equal(rec.goal.reached, false);
  assert.equal(rec.goal.reachedWithCoupon, false);
  assert.equal(rec.goal.pctText, '21%');
  assert.equal(rec.goal.line, '11,800 pts to go · ~99 days at 120/day');
  assert.equal(rec.goal.dateKey, '2027-04-03');
  assert.equal(rec.goal.date, 'Apr 3, 2027');
  assert.equal(rec.text, 'this week +900 pts · avg 129/day · last week +700 pts · +200 pts vs last week · best day 180 pts on 12/22 · streak 111 days');

  const downHist = mkHist('2026-12-25', 14, (b) => ({ points: 3200, lifetime: 40000, today: b >= 7 ? 120 : 120 }));
  const down = lib.weekRecap(downHist, '2026-12-25', null, null);
  assert.equal(down.thisWeek, 840);
  assert.equal(down.lastWeek, 840);
  assert.equal(down.delta, 0);
  assert.equal(down.deltaKind, 'same');
  assert.equal(down.deltaText, 'same as last week');
  assert.equal(down.deltaPct, 0);
  assert.equal(down.streakDays, null);
  assert.equal(down.goal, null);
  assert.equal(down.text, 'this week +840 pts · avg 120/day · last week +840 pts · same as last week · best day 120 pts on 12/19');

  const lowHist = mkHist('2026-12-25', 14, (b) => ({ points: 3200, lifetime: 40000, today: b >= 7 ? 100 : 120 }));
  const low = lib.weekRecap(lowHist, '2026-12-25', null, null);
  assert.equal(low.thisWeek, 840);
  assert.equal(low.lastWeek, 700);
  assert.equal(low.delta, 140);
  assert.equal(low.deltaKind, 'up');
  assert.equal(low.deltaPct, 20);

  const firstHist = mkHist('2026-12-25', 3, () => ({ points: 3200, lifetime: 40000, today: 120 }));
  const first = lib.weekRecap(firstHist, '2026-12-25', null, null);
  assert.equal(first.thisWeek, 360);
  assert.equal(first.lastWeek, 0);
  assert.equal(first.days, 3);
  assert.equal(first.prevDays, 0);
  assert.equal(first.deltaKind, 'first');
  assert.equal(first.deltaText, 'first week');
  assert.equal(first.deltaPct, null);
  assert.equal(first.text, 'this week +360 pts · avg 120/day · first week · best day 120 pts on 12/23');

  assert.equal(lib.weekRecap({}, '2026-12-25', null, null), null, 'no recorded day and no streak: null');
  assert.equal(lib.weekRecap(null, '2026-12-25', null, null), null);
  assert.equal(lib.weekRecap({}, 'bad-date', { days: 5 }, null), null);
  const streakOnly = lib.weekRecap({}, '2026-12-25', { days: 5, atRisk: true }, null);
  assert.equal(streakOnly.thisWeek, 0);
  assert.equal(streakOnly.lastWeek, 0);
  assert.equal(streakOnly.deltaKind, 'first');
  assert.equal(streakOnly.best, null);
  assert.equal(streakOnly.streakDays, 5);
  assert.equal(streakOnly.atRisk, true);
  assert.equal(streakOnly.text, 'this week +0 pts · first week · streak 5 days');
});

test('3.5.0: weekRecap handles the goal edge cases', () => {
  const lib = recapLib();
  const hist = mkHist('2026-12-25', 7, () => ({ points: 3200, lifetime: 40000, today: 120 }));
  const reached = lib.weekRecap(hist, '2026-12-25', null, { title: '1 month Game Pass Ultimate', have: 15000, need: 15000, pace: 120, coupon: 0 });
  assert.equal(reached.goal.reached, true);
  assert.equal(reached.goal.missing, 0);
  assert.equal(reached.goal.days, 0);
  assert.equal(reached.goal.percent, 100);
  assert.equal(reached.goal.pctText, 'ready');
  assert.equal(reached.goal.line, 'goal reached · 15,000 pts');
  assert.equal(reached.goal.date, '');

  const coupon = lib.weekRecap(hist, '2026-12-25', null, { title: '1 month Game Pass Ultimate', have: 14850, need: 15000, pace: 120, coupon: 200 });
  assert.equal(coupon.goal.reached, false);
  assert.equal(coupon.goal.reachedWithCoupon, true);
  assert.equal(coupon.goal.coupon, 200);
  assert.equal(coupon.goal.missing, 150);
  assert.equal(coupon.goal.pctText, '99%');
  assert.equal(coupon.goal.line, 'ready with your 200 pts coupon');
  assert.equal(coupon.goal.date, '');

  const noPace = lib.weekRecap(hist, '2026-12-25', null, { title: '1 month Game Pass Ultimate', have: 3200, need: 15000, pace: 0, coupon: 0 });
  assert.equal(noPace.goal.days, null);
  assert.equal(noPace.goal.pace, null);
  assert.equal(noPace.goal.line, '11,800 pts to go · needs a daily pace');
  assert.equal(noPace.goal.date, '');

  const oneDay = lib.weekRecap(hist, '2026-12-25', null, { title: '1 month Game Pass Ultimate', have: 14900, need: 15000, pace: 120, coupon: 0 });
  assert.equal(oneDay.goal.missing, 100);
  assert.equal(oneDay.goal.days, 1);
  assert.equal(oneDay.goal.line, '100 pts to go · ~1 day at 120/day');
  assert.equal(oneDay.goal.dateKey, '2026-12-26');
  assert.equal(oneDay.goal.date, 'Dec 26');

  const noGoal = lib.weekRecap(hist, '2026-12-25', null, null);
  assert.equal(noGoal.goal, null);
  const zeroNeed = lib.weekRecap(hist, '2026-12-25', null, { title: 'x', have: 3200, need: 0, pace: 120, coupon: 0 });
  assert.equal(zeroNeed.goal, null);
  const noTitle = lib.weekRecap(hist, '2026-12-25', null, { title: '', have: 3200, need: 15000, pace: 120, coupon: 0 });
  assert.equal(noTitle.goal, null);
  const noHave = lib.weekRecap(hist, '2026-12-25', null, { title: 'x', have: null, need: 15000, pace: 120, coupon: 0 });
  assert.equal(noHave.goal, null);
});

test('3.5.0: the panel has the weekly report card and the goal picker button', () => {
  assert.match(source, /const wrRange = el\('span', \{ class: 'wr-range', text: '' \}\);/);
  assert.match(source, /const wrDelta = el\('span', \{ class: 'wr-delta', text: '', 'data-kind': 'same' \}\);/);
  assert.match(source, /const wrGoalBtn = el\('button', \{ class: 'wr-goal-btn', type: 'button', text: 'set goal', title: 'Pick a reward from your live catalog or set your own goal', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); openGoalPicker\(\); \} \} \}\);/);
  assert.match(source, /const wrCsv = el\('button', \{ class: 'csvexport wr-csv', type: 'button', text: 'export CSV', title: 'Download the points history as a CSV file', 'aria-label': 'Export the points history to CSV', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); exportHistoryCsv\(\); \} \} \}\);/);
  assert.match(source, /const weekRecapCard = el\('section', \{ class: 'weekrecap', hidden: true, 'aria-label': 'Weekly report' \},\n\s*el\('div', \{ class: 'wr-head' \}, wrTitle, wrView, wrRange, wrDelta\),\n\s*el\('div', \{ class: 'wr-stats' \},/);
  assert.match(source, /el\('div', \{ class: 'wr-foot' \}, wrTasks, wrCopy, wrSave, wrSay, wrCsv\)\);/);
  assert.match(source, /card\.insertBefore\(weekRecapCard, todayBox\);/);
  assert.match(source, /refs\.wrSaved = wrSaved;\n\s*refs\.weekRecap = weekRecapCard;\n\s*refs\.wrTitle = wrTitle;\n\s*refs\.wrView = wrView;\n\s*refs\.wrRange = wrRange;/);
  assert.match(source, /refs\.wrCsv = wrCsv;/);
  assert.match(source, /function paintWeekRecap\(\) \{/);
  assert.match(source, /const week = signedOut \? null : weekRecap\(hist, today, info, goalIn\);/);
  assert.match(source, /refs\.weekRecap\.hidden = !show;/);
  assert.match(source, /refs\.wrDelta\.setAttribute\('data-kind', rec\.deltaKind\);/);
  assert.match(source, /refs\.wrThis\.textContent = '\+' \+ fmtPts\(yearView \? rec\.thisYear : \(monthView \? rec\.thisMonth : rec\.thisWeek\)\) \+ ' pts';/);
  assert.match(source, /refs\.wrPrev\.textContent = '\+' \+ fmtPts\(yearView \? rec\.lastYear : \(monthView \? rec\.lastMonth : rec\.lastWeek\)\) \+ ' pts';/);
  assert.match(source, /refs\.wrBest\.textContent = best \? fmtPts\(best\.earned\) \+ ' pts' : '—';/);
  assert.match(source, /refs\.wrBestLabel\.textContent = best \? 'best · ' \+ best\.label : \(yearView \? 'best month' : 'best day'\);/);
  assert.match(source, /refs\.wrStreak\.textContent = rec\.streakDays != null \? rec\.streakDays \+ \(rec\.streakDays === 1 \? ' day' : ' days'\) : '—';/);
  assert.match(source, /refs\.wrGoalBtn\.textContent = 'change goal';/);
  assert.match(source, /refs\.wrGoalBtn\.textContent = 'set goal';/);
  assert.match(source, /refs\.wrGoalTitle\.textContent = 'no goal yet';/);
  assert.match(source, /refs\.wrGoalLine\.textContent = 'pick a reward to track it here';/);
  assert.match(source, /refs\.wrTasks\.textContent = tasksOn \? tasks\.actions \+ \(tasks\.actions === 1 \? ' task done' : ' tasks done'\) \+ \(tasks\.savedText \? ' · ' \+ tasks\.savedText \+ ' saved' : ''\) : '';/);
  assert.match(source, /refs\.weekRecap\.title = rec\.text \+ ' · ' \+ rec\.range;/);
  assert.match(source, /paintForecast\(\);\n\s*paintSources\(\);\n\s*paintStreakAlert\(\);\n\s*paintStreakRestore\(\);\n\s*paintWeekRecap\(\);/);
  assert.match(source, /'\.weekrecap\{margin:8px 14px 0;padding:9px 11px 8px;border-radius:16px;border:1px solid color-mix\(in srgb,var\(--brass\) 28%,var\(--line\)\);background:linear-gradient\(160deg,color-mix\(in srgb,var\(--brass\) 8%,var\(--panel2\)\) 0%,color-mix\(in srgb,var\(--panel2\) 55%,transparent\) 62%\);display:flex;flex-direction:column;gap:6px\}',/);
  assert.match(source, /'\.wr-head\{display:flex;align-items:center;gap:7px;min-width:0\}',/);
  assert.match(source, /'\.wr-stats\{display:flex;gap:6px\}',/);
  assert.match(source, /'\.wr-goal\{display:flex;flex-direction:column;gap:2px\}',/);
  assert.match(source, /'\.wr-foot\{display:flex;align-items:center;gap:8px\}',/);
  assert.match(source, /'\.wr-goal-btn\{flex:0 0 auto;border:1px solid var\(--line\);background:color-mix\(in srgb,var\(--bg\) 40%,transparent\);color:var\(--dim\);border-radius:8px;padding:1px 6px;font-size:9\.5px;font-weight:700;cursor:pointer;transition:border-color \.15s ease,color \.15s ease,transform \.15s ease\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.weekline\{display:none\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.weekcard\{display:none\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.weekrecap\{margin-top:3px;padding:4px 10px 3px;border-radius:14px;gap:2px\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\]\.goal-open \.goal\{display:block\}',/);
  assert.match(source, /'@media \(prefers-reduced-motion:reduce\)\{\.wr-goal-fill,\.wr-goal-btn\{transition:none\}\}',/);
  const css = source.slice(source.indexOf("'.agentcard{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css.slice(0, css.indexOf("].join('\\n')"))), false, 'the weekly report CSS has no hex colors');
});

test('3.5.0: openGoalPicker opens the goal form from the weekly card', () => {
  assert.match(source, /function openGoalPicker\(\) \{\n\s*state\.panelOpen = true;\n\s*save\(\);\n\s*render\(\);\n\s*const form = refs\.goalForm;\n\s*if \(form\) form\.hidden = false;\n\s*if \(refs\.card\) refs\.card\.classList\.add\('goal-open'\);\n\s*goalSelSig = '';\n\s*paintGoal\(\);/);
  assert.match(source, /goalBtnEdit\.addEventListener\('click', function \(\) \{\n\s*const form = refs\.goalForm;\n\s*const wasOpen = !form\.hidden;\n\s*form\.hidden = wasOpen;\n\s*if \(refs\.card\) refs\.card\.classList\.toggle\('goal-open', !form\.hidden\);/);
  assert.match(source, /goalForm\.hidden = true;\n\s*if \(refs\.card\) refs\.card\.classList\.remove\('goal-open'\);\n\s*goalSelSig = '';\n\s*render\(\);\n\s*\}\);\n\s*goalClear\.addEventListener\('click', function \(\) \{\n\s*goalState = null;\n\s*writeGoal\(null\);\n\s*goalForm\.hidden = true;\n\s*if \(refs\.card\) refs\.card\.classList\.remove\('goal-open'\);/);
});

test('3.5.0: the hook payload carries the week report, the what\'s new list and the goal command', () => {
  assert.match(source, /week: \(typeof weekRecap === 'function' && stats\.signedIn !== false\) \? weekRecap\(readPtsHistory\(\), todayKey\(\), recapInfo\(\), recapGoal\(\)\) : null,/);
  assert.match(source, /month: \(typeof monthRecap === 'function' && stats\.signedIn !== false\) \? monthRecap\(readPtsHistory\(\), todayKey\(\), recapInfo\(\), recapGoal\(\)\) : null,/);
  assert.match(source, /whatsNew: WHATS_NEW\.map\(function \(w\) \{ return \{ v: w\.v, text: w\.text \}; \}\),/);
  assert.match(source, /goal: function \(\) \{ openGoalPicker\(\); return true; \},/);
  assert.match(source, /weekRecap: weekRecap,\n\s*monthRecap: monthRecap,\n\s*yearRecap: yearRecap,\n\s*goalTracker: goalTracker,\n\s*goalCelebrate: goalCelebrate,\n\s*yearHeatmap: yearHeatmap,\n\s*inQuietHours: inQuietHours,\n\s*quietEndAt: quietEndAt,\n\s*quietNow: quietNow,\n\s*distractionPause: distractionPause,\n\s*recapText: recapText,\n\s*weekReport: weekReport,\n\s*monthReport: monthReport,\n\s*yearReport: yearReport,\n\s*weekSummary: weekSummary,/);
  assert.match(source, /historyWeeks: historyWeeks,/);
  assert.match(source, /openGoalPicker: openGoalPicker,/);
});

test('3.5.0: the extension version is 3.5.0 everywhere', () => {
  const manifest = JSON.parse(ext('manifest.json'));
  assert.equal(manifest.version, '3.49.0');
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('update.js'), /Rewards Automator 3\.49\.0 - update page\./);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0 - Edge extension background/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0 - Edge extension content script/);
  assert.match(ext('popup.html'), /v3\.49\.0/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  const copy = fs.readFileSync(path.join(root, 'extension', 'rewards-automator.user.js'), 'utf8');
  assert.match(copy, /\/\/ @version\s+3\.49\.0/);
  assert.match(copy, /const VERSION = '3\.49\.0';/);
});

test('3.5.0: the extension popup shows the weekly report and the update card', () => {
  const html = ext('popup.html');
  assert.match(html, /<section class="week" id="week" hidden aria-label="Weekly report">/);
  assert.match(html, /<div class="week-head"><span class="week-title" id="weekTitle">Weekly report<\/span><span class="week-range" id="weekRange"><\/span><span class="week-delta" id="weekDelta" data-kind="same"><\/span><\/div>/);
  assert.match(html, /<b class="week-val pts" id="weekThis">–<\/b>/);
  assert.match(html, /<b class="week-val prev" id="weekPrev">–<\/b>/);
  assert.match(html, /<b class="week-val best" id="weekBest">–<\/b><span class="week-label" id="weekBestLabel">best day<\/span>/);
  assert.match(html, /<b class="week-val streak" id="weekStreak">–<\/b>/);
  assert.match(html, /<div class="week-goal" id="weekGoal" data-kind="open">/);
  assert.match(html, /<button class="week-goal-btn" id="weekGoalBtn" type="button">set goal<\/button>/);
  assert.match(html, /<span class="week-goal-fill" id="weekGoalFill"><\/span>/);
  assert.match(html, /<div class="week-goal-line" id="weekGoalLine"><\/div>/);
  assert.match(html, /<section class="update" id="update" hidden aria-label="Version and updates">/);
  assert.match(html, /<span class="update-state" id="updateState" data-state="idle">not checked yet<\/span>/);
  assert.match(html, /<div class="update-line" id="updateLine">v3\.49\.0<\/div>/);
  assert.match(html, /<div class="update-meta" id="updateMeta">auto-check every 6 h<\/div>/);
  assert.match(html, /<button class="update-btn" id="updateNow" type="button" hidden>Update now →<\/button>/);
  assert.match(html, /<button class="update-link" id="updateCheck" type="button">Check now<\/button>/);
  assert.match(html, /<ul class="update-whats-list" id="updateWhatsList"><\/ul>/);
  const js = ext('popup.js');
  assert.match(js, /const wk = st && st\.week \? st\.week : null;/);
  assert.match(js, /\$\('weekDelta'\)\.setAttribute\('data-kind', rec\.deltaKind \|\| 'same'\);/);
  assert.match(js, /\$\('weekThis'\)\.textContent = '\+' \+ fmt\(yearView \? rec\.thisYear : \(monthView \? rec\.thisMonth : rec\.thisWeek\)\) \+ ' pts';/);
  assert.match(js, /\$\('weekPrev'\)\.textContent = '\+' \+ fmt\(yearView \? rec\.lastYear : \(monthView \? rec\.lastMonth : rec\.lastWeek\)\) \+ ' pts';/);
  assert.match(js, /\$\('weekBest'\)\.textContent = best \? fmt\(best\.earned\) \+ ' pts' : '–';/);
  assert.match(js, /\$\('weekBestLabel'\)\.textContent = best \? 'best · ' \+ best\.label : \(yearView \? 'best month' : 'best day'\);/);
  assert.match(js, /\$\('weekStreak'\)\.textContent = rec\.streakDays != null \? rec\.streakDays \+ \(rec\.streakDays === 1 \? ' day' : ' days'\) : '–';/);
  assert.match(js, /\$\('weekGoalTitle'\)\.textContent = wg\.title;/);
  assert.match(js, /\$\('weekGoalPct'\)\.textContent = wg\.pctText;/);
  assert.match(js, /\$\('weekGoalLine'\)\.textContent = wg\.line;/);
  assert.match(js, /\$\('weekGoalBtn'\)\.textContent = 'change goal';/);
  assert.match(js, /\$\('weekGoalBtn'\)\.textContent = 'set goal';/);
  assert.match(js, /\$\('weekGoalBtn'\)\.hidden = !\(tab && injected\);/);
  assert.match(js, /\$\('weekGoalBtn'\)\.addEventListener\('click', async function \(\) \{\n\s*if \(!tab \|\| !injected\) return;\n\s*await send\(tab\.id, \{ t: 'ra-cmd', cmd: 'goal' \}\);\n\s*window\.close\(\);\n\}\);/);
  const css = ext('popup.css');
  assert.match(css, /\.week\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.week-delta\[data-kind="up"\] \{ color: var\(--ok\); border-color: rgba\(103, 211, 145, \.45\); background: rgba\(103, 211, 145, \.1\); \}/);
  assert.match(css, /\.week-delta\[data-kind="down"\] \{ color: var\(--warn\); border-color: rgba\(240, 197, 90, \.45\); background: rgba\(240, 197, 90, \.1\); \}/);
  assert.match(css, /\.week-goal-btn\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.update\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.update-state\[data-state="latest"\] \{ color: var\(--ok\); border-color: rgba\(103, 211, 145, \.45\); background: rgba\(103, 211, 145, \.1\); \}/);
  assert.match(css, /\.update-state\[data-state="newer"\] \{ color: var\(--brass\); border-color: rgba\(233, 176, 74, \.45\); background: rgba\(233, 176, 74, \.1\); \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.week-goal-fill \{ transition: none; \} \}/);
});

test('3.5.0: the popup update card reads the update state and the what\'s new list', () => {
  const js = ext('popup.js');
  assert.match(js, /const FALLBACK_WHATS_NEW = \[\n\s*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\];/);
  assert.match(js, /function agoText\(at\) \{/);
  assert.match(js, /if \(s < 60\) return 'just now';/);
  assert.match(js, /if \(m < 60\) return m \+ ' min ago';/);
  assert.match(js, /if \(h < 24\) return h \+ ' h ago';/);
  assert.match(js, /const d = Math\.round\(h \/ 24\);\n  return d \+ \(d === 1 \? ' day ago' : ' days ago'\);/);
  assert.match(js, /function paintUpdate\(\) \{/);
  assert.match(js, /const state = !info \? 'idle' : \(info\.state === 'newer' \? 'newer' : \(info\.state === 'error' \? 'error' : 'latest'\)\);/);
  assert.match(js, /stEl\.textContent = state === 'newer' \? 'update ready' : state === 'error' \? 'offline' : state === 'latest' \? 'up to date' : 'not checked yet';/);
  assert.match(js, /\$\('updateLine'\)\.textContent = state === 'newer' && latest \? 'v' \+ version \+ ' → v' \+ latest \+ ' ready' : 'v' \+ version \+ \(latest \? ' · latest v' \+ latest : ' · latest unknown'\);/);
  assert.match(js, /\$\('updateMeta'\)\.textContent = 'auto-check every 6 h' \+ \(when \? ' · checked ' \+ when : ' · not checked yet'\);/);
  assert.match(js, /\$\('updateNow'\)\.hidden = state !== 'newer';/);
  assert.match(js, /const list = \(status && Array\.isArray\(status\.whatsNew\) && status\.whatsNew\.length\) \? status\.whatsNew : FALLBACK_WHATS_NEW;/);
  assert.match(js, /list\.slice\(0, 3\)\.forEach\(function \(w\) \{/);
  assert.match(js, /paintUpdate\(\);\n\}/);
  assert.match(js, /\$\('updateCheck'\)\.addEventListener\('click', async function \(\) \{\n\s*const btn = \$\('updateCheck'\);\n\s*btn\.textContent = 'checking…';\n\s*\$\('updateState'\)\.textContent = 'checking…';\n\s*\$\('updateState'\)\.setAttribute\('data-state', 'idle'\);\n\s*const res = await bg\(\{ t: 'ra-update-check' \}\);\n\s*if \(res && res\.state\) updateInfo = res;\n\s*else await loadUpdate\(\);\n\s*paint\(\);\n\s*btn\.textContent = 'Check now';\n\}\);/);
  assert.match(js, /\$\('updateNow'\)\.addEventListener\('click', function \(\) \{\n\s*chrome\.tabs\.create\(\{ url: chrome\.runtime\.getURL\('update\.html'\) \}\);\n\}\);/);
});

test('3.5.0: the docs cover 3.5.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs/SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs/AGENT.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.5.0.md'), 'utf8');
  assert.match(readme, /## What 3\.5\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(readme, /Weekly report, update card/);
  assert.match(readme, /weekRecap\(history, today, streak, goal\)/);
  assert.match(readme, /openGoalPicker/);
  assert.match(readme, /New in 3\.5\.0: weekly report, update card, polish · points forecast, streak risk, 1-click setup · warm-up, health score, popup check/);
  assert.match(readme, /tests\/round350\.test\.js/);
  assert.match(readme, /820 checks/);
  assert.match(changelog, /^## 3\.5\.0 - 2026-12-25/m);
  assert.match(changelog, /weekRecap\(history, today, streak, goal\)/);
  assert.match(changelog, /openGoalPicker/);
  assert.match(changelog, /Update now →/);
  assert.match(safety, /## Weekly report and goal/);
  assert.match(safety, /ra_pts_v1/);
  assert.match(safety, /ra_goal_v1/);
  assert.match(agentDoc, /## Weekly report and update card \(3\.5\.0\)/);
  assert.match(agentDoc, /weekRecap\(history, today, streak, goal\)/);
  assert.match(agentDoc, /openGoalPicker\(\)/);
  assert.match(agentDoc, /ra-update-check/);
  assert.match(doc, /# Round 3\.5\.0 — weekly report, update card, polish/);
  assert.match(doc, /## 1\. Research/);
  assert.match(doc, /## 2\. Design/);
  assert.match(doc, /### Weekly report card/);
  assert.match(doc, /### Popup: weekly report and update card/);
  assert.match(doc, /### Extension update UX/);
  assert.match(doc, /tools\/popup-gate\.mjs/);
});

test('3.5.0: the Edge gate tool covers the weekly report and the update card', () => {
  const tool = fs.readFileSync(path.join(root, 'tools/agent-gate.mjs'), 'utf8');
  assert.match(tool, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(tool, /add\('weekRecap',/);
  assert.match(tool, /add\('weekCard',/);
  assert.match(tool, /A\.weekRecap\(wHist, wToday, \{ days: 111, atRisk: false \}, \{ title: '1 month Game Pass Ultimate', have: 3200, need: 15000, pace: 120, coupon: 0 \}\)/);
  assert.match(tool, /A\.weekRecap\(\{ '2026-12-24': \{ today: 50 \}, '2026-12-25': \{ today: 50 \} \}, '2026-12-25', null, null\)/);
  assert.match(tool, /A\.weekRecap\(\{\}, '2026-12-25', null, null\)/);
  assert.match(tool, /ext\.version === '3\.49\.0'/);
  assert.match(tool, /A\.version === '3\.49\.0'/);
  const gate = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  assert.equal(gate.ok, true);
  assert.equal(gate.edge, '159.0.4402.78');
  assert.equal(gate.version, '3.49.0');
  assert.deepEqual(gate.errors, []);
  const names = gate.checks.map((c) => c.name);
  for (const n of ['weekRecap', 'weekCard']) assert.ok(names.includes(n), 'gate check ' + n);
  assert.ok(gate.checks.every((c) => c.ok === true), 'every gate check passes');
  assert.ok(gate.checks.length >= 48, 'at least 28 gate checks');
});

test('3.5.0: the popup gate tool checks the weekly report and the update card in Edge', () => {
  const tool = fs.readFileSync(path.join(root, 'tools/popup-gate.mjs'), 'utf8');
  assert.match(tool, /msedge\.exe/);
  assert.match(tool, /popup-gate\.json/);
  assert.match(tool, /extension', 'popup\.html'/);
  assert.match(tool, /window\.__RA_EXT_HOOK__\.status\(\)/);
  assert.match(tool, /window\.__RA_EXT__ = '3\.49\.0';/);
  for (const n of ['popupWeek', 'popupWeekBars', 'popupWeekGoal', 'popupUpdateIdle', 'popupUpdate', 'popupUpdateCheck', 'popupUpdateReady', 'popupUpdateNow']) {
    assert.match(tool, new RegExp("add\\('" + n + "',"), 'popup gate check ' + n);
  }
  const gate = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(gate.ok, true);
  assert.equal(gate.edge, '159.0.4402.78');
  assert.equal(gate.browser, '159.0.4402.78');
  assert.equal(gate.version, '3.49.0');
  assert.deepEqual(gate.errors, []);
  assert.deepEqual(gate.checks.map((c) => c.name), ['payload', 'payloadForecast', 'payloadRisk', 'payloadSuspended', 'popup', 'popupPlan', 'popupDone', 'popupTrend', 'popupCompact', 'popupSmall', 'popupTier', 'popupTierNext', 'popupQuiet', 'popupTarget', 'popupWeekend', 'popupSnooze', 'popupSnooze15', 'popupWeekTarget', 'popupWeekTargetLine', 'popupWarmup', 'popupHealth', 'popupForecast', 'popupGoal', 'popupWeek', 'popupWeekBars', 'popupWeekGoal', 'popupMoney', 'popupQuick', 'popupQuickClick', 'popupSourcesCopy', 'popupRestore', 'popupRestoreCopy', 'popupRestoreClose', 'popupSmallFixes', 'popupMonth', 'popupCopy', 'popupYear', 'popupCopyYear', 'popupAgent', 'popupRepoAgent', 'popupRisk', 'popupRiskCta', 'popupBadge', 'popupPause', 'popupOnboard', 'popupUpdateIdle', 'popupOnboardOpen', 'popupUpdate', 'popupUpdateCheck', 'popupUpdateReady', 'popupUpdateNow', 'popupSuspended', 'popupAppealCopy', 'popupBack']);
  assert.ok(gate.checks.every((c) => c.ok === true), 'every popup gate check passes');
});

test('3.5.0: the render tool covers the weekly report card', () => {
  const render = fs.readFileSync(path.join(root, 'tools/render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /panel-weekrecap-simple-1440x900\.png/);
  assert.match(render, /panel-weekrecap-goal-open-1440x900\.png/);
  assert.match(render, /panel-weekrecap-cleared-1440x900\.png/);
  assert.match(render, /panel-weekrecap-advanced-1440x900\.png/);
  assert.match(render, /result\.weekRecap = \{/);
  assert.match(render, /weekRecapShown: shown\(sh\.querySelector\('\.weekrecap'\)\),/);
  assert.match(render, /weekRecapGoalBtn: sh\.querySelector\('\.weekrecap \.wr-goal-btn'\) && sh\.querySelector\('\.weekrecap \.wr-goal-btn'\)\.textContent,/);
  assert.match(render, /csvSimpleShown: shown\(sh\.querySelector\('\.weekrecap \.csvexport'\)\),/);
  assert.match(render, /result\.weekRecap\.simple\.delta === '-60 pts vs last week'/);
  assert.match(render, /result\.weekRecap\.simple\.goalLine === '5,654 pts to go ≈ \$4\.71 · ~48 days at 120\/day'/);
  assert.match(render, /result\.weekRecap\.open\.formShown === true && result\.weekRecap\.open\.goalOpen === true/);
  assert.match(render, /result\.weekRecap\.none\.goalTitle === '\$10 Xbox gift card'/);
  assert.match(render, /result\.report\.weekRecapThis === '\+1,491 pts'/);
  assert.match(render, /result\.streakRisk\.weekRecapStreak === '105 days'/);
  assert.match(render, /Rewards Automator v3\\\.49\\\.0/);
});

test('3.5.0: the package covers 3.5.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.5.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(sums, /rewards-automator\.user\.js/);
});
