'use strict';

// 3.0.3 checks (no browser, no network):
// 1) the dashboard seasonal discovery is read from the RSC payload
//    (the Christmas wreath: Discovery_Dashboard_Christmas, 5 points);
// 2) the page button is found by its aria-label or by the seasonal medallion
//    class, and the claim is read from the completed label or the phase;
// 3) completeDiscovery presses the page button once, keeps the tried id for
//    the day and flashes the points;
// 4) maybeDiscovery runs once per 45 s;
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

const DISCOVERY = {
  offerId: 'Discovery_Dashboard_Christmas',
  hash: 'fb8e30950ba11f22f7d83306369fb4dfb4f33a0c0a6e0a02d277e3afdc5dbd0e',
  isCompleted: false,
  points: 5,
  themeId: 'christmas',
  buttonAriaLabel: "Light up the Christmas wreath's star",
  idleAriaLabel: 'Christmas wreath with unlit star',
  completedAriaLabel: 'Christmas wreath with lit star',
  toastTitle: "You're a star!",
  toastDescription: 'You found the holiday star and earned 5 points.'
};
const flightPayload = () => '{"stage":{"discovery":' + JSON.stringify(DISCOVERY) + '},"other":{"discovery":{"offerId":"Other_Card","points":3}},"copy":{"discovery":' + JSON.stringify(DISCOVERY) + '}}';
const flightHtml = (text) => 'self.__next_f.push([1,' + JSON.stringify(text) + '])';

const parserFns = () => new Function([
  extractFn('flightText'),
  extractFn('jsonBlockAt'),
  extractFn('discoveryFromRsc'),
  'return discoveryFromRsc;'
].join('\n'))();

const buttonFns = () => new Function([
  extractFn('discoveryButton'),
  extractFn('discoveryClaimed'),
  'return { discoveryButton: discoveryButton, discoveryClaimed: discoveryClaimed };'
].join('\n'))();

const makeDoc = (html, done) => {
  const st = { claimed: false, clicks: 0, host: false, aria: DISCOVERY.buttonAriaLabel, phase: 'idle' };
  const btn = {
    getAttribute: (name) => {
      if (name === 'aria-label') return st.claimed ? DISCOVERY.completedAriaLabel : st.aria;
      if (name === 'data-phase') return st.claimed ? 'perched' : st.phase;
      return null;
    },
    closest: () => (st.host ? {} : null),
    hasAttribute: () => false,
    click: () => {
      st.clicks += 1;
      st.claimed = true;
      if (done) done(st);
    }
  };
  const doc = {
    documentElement: { innerHTML: html },
    querySelectorAll: (sel) => {
      if (/aria-label/.test(sel)) return [btn];
      if (/seasonalMedallionDecoration/.test(sel)) return [btn];
      return [];
    }
  };
  return { st, btn, doc };
};

const runFns = () => new Function([
  'const DISCOVERY_TRIED_KEY = "ra_discovery_tried_v1";',
  'let discoveryTriedAt = 0;',
  'let discoveryBusy = false;',
  'const setTimeout = (fn) => fn();',
  'const stats = { points: 100 };',
  'const store = {};',
  'const flashes = [];',
  'let flyoutRefreshes = 0;',
  'let pressed = 0;',
  'let onDash = true;',
  'function flashStatus(t) { flashes.push(t); }',
  'function fetchFlyoutStats(f) { flyoutRefreshes += 1; }',
  'function onDashboardPage() { return onDash; }',
  'function pressNode(node) { pressed += 1; node.click(); return true; }',
  'function readTriedIds(key) { return Array.isArray(store[key]) ? store[key].slice() : []; }',
  'function writeTriedIds(key, ids) { store[key] = ids.slice(); }',
  extractFn('flightText'),
  extractFn('jsonBlockAt'),
  extractFn('discoveryFromRsc'),
  extractFn('discoveryButton'),
  extractFn('discoveryClaimed'),
  extractFn('completeDiscovery'),
  'return { completeDiscovery: completeDiscovery, store: store, flashes: flashes, stats: stats, pressed: () => pressed, getFlyout: () => flyoutRefreshes, setDash: (v) => { onDash = v; } };'
].join('\n'))();

test('3.0.3: the dashboard discovery is read from the RSC payload', () => {
  const discoveryFromRsc = parserFns();
  const list = discoveryFromRsc(flightHtml(flightPayload()));
  assert.equal(list.length, 1, 'one discovery, the other object and the copy are skipped');
  const d = list[0];
  assert.equal(d.offerId, 'Discovery_Dashboard_Christmas');
  assert.equal(d.hash, DISCOVERY.hash);
  assert.equal(d.points, 5);
  assert.equal(d.isCompleted, false);
  assert.equal(d.themeId, 'christmas');
  assert.equal(d.buttonAriaLabel, "Light up the Christmas wreath's star");
  assert.equal(d.completedAriaLabel, 'Christmas wreath with lit star');
  assert.equal(d.toastDescription, 'You found the holiday star and earned 5 points.');
  const plain = discoveryFromRsc(JSON.stringify({ discovery: DISCOVERY }));
  assert.equal(plain.length, 1, 'a plain JSON page works too');
  assert.equal(plain[0].offerId, 'Discovery_Dashboard_Christmas');
  assert.deepEqual(discoveryFromRsc('<html><body>no payload</body></html>'), []);
  assert.deepEqual(discoveryFromRsc(''), []);
  const done = discoveryFromRsc(flightHtml(JSON.stringify({ discovery: Object.assign({}, DISCOVERY, { isCompleted: true }) })));
  assert.equal(done[0].isCompleted, true, 'a completed discovery is flagged');
});

test('3.0.3: the discovery button and the claimed state read from the page', () => {
  const { discoveryButton, discoveryClaimed } = buttonFns();
  const { st, btn, doc } = makeDoc('', null);
  assert.equal(discoveryButton(doc, DISCOVERY), btn, 'the button matches the aria-label');
  assert.equal(discoveryClaimed(doc, DISCOVERY), false, 'idle is not claimed');
  st.host = true;
  assert.equal(discoveryButton(doc, DISCOVERY), null, 'a button inside the panel is not the page button');
  st.host = false;
  st.claimed = true;
  assert.equal(discoveryButton(doc, DISCOVERY), null, 'the completed button is not pressed again');
  assert.equal(discoveryClaimed(doc, DISCOVERY), true, 'the completed label means claimed');
  const fresh = makeDoc('', null);
  fresh.doc.querySelectorAll = (sel) => (/aria-label/.test(sel) ? [] : [fresh.btn]);
  const byClass = buttonFns().discoveryButton(fresh.doc, DISCOVERY);
  assert.equal(byClass, fresh.btn, 'the seasonal medallion class is the fallback');
  const perched = { getAttribute: (n) => (n === 'data-phase' ? 'perched' : null), closest: () => null };
  assert.equal(discoveryClaimed({ querySelectorAll: () => [perched] }, DISCOVERY), true, 'a perched phase means claimed');
  assert.equal(discoveryButton({ querySelectorAll: () => [perched] }, DISCOVERY), null, 'a perched button is not pressed again');
});

test('3.0.3: completeDiscovery presses the page button once and keeps the day tried', async () => {
  const fns = runFns();
  const { st, doc } = makeDoc(flightHtml(flightPayload()), null);
  const win = { document: doc, location: { origin: 'https://rewards.bing.com' }, fetch: async () => ({ ok: false }) };
  const ok = await fns.completeDiscovery(win);
  assert.equal(ok, true, 'the click counts as claimed');
  assert.equal(st.clicks, 1, 'the page button is pressed once');
  assert.equal(fns.pressed(), 1);
  assert.deepEqual(fns.store.ra_discovery_tried_v1, ['Discovery_Dashboard_Christmas']);
  assert.deepEqual(fns.flashes, ['Discovery +5 pts']);
  assert.equal(fns.getFlyout(), 1, 'the flyout refreshes after the claim');
  const again = await fns.completeDiscovery(win);
  assert.equal(again, false, 'the same discovery is not clicked twice in a day');
  assert.equal(st.clicks, 1);
  const other = runFns();
  other.setDash(false);
  const off = await other.completeDiscovery(win);
  assert.equal(off, false, 'not the dashboard: nothing is pressed');
  assert.equal(st.clicks, 1);
});

test('3.0.3: a completed discovery or an up balance is read right', async () => {
  const doneFns = runFns();
  const doneDoc = makeDoc(flightHtml(JSON.stringify({ discovery: Object.assign({}, DISCOVERY, { isCompleted: true }) })), null);
  const doneWin = { document: doneDoc.doc, location: { origin: 'https://rewards.bing.com' }, fetch: async () => ({ ok: false }) };
  assert.equal(await doneFns.completeDiscovery(doneWin), false, 'a completed discovery is not clicked');
  assert.equal(doneDoc.st.clicks, 0);
  const riseFns = runFns();
  const riseDoc = makeDoc(flightHtml(flightPayload()), null);
  const riseWin = { document: riseDoc.doc, location: { origin: 'https://rewards.bing.com' }, fetch: async () => ({ ok: false }) };
  riseDoc.btn.click = () => { riseDoc.st.clicks += 1; riseFns.stats.points = 105; };
  riseDoc.st.claimed = false;
  riseDoc.doc.querySelectorAll = (sel) => (/aria-label|seasonalMedallionDecoration/.test(sel) ? [riseDoc.btn] : []);
  riseDoc.btn.getAttribute = (n) => (n === 'aria-label' ? DISCOVERY.buttonAriaLabel : (n === 'data-phase' ? 'idle' : null));
  const ok = await riseFns.completeDiscovery(riseWin);
  assert.equal(ok, true, 'a balance rise counts as claimed even when the label stays');
  assert.equal(riseDoc.st.clicks, 1);
});

test('3.0.3: maybeDiscovery is throttled to 45 s', () => {
  let calls = 0;
  const code = [
    'let discoveryTriedAt = 0;',
    'let discoveryBusy = false;',
    'function completeDiscovery() { count(); return Promise.resolve(true); }',
    extractFn('maybeDiscovery'),
    'return { maybeDiscovery: maybeDiscovery, setBusy: (v) => { discoveryBusy = v; } };'
  ].join('\n');
  const fns = new Function('count', code)(() => { calls += 1; });
  fns.maybeDiscovery(100000);
  assert.equal(calls, 1);
  fns.maybeDiscovery(120000);
  assert.equal(calls, 1, 'within 45 s: no second pass');
  fns.maybeDiscovery(146000);
  assert.equal(calls, 2, 'after 45 s: a new pass');
  fns.setBusy(true);
  fns.maybeDiscovery(200000);
  assert.equal(calls, 2, 'busy: no pass');
});

test('3.0.3: version pins and wiring', () => {
  assert.match(source, /@version\s+3\.10\.0/);
  assert.match(source, /const VERSION = '3\.10\.0';/);
  assert.match(source, /const DISCOVERY_TRIED_KEY = 'ra_discovery_tried_v1';/);
  assert.match(source, /function discoveryFromRsc\(html\) \{/);
  assert.match(source, /function discoveryButton\(doc, d\) \{/);
  assert.match(source, /function discoveryClaimed\(doc, d\) \{/);
  assert.match(source, /async function completeDiscovery\(win\) \{/);
  assert.match(source, /function maybeDiscovery\(now\) \{/);
  const hooks = source.split("if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeDiscovery === 'function') maybeDiscovery(now);").length - 1;
  assert.equal(hooks, 2, 'tickDailySet and maybeDailySet run the discovery pass');
  assert.ok(source.includes('\n            discoveryTriedAt = 0;'), 'runDailyNow resets the throttle');
  assert.ok(source.includes('try { maybeDiscovery(Date.now()); } catch (e) { /* optional */ }'), 'runDailyNow runs the discovery pass');
  assert.ok(source.includes("flashStatus('Discovery +' + pick.points + ' pts')"), 'a claim flashes the points');
  assert.ok(source.includes("if (typeof fetchFlyoutStats === 'function') fetchFlyoutStats(true);"), 'a claim refreshes the flyout');
});
