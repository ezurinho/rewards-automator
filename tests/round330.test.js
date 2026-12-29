'use strict';

// 3.3.0 checks (no browser, no network):
// 1) the warm-up constants and the 3-day plan;
// 2) warm-up start, day math, now and end;
// 3) the warm-up caps the day searches, slows the gap and doubles the break;
// 4) warm-up blocks the odd tasks and the agent;
// 5) the task gates check the warm-up;
// 6) the agent round and the second pass skip during the warm-up;
// 7) the account back detection starts the warm-up;
// 8) the panel has the warm-up card and the I'm back button;
// 9) the panel has the health card (Advanced only);
// 10) healthScore is pure and scores gaps, fails, speed and hours;
// 11) the extension popup shows the warm-up and health cards and the I'm back button;
// 12) the hook payload carries the warm-up, the day searches and the health score;
// 13) the docs cover 3.3.0;
// 14) the Edge gate tool covers the warm-up, the health score, the cards and the I'm back button;
// 15) the popup gate tool checks the real popup with the real payload in Edge;
// 16) the render tool and the package cover 3.3.0.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

const agentConsts = source.slice(source.indexOf('    const JOURNAL_KEY = '), source.indexOf('\n', source.indexOf('    const AGENT_FORBIDDEN = ')) + 1);
const agentSrc = source.slice(source.indexOf('    function journalTypeOf(t) {'), source.indexOf('    // Pure: the last seven local days, oldest first'));
const healthSrc = source.slice(source.indexOf('    function healthScore(journal, now, st) {'), source.indexOf('    function agentCfgDefault() {'));
const dayKeySrc = source.slice(source.indexOf('    function agentDayKey(ts) {'), source.indexOf('    // Deterministic attribution'));
const warmupPureSrc = source.slice(source.indexOf('    function readWarmup() {'), source.indexOf('    function warmupStart(where, now) {'));
const warmupFullSrc = source.slice(source.indexOf('    function readWarmup() {'), source.indexOf('    // Pure: the last seven local days, oldest first'));
const daySrc = source.slice(source.indexOf('    function daySearches() {'), source.indexOf('    function bumpDaySearches() {'));
const delaySrc = source.slice(source.indexOf('    function delayForNext() {'), source.indexOf('    function markDailyDone() {'));
const breakSrc = source.slice(source.indexOf('    function breakDelay() {'), source.indexOf('    // 3.0.9: searches credited today, across runs. Safe mode stops at 30.'));
const breakConsts = source.slice(source.indexOf('    const BREAK_MIN_MS = '), source.indexOf('\n', source.indexOf('    const BREAK_MAX_MS = ')) + 1);

const at = (day, hour, min, sec) => new Date(2026, 11, day, hour, min || 0, sec || 0, 0).getTime();
const NOW = at(25, 20, 0);
const DAY = 86400000;
const RN = Date.now();

const jsonDeps = (store) => ({
  readJsonKey: (k, d) => { const v = store[k]; if (v == null || v === '') return d; if (typeof v === 'object') return v; try { const o2 = JSON.parse(String(v)); return o2 == null ? d : o2; } catch (e) { return d; } },
  writeJsonKey: (k, v) => { store[k] = JSON.stringify(v); }
});

function warmupLib(over) {
  const o = over || {};
  const store = o.store || {};
  const calls = { del: [], save: 0, render: 0, flash: [], stopBack: 0, startWarm: 0 };
  const state = o.state || {};
  const deps = Object.assign({
    GM_deleteValue: (k) => { calls.del.push(k); delete store[k]; },
    SUSPEND_KEY: 'ra_suspended_v1',
    state: state,
    stats: o.stats || {},
    suspendedNow: o.suspendedNow || (() => null),
    suspendTextHit: o.suspendTextHit || ((t) => /suspended/i.test(String(t || ''))),
    document: o.document || { body: { innerText: '' } },
    stopBackTimer: () => { calls.stopBack += 1; },
    startWarmupTimer: () => { calls.startWarm += 1; },
    save: () => { calls.save += 1; },
    render: () => { calls.render += 1; },
    flashStatus: (t) => { calls.flash.push(String(t)); }
  }, jsonDeps(store), o.deps || {});
  const names = Object.keys(deps);
  const body = agentConsts + '\n' + warmupFullSrc + '\nreturn { readWarmup, writeWarmup, warmupDay, warmupNow, warmupStart, warmupEnd, warmupDetectBack, agentBackCheck, warmupBlocks };';
  const fns = new Function(...names, body)(...names.map((n) => deps[n]));
  return { fns, store, state, calls };
}

function capLib(over) {
  const o = over || {};
  const store = o.store || {};
  const state = o.state || {};
  const deps = Object.assign(jsonDeps(store), {
    state: state,
    dailyDayKey: () => '2026-12-25',
    SAFE_SEARCHES_PER_DAY: 30
  }, o.deps || {});
  const names = Object.keys(deps);
  const body = agentConsts + '\n' + warmupPureSrc + '\n' + daySrc + '\nreturn { daySearches, daySearchesLeft };';
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

function delayLib(over) {
  const o = over || {};
  const store = o.store || {};
  const state = o.state || {};
  const deps = Object.assign(jsonDeps(store), { state: state }, o.deps || {});
  const names = Object.keys(deps);
  const body = agentConsts + '\n' + warmupPureSrc + '\n' + delaySrc + '\nreturn { delayForNext };';
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

function breakLib(over) {
  const o = over || {};
  const store = o.store || {};
  const deps = Object.assign(jsonDeps(store), {
    randInt: (min, max) => Math.floor(Math.random() * (max - min + 1)) + min
  }, o.deps || {});
  const names = Object.keys(deps);
  const body = agentConsts + '\n' + breakConsts + '\n' + warmupPureSrc + '\n' + breakSrc + '\nreturn { breakDelay };';
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

function healthLib() {
  const body = agentConsts + '\n' + dayKeySrc + '\n' + healthSrc + '\nreturn { healthScore };';
  return new Function(body)();
}

function agentLib(over) {
  const o = over || {};
  const store = o.store || {};
  const deps = Object.assign({
    GM_getValue: (k, d) => (k in store ? store[k] : d),
    GM_setValue: (k, v) => { store[k] = v; },
    GM_deleteValue: (k) => { delete store[k]; },
    render: () => {},
    save: () => {},
    state: o.state || {},
    stats: o.stats || {},
    suspendedNow: () => null,
    dailyDayKey: () => '2026-12-25',
    flashStatus: () => {},
    agentSig: '',
    rscTriedAt: 0,
    extrasTriedAt: 0,
    discoveryTriedAt: 0,
    claimTriedAt: 0,
    claimEdgeAt: 0,
    canHttpSearch: () => true,
    canFrameSearch: () => true,
    dailySetCollect: () => [],
    rscDailyCards: () => [],
    rewardsApiMode: () => true,
    location: { pathname: '/' },
    claimCards: () => [],
    claimCtaNodes: () => [],
    EDGE_API: false,
    postClaimServerAction: () => Promise.resolve({ ok: true }),
    document: {},
    maybeCompleteDailySetRsc: () => {},
    maybeCompleteExtrasRsc: () => {},
    maybeDiscovery: () => {},
    maybeClaim: () => {},
    maybeClaimEdge: () => {},
    maybeExploreQuiet: () => {},
    onDashboardPage: () => true,
    runDailyNow: () => true
  }, jsonDeps(store), o.deps || {});
  const names = Object.keys(deps);
  const body = agentConsts + '\n' + agentSrc + '\nreturn { readJournal, writeJournal, readAgentCfg, writeAgentCfg, readAgentMem, writeAgentMem, agentRunRound, agentRoundDue, agentSecondPassDue, agentStatus, warmupNow, warmupStart, warmupEnd, warmupBlocks, healthScore };';
  const fns = new Function(...names, body)(...names.map((n) => deps[n]));
  return { fns, store };
}

test('3.3.0: the warm-up constants and the 3-day plan', () => {
  assert.match(source, /const WARMUP_KEY = 'ra_warmup_v1';/);
  assert.match(source, /const WARMUP_DAYS = 3;/);
  assert.match(source, /const WARMUP_DAY_MS = 24 \* 3600 \* 1000;/);
  assert.match(source, /\{ day: 1, maxSearches: 10, gapMin: 120000, gapMax: 240000, extras: 'none', punch: false, quest: false, label: 'daily set and claim only' \},/);
  assert.match(source, /\{ day: 2, maxSearches: 15, gapMin: 90000, gapMax: 180000, extras: 'light', punch: false, quest: false, label: 'plus explore and more activities' \},/);
  assert.match(source, /\{ day: 3, maxSearches: 20, gapMin: 60000, gapMax: 150000, extras: 'light', punch: true, quest: false, label: 'plus punch cards' \}/);
  assert.match(source, /const HEALTH_SAFE_GAP_MS = 45000;/);
  assert.match(source, /const HEALTH_SAFE_PER_DAY = 30;/);
  assert.match(source, /const HEALTH_NIGHT_END_H = 6;/);
  assert.ok(agentConsts.includes("const WARMUP_KEY = 'ra_warmup_v1';"), 'the warm-up constants sit before AGENT_FORBIDDEN');
  assert.ok(agentConsts.includes('const HEALTH_SAFE_GAP_MS = 45000;'), 'the health constants sit before AGENT_FORBIDDEN');
  const plan = new Function(agentConsts + '\nreturn WARMUP_PLAN;')();
  assert.equal(plan.length, 3);
  assert.deepEqual(plan.map((p) => p.day), [1, 2, 3]);
  assert.deepEqual(plan.map((p) => p.maxSearches), [10, 15, 20]);
  assert.deepEqual(plan.map((p) => p.gapMin), [120000, 90000, 60000]);
  assert.deepEqual(plan.map((p) => p.gapMax), [240000, 180000, 150000]);
  assert.deepEqual(plan.map((p) => p.extras), ['none', 'light', 'light']);
  assert.deepEqual(plan.map((p) => p.punch), [false, false, true]);
  assert.deepEqual(plan.map((p) => p.quest), [false, false, false]);
});

test('3.3.0: warm-up start, day math, now and end', () => {
  const store = { ra_suspended_v1: JSON.stringify({ at: NOW - 1000, where: 'page' }) };
  const state = { suspended: { at: NOW - 1000 }, paused: 'suspended', pausedAt: 5, autoPaused: true, autoDaily: false, running: true, dailyOnly: true, workTab: true, pending: { q: 'x' }, nextAt: 9, breakUntil: 8 };
  const lib = warmupLib({ store, state });
  const w1 = lib.fns.warmupStart('button', NOW);
  assert.equal(w1.day, 1);
  assert.equal(w1.days, 3);
  assert.equal(w1.maxSearches, 10);
  assert.equal(w1.gapMin, 120000);
  assert.equal(w1.gapMax, 240000);
  assert.equal(w1.extras, 'none');
  assert.equal(w1.punch, false);
  assert.equal(w1.quest, false);
  assert.equal(w1.label, 'daily set and claim only');
  assert.equal(w1.at, NOW);
  assert.equal(w1.until, NOW + 3 * DAY);
  assert.deepEqual(lib.calls.del, ['ra_suspended_v1']);
  assert.equal(store.ra_suspended_v1, undefined, 'the suspension flag is cleared');
  assert.equal(JSON.parse(store.ra_warmup_v1).where, 'button');
  assert.equal(JSON.parse(store.ra_warmup_v1).at, NOW);
  assert.equal(state.suspended, null);
  assert.equal(state.paused, '');
  assert.equal(state.autoPaused, false);
  assert.equal(state.autoDaily, true);
  assert.equal(state.running, false);
  assert.equal(state.dailyOnly, false);
  assert.equal(state.workTab, false);
  assert.equal(state.pending, null);
  assert.equal(state.nextAt, 0);
  assert.equal(state.breakUntil, 0);
  assert.equal(lib.calls.stopBack, 1);
  assert.equal(lib.calls.startWarm, 1);
  assert.equal(lib.calls.save, 1);
  assert.equal(lib.calls.render, 1);
  assert.deepEqual(lib.calls.flash, ['Warm-up day 1 of 3: 10 searches, slow gaps']);
  assert.equal(lib.fns.warmupDay(NOW), 1);
  assert.equal(lib.fns.warmupDay(NOW + DAY - 1), 1);
  assert.equal(lib.fns.warmupDay(NOW + DAY), 2);
  assert.equal(lib.fns.warmupDay(NOW + 2 * DAY), 3);
  assert.equal(lib.fns.warmupDay(NOW + 3 * DAY), 0);
  assert.equal(lib.fns.warmupDay(NOW - 5000), 1, 'a clock before the start is still day 1');
  const w2 = lib.fns.warmupNow(NOW + DAY);
  assert.equal(w2.day, 2);
  assert.equal(w2.maxSearches, 15);
  assert.equal(w2.gapMin, 90000);
  assert.equal(w2.gapMax, 180000);
  assert.equal(w2.extras, 'light');
  assert.equal(w2.punch, false);
  assert.equal(w2.label, 'plus explore and more activities');
  const w3 = lib.fns.warmupNow(NOW + 2 * DAY + 1000);
  assert.equal(w3.day, 3);
  assert.equal(w3.maxSearches, 20);
  assert.equal(w3.gapMin, 60000);
  assert.equal(w3.gapMax, 150000);
  assert.equal(w3.punch, true);
  assert.equal(w3.label, 'plus punch cards');
  assert.equal(lib.fns.warmupNow(NOW + 3 * DAY), null);
  assert.equal(lib.fns.warmupEnd(NOW), true);
  assert.equal(store.ra_warmup_v1, undefined);
  assert.equal(lib.fns.warmupNow(NOW), null);
  assert.equal(lib.fns.warmupDay(NOW), 0);
  assert.equal(lib.fns.readWarmup(), null);
  assert.equal(lib.fns.warmupNow(NOW), null, 'no warm-up without a record');
});

test('3.3.0: the warm-up caps the day searches, slows the gap and doubles the break', () => {
  const store = { ra_warmup_v1: JSON.stringify({ at: RN, where: 'button' }) };
  const state = { daySearches: { day: '2026-12-25', n: 4 } };
  const cap = capLib({ store, state });
  assert.equal(cap.daySearches(), 4);
  assert.equal(cap.daySearchesLeft(), 6, 'day 1 caps at 10');
  store.ra_warmup_v1 = JSON.stringify({ at: RN - DAY, where: 'button' });
  assert.equal(cap.daySearchesLeft(), 11, 'day 2 caps at 15');
  store.ra_warmup_v1 = JSON.stringify({ at: RN - 2 * DAY, where: 'button' });
  assert.equal(cap.daySearchesLeft(), 16, 'day 3 caps at 20');
  delete store.ra_warmup_v1;
  assert.equal(cap.daySearchesLeft(), 26, 'no warm-up: the normal cap of 30');
  state.daySearches = { day: '2026-12-25', n: 12 };
  store.ra_warmup_v1 = JSON.stringify({ at: RN, where: 'button' });
  assert.equal(cap.daySearchesLeft(), 0, 'never below zero');
  state.daySearches = { day: '2026-12-24', n: 12 };
  assert.equal(cap.daySearchesLeft(), 10, 'yesterday does not count');

  const dstate = { minMs: 45000, maxMs: 150000 };
  const dl = delayLib({ store, state: dstate });
  store.ra_warmup_v1 = JSON.stringify({ at: RN, where: 'button' });
  for (let i = 0; i < 40; i += 1) { const v = dl.delayForNext(); assert.ok(v >= 120000 && v <= 240000, 'day 1 gap ' + v); }
  store.ra_warmup_v1 = JSON.stringify({ at: RN - DAY, where: 'button' });
  for (let i = 0; i < 40; i += 1) { const v = dl.delayForNext(); assert.ok(v >= 90000 && v <= 180000, 'day 2 gap ' + v); }
  store.ra_warmup_v1 = JSON.stringify({ at: RN - 2 * DAY, where: 'button' });
  for (let i = 0; i < 40; i += 1) { const v = dl.delayForNext(); assert.ok(v >= 60000 && v <= 150000, 'day 3 gap ' + v); }
  delete store.ra_warmup_v1;
  for (let i = 0; i < 40; i += 1) { const v = dl.delayForNext(); assert.ok(v >= 45000 && v <= 150000, 'normal gap ' + v); }

  const bl = breakLib({ store });
  store.ra_warmup_v1 = JSON.stringify({ at: RN, where: 'button' });
  for (let i = 0; i < 40; i += 1) { const v = bl.breakDelay(); assert.ok(v >= 720000 && v <= 2160000, 'warm-up break ' + v); }
  delete store.ra_warmup_v1;
  for (let i = 0; i < 40; i += 1) { const v = bl.breakDelay(); assert.ok(v >= 360000 && v <= 1080000, 'normal break ' + v); }
});

test('3.3.0: warm-up blocks the odd tasks and the agent', () => {
  const store = {};
  const lib = warmupLib({ store });
  const kinds = ['extras', 'punch', 'quest', 'agent', 'secondPass', 'other'];
  assert.deepEqual(kinds.map((k) => lib.fns.warmupBlocks(k)), [false, false, false, false, false, false], 'no warm-up: nothing is blocked');
  store.ra_warmup_v1 = JSON.stringify({ at: RN, where: 'button' });
  assert.deepEqual(kinds.map((k) => lib.fns.warmupBlocks(k)), [true, true, true, true, true, false], 'day 1 blocks extras, punch, quest, agent and the second pass');
  store.ra_warmup_v1 = JSON.stringify({ at: RN - DAY, where: 'button' });
  assert.deepEqual(kinds.map((k) => lib.fns.warmupBlocks(k)), [false, true, true, true, true, false], 'day 2 allows extras only');
  store.ra_warmup_v1 = JSON.stringify({ at: RN - 2 * DAY, where: 'button' });
  assert.deepEqual(kinds.map((k) => lib.fns.warmupBlocks(k)), [false, false, true, true, true, false], 'day 3 allows extras and punch cards');
  store.ra_warmup_v1 = JSON.stringify({ at: RN - 3 * DAY - 1000, where: 'button' });
  assert.deepEqual(kinds.map((k) => lib.fns.warmupBlocks(k)), [false, false, false, false, false, false], 'after 3 days nothing is blocked');
});

test('3.3.0: the task gates check the warm-up', () => {
  const head = (name) => {
    const a = source.indexOf('    function ' + name + '(');
    const b = source.indexOf('    async function ' + name + '(');
    const i = a >= 0 ? a : b;
    assert.ok(i >= 0, 'function ' + name);
    return source.slice(i, i + 700);
  };
  assert.ok(head('maybeCompleteExtrasRsc').includes("if (typeof warmupBlocks === 'function' && warmupBlocks('extras')) return;"));
  assert.ok(head('maybeDiscovery').includes("if (typeof warmupBlocks === 'function' && warmupBlocks('extras')) return;"));
  assert.ok(head('maybeExploreQuiet').includes("if (typeof warmupBlocks === 'function' && warmupBlocks('extras')) return true;"));
  assert.ok(head('completeFlyoutMoreOffers').includes("if (typeof warmupBlocks === 'function' && warmupBlocks('extras')) return false;"));
  assert.ok(head('completeBonusOffersRsc').includes("if (typeof warmupBlocks === 'function' && warmupBlocks('extras')) return false;"));
  assert.ok(head('completePunchCardsRsc').includes("if (typeof warmupBlocks === 'function' && warmupBlocks('punch')) return false;"));
  assert.ok(head('completeAppQuest').includes("if (typeof warmupBlocks === 'function' && warmupBlocks('quest')) return false;"));
  assert.match(source, /\.then\(function \(\) \{ return \(\(typeof state !== 'undefined' && state\.quickOnly\) \|\| \(typeof warmupBlocks === 'function' && warmupBlocks\('punch'\)\)\) \? false : completePunchCardsRsc\(window\); \}\)\n\s*\.then\(function \(\) \{ return \(\(typeof state !== 'undefined' && state\.quickOnly\) \|\| \(typeof warmupBlocks === 'function' && warmupBlocks\('quest'\)\)\) \? false : completeAppQuest\(window\); \}\)/);
  assert.match(source, /if \(typeof warmupNow === 'function' && warmupNow\(\)\) return \{ skipped: 'warmup' \};/);
  assert.match(source, /function agentRoundDue\(now\) \{\n        const t = now == null \? Date\.now\(\) : Number\(now\);\n        if \(typeof suspendedNow === 'function' && suspendedNow\(\)\) return false;\n        if \(typeof warmupNow === 'function' && warmupNow\(\)\) return false;/);
  assert.match(source, /function agentSecondPassDue\(now\) \{\n        const t = now == null \? Date\.now\(\) : Number\(now\);\n        if \(typeof suspendedNow === 'function' && suspendedNow\(\)\) return false;\n        if \(typeof warmupNow === 'function' && warmupNow\(\)\) return false;/);
});

test('3.3.0: the agent round and the second pass skip during the warm-up', () => {
  const store = { ra_warmup_v1: JSON.stringify({ at: RN, where: 'button' }) };
  const state = { captchaStop: false, running: false, dailyOnly: false, workTab: false, paused: '', autoDaily: true, autoPaused: false, secondPassDay: '' };
  const lib = agentLib({ store, state });
  const r = lib.fns.agentRunRound({ now: RN, force: true });
  assert.deepEqual(r, { skipped: 'warmup' });
  assert.equal(lib.fns.agentRoundDue(RN + 7 * 3600000), false);
  lib.fns.writeAgentCfg({ version: 1, via: {}, gapMs: 1200, earn: { keep: false, secondPass: new Date(RN).getHours() } });
  assert.equal(lib.fns.agentSecondPassDue(RN), false);
  delete store.ra_warmup_v1;
  assert.equal(lib.fns.agentRoundDue(RN + 7 * 3600000), false, 'no journal and no round yet');
  lib.fns.writeJournal({ items: [{ at: RN - 60000, t: 'search', ok: true, pts: 5, via: 'http', err: '' }] });
  assert.equal(lib.fns.agentRoundDue(RN + 7 * 3600000), true, 'after the warm-up the round is due again');
  assert.equal(lib.fns.agentSecondPassDue(RN), true, 'after the warm-up the second pass is due again');
});

test('3.3.0: the account back detection starts the warm-up', () => {
  const store = { ra_suspended_v1: JSON.stringify({ at: NOW, where: 'page' }) };
  const state = { suspended: { at: NOW, where: 'page' }, paused: 'suspended' };
  const lib = warmupLib({ store, state, suspendedNow: () => null });
  assert.equal(lib.fns.warmupDetectBack(NOW), true);
  assert.equal(lib.fns.warmupNow(NOW).day, 1);
  assert.equal(JSON.parse(store.ra_warmup_v1).where, 'agent');
  assert.equal(store.ra_suspended_v1, undefined);
  assert.equal(state.suspended, null);
  assert.equal(state.autoDaily, true);

  const store2 = {};
  const state2 = { suspended: { at: NOW } };
  const lib2 = warmupLib({ store: store2, state: state2, suspendedNow: () => ({ at: NOW, where: 'page' }) });
  assert.equal(lib2.fns.warmupDetectBack(NOW), false, 'still suspended: no warm-up');
  assert.equal(lib2.fns.agentBackCheck(NOW), false);
  assert.equal(store2.ra_warmup_v1, undefined);

  const store3 = {};
  const state3 = { suspended: { at: NOW } };
  const lib3 = warmupLib({ store: store3, state: state3, stats: { signedIn: true, points: 9346 }, suspendedNow: () => ({ at: NOW }), document: { body: { innerText: 'Available points 9,346 · streak 111 days' } } });
  assert.equal(lib3.fns.agentBackCheck(NOW), true, 'points show and no suspension text: the account is back');
  assert.equal(lib3.fns.warmupNow(NOW).day, 1);
  assert.equal(JSON.parse(store3.ra_warmup_v1).where, 'agent');
  assert.equal(store3.ra_suspended_v1, undefined);

  const store4 = {};
  const lib4 = warmupLib({ store: store4, state: { suspended: { at: NOW } }, stats: { signedIn: true, points: 0 }, suspendedNow: () => ({ at: NOW }), document: { body: { innerText: 'Available points 0' } } });
  assert.equal(lib4.fns.agentBackCheck(NOW), false, 'no points: still suspended');
  assert.equal(store4.ra_warmup_v1, undefined);

  const store5 = {};
  const lib5 = warmupLib({ store: store5, state: { suspended: { at: NOW } }, stats: { signedIn: true, points: 9346 }, suspendedNow: () => ({ at: NOW }), document: { body: { innerText: 'Your Microsoft Rewards account has been suspended' } } });
  assert.equal(lib5.fns.agentBackCheck(NOW), false, 'suspension text on the page: still suspended');
  assert.equal(store5.ra_warmup_v1, undefined);

  const store6 = {};
  const lib6 = warmupLib({ store: store6, state: { suspended: { at: NOW } }, stats: { signedIn: false, points: 9346 }, suspendedNow: () => ({ at: NOW }), document: { body: { innerText: 'Available points 9,346' } } });
  assert.equal(lib6.fns.agentBackCheck(NOW), false, 'signed out: still suspended');
  assert.equal(store6.ra_warmup_v1, undefined);

  const store7 = {};
  const lib7 = warmupLib({ store: store7, state: {}, suspendedNow: () => null });
  assert.equal(lib7.fns.warmupDetectBack(NOW), false, 'no flag and no suspended state: nothing to do');
  assert.equal(store7.ra_warmup_v1, undefined);
});

test('3.3.0: the panel has the warm-up card and the I\'m back button', () => {
  assert.match(source, /const wuDay = el\('span', \{ class: 'wu-day', text: 'day 1 of 3' \}\);/);
  assert.match(source, /const wuEnd = el\('button', \{ class: 'wu-end', type: 'button', text: 'end warm-up', title: 'End the warm-up and go back to the normal pace', 'aria-label': 'End the warm-up and go back to the normal pace', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); warmupEnd\(\); \} \} \}\);/);
  assert.match(source, /const wuLine = el\('div', \{ class: 'wu-line', text: '' \}\);/);
  assert.match(source, /const wuFill = el\('i', \{ class: 'wu-fill' \}\);/);
  assert.match(source, /const wuRail = el\('div', \{ class: 'wu-rail', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': 'Warm-up day progress' \}, wuFill\);/);
  assert.match(source, /const wuDays = el\('div', \{ class: 'wu-days', 'aria-hidden': 'true' \}, WARMUP_PLAN\.map\(function \(p\) \{ return el\('span', \{ class: 'wu-pip', 'data-day': String\(p\.day\), text: 'day ' \+ p\.day \}\); \}\)\);/);
  assert.match(source, /const warmupCard = el\('section', \{ class: 'warmupcard', hidden: true, 'aria-label': 'Warm-up' \},\n            el\('div', \{ class: 'wu-head' \}, el\('span', \{ class: 'wu-ico', 'aria-hidden': 'true' \}, icon\('leaf', 12\)\), el\('span', \{ class: 'wu-title', text: 'Warm-up' \}\), wuDay, wuEnd\),\n            wuLine, wuRail, wuDays\);/);
  assert.match(source, /card\.insertBefore\(warmupCard, suspBanner\);/);
  assert.match(source, /Object\.assign\(refs, \{ warmupCard: warmupCard, wuDay: wuDay, wuLine: wuLine, wuRail: wuRail, wuFill: wuFill, wuDays: wuDays, wuEnd: wuEnd, healthCard: healthCard, hlScore: hlScore, hlLevel: hlLevel, hlBar: hlBar, hlFill: hlFill, hlWarn: hlWarn, hlTips: hlTips, hlParts: hlPartNodes \}\);/);
  assert.match(source, /refs\.wuDay\.textContent = 'day ' \+ w\.day \+ ' of ' \+ w\.days;/);
  assert.match(source, /refs\.wuLine\.textContent = w\.maxSearches \+ ' searches today · gaps ' \+ Math\.round\(w\.gapMin \/ 60000\) \+ '–' \+ Math\.round\(w\.gapMax \/ 60000\) \+ ' min · ' \+ w\.label;/);
  assert.match(source, /refs\.wuFill\.style\.width = pct \+ '%';/);
  assert.match(source, /refs\.wuRail\.title = 'today ' \+ done \+ ' of ' \+ w\.maxSearches \+ ' searches';/);
  assert.match(source, /pips\[i\]\.classList\.toggle\('on', d === w\.day\);/);
  assert.match(source, /pips\[i\]\.classList\.toggle\('done', d < w\.day\);/);
  assert.match(source, /if \(refs\.warmupCard\) refs\.warmupCard\.hidden = !\(typeof warmupNow === 'function' && warmupNow\(\)\);/);
  assert.match(source, /paintAgent\(\);\n        paintWarmup\(\);\n        paintHealth\(\);/);
  assert.match(source, /if \(suspNow\) startBackTimer\(\); else stopBackTimer\(\);/);
  assert.match(source, /if \(typeof startWarmupTimer === 'function'\) startWarmupTimer\(\);/);
  assert.match(source, /backTimer = setInterval\(function \(\) \{\n            try \{ refreshStats\(false\); \} catch \(e\) \{ \/\* optional \*\/ \}\n            try \{ agentBackCheck\(Date\.now\(\)\); \} catch \(e\) \{ \/\* optional \*\/ \}\n        \}, 300000\);/);
  assert.match(source, /warmupTimer = setInterval\(function \(\) \{\n            try \{ if \(typeof warmupDetectBack === 'function'\) warmupDetectBack\(Date\.now\(\)\); \} catch \(e\) \{ \/\* optional \*\/ \}\n        \}, 60000\);/);
  assert.match(source, /el\('div', \{ class: 'susp-actions' \},\n                el\('a', \{ class: 'susp-link', href: 'https:\/\/rewards\.bing\.com\/support', target: '_blank', rel: 'noopener', text: 'How to appeal →' \}\),\n                el\('button', \{ class: 'susp-back', type: 'button', text: "I'm back", title: 'The account is back: start the 3-day warm-up', 'aria-label': 'The account is back: start the 3-day warm-up', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); warmupStart\('button'\); \} \} \}\)\n            \)/);
  assert.match(source, /leaf: 'M5 21c0-8 5-14 14-16-1 9-6 14-14 16zm2-2c4-1 7-4 9-9-4 1-7 4-9 9z',/);
  assert.match(source, /heart: 'M12 21s-7\.5-4\.6-9\.7-9\.2C\.7 8\.4 2\.6 5 6 5c2 0 3\.4 1 4\.5 2\.4L12 9l1\.5-1\.6C14\.6 6 16 5 18 5c3\.4 0 5\.3 3\.4 3\.7 6\.8C19\.5 16\.4 12 21 12 21z'/);
});

test('3.3.0: the panel has the health card (Advanced only)', () => {
  assert.match(source, /const hlScore = el\('b', \{ class: 'hl-score', text: '100' \}\);/);
  assert.match(source, /const hlLevel = el\('span', \{ class: 'hl-level', text: 'good' \}\);/);
  assert.match(source, /const hlFill = el\('i', \{ class: 'hl-fill' \}\);/);
  assert.match(source, /const hlBar = el\('div', \{ class: 'hl-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '100', 'aria-label': 'Health score' \}, hlFill\);/);
  assert.match(source, /\['gaps', 'fails', 'speed', 'hours'\]\.map\(function \(k\) \{/);
  assert.match(source, /const row = el\('div', \{ class: 'hl-part', 'data-part': k \}, el\('span', \{ class: 'hl-part-k', text: k \}\), el\('span', \{ class: 'hl-part-bar' \}, fill\), val\);/);
  assert.match(source, /const hlWarn = el\('div', \{ class: 'hl-warn', hidden: true, role: 'status', text: '' \}\);/);
  assert.match(source, /const hlTips = el\('div', \{ class: 'hl-tips', text: '' \}\);/);
  assert.match(source, /const healthCard = el\('section', \{ class: 'healthcard', hidden: true, 'aria-label': 'Health score' \},\n            el\('div', \{ class: 'hl-head' \}, el\('span', \{ class: 'hl-title', text: 'Health score' \}\), hlLevel\),\n            el\('div', \{ class: 'hl-top' \}, el\('span', \{ class: 'hl-num' \}, hlScore, el\('span', \{ class: 'hl-of', text: '\/100' \}\)\), hlBar\),\n            hlParts, hlWarn, hlTips\);/);
  assert.match(source, /card\.insertBefore\(healthCard, agentCard\);/);
  assert.match(source, /const show = !!h && uiMode === 'advanced';/);
  assert.match(source, /refs\.healthCard\.hidden = !show;/);
  assert.match(source, /refs\.hlScore\.textContent = String\(h\.score\);/);
  assert.match(source, /refs\.hlLevel\.setAttribute\('data-level', h\.level\);/);
  assert.match(source, /refs\.healthCard\.setAttribute\('data-level', h\.level\);/);
  assert.match(source, /refs\.hlFill\.style\.width = h\.score \+ '%';/);
  assert.match(source, /refs\.hlBar\.setAttribute\('aria-valuenow', String\(h\.score\)\);/);
  assert.match(source, /refs\.hlBar\.title = 'health ' \+ h\.score \+ ' of 100 \(' \+ h\.level \+ '\)';/);
  assert.match(source, /node\.val\.textContent = String\(v\);/);
  assert.match(source, /node\.fill\.style\.width = Math\.round\(v \/ 25 \* 100\) \+ '%';/);
  assert.match(source, /node\.row\.setAttribute\('data-low', v < 18 \? 'true' : 'false'\);/);
  assert.match(source, /refs\.hlWarn\.textContent = h\.warn \|\| '';/);
  assert.match(source, /refs\.hlWarn\.hidden = !h\.warn;/);
  assert.match(source, /refs\.hlTips\.textContent = \(h\.tips \|\| \[\]\)\.join\(' · '\);/);
  assert.match(source, /'\.warmupcard\{margin:8px 14px 0;padding:9px 10px 8px;border-radius:14px;border:1px solid color-mix\(in srgb,var\(--ok\) 34%,var\(--line\)\);background:linear-gradient\(160deg,color-mix\(in srgb,var\(--ok\) 9%,var\(--panel\)\) 0%,var\(--panel\) 62%\)\}',/);
  assert.match(source, /'\.warmupcard\[hidden\]\{display:none\}',/);
  assert.match(source, /'\.healthcard\[hidden\]\{display:none\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.healthcard\{display:none\}',/);
  assert.match(source, /'\.hl-warn\[hidden\]\{display:none\}',/);
  assert.match(source, /'\.wu-pip\.on\{color:var\(--brass-ink\);background:var\(--ok\);border-color:var\(--ok\)\}',/);
  assert.match(source, /'\.healthcard\[data-level="bad"\] \.hl-fill\{background:var\(--bad\)\}',/);
  assert.match(source, /'\.hl-part\[data-low="true"\] \.hl-part-fill\{background:var\(--warn\)\}',/);
  assert.match(source, /'\.susp-actions\{display:flex;align-items:center;gap:8px;flex-wrap:wrap\}',/);
  assert.match(source, /'\.susp-back\{font-size:10\.5px;font-weight:800;color:var\(--brass-ink\);background:var\(--brass\);border:1px solid var\(--brass\);border-radius:8px;padding:3px 9px;cursor:pointer\}',/);
  const css = source.slice(source.indexOf("'.agentcard{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css.slice(0, css.indexOf("].join('\\n')"))), false, 'the warm-up and health CSS have no hex colors');
});

test('3.3.0: healthScore is pure and scores gaps, fails, speed and hours', () => {
  const { healthScore } = healthLib();
  const yAt = (h, m, s) => { const d = new Date(NOW); d.setDate(d.getDate() - 1); d.setHours(h, m || 0, s || 0, 0); return d.getTime(); };
  const good = [];
  for (let i = 0; i < 10; i += 1) good.push({ at: yAt(8 + i, 0), t: 'search', ok: true, pts: 5, via: 'http', err: '' });
  const hg = healthScore({ items: good }, NOW, {});
  assert.equal(hg.score, 100);
  assert.equal(hg.level, 'good');
  assert.equal(hg.warn, '');
  assert.deepEqual(hg.parts, { gaps: 25, fails: 25, speed: 25, hours: 25 });
  assert.deepEqual(hg.tips, ['the pace looks normal']);
  assert.equal(hg.runs, 10);
  assert.equal(hg.okRate, 100);
  assert.equal(hg.medianGap, 3600000);
  assert.equal(hg.maxDay, 10);

  const fast = [];
  for (let i = 0; i < 5; i += 1) { fast.push({ at: yAt(9 + i, 0), t: 'search', ok: true, pts: 5, via: 'http', err: '' }); fast.push({ at: yAt(9 + i, 0, 5), t: 'search', ok: true, pts: 5, via: 'http', err: '' }); }
  const hf = healthScore({ items: fast }, NOW, {});
  assert.equal(hf.parts.gaps, 0);
  assert.equal(hf.parts.fails, 25);
  assert.equal(hf.parts.speed, 25);
  assert.equal(hf.parts.hours, 25);
  assert.equal(hf.score, 75);
  assert.equal(hf.level, 'ok');
  assert.equal(hf.warn, 'too fast: searches 5 s apart (safe 45 s or more)');
  assert.deepEqual(hf.tips, ['slow the search gap']);
  assert.equal(hf.medianGap, 5000);

  const many = [];
  for (let i = 0; i < 40; i += 1) many.push({ at: yAt(1, i), t: 'search', ok: true, pts: 5, via: 'http', err: '' });
  const hm = healthScore({ items: many }, NOW, {});
  assert.equal(hm.parts.speed, 15);
  assert.equal(hm.warn, 'too fast: 40 searches in one day (safe cap 30)');
  assert.ok(hm.tips.includes('fewer searches a day'));
  assert.ok(hm.tips.includes('keep the activity in the day'), '40 searches in one hour at night');
  assert.equal(hm.score, 65);
  assert.equal(hm.level, 'warn');

  const fails = [];
  for (let i = 0; i < 10; i += 1) fails.push({ at: yAt(8 + i, 0), t: 'daily', ok: i < 2, pts: i < 2 ? 10 : 0, via: 'reportActivity', err: i < 2 ? '' : 'stale-action' });
  const hx = healthScore({ items: fails }, NOW, {});
  assert.equal(hx.parts.fails, 3);
  assert.equal(hx.okRate, 20);
  assert.ok(hx.tips.includes('failures are high: read the journal'));
  assert.equal(hx.score, 78);
  assert.equal(hx.level, 'ok');

  const he = healthScore({ items: [] }, NOW, {});
  assert.equal(he.score, 100);
  assert.equal(he.level, 'good');
  assert.equal(he.runs, 0);
  assert.deepEqual(he.tips, ['no tasks yet: the score starts at 100']);
  assert.equal(he.medianGap, null);

  const night = [];
  for (let i = 0; i < 6; i += 1) night.push({ at: yAt(2, i), t: 'search', ok: true, pts: 5, via: 'http', err: '' });
  const hn = healthScore({ items: night }, NOW, {});
  assert.equal(hn.parts.hours, 0);
  assert.ok(hn.tips.includes('keep the activity in the day'));
  assert.equal(hn.score, 75);

  const today = [];
  for (let i = 0; i < 31; i += 1) today.push({ at: at(25, 0, i), t: 'search', ok: true, pts: 5, via: 'http', err: '' });
  const ht = healthScore({ items: today }, NOW, {});
  assert.equal(ht.today, 31);
  assert.equal(ht.parts.speed, 10);
  assert.equal(ht.warn, 'too fast: 31 searches today (safe cap 30)');
  assert.equal(ht.score, 60);
  assert.equal(ht.level, 'warn');

  const bad = [];
  for (let i = 0; i < 61; i += 1) bad.push({ at: yAt(2, 0, i * 5), t: 'search', ok: true, pts: 5, via: 'http', err: '' });
  const hb = healthScore({ items: bad }, NOW, {});
  assert.equal(hb.parts.gaps, 0);
  assert.equal(hb.parts.speed, 0);
  assert.equal(hb.parts.hours, 0);
  assert.equal(hb.score, 25);
  assert.equal(hb.level, 'bad');
  assert.equal(hb.warn, 'too fast: searches 5 s apart (safe 45 s or more)');

  const old = [{ at: NOW - 4 * DAY, t: 'search', ok: false, pts: 0, via: 'http', err: 'x' }];
  const ho = healthScore({ items: old }, NOW, {});
  assert.equal(ho.runs, 0);
  assert.equal(ho.score, 100);
});

test('3.3.0: the extension popup shows the warm-up and health cards and the I\'m back button', () => {
  const manifest = JSON.parse(ext('manifest.json'));
  assert.equal(manifest.version, '3.49.0');
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0 - Edge extension background/);
  const html = ext('popup.html');
  assert.match(html, /v3\.49\.0/);
  assert.match(html, /<div class="susp-actions">/);
  assert.match(html, /<button class="susp-back" id="suspBack" type="button">I'm back<\/button>/);
  assert.match(html, /<section class="warmup" id="warmup" hidden aria-label="Warm-up">/);
  assert.match(html, /<span class="warmup-day" id="warmupDay">day 1 of 3<\/span>/);
  assert.match(html, /<div class="warmup-line" id="warmupLine">–<\/div>/);
  assert.match(html, /<div class="warmup-rail" id="warmupRail"><span class="warmup-fill" id="warmupFill"><\/span><\/div>/);
  assert.match(html, /<div class="warmup-days" id="warmupDays"><\/div>/);
  assert.match(html, /<section class="health" id="health" hidden aria-label="Health score">/);
  assert.match(html, /<span class="health-level" id="healthLevel">good<\/span>/);
  assert.match(html, /<b id="healthScore">100<\/b>/);
  assert.match(html, /<span class="health-fill" id="healthFill"><\/span>/);
  assert.match(html, /<div class="health-parts" id="healthParts"><\/div>/);
  assert.match(html, /<div class="health-warn" id="healthWarn" hidden><\/div>/);
  const js = ext('popup.js');
  assert.match(js, /let version = '3\.49\.0';/);
  assert.match(js, /\$\('suspBack'\)\.hidden = !suspended;/);
  assert.match(js, /const wu = st && st\.warmup \? st\.warmup : null;/);
  assert.match(js, /\$\('warmupDay'\)\.textContent = 'day ' \+ wu\.day \+ ' of ' \+ wu\.days;/);
  assert.match(js, /\$\('warmupLine'\)\.textContent = wu\.maxSearches \+ ' searches today · gaps ' \+ Math\.round\(wu\.gapMin \/ 60000\) \+ '–' \+ Math\.round\(wu\.gapMax \/ 60000\) \+ ' min · ' \+ wu\.label;/);
  assert.match(js, /\$\('warmupFill'\)\.style\.width = pct \+ '%';/);
  assert.match(js, /\$\('warmupRail'\)\.title = 'today ' \+ fmt\(done\) \+ ' of ' \+ wu\.maxSearches \+ ' searches';/);
  assert.match(js, /pip\.className = 'warmup-pip' \+ \(d === wu\.day \? ' on' : d < wu\.day \? ' done' : ''\);/);
  assert.match(js, /const hl = st && st\.health \? st\.health : null;/);
  assert.match(js, /\$\('healthScore'\)\.textContent = String\(hl\.score\);/);
  assert.match(js, /\$\('healthLevel'\)\.setAttribute\('data-level', hl\.level\);/);
  assert.match(js, /\$\('healthFill'\)\.style\.width = hl\.score \+ '%';/);
  assert.match(js, /row\.className = 'health-part';/);
  assert.match(js, /\$\('suspBack'\)\.addEventListener\('click', function \(\) \{ command\('back'\); \}\);/);
  const css = ext('popup.css');
  assert.match(css, /\.susp-actions \{ display: flex; align-items: center; gap: 8px; flex-wrap: wrap; \}/);
  assert.match(css, /\.susp-back \{ font: 800 10\.5px\/1 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; color: var\(--brass-ink\); background: var\(--brass\); border: 1px solid var\(--brass\); border-radius: 8px; padding: 4px 9px; cursor: pointer; \}/);
  assert.match(css, /\.warmup\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.warmup-pip\.on \{ color: var\(--brass-ink\); background: var\(--ok\); border-color: var\(--ok\); \}/);
  assert.match(css, /\.health\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.health-level\[data-level="bad"\] \{ color: var\(--bad\); \}/);
  assert.match(css, /\.health-part\[data-low="true"\] \.health-part-fill \{ background: var\(--warn\); \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.pill\[data-state="running"\]::before \{ animation: none; \} \.btn, \.rail-fill \{ transition: none; \} \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.warmup-fill, \.health-fill \{ transition: none; \} \}/);
});

test('3.3.0: the hook payload carries the warm-up, the day searches and the health score', () => {
  assert.match(source, /warmup: \(typeof warmupNow === 'function' \? warmupNow\(\) : null\),\n                    daySearches: \(typeof daySearches === 'function' \? daySearches\(\) : null\),\n                    health: \(typeof healthScore === 'function' \? healthScore\(readJournal\(\), Date\.now\(\), state\) : null\),\n                    guard: \(typeof streakGuard === 'function' && stats\.signedIn !== false\) \? \(function \(\) \{/);
  assert.match(source, /back: function \(\) \{ warmupStart\('popup'\); return true; \},\n            endWarmup: function \(\) \{ warmupEnd\(\); return true; \}/);
  assert.match(source, /health: healthScore\(readJournal\(\), Date\.now\(\), state\),\n            warmup: warmupNow\(\),/);
  assert.match(source, /warmupNow: warmupNow,\n                warmupStart: warmupStart,\n                warmupEnd: warmupEnd,\n                warmupDetectBack: warmupDetectBack,\n                agentBackCheck: agentBackCheck,\n                warmupBlocks: warmupBlocks,\n                healthScore: healthScore,/);
  assert.match(source, /if \(typeof startWarmupTimer === 'function'\) startWarmupTimer\(\);\n        if \(!APP_VIEWER\) \{ resumeFrameRun\(\); resumeHttpRun\(\); \}/);
  const lib = agentLib({ store: { ra_warmup_v1: JSON.stringify({ at: RN, where: 'button' }) } });
  const st = lib.fns.agentStatus();
  assert.equal(st.warmup.day, 1);
  assert.equal(st.warmup.maxSearches, 10);
  assert.equal(st.health.score, 100);
  assert.equal(st.health.level, 'good');
  assert.equal(st.health.runs, 0);
});

test('3.3.0: the docs cover 3.3.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs/SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs/AGENT.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.3.0.md'), 'utf8');
  assert.match(readme, /## What 3\.3\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(readme, /Warm-up after a suspension/);
  assert.match(readme, /3-day warm-up/);
  assert.match(readme, /ra_warmup_v1/);
  assert.match(readme, /healthScore\(journal, now, state\)/);
  assert.match(readme, /too fast: 40 searches today \(safe cap 30\)/);
  assert.match(readme, /tools\/popup-gate\.mjs/);
  assert.match(readme, /New in 3\.3\.0: warm-up, health score, popup check · appeal helper, smarter agent, popup polish · AI agent, task journal, safer fixes/);
  assert.match(readme, /tests\/round330\.test\.js/);
  assert.match(changelog, /^## 3\.3\.0 - 2026-12-25/m);
  assert.match(changelog, /Warm-up after a suspension/);
  assert.match(changelog, /healthScore\(journal, now, state\)/);
  assert.match(changelog, /tools\/popup-gate\.mjs/);
  assert.match(safety, /## After the account is back/);
  assert.match(safety, /ra_suspended_v1/);
  assert.match(safety, /3-day warm-up/);
  assert.match(safety, /Day 1: 10 searches, gaps of 2 to 4 minutes, Daily set and claim only\./);
  assert.match(safety, /Day 2: 15 searches, gaps of 1\.5 to 3 minutes, plus Explore and More activities\./);
  assert.match(safety, /Day 3: 20 searches, gaps of 1 to 2\.5 minutes, plus punch cards\./);
  assert.match(safety, /health score/);
  assert.match(agentDoc, /## Health score \(3\.3\.0\)/);
  assert.match(agentDoc, /## Warm-up after a suspension \(3\.3\.0\)/);
  assert.match(agentDoc, /warmupStart\(where, now\)/);
  assert.match(agentDoc, /warmupBlocks\(kind\)/);
  assert.match(doc, /# Round 3\.3\.0 — warm-up, health score, popup check/);
  assert.match(doc, /## 1\. Research/);
  assert.match(doc, /## 2\. Design/);
  assert.match(doc, /### Warm-up/);
  assert.match(doc, /### Health score/);
  assert.match(doc, /### Popup check/);
  assert.match(doc, /Limiting your searches in Microsoft Rewards/);
  assert.match(doc, /window\.__RA_EXT_HOOK__\.status\(\)/);
  assert.match(doc, /tools\/popup-gate\.mjs/);
});

test('3.3.0: the Edge gate tool covers the warm-up, the health score, the cards and the I\'m back button', () => {
  const tool = fs.readFileSync(path.join(root, 'tools/agent-gate.mjs'), 'utf8');
  assert.match(tool, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(tool, /add\('warmup',/);
  assert.match(tool, /add\('warmupSkip',/);
  assert.match(tool, /add\('health',/);
  assert.match(tool, /add\('cards',/);
  assert.match(tool, /add\('back',/);
  assert.match(tool, /A\.warmupStart\('gate', NOW\)/);
  assert.match(tool, /A\.healthScore\(\{ items: hGood \}, NOW, A\.state\)/);
  assert.match(tool, /\.suspbanner \.susp-back/);
  assert.match(tool, /ext\.version === '3\.49\.0'/);
  const gate = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  assert.equal(gate.ok, true);
  assert.equal(gate.edge, '159.0.4402.78');
  assert.equal(gate.version, '3.49.0');
  assert.deepEqual(gate.errors, []);
  const names = gate.checks.map((c) => c.name);
  for (const n of ['warmup', 'warmupSkip', 'health', 'cards', 'back']) assert.ok(names.includes(n), 'gate check ' + n);
  assert.ok(gate.checks.every((c) => c.ok === true), 'every gate check passes');
  assert.ok(gate.checks.length >= 48, 'at least 26 gate checks');
});

test('3.3.0: the popup gate tool checks the real popup with the real payload in Edge', () => {
  const tool = fs.readFileSync(path.join(root, 'tools/popup-gate.mjs'), 'utf8');
  assert.match(tool, /msedge\.exe/);
  assert.match(tool, /popup-gate\.json/);
  assert.match(tool, /extension', 'popup\.html'/);
  assert.match(tool, /window\.__RA_EXT_HOOK__\.status\(\)/);
  assert.match(tool, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(tool, /add\('payload',/);
  assert.match(tool, /add\('payloadSuspended',/);
  assert.match(tool, /add\('popup',/);
  assert.match(tool, /add\('popupWarmup',/);
  assert.match(tool, /add\('popupHealth',/);
  assert.match(tool, /add\('popupAgent',/);
  assert.match(tool, /add\('popupSuspended',/);
  assert.match(tool, /add\('popupAppealCopy',/);
  assert.match(tool, /add\('popupBack',/);
  const gate = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(gate.ok, true);
  assert.equal(gate.edge, '159.0.4402.78');
  assert.equal(gate.browser, '159.0.4402.78');
  assert.equal(gate.version, '3.49.0');
  assert.deepEqual(gate.errors, []);
  assert.deepEqual(gate.checks.map((c) => c.name), ['payload', 'payloadForecast', 'payloadRisk', 'payloadSuspended', 'popup', 'popupPlan', 'popupDone', 'popupTrend', 'popupCompact', 'popupSmall', 'popupTier', 'popupTierNext', 'popupQuiet', 'popupTarget', 'popupWeekend', 'popupSnooze', 'popupSnooze15', 'popupWeekTarget', 'popupWeekTargetLine', 'popupWarmup', 'popupHealth', 'popupForecast', 'popupGoal', 'popupWeek', 'popupWeekBars', 'popupWeekGoal', 'popupMoney', 'popupQuick', 'popupQuickClick', 'popupSourcesCopy', 'popupRestore', 'popupRestoreCopy', 'popupRestoreClose', 'popupSmallFixes', 'popupMonth', 'popupCopy', 'popupYear', 'popupCopyYear', 'popupAgent', 'popupRepoAgent', 'popupRisk', 'popupRiskCta', 'popupBadge', 'popupPause', 'popupOnboard', 'popupUpdateIdle', 'popupOnboardOpen', 'popupUpdate', 'popupUpdateCheck', 'popupUpdateReady', 'popupUpdateNow', 'popupSuspended', 'popupAppealCopy', 'popupBack']);
  assert.ok(gate.checks.every((c) => c.ok === true), 'every popup gate check passes');
});

test('3.3.0: the render tool and the package cover 3.3.0', () => {
  const render = fs.readFileSync(path.join(root, 'tools/render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /ra_warmup_v1: JSON\.stringify\(\{ at: now, where: 'button' \}\)/);
  assert.match(render, /panel-warmup-1440x900\.png/);
  assert.match(render, /panel-warmup-advanced-1440x900\.png/);
  assert.match(render, /panel-health-1440x900\.png/);
  assert.match(render, /result\.warmup = \{ simple: simple, advanced: advanced, ended: ended \};/);
  assert.match(render, /result\.health = \{ simple: simple, advanced: advanced \};/);
  assert.match(render, /result\.appeal\.simple\.backShown === true && result\.appeal\.simple\.backText === "I'm back"/);
  assert.match(render, /result\.warmup\.simple\.day === 'day 1 of 3'/);
  assert.match(render, /result\.warmup\.ended\.shown === false && result\.warmup\.ended\.stored === ''/);
  assert.match(render, /result\.health\.advanced\.score === '75'/);
  assert.match(render, /result\.health\.advanced\.parts\.join\('\|'\) === 'gaps:0\|fails:25\|speed:25\|hours:25'/);
  assert.match(render, /result\.health\.advanced\.warn === 'too fast: searches 5 s apart \(safe 45 s or more\)'/);
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.3.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(sums, /rewards-automator\.user\.js/);
});
