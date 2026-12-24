'use strict';

// 2.87.0 checks (no browser, no network):
// 1) the streak read on the page needs a whole word: "Xbox Series X 500 pts"
//    on /redeem is not a streak of 500 days;
// 2) readOffers skips the 2026 "Your perks" monthly bonus cards and the
//    sweepstakes card, reads comma numbers, and no longer sums the More
//    activities cards (they are tracked as goals);
// 3) goalTitleLive shows the catalog title for a site goal ("Amazon.com Gift
//    Card" -> "$10 Amazon.com Gift Card");
// 4) the dashboard Daily set badge ("text-metadata") gives the card points;
// 5) the version pins are 2.87.0.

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

const toInt = (v) => { const n = parseInt(String(v == null ? '' : v).replace(/[^\d-]/g, ''), 10); return Number.isFinite(n) ? n : null; };

test('2.87.0: the page streak read needs a whole word', () => {
  const code = [
    'const onRewardsHost = () => true;',
    'const location = { hostname: "rewards.bing.com" };',
    'const document = deps.doc;',
    'const parseRewardsText = () => ({});',
    'const toInt = (t) => { const n = parseInt(String(t == null ? "" : t).replace(/,/g, ""), 10); return Number.isFinite(n) ? n : null; };',
    'const readPointsByLabel = () => null;',
    'const LBL_AVAILABLE = "available"; const LBL_TODAY = "today";',
    'const readSearchCounter = () => null;',
    'const parsePointsCounters = () => ({});',
    'const parseStreaksRsc = () => [];',
    'const readOffers = () => null;',
    'const readGoalsFromPage = () => [];',
    'const readClaimableFromPage = () => null;',
    extractFn('readRewardsFromPage'),
    'return readRewardsFromPage;'
  ].join('\n');
  const run = (text) => new Function('deps', code)({ doc: { body: { innerText: text }, querySelector: () => null, documentElement: { innerHTML: '' } } })();
  const redeem = run('Sweepstakes: Xbox Series X 500 pts Follow Rewards');
  assert.equal(redeem.streak, null, '"Series X 500" is not a streak');
  const dash = run('Daily streak\n\n110 days');
  assert.equal(dash.streak, 110, 'the real streak still reads');
  const days = run('110 day streak');
  assert.equal(days.streak, 110);
  assert.match(source, /\(?:streak\|racha\|série\|serie\)\\b\[\^\\d\]\{0,12\}\(\\d\{1,4\}\)/);
});

test('2.87.0: readOffers skips the 2026 perks cards and reads comma numbers', () => {
  const fn = (doc) => new Function('toInt', 'document', extractFn('readOffers') + '\nreturn readOffers;')(toInt, doc)();
  const doc = (texts) => ({ querySelectorAll: () => texts.map((t) => ({ textContent: t })) });
  const perks = fn(doc([
    'Your perksThe $2,000,000 USD Total Prize Drop is on NOW. Get a free entry.Up to3,500PointsBing Star bonusEarned last month: 50/3,500700PointsMonthly level up bonusEarned last month: 700/700350PointsDefault search bonusEarned last month: Pending',
    'Up to3,500PointsBing Star bonusEarned last month: 50/3,500',
    '700PointsMonthly level up bonusEarned last month: 700/700',
    '350PointsDefault search bonusEarned last month: Pending'
  ]));
  assert.equal(perks, null, 'the 2026 perks section is not offers');
  const old = fn(doc(['Bing search bonus 110 pts', 'Earn 50 points']));
  assert.equal(old, 160, 'real offer cards still sum');
  const comma = fn(doc(['Up to 1,500 points']));
  assert.equal(comma, 1500, 'a comma number is read whole');
  assert.equal(fn(doc([])), null, 'no cards: no offers');
  assert.doesNotMatch(extractFn('readOffers'), /#moreactivities/, 'the More activities cards are goals, not offers');
  assert.match(source, /if \(\/earned last month\|your perks\|bing star bonus\|monthly level up bonus\|default search bonus\|total prize drop\|sweepstakes\|bonus entries\/i\.test\(t\)\) continue;/);
});

test('2.87.0: goalTitleLive shows the catalog title for a site goal', () => {
  const catalog = [
    { id: '000400000253', title: '$1.25 Microsoft Gift Card', points: 1465 },
    { id: '000800000064', title: '$10 Amazon.com Gift Card', points: 13000 }
  ];
  const code = [extractFn('catalogSku'), extractFn('catalogHit'), extractFn('goalTitleLive'), extractFn('goalPointsLive'), 'return { goalTitleLive, goalPointsLive, catalogSku };'].join('\n');
  const fns = new Function('catalog', code)(catalog);
  const fn = fns.goalTitleLive;
  assert.equal(fn({ kind: 'reward', id: '000800000064', title: 'Amazon.com Gift Card', points: 13000, site: true }), '$10 Amazon.com Gift Card', 'the catalog title wins');
  assert.equal(fn({ kind: 'reward', id: '000800000064', title: '$10 Amazon.com Gift Card', points: 13000 }), '$10 Amazon.com Gift Card');
  assert.equal(fn({ kind: 'reward', id: '/redeem/sku/000800000064?section=shop', title: 'Amazon.com Gift Card', points: 13000, auto: true }), '$10 Amazon.com Gift Card', 'a redeem page href id matches the bare SKU');
  assert.equal(fn({ kind: 'reward', id: 'gone', title: 'Old reward', points: 9000 }), 'Old reward', 'not in the catalog: the saved title');
  assert.equal(fn({ kind: 'custom', id: '', title: 'New laptop', points: 50000 }), 'New laptop', 'a custom goal keeps its name');
  assert.equal(fn(null), '');
  assert.equal(fns.goalPointsLive({ kind: 'reward', id: '/redeem/sku/000800000064?section=shop', title: 'Amazon.com Gift Card', points: 12500 }), 13000, 'the live price follows the bare SKU too');
  assert.equal(fns.catalogSku('/redeem/sku/000800000064?section=shop'), '000800000064');
  assert.equal(fns.catalogSku('000800000064'), '000800000064');
  assert.match(source, /refs\.goalName\.textContent = goal \? goalTitleLive\(goal\) : 'no goal set';/);
});

test('2.87.0: the dashboard Daily set badge gives the card points', () => {
  const makeLink = (title, badgeTxt, allTxt, href) => ({
    closest: () => null,
    querySelector: (sel) => {
      if (sel.indexOf('line-clamp') >= 0 || sel.indexOf('text-body') >= 0 || sel === 'p') return { textContent: title };
      if (sel.indexOf('caption') >= 0 || sel.indexOf('text-metadata') >= 0) return badgeTxt == null ? null : { textContent: badgeTxt };
      return null;
    },
    getAttribute: () => href || '/earn/offerid=1',
    textContent: allTxt
  });
  const links = [
    makeLink('Upcoming live music events', '10', 'Upcoming live music events Rock, pop, jazz, and more 10 Completed', 'https://www.bing.com/search?q=Concerts+near+me'),
    makeLink('Daily poll', 'Completed', 'Daily poll Pick your preference Completed', 'https://www.bing.com/search?q=poll')
  ];
  const doc = { querySelectorAll: (sel) => (sel.indexOf('section#dailyset') >= 0 ? links : []) };
  const code = [
    'const dailySetSlug = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");',
    'const dailySetTitleOf = () => null;',
    extractFn('dailySetCardsFromLinks'),
    'return dailySetCardsFromLinks;'
  ].join('\n');
  const cards = new Function(code)()(doc);
  assert.equal(cards[0].points, 10, 'the text-metadata badge is the points');
  assert.equal(cards[0].done, true);
  assert.equal(cards[1].points, null, '"Completed" is not points');
  assert.match(source, /const badge = a\.querySelector\('\[class\*="text-caption1Stronger"\], \[class\*="caption1"\], \[class\*="text-metadata"\]'\);/);
});

test('2.87.0: version pins', () => {
  assert.match(source, /@version\s+2\.87\.0/);
  assert.match(source, /const VERSION = '2\.87\.0';/);
});
