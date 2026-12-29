'use strict';

// 3.0.4 checks (no browser, no network):
// 1) diagLines reads the version, the page, the GM functions and the storage;
// 2) the Diagnose menu command and showDiagnose open the panel and the box;
// 3) paintDiag shows and hides the box, and render calls it;
// 4) the styles: diag box, diag button, Edge note, Advanced only, no hex;
// 5) the chip and the host stay visible when the page replaces the DOM;
// 6) the Edge install help in the panel and the README;
// 7) the research doc and the version pins.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const cssMatch = source.match(/const CSS = \[([\s\S]*?)\]\.join\('\\n'\);/);
assert.ok(cssMatch, 'the CSS array is in the userscript');
const css = cssMatch[1];

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

const diagFn = (env) => {
  const code = [
    'const VERSION = "3.0.4";',
    extractFn('diagLines'),
    'return diagLines();'
  ].join('\n');
  return new Function('GM_getValue', 'GM_setValue', 'GM_deleteValue', 'GM_xmlhttpRequest', 'GM_openInTab', 'GM_notification', 'GM_registerMenuCommand', 'location', 'panelOpenNow', 'uiMode', 'state', code)(
    env.getValue, env.setValue, env.deleteValue, env.xmlhttpRequest, env.openInTab, env.notification, env.menu,
    env.location, env.panelOpenNow, env.uiMode, env.state
  );
};

test('3.0.4: diagLines shows the version, the page, the GM functions and the storage', () => {
  const store = {};
  const env = {
    getValue: (k, d) => (k in store ? store[k] : d),
    setValue: (k, v) => { store[k] = v; },
    deleteValue: (k) => { delete store[k]; },
    xmlhttpRequest: () => {},
    openInTab: () => {},
    notification: () => {},
    menu: () => {},
    location: { host: 'rewards.bing.com', pathname: '/dashboard' },
    panelOpenNow: () => true,
    uiMode: 'advanced',
    state: { running: false }
  };
  const lines = diagFn(env);
  assert.deepEqual(lines, [
    'Rewards Automator v3.0.4',
    'page: rewards.bing.com/dashboard',
    'panel open: yes · ui: advanced · running: no',
    'GM: getValue, setValue, deleteValue, xmlhttpRequest, openInTab, notification, menu',
    'storage: ok'
  ]);
  assert.ok(!('ra_diag_test' in store), 'the test key is deleted after the check');

  const none = diagFn({ location: { host: 'www.bing.com', pathname: '/' }, panelOpenNow: () => false, uiMode: 'simple', state: { running: true } });
  assert.equal(none[0], 'Rewards Automator v3.0.4');
  assert.equal(none[1], 'page: www.bing.com/');
  assert.equal(none[2], 'panel open: no · ui: simple · running: yes');
  assert.equal(none[3], 'GM: none · missing: getValue, setValue, deleteValue, xmlhttpRequest, openInTab, notification, menu');
  assert.equal(none[4], 'storage: no GM storage');

  const bad = diagFn({ setValue: () => { throw new Error('boom'); }, getValue: () => '', location: { host: 'x.test', pathname: '/a' }, panelOpenNow: () => true, uiMode: 'advanced', state: {} });
  assert.equal(bad[4], 'storage: error: boom');
  assert.match(bad[3], /^GM: getValue, setValue · missing: deleteValue/);

  const stuck = diagFn({ setValue: () => {}, getValue: () => 'nope', location: { host: 'x.test', pathname: '/a' }, panelOpenNow: () => true, uiMode: 'advanced', state: {} });
  assert.equal(stuck[4], 'storage: read back failed');
});

test('3.0.4: the Diagnose menu command is first and showDiagnose opens the panel', () => {
  assert.match(source, /GM_registerMenuCommand\('Diagnose \(show panel \+ state\)', function \(\) \{ showDiagnose\(\); \}\);/);
  const diagAt = source.indexOf("GM_registerMenuCommand('Diagnose (show panel + state)'");
  const showAt = source.indexOf("GM_registerMenuCommand('Show panel (' + VERSION + ')'");
  assert.ok(diagAt > 0 && showAt > diagAt, 'Diagnose is the first menu item');
  assert.match(source, /function showDiagnose\(\) \{\n        diagOpen = true;\n        state\.panelOpen = true;\n        userExpandedOnResults = true;\n        save\(\);\n        if \(host && !document\.documentElement\.contains\(host\)\) document\.documentElement\.appendChild\(host\);\n        applyPos\(\);\n        render\(\);/);
  assert.match(source, /console\.log\('\[rewards-automator\] diagnose: ' \+ diagLines\(\)\.join\(' \| '\)\)/);

  const calls = [];
  let inDoc = false;
  const deps = {
    state: { panelOpen: false },
    host: { id: 'ra-host' },
    document: { documentElement: { contains: () => inDoc, appendChild: () => { calls.push('append'); inDoc = true; } } },
    save: () => calls.push('save'),
    applyPos: () => calls.push('applyPos'),
    render: () => calls.push('render'),
    diagLines: () => ['line one', 'line two'],
    console: { log: () => {} }
  };
  const code = [
    'let diagOpen = false;',
    'let state = deps.state;',
    'let userExpandedOnResults = false;',
    'let host = deps.host;',
    'const document = deps.document;',
    'const save = deps.save; const applyPos = deps.applyPos; const render = deps.render; const diagLines = deps.diagLines; const console = deps.console;',
    extractFn('showDiagnose'),
    'return { run: showDiagnose, diagOpen: function () { return diagOpen; }, expanded: function () { return userExpandedOnResults; } };'
  ].join('\n');
  const fns = new Function('deps', code)(deps);
  fns.run();
  assert.equal(fns.diagOpen(), true, 'the box opens');
  assert.equal(fns.expanded(), true, 'the panel stays open on a search page');
  assert.equal(deps.state.panelOpen, true, 'the panel is saved open');
  assert.deepEqual(calls, ['save', 'append', 'applyPos', 'render'], 'the host comes back before the render');
});

test('3.0.4: paintDiag shows and hides the box, and render calls it', () => {
  assert.match(source, /const diagBox = el\('div', \{ class: 'diagbox', hidden: true, role: 'status', 'aria-live': 'polite', text: '' \}\);/);
  assert.match(source, /card\.insertBefore\(diagBox, goalBox\);/);
  assert.match(source, /refs\.diagBox = diagBox;\n        refs\.diagBtn = diagBtn;/);
  assert.match(source, /paintDebug\(\);\n        paintStreakCal\(\);\n        paintYearMap\(\);\n        paintDiag\(\);/);
  assert.match(source, /function paintDiag\(\) \{\n        if \(!refs\.diagBox\) return;\n        if \(!diagOpen\) \{ refs\.diagBox\.hidden = true; refs\.diagBox\.textContent = ''; return; \}\n        refs\.diagBox\.hidden = false;\n        refs\.diagBox\.textContent = diagLines\(\)\.join\('\\n'\);\n    \}/);

  const paintFn = (open, box) => {
    const code = [
      'let diagOpen = deps.open;',
      'const refs = deps.refs;',
      'const diagLines = deps.diagLines;',
      extractFn('paintDiag'),
      'return paintDiag;'
    ].join('\n');
    return new Function('deps', code)({ open: open, refs: { diagBox: box }, diagLines: () => ['a', 'b'] });
  };
  const box = { hidden: true, textContent: 'old' };
  paintFn(false, box)();
  assert.equal(box.hidden, true);
  assert.equal(box.textContent, '');
  paintFn(true, box)();
  assert.equal(box.hidden, false);
  assert.equal(box.textContent, 'a\nb');
  const bare = paintFn(true, null);
  assert.doesNotThrow(() => bare(), 'no box, no error');
});

test('3.0.4: the diag box, the diag button and the Edge note are in the stylesheet', () => {
  assert.match(css, /'\.diagbox\{margin:8px 14px 0;padding:8px 10px;border-radius:10px;border:1px solid var\(--brass\);background:color-mix\(in srgb,var\(--brass\) 10%,var\(--panel\)\);font:600 10\.5px\/1\.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var\(--ink\);overflow-wrap:anywhere;white-space:pre-wrap\}'/);
  assert.match(css, /'\.diagbox\[hidden\]\{display:none\}'/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.diagbox\{display:none\}'/);
  assert.match(css, /'\.diagbtn\{display:inline-flex;align-items:center;height:22px;padding:0 7px;border-radius:8px;border:1px solid var\(--line\);background:color-mix\(in srgb,var\(--panel\) 70%,transparent\);color:var\(--dim\);font-family:inherit;font-size:10px;font-weight:800;letter-spacing:\.02em;cursor:pointer;white-space:nowrap;transition:transform \.14s ease,border-color \.14s ease,color \.14s ease,background \.14s ease\}'/);
  assert.match(css, /'@media \(hover:hover\)\{\.diagbtn:hover\{border-color:color-mix\(in srgb,var\(--brass\) 55%,var\(--line\)\);color:var\(--ink\);background:var\(--panel2\);transform:translateY\(-1px\)\}\}'/);
  assert.match(css, /'\.diagbtn:active\{transform:scale\(\.96\)\}'/);
  assert.match(css, /'\.diagbtn:focus-visible\{outline:2px solid var\(--brass\);outline-offset:1px\}'/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.diagbtn\{display:none\}'/);
  assert.match(css, /'\.ih-edge,\.ih-diag\{color:var\(--dim\)\}'/);
  assert.match(css, /'\.ih-edge\{margin-top:3px\}'/);
  const start = css.indexOf('// 3.0.4: the Diagnose box and button');
  assert.ok(start > 0, 'the 3.0.4 block is in the stylesheet');
  const block = css.slice(start);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'the 3.0.4 block uses theme tokens only, so both themes work');
  const old = css.indexOf('// 3.0.3: install help for every browser');
  assert.ok(old > 0 && start > old, 'the 3.0.4 block comes after the 3.0.3 block');
});

test('3.0.4: the chip and the host stay visible when the page replaces the DOM', () => {
  assert.match(source, /\/\/ 3\.0\.4: if the page replaced the DOM, put the panel back\.\n        if \(host && !document\.documentElement\.contains\(host\)\) document\.documentElement\.appendChild\(host\);/);
  assert.match(source, /if \(host\) host\.style\.display = '';/);
  assert.match(source, /const collapsed = !open \|\| \(!!info && state\.running && !userExpandedOnResults\);/);
  assert.match(source, /refs\.ball\.classList\.toggle\('show', collapsed\);/);
  assert.match(source, /refs\.ball\.style\.display = collapsed \? 'flex' : 'none';/);
  assert.match(source, /refs\.card\.style\.display = collapsed \? 'none' : '';/);
  assert.match(source, /const diagBtn = el\('button', \{ class: 'diagbtn', type: 'button', text: 'diagnose', title: 'Show the version, the page and the script state', 'aria-label': 'Show the diagnose box', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); showDiagnose\(\); \} \} \}\);/);
  assert.match(source, /foot\.insertBefore\(diagBtn, themeBtn\);/);
});

test('3.0.4: the Edge install help is in the panel and the README', () => {
  assert.match(source, /el\('div', \{ class: 'ih-edge', text: 'Edge: open edge:\/\/extensions, click Details on Tampermonkey, turn on Allow user scripts, then reload the tab\.' \}\)/);
  assert.match(source, /el\('div', \{ class: 'ih-diag', text: 'Panel not showing\? Click Diagnose in the Tampermonkey menu\.' \}\)/);
  assert.match(source, /el\('div', \{ class: 'ih-note', text: 'Updates come by themselves\.' \}\)/);
  const doc = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.ok(doc.includes('| Edge | Install Tampermonkey or Violentmonkey, open `edge://extensions`, click **Details** on Tampermonkey, turn on **Allow user scripts**, then open the install file |'));
  assert.ok(doc.includes('**Edge:** open `edge://extensions`, click **Details** on Tampermonkey, turn on **Allow user scripts** (or Developer mode), then reload the tab.'));
  assert.ok(doc.includes('**Diagnose (show panel + state)**'));
  assert.ok(doc.includes('## What 3.0.4 changes'));
  assert.ok(doc.includes('New in 3.0.4: diagnose command, Edge help · month arrows, all browsers · streak calendar'));
});

test('3.0.4: the research doc covers Edge, Tampermonkey and Diagnose', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.0.4.md'), 'utf8');
  for (const word of ['Edge', 'Tampermonkey', 'Allow user scripts', 'Developer mode', 'Diagnose', '3.0.4', 'GM_getValue', 'storage', 'console', 'panelOpen', 'chip', 'host', 'reload', 'Chrome 138', 'Edge 159', 'Trusted Types', 'CSP', 'rewards.bing.com/dashboard']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('3.0.4: version pins', () => {
  assert.match(source, /@version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\s*\];/);
  assert.match(source, /console\.log\('\[rewards-automator\] v' \+ VERSION \+ ' running on ' \+ location\.href\)/);
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  assert.match(changelog, /^# Changelog\n## 3\.49\.0 - 2026-12-29\n/);
});
