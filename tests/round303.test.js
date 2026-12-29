'use strict';

// 3.0.3 checks (no browser, no network):
// 1) streakCalendar with monthOffset: past months, arrows, clamp, month edges;
// 2) canPrev follows the data and the 6 month cap;
// 3) the month arrows are wired in the panel (buttons, offset, show rule);
// 4) the styles: arrows, today cell fix, empty days, phone layout;
// 5) every browser: no chrome.tabs, standard grants, CSS fallbacks, install help;
// 6) the research doc and the version pins.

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
    'return { streakCalendar: streakCalendar };'
  ].join('\n');
  return new Function(code)();
};

const fns = calFns();
const day = (n) => '2026-12-' + String(n).padStart(2, '0');
const hist = (days) => {
  const h = {};
  days.forEach((d) => { h[d] = { points: 9000, lifetime: 50000, today: 120 }; });
  return h;
};
const decHist = hist([10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24].map(day));

test('3.0.3: streakCalendar shows a past month with monthOffset', () => {
  const nov = fns.streakCalendar(decHist, day(24), 105, false, -1);
  assert.equal(nov.title, 'November 2026');
  assert.equal(nov.year, 2026);
  assert.equal(nov.month, 11);
  assert.equal(nov.cells.length, 30);
  assert.equal(nov.doneCount, 30);
  assert.equal(nov.cells.filter((c) => c.cls === 'on').length, 30, 'the whole month is inside the 105 day streak');
  assert.equal(nov.cells.filter((c) => c.cls === 'hit').length, 0);
  assert.equal(nov.cells.filter((c) => c.cls === 'off').length, 0);
  assert.equal(nov.cells.filter((c) => c.cls === 'future').length, 0);
  assert.equal(nov.cells.filter((c) => c.today).length, 0, 'today is not in a past month');
  assert.equal(nov.offset, -1);
  assert.equal(nov.canPrev, true);
  assert.equal(nov.canNext, true);
  assert.equal(nov.hasData, true);
  assert.equal(nov.cells[0].title, 'Nov 1: streak day');

  const oct = fns.streakCalendar(decHist, day(24), 105, false, -2);
  assert.equal(oct.title, 'October 2026');
  assert.equal(oct.cells.length, 31);
  assert.equal(oct.doneCount, 31);
  assert.equal(oct.cells.filter((c) => c.cls === 'on').length, 31);
  assert.equal(oct.canPrev, true);
  assert.equal(oct.canNext, true);

  const sep = fns.streakCalendar(decHist, day(24), 105, false, -3);
  assert.equal(sep.title, 'September 2026');
  assert.equal(sep.cells.length, 30);
  assert.equal(sep.doneCount, 21, 'the streak starts on Sep 10');
  assert.equal(sep.cells.filter((c) => c.cls === 'on').length, 21);
  assert.equal(sep.cells.filter((c) => c.cls === 'off').length, 9);
  assert.equal(sep.cells[9].title, 'Sep 10: streak day');
  assert.equal(sep.cells[8].title, 'Sep 9: no data');
  assert.equal(sep.canPrev, false, 'no data before September');
  assert.equal(sep.canNext, true);
});

test('3.0.3: streakCalendar clamps the offset and handles month edges', () => {
  const far = fns.streakCalendar(decHist, day(24), 105, false, -9);
  assert.equal(far.offset, -6);
  assert.equal(far.title, 'June 2026');
  assert.equal(far.doneCount, 0);
  assert.equal(far.canPrev, false, 'never more than 6 months back');
  assert.equal(far.canNext, true);
  assert.equal(far.hasData, true);

  const future = fns.streakCalendar(decHist, day(24), 105, false, 3);
  assert.equal(future.offset, 0);
  assert.equal(future.title, 'December 2026');
  assert.equal(future.canNext, false, 'no future months');

  const bad = fns.streakCalendar(decHist, day(24), 105, false, 'nope');
  assert.equal(bad.offset, 0);
  assert.equal(bad.title, 'December 2026');

  const frac = fns.streakCalendar(decHist, day(24), 105, false, -1.7);
  assert.equal(frac.offset, -2);

  const feb = fns.streakCalendar(decHist, '2026-03-31', 105, false, -1);
  assert.equal(feb.title, 'February 2026');
  assert.equal(feb.cells.length, 28);
  assert.equal(feb.doneCount, 28);

  const dec25 = fns.streakCalendar(decHist, '2026-01-15', 105, false, -1);
  assert.equal(dec25.title, 'December 2025');
  assert.equal(dec25.cells.length, 31);
  assert.equal(dec25.offset, -1);

  assert.equal(fns.streakCalendar(decHist, 'not a date', 105, false, -1), null);
});

test('3.0.3: canPrev follows the data and the 6 month cap', () => {
  const noStreak = fns.streakCalendar(decHist, day(24), 0, false, 0);
  assert.equal(noStreak.canPrev, false, 'no streak and no earlier points');
  assert.equal(noStreak.canNext, false);
  assert.equal(noStreak.hasData, true);
  const noStreakNov = fns.streakCalendar(decHist, day(24), 0, false, -1);
  assert.equal(noStreakNov.doneCount, 0);
  assert.equal(noStreakNov.canPrev, false);
  assert.equal(noStreakNov.canNext, true);
  assert.equal(noStreakNov.hasData, true, 'the calendar stays visible for a past month with data');

  const shortStreak = fns.streakCalendar(decHist, day(24), 10, false, 0);
  assert.equal(shortStreak.canPrev, false, 'a streak that starts this month has no earlier month');
  const longStreak = fns.streakCalendar(decHist, day(24), 40, false, 0);
  assert.equal(longStreak.canPrev, true, 'a streak that starts in November has an earlier month');
  const longStreakNov = fns.streakCalendar(decHist, day(24), 40, false, -1);
  assert.equal(longStreakNov.canPrev, false, 'the streak starts in November, so no earlier month');
  assert.equal(longStreakNov.canNext, true);

  const novOnly = hist(['2026-11-20']);
  const withNov = fns.streakCalendar(novOnly, day(24), 0, false, 0);
  assert.equal(withNov.canPrev, true, 'a recorded day in November makes the arrow work');
  assert.equal(withNov.doneCount, 0);
  const withNovNov = fns.streakCalendar(novOnly, day(24), 0, false, -1);
  assert.equal(withNovNov.doneCount, 1);
  assert.equal(withNovNov.canPrev, false);

  const empty = fns.streakCalendar({}, day(24), 0, false, 0);
  assert.equal(empty.hasData, false);
  assert.equal(empty.canPrev, false);
  assert.equal(empty.canNext, false);
});

test('3.0.3: the month arrows are wired in the panel', () => {
  assert.match(source, /let calMonthOffset = 0;              \/\/ 3\.0\.3: 0 = this month, -1 = last month/);
  assert.match(source, /const cal = signedOut \? null : streakCalendar\(hist, today, days, doneToday, calMonthOffset\);/);
  assert.match(source, /if \(cal && cal\.offset !== calMonthOffset\) calMonthOffset = cal\.offset;/);
  assert.match(source, /const show = !!\(cal && \(cal\.streakDays > 0 \|\| cal\.doneCount > 0 \|\| cal\.hasData\)\);/);
  assert.match(source, /const prevBtn = el\('button', \{ class: 'sc-nav sc-prev', type: 'button', 'aria-label': 'Previous month', title: 'Previous month', text: '‹', disabled: !cal\.canPrev, on: \{ click: function \(\) \{ calMonthOffset = Math\.max\(-6, calMonthOffset - 1\); paintStreakCal\(\); \} \} \}\);/);
  assert.match(source, /const nextBtn = el\('button', \{ class: 'sc-nav sc-next', type: 'button', 'aria-label': 'Next month', title: 'Next month', text: '›', disabled: !cal\.canNext, on: \{ click: function \(\) \{ calMonthOffset = Math\.min\(0, calMonthOffset \+ 1\); paintStreakCal\(\); \} \} \}\);/);
  assert.match(source, /el\('div', \{ class: 'sc-navwrap' \}, prevBtn, el\('b', \{ class: 'sc-month', text: cal\.title \}\), nextBtn\)/);
});

test('3.0.3: the arrow and phone styles are in the stylesheet', () => {
  assert.match(css, /'\.sc-navwrap\{display:flex;align-items:center;gap:5px;min-width:0\}'/);
  assert.match(css, /'\.sc-nav\{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border-radius:7px;border:1px solid var\(--line\);background:color-mix\(in srgb,var\(--panel2\) 60%,transparent\);color:var\(--dim\);font-family:inherit;font-size:14px;font-weight:800;line-height:1;cursor:pointer;transition:transform \.14s ease,border-color \.14s ease,color \.14s ease,background \.14s ease\}'/);
  assert.match(css, /'@media \(hover:hover\)\{\.sc-nav:hover:not\(:disabled\)\{border-color:color-mix\(in srgb,var\(--brass\) 55%,var\(--line\)\);color:var\(--brass\);background:var\(--panel2\)\}\}'/);
  assert.match(css, /'\.sc-nav:active:not\(:disabled\)\{transform:scale\(\.94\)\}'/);
  assert.match(css, /'\.sc-nav:focus-visible\{outline:2px solid var\(--brass\);outline-offset:1px\}'/);
  assert.match(css, /'\.sc-nav:disabled\{opacity:\.35;cursor:default\}'/);
  assert.match(css, /'\.sc-top\{align-items:center\}'/);
  assert.match(css, /'\.sc-day\.today\{margin:0;padding:0;border-top:0\}'/);
  assert.match(css, /'\.sc-lg\.today\{margin:0;padding:0;border-top:0\}'/);
  assert.match(css, /'\.sc-day\.off\{color:var\(--dim\)\}'/);
  assert.match(css, /'\.sc-day\.future\{color:color-mix\(in srgb,var\(--dim\) 50%,transparent\)\}'/);
  assert.match(css, /'@media \(max-width:460px\)\{\.sc-day\{height:26px;font-size:11px\}\.sc-nav\{width:26px;height:26px\}\.sc-legend\{gap:7px\}\}'/);
  const start = css.indexOf('// 3.0.3: month arrows in the calendar');
  assert.ok(start > 0, 'the 3.0.3 block is in the stylesheet');
  const block = css.slice(start);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'the 3.0.3 block uses theme tokens only, so both themes work');
  const old = css.indexOf('// ---- 3.0.2 streak calendar and streak line');
  assert.ok(old > 0 && start > old, 'the 3.0.3 block comes after the 3.0.2 block, so it overrides the old lines');
  const light = css.indexOf("'.wrap[data-theme=\"light\"]{--bg:#f4eee2;");
  assert.ok(light > 0 && start > light, 'the 3.0.3 block comes after the light theme block');
});

test('3.0.3: the research doc covers the month arrows and the phone layout', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.0.3.md'), 'utf8');
  for (const word of ['month arrows', 'previous month', 'next month', '24x24', 'contrast', 'legend', 'today', '390px', '3.0.3', 'chrome.tabs', 'GM_openInTab', 'color-mix', 'Firefox', 'Safari']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('3.0.3: cross-browser: no Chrome-only code, standard grants, install help', () => {
  assert.doesNotMatch(source, /chrome\.tabs/, 'no chrome.tabs: GM_openInTab works in every browser');
  assert.doesNotMatch(source, /@grant\s+GM_addStyle/, 'GM_addStyle is not used and not granted');
  assert.doesNotMatch(source, /@grant\s+unsafeWindow/, 'unsafeWindow is not used and not granted');
  for (const grant of ['GM_getValue', 'GM_setValue', 'GM_deleteValue', 'GM_registerMenuCommand', 'GM_xmlhttpRequest', 'GM_notification', 'GM_openInTab']) {
    assert.match(source, new RegExp('@grant\\s+' + grant), 'grant ' + grant);
  }
  for (const host of ['login.live.com', 'prod.rewardsplatform.microsoft.com', 'api.bing.com', 'www.bing.com', 'rewards.microsoft.com', 'rewards.bing.com', 'api.github.com', 'github.com', 'raw.githubusercontent.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']) {
    assert.match(source, new RegExp('@connect\\s+' + host.replace(/\./g, '\\.')), 'connect ' + host);
  }
  assert.match(source, /if \(typeof GM_notification !== 'function'\) return;/);
  assert.match(source, /workTabHandle = GM_openInTab\(url, \{ active: false, insert: true, setParent: true, loadInBackground: true \}\) \|\| null;/);
  assert.match(source, /const installHelp = el\('details', \{ class: 'installhelp' \},/);
  assert.match(source, /el\('summary', \{ text: 'install in other browsers' \}\)/);
  for (const b of ['Chrome', 'Edge', 'Firefox', 'Brave', 'Opera', 'Safari']) {
    assert.match(source, new RegExp("el\\('b', \\{ text: '" + b + "' \\}\\)"), 'install row ' + b);
  }
  assert.match(source, /el\('a', \{ class: 'ih-link', href: UPDATE_ASSET, target: '_blank', rel: 'noreferrer noopener', text: 'rewards-automator\.user\.js' \}\)/);
  assert.match(source, /card\.insertBefore\(installHelp, foot\);/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.installhelp\{display:none\}'/);
  assert.match(css, /'\.installhelp\{margin:8px 14px 0;border-radius:12px;border:1px solid var\(--line\);background:var\(--panel\);font-size:10\.5px;color:var\(--dim\)\}'/);
  assert.match(css, /'\.card\{scrollbar-color:var\(--line\) transparent\}'/);
  assert.match(css, /'@supports not \(color: color-mix\(in srgb, red 50%, blue\)\)\{'/);
  assert.match(css, /'\.cta\{background:var\(--brass\)\}'/);
  assert.match(css, /'\.wrap\[data-theme="light"\] \.cta\{background:var\(--brass\)\}'/);
  const doc = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  for (const word of ['Install in your browser', 'Chrome', 'Edge', 'Firefox', 'Brave', 'Opera', 'Safari', 'Tampermonkey', 'Violentmonkey']) {
    assert.ok(doc.includes(word), 'the README install section mentions ' + word);
  }
});

test('3.0.3: version pins', () => {
  assert.match(source, /@version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\s*\];/);
});
