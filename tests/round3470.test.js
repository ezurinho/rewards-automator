'use strict';

// 3.49.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) goalMilestone gives one note at 25, 50 and 75 percent;
// 3) sourcesText prints the source card as plain text;
// 4) the panel source card adds the copy sources button and the copied line;
// 5) the popup source card adds the copy sources button and the copied line;
// 6) the popup says 1 day, 2 h and 1 day ago;
// 7) the hook payload, the storage and the exports add goalMile, goalMilestone and sourcesText;
// 8) the panel goal note shows the milestone once;
// 9) the docs cover 3.49.0;
// 10) the gates and the package cover 3.49.0.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');
const whats = () => new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();

const resetSrc = source.slice(source.indexOf('    const DAILY_RESET_TZ = '), source.indexOf('    function resetCountdownText(now) {'));
const constSrc = source.slice(source.indexOf('    const STREAK_RISK_MS = '), source.indexOf('\n', source.indexOf('    const STREAK_RISK_MS = ')) + 1);
const giftConsts = source.slice(source.indexOf('    const NEXT_GIFT_PTS = '), source.indexOf('\n', source.indexOf('    const NEXT_GIFT_TITLE = ')) + 1);
const histSrc = source.slice(source.indexOf('    function dayEarned(history, key) {'), source.indexOf('    // 2.93.0: the Simple weekly summary'));
const fmtSrc = source.slice(source.indexOf('    function fmtPts(n) {'), source.indexOf('    // 2.51.0: what the points are worth in dollars'));
const milestoneSrc = source.slice(source.indexOf('    const GOAL_MILESTONES = [25, 50, 75];'), source.indexOf('    // 3.26.0: one note on Monday'));

function milestoneLib(goalTitleLive) {
  const body = milestoneSrc + '\nreturn { goalMilestone, GOAL_MILESTONES };';
  return goalTitleLive ? new Function('goalTitleLive', body)(goalTitleLive) : new Function(body)();
}

function statsLib(over) {
  const o = over || {};
  const deps = {
    todayKey: () => '2026-12-25',
    readSrcLog: o.readSrcLog || (() => ({}))
  };
  const names = Object.keys(deps);
  const body = constSrc + '\n' + giftConsts + '\n' + resetSrc + '\n' + histSrc + '\n' + fmtSrc + '\nreturn { pointsBySource, sourcesText, SRC_LABELS, fmtPts };';
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

function popupFn(name, endMarker, extraArgs) {
  const js = ext('popup.js');
  const body = js.slice(js.indexOf('function ' + name + '('), js.indexOf(endMarker));
  const args = extraArgs || [];
  return new Function(...args.map((a) => a.name), body + '\nreturn ' + name + ';')(...args.map((a) => a.val));
}

test('3.47.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const w = whats();
  assert.equal(w.length, 3);
  assert.deepEqual(w.map((x) => x.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(w[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.equal(w[1].text, 'repo agent: observe, decide, act, learn');
  assert.equal(w[2].text, 'goal milestones, copy sources, small fixes');
  const note = 'New in 3.49.0: ' + w.map((x) => x.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' chars');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
  assert.equal(JSON.parse(ext('manifest.json')).version, '3.49.0');
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('popup.html'), /<span class="sub" id="ver">v3\.49\.0<\/span>/);
  assert.match(ext('popup.js'), /let version = '3\.49\.0';/);
  assert.match(ext('popup.js'), /\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n  \{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n  \{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}/);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0 - Edge extension background/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.49\.0 - Edge extension content script/);
  assert.match(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), /rewards-automator-extension-3\.49\.0\.zip/);
});

test('3.47.0: goalMilestone gives one note at 25, 50 and 75 percent', () => {
  const lib = milestoneLib();
  assert.deepEqual(lib.GOAL_MILESTONES, [25, 50, 75]);
  const goal = { id: 'gp1', title: '1 month Game Pass Ultimate' };
  const at50 = lib.goalMilestone({ reached: false, percent: 62.3 }, goal, { notify: true });
  assert.deepEqual(at50, { pct: 50, key: 'gp1|50', text: 'Goal 50%: 1 month Game Pass Ultimate' });
  const at25 = lib.goalMilestone({ reached: false, percent: 25 }, goal, { notify: true });
  assert.equal(at25.pct, 25);
  assert.equal(at25.key, 'gp1|25');
  assert.equal(at25.text, 'Goal 25%: 1 month Game Pass Ultimate');
  const at75 = lib.goalMilestone({ reached: false, percent: 80 }, goal, { notify: true, goalMile: 'gp1|50' });
  assert.equal(at75.pct, 75);
  assert.equal(at75.key, 'gp1|75');
  assert.equal(at75.text, 'Goal 75%: 1 month Game Pass Ultimate');
  assert.equal(lib.goalMilestone({ reached: false, percent: 62.3 }, goal, { notify: true, goalMile: 'gp1|50' }), null, 'the same milestone is noted once');
  assert.equal(lib.goalMilestone({ reached: false, percent: 50 }, goal, { notify: true, goalMile: 'gp1|75' }), null, 'a higher saved milestone wins');
  assert.equal(lib.goalMilestone({ reached: false, percent: 62.3 }, goal, { notify: false }), null, 'notifications off means no note');
  assert.equal(lib.goalMilestone({ reached: false, percent: 24.9 }, goal, { notify: true }), null);
  assert.equal(lib.goalMilestone({ reached: false, percent: 100 }, goal, { notify: true }), null);
  assert.equal(lib.goalMilestone({ reached: true, percent: 100 }, goal, { notify: true }), null, 'a reached goal has its own note');
  assert.equal(lib.goalMilestone({ reached: false, percent: 50 }, null, { notify: true }), null);
  const other = lib.goalMilestone({ reached: false, percent: 30 }, { id: 'gc5', title: '$5 gift card' }, { notify: true, goalMile: 'gp1|50' });
  assert.equal(other.pct, 25);
  assert.equal(other.key, 'gc5|25');
  assert.equal(other.text, 'Goal 25%: $5 gift card');
  const noId = lib.goalMilestone({ reached: false, percent: 30 }, { title: 'Custom goal' }, { notify: true });
  assert.equal(noId.key, 'Custom goal|25');
  const noTitle = lib.goalMilestone({ reached: false, percent: 30 }, { id: 'x', title: '' }, { notify: true });
  assert.equal(noTitle.text, 'Goal 25%: your goal');
  const live = milestoneLib(() => 'Live title').goalMilestone({ reached: false, percent: 60 }, goal, { notify: true });
  assert.equal(live.text, 'Goal 50%: Live title');
});

test('3.47.0: sourcesText prints the source card as plain text', () => {
  const lib = statsLib();
  assert.equal(lib.sourcesText(null), '');
  assert.equal(lib.sourcesText({ on: false, list: [], top: [], week: 0, today: 0, month: 0 }), '');
  assert.equal(lib.sourcesText({ on: true, list: [], top: [], week: 0, today: 0, month: 0 }), '');
  const so = {
    on: true, today: 120, week: 840, month: 1680,
    top: [{ key: 'searches', label: 'Searches', today: 100, week: 700, month: 1400, share: 83 }, { key: 'dailySet', label: 'Daily set', today: 20, week: 140, month: 280, share: 17 }],
    list: [{ key: 'searches', label: 'Searches', today: 100, week: 700, month: 1400, share: 83 }, { key: 'dailySet', label: 'Daily set', today: 20, week: 140, month: 280, share: 17 }]
  };
  const expected = 'Points by source · this week +840 pts\nSearches +700 pts (83%) · today +100 · this month +1,400\nDaily set +140 pts (17%) · today +20 · this month +280\ntoday +120 pts · this month +1,680 pts';
  assert.equal(lib.sourcesText(so), expected);
  const noShare = Object.assign({}, so, { top: [{ label: 'Searches', today: 100, week: 700, month: 1400 }, { label: 'Daily set', today: 20, week: 140, month: 280 }] });
  assert.equal(lib.sourcesText(noShare), expected, 'a missing share is worked out from the week total');
  const many = Object.assign({}, so, {
    list: [
      { label: 'Searches', today: 100, week: 700, month: 1400 },
      { label: 'Daily set', today: 20, week: 140, month: 280 },
      { label: 'Explore', today: 0, week: 0, month: 0 },
      { label: 'Claims', today: 0, week: 0, month: 0 },
      { label: 'Other', today: 0, week: 0, month: 0 }
    ]
  });
  delete many.top;
  const manyText = lib.sourcesText(many);
  assert.equal(manyText.split('\n').length, 6, 'the header, 4 rows and the footer');
  assert.equal(manyText.indexOf('Other'), -1, 'only the top 4 rows');
  const noWeek = lib.sourcesText({ on: true, week: 0, today: 10, month: 50, top: [{ label: 'Daily set', today: 10, week: 0, month: 50 }], list: [{ label: 'Daily set' }] });
  assert.equal(noWeek, 'Points by source · this week +0 pts\nDaily set +0 pts (0%) · today +10 · this month +50\ntoday +10 pts · this month +50 pts');
  const log = { '2026-11-30': { searches: 999 }, '2026-12-01': { searches: 100 }, '2026-12-25': { searches: 50, dailySet: 10 } };
  const fromLog = lib.sourcesText(statsLib({ readSrcLog: () => log }).pointsBySource(new Date(2026, 11, 25, 15, 0, 0).getTime()));
  assert.equal(fromLog, 'Points by source · this week +60 pts\nSearches +50 pts (83%) · today +50 · this month +150\nDaily set +10 pts (17%) · today +10 · this month +10\ntoday +60 pts · this month +160 pts');
});

test('3.47.0: the panel source card adds the copy sources button and the copied line', () => {
  assert.match(source, /const srcSay = el\('span', \{ class: 'src-say', role: 'status', 'aria-live': 'polite', text: '' \}\);/);
  assert.match(source, /const srcCopy = el\('button', \{ class: 'src-copy', type: 'button', text: 'copy sources', title: 'Copy the points by source', 'aria-label': 'Copy the points by source', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); copySources\(\); \} \} \}\);/);
  assert.match(source, /srcList, el\('div', \{ class: 'src-footrow' \}, srcFoot, srcCopy, srcSay\)\);/);
  assert.match(source, /function copySources\(\) \{/);
  assert.match(source, /const text = sourcesText\(pointsBySource\(Date\.now\(\)\)\);/);
  assert.match(source, /if \(refs\.srcSay\) refs\.srcSay\.textContent = ok \? 'copied' : 'copy failed';/);
  assert.match(source, /sourcesSayTimer = setTimeout\(function \(\) \{ sourcesSayTimer = 0; if \(refs\.srcSay\) refs\.srcSay\.textContent = ''; \}, 1900\);/);
  assert.match(source, /refs\.srcSay = srcSay;\n\s*refs\.srcCopy = srcCopy;/);
  assert.match(source, /'\.src-footrow\{[^']*\}',/);
  assert.match(source, /'\.src-copy\{[^']*\}',/);
  assert.match(source, /'\.src-copy:hover\{[^']*\}',/);
  assert.match(source, /'\.src-say\{[^']*\}',/);
  const css = source.slice(source.indexOf("'.agentcard{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css.slice(0, css.indexOf("].join('\\n')"))), false, 'the panel CSS has no hex colors');
});

test('3.47.0: the popup source card adds the copy sources button and the copied line', () => {
  const html = ext('popup.html');
  const js = ext('popup.js');
  const css = ext('popup.css');
  assert.match(html, /<div class="sources-footrow"><div class="sources-foot" id="sourcesFoot"><\/div><button class="sources-copy" id="sourcesCopy" type="button">copy sources<\/button><span class="sources-say" id="sourcesSay" role="status" aria-live="polite"><\/span><\/div>/);
  assert.match(js, /function sourcesCopyText\(so\) \{/);
  assert.match(js, /\$\('sourcesCopy'\)\.addEventListener\('click', async function \(\) \{/);
  assert.match(js, /const sr = status && status\.sources \? status\.sources : null;/);
  assert.match(js, /const text = sr \? sourcesCopyText\(sr\) : '';/);
  assert.match(js, /await navigator\.clipboard\.writeText\(text\); ok = true;/);
  assert.match(js, /ta\.value = text;/);
  assert.match(js, /ok = !!document\.execCommand\('copy'\);/);
  assert.match(js, /btn\.textContent = ok \? 'copied ✓' : 'copy failed';/);
  assert.match(js, /if \(say\) say\.textContent = ok \? 'sources copied' : 'copy failed';/);
  assert.match(js, /setTimeout\(function \(\) \{ btn\.textContent = 'copy sources'; if \(say\) say\.textContent = ''; \}, 1800\);/);
  assert.match(css, /\.sources-footrow \{ display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 5px; \}/);
  assert.match(css, /\.sources-footrow \.sources-foot \{ margin-top: 0; \}/);
  assert.match(css, /\.sources-copy \{/);
  assert.match(css, /\.sources-copy:hover \{/);
  assert.match(css, /\.sources-copy:focus-visible \{/);
  assert.match(css, /\.sources-say \{/);
  const fmt = (n) => (n == null || !Number.isFinite(Number(n)) ? '–' : Number(n).toLocaleString('en-US'));
  const fn = popupFn('sourcesCopyText', 'function isBingUrl(u) {', [{ name: 'fmt', val: fmt }]);
  assert.equal(fn(null), '');
  assert.equal(fn({ on: false, list: [] }), '');
  assert.equal(fn({ on: true, week: 840, today: 120, month: 1680, list: [{ label: 'Searches', today: 100, week: 700, month: 1400 }], top: [{ label: 'Searches', today: 100, week: 700, month: 1400 }] }),
    'Points by source · this week +840 pts\nSearches +700 pts (83%) · today +100 · this month +1,400\ntoday +120 pts · this month +1,680 pts');
});

test('3.47.0: the popup says 1 day, 2 h and 1 day ago', () => {
  const js = ext('popup.js');
  const now = 1798300000000;
  const ago = popupFn('agoText', 'function fmt(n) {', [{ name: 'Date', val: { now: () => now } }]);
  assert.equal(ago(0), '');
  assert.equal(ago(now - 30 * 1000), 'just now');
  assert.equal(ago(now - 5 * 60 * 1000), '5 min ago');
  assert.equal(ago(now - 5 * 3600 * 1000), '5 h ago');
  assert.equal(ago(now - 30 * 3600 * 1000), '1 day ago');
  assert.equal(ago(now - 72 * 3600 * 1000), '3 days ago');
  const saved = popupFn('savedMinText', 'let weekCopyFlashUntil = 0;');
  assert.equal(saved(0), '0 s');
  assert.equal(saved(45), '45 s');
  assert.equal(saved(60), '1 min');
  assert.equal(saved(3600), '1 h');
  assert.equal(saved(5400), '1 h 30 min');
  assert.equal(saved(7200), '2 h');
  assert.match(js, /if \(h < 24\) return h \+ ' h ago';/);
  assert.match(js, /const d = Math\.round\(h \/ 24\);\n  return d \+ \(d === 1 \? ' day ago' : ' days ago'\);/);
  assert.match(js, /return h \+ ' h' \+ \(r \? ' ' \+ r \+ ' min' : ''\);/);
  assert.match(js, /\(Number\(st\.streak\) === 1 \? ' day' : ' days'\) : '–'\) \+ ' · ' \+ \(st\.points != null \? fmt\(st\.points\) \+ ' pts total' : '–'\);/);
  assert.match(js, /\$\('copyday'\)\.addEventListener\('click', async function \(\) \{\n  const st = status \|\| \{\};\n  let text = 'today '/);
  assert.match(js, /if \(!ok\) \{\n      try \{\n        const ta = document\.createElement\('textarea'\);\n        ta\.value = text;/);
  assert.match(js, /this\.textContent = ok \? 'copied ✓' : 'copy failed';\n  setTimeout\(\(\) => \{ this\.textContent = 'copy today'; \}, 1800\);/);
});

test('3.47.0: the hook payload, the storage and the exports add goalMile, goalMilestone and sourcesText', () => {
  assert.match(source, /goalMile: '',\s+\/\/ 3\.47\.0: the goal milestone already noted/);
  assert.match(source, /out\.goalMile = s && typeof s === 'object' && typeof s\.goalMile === 'string' \? s\.goalMile\.slice\(0, 120\) : '';/);
  assert.match(source, /goalMilestone: goalMilestone/);
  assert.match(source, /sourcesText: sourcesText,/);
  assert.match(source, /\/\/ 3\.47\.0: the points by source card as plain text for the copy button\.\n    function sourcesText\(so\) \{/);
  assert.match(source, /\/\/ 3\.47\.0: one note when the goal passes 25, 50 or 75 percent\.\n    const GOAL_MILESTONES = \[25, 50, 75\];/);
  assert.match(source, /if \(!s\.notify \|\| !reached \|\| reached\.reached \|\| !goal\) return null;/);
  assert.match(source, /return \{ pct: hit, key: key \+ '\|' \+ hit, text: 'Goal ' \+ hit \+ '%: ' \+ title \};/);
  assert.match(ext('popup.js'), /function sourcesCopyText\(so\) \{/);
});

test('3.47.0: the panel goal note shows the milestone once', () => {
  assert.match(source, /\/\/ 3\.47\.0: one note when the goal passes 25, 50 or 75 percent\.\n        const gMile = goalMilestone\(reached, goal, state\);\n        if \(gMile\) \{\n            state\.goalMile = gMile\.key;\n            try \{ save\(\); \} catch \(e\) \{ \/\* optional \*\/ \}\n            try \{ notify\('Rewards Automator', gMile\.text\); \} catch \(e\) \{ \/\* optional \*\/ \}\n        \}/);
  assert.match(source, /const gMile = goalMilestone\(reached, goal, state\);/);
  assert.match(source, /state\.goalMile = gMile\.key;/);
  assert.match(source, /try \{ notify\('Rewards Automator', gMile\.text\); \} catch \(e\) \{ \/\* optional \*\/ \}/);
});

test('3.47.0: the docs cover 3.49.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const features = fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8');
  const changes = fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.47.0.md'), 'utf8');
  assert.match(features, /\*\*Goal milestones, copy sources, small fixes\*\* \(3\.47\.0\)/);
  assert.match(features, /copy sources/);
  assert.match(changes, /## What 3\.49\.0 changes/);
  assert.match(changes, /goalMilestone/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(changelog, /1302 checks \(10 new in `tests\/round3470\.test\.js`\)/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(readme, /The latest round is 3\.49\.0\./);
  assert.match(readme, /1324 checks/);
  assert.match(readme, /metadata 3\.49\.0/);
  assert.match(readme, /copy sources/);
  assert.match(safety, /## Goal milestones, copy sources and small fixes/);
  assert.match(safety, /goalMile/);
  assert.match(agentDoc, /## Goal milestones, copy sources and small fixes \(3\.47\.0\)/);
  assert.match(agentDoc, /goalMilestone/);
  assert.match(research, /# Round 3\.47\.0/);
  assert.match(research, /no new web sources/);
  assert.match(research, /quota/);
  assert.match(research, /25, 50 and 75 percent/);
  assert.match(research, /copy sources/);
});

test('3.47.0: the gates and the package cover 3.49.0', () => {
  const agentGate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  const popupGate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(agentGate, /A\.version === '3\.49\.0'/);
  assert.match(agentGate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
  assert.match(agentGate, /add\('goalMilestone'/);
  assert.match(agentGate, /add\('sourcesCopy'/);
  assert.match(popupGate, /payload\.version === '3\.49\.0'/);
  assert.match(popupGate, /payload\.whatsNew\[0\]\.v === '3\.49\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: header fix, cooldown, context rates, explore'/);
  assert.match(popupGate, /add\('popupSourcesCopy'/);
  assert.match(popupGate, /add\('popupSmallFixes'/);
  assert.match(render, /ra_whatsnew_v1: JSON\.stringify\('3\.49\.0'\)/);
  assert.match(render, /New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes/);
  const ag = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  const pg = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(ag.version, '3.49.0');
  assert.equal(ag.ok, true);
  assert.equal(ag.checks.find((c) => c.name === 'goalMilestone').ok, true);
  assert.equal(ag.checks.find((c) => c.name === 'sourcesCopy').ok, true);
  assert.equal(pg.version, '3.49.0');
  assert.equal(pg.ok, true);
  assert.equal(pg.checks.find((c) => c.name === 'popupSourcesCopy').ok, true);
  assert.equal(pg.checks.find((c) => c.name === 'popupSmallFixes').ok, true);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.49.0 extension zip');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.46.0.zip')), false, 'the old zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  const note = 'New in 3.49.0: ' + whats().map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension carries the same userscript');
});
