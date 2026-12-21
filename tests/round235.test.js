'use strict';

// 2.35.0 checks (no browser, no network): live fixes found on the real account
// with 2.34.0 installed.
// 1) The RSC payload check now runs even when state.dailySet is already
//    "finished" (one verified card left by an older run): the panel showed
//    "Daily set 1/3 · 33% · pending" and "1 verified today" while the server
//    payload said all three cards are completed. completeDailySetRsc now syncs
//    ds.done to the payload and un-finishes when the payload lists open cards.
// 2) claimCardInfo read the "10" of the "10,239" balance while climbing the
//    page header, so a `Ready to claim 0` card gave claimable = 10, the claim
//    loop opened the ?modal=pointsclaim route and left it open with
//    "claiming… retry claim". The number is now read inside the card itself
//    (text-title1 or text-pageHeader, or claimOwnNumber on the label's box).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

test('2.35.0: claimOwnNumber reads the card number from the card text only', () => {
  const fn = new Function('dailySetSlug', extractFn('claimOwnNumber') + '\nreturn claimOwnNumber;')(() => '');
  assert.equal(fn('Ready to claim0Claim'), 0);            // 2026-12 card text
  assert.equal(fn('Ready to claim 0 Claim'), 0);
  assert.equal(fn('Ready to claim 1,234 Claim'), 1234);
  assert.equal(fn('Ready to claim 15 Claim'), 15);
  assert.equal(fn('Listo para reclamar 0 Reclamar'), 0);
  // The balance and other page numbers are never read.
  assert.equal(fn('Available points 10,239 Redeem'), null);
  assert.equal(fn(''), null);
  assert.equal(fn(null), null);
});

test('2.35.0: claimCardInfo reads text-pageHeader / text-title1 inside the card and drops the ancestor regex', () => {
  const fn = extractFn('claimCardInfo');
  assert.match(fn, /querySelector\('\[class\*="text-title1"\], \[class\*="text-pageHeader"\]'\)/);
  assert.match(fn, /const own = claimOwnNumber\(box\.textContent\);/);
  assert.ok(!/up >= 1/.test(fn), 'no plain-digit regex on ancestor containers');
  assert.ok(!/match\(\/\(\\d\{1,6\}\)\/\)/.test(fn), 'no bare number regex left');
  // The helper sits right before the function in the source.
  const at = source.indexOf('function claimCardInfo');
  assert.ok(source.indexOf('function claimOwnNumber') > 0 && source.indexOf('function claimOwnNumber') < at);
});

test('2.35.0: the RSC check runs before the finished gate and syncs a stale done list', () => {
  const tick = extractFn('tickDailySet');
  const maybe = extractFn('maybeDailySet');
  for (const fn of [tick, maybe]) {
    const rscAt = fn.indexOf("typeof maybeCompleteDailySetRsc === 'function') maybeCompleteDailySetRsc(now)");
    const finAt = fn.indexOf('if (ds.finished)');
    assert.ok(rscAt > 0 && finAt > 0 && rscAt < finAt, 'RSC runs before if (ds.finished)');
  }
  const comp = extractFn('completeDailySetRsc');
  assert.match(comp, /const ids = rscCardIds\(items,/);
  assert.match(comp, /ds\.done = ids;/);
  assert.match(comp, /\} else if \(ds\.finished\) \{/);
  assert.match(comp, /ds\.finished = false;/);
  assert.match(comp, /items\.forEach\(function \(it, i\) \{ if \(it\.isCompleted && ids\[i\]\) ds\.done\.push\(ids\[i\]\); \}\);/);
  assert.match(source, /@version\s+2\.35\.0/);
  assert.match(source, /const VERSION = '2\.35\.0';/);
});

test('2.35.0: rscCardIds maps ChildN to the N-th page card and falls back to the offerId slug', () => {
  const slug = new Function(extractFn('dailySetSlug') + '\nreturn dailySetSlug;')();
  const fn = new Function('dailySetSlug', extractFn('rscCardIds') + '\nreturn rscCardIds;')(slug);
  const items = [
    { offerId: 'Gamification_DailySet_20261220_Child1', isCompleted: true },
    { offerId: 'Gamification_DailySet_20261220_Child2', isCompleted: true },
    { offerId: 'Gamification_DailySet_20261220_Child3', isCompleted: true }
  ];
  const cards = [{ id: 'whitsunday-islands-azure' }, { id: 'a-b-or-c' }, { id: 'daily-poll' }];
  assert.deepEqual(fn(items, cards), ['whitsunday-islands-azure', 'a-b-or-c', 'daily-poll']);
  assert.deepEqual(fn(items, []), ['gamification-dailyset-20261220-child1', 'gamification-dailyset-20261220-child2', 'gamification-dailyset-20261220-child3']);
  assert.deepEqual(fn([items[0]], cards), ['whitsunday-islands-azure']);
  assert.deepEqual(fn(null, cards), []);
  assert.deepEqual(fn([{ offerId: 'Gamification_DailySet_X_Other' }], cards), ['gamification-dailyset-x-other']);
});
