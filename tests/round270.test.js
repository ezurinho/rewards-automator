'use strict';

// 3.0.3 checks (no browser, no network):
// 1) the live Explore on Bing cards map to the community search terms
//    ("Shows near me", "lyrics of Shape of You", "rental cars near me");
// 2) the older community cards keep their terms (and "Feeling symptoms?"
//    finds the health rule now);
// 3) a second term per changed key (EXPLORE_ALTS, exploreAltFor);
// 4) a failed Explore search retries once with the second term, then marks
//    the card tried for the day;
// 5) version pins and wiring.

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

const rulesCode = () => source.match(/const EXPLORE_KEY = 'ra_explore_v1';/)[0] + '\n' + source.match(/const EXPLORE_RULES = \[[\s\S]*?\n    \];/)[0];
const altsCode = () => source.match(/const EXPLORE_ALTS = \{[\s\S]*?\n    \};/)[0];
const queryFns = () => new Function(rulesCode() + '\n' + extractFn('exploreQueryFor') + '\nreturn exploreQueryFor;')();
const altFns = () => new Function(altsCode() + '\n' + extractFn('exploreAltFor') + '\nreturn exploreAltFor;')();

test('3.0.3: the live Explore cards map to the community search terms', () => {
  const q = queryFns();
  const rows = [
    ['Catch the show', 'Search on Bing to find tickets for concerts near you', 'shows near me', 'show'],
    ['Learn song lyrics', 'Search on Bing for the lyrics of your favorite song', 'lyrics of Shape of You', 'lyrics'],
    ['Drive your way', 'Search on Bing to book rental cars for your next adventure', 'rental cars near me', 'rental'],
    ['Take off soon', 'Search on Bing to book affordable flights for your next trip', 'affordable flights to new york', 'flight'],
    ['Park with ease', 'Search on Bing to reserve airport parking at the best rates', 'airport parking', 'parking'],
    ['Send a smile', 'Search on Bing for fast and fresh flower delivery options', 'flower delivery options', 'flower'],
    ['Stream your favorites', 'Search on Bing to find the best streaming platforms and bundles', 'latest streaming platforms', 'streaming'],
    ['Bank smarter', 'Search on Bing to compare checking and savings account options', 'checking account options', 'bank']
  ];
  for (const [title, desc, query, key] of rows) {
    assert.deepEqual(q(title, desc), { query: query, key: key }, title + ' -> ' + query);
  }
});

test('3.0.3: the community list cards keep their terms', () => {
  const q = queryFns();
  const rows = [
    ['Hit the road', 'Search on Bing to find deals on cars for your next road trip', 'deals on cars', 'car'],
    ['Feeling symptoms?', 'Search on Bing for symptoms of a cold', 'symptoms of a cold', 'health'],
    ['Check options', 'Search on Bing to compare internet plans in your area', 'internet plans near me', 'internet'],
    ['Discover open job roles', 'Search on Bing to find open roles at microsoft', 'open roles at microsoft', 'job'],
    ['Explore a new spot today', 'Search on Bing for historical landmarks in new york', 'historical landmarks in new york', 'spot'],
    ['Find Deals on Bing', 'Search on Bing to find tools kits', 'tools kits', 'shopping'],
    ['Find places to stay', 'Search on Bing for hotels near me', 'hotels near me', 'hotel'],
    ['Find your next read', 'Search on Bing for book stores near me', 'book stores near me', 'book'],
    ['Gaming time', 'Search on Bing for video game info', 'video game info', 'gaming'],
    ['Get Creative', 'Search on Bing for fun art supplies', 'fun art supplies', 'craft'],
    ["How's the economy?", 'Search on Bing for latest stock price for microsoft', 'latest stock price for microsoft', 'stock'],
    ['Know your score', 'Search on Bing to raise my credit score', 'raise my credit score', 'credit-score'],
    ['Lights, Camera, Action!', 'Search on Bing for movie cast', 'movie cast', 'movie'],
    ['Plan a quick getaway', 'Search on Bing for flights to new york', 'affordable flights to new york', 'flight'],
    ['Plan your future', 'Search on Bing for student loan options', 'student loan options', 'loan'],
    ['Prepare for the weather', 'Search on Bing for weather in new york', 'weather in new york', 'weather'],
    ['Protect what matters', 'Search on Bing for best insurance plans', 'best insurance plans', 'insurance'],
    ['Save more today', 'Search on Bing for coupons for laptops', 'coupons for laptops', 'coupon'],
    ['Set Sail', 'Search on Bing for cruise deals and locations', 'cruise deals and locations', 'cruise'],
    ['Shine bright', 'Search on Bing for jewelry stores near me', 'jewelry stores near me', 'jewelry'],
    ['Sleep better', 'Search on Bing for top rated mattresses', 'top rated mattresses', 'sleep'],
    ['Swipe smart', 'Search on Bing for credit cards with top rewards and rates', 'credit cards with top rewards and rates', 'credit-card'],
    ['Talk, text, save', 'Search on Bing for cell phone plans', 'cell phone plans', 'phone'],
    ['Track your delivery', 'Search on Bing for ups tracking', 'ups tracking', 'tracking'],
    ['Translate anything', 'Search on Bing to translate hello from english to spanish', 'translate hello from english to spanish', 'translate'],
    ['Treat your pet', 'Search on Bing for pet food', 'pet food', 'pet'],
    ['Too tired to cook?', 'Search on Bing for restaurants near me', 'restaurants near me', 'food'],
    ['Upgrade your space', 'Search on Bing for home improvements', 'home improvements', 'home'],
    ["What's New?", 'Search on Bing for latest news', 'latest news', 'news'],
    ['What time is it?', 'Search on Bing for time in new york', 'time in new york', 'time'],
    ['Who won?', 'Search on Bing for lakers vs celtics', 'lakers vs celtics', 'sports'],
    ['Expand your vocabulary', 'Search on Bing for meaning of serendipity', 'meaning of serendipity', 'word'],
    ['Freshen up your routine', 'Search on Bing for your next beauty, haircare, or fragrance product.', 'best beauty products', 'beauty']
  ];
  for (const [title, desc, query, key] of rows) {
    assert.deepEqual(q(title, desc), { query: query, key: key }, title + ' -> ' + query);
  }
});

test('3.0.3: the changed keys have a second term', () => {
  const alt = altFns();
  assert.equal(alt('rental'), 'rent a car');
  assert.equal(alt('lyrics'), 'Bing Lyrics Shape of You');
  assert.equal(alt('show'), 'concert tickets near me');
  assert.equal(alt('bank'), '', 'a key with no second term');
  assert.equal(alt('constructor'), '', 'an object key is not a term');
  assert.equal(alt(''), '');
  assert.match(source, /const EXPLORE_ALTS = \{/, 'the map is in the userscript');
});

test('3.0.3: a failed Explore search retries once with the second term', async () => {
  const store = {};
  const loc = { href: 'https://rewards.bing.com/earn', pathname: '/earn', assign: (u) => { loc.last = u; } };
  const state = { workTab: true, running: false };
  const stats = { points: 100, exploreReport: { channel: 'BingFlyout', partnerId: 'BingRewards', userId: 'U1', cards: [{ offerId: 'ENUS_lyrics_exploreonbing_activation_Evergreen', title: 'Learn song lyrics', activityType: 'bingredirect', hash: 'h'.repeat(64), unlocked: true, complete: false, inProgress: false, points: 10, destination: 'https://www.bing.com/?rwAutoFlyout=exb' }] } };
  const nodes = [{ textContent: 'Learn song lyrics Search on Bing for the lyrics of your favorite song Earn 10 points Pending', getAttribute: (k) => (k === 'href' ? 'https://www.bing.com/?form=ML2PCR&rwAutoFlyout=exb' : (k === 'aria-label' ? '' : null)), closest: () => null, querySelectorAll: () => ['Learn song lyrics', 'Search on Bing for the lyrics of your favorite song', 'Earn 10 points', 'Pending'].map((t) => ({ textContent: t })) }];
  const doc = { querySelectorAll: () => nodes };
  const reports = [];
  const win = { location: { origin: 'https://rewards.bing.com' } };
  const fn = new Function('state', 'location', 'document', 'stats', 'GM_getValue', 'GM_setValue', 'dailyDayKey', 'dailySetToday', 'dailySetCollect', 'onDashboardPage', 'searchInfo', 'hasResults', 'rewardsBase', 'save', 'render', 'window', 'exploreReportFor', 'reportFlyoutActivity',
    rulesCode() + '\n' + altsCode() + '\n' + extractFn('exploreQueryFor') + '\n' + extractFn('exploreAltFor') + '\n' + extractFn('exploreCardInfo') + '\n' + extractFn('exploreCardsFrom') + '\n' + extractFn('readExplore') + '\n' + extractFn('writeExplore') + '\n' + extractFn('exploreTodo') + '\n' + extractFn('dailySetResting') + '\n' + extractFn('exploreOfferFor') + '\n' + extractFn('exploreReportFor') + '\n' + extractFn('exploreHome') + '\n' + extractFn('tickExplore')
    + '\nreturn { tickExplore: tickExplore, readExplore: readExplore, writeExplore: writeExplore };'
  )(state, loc, doc, stats, (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, () => '2026-12-23', () => ({ finished: true, giveUpAt: 0, current: null }), () => [], () => true, () => null, () => false, () => 'https://rewards.bing.com', () => {}, () => {}, win, null, async (w, entry, rep) => { reports.push({ entry: entry, rep: rep }); return true; });

  fn.writeExplore({ day: '2026-12-23', done: [], tried: [], current: { id: 'learn-song-lyrics', title: 'Learn song lyrics', query: 'lyrics of Shape of You', key: 'lyrics', alt: 'Bing Lyrics Shape of You', retried: false, href: 'https://www.bing.com/?form=ML2PCR&rwAutoFlyout=exb', at: 1000, stage: 'verify', beforePoints: 100 } });
  assert.equal(fn.tickExplore(20000), true, 'the verify step runs');
  let ex = fn.readExplore();
  assert.equal(ex.current.stage, 'activate', 'the card is reported again for the second term');
  assert.equal(ex.current.query, 'Bing Lyrics Shape of You');
  assert.equal(ex.current.retried, true);
  assert.deepEqual(ex.done, []);
  assert.deepEqual(ex.tried, [], 'the card is not tried yet');
  await new Promise((res) => setTimeout(res, 5));
  assert.equal(reports.length, 1, 'the report is sent again');
  assert.equal(reports[0].entry.offerId, 'ENUS_lyrics_exploreonbing_activation_Evergreen');
  assert.equal(fn.tickExplore(25000), true);
  assert.equal(loc.last, 'https://www.bing.com/?form=ML2PCR&rwAutoFlyout=exb', 'the card page opens again');
  assert.equal(fn.readExplore().current.stage, 'open');
  assert.equal(fn.tickExplore(29000), true, 'after the homepage wait the second term is searched');
  assert.equal(loc.last, 'https://www.bing.com/search?q=Bing%20Lyrics%20Shape%20of%20You&form=QBLH');
  assert.equal(fn.readExplore().current.stage, 'search');

  fn.writeExplore({ day: '2026-12-23', done: [], tried: [], current: { id: 'learn-song-lyrics', title: 'Learn song lyrics', query: 'Bing Lyrics Shape of You', key: 'lyrics', alt: 'Bing Lyrics Shape of You', retried: true, href: 'https://www.bing.com/?form=ML2PCR&rwAutoFlyout=exb', at: 1000, stage: 'verify', beforePoints: 100 } });
  assert.equal(fn.tickExplore(40000), true);
  ex = fn.readExplore();
  assert.equal(ex.current, null, 'the card is closed after the second miss');
  assert.deepEqual(ex.tried, ['learn-song-lyrics'], 'the card is tried for the day');

  fn.writeExplore({ day: '2026-12-23', done: [], tried: [], current: null });
  assert.equal(fn.tickExplore(50000), true, 'a new pick starts the card again');
  ex = fn.readExplore();
  assert.equal(ex.current.query, 'lyrics of Shape of You');
  assert.equal(ex.current.alt, 'Bing Lyrics Shape of You', 'the card keeps its second term');
  assert.equal(ex.current.retried, false);
  assert.equal(ex.current.stage, 'activate');
});

test('3.0.3: version pins and wiring', () => {
  assert.match(source, /@version\s+3\.10\.0/);
  assert.match(source, /const VERSION = '3\.10\.0';/);
  assert.match(source, /\{ key: 'rental', words: \['rental', 'rental car', 'rental cars', 'rent a car', 'book rental', 'drive your way'\], query: function \(\) \{ return 'rental cars near me'; \} \},/);
  assert.match(source, /\{ key: 'show', words: \['concert', 'show', 'tickets', 'events', 'happening', 'tickets for concerts', 'catch the show'\], query: function \(\) \{ return 'shows near me'; \} \},/);
  assert.match(source, /\{ key: 'lyrics', words: \['lyrics', 'song', 'music'\], query: function \(\) \{ return 'lyrics of Shape of You'; \} \},/);
  assert.match(source, /\{ key: 'health', words: \['health', 'symptom', 'symptoms', 'medical', 'treatment'\]/);
  assert.ok(source.includes("rental: 'rent a car',"), 'the rental second term');
  assert.ok(source.includes("lyrics: 'Bing Lyrics Shape of You',"), 'the lyrics second term');
  assert.ok(source.includes("show: 'concert tickets near me'"), 'the show second term');
  assert.ok(source.includes('function exploreAltFor(key) {'), 'exploreAltFor is in the userscript');
  assert.ok(source.includes('else if (painted && cur.alt && !cur.retried && typeof reportFlyoutActivity === \'function\') {'), 'the verify step retries with the second term');
  assert.ok(source.includes('cur.query = cur.alt;'), 'the retry swaps the query');
  assert.ok(source.includes("alt: (entry && entry.hint ? entry.hint : '') || (typeof exploreAltFor === 'function' ? exploreAltFor(q.key) : ''), retried: false,"), 'a new card keeps its second term');
});
