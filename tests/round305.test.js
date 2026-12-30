'use strict';

// 3.0.5 checks (no browser, no network):
// 1) mobile searches: phone user agent on the mobile pass, desktop pass clean;
// 2) the auto plan splits a shared daily cap between desktop and mobile;
// 3) auto opens the daily worker when searches are done but work is left;
// 4) the Explore quiet path waits for the flyout and the worker stays put;
// 5) the desktop app files, the GM shim and the build script are in the repo;
// 6) the README, CHANGELOG and research doc cover 3.0.5.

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

test('3.0.5: the mobile pass sends a phone user agent on the search and the report calls', () => {
  assert.match(source, /const MOBILE_SEARCH_UA = 'Mozilla\/5\.0 \(Linux; Android 15; Pixel 9\)[^']*Mobile Safari\/537\.36 EdgA\/143\.0\.0\.0';/);
  const calls = [];
  const xhr = (d) => {
    calls.push({ method: d.method, url: d.url, headers: d.headers || {}, data: d.data || null });
    if (d.method === 'GET') d.onload({ status: 200, responseText: '<html>IG:"ABCDEF0123456789ABCDEF"</html>' });
    else d.onload({ status: 200, responseText: 'ok' });
  };
  const code = [
    "const MOBILE_SEARCH_UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0';",
    extractFn('httpSearchUrl'),
    extractFn('searchIgFromHtml'),
    extractFn('httpPost'),
    extractFn('httpSearchCredit'),
    extractFn('httpSearchStep'),
    'return { step: httpSearchStep };'
  ].join('\n');
  const fns = new Function('GM_xmlhttpRequest', code)(xhr);

  let ok = null;
  fns.step('weather today', 'desktop', (v) => { ok = v; });
  assert.equal(ok, true);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url, 'https://www.bing.com/search?q=weather%20today&form=QBLH');
  assert.equal(calls[0].headers['user-agent'], undefined, 'desktop search has no phone user agent');
  assert.match(calls[1].url, /\/rewardsapp\/ncheader\?/);
  assert.equal(calls[1].headers['user-agent'], undefined);
  assert.match(calls[2].url, /\/rewardsapp\/reportActivity\?/);
  assert.equal(calls[2].headers['user-agent'], undefined);
  assert.equal(calls[2].data, 'url=' + encodeURIComponent('https://www.bing.com/search?q=weather%20today&form=QBLH'));

  calls.length = 0;
  ok = null;
  fns.step('weather today', 'mobile', (v) => { ok = v; });
  assert.equal(ok, true);
  assert.equal(calls.length, 3);
  assert.match(calls[0].headers['user-agent'], /Android 15.*EdgA\/143/);
  assert.match(calls[1].headers['user-agent'], /Android 15.*EdgA\/143/);
  assert.match(calls[2].headers['user-agent'], /Android 15.*EdgA\/143/);
  assert.match(source, /httpSearchStep\(query, phase, function \(ok\) \{/);
  assert.match(source, /httpSearchCredit\(query, ig, phase, finish\)/);
});

test('3.0.5: the auto plan splits a shared search cap between desktop and mobile', () => {
  const code = [extractFn('autoStartPlan'), 'return autoStartPlan;'].join('\n');
  const fn = new Function('dailyDoneToday', 'dailyDayKey', 'state', code)(() => false, () => '2026-12-24', {});
  const base = { autoDaily: true, autoPaused: false, workTab: false, running: false, paused: '', autoRunsDay: '', autoRuns: 0, autoCooldownUntil: 0 };
  const live = (d, m, left) => ({ at: 1, left: left == null ? (d + m) * 5 : left, desktopLeft: d, mobileLeft: m, workLeft: false, signedIn: true });
  assert.deepEqual(fn(1000, 'rewards.bing.com', live(40, 0, 200), base), { searches: 40, desktop: 20, mobile: 20 });
  assert.deepEqual(fn(1000, 'rewards.bing.com', live(5, 0, 25), base), { searches: 5, desktop: 3, mobile: 2 });
  assert.deepEqual(fn(1000, 'rewards.bing.com', live(1, 0, 5), base), { searches: 1, desktop: 1, mobile: 0 });
  assert.deepEqual(fn(1000, 'rewards.bing.com', live(10, 5, 75), base), { searches: 15, desktop: 10, mobile: 5 });
  assert.equal(fn(1000, 'rewards.bing.com', live(0, 0, 0), base), null);
  assert.equal(fn(1000, 'rewards.bing.com', live(40, 0, 200), Object.assign({}, base, { autoDaily: false })), null);

  const fbCode = [extractFn('autoFallbackPlan'), 'return autoFallbackPlan;'].join('\n');
  const fb = new Function('dailyDoneToday', 'dailyDayKey', 'AUTO_FALLBACK_SEARCHES', 'AUTO_FALLBACK_DELAY_MS', 'state', fbCode)(() => false, () => '2026-12-24', 20, 9000, {});
  assert.deepEqual(fb(20000, 'rewards.bing.com', null, base, 1000), { searches: 20, desktop: 10, mobile: 10, fallback: true });
});

test('3.0.5: auto opens the daily worker when searches are done but work is left', () => {
  const code = [extractFn('autoDailyDue'), 'return autoDailyDue;'].join('\n');
  const mk = (over) => {
    const st = Object.assign({ autoDaily: true, autoPaused: false, workTab: false, running: false, paused: '', autoCooldownUntil: 0, autoRunsDay: '2026-12-24', autoRuns: 0 }, over.state || {});
    const live = Object.assign({ at: 1, left: 40, desktopLeft: 0, mobileLeft: 0, workLeft: true, signedIn: true }, over.live || {});
    const fn = new Function('dailyDoneToday', 'dailyDayKey', 'livePlanFromStats', 'otherWorkerFresh', 'state', 'location', 'stats', code)(
      () => !!over.done, () => '2026-12-24', () => (over.live === null ? null : live), () => !!over.other, st, { hostname: 'rewards.bing.com' }, {}
    );
    return fn(1000, 'rewards.bing.com');
  };
  assert.equal(mk({}), true, 'work left and no searches left starts the daily worker');
  assert.equal(mk({ live: { desktopLeft: 5 } }), false, 'searches left use the search run');
  assert.equal(mk({ live: { workLeft: false } }), false, 'nothing left');
  assert.equal(mk({ done: true }), false, 'day already done');
  assert.equal(mk({ state: { autoDaily: false } }), false, 'auto off');
  assert.equal(mk({ state: { autoRuns: 6 } }), false, '6 starts a day at most');
  assert.equal(mk({ other: true }), false, 'another worker is alive');
  assert.equal(mk({ live: { signedIn: false } }), false, 'signed out');
  assert.equal(mk({ live: null }), false, 'no live numbers yet');
  assert.equal(mk({ state: { autoCooldownUntil: 5000 } }), false, 'cooldown');
  assert.match(source, /if \(autoStartDue\(Date\.now\(\)\)\) startRun\(\);\n            else if \(typeof autoDailyDue === 'function' && autoDailyDue\(Date\.now\(\)\)\) startDailyOnly\(\);/);

  const calls = [];
  const st = { autoRunsDay: '2026-12-24', autoRuns: 1, workTab: false, running: false, dailyOnly: false };
  const code2 = [
    "const ROOT_KEY = 'ra_root_v1';",
    "const DAILY_URL = 'https://rewards.bing.com/?ra=work';",
    extractFn('startDailyOnly'),
    'return startDailyOnly;'
  ].join('\n');
  const start = new Function('state', 'dailyDayKey', 'GM_setValue', 'save', 'openWorkTab', 'render', code2)(
    st, () => '2026-12-24', (k, v) => calls.push(['set', k, v]), () => calls.push(['save']), (force, url) => { calls.push(['open', force, url]); return true; }, () => calls.push(['render'])
  );
  assert.equal(start(), true);
  assert.equal(st.dailyOnly, true);
  assert.equal(st.autoRuns, 2);
  assert.ok(st.autoCooldownUntil > Date.now());
  assert.deepEqual(calls.find((c) => c[0] === 'open'), ['open', true, 'https://rewards.bing.com/?ra=work']);

  const st2 = { autoRunsDay: '2026-12-24', autoRuns: 0, workTab: false, running: false, dailyOnly: false };
  const start2 = new Function('state', 'dailyDayKey', 'GM_setValue', 'save', 'openWorkTab', 'render', code2)(
    st2, () => '2026-12-24', () => {}, () => {}, () => false, () => {}
  );
  assert.equal(start2(), false);
  assert.equal(st2.dailyOnly, false);
  assert.equal(st2.workTabPing, 0);
});

test('3.0.5: the Explore quiet path waits for the flyout and the worker stays put', () => {
  assert.ok(source.includes("if (cur && cur.stage === 'bg') {\n            if (exploreQuietBusy) return true;\n            if (cur.at && now - cur.at < 60000) return true;"));
  assert.ok(source.includes("if (!stats.exploreReport && !stats.exploreCards) {\n            if (!stats.at || (bootAt && now - bootAt < 12000)) return false;\n        }"));
  assert.ok(source.includes("!/^\\/earn\\/?$/i.test(String(location.pathname || ''))"));
});

test('3.0.5: the desktop app files, the GM shim and the build script are in the repo', () => {
  const files = ['desktop/Program.cs', 'desktop/BrowserHost.cs', 'desktop/GmHost.cs', 'desktop/MainForm.cs', 'desktop/Cdp.cs', 'desktop/Shim.js', 'desktop/app.manifest', 'tools/build-desktop.mjs'];
  for (const f of files) assert.ok(fs.existsSync(path.join(root, f)), f + ' exists');
  const shim = fs.readFileSync(path.join(root, 'desktop/Shim.js'), 'utf8');
  for (const name of ['GM_getValue', 'GM_setValue', 'GM_deleteValue', 'GM_registerMenuCommand', 'GM_notification', 'GM_openInTab', 'GM_xmlhttpRequest', '__raHttpResult', '__raStoreSet', '__raStoreDel', '__raMenuRun']) {
    assert.ok(shim.includes(name), 'shim has ' + name);
  }
  new Function(shim);
  const program = fs.readFileSync(path.join(root, 'desktop/Program.cs'), 'utf8');
  for (const s of ['--test', 'RewardsAutomator.user.js', 'IsSignedIn', 'Pacific Standard Time']) assert.ok(program.includes(s), 'Program.cs has ' + s);
  const browser = fs.readFileSync(path.join(root, 'desktop/BrowserHost.cs'), 'utf8');
  for (const s of ['msedge.exe', 'chrome.exe', '--remote-debugging-port=0', '--headless=new', 'Runtime.addBinding', '__raBridge', 'Network.setCookie', 'Network.getAllCookies', 'Page.loadEventFired', 'Target.createTarget']) {
    assert.ok(browser.includes(s), 'BrowserHost.cs has ' + s);
  }
  const gm = fs.readFileSync(path.join(root, 'desktop/GmHost.cs'), 'utf8');
  for (const s of ['CookieContainer', 'AutomaticDecompression', 'user-agent', 'window.__raHttpResult', 'SetCookieAsync']) assert.ok(gm.includes(s), 'GmHost.cs has ' + s);
  assert.ok(browser.includes('Network.setCookie'), 'BrowserHost.cs has Network.setCookie');
  const form = fs.readFileSync(path.join(root, 'desktop/MainForm.cs'), 'utf8');
  for (const s of ['Start with Windows', 'RunHeadlessAsync', 'SignInAsync', 'OpenPanel', '--tray']) assert.ok(form.includes(s), 'MainForm.cs has ' + s);
  const build = fs.readFileSync(path.join(root, 'tools/build-desktop.mjs'), 'utf8');
  for (const s of ['csc.exe', '/target:winexe', '/resource:', 'RewardsAutomator.exe', 'RewardsAutomator.user.js']) assert.ok(build.includes(s), 'build script has ' + s);
  assert.match(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), /dist\//);
});

test('3.0.5: the README, CHANGELOG and research doc cover the desktop app and mobile searches', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /## Desktop app/);
  assert.match(readme, /RewardsAutomator\.exe/);
  assert.match(readme, /no Tampermonkey/i);
  assert.match(readme, /Start with Windows/);
  assert.match(readme, /mobile searches/i);
  assert.match(readme, /shared daily/i);
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  assert.match(changelog, /^## 3\.0\.5 /m);
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.0.5.md'), 'utf8');
  assert.match(doc, /IsMobileClient/);
  assert.match(doc, /EdgA/);
  assert.match(doc, /CDP/);
  assert.match(doc, /RewardsAutomator\.exe/);
  assert.match(source, /\/\/ @version\s+3\.52\.0/);
  assert.match(source, /const VERSION = '3\.52\.0';/);
  assert.match(readme, /desktop app, mobile searches/);
});
