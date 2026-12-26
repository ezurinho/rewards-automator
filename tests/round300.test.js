'use strict';

// 3.0.3 checks (no browser, no network):
// 1) the what's new note: plain words for the last rounds, shown once per
//    version, hidden for good after "got it";
// 2) the note is wired in the panel (DOM, refs, render, close button);
// 3) the Aurora refresh: the new styles, the type stack, the soft motion and
//    the Simple trims that keep the card inside 1440x900;
// 4) the research doc and the version pins.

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

const whatsNewFns = (deps) => {
  const code = [
    'const VERSION = "3.0.4";',
    'const WHATS_NEW_KEY = "ra_whatsnew_v1";',
    'const WHATS_NEW = [{ v: "3.0.4", text: "diagnose command, Edge help" }, { v: "3.0.0", text: "fresh new look" }, { v: "2.99.0", text: "weekly report card" }];',
    'const refs = deps.refs;',
    'const readJsonKey = (k, d) => (k in deps.store ? deps.store[k] : d);',
    'const writeJsonKey = (k, v) => { deps.store[k] = v; };',
    extractFn('whatsNewText'),
    extractFn('whatsNewDismissed'),
    extractFn('dismissWhatsNew'),
    extractFn('paintWhatsNew'),
    'return { whatsNewText: whatsNewText, whatsNewDismissed: whatsNewDismissed, dismissWhatsNew: dismissWhatsNew, paintWhatsNew: paintWhatsNew };'
  ].join('\n');
  return new Function('deps', code)(deps);
};

test('3.0.3: whatsNewText lists the last rounds in plain words', () => {
  const fns = whatsNewFns({ refs: { whatsNew: { hidden: true } }, store: {} });
  assert.equal(fns.whatsNewText(), 'New in 3.0.4: diagnose command, Edge help · fresh new look · weekly report card');
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.12\.0', text: 'my search words, target bar, reset, snooze' \},\s*\{ v: '3\.11\.0', text: 'snooze, weekly target, settings backup, gap presets' \},\s*\{ v: '3\.10\.0', text: 'daily target, weekend off, pause until tomorrow, polish' \}\s*\];/);
  assert.match(source, /const WHATS_NEW_KEY = 'ra_whatsnew_v1';/);
});

test('3.0.3: the what\'s new note shows once per version and hides for good', () => {
  const refs = { whatsNew: { hidden: true } };
  const deps = { refs: refs, store: {} };
  const fns = whatsNewFns(deps);
  assert.equal(fns.whatsNewDismissed(), false, 'a fresh install shows the note');
  fns.paintWhatsNew();
  assert.equal(refs.whatsNew.hidden, false, 'the note is shown');
  fns.dismissWhatsNew();
  assert.equal(deps.store.ra_whatsnew_v1, '3.0.4', 'the version is stored');
  assert.equal(refs.whatsNew.hidden, true, 'the note hides right away');
  assert.equal(fns.whatsNewDismissed(), true, 'the note stays hidden for this version');
  fns.paintWhatsNew();
  assert.equal(refs.whatsNew.hidden, true, 'a later paint keeps it hidden');
  deps.store.ra_whatsnew_v1 = '2.99.0';
  assert.equal(fns.whatsNewDismissed(), false, 'an older version does not hide the new note');
  fns.paintWhatsNew();
  assert.equal(refs.whatsNew.hidden, false, 'the new note shows again');
  const bare = whatsNewFns({ refs: {}, store: {} });
  assert.doesNotThrow(() => bare.paintWhatsNew(), 'no note node: nothing happens');
});

test('3.0.3: the what\'s new note is wired in the panel', () => {
  assert.match(source, /spark: 'M12 2l2\.1 7\.9L22 12l-7\.9 2\.1L12 22l-2\.1-7\.9L2 12l7\.9-2\.1L12 2z/);
  assert.match(source, /const wnText = el\('span', \{ class: 'wn-text' \}, el\('b', \{ text: 'New in ' \+ VERSION \}\), el\('span', \{ text: ': ' \+ WHATS_NEW\.map\(function \(it\) \{ return it\.text; \}\)\.join\(' · '\) \}\)\);/);
  assert.match(source, /const wnClose = el\('button', \{ class: 'wn-close', type: 'button', title: 'Hide this note', 'aria-label': 'Hide what\\'s new', text: 'got it', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); dismissWhatsNew\(\); \} \} \}\);/);
  assert.match(source, /const whatsNew = el\('section', \{ class: 'whatsnew', hidden: true, 'aria-label': 'What\\'s new' \},/);
  assert.match(source, /el\('span', \{ class: 'wn-spark', 'aria-hidden': 'true' \}, icon\('spark', 12\)\),/);
  assert.match(source, /card\.insertBefore\(whatsNew, signinWarn\);\n        card\.insertBefore\(lastAct, goalBox\);/);
  assert.match(source, /refs\.whatsNew = whatsNew;\n        refs\.wnText = wnText;\n        refs\.wnClose = wnClose;/);
  assert.match(source, /paintUpdate\(\);\n        paintWhatsNew\(\);\n        paintStats\(\);/);
});

test('3.0.3: the Aurora refresh styles are in the stylesheet', () => {
  assert.match(css, /'\.wrap\{--r-card:24px;--r-box:16px;--r-chip:12px;--edge:rgba\(255,255,255,\.09\);--mono:ui-monospace,"Cascadia Mono","Cascadia Code","SF Mono",Consolas,monospace\}'/);
  assert.match(css, /'\.card\{width:400px;border-radius:24px;padding:0 0 14px;border:1px solid transparent;background:radial-gradient\(120% 80% at 100% 0%,color-mix\(in srgb,var\(--brass\) 13%,transparent\) 0%,transparent 56%\),radial-gradient\(90% 60% at 0% 100%,color-mix\(in srgb,#5aa9f7 9%,transparent\) 0%,transparent 62%\),linear-gradient\(180deg,#161c2b 0%,#10141d 48%,#0c0f16 100%\) padding-box,linear-gradient\(160deg,color-mix\(in srgb,var\(--brass\) 52%,#2b3445\) 0%,#2b3445 34%,color-mix\(in srgb,#5aa9f7 26%,#2b3445\) 68%,color-mix\(in srgb,var\(--ok\) 26%,#2b3445\) 100%\) border-box;/);
  assert.match(css, /'\.mark::after\{content:"";position:absolute;inset:-40% -70%;background:linear-gradient\(105deg,transparent 40%,rgba\(255,255,255,\.45\) 50%,transparent 60%\);transform:translateX\(-130%\);animation:ra-mark-sheen 7s ease-in-out infinite\}'/);
  assert.match(css, /'@keyframes ra-mark-sheen\{0%,70%\{transform:translateX\(-130%\)\}86%,100%\{transform:translateX\(130%\)\}\}'/);
  assert.match(css, /'@keyframes ra-rise\{from\{opacity:0;transform:translateY\(4px\)\}to\{opacity:1;transform:none\}\}'/);
  assert.match(css, /'\.goal,\.todayplan,\.reportcard,\.weekcard,\.history,\.valuebox,\.whatsnew\{animation:ra-rise \.3s cubic-bezier\(\.22,1,\.36,1\) both\}'/);
  assert.match(css, /'\.title\{font-size:16px;font-weight:800;letter-spacing:-\.3px;line-height:1\.15\}'/);
  assert.match(css, /'\.whatsnew\{display:flex;align-items:flex-start;gap:7px;margin:8px 14px 0;padding:7px 9px 7px 10px;border-radius:14px;border:1px solid color-mix\(in srgb,var\(--brass\) 34%,var\(--line\)\);/);
  assert.match(css, /'\.whatsnew\[hidden\]\{display:none\}'/);
  assert.match(css, /'\.wn-close\{flex:0 0 auto;border:1px solid color-mix\(in srgb,var\(--brass\) 40%,var\(--line\)\);background:color-mix\(in srgb,var\(--brass\) 12%,transparent\);color:var\(--brass\);/);
  assert.match(css, /'@media \(hover:hover\)\{\.wn-close:hover\{/);
  assert.match(css, /'@media \(max-width:460px\)\{\.card\{right:8px;left:8px;top:8px;width:auto;max-width:none;max-height:calc\(100vh - 16px\);overflow-y:auto;border-radius:20px\}\.ball\{right:8px;top:8px\}\}'/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.head\{padding:7px 10px 6px 12px;gap:8px\}'/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.whatsnew\{margin-top:3px;padding:4px 8px 4px 9px;border-radius:13px\}'/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.weekcard\{margin-top:5px;padding:6px 11px;border-radius:14px\}'/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.reportcard\{margin-top:3px;padding:5px 11px;gap:3px;border-radius:14px\}'/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.todayplan\{margin-top:3px;padding:4px 10px;gap:3px;border-radius:14px\}'/);
  assert.match(css, /'\.card\[data-ui="simple"\] \.foot\{margin-top:2px;padding-top:2px\}'/);
});

test('3.0.3: the type stack asks for Segoe UI Variable first', () => {
  assert.match(source, /'\*\{box-sizing:border-box;font-family:"Segoe UI Variable Text","Segoe UI Variable","Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif\}'/);
  assert.match(css, /'\.meter-num,\.meter-pct,\.phase b,\.livedata,\.breakdown,\.actlog-sum,\.actrow \.actt,\.actrow \.actp,\.actrow \.actr,\.statsline,\.ptsline,\.dailyline,\.resetline,\.field input,\.debugline,\.ver,\.ball \.badge,\.ball \.gball,\.tp-sum,\.guard-time,\.tp-pts,\.rc-badge,\.rc-val,\.rc-pts,\.autopill\{font-family:var\(--mono\)\}'/);
});

test('3.0.3: the research doc covers the refresh and the note', () => {
  const doc = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.0.0.md'), 'utf8');
  for (const word of ['Aurora', 'what\'s new', 'shown once per version', 'three items', 'got it', 'ra_whatsnew_v1', 'prefers-reduced-motion', 'Segoe UI Variable', '3.0.0']) {
    assert.ok(doc.toLowerCase().includes(word.toLowerCase()), 'the research doc mentions ' + word);
  }
});

test('3.0.3: version pins', () => {
  assert.match(source, /@version\s+3\.12\.0/);
  assert.match(source, /const VERSION = '3\.12\.0';/);
});
