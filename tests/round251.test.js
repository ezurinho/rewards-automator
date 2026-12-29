'use strict';

// 2.51.0 checks (no browser, no network): real features from user reports.
// 1) Explore on Bing cards: the right search term per card, card reading,
//    worker flow (open card, search, verify);
// 2) Visual Search daily card: detection, camera sample link, worker flow;
// 3) points worth in dollars from the live catalog;
// 4) last run summary with a "not counting" warning;
// 5) Advanced debug line, Simple stays clean;
// 6) version pins.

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

const cssStart = source.indexOf('const CSS = [');
const cssEnd = source.indexOf("].join('\\n');", cssStart);
const css = source.slice(cssStart, cssEnd);

const exploreRules = () => source.match(/const EXPLORE_KEY = 'ra_explore_v1';/)[0] + '\n' + source.match(/const EXPLORE_RULES = \[[\s\S]*?\n    \];/)[0];
const visualConsts = () => source.match(/const VISUAL_KEY = 'ra_visual_v1';/)[0] + '\n' + source.match(/const VISUAL_SAMPLE = '[^']+';/)[0];

const exploreFns = () => new Function(exploreRules() + '\n' + extractFn('exploreQueryFor') + '\nreturn exploreQueryFor;')();

const mkNode = (opts) => ({
  textContent: opts.text || '',
  getAttribute: (k) => {
    if (k === 'href') return opts.href || '';
    if (k === 'aria-label') return opts.label || '';
    if (k === 'aria-disabled') return opts.disabled ? 'true' : null;
    return null;
  },
  closest: (sel) => (opts.inHost && sel === '#ra-host' ? {} : null),
  querySelectorAll: () => (opts.kids || []).map((t) => ({ textContent: t })),
});

const cardFns = () => new Function(exploreRules() + '\n' + extractFn('exploreQueryFor') + '\n' + extractFn('exploreCardInfo') + '\n' + extractFn('exploreCardsFrom')
  + '\nreturn { exploreQueryFor: exploreQueryFor, exploreCardInfo: exploreCardInfo, exploreCardsFrom: exploreCardsFrom };')();

test('2.51.0: Explore on Bing cards map to the right search term', () => {
  const q = exploreFns();
  assert.deepEqual(q('Find your next read', 'Search on Bing for books'), { query: 'book stores near me', key: 'book' });
  assert.deepEqual(q('Get creative', 'Fun art supplies'), { query: 'fun art supplies', key: 'craft' });
  assert.deepEqual(q('Prepare for the weather', 'Weather in your city'), { query: 'weather in new york', key: 'weather' });
  assert.deepEqual(q("What's New?", 'Latest news'), { query: 'latest news', key: 'news' });
  assert.deepEqual(q('Who won?', 'Sports scores'), { query: 'lakers vs celtics', key: 'sports' });
  assert.deepEqual(q('Take off soon', 'Affordable flights'), { query: 'affordable flights to new york', key: 'flight' });
  assert.deepEqual(q('Shine bright', 'Jewelry stores'), { query: 'jewelry stores near me', key: 'jewelry' });
  assert.deepEqual(q('Treat your pet', 'Pet food'), { query: 'pet food', key: 'pet' });
  assert.deepEqual(q('Sleep better', 'Top rated mattresses'), { query: 'top rated mattresses', key: 'sleep' });
  assert.deepEqual(q('Track your delivery', 'UPS tracking'), { query: 'ups tracking', key: 'tracking' });
  assert.equal(q('Mystery card', 'Search on Bing for solar panels').query, 'solar panels', 'description fallback');
  assert.equal(q('Mystery card', 'nothing useful').query, 'Mystery card', 'title fallback');
  assert.equal(q('', '').query, 'bing rewards', 'never empty');
});

test('2.51.0: exploreCardsFrom reads pending cards and skips done, locked and the panel', () => {
  const f = cardFns();
  const nodes = [
    mkNode({ text: 'Find your next read Earn 10 points Pending', href: 'https://www.bing.com/search?q=read&rwAutoFlyout=exb', kids: ['Find your next read', 'Earn 10 points', 'Pending'] }),
    mkNode({ text: 'Get creative 10 pts Pending', href: 'https://www.bing.com/search?q=art&rwAutoFlyout=exb', kids: ['Get creative', '10 pts', 'Pending'] }),
    mkNode({ text: 'Find your next read Completed', href: 'https://www.bing.com/search?q=read&rwAutoFlyout=exb', kids: ['Find your next read', 'Completed'] }),
    mkNode({ text: 'Locked card Locked', href: 'https://www.bing.com/search?q=x&rwAutoFlyout=exb', kids: ['Locked card', 'Locked'] }),
    mkNode({ text: 'Disabled card 10 pts', href: 'https://www.bing.com/search?q=y&rwAutoFlyout=exb', disabled: true, kids: ['Disabled card', '10 pts'] }),
    mkNode({ text: 'Panel link 10 pts', href: 'https://www.bing.com/search?q=z&rwAutoFlyout=exb', inHost: true, kids: ['Panel link', '10 pts'] }),
    mkNode({ text: 'Find your next read 10 pts Pending', href: 'https://www.bing.com/search?q=read2&rwAutoFlyout=exb', kids: ['Find your next read', '10 pts', 'Pending'] })
  ];
  const doc = { querySelectorAll: () => nodes };
  const cards = f.exploreCardsFrom(doc);
  assert.equal(cards.length, 2, 'two pending cards, duplicates and skipped ones removed');
  assert.equal(cards[0].id, 'find-your-next-read');
  assert.equal(cards[0].title, 'Find your next read');
  assert.equal(cards[0].points, 10);
  assert.match(cards[0].href, /rwAutoFlyout=exb/);
  assert.equal(cards[1].id, 'get-creative');
  assert.equal(cards[1].points, 10);
  assert.match(source, /section#exploreonbing a\[href\], a\[href\*="rwAutoFlyout=exb"\], a\[href\*="exploreonbing"\]/);
});

test('2.51.0: tickExplore opens the card, searches the right term and verifies', () => {
  const store = {};
  const loc = { href: 'https://rewards.bing.com/', pathname: '/', assign: (u) => { loc.last = u; } };
  const state = { workTab: true, running: false };
  const stats = { points: 9000, exploreReport: { cards: [] } };
  let nodes = [mkNode({ text: 'Find your next read Earn 10 points Pending', href: 'https://www.bing.com/search?q=read&rwAutoFlyout=exb', kids: ['Find your next read', 'Earn 10 points', 'Pending'] })];
  let dashboard = true;
  let results = false;
  const doc = { querySelectorAll: () => nodes };
  const fn = new Function('state', 'location', 'document', 'stats', 'GM_getValue', 'GM_setValue', 'dailyDayKey', 'dailySetToday', 'dailySetCollect', 'onDashboardPage', 'searchInfo', 'hasResults', 'rewardsBase', 'save', 'render',
    exploreRules() + '\n' + extractFn('exploreQueryFor') + '\n' + extractFn('exploreCardInfo') + '\n' + extractFn('exploreCardsFrom') + '\n' + extractFn('readExplore') + '\n' + extractFn('writeExplore') + '\n' + extractFn('exploreTodo') + '\n' + extractFn('dailySetResting') + '\n' + extractFn('exploreHome') + '\n' + extractFn('tickExplore')
    + '\nreturn { tickExplore: tickExplore, readExplore: readExplore };'
  )(state, loc, doc, stats, (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, () => '2026-12-22', () => ({ finished: true, giveUpAt: 0, current: null }), () => [], () => dashboard, () => (results ? { q: 'book stores near me' } : null), () => results, () => 'https://rewards.bing.com', () => {}, () => {});

  assert.equal(fn.tickExplore(1000), true, 'starts the first pending card');
  assert.equal(loc.last, 'https://www.bing.com/search?q=read&rwAutoFlyout=exb', 'opens the card to activate it');
  let ex = fn.readExplore();
  assert.equal(ex.current.stage, 'open');
  assert.equal(ex.current.query, 'book stores near me', 'the mapped term is saved');
  assert.equal(fn.tickExplore(2000), true, 'waits on the card page');
  assert.equal(loc.last, 'https://www.bing.com/search?q=read&rwAutoFlyout=exb', 'no second navigation while waiting');
  assert.equal(fn.tickExplore(5000), true, 'searches the mapped term');
  assert.equal(loc.last, 'https://www.bing.com/search?q=book%20stores%20near%20me&form=QBLH');
  ex = fn.readExplore();
  assert.equal(ex.current.stage, 'search');
  assert.equal(fn.tickExplore(6000), true, 'waits for results');
  results = true;
  assert.equal(fn.tickExplore(7000), true, 'results are in but the search page still reports');
  assert.equal(loc.last, 'https://www.bing.com/search?q=book%20stores%20near%20me&form=QBLH', 'no early leave from the search page');
  assert.equal(fn.tickExplore(9000), true, 'after 3.5 s: go back to the dashboard');
  assert.equal(loc.last, 'https://rewards.bing.com/earn?ra=work');
  ex = fn.readExplore();
  assert.equal(ex.current.stage, 'verify');
  dashboard = true;
  assert.equal(fn.tickExplore(10000), true, 'waits on the dashboard');
  nodes = [];
  assert.equal(fn.tickExplore(15000), true, 'cards not painted yet: waits, never marks done');
  ex = fn.readExplore();
  assert.equal(ex.current.stage, 'verify');
  assert.deepEqual(ex.done, []);
  nodes = [mkNode({ text: 'Find your next read Completed', href: 'https://www.bing.com/search?q=read&rwAutoFlyout=exb', kids: ['Find your next read', 'Completed'] })];
  assert.equal(fn.tickExplore(15500), true, 'card is gone from the painted list: done');
  ex = fn.readExplore();
  assert.equal(ex.current, null);
  assert.deepEqual(ex.done, ['find-your-next-read']);
  assert.deepEqual(ex.tried, []);
  assert.equal(fn.tickExplore(16000), false, 'nothing left to do');
});

test('2.51.0: tickExplore marks a card tried when nothing moved, and waits for the Daily set', () => {
  const store = {};
  const loc = { href: 'https://rewards.bing.com/', pathname: '/', assign: (u) => { loc.last = u; } };
  const state = { workTab: true, running: false };
  const stats = { points: 9000, exploreReport: { cards: [] } };
  const nodes = [mkNode({ text: 'Get creative 10 pts Pending', href: 'https://www.bing.com/search?q=art&rwAutoFlyout=exb', kids: ['Get creative', '10 pts', 'Pending'] })];
  const doc = { querySelectorAll: () => nodes };
  let resting = false;
  const fn = new Function('state', 'location', 'document', 'stats', 'GM_getValue', 'GM_setValue', 'dailyDayKey', 'dailySetToday', 'dailySetCollect', 'onDashboardPage', 'searchInfo', 'hasResults', 'rewardsBase', 'save', 'render',
    exploreRules() + '\n' + extractFn('exploreQueryFor') + '\n' + extractFn('exploreCardInfo') + '\n' + extractFn('exploreCardsFrom') + '\n' + extractFn('readExplore') + '\n' + extractFn('writeExplore') + '\n' + extractFn('exploreTodo') + '\n' + extractFn('dailySetResting') + '\n' + extractFn('exploreHome') + '\n' + extractFn('tickExplore')
    + '\nreturn { tickExplore: tickExplore, readExplore: readExplore, writeExplore: writeExplore };'
  )(state, loc, doc, stats, (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, () => '2026-12-22', () => ({ finished: resting, giveUpAt: 0, current: null }), () => (resting ? [] : [{ id: 'poll' }]), () => true, () => null, () => false, () => 'https://rewards.bing.com', () => {}, () => {});

  assert.equal(fn.tickExplore(1000), false, 'Daily set first: no Explore card while the set is pending');
  resting = true;
  assert.equal(fn.tickExplore(2000), true, 'set done: start the card');
  fn.writeExplore({ day: '2026-12-22', done: [], tried: [], current: { id: 'get-creative', title: 'Get creative', query: 'fun art supplies', href: 'https://www.bing.com/search?q=art&rwAutoFlyout=exb', at: 2000, stage: 'verify', beforePoints: 9000 } });
  assert.equal(fn.tickExplore(3000), true, 'waits before checking');
  assert.equal(fn.tickExplore(9000), true, 'card still pending and points unchanged: tried');
  const ex = fn.readExplore();
  assert.equal(ex.current, null);
  assert.deepEqual(ex.tried, ['get-creative']);
  assert.deepEqual(ex.done, []);
  assert.equal(fn.tickExplore(10000), false, 'a tried card is not opened again today');
});

test('2.51.0: Visual Search is detected and the camera sample link is built', () => {
  assert.match(source, /\{ id: 'visual-search', title: 'Visual Search', re: \/visual search\/i \}/);
  const defs = source.match(/const GOAL_DEFS = \[[\s\S]*?\];/)[0];
  const goals = new Function(defs + '\n' + extractFn('goalStatusOf') + '\n' + extractFn('goalFromCardText') + '\n' + extractFn('parseGoalsFromText')
    + '\nreturn { parseGoalsFromText: parseGoalsFromText };')();
  const list = goals.parseGoalsFromText('Visual Search 0/1 0% pending\nVisual Search 5 pts pending');
  assert.equal(list.length, 1, 'one Visual Search goal');
  assert.equal(list[0].id, 'visual-search');
  assert.equal(list[0].status, 'pending');

  const f = new Function(visualConsts() + '\n' + extractFn('visualSearchPending') + '\n' + extractFn('visualSearchUrlFrom') + '\nreturn { visualSearchPending: visualSearchPending, visualSearchUrlFrom: visualSearchUrlFrom };')();
  assert.equal(f.visualSearchPending({ goals: [{ id: 'visual-search', status: 'pending' }] }), true);
  assert.equal(f.visualSearchPending({ goals: [{ id: 'visual-search', status: 'done' }] }), false);
  assert.equal(f.visualSearchPending({ goals: [{ id: 'visual-search', status: 'pending', progress: { done: 1, max: 1 } }] }), false);
  assert.equal(f.visualSearchPending({ goals: [{ id: 'explore-bing', status: 'pending' }] }), false);
  const link = {
    getAttribute: (k) => (k === 'data-baseurl' ? '/images/search?&amp;view=detailv2&amp;iss=%SBIPAGENAME%&amp;FORM=%FORMCODE%&amp;rtpu=%REDIRECTURL%&amp;sbisrc=%SOURCE%&amp;q=%IMAGEURL%&amp;idpbck=1' : null),
    querySelector: () => ({ getAttribute: (k) => (k === 'sbi-hi-src' ? 'https://r.bing.com/rp/sample.jpg' : null) })
  };
  const doc = { querySelector: (sel) => (sel === '.vs_sample_img_link[data-baseurl], a.vs_sample_img_link' ? link : null) };
  const url = f.visualSearchUrlFrom(doc);
  assert.match(url, /^https:\/\/www\.bing\.com\/images\/search\?/);
  assert.match(url, /iss=SBI/);
  assert.match(url, /FORM=SBICAM/);
  assert.match(url, /sbisrc=ImgDropper/);
  assert.match(url, /q=https%3A%2F%2Fr\.bing\.com%2Frp%2Fsample\.jpg/);
  assert.doesNotMatch(url, /%[A-Z]+%/);
  const fallback = f.visualSearchUrlFrom({ querySelector: () => null });
  assert.match(fallback, /q=https%3A%2F%2Fr\.bing\.com%2Frp%2Fhx-eea1zqtCz4K0bW2uH_oN7Fs4\.jpg/);
});

test('2.51.0: tickVisual opens the camera page, the sample link and verifies', () => {
  const store = {};
  const loc = { href: 'https://rewards.bing.com/', pathname: '/', assign: (u) => { loc.last = u; } };
  const state = { workTab: true, running: false };
  const stats = { points: 9000, goals: [{ id: 'visual-search', title: 'Visual Search', status: 'pending' }] };
  const link = {
    getAttribute: (k) => (k === 'data-baseurl' ? '/images/search?&amp;view=detailv2&amp;iss=%SBIPAGENAME%&amp;FORM=%FORMCODE%&amp;rtpu=%REDIRECTURL%&amp;sbisrc=%SOURCE%&amp;q=%IMAGEURL%&amp;idpbck=1' : null),
    querySelector: () => ({ getAttribute: () => 'https://r.bing.com/rp/sample.jpg' })
  };
  let hasSample = false;
  const doc = {
    querySelector: (sel) => {
      if (sel === '.vs_sample_img_link') return hasSample ? link : null;
      if (sel === '.vs_sample_img_link[data-baseurl], a.vs_sample_img_link') return hasSample ? link : null;
      return null;
    }
  };
  const fn = new Function('state', 'location', 'document', 'stats', 'GM_getValue', 'GM_setValue', 'dailyDayKey', 'dailySetToday', 'dailySetCollect', 'onDashboardPage', 'rewardsBase', 'save', 'render',
    visualConsts() + '\n' + extractFn('visualSearchPending') + '\n' + extractFn('visualSearchUrlFrom') + '\n' + extractFn('readVisual') + '\n' + extractFn('writeVisual') + '\n' + extractFn('dailySetResting') + '\n' + extractFn('tickVisual')
    + '\nreturn { tickVisual: tickVisual, readVisual: readVisual };'
  )(state, loc, doc, stats, (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, () => '2026-12-22', () => ({ finished: true, giveUpAt: 0, current: null }), () => [], () => loc.pathname === '/', () => 'https://rewards.bing.com', () => {}, () => {});

  assert.equal(fn.tickVisual(1000), true, 'starts on the dashboard');
  assert.equal(loc.last, 'https://www.bing.com/camera');
  assert.equal(fn.readVisual().stage, 'camera');
  loc.pathname = '/camera';
  assert.equal(fn.tickVisual(2000), true, 'camera page: wait for the samples');
  assert.equal(loc.last, 'https://www.bing.com/camera');
  hasSample = true;
  assert.equal(fn.tickVisual(4000), true, 'sample found: open the visual search link');
  assert.match(loc.last, /^https:\/\/www\.bing\.com\/images\/search\?.*iss=SBI.*q=https%3A%2F%2Fr\.bing\.com%2Frp%2Fsample\.jpg/);
  assert.equal(fn.readVisual().stage, 'result');
  assert.equal(fn.tickVisual(5000), true, 'wait on the result page');
  assert.equal(fn.tickVisual(11000), true, 'result page done: go back to the dashboard');
  assert.equal(loc.last, 'https://rewards.bing.com/?ra=work');
  assert.equal(fn.readVisual().stage, 'verify');
  loc.pathname = '/';
  assert.equal(fn.tickVisual(12000), true, 'wait before checking');
  stats.goals = [{ id: 'visual-search', title: 'Visual Search', status: 'done' }];
  assert.equal(fn.tickVisual(18000), true, 'stale numbers: waits, never marks done without proof');
  assert.equal(fn.readVisual().done, false);
  stats.at = 17000;
  assert.equal(fn.tickVisual(18500), true, 'fresh numbers say done: mark it');
  const v = fn.readVisual();
  assert.equal(v.done, true);
  assert.equal(v.stage, '');
  assert.equal(fn.tickVisual(19000), false, 'done for today');
});

test('2.51.0: points worth in dollars come from the live catalog', () => {
  const f = new Function(extractFn('catalogDollarRate') + '\n' + extractFn('worthText') + '\nreturn { catalogDollarRate: catalogDollarRate, worthText: worthText };')();
  const rate = f.catalogDollarRate([
    { title: '1 month Game Pass Ultimate', points: 15000 },
    { title: '$5 gift card', points: 6500 },
    { title: '$10 gift card', points: 13000 },
    { title: 'Xbox gift card $5', points: 5500 }
  ]);
  assert.equal(rate.perDollar, 1100, 'the cheapest dollar reward gives the best rate');
  assert.equal(rate.symbol, '$');
  assert.equal(f.worthText(9346, rate), '\u2248 $8.50');
  assert.equal(f.worthText(0, rate), '\u2248 $0.00');
  assert.equal(f.worthText(null, rate), '');
  assert.equal(f.worthText(1000, null), '');
  const gbp = f.catalogDollarRate([{ title: '\u00a35 gift card', points: 6500 }]);
  assert.equal(gbp.symbol, '\u00a3');
  assert.equal(f.worthText(6500, gbp), '\u2248 \u00a35.00');
  const usd = f.catalogDollarRate([{ title: '5 USD gift card', points: 6500 }]);
  assert.equal(usd.perDollar, 1300);
  assert.equal(f.catalogDollarRate([{ title: 'Sweepstakes entry', points: 500 }]), null, 'no dollar reward: no rate');
  assert.match(source, /if \(refs\.goalWorth\) \{/);
  assert.match(source, /bits\.push\(fmtPts\(stats\.points\) \+ ' pts ' \+ worthText\(stats\.points, rate\)\);/);
  assert.match(source, /bits\.push\('goal ' \+ worthText\(goalPointsLive\(goal\), rate\)\);/);
});

test('2.51.0: last run summary shows earned points and warns when nothing counted', () => {
  const f = new Function('fmtPts', extractFn('fmtMin') + '\n' + extractFn('lastRunInfo') + '\nreturn { fmtMin: fmtMin, lastRunInfo: lastRunInfo };')((n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  assert.equal(f.fmtMin(0), '1 min');
  assert.equal(f.fmtMin(6 * 60000), '6 min');
  assert.equal(f.lastRunInfo({}, '2026-12-22'), null);
  const ok = f.lastRunInfo({ '2026-12-22': { done: 20, planned: 20, earned: 60, ms: 6 * 60000 } }, '2026-12-22');
  assert.equal(ok.text, 'last run: 20 searches \u00b7 +60 pts \u00b7 6 min');
  assert.equal(ok.warn, false);
  const zero = f.lastRunInfo({ '2026-12-22': { done: 20, planned: 20, earned: 0, ms: 300000 } }, '2026-12-22');
  assert.equal(zero.text, 'last run: 20 searches \u00b7 +0 pts \u2014 searches may not be counting');
  assert.equal(zero.warn, true);
  const old = f.lastRunInfo({ '2026-12-21': { done: 1, planned: 1, earned: 5, ms: 60000 } }, '2026-12-22');
  assert.equal(old.text, 'last run (12-21): 1 search \u00b7 +5 pts \u00b7 1 min');
  assert.equal(f.lastRunInfo({ '2026-12-22': { done: 0, planned: 0 } }, '2026-12-22'), null);

  const runs = {};
  const recordRun = new Function('readRuns', 'writeRuns', 'todayKey', 'paintWeek', extractFn('recordRun') + '\nreturn recordRun;')(() => runs, (r) => { const copy = JSON.parse(JSON.stringify(r)); Object.keys(runs).forEach((k) => delete runs[k]); Object.assign(runs, copy); }, () => '2026-12-22', () => {});
  recordRun(20, 20, { earned: 60, ms: 360000, at: 123 });
  assert.deepEqual(runs['2026-12-22'], { done: 20, planned: 20, earned: 60, ms: 360000, at: 123, last: { done: 20, earned: 60, ms: 360000, at: 123 } });
  recordRun(5, 5);
  assert.equal(runs['2026-12-22'].earned, 60, 'a later plain record keeps the earned value');
  assert.equal(runs['2026-12-22'].done, 20, 'done never goes down');
  assert.equal(runs['2026-12-22'].last.done, 5, '2.54.0: the last run keeps its own count');
  assert.equal(f.lastRunInfo(runs, '2026-12-22').text, 'last run: 5 searches', '2.54.0: the last-run line uses the last run, not the day max');

  const runExtra = new Function('state', 'stats', extractFn('runExtra') + '\nreturn runExtra;');
  const ex = runExtra({ runStartPoints: 9000, runStartedAt: 1000 }, { points: 9060 })(Date.now());
  assert.equal(ex.earned, 60);
  assert.equal(runExtra({ runStartPoints: 9000, runStartedAt: 1000 }, { points: 8900 })(Date.now()).earned, null, 'a redemption is not a negative earn');
  assert.equal(runExtra({ runStartPoints: 0, runStartedAt: 1000 }, { points: 9060 })(Date.now()).earned, null, 'unknown start: no earn');
  assert.match(source, /state\.runStartPoints = stats\.points != null \? Number\(stats\.points\) : 0;/);
  assert.match(source, /recordRun\(totalDone\(\), totalPlanned\(\), runExtra\(\)\);/);
  assert.match(source, /if \(refs\.lastRun\) \{/);
  assert.match(source, /refs\.lastRun\.setAttribute\('data-warn', info\.warn \? 'true' : 'false'\);/);
});

test('2.51.0: Advanced shows the debug line, Simple stays clean', () => {
  assert.match(source, /const debugLine = el\('div', \{ class: 'debugline', hidden: true, text: '' \}\);/);
  assert.match(source, /autoDay, tabTitleBtn, quietBtn, quietWin, weekendBtn, pauseUntil, snoozeBtn, snoozeWin, copySettingsBtn, pasteSettingsBtn, resetSettingsBtn, debugLine, changelog, foot\);/);
  assert.match(source, /function paintDebug\(\) \{/);
  assert.match(source, /refs\.debugLine\.textContent = 'debug \\u00b7 ' \+ bits\.join\(' \\u00b7 '\);/);
  assert.match(source, /bits\.push\('retries ' \+ \(Number\(state\.recovered\) \|\| 0\)\);/);
  assert.match(source, /bits\.push\('fail streak ' \+ \(Number\(state\.failStreak\) \|\| 0\)\);/);
  assert.match(source, /bits\.push\('auto runs ' \+ \(Number\(state\.autoRuns\) \|\| 0\) \+ '\/6'\);/);
  assert.match(source, /paintReset\(\);\s*paintDebug\(\);/);
  assert.match(css, /\.debugline\{margin:8px 14px 0;padding:6px 9px;border-radius:10px;border:1px dashed var\(--line\);/);
  assert.match(css, /\.card\[data-ui="simple"\] \.section-label,\.card\[data-ui="simple"\] \.grid,\.card\[data-ui="simple"\] \.autoday,\.card\[data-ui="simple"\] \.socials,\.card\[data-ui="simple"\] \.debugline\{display:none\}/);
  assert.match(css, /\.card\[data-ui="advanced"\] \.modes,\.card\[data-ui="advanced"\] \.phases,\.card\[data-ui="advanced"\] \.grid,\.card\[data-ui="advanced"\] \.autoday,\.card\[data-ui="advanced"\] \.debugline\{animation:ra-reveal \.16s ease both\}/);
  assert.match(source, /const UI_MODE_KEY = 'ra_ui_mode_v1';/);
  assert.match(source, /refs\.uiBtn\.textContent = uiMode === 'simple' \? 'advanced' : 'simple';/);
  assert.match(source, /uiMode = String\(GM_getValue\(UI_MODE_KEY, 'simple'\)\) === 'advanced' \? 'advanced' : 'simple';/);
  assert.match(source, /GM_setValue\(UI_MODE_KEY, uiMode\);/);
});

test('2.51.0: Explore and Visual Search are wired into the worker and the panel', () => {
  assert.match(source, /if \(typeof maybeExploreCards === 'function'\) maybeExploreCards\(now\);/);
  assert.match(source, /if \(typeof maybeVisualSearch === 'function'\) maybeVisualSearch\(now\);/);
  assert.match(source, /if \(state\.workTab && !state\.running && typeof tickExplore === 'function' && tickExplore\(now\)\) \{ render\(\); return; \}/);
  assert.match(source, /if \(state\.workTab && !state\.running && typeof tickVisual === 'function' && tickVisual\(now\)\) \{ render\(\); return; \}/);
  assert.match(source, /const exOpen = !\(typeof state !== 'undefined' && state\.quickOnly\) && !!\(exNow && \(exNow\.current \|\| \(dailySetResting\(now\) && onDashboardPage\(document\) && exploreTodo\(document\)\.todo\.length\)\)\);/);
  assert.match(source, /const vOpen = !\(typeof state !== 'undefined' && state\.quickOnly\) && !!\(vNow && vNow\.stage && !vNow\.done && !vNow\.tried\);/);
  assert.match(source, /const goalWorth = el\('div', \{ class: 'goal-worth', hidden: true, text: '' \}\);/);
  assert.match(source, /goalRail, goalChart, goalText, goalWorth, liveNode, liveMoreNode, goalClaim, goalRetry, goalDrop, goalForm\);/);
  assert.match(source, /const lastRun = el\('div', \{ class: 'lastrun', hidden: true, text: '' \}\);/);
  assert.match(source, /el\('div', \{ class: 'today-head' \}, el\('div', \{ class: 'today-top' \}, todayTitle, goalsBtn\), planLine\), todayMeta, lastRun, streakRow, dailyItems, goalItems, goalNews\);/);
  assert.match(css, /\.goal-worth\{margin-top:4px;font-size:11\.5px;font-weight:700;color:var\(--dim\);line-height:1\.4\}/);
  assert.match(css, /\.lastrun\{margin-top:5px;font-size:11\.5px;font-weight:700;color:var\(--dim\);line-height:1\.4\}/);
  assert.match(css, /\.lastrun\[data-warn="true"\]\{color:var\(--warn\)\}/);
  assert.match(source, /const EXPLORE_KEY = 'ra_explore_v1';/);
  assert.match(source, /const VISUAL_KEY = 'ra_visual_v1';/);
});

test('2.51.0: version pins', () => {
  assert.match(source, /@version\s+3\.46\.0/);
  assert.match(source, /const VERSION = '3\.46\.0';/);
  assert.match(source, /runStartPoints: 0,\s*\/\/ 2\.51\.0/);
});

// ---- 2.51.0: real-site fixes for the 2026-11 Rewards redesign --------------

test('2.51.0: parseDailySetRsc reads the 2026-11 dailySetItems payload and serverActionResult reads the answer', () => {
  const f = new Function(extractFn('parseDailySetRsc') + '\n' + extractFn('serverActionResult') + '\nreturn { parseDailySetRsc: parseDailySetRsc, serverActionResult: serverActionResult };')();
  const payload = JSON.stringify({
    dailySetItems: [
      { offerId: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_WrappedQuiz', hash: 'a'.repeat(64), title: 'Wrapped quiz', points: 30, isCompleted: false },
      { offerId: 'Gamification_Sapphire_DailyCheckIn', hash: 'b'.repeat(64), title: 'Test your smarts', points: 10, isCompleted: true }
    ]
  });
  const html = 'self.__next_f.push([1,' + JSON.stringify(payload) + '])';
  const items = f.parseDailySetRsc(html);
  assert.equal(items.length, 2);
  assert.equal(items[0].offerId, 'ENstar_Rewards_DailyGlobalOffer_Evergreen_WrappedQuiz');
  assert.equal(items[0].title, 'Wrapped quiz');
  assert.equal(items[0].points, 30);
  assert.equal(items[0].isCompleted, false);
  assert.equal(items[1].isCompleted, true);
  const plain = f.parseDailySetRsc('{"dailySetPromotions":{"12/22/2026":[{"offerId":"X_1","hash":"' + 'c'.repeat(64) + '","isCompleted":false}]}}');
  assert.equal(plain.length, 1);
  assert.equal(plain[0].offerId, 'X_1');
  assert.equal(f.parseDailySetRsc('').length, 0);
  assert.equal(f.serverActionResult('0:{"a":"$@1"}\n1:true\n'), true);
  assert.equal(f.serverActionResult('0:{"a":"$@1"}\n1:false\n'), false);
  assert.equal(f.serverActionResult('1:true\n'), true);
  assert.equal(f.serverActionResult('0:{"a":"$@1"}\n1:E{"digest":"x"}\n'), false);
  assert.equal(f.serverActionResult('not a result'), null);
  assert.equal(f.serverActionResult('{"success":true}'), true);
});

test('2.51.0: reportDailyCardAction sends isPromotional and tries /dashboard then /earn', async () => {
  const code = [
    'let reportActionStale = false;',
    extractFn('actionStaleResponse'),
    extractFn('serverActionResult'),
    extractFn('reportDailyCardAction'),
    'return { report: reportDailyCardAction, stale: () => reportActionStale };'
  ].join('\n');
  const fns = new Function(code)();
  const calls = [];
  const win = {
    location: { origin: 'https://rewards.bing.com' },
    fetch: async (url, opts) => {
      calls.push({ url: url, body: opts.body, headers: opts.headers });
      if (url.endsWith('/dashboard')) return { ok: false, status: 500, text: async () => 'gateway' };
      return { ok: true, status: 200, text: async () => '0:{"a":"$@1"}\n1:true\n' };
    }
  };
  assert.equal(await fns.report(win, { offerId: 'X', hash: 'h' }, 'act'), true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://rewards.bing.com/dashboard');
  assert.equal(calls[1].url, 'https://rewards.bing.com/earn');
  const body = JSON.parse(calls[0].body);
  assert.equal(body[0], 'h');
  assert.equal(body[1], 11);
  assert.equal(body[2].offerid, 'X');
  assert.equal(body[2].isPromotional, '$undefined');
  assert.equal(calls[0].headers['Next-Action'], 'act');
});

test('2.51.0: RSC points counters and points-per-search drive the searches left', () => {
  const pc = new Function(extractFn('parsePointsCounters') + '\nreturn parsePointsCounters;')();
  const payload = JSON.stringify({ pointsCounters: { pc: { max: 30, progress: 20 }, mobile: { max: 0, progress: 0 }, dailyOffer: 10, totalPoints: 9346 }, balance: 9346, combinedSearch: { progress: 20, max: 90 }, pointsPerSearch: 5 });
  const html = 'self.__next_f.push([1,' + JSON.stringify(payload) + '])';
  const out = pc(html);
  assert.equal(out.desktop, 20);
  assert.equal(out.desktopMax, 30);
  assert.equal(out.mobile, 0);
  assert.equal(out.mobileMax, 0);
  assert.equal(out.points, 9346);
  assert.equal(out.searches, 20);
  assert.equal(out.searchesMax, 90);
  assert.equal(out.pointsPerSearch, 5);
  assert.deepEqual(pc(''), {});

  const text = new Function('toInt', extractFn('parseRewardsText') + '\nreturn parseRewardsText;')((v) => { const n = parseInt(String(v).replace(/[^\d-]/g, ''), 10); return Number.isFinite(n) ? n : null; });
  const p = text('Desktop 20/30\nMobile 0/0\nEarn 5 points per search');
  assert.equal(p.pointsPerSearch, 5);

  const f = new Function('POINTS_PER_SEARCH', extractFn('pointsPerSearchOf') + '\n' + extractFn('searchesLeft') + '\nreturn { searchesLeft: searchesLeft, pointsPerSearchOf: pointsPerSearchOf };')(5);
  assert.equal(f.searchesLeft({ desktop: 20, desktopMax: 30 }), 2);
  assert.equal(f.searchesLeft({ desktop: 20, desktopMax: 30, pointsPerSearch: 10 }), 1);
  assert.equal(f.pointsPerSearchOf({}), 5);

  const live = new Function('SOFT_DAILY_CAP', 'searchesLeft', 'goalsForDisplay', 'dayWorkLeft', 'pointsPerSearchOf', extractFn('livePlanFromStats') + '\nreturn livePlanFromStats;')(20, f.searchesLeft, () => [], () => ({ any: true }), f.pointsPerSearchOf);
  const l = live({ at: 1000, points: 9000, signedIn: true, desktop: 20, desktopMax: 30, mobile: 0, mobileMax: 0 });
  assert.equal(l.left, 2);
  assert.equal(l.desktopLeft, 2, '10 points left = 2 searches, not 10');
});

test('2.51.0: reportSearchCredit posts ncheader and reportActivity with the page IG', () => {
  const mk = (html) => new Function('document', extractFn('searchIgFrom') + '\nreturn searchIgFrom;')({ documentElement: { innerHTML: html } });
  assert.equal(mk('<script>var _G={IG:"ABC123DEF456"};</script>')(null), 'ABC123DEF456');
  assert.equal(mk('no ig here')({ documentElement: { innerHTML: 'no ig here' } }), '');
  assert.equal(mk('no ig here')(null), '', 'null doc falls back to the page document');
  const calls = [];
  const win = { fetch: (url, opts) => { calls.push({ url: url, opts: opts }); return Promise.resolve({ ok: true }); } };
  const report = new Function('window', 'let searchCreditAt = 0; let searchCreditQ = "";\n' + extractFn('searchIgFrom') + '\n' + extractFn('reportSearchCredit') + '\nreturn reportSearchCredit;')(win);
  const doc = { documentElement: { innerHTML: 'IG:"IG12345678"' } };
  report(win, doc, 'weather today');
  assert.equal(calls.length, 2);
  // 2.52.0: same shape as the real Bing results page (ver 78994489, IID 5050
  // and 5060, body wb=1, ra=work and the search URL in the report body).
  assert.match(calls[0].url, /\/rewardsapp\/ncheader\?ver=78994489&IID=SERP\.5050&IG=IG12345678&ajaxreq=1$/);
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.body, 'wb=1');
  assert.match(calls[1].url, /\/rewardsapp\/reportActivity\?IG=IG12345678&IID=SERP\.5060&q=weather%20today&form=QBLH&ra=work&ajaxreq=$/);
  assert.equal(calls[1].opts.body, 'url=https%3A%2F%2Fwww.bing.com%2Fsearch%3Fq%3Dweather%2520today%26form%3DQBLH%26ra%3Dwork');
  report(win, doc, 'weather today');
  assert.equal(calls.length, 2, 'same query within 15 s is not sent twice');
  report(win, { documentElement: { innerHTML: 'no ig' } }, 'other query');
  assert.equal(calls.length, 2, 'no IG: nothing sent');
});

test('2.51.0: new /earn Daily set cards are read from links and from the RSC payload', () => {
  const f = new Function(extractFn('dailySetTitleOf') + '\n' + extractFn('dailySetSlug') + '\n' + extractFn('inDailySetBox') + '\n' + extractFn('dailySetCardsFromLinks') + '\nreturn { dailySetTitleOf: dailySetTitleOf, dailySetCardsFromLinks: dailySetCardsFromLinks };')();
  assert.deepEqual(f.dailySetTitleOf('Wrapped quiz 30 pts pending'), { id: 'wrapped-quiz', title: 'Wrapped quiz', points: 30 });
  assert.deepEqual(f.dailySetTitleOf('Test your smarts 10 pts pending'), { id: 'test-your-smarts', title: 'Test your smarts', points: 10 });
  assert.deepEqual(f.dailySetTitleOf('Warpspeed quiz 3 answers 30 pts done'), { id: 'warpspeed-quiz', title: 'Warpspeed quiz', points: 30 });
  assert.equal(f.dailySetTitleOf('Your holiday movie night 0/5 0% pending'), null, 'a punch card is not a Daily set card');
  const mk = (title, href) => ({ textContent: title, getAttribute: (k) => (k === 'href' ? href : null), closest: () => null });
  const links = [mk('Wrapped quiz 30 pts', '/earn/quiz/wrapped'), mk('Test your smarts 10 pts', '/earn/quiz/smarts')];
  const doc = { querySelectorAll: (sel) => (/^section#dailyset/.test(sel) ? [] : links) };
  const cards = f.dailySetCardsFromLinks(doc);
  assert.equal(cards.length, 2);
  assert.deepEqual(cards.map((c) => c.id), ['wrapped-quiz', 'test-your-smarts']);
  assert.equal(cards[0].href, '/earn/quiz/wrapped');

  const rsc = new Function('rscDaily', 'dailyDayKey', 'dailySetSlug', extractFn('rscDailyCards') + '\nreturn rscDailyCards;')({ at: 1, day: '2026-12-22', items: [{ offerId: 'ENstar_WrappedQuiz', title: 'Wrapped quiz', points: 30, isCompleted: false }] }, () => '2026-12-22', (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'));
  const anchors = [{ textContent: 'Wrapped quiz 30 pts', getAttribute: () => '/earn/quiz/wrapped', closest: () => null }];
  const rc = rsc({ querySelectorAll: () => anchors });
  assert.equal(rc.length, 1);
  assert.equal(rc[0].id, 'enstar-wrappedquiz');
  assert.equal(rc[0].title, 'Wrapped quiz');
  assert.equal(rc[0].href, '/earn/quiz/wrapped');
  assert.equal(rsc({ querySelectorAll: () => [] })[0].href, '', 'no link: card still listed');
});

test('2.51.0: More activities and punch cards come from the RSC offers when the API is gone', () => {
  const f = new Function(extractFn('bonusOffersFromRsc') + '\n' + extractFn('punchStem') + '\n' + extractFn('punchCardsFromOffers') + '\nreturn { bonusOffersFromRsc: bonusOffersFromRsc, punchCardsFromOffers: punchCardsFromOffers };')();
  const offers = [
    { offerId: 'ENUS_pcparent_holiday_movie', hash: 'a'.repeat(64), title: 'Your holiday movie night', points: 500, progress: 0, promotionType: 'punchcard', isCompleted: false },
    { offerId: 'ENUS_pcchild_holiday_movie_1', hash: 'b'.repeat(64), title: 'Watch a movie', points: 100, promotionType: 'urlreward', isCompleted: false },
    { offerId: 'ENUS_MoreActivity_Quiz', hash: 'c'.repeat(64), title: 'Fun quiz', points: 10, promotionType: 'urlreward', isCompleted: false },
    { offerId: 'Gamification_DailySet_20261222_Child1', hash: 'd'.repeat(64), title: 'Daily poll', points: 10, promotionType: 'urlreward', isCompleted: false }
  ];
  const bonus = f.bonusOffersFromRsc(offers);
  assert.equal(bonus.length, 4);
  const punch = f.punchCardsFromOffers(offers);
  assert.equal(punch.length, 1);
  assert.equal(punch[0].offerId, 'ENUS_pcparent_holiday_movie');
  assert.equal(punch[0].points, 500);
  assert.equal(punch[0].children.length, 1);
  assert.equal(punch[0].children[0].offerId, 'ENUS_pcchild_holiday_movie_1');
  assert.match(source, /if \(!apiList\) \{/);
  assert.match(source, /if \(!cardList\) \{/);
  assert.match(source, /apiList = bonusOffersFromRsc\(offers\);/);
  assert.match(source, /cardList = mergePunchCards\(punchCardsFromOffers\(offers\), quests\);/);
});

test('2.51.0: the /earn page counts as the dashboard', () => {
  const make = (pathname) => new Function('onRewardsHost', 'location', 'document', extractFn('onDashboardPage') + '\nreturn onDashboardPage;')(() => true, { pathname: pathname }, { querySelector: () => null });
  assert.equal(make('/earn')({ querySelector: () => null }), true);
  assert.equal(make('/dashboard')({ querySelector: () => null }), true);
  assert.equal(make('/redeem')({ querySelector: () => null }), false);
});
