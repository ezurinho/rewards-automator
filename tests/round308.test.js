'use strict';

// 3.0.8 checks (no browser, no network):
// 1) the More ways to earn card: stamp bonus and streak bonus rows, progress
//    bars, do-now buttons (claim now, check in, read now, run now);
// 2) the do-now buttons run the task in the browser and send the command in
//    the app window; the hidden run picks the command up from the page store;
// 3) the desktop app: repair (reset browser data), reload link, WebView2
//    crash recovery and stale WebView2 cleanup, saved cookies for the sign in
//    and the panel window, do-now commands to the hidden run;
// 4) the README, CHANGELOG and research doc cover 3.0.8.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const desktop = (f) => fs.readFileSync(path.join(root, 'desktop', f), 'utf8');

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

test('3.0.8: earnWays adds the stamp bonus and the streak bonus with progress and do-now actions', () => {
  const labels = source.match(/const EARN_STREAK_LABELS = \{[^\n]*\};/)[0] + '\n' + source.match(/const EARN_LEVEL_LABELS = \{[^\n]*\};/)[0] + '\n' + source.match(/const EARN_ACT_LABELS = \{[^\n]*\};/)[0];
  assert.match(source, /const EARN_ACT_LABELS = \{ claim: 'claim now', checkin: 'check in', read: 'read now', run: 'run now', search: 'search now', keep: 'claim now' \};/);
  const fn = new Function('fmtPts', labels + '\n' + extractFn('earnWays') + '\nreturn earnWays;')((n) => Number(n).toLocaleString('en-US'));
  const st = {
    checkIn: [
      { key: 'bing', done: true, step: 3, total: 7, prize: 100, offered: true },
      { key: 'dset', done: true, step: 2, total: 7, prize: 100, offered: true },
      { key: 'sapphire', done: false, step: 0, total: 7, prize: 50, offered: true }
    ],
    stamps: { done: 10, max: 12, points: 1000 },
    streakBonus: { done: 4, total: 7, points: 105, text: '3 days left for your 105 point bonus' },
    levelTasks: [
      { key: 'dailyset', title: 'Complete the Daily Set for 7 days in a row', done: 1, max: 7, complete: false }
    ],
    monthlyBonuses: {
      level: { points: 700, done: true },
      dse: { points: 350, done: false },
      star: { points: 3500, progress: 50, done: false }
    },
    dapi: { ok: true, checkIn: false, read: { done: 12, max: 30 } },
    claimable: 423
  };
  const rows = fn(st);
  const byKey = {};
  rows.forEach((r) => { byKey[r.key] = r; });
  assert.deepEqual(Object.keys(byKey), ['streak-bing', 'streak-dset', 'streak-sapphire', 'stamp', 'streakbonus', 'level-dailyset', 'month-level', 'month-dse', 'month-star', 'app-checkin', 'read', 'claim']);
  assert.equal(byKey['streak-bing'].pct, 43, '3 of 7 days');
  assert.equal(byKey['streak-bing'].act, 'run');
  assert.equal(byKey['streak-dset'].pct, 29, '2 of 7 days');
  assert.equal(byKey['streak-dset'].done, true);
  assert.equal(byKey['stamp'].label, 'Stamp bonus');
  assert.equal(byKey['stamp'].text, '10/12');
  assert.equal(byKey['stamp'].done, false);
  assert.equal(byKey['stamp'].pts, 1000);
  assert.equal(byKey['stamp'].pct, 83);
  assert.equal(byKey['stamp'].act, 'run');
  assert.equal(byKey['streakbonus'].label, 'Streak bonus');
  assert.equal(byKey['streakbonus'].text, '4/7');
  assert.equal(byKey['streakbonus'].pts, 105);
  assert.equal(byKey['streakbonus'].pct, 57);
  assert.equal(byKey['streakbonus'].hint, '3 days left for your 105 point bonus');
  assert.equal(byKey['streakbonus'].act, 'run');
  assert.equal(byKey['level-dailyset'].pct, 14);
  assert.equal(byKey['level-dailyset'].act, '');
  assert.equal(byKey['month-level'].pct, null);
  assert.equal(byKey['month-dse'].pct, null);
  assert.equal(byKey['month-star'].pct, 1);
  assert.equal(byKey['app-checkin'].act, 'checkin');
  assert.equal(byKey['app-checkin'].pct, null);
  assert.equal(byKey['read'].pct, 40);
  assert.equal(byKey['read'].act, 'read');
  assert.equal(byKey['claim'].act, 'claim');
  assert.equal(byKey['claim'].pct, null);
  // a full stamp card is done
  const full = fn({ stamps: { done: 12, max: 12, points: 1000 } });
  assert.equal(full[0].done, true);
  assert.equal(full[0].pct, 100);
  // no stamp or streak bonus data: no rows
  assert.equal(fn({}).length, 0);
  // the card paints the do-now button and the progress bar
  assert.match(source, /actLabel \? el\('button', \{ class: 'em-do', type: 'button', text: actLabel, title: r\.hint \|\| actLabel, 'aria-label': actLabel \+ ': ' \+ r\.label, on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); earnDoNow\(r\.act\); \} \} \}\) : null,/);
  assert.match(source, /r\.pct != null \? el\('span', \{ class: 'em-bar', 'aria-hidden': 'true' \}, el\('i', \{ class: 'em-fill', style: 'width:' \+ r\.pct \+ '%' \}\)\) : null/);
  assert.match(source, /'\.em-do\{flex:0 0 auto;margin-left:auto;border:1px solid color-mix\(in srgb,var\(--brass\) 45%,var\(--line\)\);/);
  assert.match(source, /'\.em-bar\{flex:0 0 100%;height:3px;border-radius:99px;background:var\(--line\);overflow:hidden\}',/);
  assert.match(source, /'\.em-fill\{display:block;height:100%;border-radius:99px;background:var\(--brass\)\}',/);
  const cssSlice = source.slice(source.indexOf("'.em-row{flex-wrap:wrap;row-gap:2px}',"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(cssSlice.slice(0, cssSlice.indexOf("].join('\\n')"))), false, 'the new CSS uses theme tokens, no hex colors');
});

test('3.0.8: the do-now buttons run the task in the browser and send the command in the app window', () => {
  const calls = [];
  const fn = new Function('APP_VIEWER', 'appCommand', 'maybeClaim', 'completeDapiOffers', 'runDailyNow', 'claimTriedAt',
    extractFn('earnDoNow') + '\nreturn earnDoNow;'
  )(false, (c) => calls.push('app:' + c), () => calls.push('claim'), (f) => calls.push('dapi:' + f), () => calls.push('daily'), 123);
  fn('claim');
  fn('checkin');
  fn('read');
  fn('run');
  fn('');
  fn('nope');
  assert.deepEqual(calls, ['claim', 'dapi:true', 'dapi:true', 'daily'], 'the browser runs the task right here');
  const vcalls = [];
  const fv = new Function('APP_VIEWER', 'appCommand', 'maybeClaim', 'completeDapiOffers', 'runDailyNow', 'claimTriedAt',
    extractFn('earnDoNow') + '\nreturn earnDoNow;'
  )(true, (c) => vcalls.push(c), () => vcalls.push('claim'), () => vcalls.push('dapi'), () => vcalls.push('daily'), 0);
  fv('claim');
  fv('checkin');
  fv('read');
  fv('run');
  assert.deepEqual(vcalls, ['claim', 'checkin', 'read', 'start'], 'the app window sends the command to the app');

  // the hidden run picks the command up from the page store
  let store = {};
  const rcalls = [];
  const mk = (onRewards) => new Function('GM_getValue', 'onRewardsHost', 'maybeClaim', 'completeDapiOffers', 'runDailyNow', 'claimTriedAt', 'runCmdSeen',
    extractFn('runAppCommand') + '\nreturn { run: runAppCommand, seen: function () { return runCmdSeen; } };'
  )((k, d) => (k in store ? store[k] : d), () => onRewards, () => rcalls.push('claim'), (f) => rcalls.push('dapi:' + f), () => rcalls.push('daily'), 0, 0);
  const off = mk(false);
  store = { ra_run_cmd_v1: JSON.stringify({ cmd: 'claim', at: 100 }) };
  off.run();
  assert.deepEqual(rcalls, [], 'claim waits for a rewards page');
  assert.equal(off.seen(), 0, 'the claim command is not used up on a Bing page');
  const on = mk(true);
  on.run();
  assert.deepEqual(rcalls, ['claim']);
  assert.equal(on.seen(), 100);
  on.run();
  assert.deepEqual(rcalls, ['claim'], 'the same command runs once');
  store = { ra_run_cmd_v1: JSON.stringify({ cmd: 'checkin', at: 200 }) };
  on.run();
  store = { ra_run_cmd_v1: JSON.stringify({ cmd: 'read', at: 300 }) };
  on.run();
  store = { ra_run_cmd_v1: JSON.stringify({ cmd: 'daily', at: 400 }) };
  on.run();
  assert.deepEqual(rcalls, ['claim', 'dapi:true', 'dapi:true', 'daily']);
  assert.equal(on.seen(), 400);
  store = {};
  on.run();
  assert.deepEqual(rcalls, ['claim', 'dapi:true', 'dapi:true', 'daily']);
  // tick calls runAppCommand after the viewer return
  assert.match(source, /if \(typeof APP_VIEWER !== 'undefined' && APP_VIEWER\) \{ pull\(\); render\(\); return; \}\n        if \(typeof edgeBlockedNow === 'function' && edgeBlockedNow\(\)\) \{ render\(\); return; \}\n        \/\/ 3\.0\.8: a do-now command from the app window \(claim now, check in, read now\)\.\n        if \(typeof runAppCommand === 'function'\) runAppCommand\(\);/);
});

test('3.0.8: the desktop app repairs browser data, reloads a stuck page and sends do-now commands', () => {
  const main = desktop('MainForm.cs');
  const web = desktop('WebWindow.cs');
  const browser = desktop('BrowserHost.cs');
  // repair: reset the hidden browser profile and the WebView2 folder
  const prog = desktop('Program.cs');
  assert.match(main, /private async Task RepairAsync\(\)/);
  assert.match(main, /repairBtn\.Text = "repair";/);
  assert.match(main, /repairBtn\.Click \+= async delegate\(object s, EventArgs e\) \{ await RepairAsync\(\); \};/);
  assert.match(main, /Program\.RepairData\(dataDir, profileDir, new Action<string>\(AppendLog\)\)/);
  assert.match(main, /ShowBalloon\("Rewards Automator", ok \? "Browser data reset\. The saved sign in is kept\." : "Repair finished with errors\. See the log\."\);/);
  assert.match(prog, /public static Dictionary<string, object> RepairData\(string dataDir, string profileDir, Action<string> log\)/);
  assert.match(prog, /h\.KillProfileBrowsers\(profileDir\);/);
  assert.match(prog, /WebWindow\.KillStale\(udf, log\);/);
  assert.match(prog, /if \(Directory\.Exists\(d\)\)\n                    \{\n                        Directory\.Delete\(d, true\);/);
  assert.match(prog, /if \(Array\.IndexOf\(args, "--test-repair"\) >= 0\)/);
  assert.match(prog, /if \(a == "--test-repair"\) testRepair = true;/);
  assert.match(browser, /public void KillProfileBrowsers\(string profileDir\)/);
  // WebView2: stale process cleanup, crash recovery, page retry, reload link
  assert.match(web, /public static int KillStale\(string udf, Action<string> note\)/);
  assert.match(web, /if \(openCount <= 1\) KillStale\(udf, new Action<string>\(Note\)\);/);
  assert.match(web, /core\.ProcessFailed \+= OnProcessFailed;/);
  assert.match(web, /private void OnProcessFailed\(object sender, CoreWebView2ProcessFailedEventArgs e\)/);
  assert.match(web, /if \(mode == "signin"\)\n            \{\n                Failed = true;\n                try \{ Close\(\); \} catch \(Exception\) \{ \}\n                return;\n            \}/);
  assert.match(web, /if \(processFailedCount > 3\) return;/);
  assert.match(web, /webView\.CoreWebView2\.Reload\(\);/);
  assert.match(web, /if \(navFails > 3\) return;/);
  assert.match(web, /webView\.CoreWebView2\.Navigate\(startUrl\);/);
  assert.match(web, /reloadLabel\.Text = "reload";/);
  assert.match(web, /reloadLabel\.Click \+= delegate\(object s, EventArgs e\) \{ ReloadPage\(\); \};/);
  assert.match(web, /private void ReloadPage\(\)/);
  assert.match(web, /if \(openCount > 0\) openCount -= 1;/);
  // saved cookies seed the sign in and the panel window
  assert.match(main, /w = new WebWindow\("signin", dataDir, storePath, "", "", false\);\n                w\.PreCookies = Program\.LoadCookies\(cookiesPath\);/);
  assert.match(main, /w\.SeedCookies = Program\.LoadCookies\(cookiesPath\);\n            w\.PreCookies = Program\.LoadCookies\(cookiesPath\);/);
  // the panel window says when WebView2 is missing
  assert.match(main, /if \(w\.Failed\)\n                \{\n                    AppendLog\("WARN  the panel window is not available \(WebView2 missing\)\. The tasks still run\."\);/);
  // do-now commands reach the hidden run through the page store
  assert.match(main, /else if \(cmd == "claim" \|\| cmd == "checkin" \|\| cmd == "read"\) \{ Task ignored = Task\.Run\(new Func<Task>\(delegate \{ return RunCommandAsync\(cmd\); \}\)\); \}/);
  assert.match(main, /private async Task RunCommandAsync\(string cmd\)/);
  assert.match(main, /await h\.EvaluateAsync\(h\.InitialSessionId, "window\.__raStoreSet\('ra_run_cmd_v1', " \+ lit \+ "\)"\)\.ConfigureAwait\(true\);/);
  assert.match(main, /AppendLog\("INFO  command sent to the run: " \+ cmd\);/);
});

test('3.0.8: the README, CHANGELOG and research doc cover 3.0.8', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.0.8.md'), 'utf8');
  assert.match(readme, /3\.0\.8/);
  assert.match(readme, /do-now|do now/i);
  assert.match(readme, /repair/i);
  assert.match(changelog, /## 3\.0\.8/);
  assert.match(changelog, /do-now|do now/i);
  assert.match(doc, /3\.0\.8/);
  assert.match(doc, /WebView2/);
  assert.match(doc, /repair/i);
  assert.match(source, /\{ v: '3\.44\.0', text: 'forecast 7-30, streak alert, points by source, quick tasks' \}/);
});

// ---- 3.0.8 Edge pivot: the extension and the Edge API mode -----------------

test('3.0.8: Edge mode uses the Rewards API from the Bing tab (rewardsFetch, rewardsApiMode, panel open on Bing)', async () => {
  const calls = [];
  const mk = (onRewards) => new Function('onRewardsHost', 'rewardsBase', 'GM_xmlhttpRequest', 'window',
    extractFn('rewardsFetch') + '\nreturn rewardsFetch;'
  )(
    () => onRewards,
    () => 'https://rewards.bing.com',
    (o) => {
      calls.push(o);
      setTimeout(() => {
        if (o.url.indexOf('/fail') >= 0) o.onerror();
        else o.onload({ status: 200, responseText: 'hello ' + o.method });
      }, 0);
    },
    { fetch: async (u) => ({ ok: true, status: 200, text: async () => 'page ' + u }) }
  );
  const onR = mk(true);
  const r1 = await onR({ fetch: async (u) => ({ ok: true, status: 200, text: async () => 'page ' + u }) }, 'https://rewards.bing.com/dashboard', {});
  assert.equal(await r1.text(), 'page https://rewards.bing.com/dashboard');
  assert.equal(calls.length, 0, 'the rewards host uses the page fetch');
  const offR = mk(false);
  const r2 = await offR({ fetch: async () => { throw new Error('no page fetch'); } }, '/dashboard', { method: 'POST', headers: { 'Next-Action': 'x' }, body: '[]' });
  assert.equal(r2.ok, true);
  assert.equal(r2.status, 200);
  assert.equal(await r2.text(), 'hello POST');
  assert.equal(calls[0].url, 'https://rewards.bing.com/dashboard', 'relative URLs follow the rewards host');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].data, '[]');
  assert.equal(calls[0].headers['Next-Action'], 'x');
  const r3 = await offR({}, 'https://rewards.bing.com/fail', {});
  assert.equal(r3.ok, false);
  assert.equal(r3.status, 0);
  assert.equal(await r3.text(), '');

  const modeSrc = source.match(/function rewardsApiMode\(\) \{[^\n]*\}/)[0];
  const mode = (edge, rewards, bing) => new Function('EDGE_API', 'onRewardsHost', 'isBingHost', modeSrc + '\nreturn rewardsApiMode;')(edge, () => rewards, () => bing)();
  assert.equal(mode(false, true, false), true);
  assert.equal(mode(true, false, true), true, 'Edge on Bing uses the API mode');
  assert.equal(mode(false, false, true), false, 'Chrome on Bing keeps the old flow');
  assert.equal(mode(true, false, false), false);

  const open = (edge, rewards, bing) => new Function('EDGE_API', 'onRewardsHost', 'isBingHost', 'state', extractFn('panelOpenNow') + '\nreturn panelOpenNow;')(edge, () => rewards, () => bing, {})();
  assert.equal(open(true, false, true), true, 'the panel opens on Bing in Edge mode');
  assert.equal(open(false, false, true), false);
  assert.equal(open(false, true, false), true);
  assert.match(source, /if \(typeof window !== 'undefined' && window\.__RA_EXT__\) return true;\n            return \/Edg\\\/\/\.test\(String\(navigator\.userAgent \|\| ''\)\);/);
});

test('3.0.8: Edge API mode runs the Daily set, More activities, Explore and the claim from the Bing tab', () => {
  // the RSC passes accept the API mode (Bing tab in Edge) and use rewardsFetch
  for (const name of ['completeDailySetRsc', 'completeBonusOffersRsc', 'completePunchCardsRsc', 'completeAppQuest']) {
    assert.match(extractFn(name), /if \(!w \|\| !w\.document \|\| !\(typeof rewardsApiMode === 'function' \? rewardsApiMode\(\) : onDashboardPage\(w\.document\)\)\) return false;/, name + ' accepts the API mode');
  }
  assert.match(extractFn('fetchDailySetRsc'), /const rf = \(typeof rewardsFetch === 'function'\) \? rewardsFetch : function \(w, u, o\) \{ return w\.fetch\(u, o\); \};/);
  assert.match(extractFn('fetchDailySetRsc'), /const origin = \(typeof rewardsBase === 'function'\) \? rewardsBase\(\) : \(\(win\.location && win\.location\.origin\) \|\| 'https:\/\/rewards\.bing\.com'\);/);
  assert.match(extractFn('fetchDailySetRsc'), /const r = await rf\(win, urls\[i\], \{ credentials: 'include', cache: 'no-store' \}\);/);
  assert.match(extractFn('reportDailyCardAction'), /const r = await rf\(win, urls\[i\], \{/);
  assert.match(extractFn('discoverReportAction'), /const r = await rf\(w, origin \+ '\/dashboard', \{ credentials: 'include', cache: 'no-store' \}\);/);
  // claim: the server action is posted from the Bing tab
  assert.match(extractFn('discoverClaimActionId'), /if \(typeof fetch !== 'function' \|\| !\(typeof rewardsApiMode === 'function' \? rewardsApiMode\(\) : onRewardsHost\(\)\)\) return null;/);
  assert.match(extractFn('postClaimServerAction'), /const r = await rf\(typeof window !== 'undefined' \? window : null, url, \{/);
  // maybeDailySet: the API passes run first, then the Edge branch runs Explore and the claim, no rewards work tab
  const maybe = extractFn('maybeDailySet');
  assert.match(maybe, /if \(\(typeof rewardsApiMode === 'function' \? rewardsApiMode\(\) : onDashboardPage\(document\)\) && typeof maybeCompleteDailySetRsc === 'function'\) maybeCompleteDailySetRsc\(now\);/);
  assert.match(maybe, /if \(\(typeof EDGE_API !== 'undefined' && EDGE_API\) && !onRewardsHost\(\)\) \{\n            \/\/ 3\.0\.8: Edge cannot run the script on the rewards page\. The API\n            \/\/ pass above does the Daily set, More activities, Explore and the\n            \/\/ claim from this Bing tab; never open a rewards work tab\.\n            if \(typeof maybeExploreQuiet === 'function'\) maybeExploreQuiet\(now\);\n            if \(typeof maybeClaimEdge === 'function'\) maybeClaimEdge\(now\);\n            return;\n        \}/);
  // startDailyOnly: Edge runs the API passes right away, no work tab
  const start = extractFn('startDailyOnly');
  assert.match(start, /if \(\(typeof EDGE_API !== 'undefined' && EDGE_API\) && !onRewardsHost\(\)\) \{\n            \/\/ 3\.0\.8: on Edge the Bing tab runs the daily tasks with the API\./);
  assert.match(start, /try \{ maybeCompleteDailySetRsc\(Date\.now\(\)\); \} catch \(e\) \{ \/\* optional \*\/ \}\n            try \{ maybeCompleteExtrasRsc\(Date\.now\(\)\); \} catch \(e\) \{ \/\* optional \*\/ \}\n            try \{ maybeDiscovery\(Date\.now\(\)\); \} catch \(e\) \{ \/\* optional \*\/ \}\n            try \{ maybeClaimEdge\(Date\.now\(\)\); \} catch \(e\) \{ \/\* optional \*\/ \}\n            try \{ maybeExploreQuiet\(Date\.now\(\)\); \} catch \(e\) \{ \/\* optional \*\/ \}\n            render\(\);\n            return true;/);
  // openWorkTab never opens a rewards tab in Edge mode
  assert.match(extractFn('openWorkTab'), /if \(\(typeof EDGE_API !== 'undefined' && EDGE_API\) && !onRewardsHost\(\) && targetUrl && \/rewards\\\.\(bing\|microsoft\)\\\.com\/i\.test\(String\(targetUrl\)\)\) return false;/);
  // maybeClaimWorker and tickDailySet stop on Bing in Edge mode
  assert.match(extractFn('maybeClaimWorker'), /if \(\(typeof EDGE_API !== 'undefined' && EDGE_API\) && !onRewardsHost\(\)\) return false;/);
  assert.match(extractFn('tickDailySet'), /if \(ds\.finished\) return false;\n        \/\/ 3\.0\.8: on Edge the rewards page cannot run the script\. The API pass\n        \/\/ above is the only path: never move a Bing tab to the rewards page\.\n        if \(\(typeof EDGE_API !== 'undefined' && EDGE_API\) && !onRewardsHost\(\)\) return false;/);
  // Explore and Visual Search verify with the flyout numbers on Bing in Edge mode
  assert.match(extractFn('tickExplore'), /if \(\(typeof EDGE_API !== 'undefined' && EDGE_API\) && !onRewardsHost\(\)\) \{\n                    cur\.stage = 'page';/);
  assert.match(extractFn('tickVisual'), /if \(\(typeof EDGE_API !== 'undefined' && EDGE_API\) && !onRewardsHost\(\)\) \{\n                try \{ fetchFlyoutStats\(true\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
  assert.match(extractFn('maybeExploreCards'), /if \(\(typeof EDGE_API !== 'undefined' && EDGE_API\) && !onRewardsHost\(\)\) return false;/);
  // runDailyNow runs the API passes on Bing in Edge mode
  assert.match(extractFn('runDailyNow'), /if \(\(typeof rewardsApiMode === 'function' \? rewardsApiMode\(\) : onDashboardPage\(document\)\)\) \{\n            rscTriedAt = 0;/);
  assert.match(extractFn('runDailyNow'), /try \{ maybeClaimEdge\(Date\.now\(\)\); \} catch \(e\) \{ \/\* optional \*\/ \}\n            if \(!\(typeof state !== 'undefined' && state\.quickOnly\)\) \{ try \{ maybeExploreQuiet\(Date\.now\(\)\); \} catch \(e\) \{ \/\* optional \*\/ \} \}/);
});

test('3.0.8: maybeClaimEdge claims through the server action and records the result', async () => {
  const calls = [];
  const claims = [];
  let points = 9000;
  const code = [
    'const EDGE_API = true;',
    'const state = { running: false, paused: "", claimCheckDay: "" };',
    'const stats = { claimable: 423, points: 9000, at: 1 };',
    'const onRewardsHost = () => false;',
    'const todayKey = () => "2026-12-24";',
    'const postClaimServerAction = async () => { deps.calls.push("post"); return { ok: true }; };',
    'const readClaims = () => deps.claims.slice();',
    'const writeClaims = (l) => { deps.claims.length = 0; for (const x of l) deps.claims.push(x); };',
    'const noteAct = (t, p) => deps.calls.push("act:" + t + ":" + p);',
    'const noteRetry = (t) => deps.calls.push("retry:" + t);',
    'const fetchStatsApi = () => { deps.calls.push("stats"); };',
    'const render = () => {}; const save = () => {};',
    'let claimNote = "";',
    'const setTimeout = (fn) => fn();',
    'let claimEdgeAt = 0; let claimEdgeBusy = false;',
    extractFn('maybeClaimEdge'),
    'return { run: maybeClaimEdge, note: function () { return claimNote; } };'
  ].join('\n');
  const scope = new Function('deps', code)({ calls, claims });
  scope.run(700000);
  await new Promise((r) => setImmediate(r));
  assert.equal(calls[0], 'post', 'the claim action is posted');
  assert.equal(calls[1], 'stats', 'the numbers are read again');
  assert.equal(claims.length, 1);
  assert.equal(claims[0].points, 423);
  assert.equal(claims[0].sent, true);
  assert.equal(claims[0].ok, false, 'not confirmed yet: the balance did not move');
  assert.ok(calls.some((c) => /^retry:Claim: not confirmed/.test(c)));
  // a second call inside the 10 minute window does nothing
  calls.length = 0;
  scope.run(700001);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls, []);
  // nothing to claim: no action
  const calls2 = [];
  const code2 = code.replace('claimable: 423', 'claimable: 0');
  const scope2 = new Function('deps', code2)({ calls: calls2, claims: [] });
  scope2.run(700000);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls2, []);
});

test('3.0.8: the extension hook gives the popup the status and the Start / Stop / Daily commands', () => {
  const calls = [];
  const code = [
    'const VERSION = "3.0.8";',
    'const WHATS_NEW = [{ v: "3.0.8", text: "x" }];',
    'const state = { running: false, paused: "", autoPaused: false, autoDaily: true, dailyOnly: false, workTab: false };',
    'const stats = { today: 366, points: 11834, claimable: 0, dailySetDone: 3, dailySetMax: 3, signedIn: true, at: 5 };',
    'const searchesLeft = () => 0;',
    'const searchPointsLeft = () => 0;',
    'const statusText = () => "nothing to claim";',
    'const resumeAuto = () => { deps.calls.push("resume"); state.autoPaused = false; };',
    'const startRun = () => { deps.calls.push("start"); state.running = true; };',
    'const stopRun = () => { deps.calls.push("stop"); state.running = false; };',
    'const runDailyNow = () => { deps.calls.push("daily"); };',
    'const clampInt = (v, lo, hi, fb) => { let n = Number(v); if (!Number.isFinite(n)) n = fb; n = Math.round(n); if (n < lo) n = lo; if (n > hi) n = hi; return n; };',
    'const window = {};',
    'window.__RA_EXT__ = "3.0.8";',
    extractFn('installExtHook'),
    'installExtHook();',
    'return window.__RA_EXT_HOOK__;'
  ].join('\n');
  const hook = new Function('deps', code)({ calls });
  assert.ok(hook, 'the hook is installed when the extension is there');
  const st = hook.status();
  assert.equal(st.version, '3.0.8');
  assert.equal(st.today, 366);
  assert.equal(st.points, 11834);
  assert.equal(st.dailySetDone, 3);
  assert.equal(st.dailySetMax, 3);
  assert.equal(st.signedIn, true);
  assert.equal(st.status, 'nothing to claim');
  hook.start();
  assert.deepEqual(calls, ['start']);
  assert.equal(hook.status().running, true);
  hook.stop();
  assert.deepEqual(calls, ['start', 'stop']);
  hook.daily();
  assert.deepEqual(calls, ['start', 'stop', 'daily']);
  // no extension: no hook
  const plain = new Function('const window = {};' + extractFn('installExtHook') + '\ninstallExtHook();\nreturn window.__RA_EXT_HOOK__ || null;')();
  assert.equal(plain, null);
  assert.match(source, /installExtHook\(\);\n        startRgbLoop\(\);/);
  assert.match(source, /refs\.changelog\.appendChild\(el\('span', \{ class: 'changelog-note', text: 'the extension updates by itself' \}\)\);/);
});

test('3.0.8: the Edge extension package is complete and matches the userscript', () => {
  const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');
  const manifest = JSON.parse(ext('manifest.json'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, 'Rewards Automator');
  assert.equal(manifest.version, '3.46.0');
  for (const p of ['storage', 'unlimitedStorage', 'tabs', 'scripting', 'alarms', 'notifications', 'declarativeNetRequest']) {
    assert.ok(manifest.permissions.includes(p), 'permission ' + p);
  }
  for (const h of ['https://www.bing.com/*', 'https://*.bing.com/*', 'https://rewards.bing.com/*', 'https://rewards.microsoft.com/*', 'https://login.live.com/*', 'https://prod.rewardsplatform.microsoft.com/*', 'https://api.github.com/*', 'https://github.com/*', 'https://raw.githubusercontent.com/*']) {
    assert.ok(manifest.host_permissions.includes(h), 'host ' + h);
  }
  assert.equal(manifest.background.service_worker, 'background.js');
  const cs = manifest.content_scripts[0];
  assert.deepEqual(cs.matches, ['https://www.bing.com/*', 'https://*.bing.com/*', 'https://rewards.bing.com/*', 'https://rewards.microsoft.com/*']);
  assert.deepEqual(cs.js, ['bridge.js']);
  assert.equal(cs.run_at, 'document_start');
  assert.equal(manifest.action.default_popup, 'popup.html');
  for (const size of [16, 32, 48, 128]) {
    const png = fs.readFileSync(path.join(root, 'extension', 'icons', 'icon' + size + '.png'));
    assert.equal(png.slice(0, 8).toString('hex'), '89504e470d0a1a0a', 'icon' + size + ' is a PNG');
    assert.equal(png.readUInt32BE(16), size, 'icon' + size + ' width');
  }
  // the extension carries the exact same userscript
  assert.equal(ext('rewards-automator.user.js'), source);
  // shim: the GM_* API on top of chrome.storage and the background
  const shim = ext('shim.js');
  for (const fn of ['GM_getValue', 'GM_setValue', 'GM_deleteValue', 'GM_xmlhttpRequest', 'GM_openInTab', 'GM_notification', 'GM_registerMenuCommand']) {
    assert.match(shim, new RegExp('globalThis\\.' + fn + ' = ' + fn + ';'), 'shim defines ' + fn);
  }
  assert.match(shim, /globalThis\.__RA_EXT__ = '3\.46\.0';/);
  assert.match(shim, /chrome\.storage\.local\.set\(\{ \[key\]: value \}\);/);
  assert.match(shim, /chrome\.storage\.onChanged\.addListener/);
  assert.match(shim, /chrome\.runtime\.sendMessage\(\{\n                t: 'ra-http'/);
  // bridge: loads the store, asks for the injection and answers the popup
  const bridge = ext('bridge.js');
  assert.match(bridge, /chrome\.storage\.local\.get\(null, function \(all\) \{/);
  assert.match(bridge, /chrome\.runtime\.sendMessage\(\{ t: 'ra-inject', href: location\.href \}\)/);
  assert.match(bridge, /if \(msg\.t === 'ra-status'\)/);
  assert.match(bridge, /if \(msg\.t === 'ra-cmd'\)/);
  assert.match(bridge, /if \(msg\.t === 'ra-menu-list'\)/);
  assert.match(bridge, /if \(msg\.t === 'ra-menu-run'\)/);
  // background: injection, fetch with cookies, tabs, notifications, update check, mobile user agent
  const bg = ext('background.js');
  assert.match(bg, /chrome\.scripting\.executeScript\(\{ target: \{ tabId: tabId, frameIds: \[0\] \}, files: \['shim\.js', 'rewards-automator\.user\.js'\] \}\)/);
  assert.match(bg, /if \(m\.t === 'ra-inject'\)/);
  assert.match(bg, /if \(m\.t === 'ra-http'\)/);
  assert.match(bg, /credentials: 'include', redirect: 'follow'/);
  assert.match(bg, /chrome\.tabs\.create\(\{ url: m\.url, active: !!m\.active \}\)/);
  assert.match(bg, /chrome\.tabs\.remove\(tabId\)/);
  assert.match(bg, /chrome\.notifications\.create/);
  assert.match(bg, /chrome\.alarms\.create\(UPDATE_ALARM, \{ periodInMinutes: 360 \}\)/);
  assert.match(bg, /const RELEASE_API = 'https:\/\/api\.github\.com\/repos\/ezurinho\/rewards-automator\/releases\/latest';/);
  assert.match(bg, /type: 'modifyHeaders', requestHeaders: \[\{ header: 'user-agent', operation: 'set', value: ua \}\]/);
  assert.match(bg, /tabIds: \[-1\]/);
  assert.match(bg, /chrome\.action\.setBadgeText\(\{ text: '1' \}\)/);
  // popup: status, points today, Start / Stop, Daily tasks, menu, update
  const popupHtml = ext('popup.html');
  for (const id of ['pill', 'today', 'left', 'dset', 'claim', 'status', 'start', 'stop', 'daily', 'menu', 'upd', 'check', 'open']) {
    assert.match(popupHtml, new RegExp('id="' + id + '"'), 'popup has #' + id);
  }
  const popupJs = ext('popup.js');
  assert.match(popupJs, /\{ t: 'ra-status' \}/);
  assert.match(popupJs, /\{ t: 'ra-cmd', cmd: cmd \}/);
  assert.match(popupJs, /\{ t: 'ra-menu-list' \}/);
  assert.match(popupJs, /\{ t: 'ra-menu-run', id: item\.id \}/);
  assert.match(popupJs, /chrome\.runtime\.getURL\('update\.html'\)/);
  assert.match(popupJs, /chrome\.tabs\.create\(\{ url: 'https:\/\/www\.bing\.com\/' \}\)/);
  // update page: sha256, unzip, folder write, reload
  const updateJs = ext('update.js');
  assert.match(updateJs, /crypto\.subtle\.digest\('SHA-256', buf\)/);
  assert.match(updateJs, /new DecompressionStream\('deflate-raw'\)/);
  assert.match(updateJs, /window\.showDirectoryPicker\(\{ id: 'ra-ext', mode: 'readwrite' \}\)/);
  assert.match(updateJs, /chrome\.runtime\.reload\(\)/);
  assert.match(updateJs, /SHA256SUMS\.txt/);
  // the zip parser reads a real zip (stored and deflated entries)
  const zlib = require('node:zlib');
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) { c ^= buf[i]; for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
    return (c ^ 0xffffffff) >>> 0;
  };
  const makeZip = (entries) => {
    const chunks = []; const central = []; let offset = 0;
    for (const e of entries) {
      const name = Buffer.from(e.name, 'utf8');
      const data = Buffer.from(e.data, 'utf8');
      const method = e.deflate ? 8 : 0;
      const comp = e.deflate ? zlib.deflateRawSync(data) : data;
      const crc = crc32(data);
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(method, 8);
      local.writeUInt32LE(crc, 14); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
      chunks.push(local, name, comp);
      const cd = Buffer.alloc(46);
      cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0x0800, 8); cd.writeUInt16LE(method, 10);
      cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(comp.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(name.length, 28); cd.writeUInt32LE(offset, 42);
      central.push(cd, name);
      offset += local.length + name.length + comp.length;
    }
    const cdBuf = Buffer.concat(central);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10); eocd.writeUInt32LE(cdBuf.length, 12); eocd.writeUInt32LE(offset, 16);
    return Buffer.concat([...chunks, cdBuf, eocd]);
  };
  const zipBuf = makeZip([{ name: 'manifest.json', data: '{"version":"3.0.8"}', deflate: true }, { name: 'icons/icon16.png', data: 'PNGDATA', deflate: false }]);
  const unzipSrc = updateJs.match(/function u16\([^\n]*\n/)[0] + updateJs.match(/function u32\([^\n]*\n/)[0] + updateJs.match(/async function unzip\(buf\) \{[\s\S]*?\n\}/)[0];
  return new Function('DecompressionStream', 'Blob', 'Response', 'TextDecoder', unzipSrc + '\nreturn unzip;')(DecompressionStream, Blob, Response, TextDecoder)(zipBuf.buffer.slice(zipBuf.byteOffset, zipBuf.byteOffset + zipBuf.byteLength)).then((files) => {
    assert.equal(files.length, 2);
    assert.equal(files[0].name, 'manifest.json');
    assert.equal(new TextDecoder().decode(files[0].data), '{"version":"3.0.8"}');
    assert.equal(files[1].name, 'icons/icon16.png');
    assert.equal(new TextDecoder().decode(files[1].data), 'PNGDATA');
  });
});

test('3.0.8: the Edge docs cover the extension, the Tampermonkey steps and why Tampermonkey failed in Edge', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.0.8.md'), 'utf8');
  assert.match(readme, /Edge extension/i);
  assert.match(readme, /edge:\/\/extensions/);
  assert.match(readme, /Load unpacked/i);
  assert.match(readme, /Allow user scripts/i);
  assert.match(readme, /rewards\.bing\.com/);
  assert.match(readme, /Diagnose/);
  assert.match(readme, /backup/i);
  assert.match(changelog, /Edge extension/i);
  assert.match(changelog, /Allow user scripts/i);
  assert.match(changelog, /rewards\.bing\.com/);
  assert.match(doc, /rewards\.bing\.com/);
  assert.match(doc, /Allow user scripts/i);
  assert.match(doc, /restricted/i);
  assert.match(doc, /Edge 159/);
  assert.match(doc, /Load unpacked/i);
});
