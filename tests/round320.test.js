'use strict';

// 3.2.0 checks (no browser, no network):
// 1) the appeal helper: steps, text, copy button, support link (panel + popup);
// 2) the appeal text matches docs/APPEAL.md word for word;
// 3) the attribution engine adds byVia, byWeekday, trend, lost, recovered and insights;
// 4) reverse fixes (daily/more/explore) and the gap reset are proposed and gated;
// 5) the journal stores dur and note, and the search hook passes the real duration;
// 6) the AI agent card and the popup show the insight line;
// 7) the popup polish: rail, meta line, color scheme, focus rings, reduced motion;
// 8) the agent round still enters max 2 changes with the new proposals;
// 9) the agent status adds insightLine, insights, trend and lost;
// 10) the panel appeal card shows in Simple and Advanced and hides when the account is back;
// 11) the extension package is 3.2.0 and the popup has the appeal helper;
// 12) the docs cover 3.2.0 (README, CHANGELOG, SAFETY, research, AGENT);
// 13) the Edge gate tool covers the new agent checks and the appeal card;
// 14) the appeal copy uses the clipboard with a fallback and gives feedback.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

const agentConsts = source.slice(source.indexOf('    const JOURNAL_KEY = '), source.indexOf('\n', source.indexOf('    const AGENT_FORBIDDEN = ')) + 1);
const agentSrc = source.slice(source.indexOf('    function journalTypeOf(t) {'), source.indexOf('    // Pure: the last seven local days, oldest first'));

function agentLib(over) {
  const o = over || {};
  const store = o.store || {};
  const deps = Object.assign({
    GM_getValue: (k, d) => (k in store ? store[k] : d),
    GM_setValue: (k, v) => { store[k] = v; },
    readJsonKey: (k, d) => { const v = store[k]; if (v == null || v === '') return d; if (typeof v === 'object') return v; try { const o2 = JSON.parse(String(v)); return o2 == null ? d : o2; } catch (e) { return d; } },
    writeJsonKey: (k, v) => { store[k] = JSON.stringify(v); },
    render: () => {},
    save: () => {},
    state: o.state || {},
    stats: o.stats || {},
    suspendedNow: () => null,
    dailyDayKey: () => '2026-12-25',
    flashStatus: () => {},
    agentSig: '',
    rscTriedAt: 0,
    extrasTriedAt: 0,
    discoveryTriedAt: 0,
    claimTriedAt: 0,
    claimEdgeAt: 0,
    canHttpSearch: () => true,
    canFrameSearch: () => true,
    dailySetCollect: () => [],
    rscDailyCards: () => [],
    rewardsApiMode: () => true,
    location: { pathname: '/' },
    claimCards: () => [],
    claimCtaNodes: () => [],
    EDGE_API: false,
    postClaimServerAction: () => Promise.resolve({ ok: true }),
    document: {},
    maybeCompleteDailySetRsc: () => {},
    maybeCompleteExtrasRsc: () => {},
    maybeDiscovery: () => {},
    maybeClaim: () => {},
    maybeClaimEdge: () => {},
    maybeExploreQuiet: () => {},
    onDashboardPage: () => true,
    runDailyNow: () => true,
  }, o.deps || {});
  const names = Object.keys(deps);
  const body = agentConsts + '\n' + agentSrc + '\nreturn { journalTypeOf, readJournal, writeJournal, journalNote, agentDayKey, agentAttribution, agentCfgDefault, readAgentCfg, writeAgentCfg, agentVia, agentEarn, agentGap, readAgentMem, writeAgentMem, agentGuard, agentGate, agentRound, agentApply, agentRollback, agentProbe, agentRunRound, agentRoundDue, agentStatus, agentRunNow, agentSecondPassDue, agentSecondPass };';
  const fns = new Function(...names, body)(...names.map((n) => deps[n]));
  return { fns, store, deps };
}

const at = (day, hour, min) => new Date(2026, 11, day, hour, min || 0, 0).getTime();
const NOW = at(25, 20, 0);
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

const appealSrc = source.slice(source.indexOf('    const APPEAL_TEXT = ['), source.indexOf("].join('\\n');", source.indexOf('    const APPEAL_TEXT = [')) + "].join('\\n');".length);
const APPEAL_TEXT = new Function(appealSrc + '\nreturn APPEAL_TEXT;')();
const popupSrc = ext('popup.js');
const popupAppealSrc = popupSrc.slice(popupSrc.indexOf('const APPEAL_TEXT = ['), popupSrc.indexOf("].join('\\n');", popupSrc.indexOf('const APPEAL_TEXT = [')) + "].join('\\n');".length);
const POPUP_APPEAL_TEXT = new Function(popupAppealSrc + '\nreturn APPEAL_TEXT;')();

test('3.2.0: the appeal helper has the steps, the text, the copy button and the support link (panel + popup)', () => {
  assert.match(source, /const APPEAL_URL = 'https:\/\/rewards\.bing\.com\/support';/);
  assert.match(source, /const APPEAL_STEPS = \[\n        'Open the support page and sign in with the suspended account\.',\n        'Pick the Rewards account topic \(Account suspended\)\.',\n        'Paste the text below, fill the date, points and streak, then send\.',\n        'Keep the confirmation number\. Support answers by email in a few days\.'\n    \];/);
  assert.match(APPEAL_TEXT, /^Hello Microsoft Rewards Support,/);
  assert.match(APPEAL_TEXT, /I used a browser script that did Bing searches/);
  assert.match(APPEAL_TEXT, /\[DATE\]/);
  assert.match(APPEAL_TEXT, /\[POINTS\]/);
  assert.match(APPEAL_TEXT, /\[DAYS\]/);
  assert.match(APPEAL_TEXT, /\[YOUR NAME\]/);
  assert.match(APPEAL_TEXT, /\[THE EMAIL OF THE ACCOUNT\]/);
  // panel card
  assert.match(source, /const appealCard = el\('section', \{ class: 'appealcard', hidden: true, 'aria-label': 'Appeal helper' \},/);
  assert.match(source, /el\('div', \{ class: 'ap-head' \}, el\('span', \{ class: 'ap-title', text: 'Appeal helper' \}\), apCopy, apSay\),/);
  assert.match(source, /const apCopy = el\('button', \{ class: 'ap-copy', type: 'button', text: 'copy appeal text', title: 'Copy the appeal text', 'aria-label': 'Copy the appeal text', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); copyAppeal\(\); \} \} \}\);/);
  assert.match(source, /const apSteps = el\('ol', \{ class: 'ap-steps' \}, APPEAL_STEPS\.map\(function \(st\) \{ return el\('li', \{ text: st \}\); \}\)\);/);
  assert.match(source, /el\('pre', \{ class: 'ap-text', text: APPEAL_TEXT \}\),/);
  assert.match(source, /el\('a', \{ class: 'ap-link', href: APPEAL_URL, target: '_blank', rel: 'noopener', text: 'open support page →' \}\)/);
  assert.match(source, /card\.insertBefore\(appealCard, signinWarn\);/);
  assert.match(source, /if \(refs\.appealCard\) refs\.appealCard\.hidden = !suspNow;/);
  assert.match(source, /appealCard: appealCard, apSay: apSay,/);
  // popup
  const html = ext('popup.html');
  assert.match(html, /<section class="appeal" id="appeal" hidden aria-label="Appeal helper">/);
  assert.match(html, /<span class="appeal-title">Appeal helper<\/span><button class="appeal-copy" id="appealCopy" type="button">copy appeal text<\/button>/);
  assert.match(html, /<ol class="appeal-steps" id="appealSteps"><\/ol>/);
  assert.match(html, /<a class="appeal-link" href="https:\/\/rewards\.bing\.com\/support" target="_blank" rel="noopener">open support page →<\/a>/);
  assert.match(popupSrc, /\$\('appeal'\)\.hidden = !suspended;/);
  assert.match(popupSrc, /const APPEAL_STEPS = \[\n  'Open the support page and sign in with the suspended account\.',/);
  assert.match(popupSrc, /APPEAL_STEPS\.forEach\(function \(s\) \{ const li = document\.createElement\('li'\); li\.textContent = s; box\.appendChild\(li\); \}\);/);
  const css = ext('popup.css');
  assert.match(css, /\.appeal \{/);
  assert.match(css, /\.appeal-copy \{/);
  assert.match(css, /\.appeal-steps \{/);
  assert.match(css, /\.appeal-link \{/);
});

test('3.2.0: the appeal text matches docs/APPEAL.md word for word', () => {
  const appeal = fs.readFileSync(path.join(root, 'docs/APPEAL.md'), 'utf8');
  const start = appeal.indexOf('## Appeal text');
  const block = appeal.slice(appeal.indexOf('```text', start) + 7, appeal.indexOf('```', appeal.indexOf('```text', start) + 7));
  assert.equal(norm(APPEAL_TEXT), norm(block), 'the panel appeal text is the docs text');
  assert.equal(norm(POPUP_APPEAL_TEXT), norm(APPEAL_TEXT), 'the popup appeal text is the same text');
});

test('3.2.0: the attribution engine adds by endpoint, weekday, trend, lost points, recovery and insights', () => {
  const { fns } = agentLib();
  const items = [
    { at: at(17, 10, 0), t: 'search', ok: true, pts: 400, via: 'http', err: '' },
    { at: at(23, 10, 0), t: 'search', ok: true, pts: 5, via: 'http', err: '' },
    { at: at(23, 11, 0), t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: at(24, 10, 0), t: 'search', ok: true, pts: 5, via: 'http', err: '' },
    { at: at(24, 10, 5), t: 'search', ok: true, pts: 5, via: 'http', err: '' },
    { at: at(24, 11, 0), t: 'daily', ok: true, pts: 10, via: 'reportActivity', err: '' },
    { at: at(25, 9, 0), t: 'search', ok: false, pts: 0, via: 'http', err: 'http-fail' },
    { at: at(25, 9, 10), t: 'search', ok: true, pts: 5, via: 'frame', err: '' },
    { at: at(25, 9, 20), t: 'search', ok: true, pts: 5, via: 'frame', err: '' },
    { at: at(25, 10, 0), t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: at(25, 10, 5), t: 'daily', ok: true, pts: 10, via: 'dom', err: '' },
    { at: at(25, 12, 0), t: 'claim', ok: true, pts: 423, via: 'claim-cta', err: '' }
  ];
  const att = fns.agentAttribution({ items }, NOW);
  // by endpoint or selector
  assert.ok(Array.isArray(att.byVia) && att.byVia.length === 5);
  assert.equal(att.byVia[0].via, 'frame');
  assert.equal(att.byVia[0].okRate, 100);
  assert.equal(att.byVia[0].runs, 2);
  const http = att.byVia.find((v) => v.via === 'http');
  assert.equal(http.runs, 5);
  assert.equal(http.ok, 4);
  assert.equal(http.okRate, 80);
  const report = att.byVia.find((v) => v.via === 'reportActivity');
  assert.equal(report.okRate, 33);
  const search = att.types.find((x) => x.t === 'search');
  assert.equal(search.vias[0].via, 'frame', 'the best path for the task comes first');
  assert.equal(search.vias[1].via, 'http');
  // weekday
  assert.equal(att.byWeekday.length, 7);
  assert.equal(att.byWeekday.reduce((s, x) => s + x.pts, 0), 868);
  assert.ok(att.bestWeekday && att.bestWeekday.pts === 443, 'Friday (Dec 25) pays most');
  assert.equal(att.bestWeekday.label, 'Fri');
  // trend: last 7 days vs the 7 before
  assert.equal(att.trend.last7, 468);
  assert.equal(att.trend.prev7, 400);
  assert.equal(att.trend.deltaPct, 17);
  // lost points: fail * avg (search avg is 425 / 6 = 71, daily avg is 10)
  assert.equal(att.lost.pts, 91);
  assert.equal(att.lost.top.t, 'search');
  assert.equal(att.lost.top.pts, 71);
  // recovery: failed and later worked
  assert.ok(att.recovered.includes('daily'));
  assert.ok(att.recovered.includes('search'));
  assert.equal(att.recovered.includes('claim'), false);
  // insights
  assert.equal(att.insights[0], 'Search pays most: 71 pts a task');
  assert.equal(att.insights[1], 'Daily set fails 2 of 4: the server action id was old');
  assert.equal(att.insights[2], 'frame works 100% (2 runs)');
  assert.equal(att.insights[3], 'points up 17% vs last week');
  assert.equal(att.insights[4], 'best hour: 10:00');
  assert.equal(att.insights[5], 'best day: Fri');
  // empty journal
  const empty = fns.agentAttribution({ items: [] }, NOW);
  assert.deepEqual(empty.insights, []);
  assert.deepEqual(empty.byVia, []);
  assert.equal(empty.bestWeekday, null);
  assert.equal(empty.trend.deltaPct, null);
  assert.equal(empty.lost.pts, 0);
  assert.equal(empty.lost.top, null);
  assert.deepEqual(empty.recovered, []);
});

test('3.2.0: reverse fixes and the gap reset are proposed and gated', () => {
  const { fns } = agentLib();
  const round = (items, state, stats, mem, cfg) => fns.agentRound({ journal: { items }, state: state || { minMs: 45000, maxMs: 150000 }, stats: stats || {}, mem: mem || { learned: [], applied: [] }, cfg: cfg || fns.agentCfgDefault(), now: NOW });
  const ids = (r) => r.proposals.map((p) => p.id);
  const cfgVia = (via, gap) => Object.assign(fns.agentCfgDefault(), { via: via, gapMs: gap || 1200 });
  const fail2 = (t, via, err) => [{ at: NOW - 3600000, t: t, ok: false, pts: 0, via: via, err: err }, { at: NOW - 7200000, t: t, ok: false, pts: 0, via: via, err: err }];
  // daily: the page cards are in and still fail -> the server action again
  let r = round(fail2('daily', 'reportActivity', 'stale-action'), null, {}, null, cfgVia({ daily: 'dom' }));
  assert.deepEqual(ids(r), ['fix:daily:rsc']);
  assert.equal(r.proposals[0].change.key, 'via.daily');
  assert.equal(r.proposals[0].change.from, 'dom');
  assert.equal(r.proposals[0].change.to, 'rsc');
  assert.equal(r.proposals[0].title, 'Daily set: use the server action');
  // more: the flyout report is in and still fails -> the server action again
  r = round(fail2('more', 'reportActivity', 'server-false'), null, {}, null, cfgVia({ more: 'flyout' }));
  assert.deepEqual(ids(r), ['fix:more:rsc']);
  assert.equal(r.proposals[0].change.to, 'rsc');
  // explore: the search page is in and still fails -> the background report again
  r = round(fail2('explore', 'page', 'not-credited'), null, {}, null, cfgVia({ explore: 'page' }));
  assert.deepEqual(ids(r), ['fix:explore:flyout']);
  assert.equal(r.proposals[0].change.to, 'flyout');
  // a learned reverse fix is not proposed again
  r = round(fail2('daily', 'reportActivity', 'stale-action'), null, {}, { learned: [{ id: 'fix:daily:rsc' }], applied: [] }, cfgVia({ daily: 'dom' }));
  assert.deepEqual(ids(r), []);
  // gap reset: 5 clean reports with the slow gap -> back to 1.2 s
  const clean = [
    { at: NOW - 1000000, t: 'daily', ok: true, pts: 10, via: 'reportActivity', err: '' },
    { at: NOW - 2000000, t: 'more', ok: true, pts: 5, via: 'reportActivity', err: '' },
    { at: NOW - 3000000, t: 'punch', ok: true, pts: 15, via: 'reportActivity', err: '' },
    { at: NOW - 4000000, t: 'quest', ok: true, pts: 10, via: 'reportActivity', err: '' },
    { at: NOW - 5000000, t: 'daily', ok: true, pts: 10, via: 'reportActivity', err: '' }
  ];
  r = round(clean, null, {}, null, cfgVia({}, 2500));
  assert.deepEqual(ids(r), ['timing:gap:fast']);
  assert.equal(r.proposals[0].kind, 'timing');
  assert.equal(r.proposals[0].change.key, 'gap');
  assert.equal(r.proposals[0].change.from, 2500);
  assert.equal(r.proposals[0].change.to, 1200);
  assert.equal(r.proposals[0].title, 'Reports: back to the normal gap');
  // one failed report is not enough
  r = round(clean.slice(0, 4).concat([{ at: NOW - 5000000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' }]), null, {}, null, cfgVia({}, 2500));
  assert.deepEqual(ids(r), []);
  // the normal gap is not proposed again
  r = round(clean, null, {}, null, cfgVia({}, 1200));
  assert.deepEqual(ids(r), []);
  // the guard allows the normal gap and the gate lets the timing change in
  assert.equal(fns.agentGuard({ id: 'x', kind: 'timing', change: { key: 'gap', from: 2500, to: 1200 } }).ok, true);
  const probe = { canHttp: true, canFrame: true, dailyDom: true, explorePage: true, claimCta: true, claimEdge: true, flyoutMore: true };
  const gate = fns.agentGate({ id: 'timing:gap:fast', kind: 'timing', type: 'daily', title: 'Reports: back to the normal gap', change: { key: 'gap', from: 2500, to: 1200 } }, { mem: { learned: [], applied: [] }, entered: 0, probe: probe, attribution: { types: [] } });
  assert.equal(gate.ok, true);
  // the reverse fixes pass the gate too
  const g2 = fns.agentGate({ id: 'fix:daily:rsc', kind: 'fix', type: 'daily', title: 'Daily set: use the server action', change: { key: 'via.daily', from: 'dom', to: 'rsc' } }, { mem: { learned: [], applied: [] }, entered: 0, probe: probe, attribution: { types: [] } });
  assert.equal(g2.ok, true);
});

test('3.2.0: the journal stores dur and note, and the search hook passes the real duration', () => {
  const { fns } = agentLib();
  const e = fns.journalNote('search', true, 5, 'http', '', { dur: 1234, note: 'fast  ok' });
  assert.equal(e.dur, 1234);
  assert.equal(e.note, 'fast ok');
  const plain = fns.journalNote('daily', true, 10, 'reportActivity', '');
  assert.equal('dur' in plain, false);
  assert.equal('note' in plain, false);
  const big = fns.journalNote('more', true, 5, 'reportActivity', '', { dur: 99999999 });
  assert.equal(big.dur, 600000, 'the duration is capped at 10 minutes');
  const j = fns.readJournal();
  assert.equal(j.items.length, 3);
  assert.equal(j.items[0].dur, 1234);
  assert.equal(j.items[0].note, 'fast ok');
  assert.match(source, /function journalNote\(type, ok, pts, via, err, extra\) \{/);
  assert.match(source, /if \(dur > 0\) entry\.dur = Math\.min\(600000, dur\);/);
  assert.match(source, /if \(note\) entry\.note = note;/);
  assert.match(source, /journalNote\('search', true, \(typeof pointsPerSearchOf === 'function' \? pointsPerSearchOf\(stats\) : 5\), why \|\| 'page', '', \{ dur: Date\.now\(\) - \(Number\(p\.at\) \|\| Date\.now\(\)\) \}\)/);
});

test('3.2.0: the AI agent card and the popup show the insight line', () => {
  assert.match(source, /const agInsight = el\('div', \{ class: 'ag-insight', text: '' \}\);/);
  assert.match(source, /agLearned, agInsight, agList, agResult\);/);
  assert.match(source, /refs\.agInsight\.textContent = st\.insightLine \|\| '';/);
  assert.match(source, /refs\.agInsight\.hidden = !st\.insightLine;/);
  assert.match(source, /agInsight: agInsight,/);
  assert.match(source, /'\.ag-insight\{font-size:11px;line-height:1\.4;color:var\(--dim\);margin:-2px 0 5px\}'/);
  assert.match(source, /'\.ag-insight\[hidden\]\{display:none\}'/);
  assert.match(source, /const sig = JSON\.stringify\(\[st\.round, st\.version, st\.learnedLine, st\.insightLine, st\.result, st\.last \? st\.last\.proposals : null\]\);/);
  const html = ext('popup.html');
  assert.match(html, /<div class="agent-insight" id="agentInsight">–<\/div>/);
  const popup = ext('popup.js');
  assert.match(popup, /\$\('agentInsight'\)\.textContent = ag\.insightLine \|\| '–';/);
  assert.match(ext('popup.css'), /\.agent-insight \{/);
  // the status payload carries the streak for the popup meta line
  assert.match(source, /streak: stats\.streak != null \? Number\(stats\.streak\) : null,/);
});

test('3.2.0: the popup polish (rail, meta line, color scheme, focus rings, reduced motion)', () => {
  const html = ext('popup.html');
  assert.match(html, /<meta name="color-scheme" content="dark">/);
  assert.match(html, /<div class="rail" id="rail" hidden><span class="rail-fill" id="railFill"><\/span><\/div>/);
  assert.match(html, /<div class="meta" id="meta" hidden><\/div>/);
  const popup = ext('popup.js');
  assert.match(popup, /const todayN = st && st\.today != null \? Number\(st\.today\) : null;/);
  assert.match(popup, /const totalN = todayN != null && leftN != null \? todayN \+ leftN : 0;/);
  assert.match(popup, /const pct = Math\.max\(0, Math\.min\(100, Math\.round\(todayN \/ totalN \* 100\)\)\);/);
  assert.match(popup, /railFill\.style\.width = pct \+ '%';/);
  assert.match(popup, /rail\.title = 'today ' \+ fmt\(todayN\) \+ ' of ' \+ fmt\(totalN\) \+ ' pts';/);
  assert.match(popup, /if \(st && st\.streak != null\) parts\.push\('streak ' \+ fmt\(st\.streak\) \+ \(Number\(st\.streak\) === 1 \? ' day' : ' days'\)\);/);
  assert.match(popup, /if \(st && st\.points != null\) parts\.push\(fmt\(st\.points\) \+ ' pts'\);/);
  assert.match(popup, /meta\.textContent = parts\.join\(' · '\);/);
  const css = ext('popup.css');
  assert.match(css, /color-scheme: dark;/);
  assert.match(css, /\.rail \{/);
  assert.match(css, /\.rail-fill \{/);
  assert.match(css, /\.meta \{/);
  assert.match(css, /\.appeal-copy:focus-visible \{ outline: 2px solid var\(--brass\); outline-offset: 2px; \}/);
  assert.match(css, /\.susp-link:focus-visible, \.appeal-link:focus-visible, \.menu button:focus-visible \{ outline: 2px solid var\(--brass\); outline-offset: 2px; border-radius: 4px; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.pill\[data-state="running"\]::before \{ animation: none; \} \.btn, \.rail-fill \{ transition: none; \} \}/);
});

test('3.2.0: the agent round still enters max 2 changes with the new proposals', () => {
  const state = { minMs: 45000, maxMs: 150000, captchaStop: false };
  const stats = { moreOffers: [{ offerId: 'k1', points: 15, complete: false }] };
  const store = {};
  const items = [
    { at: NOW - 3600000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: NOW - 7200000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: NOW - 3600000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' },
    { at: NOW - 7200000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' },
    { at: NOW - 3600000, t: 'explore', ok: false, pts: 0, via: 'page', err: 'not-credited' },
    { at: NOW - 7200000, t: 'explore', ok: false, pts: 0, via: 'page', err: 'not-credited' },
    { at: NOW - 1000000, t: 'punch', ok: true, pts: 15, via: 'reportActivity', err: '' },
    { at: NOW - 2000000, t: 'punch', ok: true, pts: 15, via: 'reportActivity', err: '' },
    { at: NOW - 3000000, t: 'punch', ok: true, pts: 15, via: 'reportActivity', err: '' },
    { at: NOW - 4000000, t: 'punch', ok: true, pts: 15, via: 'reportActivity', err: '' },
    { at: NOW - 5000000, t: 'punch', ok: true, pts: 15, via: 'reportActivity', err: '' }
  ];
  store.ra_journal_v1 = JSON.stringify({ v: 1, items: items });
  store.ra_agent_cfg_v1 = JSON.stringify({ v: 1, version: 0, via: { daily: 'dom', more: 'flyout', explore: 'page' }, gapMs: 2500, earn: { keep: false, secondPass: -1 } });
  const { fns } = agentLib({ store: store, state: state, stats: stats, deps: { dailySetCollect: () => [{ id: 'a' }] } });
  const r = fns.agentRunRound({ now: NOW, force: true });
  assert.equal(r.round, 1);
  assert.equal(r.entered, 2, 'max 2 changes enter in one round');
  assert.equal(r.learned, 2);
  assert.deepEqual(r.proposals.map((x) => x.id), ['fix:daily:rsc', 'fix:more:rsc', 'fix:explore:flyout', 'timing:gap:fast']);
  assert.deepEqual(r.proposals.map((x) => x.result), ['entered', 'entered', 'learned', 'learned']);
  assert.equal(fns.agentVia('daily'), 'rsc');
  assert.equal(fns.agentVia('more'), 'rsc');
  assert.equal(fns.agentVia('explore'), 'page', 'the learned reverse fix did not enter');
  assert.equal(fns.agentGap(), 2500, 'the gap reset waits for the next round');
  assert.equal(fns.readAgentMem().version, 2);
});

test('3.2.0: the agent status adds the insight line, the trend and the lost points', () => {
  const store = {};
  const items = [
    { at: NOW - 3600000, t: 'search', ok: true, pts: 5, via: 'http', err: '' },
    { at: NOW - 7200000, t: 'search', ok: true, pts: 5, via: 'http', err: '' },
    { at: NOW - 10800000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: NOW - 14400000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: NOW - 18000000, t: 'claim', ok: true, pts: 423, via: 'claim-cta', err: '' }
  ];
  store.ra_journal_v1 = JSON.stringify({ v: 1, items: items });
  store.ra_agent_mem_v1 = JSON.stringify({ v: 1, round: 1, at: NOW, version: 2, attempts: [], learned: [], applied: [], history: [], last: { round: 1, at: NOW, entered: 2, learned: 0, rolled: 0, proposals: [] } });
  const { fns } = agentLib({ store: store });
  const st = fns.agentStatus();
  assert.equal(st.round, 1);
  assert.equal(st.version, 2);
  assert.equal(st.insightLine, 'Claim pays most: 423 pts a task · Daily set fails 2 of 2: the server action id was old · http works 100% (2 runs)');
  assert.equal(st.insights.length, 4);
  assert.equal(st.trend.last7, 433);
  assert.equal(st.trend.prev7, 0);
  assert.equal(st.trend.deltaPct, null);
  assert.equal(st.lost.pts, 0, 'daily has no credited task yet, so no average');
  assert.equal(st.lost.top, null);
  assert.match(st.result, /2 in · 0 learned/);
});

test('3.2.0: the panel appeal card shows in Simple and Advanced and hides when the account is back', () => {
  assert.match(source, /const appealCard = el\('section', \{ class: 'appealcard', hidden: true, 'aria-label': 'Appeal helper' \},/);
  assert.match(source, /card\.insertBefore\(appealCard, signinWarn\);\n        card\.insertBefore\(whatsNew, signinWarn\);/);
  assert.match(source, /if \(refs\.suspBanner\) refs\.suspBanner\.hidden = !suspNow;\n        if \(refs\.cta\) refs\.cta\.hidden = suspNow;\n        if \(refs\.appealCard\) refs\.appealCard\.hidden = !suspNow;/);
  assert.match(source, /'\.appealcard\{margin:8px 14px 0;padding:11px 12px 10px;border-radius:14px;border:1px solid color-mix\(in srgb,var\(--brass\) 34%,var\(--line\)\);background:linear-gradient\(160deg,color-mix\(in srgb,var\(--brass\) 9%,var\(--panel\)\) 0%,var\(--panel\) 60%\)\}'/);
  assert.match(source, /'\.appealcard\[hidden\]\{display:none\}'/);
  assert.match(source, /'\.ap-head\{/);
  assert.match(source, /'\.ap-title\{/);
  assert.match(source, /'\.ap-copy\{/);
  assert.match(source, /'\.ap-say\{/);
  assert.match(source, /'\.ap-steps\{/);
  assert.match(source, /'\.ap-text\{/);
  assert.match(source, /'\.ap-link\{/);
  assert.doesNotMatch(source, /\.card\[data-ui="simple"\] \.appealcard/, 'the appeal helper shows in Simple too');
  const css = source.slice(source.indexOf("'.agentcard{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css.slice(0, css.indexOf("].join('\\n')"))), false, 'the agent and appeal CSS have no hex colors');
});

test('3.2.0: the extension package is 3.2.0 and the popup has the appeal helper', () => {
  const manifest = JSON.parse(ext('manifest.json'));
  assert.equal(manifest.version, '3.46.0');
  assert.equal(ext('rewards-automator.user.js'), source);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.46\.0';/);
  assert.match(ext('popup.html'), /v3\.46\.0/);
  assert.match(ext('popup.js'), /let version = '3\.46\.0';/);
  assert.match(ext('update.js'), /let version = '3\.46\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.46\.0 - Edge extension background/);
  assert.match(source, /\/\/ @version\s+3\.46\.0/);
  assert.match(source, /const VERSION = '3\.46\.0';/);
  assert.match(source, /\{ v: '3\.44\.0', text: 'forecast 7-30, streak alert, points by source, quick tasks' \}/);
});

test('3.2.0: the docs cover 3.2.0 (README, CHANGELOG, SAFETY, research, AGENT)', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs/SAFETY.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.2.0.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs/AGENT.md'), 'utf8');
  assert.match(readme, /## What 3\.2\.0 changes/);
  assert.match(readme, /Appeal helper/);
  assert.match(readme, /copy appeal text/);
  assert.match(readme, /docs\/SAFETY\.md/);
  assert.match(readme, /How to lower the risk/);
  assert.match(readme, /insight line/);
  assert.match(readme, /rewards-automator-extension-3\.46\.0\.zip/);
  assert.match(changelog, /^## 3\.2\.0 - 2026-12-25/m);
  assert.match(changelog, /Appeal helper/);
  assert.match(changelog, /byVia/);
  assert.match(safety, /## What Microsoft says/);
  assert.match(safety, /## What the automator does to stay safe/);
  assert.match(safety, /## How to lower the risk/);
  assert.match(safety, /## Signs of a suspension/);
  assert.match(safety, /## What to do if it happens/);
  assert.match(safety, /## After the account is back/);
  assert.match(safety, /docs\/APPEAL\.md|APPEAL\.md/);
  assert.match(safety, /45 to 150 seconds/);
  assert.match(safety, /30 searches a day/);
  assert.match(safety, /ra_suspended_v1/);
  assert.match(doc, /## 1\. Research/);
  assert.match(doc, /## 2\. Design/);
  assert.match(doc, /APPEAL_TEXT/);
  assert.match(doc, /byVia/);
  assert.match(doc, /timing:gap:fast/);
  assert.match(agentDoc, /byVia/);
  assert.match(agentDoc, /timing:gap:fast/);
  assert.match(agentDoc, /insight line/);
  assert.match(agentDoc, /`dur`/);
});

test('3.2.0: the Edge gate tool covers the new agent checks and the appeal card', () => {
  const tool = fs.readFileSync(path.join(root, 'tools/agent-gate.mjs'), 'utf8');
  assert.match(tool, /agentAttribution/);
  assert.match(tool, /agentGate/);
  assert.match(tool, /agentRound/);
  assert.match(tool, /insights/);
  assert.match(tool, /reverseFix/);
  assert.match(tool, /gapReset/);
  assert.match(tool, /appeal/);
  assert.match(tool, /journalDur/);
  const gate = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  assert.equal(gate.ok, true);
  assert.equal(gate.edge, '159.0.4402.78');
  assert.deepEqual(gate.kinds, ['fix', 'timing', 'earn']);
  assert.ok(Array.isArray(gate.checks) && gate.checks.length >= 17);
  assert.equal(gate.checks.every((c) => c.ok === true), true, 'every Edge gate check passed');
  const names = gate.checks.map((c) => c.name);
  for (const n of ['insights', 'reverseFix', 'gapReset', 'appeal', 'journalDur']) assert.ok(names.includes(n), 'the Edge gate checks ' + n);
});

test('3.2.0: the appeal copy uses the clipboard with a fallback and gives feedback', () => {
  assert.match(source, /function copyAppeal\(\) \{/);
  assert.match(source, /const p = copyText\(APPEAL_TEXT\);/);
  assert.match(source, /if \(refs\.apSay\) refs\.apSay\.textContent = ok \? 'copied' : 'copy failed';/);
  assert.match(source, /appealFlashTimer = setTimeout\(function \(\) \{ appealFlashTimer = 0; if \(refs\.apSay\) refs\.apSay\.textContent = ''; \}, 1900\);/);
  const popup = ext('popup.js');
  assert.match(popup, /try \{ await navigator\.clipboard\.writeText\(APPEAL_TEXT\); ok = true; \} catch \(e\) \{ ok = false; \}/);
  assert.match(popup, /ok = !!document\.execCommand\('copy'\);/);
  assert.match(popup, /btn\.textContent = ok \? 'copied ✓' : 'copy failed';/);
  assert.match(popup, /setTimeout\(function \(\) \{ btn\.textContent = 'copy appeal text'; \}, 1800\);/);
  assert.match(popup, /\$\('appealCopy'\)\.addEventListener\('click', async function \(\) \{/);
});
