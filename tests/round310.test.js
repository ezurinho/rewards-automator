'use strict';

// 3.1.0 checks (no browser, no network):
// 1) the task journal records every task with type, result, points, time, endpoint and error;
// 2) the attribution engine shows what pays most, what fails and why, by hour and by day;
// 3) the agent proposes fixes for failing tasks, better timing and new ways to earn;
// 4) the guardrails refuse anything that touches points, redeem, spend or the account;
// 5) the gate checks the probe, the works rule, the max changes and the Edge gate;
// 6) applying a change bumps the version, records a rollback and rollback restores it;
// 7) the agent round enters max 2 changes, learns the rest and rolls back a change that did not help;
// 8) the agent hooks change the real task paths (runner, daily set, explore, claim, extras, gaps, second pass);
// 9) the second pass runs at the picked hour once a day;
// 10) the AI agent card shows what it learned, the round proposals and the result (panel + popup);
// 11) the extension package is 3.1.0 and the popup shows the AI agent card;
// 12) the Edge gate tool exists, matches AGENT_GATE, and the docs cover 3.1.0.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

const agentConsts = source.slice(source.indexOf('    const JOURNAL_KEY = '), source.indexOf('\n', source.indexOf('    const AGENT_FORBIDDEN = ')) + 1);
const agentSrc = source.slice(source.indexOf('    function journalTypeOf(t) {'), source.indexOf('    // Pure: the last seven local days, oldest first'));

function agentLib(over) {
  const o = over || {};
  const store = o.store || {};
  const deps = Object.assign({
    GM_getValue: (k, d) => (k in store ? store[k] : d),
    GM_setValue: (k, v) => { store[k] = v; },
    readJsonKey: (k, d) => { const v = store[k]; if (v == null || v === '') return d; if (typeof v === 'object') return v; try { const o = JSON.parse(String(v)); return o == null ? d : o; } catch (e) { return d; } },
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

test('3.1.0: the task journal records every task with type, result, points, time, endpoint and error', () => {
  const { fns, store } = agentLib();
  assert.equal(fns.journalTypeOf('daily'), 'daily');
  assert.equal(fns.journalTypeOf('SEARCH'), 'search');
  assert.equal(fns.journalTypeOf('nope'), '');
  assert.equal(fns.journalNote('nope', true, 5, 'x', ''), null, 'unknown types are ignored');
  const ok = fns.journalNote('daily', true, 10, 'reportActivity', '');
  assert.equal(ok.t, 'daily');
  assert.equal(ok.ok, true);
  assert.equal(ok.pts, 10);
  assert.equal(ok.via, 'reportActivity');
  assert.equal(ok.err, '');
  assert.ok(ok.at > 0);
  // the same entry right after is not recorded twice
  const again = fns.journalNote('daily', true, 10, 'reportActivity', '');
  assert.deepEqual(again, ok);
  assert.equal(fns.readJournal().items.length, 1);
  const fail = fns.journalNote('search', false, 5, 'http', 'http-fail');
  assert.equal(fail.ok, false);
  assert.equal(fail.pts, 0, 'a failed task pays 0');
  assert.equal(fail.err, 'http-fail');
  assert.equal(fail.via, 'http');
  assert.equal(fns.readJournal().items.length, 2);
  // the journal keeps the last 400 entries
  const types = ['daily', 'more', 'explore', 'punch', 'quest', 'search', 'claim', 'keep', 'read', 'checkin', 'discovery'];
  for (let i = 0; i < 420; i += 1) fns.journalNote(types[i % types.length], true, 5 + (i % 3), 'http', '');
  const j = fns.readJournal();
  assert.equal(j.items.length, 400);
  assert.ok(store.ra_journal_v1, 'the journal lives in GM storage');
  // every task type has a hook in the real flows
  for (const t of ['daily', 'more', 'explore', 'punch', 'quest', 'search', 'claim', 'keep', 'read', 'checkin', 'discovery']) {
    assert.match(source, new RegExp("journalNote\\('" + t + "', (?:true|false)"), 'the ' + t + ' task writes the journal');
  }
  assert.match(source, /journalNote\('search', true, \(typeof pointsPerSearchOf === 'function' \? pointsPerSearchOf\(stats\) : 5\), why \|\| 'page', '', \{ dur: Date\.now\(\) - \(Number\(p\.at\) \|\| Date\.now\(\)\) \}\)/);
  assert.match(source, /journalNote\('daily', false, 0, 'reportActivity', \(reportActionStale \? 'stale-action' : \(reportActionAnswered \? 'server-false' : 'network'\)\)\)/);
  assert.match(source, /journalNote\('search', false, 0, 'http', 'http-fail'\)/);
  assert.match(source, /journalNote\('search', false, 0, 'page', 'no-credit'\)/);
  assert.match(source, /journalNote\('search', false, 0, 'page', 'captcha'\)/);
  assert.match(source, /journalNote\('claim', false, 0, 'claim-edge', 'not-claimed'\)/);
  assert.match(source, /journalNote\('explore', false, 0, 'page', 'not-credited'\)/);
});

test('3.1.0: the attribution engine shows what pays most, what fails and why, by hour and by day', () => {
  const { fns } = agentLib();
  const items = [
    { at: at(25, 9, 10), t: 'search', ok: true, pts: 5, via: 'http', err: '' },
    { at: at(25, 9, 20), t: 'search', ok: true, pts: 5, via: 'http', err: '' },
    { at: at(24, 10, 0), t: 'search', ok: true, pts: 5, via: 'http', err: '' },
    { at: at(25, 8, 5), t: 'daily', ok: true, pts: 10, via: 'reportActivity', err: '' },
    { at: at(24, 8, 5), t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: at(23, 8, 5), t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: at(25, 18, 10), t: 'more', ok: true, pts: 5, via: 'reportActivity', err: '' },
    { at: at(24, 18, 20), t: 'more', ok: true, pts: 10, via: 'reportActivity', err: '' },
    { at: at(25, 19, 0), t: 'explore', ok: false, pts: 0, via: 'page', err: 'not-credited' },
    { at: at(24, 19, 0), t: 'explore', ok: false, pts: 0, via: 'page', err: 'not-credited' },
    { at: at(25, 7, 0), t: 'claim', ok: true, pts: 423, via: 'claim-cta', err: '' },
    { at: at(25, 18, 30), t: 'punch', ok: true, pts: 15, via: 'reportActivity', err: '' }
  ];
  const att = fns.agentAttribution({ items }, NOW);
  assert.equal(att.total.runs, 12);
  assert.equal(att.total.ok, 8);
  assert.equal(att.total.fail, 4);
  assert.equal(att.total.pts, 478);
  assert.deepEqual(att.top.map((x) => x.t), ['claim', 'search', 'more'], 'the tasks that pay most come first');
  assert.equal(att.top[0].pts, 423);
  assert.equal(att.top[1].avg, 5);
  const search = att.types.find((x) => x.t === 'search');
  assert.equal(search.runs, 3);
  assert.equal(search.okRate, 100);
  assert.equal(search.avg, 5);
  assert.equal(search.lastOk, true);
  const daily = att.types.find((x) => x.t === 'daily');
  assert.equal(daily.fail, 2);
  assert.equal(daily.okRate, 33);
  assert.equal(daily.topErr, 'stale-action');
  assert.equal(daily.errs[0].why, 'the server action id was old');
  assert.deepEqual(att.failing.map((x) => x.t), ['explore', 'daily'], 'the failing tasks come first');
  assert.equal(att.failing[0].err, 'not-credited');
  assert.equal(att.failing[0].why, 'the card did not credit');
  assert.equal(att.failing[1].why, 'the server action id was old');
  assert.equal(att.byHour.length, 24);
  assert.equal(att.byHour[7].pts, 423);
  assert.equal(att.byHour[18].pts, 30);
  assert.deepEqual(att.bestHours.map((x) => x.h), [7, 18, 8], 'the best hours by points');
  assert.deepEqual(att.byDay.map((x) => x.day), ['2026-12-23', '2026-12-24', '2026-12-25']);
  assert.equal(att.byDay[2].pts, 463);
  assert.equal(att.byDay[1].pts, 15);
  assert.deepEqual(att.bestDays.map((x) => x.day), ['2026-12-25', '2026-12-24'], 'the best days by points');
  const empty = fns.agentAttribution({ items: [] }, NOW);
  assert.equal(empty.total.runs, 0);
  assert.deepEqual(empty.top, []);
  assert.deepEqual(empty.failing, []);
});

test('3.1.0: the agent proposes fixes for failing tasks, better timing and new ways to earn', () => {
  const { fns } = agentLib();
  const round = (items, state, stats, mem, cfg) => fns.agentRound({ journal: { items }, state: state || { minMs: 45000, maxMs: 150000 }, stats: stats || {}, mem: mem || { learned: [], applied: [] }, cfg: cfg || fns.agentCfgDefault(), now: NOW });
  const ids = (r) => r.proposals.map((p) => p.id);
  // search: the HTTP request failed twice -> the hidden frame
  let r = round([{ at: NOW - 3600000, t: 'search', ok: false, pts: 0, via: 'http', err: 'http-fail' }, { at: NOW - 7200000, t: 'search', ok: false, pts: 0, via: 'http', err: 'http-fail' }]);
  assert.deepEqual(ids(r), ['fix:search:frame']);
  assert.equal(r.proposals[0].kind, 'fix');
  assert.equal(r.proposals[0].change.key, 'via.search');
  assert.equal(r.proposals[0].change.to, 'frame');
  assert.match(r.proposals[0].why, /Search failed 2 of 2 times: the search request failed\./);
  // daily: the server action id was old -> the page cards
  r = round([{ at: NOW - 3600000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' }, { at: NOW - 7200000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' }]);
  assert.deepEqual(ids(r), ['fix:daily:dom']);
  assert.equal(r.proposals[0].change.to, 'dom');
  // more: the server action failed -> the flyout report
  r = round([{ at: NOW - 3600000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' }, { at: NOW - 7200000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' }]);
  assert.deepEqual(ids(r), ['fix:more:flyout']);
  assert.equal(r.proposals[0].change.to, 'flyout');
  // explore: the background report did not credit -> the search page
  r = round([{ at: NOW - 3600000, t: 'explore', ok: false, pts: 0, via: 'flyout', err: 'not-credited' }, { at: NOW - 7200000, t: 'explore', ok: false, pts: 0, via: 'flyout', err: 'not-credited' }]);
  assert.deepEqual(ids(r), ['fix:explore:page']);
  assert.equal(r.proposals[0].change.to, 'page');
  // claim: the button did not credit -> the server claim
  r = round([{ at: NOW - 3600000, t: 'claim', ok: false, pts: 0, via: 'claim-cta', err: 'not-claimed' }, { at: NOW - 7200000, t: 'claim', ok: false, pts: 0, via: 'claim-cta', err: 'not-claimed' }]);
  assert.deepEqual(ids(r), ['fix:claim:edge']);
  assert.equal(r.proposals[0].change.to, 'edge');
  // punch card: the server said no twice -> slow the reports down
  r = round([{ at: NOW - 3600000, t: 'punch', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' }, { at: NOW - 7200000, t: 'punch', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' }]);
  assert.deepEqual(ids(r), ['fix:gap:slow']);
  assert.equal(r.proposals[0].change.key, 'gap');
  assert.equal(r.proposals[0].change.to, 2500);
  // one failure is not enough for a fix
  r = round([{ at: NOW - 3600000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' }]);
  assert.deepEqual(ids(r), []);
  // timing: searches that did not count twice -> wait longer
  r = round([{ at: NOW - 3600000, t: 'search', ok: false, pts: 0, via: 'page', err: 'no-credit' }, { at: NOW - 7200000, t: 'search', ok: false, pts: 0, via: 'page', err: 'no-credit' }]);
  assert.deepEqual(ids(r), ['timing:widen']);
  assert.equal(r.proposals[0].kind, 'timing');
  assert.deepEqual(r.proposals[0].change.from, { minMs: 45000, maxMs: 150000 });
  assert.deepEqual(r.proposals[0].change.to, { minMs: 60000, maxMs: 180000 });
  // a captcha counts too
  r = round([{ at: NOW - 3600000, t: 'search', ok: false, pts: 0, via: 'page', err: 'captcha' }, { at: NOW - 7200000, t: 'search', ok: false, pts: 0, via: 'page', err: 'captcha' }]);
  assert.deepEqual(ids(r), ['timing:widen']);
  // the widened gap goes back to normal after 5 clean searches
  r = round([{ at: NOW - 3600000, t: 'search', ok: true, pts: 5, via: 'http', err: '' }, { at: NOW - 7200000, t: 'search', ok: true, pts: 5, via: 'http', err: '' }, { at: NOW - 10800000, t: 'search', ok: true, pts: 5, via: 'http', err: '' }, { at: NOW - 14400000, t: 'search', ok: true, pts: 5, via: 'http', err: '' }, { at: NOW - 18000000, t: 'search', ok: true, pts: 5, via: 'http', err: '' }], { minMs: 60000, maxMs: 180000 }, {}, { learned: [], applied: [{ id: 'timing:widen' }] });
  assert.deepEqual(ids(r), ['timing:reset']);
  assert.deepEqual(r.proposals[0].change.to, { minMs: 45000, maxMs: 150000 });
  // earn: open Keep earning cards -> claim them in the daily pass
  r = round([{ at: NOW - 3600000, t: 'search', ok: true, pts: 5, via: 'http', err: '' }], null, { moreOffers: [{ offerId: 'a', points: 15, complete: false }, { offerId: 'b', points: 10, complete: true }] });
  assert.deepEqual(ids(r), ['earn:keep']);
  assert.equal(r.proposals[0].kind, 'earn');
  assert.equal(r.proposals[0].change.key, 'earn.keep');
  assert.equal(r.proposals[0].change.to, true);
  assert.match(r.proposals[0].why, /Keep earning cards pay 15 pts/);
  // earn: extra tasks paid in the afternoon on two days -> a second pass at that hour
  r = round([
    { at: at(24, 18, 10), t: 'more', ok: true, pts: 10, via: 'reportActivity', err: '' },
    { at: at(23, 18, 20), t: 'explore', ok: true, pts: 10, via: 'flyout', err: '' },
    { at: at(22, 9, 0), t: 'search', ok: true, pts: 5, via: 'http', err: '' }
  ]);
  assert.deepEqual(ids(r), ['earn:secondpass']);
  assert.equal(r.proposals[0].change.key, 'earn.secondPass');
  assert.equal(r.proposals[0].change.to, 18);
  assert.match(r.proposals[0].title, /second pass at 18:00/);
  // learned and applied proposals are not proposed again
  r = round([{ at: NOW - 3600000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' }, { at: NOW - 7200000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' }], null, {}, { learned: [{ id: 'fix:daily:dom' }], applied: [] });
  assert.deepEqual(ids(r), []);
  r = round([{ at: NOW - 3600000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' }, { at: NOW - 7200000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' }], null, {}, { learned: [], applied: [{ id: 'fix:daily:dom' }] });
  assert.deepEqual(ids(r), []);
  // the current path is never proposed again: the other path is proposed instead
  r = round([{ at: NOW - 3600000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' }, { at: NOW - 7200000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' }], null, {}, { learned: [], applied: [] }, Object.assign(fns.agentCfgDefault(), { via: { daily: 'dom' } }));
  assert.deepEqual(ids(r), ['fix:daily:rsc']);
  // at most 4 proposals in one round
  r = round([
    { at: NOW - 3600000, t: 'search', ok: false, pts: 0, via: 'http', err: 'http-fail' }, { at: NOW - 7200000, t: 'search', ok: false, pts: 0, via: 'http', err: 'http-fail' },
    { at: NOW - 3600000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' }, { at: NOW - 7200000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: NOW - 3600000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' }, { at: NOW - 7200000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' },
    { at: NOW - 3600000, t: 'explore', ok: false, pts: 0, via: 'flyout', err: 'not-credited' }, { at: NOW - 7200000, t: 'explore', ok: false, pts: 0, via: 'flyout', err: 'not-credited' },
    { at: NOW - 3600000, t: 'claim', ok: false, pts: 0, via: 'claim-cta', err: 'not-claimed' }, { at: NOW - 7200000, t: 'claim', ok: false, pts: 0, via: 'claim-cta', err: 'not-claimed' }
  ]);
  assert.equal(r.proposals.length, 4);
});

test('3.1.0: the guardrails refuse anything that touches points, redeem, spend or the account', () => {
  const { fns } = agentLib();
  const p = (key, to, kind) => ({ id: 'x:' + key, kind: kind || 'fix', change: { key: key, from: '', to: to } });
  for (const key of ['redeem', 'spend', 'points', 'balance', 'account', 'password', 'email', 'suspend', 'captcha', 'daySearches', 'autoDaily', 'autoPaused', 'minDelay', 'safeMode']) {
    const g = fns.agentGuard(p(key, true));
    assert.equal(g.ok, false, key + ' is refused');
    assert.match(g.why, /guard: the agent never touches points, redeem, spend or the account/);
  }
  assert.equal(fns.agentGuard(p('unknown.key', 1)).ok, false);
  assert.equal(fns.agentGuard(p('via.search', 'teleport')).ok, false, 'only the known search paths');
  assert.equal(fns.agentGuard(p('via.search', 'frame')).ok, true);
  assert.equal(fns.agentGuard(p('via.daily', 'dom')).ok, true);
  assert.equal(fns.agentGuard(p('via.more', 'flyout')).ok, true);
  assert.equal(fns.agentGuard(p('via.explore', 'page')).ok, true);
  assert.equal(fns.agentGuard(p('via.claim', 'edge')).ok, true);
  assert.equal(fns.agentGuard(p('earn.keep', true, 'earn')).ok, true);
  assert.equal(fns.agentGuard(p('earn.secondPass', 18, 'earn')).ok, true);
  assert.equal(fns.agentGuard(p('earn.secondPass', 24, 'earn')).ok, false);
  assert.equal(fns.agentGuard(p('gap', 2500)).ok, true);
  assert.equal(fns.agentGuard(p('gap', 50)).ok, false);
  // timing stays inside the safe range
  assert.equal(fns.agentGuard(p('timing', { minMs: 45000, maxMs: 150000 }, 'timing')).ok, true);
  assert.equal(fns.agentGuard(p('timing', { minMs: 1000, maxMs: 5000 }, 'timing')).ok, false, 'too fast is refused');
  assert.equal(fns.agentGuard(p('timing', { minMs: 45000, maxMs: 400000 }, 'timing')).ok, false, 'too slow is refused');
  assert.equal(fns.agentGuard(p('timing', { minMs: 60000, maxMs: 70000 }, 'timing')).ok, false, 'max must be at least min + 15 s');
  assert.equal(fns.agentGuard({ id: 'x', kind: 'weird', change: { key: 'via.search', to: 'frame' } }).ok, false);
  assert.equal(fns.agentGuard(null).ok, false);
  // the agent makes no network calls and never calls a redeem or spend path
  assert.doesNotMatch(agentSrc, /GM_xmlhttpRequest|XMLHttpRequest|fetch\(|\.fetch\b/, 'the agent is offline: no network calls');
  assert.doesNotMatch(agentSrc, /\/redeem|redeemCatalog|claimAll|spendPoints|spend\(/i, 'the agent never redeems or spends');
  assert.match(source, /const AGENT_FORBIDDEN = \/redeem\|spend\|points\|balance\|account\|password\|email\|suspend\|captcha\|daySearches\|autoDaily\|autoPaused\|minDelay\|safe\/i;/);
});

test('3.1.0: the gate checks the probe, the works rule, the max changes and the Edge gate', () => {
  const { fns } = agentLib();
  const proposal = (id, kind, key, to, type) => ({ id: id, kind: kind, type: type || '', title: 't', change: { key: key, from: '', to: to } });
  const probe = { canHttp: true, canFrame: true, dailyDom: true, explorePage: true, claimCta: true, claimEdge: true, flyoutMore: true };
  const base = { mem: { learned: [], applied: [] }, entered: 0, probe: probe, attribution: { types: [] } };
  assert.equal(fns.agentGate(proposal('fix:search:frame', 'fix', 'via.search', 'frame', 'search'), base).ok, true);
  // probe: the path must exist right now
  let g = fns.agentGate(proposal('fix:search:frame', 'fix', 'via.search', 'frame', 'search'), Object.assign({}, base, { probe: Object.assign({}, probe, { canFrame: false }) }));
  assert.equal(g.ok, false);
  assert.match(g.why, /probe: the hidden frame is not available/);
  g = fns.agentGate(proposal('fix:daily:dom', 'fix', 'via.daily', 'dom', 'daily'), Object.assign({}, base, { probe: Object.assign({}, probe, { dailyDom: false }) }));
  assert.equal(g.ok, false);
  assert.match(g.why, /probe: no Daily set cards on the page/);
  g = fns.agentGate(proposal('fix:more:flyout', 'fix', 'via.more', 'flyout', 'more'), Object.assign({}, base, { probe: Object.assign({}, probe, { flyoutMore: false }) }));
  assert.equal(g.ok, false);
  g = fns.agentGate(proposal('fix:claim:edge', 'fix', 'via.claim', 'edge', 'claim'), Object.assign({}, base, { probe: Object.assign({}, probe, { claimEdge: false }) }));
  assert.equal(g.ok, false);
  g = fns.agentGate(proposal('earn:keep', 'earn', 'earn.keep', true, 'keep'), Object.assign({}, base, { probe: Object.assign({}, probe, { flyoutMore: false }) }));
  assert.equal(g.ok, false);
  // does not break what works: a task that pays and works is left alone
  g = fns.agentGate(proposal('fix:daily:dom', 'fix', 'via.daily', 'dom', 'daily'), Object.assign({}, base, { attribution: { types: [{ t: 'daily', okRate: 90, pts: 30 }] } }));
  assert.equal(g.ok, false);
  assert.match(g.why, /works: this task already works/);
  assert.equal(fns.agentGate(proposal('fix:daily:dom', 'fix', 'via.daily', 'dom', 'daily'), Object.assign({}, base, { attribution: { types: [{ t: 'daily', okRate: 40, pts: 10 }] } })).ok, true);
  // max changes per round
  g = fns.agentGate(proposal('fix:search:frame', 'fix', 'via.search', 'frame', 'search'), Object.assign({}, base, { entered: 2 }));
  assert.equal(g.ok, false);
  assert.match(g.why, /max changes this round/);
  assert.equal(fns.agentGate(proposal('fix:search:frame', 'fix', 'via.search', 'frame', 'search'), Object.assign({}, base, { entered: 1 })).ok, true);
  // learned and applied
  g = fns.agentGate(proposal('fix:search:frame', 'fix', 'via.search', 'frame', 'search'), Object.assign({}, base, { mem: { learned: [{ id: 'fix:search:frame' }], applied: [] } }));
  assert.equal(g.ok, false);
  assert.match(g.why, /learned: this did not work before/);
  g = fns.agentGate(proposal('fix:search:frame', 'fix', 'via.search', 'frame', 'search'), Object.assign({}, base, { mem: { learned: [], applied: [{ id: 'fix:search:frame' }] } }));
  assert.equal(g.ok, false);
  assert.match(g.why, /already in/);
  // the real Edge gate: only the kinds that passed can enter
  assert.match(source, /const AGENT_GATE = \{ edge: '159\.0\.4402\.78', at: '2026-12-25', kinds: \['fix', 'timing', 'earn'\], ok: true \};/);
  const gateSrc = source.match(/const AGENT_GATE = \{[^\n]*\};/)[0];
  const lib2 = agentLib();
  const gateFn = new Function('agentGuard', 'AGENT_MAX_CHANGES', 'var AGENT_GATE = { edge: \'159\', at: \'x\', kinds: [\'fix\'], ok: true };' + '\n' + extractFn('agentGate') + '\nreturn agentGate;')(lib2.fns.agentGuard, 2);
  g = gateFn(proposal('earn:keep', 'earn', 'earn.keep', true, 'keep'), base);
  assert.equal(g.ok, false);
  assert.match(g.why, /not tested in Edge yet/);
});

test('3.1.0: applying a change bumps the version, records a rollback and rollback restores it', () => {
  const state = { minMs: 45000, maxMs: 150000 };
  const { fns, store } = agentLib({ state: state });
  const mem = fns.readAgentMem();
  const cfg = fns.readAgentCfg();
  const timing = { id: 'timing:widen', kind: 'timing', type: 'search', title: 'Searches: wait longer', change: { key: 'timing', from: { minMs: 45000, maxMs: 150000 }, to: { minMs: 60000, maxMs: 180000 } } };
  const ctx = { now: NOW, mem: mem, cfg: cfg, state: state, probe: { canHttp: true, canFrame: true, dailyDom: true, explorePage: true, claimCta: true, claimEdge: true, flyoutMore: true }, attribution: { types: [] }, entered: 0 };
  const r1 = fns.agentApply(timing, ctx);
  assert.equal(r1.ok, true);
  assert.equal(r1.version, 1);
  assert.equal(state.minMs, 60000);
  assert.equal(state.maxMs, 180000);
  assert.equal(fns.readAgentCfg().version, 1);
  assert.equal(fns.readAgentMem().applied.length, 1);
  assert.equal(fns.readAgentMem().history[0].result, 'entered');
  assert.equal(fns.readAgentMem().history[0].from.minMs, 45000);
  // a second change: the search path
  const fix = { id: 'fix:search:frame', kind: 'fix', type: 'search', err: 'http-fail', title: 'Search: use the hidden frame', change: { key: 'via.search', from: 'http', to: 'frame' } };
  const r2 = fns.agentApply(fix, Object.assign({}, ctx, { entered: 1 }));
  assert.equal(r2.ok, true);
  assert.equal(r2.version, 2);
  assert.equal(fns.agentVia('search'), 'frame');
  assert.equal(fns.readAgentCfg().version, 2);
  // rollback the search path: the old value comes back and the change is learned
  const rb = fns.agentRollback(2, { now: NOW + 1000, mem: fns.readAgentMem(), cfg: fns.readAgentCfg(), state: state });
  assert.equal(rb.ok, true);
  assert.equal(rb.version, 3);
  assert.equal(fns.agentVia('search'), 'http');
  assert.equal(fns.readAgentMem().applied.length, 1);
  assert.equal(fns.readAgentMem().learned.some((x) => x.id === 'fix:search:frame' && x.why === 'rolled back'), true);
  assert.equal(fns.readAgentMem().history[1].result, 'rolled');
  // rollback the timing change: the safe values come back
  const rb2 = fns.agentRollback(1, { now: NOW + 2000, mem: fns.readAgentMem(), cfg: fns.readAgentCfg(), state: state });
  assert.equal(rb2.ok, true);
  assert.equal(state.minMs, 45000);
  assert.equal(state.maxMs, 150000);
  assert.equal(fns.readAgentMem().applied.length, 0);
  assert.equal(fns.agentRollback(99, { now: NOW + 3000, mem: fns.readAgentMem(), cfg: fns.readAgentCfg(), state: state }).ok, false);
  // a proposal that fails the gate becomes learned, not applied
  const bad = { id: 'fix:claim:edge', kind: 'fix', type: 'claim', title: 'Claim: use the server action', change: { key: 'via.claim', from: 'cta', to: 'edge' } };
  const r3 = fns.agentApply(bad, Object.assign({}, ctx, { mem: fns.readAgentMem(), cfg: fns.readAgentCfg(), probe: { canHttp: true, canFrame: true, dailyDom: true, explorePage: true, claimCta: true, claimEdge: false, flyoutMore: true } }));
  assert.equal(r3.ok, false);
  assert.equal(r3.learned, true);
  assert.match(r3.why, /probe: the server claim is not available/);
  assert.equal(fns.readAgentMem().learned.some((x) => x.id === 'fix:claim:edge'), true);
  assert.equal(fns.agentVia('claim'), '');
  assert.ok(store.ra_agent_mem_v1 && store.ra_agent_cfg_v1, 'memory and config live in GM storage');
});

test('3.1.0: the agent round enters max 2 changes, learns the rest and rolls back a change that did not help', () => {
  const state = { minMs: 45000, maxMs: 150000, captchaStop: false };
  const stats = { moreOffers: [{ offerId: 'k1', points: 15, complete: false }] };
  const store = {};
  const items = [
    { at: NOW - 3600000, t: 'search', ok: false, pts: 0, via: 'http', err: 'http-fail' },
    { at: NOW - 7200000, t: 'search', ok: false, pts: 0, via: 'http', err: 'http-fail' },
    { at: NOW - 3600000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: NOW - 7200000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: NOW - 3600000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' },
    { at: NOW - 7200000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' }
  ];
  store.ra_journal_v1 = JSON.stringify({ v: 1, items: items });
  const { fns } = agentLib({ store: store, state: state, stats: stats, deps: { dailySetCollect: () => [{ id: 'a' }] } });
  const r = fns.agentRunRound({ now: NOW, force: true });
  assert.equal(r.round, 1);
  assert.equal(r.entered, 2, 'max 2 changes enter in one round');
  assert.equal(r.learned, 2, 'the rest become learned');
  assert.equal(r.proposals.length, 4);
  assert.deepEqual(r.proposals.map((x) => x.result), ['entered', 'entered', 'learned', 'learned']);
  assert.equal(fns.agentVia('search'), 'frame');
  assert.equal(fns.agentVia('daily'), 'dom');
  assert.equal(fns.agentVia('more'), '');
  const mem = fns.readAgentMem();
  assert.equal(mem.round, 1);
  assert.equal(mem.version, 2);
  assert.equal(mem.learned.length, 2);
  assert.equal(mem.last.entered, 2);
  assert.equal(mem.last.learned, 2);
  assert.equal(mem.last.proposals[0].title, 'Search: use the hidden frame');
  // the next round right away waits 6 hours
  assert.equal(fns.agentRunRound({ now: NOW + 1000 }).skipped, 'wait');
  assert.equal(fns.agentRoundDue(NOW + 1000), false);
  assert.equal(fns.agentRoundDue(NOW + 6 * 3600 * 1000 + 1), true);
  // a suspended account never runs a round
  const sus = agentLib({ store: store, state: state, stats: stats, deps: { suspendedNow: () => ({ at: NOW }) } });
  assert.equal(sus.fns.agentRunRound({ now: NOW + 7 * 3600 * 1000, force: true }).skipped, 'suspended');
  assert.equal(sus.fns.agentRoundDue(NOW + 7 * 3600 * 1000), false);
  // a captcha stop never runs a round
  const cap = agentLib({ store: store, state: { captchaStop: true }, stats: stats });
  assert.equal(cap.fns.agentRunRound({ now: NOW + 7 * 3600 * 1000, force: true }).skipped, 'captcha');
  // two days later the search still fails the same way: the change is rolled back
  const later = NOW + 2 * 24 * 3600 * 1000 + 1000;
  store.ra_journal_v1 = JSON.stringify({ v: 1, items: items.map((it) => Object.assign({}, it, { at: it.at + 2 * 24 * 3600 * 1000 })) });
  const r2 = fns.agentRunRound({ now: later, force: true });
  assert.equal(r2.rolled, 2, 'the fixes that did not help are rolled back');
  assert.equal(fns.agentVia('search'), 'http');
  assert.equal(fns.readAgentMem().learned.some((x) => x.id === 'fix:search:frame' && x.why === 'rolled back'), true);
  assert.equal(r2.proposals.some((x) => x.id === 'fix:search:frame'), false, 'a learned fix is not proposed again');
  // the status line for the card
  const st = fns.agentStatus();
  assert.equal(st.round, 2);
  assert.ok(st.version >= 3);
  assert.ok(st.learnedCount >= 3);
  assert.match(st.learnedLine, /^learned: /);
  assert.ok(st.last && Array.isArray(st.last.proposals));
  assert.match(st.result, /in · \d+ learned/);
});

test('3.1.0: the agent hooks change the real task paths', () => {
  // search runner override
  assert.match(source, /const wantRunner = \(typeof agentVia === 'function' \? agentVia\('search'\) : ''\);\n            if \(wantRunner === 'frame' && canFrameSearch\(\)\) \{\n                startFrameRun\(\);/);
  assert.match(source, /if \(wantRunner === 'http' && canHttpSearch\(\)\) \{\n                startHttpRun\(\);/);
  // daily set: the page cards instead of the server action
  assert.match(source, /function maybeCompleteDailySetRsc\(now\) \{\n        const t = now == null \? Date\.now\(\) : now;\n        if \(typeof agentVia === 'function' && agentVia\('daily'\) === 'dom'\) return;/);
  // explore: skip the quiet background path
  assert.match(source, /const viaPage = typeof agentVia === 'function' && agentVia\('explore'\) === 'page';\n        Promise\.resolve\(\)\.then\(function \(\) \{ return viaPage \? \{ ok: false, ig: '' \} : exploreQuietCard\(ex\.current, entry, rep\); \}\)/);
  // claim: one path at a time
  assert.match(source, /function maybeClaimEdge\(now\) \{\n        const t = now == null \? Date\.now\(\) : now;\n        if \(typeof agentVia === 'function' && agentVia\('claim'\) === 'cta'\) return;/);
  assert.match(source, /function maybeClaim\(\) \{\n        if \(typeof suspendedNow === 'function' && suspendedNow\(\)\) return;\n        if \(typeof agentVia === 'function' && agentVia\('claim'\) === 'edge'\) return;/);
  // extras: More activities through the flyout report, Keep earning in the pass
  assert.match(source, /const moreVia = \(typeof agentVia === 'function' \? agentVia\('more'\) : ''\);/);
  assert.match(source, /const morePass = moreVia === 'flyout' && typeof completeFlyoutMoreOffers === 'function'\n                \? completeFlyoutMoreOffers\(true\)\.catch\(function \(\) \{ \/\* optional \*\/ \}\)\n                : completeBonusOffersRsc\(window\)\.catch\(function \(\) \{ \/\* optional \*\/ \}\);/);
  assert.match(source, /\.then\(function \(\) \{ return \(typeof agentEarn === 'function' && agentEarn\('keep'\) && typeof completeFlyoutMoreOffers === 'function'\) \? completeFlyoutMoreOffers\(false\)\.catch\(function \(\) \{ \/\* optional \*\/ \}\) : false; \}\)/);
  // report gaps slow down
  assert.equal((source.match(/setTimeout\(res, \(typeof agentGap === 'function' \? agentGap\(\) : 1200\)\)/g) || []).length, 3, 'the three report loops use the agent gap');
  // boot: the round timer and the second pass check
  assert.match(source, /agentTimer = setInterval\(function \(\) \{\n            if \(typeof agentRoundDue === 'function' && agentRoundDue\(Date\.now\(\)\)\) \{ try \{ agentRunRound\(\{\}\); \} catch \(e\) \{ \/\* optional \*\/ \} \}\n            if \(typeof agentSecondPassDue === 'function' && agentSecondPassDue\(Date\.now\(\)\)\) \{ try \{ agentSecondPass\(\); \} catch \(e\) \{ \/\* optional \*\/ \} \}\n        \}, 60000\);/);
  assert.match(source, /GM_registerMenuCommand\('Run AI agent round now', function \(\) \{ agentRunNow\(\); \}\);/);
  assert.match(source, /agent: \(typeof agentStatus === 'function' \? agentStatus\(\) : null\),/);
  // the probe reads the real page and account
  assert.match(source, /function agentProbe\(\) \{/);
  assert.match(source, /out\.canHttp = typeof canHttpSearch === 'function' && canHttpSearch\(\);/);
  assert.match(source, /out\.flyoutMore = Array\.isArray\(stats\.moreOffers\) && stats\.moreOffers\.some\(function \(o\) \{ return o && !o\.complete && Number\(o\.points\) > 0; \}\);/);
  const probe = agentLib({ deps: { canHttpSearch: () => true, canFrameSearch: () => false, dailySetCollect: () => [{ id: 'a' }], stats: { moreOffers: [{ points: 10, complete: false }] }, EDGE_API: true } }).fns.agentProbe();
  assert.equal(probe.canHttp, true);
  assert.equal(probe.canFrame, false);
  assert.equal(probe.dailyDom, true);
  assert.equal(probe.explorePage, true);
  assert.equal(probe.claimEdge, true);
  assert.equal(probe.flyoutMore, true);
});

test('3.1.0: the second pass runs at the picked hour once a day', () => {
  const state = { captchaStop: false, running: false, dailyOnly: false, workTab: false, paused: '', autoDaily: true, autoPaused: false, secondPassDay: '' };
  const store = { ra_agent_cfg_v1: JSON.stringify({ v: 1, version: 1, via: {}, gapMs: 1200, earn: { keep: false, secondPass: 18 } }) };
  const { fns } = agentLib({ store: store, state: state });
  const at18 = new Date(2026, 11, 25, 18, 5, 0).getTime();
  const at17 = new Date(2026, 11, 25, 17, 5, 0).getTime();
  assert.equal(fns.agentSecondPassDue(at17), false, 'not at the picked hour');
  assert.equal(fns.agentSecondPassDue(at18), true, 'at the picked hour');
  state.secondPassDay = '2026-12-25';
  assert.equal(fns.agentSecondPassDue(at18), false, 'only once a day');
  state.secondPassDay = '';
  state.running = true;
  assert.equal(fns.agentSecondPassDue(at18), false, 'never during a run');
  state.running = false;
  state.autoPaused = true;
  assert.equal(fns.agentSecondPassDue(at18), false, 'never when auto is paused');
  state.autoPaused = false;
  store.ra_agent_cfg_v1 = JSON.stringify({ v: 1, version: 1, via: {}, gapMs: 1200, earn: { keep: false, secondPass: -1 } });
  assert.equal(fns.agentSecondPassDue(at18), false, 'no second pass when the agent did not pick one');
  // running the pass marks the day and resets the throttles
  store.ra_agent_cfg_v1 = JSON.stringify({ v: 1, version: 1, via: {}, gapMs: 1200, earn: { keep: false, secondPass: 18 } });
  const calls = [];
  const lib2 = agentLib({ store: store, state: state, deps: { maybeCompleteDailySetRsc: () => calls.push('daily'), maybeCompleteExtrasRsc: () => calls.push('extras'), maybeDiscovery: () => calls.push('discovery'), maybeClaim: () => calls.push('claim'), maybeClaimEdge: () => calls.push('claimEdge'), maybeExploreQuiet: () => calls.push('explore') } });
  assert.equal(lib2.fns.agentSecondPass(at18), true);
  assert.equal(state.secondPassDay, '2026-12-25');
  assert.deepEqual(calls, ['daily', 'extras', 'discovery', 'claim', 'claimEdge', 'explore']);
  assert.equal(lib2.deps.rscTriedAt, 0);
  assert.equal(lib2.deps.extrasTriedAt, 0);
});

test('3.1.0: the AI agent card shows what it learned, the round proposals and the result', () => {
  assert.match(source, /const agentCard = el\('section', \{ class: 'agentcard', hidden: true, 'aria-label': 'AI agent' \},/);
  assert.match(source, /el\('div', \{ class: 'ag-head' \}, el\('span', \{ class: 'ag-title', text: 'AI agent' \}\), agRound, agRun\),/);
  assert.match(source, /const agRun = el\('button', \{ class: 'ag-run', type: 'button', text: 'run now', title: 'Run an AI agent round now', 'aria-label': 'Run an AI agent round now', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); agentRunNow\(\); \} \} \}\);/);
  assert.match(source, /card\.insertBefore\(agentCard, resetNode\);/);
  assert.match(source, /paintEarnMore\(\);\n        paintAgent\(\);/);
  assert.match(source, /function paintAgent\(\) \{\n        if \(!refs\.agentCard\) return;\n        const st = agentStatus\(\);\n        const show = st\.round > 0 \|\| st\.learnedCount > 0;\n        refs\.agentCard\.hidden = !show;/);
  assert.match(source, /refs\.agRound\.textContent = 'round ' \+ st\.round \+ \(st\.version \? ' · v' \+ st\.version : ''\);/);
  assert.match(source, /refs\.agLearned\.textContent = st\.learnedLine;/);
  assert.match(source, /el\('span', \{ class: 'ag-chip', text: p\.result === 'entered' \? 'in' : 'learned' \}\)/);
  assert.match(source, /refs\.agResult\.textContent = st\.result;/);
  // the card is Advanced only and uses theme tokens only
  assert.match(source, /'\.card\[data-ui="simple"\] \.agentcard\{display:none\}'/);
  assert.match(source, /'\.agentcard\[hidden\]\{display:none\}'/);
  const css = source.slice(source.indexOf("'.agentcard{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css.slice(0, css.indexOf("].join('\\n')"))), false, 'the agent CSS has no hex colors');
  // the popup card
  const html = ext('popup.html');
  assert.match(html, /<section class="agent" id="agent" hidden aria-label="AI agent">/);
  assert.match(html, /<span class="agent-title">AI agent<\/span>/);
  assert.match(html, /<span class="agent-round" id="agentRound">round 0<\/span>/);
  assert.match(html, /<div class="agent-learned" id="agentLearned">–<\/div>/);
  assert.match(html, /<div class="agent-last" id="agentLast">–<\/div>/);
  const popup = ext('popup.js');
  assert.match(popup, /const ag = st && st\.agent \? st\.agent : null;\n  \$\('agent'\)\.hidden = !ag \|\| !ag\.round;/);
  assert.match(popup, /\$\('agentRound'\)\.textContent = 'round ' \+ ag\.round \+ \(ag\.version \? ' · v' \+ ag\.version : ''\);/);
  assert.match(popup, /\$\('agentLearned'\)\.textContent = ag\.learnedLine \|\| '–';/);
  assert.match(popup, /\$\('agentLast'\)\.textContent = ag\.last \? ag\.result \+ ' · ' \+ \(ag\.last\.proposals \|\| \[\]\)\.map\(function \(p\) \{ return p\.title \+ ' \(' \+ p\.result \+ '\)'; \}\)\.join\(' · '\) : 'no round yet';/);
  const css2 = ext('popup.css');
  assert.match(css2, /\.agent \{/);
  assert.match(css2, /\.agent-title \{/);
  assert.match(css2, /\.agent-learned \{/);
  assert.match(css2, /\.agent-last \{/);
});

test('3.1.0: the extension package is 3.1.0 and the popup shows the AI agent card', () => {
  const manifest = JSON.parse(ext('manifest.json'));
  assert.equal(manifest.version, '3.46.0');
  assert.equal(ext('rewards-automator.user.js'), source);
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.46\.0';/);
  assert.match(ext('popup.html'), /v3\.46\.0/);
  assert.match(ext('popup.js'), /let version = '3\.46\.0';/);
  assert.match(ext('update.js'), /let version = '3\.46\.0';/);
  assert.match(source, /\/\/ @version\s+3\.46\.0/);
  assert.match(source, /const VERSION = '3\.46\.0';/);
  assert.match(source, /\{ v: '3\.44\.0', text: 'forecast 7-30, streak alert, points by source, quick tasks' \}/);
});

test('3.1.0: the Edge gate tool exists, matches AGENT_GATE, and the docs cover 3.1.0', () => {
  const tool = fs.readFileSync(path.join(root, 'tools/agent-gate.mjs'), 'utf8');
  assert.match(tool, /msedge\.exe/);
  assert.match(tool, /agent-gate\.json/);
  assert.match(tool, /__RA_AGENT__/);
  assert.match(tool, /agentRound/);
  assert.match(tool, /agentGate/);
  assert.match(tool, /agentApply/);
  assert.match(tool, /agentRollback/);
  assert.match(tool, /159\.0\.4402\.78/);
  const gate = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  assert.equal(gate.ok, true);
  assert.equal(gate.edge, '159.0.4402.78');
  assert.deepEqual(gate.kinds, ['fix', 'timing', 'earn']);
  assert.ok(Array.isArray(gate.checks) && gate.checks.length >= 8);
  assert.equal(gate.checks.every((c) => c.ok === true), true, 'every Edge gate check passed');
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.1.0.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs/AGENT.md'), 'utf8');
  assert.match(readme, /## What 3\.1\.0 changes/);
  assert.match(readme, /AI agent/);
  assert.match(readme, /task journal/);
  assert.match(readme, /docs\/AGENT\.md/);
  assert.match(changelog, /^## 3\.1\.0 - 2026-12-25/m);
  assert.match(changelog, /AI agent/);
  assert.match(doc, /## 1\. Research/);
  assert.match(doc, /## 2\. Design/);
  assert.match(agentDoc, /## The journal/);
  assert.match(agentDoc, /## The attribution engine/);
  assert.match(agentDoc, /## The agent round/);
  assert.match(agentDoc, /## The gate/);
  assert.match(agentDoc, /## Guardrails/);
  assert.match(agentDoc, /## Rollback/);
  assert.match(agentDoc, /## The AI agent card/);
});
