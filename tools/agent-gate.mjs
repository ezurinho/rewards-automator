// 3.1.0: the real Edge headless gate for the AI agent.
// It loads the userscript in Edge 159 headless on a local fixture page (offline,
// no live Bing or Rewards calls), runs the agent through window.__RA_AGENT__ and
// checks the journal, the attribution, the round, the gate, the apply, the
// rollback, the learned memory, the second pass and the AI agent card.
// Writes agent-gate.json. The AGENT_GATE constant in the userscript carries the
// Edge version, the date and the kinds that passed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8');
const playwrightPath = process.env.PLAYWRIGHT_PATH || 'playwright';
const { chromium } = require(playwrightPath);
const exe = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/EdgeCore/159.0.4402.78/msedge.exe';
const edgeVer = path.basename(path.dirname(exe));
const outFile = path.join(root, 'agent-gate.json');

const fixture = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Bing</title></head>
<body>
<main>
  <section id="dailyset" aria-label="Daily set">
    <h2>Daily set</h2>
    <a href="/earn/quiz1"><p>Daily poll</p><span class="text-metadata">10</span></a>
    <a href="/earn/quiz2"><p>Warpspeed quiz</p><span class="text-metadata">30</span></a>
  </section>
  <section id="moreactivities" aria-label="More activities">
    <h2>More activities</h2>
    <div class="card">Read to earn <span>10 pts</span></div>
  </section>
  <div id="claimbox"><button type="button">Claim points</button></div>
</main>
</body></html>`;

const init = ({ source }) => {
  // 3.9.0: the gate runs on a fixed clock (Dec 25, 2026, noon local) so the
  // day counts and the dates in the checks never depend on when it runs.
  window.__RA_GATE__ = true;
  let fixedNow = new Date(2026, 11, 25, 12, 0, 0, 0).getTime();
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) { if (args.length === 0) super(fixedNow); else super(...args); }
    static now() { return fixedNow; }
  }
  window.Date = FakeDate;
  window.__raAdvance = (ms) => { fixedNow += Number(ms) || 0; };
  // 3.11.0: hold the slow background timers while the checks run, so a slow
  // machine never pulls the state in the middle of a check.
  const realSetInterval = window.setInterval.bind(window);
  window.__raGateHold = false;
  window.setInterval = function (fn, ms) {
    const args = Array.prototype.slice.call(arguments, 2);
    return realSetInterval(function () { if (!window.__raGateHold) fn.apply(window, args); }, ms);
  };
  const P = 'gm:';
  const get = (k, d) => { try { const v = localStorage.getItem(P + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) {} };
  window.__gmLog = [];
  window.__RA_EXT__ = '3.49.0';
  window.GM_getValue = get;
  window.GM_setValue = set;
  window.GM_deleteValue = (k) => { try { localStorage.removeItem(P + k); } catch (e) {} };
  window.GM_registerMenuCommand = () => {};
  window.GM_notification = () => {};
  window.GM_addStyle = () => {};
  window.GM_openInTab = () => ({ close() {} });
  window.GM_xmlhttpRequest = (o) => {
    const url = String(o.url || '');
    window.__gmLog.push(url);
    let status = 200;
    let text = '{}';
    if (/api\.github\.com/i.test(url)) { status = 404; text = '{}'; }
    else if (/rewards\.bing\.com\/api\/getuserinfo/i.test(url)) { text = JSON.stringify({ activity: { pcs: 0, dcs: 0 }, status: 200 }); }
    else if (/rewards\.bing\.com/i.test(url)) { text = '{}'; }
    else if (/bing\.com\/search/i.test(url)) { text = '<html><body><ol id="b_results"></ol></body></html>'; }
    setTimeout(() => {
      try { if (o.onload) o.onload({ status, responseText: text, response: text, finalUrl: url }); } catch (e) {}
    }, 0);
  };
  const inject = () => {
    if (window.top !== window) return;
    try { const s = document.createElement('script'); s.textContent = source; (document.head || document.documentElement).appendChild(s); } catch (e) { window.__raInjectErr = String(e); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject); else inject();
};

const runChecks = async (source) => {
  const A = window.__RA_AGENT__;
  const out = [];
  const add = (name, ok, detail) => out.push({ name, ok: !!ok, detail: String(detail == null ? '' : detail).slice(0, 1400) });
  const NOW = Date.now();
  const sh = document.querySelector('#ra-host') ? document.querySelector('#ra-host').shadowRoot : null;
  const shown = (n) => !!n && n.getClientRects().length > 0 && getComputedStyle(n).display !== 'none';
  const uiClick = () => { const u = sh && sh.querySelector('.uimode'); if (u) u.click(); };
  const uiOf = () => { const c = sh && sh.querySelector('.card'); return c ? c.getAttribute('data-ui') : ''; };
  if (!A) { add('hook', false, 'window.__RA_AGENT__ is missing'); return { checks: out, info: { injectErr: window.__raInjectErr || null } }; }
  window.__raGateHold = true;

  // 1. hook + gate constant
  add('hook', A.version === '3.49.0' && A.gate && A.gate.ok === true && A.gate.edge === '159.0.4402.78' && A.gate.kinds.join(',') === 'fix,timing,earn',
    JSON.stringify({ version: A.version, gate: A.gate }));

  // 2. the card is hidden before the first round (Advanced)
  if (uiOf() !== 'advanced') uiClick();
  const acBefore = sh && sh.querySelector('.agentcard');
  const hiddenBefore = !!acBefore && !shown(acBefore);
  if (uiOf() !== 'simple') uiClick();
  add('cardHidden', hiddenBefore, JSON.stringify({ ui: uiOf(), hiddenBefore }));

  // 3. the probe reads the real page and account
  A.stats.moreOffers = [{ offerId: 'k1', points: 15, complete: false }];
  const probe = A.agentProbe();
  add('probe', probe.canHttp && probe.canFrame && probe.dailyDom && probe.explorePage && probe.claimCta && probe.claimEdge && probe.flyoutMore, JSON.stringify(probe));

  // 4. the journal
  A.writeMem({ round: 0, at: NOW, version: 0, attempts: [], learned: [], applied: [], history: [], last: null });
  A.writeCfg({ version: 0, via: {}, gapMs: 1200, earn: { keep: false, secondPass: -1 } });
  A.writeJournal({ items: [] });
  const e1 = A.journalNote('daily', true, 10, 'reportActivity', '');
  const e2 = A.journalNote('search', false, 5, 'http', 'http-fail');
  const j = A.readJournal();
  add('journal', e1 && e1.ok === true && e1.pts === 10 && e2 && e2.ok === false && e2.pts === 0 && e2.err === 'http-fail' && j.items.length === 2,
    JSON.stringify({ e1, e2, n: j.items.length }));

  // 5. the attribution engine
  const at = (h, m) => { const d = new Date(); d.setHours(h, m || 0, 0, 0); return d.getTime(); };
  const items = [
    { at: at(9, 10), t: 'search', ok: true, pts: 5, via: 'http', err: '' },
    { at: at(9, 20), t: 'search', ok: true, pts: 5, via: 'http', err: '' },
    { at: at(8, 5), t: 'daily', ok: true, pts: 10, via: 'reportActivity', err: '' },
    { at: at(8, 6) - 86400000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: at(8, 7) - 172800000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: at(7, 0), t: 'claim', ok: true, pts: 423, via: 'claim-cta', err: '' }
  ];
  A.writeJournal({ items });
  const att = A.agentAttribution({ items }, NOW);
  const daily = att.types.find((x) => x.t === 'daily');
  add('attribution', att.total.runs === 6 && att.total.pts === 443 && att.top[0].t === 'claim' && att.failing.some((x) => x.t === 'daily' && x.err === 'stale-action') && att.byHour.length === 24 && att.byDay.length >= 2 && daily && daily.errs[0].why === 'the server action id was old',
    JSON.stringify({ total: att.total, top: att.top.map((x) => x.t), failing: att.failing.map((x) => x.t + ':' + x.err), hours: att.byHour.length, days: att.byDay.length }));

  // 6. the round proposals
  const rItems = [
    { at: NOW - 3600000, t: 'search', ok: false, pts: 0, via: 'http', err: 'http-fail' },
    { at: NOW - 7200000, t: 'search', ok: false, pts: 0, via: 'http', err: 'http-fail' },
    { at: NOW - 3600000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: NOW - 7200000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: NOW - 3600000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' },
    { at: NOW - 7200000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' }
  ];
  const rr = A.agentRound({ journal: { items: rItems }, state: A.state, stats: {}, mem: { learned: [], applied: [] }, cfg: A.readCfg(), now: NOW });
  const ids = rr.proposals.map((p) => p.id);
  add('round', ids.join(',') === 'fix:search:frame,fix:daily:dom,fix:more:flyout' && rr.proposals[0].kind === 'fix' && rr.proposals[0].change.key === 'via.search' && rr.proposals[0].change.to === 'frame',
    JSON.stringify({ ids, why: rr.proposals.map((p) => p.why) }));

  // 7. the gate: guard, probe, works rule, max changes, Edge kinds
  const probeOk = { canHttp: true, canFrame: true, dailyDom: true, explorePage: true, claimCta: true, claimEdge: true, flyoutMore: true };
  const base = { mem: { learned: [], applied: [] }, entered: 0, probe: probeOk, attribution: { types: [] } };
  const pFix = { id: 'fix:search:frame', kind: 'fix', type: 'search', title: 'Search: use the hidden frame', change: { key: 'via.search', from: 'http', to: 'frame' } };
  const g1 = A.agentGate(pFix, base);
  const g2 = A.agentGate({ id: 'x:redeem', kind: 'fix', change: { key: 'redeem', from: '', to: true } }, base);
  const g3 = A.agentGate(pFix, Object.assign({}, base, { probe: Object.assign({}, probeOk, { canFrame: false }) }));
  const g4 = A.agentGate({ id: 'fix:daily:dom', kind: 'fix', type: 'daily', title: 'Daily set: use the page cards', change: { key: 'via.daily', from: 'rsc', to: 'dom' } }, Object.assign({}, base, { attribution: { types: [{ t: 'daily', okRate: 90, pts: 30 }] } }));
  const g5 = A.agentGate(pFix, Object.assign({}, base, { entered: 2 }));
  const g6 = A.agentGate({ id: 'earn:keep', kind: 'earn', type: 'keep', title: 'Keep earning: claim in the daily pass', change: { key: 'earn.keep', from: false, to: true } }, base);
  add('gate', g1.ok === true && g2.ok === false && /guard:/.test(g2.why) && g3.ok === false && /probe:/.test(g3.why) && g4.ok === false && /works:/.test(g4.why) && g5.ok === false && /max changes/.test(g5.why) && g6.ok === true,
    JSON.stringify({ g1: g1.ok, g2: g2.why, g3: g3.why, g4: g4.why, g5: g5.why, g6: g6.ok }));

  // 8. apply: version bump and the real state change
  A.writeCfg({ version: 0, via: {}, gapMs: 1200, earn: { keep: false, secondPass: -1 } });
  A.writeMem({ round: 0, at: NOW, version: 0, attempts: [], learned: [], applied: [], history: [], last: null });
  A.state.minMs = 45000; A.state.maxMs = 150000;
  const timing = { id: 'timing:widen', kind: 'timing', type: 'search', title: 'Searches: wait longer', change: { key: 'timing', from: { minMs: 45000, maxMs: 150000 }, to: { minMs: 60000, maxMs: 180000 } } };
  const a1 = A.agentApply(timing, { now: NOW, mem: A.readMem(), cfg: A.readCfg(), state: A.state, probe: probeOk, attribution: { types: [] }, entered: 0 });
  const a2 = A.agentApply(pFix, { now: NOW, mem: A.readMem(), cfg: A.readCfg(), state: A.state, probe: probeOk, attribution: { types: [] }, entered: 1 });
  add('apply', a1.ok === true && a1.version === 1 && A.state.minMs === 60000 && A.state.maxMs === 180000 && a2.ok === true && a2.version === 2 && A.via('search') === 'frame' && A.readCfg().version === 2 && A.readMem().applied.length === 2,
    JSON.stringify({ a1, a2, minMs: A.state.minMs, maxMs: A.state.maxMs, via: A.via('search'), version: A.readCfg().version }));

  // 9. rollback: the old value comes back and the change is learned
  const rb = A.agentRollback(2, { now: NOW + 1000, mem: A.readMem(), cfg: A.readCfg(), state: A.state });
  const rb2 = A.agentRollback(1, { now: NOW + 2000, mem: A.readMem(), cfg: A.readCfg(), state: A.state });
  const rb3 = A.agentRollback(99, { now: NOW + 3000, mem: A.readMem(), cfg: A.readCfg(), state: A.state });
  add('rollback', rb.ok === true && rb.version === 3 && A.via('search') === 'http' && rb2.ok === true && A.state.minMs === 45000 && A.state.maxMs === 150000 && rb3.ok === false && A.readMem().learned.some((x) => x.id === 'fix:search:frame' && x.why === 'rolled back'),
    JSON.stringify({ rb, rb2, rb3, via: A.via('search'), minMs: A.state.minMs, learned: A.readMem().learned.map((x) => x.id + ':' + x.why) }));

  // 10. a proposal that fails the gate becomes learned, not applied
  const bad = { id: 'fix:claim:edge', kind: 'fix', type: 'claim', title: 'Claim: use the server action', change: { key: 'via.claim', from: 'cta', to: 'edge' } };
  const r3 = A.agentApply(bad, { now: NOW + 4000, mem: A.readMem(), cfg: A.readCfg(), state: A.state, probe: Object.assign({}, probeOk, { claimEdge: false }), attribution: { types: [] }, entered: 0 });
  add('learned', r3.ok === false && r3.learned === true && /probe: the server claim is not available/.test(r3.why) && A.readMem().learned.some((x) => x.id === 'fix:claim:edge') && A.via('claim') === '',
    JSON.stringify({ r3, via: A.via('claim') }));

  // 10b. 3.2.0: the journal stores the duration and the note
  const je = A.journalNote('search', true, 5, 'http', '', { dur: 1234, note: 'fast' });
  add('journalDur', !!je && je.dur === 1234 && je.note === 'fast', JSON.stringify(je));

  // 10c. 3.2.0: the attribution insights (by endpoint, weekday, trend, lost, recovery)
  const iItems = [
    { at: NOW - 3600000, t: 'search', ok: true, pts: 5, via: 'frame', err: '' },
    { at: NOW - 7200000, t: 'search', ok: true, pts: 5, via: 'frame', err: '' },
    { at: NOW - 10800000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: NOW - 14400000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: NOW - 18000000, t: 'claim', ok: true, pts: 423, via: 'claim-cta', err: '' }
  ];
  const iatt = A.agentAttribution({ items: iItems }, NOW);
  add('insights', iatt.byVia.length === 3 && iatt.byVia[0].via === 'frame' && iatt.byVia[0].okRate === 100 && iatt.byWeekday.length === 7 && iatt.trend.last7 === 433 && iatt.lost.pts === 0 && Array.isArray(iatt.recovered) && iatt.insights[0] === 'Claim pays most: 423 pts a task' && iatt.insights[1] === 'Daily set fails 2 of 2: the server action id was old' && iatt.insights[2] === 'frame works 100% (2 runs)',
    JSON.stringify({ byVia: iatt.byVia.map((v) => v.via + ':' + v.okRate), insights: iatt.insights, trend: iatt.trend, lost: iatt.lost }));

  // 10d. 3.2.0: reverse fixes (the other path is in and still fails)
  const cfgRev = Object.assign(A.readCfg(), { via: { daily: 'dom', more: 'flyout', explore: 'page' } });
  const revDaily = A.agentRound({ journal: { items: [{ at: NOW - 3600000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' }, { at: NOW - 7200000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' }] }, state: A.state, stats: {}, mem: { learned: [], applied: [] }, cfg: cfgRev, now: NOW });
  const revMore = A.agentRound({ journal: { items: [{ at: NOW - 3600000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' }, { at: NOW - 7200000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' }] }, state: A.state, stats: {}, mem: { learned: [], applied: [] }, cfg: cfgRev, now: NOW });
  const revExplore = A.agentRound({ journal: { items: [{ at: NOW - 3600000, t: 'explore', ok: false, pts: 0, via: 'page', err: 'not-credited' }, { at: NOW - 7200000, t: 'explore', ok: false, pts: 0, via: 'page', err: 'not-credited' }] }, state: A.state, stats: {}, mem: { learned: [], applied: [] }, cfg: cfgRev, now: NOW });
  add('reverseFix', revDaily.proposals.map((p) => p.id).join(',') === 'fix:daily:rsc' && revMore.proposals.map((p) => p.id).join(',') === 'fix:more:rsc' && revExplore.proposals.map((p) => p.id).join(',') === 'fix:explore:flyout',
    JSON.stringify({ daily: revDaily.proposals.map((p) => p.id), more: revMore.proposals.map((p) => p.id), explore: revExplore.proposals.map((p) => p.id) }));

  // 10e. 3.2.0: the gap reset after 5 clean reports
  const cleanReports = [
    { at: NOW - 1000000, t: 'daily', ok: true, pts: 10, via: 'reportActivity', err: '' },
    { at: NOW - 2000000, t: 'more', ok: true, pts: 5, via: 'reportActivity', err: '' },
    { at: NOW - 3000000, t: 'punch', ok: true, pts: 15, via: 'reportActivity', err: '' },
    { at: NOW - 4000000, t: 'quest', ok: true, pts: 10, via: 'reportActivity', err: '' },
    { at: NOW - 5000000, t: 'daily', ok: true, pts: 10, via: 'reportActivity', err: '' }
  ];
  const gapCfg = Object.assign(A.readCfg(), { gapMs: 2500, via: {} });
  const gapRound = A.agentRound({ journal: { items: cleanReports }, state: A.state, stats: {}, mem: { learned: [], applied: [] }, cfg: gapCfg, now: NOW });
  const gapP = gapRound.proposals[0];
  const gapGate = gapP ? A.agentGate(gapP, { mem: { learned: [], applied: [] }, entered: 0, probe: probeOk, attribution: { types: [] } }) : { ok: false };
  add('gapReset', gapRound.proposals.length === 1 && !!gapP && gapP.id === 'timing:gap:fast' && gapP.kind === 'timing' && gapP.change.key === 'gap' && gapP.change.from === 2500 && gapP.change.to === 1200 && gapGate.ok === true,
    JSON.stringify({ ids: gapRound.proposals.map((p) => p.id), gate: gapGate }));

  // 11. a full round: max 2 enter, the rest become learned
  A.writeCfg({ version: 0, via: {}, gapMs: 1200, earn: { keep: false, secondPass: -1 } });
  A.writeMem({ round: 0, at: 0, version: 0, attempts: [], learned: [], applied: [], history: [], last: null });
  A.writeJournal({ items: rItems });
  A.state.minMs = 45000; A.state.maxMs = 150000; A.state.captchaStop = false;
  A.stats.moreOffers = [{ offerId: 'k1', points: 15, complete: false }];
  const run = A.agentRunRound({ now: NOW, force: true });
  const memR = A.readMem();
  add('runRound', run.round === 1 && run.entered === 2 && run.learned === 2 && run.proposals.length === 4 && A.via('search') === 'frame' && A.via('daily') === 'dom' && A.via('more') === '' && memR.version === 2 && memR.learned.length === 2 && memR.last.proposals[0].title === 'Search: use the hidden frame',
    JSON.stringify({ round: run.round, entered: run.entered, learned: run.learned, proposals: run.proposals.map((p) => p.id + ':' + p.result), version: memR.version }));

  // 12. the AI agent card in Advanced (and hidden in Simple)
  if (uiOf() !== 'advanced') uiClick();
  const ac = sh && sh.querySelector('.agentcard');
  const roundTxt = ac && ac.querySelector('.ag-round') ? ac.querySelector('.ag-round').textContent : '';
  const learnedTxt = ac && ac.querySelector('.ag-learned') ? ac.querySelector('.ag-learned').textContent : '';
  const resultTxt = ac && ac.querySelector('.ag-result') ? ac.querySelector('.ag-result').textContent : '';
  const chips = ac ? Array.from(ac.querySelectorAll('.ag-chip')).map((n) => n.textContent) : [];
  const advShown = shown(ac);
  if (uiOf() !== 'simple') uiClick();
  const simpleShown = shown(sh && sh.querySelector('.agentcard'));
  add('card', advShown === true && simpleShown === false && /^round 1 · v2$/.test(roundTxt) && /^learned: /.test(learnedTxt) && chips.length === 4 && chips.filter((c) => c === 'in').length === 2 && chips.filter((c) => c === 'learned').length === 2 && /2 in · 2 learned/.test(resultTxt),
    JSON.stringify({ advShown, simpleShown, roundTxt, learnedTxt, resultTxt, chips }));

  // 12b. 3.2.0: the appeal helper shows with the suspended banner (Simple) and hides when the account is back
  if (uiOf() !== 'simple') uiClick();
  const apBefore = sh && sh.querySelector('.appealcard');
  const apHiddenBefore = !!apBefore && !shown(apBefore);
  window.GM_setValue('ra_suspended_v1', { at: Date.now(), where: 'gate' });
  A.render();
  const apCard = sh && sh.querySelector('.appealcard');
  const apBanner = sh && sh.querySelector('.suspbanner');
  const apText = apCard && apCard.querySelector('.ap-text') ? apCard.querySelector('.ap-text').textContent : '';
  const apSteps = apCard ? apCard.querySelectorAll('.ap-steps li').length : 0;
  const apCopy = apCard && apCard.querySelector('.ap-copy') ? apCard.querySelector('.ap-copy').textContent : '';
  const apLink = apCard && apCard.querySelector('.ap-link') ? apCard.querySelector('.ap-link').getAttribute('href') : '';
  const apShown = shown(apCard) && shown(apBanner);
  window.GM_deleteValue('ra_suspended_v1');
  A.render();
  const apHiddenAfter = !!apCard && !shown(apCard);
  add('appeal', apHiddenBefore === true && apShown === true && apSteps === 4 && /^Hello Microsoft Rewards Support,/.test(apText) && apCopy === 'copy appeal text' && apLink === 'https://rewards.bing.com/support' && apHiddenAfter === true,
    JSON.stringify({ apHiddenBefore, apShown, apSteps, apCopy, apLink, apHiddenAfter, text: apText.slice(0, 40) }));

  // 13. the second pass at the picked hour, once a day
  const hour = new Date().getHours();
  A.writeCfg({ version: 1, via: {}, gapMs: 1200, earn: { keep: false, secondPass: hour } });
  A.state.captchaStop = false; A.state.running = false; A.state.dailyOnly = false; A.state.workTab = false; A.state.paused = '';
  A.state.autoDaily = true; A.state.autoPaused = false; A.state.secondPassDay = '';
  const due = A.agentSecondPassDue(NOW);
  const ran = A.agentSecondPass(NOW);
  const due2 = A.agentSecondPassDue(NOW);
  add('secondPass', due === true && ran === true && due2 === false && A.state.secondPassDay.length === 10,
    JSON.stringify({ due, ran, due2, day: A.state.secondPassDay }));

  // 14. 3.3.0: warm-up after a suspension: the 3-day plan, caps, gaps and blocks
  A.writeJournal({ items: [] });
  const w1 = A.warmupStart('gate', NOW);
  const w1b = A.warmupNow(NOW);
  const w2 = A.warmupNow(NOW + 86400000);
  const w3 = A.warmupNow(NOW + 2 * 86400000);
  const w4 = A.warmupNow(NOW + 3 * 86400000);
  const cap1 = A.daySearchesLeft();
  const d1 = A.delayForNext();
  const b1 = A.breakDelay();
  const blocks1 = ['extras', 'punch', 'quest', 'agent', 'secondPass'].map((k) => A.warmupBlocks(k));
  A.warmupStart('gate', NOW - 86400000);
  const blocks2 = ['extras', 'punch', 'quest', 'agent'].map((k) => A.warmupBlocks(k));
  A.warmupStart('gate', NOW - 2 * 86400000);
  const blocks3 = ['extras', 'punch', 'quest', 'agent'].map((k) => A.warmupBlocks(k));
  A.warmupStart('gate', NOW);
  add('warmup', !!w1 && w1.day === 1 && w1b.maxSearches === 10 && w1b.gapMin === 120000 && w1b.gapMax === 240000 && w1b.extras === 'none' && w2.maxSearches === 15 && w2.gapMin === 90000 && w3.maxSearches === 20 && w3.punch === true && w4 === null && cap1 === 10 && d1 >= 120000 && d1 <= 240000 && b1 >= 720000 && b1 <= 2160000 && blocks1.join(',') === 'true,true,true,true,true' && blocks2.join(',') === 'false,true,true,true' && blocks3.join(',') === 'false,false,true,true',
    JSON.stringify({ w1: w1b, w2, w3, w4, cap1, d1, b1, blocks1, blocks2, blocks3 }));

  // 15. 3.3.0: the agent skips rounds and the second pass during the warm-up
  const wuRound = A.agentRunRound({ now: NOW, force: true });
  const wuDue = A.agentRoundDue(NOW + 7 * 3600000);
  A.writeCfg({ version: 1, via: {}, gapMs: 1200, earn: { keep: false, secondPass: new Date().getHours() } });
  A.state.captchaStop = false; A.state.running = false; A.state.dailyOnly = false; A.state.workTab = false; A.state.paused = ''; A.state.autoDaily = true; A.state.autoPaused = false; A.state.secondPassDay = '';
  const wuPass = A.agentSecondPassDue(NOW);
  add('warmupSkip', !!wuRound && wuRound.skipped === 'warmup' && wuDue === false && wuPass === false, JSON.stringify({ wuRound, wuDue, wuPass }));

  // 16. 3.3.0: the health score (gaps, fails, speed, hours)
  const yAt = (h, m, s) => { const d = new Date(NOW); d.setDate(d.getDate() - 1); d.setHours(h, m || 0, s || 0, 0); return d.getTime(); };
  const hGood = [];
  for (let i = 0; i < 10; i += 1) hGood.push({ at: yAt(8 + i, 0), t: 'search', ok: true, pts: 5, via: 'http', err: '' });
  const hFast = [];
  for (let i = 0; i < 5; i += 1) { hFast.push({ at: yAt(9 + i, 0), t: 'search', ok: true, pts: 5, via: 'http', err: '' }); hFast.push({ at: yAt(9 + i, 0, 5), t: 'search', ok: true, pts: 5, via: 'http', err: '' }); }
  const hMany = [];
  for (let i = 0; i < 40; i += 1) hMany.push({ at: yAt(1, i), t: 'search', ok: true, pts: 5, via: 'http', err: '' });
  const hFails = [];
  for (let i = 0; i < 10; i += 1) hFails.push({ at: yAt(8 + i, 0), t: 'daily', ok: i < 2, pts: i < 2 ? 10 : 0, via: 'reportActivity', err: i < 2 ? '' : 'stale-action' });
  const hg = A.healthScore({ items: hGood }, NOW, A.state);
  const hf = A.healthScore({ items: hFast }, NOW, A.state);
  const hm = A.healthScore({ items: hMany }, NOW, A.state);
  const hx = A.healthScore({ items: hFails }, NOW, A.state);
  const he = A.healthScore({ items: [] }, NOW, A.state);
  add('health', hg.score === 100 && hg.level === 'good' && hg.warn === '' && hf.parts.gaps === 0 && hf.score === 75 && hf.level === 'ok' && /^too fast: searches 5 s apart/.test(hf.warn) && hm.parts.speed === 15 && /^too fast: 40 searches in one day/.test(hm.warn) && hx.parts.fails === 3 && he.score === 100 && he.runs === 0,
    JSON.stringify({ hg: hg.score, hf: { score: hf.score, level: hf.level, gaps: hf.parts.gaps, warn: hf.warn }, hm: { score: hm.score, speed: hm.parts.speed, warn: hm.warn }, hx: { fails: hx.parts.fails }, he: he.score }));

  // 17. 3.3.0: the warm-up card in Simple, the health card in Advanced
  A.writeJournal({ items: hFast });
  A.warmupStart('gate', NOW);
  if (uiOf() !== 'simple') uiClick();
  const wc = sh && sh.querySelector('.warmupcard');
  const wcShown = shown(wc);
  const wcDay = wc && wc.querySelector('.wu-day') ? wc.querySelector('.wu-day').textContent : '';
  const wcLine = wc && wc.querySelector('.wu-line') ? wc.querySelector('.wu-line').textContent : '';
  const wcPips = wc ? Array.from(wc.querySelectorAll('.wu-pip')).map((n) => n.textContent + ':' + n.className) : [];
  const hcSimple = shown(sh && sh.querySelector('.healthcard'));
  if (uiOf() !== 'advanced') uiClick();
  const hc = sh && sh.querySelector('.healthcard');
  const hcShown = shown(hc);
  const hcScore = hc && hc.querySelector('.hl-score') ? hc.querySelector('.hl-score').textContent : '';
  const hcLevel = hc && hc.querySelector('.hl-level') ? hc.querySelector('.hl-level').textContent : '';
  const hcWarn = hc && hc.querySelector('.hl-warn') ? hc.querySelector('.hl-warn').textContent : '';
  const hcWarnShown = hc && hc.querySelector('.hl-warn') ? shown(hc.querySelector('.hl-warn')) : false;
  const hcParts = hc ? Array.from(hc.querySelectorAll('.hl-part')).map((n) => n.getAttribute('data-part') + ':' + n.querySelector('.hl-part-val').textContent) : [];
  add('cards', wcShown === true && wcDay === 'day 1 of 3' && wcLine === '10 searches today · gaps 2–4 min · daily set and claim only' && wcPips.length === 3 && /^day 1:.*\bon\b/.test(wcPips[0]) && hcSimple === false && hcShown === true && hcScore === '75' && hcLevel === 'ok' && hcWarnShown === true && /^too fast: searches 5 s apart/.test(hcWarn) && hcParts.join('|') === 'gaps:0|fails:25|speed:25|hours:25',
    JSON.stringify({ wcShown, wcDay, wcLine, wcPips, hcSimple, hcShown, hcScore, hcLevel, hcWarn, hcWarnShown, hcParts }));

  // 18. 3.3.0: the I'm back button, the back detection and the hook status
  A.warmupEnd();
  window.GM_setValue('ra_suspended_v1', { at: NOW, where: 'gate' });
  A.state.suspended = { at: NOW, where: 'gate' };
  A.render();
  const backBtn = sh && sh.querySelector('.suspbanner .susp-back');
  const backTxt = backBtn ? backBtn.textContent : '';
  const backShown = shown(backBtn);
  window.GM_deleteValue('ra_suspended_v1');
  const backOk = A.warmupDetectBack(NOW);
  const backWarm = A.warmupNow(NOW);
  const backBannerHidden = !shown(sh && sh.querySelector('.suspbanner'));
  const ext = A.extStatus();
  const hookBack = typeof window.__RA_EXT_HOOK__.back === 'function' && typeof window.__RA_EXT_HOOK__.endWarmup === 'function';
  A.warmupEnd();
  window.GM_setValue('ra_suspended_v1', { at: NOW, where: 'gate' });
  A.state.suspended = { at: NOW, where: 'gate' };
  A.stats.points = 9346; A.stats.signedIn = true;
  const backAuto = A.agentBackCheck(NOW);
  const backAutoCleared = !window.GM_getValue('ra_suspended_v1', null);
  const backAutoWarm = A.warmupNow(NOW);
  A.stats.points = 0;
  A.warmupEnd();
  A.state.suspended = null;
  A.render();
  add('back', backShown === true && backTxt === "I'm back" && backOk === true && !!backWarm && backWarm.day === 1 && backBannerHidden === true && backAuto === true && backAutoCleared === true && !!backAutoWarm && backAutoWarm.day === 1 && !!ext && ext.version === '3.49.0' && !!ext.warmup && ext.warmup.day === 1 && ext.daySearches === 0 && !!ext.health && typeof ext.health.score === 'number' && hookBack === true,
    JSON.stringify({ backShown, backTxt, backOk, backWarm: backWarm && backWarm.day, backBannerHidden, backAuto, backAutoCleared, backAutoWarm: backAutoWarm && backAutoWarm.day, ext: ext ? { version: ext.version, warmup: ext.warmup && ext.warmup.day, daySearches: ext.daySearches, health: ext.health && ext.health.score } : null, hookBack }));

  // 19. 3.4.0: the points forecast: 14 days, the average and the next gift card date
  const fHist = {};
  for (let b = 13; b >= 0; b -= 1) { const d = new Date(NOW); d.setDate(d.getDate() - b); const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); fHist[k] = { points: 3200 - b * 120, lifetime: 40000 - b * 120, today: 120 }; }
  const fToday = A.todayKey();
  const fCat = [{ title: '$10 Xbox gift card', points: 12000 }, { title: '$5 gift card', points: 6500 }, { title: 'Roblox 1050 Robux', points: 16750 }];
  const fGift = A.nextGiftCard(fCat);
  const fLow = A.pointsForecast(fHist, fToday, 3200, fCat);
  const fReady = A.pointsForecast(fHist, fToday, 7000, fCat);
  const fNone = A.pointsForecast({}, fToday, 3200, fCat);
  const fFallback = A.nextGiftCard([]);
  add('forecast', !!fGift && fGift.title === '$5 gift card' && fGift.points === 6500 && !!fLow && fLow.avg === 120 && fLow.days.length === 14 && fLow.gift.missing === 3300 && fLow.gift.days === 28 && fLow.gift.reached === false && fLow.gift.date.length === 10 && /^next gift card: \$5 gift card \(6,500 pts\) → (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(, \d{4})? · 28 days at \+120\/day$/.test(fLow.text) && !!fReady && fReady.gift.reached === true && fReady.gift.days === 0 && fReady.text === 'next gift card: $5 gift card (6,500 pts) — ready now' && fNone === null && fFallback.title === '$5 gift card' && fFallback.points === 6500,
    JSON.stringify({ fGift, low: fLow && { avg: fLow.avg, gift: fLow.gift, text: fLow.text }, ready: fReady && fReady.text, none: fNone, fallback: fFallback }));

  // 20. 3.4.0: the streak risk notice: late in the day with 0 points today
  const pacKey = (ms) => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)); const g = (t) => (p.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); };
  const resetAt = (ms) => { let lo = ms; let hi = ms + 26 * 3600000; const k = pacKey(ms); while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2); if (pacKey(mid) === k) lo = mid; else hi = mid; } return hi; };
  const lateNow = resetAt(NOW) - 30 * 60000;
  const gSt = { streak: 111, today: 0, dailySetDone: 1, dailySetMax: 3, desktop: 40, desktopMax: 200, mobile: 0, mobileMax: 0, streakProtection: { on: false, days: 0 }, signedIn: true };
  const gInfo = A.streakInfo(gSt, lateNow, false);
  const gZero = A.streakGuard(gSt, lateNow, false, gInfo);
  const gSome = A.streakGuard({ streak: 111, today: 120, dailySetDone: 1, dailySetMax: 3, desktop: 40, desktopMax: 200, mobile: 0, mobileMax: 0, streakProtection: { on: false, days: 0 } }, lateNow, false, gInfo);
  const keepStats = Object.assign({}, A.stats);
  Object.assign(A.stats, gSt);
  A.state.autoDaily = true; A.state.autoPaused = false; A.state.running = false; A.state.dailyOnly = false; A.state.workTab = false; A.state.paused = ''; A.state.streakDailyAt = 0;
  const gDue = A.streakDailyDue(lateNow);
  A.stats.today = 120;
  const gDueSome = A.streakDailyDue(lateNow);
  A.stats.today = 0;
  A.state.streakDailyAt = lateNow - 60000;
  const gDueCool = A.streakDailyDue(lateNow);
  A.state.streakDailyAt = 0;
  Object.assign(A.stats, keepStats);
  add('streakRisk', !!gInfo && gInfo.atRisk === true && !!gZero && gZero.level === 'risk' && gZero.zero === true && gZero.sub === 'today 0 pts — do the daily set first' && gZero.cards === 'daily set: 2 cards left' && gZero.prot === 'protection is off' && !!gSome && gSome.zero === false && gSome.sub === 'do 1 search or the daily set to keep it' && gDue === true && gDueSome === false && gDueCool === false,
    JSON.stringify({ info: gInfo, zero: gZero, some: gSome && gSome.sub, gDue, gDueSome, gDueCool }));

  // 21. 3.4.0: the forecast card in Simple, the forecast line in Advanced
  window.GM_setValue('ra_pts_v1', JSON.stringify(fHist));
  A.stats.points = 3200; A.stats.signedIn = true; A.stats.today = 120;
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const fCard = sh && sh.querySelector('.forecastcard');
  const fShown = shown(fCard);
  const fAvg = fCard && fCard.querySelector('.fc-avg') ? fCard.querySelector('.fc-avg').textContent : '';
  const fBars = fCard ? Array.from(fCard.querySelectorAll('.fc-bar')).map((n) => n.className + '|' + (n.querySelector('i') ? n.querySelector('i').style.height : '')) : [];
  const fLine = fCard && fCard.querySelector('.fc-line') ? fCard.querySelector('.fc-line').textContent : '';
  const fDate = fCard && fCard.querySelector('.fc-line .fc-date') ? fCard.querySelector('.fc-line .fc-date').textContent : '';
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const fAdvHidden = !shown(sh && sh.querySelector('.forecastcard'));
  const hFc = sh && sh.querySelector('.history .hforecast') ? sh.querySelector('.history .hforecast').textContent : '';
  A.stats.points = 9346;
  window.GM_deleteValue('ra_pts_v1');
  if (uiOf() !== 'simple') uiClick();
  A.render();
  add('forecastCard', fShown === true && fAvg === '+120 pts/day' && fBars.length === 14 && fBars.every((b) => /hit\|/.test(b)) && /now/.test(fBars[13]) && /^next gift card: \$5 gift card \(6,500 pts\) → (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(, \d{4})? · 28 days at \+120\/day$/.test(fLine) && /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(, \d{4})?$/.test(fDate) && fAdvHidden === true && /^next gift card: \$5 gift card \(6,500 pts\) → .+ · 28 days at \+120\/day$/.test(hFc),
    JSON.stringify({ fShown, fAvg, bars: fBars.length, today: fBars[13], fLine, fDate, fAdvHidden, hFc }));

  // 22. 3.5.0: the weekly report: this week vs last week, best day, streak and goal tracker
  const wHist = {};
  for (let b = 13; b >= 0; b -= 1) {
    const d = new Date(NOW); d.setDate(d.getDate() - b);
    const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    wHist[k] = { points: 3200 - b * 100, lifetime: 40000 - b * 100, today: b >= 7 ? 100 : (b === 3 ? 180 : 120) };
  }
  const wToday = A.todayKey();
  const wRec = A.weekRecap(wHist, wToday, { days: 111, atRisk: false }, { title: '1 month Game Pass Ultimate', have: 3200, need: 15000, pace: 120, coupon: 0 });
  const wDown = A.weekRecap({ '2026-12-24': { today: 50 }, '2026-12-25': { today: 50 } }, '2026-12-25', null, null);
  const wNone = A.weekRecap({}, '2026-12-25', null, null);
  add('weekRecap', !!wRec && wRec.thisWeek === 900 && wRec.lastWeek === 700 && wRec.delta === 200 && wRec.deltaKind === 'up' && wRec.deltaText === '+200 pts vs last week' && wRec.deltaPct === 29 && wRec.avg === 129 && !!wRec.best && wRec.best.earned === 180 && wRec.streakDays === 111 && !!wRec.goal && wRec.goal.title === '1 month Game Pass Ultimate' && wRec.goal.percent === 21.3 && wRec.goal.days === 99 && wRec.goal.pctText === '21%' && wRec.goal.line === '11,800 pts to go · ~99 days at 120/day' && wRec.range.length > 5 && /^this week \+900 pts · avg 129\/day · last week \+700 pts · \+200 pts vs last week · best day 180 pts on \d\d\/\d\d · streak 111 days$/.test(wRec.text) && !!wDown && wDown.deltaKind === 'first' && wDown.deltaText === 'first week' && wNone === null,
    JSON.stringify({ wRec: wRec && { thisWeek: wRec.thisWeek, lastWeek: wRec.lastWeek, delta: wRec.delta, deltaText: wRec.deltaText, avg: wRec.avg, best: wRec.best, streak: wRec.streakDays, goal: wRec.goal, text: wRec.text }, wDown: wDown && wDown.deltaText, wNone }));

  // 23. 3.5.0: the weekly report card in Simple and Advanced, the goal picker and the what's new list
  const keepW = { points: A.stats.points, streak: A.stats.streak, today: A.stats.today };
  window.GM_setValue('ra_pts_v1', JSON.stringify(wHist));
  A.stats.points = 3200; A.stats.signedIn = true; A.stats.today = 120; A.stats.streak = 111;
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const wCard = sh && sh.querySelector('.weekrecap');
  const wShown = shown(wCard);
  const wText = wCard ? wCard.textContent : '';
  const wDelta = wCard && wCard.querySelector('.wr-delta') ? wCard.querySelector('.wr-delta').textContent : '';
  const wDeltaKind = wCard && wCard.querySelector('.wr-delta') ? wCard.querySelector('.wr-delta').getAttribute('data-kind') : '';
  const wThis = wCard && wCard.querySelector('.wr-val.pts') ? wCard.querySelector('.wr-val.pts').textContent : '';
  const wPrev = wCard && wCard.querySelector('.wr-val.prev') ? wCard.querySelector('.wr-val.prev').textContent : '';
  const wBest = wCard && wCard.querySelector('.wr-val.best') ? wCard.querySelector('.wr-val.best').textContent : '';
  const wBestLabel = wCard && wCard.querySelector('.wr-stat:nth-child(3) .wr-label') ? wCard.querySelector('.wr-stat:nth-child(3) .wr-label').textContent : '';
  const wStreak = wCard && wCard.querySelector('.wr-val.streak') ? wCard.querySelector('.wr-val.streak').textContent : '';
  const wGoalTitle = wCard && wCard.querySelector('.wr-goal-title') ? wCard.querySelector('.wr-goal-title').textContent : '';
  const wGoalBtn = wCard && wCard.querySelector('.wr-goal-btn') ? wCard.querySelector('.wr-goal-btn').textContent : '';
  const wOldLine = shown(sh && sh.querySelector('.weekline'));
  const wOldCard = shown(sh && sh.querySelector('.weekcard'));
  const wCsv = wCard && wCard.querySelector('.csvexport') ? wCard.querySelector('.csvexport').textContent : '';
  const wTitle = wCard ? wCard.title : '';
  if (wCard && wCard.querySelector('.wr-goal-btn')) wCard.querySelector('.wr-goal-btn').click();
  const wFormOpen = !!(sh && sh.querySelector('.goal-form') && !sh.querySelector('.goal-form').hidden);
  const wGoalOpen = !!(sh && sh.querySelector('.card') && sh.querySelector('.card').classList.contains('goal-open'));
  if (sh && sh.querySelector('.goal-edit')) sh.querySelector('.goal-edit').click();
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const wAdvShown = shown(sh && sh.querySelector('.weekrecap'));
  const wAdvOld = shown(sh && sh.querySelector('.weekcard'));
  const wWhats = A.extStatus() && Array.isArray(A.extStatus().whatsNew) ? A.extStatus().whatsNew.map((x) => x.v + ':' + x.text).join('|') : '';
  A.stats.points = keepW.points; A.stats.streak = keepW.streak; A.stats.today = keepW.today;
  window.GM_deleteValue('ra_pts_v1');
  if (uiOf() !== 'simple') uiClick();
  A.render();
  add('weekCard', wShown === true && /\+900 ptsthis week/.test(wText) && /\+700 ptslast week/.test(wText) && wDelta === '+200 pts vs last week' && wDeltaKind === 'up' && wThis === '+900 pts' && wPrev === '+700 pts' && wBest === '180 pts' && /^best · \d\d\/\d\d$/.test(wBestLabel) && wStreak === '111 days' && wGoalTitle === 'no goal yet' && wGoalBtn === 'set goal' && wOldLine === false && wOldCard === false && wCsv === 'export CSV' && wFormOpen === true && wGoalOpen === true && wAdvShown === true && wAdvOld === false && /^this week \+900 pts · avg 129\/day · last week \+700 pts · \+200 pts vs last week · best day 180 pts on \d\d\/\d\d · streak 111 days · [A-Z][a-z]{2} \d{1,2} – [A-Z][a-z]{2} \d{1,2}$/.test(wTitle) && wWhats === '3.49.0:repo agent: header fix, cooldown, context rates, explore|3.48.0:repo agent: observe, decide, act, learn|3.47.0:goal milestones, copy sources, small fixes',
    JSON.stringify({ wShown, wDelta, wDeltaKind, wThis, wPrev, wBest, wBestLabel, wStreak, wGoalTitle, wGoalBtn, wOldLine, wOldCard, wCsv, wFormOpen, wGoalOpen, wAdvShown, wAdvOld, wTitle, wWhats }));

  // 24. 3.6.0: the points as money: month, week and total in dollars, live rate or 1,000 pts = $1
  const mRate = { perDollar: 1300, symbol: '$' };
  const mSt = { month: 1860, lifetime: 50120, points: 9346 };
  const mSum = A.moneySummary(wHist, wToday, mSt, mRate);
  const mDefault = A.moneySummary(wHist, wToday, mSt, null);
  const mNone = A.moneySummary({}, '2026-12-25', {}, null);
  const mFallback = A.moneySummary({}, '2026-12-25', { points: 2500 }, null);
  add('money', !!mSum && mSum.rate.perDollar === 1300 && mSum.rate.live === true && mSum.rate.text === '1,300 pts ≈ $1' && mSum.month.points === 1860 && mSum.month.text === '≈ $1.43' && mSum.week.points === 900 && mSum.week.text === '≈ $0.69' && mSum.total.points === 50120 && mSum.total.text === '≈ $38.55' && mSum.text === 'this month ≈ $1.43 · this week ≈ $0.69 · total ≈ $38.55 · 1,300 pts ≈ $1' && !!mDefault && mDefault.rate.perDollar === 1000 && mDefault.rate.live === false && mDefault.rate.text === '1,000 pts ≈ $1' && mDefault.month.text === '≈ $1.86' && mDefault.week.text === '≈ $0.90' && mDefault.total.text === '≈ $50.12' && mNone === null && !!mFallback && mFallback.month === null && mFallback.week === null && mFallback.total.points === 2500 && mFallback.total.text === '≈ $2.50' && mFallback.text === 'total ≈ $2.50 · 1,000 pts ≈ $1',
    JSON.stringify({ sum: mSum, def: mDefault && mDefault.text, none: mNone, fb: mFallback && mFallback.text }));

  // 25. 3.6.0: the money row in the weekly report card (Simple and Advanced)
  const keepM = { points: A.stats.points, lifetime: A.stats.lifetime, month: A.stats.month, streak: A.stats.streak, today: A.stats.today };
  window.GM_setValue('ra_pts_v1', JSON.stringify(wHist));
  A.stats.points = 3200; A.stats.lifetime = 50120; A.stats.month = 1860; A.stats.signedIn = true; A.stats.today = 120; A.stats.streak = 111;
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const mCard = sh && sh.querySelector('.weekrecap .wr-money');
  const mShown = shown(mCard);
  const mVals = mCard ? Array.from(mCard.querySelectorAll('.wr-money-v')).map((n) => n.textContent) : [];
  const mRateTxt = mCard && mCard.querySelector('.wr-money-rate') ? mCard.querySelector('.wr-money-rate').textContent : '';
  const mTitle = mCard ? mCard.title : '';
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const mAdv = sh && sh.querySelector('.weekrecap .wr-money');
  const mAdvShown = shown(mAdv);
  const mAdvVals = mAdv ? Array.from(mAdv.querySelectorAll('.wr-money-v')).map((n) => n.textContent) : [];
  A.stats.points = keepM.points; A.stats.lifetime = keepM.lifetime; A.stats.month = keepM.month; A.stats.streak = keepM.streak; A.stats.today = keepM.today;
  window.GM_deleteValue('ra_pts_v1');
  if (uiOf() !== 'simple') uiClick();
  A.render();
  add('moneyCard', mShown === true && mVals.join('|') === '≈ $1.86|≈ $0.90|≈ $50.12' && mRateTxt === '1,000 pts ≈ $1' && mTitle === 'this month ≈ $1.86 · this week ≈ $0.90 · total ≈ $50.12 · 1,000 pts ≈ $1' && mAdvShown === true && mAdvVals.join('|') === '≈ $1.86|≈ $0.90|≈ $50.12',
    JSON.stringify({ mShown, mVals, mRateTxt, mTitle, mAdvShown, mAdvVals }));

  // 26. 3.6.0: human searches: typing steps, pauses, scroll, result pick, no repeats
  const tChunks = A.typingChunks('weather today');
  const tChunks3 = A.typingChunks('how to make pizza');
  const tDelays = A.typingDelays(3, () => 0.5);
  const tDelays2 = A.typingDelays(2, () => 0.1);
  const rHtml = '<ol id="b_results"><li class="b_algo"><h2><a href="https://www.bing.com/ck/a?u=x">ad</a></h2></li><li class="b_algo"><h2><a href="https://www.example.com/guide?x=1&amp;y=2">Example guide</a></h2></li><li class="b_algo"><h2><a href="https://second.example.org/page">Second</a></h2></li></ol>';
  const rLink = A.pickResultLink(rHtml);
  const rNone = A.pickResultLink('<html><body>no results</body></html>');
  const sLow = A.shouldScroll(() => 0.1);
  const sHigh = A.shouldScroll(() => 0.9);
  const oLow = A.shouldOpenResult(() => 0.1);
  const oHigh = A.shouldOpenResult(() => 0.9);
  const st2 = A.scrollSteps(() => 0.1);
  const st3 = A.scrollSteps(() => 0.9);
  const sUrl = A.httpScrollUrl('weather today');
  const qKey = A.queryKey('Weather, today!');
  const qSeen1 = A.querySeen('weather today', ['Weather Today!']);
  const qSeen2 = A.querySeen('weather today 2026', ['weather today']);
  const qSeen3 = A.querySeen('news today', ['weather today']);
  add('humanSearch', tChunks.join('|') === 'weath|weather t|weather today' && tChunks3.join('|') === 'how|how to|how to make|how to make pizza' && tDelays.join('|') === '150|150|150' && tDelays2.join('|') === '242|242' && rLink === 'https://www.example.com/guide?x=1&y=2' && rNone === '' && sLow === true && sHigh === false && oLow === true && oHigh === false && st2.join('|') === '50|100' && st3.join('|') === '33|67|100' && sUrl === 'https://www.bing.com/search?q=weather%20today&first=11&FORM=PERE' && qKey === 'weather today' && qSeen1 === true && qSeen2 === true && qSeen3 === false,
    JSON.stringify({ tChunks, tChunks3, tDelays, tDelays2, rLink, rNone, sLow, sHigh, oLow, oHigh, st2, st3, sUrl, qKey, qSeen1, qSeen2, qSeen3 }));

  // 27. 3.7.0: the monthly report: this month vs last month, best day, month days and the goal in dollars
  const moGoal = { title: '1 month Game Pass Ultimate', have: 3200, need: 15000, pace: 120, coupon: 0, rate: { perDollar: 1300, symbol: '$' } };
  const moRec = A.monthRecap(wHist, wToday, { days: 111, atRisk: false }, moGoal);
  const moSame = A.monthRecap({ '2026-11-20': { today: 100 }, '2026-12-24': { today: 50 }, '2026-12-25': { today: 50 } }, '2026-12-25', null, null);
  const moNone = A.monthRecap({}, '2026-12-25', null, null);
  add('monthRecap', !!moRec && moRec.thisMonth === 1600 && moRec.lastMonth === 0 && moRec.deltaKind === 'first' && moRec.deltaText === 'first month' && moRec.days === 14 && moRec.avg === 114 && moRec.monthDays.length === 25 && !!moRec.best && moRec.best.earned === 180 && moRec.streakDays === 111 && moRec.range === 'Dec 1 – Dec 25' && !!moRec.goal && moRec.goal.moneyText === '≈ $9.08' && moRec.goal.line === '11,800 pts to go ≈ $9.08 · ~99 days at 120/day' && /^this month \+1,600 pts · avg 114\/day · first month · best day 180 pts on \d\d\/\d\d · streak 111 days$/.test(moRec.text) && !!moSame && moSame.thisMonth === 100 && moSame.lastMonth === 100 && moSame.delta === 0 && moSame.deltaKind === 'same' && moSame.deltaText === 'same as last month' && moNone === null,
    JSON.stringify({ moRec: moRec && { thisMonth: moRec.thisMonth, lastMonth: moRec.lastMonth, deltaText: moRec.deltaText, days: moRec.days, monthDays: moRec.monthDays && moRec.monthDays.length, best: moRec.best, range: moRec.range, goal: moRec.goal, text: moRec.text }, moSame: moSame && moSame.deltaText, moNone }));

  // 28. 3.7.0: the report card flips between the weekly and the monthly report
  // 3.8.0: the flip button cycles week, month and year
  const keepMo = { points: A.stats.points, streak: A.stats.streak, today: A.stats.today };
  window.GM_setValue('ra_pts_v1', JSON.stringify(wHist));
  A.stats.points = 3200; A.stats.signedIn = true; A.stats.today = 120; A.stats.streak = 111;
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const moCard = sh && sh.querySelector('.weekrecap');
  const moViewBtn = moCard && moCard.querySelector('.wr-view');
  const moCopyBtn = moCard && moCard.querySelector('.wr-copy');
  const moWeekTitle = moCard && moCard.querySelector('.wr-title') ? moCard.querySelector('.wr-title').textContent : '';
  const moWeekCopy = moCopyBtn ? moCopyBtn.textContent : '';
  if (moViewBtn) moViewBtn.click();
  const moTitle = moCard && moCard.querySelector('.wr-title') ? moCard.querySelector('.wr-title').textContent : '';
  const moThisLabel = moCard && moCard.querySelector('.wr-stat:nth-child(1) .wr-label') ? moCard.querySelector('.wr-stat:nth-child(1) .wr-label').textContent : '';
  const moPrevLabel = moCard && moCard.querySelector('.wr-stat:nth-child(2) .wr-label') ? moCard.querySelector('.wr-stat:nth-child(2) .wr-label').textContent : '';
  const moThis = moCard && moCard.querySelector('.wr-val.pts') ? moCard.querySelector('.wr-val.pts').textContent : '';
  const moPrev = moCard && moCard.querySelector('.wr-val.prev') ? moCard.querySelector('.wr-val.prev').textContent : '';
  const moDelta = moCard && moCard.querySelector('.wr-delta') ? moCard.querySelector('.wr-delta').textContent : '';
  const moViewTxt = moViewBtn ? moViewBtn.textContent : '';
  const moCopyTxt = moCopyBtn ? moCopyBtn.textContent : '';
  const moRange = moCard && moCard.querySelector('.wr-range') ? moCard.querySelector('.wr-range').textContent : '';
  if (moViewBtn) moViewBtn.click();
  const moYearTitle = moCard && moCard.querySelector('.wr-title') ? moCard.querySelector('.wr-title').textContent : '';
  if (moViewBtn) moViewBtn.click();
  const moBackTitle = moCard && moCard.querySelector('.wr-title') ? moCard.querySelector('.wr-title').textContent : '';
  const moBackCopy = moCopyBtn ? moCopyBtn.textContent : '';
  A.stats.points = keepMo.points; A.stats.streak = keepMo.streak; A.stats.today = keepMo.today;
  window.GM_deleteValue('ra_pts_v1');
  A.render();
  add('monthCard', moWeekTitle === 'Weekly report' && moWeekCopy === 'copy week' && moTitle === 'Monthly report' && moThisLabel === 'this month' && moPrevLabel === 'last month' && moThis === '+1,600 pts' && moPrev === '+0 pts' && moDelta === 'first month' && moViewTxt === 'year' && moCopyTxt === 'copy month' && moRange === 'Dec 1 – Dec 25' && moYearTitle === 'Yearly report' && moBackTitle === 'Weekly report' && moBackCopy === 'copy week',
    JSON.stringify({ moWeekTitle, moWeekCopy, moTitle, moThisLabel, moPrevLabel, moThis, moPrev, moDelta, moViewTxt, moCopyTxt, moRange, moYearTitle, moBackTitle, moBackCopy }));

  // 29. 3.7.0: the copy button copies the report as plain text
  const keepC = { points: A.stats.points, streak: A.stats.streak, today: A.stats.today };
  window.GM_setValue('ra_pts_v1', JSON.stringify(wHist));
  A.stats.points = 3200; A.stats.signedIn = true; A.stats.today = 120; A.stats.streak = 111;
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const cCard = sh && sh.querySelector('.weekrecap');
  const cBtn = cCard && cCard.querySelector('.wr-copy');
  const cSay = cCard && cCard.querySelector('.wr-say');
  const cMoney = A.moneySummary(wHist, wToday, A.stats, null);
  const cText = A.recapText(A.weekRecap(wHist, wToday, { days: 111, atRisk: false }, null), { days: {} }, cMoney, 'week');
  const cMonthText = A.recapText(A.monthRecap(wHist, wToday, { days: 111, atRisk: false }, null), { days: {} }, cMoney, 'month');
  if (cBtn) cBtn.click();
  let cFlash = '';
  let cCopied = '';
  let cLive = '';
  for (let i = 0; i < 30; i += 1) {
    await new Promise((r) => setTimeout(r, 16));
    cFlash = cBtn ? cBtn.textContent : '';
    cCopied = cBtn ? cBtn.getAttribute('data-copied') : '';
    cLive = cSay ? cSay.textContent : '';
    if (cFlash === 'copied' && cLive === 'Report copied') break;
  }
  let cClip = '';
  try { cClip = await navigator.clipboard.readText(); } catch (e) { cClip = ''; }
  A.stats.points = keepC.points; A.stats.streak = keepC.streak; A.stats.today = keepC.today;
  window.GM_deleteValue('ra_pts_v1');
  A.render();
  add('copyRecap', /^Weekly report · [A-Z][a-z]{2} \d{1,2} – [A-Z][a-z]{2} \d{1,2}\n\+900 pts · avg 129\/day · ≈ \$0\.90\n/.test(cText) && /^Monthly report · Dec 1 – Dec 25\n\+1,600 pts · avg 114\/day · ≈ \$1\.60\n/.test(cMonthText) && cFlash === 'copied' && cCopied === 'yes' && cLive === 'Report copied' && cClip.replace(/\r\n/g, '\n') === cText,
    JSON.stringify({ cFlash, cCopied, cLive, cClip: cClip.slice(0, 80), cText: cText.slice(0, 80), cMonthText: cMonthText.slice(0, 80) }));

  // 30. 3.7.0: human search extras: scroll plan with an up step, mouse path, read delay, typing plan with a typo
  const spLow = A.scrollPlan(() => 0.1);
  const spHigh = A.scrollPlan(() => 0.9);
  const mp = A.mousePath({ left: 100, top: 200, width: 200, height: 40 }, () => 0.5);
  const rc = A.resultCount(rHtml);
  const rd = A.readDelay(rHtml, () => 0.5);
  const tpLow = A.typingPlan('weather today', () => 0.1);
  const tpHigh = A.typingPlan('weather today', () => 0.9);
  const ty = A.typoOf('weather t');
  add('humanMouse', spLow.join('|') === '50|100|62' && spHigh.join('|') === '33|67|100' && mp.length === 4 && mp[3].x === 200 && mp[3].y === 222 && rc === 3 && rd === 1370 && tpLow.join('|') === 'weath|weather u|weather t|weather today' && tpHigh.join('|') === 'weath|weather t|weather today' && ty === 'weather u',
    JSON.stringify({ spLow, spHigh, mp, rc, rd, tpLow, tpHigh, ty }));

  // 31. 3.7.0: the goal line shows the missing points in dollars when the catalog has a rate
  const gm = A.goalTracker({ title: '1 month Game Pass Ultimate', have: 9346, need: 15000, pace: 120, coupon: 0, rate: { perDollar: 1200, symbol: '$' } }, '2026-12-25');
  const gmNo = A.goalTracker({ title: '1 month Game Pass Ultimate', have: 9346, need: 15000, pace: 120, coupon: 0 }, '2026-12-25');
  const gmDone = A.goalTracker({ title: '1 month Game Pass Ultimate', have: 15000, need: 15000, pace: 120, coupon: 0, rate: { perDollar: 1200, symbol: '$' } }, '2026-12-25');
  add('goalMoney', !!gm && gm.missing === 5654 && gm.moneyText === '≈ $4.71' && gm.line === '5,654 pts to go ≈ $4.71 · ~48 days at 120/day' && !!gmNo && gmNo.moneyText === '' && gmNo.line === '5,654 pts to go · ~48 days at 120/day' && !!gmDone && gmDone.moneyText === '' && gmDone.line === 'goal reached · 15,000 pts',
    JSON.stringify({ gm, gmNo: gmNo && gmNo.line, gmDone: gmDone && gmDone.line }));

  // 32. 3.8.0: the yearly report: this year vs last year, the best month, the best day and the goal
  const yGoal = { title: '1 month Game Pass Ultimate', have: 3200, need: 15000, pace: 120, coupon: 0, rate: { perDollar: 1300, symbol: '$' } };
  const yHist = { '2025-12-20': { today: 100 }, '2026-01-10': { today: 50 }, '2026-02-14': { today: 200 }, '2026-12-24': { today: 120 }, '2026-12-25': { today: 180 } };
  const yRec = A.yearRecap(yHist, '2026-12-25', { days: 111, atRisk: false }, yGoal);
  const ySame = A.yearRecap({ '2025-12-20': { today: 100 }, '2026-12-24': { today: 50 }, '2026-12-25': { today: 50 } }, '2026-12-25', null, null);
  const yNone = A.yearRecap({}, '2026-12-25', null, null);
  add('yearRecap', !!yRec && yRec.range === '2026' && yRec.thisYear === 550 && yRec.lastYear === 100 && yRec.days === 4 && yRec.prevDays === 1 && yRec.delta === 450 && yRec.deltaKind === 'up' && yRec.deltaText === '+450 pts vs last year' && yRec.deltaPct === 450 && yRec.avg === 138 && !!yRec.best && yRec.best.earned === 200 && yRec.best.label === '02/14' && !!yRec.bestMonth && yRec.bestMonth.label === 'Dec' && yRec.bestMonth.earned === 300 && yRec.yearMonths.length === 12 && yRec.yearMonths[0].key === '2026-01' && yRec.yearMonths[0].earned === 50 && yRec.yearMonths[1].earned === 200 && yRec.yearMonths[11].earned === 300 && yRec.yearMonths[11].current === true && yRec.streakDays === 111 && !!yRec.goal && yRec.goal.moneyText === '≈ $9.08' && yRec.goal.line === '11,800 pts to go ≈ $9.08 · ~99 days at 120/day' && yRec.text === 'this year +550 pts · avg 138/day · last year +100 pts · +450 pts vs last year · best month Dec 300 pts · streak 111 days' && !!ySame && ySame.deltaKind === 'same' && ySame.deltaText === 'same as last year' && yNone === null,
    JSON.stringify({ yRec: yRec && { thisYear: yRec.thisYear, lastYear: yRec.lastYear, days: yRec.days, prevDays: yRec.prevDays, deltaText: yRec.deltaText, avg: yRec.avg, best: yRec.best, bestMonth: yRec.bestMonth, months: yRec.yearMonths && yRec.yearMonths.length, text: yRec.text }, ySame: ySame && ySame.deltaText, yNone }));

  // 33. 3.8.0: the report card flips week, month and year
  await new Promise((r) => setTimeout(r, 2000));
  window.__raAdvance(2000);
  const keepY = { points: A.stats.points, streak: A.stats.streak, today: A.stats.today };
  window.GM_setValue('ra_pts_v1', JSON.stringify(wHist));
  A.stats.points = 3200; A.stats.signedIn = true; A.stats.today = 120; A.stats.streak = 111;
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const yCard = sh && sh.querySelector('.weekrecap');
  const yViewBtn = yCard && yCard.querySelector('.wr-view');
  const yCopyBtn = yCard && yCard.querySelector('.wr-copy');
  if (yViewBtn) yViewBtn.click();
  if (yViewBtn) yViewBtn.click();
  const yTitle = yCard && yCard.querySelector('.wr-title') ? yCard.querySelector('.wr-title').textContent : '';
  const yThisLabel = yCard && yCard.querySelector('.wr-stat:nth-child(1) .wr-label') ? yCard.querySelector('.wr-stat:nth-child(1) .wr-label').textContent : '';
  const yPrevLabel = yCard && yCard.querySelector('.wr-stat:nth-child(2) .wr-label') ? yCard.querySelector('.wr-stat:nth-child(2) .wr-label').textContent : '';
  const yThis = yCard && yCard.querySelector('.wr-val.pts') ? yCard.querySelector('.wr-val.pts').textContent : '';
  const yPrev = yCard && yCard.querySelector('.wr-val.prev') ? yCard.querySelector('.wr-val.prev').textContent : '';
  const yBest = yCard && yCard.querySelector('.wr-val.best') ? yCard.querySelector('.wr-val.best').textContent : '';
  const yBestLabel = yCard && yCard.querySelector('.wr-stat:nth-child(3) .wr-label') ? yCard.querySelector('.wr-stat:nth-child(3) .wr-label').textContent : '';
  const yDelta = yCard && yCard.querySelector('.wr-delta') ? yCard.querySelector('.wr-delta').textContent : '';
  const yRange = yCard && yCard.querySelector('.wr-range') ? yCard.querySelector('.wr-range').textContent : '';
  const yViewTxt = yViewBtn ? yViewBtn.textContent : '';
  const yCopyTxt = yCopyBtn ? yCopyBtn.textContent : '';
  const yTitleTip = yCard ? yCard.title : '';
  if (yViewBtn) yViewBtn.click();
  const yBackTitle = yCard && yCard.querySelector('.wr-title') ? yCard.querySelector('.wr-title').textContent : '';
  const yBackCopy = yCopyBtn ? yCopyBtn.textContent : '';
  A.stats.points = keepY.points; A.stats.streak = keepY.streak; A.stats.today = keepY.today;
  window.GM_deleteValue('ra_pts_v1');
  A.render();
  add('yearCard', yTitle === 'Yearly report' && yThisLabel === 'this year' && yPrevLabel === 'last year' && yThis === '+1,600 pts' && yPrev === '+0 pts' && yBest === '1,600 pts' && yBestLabel === 'best · Dec' && yDelta === 'first year' && yRange === '2026' && yViewTxt === 'week' && yCopyTxt === 'copy year' && /^this year \+1,600 pts · avg 114\/day · first year · best month Dec 1,600 pts · streak 111 days · 2026$/.test(yTitleTip) && yBackTitle === 'Weekly report' && yBackCopy === 'copy week',
    JSON.stringify({ yTitle, yThisLabel, yPrevLabel, yThis, yPrev, yBest, yBestLabel, yDelta, yRange, yViewTxt, yCopyTxt, yTitleTip, yBackTitle, yBackCopy }));

  // 34. 3.8.0: the copy button copies the yearly report as plain text
  const keepCY = { points: A.stats.points, streak: A.stats.streak, today: A.stats.today };
  window.GM_setValue('ra_pts_v1', JSON.stringify(wHist));
  A.stats.points = 3200; A.stats.signedIn = true; A.stats.today = 120; A.stats.streak = 111;
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const cyCard = sh && sh.querySelector('.weekrecap');
  const cyView = cyCard && cyCard.querySelector('.wr-view');
  if (cyView) cyView.click();
  if (cyView) cyView.click();
  const cyBtn = cyCard && cyCard.querySelector('.wr-copy');
  const cySay = cyCard && cyCard.querySelector('.wr-say');
  const cyMoney = A.moneySummary(wHist, wToday, A.stats, null);
  const cyText = A.recapText(A.yearRecap(wHist, wToday, { days: 111, atRisk: false }, null), { days: {} }, cyMoney, 'year');
  if (cyBtn) cyBtn.click();
  await new Promise((r) => setTimeout(r, 120));
  const cyFlash = cyBtn ? cyBtn.textContent : '';
  const cyCopied = cyBtn ? cyBtn.getAttribute('data-copied') : '';
  const cyLive = cySay ? cySay.textContent : '';
  let cyClip = '';
  try { cyClip = await navigator.clipboard.readText(); } catch (e) { cyClip = ''; }
  A.stats.points = keepCY.points; A.stats.streak = keepCY.streak; A.stats.today = keepCY.today;
  window.GM_deleteValue('ra_pts_v1');
  A.render();
  add('copyYear', /^Yearly report · 2026\n\+1,600 pts · avg 114\/day · ≈ \$1\.60\n/.test(cyText) && cyFlash === 'copied' && cyCopied === 'yes' && cyLive === 'Report copied' && cyClip.replace(/\r\n/g, '\n') === cyText,
    JSON.stringify({ cyFlash, cyCopied, cyLive, cyClip: cyClip.slice(0, 80), cyText: cyText.slice(0, 80) }));

  // 35. 3.8.0: related searches from the results page and the thinking pause
  const relHtml = '<html><body><div class="b_rs"><h2>Related searches</h2><ul><li><a href="/search?q=weather+today+radar&amp;FORM=QSRE1">Weather today radar</a></li><li><a href="/search?q=weather+today+map&amp;FORM=QSRE2">Weather today map</a></li></ul></div><a href="/search?q=weather+today&amp;FORM=QSRE3">Weather today</a><a href="/search?q=other&amp;FORM=QBRE">other</a></body></html>';
  const relList = A.relatedQueries(relHtml);
  const relNone = A.relatedQueries('<html><body>no related searches</body></html>');
  A.state.relatedQueue = [];
  const relAdded = A.noteRelated(relHtml);
  const relQueue = (A.state.relatedQueue || []).slice();
  const relAgain = A.noteRelated(relHtml);
  const relTake = A.takeRelated();
  const relLeft = (A.state.relatedQueue || []).slice();
  const realRnd = Math.random;
  Math.random = () => 0.1;
  const relPick = A.pickQueryNow();
  Math.random = realRnd;
  A.state.relatedQueue = [];
  const tp0 = A.thinkingPause(() => 0);
  const tp5 = A.thinkingPause(() => 0.5);
  const tp1 = A.thinkingPause(() => 1);
  add('relatedSearch', relList.join('|') === 'weather today radar|weather today map|weather today' && relNone.length === 0 && relAdded === 3 && relQueue.join('|') === 'weather today radar|weather today map|weather today' && relAgain === 0 && relTake === 'weather today radar' && relLeft.join('|') === 'weather today map|weather today' && relPick === 'weather today map' && tp0 === 200 && tp5 === 400 && tp1 === 600,
    JSON.stringify({ relList, relNone, relAdded, relQueue, relAgain, relTake, relLeft, relPick, tp0, tp5, tp1 }));

  // 36. 3.9.0: quiet hours: the window, the wrap past midnight and the next end
  const qNow = new Date(2026, 11, 25, 3, 30, 0, 0).getTime();
  const qDay = new Date(2026, 11, 25, 12, 0, 0, 0).getTime();
  const qLate = new Date(2026, 11, 25, 23, 0, 0, 0).getTime();
  const qIn = A.inQuietHours(qNow, 0, 7);
  const qOut = A.inQuietHours(qDay, 0, 7);
  const qWrap = A.inQuietHours(qLate, 22, 6);
  const qWrapOut = A.inQuietHours(qDay, 22, 6);
  const qEmpty = A.inQuietHours(qNow, 5, 5);
  const qEnd = A.quietEndAt(qNow, 0, 7);
  const qEndWrap = A.quietEndAt(qLate, 22, 6);
  const qOn = A.quietNow(qNow, { quietHours: true, quietFrom: 0, quietTo: 7 });
  const qOff = A.quietNow(qNow, { quietHours: false, quietFrom: 0, quietTo: 7 });
  const qDayNow = A.quietNow(qDay, { quietHours: true, quietFrom: 0, quietTo: 7 });
  add('quietHours', qIn === true && qOut === false && qWrap === true && qWrapOut === false && qEmpty === false && qEnd === new Date(2026, 11, 25, 7, 0, 0, 0).getTime() && qEndWrap === new Date(2026, 11, 26, 6, 0, 0, 0).getTime() && qOn === qEnd && qOff === 0 && qDayNow === 0,
    JSON.stringify({ qIn, qOut, qWrap, qWrapOut, qEmpty, qEnd, qEndWrap, qOn, qOff, qDayNow }));

  // 37. 3.9.0: the year in points: 53 weeks of cells and the Advanced box
  const ymHist = {};
  for (let b = 0; b < 400; b += 1) {
    const d = new Date(2026, 11, 25, 12, 0, 0, 0); d.setDate(d.getDate() - b);
    const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (b % 3 === 0) ymHist[k] = { today: 100 + (b % 5) * 50 };
  }
  const ym = A.yearHeatmap(ymHist, '2026-12-25');
  const ymNone = A.yearHeatmap({}, '2026-12-25');
  const keepYM = { points: A.stats.points, streak: A.stats.streak, today: A.stats.today, signedIn: A.stats.signedIn };
  window.GM_setValue('ra_pts_v1', JSON.stringify(ymHist));
  A.stats.points = 3200; A.stats.signedIn = true; A.stats.today = 120; A.stats.streak = 111;
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const ymBox = sh && sh.querySelector('.yearmap');
  const ymHead = sh && sh.querySelector('.yearmap-head');
  const ymCells = ymBox ? ymBox.querySelectorAll('.ym-grid .ym-cell') : [];
  const ymMonths = ymBox ? ymBox.querySelectorAll('.ym-months .ym-m') : [];
  const ymSum = ymBox ? ymBox.querySelector('.ym-sum') : null;
  const ymRect = ymBox ? ymBox.getBoundingClientRect() : null;
  const ymGrid = ymBox ? ymBox.querySelector('.ym-grid') : null;
  const ymGridRect = ymGrid ? ymGrid.getBoundingClientRect() : null;
  const ymCard = sh && sh.querySelector('.card');
  const ymCardRect = ymCard ? ymCard.getBoundingClientRect() : null;
  const ymShown = shown(ymBox) && shown(ymHead);
  const ymInside = !!ymRect && !!ymGridRect && !!ymCardRect && ymGridRect.left >= ymRect.left - 0.5 && ymGridRect.right <= ymRect.right + 0.5 && ymGridRect.right <= ymCardRect.right + 0.5;
  const ymToday = ymBox ? ymBox.querySelectorAll('.ym-grid .ym-cell.today').length : 0;
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const ymSimpleHidden = !shown(sh && sh.querySelector('.yearmap')) && !shown(sh && sh.querySelector('.yearmap-head'));
  A.stats.points = keepYM.points; A.stats.streak = keepYM.streak; A.stats.today = keepYM.today; A.stats.signedIn = keepYM.signedIn;
  window.GM_deleteValue('ra_pts_v1');
  A.render();
  add('yearMap', !!ym && ym.weeks.length === 53 && ym.cells.length === ym.weeks.reduce((n, w) => n + w.length, 0) && ym.cells.length >= 365 && ym.cells.length <= 371 && ym.total > 0 && ym.days > 0 && !!ym.best && ym.best.earned === ym.max && ym.months.length >= 12 && ym.start <= ym.end && ym.end === '2026-12-25' && ymNone === null && ymShown && ymCells.length === ym.cells.length && ymMonths.length === ym.months.length && ymToday === 1 && !!ymSum && ymSum.textContent.indexOf(A.fmtPts(ym.total) + ' pts') === 0 && ymInside && ymSimpleHidden,
    JSON.stringify({ weeks: ym && ym.weeks.length, cells: ym && ym.cells.length, total: ym && ym.total, days: ym && ym.days, best: ym && ym.best, months: ym && ym.months.length, start: ym && ym.start, end: ym && ym.end, ymNone, ymShown, domCells: ymCells.length, domMonths: ymMonths.length, ymToday, sum: ymSum && ymSum.textContent, ymInside, gridW: ymGridRect && Math.round(ymGridRect.width), boxW: ymRect && Math.round(ymRect.width), cardW: ymCardRect && Math.round(ymCardRect.width), ymSimpleHidden }));

  // 38. 3.9.0: the goal glow: one celebration per goal and the reached class
  const ggState = { goalCelebrated: '' };
  const ggGoal = { id: 'g1', title: '1 month Game Pass Ultimate' };
  const ggHit = { reached: true, percent: 100 };
  const ggFirst = A.goalCelebrate(ggState, ggGoal, ggHit);
  const ggSecond = A.goalCelebrate(ggState, ggGoal, ggHit);
  const ggReset = A.goalCelebrate(ggState, ggGoal, { reached: false, percent: 80 });
  const ggAgain = A.goalCelebrate(ggState, ggGoal, ggHit);
  const ggOther = A.goalCelebrate(ggState, { id: 'g2', title: 'Other' }, ggHit);
  const ggNone = A.goalCelebrate(ggState, null, ggHit);
  const keepGG = { points: A.stats.points, signedIn: A.stats.signedIn, goalCelebrated: A.state.goalCelebrated };
  A.stats.points = 5000; A.stats.signedIn = true;
  A.state.goalCelebrated = '';
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const ggEdit = sh && sh.querySelector('.goal-edit');
  if (ggEdit) ggEdit.click();
  const ggName = sh && sh.querySelector('.goal-cname');
  const ggPts = sh && sh.querySelector('.goal-cpts');
  const ggSel = sh && sh.querySelector('.goal-select');
  const ggSave = sh && sh.querySelector('.goal-save');
  if (ggSel) { ggSel.value = 'custom'; ggSel.dispatchEvent(new Event('change', { bubbles: true })); }
  if (ggName) ggName.value = 'Test reward';
  if (ggPts) ggPts.value = '1000';
  if (ggSave) ggSave.click();
  const ggBox = sh && sh.querySelector('.goal');
  const ggReady = sh && sh.querySelector('.goal-ready');
  const ggReachedCls = !!(ggBox && ggBox.classList.contains('reached'));
  const ggReadyShown = shown(ggReady);
  const ggReadyTxt = ggReady ? ggReady.textContent : '';
  const ggCelebrated = A.state.goalCelebrated;
  const ggClear = sh && sh.querySelector('.goal-clear');
  if (ggClear) ggClear.click();
  A.stats.points = keepGG.points; A.stats.signedIn = keepGG.signedIn; A.state.goalCelebrated = keepGG.goalCelebrated;
  A.render();
  add('goalGlow', ggFirst === true && ggSecond === false && ggReset === false && ggAgain === true && ggOther === true && ggNone === false && ggReachedCls && ggReadyShown && ggReadyTxt === 'you can redeem it now' && ggCelebrated === 'Test reward',
    JSON.stringify({ ggFirst, ggSecond, ggReset, ggAgain, ggOther, ggNone, ggReachedCls, ggReadyShown, ggReadyTxt, ggCelebrated }));

  // 39. 3.9.0: the distraction pause: 0 most of the time, 60 to 180 seconds now and then
  const dp0 = A.distractionPause(() => 0.5);
  const dpEdge = A.distractionPause(() => 0.08);
  const dpMin = A.distractionPause((() => { let i = 0; return () => (i++ === 0 ? 0.01 : 0); })());
  const dpMax = A.distractionPause((() => { let i = 0; return () => (i++ === 0 ? 0.01 : 1); })());
  const dpRand = A.distractionPause();
  add('distraction', dp0 === 0 && dpEdge === 0 && dpMin === 60000 && dpMax === 180000 && dpRand >= 0 && dpRand <= 180000,
    JSON.stringify({ dp0, dpEdge, dpMin, dpMax, dpRand }));

  // 40. 3.10.0: the daily target: hit when today reaches it, the ring follows it
  const dt0 = A.dailyTargetHit(120, 150);
  const dtEq = A.dailyTargetHit(150, 150);
  const dtOver = A.dailyTargetHit(160, 150);
  const dtOff = A.dailyTargetHit(120, 0);
  const dtNull = A.dailyTargetHit(null, 150);
  const dtNeg = A.dailyTargetHit(120, -5);
  const keepDT = { points: A.stats.points, today: A.stats.today, desktop: A.stats.desktop, desktopMax: A.stats.desktopMax, mobile: A.stats.mobile, mobileMax: A.stats.mobileMax, signedIn: A.stats.signedIn, dailyTarget: A.state.dailyTarget, weekendOff: A.state.weekendOff, autoDaily: A.state.autoDaily, autoPaused: A.state.autoPaused };
  A.stats.points = 9346; A.stats.signedIn = true; A.stats.today = 120; A.stats.desktop = 120; A.stats.desktopMax = 200; A.stats.mobile = 0; A.stats.mobileMax = 0;
  A.state.dailyTarget = 150; A.state.weekendOff = false; A.state.autoDaily = false; A.state.autoPaused = false;
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const dtSimple = { num: sh.querySelector('.meter-num').textContent, of: sh.querySelector('.meter-of').textContent, label: sh.querySelector('.hero-label').textContent, hit: sh.querySelector('.meter').getAttribute('data-hit'), field: shown(sh.querySelector('.field.daily')) };
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const dtField = sh.querySelector('.field.daily');
  const dtInput = dtField ? dtField.querySelector('input') : null;
  const dtAdv = { num: sh.querySelector('.meter-num').textContent, of: sh.querySelector('.meter-of').textContent, label: sh.querySelector('.hero-label').textContent, hit: sh.querySelector('.meter').getAttribute('data-hit'), field: shown(dtField), fieldLabel: dtField ? dtField.querySelector('label span').textContent : '', value: dtInput ? dtInput.value : '', ring: getComputedStyle(sh.querySelector('.ring-fill')).stroke };
  A.state.dailyTarget = 100;
  A.render();
  await new Promise((r) => setTimeout(r, 450));
  const dtHit = { hit: sh.querySelector('.meter').getAttribute('data-hit'), ring: getComputedStyle(sh.querySelector('.ring-fill')).stroke, status: sh.querySelector('.status').textContent };
  A.state.dailyTarget = keepDT.dailyTarget; A.state.weekendOff = keepDT.weekendOff; A.state.autoDaily = keepDT.autoDaily; A.state.autoPaused = keepDT.autoPaused;
  A.stats.points = keepDT.points; A.stats.today = keepDT.today; A.stats.desktop = keepDT.desktop; A.stats.desktopMax = keepDT.desktopMax; A.stats.mobile = keepDT.mobile; A.stats.mobileMax = keepDT.mobileMax; A.stats.signedIn = keepDT.signedIn;
  A.render();
  add('dailyTarget', dt0 === false && dtEq === true && dtOver === true && dtOff === false && dtNull === false && dtNeg === false && dtSimple.num === '120' && dtSimple.of === 'of 150 pts' && dtSimple.label === 'Daily target' && dtSimple.hit === 'false' && dtSimple.field === false && dtAdv.num === '120' && dtAdv.of === 'of 150 pts' && dtAdv.label === 'Daily target' && dtAdv.hit === 'false' && dtAdv.field === true && dtAdv.fieldLabel === 'Daily target (0 = off)' && dtAdv.value === '150' && dtAdv.ring === 'rgb(233, 176, 74)' && dtHit.hit === 'true' && (dtHit.ring === 'rgb(103, 211, 145)' || /^rgb\(\d+, \d+, \d+\)$/.test(dtHit.ring)) && dtHit.status === 'Daily target reached · 100 pts · resumes after reset.',
    JSON.stringify({ dt0, dtEq, dtOver, dtOff, dtNull, dtNeg, dtSimple, dtAdv, dtHit }));

  // 41. 3.10.0: weekend off: Saturday and Sunday wait for Monday 00:00 local
  const wkSat = new Date(2026, 11, 26, 12, 0, 0, 0).getTime();
  const wkSun = new Date(2026, 11, 27, 23, 30, 0, 0).getTime();
  const wkFri = new Date(2026, 11, 25, 12, 0, 0, 0).getTime();
  const wkMon = new Date(2026, 11, 28, 0, 0, 0, 0).getTime();
  const wkSatOn = A.weekendOffNow(wkSat, { weekendOff: true });
  const wkSunOn = A.weekendOffNow(wkSun, { weekendOff: true });
  const wkFriOn = A.weekendOffNow(wkFri, { weekendOff: true });
  const wkSatOff = A.weekendOffNow(wkSat, { weekendOff: false });
  const wkNone = A.weekendOffNow(wkSat, {});
  const keepWK = { dailyTarget: A.state.dailyTarget, weekendOff: A.state.weekendOff, autoDaily: A.state.autoDaily, autoPaused: A.state.autoPaused };
  A.state.dailyTarget = 0; A.state.weekendOff = true; A.state.autoDaily = false; A.state.autoPaused = false;
  window.__raAdvance(24 * 3600000);
  A.render();
  const wkBtn = sh.querySelector('.weekendoff');
  const wkAdv = { btn: shown(wkBtn), text: wkBtn ? wkBtn.textContent : '', pressed: wkBtn ? wkBtn.getAttribute('aria-pressed') : '', on: wkBtn ? wkBtn.classList.contains('on') : null, status: sh.querySelector('.status').textContent };
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const wkSimple = { btn: shown(sh.querySelector('.weekendoff')), status: sh.querySelector('.status').textContent };
  if (uiOf() !== 'advanced') uiClick();
  window.__raAdvance(-24 * 3600000);
  A.state.dailyTarget = keepWK.dailyTarget; A.state.weekendOff = keepWK.weekendOff; A.state.autoDaily = keepWK.autoDaily; A.state.autoPaused = keepWK.autoPaused;
  A.render();
  add('weekendOff', wkSatOn === wkMon && wkSunOn === wkMon && wkFriOn === 0 && wkSatOff === 0 && wkNone === 0 && wkAdv.btn === true && wkAdv.text === 'weekend off' && wkAdv.pressed === 'true' && wkAdv.on === true && /^Weekend off · resumes Mon 00:00 \(1d 11h 5[89]m\)\.$/.test(wkAdv.status) && wkSimple.btn === false && wkSimple.status === 'Weekend off',
    JSON.stringify({ wkSatOn, wkSunOn, wkFriOn, wkSatOff, wkNone, wkAdv, wkSimple }));

  // 42. 3.10.0: quiet hours presets: the window text, the preset index and the select
  const qp0 = A.quietWindowText(0, 7);
  const qp1 = A.quietWindowText(22, 6);
  const qpAt = A.quietPresetAt(23, 7);
  const qpNone = A.quietPresetAt(1, 5);
  const qpList = A.QUIET_PRESETS.map((p) => p[0] + '-' + p[1]).join('|');
  const keepQP = { quietHours: A.state.quietHours, quietFrom: A.state.quietFrom, quietTo: A.state.quietTo };
  A.state.quietHours = true; A.state.quietFrom = 0; A.state.quietTo = 7;
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const qpSel = sh.querySelector('.quietwin');
  const qpOpts = qpSel ? Array.from(qpSel.querySelectorAll('option')).map((o) => o.textContent) : [];
  const qpBefore = { shown: shown(qpSel), value: qpSel ? qpSel.value : '', text: qpSel && qpSel.selectedOptions[0] ? qpSel.selectedOptions[0].textContent : '', opts: qpOpts };
  if (qpSel) { qpSel.value = '2'; qpSel.dispatchEvent(new Event('change', { bubbles: true })); }
  const qpAfter = { from: A.state.quietFrom, to: A.state.quietTo, label: sh.querySelector('.quiethours').textContent, value: sh.querySelector('.quietwin').value };
  A.state.quietFrom = 1; A.state.quietTo = 5;
  A.render();
  const qpCustom = { value: sh.querySelector('.quietwin').value, text: sh.querySelector('.quietwin').selectedOptions[0].textContent, opts: Array.from(sh.querySelectorAll('.quietwin option')).map((o) => o.textContent), label: sh.querySelector('.quiethours').textContent };
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const qpSimple = shown(sh.querySelector('.quietwin'));
  if (uiOf() !== 'advanced') uiClick();
  A.state.quietHours = keepQP.quietHours; A.state.quietFrom = keepQP.quietFrom; A.state.quietTo = keepQP.quietTo;
  A.render();
  add('quietPresets', qp0 === '00–07' && qp1 === '22–06' && qpAt === 2 && qpNone === -1 && qpList === '0-7|22-6|23-7|21-8' && qpBefore.shown === true && qpBefore.value === '0' && qpBefore.text === '00–07' && qpBefore.opts.join('|') === '00–07|22–06|23–07|21–08' && qpAfter.from === 23 && qpAfter.to === 7 && qpAfter.label === 'quiet hours 23–07' && qpAfter.value === '2' && qpCustom.value === 'custom' && qpCustom.text === '01–05' && qpCustom.opts.join('|') === '00–07|22–06|23–07|21–08|01–05' && qpCustom.label === 'quiet hours 01–05' && qpSimple === false,
    JSON.stringify({ qp0, qp1, qpAt, qpNone, qpList, qpBefore, qpAfter, qpCustom, qpSimple }));

  // 43. 3.10.0: pause until tomorrow: the button, the status and the auto resume
  const keepPU = { autoDaily: A.state.autoDaily, autoPaused: A.state.autoPaused, pausedUntil: A.state.pausedUntil, paused: A.state.paused, pausedAt: A.state.pausedAt, autoCooldownUntil: A.state.autoCooldownUntil, running: A.state.running, dailyOnly: A.state.dailyOnly, workTab: A.state.workTab };
  A.state.autoDaily = true; A.state.autoPaused = false; A.state.pausedUntil = 0; A.state.paused = ''; A.state.pausedAt = 0; A.state.running = false; A.state.dailyOnly = false; A.state.workTab = false;
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const puBtn = sh.querySelector('.pauseuntil');
  const puBefore = { shown: shown(puBtn), text: puBtn ? puBtn.textContent : '', pressed: puBtn ? puBtn.getAttribute('aria-pressed') : '', on: puBtn ? puBtn.classList.contains('on') : null };
  const puUntil = A.pauseUntilTomorrow();
  const puAfter = { until: puUntil, paused: A.state.autoPaused, stored: A.state.pausedUntil, pressed: sh.querySelector('.pauseuntil').getAttribute('aria-pressed'), on: sh.querySelector('.pauseuntil').classList.contains('on'), status: sh.querySelector('.status').textContent };
  const puEarly = A.autoRetryPaused(puUntil - 1000);
  const puStill = A.state.autoPaused;
  const puBack = A.autoRetryPaused(puUntil);
  const puDone = { paused: A.state.autoPaused, stored: A.state.pausedUntil, autoDaily: A.state.autoDaily };
  A.state.autoDaily = keepPU.autoDaily; A.state.autoPaused = keepPU.autoPaused; A.state.pausedUntil = keepPU.pausedUntil; A.state.paused = keepPU.paused; A.state.pausedAt = keepPU.pausedAt; A.state.autoCooldownUntil = keepPU.autoCooldownUntil; A.state.running = keepPU.running; A.state.dailyOnly = keepPU.dailyOnly; A.state.workTab = keepPU.workTab;
  A.render();
  add('pauseUntil', puBefore.shown === true && puBefore.text === 'pause until tomorrow' && puBefore.pressed === 'false' && puBefore.on === false && puUntil > Date.now() && puAfter.paused === true && puAfter.stored === puUntil && puAfter.pressed === 'true' && puAfter.on === true && /^Paused until tomorrow · resumes at \d\d:\d\d \(\d+h \d\dm\)\.$/.test(puAfter.status) && puEarly === false && puStill === true && puBack === true && puDone.paused === false && puDone.stored === 0 && puDone.autoDaily === true,
    JSON.stringify({ puBefore, puUntil, puAfter, puEarly, puStill, puBack, puDone }));

  // 44. 3.11.0: snooze: pause auto for one hour, the button, the status and the auto resume
  const keepSN = { autoDaily: A.state.autoDaily, autoPaused: A.state.autoPaused, pausedUntil: A.state.pausedUntil, pausedKind: A.state.pausedKind, paused: A.state.paused, pausedAt: A.state.pausedAt, autoCooldownUntil: A.state.autoCooldownUntil, running: A.state.running, dailyOnly: A.state.dailyOnly, workTab: A.state.workTab, weeklyTarget: A.state.weeklyTarget, dailyTarget: A.state.dailyTarget, weekendOff: A.state.weekendOff, lastNoCreditAt: A.state.lastNoCreditAt };
  A.state.autoDaily = true; A.state.autoPaused = false; A.state.pausedUntil = 0; A.state.pausedKind = ''; A.state.paused = ''; A.state.pausedAt = 0; A.state.autoCooldownUntil = 0; A.state.running = false; A.state.dailyOnly = false; A.state.workTab = false; A.state.weeklyTarget = 0; A.state.dailyTarget = 0; A.state.weekendOff = false; A.state.lastNoCreditAt = 0;
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const snBtn = sh.querySelector('.snooze');
  const snBefore = { shown: shown(snBtn), text: snBtn ? snBtn.textContent : '', pressed: snBtn ? snBtn.getAttribute('aria-pressed') : '', on: snBtn ? snBtn.classList.contains('on') : null };
  const snUntil = A.snoozeAuto();
  const snAfter = { until: snUntil, paused: A.state.autoPaused, stored: A.state.pausedUntil, kind: A.state.pausedKind, pressed: sh.querySelector('.snooze').getAttribute('aria-pressed'), on: sh.querySelector('.snooze').classList.contains('on'), status: sh.querySelector('.status').textContent };
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const snSimple = { btn: shown(sh.querySelector('.snooze')), status: sh.querySelector('.status').textContent };
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const snEarly = A.autoRetryPaused(snUntil - 1000);
  const snStill = A.state.autoPaused;
  const snBack = A.autoRetryPaused(snUntil);
  const snDone = { paused: A.state.autoPaused, stored: A.state.pausedUntil, kind: A.state.pausedKind, autoDaily: A.state.autoDaily };
  const snTomUntil = A.pauseUntilTomorrow();
  const snTom = { kind: A.state.pausedKind, status: sh.querySelector('.status').textContent };
  const snTomBack = A.autoRetryPaused(snTomUntil);
  A.state.autoDaily = keepSN.autoDaily; A.state.autoPaused = keepSN.autoPaused; A.state.pausedUntil = keepSN.pausedUntil; A.state.pausedKind = keepSN.pausedKind; A.state.paused = keepSN.paused; A.state.pausedAt = keepSN.pausedAt; A.state.autoCooldownUntil = keepSN.autoCooldownUntil; A.state.running = keepSN.running; A.state.dailyOnly = keepSN.dailyOnly; A.state.workTab = keepSN.workTab; A.state.weeklyTarget = keepSN.weeklyTarget; A.state.dailyTarget = keepSN.dailyTarget; A.state.weekendOff = keepSN.weekendOff; A.state.lastNoCreditAt = keepSN.lastNoCreditAt;
  A.render();
  add('snooze', snBefore.shown === true && snBefore.text === 'pause 1 hour' && snBefore.pressed === 'false' && snBefore.on === false && A.SNOOZE_MS === 3600000 && snUntil === Date.now() + 3600000 && snAfter.paused === true && snAfter.stored === snUntil && snAfter.kind === 'snooze' && snAfter.pressed === 'true' && snAfter.on === true && /^Paused for 1 hour · resumes at 13:00 \(1h 00m\)\.$/.test(snAfter.status) && snSimple.btn === false && snSimple.status === 'Paused for 1 hour' && snEarly === false && snStill === true && snBack === true && snDone.paused === false && snDone.stored === 0 && snDone.kind === '' && snDone.autoDaily === true && snTom.kind === 'tomorrow' && /^Paused until tomorrow · resumes at \d\d:\d\d \(\d+h \d\dm\)\.$/.test(snTom.status) && snTomBack === true,
    JSON.stringify({ snBefore, snUntil, snAfter, snSimple, snEarly, snStill, snBack, snDone, snTom, snTomBack }));

  // 45. 3.11.0: weekly target: hit when the week reaches it, the field and the status
  const wHist2 = {};
  for (let b = 13; b >= 0; b -= 1) {
    const d = new Date(NOW); d.setDate(d.getDate() - b);
    const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    wHist2[k] = { points: 3200 - b * 100, lifetime: 40000 - b * 100, today: b >= 7 ? 100 : (b === 3 ? 180 : 120) };
  }
  const wtFri = new Date(2026, 11, 25, 12, 0, 0, 0).getTime();
  const wtSat = new Date(2026, 11, 26, 12, 0, 0, 0).getTime();
  const wtSun = new Date(2026, 11, 27, 23, 30, 0, 0).getTime();
  const wtMon = new Date(2026, 11, 28, 0, 0, 0, 0).getTime();
  const wtNextMon = new Date(2027, 0, 4, 0, 0, 0, 0).getTime();
  const wtHit = A.weeklyTargetHit(900, 900);
  const wtLow = A.weeklyTargetHit(899, 900);
  const wtOff = A.weeklyTargetHit(900, 0);
  const wtNull = A.weeklyTargetHit(null, 900);
  const wtFriAt = A.weekResetAt(wtFri);
  const wtSatAt = A.weekResetAt(wtSat);
  const wtSunAt = A.weekResetAt(wtSun);
  const wtMonAt = A.weekResetAt(new Date(2026, 11, 28, 10, 0, 0, 0).getTime());
  const keepWT = { weeklyTarget: A.state.weeklyTarget, dailyTarget: A.state.dailyTarget, weekendOff: A.state.weekendOff, autoDaily: A.state.autoDaily, autoPaused: A.state.autoPaused, pausedUntil: A.state.pausedUntil, pausedKind: A.state.pausedKind, paused: A.state.paused, pausedAt: A.state.pausedAt, autoCooldownUntil: A.state.autoCooldownUntil, running: A.state.running, dailyOnly: A.state.dailyOnly, workTab: A.state.workTab, lastNoCreditAt: A.state.lastNoCreditAt, today: A.stats.today, signedIn: A.stats.signedIn };
  window.GM_setValue('ra_pts_v1', JSON.stringify(wHist2));
  A.stats.signedIn = true; A.stats.today = 120;
  A.state.weeklyTarget = 900; A.state.dailyTarget = 0; A.state.weekendOff = false; A.state.autoDaily = false; A.state.autoPaused = false; A.state.pausedUntil = 0; A.state.pausedKind = ''; A.state.paused = ''; A.state.pausedAt = 0; A.state.autoCooldownUntil = 0; A.state.running = false; A.state.dailyOnly = false; A.state.workTab = false; A.state.lastNoCreditAt = 0;
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const wtField = sh.querySelector('.field.weekly');
  const wtInput = wtField ? wtField.querySelector('input') : null;
  const wtAdv = { shown: shown(wtField), label: wtField ? wtField.querySelector('label span').textContent : '', value: wtInput ? wtInput.value : '', max: wtInput ? wtInput.getAttribute('max') : '', step: wtInput ? wtInput.getAttribute('step') : '', status: sh.querySelector('.status').textContent };
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const wtSimple = { field: shown(sh.querySelector('.field.weekly')), status: sh.querySelector('.status').textContent };
  if (uiOf() !== 'advanced') uiClick();
  A.state.weeklyTarget = 0;
  A.render();
  const wtOffStatus = sh.querySelector('.status').textContent;
  A.state.weeklyTarget = keepWT.weeklyTarget; A.state.dailyTarget = keepWT.dailyTarget; A.state.weekendOff = keepWT.weekendOff; A.state.autoDaily = keepWT.autoDaily; A.state.autoPaused = keepWT.autoPaused; A.state.pausedUntil = keepWT.pausedUntil; A.state.pausedKind = keepWT.pausedKind; A.state.paused = keepWT.paused; A.state.pausedAt = keepWT.pausedAt; A.state.autoCooldownUntil = keepWT.autoCooldownUntil; A.state.running = keepWT.running; A.state.dailyOnly = keepWT.dailyOnly; A.state.workTab = keepWT.workTab; A.state.lastNoCreditAt = keepWT.lastNoCreditAt; A.stats.today = keepWT.today; A.stats.signedIn = keepWT.signedIn;
  window.GM_deleteValue('ra_pts_v1');
  A.render();
  add('weeklyTarget', wtHit === true && wtLow === false && wtOff === false && wtNull === false && wtFriAt === wtMon && wtSatAt === wtMon && wtSunAt === wtMon && wtMonAt === wtNextMon && wtAdv.shown === true && wtAdv.label === 'Weekly target (0 = off)' && wtAdv.value === '900' && wtAdv.max === '5000' && wtAdv.step === '50' && /^Weekly target reached · 900 pts · resumes Mon 00:00 \(2d 11h 5[89]m\)\.$/.test(wtAdv.status) && wtSimple.field === false && wtSimple.status === 'Weekly target reached' && !/^Weekly target reached/.test(wtOffStatus),
    JSON.stringify({ wtHit, wtLow, wtOff, wtNull, wtFriAt, wtSatAt, wtSunAt, wtMonAt, wtAdv, wtSimple, wtOffStatus }));

  // 46. 3.11.0: settings backup: copy and paste the settings and the goal as text
  const sbGoal = { kind: 'reward', id: 'g1', title: 'Test goal', points: 500 };
  const sbTxt = A.settingsExport(A.state, sbGoal, { theme: 'dark', ui: 'advanced', rgb: 'off' });
  let sbJson = null; try { sbJson = JSON.parse(sbTxt); } catch (e) { sbJson = null; }
  const sbKeys = A.SETTINGS_KEYS.join(',');
  const sbBack = A.settingsImport(sbTxt);
  const sbBad = A.settingsImport('not json');
  const sbOther = A.settingsImport('{"app":"other","v":1}');
  const sbClamp = A.settingsImport(JSON.stringify({ app: 'rewards-automator', v: 1, state: { dailyTarget: 9999, weeklyTarget: 99999, minMs: 1000, maxMs: 500, quietFrom: 30, quietTo: 99, desktopCount: 999, mobileCount: -5, bogus: 1 }, goal: { title: '', points: 0 } }));
  const sbNoProg = !!sbJson && sbJson.state && sbJson.state.points === undefined && sbJson.state.history === undefined && sbJson.state.runs === undefined && sbJson.state.log === undefined;
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const sbCopy = sh.querySelector('.copysettings');
  const sbPaste = sh.querySelector('.pastesettings');
  const sbBtns = { copyShown: shown(sbCopy), copyText: sbCopy ? sbCopy.textContent : '', pasteShown: shown(sbPaste), pasteText: sbPaste ? sbPaste.textContent : '' };
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const sbSimple = { copy: shown(sh.querySelector('.copysettings')), paste: shown(sh.querySelector('.pastesettings')) };
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const waitFlash = async (want) => {
    let txt = '';
    for (let i = 0; i < 150; i += 1) {
      await new Promise((r) => setTimeout(r, 20));
      txt = sh.querySelector('.status').textContent;
      if (want.indexOf(txt) >= 0) return txt;
    }
    return txt;
  };
  if (sbCopy) sbCopy.click();
  const sbCopied = await waitFlash(['Settings copied', 'Copy failed']);
  if (sbPaste) sbPaste.click();
  const sbRestored = await waitFlash(['Settings restored', 'Clipboard blocked', 'Not rewards-automator settings']);
  add('settingsBackup', sbKeys === 'autoDaily,dailyTarget,weeklyTarget,weekendOff,quietHours,quietFrom,quietTo,minMs,maxMs,desktopCount,mobileCount,tabTitle,showGoals,hideDone,notify,snoozeMin,customQueries' && !!sbJson && sbJson.app === 'rewards-automator' && sbJson.v === 1 && sbJson.version === '3.49.0' && sbJson.goal && sbJson.goal.title === 'Test goal' && sbJson.goal.points === 500 && sbJson.theme === 'dark' && sbJson.ui === 'advanced' && sbJson.rgb === 'off' && sbNoProg === true && sbBack.ok === true && sbBack.state.dailyTarget === A.state.dailyTarget && sbBack.state.weeklyTarget === A.state.weeklyTarget && sbBack.state.minMs === A.state.minMs && sbBack.state.maxMs === A.state.maxMs && sbBack.state.quietFrom === A.state.quietFrom && sbBack.state.quietTo === A.state.quietTo && sbBack.state.autoDaily === A.state.autoDaily && sbBack.goal && sbBack.goal.title === 'Test goal' && sbBack.goal.points === 500 && sbBack.extra.theme === 'dark' && sbBack.extra.ui === 'advanced' && sbBack.extra.rgb === 'off' && sbBad.ok === false && sbBad.error === 'Not rewards-automator settings' && sbOther.ok === false && sbClamp.ok === true && sbClamp.state.dailyTarget === 1000 && sbClamp.state.weeklyTarget === 5000 && sbClamp.state.minMs === 45000 && sbClamp.state.maxMs === 45000 && sbClamp.state.quietFrom === 23 && sbClamp.state.quietTo === 24 && sbClamp.state.desktopCount === 100 && sbClamp.state.mobileCount === 0 && sbClamp.state.bogus === undefined && sbClamp.goal === null && sbBtns.copyShown === true && sbBtns.copyText === 'copy settings' && sbBtns.pasteShown === true && sbBtns.pasteText === 'paste settings' && sbSimple.copy === false && sbSimple.paste === false && sbCopied === 'Settings copied' && sbRestored === 'Settings restored',
    JSON.stringify({ sbKeys, sbJson: sbJson && { app: sbJson.app, v: sbJson.v, version: sbJson.version, goal: sbJson.goal, theme: sbJson.theme, ui: sbJson.ui, rgb: sbJson.rgb }, sbNoProg, sbBack: sbBack && { ok: sbBack.ok, goal: sbBack.goal, extra: sbBack.extra }, sbBad, sbOther, sbClamp, sbBtns, sbSimple, sbCopied, sbRestored }));

  // 47. 3.11.0: gap presets: one click sets Min (ms) and Max (ms)
  const gp0 = A.gapPresetText(45000, 90000);
  const gp1 = A.gapPresetText(60000, 120000);
  const gp2 = A.gapPresetText(90000, 180000);
  const gp3 = A.gapPresetText(45000, 150000);
  const gpAt0 = A.gapPresetAt(45000, 90000);
  const gpAt1 = A.gapPresetAt(60000, 120000);
  const gpAt2 = A.gapPresetAt(90000, 180000);
  const gpAt3 = A.gapPresetAt(45000, 150000);
  const gpNone = A.gapPresetAt(50000, 100000);
  const gpList = A.GAP_PRESETS.map((p) => p[0] + '-' + p[1]).join('|');
  const keepGP = { minMs: A.state.minMs, maxMs: A.state.maxMs };
  A.state.minMs = 45000; A.state.maxMs = 90000;
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const gpSel = sh.querySelector('.gappreset');
  const gpField = sh.querySelector('.field.gap');
  const gpOpts = gpSel ? Array.from(gpSel.querySelectorAll('option')).map((o) => o.textContent) : [];
  const gpBefore = { shown: shown(gpSel), fieldShown: shown(gpField), label: gpField ? gpField.querySelector('label span').textContent : '', value: gpSel ? gpSel.value : '', text: gpSel && gpSel.selectedOptions[0] ? gpSel.selectedOptions[0].textContent : '', opts: gpOpts };
  if (gpSel) { gpSel.value = '2'; gpSel.dispatchEvent(new Event('change', { bubbles: true })); }
  const gpAfter = { min: A.state.minMs, max: A.state.maxMs, value: sh.querySelector('.gappreset').value, text: sh.querySelector('.gappreset').selectedOptions[0].textContent };
  A.state.minMs = 50000; A.state.maxMs = 100000;
  A.render();
  const gpCustom = { value: sh.querySelector('.gappreset').value, text: sh.querySelector('.gappreset').selectedOptions[0].textContent };
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const gpSimple = shown(sh.querySelector('.gappreset'));
  if (uiOf() !== 'advanced') uiClick();
  A.state.minMs = keepGP.minMs; A.state.maxMs = keepGP.maxMs;
  A.render();
  add('gapPresets', gp0 === '45–90 s' && gp1 === '60–120 s' && gp2 === '90–180 s' && gp3 === '45–150 s' && gpAt0 === 0 && gpAt1 === 1 && gpAt2 === 2 && gpAt3 === 3 && gpNone === -1 && gpList === '45000-90000|60000-120000|90000-180000|45000-150000' && gpBefore.shown === true && gpBefore.fieldShown === true && gpBefore.label === 'Gap preset' && gpBefore.value === '0' && gpBefore.text === '45–90 s' && gpBefore.opts.join('|') === 'custom|45–90 s|60–120 s|90–180 s|45–150 s' && gpAfter.min === 90000 && gpAfter.max === 180000 && gpAfter.value === '2' && gpAfter.text === '90–180 s' && gpCustom.value === 'custom' && gpCustom.text === 'custom' && gpSimple === false,
    JSON.stringify({ gp0, gp1, gp2, gp3, gpAt0, gpAt1, gpAt2, gpAt3, gpNone, gpList, gpBefore, gpAfter, gpCustom, gpSimple }));

  // 48. 3.12.0: my search words: parse, the field, the mix into the searches and the backup
  const cqParse = A.parseCustomQueries(' recipes, Football ; python\nrecipes , ,  ' + 'x'.repeat(80));
  const cqEmpty = A.parseCustomQueries('');
  const cqNull = A.parseCustomQueries(null);
  const cqMany = A.parseCustomQueries(Array.from({ length: 25 }, (_, i) => 'word' + i).join(','));
  const keepCQ = { customQueries: A.state.customQueries, used: JSON.parse(JSON.stringify(A.state.used || {})), recentQueries: Array.isArray(A.state.recentQueries) ? A.state.recentQueries.slice() : null, suggestQueue: Array.isArray(A.state.suggestQueue) ? A.state.suggestQueue.slice() : null, relatedQueue: Array.isArray(A.state.relatedQueue) ? A.state.relatedQueue.slice() : null };
  A.state.customQueries = 'recipes, football, python';
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const cqField = sh.querySelector('.field.custom');
  const cqInput = cqField ? cqField.querySelector('input') : null;
  const cqAdv = { shown: shown(cqField), label: cqField ? cqField.querySelector('label span').textContent : '', value: cqInput ? cqInput.value : '', placeholder: cqInput ? cqInput.getAttribute('placeholder') : '', maxlength: cqInput ? cqInput.getAttribute('maxlength') : '' };
  if (cqInput) { cqInput.value = 'alpha, beta'; cqInput.dispatchEvent(new Event('input', { bubbles: true })); }
  const cqTyped = A.state.customQueries;
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const cqSimple = shown(sh.querySelector('.field.custom'));
  if (uiOf() !== 'advanced') uiClick();
  A.state.customQueries = 'recipes, football, python';
  A.state.used = { date: '', queries: [] };
  A.state.recentQueries = [];
  A.state.suggestQueue = [];
  A.state.relatedQueue = [];
  const realRandCQ = Math.random;
  Math.random = () => 0.01;
  let cqPick = '';
  try { cqPick = A.pickQueryNow(); } catch (e) { cqPick = 'ERR ' + e.message; }
  Math.random = realRandCQ;
  A.state.customQueries = keepCQ.customQueries;
  A.state.used = keepCQ.used;
  if (keepCQ.recentQueries) A.state.recentQueries = keepCQ.recentQueries; else delete A.state.recentQueries;
  if (keepCQ.suggestQueue) A.state.suggestQueue = keepCQ.suggestQueue;
  if (keepCQ.relatedQueue) A.state.relatedQueue = keepCQ.relatedQueue;
  A.render();
  add('customQueries', cqParse.join('|') === 'recipes|Football|python|' + 'x'.repeat(60) && cqEmpty.length === 0 && cqNull.length === 0 && cqMany.length === 20 && cqAdv.shown === true && cqAdv.label === 'My search words' && cqAdv.value === 'recipes, football, python' && cqAdv.maxlength === '300' && /^e\.g\. recipes/.test(cqAdv.placeholder) && cqTyped === 'alpha, beta' && cqSimple === false && (cqPick === 'recipes' || cqPick === 'football' || cqPick === 'python'),
    JSON.stringify({ cqParse, cqEmpty, cqNull, cqMany: cqMany.length, cqAdv, cqTyped, cqSimple, cqPick }));

  // 49. 3.12.0: weekly target progress in the weekly report card
  const wtiLow = A.weeklyTargetInfo(840, 900);
  const wtiHit = A.weeklyTargetInfo(900, 900);
  const wtiOver = A.weeklyTargetInfo(1000, 900);
  const wtiOff = A.weeklyTargetInfo(840, 0);
  const wtiNull = A.weeklyTargetInfo(null, 900);
  const wtiBad = A.weeklyTargetInfo('x', 900);
  const wHist3 = {};
  for (let b = 13; b >= 0; b -= 1) {
    const d = new Date(NOW); d.setDate(d.getDate() - b);
    const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    wHist3[k] = { points: 3200 - b * 100, lifetime: 40000 - b * 100, today: b >= 7 ? 100 : (b === 3 ? 180 : 120) };
  }
  const keepWTI = { weeklyTarget: A.state.weeklyTarget, dailyTarget: A.state.dailyTarget, weekendOff: A.state.weekendOff, autoDaily: A.state.autoDaily, autoPaused: A.state.autoPaused, pausedUntil: A.state.pausedUntil, pausedKind: A.state.pausedKind, paused: A.state.paused, pausedAt: A.state.pausedAt, autoCooldownUntil: A.state.autoCooldownUntil, running: A.state.running, dailyOnly: A.state.dailyOnly, workTab: A.state.workTab, lastNoCreditAt: A.state.lastNoCreditAt, today: A.stats.today, signedIn: A.stats.signedIn };
  window.GM_setValue('ra_pts_v1', JSON.stringify(wHist3));
  A.stats.signedIn = true; A.stats.today = 120;
  A.state.weeklyTarget = 1200; A.state.dailyTarget = 0; A.state.weekendOff = false; A.state.autoDaily = false; A.state.autoPaused = false; A.state.pausedUntil = 0; A.state.pausedKind = ''; A.state.paused = ''; A.state.pausedAt = 0; A.state.autoCooldownUntil = 0; A.state.running = false; A.state.dailyOnly = false; A.state.workTab = false; A.state.lastNoCreditAt = 0;
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const wtiCard = sh.querySelector('.weekrecap');
  for (let k = 0; k < 3 && wtiCard && wtiCard.querySelector('.wr-title') && wtiCard.querySelector('.wr-title').textContent !== 'Weekly report'; k += 1) {
    const vb = wtiCard.querySelector('.wr-view');
    if (vb) vb.click();
  }
  A.render();
  const wtiBox = sh.querySelector('.wr-target');
  const wtiRead = () => ({ shown: shown(wtiBox), hit: wtiBox ? wtiBox.getAttribute('data-hit') : '', pct: wtiBox ? wtiBox.querySelector('.wr-target-pct').textContent : '', fill: wtiBox ? wtiBox.querySelector('.wr-target-fill').style.width : '', line: wtiBox ? wtiBox.querySelector('.wr-target-line').textContent : '', title: wtiBox ? wtiBox.querySelector('.wr-target-title').textContent : '' });
  const wtiAdv = wtiRead();
  A.state.weeklyTarget = 900;
  A.render();
  const wtiHitView = wtiRead();
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const wtiSimple = wtiRead();
  if (uiOf() !== 'advanced') uiClick();
  A.state.weeklyTarget = 0;
  A.render();
  const wtiOffView = wtiRead();
  A.state.weeklyTarget = keepWTI.weeklyTarget; A.state.dailyTarget = keepWTI.dailyTarget; A.state.weekendOff = keepWTI.weekendOff; A.state.autoDaily = keepWTI.autoDaily; A.state.autoPaused = keepWTI.autoPaused; A.state.pausedUntil = keepWTI.pausedUntil; A.state.pausedKind = keepWTI.pausedKind; A.state.paused = keepWTI.paused; A.state.pausedAt = keepWTI.pausedAt; A.state.autoCooldownUntil = keepWTI.autoCooldownUntil; A.state.running = keepWTI.running; A.state.dailyOnly = keepWTI.dailyOnly; A.state.workTab = keepWTI.workTab; A.state.lastNoCreditAt = keepWTI.lastNoCreditAt; A.stats.today = keepWTI.today; A.stats.signedIn = keepWTI.signedIn;
  window.GM_deleteValue('ra_pts_v1');
  A.render();
  add('weeklyTargetInfo', wtiLow.on === true && wtiLow.hit === false && wtiLow.left === 60 && wtiLow.pct === 93 && wtiLow.pctText === '93%' && wtiLow.line === '840 of 900 pts · 60 to go' && wtiHit.on === true && wtiHit.hit === true && wtiHit.left === 0 && wtiHit.pct === 100 && wtiHit.pctText === '100%' && wtiHit.line === '900 of 900 pts · hit' && wtiOver.hit === true && wtiOver.pct === 100 && wtiOver.pctText === '111%' && wtiOff.on === false && wtiOff.line === '' && wtiNull.on === true && wtiNull.pct === 0 && wtiNull.line === '0 of 900 pts · 900 to go' && wtiBad.pct === 0 && wtiAdv.shown === true && wtiAdv.title === 'Weekly target' && wtiAdv.hit === 'false' && wtiAdv.pct === '75%' && wtiAdv.fill === '75%' && wtiAdv.line === '900 of 1,200 pts · 300 to go' && wtiHitView.hit === 'true' && wtiHitView.pct === '100%' && wtiHitView.fill === '100%' && wtiHitView.line === '900 of 900 pts · hit' && wtiSimple.shown === true && wtiSimple.line === '900 of 900 pts · hit' && wtiOffView.shown === false,
    JSON.stringify({ wtiLow, wtiHit, wtiOver, wtiOff, wtiNull, wtiBad, wtiAdv, wtiHitView, wtiSimple, wtiOffView }));

  // 50. 3.12.0: reset settings: two clicks, the goal and the progress stay
  const keepRS = { autoDaily: A.state.autoDaily, dailyTarget: A.state.dailyTarget, weeklyTarget: A.state.weeklyTarget, weekendOff: A.state.weekendOff, quietHours: A.state.quietHours, quietFrom: A.state.quietFrom, quietTo: A.state.quietTo, minMs: A.state.minMs, maxMs: A.state.maxMs, desktopCount: A.state.desktopCount, mobileCount: A.state.mobileCount, tabTitle: A.state.tabTitle, showGoals: A.state.showGoals, hideDone: A.state.hideDone, notify: A.state.notify, snoozeMin: A.state.snoozeMin, customQueries: A.state.customQueries, autoPaused: A.state.autoPaused, pausedUntil: A.state.pausedUntil, pausedKind: A.state.pausedKind, paused: A.state.paused, pausedAt: A.state.pausedAt, autoCooldownUntil: A.state.autoCooldownUntil, running: A.state.running, dailyOnly: A.state.dailyOnly, workTab: A.state.workTab, lastNoCreditAt: A.state.lastNoCreditAt, progress: JSON.parse(JSON.stringify(A.state.progress || { desktop: 0, mobile: 0 })) };
  A.state.dailyTarget = 300; A.state.weeklyTarget = 900; A.state.weekendOff = true; A.state.quietHours = true; A.state.quietFrom = 22; A.state.quietTo = 6; A.state.minMs = 90000; A.state.maxMs = 180000; A.state.desktopCount = 8; A.state.mobileCount = 2; A.state.tabTitle = true; A.state.showGoals = false; A.state.hideDone = true; A.state.notify = true; A.state.snoozeMin = 15; A.state.customQueries = 'recipes'; A.state.autoDaily = false;
  A.state.progress = { desktop: 3, mobile: 1 };
  A.state.autoPaused = false; A.state.pausedUntil = 0; A.state.pausedKind = ''; A.state.paused = ''; A.state.pausedAt = 0; A.state.autoCooldownUntil = 0; A.state.running = false; A.state.dailyOnly = false; A.state.workTab = false; A.state.lastNoCreditAt = 0;
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const rsBtn = sh.querySelector('.resetsettings');
  const rsBefore = { shown: shown(rsBtn), text: rsBtn ? rsBtn.textContent : '', pressed: rsBtn ? rsBtn.getAttribute('aria-pressed') : '', armed: rsBtn ? rsBtn.classList.contains('armed') : null };
  if (rsBtn) rsBtn.click();
  const rsBtn2 = sh.querySelector('.resetsettings');
  const rsArmed = { text: rsBtn2 ? rsBtn2.textContent : '', pressed: rsBtn2 ? rsBtn2.getAttribute('aria-pressed') : '', armed: rsBtn2 ? rsBtn2.classList.contains('armed') : null, dailyTarget: A.state.dailyTarget };
  if (rsBtn2) rsBtn2.click();
  const rsAfter = { dailyTarget: A.state.dailyTarget, weeklyTarget: A.state.weeklyTarget, weekendOff: A.state.weekendOff, quietHours: A.state.quietHours, quietFrom: A.state.quietFrom, quietTo: A.state.quietTo, minMs: A.state.minMs, maxMs: A.state.maxMs, desktopCount: A.state.desktopCount, mobileCount: A.state.mobileCount, tabTitle: A.state.tabTitle, showGoals: A.state.showGoals, hideDone: A.state.hideDone, notify: A.state.notify, snoozeMin: A.state.snoozeMin, customQueries: A.state.customQueries, autoDaily: A.state.autoDaily, progress: A.state.progress, status: sh.querySelector('.status').textContent, gapValue: sh.querySelector('.gappreset').value, gapText: sh.querySelector('.gappreset').selectedOptions[0].textContent, snoozeText: sh.querySelector('.snooze').textContent, snoozeWin: sh.querySelector('.snoozewin').value, customValue: sh.querySelector('.customq').value, btnText: sh.querySelector('.resetsettings').textContent, btnArmed: sh.querySelector('.resetsettings').classList.contains('armed') };
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const rsSimple = shown(sh.querySelector('.resetsettings'));
  if (uiOf() !== 'advanced') uiClick();
  A.state.autoDaily = keepRS.autoDaily; A.state.dailyTarget = keepRS.dailyTarget; A.state.weeklyTarget = keepRS.weeklyTarget; A.state.weekendOff = keepRS.weekendOff; A.state.quietHours = keepRS.quietHours; A.state.quietFrom = keepRS.quietFrom; A.state.quietTo = keepRS.quietTo; A.state.minMs = keepRS.minMs; A.state.maxMs = keepRS.maxMs; A.state.desktopCount = keepRS.desktopCount; A.state.mobileCount = keepRS.mobileCount; A.state.tabTitle = keepRS.tabTitle; A.state.showGoals = keepRS.showGoals; A.state.hideDone = keepRS.hideDone; A.state.notify = keepRS.notify; A.state.snoozeMin = keepRS.snoozeMin; A.state.customQueries = keepRS.customQueries; A.state.autoPaused = keepRS.autoPaused; A.state.pausedUntil = keepRS.pausedUntil; A.state.pausedKind = keepRS.pausedKind; A.state.paused = keepRS.paused; A.state.pausedAt = keepRS.pausedAt; A.state.autoCooldownUntil = keepRS.autoCooldownUntil; A.state.running = keepRS.running; A.state.dailyOnly = keepRS.dailyOnly; A.state.workTab = keepRS.workTab; A.state.lastNoCreditAt = keepRS.lastNoCreditAt; A.state.progress = keepRS.progress;
  A.render();
  add('resetSettings', rsBefore.shown === true && rsBefore.text === 'reset settings' && rsBefore.pressed === 'false' && rsBefore.armed === false && rsArmed.text === 'press again to reset' && rsArmed.pressed === 'true' && rsArmed.armed === true && rsArmed.dailyTarget === 300 && rsAfter.dailyTarget === 0 && rsAfter.weeklyTarget === 0 && rsAfter.weekendOff === false && rsAfter.quietHours === false && rsAfter.quietFrom === 0 && rsAfter.quietTo === 7 && rsAfter.minMs === 45000 && rsAfter.maxMs === 150000 && rsAfter.desktopCount === 5 && rsAfter.mobileCount === 0 && rsAfter.tabTitle === false && rsAfter.showGoals === true && rsAfter.hideDone === false && rsAfter.notify === false && rsAfter.snoozeMin === 60 && rsAfter.customQueries === '' && rsAfter.autoDaily === true && rsAfter.progress.desktop === 3 && rsAfter.progress.mobile === 1 && rsAfter.status === 'Settings reset' && rsAfter.gapValue === '3' && rsAfter.gapText === '45–150 s' && rsAfter.snoozeText === 'pause 1 hour' && rsAfter.snoozeWin === '1' && rsAfter.customValue === '' && rsAfter.btnText === 'reset settings' && rsAfter.btnArmed === false && rsSimple === false,
    JSON.stringify({ rsBefore, rsArmed, rsAfter, rsSimple }));

  // 51. 3.12.0: snooze presets: 15 min, 1 hour, 4 hours
  const spList = A.SNOOZE_PRESETS.map((p) => p[0] + ':' + p[1]).join('|');
  const spLabel15 = A.snoozeLabel(15);
  const spLabel60 = A.snoozeLabel(60);
  const spLabel240 = A.snoozeLabel(240);
  const spLabel45 = A.snoozeLabel(45);
  const spLabel120 = A.snoozeLabel(120);
  const spMs15 = A.snoozeMs(15);
  const spMs60 = A.snoozeMs(60);
  const spAt15 = A.snoozePresetAt(15);
  const spAt60 = A.snoozePresetAt(60);
  const spAt240 = A.snoozePresetAt(240);
  const spAtNone = A.snoozePresetAt(45);
  const keepSP = { snoozeMin: A.state.snoozeMin, autoDaily: A.state.autoDaily, autoPaused: A.state.autoPaused, pausedUntil: A.state.pausedUntil, pausedKind: A.state.pausedKind, paused: A.state.paused, pausedAt: A.state.pausedAt, autoCooldownUntil: A.state.autoCooldownUntil, running: A.state.running, dailyOnly: A.state.dailyOnly, workTab: A.state.workTab, lastNoCreditAt: A.state.lastNoCreditAt };
  A.state.snoozeMin = 60; A.state.autoDaily = true; A.state.autoPaused = false; A.state.pausedUntil = 0; A.state.pausedKind = ''; A.state.paused = ''; A.state.pausedAt = 0; A.state.autoCooldownUntil = 0; A.state.running = false; A.state.dailyOnly = false; A.state.workTab = false; A.state.lastNoCreditAt = 0;
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const spSel = sh.querySelector('.snoozewin');
  const spOpts = spSel ? Array.from(spSel.querySelectorAll('option')).map((o) => o.textContent) : [];
  const spBefore = { shown: shown(spSel), value: spSel ? spSel.value : '', opts: spOpts, btn: sh.querySelector('.snooze').textContent };
  if (spSel) { spSel.value = '0'; spSel.dispatchEvent(new Event('change', { bubbles: true })); }
  const spAfter = { min: A.state.snoozeMin, value: sh.querySelector('.snoozewin').value, btn: sh.querySelector('.snooze').textContent };
  const spUntil = A.snoozeAuto();
  const spPaused = { until: spUntil, kind: A.state.pausedKind, status: sh.querySelector('.status').textContent };
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const spSimple = { sel: shown(sh.querySelector('.snoozewin')), status: sh.querySelector('.status').textContent };
  if (uiOf() !== 'advanced') uiClick();
  A.autoRetryPaused(spUntil);
  A.state.snoozeMin = 45;
  A.render();
  const spCustom = { value: sh.querySelector('.snoozewin').value, text: sh.querySelector('.snoozewin').selectedOptions[0].textContent, btn: sh.querySelector('.snooze').textContent };
  A.state.snoozeMin = keepSP.snoozeMin; A.state.autoDaily = keepSP.autoDaily; A.state.autoPaused = keepSP.autoPaused; A.state.pausedUntil = keepSP.pausedUntil; A.state.pausedKind = keepSP.pausedKind; A.state.paused = keepSP.paused; A.state.pausedAt = keepSP.pausedAt; A.state.autoCooldownUntil = keepSP.autoCooldownUntil; A.state.running = keepSP.running; A.state.dailyOnly = keepSP.dailyOnly; A.state.workTab = keepSP.workTab; A.state.lastNoCreditAt = keepSP.lastNoCreditAt;
  A.render();
  add('snoozePresets', spList === '15:15 min|60:1 hour|240:4 hours' && spLabel15 === '15 min' && spLabel60 === '1 hour' && spLabel240 === '4 hours' && spLabel45 === '45 min' && spLabel120 === '2 hours' && spMs15 === 900000 && spMs60 === 3600000 && spAt15 === 0 && spAt60 === 1 && spAt240 === 2 && spAtNone === -1 && spBefore.shown === true && spBefore.value === '1' && spBefore.opts.join('|') === '15 min|1 hour|4 hours' && spBefore.btn === 'pause 1 hour' && spAfter.min === 15 && spAfter.value === '0' && spAfter.btn === 'pause 15 min' && spPaused.until === Date.now() + 900000 && spPaused.kind === 'snooze' && /^Paused for 15 min · resumes at 12:15 \(15m 00s\)\.$/.test(spPaused.status) && spSimple.sel === false && spSimple.status === 'Paused for 15 min' && spCustom.value === 'custom' && spCustom.text === '45 min' && spCustom.btn === 'pause 45 min',
    JSON.stringify({ spList, spLabel15, spLabel60, spLabel240, spLabel45, spLabel120, spMs15, spMs60, spAt15, spAt60, spAt240, spAtNone, spBefore, spAfter, spPaused, spSimple, spCustom }));

  // 52. 3.13.0: word packs: one click fills My search words
  const wpList = A.WORD_PACKS.map((p) => p[0] + ':' + p[1]).join('|');
  const wpWords0 = A.wordPackWords(0);
  const wpWords1 = A.wordPackWords(1);
  const wpWordsBad = A.wordPackWords(99);
  const wpAt0 = A.wordPackAt(wpWords0);
  const wpAtSpaced = A.wordPackAt('  ' + wpWords0.toUpperCase().replace(/, /g, ' ,  ') + ' ');
  const wpAtOther = A.wordPackAt('my own words');
  const wpAtEmpty = A.wordPackAt('');
  const keepWP = { customQueries: A.state.customQueries };
  A.state.customQueries = '';
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const wpSel = sh.querySelector('.wordpack');
  const wpOpts = wpSel ? Array.from(wpSel.querySelectorAll('option')).map((o) => o.textContent) : [];
  const wpBefore = { shown: shown(wpSel), value: wpSel ? wpSel.value : '', opts: wpOpts, count: sh.querySelector('.customq-count') ? sh.querySelector('.customq-count').textContent : '' };
  if (wpSel) { wpSel.value = '1'; wpSel.dispatchEvent(new Event('change', { bubbles: true })); }
  const wpAfter = { value: A.state.customQueries, sel: sh.querySelector('.wordpack').value, input: sh.querySelector('.customq').value, count: sh.querySelector('.customq-count').textContent, status: sh.querySelector('.status').textContent };
  A.state.customQueries = 'alpha, beta';
  A.render();
  const wpCustom = { sel: sh.querySelector('.wordpack').value, count: sh.querySelector('.customq-count').textContent };
  A.state.customQueries = 'alpha';
  A.render();
  const wpOne = sh.querySelector('.customq-count').textContent;
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const wpSimple = shown(sh.querySelector('.field.custom'));
  if (uiOf() !== 'advanced') uiClick();
  A.state.customQueries = keepWP.customQueries;
  A.render();
  add('wordPacks', wpList === 'food:Food|travel:Travel|tech:Tech|sports:Sports|movies:Movies|nature:Nature' && /^pasta recipes, street food/.test(wpWords0) && /^cheap flights, beach towns/.test(wpWords1) && wpWordsBad === '' && wpAt0 === 0 && wpAtSpaced === 0 && wpAtOther === -1 && wpAtEmpty === -1 && wpBefore.shown === true && wpBefore.value === 'custom' && wpBefore.opts.join('|') === 'custom|Food|Travel|Tech|Sports|Movies|Nature' && wpBefore.count === 'no words' && wpAfter.value === wpWords1 && wpAfter.sel === '1' && wpAfter.input === wpWords1 && wpAfter.count === '8 words' && wpAfter.status === 'Word pack added' && wpCustom.sel === 'custom' && wpCustom.count === '2 words' && wpOne === '1 word' && wpSimple === false,
    JSON.stringify({ wpList, wpWords0: wpWords0.slice(0, 40), wpWords1: wpWords1.slice(0, 40), wpWordsBad, wpAt0, wpAtSpaced, wpAtOther, wpAtEmpty, wpBefore, wpAfter, wpCustom, wpOne, wpSimple }));

  // 53. 3.13.0: the level card: the 2026 tier, the daily search cap and the coupon
  const tiGold = A.tierInfo('Gold');
  const tiSilver = A.tierInfo('Silver');
  const tiMember = A.tierInfo('Member');
  const tiLevel = A.tierInfo('', 3);
  const tiNone = A.tierInfo(null);
  const tiJunk = A.tierInfo('junk');
  const keepTI = { tier: A.stats.tier, tierLevel: A.stats.tierLevel };
  A.stats.tier = 'Gold'; A.stats.tierLevel = 3;
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const tiCard = sh.querySelector('.tiercard');
  const tiRead = () => ({ shown: shown(tiCard), name: tiCard ? tiCard.querySelector('.tier-name').textContent : '', line: tiCard ? tiCard.querySelector('.tier-line').textContent : '', level: tiCard ? tiCard.getAttribute('data-level') : '', title: tiCard ? tiCard.querySelector('.tier-title').textContent : '' });
  const tiAdv = tiRead();
  if (uiOf() !== 'simple') uiClick();
  A.render();
  const tiSimple = tiRead();
  if (uiOf() !== 'advanced') uiClick();
  A.stats.tier = ''; A.stats.tierLevel = 0;
  A.render();
  const tiOff = tiRead();
  A.stats.tier = keepTI.tier; A.stats.tierLevel = keepTI.tierLevel;
  A.render();
  add('tierInfo', tiGold.on === true && tiGold.name === 'Gold' && tiGold.level === 3 && tiGold.cap === 60 && tiGold.coupon === 200 && tiGold.line === '60 pts/day from searches · coupon 200 pts off one reward this month' && tiSilver.name === 'Silver' && tiSilver.cap === 30 && tiSilver.coupon === 100 && tiSilver.line === '30 pts/day from searches · coupon 100 pts off one reward this month' && tiMember.name === 'Member' && tiMember.cap === 15 && tiMember.coupon === 0 && tiMember.line === '15 pts/day from searches' && tiLevel.name === 'Gold' && tiNone.on === false && tiNone.line === '' && tiJunk.on === false && tiAdv.shown === true && tiAdv.title === 'Your level' && tiAdv.name === 'Gold' && tiAdv.line === '60 pts/day from searches · coupon 200 pts off one reward this month' && tiAdv.level === '3' && tiSimple.shown === false && tiOff.shown === false,
    JSON.stringify({ tiGold, tiSilver, tiMember, tiLevel, tiNone, tiJunk, tiAdv, tiSimple, tiOff }));

  // 54. 3.13.0: the run done note: the searches and today's points
  const rd1 = A.runDoneText(5, 5, 120);
  const rd2 = A.runDoneText(5, 5, null);
  const rd3 = A.runDoneText(0, 0, 0);
  const rd4 = A.runDoneText(3, 5, 1234);
  const rd5 = A.runDoneText('x', null, 'abc');
  add('runDoneText', rd1 === 'Run finished: 5/5 searches · +120 pts today.' && rd2 === 'Run finished: 5/5 searches.' && rd3 === 'Run finished: 0/0 searches.' && rd4 === 'Run finished: 3/5 searches · +1,234 pts today.' && rd5 === 'Run finished: 0/0 searches.',
    JSON.stringify({ rd1, rd2, rd3, rd4, rd5 }));

  // 55. 3.14.0: the level progress: the monthly points to Silver and Gold
  const tnM = A.tierNext('Member', 160);
  const tnMHit = A.tierNext('Member', 500);
  const tnS = A.tierNext('Silver', 600);
  const tnG = A.tierNext('Gold', 900);
  const tnNone = A.tierNext(null);
  const tnLvl = A.tierNext('', 100, 2);
  const tnNull = A.tierNext('Silver', null);
  const tnBad = A.tierNext('Member', 'x');
  const tnOver = A.tierNext('Member', 1234);
  const keepTN = { tier: A.stats.tier, tierLevel: A.stats.tierLevel, month: A.stats.month };
  A.stats.tier = 'Silver'; A.stats.tierLevel = 2; A.stats.month = 600;
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const tnEl = sh.querySelector('.tier-next');
  const tnDom = { shown: shown(tnEl), text: tnEl ? tnEl.textContent : '', card: shown(sh.querySelector('.tiercard')) };
  A.stats.tier = 'Gold'; A.stats.tierLevel = 3; A.stats.month = 900;
  A.render();
  const tnGold = sh.querySelector('.tier-next') ? sh.querySelector('.tier-next').textContent : '';
  A.stats.tier = keepTN.tier; A.stats.tierLevel = keepTN.tierLevel; A.stats.month = keepTN.month;
  A.render();
  add('tierNext', tnM.on === true && tnM.next === 'Silver' && tnM.need === 500 && tnM.have === 160 && tnM.left === 340 && tnM.pct === 32 && tnM.bonus === 60 && tnM.line === 'Silver at 500 pts this month · 340 to go' && tnMHit.left === 0 && tnMHit.pct === 100 && tnMHit.line === 'Silver at 500 pts this month · done' && tnS.next === 'Gold' && tnS.need === 750 && tnS.left === 150 && tnS.pct === 80 && tnS.bonus === 180 && tnS.line === 'Gold at 750 pts this month · 150 to go' && tnG.on === true && tnG.next === '' && tnG.need === 0 && tnG.left === 0 && tnG.pct === 100 && tnG.bonus === 420 && tnG.line === 'Gold kept · 750 pts a month' && tnNone.on === false && tnNone.line === '' && tnLvl.next === 'Gold' && tnLvl.line === 'Gold at 750 pts this month · 650 to go' && tnNull.have === 0 && tnNull.left === 750 && tnNull.pct === 0 && tnNull.line === 'Gold at 750 pts this month · 750 to go' && tnBad.have === 0 && tnOver.line === 'Silver at 500 pts this month · done' && tnDom.shown === true && tnDom.card === true && tnDom.text === 'Gold at 750 pts this month · 150 to go' && tnGold === 'Gold kept · 750 pts a month',
    JSON.stringify({ tnM, tnMHit, tnS, tnG, tnNone, tnLvl, tnNull, tnBad, tnOver, tnDom, tnGold }));

  // 56. 3.14.0: the clear button empties My search words
  const keepCW = { customQueries: A.state.customQueries };
  A.state.customQueries = 'alpha, beta';
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const cwBtn = sh.querySelector('.clearwords');
  const cwBefore = { shown: shown(cwBtn), text: cwBtn ? cwBtn.textContent : '', count: sh.querySelector('.customq-count').textContent };
  if (cwBtn) cwBtn.click();
  const cwAfter = { value: A.state.customQueries, input: sh.querySelector('.customq').value, count: sh.querySelector('.customq-count').textContent, shown: shown(sh.querySelector('.clearwords')), status: sh.querySelector('.status').textContent };
  A.state.customQueries = keepCW.customQueries;
  A.render();
  const cwEmpty = { shown: shown(sh.querySelector('.clearwords')), count: sh.querySelector('.customq-count').textContent };
  add('clearWords', cwBefore.shown === true && cwBefore.text === 'clear' && cwBefore.count === '2 words' && cwAfter.value === '' && cwAfter.input === '' && cwAfter.count === 'no words' && cwAfter.shown === false && cwAfter.status === 'Search words cleared' && cwEmpty.shown === false && cwEmpty.count === 'no words',
    JSON.stringify({ cwBefore, cwAfter, cwEmpty }));

  // 57. 3.14.0: the test notification button
  const tnBtn = sh.querySelector('.testnotify');
  const tnStatus = (function () { if (tnBtn) tnBtn.click(); return sh.querySelector('.status').textContent; })();
  const tnOk = A.testNotify();
  add('testNotify', !!tnBtn && tnBtn.textContent === 'test notification' && tnStatus === 'Test notification sent' && tnOk === true,
    JSON.stringify({ btn: tnBtn ? tnBtn.textContent : '', tnStatus, tnOk }));

  // 58. 3.14.0: click the diagnose box to copy it
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const dgBtn = sh.querySelector('.diagbtn');
  if (dgBtn) dgBtn.click();
  await new Promise((r) => setTimeout(r, 120));
  const dgBox = sh.querySelector('.diagbox');
  const dgOpen = { shown: shown(dgBox), title: dgBox ? dgBox.title : '', text: dgBox ? dgBox.textContent : '' };
  const dgStatus = await new Promise((resolve) => {
    const root = document.querySelector('#ra-host');
    const shadow = root && root.shadowRoot ? root.shadowRoot : null;
    const box = shadow ? shadow.querySelector('.diagbox') : null;
    const st = shadow ? shadow.querySelector('.status') : null;
    let done = false;
    const finish = (t) => { if (done) return; done = true; resolve(String(t || '')); };
    if (!box || !st) { finish(''); return; }
    const mo = new MutationObserver(() => { const t = st.textContent; if (t === 'Diagnose copied' || t === 'Copy failed') finish(t); });
    mo.observe(st, { childList: true, characterData: true, subtree: true });
    box.click();
    setTimeout(() => finish(st.textContent), 1200);
  });
  let dgClip = '';
  try { dgClip = await navigator.clipboard.readText(); } catch (e) { dgClip = ''; }
  add('diagCopy', dgOpen.shown === true && dgOpen.title === 'Click to copy' && /^Rewards Automator v3\.49\.0\n/.test(dgOpen.text) && dgClip.replace(/\r\n/g, '\n') === dgOpen.text && dgStatus === 'Diagnose copied',
    JSON.stringify({ shown: dgOpen.shown, title: dgOpen.title, text: dgOpen.text.slice(0, 60), clip: dgClip.slice(0, 60), dgStatus }));

  // 59. 3.38.0: the level perks: the monthly bonus and the level-up activities
  const tpM = A.tierPerks('Member', 1, null);
  const tpS = A.tierPerks('Silver', 2, { actions: { done: 1, need: 2 } });
  const tpG = A.tierPerks('Gold', 3, { actions: { done: 2, need: 2 } });
  const tpNone = A.tierPerks(null, 0, null);
  const tpBad = A.tierPerks('Silver', 2, { actions: { done: 'x', need: 'y' } });
  const keepTP = { tier: A.stats.tier, tierLevel: A.stats.tierLevel, mb: A.stats.monthlyBonuses };
  A.stats.tier = 'Silver'; A.stats.tierLevel = 2; A.stats.monthlyBonuses = { actions: { done: 1, need: 2 } };
  if (uiOf() !== 'advanced') uiClick();
  A.render();
  const tpEl = sh.querySelector('.tier-perks');
  const tpDom = { shown: shown(tpEl), text: tpEl ? tpEl.textContent : '' };
  A.stats.monthlyBonuses = null;
  A.render();
  const tpDomNoActs = sh.querySelector('.tier-perks') ? sh.querySelector('.tier-perks').textContent : '';
  A.stats.tier = keepTP.tier; A.stats.tierLevel = keepTP.tierLevel; A.stats.monthlyBonuses = keepTP.mb;
  A.render();
  add('tierPerks', tpM.on === true && tpM.bonus === 60 && tpM.acts === null && tpM.line === 'monthly bonus +60 pts' && tpS.on === true && tpS.bonus === 180 && tpS.acts.done === 1 && tpS.acts.need === 2 && tpS.line === 'monthly bonus +180 pts · level-up activities 1/2' && tpG.line === 'monthly bonus +420 pts · level-up activities 2/2' && tpNone.on === false && tpNone.line === '' && tpBad.acts === null && tpBad.line === 'monthly bonus +180 pts' && tpDom.shown === true && tpDom.text === 'monthly bonus +180 pts · level-up activities 1/2' && tpDomNoActs === 'monthly bonus +180 pts',
    JSON.stringify({ tpM, tpS, tpG, tpNone, tpBad, tpDom, tpDomNoActs }));

  // 60. 3.38.0: the popup pause commands: snooze 1 hour and pause until tomorrow
  const keepHP = { autoDaily: A.state.autoDaily, autoPaused: A.state.autoPaused, pausedUntil: A.state.pausedUntil, pausedKind: A.state.pausedKind, snoozeMin: A.state.snoozeMin };
  A.state.autoDaily = true; A.state.autoPaused = false; A.state.pausedUntil = 0; A.state.pausedKind = ''; A.state.snoozeMin = 60;
  const hpNow = Date.now();
  const hpSnooze = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.snooze === 'function' ? window.__RA_EXT_HOOK__.snooze() : false;
  const hpSnoozeState = { paused: A.state.autoPaused, kind: A.state.pausedKind, until: A.state.pausedUntil };
  A.state.autoPaused = false; A.state.pausedUntil = 0; A.state.pausedKind = '';
  const hpTom = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.tomorrow === 'function' ? window.__RA_EXT_HOOK__.tomorrow() : false;
  const hpTomState = { paused: A.state.autoPaused, kind: A.state.pausedKind, until: A.state.pausedUntil };
  A.state.autoDaily = keepHP.autoDaily; A.state.autoPaused = keepHP.autoPaused; A.state.pausedUntil = keepHP.pausedUntil; A.state.pausedKind = keepHP.pausedKind; A.state.snoozeMin = keepHP.snoozeMin;
  A.render();
  add('hookPause', hpSnooze === true && hpSnoozeState.paused === true && hpSnoozeState.kind === 'snooze' && hpSnoozeState.until >= hpNow + 3600000 && hpSnoozeState.until <= hpNow + 3600000 + 5000 && hpTom === true && hpTomState.paused === true && hpTomState.kind === 'tomorrow' && hpTomState.until > hpNow && hpTomState.until <= hpNow + 26 * 3600000,
    JSON.stringify({ hpSnooze, hpSnoozeState, hpTom, hpTomState }));

  // 61. 3.38.0: the streak risk note: one note a day when the streak is at risk and notes are on
  const srnRisk = { level: 'risk' };
  const srnDset = { level: 'dset' };
  const srnA = A.streakRiskNote(srnRisk, { notify: true }, '2026-12-25');
  const srnB = A.streakRiskNote(srnRisk, { notify: true, streakRiskDay: '2026-12-25' }, '2026-12-25');
  const srnC = A.streakRiskNote(srnRisk, { notify: false }, '2026-12-25');
  const srnD = A.streakRiskNote(srnDset, { notify: true }, '2026-12-25');
  const srnE = A.streakRiskNote(null, { notify: true }, '2026-12-25');
  const srnF = A.streakRiskNote(srnRisk, { notify: true }, '');
  const srnG = A.streakRiskNote(srnRisk, { notify: true, streakRiskDay: '2026-12-24' }, '2026-12-25');
  add('streakRiskNote', srnA === true && srnB === false && srnC === false && srnD === false && srnE === false && srnF === false && srnG === true,
    JSON.stringify({ srnA, srnB, srnC, srnD, srnE, srnF, srnG }));

  // 62. 3.38.0: the icon badge push: today's points, the daily set and the streak go to the icon
  const ibLog = [];
  const keepIB = { d: A.stats.dailySetDone, m: A.stats.dailySetMax, s: A.stats.streak };
  A.stats.dailySetDone = 1; A.stats.dailySetMax = 3; A.stats.streak = 111;
  window.__RA_EXT_BADGE__ = function (b) { ibLog.push(b); };
  A.render();
  A.render();
  window.__RA_EXT_BADGE__ = null;
  A.stats.dailySetDone = keepIB.d; A.stats.dailySetMax = keepIB.m; A.stats.streak = keepIB.s;
  add('iconBadge', ibLog.length === 1 && ibLog[0].today === 120 && ibLog[0].dailySetDone === 1 && ibLog[0].dailySetMax === 3 && ibLog[0].streak === 111 && ibLog[0].autoPaused === false,
    JSON.stringify({ ibLog }));
  add('badgeDone', ('planLeft' in ibLog[0]) && (ibLog[0].planLeft === null || typeof ibLog[0].planLeft === 'number'), JSON.stringify({ planLeft: ibLog[0].planLeft }));

  // 63. 3.38.0: the stamp line: the stamp card and the bonus points
  const slA = A.stampLine({ done: 7, max: 12, points: 1000 });
  const slB = A.stampLine({ done: 3, max: 12, points: 0 });
  const slC = A.stampLine(null);
  const slD = A.stampLine({ done: 2, max: 0, points: 500 });
  add('stampLine', slA.on === true && slA.line === 'stamps 7/12 · 1,000 pts bonus' && slA.done === 7 && slA.max === 12 && slA.points === 1000 && slB.on === true && slB.line === 'stamps 3/12' && slC.on === false && slC.line === '' && slD.on === false,
    JSON.stringify({ slA, slB, slC, slD }));

  // 65. 3.38.0: the best streak and the evening left-today note
  const sbA = A.streakBest({ '2026-12-22': { today: 120 }, '2026-12-23': { today: 100 }, '2026-12-24': { today: 90 }, '2026-12-25': { today: 50 } }, '2026-12-25');
  const sbB = A.streakBest({ '2026-12-20': { today: 10 }, '2026-12-21': { today: 20 } }, '2026-12-25');
  const sbC = A.streakBest({}, '2026-12-25');
  add('streakBest', sbA.current === 4 && sbA.best === 4 && sbB.current === 0 && sbB.best === 2 && sbC.current === 0 && sbC.best === 0,
    JSON.stringify({ sbA, sbB, sbC }));
  const ltAt = new Date('2026-12-25T21:00:00').getTime();
  const ltA = A.leftTodayNote({ left: 2, text: 'x' }, { notify: true }, '2026-12-25', ltAt);
  const ltB = A.leftTodayNote({ left: 2 }, { notify: true }, '2026-12-25', new Date('2026-12-25T10:00:00').getTime());
  const ltC = A.leftTodayNote({ left: 0 }, { notify: true }, '2026-12-25', ltAt);
  const ltD = A.leftTodayNote({ left: 2 }, { notify: true, leftNoteDay: '2026-12-25' }, '2026-12-25', ltAt);
  const ltE = A.leftTodayNote({ left: 2 }, { notify: false }, '2026-12-25', ltAt);
  add('leftTodayNote', ltA === true && ltB === false && ltC === false && ltD === false && ltE === false,
    JSON.stringify({ ltA, ltB, ltC, ltD, ltE }));

  // 66. 3.38.0: the new quiz note: one note a day when the daily set has cards
  const qnA = A.quizNewNote([{ id: 'a', title: 'Warpspeed quiz' }, { id: 'b', title: 'Poll' }], { notify: true }, '2026-12-25');
  const qnB = A.quizNewNote([{ id: 'a', title: 'Warpspeed quiz' }], { notify: true, quizSeenDay: '2026-12-25' }, '2026-12-25');
  const qnC = A.quizNewNote([{ id: 'a', title: 'Warpspeed quiz' }], { notify: false }, '2026-12-25');
  const qnD = A.quizNewNote([], { notify: true }, '2026-12-25');
  const qnE = A.quizNewNote([{ id: 'a', title: 'Warpspeed quiz' }], { notify: true, quizSeenDay: '2026-12-24' }, '2026-12-25');
  add('quizNewNote', qnA === 'New quiz today: Warpspeed quiz (+1 more)' && qnB === '' && qnC === '' && qnD === '' && qnE === 'New quiz today: Warpspeed quiz',
    JSON.stringify({ qnA, qnB, qnC, qnD, qnE }));

  // 67. 3.38.0: the daily target note: one note when today's points reach the target
  const tdA = A.targetDoneNote({ notify: true, dailyTarget: 150, today: 160 }, '2026-12-25');
  const tdB = A.targetDoneNote({ notify: true, dailyTarget: 150, today: 120 }, '2026-12-25');
  const tdC = A.targetDoneNote({ notify: true, dailyTarget: 0, today: 160 }, '2026-12-25');
  const tdD = A.targetDoneNote({ notify: true, dailyTarget: 150, today: 160, targetDoneDay: '2026-12-25' }, '2026-12-25');
  const tdE = A.targetDoneNote({ notify: false, dailyTarget: 150, today: 160 }, '2026-12-25');
  add('targetDoneNote', tdA === true && tdB === false && tdC === false && tdD === false && tdE === false,
    JSON.stringify({ tdA, tdB, tdC, tdD, tdE }));

  // 68. 3.38.0: the level up note: one note when the level goes up
  const luA = A.levelUpNote(2, 3, 'Gold', true);
  const luB = A.levelUpNote(3, 3, 'Gold', true);
  const luC = A.levelUpNote(0, 3, 'Gold', true);
  const luD = A.levelUpNote(2, 3, 'Gold', false);
  const luE = A.levelUpNote(1, 2, '', true);
  const luF = A.levelUpNote(2, 0, 'Gold', true);
  add('levelUpNote', luA === 'Level up: Gold' && luB === '' && luC === '' && luD === '' && luE === 'Level up: Silver' && luF === '',
    JSON.stringify({ luA, luB, luC, luD, luE, luF }));

  // 69. 3.38.0: the done sound: a chime when the day is done and the setting is on
  const dcA = A.doneChime({ soundOn: true }, { ready: true, left: 0 }, '2026-12-25');
  const dcB = A.doneChime({ soundOn: false }, { ready: true, left: 0 }, '2026-12-25');
  const dcC = A.doneChime({ soundOn: true, chimeDay: '2026-12-25' }, { ready: true, left: 0 }, '2026-12-25');
  const dcD = A.doneChime({ soundOn: true }, { ready: true, left: 2 }, '2026-12-25');
  const dcE = A.doneChime({ soundOn: true }, { ready: false, left: 0 }, '2026-12-25');
  add('doneChime', dcA === true && dcB === false && dcC === false && dcD === false && dcE === false,
    JSON.stringify({ dcA, dcB, dcC, dcD, dcE }));

  // 70. 3.38.0: travel mode: the note hour shifted by the travel setting
  const thA = A.travelHour(20, 0);
  const thB = A.travelHour(19, 1);
  const thC = A.travelHour(1, -3);
  const thD = A.travelHour(23, 2);
  const thE = A.travelHour(5, 20);
  add('travelHour', thA === 20 && thB === 20 && thC === 22 && thD === 1 && thE === 1,
    JSON.stringify({ thA, thB, thC, thD, thE }));

  // 71. 3.38.0: the weekly notes: last week on Monday and the weekly target at the end
  const mon = new Date('2026-12-28T09:00:00').getTime();
  const tue = new Date('2026-12-29T09:00:00').getTime();
  const wsA = A.weekSummaryNote({ lastWeek: 840 }, { notify: true }, '2026-12-28', mon);
  const wsB = A.weekSummaryNote({ lastWeek: 840 }, { notify: true }, '2026-12-29', tue);
  const wsC = A.weekSummaryNote({ lastWeek: 840 }, { notify: false }, '2026-12-28', mon);
  const wsD = A.weekSummaryNote({ lastWeek: 840 }, { notify: true, weekSumDay: '2026-12-28' }, '2026-12-28', mon);
  add('weekSummaryNote', wsA === 'Last week: 840 pts' && wsB === '' && wsC === '' && wsD === '',
    JSON.stringify({ wsA, wsB, wsC, wsD }));
  const weA = A.weekEndNote({ notify: true, weeklyTarget: 5000 }, Date.now());
  const weB = A.weekEndNote({ notify: true, weeklyTarget: 0 }, Date.now());
  add('weekEndNote', weA === '' || /^Weekly target: [0-9,]+ pts to go$/.test(weA) || weA === '', weB === '',
    JSON.stringify({ weA, weB }));

  // 72. 3.38.0: the goal note: one note when the goal is reached
  const gnA = A.goalNote({ reached: true, percent: 100 }, { title: '1 month Game Pass Ultimate' }, { notify: true }, '2026-12-25');
  const gnB = A.goalNote({ reached: false, percent: 62 }, { title: 'x' }, { notify: true }, '2026-12-25');
  const gnC = A.goalNote({ reached: true }, { title: 'x' }, { notify: true, goalDoneDay: '2026-12-25' }, '2026-12-25');
  const gnD = A.goalNote({ reached: true }, { title: 'x' }, { notify: false }, '2026-12-25');
  const gnE = A.goalNote({ reached: true }, null, { notify: true }, '2026-12-25');
  add('goalNote', gnA === 'Goal reached: 1 month Game Pass Ultimate' && gnB === '' && gnC === '' && gnD === '' && gnE === '',
    JSON.stringify({ gnA, gnB, gnC, gnD, gnE }));

  // 73. 3.38.0: the summary card SVG for the save image button
  const svgA = A.summaryCardSvg({ title: 'Monthly report', range: 'Dec 1 – Dec 25', thisLabel: 'this month', thisPts: 1860, prevPts: 1500, best: { earned: 180, label: '12/16' }, streakDays: 111, goalPct: 62 });
  add('summaryCardSvg', /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="400" height="356" viewBox="0 0 400 356">/.test(svgA) && svgA.indexOf('+1,860 pts') >= 0 && svgA.indexOf('+1,500 pts') >= 0 && svgA.indexOf('180 pts') >= 0 && svgA.indexOf('111 days') >= 0 && svgA.indexOf('goal 62%') >= 0 && svgA.indexOf('Monthly report') >= 0 && /<\/svg>$/.test(svgA),
    JSON.stringify(svgA.slice(0, 140)));

  // 74. 3.38.0: the streak milestone: the highest mark reached and not seen yet
  const smA = A.streakMilestone(100, 0);
  const smB = A.streakMilestone(100, 100);
  const smC = A.streakMilestone(30, 7);
  const smD = A.streakMilestone(6, 0);
  const smE = A.streakMilestone(365, 200);
  const smF = A.streakMilestone(null, 0);
  add('streakMilestone', smA === 100 && smB === 0 && smC === 30 && smD === 0 && smE === 365 && smF === 0,
    JSON.stringify({ smA, smB, smC, smD, smE, smF }));

  // 64. 3.38.0: the hook payload: the today plan and the stamps
  const hp = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.status === 'function' ? window.__RA_EXT_HOOK__.status() : null;
  add('hookPlan', !!hp && !!hp.plan && typeof hp.plan.text === 'string' && typeof hp.plan.left === 'number' && hp.plan.ready === true && !!hp.stamps && hp.stamps.on === false && hp.stamps.line === '',
    JSON.stringify({ plan: hp && hp.plan, stamps: hp && hp.stamps }));

  // 65. 3.39.0: the hook payload: the pace today
  const rtp = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.status === 'function' ? window.__RA_EXT_HOOK__.status() : null;
  add('hookRate', !!rtp && 'rate' in rtp && (rtp.rate === null || (typeof rtp.rate.perMin === 'number' && rtp.rate.min >= 1 && rtp.rate.pts > 0)),
    JSON.stringify({ rate: rtp && rtp.rate }));

  // 68. 3.42.0: the hook payload: the flat points counter
  const flp = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.status === 'function' ? window.__RA_EXT_HOOK__.status() : null;
  add('hookFlat', !!flp && typeof flp.flat === 'number' && flp.flat >= 0 && flp.flat <= 400,
    JSON.stringify({ flat: flp && flp.flat }));

  // 67. 3.41.0: the hook payload: the target ETA
  const etp = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.status === 'function' ? window.__RA_EXT_HOOK__.status() : null;
  add('hookEta', !!etp && 'eta' in etp && (etp.eta === null || (typeof etp.eta.min === 'number' && etp.eta.min >= 1 && etp.eta.left > 0)),
    JSON.stringify({ eta: etp && etp.eta }));

  // 70. 3.44.0: the hook payload: the 7/30 projection, the sources, the streak alert and quick tasks
  const qk = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.status === 'function' ? window.__RA_EXT_HOOK__.status() : null;
  add('hookQuick', !!qk && 'projection' in qk && 'sources' in qk && 'streakAlert' in qk && typeof qk.quick === 'boolean'
    && (qk.projection === null || (typeof qk.projection.on === 'boolean' && typeof qk.projection.line === 'string'))
    && (qk.sources === null || (typeof qk.sources.on === 'boolean' && Array.isArray(qk.sources.top)))
    && (qk.streakAlert === null || (typeof qk.streakAlert.on === 'boolean' && typeof qk.streakAlert.level === 'string')),
    JSON.stringify({ projection: qk && qk.projection, sources: qk && qk.sources && { on: qk.sources.on, top: qk.sources.top && qk.sources.top.length }, streakAlert: qk && qk.streakAlert, quick: qk && qk.quick }));

  // 71. 3.44.0: quick tasks only: the hook command toggles it, the payload carries it, the agent skips
  const qk0 = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.status === 'function' ? window.__RA_EXT_HOOK__.status() : null;
  const qPrevDaily = A.state.dailyOnly;
  A.state.dailyOnly = true;
  const qkCmd = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.quick === 'function' ? window.__RA_EXT_HOOK__.quick() : false;
  A.state.dailyOnly = qPrevDaily;
  const qk1 = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.status === 'function' ? window.__RA_EXT_HOOK__.status() : null;
  const qkSkip = A.agentRunRound({ force: true });
  const qkCmd2 = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.quick === 'function' ? window.__RA_EXT_HOOK__.quick() : false;
  const qk2 = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.status === 'function' ? window.__RA_EXT_HOOK__.status() : null;
  add('quickMode', !!qk0 && qkCmd === true && qk0.quick === false && !!qk1 && qk1.quick === true && !!qkSkip && qkSkip.skipped === 'quick' && qkCmd2 === true && !!qk2 && qk2.quick === false,
    JSON.stringify({ qkCmd, q0: qk0 && qk0.quick, q1: qk1 && qk1.quick, qkSkip, qkCmd2, q2: qk2 && qk2.quick }));

  // 72. 3.45.0: the streak restore helper: the pure check, the stored best streak, the hook payload and the command
  const rs0 = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.status === 'function' ? window.__RA_EXT_HOOK__.status() : null;
  const rsLong = A.streakRestore({ streak: 0 }, { best: 111, last: 111, day: '2026-12-24' }, '2026-12-25', '');
  const rsShort = A.streakRestore({ streak: 1 }, { best: 12, last: 12, day: '2026-12-24' }, '2026-12-25', '');
  const rsBack = A.streakRestore({ streak: 2 }, { best: 12, last: 12, day: '2026-12-24' }, '2026-12-25', '');
  const rsSeen = A.streakRestore({ streak: 0 }, { best: 12, last: 12, day: '2026-12-24' }, '2026-12-25', '2026-12-25');
  const rsNone = A.streakRestore({ streak: 0 }, { best: 0, last: 0, day: '' }, '2026-12-25', '');
  const rsNote = A.noteStreak(111, '2026-12-25');
  const rsLog = A.readStreakLog();
  const rsCard = sh ? sh.querySelector('.restorecard') : null;
  const rsCardHidden = !!rsCard && rsCard.hidden === true;
  const rsCmd = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.restoreSeen === 'function' ? window.__RA_EXT_HOOK__.restoreSeen() : false;
  const rsDay = A.state.streakRestoreDay === A.dailyDayKey();
  add('restoreHelper', rsLong.on === true && rsLong.broken === true && rsLong.long === true && rsLong.best === 111 && rsLong.line === 'streak broken after 111 days · Microsoft may restore it once a month' && Array.isArray(rsLong.steps) && rsLong.steps.length === 3 && rsLong.url === 'https://rewards.microsoft.com/support' && rsShort.on === true && rsShort.long === false && rsShort.line === 'streak broken after 12 days · Microsoft may restore it once every 60 days' && rsBack.on === false && rsBack.broken === false && rsSeen.on === false && rsSeen.broken === true && rsNone.on === false && rsNone.broken === false && rsNote.best === 111 && rsNote.last === 111 && rsLog.best === 111 && rsLog.last === 111 && rsLog.day === '2026-12-25' && rsCardHidden === true && !!rs0 && 'streakRestore' in rs0 && (rs0.streakRestore === null || typeof rs0.streakRestore.on === 'boolean') && rsCmd === true && rsDay === true,
    JSON.stringify({ rsLong, rsShort, rsBack, rsSeen, rsNone, rsNote, rsLog, rsCardHidden, hook: rs0 && rs0.streakRestore, rsCmd, rsDay }));

  // 73. 3.46.0: the restore copy text: the pure text, the panel button, the copied line and the clipboard
  const rc0 = A.streakRestore({ streak: 0 }, { best: 111, last: 111, day: '2026-12-24' }, '2026-12-25', '');
  const rcKeep = { streak: A.stats.streak, day: A.state.streakRestoreDay };
  A.stats.streak = 0;
  A.state.streakRestoreDay = '';
  const rcBtn = sh ? sh.querySelector('.sr-copy') : null;
  const rcSay = sh ? sh.querySelector('.sr-say') : null;
  const rcClick = !!(rcBtn && typeof rcBtn.click === 'function');
  if (rcClick) rcBtn.click();
  await new Promise((r) => setTimeout(r, 350));
  let rcClip = '';
  try { rcClip = await navigator.clipboard.readText(); } catch (e) { rcClip = ''; }
  const rcText = rcClip.replace(/\r\n/g, '\n');
  A.stats.streak = rcKeep.streak;
  A.state.streakRestoreDay = rcKeep.day;
  add('restoreCopy', rc0.broken === true && rc0.text.indexOf('Hello Microsoft Rewards Support,') === 0 && rc0.text.indexOf('streak of 111 days') >= 0 && rc0.text.indexOf('broke on or around [DATE]') >= 0 && rc0.text.indexOf('[YOUR NAME]') >= 0 && rc0.text.indexOf('[THE EMAIL OF THE ACCOUNT]') >= 0 && A.streakRestore({ streak: 0 }, { best: 12, last: 12, day: '2026-12-24' }, '2026-12-25', '2026-12-25').text.indexOf('streak of 12 days') >= 0 && A.streakRestore({ streak: 2 }, { best: 12, last: 12, day: '2026-12-24' }, '2026-12-25', '').text === '' && rcClick && rcText.indexOf('streak of 111 days') >= 0 && rcText.indexOf('[DATE]') >= 0 && rcText.indexOf('[THE EMAIL OF THE ACCOUNT]') >= 0 && !!rcSay && rcSay.textContent === 'copied',
    JSON.stringify({ text: rc0.text, click: rcClick, say: rcSay ? rcSay.textContent : '', clip: rcText.slice(0, 120) }));

  // 74. 3.46.0: real calendar month sources, the week share, real flat days and the 1 day wording
  window.GM_setValue('ra_src_v1', { '2026-11-30': { searches: 999 }, '2026-12-01': { searches: 100 }, '2026-12-25': { searches: 50, dailySet: 10 } });
  const pbsA = A.pointsBySource(new Date(2026, 11, 1, 15, 0, 0).getTime());
  const pbsB = A.pointsBySource(new Date(2026, 11, 25, 15, 0, 0).getTime());
  window.GM_deleteValue('ra_src_v1');
  const pbsBy = {};
  pbsB.list.forEach((r) => { pbsBy[r.key] = r; });
  window.GM_setValue('ra_pts_v1', { '2026-12-22': { points: 10 }, '2026-12-23': { points: 10 }, '2026-12-24': { points: 10 }, '2026-12-25': { points: 10 } });
  const flatA = window.__RA_EXT_HOOK__.status().flat;
  window.GM_setValue('ra_pts_v1', { '2026-12-20': { points: 10 }, '2026-12-21': { points: 10 }, '2026-12-24': { points: 10 }, '2026-12-25': { points: 10 } });
  const flatB = window.__RA_EXT_HOOK__.status().flat;
  window.GM_deleteValue('ra_pts_v1');
  const saOff1 = A.streakAlert({ streak: 1, streakProtection: { on: false } }, NOW, true);
  const saRisk1 = A.streakAlert({ streak: 1, streakProtection: { on: false } }, NOW, false, { days: 1, atRisk: true, doneToday: false });
  const saToday1 = A.streakAlert({ streak: 1, streakProtection: { on: false } }, new Date(2026, 11, 25, 19, 0, 0).getTime(), false, { days: 1, atRisk: false, doneToday: false });
  const saOff2 = A.streakAlert({ streak: 2, streakProtection: { on: false } }, NOW, true);
  add('round3460', pbsA.today === 100 && pbsA.week === 100 && pbsA.month === 100 && pbsB.today === 60 && pbsB.week === 60 && pbsB.month === 160 && !!pbsBy.searches && pbsBy.searches.today === 50 && pbsBy.searches.week === 50 && pbsBy.searches.month === 150 && pbsBy.searches.share === 83 && !!pbsBy.dailySet && pbsBy.dailySet.today === 10 && pbsBy.dailySet.week === 10 && pbsBy.dailySet.month === 10 && pbsBy.dailySet.share === 17 && pbsB.line === 'searches 50 · daily set 10' && flatA === 3 && flatB === 1 && saOff1.level === 'off' && saOff1.text === 'streak 1 day · protection is off' && saRisk1.level === 'risk' && saRisk1.text.indexOf('streak 1 day at risk') === 0 && saRisk1.text.indexOf('1 days') < 0 && saToday1.level === 'today' && saToday1.text === 'streak 1 day · today not done yet' && saOff2.text === 'streak 2 days · protection is off',
    JSON.stringify({ a: [pbsA.today, pbsA.week, pbsA.month], b: [pbsB.today, pbsB.week, pbsB.month], shares: [pbsBy.searches && pbsBy.searches.share, pbsBy.dailySet && pbsBy.dailySet.share], flat: [flatA, flatB], alert: [saOff1.text, saRisk1.text, saToday1.text, saOff2.text] }));

  // 75. 3.47.0: the goal milestone note: 25, 50 and 75 percent, once per goal
  const gmlGoal = { id: 'gp1', title: '1 month Game Pass Ultimate' };
  const gml50 = A.goalMilestone({ reached: false, percent: 62.3 }, gmlGoal, { notify: true });
  const gml25 = A.goalMilestone({ reached: false, percent: 25 }, gmlGoal, { notify: true });
  const gml75 = A.goalMilestone({ reached: false, percent: 80 }, gmlGoal, { notify: true, goalMile: 'gp1|50' });
  const gmlSeen = A.goalMilestone({ reached: false, percent: 62.3 }, gmlGoal, { notify: true, goalMile: 'gp1|50' });
  const gmlOff = A.goalMilestone({ reached: false, percent: 62.3 }, gmlGoal, { notify: false });
  const gmlLow = A.goalMilestone({ reached: false, percent: 24.9 }, gmlGoal, { notify: true });
  const gmlDone = A.goalMilestone({ reached: true, percent: 100 }, gmlGoal, { notify: true });
  const gmlOther = A.goalMilestone({ reached: false, percent: 30 }, { id: 'gc5', title: '$5 gift card' }, { notify: true, goalMile: 'gp1|50' });
  add('goalMilestone', !!gml50 && gml50.pct === 50 && gml50.key === 'gp1|50' && gml50.text === 'Goal 50%: 1 month Game Pass Ultimate' && !!gml25 && gml25.pct === 25 && gml25.text === 'Goal 25%: 1 month Game Pass Ultimate' && !!gml75 && gml75.pct === 75 && gml75.key === 'gp1|75' && gml75.text === 'Goal 75%: 1 month Game Pass Ultimate' && gmlSeen === null && gmlOff === null && gmlLow === null && gmlDone === null && !!gmlOther && gmlOther.pct === 25 && gmlOther.text === 'Goal 25%: $5 gift card',
    JSON.stringify({ gml50, gml25, gml75, gmlSeen, gmlOff, gmlLow, gmlDone, gmlOther }));

  // 76. 3.47.0: copy the points by source card: the pure text, the panel button and the clipboard
  window.GM_setValue('ra_src_v1', { '2026-11-30': { searches: 999 }, '2026-12-01': { searches: 100 }, '2026-12-25': { searches: 50, dailySet: 10 } });
  const scSo = A.pointsBySource(new Date(2026, 11, 25, 15, 0, 0).getTime());
  const scText = A.sourcesText(scSo);
  const scEmpty = A.sourcesText(null);
  const scWas = uiOf();
  if (scWas !== 'advanced') uiClick();
  A.render();
  await new Promise((r) => setTimeout(r, 60));
  const scCard = sh ? sh.querySelector('.sourcecard') : null;
  const scBtn = sh ? sh.querySelector('.src-copy') : null;
  const scSay = sh ? sh.querySelector('.src-say') : null;
  const scShown = !!scCard && scCard.hidden === false && !!scBtn;
  if (scBtn) scBtn.click();
  await new Promise((r) => setTimeout(r, 350));
  let scClip = '';
  try { scClip = await navigator.clipboard.readText(); } catch (e) { scClip = ''; }
  const scClipText = scClip.replace(/\r\n/g, '\n');
  window.GM_deleteValue('ra_src_v1');
  if (scWas !== 'advanced') { uiClick(); A.render(); }
  add('sourcesCopy', scText === 'Points by source · this week +60 pts\nSearches +50 pts (83%) · today +50 · this month +150\nDaily set +10 pts (17%) · today +10 · this month +10\ntoday +60 pts · this month +160 pts' && scEmpty === '' && scShown && scClipText === scText && !!scSay && scSay.textContent === 'copied',
    JSON.stringify({ text: scText, empty: scEmpty, shown: scShown, say: scSay ? scSay.textContent : '', clip: scClipText.slice(0, 120) }));

  // 66. 3.40.0: the panel pace line: shown in Simple when there is a pace, hidden when there is none
  const plc = sh ? sh.querySelector('.paceline') : null;
  const plRate = window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.status === 'function' ? window.__RA_EXT_HOOK__.status().rate : null;
  const plcShown = plc ? (plc.hidden === false && plc.textContent.length > 0) : false;
  add('paceLine', !!plc && plc.className === 'paceline' && (plc.hidden === false ? (plc.textContent.indexOf('pts/min') >= 0 || plc.textContent.indexOf('saved today') >= 0) : true), JSON.stringify({ has: !!plc, shown: plcShown, text: plc ? plc.textContent : '', rate: plRate }));

  // 69. 3.43.0: while the account is suspended, every network path stops
  window.GM_setValue('ra_suspended_v1', { at: NOW, where: 'gate' });
  const gmBefore = (window.__gmLog || []).length;
  let cbVal = null;
  A.httpPost('https://rewards.bing.com/api/test', '{}', function (ok) { cbVal = ok; });
  const gmText = await A.gmRequestText('https://rewards.bing.com/api/test');
  A.refreshStats(true);
  A.fetchStatsApi(true);
  A.fetchFlyoutStats(true);
  A.fetchFlightStats();
  A.fetchCatalog();
  A.maybeClaim();
  A.maybeDailySet();
  await A.completeDapiOffers(true);
  const earnS = A.earn('keep');
  const gateS = A.agentGate({ kind: 'claim' }, {});
  const applyS = A.agentApply({ kind: 'claim' }, {});
  const passS = A.agentSecondPass(NOW);
  window.GM_setValue('ra_run_cmd_v1', JSON.stringify({ cmd: 'daily', at: NOW + 5000 }));
  A.runAppCommand();
  const gmAfter = (window.__gmLog || []).length;
  const susOn = !!A.suspendedNow();
  window.GM_deleteValue('ra_suspended_v1');
  window.GM_deleteValue('ra_run_cmd_v1');
  const susOff = !A.suspendedNow();
  const gmText2 = await A.gmRequestText('https://rewards.bing.com/api/test');
  const gmAfter2 = (window.__gmLog || []).length;
  add('suspendedBlock', susOn && susOff && gmAfter === gmBefore && cbVal === false && gmText === null && earnS === false && gateS && gateS.ok === false && gateS.why === 'suspended' && applyS && applyS.ok === false && applyS.why === 'suspended' && passS === false && gmText2 !== null && gmAfter2 === gmAfter + 1,
    JSON.stringify({ susOn, susOff, gmBefore, gmAfter, cbVal, gmText, earnS, gateS, applyS, passS, gmText2: gmText2 === null ? null : gmText2.length, gmAfter2 }));

  // 77. 3.49.0: the repo agent line in the panel and the page cycle
  // 3.49.0: the tooltip shows the per-kind confidence summary and status has it.
  const raLine = sh ? sh.querySelector('.repoline') : null;
  const raShown = !!raLine && shown(raLine);
  const raText = raLine ? raLine.textContent : '';
  const raTip = raLine ? raLine.title : '';
  const raAgent = window.__RA_AGENT__.repoAgent || null;
  const raSt = raAgent ? raAgent.status() : null;
  const raDry = raAgent ? raAgent.run_cycle({ dryRun: true }) : null;
  const raSummary = raAgent && typeof raAgent.status_summary === 'function' ? raAgent.status_summary() : '';
  const raCss = source.indexOf('.repoline{margin:8px 14px 0;') >= 0 && source.indexOf('background:var(--ink);color:var(--brass-ink)') >= 0;
  add('repoAgentLine', raShown && raCss && /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/.test(raText) && !!raSt && raSt.tries >= 1 && typeof raSt.confidence === 'number' && !!raSummary && /^confidence \d+%/.test(raSummary) && raTip === raSummary && !!raDry && !!raDry.report_line && raDry.report_line.indexOf('agent: ') === 0 && raText === raAgent.line(),
    JSON.stringify({ shown: raShown, css: raCss, text: raText, tip: raTip, confidence: raSt && raSt.confidence, status: raSt && { hit_rate: raSt.hit_rate, wins: raSt.wins, tries: raSt.tries, blocked: raSt.blocked.length }, dry: raDry && raDry.report_line }));

  window.__raGateHold = false;
  return { checks: out, info: { version: A.version, gate: A.gate, probe, gm: (window.__gmLog || []).length, injectErr: window.__raInjectErr || null } };
};

const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--disable-gpu'] });
const version = browser.version();
const edgeUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + version + ' Safari/537.36 Edg/' + version;
const context = await browser.newContext({ bypassCSP: true, viewport: { width: 1440, height: 1000 }, userAgent: edgeUa });
await context.grantPermissions(['clipboard-read', 'clipboard-write']);
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.route('**/*', (route) => {
  const url = route.request().url();
  if (/^https:\/\/www\.bing\.com\/?(\?.*)?$/.test(url)) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fixture });
  if (/\.(png|jpg|jpeg|gif|svg|ico|woff2?|css|js)(\?.*)?$/i.test(url)) return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
});
await page.addInitScript(init, { source });
await page.goto('https://www.bing.com/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction(() => !!window.__RA_AGENT__, null, { timeout: 20000 });
await page.waitForTimeout(600);
const res = await page.evaluate(runChecks, source);
await page.waitForTimeout(300);
await context.close();
await browser.close();

const checks = res.checks || [];
const kinds = ['fix', 'timing', 'earn'];
const ok = checks.length >= 8 && checks.every((c) => c.ok === true) && errors.length === 0;
const out = {
  ok,
  edge: edgeVer,
  at: '2026-12-25',
  browser: version,
  version: (res.info && res.info.version) || '',
  kinds,
  checks,
  errors
};
fs.writeFileSync(outFile, JSON.stringify(out, null, 1) + '\n');
for (const c of checks) console.log((c.ok ? 'ok   ' : 'FAIL ') + c.name + (c.ok ? '' : '  ' + c.detail));
console.log('agent-gate: ' + (ok ? 'PASS' : 'FAIL') + ' edge=' + edgeVer + ' browser=' + version + ' checks=' + checks.filter((c) => c.ok).length + '/' + checks.length + ' errors=' + errors.length);
process.exitCode = ok ? 0 : 1;
