'use strict';

// 3.0.6 checks (no browser, no network):
// 1) mobile searches that do not count fall back to desktop searches;
// 2) the Explore quiet path tries the flyout search hint once;
// 3) the desktop app: default user agent, script auto-update, single copy,
//    stale browser reuse, browser fallback, startup path refresh, app log;
// 4) the README, CHANGELOG and research doc cover 3.0.6.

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

test('3.0.6: mobile searches that do not count fall back to desktop searches', () => {
  const fn = new Function(extractFn('fallbackMobilePlan') + '\nreturn fallbackMobilePlan;')();
  const st = (over) => Object.assign({ mode: 'both', desktopCount: 20, mobileCount: 20, progress: { desktop: 20, mobile: 3 } }, over || {});
  const a = st();
  assert.equal(fn(a), true, 'desktop done and mobile in progress: converts');
  assert.equal(a.desktopCount, 37, 'the 17 mobile searches left move to desktop');
  assert.equal(a.mobileCount, 3, 'the mobile count stops at what ran');
  assert.equal(fn(st({ progress: { desktop: 19, mobile: 3 } })), false, 'desktop not done yet');
  assert.equal(fn(st({ progress: { desktop: 20, mobile: 0 } })), false, 'no mobile search ran yet');
  assert.equal(fn(st({ progress: { desktop: 20, mobile: 20 } })), false, 'nothing left');
  assert.equal(fn(st({ mode: 'mobile' })), false, 'mobile-only mode is not changed');
  assert.equal(fn(st({ mobileCount: 0 })), false, 'no mobile plan');
  assert.equal(fn(st({ desktopCount: 0, progress: { desktop: 0, mobile: 2 } })), true, 'a mobile-only plan with mode both converts too');

  // stopNoCredit keeps the run going when the mobile fallback applies.
  const calls = [];
  const state = { running: true, workTab: true, dailyOnly: false, mode: 'both', desktopCount: 20, mobileCount: 20, progress: { desktop: 20, mobile: 3 }, stagnant: 3, creditCheck: { at: 1 }, pending: { query: 'q' }, pendingSince: 1, nextAt: 0, breakUntil: 0, lastNoCreditAt: 0, autoCooldownUntil: 0, mobileFallbackDay: '' };
  const code = [
    "const NO_CREDIT_COOLDOWN_MS = 30 * 60000;",
    extractFn('fallbackMobilePlan'),
    extractFn('stopNoCredit'),
    'return stopNoCredit;'
  ].join('\n');
  const stop = new Function('state', 'dailyDayKey', 'save', 'render', 'noteRetry', 'recordRun', 'totalDone', 'totalPlanned', 'runExtra', 'closeWorkTab', 'shutdownWorker', code)(
    state, () => '2026-12-24', () => calls.push('save'), () => calls.push('render'), (m) => calls.push('note:' + m), () => calls.push('record'), () => 23, () => 40, () => ({}), () => calls.push('close'), () => calls.push('shutdown')
  );
  stop();
  assert.equal(state.running, true, 'the run keeps going');
  assert.equal(state.workTab, true, 'the worker stays open');
  assert.equal(state.desktopCount, 37);
  assert.equal(state.mobileCount, 3);
  assert.equal(state.mobileFallbackDay, '2026-12-24');
  assert.equal(state.stagnant, 0);
  assert.equal(state.creditCheck, null);
  assert.ok(state.nextAt > Date.now(), 'the next search is scheduled');
  assert.ok(calls.includes('note:Mobile searches did not count. Running the rest as desktop searches.'));
  assert.ok(!calls.includes('close'), 'the worker tab is not closed');
  assert.ok(!calls.includes('record'), 'no run is recorded as stopped');

  // autoStartPlan plans all desktop when mobile did not count today.
  const planCode = [extractFn('autoStartPlan'), 'return autoStartPlan;'].join('\n');
  const plan = new Function('dailyDoneToday', 'dailyDayKey', 'state', planCode)(() => false, () => '2026-12-24', {});
  const base = { autoDaily: true, autoPaused: false, workTab: false, running: false, paused: '', autoRunsDay: '', autoRuns: 0, autoCooldownUntil: 0, mobileFallbackDay: '2026-12-24' };
  const live = { at: 1, left: 200, desktopLeft: 40, mobileLeft: 0, workLeft: false, signedIn: true };
  assert.deepEqual(plan(1000, 'rewards.bing.com', live, base), { searches: 40, desktop: 40, mobile: 0 }, 'all desktop after a mobile fallback day');
  assert.deepEqual(plan(1000, 'rewards.bing.com', live, Object.assign({}, base, { mobileFallbackDay: '2026-12-23' })), { searches: 40, desktop: 20, mobile: 20 }, 'a new day splits again');
  assert.match(source, /if \(m <= 0 && d > 0 && st\.mobileFallbackDay !== day\) \{/);
  assert.match(source, /mobileFallbackDay: '', \/\/ 3\.0\.6/);
  assert.match(source, /out\.mobileFallbackDay = s && typeof s === 'object' && s\.mobileFallbackDay \? String\(s\.mobileFallbackDay\) : '';/);
});

test('3.0.6: the Explore quiet path tries the flyout search hint once', () => {
  const rep = new Function([extractFn('flyoutNum'), extractFn('flyoutTrue'), extractFn('exploreUnlockNote'), extractFn('flyoutExploreReport'), 'return flyoutExploreReport;'].join('\n'))();
  const data = { flyoutResult: { exploreOnBingPromotions: [{ name: 'ENUS_airlinetickets_exploreonbing_activation_Evergreen', activityType: 'bingredirect', hash: 'a'.repeat(64), attributes: { title: 'Take off soon', description: 'Search on Bing to book affordable flights', searchHintCategory: 'Find airline tickets', complete: 'False', is_unlocked: 'True', isInProgress: 'True', max: '10' } }] } };
  const out = rep(data);
  assert.equal(out.cards[0].hint, 'Find airline tickets', 'the report card keeps the search hint');
  assert.match(source, /alt: \(entry && entry\.hint \? entry\.hint : ''\) \|\| \(typeof exploreAltFor === 'function' \? exploreAltFor\(q\.key\) : ''\), retried: false, ig: ''/);
  assert.match(source, /alt: \(entry && entry\.hint \? entry\.hint : ''\) \|\| \(typeof exploreAltFor === 'function' \? exploreAltFor\(q\.key\) : ''\), retried: false, href: dest/);

  // exploreQuietCard: first search does not credit, the hint search does.
  const searches = [];
  let flyoutReads = 0;
  const html1 = '<script>window._G={IG:"AAAA1111BBBB2222"};window.data_iid = "SERP.5064";window["rw_mqs_cg"] = "travel";</script>';
  const html2 = '<script>window._G={IG:"CCCC3333DDDD4444"};window.data_iid = "SERP.5060";</script>';
  const flyout = (complete) => JSON.stringify({ userInfo: { balance: complete ? 11461 : 11451 }, flyoutResult: { exploreOnBingPromotions: [{ name: 'ENUS_airlinetickets_exploreonbing_activation_Evergreen', attributes: { title: 'Take off soon', complete: complete ? 'True' : 'False', is_unlocked: 'True', isInProgress: 'True', max: '10' } }] } });
  const gm = (o) => {
    if (o.method === 'GET' && /panelflyout/.test(o.url)) { flyoutReads += 1; o.onload({ status: 200, responseText: flyout(searches.length >= 2) }); return; }
    if (o.method === 'GET' && /\/search\?q=/.test(o.url)) { if (!/rdr=1/.test(o.url)) searches.push(decodeURIComponent((o.url.match(/[?&]q=([^&]+)/) || [])[1] || '')); o.onload({ status: 200, responseText: /rdr=1/.test(o.url) ? html2 : html1 }); return; }
    if (o.method === 'GET') { o.onload({ status: 200, responseText: html1 }); return; }
    o.onload({ status: 200, responseText: 'ok' });
  };
  const reports = [];
  const code = [
    extractFn('flyoutNum'), extractFn('flyoutTrue'), extractFn('flyoutExploreReport'),
    extractFn('exploreSearchUrl'), extractFn('explorePageInfo'), extractFn('exploreGet'), extractFn('explorePost'), extractFn('exploreWait'), extractFn('exploreBgSearch'),
    extractFn('fetchFlyoutJson'), extractFn('exploreFlyoutState'), extractFn('exploreCardCredited'), extractFn('exploreQuietCard'),
    'return exploreQuietCard;'
  ].join('\n');
  const fn = new Function('window', 'GM_xmlhttpRequest', 'reportFlyoutActivity', 'reportBonusOfferAction', 'discoverReportAction', 'exploreOfferFor', 'stats', 'readExplore', 'writeExplore', 'setTimeout', code)(
    {}, gm, async (w, entry) => { reports.push(entry.offerId); return true; }, async () => false, async () => '', () => null, {}, () => ({ current: null }), () => {}, (f) => { f(); return 0; }
  );
  const cur = { id: 'take-off-soon', title: 'Take off soon', offerId: 'ENUS_airlinetickets_exploreonbing_activation_Evergreen', query: 'affordable flights to new york', key: 'flight', alt: 'Find airline tickets', retried: false, ig: '', at: 1, stage: 'bg', beforePoints: 11451 };
  const entry = { offerId: cur.offerId, title: cur.title, hash: 'a'.repeat(64), activityType: 'bingredirect', hint: 'Find airline tickets' };
  return fn(cur, entry, { channel: 'BingFlyout', partnerId: 'BingRewards', userId: 'u1' }).then((res) => {
    assert.equal(res.ok, true, 'the hint search credits the card');
    assert.deepEqual(searches, ['affordable flights to new york', 'Find airline tickets'], 'the second search uses the flyout hint');
    assert.equal(reports.length, 2, 'the card is reported again before the second search');
    assert.equal(cur.retried, true);
    assert.ok(flyoutReads >= 2, 'the flyout is read again');
  });
});

test('3.0.6: the desktop app sends a user agent, updates the script and handles a stale browser', () => {
  const gm = fs.readFileSync(path.join(root, 'desktop/GmHost.cs'), 'utf8');
  assert.match(gm, /public const string DesktopUserAgent = "Mozilla\/5\.0 \(Windows NT 10\.0; Win64; x64\)[^"]*Edg\/143\.0\.0\.0";/);
  assert.match(gm, /if \(!hasUserAgent\) req\.Headers\.TryAddWithoutValidation\("User-Agent", DesktopUserAgent\);/);
  assert.match(gm, /req\.Headers\.TryAddWithoutValidation\("User-Agent", DesktopUserAgent\);/);
  const program = fs.readFileSync(path.join(root, 'desktop/Program.cs'), 'utf8');
  for (const s of ['UpdateUserScriptAsync', 'LoadUserScript', 'CompareVersions', 'ScriptVersion', 'Local\\\\RewardsAutomator', 'Local\\\\RewardsAutomatorShow', 'ShowFromTray', 'releases/latest/download/rewards-automator.user.js', 'raw.githubusercontent.com/ezurinho/rewards-automator/main/rewards-automator.user.js', 'userscript.js', '--update-script', '--script-dir', 'appVersion', 'scriptVersion', 'scriptSource']) {
    assert.ok(program.includes(s), 'Program.cs has ' + s);
  }
  const browser = fs.readFileSync(path.join(root, 'desktop/BrowserHost.cs'), 'utf8');
  for (const s of ['TryReuseAsync', 'KillProfileBrowsers', 'LaunchOneAsync', 'AttachFirstPageAsync', 'Browser.getVersion', 'Win32_Process', 'window.__RA_APP__', 'browser try ']) {
    assert.ok(browser.includes(s), 'BrowserHost.cs has ' + s);
  }
  const form = fs.readFileSync(path.join(root, 'desktop/MainForm.cs'), 'utf8');
  for (const s of ['RefreshStartupPath', 'app.log', 'app.old.log', '15 * 60 * 1000', 'versionLabel', 'script updated to ', 'ShowBalloonTip(4000', 'ShowFromTray', 'Running in the tray', 'Sign in in the app window', 'panel window opened']) {
    assert.ok(form.includes(s), 'MainForm.cs has ' + s);
  }
  const build = fs.readFileSync(path.join(root, 'tools/build-desktop.mjs'), 'utf8');
  for (const s of ['AssemblyVersion', 'AssemblyFileVersion', 'System.Management.dll', 'AssemblyInfo.g.cs']) {
    assert.ok(build.includes(s), 'build script has ' + s);
  }
  assert.match(source, /if \(typeof window !== 'undefined' && window\.__RA_APP__\) \{\n            refs\.changelog\.appendChild\(el\('span', \{ class: 'changelog-note', text: 'restart the app to update' \}\)\);\n            return;\n        \}/);
});

test('3.0.6: the README, CHANGELOG and research doc cover 3.0.6', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /## What 3\.0\.6 changes/);
  assert.match(readme, /More info/);
  assert.match(readme, /Run anyway/);
  assert.match(readme, /updates the script by itself/i);
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  assert.match(changelog, /^## 3\.0\.6 /m);
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.0.6.md'), 'utf8');
  assert.match(doc, /User-Agent/);
  assert.match(doc, /SmartScreen/);
  assert.match(doc, /DevToolsActivePort/);
  assert.match(doc, /mobile/i);
  assert.match(source, /\/\/ @version\s+3\.46\.0/);
  assert.match(source, /const VERSION = '3\.46\.0';/);
  assert.match(readme, /app fixes, mobile fallback/);
});
