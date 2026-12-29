'use strict';

// 2.44.0 checks (no browser, no network): the panel gets a "Night Pass" refresh.
// 1) the hero shows today's searches as a ring plus the same value as a rail;
// 2) the goal line is split into a big first part and a small rest, and the
//    full text stays the same;
// 3) Simple keeps the mode picker and the phase chips; Advanced keeps the
//    stats, the week strip and the settings grid;
// 4) focus rings, dark color scheme, mobile rules and reduced motion;
// 5) plain copy: no filler words, short labels.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

const cssStart = source.indexOf('const CSS = [');
const cssEnd = source.indexOf("].join('\\n');", cssStart);
const css = source.slice(cssStart, cssEnd);

test('2.44.0: splitGoalLine keeps the full line and cuts at the first dot', () => {
  const splitGoalLine = new Function(extractFn('splitGoalLine') + '\nreturn splitGoalLine;')();
  const line = '5,654 pts to go · 9,346 of 15,000 pts · 62.3% · ~48 days at 120/day';
  const parts = splitGoalLine(line);
  assert.equal(parts.main, '5,654 pts to go');
  assert.equal(parts.sep, ' · ');
  assert.equal(parts.sub, '9,346 of 15,000 pts · 62.3% · ~48 days at 120/day');
  assert.equal(parts.main + parts.sep + parts.sub, line, 'the joined text is the same line');
  const reached = splitGoalLine('goal reached · 9,346 pts');
  assert.equal(reached.main, 'goal reached');
  assert.equal(reached.sub, '9,346 pts');
  const plain = splitGoalLine('Sign in to Microsoft Rewards to see your points and goal.');
  assert.deepEqual(plain, { main: 'Sign in to Microsoft Rewards to see your points and goal.', sep: '', sub: '' });
  assert.deepEqual(splitGoalLine(''), { main: '', sep: '', sub: '' });
  assert.deepEqual(splitGoalLine(null), { main: '', sep: '', sub: '' });
});

test('2.44.0: setGoalText builds the big line, the hidden separator and the small line', () => {
  const splitGoalLine = new Function(extractFn('splitGoalLine') + '\nreturn splitGoalLine;')();
  const el = (tag, props) => ({ tag: tag, class: props.class, text: props.text, textContent: props.text || '' });
  const box = {
    _text: '', kids: [],
    get textContent() { return this._text; },
    set textContent(v) { this._text = String(v); this.kids = []; },
    appendChild(n) { this.kids.push(n); this._text += n.textContent || ''; }
  };
  const setGoalText = new Function('refs', 'splitGoalLine', 'el', extractFn('setGoalText') + '\nreturn setGoalText;')({ goalText: box }, splitGoalLine, el);
  const line = '5,654 pts to go · 9,346 of 15,000 pts · 62.3% · ~48 days at 120/day';
  setGoalText(line);
  assert.equal(box.textContent, line, 'textContent is the exact full line');
  assert.deepEqual(box.kids.map((k) => k.class), ['goal-main', 'gsep', 'goal-sub']);
  assert.equal(box.kids[0].text, '5,654 pts to go');
  assert.equal(box.kids[1].text, ' · ');
  assert.equal(box.kids[2].text, '9,346 of 15,000 pts · 62.3% · ~48 days at 120/day');
  setGoalText('reading live points…');
  assert.equal(box.textContent, 'reading live points…');
  assert.equal(box.kids.length, 0, 'plain text has no spans');
  assert.match(source, /setGoalText\(goalLine\(reached, ''\)\);/);
  assert.match(source, /setGoalText\(bits\.join\(' · '\)\);/);
  assert.match(source, /refs\.goalText\.textContent = 'Sign in to Microsoft Rewards to see your points and goal\.';/);
  assert.match(source, /else if \(stats\.points == null\) refs\.goalText\.textContent = 'reading live points…';/);
  assert.match(css, /\.goal-main\{display:block;font-size:16px;font-weight:800/);
  assert.match(css, /\.goal-sub\{display:block;margin-top:3px;font-size:12px/);
  assert.match(css, /\.gsep\{display:none\}/);
});

test('2.44.0: the hero ring shows today searches and the rail keeps the same value', () => {
  assert.match(source, /const ringSvg = document\.createElementNS\(SVG_NS, 'svg'\);/);
  assert.match(source, /ringSvg\.setAttribute\('class', 'ring'\);/);
  assert.match(source, /ringTrack\.setAttribute\('class', 'ring-track'\);/);
  assert.match(source, /ringFill\.setAttribute\('class', 'ring-fill'\);/);
  assert.match(source, /ringFill\.setAttribute\('pathLength', '100'\);/);
  assert.match(source, /ringFill\.setAttribute\('stroke-dasharray', '100'\);/);
  assert.match(source, /ringFill\.setAttribute\('stroke-dashoffset', '100'\);/);
  assert.match(source, /const ringWrap = el\('div', \{ class: 'ringwrap' \}, ringSvg, el\('div', \{ class: 'ringcenter' \}, meterNum, meterOf\)\);/);
  assert.match(source, /const heroLabel = el\('span', \{ class: 'hero-label', text: 'Searches today' \}\);/);
  assert.match(source, /el\('div', \{ class: 'meter-head' \}, heroLabel, meterPct\)/);
  assert.match(source, /ringFill: ringFill/);
  assert.equal((source.match(/refs\.ringFill\.style\.strokeDashoffset = String\(100 - pct\);/g) || []).length, 2, 'render and updateTotalsOnly move the ring');
  assert.equal((source.match(/refs\.meterOf\.textContent = hp\.of;/g) || []).length, 2, 'render and updateTotalsOnly set the ring text');
  assert.equal((source.match(/refs\.meterNum\.textContent = hp\.num;/g) || []).length, 2);
  assert.equal((source.match(/refs\.heroLabel\.textContent = hp\.label;/g) || []).length, 2);
  assert.doesNotMatch(source, /'of ' \+ total \+ ' done'/, 'the ring center reads "of N"');
  assert.match(css, /\.ring-fill\{fill:none;stroke:var\(--brass\);stroke-width:8;stroke-linecap:round;stroke-dasharray:100;stroke-dashoffset:100;transition:stroke-dashoffset \.6s/);
  assert.match(css, /\.ring-track\{fill:none;stroke:#0b0e14;stroke-width:8\}/);
  assert.match(css, /\.ringwrap\{position:relative;width:80px;height:80px;flex:0 0 auto\}/);
  assert.match(css, /\.ringcenter\{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center/);
});

test('2.53.0: Simple hides the mode picker and phase chips, Advanced keeps them', () => {
  const start = css.indexOf('.card[data-ui="simple"] .statsline');
  assert.ok(start > 0, 'the simple hide rule exists');
  const block = css.slice(start, css.indexOf('}', start));
  assert.ok(block.includes('.card[data-ui="simple"] .statsline'), 'stats stay in Advanced');
  assert.ok(block.includes('.card[data-ui="simple"] .grid'), 'settings stay in Advanced');
  assert.ok(block.includes('.card[data-ui="simple"] .autoday'), 'auto toggles stay in Advanced');
  assert.ok(block.includes('.card[data-ui="simple"] .section-label'), 'section labels stay in Advanced');
  // 2.53.0: the Captain asked for a simpler Simple: the mode picker, the phase
  // chips, RGB, the pills, the last run, the goal list and the worth line are
  // Advanced only now.
  const extra = css.slice(css.indexOf('.card[data-ui="simple"] .modes'), css.indexOf('}', css.indexOf('.card[data-ui="simple"] .modes')));
  assert.ok(extra.includes('.card[data-ui="simple"] .modes'), 'the mode picker is hidden in Simple');
  assert.ok(extra.includes('.card[data-ui="simple"] .phases'), 'the phase chips are hidden in Simple');
  assert.ok(extra.includes('.card[data-ui="simple"] .rgbbtn'), 'RGB is hidden in Simple');
  assert.ok(extra.includes('.card[data-ui="simple"] .lastrun'), 'the last run line is hidden in Simple');
  assert.ok(extra.includes('.card[data-ui="simple"] .goals-list'), 'the goal list is hidden in Simple');
  assert.ok(extra.includes('.card[data-ui="simple"] .goal-worth'), 'the worth line is hidden in Simple');
  // 2.61.0: Simple is only the basics. The Today box and the claim pill are
  // Advanced only now, in their own hide rule.
  const simple261 = css.slice(css.indexOf('.card[data-ui="simple"] .autopill'), css.indexOf('}', css.indexOf('.card[data-ui="simple"] .autopill')));
  assert.ok(simple261.includes('.card[data-ui="simple"] .today'), '2.61.0: the today box is hidden in Simple');
  assert.ok(simple261.includes('.card[data-ui="simple"] .goal-claim'), '2.61.0: the claim pill is hidden in Simple');
  assert.match(source, /const settingsHead = el\('div', \{ class: 'section-label', text: 'Settings' \}\);/);
  assert.match(source, /const weekHead = el\('div', \{ class: 'section-label', text: 'Last 7 days' \}\);/);
  assert.match(source, /progress, modes, cta, status, goalBox, todayBox, resetNode/);
  assert.match(source, /settingsHead, grid, autoDay, tabTitleBtn, quietBtn, quietWin, weekendBtn, pauseUntil, snoozeBtn, snoozeWin, copySettingsBtn, pasteSettingsBtn, resetSettingsBtn, debugLine, changelog, foot/);
  assert.match(source, /weekHead, weekNode, weekNoteNode/);
  assert.match(css, /\.section-label\{margin:14px 14px 0;font-size:11px;font-weight:800;color:var\(--dim\)/);
});

test('2.44.0: modes, status, running state and the claim pill carry state attributes', () => {
  assert.match(source, /const on = modeBtns\[i\]\.getAttribute\('data-mode'\) === state\.mode;\s*modeBtns\[i\]\.classList\.toggle\('active', on\);\s*modeBtns\[i\]\.setAttribute\('aria-pressed', on \? 'true' : 'false'\);/);
  assert.match(source, /refs\.card\.setAttribute\('data-running', state\.running \? 'true' : 'false'\);/);
  assert.match(source, /statusEl\.setAttribute\('data-tone', tone\);/);
  assert.match(source, /const tone = \(state\.paused \|\| state\.autoPaused\) \? 'warn'/);
  assert.match(source, /refs\.goalClaim\.setAttribute\('data-claim', claimKind\);/);
  assert.match(source, /else if \(claimTxt === 'nothing to claim'\) claimKind = 'none';/);
  assert.match(css, /\.goal-claim\{display:inline-flex;align-items:flex-start;gap:6px;margin-top:7px;padding:5px 10px;border-radius:999px/);
  assert.match(css, /\.goal-claim\[hidden\]\{display:none\}/);
  assert.match(css, /\.goal-claim\[data-claim="ok"\]\{color:var\(--ok\)/);
  assert.match(css, /\.goal-claim\[data-claim="none"\]\{color:var\(--dim\)/);
  assert.match(css, /\.card\[data-running="true"\] \.fill::after\{/);
  assert.match(css, /@keyframes ra-sheen\{to\{transform:translateX\(100%\)\}\}/);
  assert.match(css, /\.status\[data-tone="run"\]::before\{background:var\(--brass\)/);
  assert.match(css, /\.status\[data-tone="warn"\]::before\{background:var\(--warn\)/);
  assert.match(css, /\.status\[data-tone="ok"\]::before\{background:var\(--ok\)/);
});

test('2.44.0: focus rings, dark scheme, mobile rules and reduced motion', () => {
  assert.match(css, /button:focus-visible,\.mode:focus-visible,input:focus-visible,select:focus-visible,a:focus-visible\{outline:2px solid var\(--brass\);outline-offset:2px\}/);
  assert.match(css, /\.card\{width:400px;border-radius:22px;padding:0 0 14px;color-scheme:dark;/);
  assert.match(css, /@keyframes ra-card-in\{from\{opacity:0;transform:translateY\(-6px\) scale\(\.985\)\}to\{opacity:1;transform:none\}\}/);
  assert.match(css, /@keyframes ra-pulse\{0%,100%\{opacity:1\}50%\{opacity:\.4\}\}/);
  assert.match(css, /@keyframes ra-ball-in\{from\{opacity:0;transform:scale\(\.9\)\}to\{opacity:1;transform:none\}\}/);
  assert.match(css, /@media \(max-width:460px\)\{\.title\{font-size:14px\}\.minbtn\{width:28px;height:28px\}\.minbtn,\.uimode,\.rgbbtn\{height:28px\}\.uimode,\.rgbbtn\{padding:0 8px;font-size:10\.5px\}\.hero\{gap:10px;padding:10px\}\.ringwrap,\.ring\{width:72px;height:72px\}\.meter-num\{font-size:22px\}\.mode\{font-size:11\.5px;padding:7px 4px\}\.goal-main\{font-size:15px\}\}/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\.card,\.ball\.show\{animation:none\}\.card\[data-running="true"\] \.fill::after\{animation:none;display:none\}\.autopill\[data-auto="on"\]::before,\.status\[data-tone="run"\]::before\{animation:none\}\.ring-fill\{transition:none\}\}/);
  assert.match(css, /\.autopill\[data-auto="on"\]::before\{animation:ra-pulse 2\.2s ease-in-out infinite\}/);
  assert.match(css, /\.ball\.show\{animation:ra-ball-in \.2s cubic-bezier\(\.22,1,\.36,1\) both\}/);
});

test('2.44.0: short plain copy and no filler words', () => {
  assert.match(source, /class: 'subtitle', text: 'runs by itself'/);
  assert.match(source, /class: 'goal-label', text: 'Goal'/);
  assert.match(source, /class: 'today-title', text: 'Today'/);
  const slop = /elevate|seamless|powerful|unleash|game-chang|revolutioniz|supercharge|effortless|cutting-edge|state-of-the-art|delve|leverage|robust|empower|streamline/i;
  assert.doesNotMatch(source, slop, 'the userscript has no filler words');
  assert.doesNotMatch(readme, slop, 'the README has no filler words');
});

test('2.44.0: version pins', () => {
  assert.match(source, /@version\s+3\.48\.0/);
  assert.match(source, /const VERSION = '3.48.0';/);
});
