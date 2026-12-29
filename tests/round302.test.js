'use strict';

// 3.0.3 checks (no browser, no network):
// 1) streakCalendar: the current month as a grid of weeks, streak days,
//    points days, today, future days and the done count;
// 2) streakLineInfo: the Simple streak line text and tone;
// 3) the calendar and the line are wired in the panel (DOM, refs, render);
// 4) the styles: calendar, line, pills row, both themes;
// 5) the research doc and the version pins.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const cssMatch = source.match(/const CSS = \[([\s\S]*?)\]\.join\('\\n'\);/);
assert.ok(cssMatch, 'the CSS array is in the userscript');
const css = cssMatch[1];

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

const calFns = () => {
  const code = [
    extractFn('fmtPts'),
    extractFn('dayEarned'),
    extractFn('streakCalendar'),
    extractFn('streakLineInfo'),
    'return { streakCalendar: streakCalendar, streakLineInfo: streakLineInfo };'
  ].join('\n');
  return new Function(code)();
};

const fns = calFns();
const day = (n) => '2026-12-' + String(n).padStart(2, '0');
const hist = (days, pts) => {
  const h = {};
  days.forEach((d) => { h[d] = { points: 9000, lifetime: 50000, today: pts == null ? 120 : pts }; });
  return h;
};

test('3.0.3: streakCalendar builds the month grid with points days and today', () => {
  const h = hist([day(10), day(11), day(12), day(13), day(14), day(15), day(16), day(17), day(18), day(19), day(20), day(21), day(22), day(23), day(24)]);
  const cal = fns.streakCalendar(h, day(24), 0, false);
  assert.equal(cal.title, 'December 2026');
  assert.equal(cal.year, 2026);
  assert.equal(cal.month, 12);
  assert.equal(cal.cells.length, 31);
  assert.equal(cal.weeks.length, 5, 'Dec 2026 starts on Tuesday: 2 blanks + 31 days = 5 rows');
  assert.equal(cal.weeks[0].length, 7);
  assert.equal(cal.weeks[0][0], null);
  assert.equal(cal.weeks[0][1], null);
  assert.equal(cal.weeks[0][2].day, 1);
  assert.equal(cal.weeks[4][6], null, 'the last row is padded to 7');
  assert.equal(cal.doneCount, 15);
  assert.equal(cal.streakDays, 0);
  assert.equal(cal.cells.filter((c) => c.cls === 'hit').length, 15);
  assert.equal(cal.cells.filter((c) => c.cls === 'off').length, 9);
  assert.equal(cal.cells.filter((c) => c.cls === 'future').length, 7);
  assert.equal(cal.cells.filter((c) => c.today).length, 1);
  const today = cal.cells.find((c) => c.today);
  assert.equal(today.key, day(24));
  assert.equal(today.cls, 'hit');
  assert.equal(today.title, 'Dec 24: today · +120 pts');
  assert.equal(cal.cells[0].title, 'Dec 1: no data');
  assert.equal(cal.cells[9].title, 'Dec 10: +120 pts');
  assert.equal(cal.cells[24].title, 'Dec 25: later this month');
});

test('3.0.3: streakCalendar marks the live streak days and the today ring', () => {
  const h = hist([day(10), day(11), day(12), day(13), day(14), day(15), day(16), day(17), day(18), day(19), day(20), day(21), day(22), day(23), day(24)]);
  const notDone = fns.streakCalendar(h, day(24), 105, false);
  assert.equal(notDone.cells.filter((c) => c.cls === 'on').length, 23, 'the streak ends yesterday when today is not done');
  assert.equal(notDone.cells[0].cls, 'on');
  assert.equal(notDone.cells[22].cls, 'on');
  assert.equal(notDone.cells[23].cls, 'hit', 'today has points but the streak is not kept yet');
  assert.equal(notDone.cells[23].today, true);
  assert.equal(notDone.cells[23].title, 'Dec 24: today · +120 pts');
  assert.equal(notDone.cells[0].title, 'Dec 1: streak day');
  assert.equal(notDone.cells[9].title, 'Dec 10: streak day · +120 pts');
  assert.equal(notDone.doneCount, 24);
  const done = fns.streakCalendar({}, day(24), 3, true);
  assert.equal(done.cells.filter((c) => c.cls === 'on').length, 3, 'days 22, 23 and 24');
  assert.equal(done.cells[21].cls, 'on');
  assert.equal(done.cells[22].cls, 'on');
  assert.equal(done.cells[23].cls, 'on');
  assert.equal(done.cells[23].today, true);
  assert.equal(done.cells[23].title, 'Dec 24: today · streak day');
  assert.equal(done.cells[20].cls, 'off');
  assert.equal(done.doneCount, 3);
  const one = fns.streakCalendar({}, day(24), 1, true);
  assert.equal(one.cells.filter((c) => c.cls === 'on').length, 1);
  assert.equal(one.cells[23].cls, 'on');
  const oneNotDone = fns.streakCalendar({}, day(24), 1, false);
  assert.equal(oneNotDone.cells.filter((c) => c.cls === 'on').length, 1);
  assert.equal(oneNotDone.cells[22].cls, 'on', 'a 1 day streak not done today sits on yesterday');
  assert.equal(oneNotDone.cells[23].cls, 'off');
});

test('3.0.3: streakCalendar handles month edges, recorded zero days and bad input', () => {
  const nov = fns.streakCalendar({}, '2026-11-15', 0, false);
  assert.equal(nov.title, 'November 2026');
  assert.equal(nov.cells.length, 30);
  assert.equal(nov.weeks.length, 5);
  assert.equal(nov.weeks[0][0].day, 1, 'Nov 1 2026 is a Sunday: no blank cells');
  const feb = fns.streakCalendar({}, '2026-02-10', 0, false);
  assert.equal(feb.title, 'February 2026');
  assert.equal(feb.cells.length, 28);
  assert.equal(feb.weeks.length, 4, 'Feb 2026 starts on Sunday and has 28 days: 4 rows');
  const zero = fns.streakCalendar({ '2026-12-05': { points: 9000, lifetime: 50000, today: 0 } }, day(24), 0, false);
  const rec = zero.cells[4];
  assert.equal(rec.cls, 'rec');
  assert.equal(rec.title, 'Dec 5: no points');
  assert.equal(zero.doneCount, 0);
  const cross = fns.streakCalendar({}, '2026-12-02', 5, true);
  assert.equal(cross.cells.filter((c) => c.cls === 'on').length, 2, 'the streak started in November: only Dec 1 and 2 show');
  assert.equal(cross.doneCount, 2);
  const firstNotDone = fns.streakCalendar({}, '2026-12-01', 4, false);
  assert.equal(firstNotDone.cells.filter((c) => c.cls === 'on').length, 0, 'the streak ended in November');
  assert.equal(firstNotDone.doneCount, 0);
  assert.equal(fns.streakCalendar({}, 'not-a-date', 5, true), null);
  assert.equal(fns.streakCalendar(null, day(24), -3, false).streakDays, 0);
  assert.equal(fns.streakCalendar(null, day(24), 'junk', false).streakDays, 0);
});

test('3.0.3: streakLineInfo builds the Simple streak line', () => {
  const h = hist([day(10), day(11), day(12), day(13), day(14), day(15), day(16), day(17), day(18), day(19), day(20), day(21), day(22), day(23), day(24)]);
  const kept = fns.streakLineInfo(h, day(24), 111, true, false);
  assert.equal(kept.main, 'streak 111 days');
  assert.equal(kept.rest, 'kept today · 24 days done this month');
  assert.equal(kept.text, 'streak 111 days · kept today · 24 days done this month');
  assert.equal(kept.tone, 'ok');
  assert.equal(kept.days, 111);
  assert.equal(kept.doneCount, 24, 'a 111 day streak covers the whole month so far');
  assert.equal(kept.month, 'December 2026');
  const risk = fns.streakLineInfo(h, day(24), 111, false, true);
  assert.equal(risk.rest, 'at risk · 24 days done this month');
  assert.equal(risk.tone, 'warn');
  const open = fns.streakLineInfo(h, day(24), 111, false, false);
  assert.equal(open.rest, 'not done yet · 24 days done this month');
  assert.equal(open.tone, 'idle');
  const one = fns.streakLineInfo({}, day(24), 1, true, false);
  assert.equal(one.main, 'streak 1 day');
  assert.equal(one.rest, 'kept today · 1 day done this month');
  const noStreak = fns.streakLineInfo(h, day(24), 0, false, false);
  assert.equal(noStreak.main, '15 days done this month');
  assert.equal(noStreak.rest, '');
  assert.equal(noStreak.text, '15 days done this month');
  assert.equal(noStreak.tone, 'idle');
  assert.equal(fns.streakLineInfo({}, day(24), 0, false, false), null, 'nothing to show: no streak and no days');
  assert.equal(fns.streakLineInfo(h, 'bad', 5, true, false), null);
});

test('3.0.3: the streak calendar and the line are wired in the panel', () => {
  assert.match(source, /const streakBar = el\('div', \{ class: 'streakbar', hidden: true, text: '' \}\);/);
  assert.match(source, /const streakCalHead = el\('div', \{ class: 'section-label streakcal-head', text: 'Streak calendar' \}\);/);
  assert.match(source, /const streakCal = el\('section', \{ class: 'streakcal', hidden: true, 'aria-label': 'Streak calendar' \}\);/);
  assert.match(source, /const pills = el\('div', \{ class: 'pills' \}, simpleStat, leftStat\);\n        card\.insertBefore\(pills, weekLine\);/);
  assert.match(source, /card\.insertBefore\(guardLine, riskLine\);\n        card\.insertBefore\(streakAlertLine, riskLine\);\n        card\.insertBefore\(restoreCard, riskLine\);\n        card\.insertBefore\(streakBar, guardLine\);/);
  assert.match(source, /card\.insertBefore\(valueNode, settingsHead\);\n        card\.insertBefore\(tierCard, valueHead\);\n        card\.insertBefore\(streakCalHead, historyHead\);\n        card\.insertBefore\(streakCal, historyHead\);\n        card\.insertBefore\(yearMapHead, streakCalHead\);\n        card\.insertBefore\(yearMap, streakCalHead\);\n        card\.insertBefore\(guardLine, riskLine\);/);
  assert.match(source, /refs\.streakBar = streakBar;\n        refs\.streakCal = streakCal;\n        refs\.streakCalHead = streakCalHead;\n        refs\.quietBtn = quietBtn;\n        refs\.quietLabel = quietLabel;\n        refs\.yearMap = yearMap;\n        refs\.yearMapHead = yearMapHead;\n        refs\.yearMapSum = yearMapSum;\n        refs\.yearMapMonths = yearMapMonths;\n        refs\.yearMapGrid = yearMapGrid;\n        refs\.pills = pills;/);
  assert.match(source, /paintWeek\(\);\n        paintHistory\(\);\n        paintDaily\(\);\n        paintReset\(\);\n        paintDebug\(\);\n        paintStreakCal\(\);/);
  assert.match(source, /if \(refs\.pills\) refs\.pills\.hidden = !!\(refs\.simpleStat && refs\.simpleStat\.hidden\) && !!\(refs\.leftStat && refs\.leftStat\.hidden\);/);
  assert.match(source, /flame: 'M12 2c\.6 3 2\.9 4\.6 4\.3 6\.6 1 1\.4 1\.7 3 1\.7 4\.9A6 6 0 0 1 12 19\.5a6 6 0 0 1-6-6c0-1\.9\.7-3\.5 1\.7-4\.9C9\.1 6\.6 11\.4 5 12 2z/);
  assert.match(source, /refs\.streakBar\.appendChild\(el\('span', \{ class: 'sb-ico', 'aria-hidden': 'true' \}, icon\('flame', 12\)\)\);/);
  assert.match(source, /refs\.streakBar\.appendChild\(el\('b', \{ class: 'sb-main', text: line\.main \}\)\);/);
  assert.match(source, /refs\.streakBar\.appendChild\(el\('span', \{ class: 'sb-rest', text: ' · ' \+ line\.rest \}\)\);/);
  assert.match(source, /refs\.streakCal\.appendChild\(el\('div', \{ class: 'sc-top' \},/);
  assert.match(source, /const grid = el\('div', \{ class: 'sc-grid', role: 'grid', 'aria-label': cal\.title \+ ' streak calendar' \}\);/);
  assert.match(source, /\['S', 'M', 'T', 'W', 'T', 'F', 'S'\]\.forEach\(function \(d\) \{ grid\.appendChild\(el\('span', \{ class: 'sc-dow', 'aria-hidden': 'true', text: d \}\)\); \}\);/);
  assert.match(source, /grid\.appendChild\(el\('span', \{ class: 'sc-day ' \+ c\.cls \+ \(c\.today \? ' today' : ''\), text: String\(c\.day\), title: c\.title, 'aria-label': c\.title \}\)\);/);
  assert.match(source, /el\('span', \{ class: 'sc-lg on' \}, el\('i', \{ 'aria-hidden': 'true' \}\), el\('span', \{ text: 'streak day' \}\)\),/);
  assert.match(source, /el\('span', \{ class: 'sc-lg hit' \}, el\('i', \{ 'aria-hidden': 'true' \}\), el\('span', \{ text: 'points day' \}\)\),/);
  assert.match(source, /el\('span', \{ class: 'sc-lg today' \}, el\('i', \{ 'aria-hidden': 'true' \}\), el\('span', \{ text: 'today' \}\)\)/);
  assert.match(source, /const show = !!\(cal && \(cal\.streakDays > 0 \|\| cal\.doneCount > 0 \|\| cal\.hasData\)\);/);
  assert.match(source, /if \(refs\.streakCalHead\) refs\.streakCalHead\.hidden = !show;/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\s*\];/);
});

test('3.0.3: the Simple pill drops the streak text and the pills share one row', () => {
  assert.match(source, /const simpleStat = el\('div', \{ class: 'simplestat', hidden: true, text: '', title: "Today's points from your Rewards account" \}\);/);
  assert.match(source, /if \(refs\.simpleStat\) \{\s*const bits = \[\];\s*if \(stats\.today != null\) bits\.push\(fmtPts\(stats\.today\) \+ ' pts earned today'\);\s*const showStat = bits\.length > 0 && !\(info && info\.atRisk\);\s*refs\.simpleStat\.hidden = !showStat;\s*if \(showStat\) refs\.simpleStat\.textContent = bits\.join\(' · '\);\s*\}/);
  assert.doesNotMatch(source, /if \(info && !info\.atRisk\) bits\.push\(info\.text\);/);
});

test('3.0.3: the streak calendar and line styles are in the stylesheet', () => {
  assert.match(css, /'\.streakbar\{display:flex;align-items:center;gap:5px;margin:6px 14px 0;padding:4px 10px;border-radius:12px;border:1px solid color-mix\(in srgb,var\(--brass\) 30%,var\(--line\)\);background:color-mix\(in srgb,var\(--brass\) 7%,var\(--panel\)\);font-size:11px;font-weight:700;color:var\(--dim\);line-height:1\.35;text-wrap:pretty\}'/);
  assert.match(css, /'\.streakbar\[hidden\]\{display:none\}'/);
  assert.match(css, /'\.card\[data-ui="advanced"\] \.streakbar\{display:none\}'/);
  assert.match(css, /'\.streakbar \.sb-ico\{display:inline-flex;align-items:center;color:var\(--brass\);flex:0 0 auto\}'/);
  assert.match(css, /'\.streakbar \.sb-main\{color:var\(--brass\);font-weight:800\}'/);
  assert.match(css, /'\.streakbar\[data-tone="ok"\] \.sb-rest\{color:var\(--ok\)\}'/);
  assert.match(css, /'\.streakbar\[data-tone="warn"\]\{border-color:color-mix\(in srgb,var\(--warn\) 55%,var\(--line\)\);background:color-mix\(in srgb,var\(--warn\) 8%,var\(--panel\)\)\}'/);
  assert.match(css, /'\.pills\{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 14px 0\}'/);
  assert.match(css, /'\.pills\[hidden\]\{display:none\}'/);
  assert.match(css, /'\.card \.pills \.simplestat,\.card \.pills \.leftstat\{margin:0\}'/);
  assert.match(css, /'\.card\[data-ui="advanced"\] \.pills\{display:none\}'/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.pills\{margin-top:4px\}'/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.streakbar\{margin-top:4px\}'/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.streakcal,\.card\[data-ui="simple"\] \.streakcal-head\{display:none\}'/);
  assert.match(css, /'\.streakcal\{margin:8px 14px 0;padding:10px 10px 9px;border-radius:16px;border:1px solid var\(--line\);background:var\(--panel\)\}'/);
  assert.match(css, /'\.streakcal\[hidden\]\{display:none\}'/);
  assert.match(css, /'\.sc-top\{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:7px\}'/);
  assert.match(css, /'\.sc-month\{font-size:12\.5px;font-weight:800;color:var\(--ink\);letter-spacing:-\.1px\}'/);
  assert.match(css, /'\.sc-sum\{font-size:10\.5px;font-weight:800;color:var\(--brass\);white-space:nowrap\}'/);
  assert.match(css, /'\.sc-grid\{display:grid;grid-template-columns:repeat\(7,1fr\);gap:3px\}'/);
  assert.match(css, /'\.sc-dow\{font-size:9\.5px;font-weight:800;letter-spacing:\.4px;color:var\(--dim\);text-align:center;padding-bottom:2px\}'/);
  assert.match(css, /'\.sc-day\{display:flex;align-items:center;justify-content:center;height:24px;border-radius:8px;font-size:10\.5px;font-weight:700;color:var\(--dim\);font-variant-numeric:tabular-nums;line-height:1\}'/);
  assert.match(css, /'\.sc-day\.blank\{visibility:hidden\}'/);
  assert.match(css, /'\.sc-day\.off\{color:color-mix\(in srgb,var\(--dim\) 60%,transparent\)\}'/);
  assert.match(css, /'\.sc-day\.future\{color:color-mix\(in srgb,var\(--dim\) 38%,transparent\)\}'/);
  assert.match(css, /'\.sc-day\.hit\{background:color-mix\(in srgb,var\(--brass\) 16%,transparent\);color:var\(--brass\)\}'/);
  assert.match(css, /'\.sc-day\.on\{background:var\(--brass\);color:var\(--brass-ink\);font-weight:800\}'/);
  assert.match(css, /'\.sc-day\.today\{box-shadow:inset 0 0 0 1\.5px var\(--brass\)\}'/);
  assert.match(css, /'\.sc-day\.on\.today\{box-shadow:inset 0 0 0 1\.5px var\(--brass-ink\),0 0 0 1\.5px var\(--brass\)\}'/);
  assert.match(css, /'\.sc-legend\{display:flex;flex-wrap:wrap;gap:9px;margin-top:8px;font-size:9\.5px;font-weight:700;color:var\(--dim\)\}'/);
  assert.match(css, /'\.sc-lg i\{display:inline-block;width:8px;height:8px;border-radius:3px\}'/);
  assert.match(css, /'\.sc-lg\.on i\{background:var\(--brass\)\}'/);
  assert.match(css, /'\.sc-lg\.hit i\{background:color-mix\(in srgb,var\(--brass\) 22%,transparent\);box-shadow:inset 0 0 0 1px color-mix\(in srgb,var\(--brass\) 45%,transparent\)\}'/);
  assert.match(css, /'\.sc-lg\.today i\{box-shadow:inset 0 0 0 1\.5px var\(--brass\)\}'/);
  const start = css.indexOf('// ---- 3.0.2 streak calendar and streak line');
  assert.ok(start > 0, 'the 3.0.3 block is in the stylesheet');
  const block = css.slice(start);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'the 3.0.3 block uses theme tokens only, so both themes work');
  const light = css.indexOf("'.wrap[data-theme=\"light\"]{--bg:#f4eee2;");
  assert.ok(light > 0 && start > light, 'the 3.0.3 block comes after the light theme block');
});

test('3.0.3: the research doc covers the streak calendar and the line', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.0.2.md'), 'utf8');
  for (const word of ['streak calendar', 'streak line', 'mini month', 'completed', 'streak day', 'points day', 'today', 'legend', '3.0.2']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('3.0.3: version pins', () => {
  assert.match(source, /@version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
});
