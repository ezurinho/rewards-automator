    // ---- 3.1.0: the AI agent ------------------------------------------------
    // The agent is native: it runs inside the script, offline, with no outside
    // AI service. It reads the task journal, finds what pays and what fails,
    // proposes small changes and keeps only what passes the gate. Every change
    // is versioned and can be rolled back. It never redeems, never spends and
    // never touches the account.
    const JOURNAL_KEY = 'ra_journal_v1';
    const JOURNAL_MAX = 400;
    const AGENT_MEM_KEY = 'ra_agent_mem_v1';
    const AGENT_CFG_KEY = 'ra_agent_cfg_v1';
    const AGENT_MAX_CHANGES = 2;             // max changes entered in one round
    const AGENT_MAX_PROPOSALS = 4;           // proposals shown per round
    const AGENT_ROUND_MS = 6 * 3600 * 1000;  // one round every 6 hours
    const AGENT_ROLLBACK_MS = 2 * 24 * 3600 * 1000; // a change that does not help is rolled back after 2 days
    const AGENT_MIN_FAILS = 2;               // a task needs this many fails before a fix
    const AGENT_SAFE_MIN_MS = 45000;
    const AGENT_SAFE_MAX_MS = 300000;
    const AGENT_GAP_DEFAULT = 1200;
    const AGENT_GAP_SLOW = 2500;
    const AGENT_TYPES = ['daily', 'more', 'explore', 'punch', 'quest', 'search', 'claim', 'keep', 'read', 'checkin', 'discovery'];
    const AGENT_LABELS = { daily: 'Daily set', more: 'More activities', explore: 'Explore', punch: 'Punch card', quest: 'Quest', search: 'Search', claim: 'Claim', keep: 'Keep earning', read: 'Read to earn', checkin: 'App check-in', discovery: 'Discovery' };
    const AGENT_ERR_WHY = {
        'selector-miss': 'the page selector did not match',
        'stale-action': 'the server action id was old',
        'no-action-id': 'the page did not give an action id',
        'http-fail': 'the search request failed',
        'timeout': 'the page took too long',
        'no-credit': 'Bing did not count the search',
        'captcha': 'Bing asked for verification',
        'server-false': 'the server said no',
        'not-claimed': 'the claim did not credit',
        'no-rsc': 'the page data was not found',
        'not-credited': 'the card did not credit',
        'no-kids': 'the quest steps were not found',
        'network': 'the network call failed'
    };
    // 3.1.0: the real Edge headless gate. tools/agent-gate.mjs runs the agent
    // in Edge 159 and checks every proposal kind before it can enter. Only the
    // kinds listed here are entered; the rest become learned.
    const AGENT_GATE = { edge: '159.0.4402.78', at: '2026-12-25', kinds: ['fix', 'timing', 'earn'], ok: true };
    // The only keys the agent may change. Anything else (points, redeem, spend,
    // account, suspension, captcha, daily cap) is refused by the guard.
    const AGENT_ALLOW = {
        'timing': ['minMs', 'maxMs'],
        'gap': [AGENT_GAP_DEFAULT, AGENT_GAP_SLOW],
        'via.search': ['http', 'frame', 'tab'],
        'via.daily': ['rsc', 'dom'],
        'via.more': ['rsc', 'flyout'],
        'via.explore': ['flyout', 'page'],
        'via.claim': ['cta', 'edge'],
        'earn.keep': [true, false],
        'earn.secondPass': [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]
    };

    // 3.3.0: warm-up after a suspension. When the account is back, the first 3
    // days run soft (fewer searches, slower gaps, no odd tasks) and ramp up.
    const WARMUP_KEY = 'ra_warmup_v1';
    const WARMUP_DAYS = 3;
    const WARMUP_DAY_MS = 24 * 3600 * 1000;
    const WARMUP_PLAN = [
        { day: 1, maxSearches: 10, gapMin: 120000, gapMax: 240000, extras: 'none', punch: false, quest: false, label: 'daily set and claim only' },
        { day: 2, maxSearches: 15, gapMin: 90000, gapMax: 180000, extras: 'light', punch: false, quest: false, label: 'plus explore and more activities' },
        { day: 3, maxSearches: 20, gapMin: 60000, gapMax: 150000, extras: 'light', punch: true, quest: false, label: 'plus punch cards' }
    ];
    // 3.3.0: the health score: 0-100 in four parts of 25 (gaps, fails, speed, hours).
    const HEALTH_SAFE_GAP_MS = 45000;
    const HEALTH_SAFE_PER_DAY = 30;
    const HEALTH_NIGHT_END_H = 6;
    const AGENT_FORBIDDEN = /redeem|spend|points|balance|account|password|email|suspend|captcha|daySearches|autoDaily|autoPaused|minDelay|safe/i;

    function journalTypeOf(t) {
        const k = String(t == null ? '' : t).toLowerCase();
        return AGENT_TYPES.indexOf(k) >= 0 ? k : '';
    }
    function readJournal() {
        const raw = readJsonKey(JOURNAL_KEY, null);
        const items = raw && Array.isArray(raw.items) ? raw.items.filter(function (it) { return it && it.t && Number(it.at) > 0; }).slice(-JOURNAL_MAX) : [];
        return { v: 1, items: items };
    }
    function writeJournal(j) {
        const out = { v: 1, items: (Array.isArray(j && j.items) ? j.items : []).slice(-JOURNAL_MAX) };
        writeJsonKey(JOURNAL_KEY, out);
        return out;
    }
    // One task attempt: type, result, points, time, the endpoint or selector it
    // used and the error when it failed.
    function journalNote(type, ok, pts, via, err, extra) {
        const t = journalTypeOf(type);
        if (!t) return null;
        const good = ok === true;
        const p = Math.max(0, Math.round(Number(pts) || 0));
        const entry = { at: Date.now(), t: t, ok: good, pts: good ? p : 0, via: String(via == null ? '' : via).slice(0, 32), err: good ? '' : String(err || 'failed').slice(0, 40) };
        if (extra && typeof extra === 'object') {
            const dur = Math.round(Number(extra.dur) || 0);
            if (dur > 0) entry.dur = Math.min(600000, dur);
            const note = String(extra.note == null ? '' : extra.note).replace(/\s+/g, ' ').trim().slice(0, 60);
            if (note) entry.note = note;
        }
        const j = readJournal();
        const last = j.items[j.items.length - 1];
        if (last && last.t === entry.t && last.ok === entry.ok && last.pts === entry.pts && last.via === entry.via && last.err === entry.err && Math.abs(entry.at - (Number(last.at) || 0)) < 1200) return last;
        j.items.push(entry);
        writeJournal(j);
        try { if (typeof render === 'function') render(); } catch (e) { /* optional */ }
        return entry;
    }
    function agentDayKey(ts) {
        const d = new Date(Number(ts) || 0);
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    // Deterministic attribution: which tasks pay most, which fail and why, by
    // hour and by day. Pure over the journal items.
    function agentAttribution(journal, now) {
        const items = (Array.isArray(journal) ? journal : (journal && Array.isArray(journal.items) ? journal.items : [])).filter(function (it) { return it && it.t && Number(it.at) > 0; });
        const types = {};
        const hourPts = new Array(24).fill(0);
        const hourRuns = new Array(24).fill(0);
        const hourOk = new Array(24).fill(0);
        const wdPts = new Array(7).fill(0);
        const wdRuns = new Array(7).fill(0);
        const wdOk = new Array(7).fill(0);
        const viaMap = {};
        const dayMap = {};
        const total = { runs: 0, ok: 0, fail: 0, pts: 0 };
        items.forEach(function (it) {
            const type = String(it.t);
            const ok = it.ok === true;
            const pts = ok ? Math.max(0, Number(it.pts) || 0) : 0;
            const at = Number(it.at) || 0;
            const d = new Date(at);
            const h = d.getHours();
            const wd = d.getDay();
            const day = agentDayKey(at);
            const via = String(it.via == null ? '' : it.via).slice(0, 32) || 'unknown';
            const rec = types[type] || (types[type] = { t: type, label: AGENT_LABELS[type] || type, runs: 0, ok: 0, fail: 0, pts: 0, lastAt: 0, lastOk: false, errs: {}, hours: new Array(24).fill(0), days: {}, vias: {}, firstFailAt: 0, lastOkAt: 0 });
            rec.runs += 1;
            if (ok) { rec.ok += 1; rec.pts += pts; rec.hours[h] += pts; rec.days[day] = (rec.days[day] || 0) + pts; if (at > rec.lastOkAt) rec.lastOkAt = at; }
            else { rec.fail += 1; const e = String(it.err || 'failed'); rec.errs[e] = (rec.errs[e] || 0) + 1; if (!rec.firstFailAt || at < rec.firstFailAt) rec.firstFailAt = at; }
            if (at >= rec.lastAt) { rec.lastAt = at; rec.lastOk = ok; }
            const vr = rec.vias[via] || (rec.vias[via] = { via: via, runs: 0, ok: 0, fail: 0, pts: 0 });
            vr.runs += 1; if (ok) { vr.ok += 1; vr.pts += pts; } else vr.fail += 1;
            const vm = viaMap[via] || (viaMap[via] = { via: via, runs: 0, ok: 0, fail: 0, pts: 0 });
            vm.runs += 1; if (ok) { vm.ok += 1; vm.pts += pts; } else vm.fail += 1;
            total.runs += 1; if (ok) total.ok += 1; else total.fail += 1; total.pts += pts;
            hourRuns[h] += 1; if (ok) hourOk[h] += 1; hourPts[h] += pts;
            wdRuns[wd] += 1; if (ok) wdOk[wd] += 1; wdPts[wd] += pts;
            const dm = dayMap[day] || (dayMap[day] = { day: day, pts: 0, runs: 0, ok: 0 });
            dm.runs += 1; if (ok) { dm.ok += 1; dm.pts += pts; }
        });
        const viaRows = function (m) {
            return Object.keys(m).map(function (k) {
                const v = m[k];
                return { via: v.via, runs: v.runs, ok: v.ok, fail: v.fail, pts: v.pts, okRate: v.runs ? Math.round(v.ok / v.runs * 100) : 0 };
            }).sort(function (a, b) { return (b.okRate - a.okRate) || (b.runs - a.runs) || (a.via < b.via ? -1 : 1); });
        };
        const list = Object.keys(types).map(function (k) {
            const r = types[k];
            const errKeys = Object.keys(r.errs).sort(function (a, b) { return (r.errs[b] - r.errs[a]) || (a < b ? -1 : 1); });
            return {
                t: r.t, label: r.label, runs: r.runs, ok: r.ok, fail: r.fail, pts: r.pts,
                avg: r.ok ? Math.round(r.pts / r.ok) : 0,
                okRate: r.runs ? Math.round(r.ok / r.runs * 100) : 0,
                lastAt: r.lastAt, lastOk: r.lastOk,
                topErr: errKeys.length ? errKeys[0] : '',
                errs: errKeys.map(function (e) { return { err: e, n: r.errs[e], why: AGENT_ERR_WHY[e] || 'the task failed' }; }),
                hours: r.hours, days: r.days,
                vias: viaRows(r.vias),
                recovered: r.ok > 0 && r.fail > 0 && r.lastOkAt > r.firstFailAt
            };
        });
        list.sort(function (a, b) { return (b.pts - a.pts) || (b.runs - a.runs) || (a.t < b.t ? -1 : 1); });
        const top = list.filter(function (x) { return x.pts > 0; }).slice(0, 3).map(function (x) { return { t: x.t, label: x.label, pts: x.pts, avg: x.avg, runs: x.runs }; });
        const failing = list.filter(function (x) { return x.fail >= 1 && (x.fail >= 2 || x.okRate < 50); })
            .sort(function (a, b) { return (b.fail - a.fail) || (a.okRate - b.okRate) || (a.t < b.t ? -1 : 1); })
            .map(function (x) { return { t: x.t, label: x.label, fail: x.fail, runs: x.runs, okRate: x.okRate, err: x.topErr, why: AGENT_ERR_WHY[x.topErr] || 'the task failed' }; });
        const byHour = hourPts.map(function (pts, h) { return { h: h, pts: pts, runs: hourRuns[h], ok: hourOk[h] }; });
        const bestHours = byHour.filter(function (x) { return x.pts > 0; }).sort(function (a, b) { return (b.pts - a.pts) || (a.h - b.h); }).slice(0, 3).map(function (x) { return { h: x.h, pts: x.pts }; });
        const dayKeys = Object.keys(dayMap).sort();
        const byDay = dayKeys.slice(-14).map(function (k) { return dayMap[k]; });
        const bestDays = byDay.slice().sort(function (a, b) { return (b.pts - a.pts) || (a.day < b.day ? 1 : -1); }).slice(0, 3).filter(function (x) { return x.pts > 0; }).map(function (x) { return { day: x.day, pts: x.pts }; });
        const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const byWeekday = wdPts.map(function (pts, d) { return { d: d, label: WD[d], pts: pts, runs: wdRuns[d], ok: wdOk[d] }; });
        const bestWeekday = byWeekday.filter(function (x) { return x.pts > 0; }).sort(function (a, b) { return (b.pts - a.pts) || (a.d - b.d); }).map(function (x) { return { d: x.d, label: x.label, pts: x.pts }; })[0] || null;
        const byVia = viaRows(viaMap);
        // 3.2.0: the trend (last 7 days vs the 7 before), the points lost to
        // failures and the tasks that failed and then worked again.
        const base = new Date(now == null ? Date.now() : Number(now));
        const keyBack = function (back) { const d = new Date(base.getTime()); d.setDate(d.getDate() - back); return agentDayKey(d.getTime()); };
        let last7 = 0;
        let prev7 = 0;
        for (let b = 0; b < 14; b += 1) {
            const dm = dayMap[keyBack(b)];
            if (!dm) continue;
            if (b < 7) last7 += dm.pts; else prev7 += dm.pts;
        }
        const trend = { last7: last7, prev7: prev7, deltaPct: prev7 > 0 ? Math.round((last7 - prev7) / prev7 * 100) : null };
        let lostPts = 0;
        let lostTop = null;
        list.forEach(function (x) {
            if (!x.fail || !x.avg) return;
            const pts = x.fail * x.avg;
            lostPts += pts;
            if (!lostTop || pts > lostTop.pts) lostTop = { t: x.t, label: x.label, pts: pts };
        });
        const lost = { pts: lostPts, top: lostTop };
        const recovered = list.filter(function (x) { return x.recovered; }).map(function (x) { return x.t; });
        const insights = [];
        if (top.length) insights.push(top[0].label + ' pays most: ' + top[0].avg + ' pts a task');
        if (failing.length) insights.push(failing[0].label + ' fails ' + failing[0].fail + ' of ' + failing[0].runs + ': ' + failing[0].why);
        const goodVia = byVia.filter(function (v) { return v.runs >= 2 && v.okRate >= 80; })[0];
        if (goodVia) insights.push(goodVia.via + ' works ' + goodVia.okRate + '% (' + goodVia.runs + ' runs)');
        if (trend.deltaPct != null) insights.push('points ' + (trend.deltaPct >= 0 ? 'up ' : 'down ') + Math.abs(trend.deltaPct) + '% vs last week');
        if (bestHours.length) insights.push('best hour: ' + String(bestHours[0].h).padStart(2, '0') + ':00');
        if (bestWeekday) insights.push('best day: ' + bestWeekday.label);
        return { total: total, types: list, top: top, failing: failing, byHour: byHour, bestHours: bestHours, byDay: byDay, bestDays: bestDays, byVia: byVia, byWeekday: byWeekday, bestWeekday: bestWeekday, trend: trend, lost: lost, recovered: recovered, insights: insights };
    }
    // 3.3.0: the health score: 0-100 in four parts of 25 (gaps, fails, speed,
    // hours). It reads the journal of the last 3 days and warns when the pace
    // is too fast.
    function healthScore(journal, now, st) {
        const t = now == null ? Date.now() : Number(now);
        const items = (journal && Array.isArray(journal.items) ? journal.items : []).filter(function (it) { return it && Number(it.at) > 0 && Number(it.at) >= t - 3 * 86400000 && Number(it.at) <= t + 60000; });
        const runs = items.length;
        const okN = items.filter(function (it) { return it.ok === true; }).length;
        const searches = items.filter(function (it) { return it.t === 'search'; }).sort(function (a, b) { return a.at - b.at; });
        const gaps = [];
        for (let i = 1; i < searches.length; i += 1) gaps.push(Math.max(0, searches[i].at - searches[i - 1].at));
        gaps.sort(function (a, b) { return a - b; });
        const medianGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
        let gapPart = 25;
        if (medianGap != null) gapPart = medianGap >= HEALTH_SAFE_GAP_MS ? 25 : medianGap >= 30000 ? 16 : medianGap >= 15000 ? 8 : 0;
        const okRate = runs ? okN / runs : 1;
        const failPart = runs === 0 ? 25 : okRate >= 0.95 ? 25 : okRate >= 0.85 ? 18 : okRate >= 0.7 ? 10 : 3;
        const dayCount = {};
        items.forEach(function (it) { const k = agentDayKey(it.at); dayCount[k] = (dayCount[k] || 0) + 1; });
        const todayKey = agentDayKey(t);
        const todayN = dayCount[todayKey] || 0;
        const maxDay = Object.keys(dayCount).reduce(function (m, k) { return Math.max(m, dayCount[k]); }, 0);
        let speedPart = 25;
        if (maxDay > 60) speedPart = 0; else if (maxDay > 40) speedPart = 6; else if (maxDay > HEALTH_SAFE_PER_DAY) speedPart = 15;
        if (todayN > HEALTH_SAFE_PER_DAY) speedPart = Math.min(speedPart, 10);
        const hours = {};
        let night = 0;
        items.forEach(function (it) { const h = new Date(it.at).getHours(); hours[h] = true; if (h < HEALTH_NIGHT_END_H) night += 1; });
        const hourCount = Object.keys(hours).length;
        const nightShare = runs ? night / runs : 0;
        let hourPart = 25 - Math.round(nightShare * 25) - (hourCount <= 1 && runs >= 4 ? 8 : 0);
        hourPart = Math.max(0, Math.min(25, hourPart));
        const score = Math.max(0, Math.min(100, gapPart + failPart + speedPart + hourPart));
        const level = score >= 85 ? 'good' : score >= 70 ? 'ok' : score >= 50 ? 'warn' : 'bad';
        let warn = '';
        if (todayN > HEALTH_SAFE_PER_DAY) warn = 'too fast: ' + todayN + ' searches today (safe cap ' + HEALTH_SAFE_PER_DAY + ')';
        else if (medianGap != null && medianGap < 30000) warn = 'too fast: searches ' + Math.round(medianGap / 1000) + ' s apart (safe ' + Math.round(HEALTH_SAFE_GAP_MS / 1000) + ' s or more)';
        else if (maxDay > HEALTH_SAFE_PER_DAY) warn = 'too fast: ' + maxDay + ' searches in one day (safe cap ' + HEALTH_SAFE_PER_DAY + ')';
        const tips = [];
        if (runs === 0) tips.push('no tasks yet: the score starts at 100');
        else {
            if (gapPart < 25) tips.push('slow the search gap');
            if (failPart < 18) tips.push('failures are high: read the journal');
            if (speedPart < 25) tips.push('fewer searches a day');
            if (hourPart < 18) tips.push('keep the activity in the day');
            if (!tips.length) tips.push('the pace looks normal');
        }
        return { score: score, level: level, parts: { gaps: gapPart, fails: failPart, speed: speedPart, hours: hourPart }, warn: warn, tips: tips, runs: runs, okRate: Math.round(okRate * 100), medianGap: medianGap, today: todayN, maxDay: maxDay };
    }
    function agentCfgDefault() {
        return { v: 1, version: 0, via: {}, gapMs: AGENT_GAP_DEFAULT, earn: { keep: false, secondPass: -1 } };
    }
    function readAgentCfg() {
        const raw = readJsonKey(AGENT_CFG_KEY, null);
        const out = agentCfgDefault();
        if (!raw || typeof raw !== 'object') return out;
        out.version = Math.max(0, Number(raw.version) || 0);
        if (raw.via && typeof raw.via === 'object') {
            Object.keys(raw.via).forEach(function (k) {
                const v = raw.via[k];
                if (AGENT_ALLOW['via.' + k] && AGENT_ALLOW['via.' + k].indexOf(v) >= 0) out.via[k] = v;
            });
        }
        if (Number(raw.gapMs) === AGENT_GAP_SLOW) out.gapMs = AGENT_GAP_SLOW;
        if (raw.earn && typeof raw.earn === 'object') {
            out.earn.keep = raw.earn.keep === true;
            const sp = Number(raw.earn.secondPass);
            if (Number.isInteger(sp) && sp >= 0 && sp <= 23) out.earn.secondPass = sp;
        }
        return out;
    }
    function writeAgentCfg(cfg) {
        const out = agentCfgDefault();
        if (cfg && typeof cfg === 'object') {
            out.version = Math.max(0, Number(cfg.version) || 0);
            out.via = cfg.via && typeof cfg.via === 'object' ? cfg.via : {};
            out.gapMs = Number(cfg.gapMs) === AGENT_GAP_SLOW ? AGENT_GAP_SLOW : AGENT_GAP_DEFAULT;
            const sp = cfg.earn ? Number(cfg.earn.secondPass) : -1;
            out.earn = { keep: !!(cfg.earn && cfg.earn.keep), secondPass: Number.isInteger(sp) && sp >= 0 && sp <= 23 ? sp : -1 };
        }
        writeJsonKey(AGENT_CFG_KEY, out);
        return out;
    }
    function agentVia(type) {
        const cfg = readAgentCfg();
        return cfg.via && cfg.via[type] ? String(cfg.via[type]) : '';
    }
    function agentEarn(key) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return false;
        const cfg = readAgentCfg();
        if (key === 'keep') return cfg.earn.keep === true;
        if (key === 'secondPass') return cfg.earn.secondPass;
        return false;
    }
    function agentGap() {
        return readAgentCfg().gapMs === AGENT_GAP_SLOW ? AGENT_GAP_SLOW : AGENT_GAP_DEFAULT;
    }
    function readAgentMem() {
        const raw = readJsonKey(AGENT_MEM_KEY, null);
        const out = { v: 1, round: 0, at: 0, version: 0, attempts: [], learned: [], applied: [], history: [], last: null };
        if (raw && typeof raw === 'object') {
            out.round = Math.max(0, Number(raw.round) || 0);
            out.at = Math.max(0, Number(raw.at) || 0);
            out.version = Math.max(0, Number(raw.version) || 0);
            out.attempts = Array.isArray(raw.attempts) ? raw.attempts.filter(function (a) { return a && a.id; }).slice(-60) : [];
            out.learned = Array.isArray(raw.learned) ? raw.learned.filter(function (a) { return a && a.id; }).slice(-60) : [];
            out.applied = Array.isArray(raw.applied) ? raw.applied.filter(function (a) { return a && a.id; }).slice(-20) : [];
            out.history = Array.isArray(raw.history) ? raw.history.filter(function (a) { return a && a.id; }).slice(-60) : [];
            out.last = raw.last && typeof raw.last === 'object' ? raw.last : null;
        }
        return out;
    }
    function writeAgentMem(mem) {
        const out = { v: 1, round: Math.max(0, Number(mem && mem.round) || 0), at: Math.max(0, Number(mem && mem.at) || 0), version: Math.max(0, Number(mem && mem.version) || 0), attempts: (Array.isArray(mem && mem.attempts) ? mem.attempts : []).slice(-60), learned: (Array.isArray(mem && mem.learned) ? mem.learned : []).slice(-60), applied: (Array.isArray(mem && mem.applied) ? mem.applied : []).slice(-20), history: (Array.isArray(mem && mem.history) ? mem.history : []).slice(-60), last: mem && mem.last && typeof mem.last === 'object' ? mem.last : null };
        writeJsonKey(AGENT_MEM_KEY, out);
        return out;
    }
    // Guardrails: the agent never redeems, never spends and never touches the
    // account. Only the keys in AGENT_ALLOW can change, inside safe bounds.
    function agentGuard(proposal) {
        const p = proposal && typeof proposal === 'object' ? proposal : null;
        if (!p || !p.id || !p.change || typeof p.change !== 'object') return { ok: false, why: 'bad proposal' };
        if (['fix', 'timing', 'earn'].indexOf(p.kind) < 0) return { ok: false, why: 'bad kind' };
        const key = String(p.change.key || '');
        if (!key) return { ok: false, why: 'no change key' };
        if (AGENT_FORBIDDEN.test(key)) return { ok: false, why: 'guard: the agent never touches points, redeem, spend or the account' };
        if (!Object.prototype.hasOwnProperty.call(AGENT_ALLOW, key)) return { ok: false, why: 'guard: key not allowed' };
        const to = p.change.to;
        if (key === 'timing') {
            if (!to || typeof to !== 'object') return { ok: false, why: 'guard: bad timing' };
            const lo = Number(to.minMs);
            const hi = Number(to.maxMs);
            if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { ok: false, why: 'guard: bad timing' };
            if (lo < AGENT_SAFE_MIN_MS || hi > AGENT_SAFE_MAX_MS || hi < lo + 15000) return { ok: false, why: 'guard: timing outside the safe range' };
            return { ok: true, why: '' };
        }
        if (AGENT_ALLOW[key].indexOf(to) < 0) return { ok: false, why: 'guard: value not allowed' };
        return { ok: true, why: '' };
    }
    // The gate: every proposal is checked before it enters. It must pass the
    // guard, the safe bounds, the probe of the real page (the path it wants
    // exists), the "does not break what works" rule, the max changes per round
    // and the real Edge headless gate (AGENT_GATE.kinds).
    function agentGate(proposal, ctx) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return { ok: false, why: 'suspended' };
        const c = ctx || {};
        const g = agentGuard(proposal);
        if (!g.ok) return g;
        const p = proposal;
        const mem = c.mem || {};
        const learned = Array.isArray(mem.learned) ? mem.learned : [];
        if (learned.some(function (x) { return x && x.id === p.id; })) return { ok: false, why: 'learned: this did not work before' };
        const applied = Array.isArray(mem.applied) ? mem.applied : [];
        if (applied.some(function (x) { return x && x.id === p.id; })) return { ok: false, why: 'already in' };
        if (typeof c.entered === 'number' && c.entered >= AGENT_MAX_CHANGES) return { ok: false, why: 'max changes this round' };
        if (AGENT_GATE.kinds.indexOf(p.kind) < 0) return { ok: false, why: 'not tested in Edge yet' };
        const key = p.change.key;
        const to = p.change.to;
        const att = c.attribution || null;
        const probe = c.probe || {};
        // Does not break what works: a task that pays and works is left alone.
        if (p.kind === 'fix' && att && Array.isArray(att.types)) {
            const type = String(p.type || '');
            const rec = att.types.find(function (x) { return x.t === type; });
            if (rec && rec.okRate >= 80 && rec.pts > 0) return { ok: false, why: 'works: this task already works' };
        }
        // Probe: the path the proposal wants must exist right now.
        if (key === 'via.search') {
            if (to === 'frame' && !probe.canFrame) return { ok: false, why: 'probe: the hidden frame is not available' };
            if (to === 'http' && !probe.canHttp) return { ok: false, why: 'probe: the HTTP search is not available' };
        } else if (key === 'via.daily') {
            if (to === 'dom' && !probe.dailyDom) return { ok: false, why: 'probe: no Daily set cards on the page' };
        } else if (key === 'via.more') {
            if (to === 'flyout' && !probe.flyoutMore) return { ok: false, why: 'probe: no flyout offers' };
        } else if (key === 'via.explore') {
            if (to === 'page' && !probe.explorePage) return { ok: false, why: 'probe: the Explore page is not available' };
        } else if (key === 'via.claim') {
            if (to === 'cta' && !probe.claimCta) return { ok: false, why: 'probe: no claim button on the page' };
            if (to === 'edge' && !probe.claimEdge) return { ok: false, why: 'probe: the server claim is not available' };
        } else if (key === 'earn.keep') {
            if (to === true && !probe.flyoutMore) return { ok: false, why: 'probe: no flyout offers' };
        }
        return { ok: true, why: '' };
    }
    // One agent round: read the journal, the account state and the attempts
    // memory, then propose small changes. Pure: no storage, no page.
    function agentRound(ctx) {
        const c = ctx || {};
        const now = c.now == null ? Date.now() : Number(c.now);
        const att = c.attribution || agentAttribution(c.journal, now);
        const mem = c.mem || {};
        const cfg = c.cfg || agentCfgDefault();
        const st = c.state || {};
        const statsObj = c.stats || {};
        const items = Array.isArray(c.journal) ? c.journal : (c.journal && Array.isArray(c.journal.items) ? c.journal.items : []);
        const learned = {};
        (Array.isArray(mem.learned) ? mem.learned : []).forEach(function (x) { if (x && x.id) learned[x.id] = true; });
        const applied = {};
        (Array.isArray(mem.applied) ? mem.applied : []).forEach(function (x) { if (x && x.id) applied[x.id] = true; });
        const out = [];
        const add = function (p) {
            if (!p || !p.id || learned[p.id] || applied[p.id]) return;
            if (out.some(function (x) { return x.id === p.id; })) return;
            out.push(p);
        };
        const via = cfg.via || {};
        const cut = now - 3 * 24 * 3600 * 1000;
        const rec = {};
        items.forEach(function (it) {
            if (!it || !it.t || (Number(it.at) || 0) < cut) return;
            const r = rec[it.t] || (rec[it.t] = { ok: 0, fail: 0, errs: {}, pts: 0 });
            if (it.ok === true) { r.ok += 1; r.pts += Math.max(0, Number(it.pts) || 0); }
            else { r.fail += 1; const e = String(it.err || 'failed'); r.errs[e] = (r.errs[e] || 0) + 1; }
        });
        const topErrOf = function (r) {
            const ks = Object.keys(r.errs).sort(function (a, b) { return (r.errs[b] - r.errs[a]) || (a < b ? -1 : 1); });
            return ks.length ? ks[0] : '';
        };
        const labelOf = function (t) { return AGENT_LABELS[t] || t; };
        const whyOf = function (e) { return AGENT_ERR_WHY[e] || 'the task failed'; };
        // ---- fixes for failing tasks: a new endpoint or selector ----
        const fix = function (type, errs, id, to, title, detail) {
            const r = rec[type];
            if (!r || r.fail < AGENT_MIN_FAILS) return;
            const err = topErrOf(r);
            if (errs.indexOf(err) < 0) return;
            const key = 'via.' + type;
            const from = via[type] || (type === 'daily' ? 'rsc' : type === 'more' ? 'rsc' : type === 'explore' ? 'flyout' : type === 'claim' ? 'cta' : 'http');
            if (from === to) return;
            add({ id: id, kind: 'fix', type: type, err: err, title: title, detail: detail, why: labelOf(type) + ' failed ' + r.fail + ' of ' + (r.ok + r.fail) + ' times: ' + whyOf(err) + '.', change: { key: key, from: from, to: to } });
        };
        fix('search', ['http-fail'], 'fix:search:frame', 'frame', 'Search: use the hidden frame', 'The HTTP search request failed. The hidden frame runs the real Bing page instead.');
        if (rec.search && rec.search.fail >= AGENT_MIN_FAILS && topErrOf(rec.search) === 'timeout') {
            const to = via.search === 'frame' ? 'http' : 'frame';
            add({ id: 'fix:search:' + to, kind: 'fix', type: 'search', err: 'timeout', title: to === 'http' ? 'Search: use the HTTP search' : 'Search: use the hidden frame', detail: 'The search page took too long. Try the other search path.', why: 'Search failed ' + rec.search.fail + ' of ' + (rec.search.ok + rec.search.fail) + ' times: ' + whyOf('timeout') + '.', change: { key: 'via.search', from: via.search || 'http', to: to } });
        }
        fix('daily', ['stale-action', 'server-false', 'no-action-id', 'no-rsc'], 'fix:daily:dom', 'dom', 'Daily set: use the page cards', 'The server action failed. The page cards are clicked on the page instead.');
        fix('more', ['stale-action', 'server-false', 'no-action-id'], 'fix:more:flyout', 'flyout', 'More activities: use the flyout report', 'The server action failed. The flyout report endpoint is tried instead.');
        fix('explore', ['not-credited'], 'fix:explore:page', 'page', 'Explore: open the search page', 'The background report did not credit the card. The search page is opened instead.');
        // 3.2.0: if the other path is already in and still fails, try the first one again.
        if (via.daily === 'dom') fix('daily', ['stale-action', 'server-false', 'no-action-id', 'no-rsc'], 'fix:daily:rsc', 'rsc', 'Daily set: use the server action', 'The page cards failed. The server action is tried again.');
        if (via.more === 'flyout') fix('more', ['stale-action', 'server-false', 'no-action-id'], 'fix:more:rsc', 'rsc', 'More activities: use the server action', 'The flyout report failed. The server action is tried again.');
        if (via.explore === 'page') fix('explore', ['not-credited'], 'fix:explore:flyout', 'flyout', 'Explore: use the background report', 'The search page did not credit the card. The background report is tried again.');
        if (rec.claim && rec.claim.fail >= AGENT_MIN_FAILS && topErrOf(rec.claim) === 'not-claimed') {
            const to = via.claim === 'edge' ? 'cta' : 'edge';
            add({ id: 'fix:claim:' + to, kind: 'fix', type: 'claim', err: 'not-claimed', title: to === 'edge' ? 'Claim: use the server action' : 'Claim: use the claim button', detail: to === 'edge' ? 'The claim button did not credit. The server claim action is tried instead.' : 'The server claim did not credit. The claim button on the page is tried instead.', why: 'Claim failed ' + rec.claim.fail + ' of ' + (rec.claim.ok + rec.claim.fail) + ' times: ' + whyOf('not-claimed') + '.', change: { key: 'via.claim', from: via.claim || 'cta', to: to } });
        }
        const slowErrs = ['stale-action', 'server-false', 'no-action-id'];
        const slowType = (rec.punch && rec.punch.fail >= AGENT_MIN_FAILS && slowErrs.indexOf(topErrOf(rec.punch)) >= 0) ? 'punch' : ((rec.quest && rec.quest.fail >= AGENT_MIN_FAILS && slowErrs.indexOf(topErrOf(rec.quest)) >= 0) ? 'quest' : '');
        if (slowType && cfg.gapMs !== AGENT_GAP_SLOW) {
            const r = rec[slowType];
            add({ id: 'fix:gap:slow', kind: 'fix', type: slowType, err: topErrOf(r), title: 'Reports: slow down', detail: 'Wait 2.5 s between report calls instead of 1.2 s.', why: labelOf(slowType) + ' failed ' + r.fail + ' of ' + (r.ok + r.fail) + ' times: ' + whyOf(topErrOf(r)) + '.', change: { key: 'gap', from: cfg.gapMs || AGENT_GAP_DEFAULT, to: AGENT_GAP_SLOW } });
        }
        // 3.2.0: the slow gap goes back to normal after 5 clean reports.
        const reportTypes = ['daily', 'more', 'punch', 'quest'];
        const recentReports = items.filter(function (it) { return it && reportTypes.indexOf(it.t) >= 0 && (Number(it.at) || 0) >= cut; });
        const lastReports = recentReports.slice(-5);
        if (cfg.gapMs === AGENT_GAP_SLOW && lastReports.length >= 5 && lastReports.every(function (it) { return it.ok === true; })) {
            add({ id: 'timing:gap:fast', kind: 'timing', type: 'daily', title: 'Reports: back to the normal gap', detail: 'Wait 1.2 s between report calls again: the last reports all worked.', why: 'The last 5 reports worked with the slow gap.', change: { key: 'gap', from: AGENT_GAP_SLOW, to: AGENT_GAP_DEFAULT } });
        }
        // ---- better timing: wider gaps after searches that did not count or a captcha ----
        const sr = rec.search;
        const badSearch = sr ? (sr.errs['no-credit'] || 0) + (sr.errs['captcha'] || 0) : 0;
        const curMin = Number(st.minMs) || 45000;
        const curMax = Number(st.maxMs) || 150000;
        if (badSearch >= AGENT_MIN_FAILS && curMax < 240000) {
            const toMin = Math.min(120000, curMin + 15000);
            const toMax = Math.min(AGENT_SAFE_MAX_MS, Math.max(curMax + 30000, toMin + 15000));
            add({ id: 'timing:widen', kind: 'timing', type: 'search', title: 'Searches: wait longer', detail: 'Wait ' + Math.round(toMin / 1000) + ' to ' + Math.round(toMax / 1000) + ' s between searches (was ' + Math.round(curMin / 1000) + ' to ' + Math.round(curMax / 1000) + ' s).', why: 'Bing did not count ' + badSearch + ' searches or asked for verification in the last 3 days.', change: { key: 'timing', from: { minMs: curMin, maxMs: curMax }, to: { minMs: toMin, maxMs: toMax } } });
        }
        const widened = (Array.isArray(mem.applied) ? mem.applied : []).some(function (a) { return a && a.id === 'timing:widen'; });
        if (widened && sr && sr.fail === 0 && sr.ok >= 5 && curMax > 150000) {
            add({ id: 'timing:reset', kind: 'timing', type: 'search', title: 'Searches: back to the normal gap', detail: 'Wait 45 to 150 s again: the last searches all counted.', why: 'No search failed in the last 3 days.', change: { key: 'timing', from: { minMs: curMin, maxMs: curMax }, to: { minMs: 45000, maxMs: 150000 } } });
        }
        // ---- new ways to earn: keep earning cards and a second pass at the best hour ----
        const moreOffers = Array.isArray(statsObj.moreOffers) ? statsObj.moreOffers : [];
        const openKeep = moreOffers.filter(function (o) { return o && !o.complete && Number(o.points) > 0; });
        const keepRecent = items.some(function (it) { return it && it.t === 'keep' && it.ok === true && (Number(it.at) || 0) >= now - 48 * 3600 * 1000; });
        if (!cfg.earn.keep && openKeep.length > 0 && !keepRecent) {
            const keepPts = openKeep.reduce(function (s, o) { return s + Number(o.points || 0); }, 0);
            add({ id: 'earn:keep', kind: 'earn', type: 'keep', title: 'Keep earning: claim in the daily pass', detail: openKeep.length + ' Keep earning ' + (openKeep.length === 1 ? 'card is' : 'cards are') + ' open. Claim them in the daily pass.', why: 'Keep earning cards pay ' + keepPts + ' pts and none was claimed in the last 2 days.', change: { key: 'earn.keep', from: false, to: true } });
        }
        const extraTypes = ['more', 'explore', 'punch', 'keep', 'quest'];
        const exHours = new Array(24).fill(0);
        const exDays = {};
        items.forEach(function (it) {
            if (!it || it.ok !== true || extraTypes.indexOf(it.t) < 0) return;
            const at = Number(it.at) || 0;
            if (at < now - 14 * 24 * 3600 * 1000) return;
            exHours[new Date(at).getHours()] += Math.max(0, Number(it.pts) || 0);
            exDays[agentDayKey(at)] = true;
        });
        let bestH = -1;
        let bestPts = 0;
        for (let h = 0; h < 24; h += 1) { if (exHours[h] > bestPts) { bestPts = exHours[h]; bestH = h; } }
        if (cfg.earn.secondPass < 0 && bestH >= 12 && bestPts > 0 && Object.keys(exDays).length >= 2) {
            const hh = String(bestH).padStart(2, '0') + ':00';
            add({ id: 'earn:secondpass', kind: 'earn', type: 'more', title: 'Extra tasks: second pass at ' + hh, detail: 'Most extra tasks paid around ' + hh + '. A second daily pass at that hour catches new offers.', why: 'Extra tasks paid ' + bestPts + ' pts around ' + hh + ' in the last 14 days.', change: { key: 'earn.secondPass', from: -1, to: bestH } });
        }
        return { at: now, attribution: att, proposals: out.slice(0, AGENT_MAX_PROPOSALS) };
    }
    // Apply one proposal: the gate decides. A pass enters the change with a new
    // version and a rollback record; a fail becomes learned.
    function agentApply(proposal, ctx) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return { ok: false, why: 'suspended', learned: false };
        const c = ctx || {};
        const now = c.now == null ? Date.now() : Number(c.now);
        const mem = c.mem || readAgentMem();
        const cfg = c.cfg || readAgentCfg();
        const st = c.state || state;
        const gate = agentGate(proposal, Object.assign({}, c, { mem: mem, cfg: cfg }));
        if (!gate.ok) {
            if (proposal && proposal.id) {
                mem.learned.push({ id: proposal.id, kind: proposal.kind || '', title: proposal.title || '', why: gate.why, at: now });
                mem.attempts.push({ id: proposal.id, kind: proposal.kind || '', title: proposal.title || '', change: proposal.change || null, at: now, result: 'learned', why: gate.why });
            }
            writeAgentMem(mem);
            return { ok: false, why: gate.why, learned: true };
        }
        const key = proposal.change.key;
        const to = proposal.change.to;
        const from = proposal.change.from;
        const version = Math.max(0, Number(cfg.version) || 0) + 1;
        if (key === 'timing') { st.minMs = Number(to.minMs); st.maxMs = Number(to.maxMs); }
        else if (key === 'gap') { cfg.gapMs = Number(to) === AGENT_GAP_SLOW ? AGENT_GAP_SLOW : AGENT_GAP_DEFAULT; }
        else if (key === 'via.search' || key === 'via.daily' || key === 'via.more' || key === 'via.explore' || key === 'via.claim') { cfg.via[String(key).slice(4)] = to; }
        else if (key === 'earn.keep') { cfg.earn.keep = to === true; }
        else if (key === 'earn.secondPass') { cfg.earn.secondPass = Number(to); }
        cfg.version = version;
        writeAgentCfg(cfg);
        mem.version = version;
        mem.applied.push({ id: proposal.id, kind: proposal.kind, type: proposal.type || '', err: proposal.err || '', key: key, from: from, to: to, at: now, version: version });
        mem.history.push({ version: version, at: now, id: proposal.id, kind: proposal.kind, title: proposal.title || '', key: key, from: from, to: to, result: 'entered' });
        mem.attempts.push({ id: proposal.id, kind: proposal.kind, title: proposal.title || '', change: proposal.change, at: now, result: 'entered', why: '' });
        writeAgentMem(mem);
        try { if (typeof save === 'function') save(); } catch (e) { /* optional */ }
        return { ok: true, version: version };
    }
    // Rollback: restore the value a change replaced and mark it learned, so the
    // agent does not try it again.
    function agentRollback(version, ctx) {
        const c = ctx || {};
        const now = c.now == null ? Date.now() : Number(c.now);
        const mem = c.mem || readAgentMem();
        const cfg = c.cfg || readAgentCfg();
        const st = c.state || state;
        const hist = Array.isArray(mem.history) ? mem.history : [];
        let idx = -1;
        for (let i = hist.length - 1; i >= 0; i -= 1) {
            if (hist[i] && hist[i].result === 'entered' && (version == null || Number(hist[i].version) === Number(version))) { idx = i; break; }
        }
        if (idx < 0) return { ok: false, why: 'nothing to roll back' };
        const h = hist[idx];
        const key = String(h.key || '');
        const from = h.from;
        if (key === 'timing' && from && typeof from === 'object') { st.minMs = Number(from.minMs) || 45000; st.maxMs = Number(from.maxMs) || 150000; }
        else if (key === 'gap') { cfg.gapMs = Number(from) === AGENT_GAP_SLOW ? AGENT_GAP_SLOW : AGENT_GAP_DEFAULT; }
        else if (key === 'via.search' || key === 'via.daily' || key === 'via.more' || key === 'via.explore' || key === 'via.claim') { if (from) cfg.via[String(key).slice(4)] = from; else delete cfg.via[String(key).slice(4)]; }
        else if (key === 'earn.keep') { cfg.earn.keep = from === true; }
        else if (key === 'earn.secondPass') { cfg.earn.secondPass = Number(from); }
        const nextVersion = Math.max(0, Number(cfg.version) || 0) + 1;
        cfg.version = nextVersion;
        writeAgentCfg(cfg);
        hist[idx].result = 'rolled';
        hist[idx].rolledAt = now;
        mem.history = hist;
        mem.applied = (Array.isArray(mem.applied) ? mem.applied : []).filter(function (a) { return a && a.id !== h.id; });
        mem.learned.push({ id: h.id, kind: h.kind || '', title: h.title || h.id, why: 'rolled back', at: now });
        mem.history.push({ version: nextVersion, at: now, id: h.id, kind: h.kind || '', title: h.title || '', key: key, from: h.to, to: from, result: 'rolled' });
        mem.version = nextVersion;
        mem.attempts.push({ id: h.id, kind: h.kind || '', title: h.title || h.id, change: { key: key, from: h.to, to: from }, at: now, result: 'rolled', why: 'rolled back' });
        writeAgentMem(mem);
        try { if (typeof save === 'function') save(); } catch (e) { /* optional */ }
        return { ok: true, version: nextVersion };
    }
    // What the real page and account can do right now, for the gate probe.
    function agentProbe() {
        const out = { canHttp: false, canFrame: false, dailyDom: false, explorePage: false, claimCta: false, claimEdge: false, flyoutMore: false };
        try { out.canHttp = typeof canHttpSearch === 'function' && canHttpSearch(); } catch (e) { /* optional */ }
        try { out.canFrame = typeof canFrameSearch === 'function' && canFrameSearch(); } catch (e) { /* optional */ }
        try { out.dailyDom = (typeof dailySetCollect === 'function' && dailySetCollect(document).length > 0) || (typeof rscDailyCards === 'function' && rscDailyCards(document).length > 0); } catch (e) { /* optional */ }
        try { out.explorePage = (typeof rewardsApiMode === 'function' && rewardsApiMode()) || /^\/earn\/?$/i.test(String(location.pathname || '')); } catch (e) { /* optional */ }
        try { out.claimCta = (typeof claimCards === 'function' && claimCards().length > 0) || (typeof claimCtaNodes === 'function' && claimCtaNodes(document).length > 0); } catch (e) { /* optional */ }
        try { out.claimEdge = typeof EDGE_API !== 'undefined' && !!EDGE_API && typeof postClaimServerAction === 'function'; } catch (e) { /* optional */ }
        try { out.flyoutMore = Array.isArray(stats.moreOffers) && stats.moreOffers.some(function (o) { return o && !o.complete && Number(o.points) > 0; }); } catch (e) { /* optional */ }
        return out;
    }
    // One full round: read, attribute, propose, gate, apply (max N), roll back
    // changes that did not help, remember the result.
    function agentRunRound(opts) {
        const o = opts || {};
        const now = o.now == null ? Date.now() : Number(o.now);
        const force = o.force === true;
        if (typeof suspendedNow === 'function' && suspendedNow()) return { skipped: 'suspended' };
        if (typeof state !== 'undefined' && state.quickOnly) return { skipped: 'quick' };
        if (typeof warmupNow === 'function' && warmupNow()) return { skipped: 'warmup' };
        if (state.captchaStop) return { skipped: 'captcha' };
        const mem = readAgentMem();
        if (!force && mem.at && now - mem.at < AGENT_ROUND_MS) return { skipped: 'wait' };
        const cfg = readAgentCfg();
        const journal = readJournal();
        const att = agentAttribution(journal, now);
        const round = mem.round + 1;
        mem.round = round;
        mem.at = now;
        // Roll back a change that did not help: older than 2 days and the task
        // still fails the same way.
        const rolled = [];
        (mem.applied || []).slice().forEach(function (a) {
            if (!a || !a.id || now - (Number(a.at) || 0) < AGENT_ROLLBACK_MS) return;
            const f = (att.failing || []).find(function (x) { return x.t === a.type; });
            if (a.kind === 'fix' && f && a.err && f.err === a.err) {
                const r = agentRollback(a.version, { now: now, mem: mem, cfg: cfg, state: state });
                if (r.ok) rolled.push(a.id);
            }
        });
        const probe = agentProbe();
        const ctx = { now: now, journal: journal, state: state, stats: stats, mem: mem, cfg: cfg, attribution: att, probe: probe, entered: 0 };
        const roundOut = agentRound(ctx);
        const results = [];
        let entered = 0;
        roundOut.proposals.forEach(function (p) {
            const r = agentApply(p, Object.assign({}, ctx, { entered: entered }));
            if (r.ok) entered += 1;
            results.push({ id: p.id, kind: p.kind, title: p.title, detail: p.detail, why: p.why, result: r.ok ? 'entered' : 'learned', why2: r.ok ? '' : r.why });
        });
        mem.last = { round: round, at: now, entered: entered, learned: results.filter(function (x) { return x.result === 'learned'; }).length, rolled: rolled.length, proposals: results };
        writeAgentMem(mem);
        try { if (typeof save === 'function') save(); } catch (e) { /* optional */ }
        try { if (typeof render === 'function') render(); } catch (e) { /* optional */ }
        return { round: round, entered: entered, learned: mem.last.learned, rolled: rolled.length, proposals: results, attribution: att };
    }
    function agentRoundDue(now) {
        const t = now == null ? Date.now() : Number(now);
        if (typeof suspendedNow === 'function' && suspendedNow()) return false;
        if (typeof warmupNow === 'function' && warmupNow()) return false;
        if (state.captchaStop) return false;
        const mem = readAgentMem();
        if (mem.at && t - mem.at < AGENT_ROUND_MS) return false;
        const j = readJournal();
        return j.items.length > 0 || mem.round > 0;
    }
    function agentStatus() {
        const mem = readAgentMem();
        const att = agentAttribution(readJournal(), Date.now());
        const last = mem.last || null;
        const learned = Array.isArray(mem.learned) ? mem.learned : [];
        const top = att.top && att.top.length ? att.top[0] : null;
        const fail = att.failing && att.failing.length ? att.failing[0] : null;
        const lastLearned = learned.length ? learned[learned.length - 1] : null;
        const learnedLine = lastLearned ? ('learned: ' + (lastLearned.title || lastLearned.id) + ' (' + (lastLearned.why || '') + ')') : (fail ? (fail.label + ' fails: ' + fail.why) : (top ? (top.label + ' pays most: ' + top.avg + ' pts a task') : 'no tasks yet'));
        const insights = Array.isArray(att.insights) ? att.insights : [];
        const insightLine = insights.slice(0, 3).join(' · ');
        return {
            round: mem.round,
            version: mem.version,
            learnedCount: learned.length,
            learned: learned.slice(-3).map(function (x) { return { id: x.id, title: x.title || x.id, why: x.why || '' }; }),
            learnedLine: learnedLine,
            insightLine: insightLine,
            health: healthScore(readJournal(), Date.now(), state),
            warmup: warmupNow(),
            insights: insights.slice(0, 4),
            trend: att.trend || null,
            lost: att.lost || null,
            top: top ? { label: top.label, pts: top.pts, avg: top.avg } : null,
            failing: fail ? { label: fail.label, fail: fail.fail, why: fail.why } : null,
            last: last ? { round: last.round, at: last.at, entered: last.entered, learned: last.learned, rolled: last.rolled || 0, proposals: (last.proposals || []).map(function (p) { return { id: p.id, kind: p.kind, title: p.title, result: p.result, why: p.why2 || p.why || '' }; }) } : null,
            result: last ? (last.entered + ' in · ' + last.learned + ' learned' + (last.rolled ? ' · ' + last.rolled + ' rolled back' : '')) : 'no round yet'
        };
    }
    function agentRunNow() {
        const r = agentRunRound({ force: true });
        try { flashStatus(r && r.skipped ? 'AI agent: ' + r.skipped : 'AI agent round ' + (r.round || 0) + ': ' + (r.entered || 0) + ' in, ' + (r.learned || 0) + ' learned'); } catch (e) { /* optional */ }
        agentSig = '';
        try { render(); } catch (e) { /* optional */ }
        return r;
    }
    // 3.1.0: a second daily pass at the hour the agent picked. It catches the
    // extra tasks that show up later in the day.
    function agentSecondPassDue(now) {
        const t = now == null ? Date.now() : Number(now);
        if (typeof suspendedNow === 'function' && suspendedNow()) return false;
        if (typeof warmupNow === 'function' && warmupNow()) return false;
        if (state.captchaStop || state.running || state.dailyOnly || state.workTab || state.paused) return false;
        if (!state.autoDaily || state.autoPaused) return false;
        const h = agentEarn('secondPass');
        if (!(h >= 0 && h <= 23)) return false;
        if (new Date(t).getHours() !== h) return false;
        if (state.secondPassDay === dailyDayKey()) return false;
        return true;
    }
    function agentSecondPass(now) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return false;
        const t = now == null ? Date.now() : Number(now);
        state.secondPassDay = dailyDayKey();
        rscTriedAt = 0;
        extrasTriedAt = 0;
        discoveryTriedAt = 0;
        claimTriedAt = 0;
        claimEdgeAt = 0;
        try { save(); } catch (e) { /* optional */ }
        if (typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) {
            try { maybeCompleteDailySetRsc(t); } catch (e) { /* optional */ }
            try { maybeCompleteExtrasRsc(t); } catch (e) { /* optional */ }
            try { maybeDiscovery(t); } catch (e) { /* optional */ }
            try { maybeClaim(); } catch (e) { /* optional */ }
            try { maybeClaimEdge(t); } catch (e) { /* optional */ }
            try { maybeExploreQuiet(t); } catch (e) { /* optional */ }
            return true;
        }
        return runDailyNow();
    }
    // 3.3.0: warm-up after a suspension. The account is back: the first 3 days
    // run soft (fewer searches, slower gaps, no odd tasks) and ramp up.
    function readWarmup() {
        const raw = readJsonKey(WARMUP_KEY, null);
        if (!raw || typeof raw !== 'object' || !Number(raw.at)) return null;
        return { at: Number(raw.at) || 0, where: String(raw.where || '') };
    }
    function writeWarmup(rec) {
        const out = { at: Number(rec && rec.at) || Date.now(), where: String(rec && rec.where || 'back') };
        writeJsonKey(WARMUP_KEY, out);
        return out;
    }
    function warmupDay(now) {
        const w = readWarmup();
        if (!w) return 0;
        const t = now == null ? Date.now() : Number(now);
        if (t < w.at) return 1;
        const day = Math.floor((t - w.at) / WARMUP_DAY_MS) + 1;
        return day > WARMUP_DAYS ? 0 : day;
    }
    function warmupNow(now) {
        const w = readWarmup();
        if (!w) return null;
        const day = warmupDay(now);
        if (!day) return null;
        const p = WARMUP_PLAN[day - 1];
        return { day: day, days: WARMUP_DAYS, maxSearches: p.maxSearches, gapMin: p.gapMin, gapMax: p.gapMax, extras: p.extras, punch: p.punch, quest: p.quest, label: p.label, at: w.at, until: w.at + WARMUP_DAYS * WARMUP_DAY_MS };
    }
    function warmupStart(where, now) {
        const t = now == null ? Date.now() : Number(now);
        writeWarmup({ at: t, where: where || 'back' });
        try { if (typeof GM_deleteValue === 'function') GM_deleteValue(SUSPEND_KEY); } catch (e) { /* storage blocked */ }
        state.suspended = null;
        state.paused = '';
        state.pausedAt = 0;
        state.autoPaused = false;
        state.autoDaily = true;
        state.running = false;
        state.dailyOnly = false;
        state.workTab = false;
        state.pending = null;
        state.nextAt = 0;
        state.breakUntil = 0;
        if (typeof stopBackTimer === 'function') stopBackTimer();
        if (typeof startWarmupTimer === 'function') startWarmupTimer();
        try { save(); } catch (e) { /* optional */ }
        try { render(); } catch (e) { /* optional */ }
        try { flashStatus('Warm-up day 1 of 3: ' + WARMUP_PLAN[0].maxSearches + ' searches, slow gaps'); } catch (e) { /* optional */ }
        return warmupNow(t);
    }
    function warmupEnd(now) {
        try { if (typeof GM_deleteValue === 'function') GM_deleteValue(WARMUP_KEY); } catch (e) { /* storage blocked */ }
        try { save(); } catch (e) { /* optional */ }
        try { render(); } catch (e) { /* optional */ }
        return true;
    }
    function warmupDetectBack(now) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return false;
        if (state.suspended || state.paused === 'suspended') { warmupStart('agent', now); return true; }
        return false;
    }
    function agentBackCheck(now) {
        if (typeof suspendedNow !== 'function' || !suspendedNow()) return warmupDetectBack(now);
        if (!state.suspended) return false;
        if (stats.signedIn === false) return false;
        if (!(Number(stats.points) > 0)) return false;
        try { if (suspendTextHit(document.body ? document.body.innerText : '')) return false; } catch (e) { return false; }
        warmupStart('agent', now);
        return true;
    }
    function warmupBlocks(kind) {
        const w = warmupNow();
        if (!w) return false;
        if (kind === 'extras') return w.extras === 'none';
        if (kind === 'punch') return !w.punch;
        if (kind === 'quest') return !w.quest;
        if (kind === 'secondPass' || kind === 'agent') return true;
        return false;
    }
    // Pure: the last seven local days, oldest first, each with its result.
    function weekStrip(runs, today) {
        const out = [];
        const base = new Date(String(today || todayKey()) + 'T12:00:00');
        for (let back = 6; back >= 0; back--) {
            const d = new Date(base.getTime());
            d.setDate(d.getDate() - back);
            const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
            const hit = runs && runs[key];
            out.push({ key: key, label: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()], done: hit ? Number(hit.done) || 0 : 0, planned: hit ? Number(hit.planned) || 0 : 0, today: back === 0 });
        }
        return out;
    }
    // Consecutive days ending today (or yesterday when today has no run yet) with at least one search.
    function streakOf(strip) {
        let streak = 0;
        for (let k = strip.length - 1; k >= 0; k--) {
            if (strip[k].done > 0) streak++;
            else if (k === strip.length - 1) continue;
            else break;
        }
        return streak;
    }
    // 2.7.0: the best day of the last seven (most searches). Ties keep the most
    // recent day. Null when no day has a run yet, so the panel can say so.
    function weekBest(strip) {
        let best = null;
        for (let k = 0; k < strip.length; k += 1) {
            const day = strip[k];
            if (day.done > 0 && (!best || day.done >= best.done)) best = day;
        }
        return best ? { key: best.key, label: best.label, done: best.done, planned: best.planned } : null;
    }
    // 2.8.0: the longest run of consecutive days with a search in the strip.
    // 0 when no day has a run, so the note stays quiet on an empty week.
    function weekBestStreak(strip) {
        let best = 0;
        let run = 0;
        for (let k = 0; k < strip.length; k += 1) {
            if (strip[k].done > 0) {
                run += 1;
                if (run > best) best = run;
            } else {
                run = 0;
            }
        }
        return best;
    }

    function panelSettings() {
        const out = {};
        PANEL_SETTING_KEYS.forEach(function (k) { if (state[k] !== undefined) out[k] = state[k]; });
        out.dailyTarget = state.dailyTarget;
        out.weekendOff = state.weekendOff;
        return out;
    }
    function save() {
        if (APP_VIEWER) {
            // 3.0.7: the panel in the app window only sends its settings; the
            // app merges them into the shared state of the hidden run.
            try { GM_setValue('ra_panel_settings_v1', JSON.stringify(panelSettings())); } catch (e) { /* storage blocked */ }
            return;
        }
        try { GM_setValue(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
        try { if (typeof GM_getValue === 'function' && typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', state.workTabPing || 0); } catch (e) { /* storage blocked */ }
    }

    // Pull the fields the other tab may have changed (progress, running, settings,
    // paused, break, pending) without touching this tab's own workTab flag.
    function pull() {
        let fresh = null;
        try { fresh = loadState(); } catch (e) { fresh = null; }
        if (!fresh) return false;
        fresh.workTab = state.workTab;
        fresh.workTabPing = state.workTabPing;
        // The work tab owns the pending step and its clocks: never let a stale
        // copy from the dashboard overwrite what this tab just saved.
        if (state.workTab) {
            fresh.pending = state.pending;
            fresh.pendingSince = state.pendingSince;
            fresh.nextAt = state.nextAt;
            fresh.breakUntil = state.breakUntil;
            fresh.failStreak = state.failStreak;
            fresh.lastRecovered = state.lastRecovered;
        }
        state = fresh;
        return true;
    }

    function clampInt(v, lo, hi, fallback) {
        let n = Number(v);
        if (!Number.isFinite(n)) n = fallback;
        n = Math.round(n);
        if (n < lo) n = lo;
        if (n > hi) n = hi;
        return n;
    }

