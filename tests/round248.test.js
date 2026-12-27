'use strict';

// 2.48.0 checks (no browser, no network): the UI is easy to see.
// 1) the floating chip is always there; the panel opens by itself on Rewards
//    pages and stays closed on Bing pages;
// 2) old panelHidden values migrate to panelOpen;
// 3) minimize closes the panel to the chip, the chip opens it, and the menu
//    commands do the same;
// 4) the host stays above page CSS and the panel keeps its size;
// 5) full auto stays silent: no popups, no sounds, no visible tabs.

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

test('2.48.0: fresh install uses auto panel mode and keeps notifications off', () => {
  assert.match(source, /panelOpen: null,/);
  assert.match(source, /notify: false,/);
  const make = makeLoadState();
  const fresh = make(null);
  assert.equal(fresh.panelOpen, null, 'fresh install: auto (open on Rewards, chip on Bing)');
  assert.equal(fresh.notify, false, 'fresh install: notifications off');
  assert.equal(make(JSON.stringify({ panelOpen: true })).panelOpen, true);
  assert.equal(make(JSON.stringify({ panelOpen: false })).panelOpen, false);
  assert.equal(make(JSON.stringify({ panelOpen: 'yes' })).panelOpen, null, 'junk falls back to auto');
  assert.equal(make(JSON.stringify({ panelOpen: 1 })).panelOpen, null, 'only true or false is accepted');
});

test('2.48.0: old panelHidden values migrate to panelOpen', () => {
  const make = makeLoadState();
  assert.equal(make(JSON.stringify({ panelHidden: false, collapsed: false })).panelOpen, true, 'old open panel stays open');
  assert.equal(make(JSON.stringify({ panelHidden: false, collapsed: true })).panelOpen, false, 'old minimized panel stays minimized');
  assert.equal(make(JSON.stringify({ panelHidden: true })).panelOpen, null, 'old hidden default becomes auto');
  assert.equal(make(JSON.stringify({ panelHidden: 'yes' })).panelOpen, null, 'junk old value becomes auto');
  assert.equal(make(JSON.stringify({ panelHidden: false, collapsed: false, panelOpen: false })).panelOpen, false, 'new value wins');
});

test('2.48.0: panelOpenNow opens on Rewards pages and stays closed on Bing pages', () => {
  const make = (st, rewards) => new Function('state', 'onRewardsHost', extractFn('panelOpenNow') + '\nreturn panelOpenNow;')(st, () => rewards);
  assert.equal(make({ panelOpen: null }, true)(), true, 'auto on rewards.bing.com');
  assert.equal(make({ panelOpen: null }, false)(), false, 'auto on bing.com');
  assert.equal(make({ panelOpen: true }, false)(), true, 'user opened it on Bing');
  assert.equal(make({ panelOpen: false }, true)(), false, 'user closed it on Rewards');
  assert.equal(make({}, true)(), true, 'missing value behaves like auto');
});

test('2.48.0: the chip is always visible and the panel folds into it', () => {
  assert.match(source, /const open = panelOpenNow\(\);/);
  assert.match(source, /const collapsed = !open \|\| \(!!info && state\.running && !userExpandedOnResults\);/);
  assert.match(source, /if \(host\) host\.style\.display = '';/);
  assert.match(source, /refs\.card\.style\.display = collapsed \? 'none' : '';/);
  assert.match(source, /refs\.ball\.style\.display = collapsed \? 'flex' : 'none';/);
  assert.match(source, /refs\.ball\.setAttribute\('aria-expanded', collapsed \? 'false' : 'true'\);/);
  assert.doesNotMatch(source, /state\.panelHidden/);
  assert.doesNotMatch(source, /state\.collapsed/);
  assert.match(source, /host\.style\.cssText = 'all:initial;position:fixed;inset:0;width:0;height:0;z-index:2147483647;pointer-events:none';/);
  assert.match(source, /const ball = el\('button', \{ class: 'ball', type: 'button', title: 'Open Rewards Automator', 'aria-label': 'Open Rewards Automator', 'aria-expanded': 'false' \},/);
  assert.match(source, /const minBtn = el\('button', \{ class: 'minbtn', type: 'button', title: 'Minimize to the floating button', 'aria-label': 'Minimize panel', text: '–' \}\);/);
});

test('2.48.0: minimize closes the panel, the chip opens it, and the menu does the same', () => {
  assert.match(source, /minBtn\.addEventListener\('click', function \(ev\) \{\s*ev\.stopPropagation\(\);\s*state\.panelOpen = false;\s*save\(\);\s*render\(\);\s*\}\);/);
  assert.match(source, /ball\.addEventListener\('click', function \(\) \{\s*if \(dragMoved\) \{ dragMoved = false; return; \}\s*state\.panelOpen = true;\s*userExpandedOnResults = true;\s*save\(\);\s*render\(\);\s*\}\);/);
  assert.match(source, /GM_registerMenuCommand\('Show panel \(' \+ VERSION \+ '\)', function \(\) \{\s*state\.panelOpen = true;\s*save\(\);\s*applyPos\(\);\s*render\(\);\s*\}\);/);
  assert.match(source, /GM_registerMenuCommand\('Hide panel', function \(\) \{\s*state\.panelOpen = false;\s*save\(\);\s*render\(\);\s*\}\);/);
  assert.match(source, /st\.notify = saved\.notify === true; st\.panelOpen = saved\.panelOpen === true \? true : \(saved\.panelOpen === false \? false : null\);/);
  const startRun = extractFn('startRun');
  assert.doesNotMatch(startRun, /state\.panelOpen = true/, 'starting a run never opens the panel');
  assert.doesNotMatch(startRun, /panelOpen/, 'starting a run never touches the panel state');
});

test('2.48.0: full auto stays silent with no popups, no sounds and no visible tabs', () => {
  const lines = source.split('\n');
  const opens = lines.filter((l) => l.includes('window.open(') && !/^\s*\/\//.test(l));
  assert.equal(opens.length, 0, 'no window.open popup anywhere');
  assert.doesNotMatch(source, /new Audio\(|\.play\(/);
  assert.match(source, /if \(!st \|\| !st\.soundOn\) return false;/, 'the only sound is the opt-in done chime (state.soundOn, off by default)');
  assert.doesNotMatch(source, /alert\(/);
  assert.match(source, /GM_openInTab\(url, \{ active: false, insert: true, setParent: true, loadInBackground: true \}\)/);
  assert.match(source, /GM_notification\(\{ title: title, text: text, timeout: 6000, silent: true \}\)/);
});

test('2.48.0: version pins and simple English header', () => {
  const header = source.slice(0, source.indexOf('// ==/UserScript=='));
  assert.match(header, /@version\s+3\.28\.0/);
  assert.match(source, /const VERSION = '3\.28\.0';/);
  assert.match(header, /floating Rewards chip/);
  assert.match(source, /2\.48\.0: the floating chip is always there/);
});
