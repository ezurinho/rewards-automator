'use strict';

// 3.0.3 checks (no browser, no network):
// 1) themeOf and nextTheme: only 'light' reads as light, anything else is dark;
// 2) paintTheme and toggleTheme: the wrap, the card, the label and the button
//    follow the theme, and the choice is stored in ra_theme_v1;
// 3) the toggle is wired in the panel (DOM, refs, render, click, menu command);
// 4) the light theme styles: tokens, overrides, button, icons, footer;
// 5) the light palette passes contrast;
// 6) the research doc and the version pins.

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

const hex = (h) => { h = String(h).replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const lum = (h) => { const [r, g, b] = hex(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const la = lum(a); const lb = lum(b); const hi = Math.max(la, lb); const lo = Math.min(la, lb); return (hi + 0.05) / (lo + 0.05); };

const themeFns = (deps) => {
  const code = [
    'const THEME_KEY = "ra_theme_v1";',
    'let themeMode = deps.themeMode;',
    'const refs = deps.refs;',
    'const GM_setValue = deps.setValue;',
    'const render = deps.render;',
    extractFn('themeOf'),
    extractFn('nextTheme'),
    extractFn('paintTheme'),
    extractFn('toggleTheme'),
    'return { themeOf: themeOf, nextTheme: nextTheme, paintTheme: paintTheme, toggleTheme: toggleTheme, mode: function () { return themeMode; } };'
  ].join('\n');
  return new Function('deps', code)(deps);
};

const node = () => ({
  attrs: {},
  title: '',
  textContent: '',
  setAttribute(k, v) { this.attrs[k] = v; },
  getAttribute(k) { return this.attrs[k]; }
});

test('3.0.3: themeOf reads only light as light, nextTheme flips it', () => {
  const fns = themeFns({ themeMode: 'dark', refs: {}, setValue: () => {}, render: () => {} });
  assert.equal(fns.themeOf('light'), 'light');
  assert.equal(fns.themeOf('dark'), 'dark');
  assert.equal(fns.themeOf(''), 'dark');
  assert.equal(fns.themeOf(null), 'dark');
  assert.equal(fns.themeOf(undefined), 'dark');
  assert.equal(fns.themeOf('LIGHT'), 'dark');
  assert.equal(fns.themeOf('junk'), 'dark');
  assert.equal(fns.themeOf(1), 'dark');
  assert.equal(fns.nextTheme('dark'), 'light');
  assert.equal(fns.nextTheme('light'), 'dark');
  assert.equal(fns.nextTheme('junk'), 'light');
  assert.equal(fns.nextTheme(undefined), 'light');
});

test('3.0.3: paintTheme sets the wrap, the card, the label and the button', () => {
  const refs = { wrap: node(), card: node(), themeTxt: node(), themeBtn: node() };
  const fns = themeFns({ themeMode: 'dark', refs: refs, setValue: () => {}, render: () => {} });
  fns.paintTheme();
  assert.equal(refs.wrap.getAttribute('data-theme'), 'dark');
  assert.equal(refs.card.getAttribute('data-theme'), 'dark');
  assert.equal(refs.themeTxt.textContent, 'dark');
  assert.equal(refs.themeBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(refs.themeBtn.title, 'Switch to light theme');
  assert.equal(refs.themeBtn.getAttribute('aria-label'), 'Switch to light theme');
  const light = themeFns({ themeMode: 'light', refs: refs, setValue: () => {}, render: () => {} });
  light.paintTheme();
  assert.equal(refs.wrap.getAttribute('data-theme'), 'light');
  assert.equal(refs.card.getAttribute('data-theme'), 'light');
  assert.equal(refs.themeTxt.textContent, 'light');
  assert.equal(refs.themeBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(refs.themeBtn.title, 'Switch to dark theme');
  assert.equal(refs.themeBtn.getAttribute('aria-label'), 'Switch to dark theme');
  assert.doesNotThrow(() => themeFns({ themeMode: 'dark', refs: {}, setValue: () => {}, render: () => {} }).paintTheme(), 'no nodes: nothing happens');
});

test('3.0.3: toggleTheme flips the theme, stores it and renders again', () => {
  const refs = { wrap: node(), card: node(), themeTxt: node(), themeBtn: node() };
  const store = {};
  let renders = 0;
  const deps = { themeMode: 'dark', refs: refs, setValue: (k, v) => { store[k] = v; }, render: () => { renders++; } };
  const fns = themeFns(deps);
  fns.toggleTheme();
  assert.equal(fns.mode(), 'light');
  assert.equal(store.ra_theme_v1, 'light', 'the light choice is stored');
  assert.equal(renders, 1, 'the panel renders again');
  fns.toggleTheme();
  assert.equal(fns.mode(), 'dark');
  assert.equal(store.ra_theme_v1, 'dark', 'the dark choice is stored');
  assert.equal(renders, 2);
  const blocked = themeFns({ themeMode: 'dark', refs: refs, setValue: () => { throw new Error('blocked'); }, render: () => {} });
  assert.doesNotThrow(() => blocked.toggleTheme(), 'blocked storage does not break the toggle');
  assert.equal(blocked.mode(), 'light');
  const noStore = themeFns({ themeMode: 'dark', refs: refs, setValue: undefined, render: () => {} });
  assert.doesNotThrow(() => noStore.toggleTheme(), 'missing storage does not break the toggle');
  assert.equal(noStore.mode(), 'light');
});

test('3.0.3: the theme toggle is wired in the panel', () => {
  assert.match(source, /const THEME_KEY = 'ra_theme_v1';/);
  assert.match(source, /let themeMode = 'dark';\n    try \{ if \(typeof GM_getValue === 'function'\) themeMode = themeOf\(GM_getValue\(THEME_KEY, 'dark'\)\); \} catch \(e\) \{ themeMode = 'dark'; \}/);
  assert.match(source, /const wrap = el\('div', \{ class: 'wrap', 'data-theme': themeOf\(themeMode\) \}\);/);
  assert.match(source, /const card = el\('section', \{ class: 'card', role: 'dialog', 'aria-label': 'Rewards Automator', 'data-ui': uiMode, 'data-theme': themeOf\(themeMode\) \},/);
  assert.match(source, /const themeTxt = el\('span', \{ class: 'theme-txt', text: themeOf\(themeMode\) \}\);/);
  assert.match(source, /const themeBtn = el\('button', \{ class: 'themebtn', type: 'button', 'aria-pressed': 'false', title: 'Switch to light theme', 'aria-label': 'Switch to light theme' \},/);
  assert.match(source, /el\('span', \{ class: 'theme-ico sun', 'aria-hidden': 'true' \}, icon\('sun', 12\)\),\n            el\('span', \{ class: 'theme-ico moon', 'aria-hidden': 'true' \}, icon\('moon', 12\)\),\n            themeTxt\);/);
  assert.match(source, /foot\.insertBefore\(themeBtn, upd\);/);
  assert.match(source, /refs\.themeBtn = themeBtn;\n        refs\.themeTxt = themeTxt;/);
  assert.match(source, /themeBtn\.addEventListener\('click', function \(\) \{ toggleTheme\(\); \}\);/);
  assert.match(source, /paintRgb\(Date\.now\(\)\);\n        paintTheme\(\);/);
  assert.match(source, /GM_registerMenuCommand\('Switch theme \(light or dark\)', function \(\) \{ toggleTheme\(\); \}\);/);
  assert.match(source, /sun: 'M12 6\.5a5\.5 5\.5 0 1 0 0 11 5\.5 5\.5 0 0 0 0-11z/);
  assert.match(source, /moon: 'M20\.5 14\.6A8\.6 8\.6 0 0 1 9\.4 3\.5a8\.6 8\.6 0 1 0 11\.1 11\.1z'/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.12\.0', text: 'my search words, target bar, reset, snooze' \},\s*\{ v: '3\.11\.0', text: 'snooze, weekly target, settings backup, gap presets' \},\s*\{ v: '3\.10\.0', text: 'daily target, weekend off, pause until tomorrow, polish' \}\s*\];/);
});

test('3.0.3: the light theme styles are in the stylesheet', () => {
  assert.match(css, /'\.wrap\[data-theme="light"\]\{--bg:#f4eee2;--panel:#fffdf8;--panel2:#f8f1e3;--line:#dcd1bc;--line-soft:rgba\(29,35,48,\.08\);--ink:#1c2330;--dim:#5a6474;--brass:#8f580c;--brass-ink:#fff8ea;--ok:#1d7a45;--warn:#8a5200;--bad:#b3261e\}'/);
  assert.match(css, /'\.wrap\[data-theme="light"\] \.card\{background:radial-gradient\(120% 80% at 100% 0%,color-mix\(in srgb,var\(--brass\) 12%,transparent\) 0%,transparent 56%\),/);
  assert.match(css, /'\.wrap\[data-theme="light"\] \.hero\{background:linear-gradient\(150deg,color-mix\(in srgb,var\(--brass\) 12%,var\(--panel2\)\) 0%,var\(--panel\) 48%,var\(--bg\) 100%\);/);
  assert.match(css, /'\.wrap\[data-theme="light"\] \.ring-track\{stroke:#e7dcc6\}'/);
  assert.match(css, /'\.wrap\[data-theme="light"\] \.rail,\.wrap\[data-theme="light"\] \.goal-rail\{background:#e7dcc6\}'/);
  assert.match(css, /'\.wrap\[data-theme="light"\] \.cta,\.wrap\[data-theme="light"\] \.cta\.resume\{background:linear-gradient\(180deg,color-mix\(in srgb,var\(--brass\) 94%,#fff\) 0%,var\(--brass\) 55%,color-mix\(in srgb,var\(--brass\) 86%,#2e1a00\) 100%\);color:var\(--brass-ink\);/);
  assert.match(css, /'\.wrap\[data-theme="light"\] \.cta\.stop\{background:linear-gradient\(180deg,#c0503f 0%,#9c372d 100%\);color:#fff4ee\}'/);
  assert.match(css, /'\.wrap\[data-theme="light"\] \.ball\{background:linear-gradient\(180deg,#fffdf8 0%,#f3ecdd 100%\);/);
  assert.match(css, /'\.wrap\[data-theme="light"\] \.field input,\.wrap\[data-theme="light"\] \.goal-select,\.wrap\[data-theme="light"\] \.goal-cname,\.wrap\[data-theme="light"\] \.goal-cpts\{background:#fffdf8\}'/);
  assert.match(css, /'\.themebtn\{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 7px;border-radius:8px;border:1px solid var\(--line\);/);
  assert.match(css, /'@media \(hover:hover\)\{\.themebtn:hover\{/);
  assert.match(css, /'\.themebtn:active\{transform:scale\(\.96\)\}'/);
  assert.match(css, /'\.themebtn \.theme-ico\{display:inline-flex;align-items:center;justify-content:center\}'/);
  assert.match(css, /'\.themebtn \.theme-ico\.sun\{display:none\}'/);
  assert.match(css, /'\.wrap\[data-theme="light"\] \.themebtn \.theme-ico\.sun\{display:inline-flex\}'/);
  assert.match(css, /'\.wrap\[data-theme="light"\] \.themebtn \.theme-ico\.moon\{display:none\}'/);
  assert.match(css, /'\.foot\{justify-content:flex-start;gap:8px\}'/);
  assert.match(css, /'\.foot \.upd\{margin-left:auto\}'/);
  const media = css.indexOf("'@media (max-width:460px){.title{font-size:15px}");
  const light = css.indexOf("'.wrap[data-theme=\"light\"]{--bg:#f4eee2;");
  assert.ok(media > 0 && light > media, 'the light block comes after the 3.0.0 rules so the old pins stay');
});

test('3.0.3: the light palette passes contrast', () => {
  const m = css.match(/'\.wrap\[data-theme="light"\]\{([^}]*)\}'/);
  assert.ok(m, 'the light token line is in the stylesheet');
  const tok = {};
  for (const part of m[1].split(';')) {
    const at = part.indexOf(':');
    if (at > 0) tok[part.slice(0, at).trim()] = part.slice(at + 1).trim();
  }
  for (const name of ['--bg', '--panel', '--panel2', '--ink', '--dim', '--brass', '--brass-ink', '--ok', '--warn', '--bad']) {
    assert.ok(tok[name], 'the light tokens define ' + name);
  }
  const pairs = [
    ['--ink on --bg', tok['--ink'], tok['--bg']],
    ['--ink on --panel', tok['--ink'], tok['--panel']],
    ['--ink on --panel2', tok['--ink'], tok['--panel2']],
    ['--dim on --bg', tok['--dim'], tok['--bg']],
    ['--dim on --panel', tok['--dim'], tok['--panel']],
    ['--dim on --panel2', tok['--dim'], tok['--panel2']],
    ['--brass on --bg', tok['--brass'], tok['--bg']],
    ['--brass on --panel', tok['--brass'], tok['--panel']],
    ['--brass on --panel2', tok['--brass'], tok['--panel2']],
    ['--brass-ink on --brass', tok['--brass-ink'], tok['--brass']],
    ['--ok on --bg', tok['--ok'], tok['--bg']],
    ['--ok on --panel', tok['--ok'], tok['--panel']],
    ['--warn on --bg', tok['--warn'], tok['--bg']],
    ['--warn on --panel', tok['--warn'], tok['--panel']],
    ['--bad on --bg', tok['--bad'], tok['--bg']],
    ['--bad on --panel', tok['--bad'], tok['--panel']],
    ['stop button text', '#fff4ee', '#9c372d']
  ];
  for (const [name, fg, bg] of pairs) {
    const ratio = contrast(fg, bg);
    assert.ok(ratio >= 4.5, name + ' passes 4.5:1, got ' + ratio.toFixed(2));
  }
});

test('3.0.3: the research doc covers the light theme and the toggle', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.0.1.md'), 'utf8');
  for (const word of ['light theme', 'theme toggle', 'ra_theme_v1', '4.5:1', 'no flash', 'Switch to light theme', 'Switch to dark theme', 'aria-pressed', '3.0.1']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('3.0.3: version pins', () => {
  assert.match(source, /@version\s+3\.12\.0/);
  assert.match(source, /const VERSION = '3\.12\.0';/);
});
