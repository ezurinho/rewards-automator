'use strict';

// 3.0.9 checks (no browser, no network):
// 1) the Edge notice on the Rewards page (userscript card + boot/tick guard);
// 2) the notice in the extension (background notification + tooltip, popup blocked state);
// 3) the Edge mode pill and Tampermonkey on Bing (Edge API mode);
// 4) the new More ways to earn rows and do-now actions;
// 5) the extension update page link from the panel;
// 6) the GET retry in rewardsFetch;
// 7) the extension package 3.0.9;
// 8) the README, CHANGELOG and research doc cover 3.0.9;
// 9) a suspended account stops every task at once and shows the banner;
// 10) a captcha stops the run and nothing retries by itself;
// 11) safer search pacing (45 to 150 s gaps, a break every 4, 30 searches a day);
// 12) the Bing app channel is off (no Android token, no app endpoints);
// 13) the extension stops on a suspended account (background + popup banner);
// 14) the appeal guide and the risk docs are there.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

test('3.0.9: the Edge notice shows on the Rewards page instead of the panel', () => {
  const blockedSrc = source.match(/function edgeBlockedNow\(\) \{[^\n]*\}/)[0];
  const blocked = (edge, rewards) => new Function('EDGE_API', 'onRewardsHost', blockedSrc + '\nreturn edgeBlockedNow;')(edge, () => rewards)();
  assert.equal(blocked(true, true), true, 'Edge on the Rewards page is blocked');
  assert.equal(blocked(true, false), false, 'Edge on Bing is not blocked');
  assert.equal(blocked(false, true), false, 'Chrome on the Rewards page is not blocked');
  // openBingHome goes to bing.com in the same tab (never a new visible tab)
  const calls = [];
  const open = new Function('location', extractFn('openBingHome') + '\nreturn openBingHome;')({ assign: (u) => calls.push(u), href: '' })();
  assert.equal(open, true);
  assert.deepEqual(calls, ['https://www.bing.com/']);
  assert.doesNotMatch(source, /GM_openInTab\([^)]*active:\s*true/);
  // the notice card text and button
  assert.match(source, /const edgeCard = el\('div', \{ class: 'edgecard', hidden: true, role: 'status' \},/);
  assert.match(source, /el\('p', \{ class: 'edgetext', text: 'Edge blocks this page\. Open bing\.com to run the tasks\.' \}\)/);
  assert.match(source, /el\('p', \{ class: 'edgesub', text: 'The Rewards Automator extension runs on bing\.com\. Tampermonkey cannot run on rewards\.bing\.com in Edge\.' \}\)/);
  assert.match(source, /el\('button', \{ class: 'edgebtn', type: 'button', text: 'Open bing\.com', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); openBingHome\(\); \} \} \}\)/);
  // render shows the notice and hides the panel and the chip
  assert.match(source, /if \(typeof edgeBlockedNow === 'function' && edgeBlockedNow\(\)\) \{\n            if \(host\) host\.style\.display = '';\n            refs\.card\.style\.display = 'none';\n            refs\.ball\.style\.display = 'none';\n            if \(refs\.edgeCard\) refs\.edgeCard\.hidden = false;\n            return;\n        \}/);
  // boot and tick stop on the blocked page
  assert.match(source, /if \(typeof edgeBlockedNow === 'function' && edgeBlockedNow\(\)\) \{ render\(\); return; \}\n        \/\/ 2\.22\.0: saved settings take effect at open/);
  assert.match(source, /if \(typeof APP_VIEWER !== 'undefined' && APP_VIEWER\) \{ pull\(\); render\(\); return; \}\n        if \(typeof edgeBlockedNow === 'function' && edgeBlockedNow\(\)\) \{ render\(\); return; \}/);
  // CSS uses theme tokens only
  const cssSlice = source.slice(source.indexOf("'.edgecard{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(cssSlice.slice(0, cssSlice.indexOf("].join('\\n')"))), false, 'the Edge CSS has no hex colors');
});

test('3.0.9: the extension shows the blocked notice on rewards.bing.com (notification, tooltip, popup)', () => {
  const bg = ext('background.js');
  assert.match(bg, /const BLOCKED_RE = \/\^https:\\\/\\\/\(rewards\\\.bing\\\.com\|rewards\\\.microsoft\\\.com\)\\\/\/i;/);
  assert.match(bg, /function isBlockedUrl\(url\) \{ return BLOCKED_RE\.test\(String\(url \|\| ''\)\); \}/);
  assert.match(bg, /function noteBlockedTab\(tabId, url\) \{/);
  assert.match(bg, /chrome\.action\.setTitle\(\{ tabId: tabId, title: 'Edge blocks this page\. Open bing\.com' \}\);/);
  assert.match(bg, /message: 'Edge blocks this page\. Open bing\.com to run the tasks\.',/);
  assert.match(bg, /chrome\.tabs\.onUpdated\.addListener\(function \(tabId, info, tab\) \{\n    if \(info && info\.status === 'loading'\) injected\.delete\(tabId\);\n    const url = \(tab && tab\.url\) \|\| \(info && info\.url\) \|\| '';\n    if \(url\) noteBlockedTab\(tabId, url\);/);
  assert.match(bg, /chrome\.tabs\.onActivated\.addListener\(function \(activeInfo\) \{/);
  assert.match(bg, /blockedNotified\.delete\(tabId\);/);
  const popup = ext('popup.js');
  assert.match(popup, /function isBlockedUrl\(u\) \{\n  try \{ return \/\^\(rewards\\\.bing\\\.com\|rewards\\\.microsoft\\\.com\)\$\/i\.test\(new URL\(u\)\.hostname\); \} catch \(e\) \{ return false; \}\n\}/);
  assert.match(popup, /if \(suspended\) state = 'suspended';\n  else if \(blocked\) state = 'blocked';/);
  assert.match(popup, /pill\.textContent = suspended \? 'suspended' : blocked \? 'blocked' :/);
  assert.match(popup, /if \(blocked\) \{ text = 'Edge blocks this page\. Open bing\.com to run the tasks\.'; tone = 'bad'; \}/);
  assert.match(popup, /\$\('start'\)\.hidden = running \|\| blocked \|\| suspended;/);
  assert.match(popup, /\$\('daily'\)\.disabled = !tab \|\| !injected \|\| blocked \|\| suspended;/);
  assert.match(popup, /if \(blocked && activeTab && typeof activeTab\.id === 'number'\) \{\n    chrome\.tabs\.update\(activeTab\.id, \{ url: 'https:\/\/www\.bing\.com\/' \}\);/);
  assert.match(popup, /blocked = !!\(activeTab && isBlockedUrl\(activeTab\.url \|\| ''\)\);/);
  assert.match(ext('popup.css'), /\.pill\[data-state="blocked"\], \.pill\[data-state="suspended"\] \{ color: var\(--bad\); border-color: rgba\(239, 123, 107, \.45\); background: rgba\(239, 123, 107, \.12\); \}/);
  assert.match(ext('popup.css'), /\.link\[data-hot="true"\] \{ color: var\(--brass\); font-weight: 800; \}/);
});

test('3.0.9: the Edge mode pill shows on Bing in Edge and the hook reports the Edge flags', () => {
  assert.match(source, /const edgePill = el\('span', \{ class: 'edgepill', hidden: true, text: 'Edge mode', title: 'Edge blocks the Rewards page\. The tasks run from Bing with the site API\.' \}\);/);
  assert.match(source, /if \(refs\.edgePill\) refs\.edgePill\.hidden = !\(typeof EDGE_API !== 'undefined' && EDGE_API && !onRewardsHost\(\)\);/);
  assert.match(source, /\.edgepill\{font-size:10px;font-weight:700;letter-spacing:\.04em;text-transform:uppercase;padding:2px 6px;border-radius:6px;border:1px solid var\(--line\);color:var\(--brass\);background:var\(--panel2\)\}/);
  assert.match(source, /edge: !!\(typeof EDGE_API !== 'undefined' && EDGE_API\),\n                    edgeBlocked: \(typeof edgeBlockedNow === 'function' \? edgeBlockedNow\(\) : false\),/);
  // Tampermonkey on Edge on Bing: the panel opens and the API mode is on
  const modeSrc = source.match(/function rewardsApiMode\(\) \{[^\n]*\}/)[0];
  const mode = new Function('EDGE_API', 'onRewardsHost', 'isBingHost', modeSrc + '\nreturn rewardsApiMode;')(true, () => false, () => true)();
  assert.equal(mode, true, 'Edge on Bing uses the API mode');
  const open = new Function('EDGE_API', 'onRewardsHost', 'isBingHost', 'state', extractFn('panelOpenNow') + '\nreturn panelOpenNow;')(true, () => false, () => true, {})();
  assert.equal(open, true, 'the panel opens on Bing in Edge mode (Tampermonkey on Edge)');
  const popup = ext('popup.js');
  assert.match(popup, /const mode = \$\('mode'\);\n  mode\.hidden = !\(st && st\.edge && !blocked && !suspended\);/);
  assert.match(ext('popup.html'), /<span class="sub" id="mode" hidden>Edge mode<\/span>/);
});

test('3.0.9: More ways to earn lists the daily searches, Explore, More activities, punch cards and Keep earning with do-now buttons', () => {
  const labels = source.match(/const EARN_STREAK_LABELS = \{[^\n]*\};/)[0] + '\n' + source.match(/const EARN_LEVEL_LABELS = \{[^\n]*\};/)[0] + '\n' + source.match(/const EARN_ACT_LABELS = \{[^\n]*\};/)[0];
  const fn = new Function('fmtPts', 'searchesLeft', 'searchPointsLeft', labels + '\n' + extractFn('earnWays') + '\nreturn earnWays;')(
    (n) => Number(n).toLocaleString('en-US'),
    (s) => Math.ceil(((s.desktopMax - s.desktop) + (s.mobileMax - s.mobile)) / 5),
    (s) => (s.desktopMax - s.desktop) + (s.mobileMax - s.mobile)
  );
  const st = {
    desktop: 10, desktopMax: 200, mobile: 0, mobileMax: 0,
    exploreReport: { cards: [{ title: 'A', points: 10, complete: true, unlocked: true }, { title: 'B', points: 10, complete: false, unlocked: true }, { title: 'C', points: 10, complete: false, unlocked: false }] },
    bonusMax: 4, bonusDone: 1, bonusOpen: 3, bonusOffers: [{ points: 5, complete: true }, { points: 5, complete: false }, { points: 10, complete: false }],
    punchMax: 3, punchDone: 1, punchOpen: 2,
    moreOffers: [{ points: 30, complete: true }, { points: 50, complete: false }],
    claimable: 0
  };
  const rows = fn(st);
  const by = (k) => rows.find((r) => r.key === k);
  assert.deepEqual(rows.map((r) => r.key), ['searches', 'explore', 'more', 'punch', 'keep']);
  assert.equal(by('searches').label, 'Daily searches');
  assert.equal(by('searches').text, '38 left');
  assert.equal(by('searches').pts, 190);
  assert.equal(by('searches').pct, 5);
  assert.equal(by('searches').act, 'search');
  assert.equal(by('searches').done, false);
  assert.equal(by('explore').text, '1 left');
  assert.equal(by('explore').pts, 10);
  assert.equal(by('explore').pct, 67);
  assert.equal(by('explore').act, 'run');
  assert.equal(by('more').text, '3 left');
  assert.equal(by('more').pts, 15);
  assert.equal(by('more').pct, 25);
  assert.equal(by('more').act, 'run');
  assert.equal(by('punch').text, '2 left');
  assert.equal(by('punch').pts, null);
  assert.equal(by('punch').pct, 33);
  assert.equal(by('punch').act, 'run');
  assert.equal(by('keep').text, '1 left');
  assert.equal(by('keep').pts, 50);
  assert.equal(by('keep').pct, 50);
  assert.equal(by('keep').act, 'keep');
  // all done: no points, done true
  const done = fn({ desktop: 200, desktopMax: 200, mobile: 0, mobileMax: 0, exploreReport: { cards: [{ points: 10, complete: true, unlocked: true }] }, bonusMax: 2, bonusDone: 2, bonusOpen: 0, bonusOffers: [], punchMax: 2, punchDone: 2, punchOpen: 0, moreOffers: [{ points: 30, complete: true }] });
  assert.deepEqual(done.map((r) => r.key + ':' + r.done + ':' + r.text), ['searches:true:done', 'explore:true:done', 'more:true:done', 'punch:true:done', 'keep:true:done']);
  assert.equal(done.every((r) => r.pts == null), true, 'a done row shows no points');
  // do-now actions
  const calls = [];
  const doNow = new Function('APP_VIEWER', 'appCommand', 'maybeClaim', 'completeDapiOffers', 'runDailyNow', 'claimTriedAt', 'startRun', 'completeFlyoutMoreOffers',
    extractFn('earnDoNow') + '\nreturn earnDoNow;'
  )(false, (c) => calls.push('app:' + c), () => calls.push('claim'), (f) => calls.push('dapi:' + f), () => calls.push('daily'), 0, () => calls.push('start'), (f) => calls.push('flyout:' + f));
  doNow('search');
  doNow('keep');
  doNow('run');
  assert.deepEqual(calls, ['start', 'dapi:true', 'flyout:true', 'daily']);
  const vcalls = [];
  const doNowV = new Function('APP_VIEWER', 'appCommand', 'maybeClaim', 'completeDapiOffers', 'runDailyNow', 'claimTriedAt', 'startRun', 'completeFlyoutMoreOffers',
    extractFn('earnDoNow') + '\nreturn earnDoNow;'
  )(true, (c) => vcalls.push(c), () => {}, () => {}, () => {}, 0, () => {}, () => {});
  doNowV('search');
  doNowV('keep');
  doNowV('run');
  assert.deepEqual(vcalls, ['start', 'claim', 'start'], 'the app window sends start / claim to the app');
  assert.match(source, /const EARN_ACT_LABELS = \{ claim: 'claim now', checkin: 'check in', read: 'read now', run: 'run now', search: 'search now', keep: 'claim now' \};/);
});

test('3.0.9: the panel reads the extension update check and opens the extension update page', () => {
  const info = (win, raw) => new Function('window', 'GM_getValue', extractFn('extUpdateInfo') + '\nreturn extUpdateInfo;')(win, () => raw)();
  assert.equal(info({}, '{"state":"newer","latest":"3.2.0"}'), null, 'no extension: no ext update');
  assert.equal(info({ __RA_EXT__: '3.0.9' }, ''), null);
  assert.equal(info({ __RA_EXT__: '3.0.9' }, '{"state":"latest","latest":"3.0.9"}'), null);
  const o = info({ __RA_EXT__: '3.0.9' }, JSON.stringify({ state: 'newer', latest: '3.2.0', url: 'https://github.com/ezurinho/rewards-automator/releases/tag/v3.2.0', notes: '## 3.2.0' }));
  assert.equal(o.latest, '3.2.0');
  assert.match(source, /const ext = extUpdateInfo\(\);\n        if \(ext\) \{\n            updateState = \{ state: 'newer', latest: String\(ext\.latest\), url: String\(ext\.url \|\| 'https:\/\/github\.com\/ezurinho\/rewards-automator\/releases\/latest'\), asset: '', sums: '', notes: String\(ext\.notes \|\| ''\), via: 'ext' \};/);
  assert.match(source, /if \(typeof window\.__RA_EXT_OPEN_UPDATE__ === 'function'\) \{\n                refs\.changelog\.appendChild\(el\('a', \{ class: 'changelog-link', href: updateState\.url \|\| '#', text: 'open update page →' \}\)\);\n            \}/);
  assert.match(source, /if \(!rollback && typeof window !== 'undefined' && window\.__RA_EXT__ && typeof window\.__RA_EXT_OPEN_UPDATE__ === 'function'\) \{ try \{ window\.__RA_EXT_OPEN_UPDATE__\(\); return; \} catch \(e\) \{ \/\* optional \*\/ \} \}/);
  const shim = ext('shim.js');
  assert.match(shim, /globalThis\.__RA_EXT_OPEN_UPDATE__ = function \(\) \{\n        try \{ chrome\.runtime\.sendMessage\(\{ t: 'ra-open-update' \}\)\.catch\(function \(\) \{ \/\* ignore \*\/ \}\); \} catch \(e\) \{ \/\* ignore \*\/ \}\n    \};/);
  const bg = ext('background.js');
  assert.match(bg, /if \(m\.t === 'ra-open-update'\) \{\n        chrome\.tabs\.create\(\{ url: chrome\.runtime\.getURL\('update\.html'\) \}\)\.then\(function \(\) \{ send\(\{ ok: true \}\); \}, function \(e\) \{ send\(\{ ok: false, error: String\(e && e\.message \|\| e\) \}\); \}\);\n        return true;\n    \}/);
});

test('3.0.9: rewardsFetch retries a failed GET once and never retries a POST', async () => {
  const mk = (failFirst) => {
    const calls = [];
    const fn = new Function('onRewardsHost', 'rewardsBase', 'GM_xmlhttpRequest', 'window', extractFn('rewardsFetch') + '\nreturn rewardsFetch;')(
      () => false,
      () => 'https://rewards.bing.com',
      (o) => {
        calls.push(o.method);
        setTimeout(() => {
          if (failFirst && calls.length === 1) o.onerror();
          else o.onload({ status: 200, responseText: 'ok' });
        }, 0);
      },
      {}
    );
    return { fn, calls };
  };
  const a = mk(true);
  const r1 = await a.fn({}, '/dashboard', {});
  assert.equal(r1.ok, true);
  assert.equal(await r1.text(), 'ok');
  assert.deepEqual(a.calls, ['GET', 'GET'], 'a failed GET is tried once more');
  const b = mk(true);
  const r2 = await b.fn({}, '/dashboard', { method: 'POST', body: '[]' });
  assert.equal(r2.ok, false);
  assert.deepEqual(b.calls, ['POST'], 'a POST is never sent twice');
  const c = mk(false);
  const r3 = await c.fn({}, '/dashboard', {});
  assert.equal(r3.ok, true);
  assert.deepEqual(c.calls, ['GET']);
});

test('3.0.9: the extension package is 3.0.9 and carries the notice and update page hooks', () => {
  const manifest = JSON.parse(ext('manifest.json'));
  assert.equal(manifest.version, '3.49.0');
  assert.equal(ext('rewards-automator.user.js'), source);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.html'), /id="mode"/);
  assert.match(ext('popup.html'), /v3\.49\.0/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /ra-open-update/);
  assert.match(ext('background.js'), /Edge blocks this page\. Open bing\.com to run the tasks\./);
  assert.match(ext('popup.js'), /Edge blocks this page\. Open bing\.com to run the tasks\./);
});

test('3.0.9: the README, CHANGELOG and research doc cover 3.0.9', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.0.9.md'), 'utf8');
  assert.match(readme, /## What 3\.0\.9 changes/);
  assert.match(readme, /Edge blocks this page\. Open bing\.com to run the tasks\./);
  assert.match(readme, /Edge mode/);
  assert.match(readme, /open update page/);
  assert.match(readme, /search now/);
  assert.match(changelog, /^## 3\.0\.9 - 2026-12-25/m);
  assert.match(changelog, /Edge blocks this page\. Open bing\.com to run the tasks\./);
  assert.match(changelog, /Edge mode/);
  assert.match(doc, /The extensions gallery cannot be scripted\./);
  assert.match(doc, /Edge 159/);
  assert.match(doc, /Edge blocks this page\. Open bing\.com to run the tasks\./);
  assert.match(doc, /Edge mode/);
  assert.match(source, /\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}/);
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
});

test('3.0.9: a suspended account stops every task at once and shows the banner', () => {
  const reSrc = source.match(/const SUSPEND_RE = \/[^\n]*\/i;/)[0] + '\n' + source.match(/const SUSPEND_JSON_RE = \/[^\n]*\/i;/)[0];
  const st = { running: true, dailyOnly: true, workTab: true, pending: { q: 'x' }, nextAt: 123, breakUntil: 456, autoPaused: false, autoDaily: true, paused: '' };
  let saved = 0; let rendered = 0; let ended = 0; let closed = 0; let stored = null; const notes = [];
  const fns = new Function('state', 'SUSPEND_KEY', 'GM_getValue', 'GM_setValue', 'save', 'render', 'notify', 'endHttpRun', 'endFrameRun', 'closeWorkTab', 'shutdownWorker',
    reSrc + '\n' + extractFn('suspendedNow') + '\n' + extractFn('suspendTextHit') + '\n' + extractFn('noteSuspendedText') + '\n' + extractFn('markSuspended') + '\n' + extractFn('stopForSuspended') + '\nreturn { suspendedNow: suspendedNow, suspendTextHit: suspendTextHit, noteSuspendedText: noteSuspendedText, markSuspended: markSuspended, stopForSuspended: stopForSuspended };'
  )(st, 'ra_suspended_v1', (k, d) => (stored === null ? d : stored), (k, v) => { stored = v; }, () => { saved += 1; }, () => { rendered += 1; }, (t, x) => notes.push(t + '|' + x), () => { ended += 1; }, () => { ended += 1; }, () => { closed += 1; }, () => { closed += 1; });
  assert.equal(fns.suspendTextHit('Your Microsoft Rewards account has been suspended'), true);
  assert.equal(fns.suspendTextHit('This account is suspended'), true);
  assert.equal(fns.suspendTextHit('{"isSuspended":true}'), true);
  assert.equal(fns.suspendTextHit('{"accountStatus":"Suspended"}'), true);
  assert.equal(fns.suspendTextHit('Available points 9,346 · streak 111 days'), false);
  assert.equal(fns.suspendTextHit(''), false);
  assert.equal(fns.suspendedNow(), null);
  assert.equal(fns.noteSuspendedText('Your Microsoft Rewards account has been suspended', 'dashboard'), true);
  assert.ok(stored && stored.at > 0 && stored.where === 'dashboard');
  assert.equal(st.suspended, stored);
  assert.equal(st.running, false); assert.equal(st.dailyOnly, false); assert.equal(st.workTab, false);
  assert.equal(st.pending, null); assert.equal(st.nextAt, 0); assert.equal(st.breakUntil, 0);
  assert.equal(st.paused, 'suspended'); assert.equal(st.autoPaused, true); assert.equal(st.autoDaily, false);
  assert.equal(saved, 1); assert.equal(rendered, 1); assert.equal(ended, 2); assert.equal(closed, 2);
  assert.deepEqual(notes, ['Rewards Automator|Account suspended — automation stopped.']);
  assert.equal(fns.suspendedNow().where, 'dashboard');
  assert.equal(fns.markSuspended('page'), false, 'a second hit does nothing');
  assert.equal(saved, 1);
  // the banner and the guards
  assert.match(source, /const suspBanner = el\('div', \{ class: 'suspbanner', hidden: true, role: 'alert' \},/);
  assert.match(source, /el\('div', \{ class: 'susp-title', text: 'Account suspended — automation stopped' \}\)/);
  assert.match(source, /el\('div', \{ class: 'susp-sub', text: 'Microsoft suspended this Rewards account\. The automator is off and will not retry\.' \}\)/);
  assert.match(source, /el\('a', \{ class: 'susp-link', href: 'https:\/\/rewards\.bing\.com\/support', target: '_blank', rel: 'noopener', text: 'How to appeal →' \}\)/);
  assert.match(source, /const suspNow = \(typeof suspendedNow === 'function' && !!suspendedNow\(\)\) \|\| !!state\.suspended \|\| state\.paused === 'suspended';\n        if \(refs\.suspBanner\) refs\.suspBanner\.hidden = !suspNow;\n        if \(refs\.cta\) refs\.cta\.hidden = suspNow;/);
  assert.match(source, /if \(typeof suspendedNow === 'function' && suspendedNow\(\)\) \{ flashStatus\('Account suspended — automation stopped'\); return; \}/);
  assert.match(source, /if \(typeof suspendedNow === 'function' && suspendedNow\(\)\) return false;/);
  assert.match(source, /if \(typeof suspendedNow === 'function' && suspendedNow\(\)\) \{ flashStatus\('Account suspended — automation stopped'\); return false; \}/);
  assert.match(source, /if \(typeof suspendedNow === 'function' && suspendedNow\(\)\) \{\n            if \(state\.running \|\| state\.dailyOnly \|\| state\.workTab\) stopForSuspended\(\);\n            return;\n        \}/);
  assert.match(source, /if \(typeof suspendedNow === 'function' && \(suspendedNow\(\) \|\| state\.suspended \|\| state\.paused === 'suspended'\)\) return 'Account suspended — automation stopped';/);
  assert.match(source, /if \(typeof suspendedNow === 'function' && \(suspendedNow\(\) \|\| state\.suspended \|\| state\.paused === 'suspended'\)\) return 'Account suspended';/);
  assert.match(source, /if \(sus\) \{ state\.suspended = sus; state\.autoPaused = true; state\.autoDaily = false; state\.running = false; state\.dailyOnly = false; state\.workTab = false; state\.paused = 'suspended'; \}/);
  assert.match(source, /if \(state\.suspended\) \{ render\(\); installExtHook\(\); return; \}/);
  assert.match(source, /suspended: !!\(typeof suspendedNow === 'function' && suspendedNow\(\)\),/);
  assert.match(source, /try \{ if \(typeof noteSuspendedText === 'function'\) noteSuspendedText\(text, 'api'\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
  assert.match(source, /try \{ if \(typeof noteSuspendedText === 'function'\) noteSuspendedText\(html, 'dashboard'\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
  assert.match(source, /if \(typeof suspendTextHit === 'function' && suspendTextHit\(body\)\) \{ markSuspended\('search'\); finish\(false\); return; \}/);
  const css = source.slice(source.indexOf("'.suspbanner{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css.slice(0, css.indexOf("].join('\\n')"))), false, 'the banner CSS has no hex colors');
});

test('3.0.9: a captcha stops the run and nothing retries by itself', () => {
  const st = { running: true, dailyOnly: true, workTab: true, pending: { q: 'x' }, nextAt: 5, breakUntil: 6, paused: '', pausedAt: 0, captchaStop: false };
  let saved = 0; let rendered = 0; let ended = 0; let closed = 0; const notes = [];
  const fns = new Function('state', 'save', 'render', 'notify', 'endHttpRun', 'endFrameRun', 'closeWorkTab', 'shutdownWorker',
    extractFn('stopForChallenge') + '\nreturn { stopForChallenge: stopForChallenge };'
  )(st, () => { saved += 1; }, () => { rendered += 1; }, (t, x) => notes.push(t + '|' + x), () => { ended += 1; }, () => { ended += 1; }, () => { closed += 1; }, () => { closed += 1; });
  fns.stopForChallenge();
  assert.equal(st.captchaStop, true);
  assert.equal(st.paused, 'captcha');
  assert.ok(st.pausedAt > 0);
  assert.equal(st.running, false); assert.equal(st.dailyOnly, false); assert.equal(st.workTab, false);
  assert.equal(st.pending, null); assert.equal(st.nextAt, 0); assert.equal(st.breakUntil, 0);
  assert.equal(saved, 1); assert.equal(rendered, 1); assert.equal(ended, 2); assert.equal(closed, 2);
  assert.deepEqual(notes, ['Rewards Automator|Bing asked for verification. Automation stopped.']);
  let stopped = 0;
  const pause = new Function('state', 'stopForChallenge', 'save', 'notify', 'shutdownWorker', extractFn('pauseRun') + '\nreturn pauseRun;')({ workTab: true }, () => { stopped += 1; }, () => {}, () => {}, () => {});
  pause('captcha');
  assert.equal(stopped, 1, 'pauseRun(captcha) goes to the hard stop');
  const retry = new Function('state', 'AUTO_CAPTCHA_RETRY_MS', 'save', 'render', extractFn('autoRetryPaused') + '\nreturn autoRetryPaused;')({ paused: 'captcha', pausedAt: 1, captchaStop: true }, 600000, () => {}, () => {});
  assert.equal(retry(99999999), false, 'a captcha stop does not retry by itself');
  assert.match(source, /function autoRetryPaused\(now\) \{\n        if \(state\.captchaStop\) return false;/);
  assert.match(source, /if \(reason === 'captcha'\) \{ stopForChallenge\(\); return; \}/);
  assert.match(source, /state\.captchaStop = false;/);
  assert.match(source, /if \(state\.paused === 'captcha'\) return 'Stopped: Bing asked for verification\. Solve it in Bing, then press Start\.';/);
  const reSrc = source.match(/const CHALLENGE_RE = \/[^\n]*\/i;/)[0];
  const hit = new Function(reSrc + '\n' + extractFn('challengeTextHit') + '\nreturn challengeTextHit;')();
  assert.equal(hit('<html>unusual traffic from your network</html>'), true);
  assert.equal(hit('<p>Please verify you are human</p>'), true);
  assert.equal(hit('<form id="b_captcha"></form>'), true);
  assert.equal(hit('<html><body><ol id="b_results"><li class="b_algo">weather</li></ol></body></html>'), false);
  assert.match(source, /if \(typeof challengeTextHit === 'function' && challengeTextHit\(body\)\) \{ stopForChallenge\(\); finish\(false\); return; \}/);
});

test('3.0.9: safer search pacing (45 to 150 s gaps, a break every 4, 30 searches a day)', () => {
  assert.match(source, /const MIN_DELAY = 45000;/);
  assert.match(source, /const SAFE_SEARCHES_PER_DAY = 30;/);
  assert.match(source, /const BREAK_MIN_MS = 6 \* 60000;/);
  assert.match(source, /const BREAK_MAX_MS = 18 \* 60000;/);
  assert.match(source, /minMs: 45000,\n        maxMs: 150000,/);
  const defaultsSrc = source.match(/const DEFAULTS = \{[\s\S]*?\n    \};/)[0].replace('const DEFAULTS = ', '').replace(/;$/, '');
  const DEFAULTS = new Function('return ' + defaultsSrc + ';')();
  assert.equal(DEFAULTS.minMs, 45000);
  assert.equal(DEFAULTS.maxMs, 150000);
  assert.equal(DEFAULTS.captchaStop, false);
  const clampInt = (v, lo, hi, fallback) => { let n = Number(v); if (!Number.isFinite(n)) n = fallback; n = Math.round(n); if (n < lo) n = lo; if (n > hi) n = hi; return n; };
  const mkLoad = (stored) => new Function('DEFAULTS', 'clone', 'clampInt', 'GM_getValue', 'STORE_KEY', 'MAX_COUNT', 'MIN_DELAY', 'SUGGEST_QUEUE_MAX', 'RELATED_QUEUE_MAX', 'ROOT_KEY', 'RUNS_KEY', extractFn('loadState') + '\nreturn loadState;')(DEFAULTS, (v) => JSON.parse(JSON.stringify(v)), clampInt, (k, d) => (k === 'ra_state_v1' ? stored : d), 'ra_state_v1', 100, 45000, 24, 6, 'ra_state', 'ra_runs_v1');
  const old = mkLoad(JSON.stringify({ minMs: 8000, maxMs: 16000 }))();
  assert.equal(old.minMs, 45000, 'old fast min moves to the safe floor');
  assert.equal(old.maxMs, 150000, 'old fast max moves to the safe range');
  const mine = mkLoad(JSON.stringify({ minMs: 60000, maxMs: 90000 }))();
  assert.equal(mine.minMs, 60000);
  assert.equal(mine.maxMs, 90000);
  const mkPlan = (done, total) => {
    const st = { progress: { desktop: done, mobile: 0 }, minMs: 45000, maxMs: 150000, breakUntil: 0, failStreak: 0 };
    let finished = 0;
    const fn = new Function('state', 'BREAK_EVERY', 'breakDelay', 'delayForNext', 'totalDone', 'totalPlanned', 'finishRun', extractFn('planAfterCredit') + '\nreturn planAfterCredit;')(st, 4, () => 600000, () => 50000, () => done, () => total, () => { finished += 1; });
    return { st, fn, finished: () => finished };
  };
  const p4 = mkPlan(4, 10);
  const t0 = Date.now();
  p4.fn('desktop');
  assert.ok(p4.st.nextAt >= t0 + 600000, 'after 4 searches the next one waits for the break');
  assert.equal(p4.st.breakUntil, 0, 'the break is consumed by the next slot');
  const p3 = mkPlan(3, 10);
  p3.fn('desktop');
  assert.ok(p3.st.nextAt <= Date.now() + 50001, 'between searches the normal gap applies');
  const p10 = mkPlan(10, 10);
  p10.fn('desktop');
  assert.equal(p10.finished(), 1, 'the last search finishes the run');
  const st = { daySearches: null };
  const day = new Function('state', 'dailyDayKey', 'SAFE_SEARCHES_PER_DAY', extractFn('daySearches') + '\n' + extractFn('daySearchesLeft') + '\n' + extractFn('bumpDaySearches') + '\n' + extractFn('capPlanToDay') + '\nreturn { daySearches: daySearches, daySearchesLeft: daySearchesLeft, bumpDaySearches: bumpDaySearches, capPlanToDay: capPlanToDay };')(st, () => '2026-12-25', 30);
  assert.equal(day.daySearchesLeft(), 30);
  for (let i = 0; i < 3; i += 1) day.bumpDaySearches();
  assert.equal(day.daySearches(), 3);
  assert.equal(day.daySearchesLeft(), 27);
  const plan = { desktopCount: 20, mobileCount: 20 };
  assert.equal(day.capPlanToDay(plan), true);
  assert.equal(plan.desktopCount, 20);
  assert.equal(plan.mobileCount, 7, 'the plan stops at 30 searches a day');
  st.daySearches = { day: '2026-12-25', n: 30 };
  assert.equal(day.daySearchesLeft(), 0);
  const plan2 = { desktopCount: 5, mobileCount: 0 };
  assert.equal(day.capPlanToDay(plan2), false);
  assert.equal(plan2.desktopCount, 0);
  assert.match(source, /if \(typeof daySearchesLeft === 'function' && daySearchesLeft\(\) <= 0\) \{ flashStatus\('Safe mode: daily search limit reached\. More tomorrow\.'\); return; \}/);
  assert.match(source, /if \(typeof capPlanToDay === 'function'\) capPlanToDay\(state\);/);
  assert.match(source, /if \(typeof bumpDaySearches === 'function'\) bumpDaySearches\(\);/);
  assert.match(source, /if \(typeof daySearchesLeft === 'function' && daySearchesLeft\(\) <= 0\) return false;/);
});

test('3.0.9: the Bing app channel is off (no Android token, no app endpoints)', async () => {
  assert.match(source, /const DAPI_ENABLED = false;/);
  assert.match(source, /async function completeDapiOffers\(force\) \{\n        if \(typeof suspendedNow === 'function' && suspendedNow\(\)\) return;\n        \/\/ 3\.0\.9: the Bing app channel is off\. It used an Android app token\n        \/\/ from a desktop browser, which looks like a bot to Microsoft\.\n        if \(typeof DAPI_ENABLED !== 'undefined' && !DAPI_ENABLED\) return false;/);
  let calls = 0;
  const fn = new Function('DAPI_ENABLED', 'dapiBusy', 'dapiTriedAt', 'dapiOffUntil', 'GM_xmlhttpRequest', 'Date', extractFn('completeDapiOffers') + '\nreturn completeDapiOffers;')(false, false, 0, 0, () => { calls += 1; }, Date);
  assert.equal(await fn(true), false, 'the app channel returns at once');
  assert.equal(calls, 0, 'no request is sent to the app endpoints');
});

test('3.0.9: the extension stops on a suspended account (background + popup banner)', () => {
  const bg = ext('background.js');
  assert.match(bg, /const SUSPEND_KEY = 'ra_suspended_v1';/);
  assert.match(bg, /const SUSPEND_RE = \/account has been suspended\|account \(\?:is\|was\) suspended\|rewards account \(\?:has been \|was \)\?suspended\|suspended for violating\/i;/);
  assert.match(bg, /function loadSuspended\(\) \{/);
  assert.match(bg, /function noteSuspended\(where\) \{/);
  assert.match(bg, /chrome\.action\.setTitle\(\{ title: 'Account suspended — automation stopped' \}\);/);
  assert.match(bg, /chrome\.action\.setBadgeText\(\{ text: '!' \}\);/);
  assert.match(bg, /message: 'Account suspended — automation stopped\.',/);
  assert.match(bg, /function checkSuspended\(force\) \{/);
  assert.match(bg, /httpFetch\(\{ url: 'https:\/\/rewards\.bing\.com\/dashboard', method: 'GET', timeout: 20000 \}\)/);
  assert.match(bg, /if \(text && SUSPEND_RE\.test\(text\)\) return noteSuspended\('dashboard'\)\.then\(function \(\) \{ return true; \}\);/);
  assert.match(bg, /if \(suspendedFlag\) \{\n        try \{ chrome\.action\.setTitle\(\{ tabId: tabId, title: 'Account suspended — automation stopped' \}\); \} catch \(e\) \{ \/\* ignore \*\/ \}\n        return;\n    \}/);
  assert.match(bg, /if \(isBlockedUrl\(url\)\) \{\n        checkSuspended\(false\);/);
  assert.match(bg, /if \(m\.t === 'ra-suspend-check'\) \{\n        checkSuspended\(!!m\.force\)\.then\(function \(hit\) \{\n            return loadSuspended\(\)\.then\(function \(rec\) \{ send\(\{ suspended: !!\(hit \|\| rec\), rec: rec \|\| null \}\); \}\);\n        \}\);\n        return true;\n    \}/);
  assert.match(bg, /loadSuspended\(\)\.then\(function \(\) \{ return checkSuspended\(false\); \}\);/);
  assert.match(bg, /if \(alarm && alarm\.name === UPDATE_ALARM\) \{ checkUpdate\(false\); checkSuspended\(false\); \}/);
  const popup = ext('popup.js');
  assert.match(popup, /let suspended = false;/);
  assert.match(popup, /if \(suspended\) state = 'suspended';/);
  assert.match(popup, /pill\.textContent = suspended \? 'suspended' : blocked \? 'blocked' :/);
  assert.match(popup, /\$\('susp'\)\.hidden = !suspended;/);
  assert.match(popup, /if \(suspended\) \{ text = 'Account suspended — automation stopped'; tone = 'bad'; \}/);
  assert.match(popup, /\$\('start'\)\.hidden = running \|\| blocked \|\| suspended;/);
  assert.match(popup, /\$\('stop'\)\.hidden = !running \|\| blocked \|\| suspended;/);
  assert.match(popup, /\$\('daily'\)\.disabled = !tab \|\| !injected \|\| blocked \|\| suspended;/);
  assert.match(popup, /const sus = await bg\(\{ t: 'ra-suspend-check' \}\);/);
  assert.match(popup, /suspended = !!\(sus && sus\.suspended\) \|\| !!\(status && status\.suspended\);/);
  const html = ext('popup.html');
  assert.match(html, /<div class="suspbanner" id="susp" hidden role="alert">/);
  assert.match(html, /<div class="susp-title">Account suspended — automation stopped<\/div>/);
  assert.match(html, /<div class="susp-sub">Microsoft suspended this Rewards account\. The automator is off and will not retry\.<\/div>/);
  assert.match(html, /<a class="susp-link" href="https:\/\/rewards\.bing\.com\/support" target="_blank" rel="noopener">How to appeal →<\/a>/);
  const css = ext('popup.css');
  assert.match(css, /\.pill\[data-state="blocked"\], \.pill\[data-state="suspended"\] \{ color: var\(--bad\); border-color: rgba\(239, 123, 107, \.45\); background: rgba\(239, 123, 107, \.12\); \}/);
  assert.match(css, /\.suspbanner \{/);
  assert.match(css, /\.susp-title \{/);
  assert.match(css, /\.susp-link \{/);
});

test('3.0.9: the appeal guide and the risk docs are there', () => {
  const appeal = fs.readFileSync(path.join(root, 'docs/APPEAL.md'), 'utf8');
  assert.match(appeal, /https:\/\/rewards\.bing\.com\/support/);
  assert.match(appeal, /Hello Microsoft Rewards Support,/);
  assert.match(appeal, /I used a browser script that did Bing searches/);
  assert.match(appeal, /I have\nturned the script off and removed it\. I will not use it again\./);
  assert.match(appeal, /Please review my account by hand\./);
  assert.match(appeal, /greyed out/);
  assert.match(appeal, /Ctrl\+Shift\+N/);
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /## Risk and safety/);
  assert.match(readme, /Limiting your searches\nin Microsoft Rewards/);
  assert.match(readme, /No automation is 100% safe\./);
  assert.match(readme, /Account suspended — automation stopped/);
  assert.match(readme, /docs\/APPEAL\.md/);
  assert.match(readme, /45 to 150\n  seconds/);
  assert.match(readme, /30 searches a day/);
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  assert.match(changelog, /Suspended account: stop at once\./);
  assert.match(changelog, /docs\/APPEAL\.md/);
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.0.9.md'), 'utf8');
  assert.match(doc, /## 7\. What triggers a Rewards suspension/);
  assert.match(doc, /## 8\. Safety design in 3\.0\.9/);
  assert.match(doc, /Spread out your searches throughout the day/);
});
