'use strict';

// 2.85.0 checks (no browser, no network):
// 1) lifetimeFromRsc reads lifetimeEarn from the page RSC payload, and
//    readRewardsFromPage uses it when the page text has no "Lifetime points"
//    label (the dashboard shows badge lines now, and the flight XHR can fail);
// 2) flyoutCheckIn marks the partners with streakEnabled false (Outlook,
//    Visual Search) as not offered, and goalsForDisplay skips them so every
//    page shows the same streaks (Edge stays off);
// 3) dapiReadOffer finds the read-to-earn offer by name when the market id
//    changes (readarticle / msnreadearn);
// 4) version pins and wiring.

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

const goalsFn = () => new Function(extractFn('goalsForDisplay') + '\nreturn goalsForDisplay;')();

const rscHtml = (payload) => '<html><body><script>self.__next_f=self.__next_f||[];self.__next_f.push([1,' + JSON.stringify(payload) + '])</script></body></html>';

test('2.85.0: lifetimeFromRsc reads lifetimeEarn from the page RSC payload', () => {
  const lifetimeFromRsc = new Function(extractFn('flightText') + '\n' + extractFn('lifetimeFromRsc') + '\nreturn lifetimeFromRsc;')();
  assert.equal(lifetimeFromRsc(rscHtml('{"lifetimeEarn":99208,"availablePoints":11458}')), 99208, 'the RSC lifetimeEarn is read');
  assert.equal(lifetimeFromRsc(rscHtml('{"levelInfo":{"lifetimeEarn":1234}}')), 1234, 'a nested lifetimeEarn is read');
  assert.equal(lifetimeFromRsc(rscHtml('{"availablePoints":11458}')), null, 'no lifetimeEarn: null');
  assert.equal(lifetimeFromRsc('<html><body>no rsc here</body></html>'), null, 'no RSC: null');
  assert.equal(lifetimeFromRsc(''), null);
  assert.equal(lifetimeFromRsc(null), null);
  assert.equal(lifetimeFromRsc('{"lifetimeEarn": 777}'), 777, 'plain JSON text works too');
});

test('2.85.0: readRewardsFromPage reads lifetime from the page RSC when the text has none', () => {
  const code = [
    'const onRewardsHost = () => true;',
    'const location = { hostname: "rewards.bing.com" };',
    'const document = deps.doc;',
    'const parseRewardsText = deps.parse;',
    'const toInt = (t) => { const n = parseInt(String(t == null ? "" : t).replace(/,/g, ""), 10); return Number.isFinite(n) ? n : null; };',
    'const readPointsByLabel = () => null;',
    'const LBL_AVAILABLE = "available"; const LBL_TODAY = "today";',
    'const readSearchCounter = () => null;',
    'const parsePointsCounters = () => ({});',
    extractFn('flightText'),
    extractFn('lifetimeFromRsc'),
    'const parseStreaksRsc = () => [];',
    'const readOffers = () => null;',
    'const readGoalsFromPage = () => [];',
    'const readClaimableFromPage = () => null;',
    extractFn('readRewardsFromPage'),
    'return readRewardsFromPage;'
  ].join('\n');
  const run = (text, html, parsed) => new Function('deps', code)({
    doc: { body: { innerText: text }, querySelector: () => null, documentElement: { innerHTML: html } },
    parse: () => (parsed || { desktop: 200, desktopMax: 200 })
  })();
  const dashText = 'Available points\n11,458\nBing search 200/200\n1,997 lifetime points\n8,088 lifetime points\n99,208 / 441,975';
  const fromRsc = run(dashText, rscHtml('{"lifetimeEarn":99208,"availablePoints":11458}'));
  assert.equal(fromRsc.lifetime, 99208, 'the dashboard lifetime comes from the RSC');
  assert.equal(fromRsc.rscKeys.lifetime, true, 'it is marked as an RSC key');
  assert.equal(fromRsc.desktop, 200);
  const fromText = run(dashText, rscHtml('{"lifetimeEarn":99208}'), { desktop: 200, desktopMax: 200, lifetime: 99000 });
  assert.equal(fromText.lifetime, 99000, 'a lifetime from the page text wins');
  assert.equal(fromText.rscKeys && fromText.rscKeys.lifetime, undefined, 'no RSC mark when the text has it');
  const none = run(dashText, '<html><body>no rsc</body></html>');
  assert.equal(none.lifetime, undefined, 'no text and no RSC: no lifetime');
  assert.ok(extractFn('readRewardsFromPage').includes('const life = lifetimeFromRsc(html);'), 'readRewardsFromPage calls lifetimeFromRsc');
  assert.ok(extractFn('readRewardsFromPage').includes('if (life != null) { out.lifetime = life; rscKeys.lifetime = true; }'), 'the RSC lifetime is stored with its key');
});

test('2.85.0: flyoutCheckIn marks the partners that are not offered for the account', () => {
  const code = [
    extractFn('flyoutNum'),
    extractFn('flyoutTrue'),
    extractFn('flyoutCheckIn'),
    'return flyoutCheckIn;'
  ].join('\n');
  const flyoutCheckIn = new Function(code)();
  const a = {
    type: 'daily_checkin',
    partner_bing_totalSteps: '7', partner_bing_currentStep: '2', partner_bing_completed: 'True', partner_bing_streakEnabled: 'True', partner_bing_points: '100', partner_bing_title: 't_bing',
    partner_dset_totalSteps: '7', partner_dset_currentStep: '6', partner_dset_completed: 'False', partner_dset_streakEnabled: 'True', partner_dset_points: '100', partner_dset_title: 't_dset',
    partner_sapphire_totalSteps: '7', partner_sapphire_currentStep: '2', partner_sapphire_completed: 'True', partner_sapphire_streakEnabled: 'True', partner_sapphire_points: '50', partner_sapphire_title: 't_app',
    partner_edge_totalSteps: '7', partner_edge_currentStep: '1', partner_edge_completed: 'False', partner_edge_streakEnabled: 'True', partner_edge_toggleDescription: 'Deactivated', partner_edge_points: '120', partner_edge_title: 't_edge',
    partner_outlook_totalSteps: '7', partner_outlook_currentStep: '1', partner_outlook_completed: 'False', partner_outlook_streakEnabled: 'False', partner_outlook_points: '100', partner_outlook_title: 't_outlook',
    partner_visualsearch_totalSteps: '7', partner_visualsearch_currentStep: '1', partner_visualsearch_completed: 'False', partner_visualsearch_streakEnabled: 'False', partner_visualsearch_points: '100', partner_visualsearch_title: 't_visual'
  };
  const partners = flyoutCheckIn([{ attributes: a }], {});
  const byKey = {};
  partners.forEach((p) => { byKey[p.key] = p; });
  assert.equal(byKey.bing.offered, true);
  assert.equal(byKey.dset.offered, true);
  assert.equal(byKey.sapphire.offered, true);
  assert.equal(byKey.edge.offered, true, 'Edge is offered but its toggle is off');
  assert.equal(byKey.edge.enabled, false);
  assert.equal(byKey.outlook.offered, false, 'Outlook streakEnabled false: not offered');
  assert.equal(byKey.outlook.enabled, false);
  assert.equal(byKey.visualsearch.offered, false, 'Visual Search streakEnabled false: not offered');
  assert.equal(byKey.visualsearch.enabled, false);
  assert.deepEqual(partners.map((p) => p.key), ['bing', 'dset', 'sapphire', 'edge', 'outlook', 'visualsearch'], 'the order stays the same');
  assert.ok(extractFn('flyoutCheckIn').includes("offered: String(a['partner_' + k + '_streakEnabled'] || '').toLowerCase() !== 'false',"), 'the offered field is wired');
});

test('2.85.0: goalsForDisplay skips the check-in partners that are not offered', () => {
  const goalsForDisplay = goalsFn();
  const checkIn = [
    { key: 'bing', label: 'Search with Bing', done: true, step: 2, total: 7, prize: 100, enabled: true, offered: true },
    { key: 'dset', label: 'Daily Set', done: false, step: 6, total: 7, prize: 100, enabled: true, offered: true },
    { key: 'sapphire', label: 'Bing App', done: true, step: 2, total: 7, prize: 50, enabled: true, offered: true },
    { key: 'edge', label: 'Edge', done: false, step: 1, total: 7, prize: 120, enabled: false, offered: true },
    { key: 'outlook', label: 'Outlook', done: false, step: 1, total: 7, prize: 100, enabled: false, offered: false },
    { key: 'visualsearch', label: 'Visual Search', done: false, step: 1, total: 7, prize: 100, enabled: false, offered: false }
  ];
  const goals = goalsForDisplay({ goals: [], checkIn: checkIn });
  assert.deepEqual(goals.map((g) => g.id), ['streak-bing', 'streak-dset', 'streak-sapphire', 'streak-edge'], 'only the offered streaks show, like the dashboard and /earn');
  assert.equal(goals.find((g) => g.id === 'streak-edge').status, 'off', 'Edge stays off');
  assert.equal(goals.find((g) => g.id === 'streak-bing').status, 'done');
  assert.equal(goals.find((g) => g.id === 'streak-dset').status, 'pending');
  assert.equal(goals.some((g) => /outlook|visual/i.test(g.title)), false, 'no Outlook or Visual Search streak goals');
  const old = goalsForDisplay({ goals: [], checkIn: [{ key: 'outlook', label: 'Outlook', done: false, step: 1, total: 7, prize: 100, enabled: false }] });
  assert.equal(old.length, 1, 'a partner without the offered field still shows');
  assert.equal(old[0].status, 'off');
  assert.ok(extractFn('goalsForDisplay').includes('if (p.offered === false) return;'), 'the skip is wired in goalsForDisplay');
});

test('2.85.0: dapiReadOffer finds the read-to-earn offer by name', () => {
  const code = [
    "const DAPI_READ_ID = 'ENUS_readarticle3_30points';",
    'const DAPI_READ_MAX = 10;',
    'const DAPI_READ_STEP = 3;',
    extractFn('dapiReadOffer'),
    extractFn('dapiReadLeft'),
    'return { dapiReadOffer: dapiReadOffer, dapiReadLeft: dapiReadLeft };'
  ].join('\n');
  const f = new Function(code)();
  const exact = [{ offerId: 'ENUS_readarticle3_30points', points: 30, progress: 9, complete: false }];
  assert.equal(f.dapiReadOffer(exact).offerId, 'ENUS_readarticle3_30points');
  assert.equal(f.dapiReadLeft(exact), 7, '21 points left at 3 a call');
  const market = [{ offerId: 'ENUS_msnreadearn_30points', points: 30, progress: 27, complete: false }];
  assert.equal(f.dapiReadOffer(market).offerId, 'ENUS_msnreadearn_30points', 'a market id is found by name');
  assert.equal(f.dapiReadLeft(market), 1);
  const other = [{ offerId: 'ENUS_readarticle3_30points', points: 30, progress: 0, complete: false }, { offerId: 'ENUS_msnreadearn_30points', points: 30, progress: 0, complete: false }];
  assert.equal(f.dapiReadOffer(other).offerId, 'ENUS_readarticle3_30points', 'the exact id wins');
  assert.equal(f.dapiReadLeft([{ offerId: 'ENUS_readarticle3_30points', points: 30, progress: 30, complete: true }]), 0, 'a done read task: 0 left');
  assert.equal(f.dapiReadOffer([{ offerId: 'ENUS_other_offer', points: 10, progress: 0, complete: false }]), null);
  assert.equal(f.dapiReadLeft([]), 0);
  assert.equal(f.dapiReadOffer(null), null);
  const complete = extractFn('completeDapiOffers');
  assert.ok(complete.includes('const readOffer = dapiReadOffer(promos);'), 'completeDapiOffers finds the read offer');
  assert.ok(complete.includes('const readId = readOffer ? readOffer.offerId : DAPI_READ_ID;'), 'it uses the found offer id');
  assert.ok(complete.includes('const r = await dapiClaim(token, readId, 101, country);'), 'the claim uses the found id');
  assert.ok(complete.includes('const rd = dapiReadOffer(ap);'), 'the app numbers use the found offer');
});

test('2.85.0: version pins', () => {
  assert.match(source, /@version\s+2\.85\.0/);
  assert.match(source, /const VERSION = '2\.85\.0';/);
});
