'use strict';

// 2.91.0 checks (no browser, no network):
// 1) UI pass: text is selectable again, numbers line up, the panel keeps its
//    scroll, hover styles only run on hover-capable pointers, one accent for
//    the main button, small text floor, wrapping text;
// 2) Simple mode: the goal name reads as a label and the streak warning shows
//    when the day is close to its end;
// 3) truncated goal titles and the goal name have a tooltip with the full text;
// 4) RGB accent: the blue hues run lighter so the dark ink stays readable on
//    every hue of the wheel;
// 5) the status line is a live region;
// 6) contrast of the panel palette;
// 7) version pins.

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

test('2.91.0: text is selectable, only the drag header keeps user-select none', () => {
  const cardRule = css.match(/'\.card\{position:fixed;pointer-events:auto;top:16px;right:16px;max-width:calc\(100vw - 24px\);/);
  assert.ok(cardRule, 'the card rule has no fixed width and no user-select');
  assert.doesNotMatch(css, /'\.card\{[^']*user-select:none/);
  assert.match(css, /'\.head\{[^']*user-select:none;-webkit-user-select:none;/);
  assert.match(css, /'border-radius:18px;padding:0 0 14px;color:var\(--ink\);overflow-x:hidden;overflow-y:auto;max-height:calc\(100vh - 24px\);scrollbar-width:thin;overscroll-behavior:contain;'/);
  assert.match(css, /'\.card button,\.card a,\.ball\{-webkit-tap-highlight-color:transparent\}'/);
});

test('2.91.0: numbers line up and long text wraps clean', () => {
  assert.match(css, /'\.wrap\{--bg:#0f1218;[^']*font-variant-numeric:tabular-nums\}'/);
  assert.match(css, /'\.status,\.plan-line,\.goal-text,\.goal-worth,\.goal-news,\.lastrun,\.goal-claim,\.signintext\{text-wrap:pretty;overflow-wrap:anywhere\}'/);
});

test('2.91.0: hover styles only run on hover-capable pointers', () => {
  const hoverMedia = css.match(/@media \(hover:hover\)\{/g) || [];
  assert.ok(hoverMedia.length >= 17, 'every hover rule sits inside a hover media query, got ' + hoverMedia.length);
  assert.match(css, /'@media \(hover:hover\)\{\.mode:hover\{background:color-mix\(in srgb,var\(--panel2\) 80%,transparent\);color:var\(--ink\)\}\}'/);
  assert.match(css, /'@media \(hover:hover\)\{\.ball:hover\{/);
  assert.match(css, /'@media \(hover:hover\)\{\.cta:hover\{/);
  assert.match(css, /'\.actrow\.more:focus-visible \.actx\{color:var\(--brass\)\}'/);
  assert.match(css, /'@media \(hover:hover\)\{\.actrow\.more:hover \.actx\{color:var\(--brass\)\}\}'/);
  assert.match(css, /'\.gitem \.gopen:hover,\.gitem \.gopen:focus-visible\{/);
  assert.doesNotMatch(css, /'\.mode:hover\{/, 'no bare hover rule is left outside the media query');
});

test('2.91.0: one accent for the main button, green stays for done states', () => {
  assert.match(css, /'\.cta\.resume\{background:linear-gradient\(180deg,color-mix\(in srgb,var\(--brass\) 88%,#fff\) 0%,var\(--brass\) 100%\);color:var\(--brass-ink\);/);
  assert.doesNotMatch(css, /#7fe0a4/);
  assert.match(source, /refs\.cta\.classList\.toggle\('resume', !!state\.autoPaused \|\| autoOff\);/);
});

test('2.91.0: small text floor and the Simple goal name', () => {
  assert.match(css, /'\.autopill\{[^']*font:800 10\.5px\/1 ui-monospace/);
  assert.match(css, /'\.actlog-head\{[^']*font-size:10\.5px;/);
  assert.match(css, /'\.gitem \.gopen\{flex:0 0 auto;font-size:11px;font-weight:800;color:var\(--brass\);text-decoration:none;/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.goal-name-text\{font-size:12\.5px;color:var\(--ink\)\}'/);
});

test('2.91.0: Simple shows the streak warning when the day is close to its end', () => {
  assert.match(source, /const riskLine = el\('div', \{ class: 'riskline', hidden: true, text: '' \}\);/);
  assert.match(source, /card\.insertBefore\(lastAct, goalBox\);\n        card\.insertBefore\(riskLine, lastAct\);/);
  assert.match(source, /status: status, riskLine: riskLine, upd: upd,/);
  assert.match(source, /if \(refs\.riskLine\) \{\s*const showRisk = !!\(info && info\.atRisk\);\s*refs\.riskLine\.hidden = !showRisk;\s*if \(showRisk\) refs\.riskLine\.textContent = info\.text \+ ' · resets in ' \+ fmtResetIn\(info\.resetIn\);\s*\}/);
  assert.match(css, /'\.riskline\{display:flex;width:fit-content;[^']*color:var\(--warn\)/);
  assert.match(css, /'\.riskline\[hidden\]\{display:none\}'/);
  assert.match(css, /'\.card\[data-ui="advanced"\] \.riskline\{display:none\}'/);
});

test('2.91.0: truncated goal titles and the goal name carry the full text in a tooltip', () => {
  assert.match(source, /el\('span', \{ class: 'gt', text: g\.title, title: g\.title \}\),/);
  assert.match(source, /refs\.goalName\.textContent = goal \? goalTitleLive\(goal\) : 'no goal set';\n        if \(refs\.goalName\) refs\.goalName\.title = goal \? refs\.goalName\.textContent : '';/);
});

test('2.91.0: the status line is a live region', () => {
  assert.match(source, /const status = el\('div', \{ class: 'status', role: 'status', text: 'Ready\.' \}\);/);
});

test('2.91.0: every transition and animation stops under reduced motion', () => {
  assert.match(css, /'@media \(prefers-reduced-motion:reduce\)\{\.wrap \*\{transition:none!important;animation:none!important\}\}'/);
});

test('2.91.0: RGB accent blue hues run lighter so the dark ink stays readable on every hue', () => {
  const fns = new Function('RGB_PERIOD_MS', extractFn('rgbHue') + '\n' + extractFn('rgbAccent') + '\nreturn { rgbHue, rgbAccent };')(10000);
  assert.equal(fns.rgbAccent(2500), 'hsl(90, 76%, 59%)', 'yellow-green keeps the same value');
  assert.equal(fns.rgbAccent(5000), 'hsl(180, 76%, 59%)', 'cyan keeps the same value');
  assert.equal(fns.rgbAccent(7000), 'hsl(252, 76%, 68%)', 'the blue hues run lighter');
  const mkCard = () => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, style: { props: {}, setProperty(k, v) { this.props[k] = v; }, removeProperty(k) { delete this.props[k]; } } });
  const paint = (ms) => {
    const card = mkCard();
    new Function('refs', 'rgbMode', 'RGB_PERIOD_MS', extractFn('rgbModeOf') + '\n' + extractFn('rgbHue') + '\n' + extractFn('rgbAccent') + '\n' + extractFn('paintRgb') + '\nreturn paintRgb;')({ card, rgbBtn: { textContent: 'rgb' } }, 'on', 10000)(ms);
    return card.style.props;
  };
  assert.equal(paint(2500)['--brass-ink'], '#141005');
  assert.equal(paint(2500)['--brass'], 'hsl(90, 76%, 59%)');
  assert.equal(paint(6667)['--brass'], 'hsl(240, 76%, 68%)');
  assert.equal(paint(6667)['--brass-ink'], '#141005', 'dark ink stays on the lighter blue');
  // Every hue of the wheel keeps the button text at 4.5:1 or more.
  const hsl = (h, s, l) => { const c = (1 - Math.abs(2 * l - 1)) * s; const x = c * (1 - Math.abs(((h / 60) % 2) - 1)); const m = l - c / 2; let r = 0; let g = 0; let b = 0; if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; } return [r + m, g + m, b + m]; };
  let worst = 99;
  for (let h = 0; h < 360; h += 1) {
    const l = h >= 200 && h <= 290 ? 0.68 : 0.59;
    const [r, g, b] = hsl(h, 0.76, l);
    const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const ratio = (Math.max(L, lum('#141005')) + 0.05) / (Math.min(L, lum('#141005')) + 0.05);
    if (ratio < worst) worst = ratio;
  }
  assert.ok(worst >= 4.5, 'the RGB button text stays readable on every hue, worst ' + worst.toFixed(2));
});

test('2.91.0: the panel palette passes contrast', () => {
  const pairs = [
    ['--ink on --bg', '#f5f1e8', '#0f1218'],
    ['--ink on --panel', '#f5f1e8', '#181d27'],
    ['--ink on --panel2', '#f5f1e8', '#1f2634'],
    ['--dim on --bg', '#9aa4b4', '#0f1218'],
    ['--dim on --panel', '#9aa4b4', '#181d27'],
    ['--dim on --panel2', '#9aa4b4', '#1f2634'],
    ['--brass on --panel', '#e9b04a', '#181d27'],
    ['--brass-ink on --brass', '#1a1305', '#e9b04a'],
    ['--ok on --panel', '#67d391', '#181d27'],
    ['--warn on --panel', '#f0c55a', '#181d27'],
    ['--bad on --panel', '#ef7b6b', '#181d27'],
    ['stop button text', '#fff4ee', '#b8483c']
  ];
  for (const [name, fg, bg] of pairs) {
    const ratio = contrast(fg, bg);
    assert.ok(ratio >= 4.5, name + ' passes 4.5:1, got ' + ratio.toFixed(2));
  }
});

test('2.91.0: version pins', () => {
  assert.match(source, /@version\s+2\.91\.0/);
  assert.match(source, /const VERSION = '2\.91\.0';/);
});
