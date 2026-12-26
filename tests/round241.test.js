'use strict';

// 2.41.1 checks (no browser, no network): full auto without a Start button.
// Auto is on by default, starts on every Bing and Rewards tab, falls back to
// the plain daily plan when live counters do not arrive, retries by itself
// after a verification pause, and the panel button only pauses or resumes it.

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

const TODAY = '2026-12-22';

const fallback = (dailyDone) => new Function('todayKey', 'dailyDayKey', 'dailyDoneToday', 'AUTO_FALLBACK_DELAY_MS', 'AUTO_FALLBACK_SEARCHES',
  extractFn('autoFallbackPlan') + '\nreturn autoFallbackPlan;')(() => TODAY, () => TODAY, () => !!dailyDone, 9000, 20);

const baseState = (extra) => Object.assign({
  autoDaily: true, autoPaused: false, workTab: false, running: false, paused: '',
  autoCooldownUntil: 0, fallbackDay: ''
}, extra || {});

test('2.41.1: fallback plan starts after the grace period when live counters are missing', () => {
  const auto = fallback(false);
  const now = 1000000;
  assert.deepEqual(auto(now, 'rewards.bing.com', null, baseState(), now - 9000),
    { searches: 20, desktop: 10, mobile: 10, fallback: true });
  assert.equal(auto(now, 'rewards.bing.com', { at: 0, left: null }, baseState(), now - 9000).fallback, true,
    'no live timestamp also uses the fallback');
  assert.equal(auto(now, 'rewards.bing.com', null, baseState(), now - 8999), null, 'waits for the 9 s grace period');
  assert.equal(auto(now, 'rewards.bing.com', null, baseState(), 0), null, 'no boot time: no fallback');
});

test('2.41.1: fallback never runs with live numbers, signed out, paused, on other hosts or twice a day', () => {
  const auto = fallback(false);
  const now = 1000000;
  const boot = now - 20000;
  assert.equal(auto(now, 'rewards.bing.com', { at: 123, left: 5 }, baseState(), boot), null, 'live numbers exist');
  assert.equal(auto(now, 'rewards.bing.com', { at: 0, left: 9, signedIn: false }, baseState(), boot), null, 'signed out');
  assert.equal(auto(now, 'rewards.bing.com', null, baseState({ autoPaused: true }), boot), null, 'user paused');
  assert.equal(auto(now, 'rewards.bing.com', null, baseState({ running: true }), boot), null, 'already running');
  assert.equal(auto(now, 'rewards.bing.com', null, baseState({ workTab: true }), boot), null, 'worker tab');
  assert.equal(auto(now, 'rewards.bing.com', null, baseState({ paused: 'captcha' }), boot), null, 'paused');
  assert.equal(auto(now, 'rewards.bing.com', null, baseState({ autoDaily: false }), boot), null, 'auto off');
  assert.equal(auto(now, 'rewards.bing.com', null, baseState({ fallbackDay: TODAY }), boot), null, 'already used today');
  assert.equal(auto(now, 'rewards.bing.com', null, baseState({ autoCooldownUntil: now + 1000 }), boot), null, 'cooldown');
  assert.equal(auto(now, 'evil-bing.com', null, baseState(), boot), null, 'foreign host');
  assert.equal(auto(now, 'rewards.microsoft.com', null, baseState(), boot).fallback, true, 'rewards.microsoft.com is allowed');
  assert.equal(fallback(true)(now, 'rewards.bing.com', null, baseState(), boot), null, 'today already finished');
});

test('2.41.1: autoStartPlan stays silent when the user paused auto', () => {
  const auto = new Function('todayKey', 'dailyDayKey', 'dailyDoneToday', extractFn('autoStartPlan') + '\nreturn autoStartPlan;')(() => TODAY, () => TODAY, () => false);
  const now = 1000000;
  const live = { at: now, left: 5, desktopLeft: 5, mobileLeft: 0 };
  const st = baseState();
  assert.equal(auto(now, 'rewards.bing.com', live, st).searches, 5);
  assert.equal(auto(now, 'rewards.bing.com', live, baseState({ autoPaused: true })), null);
});

test('2.41.1: a fresh worker ping blocks auto start without burning the fallback day', () => {
  assert.match(source, /plan = autoFallbackPlan\(now, host, live, state, bootAt\);/);
  assert.match(source, /if \(usedFallback\) state\.fallbackDay = dailyDayKey\(\);/);
  const now = 1000000;
  const st = baseState();
  let ping = now - 1000;
  const makeDue = (autoPlan, autoFallback) => new Function('state', 'stats', 'livePlanFromStats', 'autoStartPlan', 'autoFallbackPlan', 'bootAt', 'GM_getValue', 'ROOT_KEY', 'todayKey', 'dailyDayKey',
    extractFn('otherWorkerFresh') + '\n' + extractFn('autoStartDue') + '\nreturn autoStartDue;')(st, {}, () => ({ at: 0, left: null }), autoPlan, autoFallback, now - 20000, () => ping, 'ra_state', () => TODAY, () => TODAY);
  const fb = () => ({ searches: 20, desktop: 10, mobile: 10, fallback: true });
  const due = makeDue(() => null, fb);
  assert.equal(due(now, 'rewards.bing.com'), false, 'another tab is working: blocked');
  assert.equal(st.fallbackDay, '', 'the fallback day was not consumed while blocked');
  ping = 0;
  assert.equal(due(now, 'rewards.bing.com'), true, 'ping cleared: the fallback still starts');
  assert.equal(st.fallbackDay, TODAY);
  assert.equal(st.autoPlan.fallback, true);
  st.fallbackDay = '';
  const dueGoal = makeDue(() => ({ searches: 15, desktop: 15, mobile: 0, goal: true }), fb);
  assert.equal(dueGoal(now, 'rewards.bing.com'), true);
  assert.equal(st.goalSearchDay, TODAY);
  assert.equal(st.fallbackDay, '', 'a goal plan does not consume the fallback day');
});

test('2.53.0: auto plans every missing search (200 pts = 40 searches), capped at 100 per phase', () => {
  const auto = new Function('todayKey', 'dailyDayKey', 'dailyDoneToday', extractFn('autoStartPlan') + '\nreturn autoStartPlan;')(() => TODAY, () => TODAY, () => false);
  const now = 1000000;
  const st = baseState();
  const live = { at: now, left: 40, desktopLeft: 40, mobileLeft: 0 };
  assert.deepEqual(auto(now, 'rewards.bing.com', live, st), { searches: 40, desktop: 20, mobile: 20 }, '200 points -> 40 searches');
  assert.deepEqual(auto(now, 'rewards.bing.com', { at: now, left: 27, desktopLeft: 27, mobileLeft: 0 }, st), { searches: 27, desktop: 14, mobile: 13 }, '65 of 200 pts -> 27 searches');
  assert.deepEqual(auto(now, 'rewards.bing.com', { at: now, left: 27, desktopLeft: 19, mobileLeft: 8 }, st), { searches: 27, desktop: 19, mobile: 8 }, 'desktop and mobile both planned');
  assert.deepEqual(auto(now, 'rewards.bing.com', { at: now, left: 12, desktopLeft: 12, mobileLeft: 0 }, st), { searches: 12, desktop: 6, mobile: 6 });
  assert.deepEqual(auto(now, 'rewards.bing.com', { at: now, left: 200, desktopLeft: 200, mobileLeft: 0 }, st), { searches: 100, desktop: 50, mobile: 50 }, 'one phase never plans more than 100');
  assert.equal(auto(now, 'rewards.bing.com', { at: now, left: 5, desktopLeft: -3, mobileLeft: 0 }, st), null, 'no negative plan');
  const st2 = { mode: 'desktop', desktopCount: 5, mobileCount: 0, progress: { desktop: 4, mobile: 0 } };
  const apply = new Function('state', extractFn('applyAutoPlan') + '\nreturn applyAutoPlan;')(st2);
  assert.equal(apply({ searches: 250, desktop: 250, mobile: 0 }, st2), true);
  assert.equal(st2.desktopCount, 100, 'applyAutoPlan clamps to MAX_COUNT');
  assert.equal(apply({ searches: 20, desktop: 20, mobile: 0 }, st2), true);
  assert.equal(st2.desktopCount, 20);
  const toInt = (v) => { const n = parseInt(String(v).replace(/[^\d-]/g, ''), 10); return Number.isFinite(n) ? n : null; };
  const parsed = new Function('toInt', extractFn('parseRewardsText') + '\nreturn parseRewardsText;')(toInt)("Today's points 60\nBing search\n0/200\n+60");
  assert.equal(parsed.desktop, 0);
  assert.equal(parsed.desktopMax, 200, 'the Earn counter is points (200 max), not searches');
});

test('2.41.1: a captcha pause clears itself after 10 minutes and schedules a retry', () => {
  const st = { paused: 'captcha', pausedAt: 500000, running: false, workTab: true, dailyOnly: true, pending: {}, autoCooldownUntil: 0 };
  let saved = 0; let rendered = 0;
  const retry = new Function('state', 'AUTO_CAPTCHA_RETRY_MS', 'save', 'render',
    extractFn('autoRetryPaused') + '\nreturn autoRetryPaused;')(st, 600000, () => { saved += 1; }, () => { rendered += 1; });
  assert.equal(retry(500000 + 599999), false, 'before 10 minutes: still paused');
  assert.equal(st.paused, 'captcha');
  assert.equal(retry(500000 + 600000), true, 'at 10 minutes: retries');
  assert.equal(st.paused, '');
  assert.equal(st.pausedAt, 0);
  assert.equal(st.workTab, false);
  assert.equal(st.running, false);
  assert.ok(st.autoCooldownUntil > 1100000, 'short cooldown before the next run');
  assert.equal(saved, 1); assert.equal(rendered, 1);
  assert.equal(retry(500000 + 700000), false, 'no pause: nothing to do');
  const other = { paused: 'user', pausedAt: 1 };
  const retry2 = new Function('state', 'AUTO_CAPTCHA_RETRY_MS', 'save', 'render',
    extractFn('autoRetryPaused') + '\nreturn autoRetryPaused;')(other, 600000, () => {}, () => {});
  assert.equal(retry2(9999999), false, 'only captcha pauses auto-retry');
  assert.match(source, /autoRetryPaused\(Date\.now\(\)\);/);
  assert.match(source, /state\.pausedAt = Date\.now\(\);/);
});

test('2.41.1: the panel button pauses and resumes auto; Start auto is gone', () => {
  assert.match(source, /autoPaused: false,/);
  assert.match(source, /function pauseAuto\(\) \{/);
  assert.match(source, /function resumeAuto\(\) \{/);
  assert.match(source, /if \(state\.autoPaused \|\| !state\.autoDaily\) resumeAuto\(\); else pauseAuto\(\);/);
  assert.match(source, /refs\.cta\.classList\.toggle\('resume', !!state\.autoPaused \|\| autoOff\);/);
  assert.match(source, /refs\.ctaLabel\.textContent = state\.autoPaused \? 'Resume auto' : \(autoOff \? 'Turn auto on' : 'Pause auto'\);/);
  assert.match(source, /'Pause or resume auto \(' \+ VERSION \+ '\)'/);
  assert.doesNotMatch(source, /'Start auto'|'Stop auto'/, 'no manual start or stop label is left');
  const ui = source.slice(source.indexOf('function statusText()'), source.indexOf('function render() {'));
  assert.doesNotMatch(ui, /Press Start/);
  assert.match(ui, /Starting automatically on this tab: /);
  assert.match(ui, /Auto paused\. Press Resume auto/);
  assert.match(ui, /Auto is on\. It starts by itself on any Bing or Rewards tab\./);
  assert.match(source, /const autoPill = el\('span', \{ class: 'autopill'/);
  assert.match(source, /refs\.autoPill\.setAttribute\('data-auto', autoState\);/);
});

test('2.41.1: every Bing and Rewards tab gets live stats and the Daily set', () => {
  assert.match(source, /if \(onRewardsHost\(\) \|\| isBingHost\(\)\) \{\n            \/\/ 2\.41\.0: live counters on every Bing and Rewards tab/);
  assert.match(source, /if \(!state\.autoDaily \|\| state\.autoPaused\) return;/);
  assert.match(source, /const offCardsPage = !onDashboardPage\(document\);/);
  assert.match(source, /if \(!cards\.length && !offCardsPage\) return;/);
  assert.match(source, /if \(!cards\.length && !offCardsPage\) \{/);
  const boot = source.slice(source.indexOf('function boot() {'));
  assert.match(boot, /startRgbLoop\(\);/);
  assert.match(boot, /autoTimer = setInterval\(function \(\) \{\n            autoRetryPaused\(Date\.now\(\)\);\n            if \(typeof streakDailyDue === 'function' && streakDailyDue\(Date\.now\(\)\)\) \{ state\.streakDailyAt = Date\.now\(\); save\(\); runDailyNow\(\); \}\n            else if \(autoStartDue\(Date\.now\(\)\)\) startRun\(\);\n            else if \(typeof autoDailyDue === 'function' && autoDailyDue\(Date\.now\(\)\)\) startDailyOnly\(\);\n        \}, 6000\);/);
});

test('2.41.1: version pins', () => {
  assert.match(source, /@version\s+3\.12\.0/);
  assert.match(source, /const VERSION = '3.12.0';/);
});
