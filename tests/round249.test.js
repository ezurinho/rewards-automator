'use strict';

// 2.49.0 checks (no browser, no network): fresh queries, streak watch, points
// left today and the finished-day status fix.
// 1) parseSuggestions reads the Bing autosuggest shape and drops junk;
// 2) the suggestion queue feeds pickQueryNow before the corpus and never blocks;
// 3) Spanish browsers get the Spanish corpus;
// 4) streakInfo warns when the Bing day is close to its end;
// 5) pointsLeftToday adds search points, open More activities and claimable;
// 6) statusText and resumeAuto respect a finished day;
// 7) wiring, CSS and version pins.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

test('2.49.0: parseSuggestions reads the Bing autosuggest shape and drops junk', () => {
  const fns = new Function('SUGGEST_MAX', extractFn('cleanSuggestion') + '\n' + extractFn('parseSuggestions')
    + '\nreturn { clean: cleanSuggestion, parse: parseSuggestions };')(10);
  const parsed = fns.parse('["weather today",["weather today","weather radar","weather radar","https://x.test/a","www.example.com","ab","  weather   map  ","weather tomorrow"]]');
  assert.deepEqual(parsed, ['weather radar', 'weather map', 'weather tomorrow']);
  assert.deepEqual(fns.parse('["seed",["one","two"]]'), ['one', 'two']);
  assert.deepEqual(fns.parse('not json'), []);
  assert.deepEqual(fns.parse('{"a":1}'), []);
  assert.deepEqual(fns.parse('["seed","nope"]'), []);
  assert.deepEqual(fns.parse(null), []);
  const many = ['seed', Array.from({ length: 15 }, (_, i) => 'query number ' + i)];
  assert.equal(fns.parse(JSON.stringify(many)).length, 10, 'capped at SUGGEST_MAX');
  assert.equal(fns.clean('  a\u0001b   c  '), 'ab c');
  assert.equal(fns.clean('x'.repeat(120)).length, 80);
  assert.equal(fns.clean('http://example.com'), '');
});

test('2.49.0: suggestUrl points at the Bing autosuggest endpoint', () => {
  const fn = new Function('SUGGEST_URL', extractFn('suggestUrl') + '\nreturn suggestUrl;')('https://api.bing.com/osjson.aspx?query=');
  assert.equal(fn('weather today'), 'https://api.bing.com/osjson.aspx?query=weather%20today');
  assert.equal(fn('cómo hacer pan'), 'https://api.bing.com/osjson.aspx?query=c%C3%B3mo%20hacer%20pan');
  assert.match(source, /const SUGGEST_URL = 'https:\/\/api\.bing\.com\/osjson\.aspx\?query=';/);
  assert.match(source, /@connect\s+api\.bing\.com/);
});

test('2.49.0: the suggestion queue skips used queries, dedupes and caps at 24', () => {
  const state = { used: { date: '2026-12-22', queries: ['old query'] }, suggestQueue: [] };
  const fns = new Function('state', 'save', 'SUGGEST_QUEUE_MAX',
    extractFn('cleanSuggestion') + '\n' + extractFn('queueSuggestions') + '\n' + extractFn('takeSuggestion')
    + '\nreturn { queue: queueSuggestions, take: takeSuggestion };')(state, () => {}, 24);
  assert.equal(fns.queue(['fresh one', 'fresh one', 'old query', 'http://x.test', 'fresh two']), 2);
  assert.deepEqual(state.suggestQueue, ['fresh one', 'fresh two']);
  assert.equal(fns.take(), 'fresh one');
  assert.deepEqual(state.suggestQueue, ['fresh two']);
  assert.equal(fns.take(), 'fresh two');
  assert.equal(fns.take(), '');
  state.used.queries.push('used one');
  state.suggestQueue = ['used one', 'good one'];
  assert.equal(fns.take(), 'good one');
  const lots = Array.from({ length: 30 }, (_, i) => 'topic ' + i);
  fns.queue(lots);
  assert.equal(state.suggestQueue.length, 24);
  assert.equal(state.suggestQueue[0], 'topic 6');
});

test('2.49.0: prefetchSuggestions uses GM_xmlhttpRequest, queues results and never throws', async () => {
  const make = (opts) => {
    const state = opts.state || { used: { date: '2026-12-22', queries: [] }, suggestQueue: [] };
    const calls = [];
    const code = [
      'let suggestBusy = false;',
      'const SUGGEST_URL = "https://api.bing.com/osjson.aspx?query=";',
      'const SUGGEST_MAX = 10;',
      'const SUGGEST_QUEUE_MAX = 24;',
      extractFn('cleanQuery'),
      extractFn('cleanSuggestion'),
      extractFn('parseSuggestions'),
      extractFn('suggestUrl'),
      extractFn('queueSuggestions'),
      extractFn('prefetchSuggestions'),
      'return { prefetch: prefetchSuggestions, busy: () => suggestBusy };'
    ].join('\n');
    const fns = new Function('state', 'save', 'GM_xmlhttpRequest', 'fetch', code)(state, () => {}, opts.gm, opts.fetch);
    return { fns, state, calls };
  };

  const ok = make({
    gm: (o) => {
      ok.calls.push(o);
      o.onload({ status: 200, responseText: '["weather today",["weather radar","weather map"]]' });
    }
  });
  assert.equal(ok.fns.prefetch('weather today'), true);
  assert.equal(ok.calls.length, 1);
  assert.equal(ok.calls[0].method, 'GET');
  assert.equal(ok.calls[0].url, 'https://api.bing.com/osjson.aspx?query=weather%20today');
  assert.equal(ok.calls[0].timeout, 4000);
  assert.deepEqual(ok.state.suggestQueue, ['weather radar', 'weather map']);
  assert.equal(ok.fns.busy(), false);

  const bad = make({ gm: (o) => { bad.calls.push(o); o.onload({ status: 500, responseText: 'nope' }); } });
  assert.equal(bad.fns.prefetch('weather today'), true);
  assert.deepEqual(bad.state.suggestQueue, []);
  assert.equal(bad.fns.busy(), false);

  const err = make({ gm: (o) => { o.onerror(); } });
  assert.equal(err.fns.prefetch('weather today'), true);
  assert.deepEqual(err.state.suggestQueue, []);
  assert.equal(err.fns.busy(), false);

  const stuck = make({ gm: () => {} });
  assert.equal(stuck.fns.prefetch('weather today'), true);
  assert.equal(stuck.fns.prefetch('news today'), false, 'one request at a time');
  assert.equal(stuck.fns.busy(), true);

  const viaFetch = make({
    fetch: async () => ({ ok: true, text: async () => '["news today",["news update","world news"]]' })
  });
  assert.equal(viaFetch.fns.prefetch('news today'), true);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(viaFetch.state.suggestQueue, ['news update', 'world news']);
  assert.equal(viaFetch.fns.busy(), false);

  const none = make({});
  assert.equal(none.fns.prefetch('news today'), false);
  assert.equal(none.fns.prefetch(''), false);
});

test('2.49.0: pickQueryNow takes a queued suggestion first, then the corpus, and prefetches', () => {
  const make = (state) => {
    const prefetched = [];
    const code = [
      'let suggestBusy = false;',
      'const SUGGEST_URL = "https://api.bing.com/osjson.aspx?query=";',
      'const SUGGEST_MAX = 10;',
      'const SUGGEST_QUEUE_MAX = 24;',
      'const CORPUS = ["weather today", "news today"];',
      'const CATEGORY_HINTS = [];',
      'const CORPUS_ES = ["clima hoy"];',
      'const CATEGORY_HINTS_ES = [];',
      'function todayKey() { return "2026-12-22"; }',
      'function randInt(a, b) { return a; }',
      'function queryLang() { return "en"; }',
      extractFn('corpusFor'),
      extractFn('cleanQuery'),
      extractFn('rotateUsed'),
      extractFn('corpusPick'),
      extractFn('cleanSuggestion'),
      extractFn('parseSuggestions'),
      extractFn('suggestUrl'),
      extractFn('queueSuggestions'),
      extractFn('takeSuggestion'),
      extractFn('prefetchSuggestions'),
      extractFn('pickQueryNow'),
      'return pickQueryNow;'
    ].join('\n');
    const fn = new Function('state', 'save', 'GM_xmlhttpRequest', 'fetch', code)(state, () => {}, (o) => { prefetched.push(o.url); o.onload({ status: 200, responseText: '[]' }); }, undefined);
    return { fn, prefetched };
  };

  const queued = { used: { date: '2026-12-22', queries: [] }, suggestQueue: ['weather radar'] };
  const a = make(queued);
  assert.equal(a.fn(), 'weather radar');
  assert.deepEqual(queued.suggestQueue, []);
  assert.deepEqual(queued.used.queries, ['weather radar']);
  assert.deepEqual(a.prefetched, ['https://api.bing.com/osjson.aspx?query=weather%20radar']);

  const empty = { used: { date: '2026-12-22', queries: [] }, suggestQueue: [] };
  const b = make(empty);
  assert.equal(b.fn(), 'weather today');
  assert.deepEqual(empty.used.queries, ['weather today']);
  assert.equal(b.prefetched.length, 1);

  const used = { used: { date: '2026-12-22', queries: ['weather today'] }, suggestQueue: ['weather today'] };
  const c = make(used);
  assert.equal(c.fn(), 'news today', 'a used suggestion is skipped and the corpus fills in');
  assert.deepEqual(used.suggestQueue, []);
});

test('2.49.0: Spanish browsers get the Spanish corpus; English stays the default', () => {
  const corpusSrc = source.slice(source.indexOf('const CORPUS = ['), source.indexOf('function queryLang('));
  const fns = new Function(corpusSrc + '\n' + extractFn('queryLang') + '\n' + extractFn('corpusFor')
    + '\nreturn { queryLang: queryLang, corpusFor: corpusFor, CORPUS: CORPUS, CORPUS_ES: CORPUS_ES, HINTS_ES: CATEGORY_HINTS_ES };')();
  assert.equal(fns.queryLang({ language: 'es-MX' }), 'es');
  assert.equal(fns.queryLang({ language: 'es-ES' }), 'es');
  assert.equal(fns.queryLang({ languages: ['es-AR', 'en-US'] }), 'es');
  assert.equal(fns.queryLang({ language: 'en-US' }), 'en');
  assert.equal(fns.queryLang({ language: 'fr-FR' }), 'en');
  assert.equal(fns.queryLang(null), 'en');
  const es = fns.corpusFor('es');
  const en = fns.corpusFor('en');
  assert.equal(es.corpus, fns.CORPUS_ES);
  assert.equal(es.hints, fns.HINTS_ES);
  assert.equal(en.corpus, fns.CORPUS);
  assert.ok(fns.CORPUS_ES.length >= 100, 'Spanish corpus has enough topics');
  assert.ok(fns.HINTS_ES.length >= 10, 'Spanish hints exist');
  assert.equal(new Set(fns.CORPUS_ES).size, fns.CORPUS_ES.length, 'no duplicate Spanish queries');
  assert.ok(fns.CORPUS_ES.includes('clima hoy'));
  assert.ok(fns.CORPUS_ES.every((q) => typeof q === 'string' && q.length >= 3 && q.length <= 80));
});

test('2.49.0: streakInfo warns when the Bing day ends in 6 hours or less', () => {
  const H = 3600 * 1000;
  const make = (resetIn) => new Function('STREAK_RISK_MS', 'dailyDayResetAt', extractFn('streakInfo') + '\nreturn streakInfo;')(6 * H, (t) => t + resetIn);
  const risk = make(3 * H)({ streak: 12 }, 1000, false);
  assert.deepEqual(risk, { days: 12, atRisk: true, doneToday: false, resetIn: 3 * H, text: 'streak 12 days · at risk' });
  const kept = make(3 * H)({ streak: 12 }, 1000, true);
  assert.equal(kept.atRisk, false);
  assert.equal(kept.doneToday, true);
  assert.equal(kept.text, 'streak 12 days · kept today');
  const calm = make(7 * H)({ streak: 12 }, 1000, false);
  assert.equal(calm.atRisk, false);
  assert.equal(calm.text, 'streak 12 days');
  assert.equal(make(3 * H)({ streak: 1 }, 1000, false).text, 'streak 1 day · at risk');
  assert.equal(make(3 * H)({ streak: 0 }, 1000, false), null);
  assert.equal(make(3 * H)({ streak: null }, 1000, false), null);
  assert.equal(make(3 * H)({ streak: 'abc' }, 1000, false), null);
  assert.equal(make(3 * H)({}, 1000, false), null);
});

test('2.49.0: pointsLeftToday adds search points, open More activities and claimable', () => {
  const fn = new Function(extractFn('bonusOfferBase') + '\n' + extractFn('pointsLeftToday') + '\nreturn pointsLeftToday;')();
  const offers = [
    { offerId: 'ENUS_readarticle3_30points', points: 30, promotionType: 'urlreward', complete: false },
    { offerId: 'ENUS_readarticle3_30points', points: 30, promotionType: 'urlreward', complete: true },
    { offerId: 'Gamification_DailySet_20261222_Child1', points: 10, promotionType: 'urlreward', complete: false },
    { offerId: 'ENUS_ExploreOnBing_123', name: 'ExploreOnBing', points: 10, promotionType: 'urlreward', complete: false },
    { offerId: 'WW_pcparent_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard', points: 500, promotionType: 'urlreward', complete: false }
  ];
  assert.equal(fn({ desktop: 10, desktopMax: 200, mobile: 0, mobileMax: 0, claimable: 10, bonusOffers: offers }), 230);
  assert.equal(fn({ desktop: 200, desktopMax: 200, mobile: 0, mobileMax: 0, claimable: 0 }), 0);
  assert.equal(fn({ claimable: 423 }), 423);
  assert.equal(fn({ bonusOffers: [] }), 0);
  assert.equal(fn({}), null);
  assert.equal(fn(null), null);
  assert.equal(fn({ desktop: 250, desktopMax: 200, mobile: 0, mobileMax: 0 }), 0, 'never negative');
});

test('2.49.0: statusText tells the truth on a finished day and while the Daily set works', () => {
  const make = (state, stats, doneToday) => {
    const dailyDoneToday = () => !!doneToday;
    const searchesLeft = (s) => s.left;
    const fmtPts = (n) => String(n);
    const work = new Function('dailyDoneToday', 'searchesLeft', 'fmtPts',
      extractFn('goalsForDisplay') + '\n' + extractFn('dayWorkLeft') + '\n' + extractFn('dayDoneToday') + '\n' + extractFn('pendingTaskNames') + '\nreturn { dayWorkLeft: dayWorkLeft, dayDoneToday: dayDoneToday, pendingTaskNames: pendingTaskNames };'
    )(dailyDoneToday, searchesLeft, fmtPts);
    const searchPointsLeft = (s) => (s.desktop != null && s.desktopMax != null ? Math.max(0, s.desktopMax - s.desktop) : null);
    return new Function(
      'state', 'stats', 'searchesLeft', 'dailyDoneToday', 'totalDone', 'totalPlanned', 'todayKey', 'formatTime', 'fmtClock', 'dayWorkLeft', 'dayDoneToday', 'pendingTaskNames', 'fmtPts', 'searchPointsLeft',
      extractFn('statusText') + '\nreturn statusText;'
    )(state, stats, searchesLeft, dailyDoneToday, () => state.done || 0, () => state.total || 0, () => '2026-12-22', () => '12:00', () => '1m 00s', work.dayWorkLeft, work.dayDoneToday, work.pendingTaskNames, fmtPts, searchPointsLeft);
  };

  const idle = { running: false, autoDaily: true, autoPaused: false, paused: '', dailyOnly: false, workTab: false, done: 0, total: 5 };
  assert.equal(make(idle, { left: 20, dailySetDone: 3, dailySetMax: 3, claimable: 0 }, true)(), 'Starting automatically on this tab: 20 searches left.', '2.50.0: pending searches beat the finished mark');
  assert.equal(make(idle, { left: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0 }, true)(), 'Done for today. Next run starts after reset.');
  assert.equal(make(idle, { left: 20, dailySetDone: 3, dailySetMax: 3, claimable: 0 }, false)(), 'Starting automatically on this tab: 20 searches left.');
  assert.equal(make(idle, { left: 1, dailySetDone: 3, dailySetMax: 3, claimable: 0 }, false)(), 'Starting automatically on this tab: 1 search left.');
  assert.equal(make(idle, { left: 0, dailySetDone: 1, dailySetMax: 3, claimable: 0 }, false)(), 'Searches done. Daily set still to do.');
  assert.equal(make(idle, { left: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0 }, false)(), 'nothing to claim');
  assert.equal(make(idle, { left: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [{ id: 'explore-bing', title: 'Explore on Bing', status: 'pending', progress: { done: 0, max: 40 } }] }, true)(), 'Still to do: Explore on Bing.');
  assert.equal(make(idle, { left: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0, goals: [
    { id: 'wrapped-quiz', title: 'Wrapped quiz', status: 'pending', points: 30 },
    { id: 'test-your-smarts', title: 'Test your smarts', status: 'pending', points: 30 },
    { id: 'default-search', title: 'Default search', status: 'pending', progress: { done: 100, max: 200 } },
    { id: 'explore-bing', title: 'Explore on Bing', status: 'pending', progress: { done: 0, max: 40 } }
  ] }, true)(), 'Still to do: Wrapped quiz, Test your smarts, Default search (+1 more).');
  assert.equal(make(Object.assign({}, idle, { dailyOnly: true }), { left: 20, dailySetDone: 0, dailySetMax: 3, claimable: 0 }, false)(), 'Daily set: working in the hidden tab…');
  assert.equal(make(Object.assign({}, idle, { autoPaused: true }), { left: 20 }, false)(), 'Auto paused. Press Resume auto: 0/5 done today.');
  assert.equal(make(Object.assign({}, idle, { paused: 'signin' }), { left: 20 }, false)(), 'Paused: Bing is signed out. Sign in on bing.com; auto runs again after that.');
  assert.equal(make(Object.assign({}, idle, { autoDaily: false }), { left: 20, dailySetDone: 3, dailySetMax: 3, claimable: 0 }, false)(), 'Auto is off. Switch it on to run 20 searches left.');
  // 2.53.0: real points left from the live counters (65 of 200 -> 135 pts left).
  assert.equal(make(idle, { left: 27, desktop: 65, desktopMax: 200, mobile: 0, mobileMax: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0 }, false)(), 'Starting automatically: 135 pts left (27 searches).');
  assert.equal(make(Object.assign({}, idle, { autoDaily: false }), { left: 27, desktop: 65, desktopMax: 200, mobile: 0, mobileMax: 0, dailySetDone: 3, dailySetMax: 3, claimable: 0 }, false)(), 'Auto is off. Switch it on: 135 pts left (27 searches).');
  assert.match(source, /if \(dayDoneToday\(stats\)\) return 'Done for today\. Next run starts after reset\.';/);
  assert.match(source, /if \(left === 0 && !dailyDone\) return 'Searches done\. Daily set still to do\.';/);
  assert.match(source, /if \(state\.dailyOnly\) return 'Daily set: working in the hidden tab…';/);
  assert.match(source, /if \(todo\.length\) return 'Still to do: ' \+ todo\.slice\(0, 3\)\.join\(', '\)/);
});

test('2.49.0: resumeAuto never starts a run on a finished day', () => {
  const make = (opts) => {
    const calls = { start: 0, render: 0, save: 0 };
    const state = { autoPaused: true, paused: 'x', pausedAt: 5, autoCooldownUntil: 99 };
    const fn = new Function('state', 'save', 'render', 'autoStartDue', 'startRun', 'dayDoneToday', 'totalPlanned', 'totalDone', 'Date', 'stats', 'otherWorkerFresh',
      extractFn('resumeAuto') + '\nreturn resumeAuto;')(state, () => { calls.save += 1; }, () => { calls.render += 1; }, () => !!opts.due, () => { calls.start += 1; }, () => !!opts.doneToday, () => opts.planned, () => opts.done, { now: () => 1000 }, {}, () => !!opts.otherWorker);
    fn();
    return { calls, state };
  };
  const finished = make({ due: false, doneToday: true, planned: 20, done: 5 });
  assert.equal(finished.calls.start, 0, 'finished day: Resume auto does not start a run');
  assert.equal(finished.calls.render, 1);
  assert.equal(finished.state.autoPaused, false);
  const midRun = make({ due: false, doneToday: false, planned: 20, done: 5 });
  assert.equal(midRun.calls.start, 1, 'paused mid-run: Resume auto starts again');
  const due = make({ due: true, doneToday: false, planned: 20, done: 0 });
  assert.equal(due.calls.start, 1);
  const other = make({ due: false, doneToday: false, planned: 20, done: 5, otherWorker: true });
  assert.equal(other.calls.start, 0, '2.54.0: another tab is working: Resume auto never starts a second worker');
  assert.equal(other.calls.render, 1);
  assert.match(source, /if \(dayDoneToday\(stats\)\) \{ render\(\); return; \}\s*if \(totalPlanned\(\) > 0 && totalDone\(\) < totalPlanned\(\)\) startRun\(\); else render\(\);/);
});

test('2.49.0: loadState keeps only clean suggestion strings, capped at 24', () => {
  const DEFAULTS = {
    running: false, mode: 'both', desktopCount: 5, mobileCount: 0, minMs: 8000, maxMs: 16000,
    autoDaily: true, autoPaused: false, pausedAt: 0, fallbackDay: '', runStartedAt: 0, tabTitle: false,
    recovered: 0, failStreak: 0, progress: { desktop: 0, mobile: 0 }, pending: null, nextAt: 0, breakUntil: 0,
    paused: '', used: { date: '', queries: [] }, suggestQueue: [], pos: null, collapsed: false,
    panelHidden: true, notify: false, workTab: false, dailyOnly: false, dailyOnlyAt: 0, claimWorkerAt: 0,
    claimCheckDay: '', closeRequested: 0, autoCooldownUntil: 0, autoPlan: null, goalNews: [],
    goalSearchDay: '', bonusDay: '', dailySet: { date: '', done: [], finished: false, current: null, nextClickAt: 0 }
  };
  const make = (stored) => new Function('GM_getValue', 'STORE_KEY', 'DEFAULTS', 'clone', 'clampInt', 'MIN_DELAY', 'MAX_COUNT', 'SUGGEST_QUEUE_MAX',
    extractFn('loadState') + '\nreturn loadState;')(() => stored, 'ra_state_v1', DEFAULTS, (v) => JSON.parse(JSON.stringify(v)), (v, lo, hi, fb) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : fb; }, 5000, 100, 24);
  const raw = { suggestQueue: ['ok one', 5, '', '   ', 'x'.repeat(120)].concat(Array.from({ length: 30 }, (_, i) => 'topic ' + i)) };
  const loaded = make(JSON.stringify(raw))();
  assert.ok(Array.isArray(loaded.suggestQueue));
  assert.equal(loaded.suggestQueue.length, 24);
  assert.ok(loaded.suggestQueue.every((q) => typeof q === 'string' && q.length <= 80 && q.trim()));
  assert.deepEqual(make(JSON.stringify({}))().suggestQueue, []);
  assert.deepEqual(make(JSON.stringify({ suggestQueue: 'nope' }))().suggestQueue, []);
});

test('2.49.0: panel wiring, CSS and version pins', () => {
  assert.match(source, /const streakLine = el\('span', \{ class: 'streakline', hidden: true, text: '' \}\);/);
  assert.match(source, /const todayPts = el\('span', \{ class: 'todaypts', hidden: true, text: '' \}\);/);
  assert.match(source, /const todayMeta = el\('div', \{ class: 'today-meta', hidden: true \}, streakLine, todayPts\);/);
  assert.match(source, /streakLine: streakLine, todayPts: todayPts, todayMeta: todayMeta/);
  assert.match(source, /const info = signedOut \? null : streakInfo\(stats, Date\.now\(\), doneToday\);/);
  assert.match(source, /refs\.streakLine\.setAttribute\('data-risk', info\.atRisk \? 'true' : 'false'\);/);
  assert.match(source, /const left = signedOut \? null : pointsLeftToday\(stats\);/);
  assert.match(source, /refs\.todayPts\.textContent = '~' \+ fmtPts\(left\) \+ ' pts left today';/);
  assert.match(source, /\.streakline\[data-risk="true"\]\{border-color:color-mix\(in srgb,var\(--warn\) 60%,var\(--line\)\);color:var\(--warn\)\}/);
  assert.match(source, /\.todaypts\{border-color:color-mix\(in srgb,var\(--brass\) 45%,var\(--line\)\);color:var\(--brass\)\}/);
  assert.match(source, /\.streakline\[hidden\],\.todaypts\[hidden\]\{display:none\}/);
  assert.match(source, /function pickQueryNow\(\) \{[\s\S]{0,400}if \(!query\) query = takeSuggestion\(\);[\s\S]{0,200}prefetchSuggestions\(query\);/);
  assert.match(source, /suggestQueue: \[\],\s*\/\/ 2\.49\.0/);
  assert.match(source, /@version\s+3\.10\.0/);
  assert.match(source, /const VERSION = '3\.10\.0';/);
});
