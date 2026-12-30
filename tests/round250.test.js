'use strict';

// 2.50.0 checks (no browser, no network): the panel works and looks better.
// 1) auto keeps going while real work is left (searches, Daily set, activities,
//    punch cards, goal cards, claims) and stops only when the day is empty;
// 2) detection reads the 2026 dashboard: curly apostrophes, "Searches today
//    28 of 90", "Desktop 28/30", "Mobile 0/0" and every goal card;
// 3) a sent claim is not called "not confirmed"; it turns verified later;
// 4) RGB always cycles when it is on (never a fixed violet) and the chip follows;
// 5) the UI refresh: one theme root, new order, bigger type, flat rows, states;
// 6) version pins.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

const cssStart = source.indexOf('const CSS = [');
const cssEnd = source.indexOf("].join('\\n');", cssStart);
const css = source.slice(cssStart, cssEnd);

const goalFns = () => {
  const defs = source.match(/const GOAL_DEFS = \[[\s\S]*?\];/)[0];
  return new Function(defs + '\n' + extractFn('goalStatusOf') + '\n' + extractFn('goalFromCardText') + '\n' + extractFn('parseGoalsFromText')
    + '\nreturn { goalFromCardText: goalFromCardText, parseGoalsFromText: parseGoalsFromText };')();
};

const workFns = (dailyDone) => new Function('dailyDoneToday', 'searchesLeft', 'fmtPts',
  extractFn('goalsForDisplay') + '\n' + extractFn('dayWorkLeft') + '\n' + extractFn('dayDoneToday') + '\n' + extractFn('pendingTaskNames')
  + '\nreturn { dayWorkLeft: dayWorkLeft, dayDoneToday: dayDoneToday, pendingTaskNames: pendingTaskNames };'
)(() => !!dailyDone, (s) => (s && s.left != null ? s.left : null), (n) => String(n));

test('2.50.0: dayWorkLeft sees every kind of work left today', () => {
  const f = workFns(true);
  assert.equal(f.dayWorkLeft({ left: 2 }).any, true, 'searches left');
  assert.equal(f.dayWorkLeft({ left: 0, dailySetDone: 1, dailySetMax: 3 }).any, true, 'Daily set cards left');
  assert.equal(f.dayWorkLeft({ left: 0, dailySetDone: 3, dailySetMax: 3, bonusOpen: 1 }).any, true, 'More activities open');
  assert.equal(f.dayWorkLeft({ left: 0, dailySetDone: 3, dailySetMax: 3, punchOpen: 1 }).any, true, 'punch cards open');
  assert.equal(f.dayWorkLeft({ left: 0, dailySetDone: 3, dailySetMax: 3, claimable: 30 }).any, true, 'claim ready');
  const goals = f.dayWorkLeft({ left: 0, dailySetDone: 3, dailySetMax: 3, goals: [
    { id: 'explore-bing', title: 'Explore on Bing', status: 'pending', progress: { done: 0, max: 40 } },
    { id: 'wrapped-quiz', title: 'Wrapped quiz', status: 'pending', points: 30 }
  ] });
  assert.equal(goals.any, true, 'pending goal cards');
  assert.equal(goals.goals.length, 2);
  assert.equal(f.dayWorkLeft({ left: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [{ id: 'monthly-level', title: 'Monthly level-up', status: 'done' }] }).any, false, 'done goals are not work');
  assert.equal(f.dayDoneToday({ left: 2, dailySetDone: 3, dailySetMax: 3 }), false, 'finished run with searches left is not done');
  assert.equal(f.dayDoneToday({ left: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0 }), true, 'empty day is done');
  assert.deepEqual(f.pendingTaskNames({ left: 0, dailySetDone: 2, dailySetMax: 3, bonusOpen: 1, claimable: 10, goals: [{ id: 'wrapped-quiz', title: 'Wrapped quiz', status: 'pending' }] }), ['1 daily set card', '1 activity', 'Wrapped quiz', 'claim 10 pts']);
});

test('2.50.0: auto keeps going while work is left and stops at the daily cap', () => {
  const TODAY = '2026-12-22';
  const make = (doneToday) => new Function('todayKey', 'dailyDayKey', 'dailyDoneToday', extractFn('autoStartPlan') + '\nreturn autoStartPlan;')(() => TODAY, () => TODAY, () => !!doneToday);
  const st = { autoDaily: true, autoPaused: false, workTab: false, running: false, paused: '', autoCooldownUntil: 0, goalSearchDay: '' };
  const live = { at: 1000, left: 2, desktopLeft: 2, mobileLeft: 0, workLeft: true };
  assert.deepEqual(make(true)(2000, 'rewards.bing.com', live, st), { searches: 2, desktop: 1, mobile: 1 }, 'pending searches restart auto');
  assert.equal(make(true)(2000, 'rewards.bing.com', { at: 1000, left: 2, desktopLeft: 2, mobileLeft: 0 }, st), null, 'no workLeft: finished day stays finished');
  const goalLive = { at: 1000, left: 0, desktopLeft: 0, mobileLeft: 0, goalSearches: 20, workLeft: true };
  assert.deepEqual(make(true)(2000, 'rewards.bing.com', goalLive, st), { searches: 20, desktop: 20, mobile: 0, goal: true }, 'pending search goals restart auto');
  assert.equal(make(true)(2000, 'rewards.bing.com', live, Object.assign({}, st, { autoRuns: 6, autoRunsDay: TODAY })), null, 'at most 6 auto starts a day');
  assert.deepEqual(make(true)(2000, 'rewards.bing.com', live, Object.assign({}, st, { autoRuns: 5, autoRunsDay: TODAY })), { searches: 2, desktop: 1, mobile: 1 }, 'the 6th start still runs');
  assert.match(source, /if \(dailyDoneToday\(\) && !\(live && live\.workLeft\)\) return null;/);
  assert.match(source, /if \(runs >= 6\) return null;/);
  assert.match(source, /state\.autoRuns = \(state\.autoRunsDay === day \? Number\(state\.autoRuns\) \|\| 0 : 0\) \+ 1;/);
  assert.match(source, /state\.autoRunsDay = day;/);
  assert.match(source, /autoRuns: 0,\s*\/\/ 2\.50\.0/);
  assert.match(source, /autoRunsDay: '',\s*\/\/ 2\.50\.0/);
});

test('2.50.0: livePlanFromStats counts pending search goals with any progress shape', () => {
  const liveSrc = extractFn('livePlanFromStats');
  assert.match(liveSrc, /const needOf = function \(g, fallback\) \{/);
  assert.match(liveSrc, /const rem = Number\(g\.progress\.max\) - Number\(g\.progress\.done\);/);
  assert.match(liveSrc, /return rem > 0 \? Math\.min\(SOFT_DAILY_CAP, rem\) : 0;/);
  assert.match(liveSrc, /goalSearches = Math\.max\(needOf\(def, 15\), needOf\(exp, 10\)\);/);
  assert.match(liveSrc, /workLeft: work\.any/);
  const fn = new Function('SOFT_DAILY_CAP', 'searchesLeft', 'goalsForDisplay', 'dayWorkLeft', 'pointsPerSearchOf',
    extractFn('livePlanFromStats') + '\nreturn livePlanFromStats;')(20, (s) => (s.desktop != null && s.desktopMax != null ? Math.max(0, s.desktopMax - s.desktop) : null), (s) => s.goals || [], (s) => ({ any: !!(s.goals && s.goals.length) || (s.desktop != null && s.desktopMax != null && s.desktopMax > s.desktop) }), () => 5);
  const st = { at: 1000, points: 9000, signedIn: true, desktop: 30, desktopMax: 30, mobile: 0, mobileMax: 0, goals: [
    { id: 'default-search', title: 'Default search', status: 'pending', progress: { done: 100, max: 200 } },
    { id: 'explore-bing', title: 'Explore on Bing', status: 'pending', progress: { done: 0, max: 40 } }
  ] };
  const live = fn(st);
  assert.equal(live.left, 0);
  assert.equal(live.goalSearches, 20, '100/200 and 0/40 both cap at the daily ceiling');
  assert.equal(live.workLeft, true);
  const plain = fn({ at: 1000, points: 9000, signedIn: true, desktop: 30, desktopMax: 30, mobile: 0, mobileMax: 0, goals: [{ id: 'default-search', title: 'Default search', status: 'pending' }] });
  assert.equal(plain.goalSearches, 15, 'no progress bar: the old 15-search push stays');
});

test('2.50.0: parseRewardsText reads the 2026 dashboard text with curly apostrophes', () => {
  const fn = new Function('toInt', extractFn('parseRewardsText') + '\nreturn parseRewardsText;')((v) => { const n = parseInt(String(v).replace(/[^\d-]/g, ''), 10); return Number.isFinite(n) ? n : null; });
  const text = [
    'Available points', '9,346',
    'Today\u2019s points', '65',
    'Daily streak', '109',
    'Daily set 3/3 100% done',
    'Monthly level-up 4/2 100% done',
    'Searches today 28 of 90',
    'Desktop 28/30',
    'Mobile 0/0',
    'Explore on Bing 0/40 0% pending',
    'Wrapped quiz 30 pts pending',
    'Test your smarts 30 pts pending',
    'Default search 100/200 50% pending'
  ].join('\n');
  const p = fn(text);
  assert.equal(p.points, 9346);
  assert.equal(p.today, 65, 'curly apostrophe in Today\u2019s points');
  assert.equal(p.streak, 109);
  assert.equal(p.dailySetDone, 3);
  assert.equal(p.dailySetMax, 3);
  assert.equal(p.searches, 28);
  assert.equal(p.searchesMax, 90);
  assert.equal(p.desktop, 28);
  assert.equal(p.desktopMax, 30);
  assert.equal(p.mobile, 0);
  assert.equal(p.mobileMax, 0);
  assert.match(source, /const LBL_TODAY = \/\(today\['\\u2019\]\?s points/);
  assert.match(source, /\.replace\(\/\[\\u2018\\u2019\]\/g, "'"\)/);
});

test('2.50.0: parseGoalsFromText reads every card on the 2026 dashboard', () => {
  const fn = goalFns();
  const text = [
    'Today\u2019s points 65', 'Daily streak 109',
    'Daily set 3/3 100% done',
    'Monthly level-up 4/2 100% done',
    'Explore on Bing 0/40 0% pending',
    'Wrapped quiz 30 pts pending',
    'Test your smarts 30 pts pending',
    'Default search 100/200 50% pending',
    'Searches today 28 of 90', 'Desktop 28/30', 'Mobile 0/0'
  ].join('\n');
  const goals = fn.parseGoalsFromText(text);
  const by = Object.fromEntries(goals.map((g) => [g.id, g]));
  assert.equal(goals.length, 6, 'Daily set, Monthly level-up, Explore on Bing, Wrapped quiz, Test your smarts, Default search');
  assert.equal(by['daily-set'].status, 'done');
  assert.deepEqual(by['daily-set'].progress, { done: 3, max: 3 });
  assert.equal(by['monthly-level'].status, 'done');
  assert.deepEqual(by['monthly-level'].progress, { done: 4, max: 2 });
  assert.equal(by['explore-bing'].status, 'pending');
  assert.deepEqual(by['explore-bing'].progress, { done: 0, max: 40 });
  assert.equal(by['wrapped-quiz'].status, 'pending');
  assert.equal(by['wrapped-quiz'].points, 30);
  assert.equal(by['test-your-smarts'].status, 'pending');
  assert.equal(by['test-your-smarts'].points, 30);
  assert.equal(by['default-search'].status, 'pending');
  assert.deepEqual(by['default-search'].progress, { done: 100, max: 200 });
  assert.ok(!by['desktop'] && !by['mobile'] && !by['searches-today'], 'counter lines are not goal cards');
  // plain offer lines without a status or a progress bar stay out
  const offers = fn.parseGoalsFromText('Bing search bonus\n110 pts\nPlay a game\nEarn 30 pts');
  assert.equal(offers.length, 0);
  assert.match(source, /const GOAL_DEFS = \[[\s\S]*id: 'wrapped-quiz'[\s\S]*id: 'test-your-smarts'/);
});

test('2.50.0: readSearchCounter reads Desktop x/y first and never picks a goal card', () => {
  const src = extractFn('readSearchCounter');
  assert.match(src, /const dm = text\.match\(\/\\bdesktop\\b\[\^\\d\]\{0,12\}\(\\d\{1,4\}\)\\s\*\\\/\\s\*\(\\d\{1,4\}\)\/i\);/);
  assert.match(src, /if \(dm\) return \{ done: parseInt\(dm\[1\], 10\), max: parseInt\(dm\[2\], 10\) \};/);
  assert.match(src, /if \(\/explore\|quiz\|punch\|daily\|level\|streak\|wrapped\|smarts\|default\/\.test\(label\)\) continue;/);
  assert.match(src, /if \(!\/explore\|quiz\|daily set\|level\|punch\|wrapped\|smarts\|default\/\.test\(around\)\) return/);
  assert.match(source, /const mobRe = \/\\bmobile\(\?:\\s\+search\)\?\\b\[\^\\d\]\{0,20}\(\\d\{1,3\}\)\\D\{1,10}\(\\d\{1,4\}\)\/ig;/);
  assert.match(source, /if \(!\/app|check-\?in\/i\.test\(mb\[0\]\)\) mob = mb;/);
});

test('2.50.0: a sent claim is not called "not confirmed" and turns verified later', () => {
  assert.match(source, /const ok = grew \|\| zero;\s*const sent = clicked > 0 && !ok;/);
  assert.match(source, /if \(!grew && !zero && !last\) \{ confirmAt\(5000, true\); return; \}/);
  assert.match(source, /function verifyLastClaim\(\) \{/);
  assert.match(source, /try \{ verifyLastClaim\(\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
  assert.match(source, /last\.verified = true;\s*last\.delta = chk\.delta;\s*last\.check = chk\.text;\s*writeClaims\(list\);/);
  assert.match(source, /last\.after !== last\.before \|\| last\.verified/);
  const fn = new Function('readClaims', 'writeClaims', 'claimBalanceCheck', 'stats', 'render', 'Date',
    extractFn('verifyLastClaim') + '\nreturn verifyLastClaim;');
  let stored = [{ at: 1000, points: 30, before: 9000, after: 9000, ok: true, verified: false }];
  let rendered = 0;
  const run = fn(() => stored, (l) => { stored = l; }, (b, a, p) => ({ verified: a > b, delta: a - b, text: 'balance +' + (a - b) }), { points: 9030 }, () => { rendered += 1; }, { now: () => 5000 });
  run();
  assert.equal(stored[0].verified, true);
  assert.equal(stored[0].after, 9030);
  assert.equal(stored[0].ok, true);
  assert.equal(rendered, 1);
});

test('2.50.0: RGB always cycles when on, never a fixed violet, and the chip follows', () => {
  assert.doesNotMatch(source, /hsl\(262, 76%, 64%\)/, 'the fixed violet is gone');
  assert.doesNotMatch(source, /rgbReduced/, 'no reduced-motion freeze for the RGB toggle');
  assert.match(source, /setVar\('--brass', rgbAccent\(now\)\);/);
  assert.match(source, /if \(refs\.wrap && refs\.wrap\.style\) refs\.wrap\.style\.setProperty\(name, value\);/);
  assert.match(source, /if \(rgbModeOf\(rgbMode\) !== 'on' \|\| typeof setInterval !== 'function'\) return;/);
  assert.match(css, /\.rgbbtn\[aria-pressed="true"\]\{border-color:transparent;color:#141005;background:linear-gradient\(90deg,#ff6b6b,#f7c948,#67d391,#5aa9f7,#b07cf7\)/);
  const mk = () => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, style: { props: {}, setProperty(k, v) { this.props[k] = v; }, removeProperty(k) { delete this.props[k]; } } });
  const card = mk(); const wrap = mk(); const btn = { textContent: 'rgb' };
  const paint = new Function('refs', 'rgbMode', 'RGB_PERIOD_MS', extractFn('rgbModeOf') + '\n' + extractFn('rgbHue') + '\n' + extractFn('rgbAccent') + '\n' + extractFn('paintRgb') + '\nreturn paintRgb;')({ card: card, wrap: wrap, rgbBtn: btn }, 'on', 10000);
  paint(2500);
  assert.equal(card.style.props['--brass'], 'hsl(90, 76%, 59%)');
  assert.equal(wrap.style.props['--brass'], 'hsl(90, 76%, 59%)');
  paint(5000);
  assert.equal(card.style.props['--brass'], 'hsl(180, 76%, 59%)', 'the hue keeps moving');
  assert.equal(wrap.style.props['--brass'], 'hsl(180, 76%, 59%)');
});

test('2.50.0: one theme root for the card and the chip', () => {
  assert.match(css, /\.wrap\{--bg:#0f1218;--panel:#181d27;--panel2:#1f2634;--line:#2b3445;--line-soft:rgba\(255,255,255,\.07\);--ink:#f5f1e8;--dim:#9aa4b4;--brass:#e9b04a;--brass-ink:#1a1305;--ok:#67d391;--warn:#f0c55a;--bad:#ef7b6b;/);
  assert.match(css, /\.ball\{position:fixed;pointer-events:auto;right:16px;top:16px;height:46px;padding:0 14px 0 9px;border-radius:99px;/);
  assert.match(css, /background:linear-gradient\(180deg,#1e2534 0%,#12161f 100%\);box-shadow:0 14px 32px rgba\(0,0,0,\.5\)/);
  assert.match(css, /\.ballmark\{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:0 0 auto;background:color-mix\(in srgb,var\(--brass\) 18%,transparent\);color:var\(--brass\)\}/);
  assert.match(css, /\.ball \.badge,\.ball \.gball\{background:color-mix\(in srgb,var\(--brass\) 16%,transparent\);color:var\(--brass\)/);
  assert.match(source, /el\('span', \{ class: 'ballmark', 'aria-hidden': 'true' \}, icon\('trophy', 16\)\)/);
  assert.match(source, /refs = Object\.assign\(refs, \{ wrap: wrap, card: card, ball: ball/);
});

test('2.50.0: the panel order puts the hero and the main button first', () => {
  assert.match(source, /head, suspBanner, signinWarn, progress, modes, cta, status, goalBox, todayBox, resetNode, statsLineNode, ptsLineNode, weekHead, weekNode, weekNoteNode, dailyNode, settingsHead, grid, autoDay, tabTitleBtn, quietBtn, quietWin, weekendBtn, pauseUntil, snoozeBtn, snoozeWin, copySettingsBtn, pasteSettingsBtn, resetSettingsBtn, debugLine, changelog, foot\);/);
  assert.match(css, /\.modes\{display:flex;gap:4px;margin:5px 14px 0;padding:2px;border-radius:14px;/);
  assert.match(css, /\.today\{margin:8px 14px 0;padding:6px 0 0;border-top:1px solid var\(--line-soft\);background:none;border-radius:0;box-shadow:none\}/);
  assert.match(css, /\.gitem\{display:flex;align-items:center;gap:8px;font-size:12\.5px;line-height:1\.35;padding:4px 2px;border:0;border-bottom:1px solid var\(--line-soft\)/);
  assert.match(css, /\.hero\{display:flex;align-items:center;gap:12px;padding:9px;border-radius:18px;background:linear-gradient\(155deg,color-mix\(in srgb,var\(--brass\) 10%,var\(--panel2\)\) 0%,var\(--panel\) 52%,var\(--bg\) 100%\)/);
});

test('2.50.0: bigger type, clear states and short-screen rules', () => {
  assert.match(css, /\.title\{font-size:15px;font-weight:800/);
  assert.match(css, /\.meter-num\{font:800 26px\/1/);
  assert.match(css, /\.goal-main\{display:block;font-size:16px;font-weight:800/);
  assert.match(css, /\.plan-line\{font-size:12\.5px;font-weight:600/);
  assert.match(css, /\.status\{margin:6px 14px 0;padding:6px 11px 6px 29px;border-radius:12px;[^}]*font-size:12\.5px/);
  assert.match(css, /\.minbtn:active,\.uimode:active,\.rgbbtn:active\{transform:scale\(\.95\)\}/);
  assert.match(css, /\.mode:active\{transform:scale\(\.97\)\}/);
  assert.match(css, /\.goal-claim\[data-claim="info"\]::before\{animation:ra-pulse 1\.2s ease-in-out infinite\}/);
  assert.match(css, /\.changelog-dl::before\{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:var\(--brass\);margin-right:6px;animation:ra-pulse 1\.2s ease-in-out infinite\}/);
  assert.match(css, /\.upd\[data-state="newer"\] \.upd-dot\{animation:ra-pulse 1\.8s ease-in-out infinite\}/);
  assert.match(css, /@media \(max-height:820px\)\{\.head\{padding:11px 11px 10px 14px\}/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\.goal-claim\[data-claim="info"\]::before,\.changelog-dl::before,\.upd\[data-state="newer"\] \.upd-dot\{animation:none\}\}/);
  assert.match(css, /@media \(max-width:460px\)\{\.card\{right:8px;left:8px;top:8px;width:auto;max-width:none;max-height:calc\(100vh - 16px\);overflow-y:auto;border-radius:18px\}\.ball\{right:8px;top:8px\}\}/);
});

test('2.50.0: plain copy and no filler words', () => {
  const slop = /elevate|seamless|powerful|unleash|game-chang|revolutioniz|supercharge|effortless|cutting-edge|state-of-the-art|delve|leverage|robust|empower|streamline/i;
  assert.doesNotMatch(source, slop, 'the userscript has no filler words');
  assert.doesNotMatch(readme, slop, 'the README has no filler words');
  assert.match(source, /'Still to do: '/);
  assert.match(source, /'claim ' \+ fmtPts\(w\.claim\) \+ ' pts'/);
});

test('2.50.0: version pins', () => {
  assert.match(source, /@version\s+3\.50\.0/);
  assert.match(source, /const VERSION = '3\.50\.0';/);
});
