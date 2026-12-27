'use strict';

// 3.0.7 checks (no browser, no network):
// 1) the panel in the app window is a viewer: it never starts a run or a task;
// 2) the More ways to earn card lists the extra ways to earn points;
// 3) the desktop app: own WebView2 window for sign in and the panel, Start
//    button, tray after sign in, close everything when done, Edge retries,
//    clear app.log levels, exe auto-update;
// 4) the README, CHANGELOG and research doc cover 3.0.7.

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

test('3.0.7: the panel in the app window only shows the numbers of the hidden run', () => {
  assert.match(source, /const APP_VIEWER = \(function \(\) \{ try \{ return typeof GM_getValue === 'function' && String\(GM_getValue\('ra_app_viewer_v1', ''\)\) === '1'; \} catch \(e\) \{ return false; \} \}\)\(\);/);
  const tick = extractFn('tick');
  assert.match(tick, /if \(typeof APP_VIEWER !== 'undefined' && APP_VIEWER\) \{ pull\(\); render\(\); return; \}/, 'tick only pulls and paints in the viewer');
  const refresh = extractFn('refreshStats');
  assert.match(refresh, /if \(!\(typeof APP_VIEWER !== 'undefined' && APP_VIEWER\)\) \{ maybeClaim\(\); maybeDailySet\(\); \}/, 'no claims from the viewer');
  assert.match(refresh, /if \(!\(typeof APP_VIEWER !== 'undefined' && APP_VIEWER\)\) \{ try \{ if \(typeof completeDapiOffers === 'function'\) completeDapiOffers\(false\); \}/, 'no app offers from the viewer');
  assert.match(source, /if \(!APP_VIEWER\) wdOpenTimer = setInterval/, 'no watchdog in the viewer');
  assert.match(source, /if \(!APP_VIEWER\) autoTimer = setInterval/, 'no auto start timer in the viewer');
  assert.match(source, /if \(!APP_VIEWER\) setTimeout\(function \(\) \{\n            autoRetryPaused/, 'no auto start timeout in the viewer');
  assert.match(source, /if \(!APP_VIEWER\) \{ resumeFrameRun\(\); resumeHttpRun\(\); \}/, 'no runner resume in the viewer');
  // the main button starts or stops the hidden run
  assert.match(source, /if \(APP_VIEWER\) \{\n            refs\.cta\.classList\.toggle\('resume', !state\.running\);\n            refs\.ctaLabel\.textContent = state\.running \? 'Stop' : 'Start now';/, 'the CTA starts or stops the hidden run');
  assert.match(source, /if \(APP_VIEWER\) \{ appCommand\(state\.running \? 'stop' : 'start'\); return; \}/, 'the CTA sends the command to the app');
  assert.match(source, /if \(APP_VIEWER\) \{ appCommand\('daily'\); return true; \}/, 'run daily tasks now sends the command to the app');
  assert.match(source, /function appCommand\(cmd\) \{\n        try \{ GM_setValue\('ra_app_cmd_v1', JSON\.stringify\(\{ cmd: String\(cmd \|\| ''\), at: Date\.now\(\) \}\)\); \}/, 'appCommand writes the command key');
  // save() in the viewer only sends the settings
  const save = extractFn('save');
  assert.match(save, /if \(APP_VIEWER\) \{\n            \/\/ 3\.0\.7: the panel in the app window only sends its settings; the\n            \/\/ app merges them into the shared state of the hidden run\.\n            try \{ GM_setValue\('ra_panel_settings_v1', JSON\.stringify\(panelSettings\(\)\)\); \} catch \(e\) \{ \/\* storage blocked \*\/ \}\n            return;\n        \}/);
  const ps = extractFn('panelSettings');
  assert.match(ps, /PANEL_SETTING_KEYS\.forEach\(function \(k\) \{ if \(state\[k\] !== undefined\) out\[k\] = state\[k\]; \}\);/);
  assert.match(source, /const PANEL_SETTING_KEYS = \['mode', 'desktopCount', 'mobileCount', 'minMs', 'maxMs', 'autoDaily', 'autoPaused', 'tabTitle', 'showGoals', 'hideDone', 'panelOpen', 'notify'\];/);
});

test('3.0.7: earnWays lists the extra ways to earn points', () => {
  const labels = source.match(/const EARN_STREAK_LABELS = \{[^\n]*\};/)[0] + '\n' + source.match(/const EARN_LEVEL_LABELS = \{[^\n]*\};/)[0];
  const fn = new Function('fmtPts', labels + '\n' + extractFn('earnWays') + '\nreturn earnWays;')((n) => Number(n).toLocaleString('en-US'));
  const st = {
    checkIn: [
      { key: 'bing', done: true, step: 3, total: 7, prize: 100, offered: true },
      { key: 'dset', done: false, step: 2, total: 7, prize: 100, offered: true },
      { key: 'sapphire', done: false, step: 0, total: 7, prize: 50, offered: true },
      { key: 'outlook', done: false, step: 1, total: 7, prize: 100, offered: false }
    ],
    levelTasks: [
      { key: 'dailyset', title: 'Complete the Daily Set for 7 days in a row', done: 1, max: 7, complete: false },
      { key: 'dailystreaks_bing', title: 'Search with Bing for 7 days in a row', done: 7, max: 7, complete: true },
      { key: 'dse', title: 'Set Bing as your default search engine for 14 days', done: 0, max: 14, complete: false }
    ],
    monthlyBonuses: {
      level: { points: 700, done: true },
      dse: { points: 350, done: false },
      star: { points: 3500, progress: 50, done: false }
    },
    dapi: { ok: true, checkIn: true, read: { done: 12, max: 30 } },
    claimable: 423
  };
  const rows = fn(st);
  const byKey = {};
  rows.forEach((r) => { byKey[r.key] = r; });
  assert.deepEqual(Object.keys(byKey), ['streak-bing', 'streak-dset', 'streak-sapphire', 'level-dailyset', 'level-dailystreaks_bing', 'level-dse', 'month-level', 'month-dse', 'month-star', 'app-checkin', 'read', 'claim']);
  assert.equal(byKey['streak-bing'].label, 'Bing search streak');
  assert.equal(byKey['streak-bing'].text, '3/7 days');
  assert.equal(byKey['streak-bing'].done, true);
  assert.equal(byKey['streak-bing'].pts, 100);
  assert.equal(byKey['streak-dset'].text, '1/7 days', 'not done today: one day less');
  assert.equal(byKey['streak-dset'].done, false);
  assert.equal(byKey['streak-sapphire'].text, '0/7 days');
  assert.equal(byKey['streak-sapphire'].pts, 50);
  assert.equal(byKey['level-dailyset'].label, 'Daily set 7 days');
  assert.equal(byKey['level-dailyset'].text, '1/7');
  assert.equal(byKey['level-dailystreaks_bing'].done, true);
  assert.equal(byKey['level-dse'].label, 'Bing as default search 14 days');
  assert.equal(byKey['month-level'].done, true);
  assert.equal(byKey['month-level'].pts, 700);
  assert.equal(byKey['month-dse'].done, false);
  assert.equal(byKey['month-dse'].pts, 350);
  assert.equal(byKey['month-star'].text, '50/3,500');
  assert.equal(byKey['month-star'].done, false);
  assert.equal(byKey['app-checkin'].done, true);
  assert.equal(byKey['read'].text, '12/30 pts');
  assert.equal(byKey['read'].pts, 18);
  assert.equal(byKey['claim'].pts, 423);
  assert.equal(fn({}).length, 0, 'no data, no rows');
  assert.equal(fn(null).length, 0, 'null stats are safe');
  // the card is wired: Advanced only, painted in render, styled with theme tokens
  assert.match(source, /const earnMoreNode = el\('section', \{ class: 'earnmore', hidden: true, 'aria-label': 'More ways to earn' \},/);
  assert.match(source, /card\.insertBefore\(earnMoreNode, resetNode\);/);
  assert.match(source, /function paintEarnMore\(\) \{\n        if \(!refs\.earnMore\) return;\n        const show = uiMode === 'advanced' && stats\.signedIn !== false;/);
  assert.match(source, /paintDiag\(\);\n        paintEarnMore\(\);/);
  assert.match(source, /'\.earnmore\{margin:8px 14px 0;padding:9px 10px 8px;border-radius:14px;border:1px solid var\(--line\);background:var\(--panel\)\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.earnmore\{display:none\}',/);
  const cssSlice = source.slice(source.indexOf("'.earnmore{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(cssSlice.slice(0, cssSlice.indexOf("].join('\\n')"))), false, 'the new CSS uses theme tokens, no hex colors');
  // the DAPI stats say if the app check-in is done today
  assert.match(source, /let checkInDone = lastCheck === day;/);
  assert.match(source, /checkIn: checkInDone, gained: gained \};/);
});

test('3.0.7: the desktop app has its own window, a Start button, tray mode and clear logs', () => {
  const main = desktop('MainForm.cs');
  const web = desktop('WebWindow.cs');
  const prog = desktop('Program.cs');
  const shim = desktop('Shim.js');
  const build = fs.readFileSync(path.join(root, 'tools', 'build-desktop.mjs'), 'utf8');
  // Start button runs the tasks right away
  assert.match(main, /startBtn\.Text = "Start";/);
  assert.match(main, /startBtn\.Click \+= async delegate\(object s, EventArgs e\) \{ await StartNowAsync\(\); \};/);
  assert.match(main, /private async Task StartNowAsync\(\)\n        \{\n            if \(running\) \{ StopRun\(\); return; \}/);
  // own WebView2 window for sign in and the panel
  assert.match(web, /public class WebWindow : Form, IPageHost/);
  assert.match(web, /CoreWebView2Environment\.CreateAsync\(null, udf, null\)/);
  assert.match(web, /await core\.AddScriptToExecuteOnDocumentCreatedAsync\(init\)/);
  assert.match(web, /await core\.AddScriptToExecuteOnDocumentCreatedAsync\(shimJs\)/);
  assert.match(web, /await core\.AddScriptToExecuteOnDocumentCreatedAsync\(userScript\)/);
  assert.match(web, /window\.__RA_APP__ = true; window\.__RA_VIEWER__ = true;/);
  assert.match(web, /CallCdpAsync\("Network\.getAllCookies", "\{\}"\)/);
  assert.match(web, /CallCdpAsync\("Network\.setCookie", json\)/);
  assert.match(web, /CallDevToolsProtocolMethodAsync\(method, paramsJson\)/);
  assert.match(shim, /if \(window\.chrome && window\.chrome\.webview && typeof window\.chrome\.webview\.postMessage === 'function'\)/);
  assert.match(main, /w = new WebWindow\("signin", dataDir, storePath, "", "", false\);/);
  assert.match(main, /WebWindow w = new WebWindow\("panel", dataDir, storePath, script, Program\.ReadResource\("RewardsAutomator\.shim\.js"\), false\);/);
  // after sign in the app hides to the tray and runs the hidden browser
  assert.match(main, /HideToTray\("Signed in\. Running in the tray\. Double-click the tray icon or the exe to open\."\);\n                await RunHeadlessAsync\(\);/);
  // when the run is done everything closes: panel window, browser, main window
  assert.match(main, /if \(done\)\n            \{\n                SetStatus\("Done for today", UiTheme\.Ok\);\n                AppendLog\("INFO  run finished: done for today"\);\n                ClosePanelWindow\(\);\n                HideToTray\("Done for today\. Everything is closed\. Running in the tray\."\);/);
  // Edge retries and clear log levels
  const browser = desktop('BrowserHost.cs');
  assert.match(browser, /for \(int attempt = 1; attempt <= 2; attempt \+= 1\)/);
  assert.match(browser, /Note\("INFO  browser try " \+ attempt \+ "\/2: " \+ cand\);/);
  assert.match(browser, /Note\("WARN  browser try " \+ attempt \+ "\/2 failed: "/);
  assert.match(browser, /--hide-crash-restore-bubble --disable-session-crashed-bubble/);
  assert.match(browser, /Note\("INFO  browser ready: " \+ Convert\.ToString\(ver\["product"\]\)\);/);
  assert.match(main, /AppendLog\("WARN  run ended without finishing; retry in 4s"\);/);
  assert.match(main, /AppendLog\("INFO  Rewards Automator desktop " \+ Program\.AppVersion\(\) \+ " started"\);/);
  assert.match(main, /private void OpenLog\(\)/);
  assert.match(main, /private void CopyLog\(\)/);
  // exe auto-update: check the release, download, check, swap, restart
  assert.match(prog, /public static async Task<Dictionary<string, object>> CheckExeUpdateAsync\(string dataDir\)/);
  assert.match(prog, /https:\/\/api\.github\.com\/repos\/ezurinho\/rewards-automator\/releases\/latest/);
  assert.match(prog, /if \(name != "RewardsAutomator\.exe"\) continue;/);
  assert.match(prog, /if \(bytes\[0\] != \(byte\)'M' \|\| bytes\[1\] != \(byte\)'Z'\) \{ res\["error"\] = "not a Windows exe"; return res; \}/);
  assert.match(prog, /if \(!digest\.StartsWith\("sha256:", StringComparison\.OrdinalIgnoreCase\)\) \{ res\["error"\] = "no sha256 digest in the release"; return res; \}/);
  assert.match(prog, /public static bool SwapExe\(string newPath, string targetPath, out string error\)/);
  assert.match(prog, /public static bool TryStartupReplace\(string dataDir\)/);
  assert.match(prog, /if \(TryStartupReplace\(dataDir\)\) return;/);
  assert.match(main, /private async Task MaybeApplyUpdateAsync\(\)/);
  assert.match(main, /Program\.StartExe\(self, "--tray"\);/);
  assert.match(main, /Task ignored = Task\.Run\(new Func<Task>\(delegate \{ return CheckExeUpdateAsync\(false\); \}\)\);/);
  // the WebView2 SDK is embedded in the exe
  assert.match(build, /const WV2_VERSION = '1\.0\.4402\.50';/);
  assert.match(build, /'\/resource:' \+ wv2Files\.core \+ ',RewardsAutomator\.WebView2\.Core\.dll'/);
  assert.match(build, /'\/resource:' \+ wv2Files\.winforms \+ ',RewardsAutomator\.WebView2\.WinForms\.dll'/);
  assert.match(build, /'\/resource:' \+ wv2Files\.loader \+ ',RewardsAutomator\.WebView2Loader\.dll'/);
  assert.match(prog, /Microsoft\.Web\.WebView2\.Core\.CoreWebView2Environment\.SetLoaderDllFolderPath\(loaderDir\);/);
  // the app window uses the same dark theme as the panel
  const ui = desktop('Ui.cs');
  assert.match(ui, /public class RoundButton : Control/);
  assert.match(ui, /public class ToggleSwitch : Control/);
  assert.match(ui, /public class ProgressBarEx : Control/);
  assert.match(ui, /public class CardPanel : Panel/);
  assert.match(ui, /DwmSetWindowAttribute\(f\.Handle, 20, ref on, 4\);/);
});

test('3.0.7: the README, CHANGELOG and research doc cover 3.0.7', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.0.7.md'), 'utf8');
  assert.match(readme, /3\.0\.7/);
  assert.match(readme, /Start/);
  assert.match(readme, /WebView2|app window/);
  assert.match(changelog, /## 3\.0\.7/);
  assert.match(changelog, /Start/);
  assert.match(doc, /3\.0\.7/);
  assert.match(doc, /WebView2/);
  assert.match(doc, /auto-update|auto update/i);
  assert.match(changelog, /new app window, start button/);
});
