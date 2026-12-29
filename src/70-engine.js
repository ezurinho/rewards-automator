    // ---- engine ------------------------------------------------------------
    let timer = null;
    let wdTimer = null;
    let statsTimer = null;
    let tickWorker = null;
    let activityToken = 0;
    // 2.59.0: a hidden tab throttles setInterval to once a minute after 5 min.
    // A tiny Web Worker timer is not throttled, so the run keeps its pace in a
    // hidden tab. The plain intervals stay as the fallback when a Worker is
    // blocked (CSP) or missing.
    function startTickWorker() {
        try {
            if (tickWorker) return true;
            if (typeof Worker !== 'function' || typeof Blob !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
            const src = 'setInterval(function () { postMessage(1); }, 1000);';
            const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
            const w = new Worker(url);
            let n = 0;
            w.onmessage = function () {
                n += 1;
                try { tick(); paintReset(); watchdog(); } catch (e) { /* next beat */ }
                if (n % 5 === 0) { try { refreshStats(false); } catch (e) { /* optional */ } }
                if (n % 6 === 0) { try { autoRetryPaused(Date.now()); if (autoStartDue(Date.now())) startRun(); } catch (e) { /* optional */ } }
            };
            w.onerror = function () { /* the plain intervals keep running */ };
            tickWorker = w;
            return true;
        } catch (e) { tickWorker = null; return false; }
    }
    function stopTickWorker() {
        try { if (tickWorker && typeof tickWorker.terminate === 'function') tickWorker.terminate(); } catch (e) { /* optional */ }
        tickWorker = null;
    }

    // 3.9.0: quiet hours. A person sleeps: when the window is on, searches
    // wait until the quiet hours end. The daily set and the claims still run.
    function inQuietHours(now, from, to) {
        const f = Math.max(0, Math.min(23, Math.floor(Number(from) || 0)));
        const t = Math.max(0, Math.min(24, Math.floor(Number(to) || 0)));
        if (f === t) return false;
        const d = new Date(now == null ? Date.now() : now);
        const h = d.getHours() + d.getMinutes() / 60;
        if (f < t) return h >= f && h < t;
        return h >= f || h < t;
    }
    function quietEndAt(now, from, to) {
        const f = Math.max(0, Math.min(23, Math.floor(Number(from) || 0)));
        const t = Math.max(0, Math.min(24, Math.floor(Number(to) || 0)));
        const d = new Date(now == null ? Date.now() : now);
        const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), t, 0, 0, 0);
        if (f > t) {
            const h = d.getHours() + d.getMinutes() / 60;
            if (h >= f) end.setDate(end.getDate() + 1);
        }
        return end.getTime();
    }
    function quietNow(now, st) {
        const s = st || {};
        if (!s.quietHours) return 0;
        const t = now == null ? Date.now() : now;
        if (!inQuietHours(t, s.quietFrom, s.quietTo)) return 0;
        return quietEndAt(t, s.quietFrom, s.quietTo);
    }
    // 3.10.0: quiet hours window presets. The select in Advanced picks one.
    const QUIET_PRESETS = [[0, 7], [22, 6], [23, 7], [21, 8]];
    function quietWindowText(from, to) {
        const f = Math.max(0, Math.min(23, Math.floor(Number(from) || 0)));
        const t = Math.max(0, Math.min(24, Math.floor(Number(to) || 0)));
        return String(f).padStart(2, '0') + '–' + String(t).padStart(2, '0');
    }
    function quietPresetAt(from, to) {
        const f = Math.max(0, Math.min(23, Math.floor(Number(from) || 0)));
        const t = Math.max(0, Math.min(24, Math.floor(Number(to) || 0)));
        for (let i = 0; i < QUIET_PRESETS.length; i += 1) {
            if (QUIET_PRESETS[i][0] === f && QUIET_PRESETS[i][1] === t) return i;
        }
        return -1;
    }
    // 3.10.0: daily target. Stop searching when today's points reach the
    // number the user set. 0 means off. The daily set and the claims still run.
    function dailyTargetHit(today, target) {
        const t = Math.floor(Number(target) || 0);
        if (t <= 0) return false;
        if (today == null) return false;
        const n = Number(today);
        return Number.isFinite(n) && n >= t;
    }
    // 3.10.0: weekend off. No searches on Saturday and Sunday (local time);
    // the daily set and the claims still run. Returns the timestamp of the
    // next Monday 00:00 while the weekend is on and it is the weekend now.
    function weekendOffNow(now, st) {
        const s = st || {};
        if (!s.weekendOff) return 0;
        const t = now == null ? Date.now() : now;
        const d = new Date(t);
        const day = d.getDay();
        if (day !== 0 && day !== 6) return 0;
        const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
        end.setDate(end.getDate() + (day === 6 ? 2 : 1));
        return end.getTime();
    }
    // 3.10.0: a wait that can pass a day (weekend off, pause until tomorrow).
    function fmtWait(ms) {
        const total = Math.max(0, Math.ceil(ms / 1000));
        const d = Math.floor(total / 86400);
        const h = Math.floor((total % 86400) / 3600);
        const m = Math.floor((total % 3600) / 60);
        if (d > 0) return d + 'd ' + h + 'h ' + String(m).padStart(2, '0') + 'm';
        return fmtResetIn(ms);
    }
    function formatDayTime(ts) {
        const d = new Date(ts);
        const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
        return wd + ' ' + formatTime(ts);
    }
    // 3.11.0: weekly target. Stop searching when this week's points reach the
    // number the user set. 0 means off. The week starts on Monday 00:00 local.
    function weeklyTargetHit(weekPoints, target) {
        const t = Math.floor(Number(target) || 0);
        if (t <= 0) return false;
        if (weekPoints == null) return false;
        const n = Number(weekPoints);
        return Number.isFinite(n) && n >= t;
    }
    function weekResetAt(now) {
        const t = now == null ? Date.now() : now;
        const d = new Date(t);
        const day = d.getDay();
        const add = day === 1 ? 7 : (8 - day) % 7;
        const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
        end.setDate(end.getDate() + add);
        return end.getTime();
    }
    // 3.11.0: search gap presets: one click sets Min (ms) and Max (ms).
    // 3.12.0: the default gap (45–150 s) is a preset too.
    const GAP_PRESETS = [[45000, 90000], [60000, 120000], [90000, 180000], [45000, 150000]];
    function gapPresetText(min, max) {
        return Math.round(Number(min) / 1000) + '–' + Math.round(Number(max) / 1000) + ' s';
    }
    function gapPresetAt(min, max) {
        const a = Number(min);
        const b = Number(max);
        for (let i = 0; i < GAP_PRESETS.length; i += 1) {
            if (GAP_PRESETS[i][0] === a && GAP_PRESETS[i][1] === b) return i;
        }
        return -1;
    }
    // 3.12.0: snooze presets: 15 minutes, 1 hour and 4 hours. The default is 1 hour.
    const SNOOZE_PRESETS = [[15, '15 min'], [60, '1 hour'], [240, '4 hours']];
    function snoozeMs(min) {
        return clampInt(min, 5, 720, 60) * 60000;
    }
    function snoozeLabel(min) {
        const m = clampInt(min, 5, 720, 60);
        if (m % 60 === 0) return (m / 60) + (m === 60 ? ' hour' : ' hours');
        return m + ' min';
    }
    function snoozePresetAt(min) {
        const m = clampInt(min, 5, 720, 60);
        for (let i = 0; i < SNOOZE_PRESETS.length; i += 1) {
            if (SNOOZE_PRESETS[i][0] === m) return i;
        }
        return -1;
    }
    // 3.13.0: word packs: one click fills My search words with a pack of words.
    const WORD_PACKS = [
        ['food', 'Food', 'pasta recipes, street food, coffee beans, quick dinner, chocolate cake, sushi near me, taco recipe, breakfast ideas'],
        ['travel', 'Travel', 'cheap flights, beach towns, road trip ideas, train travel, city guide, packing list, national parks, island hopping'],
        ['tech', 'Tech', 'new laptops, phone reviews, coding tips, smart home, electric cars, gaming pc, ai tools, battery life'],
        ['sports', 'Sports', 'football scores, basketball news, tennis results, running tips, gym workout, cycling routes, swimming drills, golf swing'],
        ['movies', 'Movies', 'new movies, movie reviews, best series, cinema tickets, film history, anime list, documentary picks, oscar winners'],
        ['nature', 'Nature', 'hiking trails, bird watching, garden ideas, house plants, weather forecast, mountain views, ocean facts, wildlife photos']
    ];
    function wordPackWords(i) {
        if (typeof i !== 'number' && typeof i !== 'string') return '';
        if (String(i).trim() === '') return '';
        const p = WORD_PACKS[Number(i)];
        return p ? p[2] : '';
    }
    function wordPackAt(text) {
        const norm = function (s) {
            return String(s == null ? '' : s).toLowerCase().split(/[,;\n]+/).map(function (w) { return w.replace(/\s+/g, ' ').trim(); }).filter(Boolean).join(', ');
        };
        const want = norm(text);
        if (!want) return -1;
        for (let i = 0; i < WORD_PACKS.length; i += 1) {
            if (norm(WORD_PACKS[i][2]) === want) return i;
        }
        return -1;
    }
    // 3.13.0: the run done note: the searches done and the points earned today.
    function runDoneText(done, planned, today) {
        const d = Math.max(0, Number(done) || 0);
        const p = Math.max(0, Number(planned) || 0);
        const t = Number(today);
        const pts = Number.isFinite(t) && t > 0 ? ' · +' + fmtPts(Math.round(t)) + ' pts today' : '';
        return 'Run finished: ' + d + '/' + p + ' searches' + pts + '.';
    }
    // 3.12.0: the user's own search words: comma, semicolon or new line
    // separated, trimmed, no repeats, up to 20 words of 60 characters.
    function parseCustomQueries(text) {
        const raw = String(text == null ? '' : text);
        const out = [];
        const seen = {};
        raw.split(/[,\n;]+/).forEach(function (part) {
            const q = part.replace(/\s+/g, ' ').trim().slice(0, 60);
            if (!q) return;
            const k = q.toLowerCase();
            if (seen[k]) return;
            seen[k] = true;
            if (out.length < 20) out.push(q);
        });
        return out;
    }
    // 3.12.0: the weekly target progress for the weekly report card: how many
    // of the target points are in, the percent and a short line. Off when 0.
    function weeklyTargetInfo(weekPoints, target) {
        const t = Math.floor(Number(target) || 0);
        if (t <= 0) return { on: false, hit: false, left: 0, pct: 0, pctText: '', line: '' };
        const raw = weekPoints == null ? 0 : Number(weekPoints);
        const pts = Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
        const hit = pts >= t;
        const left = Math.max(0, t - pts);
        const pct = Math.max(0, Math.min(100, Math.round(pts / t * 100)));
        const pctText = Math.round(pts / t * 100) + '%';
        const line = fmtPts(pts) + ' of ' + fmtPts(t) + ' pts · ' + (hit ? 'hit' : fmtPts(left) + ' to go');
        return { on: true, hit: hit, left: left, pct: pct, pctText: pctText, line: line };
    }
    // 3.11.0: settings backup. Copy the settings (not the progress) as text and
    // paste them on another browser or PC. The goal goes with them.
    const SETTINGS_KEYS = ['autoDaily', 'dailyTarget', 'weeklyTarget', 'weekendOff', 'quietHours', 'quietFrom', 'quietTo', 'minMs', 'maxMs', 'desktopCount', 'mobileCount', 'tabTitle', 'showGoals', 'hideDone', 'notify', 'snoozeMin', 'customQueries'];
    function settingsExport(st, goal, extra) {
        const s = st || {};
        const out = { app: 'rewards-automator', v: 1, version: VERSION, state: {}, goal: null };
        SETTINGS_KEYS.forEach(function (k) { if (s[k] !== undefined) out.state[k] = s[k]; });
        if (goal && typeof goal === 'object' && goal.title && Number(goal.points) > 0) {
            out.goal = { kind: goal.kind === 'custom' ? 'custom' : 'reward', id: String(goal.id || ''), title: String(goal.title), points: Number(goal.points) };
        }
        if (extra && typeof extra === 'object') {
            if (extra.theme === 'dark' || extra.theme === 'light') out.theme = extra.theme;
            if (extra.ui === 'simple' || extra.ui === 'advanced') out.ui = extra.ui;
            if (extra.rgb === 'on' || extra.rgb === 'off') out.rgb = extra.rgb;
        }
        return JSON.stringify(out, null, 2);
    }
    function settingsImport(text) {
        let o = null;
        try { o = JSON.parse(String(text == null ? '' : text)); } catch (e) { o = null; }
        if (!o || typeof o !== 'object' || o.app !== 'rewards-automator' || Number(o.v) !== 1) return { ok: false, error: 'Not rewards-automator settings' };
        const src = o.state && typeof o.state === 'object' ? o.state : {};
        const st = {};
        ['autoDaily', 'weekendOff', 'quietHours', 'tabTitle', 'showGoals', 'hideDone', 'notify'].forEach(function (k) { if (typeof src[k] === 'boolean') st[k] = src[k]; });
        if (src.dailyTarget != null) st.dailyTarget = clampInt(src.dailyTarget, 0, 1000, 0);
        if (src.weeklyTarget != null) st.weeklyTarget = clampInt(src.weeklyTarget, 0, 5000, 0);
        if (src.quietFrom != null) st.quietFrom = clampInt(src.quietFrom, 0, 23, 0);
        if (src.quietTo != null) st.quietTo = clampInt(src.quietTo, 0, 24, 7);
        if (src.minMs != null) st.minMs = clampInt(src.minMs, MIN_DELAY, 120000, MIN_DELAY);
        if (src.maxMs != null) st.maxMs = clampInt(src.maxMs, MIN_DELAY, 300000, 150000);
        if (src.desktopCount != null) st.desktopCount = clampInt(src.desktopCount, 0, MAX_COUNT, 5);
        if (src.mobileCount != null) st.mobileCount = clampInt(src.mobileCount, 0, MAX_COUNT, 0);
        if (src.snoozeMin != null) st.snoozeMin = clampInt(src.snoozeMin, 5, 720, 60);
        if (typeof src.customQueries === 'string') st.customQueries = src.customQueries.slice(0, 300);
        if (st.minMs != null && st.maxMs != null && st.maxMs < st.minMs) st.maxMs = st.minMs;
        const g = o.goal && typeof o.goal === 'object' && o.goal.title && Number(o.goal.points) > 0 ? { kind: o.goal.kind === 'custom' ? 'custom' : 'reward', id: String(o.goal.id || '').slice(0, 80), title: String(o.goal.title).slice(0, 80), points: clampInt(o.goal.points, 1, 1000000, 1) } : null;
        const extra = {};
        if (o.theme === 'dark' || o.theme === 'light') extra.theme = o.theme;
        if (o.ui === 'simple' || o.ui === 'advanced') extra.ui = o.ui;
        if (o.rgb === 'on' || o.rgb === 'off') extra.rgb = o.rgb;
        return { ok: true, state: st, goal: g, extra: extra };
    }
    // 3.12.0: reset the settings to the defaults. The goal, the progress and
    // the history stay.
    function resetSettings() {
        SETTINGS_KEYS.forEach(function (k) { if (DEFAULTS[k] !== undefined) state[k] = DEFAULTS[k]; });
        save();
        render();
        flashStatus('Settings reset');
    }
    // 3.9.0: now and then a person gets distracted for a minute or two.
    function distractionPause(rnd) {
        const r = typeof rnd === 'function' ? rnd : Math.random;
        if (r() >= DISTRACTION_CHANCE) return 0;
        return DISTRACTION_MIN_MS + Math.round(r() * (DISTRACTION_MAX_MS - DISTRACTION_MIN_MS));
    }

    // 2.52.0: long-tail human delay: most waits are short, some are long, all
    // stay inside the Min/Max range.
    function delayForNext() {
        const wu = (typeof warmupNow === 'function') ? warmupNow() : null;
        const minMs = wu ? Math.max(state.minMs, wu.gapMin) : state.minMs;
        const maxMs = wu ? Math.max(state.maxMs, wu.gapMax) : state.maxMs;
        const span = Math.max(0, maxMs - minMs);
        const u = Math.random();
        const skew = u < 0.8 ? (u / 0.8) * 0.6 : 0.6 + ((u - 0.8) / 0.2) * 0.4;
        return Math.round(minMs + skew * span);
    }

    function markDailyDone() {
        try {
            if (typeof GM_setValue === 'function') GM_setValue(DAILY_DONE_KEY, dailyDayKey());
        } catch (e) { /* storage blocked */ }
    }
    function dailyDoneToday() {
        try {
            if (typeof GM_getValue === 'function') return String(GM_getValue(DAILY_DONE_KEY, '') || '') === dailyDayKey();
        } catch (e) { /* storage blocked */ }
        return false;
    }
    // 2.50.0: real work still open today, from live numbers only. A finished run
    // never hides a pending search, Daily set card, activity, punch card, goal
    // card or claim: auto keeps going while something is left.
    function dayWorkLeft(st) {
        const s = st || {};
        const left = searchesLeft(s);
        const searches = left != null ? Math.max(0, Number(left)) : 0;
        let dailySet = 0;
        const dsd = s.dailySetDone != null ? Number(s.dailySetDone) : (s.dailySet != null ? Number(s.dailySet) : null);
        if (s.dailySetMax != null && dsd != null) dailySet = Math.max(0, Number(s.dailySetMax) - dsd);
        const extras = Math.max(0, Number(s.bonusOpen) || 0) + Math.max(0, Number(s.punchOpen) || 0);
        let goals = [];
        try {
            goals = goalsForDisplay(s).filter(function (g) {
                if (g.status !== 'pending' && g.status !== 'claim') return false;
                if (g.id === 'daily-set' || g.id === 'more-activities' || g.id === 'punch-cards') return false;
                // 2.62.0: multi-day progress goals (streaks, stamps, streak
                // bonus, star bonus, level tasks, keep earning cards) are not
                // work a run can finish today.
                if (g.group === 'Streaks' || g.group === 'Level up' || g.group === 'Keep earning') return false;
                // 2.71.0: the Quests group holds multi-day quests (free
                // trials, app steps, "search on 5 of 7 days") and the monthly
                // punch cards. None of them is work a run can finish today,
                // and while they counted the /earn page never said "done for
                // today" (the status line listed every quest as still to do).
                if (g.group === 'Quests') return false;
                return true;
            });
        } catch (e) { goals = []; }
        const claim = s.claimable != null ? Math.max(0, Number(s.claimable) || 0) : 0;
        return { searches: searches, dailySet: dailySet, extras: extras, goals: goals, claim: claim, any: searches > 0 || dailySet > 0 || extras > 0 || goals.length > 0 || claim > 0 };
    }
    // 2.50.0: the day is done only when a run finished AND nothing is left.
    function dayDoneToday(st) {
        if (!dailyDoneToday()) return false;
        return !dayWorkLeft(st).any;
    }
    // 2.50.0: short names of what is still open, for the status line.
    function pendingTaskNames(st) {
        const w = dayWorkLeft(st);
        const names = [];
        if (w.dailySet > 0) names.push(w.dailySet + ' daily set ' + (w.dailySet === 1 ? 'card' : 'cards'));
        if (w.extras > 0) names.push(w.extras + ' ' + (w.extras === 1 ? 'activity' : 'activities'));
        w.goals.forEach(function (g) { names.push(g.title); });
        if (w.claim > 0) names.push('claim ' + fmtPts(w.claim) + ' pts');
        return names;
    }

    // 2.51.0: points earned and time of the run that just ended. Unknown when
    // the balance was not read at the start or went down (a redemption).
    function runExtra() {
        const start = Number(state.runStartPoints) || 0;
        const now = Date.now();
        const diff = start > 0 && stats.points != null ? Number(stats.points) - start : null;
        const earned = diff != null && diff >= 0 ? diff : null;
        const ms = state.runStartedAt ? Math.max(0, now - Number(state.runStartedAt)) : null;
        return { earned: earned, ms: ms, at: now };
    }

    function finishRun() {
        const workerHere = !!state.workTab;
        state.running = false;
        state.workTab = false;
        state.dailyOnly = false;
        closeWorkTab();
        state.pending = null;
        state.nextAt = 0;
        state.breakUntil = 0;
        state.paused = '';
        state.pausedAt = 0;
        state.failStreak = 0;
        state.autoCooldownUntil = Date.now() + 300000;
        markDailyDone();
        recordRun(totalDone(), totalPlanned(), runExtra());
        save();
        notify('Rewards Automator', runDoneText(totalDone(), totalPlanned(), stats.today));
        // 2.17.0: the batch is done: the hidden work window closes itself.
        if (workerHere) shutdownWorker();
    }

    // 3.0.9: Microsoft can suspend a Rewards account. When the page or an API
    // answer says so, every task stops at once and nothing retries.
    function suspendedNow() {
        try {
            if (typeof GM_getValue === 'function') {
                const v = GM_getValue(SUSPEND_KEY, null);
                if (v && v.at) return v;
            }
        } catch (e) { /* storage blocked */ }
        return null;
    }
    function suspendTextHit(text) {
        const s = String(text || '');
        if (!s) return false;
        if (SUSPEND_RE.test(s)) return true;
        if (s.length < 300000 && SUSPEND_JSON_RE.test(s)) return true;
        return false;
    }
    function challengeTextHit(text) {
        return CHALLENGE_RE.test(String(text || '').slice(0, 40000));
    }
    function noteSuspendedText(text, where) {
        if (suspendedNow()) return true;
        if (!suspendTextHit(text)) return false;
        markSuspended(where || 'api');
        return true;
    }
    function markSuspended(where) {
        if (suspendedNow()) return false;
        const rec = { at: Date.now(), where: String(where || 'page') };
        try { if (typeof GM_setValue === 'function') GM_setValue(SUSPEND_KEY, rec); } catch (e) { /* storage blocked */ }
        state.suspended = rec;
        stopForSuspended();
        return true;
    }
    function stopForSuspended() {
        state.running = false;
        state.dailyOnly = false;
        state.dailyOnlyAt = 0;
        state.workTab = false;
        state.pending = null;
        state.pendingSince = 0;
        state.nextAt = 0;
        state.breakUntil = 0;
        state.paused = 'suspended';
        state.pausedAt = Date.now();
        state.autoPaused = true;
        state.autoDaily = false;
        try { if (typeof endHttpRun === 'function') endHttpRun(); } catch (e) { /* optional */ }
        try { if (typeof endFrameRun === 'function') endFrameRun(); } catch (e) { /* optional */ }
        try { if (typeof closeWorkTab === 'function') closeWorkTab(); } catch (e) { /* optional */ }
        try { if (typeof shutdownWorker === 'function') shutdownWorker(); } catch (e) { /* optional */ }
        try { save(); } catch (e) { /* optional */ }
        try { notify('Rewards Automator', 'Account suspended — automation stopped.'); } catch (e) { /* optional */ }
        try { render(); } catch (e) { /* optional */ }
    }
    // 3.0.9: a verification page is a hard stop too. Nothing retries by itself.
    function stopForChallenge() {
        state.captchaStop = true;
        try { journalNote('search', false, 0, 'page', 'captcha'); } catch (e) { /* optional */ }
        state.paused = 'captcha';
        state.pausedAt = Date.now();
        state.running = false;
        state.dailyOnly = false;
        state.dailyOnlyAt = 0;
        state.workTab = false;
        state.pending = null;
        state.pendingSince = 0;
        state.nextAt = 0;
        state.breakUntil = 0;
        try { if (typeof endHttpRun === 'function') endHttpRun(); } catch (e) { /* optional */ }
        try { if (typeof endFrameRun === 'function') endFrameRun(); } catch (e) { /* optional */ }
        try { if (typeof closeWorkTab === 'function') closeWorkTab(); } catch (e) { /* optional */ }
        try { if (typeof shutdownWorker === 'function') shutdownWorker(); } catch (e) { /* optional */ }
        try { save(); } catch (e) { /* optional */ }
        try { notify('Rewards Automator', 'Bing asked for verification. Automation stopped.'); } catch (e) { /* optional */ }
        try { render(); } catch (e) { /* optional */ }
    }
    function pauseRun(reason) {
        // 3.0.9: a verification page is a hard stop. Nothing retries by itself.
        if (reason === 'captcha') { stopForChallenge(); return; }
        const workerHere = !!state.workTab;
        state.paused = reason || 'paused';
        state.pausedAt = Date.now();
        state.nextAt = 0;
        state.pending = null;
        state.pendingSince = 0;
        save();
        notify('Rewards Automator', 'Paused: verification page detected. Clear it in Bing; the run retries by itself.');
        // 2.17.0: a failed/paused run never leaves a hidden Bing window behind.
        if (workerHere) shutdownWorker();
    }

    // 2.46.0: a signed-out Bing page credits nothing. Stop the run, close the
    // hidden frame or worker and wait. When the page shows the account again,
    // noteBingSignIn clears the pause and auto starts again.
    function pauseForSignIn() {
        if (state.paused === 'signin') return;
        const frameHere = typeof iframeRun !== 'undefined' && iframeRun;
        const workerHere = !!state.workTab && !frameHere;
        state.paused = 'signin';
        state.pausedAt = Date.now();
        state.nextAt = 0;
        state.pending = null;
        state.pendingSince = 0;
        state.running = false;
        state.dailyOnly = false;
        if (frameHere) {
            try { endFrameRun(); } catch (e) { /* optional */ }
        } else {
            closeWorkTab();
        }
        state.workTab = false;
        if (workerHere) shutdownWorker(); else save();
        try { flashStatus('Bing is signed out. Sign in on bing.com to get points.'); } catch (e) { /* optional */ }
        render();
    }

    // After a search is credited. 2.5.0: no forced 4th-search break here. A break
    // used to be scheduled through the same field a pending search used, and the
    // tick credited the next pending search immediately when it ran again. Now
    // the pause after a search is the configured min..max delay (with the dwell
    // already spent on the page); the cooldown break happens only where the
    // schedule says so (every BREAK_EVERY searches), through breakUntil.
    function breakDelay() {
        const wu = (typeof warmupNow === 'function') ? warmupNow() : null;
        return wu ? randInt(BREAK_MIN_MS * 2, BREAK_MAX_MS * 2) : randInt(BREAK_MIN_MS, BREAK_MAX_MS);
    }
    // 3.0.9: searches credited today, across runs. Safe mode stops at 30.
    function daySearches() {
        const d = state.daySearches;
        if (!d || d.day !== dailyDayKey()) return 0;
        return Math.max(0, Number(d.n) || 0);
    }
    function daySearchesLeft() {
        const wu = (typeof warmupNow === 'function') ? warmupNow() : null;
        const cap = wu ? Math.min(SAFE_SEARCHES_PER_DAY, wu.maxSearches) : SAFE_SEARCHES_PER_DAY;
        return Math.max(0, cap - daySearches());
    }
    // 3.40.0: seconds saved today, from the week log.
    function savedTodaySec() {
        if (typeof readWeekLog !== 'function' || typeof todayKey !== 'function') return 0;
        const row = (readWeekLog().days || {})[todayKey()];
        return Math.max(0, Number(row && row.savedSec) || 0);
    }
    // 3.42.0: days in a row with no new points (a quiet account or a broken run).
    function flatDays() {
        // 3.46.0: real calendar days in a row; a missing day stops the count.
        if (typeof readPtsHistory !== 'function' || typeof todayKey !== 'function') return 0;
        const h = readPtsHistory() || {};
        const keys = Object.keys(h).filter(function (k) { return /^\d{4}-\d{2}-\d{2}$/.test(k) && k <= todayKey(); }).sort();
        if (keys.length < 3) return 0;
        const keyOf = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        let d = new Date(keys[keys.length - 1] + 'T12:00:00');
        if (isNaN(d.getTime())) return 0;
        let n = 0;
        for (let i = 0; i < 60; i += 1) {
            const curRow = h[keyOf(d)];
            const p = new Date(d.getTime());
            p.setDate(p.getDate() - 1);
            const prevRow = h[keyOf(p)];
            if (!curRow || !prevRow) break;
            const cur = Number(curRow.points) || 0;
            const prev = Number(prevRow.points) || 0;
            if (cur <= prev) n += 1; else break;
            d = p;
        }
        return n;
    }
    // 3.41.0: minutes to today's target at today's pace.
    function targetEta(now) {
        const t = Math.max(0, Number(state.dailyTarget) || 0);
        if (t <= 0) return null;
        const today = stats && stats.today != null ? Number(stats.today) : 0;
        const left = t - today;
        if (left <= 0) return null;
        const r = (typeof rateToday === 'function') ? rateToday(now == null ? Date.now() : now) : null;
        if (!r || r.perMin <= 0) return null;
        return { left: left, min: Math.max(1, Math.ceil(left / r.perMin)) };
    }
    // 3.39.0: points per minute today, from the journal.
    function rateToday(now) {
        const t = now == null ? Date.now() : now;
        const j = (typeof readJournal === 'function') ? readJournal() : { items: [] };
        const day = dailyDayKey(t);
        let pts = 0;
        let first = 0;
        (j.items || []).forEach(function (it) {
            if (!it || !it.ok || Number(it.at) > t) return;
            if (dailyDayKey(Number(it.at)) !== day) return;
            const p = Math.max(0, Number(it.pts) || 0);
            if (p <= 0) return;
            pts += p;
            if (!first || Number(it.at) < first) first = Number(it.at);
        });
        if (pts <= 0 || !first) return null;
        const min = Math.max(1, Math.round((t - first) / 60000));
        return { pts: pts, min: min, perMin: Math.round(pts / min * 10) / 10 };
    }
    function bumpDaySearches() {
        state.daySearches = { day: dailyDayKey(), n: daySearches() + 1 };
    }
    function capPlanToDay(st) {
        const left = daySearchesLeft();
        if (left <= 0) { st.desktopCount = 0; st.mobileCount = 0; return false; }
        let d = Math.max(0, Number(st.desktopCount) || 0);
        let m = Math.max(0, Number(st.mobileCount) || 0);
        if (d + m <= left) return true;
        d = Math.min(d, left);
        m = Math.min(m, Math.max(0, left - d));
        st.desktopCount = d;
        st.mobileCount = m;
        return true;
    }
    function planAfterCredit(phase) {
        const now = Date.now();
        const done = totalDone();
        const total = totalPlanned();
        if (done >= total) { finishRun(); return; }
        state.failStreak = 0;
        // 3.0.9: a real break after every group of searches, like a person who
        // leaves the keyboard for a while.
        if (done > 0 && done % BREAK_EVERY === 0 && !state.breakUntil && typeof breakDelay === 'function') state.breakUntil = now + breakDelay();
        const nextDelay = Math.max(0, state.breakUntil - now);
        // 3.9.0: now and then a person gets distracted for a minute or two.
        const extra = typeof distractionPause === 'function' ? distractionPause() : 0;
        if (nextDelay > 0 && done % BREAK_EVERY === 0) {
            state.breakUntil = 0; // consumed by this step
            state.nextAt = now + Math.max(delayForNext(), nextDelay) + extra;
        } else {
            state.nextAt = now + delayForNext() + extra;
        }
    }

    function simulateActivity(untilTs) {
        activityToken += 1;
        const token = activityToken;
        const endAt = Math.min(untilTs, Date.now() + 20000);
        function step() {
            if (token !== activityToken) return;
            if (Date.now() >= endAt) return;
            try {
                // 2.43.0: in frame mode the activity runs in the frame.
                // The page you are reading is never scrolled.
                const fw = iframeRun ? (searchFrame && searchFrame.contentWindow) : null;
                const fd = iframeRun ? (searchFrame && searchFrame.contentDocument) : null;
                if (iframeRun && (!fw || !fd)) return;
                const win = iframeRun ? fw : window;
                const doc = iframeRun ? fd : document;
                const delta = randInt(120, 420);
                const dir = Math.random() < 0.65 ? 1 : -1;
                win.scrollBy({ top: delta * dir, behavior: 'smooth' });
                const x = randInt(60, Math.max(120, win.innerWidth - 60));
                const y = randInt(80, Math.max(120, win.innerHeight - 80));
                const target = doc.elementFromPoint(x, y) || doc.body;
                if (target) {
                    const mk = function (type) {
                        return new win.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, view: win });
                    };
                    target.dispatchEvent(mk('mousemove'));
                    target.dispatchEvent(mk('mouseover'));
                }
            } catch (e) { /* scrolling is optional */ }
            setTimeout(step, randInt(1800, 4200));
        }
        setTimeout(step, randInt(350, 900));
    }

    function buildSearchUrl(query) {
        // 2.9.0: every work-tab URL carries ra=work so the tab keeps its role
        // through navigations even when the browser has no named window.
        return 'https://www.bing.com/search?q=' + encodeURIComponent(query) + '&form=QBLH&ra=work';
    }

