'use strict';

// 2.43.0 checks (no browser, no network): full auto + invisible.
// 1) the panel is hidden by default and never opens by itself; notifications
//    are off by default and silent when opted in; no popup window anywhere;
// 2) on Bing pages the search loop runs inside a hidden same-origin iframe
//    (zero tabs, zero navigation of the user's page), with a watchdog and a
//    background work-tab fallback;
// 3) Daily set and claims also run from plain Bing tabs through the hidden
//    dashboard worker, which stays alive while a claim is in progress;
// 4) autoStartPlan refuses a signed-out account;
// 5) the header carries @updateURL/@downloadURL for Tampermonkey's native
//    silent auto-update.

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

const DEFAULTS = {
  running: false, mode: 'both', desktopCount: 5, mobileCount: 0, minMs: 8000, maxMs: 16000,
  autoDaily: true, autoPaused: false, pausedAt: 0, fallbackDay: '', runStartedAt: 0, tabTitle: false, recovered: 0, failStreak: 0,
  progress: { desktop: 0, mobile: 0 }, pending: null, nextAt: 0, breakUntil: 0, paused: '',
  used: { date: '', queries: [] }, pos: null, panelOpen: null, notify: false,
  workTab: false, dailyOnly: false, dailyOnlyAt: 0, claimWorkerAt: 0, claimCheckDay: '',
  closeRequested: 0, autoCooldownUntil: 0, autoPlan: null, goalNews: [], goalSearchDay: '',
  dailySet: { date: '', done: [], finished: false, current: null, nextClickAt: 0 }
};
const clampInt = (v, lo, hi, fb) => { let n = Number(v); if (!Number.isFinite(n)) n = fb; n = Math.round(n); return Math.min(hi, Math.max(lo, n)); };
const makeLoadState = () => {
  let stored = null;
  const loadState = new Function('DEFAULTS', 'clone', 'clampInt', 'GM_getValue', 'STORE_KEY', 'MAX_COUNT', 'MIN_DELAY',
    extractFn('loadState') + '\nreturn loadState;')(DEFAULTS, (v) => JSON.parse(JSON.stringify(v)), clampInt,
    (k, d) => (k === 'ra_state_v1' ? stored : d), 'ra_state_v1', 100, 5000);
  return (s) => { stored = s; return loadState(); };
};

test('2.43.0 + 2.48.0: the chip is always visible, the panel opens on Rewards, notifications are off and silent', () => {
  assert.match(source, /panelOpen: null,/);
  assert.match(source, /notify: false,/);
  const make = makeLoadState();
  const fresh = make(null);
  assert.equal(fresh.panelOpen, null, 'fresh install: auto (open on Rewards, chip on Bing)');
  assert.equal(fresh.notify, false, 'fresh install: notifications off');
  const opened = make(JSON.stringify({ panelOpen: true, notify: true }));
  assert.equal(opened.panelOpen, true, 'explicit true keeps the panel open');
  assert.equal(opened.notify, true, 'explicit true opts into notifications');
  const closed = make(JSON.stringify({ panelOpen: false }));
  assert.equal(closed.panelOpen, false, 'explicit false keeps the panel closed to the chip');
  const junk = make(JSON.stringify({ panelOpen: 'yes', notify: 'yes' }));
  assert.equal(junk.panelOpen, null, 'junk falls back to auto');
  assert.equal(junk.notify, false, 'only an explicit true enables notifications');
  const oldOpen = make(JSON.stringify({ panelHidden: false, collapsed: false }));
  assert.equal(oldOpen.panelOpen, true, 'old open panel stays open');
  const oldMin = make(JSON.stringify({ panelHidden: false, collapsed: true }));
  assert.equal(oldMin.panelOpen, false, 'old minimized panel stays minimized');
  const oldHidden = make(JSON.stringify({ panelHidden: true }));
  assert.equal(oldHidden.panelOpen, null, 'old hidden default becomes auto');

  const calls = [];
  const notifyOff = new Function('state', 'GM_notification', extractFn('notify') + '\nreturn notify;')({ notify: false }, (o) => calls.push(o));
  notifyOff('Rewards Automator', 'done');
  assert.equal(calls.length, 0, 'no notification by default');
  const notifyOn = new Function('state', 'GM_notification', extractFn('notify') + '\nreturn notify;')({ notify: true }, (o) => calls.push(o));
  notifyOn('Rewards Automator', 'done');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].silent, true, 'never plays a sound');
  assert.equal(calls[0].timeout, 6000);

  assert.match(source, /const open = panelOpenNow\(\);/);
  assert.match(source, /const collapsed = !open \|\| \(!!info && state\.running && !userExpandedOnResults\);/);
  assert.match(source, /if \(host\) host\.style\.display = '';/);
  assert.match(source, /refs\.ball\.style\.display = collapsed \? 'flex' : 'none';/);
  assert.match(source, /refs\.ball\.setAttribute\('aria-expanded', collapsed \? 'false' : 'true'\);/);
  const startRun = extractFn('startRun');
  assert.doesNotMatch(startRun, /state\.panelOpen = true/, 'starting a run never opens the panel');
  assert.match(source, /GM_registerMenuCommand\('Show panel \(' \+ VERSION \+ '\)'/);
  assert.match(source, /GM_registerMenuCommand\('Hide panel'/);
  assert.match(source, /state\.panelOpen = true;\s*save\(\);\s*applyPos\(\);\s*render\(\);/);
  assert.match(source, /state\.panelOpen = false;\s*save\(\);\s*render\(\);/);
});

test('2.43.0: no popup windows and no sounds anywhere', () => {
  const lines = source.split('\n');
  const opens = lines.filter((l) => l.includes('window.open(') && !/^\s*\/\//.test(l));
  assert.equal(opens.length, 0, 'no window.open popup anywhere');
  assert.doesNotMatch(source, /new Audio\(|\.play\(/);
  assert.match(source, /if \(!st \|\| !st\.soundOn\) return false;/, 'the only sound is the opt-in done chime (state.soundOn, off by default)');
  assert.match(source, /GM_openInTab\(url, \{ active: false, insert: true, setParent: true, loadInBackground: true \}\)/);
  assert.match(source, /if \(typeof GM_openInTab === 'function'\) \{/);
  const open = extractFn('openWorkTab');
  assert.doesNotMatch(open, /window\.open\(/);
  assert.match(open, /return opened;/);
});

test('2.43.0: openWorkTab can target the Rewards dashboard for claim workers', () => {
  const calls = [];
  const state = { running: false, dailyOnly: true, workTabPing: 0 };
  const scope = new Function('state', 'GM_setValue', 'ROOT_KEY', 'GM_openInTab', 'chrome', 'workTabHandle', 'workTabId', 'canFrameSearch', 'iframeRun', 'startFrameRun',
    extractFn('openBackgroundTab') + '\n' + extractFn('openWorkTab') + '\nreturn { openWorkTab };')(
    state, () => {}, 'ra_state', (url, opts) => { calls.push([url, opts]); return { close() {} }; }, undefined, null, null, () => false, false, () => false);
  assert.equal(scope.openWorkTab(true, 'https://rewards.bing.com/?ra=work'), true);
  assert.equal(calls[0][0], 'https://rewards.bing.com/?ra=work');
  assert.equal(calls[0][1].active, false);
  assert.equal(scope.openWorkTab(true), true);
  assert.equal(calls[1][0], 'https://www.bing.com/?ra=work');
});

test('2.43.0: hidden same-origin frame is chosen on Bing pages, never on Rewards hosts', () => {
  const can = new Function('isBingHost', 'onRewardsHost', 'document', extractFn('canFrameSearch') + '\nreturn canFrameSearch;');
  const doc = { createElement: () => ({}) };
  assert.equal(can(() => true, () => false, doc)(), true, 'www.bing.com');
  assert.equal(can(() => true, () => true, doc)(), false, 'rewards.bing.com');
  assert.equal(can(() => false, () => false, doc)(), false, 'other host');
  const url = new Function('location', extractFn('buildFrameSearchUrl') + '\nreturn buildFrameSearchUrl;')({ origin: 'https://www.bing.com' });
  assert.equal(url('weather today'), 'https://www.bing.com/search?q=weather%20today&form=QBLH');

  const created = [];
  const fakeDoc = {
    body: {
      appendChild: (n) => { n.parentNode = fakeDoc.body; n.isConnected = true; created.push(n); },
      removeChild: (n) => { n.parentNode = null; }
    },
    createElement: (tag) => ({
      tag: tag, attrs: {}, style: {}, listeners: {}, isConnected: false, parentNode: null,
      setAttribute(k, v) { this.attrs[k] = v; },
      addEventListener(ev, fn) { this.listeners[ev] = fn; }
    })
  };
  const frameScope = new Function('document',
    'let searchFrame = null; let frameLoadedAt = 0;'
    + extractFn('ensureSearchFrame') + '\n' + extractFn('removeSearchFrame') + '\n'
    + extractFn('frameDoc') + '\n' + extractFn('frameInfo')
    + '\nreturn { ensureSearchFrame, removeSearchFrame, frameDoc, frameInfo, get frame() { return searchFrame; }, get loadedAt() { return frameLoadedAt; } };')(fakeDoc);
  const f = frameScope.ensureSearchFrame();
  assert.equal(f.tag, 'iframe');
  assert.equal(f.id, 'ra-search-frame');
  assert.equal(f.attrs['aria-hidden'], 'true');
  assert.equal(f.attrs.tabindex, '-1');
  assert.match(f.style.cssText, /left:-10000px/);
  assert.match(f.style.cssText, /width:1px;height:1px/);
  assert.match(f.style.cssText, /opacity:0/);
  assert.match(f.style.cssText, /pointer-events:none/);
  assert.equal(created.length, 1);
  assert.equal(frameScope.ensureSearchFrame(), f, 'reuses the same frame');
  assert.equal(created.length, 1);
  f.listeners.load();
  assert.ok(frameScope.loadedAt > 0, 'load event stamps the frame');
  f.contentWindow = { location: { pathname: '/search', search: '?q=weather+today&form=QBLH' } };
  assert.deepEqual(frameScope.frameInfo(), { q: 'weather today' });
  f.contentWindow = { location: { pathname: '/', search: '' } };
  assert.equal(frameScope.frameInfo(), null);
  frameScope.removeSearchFrame();
  assert.equal(frameScope.frame, null);
  assert.equal(f.parentNode, null);
});

test('2.43.0: tickFrame credits results, accepts timeouts, pauses on a challenge and starts the next search', () => {
  const make = (opts) => {
    const calls = { credit: [], pause: [], start: 0, end: 0, save: 0, render: 0 };
    const state = Object.assign({ running: true, paused: '', pending: null, nextAt: 0, breakUntil: 0 }, opts.state || {});
    const fn = new Function('pull', 'iframeRun', 'state', 'endFrameRun', 'render', 'frameDoc', 'isChallenge', 'frameInfo', 'frameLoadedAt', 'hasResults', 'creditPending', 'pauseRun', 'save', 'startNextSearch', 'SEARCH_ACCEPT_MS',
      extractFn('tickFrame') + '\nreturn tickFrame;')(
      () => {}, true, state, () => { calls.end += 1; }, () => { calls.render += 1; }, () => opts.doc || null,
      () => !!opts.challenge, () => opts.info || null, opts.loadedAt == null ? 1000 : opts.loadedAt,
      () => !!opts.results, (p, why) => { calls.credit.push({ p, why }); state.pending = null; }, (why) => { calls.pause.push(why); },
      () => { calls.save += 1; }, () => { calls.start += 1; }, 15000);
    return { fn, calls, state };
  };
  const p = { query: 'weather today', phase: 'desktop', at: 1000, deadlineAt: 46000, credited: false };
  let t = make({ state: { pending: p }, info: { q: 'weather today' }, loadedAt: 1200, results: true });
  t.fn(2000);
  assert.equal(t.calls.credit.length, 1);
  assert.equal(t.calls.credit[0].why, 'results');

  t = make({ state: { pending: p }, info: { q: 'weather today' }, loadedAt: 1200, results: false });
  t.fn(5000);
  assert.equal(t.calls.credit.length, 0, 'still loading: waits');
  t.fn(1000 + 15001);
  assert.equal(t.calls.credit.length, 1);
  assert.equal(t.calls.credit[0].why, 'timeout', 'no result block after the accept deadline still counts');

  t = make({ state: { pending: p }, info: { q: 'weather today' }, loadedAt: 500, results: true });
  t.fn(2000);
  assert.equal(t.calls.credit.length, 0, 'a frame loaded before the pending step never credits it');

  t = make({ state: { pending: p }, info: { q: 'weather today' }, loadedAt: 1200, challenge: true, doc: {} });
  t.fn(2000);
  assert.deepEqual(t.calls.pause, ['captcha']);

  t = make({ state: { pending: null, nextAt: 1500 } });
  t.fn(2000);
  assert.equal(t.calls.start, 1, 'nextAt due: loads the next search in the frame');

  t = make({ state: { running: false } });
  t.fn(2000);
  assert.equal(t.calls.end, 1, 'a stopped run drops the frame');

  t = make({ state: { running: true, paused: 'captcha' } });
  t.fn(2000);
  assert.equal(t.calls.end, 1, 'a paused run drops the frame');
});

test('2.43.0: endFrameRun clears local worker ownership without closing the user tab', () => {
  const state = { workTab: true, dailyOnly: true, dailyOnlyAt: 5, pending: { query: 'x' }, pendingSince: 1, nextAt: 5, workTabPing: 7 };
  const calls = { save: 0, removed: 0, removedKey: '' };
  const scope = new Function('state', 'save', 'removeSearchFrame', 'sessionStorage',
    'let iframeRun = true;' + extractFn('endFrameRun') + '\nreturn { endFrameRun, get iframeRun() { return iframeRun; } };')(
    state, () => { calls.save += 1; }, () => { calls.removed += 1; },
    { removeItem: (k) => { calls.removedKey = k; } });
  scope.endFrameRun();
  assert.equal(scope.iframeRun, false);
  assert.equal(calls.removed, 1);
  assert.equal(calls.removedKey, 'ra_frame_runner');
  assert.equal(state.workTab, false, 'the user tab is no longer marked as a worker');
  assert.equal(state.dailyOnly, false);
  assert.equal(state.dailyOnlyAt, 0);
  assert.equal(state.pending, null);
  assert.equal(state.pendingSince, 0);
  assert.equal(state.nextAt, 0);
  assert.equal(state.workTabPing, 0);
  assert.equal(calls.save, 1);
});

test('2.43.0: watchdogFrame retries an overdue frame and falls back to the work tab after two failures', () => {
  const make = (failStreak) => {
    const calls = { fallback: 0, start: 0, save: 0, render: 0 };
    const state = { running: true, paused: '', pending: { query: 'x', phase: 'desktop', at: 1000, deadlineAt: 46000, credited: false }, nextAt: 0, breakUntil: 0, failStreak: failStreak, lastRecovered: '' };
    const fn = new Function('state', 'save', 'render', 'formatTime', 'STEP_TIMEOUT_MS', 'GM_openInTab', 'fallbackToWorkTab', 'startNextSearch',
      extractFn('watchdogFrame') + '\nreturn watchdogFrame;')(state, () => { calls.save += 1; }, () => { calls.render += 1; }, () => '12:00', 45000, () => {}, () => { calls.fallback += 1; }, () => { calls.start += 1; });
    return { fn, state, calls };
  };
  let t = make(0);
  t.fn();
  assert.equal(t.state.failStreak, 1);
  assert.equal(t.state.pending, null);
  assert.ok(t.state.nextAt > Date.now());
  assert.equal(t.calls.fallback, 0, 'first failure retries in the frame');
  t = make(1);
  t.fn();
  assert.equal(t.state.failStreak, 2);
  assert.equal(t.calls.fallback, 1, 'second failure falls back to the background work tab');

  const started = [];
  const st = { running: true, paused: '', pending: null, nextAt: 1, breakUntil: 0, failStreak: 0 };
  const fn = new Function('state', 'save', 'render', 'formatTime', 'STEP_TIMEOUT_MS', 'GM_openInTab', 'fallbackToWorkTab', 'startNextSearch',
    extractFn('watchdogFrame') + '\nreturn watchdogFrame;')(st, () => {}, () => {}, () => '', 45000, () => {}, () => {}, () => started.push(1));
  fn();
  assert.equal(started.length, 1);
});

test('2.43.0: the frame runner resumes after a reload and never closes the user tab', () => {
  const sess = {};
  const state = { running: true, paused: '', workTab: false, pending: { query: 'x', credited: false }, pendingSince: 5, nextAt: 0, runStartedAt: 777, dailyOnly: false, dailyOnlyAt: 0, workTabPing: 0 };
  const calls = { save: 0, render: 0 };
  const scope = new Function('state', 'save', 'render', 'canFrameSearch', 'sessionStorage', 'removeSearchFrame',
    'let iframeRun = false; let searchFrame = null; let frameLoadedAt = 0;'
    + extractFn('endFrameRun') + '\n' + extractFn('startFrameRun') + '\n' + extractFn('resumeFrameRun')
    + '\nreturn { endFrameRun, startFrameRun, resumeFrameRun, get iframeRun() { return iframeRun; } };')(
    state, () => { calls.save += 1; }, () => { calls.render += 1; }, () => true,
    { getItem: (k) => (k in sess ? sess[k] : null), setItem: (k, v) => { sess[k] = String(v); }, removeItem: (k) => { delete sess[k]; } },
    () => {});
  assert.equal(scope.resumeFrameRun(), false, 'no marker: not this tab');
  assert.equal(scope.startFrameRun(), true);
  assert.equal(scope.iframeRun, true);
  assert.equal(state.workTab, true);
  assert.equal(sess.ra_frame_runner, '777');
  assert.equal(state.pending, null, 'a stale pending step is retried');

  const make = makeLoadState();
  const state2 = make(JSON.stringify({ running: true, paused: '', workTab: false, pending: null, nextAt: 0, runStartedAt: 777 }));
  assert.equal(state2.runStartedAt, 777, 'loadState restores the run id used by the frame marker');
  assert.equal(state2.workTab, false);
  const scope2 = new Function('state', 'save', 'render', 'canFrameSearch', 'sessionStorage', 'removeSearchFrame',
    'let iframeRun = false; let searchFrame = null; let frameLoadedAt = 0;'
    + extractFn('endFrameRun') + '\n' + extractFn('startFrameRun') + '\n' + extractFn('resumeFrameRun')
    + '\nreturn { resumeFrameRun, get iframeRun() { return iframeRun; } };')(
    state2, () => {}, () => {}, () => true,
    { getItem: (k) => (k in sess ? sess[k] : null), setItem: (k, v) => { sess[k] = String(v); }, removeItem: (k) => { delete sess[k]; } },
    () => {});
  assert.equal(scope2.resumeFrameRun(), true, 'the same tab resumes its run after a reload');
  assert.equal(scope2.iframeRun, true);
  assert.equal(state2.workTab, true);

  const hooks = { closed: 0, replaced: null, ended: 0, saved: 0 };
  const st3 = { workTab: true, dailyOnly: false, dailyOnlyAt: 5, pending: { q: 'x' }, pendingSince: 1, nextAt: 5, workTabPing: 7, closeRequested: 0 };
  const shutdown = new Function('hooks', `
    let iframeRun = true;
    let workerShut = false;
    let timer = null, wdTimer = null, statsTimer = null, wdOpenTimer = null, autoTimer = null;
    let activityToken = 0;
    const state = ${JSON.stringify(st3)};
    const endFrameRun = () => { hooks.ended += 1; iframeRun = false; };
    const clearEngineTimers = () => {};
    const save = () => { hooks.saved += 1; };
    const window = { closed: false, close() { hooks.closed += 1; } };
    const location = { replace(u) { hooks.replaced = u; } };
    const setTimeout = () => {};
    ${extractFn('shutdownWorker')}
    return { shutdownWorker, state };
  `)(hooks);
  shutdown.shutdownWorker();
  assert.equal(hooks.ended, 1, 'frame removed');
  assert.equal(hooks.closed, 0, 'the user tab is never closed');
  assert.equal(hooks.replaced, null, 'the user tab is never navigated to about:blank');
  assert.equal(shutdown.state.workTab, false);
  assert.equal(shutdown.state.dailyOnlyAt, 0);
  assert.equal(shutdown.state.pending, null);
  assert.equal(shutdown.state.workTabPing, 0);
});

test('2.43.0: a Bing tab opens the hidden dashboard worker for claims when needed', () => {
  const make = (opts) => {
    const calls = { open: 0, openArgs: null, save: 0, render: 0, gm: [] };
    const state = Object.assign({ autoDaily: true, autoPaused: false, workTab: false, running: false, paused: '', dailyOnly: false, workTabPing: 0, dailyOnlyAt: 0, claimWorkerAt: 0, claimCheckDay: '' }, opts.state || {});
    const stats = Object.assign({ claimable: null }, opts.stats || {});
    const fn = new Function('state', 'stats', 'todayKey', 'save', 'render', 'openWorkTab', 'GM_setValue', 'ROOT_KEY', 'DAILY_URL',
      extractFn('maybeClaimWorker') + '\nreturn maybeClaimWorker;')(state, stats, () => '2026-12-22', () => { calls.save += 1; }, () => { calls.render += 1; }, (force, url) => { calls.open += 1; calls.openArgs = [force, url]; return opts.open === false ? false : true; }, (k, v) => { calls.gm.push([k, v]); }, 'ra_state', 'https://rewards.bing.com/?ra=work');
    return { fn, state, calls };
  };
  const now = 1000000;
  let t = make({ stats: { claimable: 5 } });
  assert.equal(t.fn(now), true);
  assert.equal(t.calls.open, 1);
  assert.deepEqual(t.calls.openArgs, [true, 'https://rewards.bing.com/?ra=work'], 'claim-only worker opens the Rewards dashboard directly');
  assert.equal(t.state.dailyOnly, true);
  assert.equal(t.state.dailyOnlyAt, now);
  assert.equal(t.state.claimWorkerAt, now);
  assert.equal(t.state.workTabPing, now);
  assert.equal(t.calls.gm[0][0], 'ra_state_ping');
  t.state.dailyOnly = false; t.state.workTabPing = 0;
  assert.equal(t.fn(now + 60000), false, '10-minute cooldown between claim workers');
  assert.equal(t.fn(now + 10 * 60 * 1000 + 1), true, 'opens again after the cooldown');

  t = make({ stats: { claimable: 0 } });
  assert.equal(t.fn(now), false);
  assert.equal(t.calls.open, 0, 'nothing to claim: no worker');

  // 2.58.0: the claim check waits for the live numbers before opening a worker.
  t = make({ stats: { claimable: null } });
  assert.equal(t.fn(now), false, 'no live numbers yet: wait');
  t = make({ stats: { claimable: null, at: 1000 } });
  assert.equal(t.fn(now), true);
  assert.equal(t.state.claimCheckDay, '2026-12-22');
  t.state.dailyOnly = false; t.state.workTabPing = 0;
  assert.equal(t.fn(now + 1000), false, 'unknown claimable: one check per Bing day');

  t = make({ stats: { claimable: 5 }, state: { autoPaused: true } });
  assert.equal(t.fn(now), false, 'paused auto: never opens');

  t = make({ stats: { claimable: 5 }, open: false });
  assert.equal(t.fn(now), false);
  assert.equal(t.state.dailyOnly, false);
  assert.equal(t.state.dailyOnlyAt, 0);
  assert.equal(t.state.workTabPing, 0);
  assert.equal(t.state.claimWorkerAt, 0, 'a failed open does not consume the cooldown');
});

test('2.43.0: Daily set and claims run from plain Bing tabs and the worker waits for claims', () => {
  assert.match(source, /if \(\(!onRewardsHost\(\) && !isBingHost\(\)\) \|\| state\.workTab \|\| state\.running \|\| state\.paused\) return;/);
  const maybe = extractFn('maybeDailySet');
  assert.match(maybe, /if \(ds\.finished\) \{\s*if \(typeof maybeExploreCards === 'function'\) maybeExploreCards\(now\);\s*if \(typeof maybeVisualSearch === 'function'\) maybeVisualSearch\(now\);\s*if \(\(typeof EDGE_API !== 'undefined' && EDGE_API\) && !onRewardsHost\(\)\) \{[\s\S]*?\} else if \(!onRewardsHost\(\)\) maybeClaimWorker\(now\);\s*return;\s*\}/);
  assert.match(maybe, /if \(ds\.giveUpAt && now < ds\.giveUpAt\) \{\s*if \(typeof maybeExploreCards === 'function'\) maybeExploreCards\(now\);\s*if \(typeof maybeVisualSearch === 'function'\) maybeVisualSearch\(now\);\s*if \(!onRewardsHost\(\)\) maybeClaimWorker\(now\);\s*return;\s*\}/);
  assert.match(maybe, /state\.dailyOnlyAt = now;\s*state\.dailyOnly = true;\s*state\.workTabPing = now;/);
  assert.match(maybe, /const opened = openWorkTab\(\);\s*if \(!opened\) \{\s*state\.dailyOnly = false;/);
  const tick = extractFn('tick');
  assert.match(tick, /if \(claimBusy \|\| claimTimer\) \{ render\(\); return; \}/);
  assert.match(tick, /if \(Date\.now\(\) - \(state\.dailyOnlyAt \|\| 0\) < 8000\) \{ render\(\); return; \}/);
  const claimAt = tick.indexOf('if (claimBusy || claimTimer)');
  const shutAt = tick.indexOf('shutdownWorker();', claimAt);
  assert.ok(claimAt > 0 && shutAt > claimAt, 'the claim keep-alive runs before shutdownWorker');
  assert.match(source, /const claimOnly = !dsx \|\| dsx\.finished \|\| \(dsx\.giveUpAt && Date\.now\(\) < dsx\.giveUpAt\);/);
  assert.match(source, /state\.dailyOnlyAt = Date\.now\(\);\s*state\.workTabPing = Date\.now\(\);\s*save\(\);\s*if \(claimOnly\) openWorkTab\(true, DAILY_URL\); else openWorkTab\(\);/);

  const auto = new Function('todayKey', 'dailyDayKey', 'dailyDoneToday', extractFn('autoStartPlan') + '\nreturn autoStartPlan;')(() => '2026-12-22', () => '2026-12-22', () => false);
  const st = { autoDaily: true, autoPaused: false, workTab: false, running: false, paused: '', autoCooldownUntil: 0, goalSearchDay: '' };
  const live = { at: 1000, left: 5, desktopLeft: 5, mobileLeft: 0, signedIn: false };
  assert.equal(auto(2000, 'www.bing.com', live, st), null, 'signed out: no searches');
  assert.deepEqual(auto(2000, 'www.bing.com', Object.assign({}, live, { signedIn: true }), st), { searches: 5, desktop: 3, mobile: 2 });
  assert.deepEqual(auto(2000, 'www.bing.com', Object.assign({}, live, { signedIn: undefined }), st), { searches: 5, desktop: 3, mobile: 2 });
});

test('2.43.0: iframe wiring and native Tampermonkey auto-update header', () => {
  assert.match(source, /@updateURL\s+https:\/\/github\.com\/ezurinho\/rewards-automator\/releases\/latest\/download\/rewards-automator\.user\.js/);
  assert.match(source, /@downloadURL\s+https:\/\/github\.com\/ezurinho\/rewards-automator\/releases\/latest\/download\/rewards-automator\.user\.js/);
  assert.match(source, /@supportURL\s+https:\/\/github\.com\/ezurinho\/rewards-automator\/issues/);
  assert.match(source, /@version\s+3\.42\.0/);
  assert.match(source, /const VERSION = '3.42.0';/);
  const tick = extractFn('tick');
  const frameAt = tick.indexOf('if (iframeRun) { tickFrame(now); return; }');
  const dailyAt = tick.indexOf('tickDailySet(now)');
  assert.ok(frameAt > 0 && dailyAt > 0 && frameAt < dailyAt, 'the frame runner never runs tickDailySet on the user tab');
  assert.match(extractFn('watchdog'), /if \(iframeRun\) \{ watchdogFrame\(\); return; \}/);
  assert.match(extractFn('startNextSearch'), /if \(iframeRun\) \{\s*const f = ensureSearchFrame\(\);\s*f\.src = buildFrameSearchUrl\(query\);/);
  assert.match(extractFn('openWorkTab'), /if \(!forceTab && state\.running && !state\.dailyOnly && canFrameSearch\(\) && !iframeRun\) \{\s*return startFrameRun\(\);/);
  assert.match(extractFn('startRun'), /if \(canFrameSearch\(\)\) \{\s*startFrameRun\(\);\s*startNextSearch\(\);/);
  assert.match(extractFn('boot'), /resumeFrameRun\(\);/);
  assert.match(extractFn('simulateActivity'), /const fw = iframeRun \? \(searchFrame && searchFrame\.contentWindow\) : null;/);
  assert.match(extractFn('simulateActivity'), /if \(iframeRun && \(!fw \|\| !fd\)\) return;/);
  assert.match(extractFn('shutdownWorker'), /if \(typeof iframeRun !== 'undefined' && iframeRun\) \{/);
  assert.match(extractFn('fallbackToWorkTab'), /const opened = openWorkTab\(true\);/);
});
