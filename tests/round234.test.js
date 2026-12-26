'use strict';

// 2.35.0 checks (no browser, no network): real Daily set credit through the
// dashboard's own reportActivity server action.
// Verified live on the owner's account: the 2026-12 dashboard marks a card
// completed only when its click handler calls
//   reportActivity(card.hash, 11, { offerid, timezoneOffset })
// (Next.js server action), and the dashboard RSC payload carries
//   "offerId":"Gamification_DailySet_...","hash":"<64 hex>","isCompleted":false
// Opening the card URL alone left quiz, poll and explore at 0/3.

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

test('2.35.0: parseDailySetRsc reads offerId, hash and isCompleted from the escaped RSC payload', () => {
  const fn = new Function(extractFn('parseDailySetRsc') + '\nreturn parseDailySetRsc;')();
  const html = 'x {\\"href\\":\\"https://www.bing.com/search?q=x\\",\\"offerId\\":\\"Gamification_DailySet_20261220_Child1\\",\\"hash\\":\\"a36ffff20b472d2a3fe5aacc0c5bd157d0a13ff55f2e9994db36956810f969a6\\",\\"isCompleted\\":false,'
    + '\\"offerId\\":\\"Gamification_DailySet_20261220_Child2\\",\\"hash\\":\\"20f84de3245f8b1c0e2f4a709ef3c88c5cdc2aed1f52214877094b1886a2c905\\",\\"isCompleted\\":true}';
  const items = fn(html);
  assert.equal(items.length, 2);
  assert.equal(items[0].offerId, 'Gamification_DailySet_20261220_Child1');
  assert.equal(items[0].hash.length, 64);
  assert.equal(items[0].isCompleted, false);
  assert.equal(items[1].isCompleted, true);
  assert.deepEqual(fn(''), []);
  // A single card is not a set.
  assert.equal(fn('\\"offerId\\":\\"Gamification_DailySet_X\\",\\"hash\\":\\"abcdef0123456789\\",\\"isCompleted\\":false').length, 1);
});

test('2.35.0: reportActionFromChunks finds the 40-hex server action id next to reportActivity', () => {
  const fn = new Function(extractFn('reportActionFromChunks') + '\nreturn reportActionFromChunks;')();
  const chunk = 'let c=(0,b.createServerReference)("707e6eb15bdfdd5fba193f0a77e934f7018faf87ce",b.callServer,void 0,b.findSourceMapURL,"reportActivity");a.s(["f",0,c])';
  assert.equal(fn([chunk]), '707e6eb15bdfdd5fba193f0a77e934f7018faf87ce');
  assert.equal(fn(['createServerReference)("' + 'a'.repeat(40) + '",x,"other")']), '');
  assert.equal(fn([]), '');
  assert.equal(fn(null), '');
});

test('2.35.0: the flow is wired: RSC payload -> server action -> completion count -> dashboard', () => {
  assert.match(source, /function fetchDailySetRsc\(win\)/);
  assert.match(source, /function reportDailyCardAction\(win, item, actionId\)/);
  assert.match(source, /function completeDailySetRsc\(win\)/);
  assert.match(source, /function maybeCompleteDailySetRsc\(now\)/);
  assert.match(source, /'Next-Action': actionId/);
  assert.match(source, /'Content-Type': 'text\/plain;charset=UTF-8'/);
  assert.match(source, /'Accept': 'text\/x-component'/);
  assert.match(source, /JSON\.stringify\(\[item\.hash, 11, \{ offerid: item\.offerId, isPromotional: '\$undefined', timezoneOffset: String\(new Date\(\)\.getTimezoneOffset\(\)\) \}\]\)/);
  assert.match(source, /\^\(\\n\)1:true|\^\(\\n\)1:true|\(\^\|\\n\)1:true/);
  // dailySetCount prefers the RSC truth; tickDailySet and maybeDailySet trigger it.
  assert.match(extractFn('dailySetCount'), /const fromRsc = \(typeof rscDailyCount === 'function'\) \? rscDailyCount\(Date\.now\(\)\) : null;/);
  assert.match(extractFn('tickDailySet'), /if \(\(typeof rewardsApiMode === 'function' \? rewardsApiMode\(\) : onDashboardPage\(document\)\) && typeof maybeCompleteDailySetRsc === 'function'\) maybeCompleteDailySetRsc\(now\);/);
  assert.match(extractFn('maybeDailySet'), /typeof maybeCompleteDailySetRsc === 'function'\) maybeCompleteDailySetRsc\(now\)/);
  assert.match(source, /@version\s+3.12.0/);
  assert.match(source, /const VERSION = '3.12.0';/);
});
