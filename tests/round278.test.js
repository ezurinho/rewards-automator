'use strict';

// 2.87.0 checks (no browser, no network):
// 1) weekPts adds the points earned on the last seven local days only, with
//    the same earned rule as periodTotals (today, else the lifetime or balance
//    gain), and returns null when no day in the window was recorded;
// 2) the week note shows a "+N pts this week" pill and the strip title adds
//    the week points;
// 3) the goal box shows an "open redeem page" link when the goal is reached
//    and hides it otherwise;
// 4) Advanced has a "run daily tasks now" button that calls runDailyNow();
// 5) a card that says "Unlocks in N days" is locked, not pending, in the
//    goals list and in goalStatusOf;
// 6) the version pins are 2.87.0.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

test('2.87.0: weekPts adds the points of the last seven local days only', () => {
  const fn = new Function(extractFn('dayEarned') + '\n' + extractFn('weekPts') + '\nreturn weekPts;')();
  const hist = {
    '2026-12-10': { points: 9000, lifetime: 40000, today: 500 },
    '2026-12-16': { points: 9100, lifetime: 40100, today: 100 },
    '2026-12-17': { points: 9300, lifetime: 40300, today: 200 },
    '2026-12-18': { points: 9300, lifetime: 40450 },
    '2026-12-19': { points: 9400, lifetime: 40450, today: 0 },
    '2026-12-20': { points: 9500, lifetime: 40550, today: 100 },
    '2026-12-21': { points: 9600, lifetime: 40650, today: 100 },
    '2026-12-22': { points: 9700, lifetime: 40750, today: 100 },
    '2026-12-23': { points: 9800, lifetime: 40850, today: 100 }
  };
  // Window 12-17..12-23: 200 + 150 (lifetime gain) + 0 + 100 + 100 + 100 + 100.
  assert.equal(fn(hist, '2026-12-23'), 750);
  // A day outside the window is not counted.
  assert.equal(fn({ '2026-12-16': { today: 100 }, '2026-12-17': { today: 200 } }, '2026-12-23'), 200);
  // No history, no recorded day in the window: null, so no pill shows.
  assert.equal(fn({}, '2026-12-23'), null);
  assert.equal(fn(null, '2026-12-23'), null);
  assert.equal(fn({ '2026-12-01': { today: 50 } }, '2026-12-23'), null);
  // A recorded day in the window with no points is 0, not null.
  assert.equal(fn({ '2026-12-23': { points: 100 } }, '2026-12-23'), 0);
  // A future day is ignored.
  assert.equal(fn({ '2026-12-23': { today: 100 }, '2026-12-24': { today: 999 } }, '2026-12-23'), 100);
  // The window crosses a month boundary.
  assert.equal(fn({ '2026-11-30': { today: 40 }, '2026-12-01': { today: 60 } }, '2026-12-01'), 100);
  // Balance gain when there is no lifetime figure.
  assert.equal(fn({ '2026-12-22': { points: 1000 }, '2026-12-23': { points: 1120 } }, '2026-12-23'), 120);
  // A bad day key gives null instead of throwing.
  assert.equal(fn({ '2026-12-23': { today: 100 } }, 'not-a-day'), null);
});

test('2.87.0: the week note shows the week points pill and the strip title adds them', () => {
  assert.match(source, /const wkPts = weekPts\(readPtsHistory\(\), todayKey\(\)\);/);
  assert.match(source, /node\.title = 'Last 7 days: ' \+ done \+ ' active, streak ' \+ streak \+ \(wkPts != null \? ', \+' \+ fmtPts\(wkPts\) \+ ' pts' : ''\);/);
  assert.match(source, /if \(wkPts != null\) \{\s*\n\s*note\.appendChild\(el\('span', \{ class: 'wkpts', text: '\+' \+ fmtPts\(wkPts\) \+ ' pts this week', title: 'Points earned on the days this script recorded in the last 7 days' \}\)\);/);
  assert.match(source, /\.wkpts\{[^}]*border:1px solid color-mix\(in srgb,var\(--brass\) 40%,var\(--line\)\)/);
  assert.match(source, /\.wkpts\{[^}]*font-variant-numeric:tabular-nums/);
  // The pill sits after the best-streak pill, inside the week note.
  const note = source.slice(source.indexOf('if (refs.weekNote) {'), source.indexOf('// 2.19.0: live numbers'));
  assert.ok(note.includes("class: 'wkpts'"), 'the pill is in the week note');
  assert.ok(note.indexOf("class: 'wkstreak'") < note.indexOf("class: 'wkpts'"), 'the pill comes after the best streak');
});

test('2.87.0: the goal box shows an open redeem page link when the goal is reached', () => {
  assert.match(source, /const goalRedeem = el\('a', \{ class: 'goal-redeem', hidden: true, target: '_blank', rel: 'noreferrer noopener', text: 'open redeem page', title: 'Open the Rewards redeem page to pick this reward' \}\);/);
  assert.match(source, /goalBox\.insertBefore\(goalRedeem, liveNode\);/);
  assert.match(source, /refs\.goalRedeem = goalRedeem;/);
  assert.match(source, /if \(refs\.goalRedeem\) \{\s*\n\s*const showRedeem = !!\(reached && reached\.reached && !signedOut\);\s*\n\s*refs\.goalRedeem\.hidden = !showRedeem;\s*\n\s*if \(showRedeem\) refs\.goalRedeem\.href = rewardsBase\(\) \+ '\/redeem';/);
  assert.match(source, /\.goal-redeem\{[^}]*text-decoration:none/);
  assert.match(source, /\.goal-redeem\[hidden\]\{display:none\}/);
  // Simple hides the claim pill and the worth line but not the redeem link.
  const simple = source.slice(source.indexOf('.card[data-ui="simple"] .autopill'), source.indexOf('.card[data-ui="advanced"] .statsline'));
  assert.ok(!/\.goal-redeem/.test(simple), 'Simple keeps the redeem link');
});

test('2.87.0: Advanced has a run daily tasks now button that calls runDailyNow', () => {
  assert.match(source, /const runNow = el\('button', \{ class: 'autoday runnow', type: 'button', title: 'Do the Daily set, the open activities and the claims now' \},\s*\n\s*el\('span', \{ class: 'dot', 'aria-hidden': 'true' \}\), el\('span', \{ text: 'run daily tasks now' \}\)\);/);
  assert.match(source, /card\.insertBefore\(runNow, autoDay\);/);
  assert.match(source, /refs\.runNow = runNow;/);
  assert.match(source, /runNow\.addEventListener\('click', function \(\) \{\s*\n\s*const started = runDailyNow\(\);\s*\n\s*try \{ flashStatus\(started \? 'Daily tasks started\.' : 'Daily tasks could not start\.'\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
  assert.match(source, /\.runnow\{margin-top:8px\}/);
  assert.match(source, /\.runnow \.dot\{background:var\(--brass\)/);
  // The autoday class keeps it out of Simple.
  assert.match(source, /\.card\[data-ui="simple"\] \.section-label,\.card\[data-ui="simple"\] \.grid,\.card\[data-ui="simple"\] \.autoday/);
});

test('2.87.0: a card that unlocks in N days is locked, not pending', () => {
  const status = new Function(extractFn('goalStatusOf') + '\nreturn goalStatusOf;')();
  assert.equal(status('Unlocks tomorrow'), 'locked');
  assert.equal(status('Unlocks in 2 days'), 'locked');
  assert.equal(status('Unlocks in 1 day'), 'locked');
  assert.equal(status('Unlocks at Gold'), 'locked');
  assert.equal(status('Unlocks in 2 days Completed'), 'locked', 'a locked card is not done');
  assert.equal(status('Pending'), 'pending');

  const code = [
    "const EARN_SECTIONS = [{ sel: '#exploreonbing', group: 'Explore on Bing' }];",
    extractFn('unlockNoteOf'),
    extractFn('earnCardHva'),
    extractFn('earnCardTitle'),
    extractFn('earnCardPoints'),
    extractFn('earnSectionProgress'),
    extractFn('readEarnGoals'),
    'return readEarnGoals;'
  ].join('\n');
  const readEarnGoals = new Function(code)();
  const card = (title, raw) => ({
    textContent: raw,
    getAttribute: () => null,
    closest: () => null,
    querySelector: (sel) => {
      if (/h3|h2|text-globalBody2Strong|line-clamp|img/.test(sel)) return { textContent: title, getAttribute: () => null };
      return null;
    },
    querySelectorAll: (sel) => {
      if (/text-metadata/.test(sel)) return [{ textContent: '+10' }];
      return [];
    }
  });
  const sec = (cards) => ({ querySelectorAll: (sel) => (/group\/ctrl/.test(sel) ? cards : []) });
  const doc = (map) => ({ querySelector: (sel) => map[sel] || null });
  const goals = readEarnGoals(doc({ '#exploreonbing': sec([
    card('Take off soon', 'Take off soon Search on Bing to book affordable flights for your next trip +10Unlocks in 2 days'),
    card('Park with ease', 'Park with ease Search on Bing for airport parking +10Unlocks tomorrow'),
    card('Bank smarter', 'Bank smarter Search on Bing to compare checking and savings account options 10Completed')
  ]) }));
  const byTitle = {};
  goals.forEach((g) => { byTitle[g.title] = g; });
  assert.equal(byTitle['Take off soon'].status, 'locked', '+10Unlocks in 2 days is locked');
  assert.equal(byTitle['Take off soon'].unlockNote, 'unlocks in 2 days');
  assert.equal(byTitle['Park with ease'].status, 'locked');
  assert.equal(byTitle['Bank smarter'].status, 'done');
  assert.ok(source.includes("if (new RegExp(wb + 'unlocks? in \\\\d+ days?\\\\b', 'i').test(raw)) status = 'locked';"), 'the unlock-in-days line is in readEarnGoals');
});

test('2.87.0: version pins', () => {
  assert.match(source, /@version\s+2\.87\.0/);
  assert.match(source, /const VERSION = '2\.87\.0';/);
});
