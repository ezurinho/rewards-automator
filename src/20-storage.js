    // ---- storage -----------------------------------------------------------
    function clone(v) { return JSON.parse(JSON.stringify(v)); }

    function loadState() {
        let raw = null;
        try { raw = GM_getValue(STORE_KEY, null); } catch (e) { raw = null; }
        let s = raw;
        if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { s = null; } }
        const out = clone(DEFAULTS);
        if (s && typeof s === 'object') {
            for (const k of Object.keys(DEFAULTS)) {
                if (k === 'progress' || k === 'used') continue;
                if (s[k] !== undefined && s[k] !== null) out[k] = s[k];
            }
            if (s.progress && typeof s.progress === 'object') {
                out.progress = {
                    desktop: Math.max(0, Math.floor(Number(s.progress.desktop) || 0)),
                    mobile: Math.max(0, Math.floor(Number(s.progress.mobile) || 0))
                };
            }
            if (s.used && typeof s.used === 'object') {
                out.used = {
                    date: typeof s.used.date === 'string' ? s.used.date : '',
                    queries: Array.isArray(s.used.queries) ? s.used.queries.filter(x => typeof x === 'string') : []
                };
            }
        }
        if (s && typeof s === 'object' && s.dailySet && typeof s.dailySet === 'object') {
            out.dailySet = {
                date: typeof s.dailySet.date === 'string' ? s.dailySet.date : '',
                done: Array.isArray(s.dailySet.done) ? s.dailySet.done.filter(x => typeof x === 'string').slice(0, 20) : [],
                finished: !!s.dailySet.finished,
                current: s.dailySet.current && typeof s.dailySet.current === 'object' ? s.dailySet.current : null,
                nextClickAt: Number(s.dailySet.nextClickAt) || 0,
                tries: s.dailySet.tries && typeof s.dailySet.tries === 'object' ? s.dailySet.tries : {},
                startedAt: Number(s.dailySet.startedAt) || 0,
                giveUpAt: Number(s.dailySet.giveUpAt) || 0
            };
        }
        out.goalNews = Array.isArray(out.goalNews) ? out.goalNews.filter(function (n) { return n && typeof n === 'object' && n.id; }).slice(0, 5) : [];
        out.suggestQueue = Array.isArray(out.suggestQueue) ? out.suggestQueue.filter(function (x) { return typeof x === 'string' && x.trim(); }).map(function (x) { return x.slice(0, 80); }).slice(-SUGGEST_QUEUE_MAX) : [];
        out.relatedQueue = Array.isArray(out.relatedQueue) ? out.relatedQueue.filter(function (x) { return typeof x === 'string' && x.trim(); }).map(function (x) { return x.slice(0, 80); }).slice(-RELATED_QUEUE_MAX) : [];
        out.quietHours = s && typeof s === 'object' ? s.quietHours === true : false;
        out.quietFrom = clampInt(s && typeof s === 'object' && s.quietFrom != null ? s.quietFrom : 0, 0, 23, 0);
        out.quietTo = clampInt(s && typeof s === 'object' && s.quietTo != null ? s.quietTo : 7, 0, 24, 7);
        out.dailyTarget = clampInt(s && typeof s === 'object' && s.dailyTarget != null ? s.dailyTarget : 0, 0, 1000, 0);
        out.weekendOff = s && typeof s === 'object' ? s.weekendOff === true : false;
        out.quickOnly = s && typeof s === 'object' ? s.quickOnly === true : false;
        out.streakRestoreDay = s && typeof s === 'object' && typeof s.streakRestoreDay === 'string' ? s.streakRestoreDay.slice(0, 20) : '';
        out.pausedUntil = s && typeof s === 'object' ? Math.max(0, Number(s.pausedUntil) || 0) : 0;
        out.pausedKind = s && typeof s === 'object' && (s.pausedKind === 'tomorrow' || s.pausedKind === 'snooze') ? s.pausedKind : '';
        out.weeklyTarget = clampInt(s && typeof s === 'object' && s.weeklyTarget != null ? s.weeklyTarget : 0, 0, 5000, 0);
        out.snoozeMin = clampInt(s && typeof s === 'object' && s.snoozeMin != null ? s.snoozeMin : 60, 5, 720, 60);
        out.customQueries = s && typeof s === 'object' && typeof s.customQueries === 'string' ? s.customQueries.slice(0, 300) : '';
        out.goalCelebrated = s && typeof s === 'object' && typeof s.goalCelebrated === 'string' ? s.goalCelebrated.slice(0, 80) : '';
        out.goalMile = s && typeof s === 'object' && typeof s.goalMile === 'string' ? s.goalMile.slice(0, 120) : '';
        out.autoDaily = s && typeof s === 'object' ? out.autoDaily !== false : true;
        out.showGoals = s && typeof s === 'object' ? s.showGoals !== false : true;
        out.hideDone = s && typeof s === 'object' ? s.hideDone === true : false;
        out.runner = s && typeof s === 'object' && (s.runner === 'http' || s.runner === 'frame' || s.runner === 'tab') ? s.runner : '';
        out.autoPaused = s && typeof s === 'object' ? s.autoPaused === true : false;
        out.pausedAt = s && typeof s === 'object' ? Number(s.pausedAt) || 0 : 0;
        out.fallbackDay = s && typeof s === 'object' && s.fallbackDay ? String(s.fallbackDay) : '';
        out.mobileFallbackDay = s && typeof s === 'object' && s.mobileFallbackDay ? String(s.mobileFallbackDay) : '';
        out.runStartedAt = s && typeof s === 'object' ? Number(s.runStartedAt) || 0 : 0;
        out.runStartPoints = s && typeof s === 'object' ? Number(s.runStartPoints) || 0 : 0;
        // 2.48.0: panelOpen replaces panelHidden. null means auto: the panel opens
        // on Rewards pages and stays a small chip on Bing pages. Old panelHidden:
        // false meant the user opened the panel, so keep it open (or closed when
        // it was minimized). Old panelHidden: true was the default, so use auto.
        if (s && typeof s === 'object' && (s.panelOpen === true || s.panelOpen === false)) {
            out.panelOpen = s.panelOpen;
        } else if (s && typeof s === 'object' && s.panelHidden === false) {
            out.panelOpen = s.collapsed === true ? false : true;
        } else {
            out.panelOpen = null;
        }
        out.notify = s && typeof s === 'object' ? s.notify === true : false;
        out.dailyOnlyAt = s && typeof s === 'object' ? Number(s.dailyOnlyAt) || 0 : 0;
        out.claimWorkerAt = s && typeof s === 'object' ? Number(s.claimWorkerAt) || 0 : 0;
        out.claimCheckDay = s && typeof s === 'object' && s.claimCheckDay ? String(s.claimCheckDay) : '';
        out.autoRuns = s && typeof s === 'object' ? clampInt(s.autoRuns, 0, 50, 0) : 0;
        out.autoRunsDay = s && typeof s === 'object' && s.autoRunsDay ? String(s.autoRunsDay) : '';
        out.mode = ['desktop', 'mobile', 'both'].includes(out.mode) ? out.mode : 'both';
        out.desktopCount = clampInt(out.desktopCount, 0, MAX_COUNT, DEFAULTS.desktopCount);
        out.mobileCount = clampInt(out.mobileCount, 0, MAX_COUNT, DEFAULTS.mobileCount);
        out.minMs = clampInt(out.minMs, MIN_DELAY, 120000, DEFAULTS.minMs);
        out.maxMs = clampInt(out.maxMs, out.minMs, 300000, Math.max(DEFAULTS.maxMs, out.minMs));
        // 3.0.9: old fast settings move to the safe range (45 to 150 seconds).
        if (out.maxMs < out.minMs + 15000) out.maxMs = Math.min(300000, Math.max(DEFAULTS.maxMs, out.minMs + 15000));
        return out;
    }

    let state = loadState();
    state.workTab = false;
    state.workTabPing = 0;
    try { if (typeof GM_getValue === 'function') state.workTabPing = Number(GM_getValue(ROOT_KEY + '_ping', 0)) || 0; } catch (e) { /* storage blocked */ }

    // 2.6.0: the last two weeks of runs, keyed by local YYYY-MM-DD. One entry
    // per day: the best result of that day. Kept in GM storage so the strip
    // survives reloads and the runs tab closing.
    function readRuns() {
        let raw = null;
        try { raw = GM_getValue(RUNS_KEY, null); } catch (e) { raw = null; }
        if (raw && typeof raw === 'object') return raw;
        try { const parsed = JSON.parse(String(raw || '{}')); return parsed && typeof parsed === 'object' ? parsed : {}; } catch (e) { return {}; }
    }
    function writeRuns(runs) {
        const keys = Object.keys(runs || {}).sort();
        const keep = {};
        keys.slice(-14).forEach(function (k) { keep[k] = runs[k]; });
        try { GM_setValue(RUNS_KEY, JSON.stringify(keep)); } catch (e) { /* storage blocked */ }
        return keep;
    }
    function recordRun(done, planned, extra) {
        if (!done || done < 1) return;
        const runs = readRuns();
        const key = todayKey();
        const prev = runs[key] || { done: 0, planned: 0 };
        const out = { done: Math.max(prev.done || 0, done), planned: Math.max(prev.planned || 0, planned || done) };
        // 2.51.0: points earned and run time, so the panel can show a short
        // last-run line and warn when a run earned nothing.
        if (extra && extra.earned != null) out.earned = extra.earned;
        else if (prev.earned != null) out.earned = prev.earned;
        if (extra && extra.ms != null) out.ms = extra.ms;
        else if (prev.ms != null) out.ms = prev.ms;
        if (extra && extra.at) out.at = extra.at;
        else if (prev.at) out.at = prev.at;
        // 2.54.0: keep the last run apart from the day max, so the last-run
        // line never mixes the day's best count with another run's points.
        out.last = {
            done: done,
            earned: extra && extra.earned != null ? extra.earned : null,
            ms: extra && extra.ms != null ? extra.ms : null,
            at: extra && extra.at ? extra.at : ((prev.last && prev.last.at) || 0)
        };
        runs[key] = out;
        writeRuns(runs);
        paintWeek();
        if (extra && extra.earned != null && Number(extra.earned) > 0) {
            try { noteAct('Searches: ' + done + (done === 1 ? ' search' : ' searches'), extra.earned); } catch (e) { /* optional */ }
        }
    }
    // 2.51.0: one short line about the newest run: searches, points earned and
    // time. A run that earned 0 points gets a warn line: searches may not be
    // counting (cooldown, signed out or a changed page).
    function fmtMin(ms) {
        const m = Math.max(1, Math.round((Number(ms) || 0) / 60000));
        return m + ' min';
    }
    function lastRunInfo(runs, today) {
        const keys = Object.keys(runs || {}).sort();
        if (!keys.length) return null;
        const key = keys[keys.length - 1];
        const r = runs[key] || {};
        // 2.54.0: the last run has its own record; old entries fall back to the day fields.
        const lr = r.last && typeof r.last === 'object' ? r.last : r;
        const done = Number(lr.done) || 0;
        if (done < 1) return null;
        const word = done === 1 ? ' search' : ' searches';
        const when = key === today ? 'last run: ' : 'last run (' + key.slice(5) + '): ';
        if (lr.earned === 0) {
            return { text: when + done + word + ' \u00b7 +0 pts \u2014 searches may not be counting', warn: true, key: key, done: done, earned: 0 };
        }
        const bits = [done + word];
        if (lr.earned != null) bits.push('+' + fmtPts(lr.earned) + ' pts');
        if (lr.ms != null && lr.ms > 0) bits.push(fmtMin(lr.ms));
        return { text: when + bits.join(' \u00b7 '), warn: false, key: key, done: done, earned: lr.earned != null ? lr.earned : null };
    }
    // 2.77.0: today's activity log. One short line per credited action (time,
    // text, points), kept per Bing day, so the panel can show what the script
    // did today. Newest last, max 40 lines.
    const ACTLOG_MAX = 40;
    function readActLog() {
        const day = dailyDayKey();
        const raw = readJsonKey(ACTLOG_KEY, null);
        if (!raw || typeof raw !== 'object' || raw.day !== day || !Array.isArray(raw.items)) return { day: day, items: [] };
        return { day: day, items: raw.items.filter(function (it) { return it && it.text; }).slice(-ACTLOG_MAX) };
    }
    function writeActLog(log) {
        const out = { day: dailyDayKey(), items: (Array.isArray(log && log.items) ? log.items : []).slice(-ACTLOG_MAX) };
        writeJsonKey(ACTLOG_KEY, out);
        return out;
    }
    function noteAct(text, pts) {
        const t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 90);
        if (!t) return;
        const p = Number(pts);
        const item = { at: Date.now(), text: t, pts: Number.isFinite(p) && p > 0 ? Math.round(p) : 0 };
        const log = readActLog();
        const last = log.items[log.items.length - 1];
        if (last && last.text === item.text && Math.abs(item.at - (Number(last.at) || 0)) < 60000) return;
        log.items.push(item);
        writeActLog(log);
        try { noteSource(text, pts); } catch (e) { /* optional */ }
        try { if (typeof render === 'function') render(); } catch (e) { /* optional */ }
    }
    // 3.44.0: points by source: one row per day and kind, kept 60 days.
    function readSrcLog() {
        const h = readJsonKey(SRC_KEY, {});
        return h && typeof h === 'object' && !Array.isArray(h) ? h : {};
    }
    function noteSource(text, pts) {
        const p = Math.round(Number(pts) || 0);
        if (!(p > 0)) return;
        const kind = typeof actKind === 'function' ? actKind(text) : 'other';
        const h = readSrcLog();
        const key = todayKey();
        const row = h[key] && typeof h[key] === 'object' ? h[key] : {};
        row[kind] = Math.max(0, Math.round(Number(row[kind]) || 0)) + p;
        h[key] = row;
        const keys = Object.keys(h).sort();
        if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(function (k) { delete h[k]; });
        writeJsonKey(SRC_KEY, h);
    }
    // 3.45.0: the best and last streak seen, so a broken streak can be spotted
    // and the restore helper can show. One small row, no history.
    function readStreakLog() {
        const h = readJsonKey(STREAK_KEY, {});
        if (!h || typeof h !== 'object' || Array.isArray(h)) return { best: 0, last: 0, day: '' };
        return {
            best: Math.max(0, Math.floor(Number(h.best) || 0)),
            last: Math.max(0, Math.floor(Number(h.last) || 0)),
            day: typeof h.day === 'string' ? h.day.slice(0, 20) : ''
        };
    }
    function noteStreak(streak, day) {
        const cur = Math.floor(Number(streak));
        if (!Number.isFinite(cur) || cur < 0) return readStreakLog();
        const h = readStreakLog();
        const best = Math.max(h.best, cur);
        const last = cur > 0 ? cur : h.last;
        const d = String(day || todayKey()).slice(0, 20);
        if (best === h.best && last === h.last && d === h.day) return h;
        const out = { best: best, last: last, day: d };
        writeJsonKey(STREAK_KEY, out);
        return out;
    }
    // 2.92.0: daily task retries. A task that fails (network, slow page, a
    // Microsoft page change) is noted in today's log and tried again by
    // itself. The wait grows with each try: 1 min, 2 min, 5 min, then 10 min.
    const RETRY_WAIT_MS = [60000, 120000, 300000, 600000];
    function retryWait(tries) {
        const n = Math.max(1, Math.floor(Number(tries) || 1));
        return RETRY_WAIT_MS[Math.min(RETRY_WAIT_MS.length - 1, n - 1)];
    }
    function retryWaitText(ms) {
        const s = Math.max(1, Math.round(Number(ms) / 1000));
        if (s < 60) return s + 's';
        return Math.round(s / 60) + ' min';
    }
    function noteRetry(text) {
        const t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 90);
        if (!t) return;
        const item = { at: Date.now(), text: t, pts: 0, kind: 'retry' };
        const log = readActLog();
        const last = log.items[log.items.length - 1];
        if (last && last.kind === 'retry' && last.text === item.text && Math.abs(item.at - (Number(last.at) || 0)) < 300000) return;
        log.items.push(item);
        writeActLog(log);
        try { if (typeof render === 'function') render(); } catch (e) { /* optional */ }
    }
    function actLogSummary(log) {
        const items = Array.isArray(log && log.items) ? log.items : [];
        let pts = 0;
        let retries = 0;
        items.forEach(function (it) {
            if (it && it.kind === 'retry') { retries += 1; return; }
            pts += Number(it && it.pts) || 0;
        });
        return { count: items.length, actions: items.length - retries, retries: retries, pts: pts, last: items.length ? items[items.length - 1] : null };
    }
