'use strict';

// 2.31.0 checks (no browser, no network):
// 1) live totals: balance, today, goals done/total, ready to claim;
// 2) goal watch: only ids never seen before are "new", seen goals stay known;
// 3) claim balance check: verified only on a real positive balance delta;
// 4) wiring: new goals and Daily set cards are watched, the panel shows them,
//    claims store verified/delta, and one hidden background tab is opened and
//    closed through chrome.tabs (with GM_openInTab as fallback).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8');

const extractFn = (name) => {
  const re = new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

test('2.31.0: metadata and version pin', () => {
  assert.match(source, /@version\s+2.86.0/);
  assert.match(source, /const VERSION = '2.86.0';/);
});

test('2.31.0: totalsFromStats and totalsLine read live numbers only', () => {
  const fns = new Function(
    extractFn('fmtPts') + '\n' + extractFn('goalsForDisplay') + '\n' + extractFn('totalsFromStats') + '\n' + extractFn('totalsLine')
    + '\nreturn { totalsFromStats, totalsLine };')();
  const st = {
    points: 9346, today: 120, claimable: 50, at: 1700000000000,
    goals: [
      { id: 'bing-star', title: 'Bing Star', status: 'pending', progress: { done: 1, max: 3 } },
      { id: 'monthly-level', title: 'Monthly level-up', status: 'done' },
      { id: 'explore-bing', title: 'Explore on Bing', status: 'claim' }
    ],
    dailySetDone: 2, dailySetMax: 3
  };
  const t = fns.totalsFromStats(st);
  assert.equal(t.balance, 9346);
  assert.equal(t.today, 120);
  assert.equal(t.claimable, 50);
  assert.equal(t.goalsTotal, 4, 'three page goals plus the Daily set from the counters');
  assert.equal(t.goalsDone, 2, 'one done + one claimable count as done; pending does not');
  assert.equal(fns.totalsLine(st), 'balance 9,346 · today 120 · goals 2/4 · ready 50');
  // nothing known: null, never invented numbers
  assert.equal(fns.totalsFromStats(null), null);
  assert.equal(fns.totalsLine({}), '');
  const bare = fns.totalsFromStats({ points: 0 });
  assert.equal(bare.balance, 0);
  assert.equal(bare.today, null);
  assert.equal(bare.claimable, null);
  assert.equal(fns.totalsLine({ points: 0 }), 'balance 0');
});

test('2.31.0: goalWatch reports only goals never seen before as new', () => {
  const fn = new Function(extractFn('goalWatch') + '\nreturn goalWatch;')();
  const t1 = 1700000000000;
  const first = fn(null, [{ id: 'bing-star', title: 'Bing Star' }, { id: 'daily-set', title: 'Daily set' }], t1);
  assert.deepEqual(first.fresh.map((f) => f.id), ['bing-star', 'daily-set']);
  // same goals later: nothing new, firstSeen kept
  const second = fn(first.seen, [{ id: 'bing-star', title: 'Bing Star' }, { id: 'daily-set', title: 'Daily set' }], t1 + 5000);
  assert.equal(second.fresh.length, 0);
  assert.equal(second.seen.items['bing-star'].firstSeen, t1);
  assert.equal(second.seen.items['bing-star'].lastSeen, t1 + 5000);
  // a goal that appears later is new; the old ones are not
  const third = fn(second.seen, [
    { id: 'bing-star', title: 'Bing Star' },
    { id: 'explore-bing', title: 'Explore on Bing' }
  ], t1 + 9000);
  assert.deepEqual(third.fresh.map((f) => f.id), ['explore-bing']);
  assert.equal(third.fresh[0].at, t1 + 9000);
  // a goal that vanished stays remembered, so it is not new again
  const fourth = fn(third.seen, [{ id: 'bing-star', title: 'Bing Star' }, { id: 'daily-set', title: 'Daily set' }], t1 + 12000);
  assert.equal(fourth.fresh.length, 0);
  assert.ok(fourth.seen.items['explore-bing'], 'hidden goal stays known');
  // junk entries are ignored
  const fifth = fn(fourth.seen, [null, {}, { title: 'no id' }, { id: '', title: 'empty' }], t1 + 13000);
  assert.equal(fifth.fresh.length, 0);
});

test('2.31.0: claimBalanceCheck verifies a claim only on a real positive balance delta', () => {
  const fns = new Function(extractFn('fmtPts') + '\n' + extractFn('claimBalanceCheck') + '\nreturn claimBalanceCheck;')();
  const ok = fns(9000, 9030, 30);
  assert.equal(ok.verified, true);
  assert.equal(ok.delta, 30);
  assert.equal(ok.exact, true);
  assert.match(ok.text, /balance \+30 · matches 30 pending/);
  // 2.54.0: a bigger delta that does not match the pending points is not proof
  const partial = fns(9000, 9050, 30);
  assert.equal(partial.ok, true);
  assert.equal(partial.verified, false);
  assert.equal(partial.exact, false);
  assert.match(partial.text, /30 was pending, does not match/);
  // unless the claimable counter went down at the same time
  const covered = fns(9000, 9050, 30, true);
  assert.equal(covered.verified, true);
  assert.equal(covered.exact, false);
  assert.match(covered.text, /covers 30 pending/);
  // pending unknown: a rise is not verified
  const unknown = fns(9000, 9010, null);
  assert.equal(unknown.ok, true);
  assert.equal(unknown.verified, false);
  assert.equal(unknown.exact, false);
  assert.equal(unknown.text, 'balance +10 · pending unknown');
  // unchanged balance is not verified
  const same = fns(9000, 9000, 30);
  assert.equal(same.verified, false);
  assert.equal(same.ok, false);
  assert.equal(same.delta, 0);
  assert.equal(same.text, 'balance unchanged');
  // balance dropped: not verified, negative delta shown
  const down = fns(9000, 8980, 30);
  assert.equal(down.verified, false);
  assert.equal(down.delta, -20);
  // a missing read is never a verification
  assert.equal(fns(9000, null, 30).verified, false);
  assert.equal(fns(null, 9000, 30).text, 'balance not read');
  assert.equal(fns(9000, undefined, 30).delta, null);
  assert.equal(fns('9000', '9030', '30').verified, true, 'numeric strings accepted');
});

test('2.31.0: new goals and Daily set cards are watched and shown in the panel', () => {
  assert.match(source, /const GOALS_SEEN_KEY = 'ra_goals_seen_v1';/);
  assert.match(source, /goalNews: \[\],\s*\/\/ 2\.29\.0: goals first seen today/);
  assert.match(source, /out\.goalNews = Array\.isArray\(out\.goalNews\) \? out\.goalNews\.filter/);
  assert.match(source, /function noteGoals\(goals, now\)/);
  assert.match(source, /if \(!prev\) \{ writeJsonKey\(GOALS_SEEN_KEY, res\.seen\); return \[\]; \}/);
  assert.match(source, /state\.goalNews = kept\.slice\(0, 5\);/);
  assert.match(source, /flashStatus\('New goal: ' \+ names\);/);
  // mergeStats watches the goals read from the page; refreshStats watches Daily set cards
  assert.match(source, /if \(Array\.isArray\(src\.goals\) && src\.goals\.length\) \{ try \{ noteGoals\(src\.goals\); \} catch \(e\) \{ \/\* goal watch failed \*\/ \} \}/);
  assert.match(source, /const cards = dailySetCollect\(document\);\s*if \(cards\.length\) noteGoals\(cards\.map\(function \(c\) \{ return \{ id: 'dset:' \+ c\.id, title: 'Daily set · ' \+ \(c\.title \|\| c\.id\) \}; \}\)\);/);
  // panel: a news line, a "new" chip on fresh goals and brass border
  assert.match(source, /const goalNews = el\('div', \{ class: 'goal-news', role: 'status', hidden: true, text: '' \}\);/);
  assert.match(source, /lastRun: lastRun, streakRow: streakRow, dailyItems: dailyItems, goalItems: goalItems, goalNews: goalNews, goalsBtn: goalsBtn, debugLine: debugLine \}\);/);
  assert.match(source, /if \(freshIds\[g\.id\]\) meta\.push\('new'\);/);
  assert.match(source, /\? ' fresh' : ''\)/);
  assert.match(source, /\.gitem\.fresh\{border-radius:9px;background:color-mix\(in srgb,var\(--brass\) 8%,transparent\);box-shadow:inset 2px 0 0 var\(--brass\)/);
  assert.match(source, /\.goal-news\{margin-top:5px;font-size:11px;font-weight:700;color:var\(--brass\)/);
  assert.match(source, /refs\.goalNews\.textContent = news\.length \? 'new goal · ' \+ news\[0\]\.title \+ ' · ' \+ formatTime\(news\[0\]\.at\)/);
  // live head line includes the goal count
  assert.match(source, /if \(tot && tot\.goalsTotal\) head\.push\('goals ' \+ tot\.goalsDone \+ '\/' \+ tot\.goalsTotal\);/);
});

test('2.31.0: claims store verified/delta and the panel marks verified claims', () => {
  assert.match(source, /const chk = claimBalanceCheck\(rec\.before, after, rec\.points, zero\);/);
  assert.match(source, /const grew = chk\.verified;[\s\S]{0,500}const ok = grew \|\| zero;\s*const sent = clicked > 0 && !ok;/);
  assert.match(source, /l2\[i\]\.verified = chk\.verified === true;/);
  assert.match(source, /l2\[i\]\.delta = chk\.delta;/);
  assert.match(source, /if \(chk\.verified\) l2\[i\]\.check = chk\.text;/);
  assert.match(source, /\(last\.verified \? ' \(verified \+' \+ fmtPts\(last\.after - last\.before\) \+ '\)' : ''\)/);
});

test('2.31.0: one hidden Bing tab through chrome.tabs (active:false), closed on stop', () => {
  assert.match(source, /let workTabId = null;/);
  assert.match(source, /chrome\.tabs\.create\(\{ url: url, active: false \}, function \(tab\) \{ if \(tab && tab\.id != null\) workTabId = tab\.id; \}\);/);
  assert.match(source, /if \(workTabId != null && typeof chrome !== 'undefined' && chrome\.tabs && typeof chrome\.tabs\.remove === 'function'\) chrome\.tabs\.remove\(workTabId, function \(\) \{ \/\* closed \*\/ \}\);/);
  assert.match(source, /if \(!opened && typeof GM_openInTab === 'function'\) \{/);
  // exactly one chrome.tabs.create call: the single work tab
  assert.equal(source.split('chrome.tabs.create(').length - 1, 1);
  assert.doesNotMatch(source, /chrome\.tabs\.create\([^)]*active:\s*true/);
  // closeWorkTab is still called on stop, finish and when nothing is left to claim
  assert.ok(source.split('closeWorkTab();').length - 1 >= 3);
});
