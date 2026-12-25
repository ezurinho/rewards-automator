// ==UserScript==
// @name         Rewards Automator
// @namespace    https://github.com/ezurinho/rewards-automator
// @version      3.0.9
// @description  Full-auto, invisible Microsoft Rewards automator: starts by itself on every Bing and Rewards tab (no Start button), zero visible tabs or windows (hidden same-origin search frame), silent Daily set, More activities, punch card steps and claims, Explore on Bing cards with the right search term, Visual Search, Bing sign-in check, fresh Bing suggestions, streak watch, points left today, real task detection (Today's points, streak, every goal card), auto that keeps going while work is left, points worth in dollars, last run summary, working RGB accent, verified updates, live totals, goal watch, clean panel with a progress ring, and a floating Rewards chip on every page.
// @author       ezurinho
// @match        https://www.bing.com/*
// @match        https://*.bing.com/*
// @match        https://rewards.bing.com/*
// @match        https://rewards.microsoft.com/*
// @updateURL    https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js
// @downloadURL  https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js
// @supportURL   https://github.com/ezurinho/rewards-automator/issues
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @grant        GM_notification
// @grant        GM_openInTab
// @connect      login.live.com
// @connect      prod.rewardsplatform.microsoft.com
// @connect      api.bing.com
// @connect      www.bing.com
// @connect      rewards.microsoft.com
// @connect      rewards.bing.com
// @connect      api.github.com
// @connect      github.com
// @connect      raw.githubusercontent.com
// @connect      objects.githubusercontent.com
// @connect      release-assets.githubusercontent.com
// @run-at       document-idle
// @noframes
// ==/UserScript==

(function () {
    'use strict';

    // ---- constants ---------------------------------------------------------
    const VERSION = '3.0.9';
    // 3.0.7: the desktop app shows the panel in its own WebView2 window. In
    // that window the panel only shows the numbers: the app runs the tasks in
    // its hidden browser, so the panel never starts a second run.
    const APP_VIEWER = (function () { try { return typeof GM_getValue === 'function' && String(GM_getValue('ra_app_viewer_v1', '')) === '1'; } catch (e) { return false; } })();
    const PANEL_SETTING_KEYS = ['mode', 'desktopCount', 'mobileCount', 'minMs', 'maxMs', 'autoDaily', 'autoPaused', 'tabTitle', 'showGoals', 'hideDone', 'panelOpen', 'notify'];
    const STORE_KEY = 'ra_state_v1';
    const ROOT_KEY = 'ra_state';
    const BREAK_EVERY = 4;          // searches per group before a long pause
    const BREAK_MIN_MS = 6 * 60000;  // 3.0.9: 6 minutes (was 3)
    const BREAK_MAX_MS = 18 * 60000; // 3.0.9: 18 minutes (was 6)
    const SOFT_DAILY_CAP = 20;       // typical maximum credited searches per day
    // 3.0.9: safer pacing. Microsoft suspends accounts for bot-like search
    // patterns: rapid back-to-back searches, fixed gaps and app-only calls.
    // The defaults now wait 45 to 150 seconds, take a real break after every
    // 4 searches and stop at 30 searches a day.
    const MIN_DELAY = 45000;
    const SAFE_SEARCHES_PER_DAY = 30;
    const SUSPEND_KEY = 'ra_suspended_v1';
    const SUSPEND_RE = /account has been suspended|account (?:is|was) suspended|rewards account (?:has been |was )?suspended|suspended for violating/i;
    const SUSPEND_JSON_RE = /"(?:isSuspended|isBanned|suspended)"\s*:\s*true|"accountStatus"\s*:\s*"[^"]*suspend/i;
    const CHALLENGE_RE = /unusual traffic|verify you are human|are you a robot|unusual search activity|please solve the challenge|prove you are human|id="b_captcha"|id="challenge-form"/i;
    const DAPI_ENABLED = false;
    const MAX_COUNT = 100;
    const DWELL_MIN_MS = 6000;
    const DWELL_MAX_MS = 14000;
    // 2.5.0: the run lives in ONE special tab (window.name = WORK_NAME). Every
    // search is a full navigation inside that tab, and the page that loads there
    // reads its watchdog state back from GM storage and carries on by itself.
    const WORK_NAME = 'rewards_automator_work';
    const STEP_TIMEOUT_MS = 45000;     // a step without any progress for this long is retried
    const LOAD_HARD_MS = 30000;        // navigation to a search page that never finished loading
    const RESULT_WAIT_MS = 6000;       // wait for results before the page is accepted anyway
    const SEARCH_ACCEPT_MS = 15000;    // a search page with no result block still counts after this
    const AUTO_RESUME_MS = 4 * 3600 * 1000; // daily run resumes by itself until this long after start
    const DAILY_DONE_KEY = 'ra_done_v1';
    const RUNS_KEY = 'ra_runs_v1';        // 2.6.0: {day: {done, planned}} for the last 14 days
    // 2.9.0: one background work tab for the whole run and the Daily set cards.
    const DAILY_URL = 'https://rewards.bing.com/?ra=work';
    const UI_MODE_KEY = 'ra_ui_mode_v1'; // 'simple' (default) or 'advanced', remembered
    const RGB_KEY = 'ra_rgb_v1'; // 2.39.0: 'on' cycles the accent hue, 'off' (default) keeps brass
    const THEME_KEY = 'ra_theme_v1'; // 3.0.1: 'dark' (default) or 'light', remembered
    const AUTO_FALLBACK_DELAY_MS = 9000;     // 2.41.0: wait for live counters before the default plan
    const AUTO_FALLBACK_SEARCHES = 40;       // 2.53.0: 200 pts a day at 5 pts a search (the fallback plan)
    const AUTO_CAPTCHA_RETRY_MS = 10 * 60000; // 2.41.0: retry by itself after a verification pause
    // 2.46.0: More activities, punch card steps and the Bing sign-in check.
    const BONUS_TRIED_KEY = 'ra_bonus_tried_v1';   // { day, ids } More activities tried today
    const PUNCH_TRIED_KEY = 'ra_punch_tried_v1';   // { day, ids } Punch card steps tried today
    const PUNCH_WAIT_KEY = 'ra_punch_wait_v1';     // 2.74.0: { day, at } Punch cards with no open step: next look
    const PUNCH_WAIT_MS = 30 * 60000;              // 2.74.0: look again in 30 min when no step is open
    const QUEST_STEPS_KEY = 'ra_quest_steps_v1';   // 2.76.0: { day, byId } last read steps of each quest
    const BONUS_MAX_PER_PASS = 6;                  // More activities reported in one pass
    const PUNCH_MAX_PARENTS = 4;                   // Punch cards and quests opened in one pass
    const PUNCH_MAX_CHILDREN = 4;                  // Steps reported per punch card
    const BING_SIGNIN_URL = 'https://www.bing.com/fd/auth/signin?action=interactive&provider=windows_live_id&return_url=https%3A%2F%2Fwww.bing.com%2F';
    // 2.49.0: Bing autosuggest fills a small queue of fresh queries. The call
    // runs in the background and never blocks a search.
    const SUGGEST_URL = 'https://api.bing.com/osjson.aspx?query=';
    const SUGGEST_MAX = 10;
    const SUGGEST_QUEUE_MAX = 24;
    const STREAK_RISK_MS = 6 * 3600 * 1000; // warn when the Bing day ends in 6 hours or less
    // 2.52.0: stop a run when Bing stops counting searches (cap reached, a
    // cooldown or a bot check). Auto tries again after 30 minutes.
    const NO_CREDIT_STOP = 3;
    const NO_CREDIT_COOLDOWN_MS = 30 * 60000;
    // 2.58.0: a search credit can take a few seconds to show up in the live
    // numbers. The no-credit check waits for a read at least this long after
    // the search started before it counts a search as not credited.
    const CREDIT_GRACE_MS = 2500;
    // 2.39.0: RGB accent toggle helpers. Any stored value other than 'on' reads
    // as 'off', so a corrupt key never turns the motion on by accident.
    function rgbModeOf(v) {
        return String(v) === 'on' ? 'on' : 'off';
    }
    function nextRgbMode(v) {
        return rgbModeOf(v) === 'on' ? 'off' : 'on';
    }
    // 3.0.1: light or dark theme. Any stored value other than 'light' reads as
    // 'dark', so a bad key never leaves the panel unreadable.
    function themeOf(v) {
        return String(v) === 'light' ? 'light' : 'dark';
    }
    function nextTheme(v) {
        return themeOf(v) === 'light' ? 'dark' : 'light';
    }
    // 2.41.0: real RGB accent cycle. The old filter animation only touched a few
    // pieces and was easy to miss. Now the hue drives the --brass variable
    // itself every 90 ms, so every accent piece in the card changes together.
    const RGB_PERIOD_MS = 10000;
    let rgbLoop = null;
    function rgbHue(ms) {
        const t = Number(ms) || 0;
        return Math.round(((t % RGB_PERIOD_MS) + RGB_PERIOD_MS) % RGB_PERIOD_MS / RGB_PERIOD_MS * 360) % 360;
    }
    function rgbAccent(ms) {
        const h = rgbHue(ms);
        // 2.87.0: the blue hues run lighter so the dark ink stays readable on every hue.
        return 'hsl(' + h + ', 76%, ' + (h >= 200 && h <= 290 ? 68 : 59) + '%)';
    }
    function paintRgb(now) {
        if (!refs || !refs.card) return;
        const on = rgbModeOf(rgbMode) === 'on';
        refs.card.setAttribute('data-rgb', on ? 'on' : 'off');
        const setVar = function (name, value) {
            refs.card.style.setProperty(name, value);
            if (refs.wrap && refs.wrap.style) refs.wrap.style.setProperty(name, value);
        };
        const clearVar = function (name) {
            refs.card.style.removeProperty(name);
            if (refs.wrap && refs.wrap.style) refs.wrap.style.removeProperty(name);
        };
        if (!on) {
            clearVar('--brass');
            clearVar('--brass-ink');
            if (refs.rgbBtn) refs.rgbBtn.textContent = 'rgb';
            return;
        }
        // 2.50.0: RGB always cycles when it is on, also under reduced motion.
        // The old fixed violet looked like "RGB is broken, it is only purple".
        // The user turned RGB on, so the hue moves on the card and the chip.
        setVar('--brass', rgbAccent(now));
        setVar('--brass-ink', '#141005');
        if (refs.rgbBtn) refs.rgbBtn.textContent = 'rgb on';
    }
    function startRgbLoop() {
        if (rgbLoop) { clearInterval(rgbLoop); rgbLoop = null; }
        paintRgb(Date.now());
        if (rgbModeOf(rgbMode) !== 'on' || typeof setInterval !== 'function') return;
        rgbLoop = setInterval(function () { paintRgb(Date.now()); }, 90);
    }
    // 2.10.0: account-based goal, daily point snapshots and the claim log. All
    // read live from the signed-in account; nothing here is a sample number.
    const GOAL_KEY = 'ra_goal_v1';       // { kind: 'reward'|'custom', id, title, points }
    const PTS_KEY = 'ra_pts_v1';         // { 'YYYY-MM-DD': { points, lifetime, today } } last 60 days
    const CLAIMS_KEY = 'ra_claims_v1';   // last 20 claim records { at, points, before, after, ok }
    const CATALOG_KEY = 'ra_catalog_v1'; // { at, items: [{ id, title, points }] } from the live catalog
    const PRICE_KEY = 'ra_price_v1';     // { at, items, drops } last catalog read and 7-day price drop alerts
    const GOALS_SEEN_KEY = 'ra_goals_seen_v1'; // 2.29.0: { items: { id: { title, firstSeen, lastSeen } } } goals and Daily set cards already seen
    const ACTLOG_KEY = 'ra_actlog_v1';   // 2.77.0: { day, items: [{ at, text, pts }] } what the script did today
    const WEEK_KEY = 'ra_week_v1';       // 2.99.0: { days: { 'YYYY-MM-DD': { actions, savedSec, items: [{ key, count, pts }] } } } last 14 days
    const WHATS_NEW_KEY = 'ra_whatsnew_v1'; // 3.0.0: the version the user hid the what's new note for
    const WHATS_NEW = [                  // 3.0.0: the last rounds, newest first (the note shows the last three)
        { v: '3.0.9', text: 'safer searches, account stop, Edge notice' },
        { v: '3.0.8', text: 'more ways to earn' },
        { v: '3.0.7', text: 'new app window, start button' }
    ];
    const CLAIM_COOLDOWN_MS = 60000;     // one claim attempt a minute at most
    const CLAIM_LABEL = /(ready to claim|listo para reclamar|listos para reclamar|prêt à réclamer|prêts à réclamer|pronto para resgatar|abholbereit|ready to redeem)/i;
    const CLAIM_CTA = /^(claim|reclamar|réclamer|canjear|cobrar|obtener|claim points|reclamar puntos|canjear puntos|einlösen|resgatar|claim now|reclamar ahora|claim all)\b/i;

    const DEFAULTS = {
        running: false,
        mode: 'both',
        desktopCount: 5,
        mobileCount: 0,
        minMs: 45000,
        maxMs: 150000,
        autoDaily: true,     // full auto: start by itself on any Bing/Rewards tab, every day
        autoPaused: false,   // 2.41.0: the user paused automatic mode from the panel
        pausedAt: 0,         // 2.41.0: when the run paused (drives the captcha auto-retry)
        captchaStop: false,  // 3.0.9: a verification page stops the run; nothing retries by itself
        daySearches: null,   // 3.0.9: { day, n } searches credited today (safe mode cap)
        fallbackDay: '',     // 2.41.0: the day the counter-free default plan was used
        mobileFallbackDay: '', // 3.0.6: the day mobile searches did not count and the plan ran as desktop
        runStartedAt: 0,     // 2.43.0: run start time (frame reload marker)
        runStartPoints: 0,   // 2.51.0: balance when the run started (earned points summary)
        runStartDesktop: null, // 2.52.0: search counter when the run started (no-credit check)
        runStartToday: null, // 2.52.0: today's points when the run started (no-credit check)
        stagnant: 0,         // 2.52.0: credited searches in a row with no points move
        creditCheck: null,   // 2.54.0: { at, base } waiting for a stats read newer than the search
        lastNoCreditAt: 0,   // 2.52.0: last time the run stopped because searches did not count
        tabTitle: false,     // 2.17.0: append the searches-left count to the browser tab title
        showGoals: true,     // 2.58.0: show every goal in the panel (the Goals button hides them)
        hideDone: false,     // 2.80.0: hide the goals that are already done (the Done button)
        runner: '',          // 2.58.0: how the run searches: 'http' (invisible), 'frame' or 'tab'
        recovered: 0,        // successful retries in this run (diagnostics only)
        failStreak: 0,       // consecutive failed steps (diagnostics only)
        progress: { desktop: 0, mobile: 0 },
        pending: null,      // { query, phase, at, credited }
        nextAt: 0,
        breakUntil: 0,
        paused: '',
        used: { date: '', queries: [] },
        suggestQueue: [],    // 2.49.0: fresh queries from Bing autosuggest, used before the corpus
        pos: null,
        panelOpen: null,     // 2.48.0: null = auto (open on Rewards, chip on Bing), true = open, false = closed to the chip
        notify: false,       // 2.43.0: notifications off by default (silent mode)
        workTab: false,      // true while the current tab is the dedicated search tab
        dailyOnly: false,    // 2.15.0: the hidden work window is only doing the Daily set
        dailyOnlyAt: 0,      // 2.43.0: when the hidden dashboard worker started (claim grace)
        claimWorkerAt: 0,    // 2.43.0: last time a claim worker was opened
        claimCheckDay: '',   // 2.43.0: Bing day of the last claim check (no API number)
        closeRequested: 0,   // 2.17.0: a finished worker asks the dashboard to close it by handle
        autoCooldownUntil: 0, // 2.24.0: no auto start again until this time (ms)
        autoPlan: null,        // 2.24.0: searches the live counters still miss, set by autoStartDue
        goalNews: [],          // 2.29.0: goals first seen today [{ id, title, at, day }]
        goalSearchDay: '',     // 2.30.0: day the extra goal-only search push ran (Default search 93%)
        bonusDay: '',          // 2.46.0: Bing day the More activities and punch card pass ran
        autoRuns: 0,           // 2.50.0: auto starts on autoRunsDay (bounded by AUTO_MAX_RUNS)
        autoRunsDay: '',       // 2.50.0: Bing day of autoRuns
        // 2.9.0: Daily set cards of the day { date, done:[ids], finished, current, nextClickAt }
        dailySet: { date: '', done: [], finished: false, current: null, nextClickAt: 0 }
    };
    // 2.9.0: Simple by default, Advanced shows every control and stat. The choice
    // is remembered across reloads in GM storage.
    let uiMode = 'simple';
    try { if (typeof GM_getValue === 'function') uiMode = String(GM_getValue(UI_MODE_KEY, 'simple')) === 'advanced' ? 'advanced' : 'simple'; } catch (e) { uiMode = 'simple'; }
    let rgbMode = 'off';
    try { if (typeof GM_getValue === 'function') rgbMode = rgbModeOf(GM_getValue(RGB_KEY, 'off')); } catch (e) { rgbMode = 'off'; }
    let themeMode = 'dark';
    try { if (typeof GM_getValue === 'function') themeMode = themeOf(GM_getValue(THEME_KEY, 'dark')); } catch (e) { themeMode = 'dark'; }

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
        try { if (typeof render === 'function') render(); } catch (e) { /* optional */ }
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

    // ---- misc helpers ------------------------------------------------------
    function rand(min, max) { return min + Math.random() * (max - min); }
    function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
    function todayKey() {
        const d = new Date();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return d.getFullYear() + '-' + m + '-' + day;
    }
    // 2.88.0: a long goal title is cut at a word, not in the middle of one.
    function cutTitle(s, max) {
        const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
        const n = max || 60;
        if (t.length <= n) return t;
        const cut = t.slice(0, n - 1);
        const sp = cut.lastIndexOf(' ');
        const head = sp > 20 ? cut.slice(0, sp) : cut;
        return head.replace(/[\s\-–—:,.]+$/, '') + '…';
    }
    // 2.36.0: Bing rolls its Daily set over at midnight Pacific time (08:00 UTC
    // in winter, 07:00 UTC in summer). A tab left open across that boundary
    // (or a timezone behind Pacific) kept yesterday's ds.finished, the chips
    // and the RSC cache. dailyDayKey is that Bing day as YYYY-MM-DD in every
    // timezone; dailyDayResetAt is the epoch ms of the next rollover.
    const DAILY_RESET_TZ = 'America/Los_Angeles';
    function dailyDayKey(now) {
        const t = now == null ? Date.now() : now;
        try {
            const parts = new Intl.DateTimeFormat('en-CA', { timeZone: DAILY_RESET_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(t));
            let y = '';
            let m = '';
            let d = '';
            for (let i = 0; i < parts.length; i += 1) {
                if (parts[i].type === 'year') y = parts[i].value;
                else if (parts[i].type === 'month') m = parts[i].value;
                else if (parts[i].type === 'day') d = parts[i].value;
            }
            if (y && m && d) return y + '-' + m + '-' + d;
        } catch (e) { /* engine without Intl time zones: use UTC-8 */ }
        const f = new Date(t - 8 * 3600000);
        return f.getUTCFullYear() + '-' + String(f.getUTCMonth() + 1).padStart(2, '0') + '-' + String(f.getUTCDate()).padStart(2, '0');
    }
    function dailyDayResetAt(now) {
        const t = now == null ? Date.now() : now;
        const key = dailyDayKey(t);
        let lo = t;
        let hi = t + 26 * 3600000;
        while (hi - lo > 1000) {
            const mid = Math.floor((lo + hi) / 2);
            if (dailyDayKey(mid) === key) lo = mid; else hi = mid;
        }
        return hi;
    }
    function fmtClock(ms) {
        const total = Math.max(0, Math.ceil(ms / 1000));
        const m = Math.floor(total / 60);
        const s = total % 60;
        return m > 0 ? m + 'm ' + String(s).padStart(2, '0') + 's' : s + 's';
    }
    // 2.37.0: live countdown to the next Bing-day rollover (08:00 UTC in winter,
    // 07:00 UTC in summer). Hours and minutes while far away; minutes and
    // seconds under an hour; seconds under a minute; never negative.
    function fmtResetIn(ms) {
        const total = Math.max(0, Math.ceil(ms / 1000));
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        if (h > 0) return h + 'h ' + String(m).padStart(2, '0') + 'm';
        if (m > 0) return m + 'm ' + String(s).padStart(2, '0') + 's';
        return s + 's';
    }
    function resetCountdownText(now) {
        const t = now == null ? Date.now() : now;
        return 'next daily reset in ' + fmtResetIn(dailyDayResetAt(t) - t);
    }
    function formatTime(ts) {
        const d = new Date(ts);
        return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }
    // 2.79.0: a claim from an earlier day shows its date too, so "claimed +50
    // at 23:58" from yesterday is not read as today's claim.
    function claimWhen(ts, today) {
        const d = new Date(ts);
        if (isNaN(d.getTime())) return '';
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const key = d.getFullYear() + '-' + m + '-' + day;
        if (!today || key === today) return 'at ' + formatTime(ts);
        return 'on ' + m + '-' + day + ' at ' + formatTime(ts);
    }
    // 2.43.0: silent by default. Notifications are opt-in (state.notify).
    // They never play a sound. The normal mode is invisible.
    function notify(title, text) {
        if (!state.notify) return;
        if (typeof GM_notification !== 'function') return;
        try { GM_notification({ title: title, text: text, timeout: 6000, silent: true }); } catch (e) { /* not available */ }
    }

    // ---- query corpus ------------------------------------------------------
    const CORPUS = [
        'weather today', 'weather tomorrow', 'news today', 'top news stories today', 'world news today',
        'stock market today', 'bitcoin price today', 'euro to dollar exchange rate', 'gold price today',
        'best laptops 2026', 'best budget phones 2026', 'best wireless headphones 2026', 'best smartwatch 2026',
        'best coffee maker 2026', 'best air fryer 2026', 'best mechanical keyboard 2026', 'best gaming monitor 2026',
        'best running shoes 2026', 'best vacuum cleaner 2026', 'best streaming service 2026', 'best free antivirus 2026',
        'how to make pasta carbonara', 'how to make pancakes', 'how to cook rice', 'how to bake bread at home',
        'how to make pizza dough', 'how to make iced coffee', 'how to cook salmon in the oven', 'how to make guacamole',
        'how to tie a tie', 'how to remove stains from clothes', 'how to clean a dishwasher', 'how to fix a leaking faucet',
        'how to improve sleep quality', 'how to reduce stress', 'how to start running', 'how to do a plank correctly',
        'how to learn python', 'how to learn javascript', 'how to learn spanish fast', 'how to learn guitar',
        'python list comprehension examples', 'javascript array methods', 'css flexbox vs grid', 'sql join types explained',
        'what is machine learning', 'what is a neural network', 'what is quantum computing', 'what is the metaverse',
        'what is inflation', 'what is a index fund', 'what is compound interest', 'what is a credit score',
        'premier league results', 'champions league fixtures', 'nba scores last night', 'nfl schedule this week',
        'tennis rankings', 'formula 1 race schedule', 'formula 1 standings', 'boxing fight tonight',
        'best places to visit in spain', 'best places to visit in italy', 'cheap flights to london', 'cheap flights to paris',
        'road trip checklist', 'packing list for beach vacation', 'best time to visit japan', 'top beaches in europe',
        'movie releases this week', 'best movies on netflix 2026', 'best tv series 2026', 'best podcasts 2026',
        'best books 2026', 'new music releases this week', 'best video games 2026', 'best anime 2026',
        'space exploration news', 'nasa mars mission', 'solar eclipse 2026', 'how do black holes form',
        'why is the sky blue', 'how many bones in the human body', 'how far is the moon', 'how deep is the ocean',
        'healthy breakfast ideas', 'high protein snacks', 'how much water should you drink', 'benefits of walking daily',
        'how to lower blood pressure naturally', 'vitamin d foods', 'best stretches for back pain', 'how to boost immune system',
        'how to save money each month', 'how to budget for beginners', 'how to invest in index funds', 'how to build an emergency fund',
        'how to improve credit score', 'how to negotiate salary', 'how to write a resume', 'how to prepare for an interview',
        'how to start a small business', 'how to create a website', 'how to write a blog post', 'how to grow on youtube',
        'how to take better photos with phone', 'how to edit videos for beginners', 'how to use excel formulas', 'how to use chatgpt for work',
        'best time to buy a car', 'how to change a tire', 'how to check car oil', 'hybrid vs electric cars',
        'how to train a puppy', 'best dog breeds for apartments', 'how to care for a cat', 'why do cats purr',
        'how to grow tomatoes', 'how to care for houseplants', 'best indoor plants', 'how to prune roses',
        'artificial intelligence news', 'electric vehicle news', 'renewable energy news', 'cybersecurity news today',
        'how do solar panels work', 'how do electric cars work', 'how does wifi work', 'how does gps work',
        'history of the internet', 'history of rome', 'history of world war 2', 'who invented the telephone',
        'lunar new year traditions', 'christmas traditions around the world', 'halloween costume ideas 2026', 'thanksgiving recipes'
    ];

    const CATEGORY_HINTS = [
        'weather in madrid', 'weather in new york', 'weather in london', 'weather in paris', 'weather in tokyo',
        'best restaurants near me', 'coffee shops near me', 'movie times tonight', 'local news today',
        'how to make smoothies', 'best podcasts for running', 'easy dinner recipes', 'quick lunch ideas',
        'best laptop deals', 'phone deals this week', 'flight deals this weekend', 'hotel deals this weekend'
    ];

    // 2.49.0: Spanish queries for a Spanish browser. Bing credits searches in
    // any language, but a Spanish account looks more natural with Spanish
    // queries. navigator.language picks the list; English is the default.
    const CORPUS_ES = [
        'clima hoy', 'clima mañana', 'noticias de hoy', 'noticias de última hora', 'noticias del mundo hoy',
        'precio del dólar hoy', 'tipo de cambio euro dólar', 'precio del oro hoy', 'precio del bitcoin hoy',
        'mejores laptops 2026', 'mejores celulares 2026', 'mejores audífonos inalámbricos 2026', 'mejores relojes inteligentes 2026',
        'mejor cafetera 2026', 'mejor freidora de aire 2026', 'mejor teclado mecánico 2026', 'mejor monitor gamer 2026',
        'mejores zapatillas para correr 2026', 'mejor aspiradora 2026', 'mejores series 2026', 'mejores películas 2026',
        'cómo hacer pasta carbonara', 'cómo hacer panqueques', 'cómo cocinar arroz', 'cómo hacer pan en casa',
        'cómo hacer masa para pizza', 'cómo hacer café frío', 'cómo cocinar salmón al horno', 'cómo hacer guacamole',
        'cómo hacer un nudo de corbata', 'cómo quitar manchas de la ropa', 'cómo limpiar el lavavajillas', 'cómo arreglar una llave que gotea',
        'cómo dormir mejor', 'cómo reducir el estrés', 'cómo empezar a correr', 'cómo hacer una plancha correctamente',
        'cómo aprender python', 'cómo aprender javascript', 'cómo aprender inglés rápido', 'cómo aprender a tocar guitarra',
        'ejemplos de listas en python', 'métodos de arreglos en javascript', 'flexbox vs grid en css', 'tipos de join en sql',
        'qué es la inteligencia artificial', 'qué es una red neuronal', 'qué es la computación cuántica', 'qué es la inflación',
        'qué es un fondo indexado', 'qué es el interés compuesto', 'qué es el historial crediticio',
        'resultados de la liga mx', 'partidos de la champions hoy', 'resultados de la nba anoche', 'calendario de la nfl',
        'ranking de tenis', 'calendario de fórmula 1', 'posiciones de fórmula 1', 'pelea de box hoy',
        'mejores lugares para visitar en méxico', 'mejores lugares para visitar en españa', 'vuelos baratos a cancún', 'vuelos baratos a madrid',
        'lista para un viaje por carretera', 'qué llevar a la playa', 'mejor época para viajar a japón', 'mejores playas de méxico',
        'estrenos de cine esta semana', 'mejores películas de netflix 2026', 'mejores series de televisión 2026', 'mejores podcasts 2026',
        'mejores libros 2026', 'nueva música esta semana', 'mejores videojuegos 2026', 'mejores anime 2026',
        'noticias del espacio', 'misión de la nasa a marte', 'eclipse solar 2026', 'cómo se forman los agujeros negros',
        'por qué el cielo es azul', 'cuántos huesos tiene el cuerpo humano', 'qué tan lejos está la luna', 'qué tan profundo es el océano',
        'desayunos saludables', 'snacks altos en proteína', 'cuánta agua debes tomar al día', 'beneficios de caminar diario',
        'cómo bajar la presión arterial naturalmente', 'alimentos con vitamina d', 'mejores estiramientos para el dolor de espalda', 'cómo fortalecer el sistema inmune',
        'cómo ahorrar dinero cada mes', 'cómo hacer un presupuesto', 'cómo invertir en fondos indexados', 'cómo crear un fondo de emergencia',
        'cómo mejorar el historial crediticio', 'cómo negociar un aumento de sueldo', 'cómo hacer un currículum', 'cómo prepararse para una entrevista',
        'cómo empezar un pequeño negocio', 'cómo crear una página web', 'cómo escribir un blog', 'cómo crecer en youtube',
        'cómo tomar mejores fotos con el celular', 'cómo editar videos para principiantes', 'cómo usar fórmulas de excel', 'cómo usar chatgpt en el trabajo',
        'mejor época para comprar un auto', 'cómo cambiar una rueda', 'cómo revisar el aceite del auto', 'híbrido vs auto eléctrico',
        'cómo entrenar a un cachorro', 'mejores razas de perro para departamento', 'cómo cuidar a un gato', 'por qué ronronean los gatos',
        'cómo cultivar tomates', 'cómo cuidar las plantas de interior', 'mejores plantas de interior', 'cómo podar rosales',
        'noticias de tecnología', 'noticias de autos eléctricos', 'noticias de energía renovable', 'noticias de ciberseguridad hoy',
        'cómo funcionan los paneles solares', 'cómo funcionan los autos eléctricos', 'cómo funciona el wifi', 'cómo funciona el gps',
        'historia de internet', 'historia de roma', 'historia de la segunda guerra mundial', 'quién inventó el teléfono',
        'tradiciones de año nuevo', 'tradiciones de navidad en el mundo', 'ideas de disfraces de halloween 2026', 'recetas de pavo'
    ];

    const CATEGORY_HINTS_ES = [
        'clima en ciudad de méxico', 'clima en guadalajara', 'clima en monterrey', 'clima en madrid', 'clima en nueva york',
        'mejores restaurantes cerca de mí', 'cafeterías cerca de mí', 'horarios de cine hoy', 'noticias locales hoy',
        'cómo hacer licuados', 'mejores podcasts para correr', 'recetas fáciles para cenar', 'ideas de comida rápida',
        'mejores ofertas de laptops', 'ofertas de celulares esta semana', 'ofertas de vuelos este fin de semana', 'ofertas de hoteles este fin de semana'
    ];

    function queryLang(nav) {
        try {
            const n = nav || (typeof navigator !== 'undefined' ? navigator : null);
            const raw = n ? String(n.language || (Array.isArray(n.languages) && n.languages[0]) || '') : '';
            return /^es\b/i.test(raw) ? 'es' : 'en';
        } catch (e) { return 'en'; }
    }
    function corpusFor(lang) {
        return lang === 'es' ? { corpus: CORPUS_ES, hints: CATEGORY_HINTS_ES } : { corpus: CORPUS, hints: CATEGORY_HINTS };
    }

    function cleanQuery(text) {
        return String(text || '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 80);
    }

    function rotateUsed() {
        const key = todayKey();
        if (state.used.date !== key) {
            state.used = { date: key, queries: [] };
        }
        if (state.used.queries.length > 400) {
            state.used.queries = state.used.queries.slice(-250);
        }
    }

    function corpusPick() {
        rotateUsed();
        const used = new Set(state.used.queries.map(q => q.toLowerCase()));
        const hour = new Date().getHours();
        const list = corpusFor(queryLang());
        const pool = (hour < 8 || hour > 18) ? list.corpus.concat(list.hints) : list.corpus;
        const fresh = pool.filter(q => !used.has(q.toLowerCase()));
        if (fresh.length > 0) return fresh[randInt(0, fresh.length - 1)];
        const hint = pool[randInt(0, pool.length - 1)];
        const year = new Date().getFullYear();
        return cleanQuery(hint + ' ' + year + ' guide');
    }

    // 2.49.0: Bing autosuggest gives fresh, related queries. The endpoint is
    // the same one Bing's own search box calls: ["seed", ["suggestion", ...]].
    // The call runs in the background and never blocks a search: when it fails
    // or is slow, the built-in corpus is used.
    let suggestBusy = false;

    function cleanSuggestion(text) {
        let s = String(text == null ? '' : text).replace(/\s+/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').trim();
        if (!s) return '';
        if (/^https?:\/\//i.test(s) || /www\./i.test(s)) return '';
        if (s.length > 80) s = s.slice(0, 80).trim();
        if (s.length < 3) return '';
        return s;
    }
    function parseSuggestions(text) {
        let data = null;
        try { data = JSON.parse(String(text == null ? '' : text)); } catch (e) { return []; }
        if (!Array.isArray(data) || !Array.isArray(data[1])) return [];
        const seed = String(data[0] == null ? '' : data[0]).trim().toLowerCase();
        const out = [];
        const seen = {};
        for (let i = 0; i < data[1].length && out.length < SUGGEST_MAX; i += 1) {
            const s = cleanSuggestion(data[1][i]);
            if (!s) continue;
            const key = s.toLowerCase();
            if (key === seed || seen[key]) continue;
            seen[key] = true;
            out.push(s);
        }
        return out;
    }
    function suggestUrl(query) {
        return SUGGEST_URL + encodeURIComponent(String(query || ''));
    }
    function queueSuggestions(list) {
        if (!Array.isArray(list) || !list.length) return 0;
        const used = {};
        (Array.isArray(state.used.queries) ? state.used.queries : []).forEach(function (q) { used[String(q).toLowerCase()] = true; });
        const queue = Array.isArray(state.suggestQueue) ? state.suggestQueue.slice() : [];
        const have = {};
        queue.forEach(function (q) { have[String(q).toLowerCase()] = true; });
        let added = 0;
        list.forEach(function (raw) {
            const s = cleanSuggestion(raw);
            if (!s) return;
            const key = s.toLowerCase();
            if (used[key] || have[key]) return;
            have[key] = true;
            queue.push(s);
            added += 1;
        });
        state.suggestQueue = queue.slice(-SUGGEST_QUEUE_MAX);
        if (added > 0) { try { save(); } catch (e) { /* storage blocked */ } }
        return added;
    }
    function takeSuggestion() {
        const queue = Array.isArray(state.suggestQueue) ? state.suggestQueue.slice() : [];
        if (!queue.length) return '';
        const used = {};
        (Array.isArray(state.used.queries) ? state.used.queries : []).forEach(function (q) { used[String(q).toLowerCase()] = true; });
        while (queue.length) {
            const s = cleanSuggestion(queue.shift());
            if (!s) continue;
            if (used[s.toLowerCase()]) continue;
            state.suggestQueue = queue;
            return s;
        }
        state.suggestQueue = [];
        return '';
    }
    function prefetchSuggestions(query) {
        if (suggestBusy) return false;
        const q = cleanQuery(query);
        if (!q) return false;
        suggestBusy = true;
        const done = function (ok, text) {
            suggestBusy = false;
            if (!ok) return;
            try { queueSuggestions(parseSuggestions(text)); } catch (e) { /* optional */ }
        };
        try {
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET', url: suggestUrl(q), timeout: 4000,
                    onload: function (res) { done(res && res.status >= 200 && res.status < 300, res ? res.responseText : ''); },
                    onerror: function () { done(false, ''); },
                    ontimeout: function () { done(false, ''); }
                });
                return true;
            }
            if (typeof fetch === 'function') {
                fetch(suggestUrl(q), { cache: 'no-store' })
                    .then(function (r) { if (!r.ok) throw new Error('bad'); return r.text(); })
                    .then(function (t) { done(true, t); })
                    .catch(function () { done(false, ''); });
                return true;
            }
        } catch (e) { /* optional */ }
        suggestBusy = false;
        return false;
    }

    // Synchronous pick so a query ALWAYS exists; the run never waits on a
    // suggestion request that can stall for many seconds. 2.49.0: a queued
    // Bing suggestion goes first, then the corpus. The next suggestion is
    // fetched in the background after the pick.
    function pickQueryNow() {
        rotateUsed();
        let query = takeSuggestion();
        if (!query) query = corpusPick();
        state.used.queries.push(query);
        try { prefetchSuggestions(query); } catch (e) { /* optional */ }
        return query;
    }

    // ---- phases / progress -------------------------------------------------
    function phaseTotal(phase) {
        return phase === 'desktop' ? state.desktopCount : state.mobileCount;
    }
    function activePhases() {
        if (state.mode === 'desktop') return ['desktop'];
        if (state.mode === 'mobile') return ['mobile'];
        return ['desktop', 'mobile'];
    }
    function totalPlanned() {
        return activePhases().reduce(function (sum, p) { return sum + phaseTotal(p); }, 0);
    }
    function totalDone() {
        return activePhases().reduce(function (sum, p) { return sum + Math.min(state.progress[p], phaseTotal(p)); }, 0);
    }
    function nextPhase() {
        for (const p of activePhases()) {
            if (state.progress[p] < phaseTotal(p)) return p;
        }
        return null;
    }

    // ---- page context ------------------------------------------------------
    function isBingHost() { return /(^|\.)bing\.com$/i.test(location.hostname); }
    function isWorkTab() {
        try {
            if (window.name === WORK_NAME) return true;
            if (sessionStorage.getItem('ra_work') === '1') return true;
            const q = new URLSearchParams(location.search);
            if (q.get('ra') === 'work') return true;
            return false;
        } catch (e) { return false; }
    }
    // 2.19.0: the dashboard is served from rewards.bing.com AND rewards.microsoft.com
    // (the page Ezur sees is rewards.microsoft.com). Every host check accepts both,
    // and every same-origin API/HTML call follows the host the tab is on.
    const REWARDS_HOST = /(^|\.)(rewards\.bing\.com|rewards\.microsoft\.com)$/i;
    function onRewardsHost() { return REWARDS_HOST.test(location.hostname); }
    // 2.48.0: the panel opens by itself on Rewards pages and stays a small
    // floating chip on Bing pages. The user can open or close it at any time.
    function panelOpenNow() {
        if (state.panelOpen === true) return true;
        if (state.panelOpen === false) return false;
        return onRewardsHost() || ((typeof isBingHost === 'function' ? isBingHost() : false) && (typeof EDGE_API !== 'undefined' && EDGE_API));
    }
    function rewardsBase() {
        try { if (onRewardsHost()) return 'https://' + location.hostname; } catch (e) { /* no location */ }
        return 'https://rewards.bing.com';
    }
    function rewardsApiUrl() { return rewardsBase() + '/api/getuserinfo?type=1&X-Requested-With=XMLHttpRequest'; }
    // 2.32.0: the dashboard is the only page where the Daily set cards and the
    // live count live. Any other page on the rewards host (a /search card page,
    // a redirect) must go back to it instead of being verified there.
    function onDashboardPage(doc) {
        if (!onRewardsHost()) return false;
        try {
            const p = String(location.pathname || '/');
            // 2.51.0: the 2026-11 site moved the dashboard to /earn (the old
            // /dashboard redirects there). Both pages carry the cards and the
            // RSC payload, so both count as the dashboard.
            if (p === '' || p === '/' || p === '/dashboard' || p === '/dashboard/' || p === '/earn' || p === '/earn/') return true;
            const d = doc || document;
            if (d.querySelector && d.querySelector('#dailyset, #daily_set_card, [id*="daily_set" i], [id*="dailySet" i]')) return true;
        } catch (e) { /* no doc */ }
        return false;
    }
    // 3.0.8: Edge blocks extension scripts on rewards.bing.com (a hardcoded
    // restricted page), so on Edge the script runs on Bing only and does the
    // Rewards tasks with the site API from the Bing tab. The Edge extension
    // sets window.__RA_EXT__; Tampermonkey on Edge is known by its user agent.
    const EDGE_API = (function () {
        try {
            if (typeof window !== 'undefined' && window.__RA_EXT__) return true;
            return /Edg\//.test(String(navigator.userAgent || ''));
        } catch (e) { return false; }
    })();
    function rewardsApiMode() { return onRewardsHost() || (isBingHost() && EDGE_API); }
    // 3.0.9: Edge blocks every extension on rewards.bing.com, so the script
    // cannot run there. If it ever does (an older Edge, or a manager that
    // still injects), show a clear notice instead of the panel.
    function edgeBlockedNow() { return EDGE_API && onRewardsHost(); }
    function openBingHome() {
        try { location.assign('https://www.bing.com/'); } catch (e) { /* optional */ }
        try { location.href = 'https://www.bing.com/'; } catch (e) { /* optional */ }
        return true;
    }
    // 3.0.9: every API answer is checked for a suspended account.
    function watchSuspended(p) {
        try {
            if (p && typeof p.then === 'function') p.then(function (r) {
                try {
                    if (r && typeof r.clone === 'function') r.clone().text().then(function (t) { try { if (typeof noteSuspendedText === 'function') noteSuspendedText(t, 'api'); } catch (e) { /* optional */ } }, function () { /* optional */ });
                } catch (e) { /* optional */ }
            }, function () { /* optional */ });
        } catch (e) { /* optional */ }
        return p;
    }
    // A fetch that works from the Bing tab too: on the rewards host it is the
    // page's own fetch; anywhere else GM_xmlhttpRequest sends the cookies.
    function rewardsFetch(win, url, opts) {
        const o = opts || {};
        const w = win || (typeof window !== 'undefined' ? window : null);
        let href = String(url || '');
        if (!/^https?:/i.test(href)) href = rewardsBase() + (href.charAt(0) === '/' ? '' : '/') + href;
        if (onRewardsHost() && w && typeof w.fetch === 'function') return (typeof watchSuspended === 'function' ? watchSuspended(w.fetch(href, o)) : w.fetch(href, o));
        if (typeof GM_xmlhttpRequest === 'function') {
            return new Promise(function (resolve) {
                let done = false;
                const method = String(o.method || 'GET').toUpperCase();
                const fin = function (v) { if (done) return; done = true; resolve(v); };
                // 3.0.9: a GET that fails on the network is tried once more
                // after 500 ms. A POST is never sent twice.
                const send = function (left) {
                    const fail = function () {
                        if (left > 0 && method === 'GET') { setTimeout(function () { send(left - 1); }, 500); return; }
                        fin({ ok: false, status: 0, text: function () { return Promise.resolve(''); }, json: function () { return Promise.reject(new Error('network')); } });
                    };
                    try {
                        GM_xmlhttpRequest({
                            method: method, url: href, timeout: o.timeout || 20000,
                            headers: o.headers || {}, data: o.body,
                            onload: function (res) {
                                const status = res ? Number(res.status) || 0 : 0;
                                const text = res ? String(res.responseText || '') : '';
                                try { if (typeof noteSuspendedText === 'function') noteSuspendedText(text, 'api'); } catch (e) { /* optional */ }
                                fin({ ok: status >= 200 && status < 300, status: status, text: function () { return Promise.resolve(text); }, json: function () { return Promise.resolve(JSON.parse(text)); } });
                            },
                            onerror: fail, ontimeout: fail
                        });
                    } catch (e) { fail(); }
                };
                send(1);
            });
        }
        if (w && typeof w.fetch === 'function') return (typeof watchSuspended === 'function' ? watchSuspended(w.fetch(href, o)) : w.fetch(href, o));
        return Promise.reject(new Error('no fetch'));
    }
    function withWorkMarker(href) {
        try {
            const u = new URL(href, location.href);
            if (u.protocol !== 'https:' && u.protocol !== 'http:') return href;
            if (/(^|\.)(bing\.com|microsoft\.com|live\.com)$/i.test(u.hostname)) u.searchParams.set('ra', 'work');
            return u.href;
        } catch (e) { return href; }
    }
    function searchInfo() {
        if (!/(^|\.)bing\.com$/i.test(location.hostname)) return null;
        if (location.pathname !== '/search') return null;
        const q = new URLSearchParams(location.search).get('q');
        if (!q) return null;
        return { q: q };
    }
    // Bing keeps changing the result markup. Accept any of the known result
    // containers plus the "results" count line, so a redesign does not make the
    // run ignore a page that did load.
    function hasResults(doc) {
        const d = doc || document;
        if (!d || !d.querySelector) return false;
        if (d.querySelector('#b_results .b_algo, #b_results li.b_algo, #b_algo, .b_algo, #b_results > li.b_algo, ol#b_results > li')) return true;
        if (d.querySelector('#b_results')) {
            const box = d.querySelector('#b_results');
            if (box && box.children && box.children.length > 0) return true;
        }
        const text = (d.body && d.body.innerText) ? d.body.innerText : '';
        return /about\s+[\d,.]+\s+results/i.test(text);
    }
    function isChallenge(doc) {
        const d = doc || document;
        if (!d || !d.querySelector) return false;
        if (d.querySelector('#captcha, .captcha, #b_captcha, iframe[src*="captcha"], #b_challenge, #challenge-form, form[action*="challenge"]')) return true;
        const text = (d.body && d.body.innerText) ? d.body.innerText.slice(0, 4000).toLowerCase() : '';
        return /unusual traffic|verify you are human|are you a robot|unusual search activity|unusual amount of traffic|please solve the challenge|prove you are human/.test(text);
    }

    // ---- 2.46.0: Bing sign-in check ----------------------------------------
    // Bing can be signed out while rewards.bing.com is still signed in. Search
    // pages then load fine but credit nothing. Read the header state from the
    // page: the account name (#id_n) means signed in; a visible Sign in label
    // (#id_s, #id_a aria-label, a login link) means signed out.
    let bingSignedOut = false;
    function bingSignInState(doc) {
        const d = doc || (typeof document !== 'undefined' ? document : null);
        if (!d || !d.querySelector) return 'unknown';
        const hidden = function (n) {
            if (!n) return true;
            const attr = function (name) { return n.getAttribute ? String(n.getAttribute(name) || '') : ''; };
            if (attr('aria-hidden') === 'true') return true;
            if (n.hasAttribute && n.hasAttribute('hidden')) return true;
            if (/\bhidden\b/.test(attr('hidden'))) return true;
            if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(attr('style'))) return true;
            const cls = attr('class') || (typeof n.className === 'string' ? n.className : '');
            if (/(^|\s)b_hide(\s|$)/.test(cls)) return true;
            return false;
        };
        const name = d.querySelector('#id_n');
        if (name && !hidden(name) && String(name.textContent || '').trim()) return 'in';
        const signIn = d.querySelector('#id_s');
        if (signIn && !hidden(signIn) && String(signIn.textContent || '').trim()) return 'out';
        const avatar = d.querySelector('#id_a');
        if (avatar) {
            const label = avatar.getAttribute ? String(avatar.getAttribute('aria-label') || '') : '';
            if (/(sign in|iniciar sesión|se connecter|anmelden|entrar|accedi)/i.test(label) && !hidden(avatar)) return 'out';
        }
        const medal = d.querySelector('#rh_rwm, [data-rewards-widget="medallion"]');
        if (medal && medal.getAttribute) {
            const raw = String(medal.getAttribute('data-content') || '').trim();
            if (raw) {
                try {
                    const json = raw.charAt(0) === '{' ? raw : (typeof atob === 'function' ? atob(raw) : '');
                    const obj = json ? JSON.parse(json) : null;
                    if (obj && (obj.isRewardsUser === true || obj.isAccountLogin === true)) return 'in';
                } catch (e) { /* not readable: keep looking */ }
            }
        }
        const link = d.querySelector('a[href*="login.live.com"], a[href*="login.microsoftonline.com"], a[href*="/fd/auth/signin"]');
        if (link && !hidden(link)) return 'out';
        return 'unknown';
    }
    function noteBingSignIn(doc) {
        const st = bingSignInState(doc);
        if (st === 'out') {
            if (!bingSignedOut) { bingSignedOut = true; try { render(); } catch (e) { /* panel not ready */ } }
            return st;
        }
        if (st === 'in') {
            const wasOut = bingSignedOut;
            bingSignedOut = false;
            if (state.paused === 'signin') {
                state.paused = '';
                state.pausedAt = 0;
                state.autoCooldownUntil = 0;
                save();
                try { flashStatus('Bing is signed in. Auto is back on.'); } catch (e) { /* optional */ }
                render();
            } else if (wasOut) {
                try { render(); } catch (e) { /* optional */ }
            }
        }
        return st;
    }
    function openBingSignIn() {
        // The user clicked the button or the menu item: go to Bing sign in in
        // this tab. Bing returns to www.bing.com after login. No new tab.
        try { location.assign(BING_SIGNIN_URL); return true; } catch (e) { /* ignore */ }
        return false;
    }

    // ---- 2.43.0: invisible same-origin search frame ------------------------
    // Bing sends X-Frame-Options: SAMEORIGIN. So a bing.com page can load its
    // own /search pages in a hidden 1x1 iframe. It is a real page load with
    // the signed-in cookies, like a tab. But it opens no tab, takes no focus
    // and never changes the page you are reading. Rewards hosts cannot frame
    // www.bing.com, so they keep the background work tab as the fallback.
    let iframeRun = false;
    let searchFrame = null;
    let frameLoadedAt = 0;
    function canFrameSearch() {
        return isBingHost() && !onRewardsHost() && typeof document !== 'undefined' && !!document.createElement;
    }
    function buildFrameSearchUrl(query) {
        return location.origin + '/search?q=' + encodeURIComponent(query) + '&form=QBLH';
    }
    function ensureSearchFrame() {
        if (searchFrame && searchFrame.isConnected) return searchFrame;
        const f = document.createElement('iframe');
        f.id = 'ra-search-frame';
        f.setAttribute('aria-hidden', 'true');
        f.setAttribute('tabindex', '-1');
        f.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
        f.addEventListener('load', function () { frameLoadedAt = Date.now(); });
        (document.body || document.documentElement).appendChild(f);
        searchFrame = f;
        return f;
    }
    function removeSearchFrame() {
        try { if (searchFrame && searchFrame.parentNode) searchFrame.parentNode.removeChild(searchFrame); } catch (e) { /* already gone */ }
        searchFrame = null;
        frameLoadedAt = 0;
    }
    function frameDoc() {
        try { return searchFrame && searchFrame.contentDocument ? searchFrame.contentDocument : null; } catch (e) { return null; }
    }
    function frameInfo() {
        try {
            const w = searchFrame && searchFrame.contentWindow;
            if (!w) return null;
            const loc = w.location;
            if (!loc || loc.pathname !== '/search') return null;
            const q = new URLSearchParams(loc.search).get('q');
            return q ? { q: q } : null;
        } catch (e) { return null; }
    }
    function endFrameRun() {
        iframeRun = false;
        removeSearchFrame();
        try { sessionStorage.removeItem('ra_frame_runner'); } catch (e) { /* storage blocked */ }
        state.workTab = false;
        state.runner = '';
        state.dailyOnly = false;
        state.dailyOnlyAt = 0;
        state.pending = null;
        state.pendingSince = 0;
        state.nextAt = 0;
        state.workTabPing = 0;
        save();
    }
    function startFrameRun() {
        if (iframeRun || !canFrameSearch()) return false;
        if (!state.running || state.paused) return false;
        iframeRun = true;
        state.workTab = true;
        state.runner = 'frame';
        state.workTabPing = Date.now();
        if (state.pending && !state.pending.credited) { state.pending = null; state.pendingSince = 0; }
        if (!state.nextAt) state.nextAt = Date.now() + 400;
        try { sessionStorage.setItem('ra_frame_runner', String(state.runStartedAt || Date.now())); } catch (e) { /* storage blocked */ }
        save();
        render();
        return true;
    }
    function resumeFrameRun() {
        if (iframeRun || state.workTab || !canFrameSearch()) return false;
        if (!state.running || state.paused) return false;
        let mark = '';
        try { mark = sessionStorage.getItem('ra_frame_runner') || ''; } catch (e) { mark = ''; }
        if (!mark || mark !== String(state.runStartedAt || '')) return false;
        iframeRun = true;
        state.workTab = true;
        if (state.pending && !state.pending.credited) { state.pending = null; state.pendingSince = 0; }
        if (!state.nextAt) state.nextAt = Date.now() + 400;
        save();
        render();
        return true;
    }
    function fallbackToWorkTab() {
        if (!iframeRun) return false;
        iframeRun = false;
        removeSearchFrame();
        try { sessionStorage.removeItem('ra_frame_runner'); } catch (e) { /* storage blocked */ }
        state.workTab = false;
        state.pending = null;
        state.pendingSince = 0;
        state.nextAt = Date.now() + 400;
        save();
        const opened = openWorkTab(true);
        render();
        return opened;
    }

    // ---- 2.58.0: invisible HTTP search runner ------------------------------
    // A search counts when Bing gets the results page request with the signed-in
    // cookies and the page's own report calls: GET /search?q=...&form=QBLH gives
    // the page IG, then POST /rewardsapp/ncheader and /rewardsapp/reportActivity
    // with that IG. GM_xmlhttpRequest sends the cookies and is not blocked by
    // CORS, so the whole search runs with no tab, no frame and no visible page.
    let httpRun = false;
    let httpStep = null;
    // 3.0.5: mobile searches. Bing counts a search as mobile when the request
    // carries a phone user agent (Edge Android here). The 2026 site shares one
    // daily search cap between PC and mobile, so the plan splits the day
    // between both passes and the mobile pass sends the phone user agent.
    const MOBILE_SEARCH_UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0';
    function canHttpSearch() {
        return typeof GM_xmlhttpRequest === 'function';
    }
    function httpSearchUrl(query) {
        return 'https://www.bing.com/search?q=' + encodeURIComponent(query) + '&form=QBLH';
    }
    function searchIgFromHtml(html) {
        const m = String(html || '').match(/\bIG\s*:\s*"([^"]{8,64})"/);
        return m ? m[1] : '';
    }
    function httpPost(url, body, cb, extraHeaders) {
        let done = false;
        const finish = function (ok) { if (done) return; done = true; cb(ok); };
        const headers = { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': '*/*' };
        if (extraHeaders) { for (const k of Object.keys(extraHeaders)) headers[k] = extraHeaders[k]; }
        try {
            GM_xmlhttpRequest({
                method: 'POST', url: url, timeout: 12000,
                headers: headers,
                data: body,
                onload: function (res) { finish(!!res && res.status >= 200 && res.status < 300); },
                onerror: function () { finish(false); },
                ontimeout: function () { finish(false); }
            });
        } catch (e) { finish(false); }
    }
    function httpSearchCredit(query, ig, phase, cb) {
        const base = 'https://www.bing.com';
        const searchUrl = httpSearchUrl(query);
        const extra = phase === 'mobile' ? { 'user-agent': MOBILE_SEARCH_UA } : null;
        let left = 2;
        let ok = true;
        const one = function (good) {
            if (!good) ok = false;
            left -= 1;
            if (left <= 0) cb(ok);
        };
        httpPost(base + '/rewardsapp/ncheader?ver=78994489&IID=SERP.5050&IG=' + encodeURIComponent(ig) + '&ajaxreq=1', 'wb=1', one, extra);
        httpPost(base + '/rewardsapp/reportActivity?IG=' + encodeURIComponent(ig) + '&IID=SERP.5060&q=' + encodeURIComponent(query) + '&form=QBLH&ajaxreq=', 'url=' + encodeURIComponent(searchUrl), one, extra);
    }
    function httpSearchStep(query, phase, cb) {
        let done = false;
        const finish = function (ok) { if (done) return; done = true; cb(ok); };
        const headers = { 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' };
        if (phase === 'mobile') headers['user-agent'] = MOBILE_SEARCH_UA;
        try {
            GM_xmlhttpRequest({
                method: 'GET', url: httpSearchUrl(query), timeout: 15000,
                headers: headers,
                onload: function (res) {
                    if (!res || res.status < 200 || res.status >= 300) { finish(false); return; }
                    const body = String(res.responseText || '');
                    if (typeof suspendTextHit === 'function' && suspendTextHit(body)) { markSuspended('search'); finish(false); return; }
                    if (typeof challengeTextHit === 'function' && challengeTextHit(body)) { stopForChallenge(); finish(false); return; }
                    const ig = searchIgFromHtml(body);
                    if (!ig) { finish(false); return; }
                    httpSearchCredit(query, ig, phase, finish);
                },
                onerror: function () { finish(false); },
                ontimeout: function () { finish(false); }
            });
        } catch (e) { finish(false); }
    }
    function startHttpRun() {
        if (httpRun || !canHttpSearch()) return false;
        if (!state.running || state.paused) return false;
        httpRun = true;
        httpStep = null;
        state.workTab = true;
        state.runner = 'http';
        state.workTabPing = Date.now();
        if (state.pending && !state.pending.credited) { state.pending = null; state.pendingSince = 0; }
        if (!state.nextAt) state.nextAt = Date.now() + 400;
        save();
        render();
        return true;
    }
    function endHttpRun() {
        httpRun = false;
        httpStep = null;
        state.workTab = false;
        state.runner = '';
        state.dailyOnly = false;
        state.dailyOnlyAt = 0;
        state.pending = null;
        state.pendingSince = 0;
        state.nextAt = 0;
        state.workTabPing = 0;
        save();
    }
    function resumeHttpRun() {
        if (httpRun || !canHttpSearch()) return false;
        if (!state.running || state.paused) return false;
        if (state.runner !== 'http') return false;
        httpRun = true;
        httpStep = null;
        state.workTab = true;
        if (state.pending && !state.pending.credited) { state.pending = null; state.pendingSince = 0; }
        if (!state.nextAt) state.nextAt = Date.now() + 400;
        save();
        render();
        return true;
    }
    // The HTTP runner failed twice (blocked request, no IG): fall back to the
    // hidden frame on a Bing page or to the background work tab on Rewards.
    function fallbackFromHttp() {
        if (!httpRun) return false;
        httpRun = false;
        httpStep = null;
        state.pending = null;
        state.pendingSince = 0;
        state.nextAt = Date.now() + 400;
        if (canFrameSearch()) {
            state.runner = 'frame';
            save();
            const ok = startFrameRun();
            render();
            return ok;
        }
        state.workTab = false;
        state.runner = 'tab';
        save();
        const opened = openWorkTab(true);
        render();
        return opened;
    }
    function tickHttp(now) {
        pull();
        if (!httpRun || !state.running || state.paused) {
            if (httpRun) endHttpRun();
            render();
            return;
        }
        if (state.breakUntil && now < state.breakUntil) {
            if (state.nextAt !== state.breakUntil) { state.nextAt = state.breakUntil; save(); }
        } else if (state.nextAt && now >= state.nextAt && (!state.pending || now >= (state.pending.deadlineAt || 0))) {
            startNextSearch();
        } else if (!state.nextAt && !state.pending) {
            state.nextAt = now + 300;
            save();
        }
        render();
    }
    function watchdogHttp() {
        const now = Date.now();
        if (state.breakUntil && now < state.breakUntil) {
            if (!state.nextAt || state.nextAt !== state.breakUntil) { state.nextAt = state.breakUntil; save(); }
            return;
        }
        const p = state.pending;
        if (p && !p.credited) {
            const since = p.at || now;
            if (now - since > (p.deadlineAt ? Math.max(STEP_TIMEOUT_MS, p.deadlineAt - since) : STEP_TIMEOUT_MS) + 1500) {
                state.failStreak = (state.failStreak || 0) + 1;
                state.pending = null;
                state.pendingSince = 0;
                state.lastRecovered = 'http retry #' + state.failStreak + ' at ' + formatTime(now);
                const backoff = Math.min(20000, 1000 * Math.pow(2, Math.min(5, state.failStreak - 1)));
                state.nextAt = now + backoff;
                save();
                render();
                if (state.failStreak >= 2) fallbackFromHttp();
                return;
            }
        }
        if (!state.pending) {
            if (!state.nextAt) { state.nextAt = now + 250; save(); }
            else if (now >= state.nextAt) startNextSearch();
        }
    }

    // ---- dedicated work tab ------------------------------------------------
    // Every search runs inside ONE extra tab opened next to the Bing dashboard.
    // The dashboard tab only hosts the panel and the state; the work tab runs
    // the loop and is reused for the whole run, so no tab is ever spawned again.
    // 2.25.0: the work tab is opened as a BACKGROUND tab (GM_openInTab with
    // active:false, loadInBackground) so nothing visible ever pops up and the
    // dashboard keeps focus. The tab remembers its name across every navigation
    // of the run, so even if the dashboard tab is closed or reloaded, the next
    // page of the run still knows it is the work tab and keeps going.
    function workTabActive() {
        return !!state.workTab;
    }
    function openBackgroundTab(url) {
        state.workTabPing = Date.now();
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', state.workTabPing); } catch (e) { /* storage blocked */ }
        // Reuse the ONE work tab: keep the handle GM_openInTab returns and
        // close it on stop/finish so the next run opens the same slot again
        // instead of stacking tabs.
        let opened = false;
        if (workTabHandle && typeof workTabHandle.close === 'function') {
            try { workTabHandle.close(); } catch (e) { /* already closed */ }
            workTabHandle = null;
        }
        // 2.25.0: ZERO visible windows. The hidden worker is a BACKGROUND tab
        // (GM_openInTab with active:false + loadInBackground): no popup window,
        // no focus change, nothing covering the screen. 2.43.0: the off-screen
        // window.open popup fallback is gone. A manager without GM_openInTab
        // does not open a window. 3.0.3: GM_openInTab is the one way in every
        // browser (Tampermonkey and Violentmonkey on Chrome, Edge, Firefox,
        // Brave, Opera and Safari); the old Chrome-only tabs API call is gone
        // because only an extension page has it, never a userscript.
        if (typeof GM_openInTab === 'function') {
            try {
                workTabHandle = GM_openInTab(url, { active: false, insert: true, setParent: true, loadInBackground: true }) || null;
                opened = true;
            } catch (e) { opened = false; workTabHandle = null; }
        }
        return opened;
    }
    function openWorkTab(forceTab, targetUrl) {
        const url = 'https://www.bing.com/?ra=work';
        // 3.0.8: Edge cannot run the script on the rewards page: never open a
        // rewards work tab there (the Bing tab does the tasks with the API).
        if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost() && targetUrl && /rewards\.(bing|microsoft)\.com/i.test(String(targetUrl))) return false;
        // 2.43.0: on a Bing page, run the search loop in the hidden frame
        // instead of a tab. Daily set workers and Rewards tabs (which cannot
        // frame www.bing.com) still use the background work tab.
        if (!forceTab && state.running && !state.dailyOnly && canFrameSearch() && !iframeRun) {
            return startFrameRun();
        }
        const opened = openBackgroundTab(targetUrl || url);
        return opened;
    }
    let workTabHandle = null;
    function closeWorkTab() {
        if (workTabHandle && typeof workTabHandle.close === 'function') {
            try { workTabHandle.close(); } catch (e) { /* already closed */ }
        }
        workTabHandle = null;
        state.workTabPing = 0;
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', 0); } catch (e) { /* storage blocked */ }
    }
    // 2.17.0: the hidden worker must never linger. When the run finishes, the
    // Daily set finishes, the run stops or pauses, the worker kills every timer
    // and closes its own window; the dashboard also closes the handle it holds
    // (BroadcastChannel 'closed' + closeRequested flag) so even a background
    // tab opened by GM_openInTab goes away instead of staying on Bing.
    let workerShut = false;
    let wdOpenTimer = null;
    let autoTimer = null;
    function clearEngineTimers() {
        activityToken += 1;
        try { if (timer) clearInterval(timer); } catch (e) { /* ignore */ }
        timer = null;
        try { if (wdTimer) clearInterval(wdTimer); } catch (e) { /* ignore */ }
        wdTimer = null;
        try { if (statsTimer) clearInterval(statsTimer); } catch (e) { /* ignore */ }
        statsTimer = null;
        try { if (wdOpenTimer) clearInterval(wdOpenTimer); } catch (e) { /* ignore */ }
        wdOpenTimer = null;
        try { if (autoTimer) clearInterval(autoTimer); } catch (e) { /* ignore */ }
        autoTimer = null;
    }
    function shutdownWorker() {
        // 2.58.0: the HTTP runner lives in your own tab too: it only clears
        // the run flags, no window.close().
        if (typeof httpRun !== 'undefined' && httpRun) {
            if (typeof endHttpRun === 'function') endHttpRun();
            return;
        }
        // 2.43.0: the frame runner lives in your own tab. It must never call
        // window.close() or go to about:blank. It only drops the frame and
        // clears the run flags.
        if (typeof iframeRun !== 'undefined' && iframeRun) {
            if (typeof endFrameRun === 'function') endFrameRun();
            state.workTab = false;
            state.dailyOnly = false;
            state.dailyOnlyAt = 0;
            state.pending = null;
            state.pendingSince = 0;
            state.nextAt = 0;
            state.workTabPing = 0;
            save();
            return;
        }
        if (workerShut) return;
        workerShut = true;
        clearEngineTimers();
        state.workTab = false;
        state.dailyOnly = false;
        state.dailyOnlyAt = 0;
        state.pending = null;
        state.pendingSince = 0;
        state.nextAt = 0;
        state.workTabPing = 0;
        state.closeRequested = Date.now();
        save();
        try { if (typeof BroadcastChannel === 'function') { const bc = new BroadcastChannel('rewards-automator'); bc.postMessage({ type: 'closed', at: state.closeRequested }); bc.close(); } } catch (e) { /* no channel */ }
        // 2.63.0: only a hidden worker tab the script opened closes or blanks
        // itself. A tab the user is looking at (or a normal tab that kept the
        // old work marks) never changes its location: it drops the marks and
        // stays where it is.
        const hiddenWorker = (typeof isWorkTab === 'function' ? isWorkTab() : false) && typeof document !== 'undefined' && document.hidden === true;
        if (typeof clearWorkMarks === 'function') clearWorkMarks();
        if (!hiddenWorker) return;
        try { window.close(); } catch (e) { /* the browser closes it */ }
        // If the browser refused window.close() (a background tab opened by the
        // userscript manager), blank the page so no Bing document, timer or
        // listener stays alive, and let the dashboard close the handle.
        setTimeout(function () {
            try { if (!window.closed && typeof document !== 'undefined' && document.hidden === true) location.replace('about:blank'); } catch (e) { /* closing anyway */ }
        }, 350);
    }
    // 2.63.0: drop the work tab marks of this tab. window.name and
    // sessionStorage survive navigations, so a tab that was a worker in the
    // past kept them forever and was adopted again on the next page load.
    function clearWorkMarks() {
        try { if (typeof window !== 'undefined' && window.name === WORK_NAME) window.name = ''; } catch (e) { /* blocked */ }
        try { if (typeof sessionStorage !== 'undefined') { sessionStorage.removeItem('ra_work'); sessionStorage.removeItem('ra_frame_runner'); } } catch (e) { /* blocked */ }
    }
    function adoptWorkTab() {
        if (!isWorkTab()) return;
        // Never throw the run away when the page simply reloaded: read the shared
        // state first (the pending search, its deadline and the progress live
        // there) and only reset when there is no trace of a run.
        pull();
        // 2.63.0: a tab that was a worker in the past keeps window.name and
        // sessionStorage. With no run open it is a normal tab now: drop the
        // marks and never treat it as a hidden worker (no about:blank).
        if (!state.running && !state.dailyOnly) { clearWorkMarks(); return; }
        // 2.54.0: keep the work tab name across navigations (window.name survives
        // same-tab navigation even when the URL loses ?ra=work).
        try { window.name = WORK_NAME; } catch (e) { /* blocked */ }
        // 2.9.0: remember this tab in sessionStorage. Every navigation inside the
        // tab keeps the key, so the work tab stays the work tab even when the
        // URL loses ?ra=work (search pages, activity pages, redirects).
        try { sessionStorage.setItem('ra_work', '1'); } catch (e) { /* storage blocked */ }
        state.workTab = true;
        const ping = state.workTabPing || 0;
        // 2.15.0: a daily-only worker (hidden popup doing the Daily set) is not
        // a search run; it keeps running=false so the dashboard shows no run.
        if (!state.dailyOnly) state.running = !!(state.running || ping);
        // If this page is the results page of the pending search, keep the
        // pending search: the tick will credit it and move on. If this is the
        // start page (?ra=work) or any non-search page, the pending search (if
        // any) stays so the watchdog can retry it once it is overdue.
        if (!searchInfo() && !state.pending) state.nextAt = Date.now() + 600;
        if (!state.nextAt) state.nextAt = Date.now() + 600;
        save();
        render();
    }
    function tickPing() {
        // 2.17.0: a paused or shut-down worker never pings again (no ghost ping
        // keeping the dashboard thinking a hidden window is still alive).
        // 2.23.0: a daily-only worker (Daily set in the hidden popup) also pings,
        // so the dashboard never thinks it died after 90 s and opens a second popup.
        if ((!state.running && !state.dailyOnly) || state.paused || workerShut) return;
        const now = Date.now();
        if (!state.workTabPing || now - state.workTabPing > 10000) {
            state.workTabPing = now;
            try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', now); } catch (e) { /* storage blocked */ }
            try { if (typeof window.BroadcastChannel === 'function') { const bc = new BroadcastChannel('rewards-automator'); bc.postMessage({ type: 'ping', at: now }); bc.close(); } } catch (e) { /* no channel */ }
        }
    }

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

    // 2.52.0: long-tail human delay: most waits are short, some are long, all
    // stay inside the Min/Max range.
    function delayForNext() {
        const span = Math.max(0, state.maxMs - state.minMs);
        const u = Math.random();
        const skew = u < 0.8 ? (u / 0.8) * 0.6 : 0.6 + ((u - 0.8) / 0.2) * 0.4;
        return Math.round(state.minMs + skew * span);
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
        notify('Rewards Automator', 'Run finished: ' + totalDone() + '/' + totalPlanned() + ' searches.');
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
        return randInt(BREAK_MIN_MS, BREAK_MAX_MS);
    }
    // 3.0.9: searches credited today, across runs. Safe mode stops at 30.
    function daySearches() {
        const d = state.daySearches;
        if (!d || d.day !== dailyDayKey()) return 0;
        return Math.max(0, Number(d.n) || 0);
    }
    function daySearchesLeft() {
        return Math.max(0, SAFE_SEARCHES_PER_DAY - daySearches());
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
        if (nextDelay > 0 && done % BREAK_EVERY === 0) {
            state.breakUntil = 0; // consumed by this step
            state.nextAt = now + Math.max(delayForNext(), nextDelay);
        } else {
            state.nextAt = now + delayForNext();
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

    // ---- Daily set ----------------------------------------------------------
    // The dashboard lists a few small cards (Daily poll, Warpspeed quiz, Upcoming
    // sporting events and whatever else is present that day), each worth points.
    // 2.9.0: the work tab opens the dashboard, clicks one card, waits a human
    // dwell, goes back to the dashboard in the SAME tab and repeats. A card is
    // marked done after its click and dwell even when it credits nothing, so a
    // broken or already claimed activity never stalls the run.
    // Pure: one card text -> { id, title, points } or null.
    function dailySetTitleOf(text) {
        let t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
        if (!t || t.length > 140) return null;
        // 2.89.1: the dashboard card text glues the points badge and the
        // status word ("...legendary.10Completed"): split them.
        t = t.replace(/(\d)\s*(?:completed|done|pending)$/i, '$1');
        // 2.51.0: the 2026-11 cards and goal rows end with a status word
        // ("Wrapped quiz 30 pts pending", "Warpspeed quiz 3 answers 30 pts
        // done"). Drop it before reading the title and the points.
        const bare = t.replace(/\s+(?:pending|done|completed|complete|to do|available|in progress|not started|locked)$/i, '').replace(/\s+\d{1,2}\s+answers?\b/i, '').trim();
        if (bare) t = bare;
        const m = t.match(/^(.*?)(?:\s*[·•|]\s*)?\+?\s*(\d{1,4})\s*(?:pts?|points?|puntos?)?$/i);
        let title = (m ? m[1] : '').trim();
        const points = m ? parseInt(m[2], 10) : null;
        const known = /(daily poll|warpspeed quiz|upcoming sporting events|wrapped quiz|test your smarts|this or that|conjunto diario|set diario|encuesta diaria)/i.test(t);
        if (!known && !(m && points)) return null;
        if (!title) title = t.replace(/\+?\s*\d{1,4}\s*(?:pts?|points?|puntos?)/i, '').trim() || t;
        if (!known) {
            if (title.length < 4 || !/[a-z]{3,}/i.test(title)) return null;
        }
        title = title.replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, '').slice(0, 60);
        const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        if (!id) return null;
        return { id: id, title: title, points: points };
    }
    function inDailySetBox(node) {
        let cur = node;
        for (let depth = 0; cur && cur !== document.body && depth < 8; depth += 1) {
            const cls = typeof cur.className === 'string' ? cur.className : '';
            const idc = ((cur.id || '') + ' ' + cls + ' ' + (cur.getAttribute ? cur.getAttribute('aria-label') || '' : '')).toLowerCase();
            if (/dailyset|daily-set|daily_set|daily-set-container/.test(idc)) return true;
            let head = null;
            try { head = cur.querySelector ? cur.querySelector('h1, h2, h3, h4, [role="heading"]') : null; } catch (e) { head = null; }
            if (head && /(daily set|conjunto diario|set diario)/i.test(head.textContent || '')) return true;
            cur = cur.parentElement;
        }
        return false;
    }
    function dailySetSlug(text) {
        return String(text == null ? '' : text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    }
    // 2.30.0: the 2026-12 card text is "Title Description +10" glued together
    // ("Whisunday Islands AzureSail between pristine beaches +10"). The title is
    // the first short text block of the card; when there is none the full text
    // is used as before.
    function dailySetCardTitle(node, fullText) {
        const full = String(fullText || '').replace(/\s+/g, ' ').trim();
        try {
            const kids = node && node.querySelectorAll ? node.querySelectorAll('p, h3, h4, strong, [class*="title" i], [class*="Title"]') : [];
            for (let i = 0; i < kids.length && i < 24; i += 1) {
                const t = String(kids[i].textContent || '').replace(/\s+/g, ' ').trim();
                if (t.length < 4 || t.length > 60 || !/[a-z]{2,}/i.test(t)) continue;
                if (/^[+·•|]?\s*\d{1,4}\s*(?:pts?|points?|puntos?)$/i.test(t)) continue;
                if (!full || t === full || t.length >= full.length) continue;
                if (full.indexOf(t) < 0) continue;
                return t.replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, '').slice(0, 60);
            }
        } catch (e) { /* page mid-render */ }
        return '';
    }
    // 2026-09 layout: section#dailyset > div.react-aria-Disclosure holds one link
    // per card (a[data-rac][href]); the section starts collapsed.
    function dailySetCardsFromLinks(doc) {
        const out = [];
        const seen = {};
        let links = [];
        // 2.32.0: real containers seen in the wild: section#dailyset (2026-09 layout),
        // #daily_set_card (newer dashboard), any id with daily_set / dailySet.
        try { links = doc.querySelectorAll('section#dailyset a[href], #dailyset a[href], #daily_set_card a[href], [id*="daily_set" i] a[href], [id*="dailySet" i] a[href]'); } catch (e) { links = []; }
        for (let i = 0; i < links.length && out.length < 12; i += 1) {
            const a = links[i];
            if (a.closest && a.closest('#ra-host')) continue;
            let title = '';
            try {
                const t = a.querySelector('p[class*="line-clamp"], p[class*="text-body1Strong"], p[class*="text-body2"]') || a.querySelector('p');
                title = String((t && t.textContent) || '').replace(/\s+/g, ' ').trim();
            } catch (e) { title = ''; }
            if (!title) {
                const info = dailySetTitleOf(String(a.textContent || '').replace(/\s+/g, ' ').trim());
                title = info ? info.title : '';
            }
            if (!title || title.length > 90) continue;
            const id = dailySetSlug(title);
            if (!id || seen[id]) continue;
            let points = null;
            try {
                // 2.82.0: the 2026 dashboard badge is "text-metadata" ("10").
                const badge = a.querySelector('[class*="text-caption1Stronger"], [class*="caption1"], [class*="text-metadata"]');
                const badgeTxt = String((badge && badge.textContent) || '').replace(/\s+/g, ' ').trim();
                const allTxt = String(a.textContent || '').replace(/\s+/g, ' ').trim();
                // 2.54.0: only a real points number. "3 answers" or "2 min" is not points.
                const pm = allTxt.match(/(\d{1,4})\s*(?:pts?|points?|puntos?)\b/i) || badgeTxt.match(/(\d{1,4})\s*(?:pts?|points?|puntos?)\b/i);
                const bm = badgeTxt.match(/^\+?\s*(\d{1,4})$/);
                if (pm) points = parseInt(pm[1], 10);
                else if (bm) points = parseInt(bm[1], 10);
            } catch (e) { points = null; }
            let href = '';
            try { href = a.getAttribute('href') || ''; } catch (e) { href = ''; }
            if (!href) continue;
            // 2.81.0: the dashboard card says "Completed" when the card is done.
            let done = false;
            try { done = /(?:^|[^a-z])(?:completed|done)(?:[^a-z]|$)/i.test(String(a.textContent || '')) || /[\u2713\u2714]/.test(String(a.textContent || '')); } catch (e) { done = false; }
            seen[id] = true;
            out.push({ id: id, title: title.slice(0, 60), points: points, href: href, done: done, node: a });
        }
        // 2.51.0: the 2026-11 /earn page has no section#dailyset. Its Daily set
        // cards are plain links with an offerid or /earn/ href; accept only the
        // ones inside a Daily set box or with a known Daily set title.
        let extra = [];
        try { extra = doc.querySelectorAll('a[href*="offerid="], a[href*="/earn/"], a[href*="rnoreward=1"], a[href*="promotional"]'); } catch (e) { extra = []; }
        for (let i = 0; i < extra.length && out.length < 12; i += 1) {
            const a = extra[i];
            if (a.closest && a.closest('#ra-host')) continue;
            // 2.58.0: Keep earning, Quests, Explore, Level up and Streaks cards
            // are not Daily set cards (on /earn they can share quiz names).
            if (a.closest && a.closest('#moreactivities, #quests, #exploreonbing, #levelup, #streaks, #microsoft')) continue;
            const text = String(a.textContent || '').replace(/\s+/g, ' ').trim();
            const info = dailySetTitleOf(text);
            if (!info) continue;
            const known = /(daily poll|warpspeed quiz|upcoming sporting events|wrapped quiz|test your smarts|holiday movie night|movie night|this or that|conjunto diario|set diario|encuesta diaria)/i.test(text);
            if (!known && !inDailySetBox(a)) continue;
            if (seen[info.id]) continue;
            let href = '';
            try { href = a.getAttribute('href') || ''; } catch (e) { href = ''; }
            if (!href) continue;
            // 2.89.1: the same card link can match twice: the dashboard card
            // href has rnoreward=1 and its text glues "10Completed" with no
            // space, so the title id differs. One link is one card.
            if (out.some(function (c) { return c && c.href === href; })) continue;
            const done = /(?:^|[^a-z])(?:completed|done)(?:[^a-z]|$)/i.test(text) || /[\u2713\u2714]/.test(text);
            seen[info.id] = true;
            out.push({ id: info.id, title: info.title.slice(0, 60), points: info.points, href: href, done: done, node: a });
        }
        return out;
    }
    // Progress ring of the Daily set section (aria-valuenow / aria-valuemax), null
    // when the page has no such progress bar.
    function dailySetProgress(doc) {
        const d = doc || document;
        try {
            const bars = d.querySelectorAll('section#dailyset [role="progressbar"], #dailyset [role="progressbar"]');
            for (let i = 0; i < bars.length && i < 6; i += 1) {
                const now = toInt(bars[i].getAttribute('aria-valuenow'));
                const max = toInt(bars[i].getAttribute('aria-valuemax'));
                if (now != null && max != null && max > 0) return { done: now, max: max };
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    // 2.30.0: live progress straight from the dashboard text ("Daily set 0/3")
    // or its progress ring. null when the page does not show it.
    // 2.32.0: a Daily set is always several cards (2-9). A source that says
    // "0/1" is a summary counter (the 2026-12 API counter or a one-item ring),
    // not the number of cards: it is ignored, and the cards on the page widen
    // the total. The panel no longer shows "Daily set 0/1".
    function dailySetCount(doc) {
        const d = doc || document;
        // 2.34.0: completed flags straight from the dashboard payload win.
        const fromRsc = (typeof rscDailyCount === 'function') ? rscDailyCount(Date.now()) : null;
        if (fromRsc) return fromRsc;
        let out = null;
        const prog = dailySetProgress(d);
        if (prog && prog.max >= 2 && prog.done >= 0 && prog.done <= prog.max && prog.max <= 9) out = { done: prog.done, max: prog.max };
        if (!out) {
            try {
                const txt = String((d.body && (d.body.innerText || d.body.textContent)) || '').replace(/\u00a0/g, ' ');
                const m = txt.match(/daily set[^\d\n]{0,24}(\d{1,2})\s*\/\s*(\d{1,2})/i) || txt.match(/conjunto diario[^\d\n]{0,24}(\d{1,2})\s*\/\s*(\d{1,2})/i);
                if (m) {
                    const done = parseInt(m[1], 10);
                    const max = parseInt(m[2], 10);
                    if (max >= 2 && max <= 9 && done >= 0 && done <= max) out = { done: done, max: max };
                }
            } catch (e) { /* page mid-render */ }
        }
        if (!out) {
            // 2.30.0: same-origin API counters (getuserinfo -> counters.dailySet),
            // accepted when fresh (under 30 s) and only when they describe a real
            // multi-card set (max 2..9).
            try {
                if (typeof stats === 'object' && stats && stats.at && Date.now() - stats.at < 30000 && stats.dailySetDone != null && stats.dailySetMax != null && stats.dailySetLocal !== true) {
                    const dn = Number(stats.dailySetDone);
                    const mx = Number(stats.dailySetMax);
                    if (mx >= 2 && mx <= 9 && dn >= 0 && dn <= mx) out = { done: dn, max: mx };
                }
            } catch (e) { /* stats not ready */ }
        }
        // The cards on the page are the truth for the total.
        try {
            if (out) {
                const cards = dailySetCollect(d);
                if (cards.length > out.max) { out.max = cards.length; if (out.done > out.max) out.done = out.max; }
            }
        } catch (e) { /* page mid-render */ }
        return out;
    }
    // 2.34.0: the 2026-12 dashboard credits a Daily set card inside its own card
    // component: the click handler calls the Next.js server action
    // `reportActivity(card.hash, 11, { offerid, timezoneOffset })` and only then
    // opens the card. Opening the card URL alone credits nothing (verified live:
    // quiz, poll and explore stayed 0/3 until the action ran). The dashboard RSC
    // payload carries every card's real state and hash:
    //   "offerId":"Gamification_DailySet_...","hash":"<64 hex>","isCompleted":false
    // So the script reads that payload, calls the same action for every
    // incomplete card (same origin, same session, one fetch each) and re-reads
    // the payload to verify the completion.
    let rscDaily = null;   // { at, day, items: [{ offerId, hash, isCompleted }] }
    let rscTriedAt = 0;
    // 2.47.0: Next.js server action ids change on every build. Keep the id with
    // the build id and get a new id when the build changes or the server says
    // the action is gone. Old stored values (a plain id string) still load.
    const REPORT_ACTION_KEY = 'ra_reportAction_v1';
    let reportActionMem = null;   // { id, build, at }
    let reportActionStale = false;
    // 2.60.0: true when the server answered the action with a real false (not
    // a stale action id, not a network error): the step is a visit task.
    let reportActionAnswered = false;
    // 2.51.0: the 2026-11 dashboard lists the day's cards in "dailySetItems"
    // (the API shape uses "dailySetPromotions"). Read those arrays first: they
    // carry every card (quizzes, polls, Explore, Wrapped quiz, Test your
    // smarts, ...) with its real offerId, hash, title, points and state. The
    // old "Gamification_DailySet_*" regex stays as the fallback.
    function parseDailySetRsc(html) {
        const out = [];
        const seen = {};
        const raw = (typeof flightText === 'function' ? flightText(html) : '') || String(html == null ? '' : html);
        const text = raw.replace(/\\"/g, '"');
        const add = function (obj) {
            if (!obj || typeof obj !== 'object') return;
            const offerId = String(obj.offerId || obj.offerid || '').trim();
            const hash = String(obj.hash || '').trim();
            if (!offerId || !hash || seen[offerId]) return;
            seen[offerId] = true;
            out.push({
                offerId: offerId,
                hash: hash,
                isCompleted: obj.isCompleted === true || obj.complete === true,
                title: String(obj.title || obj.name || '').slice(0, 80),
                points: Number(obj.points != null ? obj.points : (obj.pointProgressMax != null ? obj.pointProgressMax : 0)) || 0
            });
        };
        const grab = function (marker) {
            const idx = text.indexOf(marker);
            if (idx < 0) return null;
            let start = idx + marker.length;
            while (start < text.length && /\s/.test(text[start])) start += 1;
            const open = text[start];
            if (open !== '[' && open !== '{') return null;
            const close = open === '[' ? ']' : '}';
            let depth = 0; let inStr = false; let esc = false;
            for (let i = start; i < text.length && i < start + 300000; i += 1) {
                const ch = text[i];
                if (esc) { esc = false; continue; }
                if (inStr && ch === '\\') { esc = true; continue; }
                if (ch === '"') { inStr = !inStr; continue; }
                if (inStr) continue;
                if (ch === open) depth += 1;
                else if (ch === close) { depth -= 1; if (depth === 0) { try { return JSON.parse(text.slice(start, i + 1).replace(/"\$undefined"/g, 'null')); } catch (e) { return null; } } }
            }
            return null;
        };
        const walk = function (v, depth) {
            if (!v || depth > 4) return;
            if (Array.isArray(v)) { v.forEach(function (x) { walk(x, depth + 1); }); return; }
            if (typeof v === 'object') {
                if (v.offerId || v.offerid) add(v);
                Object.keys(v).forEach(function (k) { if (v[k] && typeof v[k] === 'object') walk(v[k], depth + 1); });
            }
        };
        walk(grab('"dailySetItems":'), 0);
        walk(grab('"dailySetPromotions":'), 0);
        const re = /"offerId":"(Gamification_DailySet_[^"]+)","hash":"([0-9a-f]{16,64})","isCompleted":(true|false)/g;
        let m;
        while ((m = re.exec(text)) && out.length < 12) {
            if (seen[m[1]]) continue;
            seen[m[1]] = true;
            out.push({ offerId: m[1], hash: m[2], isCompleted: m[3] === 'true' });
        }
        return out;
    }
    // 2.51.0: read the Next.js server action answer. The action returns a
    // boolean (true = credited). RSC answers are lines "id:value"; the root
    // record 0 points at the action result with "$@id" or "$id".
    function serverActionResult(text) {
        const raw = String(text == null ? '' : text);
        const inspect = function (v) {
            if (typeof v === 'boolean') return v;
            if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
            if (v.error || v.success === false || v.ok === false) return false;
            return v.success === true || v.ok === true ? true : null;
        };
        try {
            const direct = inspect(JSON.parse(raw));
            if (direct !== null) return direct;
        } catch (e) { /* RSC lines */ }
        const records = {};
        raw.split(/\r?\n/).forEach(function (line) {
            const m = line.match(/^([a-f0-9]+):(.*)$/i);
            if (!m) return;
            try { records[m[1]] = m[2].charAt(0) === 'E' ? { error: true } : JSON.parse(m[2]); } catch (e) { /* skip */ }
        });
        let value = records['0'] && typeof records['0'] === 'object' ? records['0'].a : records['0'];
        if (value === undefined) {
            // Simple answers ("1:true") with no root record.
            const keys = Object.keys(records);
            for (let i = 0; i < keys.length; i += 1) {
                const v = inspect(records[keys[i]]);
                if (v !== null) return v;
            }
            return null;
        }
        for (let depth = 0; depth < 6; depth += 1) {
            const ref = typeof value === 'string' && value.match(/^\$@?([a-f0-9]+)$/i);
            if (!ref) return inspect(value);
            value = records[ref[1]];
        }
        return null;
    }
    function reportActionFromChunks(texts) {
        const list = Array.isArray(texts) ? texts : [];
        const HEX = '[a-f0-9]{40,64}';
        const callRe = new RegExp('(?:create|register)ServerReference\\s*\\)?\\s*\\(\\s*(?:"(' + HEX + ')"|[^,]{1,80},\\s*"(' + HEX + ')")([\\s\\S]{0,800}?)\\)', 'g');
        const nearRe = new RegExp('(' + HEX + ')[^\\n]{0,300}reportActivity|reportActivity[^\\n]{0,300}?(' + HEX + ')');
        for (let i = 0; i < list.length; i += 1) {
            const text = String(list[i] || '');
            callRe.lastIndex = 0;
            let m;
            while ((m = callRe.exec(text))) {
                const id = m[1] || m[2];
                if (id && /\breportActivity\b/.test(m[3] || '')) return id;
            }
            const m2 = text.match(nearRe);
            if (m2) return m2[1] || m2[2] || '';
        }
        return '';
    }
    function actionStaleResponse(status, text) {
        const t = String(text || '');
        return status === 404 || /failed to find server action|server reference id did not match/i.test(t);
    }
    function rscDailyCount(now) {
        if (!rscDaily || !Array.isArray(rscDaily.items) || rscDaily.items.length < 2) return null;
        const t = now == null ? Date.now() : now;
        if (t - rscDaily.at > 90000) return null;
        if (rscDaily.day && rscDaily.day !== dailyDayKey(t)) return null;
        let done = 0;
        rscDaily.items.forEach(function (it) { if (it && it.isCompleted) done += 1; });
        return { done: done, max: rscDaily.items.length };
    }
    // 2.38.0: after the Bing day moves, a dashboard tab that stayed open still
    // has yesterday's cards mounted, and the server (or a cached edge copy) can
    // still answer with yesterday's offers. Crediting or marking those would
    // put yesterday's 3/3 on the new day (seen in the 2.36.0 rollover check:
    // the payload re-marked the old cards done). rolloverDailySet keeps the
    // offerIds of the last payload; while a payload carries exactly that set,
    // the pass ignores it, and the dashboard tab reloads once per Bing day so
    // the new cards mount. A payload with at least one new offerId is accepted
    // and becomes the remembered set.
    const OFFER_IDS_KEY = 'ra_offerIds_v1';
    const ROLLOVER_RELOAD_KEY = 'ra_rollover_reload_v1';
    let staleOfferIds = [];
    let staleOfferDay = '';
    function readOfferIds() {
        try {
            if (typeof GM_getValue !== 'function') return null;
            const raw = GM_getValue(OFFER_IDS_KEY, '');
            const v = JSON.parse(String(raw || 'null'));
            if (v && typeof v.day === 'string' && Array.isArray(v.ids) && v.ids.length >= 2) return v;
        } catch (e) { /* optional */ }
        return null;
    }
    // On a freshly reloaded page the in-memory list is empty: seed it from the
    // stored set when that set belongs to an older Bing day.
    function syncStaleOffers(now) {
        const day = dailyDayKey(now);
        const prev = readOfferIds();
        if (prev && prev.day !== day) {
            staleOfferIds = prev.ids.map(String);
            staleOfferDay = day;
            return true;
        }
        return false;
    }
    function rscPayloadStale(items, now) {
        if (!Array.isArray(items) || items.length < 2 || !staleOfferIds.length) return false;
        const day = dailyDayKey(now);
        if (staleOfferDay && staleOfferDay !== day) { staleOfferIds = []; return false; }
        const ids = items.map(function (it) { return String((it && it.offerId) || ''); });
        if (ids.some(function (id) { return !id; })) return false;
        return ids.every(function (id) { return staleOfferIds.indexOf(id) >= 0; });
    }
    function rememberOfferIds(items, now) {
        if (!Array.isArray(items) || items.length < 2) return;
        const ids = items.map(function (it) { return String((it && it.offerId) || ''); }).filter(Boolean);
        if (ids.length < 2) return;
        const day = dailyDayKey(now);
        staleOfferIds = [];
        staleOfferDay = '';
        try { if (typeof GM_setValue === 'function') GM_setValue(OFFER_IDS_KEY, JSON.stringify({ day: day, ids: ids })); } catch (e) { /* optional */ }
    }
    // Reload the dashboard tab once per Bing day after a rollover, so the new
    // cards mount. The day is stored so a reload loop is impossible even when
    // the tab keeps running the same script copy.
    function rolloverReload(win, now) {
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.document || !onDashboardPage(w.document)) return false;
        const day = dailyDayKey(now);
        let done = '';
        try { if (typeof GM_getValue === 'function') done = String(GM_getValue(ROLLOVER_RELOAD_KEY, '') || ''); } catch (e) { done = ''; }
        if (!done) { try { if (w.sessionStorage) done = String(w.sessionStorage.getItem(ROLLOVER_RELOAD_KEY) || ''); } catch (e) { /* ignore */ } }
        if (done === day) return false;
        try { if (typeof GM_setValue === 'function') GM_setValue(ROLLOVER_RELOAD_KEY, day); } catch (e) { /* optional */ }
        try { if (w.sessionStorage) w.sessionStorage.setItem(ROLLOVER_RELOAD_KEY, day); } catch (e) { /* ignore */ }
        try {
            if (w.location && typeof w.location.reload === 'function') { w.location.reload(); return true; }
        } catch (e2) { /* ignore */ }
        return false;
    }
    function readReportActionCache() {
        try {
            if (typeof GM_getValue !== 'function') return null;
            const raw = String(GM_getValue(REPORT_ACTION_KEY, '') || '');
            if (!raw) return null;
            try {
                const v = JSON.parse(raw);
                if (v && typeof v === 'object' && v.id) return { id: String(v.id), build: String(v.build || ''), at: Number(v.at) || 0 };
                if (typeof v === 'string' && v) return { id: v, build: '', at: 0 };
            } catch (e) { /* old plain id string */ }
            if (/^[0-9a-f]{40,64}$/.test(raw)) return { id: raw, build: '', at: 0 };
        } catch (e) { /* storage off */ }
        return null;
    }
    function writeReportActionCache(entry) {
        try { if (typeof GM_setValue === 'function') GM_setValue(REPORT_ACTION_KEY, JSON.stringify(entry)); } catch (e) { /* optional */ }
    }
    function forgetReportAction() {
        reportActionMem = null;
        try { if (typeof GM_setValue === 'function') GM_setValue(REPORT_ACTION_KEY, ''); } catch (e) { /* optional */ }
    }
    async function discoverReportAction(win, force) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || typeof w.fetch !== 'function') return '';
        if (force) forgetReportAction();
        let cached = reportActionMem;
        if (!cached && !force) cached = readReportActionCache();
        let html = '';
        try {
            const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((w.location && w.location.origin) || 'https://rewards.bing.com');
            const r = await rf(w, origin + '/dashboard', { credentials: 'include', cache: 'no-store' });
            if (r && r.ok) html = await r.text();
        } catch (e) { /* use the page chunks */ }
        const build = parseBuildId(html);
        if (cached && cached.id) {
            if (!build || (cached.build && cached.build === build)) {
                reportActionMem = cached;
                return cached.id;
            }
        }
        const srcs = [];
        const add = function (url) { if (url && srcs.indexOf(url) < 0) srcs.push(url); };
        try {
            const re = /(?:\/_next\/)?(static\/(?:chunks|immutable|media)\/[\w\-./()]+?\.js)/g;
            let m;
            while ((m = re.exec(html)) && srcs.length < 90) add('/_next/' + m[1]);
        } catch (e) { /* ignore */ }
        try {
            const scripts = (w.document && w.document.scripts) || [];
            for (let i = 0; i < scripts.length; i += 1) {
                if (scripts[i].src && /\/_next\/static\/chunks\/.*\.js/.test(scripts[i].src)) add(scripts[i].src);
            }
        } catch (e) { /* ignore */ }
        try {
            const entries = (w.performance && w.performance.getEntriesByType) ? w.performance.getEntriesByType('resource') : [];
            for (let i = 0; i < entries.length; i += 1) {
                if (/\/_next\/static\/chunks\/.*\.js/.test(entries[i].name)) add(entries[i].name);
            }
        } catch (e) { /* ignore */ }
        for (let i = 0; i < srcs.length && i < 90; i += 1) {
            try {
                const t = await (await rf(w, srcs[i], { credentials: 'same-origin', cache: 'force-cache' })).text();
                const id = reportActionFromChunks([t]);
                if (id) {
                    reportActionMem = { id: id, build: build, at: Date.now() };
                    writeReportActionCache(reportActionMem);
                    return id;
                }
            } catch (e) { /* try the next chunk */ }
        }
        return '';
    }
    async function fetchDailySetRsc(win) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((win.location && win.location.origin) || 'https://rewards.bing.com');
        const urls = [origin + '/dashboard', origin + '/earn'];
        let items = [];
        for (let i = 0; i < urls.length; i += 1) {
            try {
                const r = await rf(win, urls[i], { credentials: 'include', cache: 'no-store' });
                if (!r.ok) continue;
                items = parseDailySetRsc(await r.text());
                if (items.length >= 2) break;
            } catch (e) { /* try the next page */ }
        }
        if (items.length < 2) return null;
        // 2.38.0: yesterday's payload after the rollover is not the new day.
        if (rscPayloadStale(items)) return null;
        rememberOfferIds(items);
        rscDaily = { at: Date.now(), day: dailyDayKey(), items: items };
        return items;
    }
    async function reportDailyCardAction(win, item, actionId) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((win.location && win.location.origin) || 'https://rewards.bing.com');
        // 2.51.0: the 2026-11 action body carries isPromotional: "$undefined"
        // (the page sends it for every card). Try /dashboard, then /earn.
        const body = JSON.stringify([item.hash, 11, { offerid: item.offerId, isPromotional: '$undefined', timezoneOffset: String(new Date().getTimezoneOffset()) }]);
        const urls = [origin + '/dashboard', origin + '/earn'];
        for (let i = 0; i < urls.length; i += 1) {
            try {
                const r = await rf(win, urls[i], {
                    method: 'POST', credentials: 'include',
                    headers: { 'Next-Action': actionId, 'Content-Type': 'text/plain;charset=UTF-8', 'Accept': 'text/x-component' },
                    body: body,
                });
                const t = await r.text();
                const res = serverActionResult(t);
                if (r.ok && res === true) return true;
                if (actionStaleResponse(r.status, t)) { reportActionStale = true; return false; }
            } catch (e) { /* try the next page */ }
        }
        return false;
    }
    // 2.35.0: card ids for the RSC items: ChildN maps to the N-th card on the
    // page (same order as the payload) so the tick marks match the chips; the
    // offerId slug is the fallback when the page has no cards yet.
    function rscCardIds(items, cards) {
        const list = Array.isArray(cards) ? cards : [];
        return (Array.isArray(items) ? items : []).map(function (it) {
            const m = /Child(\d+)$/i.exec(String((it && it.offerId) || ''));
            const c = m ? list[Number(m[1]) - 1] : null;
            return (c && c.id) ? c.id : dailySetSlug(it && it.offerId);
        });
    }
    // 2.51.0: cards from the RSC payload ("dailySetItems" on the 2026-11
    // dashboard). The new /earn page has no section#dailyset, so the payload is
    // the reliable list: offerId, hash, title, points, done. When the page has
    // an anchor with the same title, its link is used for the worker fallback.
    function rscDailyCards(doc) {
        if (!rscDaily || !Array.isArray(rscDaily.items) || !rscDaily.items.length) return [];
        if (rscDaily.day && rscDaily.day !== dailyDayKey()) return [];
        const d = doc || (typeof document !== 'undefined' ? document : null);
        let anchors = [];
        try { if (d && d.querySelectorAll) anchors = d.querySelectorAll('a[href]'); } catch (e) { anchors = []; }
        const out = [];
        rscDaily.items.forEach(function (it) {
            const id = dailySetSlug((it && it.offerId) || '');
            if (!id) return;
            const title = String((it && it.title) || '').trim();
            let href = '';
            if (title) {
                const low = title.toLowerCase();
                for (let i = 0; i < anchors.length && i < 400; i += 1) {
                    const a = anchors[i];
                    if (a.closest && a.closest('#ra-host')) continue;
                    const t = String(a.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
                    if (t && t.indexOf(low) >= 0) { try { href = a.getAttribute('href') || ''; } catch (e) { href = ''; } if (href) break; }
                }
            }
            out.push({ id: id, title: title || id, points: it.points != null ? it.points : null, href: href, node: null });
        });
        return out;
    }
    // Dashboard side: read the payload, credit every incomplete card through the
    // dashboard's own server action, re-read and mark the set done for real.
    async function completeDailySetRsc(win) {
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.document || !(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(w.document))) return false;
        let items = null;
        try { items = await fetchDailySetRsc(w); } catch (e) { items = null; }
        if (!items) return false;
        let open = items.filter(function (it) { return !it.isCompleted; });
        const firstOpen = open.slice();
        if (open.length) {
            let id = await discoverReportAction(w);
            if (id) {
                for (let i = 0; i < open.length && i < 6; i += 1) {
                    reportActionStale = false;
                    let ok = await reportDailyCardAction(w, open[i], id);
                    if (!ok && reportActionStale) {
                        const fresh = await discoverReportAction(w, true);
                        if (fresh && fresh !== id) {
                            id = fresh;
                            reportActionStale = false;
                            ok = await reportDailyCardAction(w, open[i], id);
                        }
                    }
                    if (!ok && reportActionStale) break;
                    await new Promise(function (res) { setTimeout(res, 1200); });
                }
                try { items = await fetchDailySetRsc(w); } catch (e) { items = null; }
            }
        }
        if (!items) return false;
        open = items.filter(function (it) { return !it.isCompleted; });
        // 2.77.0: log the cards the server action just credited.
        if (firstOpen.length) {
            const wasOpen = {};
            firstOpen.forEach(function (it) { wasOpen[it.offerId] = it; });
            items.forEach(function (it) {
                if (it && it.isCompleted && wasOpen[it.offerId]) {
                    try { noteAct('Daily set: ' + (it.title || 'card'), it.points); } catch (e) { /* optional */ }
                }
            });
        }
        const doneCount = items.length - open.length;
        const domCards = (function () { try { return dailySetCollect(document); } catch (e) { return []; } })();
        const ids = rscCardIds(items, domCards.length ? domCards : rscDailyCards(document));
        // 2.47.0: a tick may have pulled a fresh state while the network calls
        // ran. Read today's set again so the finish lands on the live state.
        const ds = dailySetToday();
        if (!open.length) {
            // 2.35.0: every card is done on the server: this is the whole done
            // list, even when an earlier run of an older version verified only
            // one card.
            ds.done = ids;
            ds.finished = true;
            ds.bingDay = dailyDayKey();
            ds.current = null;
            ds.giveUpAt = 0;
        } else if (ds.finished) {
            // 2.35.0: the payload is the truth. When it still lists open cards,
            // a stale "finished" must not block the flow: un-finish and keep
            // only the cards the server says are done.
            ds.finished = false;
            ds.done = [];
            items.forEach(function (it, i) { if (it.isCompleted && ids[i]) ds.done.push(ids[i]); });
            ds.tries = {};
            ds.giveUpAt = 0;
        }
        try { stats.dailySetDone = doneCount; stats.dailySetMax = items.length; stats.dailySetLocal = true; } catch (e) { /* optional */ }
        save();
        render();
        return !open.length;
    }
    function maybeCompleteDailySetRsc(now) {
        const t = now == null ? Date.now() : now;
        if (t - rscTriedAt < 45000) return;
        rscTriedAt = t;
        try { completeDailySetRsc(window).catch(function () { /* retried in 45 s */ }); } catch (e) { /* optional */ }
    }
    // 2.36.0: Bing-day rollover watcher. The first look only records the day;
    // when the Pacific date moves, yesterday's daily set is dropped: done list,
    // finished flag, current card, tries, chips (derived from done), the RSC
    // cache and the 45 s throttle. 2.54.0: state.dailySet.date is keyed by the
    // Bing day (dailyDayKey), the same day the rollover uses. On the dashboard
    // the next tick re-reads the payload and credits the new cards without a
    // reload.
    let dailyDaySeen = '';
    let dailyRolloverAt = 0;
    try { syncStaleOffers(); } catch (e) { /* optional */ }
    function rolloverDailySet(now) {
        const t = now == null ? Date.now() : now;
        const day = dailyDayKey(t);
        if (!dailyDaySeen) {
            dailyDaySeen = day;
            if (!dailyRolloverAt) dailyRolloverAt = dailyDayResetAt(t) + 50;
            return false;
        }
        if (day === dailyDaySeen) return false;
        dailyDaySeen = day;
        dailyRolloverAt = dailyDayResetAt(t) + 50;
        // 2.38.0: keep the offers of the day that just ended so its payload
        // cannot be credited again today.
        const prevOffers = readOfferIds();
        staleOfferIds = (prevOffers && prevOffers.day !== day) ? prevOffers.ids.map(String) : [];
        staleOfferDay = staleOfferIds.length ? day : '';
        state.dailySet = { date: day, done: [], finished: false, current: null, nextClickAt: 0, bingDay: day };
        state.dailySet.tries = {};
        state.dailySet.startedAt = 0;
        state.dailySet.giveUpAt = 0;
        state.pending = null;
        state.failStreak = 0;
        state.autoCooldownUntil = 0;
        rscDaily = null;
        rscTriedAt = 0;
        // 2.54.0: clear every day-scoped stat so yesterday's offers, goals and
        // claimable points never leak into the new Bing day.
        try {
            stats.dailySetDone = 0; stats.dailySetMax = null; stats.dailySetLocal = false;
            stats.dailySetPointsLeft = null; stats.dailySetCards = null;
            stats.dailySetTomorrow = null; stats.multiplier = null;
            stats.today = 0;
            stats.bonusOffers = null; stats.bonusDone = null; stats.bonusMax = null; stats.bonusOpen = null;
            stats.punchCards = null; stats.punchDone = null; stats.punchMax = null; stats.punchOpen = null;
            stats.exploreOffers = null; stats.visualActivation = null; stats.streaks = null;
            stats.checkIn = null;
            stats.goals = []; stats.activities = []; stats.claimable = null;
            // 2.90.0: the app numbers are day scoped too (read to earn 30 a day).
            stats.dapi = null;
        } catch (e) { /* optional */ }
        save();
        if (typeof render === 'function') render();
        if (typeof window !== 'undefined' && window.document && onDashboardPage(window.document)) {
            // 2.38.0: reload once so the new day's cards mount; when the
            // reload cannot run, still try the payload pass (stale offers are
            // refused by rscPayloadStale).
            let reloaded = false;
            try { reloaded = rolloverReload(window, t); } catch (e4) { reloaded = false; }
            if (!reloaded) { try { maybeCompleteDailySetRsc(t); } catch (e3) { /* retried in 45 s */ } }
        }
        return true;
    }
    function maybeDailyRollover(now) {
        const t = now == null ? Date.now() : now;
        if (!dailyDaySeen) { rolloverDailySet(t); return false; }
        // 2.90.0: the day key itself also triggers the rollover, so a clock jump
        // or a late timer never keeps yesterday's day alive.
        if (t < dailyRolloverAt && dailyDayKey(t) === dailyDaySeen) return false;
        const rolled = rolloverDailySet(t);
        // 2.40.0: the new Bing day also opens a clean claim gate. Yesterday's
        // 10-minute "nothing to claim" backoff or a half-finished extra pass
        // must not delay the new day's Ready to claim card.
        if (rolled) { try { if (typeof resetClaimForNewDay === 'function') resetClaimForNewDay(); } catch (e) { /* optional */ } }
        return rolled;
    }

    // ---- 2.46.0: More activities and punch card steps ------------------------
    // The 2026 dashboard has "More activities" cards next to the Daily set and
    // multi-day punch cards. Both are credited by the same reportActivity
    // server action the page itself calls. The live API lists the offers under
    // dashboard.morePromotions and dashboard.punchCards; the page payload
    // carries each offer's hash. Only simple urlreward cards are reported:
    // no search tasks, no claim cards, no locked cards.
    function bonusOffersFromApi(dashboard) {
        const d = dashboard || {};
        const lists = [];
        if (Array.isArray(d.morePromotions)) lists.push(d.morePromotions);
        if (Array.isArray(d.morePromotionsWithoutPromotionalItems)) lists.push(d.morePromotionsWithoutPromotionalItems);
        const out = [];
        const seen = {};
        lists.forEach(function (list) {
            list.forEach(function (p) {
                if (!p || typeof p !== 'object') return;
                const attrs = p.attributes && typeof p.attributes === 'object' ? p.attributes : {};
                const offerId = String(p.offerId || attrs.offerid || '').trim();
                if (!offerId || seen[offerId]) return;
                seen[offerId] = true;
                const max = Number(p.pointProgressMax != null ? p.pointProgressMax : (p.points != null ? p.points : 0)) || 0;
                const prog = Number(p.pointProgress != null ? p.pointProgress : 0) || 0;
                const lockedStatus = String(p.exclusiveLockedFeatureStatus || '').toLowerCase();
                const promoVal = attrs.promotional != null ? attrs.promotional : (p.isPromotional != null ? p.isPromotional : '');
                out.push({
                    offerId: offerId,
                    title: String(p.title || p.name || attrs.title || offerId).slice(0, 120),
                    name: String(p.name || ''),
                    points: max,
                    progress: prog,
                    promotionType: String(p.promotionType || attrs.type || '').toLowerCase(),
                    priority: Number(p.priority != null ? p.priority : 0) || 0,
                    locked: lockedStatus === 'locked' || p.isLocked === true,
                    unlocked: lockedStatus === 'unlocked',
                    complete: p.complete === true || p.isCompleted === true || (max > 0 && prog >= max),
                    promotional: String(promoVal).toLowerCase() === 'true',
                    destination: String(p.destinationUrl || p.destination || attrs.destination || '')
                });
            });
        });
        return out;
    }
    function bonusOfferBase(o) {
        if (!o || !o.offerId) return false;
        const id = String(o.offerId);
        if (/^Gamification_DailySet_/i.test(id)) return false;
        if (/pcparent|pcchild|punchcard/i.test(id)) return false;
        if (/Install_RewardsApp/i.test(id)) return false;
        if (/exploreonbing|visualsearch/i.test(id + ' ' + (o.name || ''))) return false;
        if (o.promotionType !== 'urlreward') return false;
        if (o.promotional) return false;
        if (o.locked) return false;
        if (o.priority < 0 && !o.unlocked) return false;
        if (/\/redeem\//i.test(o.destination || '')) return false;
        if (/(redeem|claim)/i.test(id)) return false;
        if (/search/i.test(id) && /(day|streak|\dx)/i.test(id)) return false;
        return true;
    }
    function bonusOfferEligible(o) {
        return bonusOfferBase(o) && !o.complete && Number(o.points) > 0;
    }
    // 2.51.0: More activities from the RSC payload when the old API list is
    // gone (the 2026-11 /api/getuserinfo answers 401). Every offer with a hash
    // and a urlreward type is a candidate; bonusOfferBase filters the rest.
    function bonusOffersFromRsc(offers) {
        const list = Array.isArray(offers) ? offers : [];
        const out = [];
        const seen = {};
        list.forEach(function (o) {
            if (!o || !o.offerId || !o.hash || o.hash.length < 16) return;
            if (seen[o.offerId]) return;
            seen[o.offerId] = true;
            out.push({
                offerId: o.offerId,
                title: String(o.title || o.offerId).slice(0, 120),
                name: String(o.name || ''),
                points: Number(o.points) || 0,
                progress: Number(o.progress) || 0,
                promotionType: String(o.promotionType || '').toLowerCase(),
                priority: 0,
                locked: o.isLocked === true || o.levelLocked === true,
                unlocked: false,
                complete: o.isCompleted === true,
                promotional: o.isPromotional === true,
                destination: String(o.destination || '')
            });
        });
        return out;
    }
    // 2.51.0: punch cards from the RSC payload when the old API list is gone.
    // A punch card is a parent offer (pcparent / punchcard in the offerId or
    // type) with pcchild steps; the parent carries the points, the children
    // carry the hashes.
    // 2.54.0: the shared stem of a punch card id: "ENUS_pcparent_holiday_movie"
    // and "ENUS_pcchild_holiday_movie_1" both give "enus_holiday_movie".
    function punchStem(offerId) {
        return String(offerId || '').toLowerCase().replace(/pcparent|pcchild/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    }
    function punchCardsFromOffers(offers) {
        const list = Array.isArray(offers) ? offers : [];
        const out = [];
        const seen = {};
        list.forEach(function (o) {
            if (!o || !o.offerId) return;
            const id = String(o.offerId);
            const kind = String(o.promotionType || '') + ' ' + String(o.promotionSubtype || '');
            if (!/(pcparent|punchcard|punch_card|punch-card)/i.test(id + ' ' + kind)) return;
            if (/pcchild/i.test(id)) return;
            if (o.isLocked === true || o.levelLocked === true) return;
            if (seen[id]) return;
            seen[id] = true;
            // 2.54.0: match children by the payload link or the shared stem.
            // Never give every parent every child of the page.
            const ps = punchStem(id);
            const declared = Array.isArray(o.childOfferIds) && o.childOfferIds.length ? o.childOfferIds.map(String) : null;
            const kids = list.filter(function (k) {
                if (!k || !k.offerId || !/pcchild/i.test(String(k.offerId))) return false;
                if (k.isLocked === true || k.levelLocked === true) return false;
                if (declared) return declared.indexOf(String(k.offerId)) >= 0;
                if (k.parentOfferId && String(k.parentOfferId) === id) return true;
                return !!ps && punchStem(k.offerId).indexOf(ps) === 0;
            });
            out.push({
                offerId: id,
                title: String(o.title || id).slice(0, 120),
                points: Number(o.points) || 0,
                progress: Number(o.progress) || 0,
                complete: o.isCompleted === true,
                locked: o.isLocked === true || o.levelLocked === true,
                children: kids.map(function (k) { return { offerId: k.offerId, title: k.title || k.offerId, points: Number(k.points) || 0, complete: k.isCompleted === true, locked: k.isLocked === true || k.levelLocked === true }; })
            });
        });
        return out;
    }
    function normalizeOfferDate(raw) {
        const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(raw || ''));
        return m ? (m[3] + '-' + m[1] + '-' + m[2]) : '';
    }
    // Read every offer object (offerId + hash) from the dashboard or earn page.
    // flightText rebuilds the real JSON from the escaped RSC chunks; plain
    // JSON input (tests, saved payloads) is read as is.
    function parseOffersRsc(html) {
        const raw = flightText(html);
        const text = raw || String(html == null ? '' : html).replace(/\\"/g, '"');
        const out = [];
        const seen = {};
        if (!text) return out;
        const limit = Math.min(text.length, 1500000);
        let cursor = 0;
        while (cursor < limit && out.length < 120) {
            const anchor = text.indexOf('"offerId"', cursor);
            if (anchor < 0 || anchor >= limit) break;
            cursor = anchor + 10;
            let start = text.lastIndexOf('{', anchor);
            while (start >= 0) {
                let depth = 0; let end = -1; let inStr = false; let esc = false;
                for (let i = start; i < limit; i += 1) {
                    const ch = text[i];
                    if (esc) { esc = false; continue; }
                    if (inStr && ch === '\\') { esc = true; continue; }
                    if (ch === '"') { inStr = !inStr; continue; }
                    if (inStr) continue;
                    if (ch === '{') depth += 1;
                    else if (ch === '}') { depth -= 1; if (depth === 0) { end = i; break; } }
                }
                if (end < anchor) { start = text.lastIndexOf('{', start - 1); continue; }
                try {
                    const obj = JSON.parse(text.slice(start, end + 1).replace(/"\$undefined"/g, 'null'));
                    const offerId = obj && typeof obj.offerId === 'string' ? obj.offerId : '';
                    if (offerId) {
                        const attrs = obj.attributes && typeof obj.attributes === 'object' ? obj.attributes : {};
                        const hash = typeof obj.hash === 'string' ? obj.hash : '';
                        const max = Number(obj.points != null ? obj.points : (obj.pointProgressMax != null ? obj.pointProgressMax : 0)) || 0;
                        const prog = Number(obj.pointProgress != null ? obj.pointProgress : 0) || 0;
                        const actNum = Number(obj.activityType != null ? obj.activityType : (obj.activity_type != null ? obj.activity_type : attrs.activity_type));
                        const promoVal = obj.isPromotional != null ? obj.isPromotional : attrs.promotional;
                        // 2.55.0: level-locked cards (2026 tiers). A card locked by
                        // level or contentaccess is never work for this account.
                        const lockedStatus = String(obj.exclusiveLockedFeatureStatus || attrs.exclusiveLockedFeatureStatus || '').toLowerCase();
                        const unlockCrit = String(obj.unlockCriteria || attrs.unlockCriteria || '');
                        const promoType = String(obj.promotionType || attrs.type || '').toLowerCase();
                        // 2.59.0: the 2026-12 /earn offers carry isLocked / isUnlocked.
                        // "WW_Rewards_locked_level2_..." with isLocked false and
                        // isUnlocked true is open for this account, not locked.
                        const lockedFlag = obj.isLocked === true || obj.isUnlocked === false;
                        const unlockedFlag = obj.isLocked === false && obj.isUnlocked === true;
                        const levelLocked = lockedStatus === 'locked' || lockedFlag || (!unlockedFlag && (/locked_level\d+/i.test(offerId) || /^newlevel/i.test(unlockCrit))) || promoType === 'contentaccess';
                        const item = {
                            offerId: offerId,
                            hash: hash,
                            title: String(obj.title || obj.name || obj.ariaLabel || '').slice(0, 120),
                            description: String(obj.description || '').slice(0, 240),
                            points: max,
                            progress: prog,
                            promotionSubtype: String(obj.promotionSubtype || ''),
                            destination: String(obj.destination || obj.destinationUrl || ''),
                            isCompleted: (obj.isCompleted != null ? obj.isCompleted : obj.complete) === true || (max > 0 && prog >= max),
                            isPromotional: promoVal === true || String(promoVal || '').toLowerCase() === 'true',
                            isLocked: obj.isLocked === true,
                            levelLocked: levelLocked,
                            isDisabled: obj.isDisabled === true,
                            date: normalizeOfferDate(obj.date || attrs.date),
                            activityType: Number.isInteger(actNum) && actNum > 0 ? actNum : null,
                            promotionType: promoType,
                            parentOfferId: String(obj.parentOfferId || attrs.parentOfferId || attrs.parentOfferid || ''),
                            childOfferIds: Array.isArray(obj.childOfferIds) ? obj.childOfferIds.map(String) : (Array.isArray(attrs.childOfferIds) ? attrs.childOfferIds.map(String) : []),
                            name: String(obj.name || '')
                        };
                        const old = seen[offerId];
                        if (!old) { seen[offerId] = item; out.push(item); }
                        else {
                            if (!old.hash && item.hash) old.hash = item.hash;
                            if (!old.title && item.title) old.title = item.title;
                            if (!old.points && item.points) old.points = item.points;
                            if (!old.destination && item.destination) old.destination = item.destination;
                            if (!old.activityType && item.activityType) old.activityType = item.activityType;
                            if (item.isCompleted) old.isCompleted = true;
                            if (item.isLocked) old.isLocked = true;
                            if (item.levelLocked) old.levelLocked = true;
                            if (item.isPromotional) old.isPromotional = true;
                        }
                        cursor = Math.max(cursor, end + 1);
                        break;
                    }
                } catch (e) { /* not JSON: keep looking */ }
                start = text.lastIndexOf('{', start - 1);
            }
        }
        return out;
    }
    // 2.52.0: streaks from the RSC payload. Each streak object has a partner
    // name ("BingSearch", "DailySet", "VisualSearch", ...) and a dailyPoints
    // list; completedDays / totalDays show the stamp progress and
    // isCurrentDayCompleted says if today is already kept.
    function parseStreaksRsc(html) {
        const raw = (typeof flightText === 'function' ? flightText(html) : '') || String(html == null ? '' : html).replace(/\\"/g, '"');
        const text = raw.replace(/\\"/g, '"');
        const out = [];
        const seen = {};
        if (!text) return out;
        const limit = Math.min(text.length, 1500000);
        let cursor = 0;
        while (cursor < limit && out.length < 12) {
            const anchor = text.indexOf('"dailyPoints"', cursor);
            if (anchor < 0 || anchor >= limit) break;
            cursor = anchor + 13;
            let start = text.lastIndexOf('{', anchor);
            while (start >= 0) {
                let depth = 0; let end = -1; let inStr = false; let esc = false;
                for (let i = start; i < limit; i += 1) {
                    const ch = text[i];
                    if (esc) { esc = false; continue; }
                    if (inStr && ch === '\\') { esc = true; continue; }
                    if (ch === '"') { inStr = !inStr; continue; }
                    if (inStr) continue;
                    if (ch === '{') depth += 1;
                    else if (ch === '}') { depth -= 1; if (depth === 0) { end = i; break; } }
                }
                if (end < anchor) { start = text.lastIndexOf('{', start - 1); continue; }
                try {
                    const obj = JSON.parse(text.slice(start, end + 1).replace(/"\$undefined"/g, 'null'));
                    if (obj && typeof obj.partner === 'string' && Array.isArray(obj.dailyPoints)) {
                        if (!seen[obj.partner]) {
                            seen[obj.partner] = true;
                            out.push({
                                partner: obj.partner,
                                activitiesCompleted: Number(obj.activitiesCompleted) || 0,
                                activitiesTotal: Number(obj.activitiesTotal) || 0,
                                completedDays: Number(obj.completedDays) || 0,
                                currentDay: Number(obj.currentDay) || 0,
                                totalDays: Number(obj.totalDays) || 0,
                                isCurrentDayCompleted: obj.isCurrentDayCompleted === true,
                                isEnabled: obj.isEnabled !== false,
                                dailyPoints: obj.dailyPoints.map(function (v) { return Number(v) || 0; }).slice(0, 31)
                            });
                        }
                        cursor = Math.max(cursor, end + 1);
                        break;
                    }
                } catch (e) { /* not JSON: keep looking */ }
                start = text.lastIndexOf('{', start - 1);
            }
        }
        return out;
    }
    // 2.52.0: Explore on Bing offers from the RSC payload. bonusOfferBase
    // skips them, so they get their own list for the server action report.
    function exploreOffersFromRsc(offers) {
        const list = Array.isArray(offers) ? offers : [];
        const out = [];
        list.forEach(function (o) {
            if (!o || !o.offerId || !o.hash || o.hash.length < 16) return;
            if (!/exploreonbing/i.test(String(o.offerId) + ' ' + String(o.name || '') + ' ' + String(o.title || ''))) return;
            if (o.isCompleted || o.isLocked || o.levelLocked || o.isDisabled) return;
            out.push({ offerId: o.offerId, hash: o.hash, title: String(o.title || o.offerId).slice(0, 120), points: Number(o.points) || 0, activityType: o.activityType || 11 });
        });
        return out;
    }
    // 2.52.0: the Visual Search activation offer ("visualsearch_streak_activation_v2")
    // must be reported once before the camera search counts.
    function visualActivationFromOffers(offers) {
        const list = Array.isArray(offers) ? offers : [];
        let hit = null;
        for (let i = 0; i < list.length; i += 1) {
            const o = list[i];
            if (!o || !o.offerId || !o.hash || o.hash.length < 16) continue;
            const id = String(o.offerId).toLowerCase();
            if (id === 'visualsearch_streak_activation_v2') { hit = o; break; }
            if (id.indexOf('visualsearch') >= 0 && id.indexOf('activation') >= 0) { hit = o; break; }
        }
        if (!hit || hit.isCompleted || hit.isLocked || hit.levelLocked || hit.isDisabled) return null;
        return { offerId: hit.offerId, hash: hit.hash, activityType: hit.activityType || 11, isPromotional: hit.isPromotional === true };
    }
    // 2.52.0: quest (punch card) parents from the page links and payload ids:
    // "/earn/quest/<id>", "id":"quest_<id>" and any pcparent/punchcard id. The
    // title, points and done state come from the text next to the link.
    function questsFromHtml(html) {
        const raw = (typeof flightText === 'function' ? flightText(html) : '') || String(html == null ? '' : html).replace(/\\"/g, '"');
        const text = raw.replace(/\\"/g, '"');
        const out = [];
        const seen = {};
        if (!text) return out;
        const anchors = [];
        // 2.54.0: only real pcparent ids (ENUS_pcparent_...), never JSON keys
        // like pcparentId, pcparentType or pcparentTitle.
        const patterns = [/\/earn\/quest\/([A-Za-z0-9_]+)/g, /"id":"quest_([A-Za-z0-9_]+)"/g, /\b([A-Za-z0-9]{2,10}_pcparent_[A-Za-z0-9_]+)/g];
        patterns.forEach(function (re) {
            let m;
            while ((m = re.exec(text)) && anchors.length < 80) {
                let id = m[1] || m[0];
                if (/^quest_/i.test(id)) id = id.slice(6);
                if (id) anchors.push({ id: id, index: m.index || 0 });
            }
        });
        anchors.sort(function (a, b) { return a.index - b.index; });
        const uniq = [];
        const firstAt = {};
        anchors.forEach(function (a) {
            if (firstAt[a.id] != null) return;
            firstAt[a.id] = a.index;
            uniq.push(a);
        });
        for (let i = 0; i < uniq.length && out.length < 12; i += 1) {
            const a = uniq[i];
            const low = a.id.toLowerCase();
            if (low.indexOf('pcchild') >= 0) continue;
            if (low.indexOf('pcparent') < 0 && low.indexOf('punchcard') < 0) continue;
            if (/(?:id|type|title|name|key|url|href)$/i.test(a.id)) continue;
            if (seen[a.id]) continue;
            seen[a.id] = true;
            const next = i + 1 < uniq.length ? uniq[i + 1].index : text.length;
            const region = text.slice(a.index, Math.min(next, a.index + 3000));
            const tm = region.match(/"alt":"((?:[^"\\]|\\.)*)"/) || region.match(/"title":"((?:[^"\\]|\\.)*)"/);
            let title = tm ? tm[1] : '';
            try { title = JSON.parse('"' + title + '"'); } catch (e) { /* raw */ }
            const pm = region.match(/\["\+","([\d,]+)"\]/);
            const task = region.match(/(\d+)\s*\/\s*(\d+)\s*tasks/i);
            out.push({
                offerId: a.id,
                title: String(title || a.id).slice(0, 120),
                points: pm ? Number(String(pm[1]).replace(/,/g, '')) || 0 : 0,
                progress: 0,
                complete: !!(task && Number(task[2]) > 0 && Number(task[1]) >= Number(task[2])),
                locked: false,
                children: []
            });
        }
        return out;
    }
    // 2.52.0: join two punch card lists by offerId. The first list wins; the
    // second fills a missing title, points or done state.
    function mergePunchCards(list, extra) {
        const out = [];
        const byId = {};
        (Array.isArray(list) ? list : []).forEach(function (c) {
            if (!c || !c.offerId || byId[c.offerId]) return;
            byId[c.offerId] = c;
            out.push(c);
        });
        (Array.isArray(extra) ? extra : []).forEach(function (c) {
            if (!c || !c.offerId) return;
            const old = byId[c.offerId];
            if (!old) { byId[c.offerId] = c; out.push(c); return; }
            if (!old.title || old.title === old.offerId) old.title = c.title || old.title;
            if (!Number(old.points) && Number(c.points)) old.points = c.points;
            if (c.complete) old.complete = true;
        });
        return out;
    }
    function pickBonusOffers(offers, apiOffers, triedIds, today) {
        const tried = {};
        (Array.isArray(triedIds) ? triedIds : []).forEach(function (id) { tried[String(id)] = true; });
        const byId = {};
        (Array.isArray(offers) ? offers : []).forEach(function (o) { if (o && o.offerId) byId[o.offerId] = o; });
        const out = [];
        (Array.isArray(apiOffers) ? apiOffers : []).forEach(function (api) {
            if (out.length >= BONUS_MAX_PER_PASS) return;
            if (!bonusOfferEligible(api)) return;
            if (tried[api.offerId]) return;
            const live = byId[api.offerId];
            if (!live || !live.hash || live.hash.length < 16) return;
            if (live.isCompleted || live.isLocked || live.levelLocked || live.isDisabled) return;
            if (live.date && today && live.date > today) return;
            if (live.isPromotional) return;
            out.push({
                offerId: api.offerId,
                hash: live.hash,
                title: api.title || live.title || api.offerId,
                points: api.points || live.points || 0,
                activityType: live.activityType || 11,
                isPromotional: false
            });
        });
        return out;
    }
    function bonusOfferPayload(item, tzOffset) {
        const opts = { offerid: item.offerId, timezoneOffset: String(tzOffset) };
        if (item.isPromotional) opts.isPromotional = true;
        return [item.hash, Number(item.activityType) || 11, opts];
    }
    function readTriedIds(key, day) {
        try {
            if (typeof GM_getValue !== 'function') return [];
            const v = JSON.parse(String(GM_getValue(key, '') || 'null'));
            const d = day || dailyDayKey();
            if (v && v.day === d && Array.isArray(v.ids)) return v.ids.map(String);
        } catch (e) { /* optional */ }
        return [];
    }
    function writeTriedIds(key, ids, day) {
        try {
            if (typeof GM_setValue === 'function') GM_setValue(key, JSON.stringify({ day: day || dailyDayKey(), ids: (Array.isArray(ids) ? ids : []).slice(-120) }));
        } catch (e) { /* optional */ }
    }
    // 2.74.0: a punch card or quest with no open step is looked at again
    // later (the steps unlock 24 hours after the step before), not skipped
    // for the whole day.
    function readPunchWait(day) {
        try {
            if (typeof GM_getValue !== 'function') return {};
            const v = JSON.parse(String(GM_getValue(PUNCH_WAIT_KEY, '') || 'null'));
            const d = day || dailyDayKey();
            if (v && v.day === d && v.at && typeof v.at === 'object') return v.at;
        } catch (e) { /* optional */ }
        return {};
    }
    function writePunchWait(at, day) {
        try {
            if (typeof GM_setValue === 'function') GM_setValue(PUNCH_WAIT_KEY, JSON.stringify({ day: day || dailyDayKey(), at: at && typeof at === 'object' ? at : {} }));
        } catch (e) { /* optional */ }
    }
    // 2.75.0: the waits that are still in the future, for the goals list. A
    // quest card with no open step shows as waiting with the next look time.
    // 2.76.0: the desktop app quest wait joins the same map, so the weekly
    // quest shows waiting too; the earlier of the two waits wins.
    function punchWaitNow(now) {
        const t = now == null ? Date.now() : now;
        const at = readPunchWait();
        const out = {};
        Object.keys(at).forEach(function (k) { if (Number(at[k]) > t) out[k] = Number(at[k]); });
        try {
            if (typeof readAppQuestWait === 'function' && typeof readAppQuestWaitId === 'function') {
                const aw = readAppQuestWait();
                const aid = readAppQuestWaitId();
                if (aw > t && aid && (!out[aid] || aw < out[aid])) out[aid] = aw;
            }
        } catch (e) { /* optional */ }
        return out;
    }
    // 2.76.0: the steps of a quest page, kept per Bing day so the goals list
    // can show the next step under the quest row. The punch pass and the app
    // quest pass write them; the panel reads them.
    function readQuestSteps(day) {
        try {
            if (typeof GM_getValue !== 'function') return {};
            const v = JSON.parse(String(GM_getValue(QUEST_STEPS_KEY, '') || 'null'));
            const d = day || dailyDayKey();
            if (v && v.day === d && v.byId && typeof v.byId === 'object') return v.byId;
        } catch (e) { /* optional */ }
        return {};
    }
    function writeQuestSteps(byId, day) {
        try {
            if (typeof GM_setValue === 'function') GM_setValue(QUEST_STEPS_KEY, JSON.stringify({ day: day || dailyDayKey(), byId: byId && typeof byId === 'object' ? byId : {} }));
        } catch (e) { /* optional */ }
    }
    function noteQuestSteps(parentId, steps) {
        const id = String(parentId || '');
        if (!id || !Array.isArray(steps) || !steps.length) return;
        const byId = readQuestSteps();
        byId[id] = { at: Date.now(), steps: steps.slice(0, 20) };
        const keys = Object.keys(byId);
        if (keys.length > 16) {
            keys.sort(function (a, b) { return (Number(byId[a] && byId[a].at) || 0) - (Number(byId[b] && byId[b].at) || 0); });
            keys.slice(0, keys.length - 16).forEach(function (k) { delete byId[k]; });
        }
        writeQuestSteps(byId);
    }
    function questStepsNow() {
        const byId = readQuestSteps();
        const out = {};
        Object.keys(byId).forEach(function (k) {
            const v = byId[k];
            if (!v || !Array.isArray(v.steps) || !v.steps.length) return;
            let done = 0; let open = 0; let locked = 0;
            let openTitle = ''; let lockedTitle = '';
            v.steps.forEach(function (s) {
                if (!s) return;
                if (s.status === 'done') done += 1;
                else if (s.status === 'locked') { locked += 1; if (!lockedTitle) lockedTitle = String(s.title || ''); }
                else { open += 1; if (!openTitle) openTitle = String(s.title || ''); }
            });
            out[k] = { done: done, open: open, locked: locked, next: openTitle || lockedTitle };
        });
        return out;
    }
    async function reportBonusOfferAction(win, item, actionId) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        if (!win || !win.fetch || !item || !item.hash || !actionId) return false;
        const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((win.location && win.location.origin) || 'https://rewards.bing.com');
        const body = JSON.stringify(bonusOfferPayload(item, new Date().getTimezoneOffset()));
        const tries = [
            { url: origin + '/dashboard', tree: '' },
            { url: origin + '/earn', tree: nextRouterStateTree('earn') }
        ];
        for (let i = 0; i < tries.length; i += 1) {
            try {
                const headers = { Accept: 'text/x-component', 'Content-Type': 'text/plain;charset=UTF-8', 'Next-Action': actionId };
                if (tries[i].tree) headers['Next-Router-State-Tree'] = tries[i].tree;
                const r = await rf(win, tries[i].url, { method: 'POST', credentials: 'include', headers: headers, body: body });
                const t = await r.text();
                if (r.ok && /(^|\n)1:true/.test(t)) return true;
                if (actionStaleResponse(r.status, t)) { reportActionStale = true; return false; }
                if (r.ok) reportActionAnswered = true;
            } catch (e) { /* try the next route */ }
        }
        return false;
    }
    async function fetchBonusOffersRsc(win, apiOffers) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        if (!win || !win.fetch) return [];
        const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((win.location && win.location.origin) || 'https://rewards.bing.com');
        const want = {};
        (Array.isArray(apiOffers) ? apiOffers : []).forEach(function (o) { if (o && o.offerId) want[o.offerId] = true; });
        const urls = [origin + '/dashboard', origin + '/earn'];
        let last = [];
        for (let i = 0; i < urls.length; i += 1) {
            try {
                const r = await rf(win, urls[i], { credentials: 'include', cache: 'no-store' });
                if (!r || !r.ok) continue;
                const offers = parseOffersRsc(await r.text());
                last = offers;
                if (offers.some(function (o) { return o && o.hash && o.hash.length >= 16 && want[o.offerId]; })) return offers;
            } catch (e) { /* try the next page */ }
        }
        return last;
    }
    let bonusBusy = false;
    async function completeBonusOffersRsc(win) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.document || !(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(w.document))) return false;
        if (bonusBusy) return false;
        // 2.54.0: an empty API list is "no data": use the RSC fallback.
        let apiList = Array.isArray(stats.bonusOffers) && stats.bonusOffers.length ? stats.bonusOffers : null;
        if (!apiList) {
            // 2.51.0: no API list (the 2026-11 /api/getuserinfo answers 401):
            // read the offers from the RSC payload of /dashboard and /earn.
            try {
                const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((w.location && w.location.origin) || 'https://rewards.bing.com');
                let offers = [];
                for (const u of [origin + '/dashboard', origin + '/earn']) {
                    try {
                        const r = await rf(w, u, { credentials: 'include', cache: 'no-store' });
                        if (!r || !r.ok) continue;
                        offers = offers.concat(parseOffersRsc(await r.text()));
                    } catch (e) { /* next page */ }
                }
                apiList = bonusOffersFromRsc(offers);
            } catch (e) { apiList = []; }
        }
        if (!apiList || !apiList.length) return false;
        const eligible = apiList.filter(bonusOfferEligible);
        if (!eligible.length) return false;
        const tried = readTriedIds(BONUS_TRIED_KEY);
        const open = eligible.filter(function (o) { return tried.indexOf(o.offerId) < 0; });
        if (!open.length) return false;
        bonusBusy = true;
        try {
            const offers = await fetchBonusOffersRsc(w, open);
            const picked = pickBonusOffers(offers, open, tried, todayKey());
            if (!picked.length) return false;
            let actionId = await discoverReportAction(w);
            if (!actionId) { try { noteRetry('More activity: page changed, retry in 45s'); } catch (e) { /* optional */ } return false; }
            const nowTried = tried.slice();
            let done = 0;
            for (let i = 0; i < picked.length; i += 1) {
                const item = picked[i];
                reportActionStale = false;
                reportActionAnswered = false;
                let ok = await reportBonusOfferAction(w, item, actionId);
                if (!ok && reportActionStale) {
                    const fresh = await discoverReportAction(w, true);
                    if (fresh && fresh !== actionId) {
                        actionId = fresh;
                        reportActionStale = false;
                        ok = await reportBonusOfferAction(w, item, actionId);
                    }
                }
                if (!ok && reportActionStale) { try { noteRetry('More activity: page changed, retry in 45s'); } catch (e) { /* optional */ } break; }
                // 2.60.0: the server answered false (a visit task, not a server
                // action): mark it tried for the day, do not ask every 45 s.
                if (!ok && reportActionAnswered) {
                    if (nowTried.indexOf(item.offerId) < 0) nowTried.push(item.offerId);
                    writeTriedIds(BONUS_TRIED_KEY, nowTried);
                }
                if (!ok && !reportActionAnswered) { try { noteRetry('More activity: ' + item.title + ' failed, retry in 45s'); } catch (e) { /* optional */ } }
                // 2.54.0: only a credited card is marked tried. A network or
                // server error keeps the card for the next pass.
                if (ok) {
                    if (nowTried.indexOf(item.offerId) < 0) nowTried.push(item.offerId);
                    writeTriedIds(BONUS_TRIED_KEY, nowTried);
                    done += 1;
                    try { flashStatus('More activity done: ' + item.title); } catch (e) { /* optional */ }
                    try { noteAct('More activity: ' + item.title, item.points); } catch (e) { /* optional */ }
                }
                if (i < picked.length - 1) await new Promise(function (res) { setTimeout(res, 1200); });
            }
            try {
                const after = await fetchBonusOffersRsc(w, eligible);
                const doneIds = {};
                after.forEach(function (o) { if (o && o.isCompleted) doneIds[o.offerId] = true; });
                if (Object.keys(doneIds).length) {
                    stats.bonusOffers = apiList.map(function (o) { return doneIds[o.offerId] ? Object.assign({}, o, { complete: true, progress: o.points }) : o; });
                    let bdone = 0;
                    stats.bonusOffers.forEach(function (o) { if (bonusOfferBase(o) && Number(o.points) > 0 && o.complete) bdone += 1; });
                    stats.bonusDone = bdone;
                    stats.bonusOpen = Math.max(0, (Number(stats.bonusMax) || 0) - bdone);
                }
            } catch (e) { /* the next API refresh fixes the count */ }
            save();
            render();
            return done > 0;
        } finally {
            bonusBusy = false;
        }
    }
    function punchCardsFromApi(dashboard) {
        const d = dashboard || {};
        const cards = Array.isArray(d.punchCards) ? d.punchCards : [];
        const out = [];
        const seen = {};
        cards.forEach(function (c) {
            if (!c || typeof c !== 'object') return;
            const p = c.parentPromotion && typeof c.parentPromotion === 'object' ? c.parentPromotion : null;
            if (!p) return;
            const attrs = p.attributes && typeof p.attributes === 'object' ? p.attributes : {};
            const offerId = String(p.offerId || attrs.offerid || '').trim();
            if (!offerId || seen[offerId]) return;
            seen[offerId] = true;
            const kids = (Array.isArray(c.childPromotions) ? c.childPromotions : []).map(function (k) {
                if (!k || typeof k !== 'object') return null;
                const ka = k.attributes && typeof k.attributes === 'object' ? k.attributes : {};
                const kid = String(k.offerId || ka.offerid || '').trim();
                if (!kid) return null;
                return {
                    offerId: kid,
                    title: String(k.title || k.name || kid).slice(0, 120),
                    promotionType: String(k.promotionType || ka.type || '').toLowerCase(),
                    destination: String(k.destinationUrl || k.destination || ''),
                    attributes: ka,
                    points: Number(k.pointProgressMax != null ? k.pointProgressMax : 0) || 0,
                    complete: k.complete === true || k.isCompleted === true,
                    locked: String(k.exclusiveLockedFeatureStatus || '').toLowerCase() === 'locked' || k.isLocked === true
                };
            }).filter(Boolean);
            const max = Number(p.pointProgressMax != null ? p.pointProgressMax : 0) || 0;
            const prog = Number(p.pointProgress != null ? p.pointProgress : 0) || 0;
            out.push({
                offerId: offerId,
                title: String(p.title || p.name || attrs.title || offerId).slice(0, 120),
                points: max,
                progress: prog,
                complete: p.complete === true || p.isCompleted === true || (max > 0 && prog >= max),
                locked: String(p.exclusiveLockedFeatureStatus || '').toLowerCase() === 'locked' || p.isLocked === true,
                children: kids
            });
        });
        return out;
    }
    function punchChildBlocked(child, apiChild) {
        const id = String((child && child.offerId) || '');
        const type = String((apiChild && apiChild.promotionType) || (child && child.promotionType) || '').toLowerCase();
        const attrType = String((apiChild && apiChild.attributes && apiChild.attributes.type) || '').toLowerCase();
        if (type === 'search' || attrType === 'search') return true;
        if (/search/i.test(id) && /(day|streak|\dx)/i.test(id)) return true;
        // 2.52.0: a search step worth more than 1 point is a search quota
        // ("do 30 searches"), not a one-click step.
        if (/search/i.test(id) && Number((child && child.points) || 0) > 1) return true;
        const dest = String((apiChild && apiChild.destination) || (child && child.destination) || '').toLowerCase();
        if (/\/redeem\//.test(dest)) return true;
        if (/(redeem|claim)/i.test(id)) return true;
        if (/reward/i.test(id.replace(/urlreward/ig, ''))) return true;
        if (/Install_RewardsApp/i.test(id)) return true;
        return false;
    }
    // 2.75.0: a quest step title is the ariaLabel "Search on Bing, Love it
    // live? Get tickets in time...": keep the part after the first comma.
    function stepTitle(t) {
        const s = String(t || '').replace(/\s+/g, ' ').trim();
        const i = s.indexOf(',');
        return (i >= 0 ? s.slice(i + 1) : s).trim().slice(0, 80);
    }
    // 2.76.0: the steps of a quest page as a short list for the goals list:
    // done, open or locked, with the clean step name.
    function questStepsFromOffers(offers) {
        const list = Array.isArray(offers) ? offers : [];
        const out = [];
        const seen = {};
        list.forEach(function (o) {
            if (!o || !o.offerId || !/pcchild/i.test(String(o.offerId))) return;
            if (seen[o.offerId]) return;
            seen[o.offerId] = true;
            const title = stepTitle(o.title) || String(o.offerId);
            const status = o.isCompleted ? 'done' : (o.isLocked ? 'locked' : 'open');
            out.push({ id: String(o.offerId), title: title.slice(0, 80), status: status });
        });
        return out;
    }
    function pickPunchChildren(offers, card, triedIds) {
        const tried = {};
        (Array.isArray(triedIds) ? triedIds : []).forEach(function (id) { tried[String(id)] = true; });
        const apiKids = {};
        ((card && Array.isArray(card.children)) ? card.children : []).forEach(function (k) { if (k && k.offerId) apiKids[k.offerId] = k; });
        const out = [];
        (Array.isArray(offers) ? offers : []).forEach(function (o) {
            if (out.length >= PUNCH_MAX_CHILDREN) return;
            if (!o || !o.offerId || !/pcchild/i.test(o.offerId)) return;
            if (!o.hash || o.hash.length < 16) return;
            if (o.isCompleted || o.isLocked || o.isDisabled) return;
            if (tried[o.offerId]) return;
            const api = apiKids[o.offerId] || null;
            if (api && (api.complete || api.locked)) return;
            if (punchChildBlocked(o, api)) return;
            out.push({ offerId: o.offerId, hash: o.hash, title: (api && api.title) || stepTitle(o.title) || o.offerId, points: (api && api.points) || o.points || 0, activityType: 11 });
        });
        return out;
    }
    function questRouterStateTree(questId) {
        const tree = ['', { children: ['(nav)', { children: ['earn', { children: ['quest', { children: [['questId', String(questId), 'd', null], { children: ['__PAGE__', {}, null, null, 0] }, null, null, 0] }, null, null, 0] }, null, null, 0] }, null, null, 0] }, null, null, 16];
        return encodeURIComponent(JSON.stringify(tree));
    }
    async function reportPunchChildAction(win, parentId, child, actionId) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        if (!win || !win.fetch || !parentId || !child || !child.hash || !actionId) return false;
        const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((win.location && win.location.origin) || 'https://rewards.bing.com');
        const url = origin + '/earn/quest/' + encodeURIComponent(parentId);
        try {
            const r = await rf(win, url, {
                method: 'POST', credentials: 'include',
                headers: { Accept: 'text/x-component', 'Content-Type': 'text/plain;charset=UTF-8', 'Next-Action': actionId, 'Next-Router-State-Tree': questRouterStateTree(parentId) },
                body: JSON.stringify([child.hash, 11, { offerid: child.offerId, timezoneOffset: String(new Date().getTimezoneOffset()) }])
            });
            const t = await r.text();
            if (r.ok && /(^|\n)1:true/.test(t)) return true;
            if (actionStaleResponse(r.status, t)) reportActionStale = true;
            else if (r.ok) reportActionAnswered = true;
            return false;
        } catch (e) { return false; }
    }
    async function fetchQuestOffers(win, parentId) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        if (!win || !win.fetch || !parentId) return [];
        const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((win.location && win.location.origin) || 'https://rewards.bing.com');
        try {
            const r = await rf(win, origin + '/earn/quest/' + encodeURIComponent(parentId), { credentials: 'include', cache: 'no-store' });
            if (!r || !r.ok) return [];
            return parseOffersRsc(await r.text());
        } catch (e) { return []; }
    }
    let punchBusy = false;
    async function completePunchCardsRsc(win) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.document || !(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(w.document))) return false;
        if (punchBusy) return false;
        // 2.54.0: an empty API list is "no data": use the RSC fallback.
        let cardList = Array.isArray(stats.punchCards) && stats.punchCards.length ? stats.punchCards : null;
        if (!cardList) {
            // 2.51.0: no API list (the 2026-11 /api/getuserinfo answers 401):
            // read the punch card offers from the RSC payload.
            try {
                const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((w.location && w.location.origin) || 'https://rewards.bing.com');
                let offers = [];
                let quests = [];
                for (const u of [origin + '/dashboard', origin + '/earn']) {
                    try {
                        const r = await rf(w, u, { credentials: 'include', cache: 'no-store' });
                        if (!r || !r.ok) continue;
                        const html = await r.text();
                        offers = offers.concat(parseOffersRsc(html));
                        quests = quests.concat(questsFromHtml(html));
                    } catch (e) { /* next page */ }
                }
                cardList = mergePunchCards(punchCardsFromOffers(offers), quests);
            } catch (e) { cardList = []; }
        }
        if (!cardList || !cardList.length) return false;
        // 2.67.0: zero-point quests (free trials, movies, bonus entries) are
        // punch cards too. Point cards go first, then the quests.
        const isQuest = function (c) { return /(pcparent|punchcard|punch_card|punch-card)/i.test(String((c && c.offerId) || '')); };
        const cards = cardList.filter(function (c) { return c && !c.complete && !c.locked && (Number(c.points) > 0 || isQuest(c)); });
        cards.sort(function (a, b) { return (Number(b.points) > 0 ? 1 : 0) - (Number(a.points) > 0 ? 1 : 0); });
        if (!cards.length) return false;
        punchBusy = true;
        try {
            let actionId = await discoverReportAction(w);
            if (!actionId) { try { noteRetry('Punch card: page changed, retry in 45s'); } catch (e) { /* optional */ } return false; }
            const tried = readTriedIds(PUNCH_TRIED_KEY);
            const nowTried = tried.slice();
            const waitAt = readPunchWait();
            let waitDirty = false;
            let done = 0;
            let staleStop = false;
            let looked = 0;
            for (let i = 0; i < cards.length && looked < PUNCH_MAX_PARENTS; i += 1) {
                if (staleStop) break;
                const card = cards[i];
                const parentKey = 'parent:' + card.offerId;
                if (nowTried.indexOf(parentKey) >= 0) continue;
                if (Number(waitAt[card.offerId]) > Date.now()) continue;
                if (card.children.length && card.children.every(function (k) { return nowTried.indexOf(k.offerId) >= 0; })) continue;
                // 2.74.0: the cap counts the cards that need a look, not the
                // list index. A tried or waiting card no longer uses a slot,
                // so the quests after the first four are reached too.
                looked += 1;
                const offers = await fetchQuestOffers(w, card.offerId);
                if (!offers.length) continue;
                try { if (typeof noteQuestSteps === 'function' && typeof questStepsFromOffers === 'function') noteQuestSteps(card.offerId, questStepsFromOffers(offers)); } catch (e) { /* optional */ }
                const picked = pickPunchChildren(offers, card, nowTried);
                // 2.74.0: nothing open on this card now (the steps unlock 24
                // hours after the step before): look again in 30 minutes, do
                // not skip it for the rest of the day.
                if (!picked.length) {
                    waitAt[card.offerId] = Date.now() + PUNCH_WAIT_MS;
                    waitDirty = true;
                    continue;
                }
                if (waitAt[card.offerId]) { delete waitAt[card.offerId]; waitDirty = true; }
                // 2.67.0: a zero-point quest step can answer true and still
                // need real work (search on 5 days). Check the quest page
                // again: a step counts only when it is gone or completed.
                const quest = !(Number(card.points) > 0);
                const posted = [];
                let doneThisCard = 0;
                for (let k = 0; k < picked.length; k += 1) {
                    const child = picked[k];
                    reportActionStale = false;
                    reportActionAnswered = false;
                    let ok = await reportPunchChildAction(w, card.offerId, child, actionId);
                    if (!ok && reportActionStale) {
                        const fresh = await discoverReportAction(w, true);
                        if (fresh && fresh !== actionId) {
                            actionId = fresh;
                            reportActionStale = false;
                            ok = await reportPunchChildAction(w, card.offerId, child, actionId);
                        }
                    }
                    if (!ok && reportActionStale) { staleStop = true; break; }
                    // 2.60.0: the server answered false (a visit task, not a
                    // server action): mark it tried for the day, do not ask
                    // again every 45 s.
                    if (!ok && reportActionAnswered) {
                        if (nowTried.indexOf(child.offerId) < 0) nowTried.push(child.offerId);
                        writeTriedIds(PUNCH_TRIED_KEY, nowTried);
                    }
                    if (!ok && !reportActionAnswered) { try { noteRetry('Punch card: ' + (child.title || card.title || 'step') + ' failed, retry in 45s'); } catch (e) { /* optional */ } }
                    // 2.54.0: only a credited step is marked tried.
                    if (ok) {
                        if (nowTried.indexOf(child.offerId) < 0) nowTried.push(child.offerId);
                        writeTriedIds(PUNCH_TRIED_KEY, nowTried);
                        if (quest) {
                            posted.push(child);
                        } else {
                            done += 1;
                            doneThisCard += 1;
                            const stepName = child.title && child.title !== child.offerId ? child.title : card.title;
                            try { flashStatus('Punch card step done: ' + stepName); } catch (e) { /* optional */ }
                            try { noteAct('Punch card: ' + stepName, child.points); } catch (e) { /* optional */ }
                        }
                    }
                    if (k < picked.length - 1) await new Promise(function (res) { setTimeout(res, 1200); });
                }
                if (staleStop) break;
                if (posted.length) {
                    const after = await fetchQuestOffers(w, card.offerId);
                    try { if (after.length && typeof noteQuestSteps === 'function' && typeof questStepsFromOffers === 'function') noteQuestSteps(card.offerId, questStepsFromOffers(after)); } catch (e) { /* optional */ }
                    const open = {};
                    after.forEach(function (o) { if (o && o.offerId && !o.isCompleted) open[o.offerId] = true; });
                    posted.forEach(function (child) {
                        if (nowTried.indexOf(child.offerId) < 0) nowTried.push(child.offerId);
                        if (after.length && !open[child.offerId]) {
                            done += 1;
                            doneThisCard += 1;
                            const name = child.title && child.title !== child.offerId ? child.title : card.title;
                            try { flashStatus('Quest step done: ' + name); } catch (e) { /* optional */ }
                            try { noteAct('Quest: ' + name, child.points); } catch (e) { /* optional */ }
                        }
                    });
                    writeTriedIds(PUNCH_TRIED_KEY, nowTried);
                    if (nowTried.indexOf(parentKey) < 0) nowTried.push(parentKey);
                    writeTriedIds(PUNCH_TRIED_KEY, nowTried);
                }
                // 2.54.0: mark the parent only when a step credited or every
                // child is already done. A failed pass retries next time.
                const allKidsDone = card.children.length > 0 && card.children.every(function (k) { return nowTried.indexOf(k.offerId) >= 0; });
                if (doneThisCard > 0 || allKidsDone) {
                    if (nowTried.indexOf(parentKey) < 0) nowTried.push(parentKey);
                    writeTriedIds(PUNCH_TRIED_KEY, nowTried);
                }
            }
            if (waitDirty) writePunchWait(waitAt);
            if (done > 0) { save(); render(); }
            return done > 0;
        } finally {
            punchBusy = false;
        }
    }
    let extrasTriedAt = 0;
    let extrasBusy = false;
    // ---- 2.72.0: the desktop app weekly quest ------------------------------
    // The "Rewards App weekly Exclusive Quest" is a desktop app quest: with
    // the normal browser UA every step shows locked and the quest is skipped.
    // The desktop app UA (MSRewards/Desktop) shows the real step of the day
    // (one step opens each day, 10 points each). A search step pays through
    // the app search report (bing.com/rewardsapp) and the quest server
    // action with the desktop app headers. Live: "The magic of samba" +10
    // (balance 11,441 -> 11,451).
    const APP_QUEST_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) MSRewards/Desktop/1.4.56';
    const APP_QUEST_TRIED_KEY = 'ra_appquest_tried_v1';
    const APP_QUEST_WAIT_KEY = 'ra_appquest_wait_v1'; // 2.75.0: { day, at } next look when no step is open
    const APP_QUEST_WAIT_MS = 15 * 60000;         // look again in 15 min when no step is open
    let appQuestBusy = false;
    let appQuestNextAt = 0;
    // 2.75.0: the 15 minute wait is saved per Bing day too, so a page reload
    // does not read the app quest page again right away.
    function readAppQuestWait(day) {
        try {
            if (typeof GM_getValue !== 'function') return 0;
            const v = JSON.parse(String(GM_getValue(APP_QUEST_WAIT_KEY, '') || 'null'));
            const d = day || dailyDayKey();
            if (v && v.day === d && Number(v.at) > 0) return Number(v.at);
        } catch (e) { /* optional */ }
        return 0;
    }
    function writeAppQuestWait(at, day) {
        try {
            if (typeof GM_setValue !== 'function') return;
            const d = day || dailyDayKey();
            let keep = '';
            try {
                const cur = JSON.parse(String(GM_getValue(APP_QUEST_WAIT_KEY, '') || 'null'));
                if (cur && cur.day === d && cur.id) keep = String(cur.id);
            } catch (e) { /* optional */ }
            const rec = { day: d, at: Number(at) || 0 };
            if (keep) rec.id = keep;
            GM_setValue(APP_QUEST_WAIT_KEY, JSON.stringify(rec));
        } catch (e) { /* optional */ }
    }
    // 2.76.0: the quest id of the app quest wait, so the goals list can show
    // the weekly quest as waiting with the next look time.
    function readAppQuestWaitId(day) {
        try {
            if (typeof GM_getValue !== 'function') return '';
            const v = JSON.parse(String(GM_getValue(APP_QUEST_WAIT_KEY, '') || 'null'));
            const d = day || dailyDayKey();
            if (v && v.day === d && v.id) return String(v.id);
        } catch (e) { /* optional */ }
        return '';
    }
    function writeAppQuestWaitId(id, day) {
        try {
            if (typeof GM_setValue !== 'function') return;
            const d = day || dailyDayKey();
            let cur = null;
            try { cur = JSON.parse(String(GM_getValue(APP_QUEST_WAIT_KEY, '') || 'null')); } catch (e) { cur = null; }
            const rec = cur && cur.day === d ? cur : { day: d, at: 0 };
            if (id) rec.id = String(id);
            GM_setValue(APP_QUEST_WAIT_KEY, JSON.stringify(rec));
        } catch (e) { /* optional */ }
    }
    function appQuestHeaders(extra) {
        const out = { 'user-agent': APP_QUEST_UA, 'X-MSRewards-App': '1', 'X-Rewards-Source': 'msrewards-desktop' };
        if (extra) { for (const k in extra) { if (Object.prototype.hasOwnProperty.call(extra, k)) out[k] = extra[k]; } }
        return out;
    }
    function gmRequestText(url, opts) {
        const o = opts || {};
        return new Promise(function (resolve) {
            if (typeof GM_xmlhttpRequest !== 'function') { resolve(null); return; }
            let done = false;
            const fin = function (v) { if (done) return; done = true; resolve(v); };
            try {
                GM_xmlhttpRequest({
                    method: o.method || 'GET', url: url, timeout: o.timeout || 20000,
                    headers: o.headers || {}, data: o.body,
                    onload: function (res) { fin(res && res.status >= 200 && res.status < 300 ? String(res.responseText || '') : ''); },
                    onerror: function () { fin(null); },
                    ontimeout: function () { fin(null); }
                });
            } catch (e) { fin(null); }
        });
    }
    function appQuestParentIds(html) {
        const out = [];
        const re = /\/earn\/quest\/([A-Za-z0-9_%.-]*RewardsApp_weekly[A-Za-z0-9_%.-]*)/gi;
        let m;
        while ((m = re.exec(String(html || ''))) !== null) {
            let id = m[1];
            try { id = decodeURIComponent(id); } catch (e) { /* keep as is */ }
            if (id && out.indexOf(id) < 0) out.push(id);
        }
        return out;
    }
    function appQuestDeployId(html) {
        const t = String(html || '');
        const dpl = t.match(/[?&](?:amp;)?dpl=([A-Za-z0-9._-]+)/);
        if (dpl) return dpl[1];
        const build = t.match(/"buildId"\s*:\s*"([^"]{4,80})"/);
        if (build) return build[1];
        const mf = t.match(/\/_next\/static\/([^\/"']+)\/_buildManifest\.js/);
        return mf ? mf[1] : '';
    }
    function appQuestEarnTree() {
        const tree = ['', { children: ['(nav)', { children: ['earn', { children: ['PAGE', {}, null, null, 4096] }, null, null, 4096] }, null, null, 4096] }, null, null, 4112];
        return encodeURIComponent(JSON.stringify(tree));
    }
    // Read the step objects of a quest page fetched with the desktop app UA.
    // Each step is a flat object: ariaLabel ("10 points, The magic of samba"),
    // hash, href (the search link), isCompleted, isLocked, linkText, offerId.
    function appQuestKids(html) {
        const text = String(html || '').replace(/\\u([0-9a-f]{4})/gi, function (_, h) { return String.fromCharCode(parseInt(h, 16)); }).replace(/\\"/g, '"');
        const out = [];
        const seen = {};
        const re = /\{[^{}]*?"offerId"\s*:\s*"([A-Za-z0-9_]*_pcchild[^"]+)"[^{}]*?\}/g;
        let m;
        while ((m = re.exec(text)) !== null) {
            if (out.length >= 20) break;
            let o = null;
            try { o = JSON.parse(m[0].replace(/:\$undefined/g, ':null')); } catch (e) { o = null; }
            if (!o || !o.offerId || seen[o.offerId]) continue;
            seen[o.offerId] = true;
            const aria = String(o.ariaLabel || '').replace(/\s+/g, ' ').trim();
            const parts = aria.split(',');
            const title = (parts.length > 1 ? parts.slice(1).join(',') : aria).trim() || String(o.linkText || '').trim() || String(o.offerId);
            const pm = (String(o.linkText || '') + ' ' + aria).match(/(\d{1,4})\s*points?/i);
            out.push({
                offerId: String(o.offerId),
                hash: String(o.hash || ''),
                href: String(o.href || ''),
                title: title.slice(0, 80),
                points: pm ? parseInt(pm[1], 10) : 0,
                complete: o.isCompleted === true,
                locked: o.isLocked === true
            });
        }
        return out;
    }
    // 2.76.0: the app quest steps as a short list for the goals list.
    function questStepsFromKids(kids) {
        const list = Array.isArray(kids) ? kids : [];
        return list.map(function (k) {
            return { id: String(k.offerId), title: String(k.title || k.offerId).slice(0, 80), status: k.complete ? 'done' : (k.locked ? 'locked' : 'open') };
        });
    }
    async function completeAppQuest(win) {
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.document || !(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(w.document))) return false;
        if (appQuestBusy) return false;
        if (typeof GM_xmlhttpRequest !== 'function') return false;
        const now = Date.now();
        if (appQuestNextAt && now < appQuestNextAt) return false;
        // 2.75.0: the wait is saved too, so a page reload keeps it.
        const waitAt = readAppQuestWait();
        if (waitAt > now) { appQuestNextAt = waitAt; return false; }
        const tried = readTriedIds(APP_QUEST_TRIED_KEY);
        if (tried.some(function (x) { return /^parent:/.test(x); })) return false;
        appQuestBusy = true;
        try {
            const origin = (typeof rewardsBase === 'function') ? rewardsBase() : 'https://rewards.bing.com';
            const earnHtml = await gmRequestText(origin + '/earn', { headers: appQuestHeaders({ referer: origin + '/earn', Accept: 'text/html' }) });
            if (!earnHtml) return false;
            const parents = appQuestParentIds(earnHtml);
            if (!parents.length) { appQuestNextAt = now + APP_QUEST_WAIT_MS; writeAppQuestWait(appQuestNextAt); return false; }
            const actionId = await discoverReportAction(w);
            if (!actionId) { try { if (typeof writeAppQuestWaitId === 'function') writeAppQuestWaitId(parents[0]); } catch (e) { /* optional */ } appQuestNextAt = now + APP_QUEST_WAIT_MS; writeAppQuestWait(appQuestNextAt); return false; }
            const deployId = appQuestDeployId(earnHtml);
            const nowTried = tried.slice();
            let done = 0;
            let open = false;
            for (let i = 0; i < parents.length && i < 2; i += 1) {
                const parentId = parents[i];
                if (nowTried.indexOf('parent:' + parentId) >= 0) continue;
                const pageUrl = origin + '/earn/quest/' + encodeURIComponent(parentId);
                const questHtml = await gmRequestText(pageUrl, { headers: appQuestHeaders({ referer: origin + '/earn', Accept: 'text/html' }) });
                if (!questHtml) continue;
                const kids = appQuestKids(questHtml);
                try { if (kids.length && typeof noteQuestSteps === 'function' && typeof questStepsFromKids === 'function') noteQuestSteps(parentId, questStepsFromKids(kids)); } catch (e) { /* optional */ }
                if (!kids.length) {
                    nowTried.push('parent:' + parentId);
                    writeTriedIds(APP_QUEST_TRIED_KEY, nowTried);
                    continue;
                }
                const kid = kids.find(function (k) { return k.hash && !k.complete && !k.locked && nowTried.indexOf(k.offerId) < 0; });
                if (!kid) continue;
                open = true;
                if (/bing\.com\/search/i.test(kid.href)) {
                    await gmRequestText('https://www.bing.com/rewardsapp/ncheader', { headers: { 'x-rewards-source': 'msrewards-desktop', referer: 'https://www.bing.com/' } });
                    await gmRequestText('https://www.bing.com/rewardsapp/reportActivity', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'x-rewards-source': 'msrewards-desktop', referer: 'https://www.bing.com/' }, body: 'url=' + encodeURIComponent(kid.href) + '&V=web' });
                    await new Promise(function (res) { setTimeout(res, 2500); });
                } else if (kid.href) {
                    const link = /^https?:/i.test(kid.href) ? kid.href : origin + (kid.href.charAt(0) === '/' ? kid.href : '/' + kid.href);
                    await gmRequestText(link, { headers: appQuestHeaders({ referer: origin + '/earn' }) });
                    await new Promise(function (res) { setTimeout(res, 2000); });
                }
                const saHeaders = appQuestHeaders({
                    accept: 'text/x-component', 'content-type': 'text/plain;charset=UTF-8',
                    'next-action': actionId, 'next-router-state-tree': appQuestEarnTree(),
                    referer: pageUrl, origin: origin
                });
                if (deployId) saHeaders['x-deployment-id'] = deployId;
                const body = JSON.stringify([kid.hash, 11, { offerid: kid.offerId, isPromotional: '$undefined', timezoneOffset: String(new Date().getTimezoneOffset()) }]);
                const saText = await gmRequestText(origin + '/earn', { method: 'POST', headers: saHeaders, body: body });
                const accepted = !!(saText && /(^|\n)1:true/.test(saText));
                if (!accepted) { try { if (typeof writeAppQuestWaitId === 'function') writeAppQuestWaitId(parentId); } catch (e) { /* optional */ } appQuestNextAt = now + 5 * 60000; writeAppQuestWait(appQuestNextAt); continue; }
                await new Promise(function (res) { setTimeout(res, 2500); });
                const afterHtml = await gmRequestText(pageUrl, { headers: appQuestHeaders({ referer: origin + '/earn', Accept: 'text/html' }) });
                const after = afterHtml ? appQuestKids(afterHtml) : [];
                try { if (after.length && typeof noteQuestSteps === 'function' && typeof questStepsFromKids === 'function') noteQuestSteps(parentId, questStepsFromKids(after)); } catch (e) { /* optional */ }
                const still = after.some(function (k) { return k.offerId === kid.offerId; });
                const complete = !!afterHtml && (!still || after.some(function (k) { return k.offerId === kid.offerId && k.complete; }));
                nowTried.push(kid.offerId);
                nowTried.push('parent:' + parentId);
                writeTriedIds(APP_QUEST_TRIED_KEY, nowTried);
                if (complete) {
                    done += 1;
                    try { flashStatus('App quest step done: ' + kid.title + (kid.points > 0 ? ' (+' + kid.points + ' pts)' : '')); } catch (e) { /* optional */ }
                    try { noteAct('App quest: ' + kid.title, kid.points); } catch (e) { /* optional */ }
                }
            }
            if (!open && !nowTried.some(function (x) { return /^parent:/.test(x); })) { try { if (typeof writeAppQuestWaitId === 'function') writeAppQuestWaitId(parents[0]); } catch (e) { /* optional */ } appQuestNextAt = now + APP_QUEST_WAIT_MS; writeAppQuestWait(appQuestNextAt); }
            if (done > 0) { appQuestNextAt = 0; writeAppQuestWait(0); save(); render(); }
            return done > 0;
        } finally {
            appQuestBusy = false;
        }
    }
    // 2.69.0: the dashboard seasonal discovery (the winter wreath and other
    // seasonal cards) is a one-time click worth a few points.
    const DISCOVERY_TRIED_KEY = 'ra_discovery_tried_v1';
    let discoveryTriedAt = 0;
    let discoveryBusy = false;
    // ---- 2.51.0: Explore on Bing cards -------------------------------------
    // Each Explore on Bing card is a topic ("Find your next read", "Get
    // creative", ...). The card must be opened once to activate it, then the
    // right search term earns the 10 points; a random query does not. The
    // keyword map comes from the community list of 41 cards and the open-source
    // scripts that solve them (amit/Bing_Rewards, PointsHarvest).
    const EXPLORE_KEY = 'ra_explore_v1';
    const EXPLORE_RULES = [
        // 2.59.0: the live /earn Explore cards (beauty, bank, concerts, lyrics,
        // rental cars, cruises, internet, cell phone plans).
        { key: 'beauty', words: ['beauty', 'haircare', 'hair care', 'fragrance', 'perfume', 'makeup', 'skin care', 'skincare'], query: function () { return 'best beauty products'; } },
        { key: 'concert', words: ['concert', 'concerts', 'tickets for concerts', 'live music'], query: function () { return 'concert tickets near me'; } },
        // 2.71.0: the community term for "Take off soon" is "Affordable
        // flights to [city]". The term still carries "flights to new york"
        // for "Plan a quick getaway". "cheap flights to new york" is the
        // second term (EXPLORE_ALTS).
        { key: 'flight', words: ['affordable flight', 'flights to', 'take off soon', 'flight', 'getaway', 'vacation', 'travel', 'trip'], query: function () { return 'affordable flights to new york'; } },
        { key: 'weather', words: ['weather', 'temperature', 'climate', 'forecast'], query: function () { return 'weather in new york'; } },
        { key: 'book', words: ['book', 'read', 'reading', 'reviews'], query: function () { return 'book stores near me'; } },
        { key: 'craft', words: ['creative', 'diy', 'craft', 'supplies', 'kits'], query: function () { return 'fun art supplies'; } },
        { key: 'news', words: ['news', "what's new", 'latest', 'breaking'], query: function () { return 'latest news'; } },
        { key: 'job', words: ['job', 'roles', 'career', 'hiring', 'employment'], query: function () { return 'open roles at microsoft'; } },
        { key: 'shopping', words: ['deals', 'shopping', 'items', 'buy', 'purchase', 'tools'], query: function () { return 'tools kits'; } },
        { key: 'insurance', words: ['insurance', 'protect', 'coverage'], query: function () { return 'best insurance plans'; } },
        // 2.70.0: the rental cars card ("Drive your way") takes its own term
        // from the community list: "rental cars near me" (live: +10 points).
        // "deals on cars" stays for the old "Hit the road" card.
        { key: 'rental', words: ['rental', 'rental car', 'rental cars', 'rent a car', 'book rental', 'drive your way'], query: function () { return 'rental cars near me'; } },
        { key: 'car', words: ['hit the road', 'deals on cars', 'car', 'vehicle', 'auto', 'road', 'automotive', 'drive', 'rental'], query: function () { return 'deals on cars'; } },
        { key: 'credit-card', words: ['credit card', 'swipe', 'credit cards'], query: function () { return 'credit cards with top rewards and rates'; } },
        { key: 'internet', words: ['internet', 'broadband', 'wifi'], query: function () { return 'internet plans near me'; } },
        { key: 'home', words: ['home', 'upgrade', 'space', 'improvement', 'renovation'], query: function () { return 'home improvements'; } },
        { key: 'flower', words: ['flower', 'smile', 'bouquet'], query: function () { return 'flower delivery options'; } },
        // 2.70.0: "Catch the show" is the "Shows near me" card (community
        // list, live: +10 points). The extra words give this rule the lead
        // over the old concert rule.
        { key: 'show', words: ['concert', 'show', 'tickets', 'events', 'happening', 'tickets for concerts', 'catch the show'], query: function () { return 'shows near me'; } },
        { key: 'cruise', words: ['cruise', 'sail', 'destinations'], query: function () { return 'cruise deals and locations'; } },
        { key: 'word', words: ['meaning', 'definition', 'explain', 'vocabulary'], query: function () { return 'meaning of serendipity'; } },
        { key: 'pet', words: ['pet', 'furry', 'dog', 'cat'], query: function () { return 'pet food'; } },
        { key: 'food', words: ['restaurant', 'food', 'dining', 'eat', 'cook', 'recipe', 'bake'], query: function () { return 'restaurants near me'; } },
        { key: 'loan', words: ['loan', 'mortgage', 'financing', 'future', 'student loan'], query: function () { return 'student loan options'; } },
        { key: 'movie', words: ['movie', 'film', 'cinema', 'cast'], query: function () { return 'movie cast'; } },
        { key: 'sports', words: ['sports', 'scores', 'match', 'team', 'won', 'league', 'standings'], query: function () { return 'lakers vs celtics'; } },
        // 2.70.0: "Learn song lyrics" needs a song name with the word lyrics
        // ("Bing Lyrics <song>"); "lyrics of Shape of You" paid +10 live.
        { key: 'lyrics', words: ['lyrics', 'song', 'music'], query: function () { return 'lyrics of Shape of You'; } },
        { key: 'person', words: ['person', 'biography', 'who is', 'facts'], query: function () { return 'who is albert einstein'; } },
        { key: 'quote', words: ['quote', 'saying', 'wisdom', 'inspiration'], query: function () { return 'famous quotes'; } },
        { key: 'stock', words: ['stock', 'share', 'market', 'economy'], query: function () { return 'latest stock price for microsoft'; } },
        { key: 'hotel', words: ['hotel', 'stay', 'accommodation', 'resort'], query: function () { return 'hotels near me'; } },
        // 2.70.0: "Feeling symptoms?" is the health card ("Symptoms of [x]");
        // the plural word matched no rule before.
        { key: 'health', words: ['health', 'symptom', 'symptoms', 'medical', 'treatment'], query: function () { return 'symptoms of a cold'; } },
        { key: 'realestate', words: ['real estate', 'house', 'apartment', 'property'], query: function () { return 'real estate near me'; } },
        { key: 'currency', words: ['currency', 'conversion', 'exchange'], query: function () { return 'usd to eur exchange rate'; } },
        { key: 'gaming', words: ['gaming', 'game', 'video game', 'console', 'controller', 'xbox', 'playstation'], query: function () { return 'video game info'; } },
        { key: 'streaming', words: ['streaming', 'stream', 'platforms', 'bundles', 'tv show', 'series'], query: function () { return 'latest streaming platforms'; } },
        { key: 'phone', words: ['cell phone', 'phone plan', 'mobile', 'talk', 'text', 'carrier', 'cell plan'], query: function () { return 'cell phone plans'; } },
        { key: 'bank', words: ['bank', 'banking', 'checking', 'savings account', 'savings', 'account', 'financial'], query: function () { return 'checking account options'; } },
        { key: 'spot', words: ['spot', 'adventure', 'explore', 'new place', 'landmarks'], query: function () { return 'historical landmarks in new york'; } },
        { key: 'translate', words: ['translate', 'translation', 'language'], query: function () { return 'translate hello from english to spanish'; } },
        { key: 'credit-score', words: ['credit score', 'credit report', 'raise my credit', 'score'], query: function () { return 'raise my credit score'; } },
        { key: 'coupon', words: ['coupon', 'discount', 'save more', 'save'], query: function () { return 'coupons for laptops'; } },
        { key: 'sleep', words: ['sleep', 'mattress', 'mattresses', 'bed', 'bedding'], query: function () { return 'top rated mattresses'; } },
        { key: 'parking', words: ['parking', 'airport'], query: function () { return 'airport parking'; } },
        { key: 'jewelry', words: ['jewelry', 'jewellery', 'shine', 'necklace', 'ring', 'earrings', 'bracelet'], query: function () { return 'jewelry stores near me'; } },
        { key: 'tracking', words: ['track your delivery', 'tracking', 'ups'], query: function () { return 'ups tracking'; } },
        { key: 'time', words: ['what time is it', 'time in'], query: function () { return 'time in new york'; } }
    ];
    function exploreQueryFor(title, desc) {
        const text = String((title || '') + ' ' + (desc || '')).toLowerCase();
        let best = null;
        let bestN = 0;
        for (let i = 0; i < EXPLORE_RULES.length; i += 1) {
            const rule = EXPLORE_RULES[i];
            let n = 0;
            for (let k = 0; k < rule.words.length; k += 1) {
                const w = rule.words[k];
                const hit = w.indexOf(' ') >= 0 ? text.indexOf(w) >= 0 : new RegExp('\\b' + w + '\\b').test(text);
                if (hit) n += 1;
            }
            if (n > bestN) { bestN = n; best = rule; }
        }
        if (best) return { query: best.query(), key: best.key };
        const m = String(desc || '').match(/search\b.*?\b(?:for|to)\s+(.+?)(?:\.|$)/i);
        if (m && m[1].trim()) return { query: m[1].trim().slice(0, 80), key: 'desc' };
        const t = String(title || '').replace(/\s+/g, ' ').trim();
        return { query: t ? t.slice(0, 80) : 'bing rewards', key: 'title' };
    }
    // 2.70.0: a second search term per key. When the first search does not
    // credit the card (it stays open), the worker reports the card again and
    // tries this term once before it marks the card tried for the day.
    const EXPLORE_ALTS = {
        rental: 'rent a car',
        lyrics: 'Bing Lyrics Shape of You',
        show: 'concert tickets near me',
        flight: 'cheap flights to new york'
    };
    function exploreAltFor(key) {
        const k = String(key || '');
        return Object.prototype.hasOwnProperty.call(EXPLORE_ALTS, k) ? String(EXPLORE_ALTS[k]) : '';
    }
    function exploreCardInfo(node) {
        if (!node) return null;
        const text = String(node.textContent || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
        const label = String(node.getAttribute ? (node.getAttribute('aria-label') || '') : '').replace(/\s+/g, ' ').trim();
        const all = (text || label).trim();
        if (!all) return null;
        // 2.59.0: 'Unlocks tomorrow' cards are not work today (live /earn has 4).
        if (/(completed|locked|available tomorrow|unlocks tomorrow|coming soon)/i.test(all)) return null;
        let title = '';
        try {
            const kids = node.querySelectorAll ? node.querySelectorAll('h1, h2, h3, h4, strong, b, p, span, div') : [];
            for (let i = 0; i < kids.length && i < 30; i += 1) {
                const t = String(kids[i].textContent || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
                if (!t || t.length > 60 || /\d/.test(t)) continue;
                if (/^(pending|completed|done|locked|earn|claim|active|available|new|try it)$/i.test(t)) continue;
                if (t === all) continue;
                title = t;
                break;
            }
        } catch (e) { title = ''; }
        if (!title) {
            const m = all.match(/^([^.!?]{3,60}?)(?:\s+(?:earn|pending|completed|\+?\d))/i);
            title = m ? m[1].trim() : all.slice(0, 60).trim();
        }
        const ptsM = all.match(/(?:\+\s*)?(\d+)\s*(?:pts?|points?)\b/i) || all.match(/\+\s*(\d+)\b/);
        const points = ptsM ? Number(ptsM[1]) : null;
        const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
        if (!id) return null;
        return { id: id, title: title, desc: all, points: points, href: String(node.getAttribute ? (node.getAttribute('href') || '') : '') };
    }
    function exploreCardsFrom(doc) {
        const d = doc || document;
        const out = [];
        const seen = {};
        let nodes = [];
        try { nodes = d.querySelectorAll('section#exploreonbing a[href], a[href*="rwAutoFlyout=exb"], a[href*="exploreonbing"]'); } catch (e) { nodes = []; }
        for (let i = 0; i < nodes.length && out.length < 12; i += 1) {
            const node = nodes[i];
            if (node.closest && node.closest('#ra-host')) continue;
            if (node.getAttribute && node.getAttribute('aria-disabled') === 'true') continue;
            const info = exploreCardInfo(node);
            if (!info || seen[info.id]) continue;
            seen[info.id] = true;
            out.push(info);
        }
        return out;
    }
    function readExplore() {
        let raw = null;
        try { raw = JSON.parse(String(GM_getValue(EXPLORE_KEY, '') || 'null')); } catch (e) { raw = null; }
        const day = dailyDayKey();
        if (!raw || typeof raw !== 'object' || raw.day !== day) return { day: day, done: [], tried: [], retry: {}, current: null };
        return {
            day: day,
            done: Array.isArray(raw.done) ? raw.done.filter(function (x) { return typeof x === 'string'; }).slice(0, 20) : [],
            tried: Array.isArray(raw.tried) ? raw.tried.filter(function (x) { return typeof x === 'string'; }).slice(0, 20) : [],
            retry: raw.retry && typeof raw.retry === 'object' && !Array.isArray(raw.retry) ? raw.retry : {},
            current: raw.current && typeof raw.current === 'object' && raw.current.id ? raw.current : null
        };
    }
    function writeExplore(ex) {
        try { GM_setValue(EXPLORE_KEY, JSON.stringify(ex)); } catch (e) { /* storage blocked */ }
    }
    // 2.92.0: a failed Explore card is noted in today's log and tried again by
    // itself after a short wait (1 min, 2 min, 5 min). After 3 misses it rests
    // for the day.
    function exploreRetry(ex, id, title, now) {
        if (!ex || !id) return;
        if (ex.tried.indexOf(id) < 0) ex.tried.push(id);
        if (!ex.retry || typeof ex.retry !== 'object') ex.retry = {};
        const prev = ex.retry[id] && typeof ex.retry[id] === 'object' ? ex.retry[id] : null;
        const tries = (prev ? Number(prev.tries) || 0 : 0) + 1;
        const wait = [60000, 120000, 300000][Math.min(2, tries - 1)];
        if (tries < 3) {
            ex.retry[id] = { tries: tries, at: now + wait };
            try { noteRetry('Explore: ' + (title || 'card') + ' failed, retry in ' + Math.round(wait / 60000) + ' min'); } catch (e) { /* optional */ }
        } else {
            ex.retry[id] = { tries: tries, at: 0 };
            try { noteRetry('Explore: ' + (title || 'card') + ' failed ' + tries + ' times, skipped today'); } catch (e) { /* optional */ }
        }
    }
    function exploreTodo(doc, now) {
        const ex = readExplore();
        const t = now == null ? Date.now() : Number(now);
        let cards = exploreCardsFrom(doc);
        // 2.59.0: the flyout knows which Explore cards are open today. A card
        // that is locked until tomorrow or already done is never work.
        // 2.61.0: the flyout report cards carry the same lock state.
        const fly = typeof stats !== 'undefined' && stats && Array.isArray(stats.exploreCards) ? stats.exploreCards : [];
        const repCards = typeof stats !== 'undefined' && stats && stats.exploreReport && Array.isArray(stats.exploreReport.cards) ? stats.exploreReport.cards : [];
        // 3.0.5: the dashboard page has no Explore cards in the DOM. The flyout
        // report has the same cards with their title, offer id and hash, so the
        // quiet path can run from the dashboard tab too.
        if (!cards.length) {
            const seenFly = {};
            repCards.concat(fly).forEach(function (f) {
                if (!f || !f.title) return;
                const id = String(f.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
                if (!id || seenFly[id]) return;
                seenFly[id] = true;
                cards.push({ id: id, title: String(f.title), desc: String(f.description || f.title), points: f.points != null ? Number(f.points) : null, href: String(f.destination || '') });
            });
        }
        const byTitle = {};
        fly.concat(repCards).forEach(function (f) {
            const k = String(f && f.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            if (k && !byTitle[k]) byTitle[k] = f;
        });
        const todo = cards.filter(function (c) {
            if (ex.done.indexOf(c.id) >= 0) return false;
            if (ex.tried.indexOf(c.id) >= 0) {
                // 2.92.0: a failed card comes back after its retry wait (max 3 tries).
                const r = ex.retry && ex.retry[c.id];
                if (!r || (Number(r.tries) || 0) >= 3 || t < (Number(r.at) || 0)) return false;
            }
            const k = String(c.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            const f = byTitle[k];
            if (f && (f.complete || f.unlocked === false)) return false;
            return true;
        });
        return { ex: ex, cards: cards, todo: todo };
    }
    function dailySetResting(now) {
        const ds = dailySetToday();
        if (ds.finished) return true;
        if (ds.giveUpAt && now < ds.giveUpAt) return true;
        if (ds.current) return false;
        let cards = [];
        try { cards = dailySetCollect(document); } catch (e) { cards = []; }
        return !cards.length;
    }
    // 2.52.0: match an Explore on Bing card to its RSC offer by title, else the
    // first open Explore offer.
    function exploreOfferFor(title, offers) {
        const list = Array.isArray(offers) ? offers : [];
        if (!list.length) return null;
        const t = String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        let first = null;
        for (let i = 0; i < list.length; i += 1) {
            const o = list[i];
            if (!o || !o.hash) continue;
            if (!first) first = o;
            const ot = String(o.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            if (t && ot && (ot === t || ot.indexOf(t) >= 0 || t.indexOf(ot) >= 0)) return o;
        }
        return first;
    }
    // 2.61.0: match an Explore on Bing card to its flyout report entry by
    // title, else the first open card with a hash.
    function exploreReportFor(title, cards) {
        const list = Array.isArray(cards) ? cards : [];
        if (!list.length) return null;
        const t = String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        let first = null;
        for (let i = 0; i < list.length; i += 1) {
            const c = list[i];
            if (!c || !c.hash || c.complete || c.unlocked === false) continue;
            if (!first) first = c;
            const ct = String(c.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            if (t && ct && (ct === t || ct.indexOf(t) >= 0 || t.indexOf(ct) >= 0)) return c;
        }
        return first;
    }
    // 2.61.0: report an Explore on Bing card through the flyout's own report
    // endpoint. The flyout page sends the card hash to
    // /msrewards/api/v1/reportactivity with the channel and partner id from
    // the flyout JSON. This is the call that starts the card (isInProgress),
    // so the Bing homepage and the search page can finish it.
    function reportFlyoutActivity(win, entry, report) {
        return new Promise(function (resolve) {
            if (!entry || !entry.hash || !entry.offerId) { resolve(false); return; }
            const rep = report && typeof report === 'object' ? report : {};
            const body = JSON.stringify({
                ActivityType: entry.activityType || 'bingredirect',
                ActivitySubType: '',
                OfferId: entry.offerId,
                Channel: rep.channel || 'BingFlyout',
                PartnerId: rep.partnerId || 'BingRewards',
                UserId: rep.userId || '',
                AuthKey: entry.hash,
                ActivityCount: 1
            });
            const url = 'https://www.bing.com/msrewards/api/v1/reportactivity';
            const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json, text/plain, */*' };
            const okText = function (text) {
                try {
                    const j = JSON.parse(String(text || ''));
                    if (j && j.ErrorDetail && Number(j.ErrorDetail.ErrorCode) === 0) return true;
                } catch (e) { /* not json */ }
                return /"ErrorCode"\s*:\s*0\b/.test(String(text || ''));
            };
            if (typeof GM_xmlhttpRequest === 'function') {
                try {
                    GM_xmlhttpRequest({
                        method: 'POST', url: url, timeout: 12000, headers: headers, data: body,
                        onload: function (res) { resolve(!!res && res.status >= 200 && res.status < 300 && okText(res.responseText)); },
                        onerror: function () { resolve(false); },
                        ontimeout: function () { resolve(false); }
                    });
                    return;
                } catch (e) { /* fall through to fetch */ }
            }
            const w = win || (typeof window !== 'undefined' ? window : null);
            if (!w || typeof w.fetch !== 'function') { resolve(false); return; }
            try {
                w.fetch(url, { method: 'POST', credentials: 'include', headers: headers, body: body })
                    .then(function (r) { return r && r.ok ? r.text() : ''; })
                    .then(function (t) { resolve(okText(t)); })
                    .catch(function () { resolve(false); });
            } catch (e) { resolve(false); }
        });
    }
    // 2.76.0: quiet Explore. The card runs with background calls first: the
    // flyout report starts it, then the same report calls the Bing search
    // page sends (ncheader + reportActivity with the page IG, then the rdr=1
    // round with the second IG and the page category list). No tab and no
    // page refresh. Only when the card stays open does the hidden worker tab
    // open the search page once.
    function exploreSearchUrl(query, ig, work) {
        let url = 'https://www.bing.com/search?q=' + encodeURIComponent(query || 'bing rewards') + '&form=QBLH';
        if (ig) url += '&rdr=1&rdrig=' + encodeURIComponent(ig);
        if (work) url += '&ra=work';
        return url;
    }
    function explorePageInfo(html) {
        const h = String(html || '');
        const ig = (h.match(/\bIG\s*:\s*"([0-9A-Fa-f]{16,64})"/) || [])[1] || '';
        const iid = (h.match(/window\.data_iid\s*=\s*"([^"]+)"/) || [])[1] || '';
        const cg = (h.match(/window\["rw_mqs_cg"\]\s*=\s*"([^"]*)"/) || [])[1] || '';
        return { ig: ig, iid: iid, cg: cg };
    }
    function exploreGet(url) {
        return new Promise(function (resolve) {
            if (typeof GM_xmlhttpRequest !== 'function') { resolve(''); return; }
            let done = false;
            const fin = function (v) { if (done) return; done = true; resolve(v); };
            try {
                GM_xmlhttpRequest({
                    method: 'GET', url: url, timeout: 20000,
                    headers: { 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' },
                    onload: function (res) { fin(res && res.status >= 200 && res.status < 300 ? String(res.responseText || '') : ''); },
                    onerror: function () { fin(''); },
                    ontimeout: function () { fin(''); }
                });
            } catch (e) { fin(''); }
        });
    }
    function explorePost(url, body) {
        return new Promise(function (resolve) {
            if (typeof GM_xmlhttpRequest !== 'function') { resolve(false); return; }
            let done = false;
            const fin = function (ok) { if (done) return; done = true; resolve(ok); };
            try {
                GM_xmlhttpRequest({
                    method: 'POST', url: url, timeout: 15000,
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': '*/*' },
                    data: body,
                    onload: function (res) { fin(!!res && res.status >= 200 && res.status < 300); },
                    onerror: function () { fin(false); },
                    ontimeout: function () { fin(false); }
                });
            } catch (e) { fin(false); }
        });
    }
    function exploreWait(ms) {
        return new Promise(function (resolve) { setTimeout(resolve, ms); });
    }
    async function exploreBgSearch(query) {
        const q = String(query || 'bing rewards');
        const base = 'https://www.bing.com';
        const url1 = base + '/search?q=' + encodeURIComponent(q) + '&form=QBLH';
        const a = explorePageInfo(await exploreGet(url1));
        if (!a.ig) return { ok: false, ig: '' };
        await explorePost(base + '/rewardsapp/ncheader?ver=78994489&IID=SERP.5054&IG=' + encodeURIComponent(a.ig) + '&ajaxreq=1', 'wb=1;i=1;v=1');
        const ok1 = await explorePost(base + '/rewardsapp/reportActivity?IG=' + encodeURIComponent(a.ig) + '&IID=' + encodeURIComponent(a.iid || 'SERP.5064') + '&q=' + encodeURIComponent(q) + '&form=QBLH&cg=' + encodeURIComponent(a.cg) + '&ajaxreq=1', 'url=' + encodeURIComponent(url1) + '&V=web');
        const url2 = url1 + '&rdr=1&rdrig=' + encodeURIComponent(a.ig);
        const b = explorePageInfo(await exploreGet(url2));
        let ok2 = false;
        if (b.ig) {
            await explorePost(base + '/rewardsapp/ncheader?ver=78994489&IID=SERP.5054&IG=' + encodeURIComponent(b.ig) + '&ajaxreq=1', 'wb=1;i=1;v=1');
            ok2 = await explorePost(base + '/rewardsapp/reportActivity?IG=' + encodeURIComponent(b.ig) + '&IID=' + encodeURIComponent(b.iid || 'SERP.5060') + '&q=' + encodeURIComponent(q) + '&form=QBLH&rdr=1&rdrig=' + encodeURIComponent(a.ig) + '&cg=' + encodeURIComponent(b.cg || a.cg) + '&ajaxreq=1', 'url=' + encodeURIComponent(url2) + '&V=web');
        }
        return { ok: ok1 || ok2, ig: a.ig };
    }
    function fetchFlyoutJson() {
        return new Promise(function (resolve) {
            const url = 'https://www.bing.com/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards';
            const parse = function (text) { try { return JSON.parse(String(text || '')); } catch (e) { return null; } };
            if (typeof GM_xmlhttpRequest === 'function') {
                try {
                    GM_xmlhttpRequest({
                        method: 'GET', url: url, timeout: 15000,
                        headers: { Accept: 'application/json' },
                        onload: function (res) { try { if (typeof noteSuspendedText === 'function') noteSuspendedText(res && res.responseText, 'flyout'); } catch (e) { /* optional */ } resolve(res && res.status >= 200 && res.status < 300 ? parse(res.responseText) : null); },
                        onerror: function () { resolve(null); },
                        ontimeout: function () { resolve(null); }
                    });
                    return;
                } catch (e) { /* fall through */ }
            }
            if (typeof fetch !== 'function') { resolve(null); return; }
            try {
                fetch(url, { credentials: 'include', headers: { Accept: 'application/json' }, cache: 'no-store' })
                    .then(function (r) { return r && r.ok ? r.text().then(function (t) { try { if (typeof noteSuspendedText === 'function') noteSuspendedText(t, 'flyout'); } catch (e) { /* optional */ } return parse(t); }) : null; })
                    .then(function (d) { resolve(d || null); })
                    .catch(function () { resolve(null); });
            } catch (e) { resolve(null); }
        });
    }
    function exploreFlyoutState(data, cur) {
        const rep = data && typeof flyoutExploreReport === 'function' ? flyoutExploreReport(data) : null;
        const cards = rep && Array.isArray(rep.cards) ? rep.cards : [];
        const info = data && data.userInfo && typeof data.userInfo === 'object' ? data.userInfo : {};
        const points = info.balance != null && Number.isFinite(Number(info.balance)) ? Number(info.balance) : null;
        const t = String(cur && cur.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        let hit = null;
        for (let i = 0; i < cards.length; i += 1) {
            const c = cards[i];
            if (!c) continue;
            const ct = String(c.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            if (cur && cur.offerId && c.offerId === cur.offerId) { hit = c; break; }
            if (t && ct && (ct === t || ct.indexOf(t) >= 0 || t.indexOf(ct) >= 0)) { hit = c; break; }
        }
        return { card: hit, points: points };
    }
    function exploreCardCredited(st, beforePoints) {
        if (!st) return false;
        if (st.card && st.card.complete === true) return true;
        if (beforePoints != null && st.points != null && Number(st.points) > Number(beforePoints)) return true;
        return false;
    }
    let exploreQuietBusy = false;
    let explorePageCheck = null;
    async function exploreQuietCard(cur, entry, rep) {
        const before = cur.beforePoints != null ? Number(cur.beforePoints) : null;
        const activate = async function () {
            if (entry && entry.hash && typeof reportFlyoutActivity === 'function') {
                try { await reportFlyoutActivity(window, entry, rep); } catch (e) { /* optional */ }
            } else if (typeof reportBonusOfferAction === 'function' && typeof discoverReportAction === 'function' && typeof window !== 'undefined') {
                const offer = typeof exploreOfferFor === 'function' ? exploreOfferFor(cur.title, stats.exploreOffers) : null;
                if (offer && offer.hash) {
                    try {
                        const actionId = await discoverReportAction(window);
                        if (actionId) await reportBonusOfferAction(window, { offerId: offer.offerId, hash: offer.hash, activityType: offer.activityType || 11, isPromotional: false }, actionId);
                    } catch (e) { /* optional */ }
                }
            }
        };
        await activate();
        await exploreWait(1200);
        const sent = await exploreBgSearch(cur.query);
        await exploreWait(2500);
        if (exploreCardCredited(exploreFlyoutState(await fetchFlyoutJson(), cur), before)) return { ok: true, ig: sent.ig };
        await exploreWait(2000);
        if (exploreCardCredited(exploreFlyoutState(await fetchFlyoutJson(), cur), before)) return { ok: true, ig: sent.ig };
        // 3.0.6: the card is still open: report it again and try the second
        // term (the flyout search hint) once before the worker tab opens.
        if (cur.alt && !cur.retried) {
            cur.retried = true;
            cur.query = cur.alt;
            const ex = readExplore();
            if (ex.current && ex.current.id === cur.id) { ex.current.retried = true; ex.current.query = cur.alt; writeExplore(ex); }
            await activate();
            await exploreWait(1200);
            const sent2 = await exploreBgSearch(cur.query);
            await exploreWait(2500);
            if (exploreCardCredited(exploreFlyoutState(await fetchFlyoutJson(), cur), before)) return { ok: true, ig: sent2.ig || sent.ig };
            await exploreWait(2000);
            return { ok: exploreCardCredited(exploreFlyoutState(await fetchFlyoutJson(), cur), before), ig: sent2.ig || sent.ig };
        }
        return { ok: false, ig: sent.ig };
    }
    function maybeExploreQuiet(now) {
        if (typeof GM_xmlhttpRequest !== 'function') return false;
        if (exploreQuietBusy) return true;
        // 3.0.5: the Explore cards live on /earn; the quiet path works there too.
        if (!(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && !/^\/earn\/?$/i.test(String(location.pathname || ''))) return true;
        if (!dailySetResting(now)) return true;
        // Wait for the live flyout numbers before picking a card, so a done or
        // locked card is never picked from the page alone.
        if (!stats.exploreReport && !stats.exploreCards) return true;
        const t = exploreTodo(document, now);
        if (!t.todo.length) return true;
        const card = t.todo[0];
        const q = exploreQueryFor(card.title, card.desc);
        const rep = stats.exploreReport && Array.isArray(stats.exploreReport.cards) ? stats.exploreReport : null;
        const entry = rep && typeof exploreReportFor === 'function' ? exploreReportFor(card.title, rep.cards) : null;
        const ex = t.ex;
        ex.current = { id: card.id, title: card.title, offerId: entry && entry.offerId ? entry.offerId : '', query: q.query, key: q.key, alt: (entry && entry.hint ? entry.hint : '') || (typeof exploreAltFor === 'function' ? exploreAltFor(q.key) : ''), retried: false, ig: '', at: now, stage: 'bg', beforePoints: stats.points != null ? Number(stats.points) : null };
        writeExplore(ex);
        save();
        render();
        exploreQuietBusy = true;
        Promise.resolve().then(function () { return exploreQuietCard(ex.current, entry, rep); }).catch(function () { return { ok: false, ig: '' }; }).then(function (res) {
            exploreQuietBusy = false;
            const cur = readExplore();
            const c = cur.current;
            if (!c || c.id !== card.id) return;
            if (res && res.ok) {
                if (cur.done.indexOf(card.id) < 0) cur.done.push(card.id);
                try { noteAct('Explore: ' + card.title, card.points || 10); } catch (e) { /* optional */ }
                cur.current = null;
                writeExplore(cur);
                save();
                render();
                try { if (typeof fetchFlyoutStats === 'function') fetchFlyoutStats(true); } catch (e) { /* optional */ }
                return;
            }
            // The background calls did not credit the card: open the search
            // page once in the hidden worker tab (1 navigation, no /earn trip).
            c.stage = 'page';
            c.ig = res && res.ig ? res.ig : '';
            c.at = Date.now();
            writeExplore(cur);
            state.dailyOnly = true;
            state.dailyOnlyAt = Date.now();
            state.workTabPing = Date.now();
            try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', state.workTabPing); } catch (e) { /* storage blocked */ }
            save();
            const opened = openWorkTab(true, exploreSearchUrl(c.query, c.ig, true));
            if (!opened) {
                state.dailyOnly = false;
                state.dailyOnlyAt = 0;
                state.workTabPing = 0;
                const cur2 = readExplore();
                if (cur2.current && cur2.current.id === card.id) {
                    try { exploreRetry(cur2, card.id, card.title, Date.now()); } catch (e) { if (cur2.tried.indexOf(card.id) < 0) cur2.tried.push(card.id); }
                    cur2.current = null;
                    writeExplore(cur2);
                }
                save();
            }
            render();
        });
        return true;
    }
    let exploreActivate = null;
    // 2.61.0: the 2026-11 /dashboard page has no Explore cards; the cards live
    // on /earn. The Explore worker goes to /earn and checks the cards there.
    function exploreHome() {
        return rewardsBase() + '/earn?ra=work';
    }
    // Worker tab: report the card through the flyout report endpoint, open
    // the card (the homepage sends its own report), search the mapped term,
    // come back to /earn and check that the card or the points moved.
    // 2.76.0: the quiet path uses only the 'page' stage: the worker tab opens
    // the search page once, waits for the page's own reports, checks the
    // flyout JSON in the background and closes itself. The old stages stay
    // for a manager without GM_xmlhttpRequest.
    function tickExplore(now) {
        if (!state.workTab || state.running) return false;
        const ex = readExplore();
        const cur = ex.current;
        // 3.0.5: the quiet path runs in the background (stage 'bg'); never
        // navigate the worker away while it is working, or its calls die.
        if (cur && cur.stage === 'bg') {
            if (exploreQuietBusy) return true;
            if (cur.at && now - cur.at < 60000) return true;
            ex.current = null;
            writeExplore(ex);
            return false;
        }
        if (cur && cur.stage === 'page') {
            const info = searchInfo();
            const waited = now - (Number(cur.at) || now);
            if (!(info && info.q)) {
                // The worker tab is not on the search page yet: wait while the
                // page loads, then go to the search page once. A page that
                // never loads gives up after 30 s, so nothing loops.
                let loading = false;
                try { loading = !!(document && document.readyState && document.readyState !== 'complete'); } catch (e) { loading = false; }
                if (loading && waited < 30000) return true;
                if (waited > 30000) {
                    try { exploreRetry(ex, cur.id, cur.title, now); } catch (e) { if (ex.tried.indexOf(cur.id) < 0) ex.tried.push(cur.id); }
                    ex.current = null;
                    writeExplore(ex);
                    save();
                    render();
                    if (typeof shutdownWorker === 'function') shutdownWorker();
                    return true;
                }
                if (waited < 2500) return true;
                cur.at = now;
                writeExplore(ex);
                try { location.assign(exploreSearchUrl(cur.query, cur.ig, true)); } catch (e) { /* next tick */ }
                return true;
            }
            const ready = (hasResults() && waited >= 6000) || waited > 12000;
            if (!ready) return true;
            const mine = explorePageCheck && explorePageCheck.id === cur.id && explorePageCheck.at === cur.at;
            if (mine) {
                if (!explorePageCheck.done) return true;
                const res = explorePageCheck.res || {};
                explorePageCheck = null;
                if (res.ok) {
                    if (ex.done.indexOf(cur.id) < 0) ex.done.push(cur.id);
                    try { noteAct('Explore: ' + cur.title, cur.points || 10); } catch (e) { /* optional */ }
                } else if (cur.alt && !cur.retried) {
                    // 2.70.0: the card is still open: try the second term once.
                    cur.query = cur.alt;
                    cur.retried = true;
                    cur.ig = '';
                    cur.stage = 'page';
                    cur.at = now;
                    writeExplore(ex);
                    save();
                    render();
                    try { location.assign(exploreSearchUrl(cur.query, '', true)); } catch (e) { /* next tick */ }
                    return true;
                } else { try { exploreRetry(ex, cur.id, cur.title, now); } catch (e) { if (ex.tried.indexOf(cur.id) < 0) ex.tried.push(cur.id); } }
                ex.current = null;
                writeExplore(ex);
                save();
                render();
                if (typeof shutdownWorker === 'function') shutdownWorker();
                return true;
            }
            const before = cur.beforePoints != null ? Number(cur.beforePoints) : null;
            explorePageCheck = { id: cur.id, at: cur.at, done: false, res: null };
            Promise.resolve().then(function () { return fetchFlyoutJson(); }).then(function (data) {
                if (exploreCardCredited(exploreFlyoutState(data, cur), before)) return { ok: true };
                return exploreWait(2500).then(function () { return fetchFlyoutJson(); }).then(function (d2) {
                    return { ok: exploreCardCredited(exploreFlyoutState(d2, cur), before) };
                });
            }).catch(function () { return { ok: false }; }).then(function (res) {
                if (explorePageCheck && explorePageCheck.id === cur.id && explorePageCheck.at === cur.at) { explorePageCheck.res = res; explorePageCheck.done = true; }
            });
            return true;
        }
        if (cur) {
            if (cur.stage === 'activate') {
                if (exploreActivate && exploreActivate.id === cur.id && !exploreActivate.done && now - (Number(cur.at) || now) < 4000) return true;
                cur.stage = 'open';
                cur.at = now;
                writeExplore(ex);
                try { location.assign(cur.href); } catch (e) { /* next tick */ }
                return true;
            }
            if (cur.stage === 'open') {
                // 2.61.0: the Bing homepage needs a few seconds to send its own
                // reportActivity call before the search page can finish the card.
                if (now - (Number(cur.at) || now) < 4000) return true;
                cur.stage = 'search';
                cur.at = now;
                writeExplore(ex);
                try { location.assign('https://www.bing.com/search?q=' + encodeURIComponent(cur.query || 'bing rewards') + '&form=QBLH'); } catch (e) { /* next tick */ }
                return true;
            }
            if (cur.stage === 'search') {
                const info = searchInfo();
                const waited = now - (Number(cur.at) || now);
                // 2.61.0: the search page sends its own reportActivity call
                // (rdr=1) about 2.4 s after load. Wait 3.5 s so the card gets
                // credited before the worker goes back to the dashboard.
                const ready = (info && hasResults() && waited >= 3500) || waited > 9000;
                if (!ready) return true;
                // 3.0.8: on Edge the rewards page cannot run the script: check
                // the card with the live flyout numbers on the search page.
                if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) {
                    cur.stage = 'page';
                    cur.at = now;
                    writeExplore(ex);
                    return true;
                }
                cur.stage = 'verify';
                cur.at = now;
                writeExplore(ex);
                try { location.assign(exploreHome()); } catch (e) { /* next tick */ }
                return true;
            }
            if (cur.stage === 'verify') {
                if (!onDashboardPage(document)) {
                    try { location.assign(exploreHome()); } catch (e) { /* next tick */ }
                    return true;
                }
                // 2.61.0: the /dashboard page has no Explore cards: verify on /earn.
                if (/^\/dashboard\/?$/i.test(String(location.pathname || '')) && !exploreCardsFrom(document).length) {
                    try { location.assign(exploreHome()); } catch (e) { /* next tick */ }
                    return true;
                }
                if (now - (Number(cur.at) || now) < 5000) return true;
                const cards = exploreCardsFrom(document);
                const still = cards.filter(function (c) { return c.id === cur.id; })[0];
                const ptsUp = cur.beforePoints != null && stats.points != null && Number(stats.points) > Number(cur.beforePoints);
                // 2.54.0: never mark a card done when the page has not painted
                // the Explore cards yet. Wait up to 15 s, then mark it tried.
                let painted = false;
                try { painted = !!(document.querySelectorAll && document.querySelectorAll('section#exploreonbing a[href], a[href*="rwAutoFlyout=exb"], a[href*="exploreonbing"]').length); } catch (e) { painted = false; }
                const gone = painted && !still;
                if (gone || ptsUp) { if (ex.done.indexOf(cur.id) < 0) ex.done.push(cur.id); try { noteAct('Explore: ' + cur.title, cur.points || 10); } catch (e) { /* optional */ } }
                else if (painted && cur.alt && !cur.retried && typeof reportFlyoutActivity === 'function') {
                    // 2.70.0: the card is still open after the first search:
                    // report it again and try the second term once.
                    const rep = stats.exploreReport && Array.isArray(stats.exploreReport.cards) ? stats.exploreReport : null;
                    const entry = rep && typeof exploreReportFor === 'function' ? exploreReportFor(cur.title, rep.cards) : null;
                    cur.query = cur.alt;
                    cur.retried = true;
                    cur.stage = 'activate';
                    cur.at = now;
                    writeExplore(ex);
                    save();
                    render();
                    if (entry && entry.hash) {
                        exploreActivate = { id: cur.id, at: now, done: false };
                        Promise.resolve().then(function () { return reportFlyoutActivity(window, entry, rep); }).catch(function () { return false; }).then(function () {
                            if (exploreActivate && exploreActivate.id === cur.id) exploreActivate.done = true;
                        });
                    }
                    return true;
                }
                else if (painted) { try { exploreRetry(ex, cur.id, cur.title, now); } catch (e) { if (ex.tried.indexOf(cur.id) < 0) ex.tried.push(cur.id); } }
                else if (now - (Number(cur.at) || now) < 15000) return true;
                else { try { exploreRetry(ex, cur.id, cur.title, now); } catch (e) { if (ex.tried.indexOf(cur.id) < 0) ex.tried.push(cur.id); } }
                ex.current = null;
                writeExplore(ex);
                save();
                render();
                return true;
            }
        }
        // 2.76.0: the quiet path closes the worker on the search page: never
        // send it back to /earn when there is no card left.
        if (searchInfo()) return false;
        if (!onDashboardPage(document)) {
            try { location.assign(exploreHome()); } catch (e) { /* next tick */ }
            return true;
        }
        // 2.61.0: the /dashboard page has no Explore cards; go to /earn.
        if (/^\/dashboard\/?$/i.test(String(location.pathname || '')) && !exploreCardsFrom(document).length) {
            try { location.assign(exploreHome()); } catch (e) { /* next tick */ }
            return true;
        }
        if (!dailySetResting(now)) return false;
        // 3.0.5: wait for the flyout Explore data before picking a card. The
        // page numbers arrive first and have no hash; picking a card then
        // skips the flyout report and the card stays open.
        if (!stats.exploreReport && !stats.exploreCards) {
            if (!stats.at || (bootAt && now - bootAt < 12000)) return false;
        }
        // 2.61.0: wait for the live flyout numbers before picking a card, so a
        // done or locked card is never picked from the page alone.
        if (typeof stats.at === 'number' && !stats.at && !stats.exploreReport && !stats.exploreCards) return false;
        const t = exploreTodo(document, now);
        if (!t.todo.length) return false;
        const card = t.todo[0];
        const q = exploreQueryFor(card.title, card.desc);
        // 2.61.0: report the card through the flyout's own report endpoint
        // with the fresh hash from the flyout JSON, then open the card and
        // search the mapped term. The old RSC server action stays as fallback.
        const rep = stats.exploreReport && Array.isArray(stats.exploreReport.cards) ? stats.exploreReport : null;
        const entry = rep && typeof exploreReportFor === 'function' ? exploreReportFor(card.title, rep.cards) : null;
        const canFly = !!(entry && entry.hash && typeof reportFlyoutActivity === 'function');
        const offer = canFly ? null : (typeof exploreOfferFor === 'function' ? exploreOfferFor(card.title, stats.exploreOffers) : null);
        const canReport = canFly || !!(offer && offer.hash && typeof reportBonusOfferAction === 'function' && typeof discoverReportAction === 'function' && typeof window !== 'undefined');
        const dest = card.href || (entry && entry.destination) || 'https://www.bing.com/?rwAutoFlyout=exb';
        ex.current = { id: card.id, title: card.title, query: q.query, key: q.key, alt: (entry && entry.hint ? entry.hint : '') || (typeof exploreAltFor === 'function' ? exploreAltFor(q.key) : ''), retried: false, href: dest, at: now, stage: canReport ? 'activate' : 'open', beforePoints: stats.points != null ? Number(stats.points) : null };
        writeExplore(ex);
        save();
        render();
        if (canFly) {
            exploreActivate = { id: card.id, at: now, done: false };
            Promise.resolve().then(function () { return reportFlyoutActivity(window, entry, rep); }).catch(function () { return false; }).then(function () {
                if (exploreActivate && exploreActivate.id === card.id) exploreActivate.done = true;
            });
            return true;
        }
        if (canReport) {
            exploreActivate = { id: card.id, at: now, done: false };
            Promise.resolve().then(function () { return discoverReportAction(window); }).then(function (actionId) {
                if (!actionId) return false;
                return reportBonusOfferAction(window, { offerId: offer.offerId, hash: offer.hash, activityType: offer.activityType || 11, isPromotional: false }, actionId);
            }).catch(function () { return false; }).then(function () {
                if (exploreActivate && exploreActivate.id === card.id) exploreActivate.done = true;
            });
            return true;
        }
        try { location.assign(dest); } catch (e) { /* next tick */ }
        return true;
    }
    // Dashboard: open the hidden worker when Explore on Bing cards are pending.
    // 2.76.0: the quiet path runs the card with background calls first and
    // only opens the worker tab on the search page when the card stays open.
    function maybeExploreCards(now) {
        if (!state.autoDaily || state.autoPaused || state.running || state.workTab || state.paused) return false;
        if (!(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document))) return false;
        const t = exploreTodo(document, now);
        if (t.ex.current) {
            const curAt = Number(t.ex.current.at) || 0;
            // 2.76.0: a background attempt is short: drop it after 1 minute.
            if (t.ex.current.stage === 'bg' && curAt && now - curAt > 60000) {
                t.ex.current = null;
                writeExplore(t.ex);
            } else if (curAt && now - curAt > 5 * 60000) {
                // 2.54.0: a worker that died mid-card leaves current behind: after
                // 5 minutes drop it and try again instead of staying stuck all day.
                t.ex.current = null;
                writeExplore(t.ex);
            } else return false;
        }
        if (!t.todo.length) return false;
        if (state.dailyOnly && state.workTabPing && now - state.workTabPing < 90000) return false;
        if (typeof maybeExploreQuiet === 'function' && maybeExploreQuiet(now)) return true;
        // 3.0.8: on Edge the rewards page cannot run the script: no rewards work tab.
        if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) return false;
        state.dailyOnly = true;
        state.dailyOnlyAt = now;
        state.workTabPing = now;
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', now); } catch (e) { /* storage blocked */ }
        save();
        const opened = openWorkTab(true, exploreHome());
        if (!opened) { state.dailyOnly = false; state.dailyOnlyAt = 0; state.workTabPing = 0; save(); return false; }
        render();
        return true;
    }

    // ---- 2.51.0: Visual Search daily card ----------------------------------
    // The card credits 5 points when a visual search runs on Bing. The camera
    // page (bing.com/camera) has sample images; opening one of them is a real
    // visual search. The worker tab opens the camera page, builds the sample
    // link from the page's own template, opens it, then checks the card.
    const VISUAL_KEY = 'ra_visual_v1';
    const VISUAL_SAMPLE = 'https://r.bing.com/rp/hx-eea1zqtCz4K0bW2uH_oN7Fs4.jpg';
    let visualActivate = null;
    function visualSearchPending(st) {
        // 2.52.0: the Visual Search streak is the source of truth when the
        // payload carries it: done today = nothing to do, open = pending.
        const streaks = st && Array.isArray(st.streaks) ? st.streaks : [];
        for (let i = 0; i < streaks.length; i += 1) {
            const s = streaks[i];
            if (!s || !/visual.?search/i.test(String(s.partner || ''))) continue;
            if (s.isEnabled === false) break;
            if (s.isCurrentDayCompleted === true) return false;
            return true;
        }
        const goals = st && Array.isArray(st.goals) ? st.goals : [];
        for (let i = 0; i < goals.length; i += 1) {
            const g = goals[i];
            if (!g || g.id !== 'visual-search') continue;
            if (g.status === 'done') return false;
            if (g.progress && g.progress.max > 0 && g.progress.done >= g.progress.max) return false;
            return true;
        }
        return false;
    }
    function visualSearchUrlFrom(doc) {
        const d = doc || document;
        let link = null;
        try { link = d.querySelector('.vs_sample_img_link[data-baseurl], a.vs_sample_img_link'); } catch (e) { link = null; }
        let tpl = '';
        let img = '';
        if (link) {
            tpl = String(link.getAttribute('data-baseurl') || '');
            try {
                const im = link.querySelector('img');
                img = im ? String(im.getAttribute('sbi-hi-src') || im.getAttribute('src') || '') : '';
            } catch (e) { img = ''; }
        }
        if (!tpl) tpl = '/images/search?&view=detailv2&iss=%SBIPAGENAME%&FORM=%FORMCODE%&rtpu=%REDIRECTURL%&sbisrc=%SOURCE%&q=%IMAGEURL%&idpbck=1';
        if (!img) img = VISUAL_SAMPLE;
        let url = tpl.replace(/&amp;/g, '&')
            .replace(/%SBIPAGENAME%/g, 'SBI')
            .replace(/%FORMCODE%/g, 'SBICAM')
            .replace(/%REDIRECTURL%/g, '')
            .replace(/%SOURCE%/g, 'ImgDropper')
            .replace(/%IMAGEURL%/g, encodeURIComponent(img));
        if (!/^https?:/i.test(url)) url = 'https://www.bing.com' + (url.charAt(0) === '/' ? '' : '/') + url;
        return url;
    }
    // 2.55.0: real Visual Search through Bing's kblob endpoint (the same call
    // the camera page makes). It answers with a redirect URL that carries a
    // bcid; the visual search page credits the daily card. Returns the URL or
    // null when Bing does not answer with one.
    function visualSearchKblobUrl(imageUrl) {
        const img = String(imageUrl || VISUAL_SAMPLE);
        return 'https://www.bing.com/images/kblob?iss=sbi&form=SBIHMP&sbisrc=UrlPaste&vsimg=' + encodeURIComponent(img) + '&imgurl=' + encodeURIComponent(img);
    }
    function visualSearchKblobBody(boundary) {
        return '--' + boundary + '\r\nContent-Disposition: form-data; name="cbir"\r\n\r\nsbi\r\n--' + boundary + '\r\nContent-Disposition: form-data; name="imageBin"\r\n\r\n\r\n--' + boundary + '\r\nContent-Disposition: form-data; name="imgurl"\r\n\r\n\r\n--' + boundary + '--\r\n';
    }
    function parseVisualSearchRedirect(data) {
        const text = String(data == null ? '' : data);
        if (!text) return null;
        let raw = '';
        try { const j = JSON.parse(text); if (j && typeof j.redirectUrl === 'string') raw = j.redirectUrl; } catch (e) { raw = ''; }
        if (!raw) { const m = text.match(/"redirectUrl"\s*:\s*"([^"]+)"/); if (m) raw = m[1]; }
        if (!raw || raw.indexOf('bcid=') < 0) return null;
        raw = raw.replace(/\\u002f/gi, '/').replace(/\\u0026/gi, '&').replace(/\\\//g, '/');
        let url = raw;
        if (!/^https?:/i.test(url)) url = 'https://www.bing.com' + (url.charAt(0) === '/' ? '' : '/') + url;
        let bcid = '';
        let query = '';
        try { const u = new URL(url); bcid = u.searchParams.get('bcid') || ''; query = u.searchParams.get('q') || ''; } catch (e) { bcid = ''; }
        if (!bcid) return null;
        return { url: url, bcid: bcid, query: query };
    }
    function visualSearchFromKblob(imageUrl) {
        return new Promise(function (resolve) {
            const url = visualSearchKblobUrl(imageUrl);
            const boundary = '----WebKitFormBoundary' + Math.random().toString(16).slice(2, 18);
            const body = visualSearchKblobBody(boundary);
            const headers = { Accept: 'application/json', 'Content-Type': 'multipart/form-data; boundary=' + boundary, Referer: 'https://www.bing.com/visualsearch', Origin: 'https://www.bing.com' };
            const done = function (ok, text) { resolve(ok ? parseVisualSearchRedirect(text) : null); };
            let sameOrigin = false;
            try { sameOrigin = /^(www\.)?bing\.com$/i.test(location.hostname); } catch (e) { sameOrigin = false; }
            const viaFetch = function () {
                fetch(url, { method: 'POST', credentials: 'include', headers: headers, body: body })
                    .then(function (r) { return r.text().then(function (t) { done(r.ok, t); }); })
                    .catch(function () { done(false, null); });
            };
            try {
                if (sameOrigin && typeof fetch === 'function') viaFetch();
                else if (typeof GM_xmlhttpRequest === 'function') {
                    GM_xmlhttpRequest({ method: 'POST', url: url, headers: headers, data: body, timeout: 20000, onload: function (res) { done(res.status >= 200 && res.status < 300, res.responseText); }, onerror: function () { done(false, null); }, ontimeout: function () { done(false, null); } });
                } else if (typeof fetch === 'function') viaFetch();
                else done(false, null);
            } catch (e) { done(false, null); }
        });
    }
    function readVisual() {
        let raw = null;
        try { raw = JSON.parse(String(GM_getValue(VISUAL_KEY, '') || 'null')); } catch (e) { raw = null; }
        const day = dailyDayKey();
        if (!raw || typeof raw !== 'object' || raw.day !== day) return { day: day, stage: '', at: 0, tried: false, done: false, beforePoints: null, activation: '', kblobTried: false };
        return { day: day, stage: typeof raw.stage === 'string' ? raw.stage : '', at: Number(raw.at) || 0, tried: raw.tried === true, done: raw.done === true, beforePoints: raw.beforePoints != null ? Number(raw.beforePoints) : null, activation: typeof raw.activation === 'string' ? raw.activation : '', kblobTried: raw.kblobTried === true };
    }
    function writeVisual(v) {
        try { GM_setValue(VISUAL_KEY, JSON.stringify(v)); } catch (e) { /* storage blocked */ }
    }
    function tickVisual(now) {
        if (!state.workTab || state.running) return false;
        const v = readVisual();
        if (v.done || v.tried) return false;
        if (v.stage === 'activate') {
            if (visualActivate && visualActivate.day === v.day && !visualActivate.done && now - (Number(v.at) || now) < 4000) return true;
            v.stage = 'camera';
            v.at = now;
            writeVisual(v);
            try { location.assign('https://www.bing.com/camera'); } catch (e) { /* next tick */ }
            return true;
        }
        if (v.stage === 'camera') {
            let path = '';
            try { path = String(location.pathname || ''); } catch (e) { path = ''; }
            if (!/\/camera\b/i.test(path)) {
                if (now - (v.at || now) < 2500) return true;
                v.at = now;
                writeVisual(v);
                try { location.assign('https://www.bing.com/camera'); } catch (e) { /* next tick */ }
                return true;
            }
            let ready = false;
            try { ready = !!document.querySelector('.vs_sample_img_link'); } catch (e) { ready = false; }
            if (!ready && now - (v.at || now) < 9000) return true;
            // 2.55.0: no sample link on the camera page: ask Bing's kblob
            // endpoint for a real visual search URL, then fall back to the
            // sample template when it does not answer.
            if (!ready && !v.kblobTried && typeof visualSearchFromKblob === 'function') {
                v.kblobTried = true;
                v.at = now;
                writeVisual(v);
                visualSearchFromKblob(VISUAL_SAMPLE).then(function (hit) {
                    const cur = readVisual();
                    if (cur.done || cur.tried || cur.stage !== 'camera') return;
                    cur.stage = 'result';
                    cur.at = Date.now();
                    writeVisual(cur);
                    try { location.assign(hit && hit.url ? hit.url : visualSearchUrlFrom(document)); } catch (e) { /* next tick */ }
                });
                return true;
            }
            const url = visualSearchUrlFrom(document);
            v.stage = 'result';
            v.at = now;
            writeVisual(v);
            try { location.assign(url); } catch (e) { /* next tick */ }
            return true;
        }
        if (v.stage === 'result') {
            if (now - (v.at || now) < 6500) return true;
            v.stage = 'verify';
            v.at = now;
            writeVisual(v);
            // 3.0.8: on Edge the rewards page cannot run the script: verify
            // with the live flyout numbers on the Bing tab instead.
            if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) {
                try { fetchFlyoutStats(true); } catch (e) { /* optional */ }
            } else {
                try { location.assign(rewardsBase() + '/?ra=work'); } catch (e) { /* next tick */ }
            }
            return true;
        }
        if (v.stage === 'verify') {
            if (!onDashboardPage(document) && !((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost())) {
                try { location.assign(rewardsBase() + '/?ra=work'); } catch (e) { /* next tick */ }
                return true;
            }
            if (now - (v.at || now) < 5000) return true;
            const ptsUp = v.beforePoints != null && stats.points != null && Number(stats.points) > Number(v.beforePoints);
            // 2.54.0: only fresh numbers (read after this verify stage started)
            // can say the visual search is done. No fresh read: wait, then try
            // again later instead of marking it done without proof.
            const fresh = !!(stats.at && stats.at > (Number(v.at) || 0));
            if (ptsUp) v.done = true;
            else if (!fresh) {
                if (now - (v.at || now) < 20000) return true;
                v.tried = true;
            } else {
                const still = visualSearchPending(stats);
                if (!still) v.done = true; else v.tried = true;
            }
            v.stage = '';
            v.at = 0;
            writeVisual(v);
            save();
            render();
            return true;
        }
        if (!(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document))) return false;
        if (!visualSearchPending(stats)) return false;
        if (!dailySetResting(now)) return false;
        // 2.52.0: report the Visual Search activation offer first (the same
        // server action the Rewards page uses), then open the camera page.
        const act = stats.visualActivation && !v.activation ? stats.visualActivation : null;
        const canReport = !!(act && act.hash && typeof reportBonusOfferAction === 'function' && typeof discoverReportAction === 'function' && typeof window !== 'undefined');
        v.stage = canReport ? 'activate' : 'camera';
        v.at = now;
        v.beforePoints = stats.points != null ? Number(stats.points) : null;
        v.kblobTried = false;
        writeVisual(v);
        save();
        render();
        if (canReport) {
            visualActivate = { day: v.day, at: now, done: false };
            Promise.resolve().then(function () { return discoverReportAction(window); }).then(function (actionId) {
                if (!actionId) return false;
                return reportBonusOfferAction(window, { offerId: act.offerId, hash: act.hash, activityType: act.activityType || 11, isPromotional: act.isPromotional === true }, actionId);
            }).catch(function () { return false; }).then(function (ok) {
                const cur = readVisual();
                cur.activation = ok ? 'sent' : 'failed';
                writeVisual(cur);
                if (visualActivate && visualActivate.day === v.day) visualActivate.done = true;
            });
            return true;
        }
        try { location.assign('https://www.bing.com/camera'); } catch (e) { /* next tick */ }
        return true;
    }
    function maybeVisualSearch(now) {
        if (!state.autoDaily || state.autoPaused || state.running || state.workTab || state.paused) return false;
        if (!(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document))) return false;
        const v = readVisual();
        if (v.done || v.tried) return false;
        if (v.stage) {
            // 2.54.0: a worker that died mid-flow leaves stage behind: after
            // 5 minutes drop it and try again.
            if (v.at && now - v.at > 5 * 60000) { v.stage = ''; v.at = 0; writeVisual(v); }
            else return false;
        }
        if (!visualSearchPending(stats)) return false;
        if (state.dailyOnly && state.workTabPing && now - state.workTabPing < 90000) return false;
        state.dailyOnly = true;
        state.dailyOnlyAt = now;
        state.workTabPing = now;
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', now); } catch (e) { /* storage blocked */ }
        save();
        const opened = openWorkTab();
        if (!opened) { state.dailyOnly = false; state.dailyOnlyAt = 0; state.workTabPing = 0; save(); return false; }
        render();
        return true;
    }

    function maybeCompleteExtrasRsc(now) {
        const t = now == null ? Date.now() : now;
        if (extrasBusy) return;
        if (t - extrasTriedAt < 45000) return;
        extrasTriedAt = t;
        // 2.51.0: the 2026-11 API is gone (401): do not wait for its lists.
        // Only wait a few seconds for the first stats read, then use the RSC
        // offers directly.
        if (!Array.isArray(stats.bonusOffers) && !Array.isArray(stats.punchCards) && (!bootAt || t - bootAt < 12000)) {
            extrasTriedAt = t - 40000; // retry in 5 s
            return;
        }
        extrasBusy = true;
        const finish = function () {
            extrasBusy = false;
            state.bonusDay = dailyDayKey();
            save();
            render();
        };
        try {
            completeBonusOffersRsc(window)
                .catch(function () { /* optional */ })
                .then(function () { return completePunchCardsRsc(window); })
                .then(function () { return completeAppQuest(window); })
                .then(finish, finish);
        } catch (e) { finish(); }
    }
    // ---- 2.69.0: the dashboard seasonal discovery ---------------------------
    // The dashboard carries a seasonal discovery card (for example the
    // Christmas wreath: "Light up the Christmas wreath's star", 5 points).
    // The RSC payload has the discovery object with the button label, the
    // points and the completed flag. The page's own button claims it.
    function discoveryFromRsc(html) {
        const raw = flightText(html);
        const text = raw || String(html == null ? '' : html).replace(/\\"/g, '"');
        const out = [];
        const seen = {};
        if (!text) return out;
        const limit = Math.min(text.length, 1500000);
        let cursor = 0;
        while (cursor < limit && out.length < 8) {
            const anchor = text.indexOf('"discovery"', cursor);
            if (anchor < 0 || anchor >= limit) break;
            cursor = anchor + 11;
            let obj = null;
            try {
                const block = jsonBlockAt(text.slice(anchor, Math.min(limit, anchor + 400000)), 'discovery');
                if (block) obj = JSON.parse(block.replace(/"\$undefined"/g, 'null'));
            } catch (e) { obj = null; }
            if (!obj || typeof obj !== 'object') continue;
            const offerId = typeof obj.offerId === 'string' ? obj.offerId : '';
            if (!/^Discovery_/i.test(offerId) || seen[offerId]) continue;
            seen[offerId] = true;
            out.push({
                offerId: offerId,
                hash: String(obj.hash || ''),
                points: Number(obj.points) || 0,
                isCompleted: obj.isCompleted === true,
                themeId: String(obj.themeId || ''),
                buttonAriaLabel: String(obj.buttonAriaLabel || ''),
                completedAriaLabel: String(obj.completedAriaLabel || ''),
                toastDescription: String(obj.toastDescription || '')
            });
        }
        return out;
    }
    function discoveryButton(doc, d) {
        const dd = doc || document;
        const label = String(d && d.buttonAriaLabel || '').trim();
        try {
            if (label) {
                const btns = dd.querySelectorAll('button[aria-label]');
                for (let i = 0; i < btns.length && i < 80; i += 1) {
                    const b = btns[i];
                    if (b.closest && b.closest('#ra-host')) continue;
                    if (String(b.getAttribute('aria-label') || '').trim() === label) return b;
                }
            }
            const med = dd.querySelectorAll('button[class*="seasonalMedallionDecoration"]');
            for (let i = 0; i < med.length && i < 8; i += 1) {
                const b = med[i];
                if (b.closest && b.closest('#ra-host')) continue;
                const ph = b.getAttribute ? b.getAttribute('data-phase') : '';
                if (ph && ph !== 'idle') continue;
                return b;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    function discoveryClaimed(doc, d) {
        const dd = doc || document;
        const label = String(d && d.completedAriaLabel || '').trim();
        try {
            if (label) {
                const btns = dd.querySelectorAll('button[aria-label]');
                for (let i = 0; i < btns.length && i < 80; i += 1) {
                    if (String(btns[i].getAttribute('aria-label') || '').trim() === label) return true;
                }
            }
            const med = dd.querySelectorAll('button[class*="seasonalMedallionDecoration"]');
            for (let i = 0; i < med.length && i < 8; i += 1) {
                const ph = med[i].getAttribute ? med[i].getAttribute('data-phase') : '';
                if (ph && ph !== 'idle') return true;
            }
        } catch (e) { /* page mid-render */ }
        return false;
    }
    async function completeDiscovery(win) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.document || !onDashboardPage(w.document)) return false;
        if (discoveryBusy) return false;
        discoveryBusy = true;
        try {
            let html = '';
            try { html = w.document.documentElement ? w.document.documentElement.innerHTML : ''; } catch (e) { html = ''; }
            let list = discoveryFromRsc(html);
            if (!list.length) {
                try {
                    const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((w.location && w.location.origin) || 'https://rewards.bing.com');
                    const r = await rf(w, origin + '/dashboard', { credentials: 'include', cache: 'no-store' });
                    if (r && r.ok) list = discoveryFromRsc(await r.text());
                } catch (e) { list = []; }
            }
            const open = list.filter(function (d) { return d && !d.isCompleted && d.points > 0; });
            if (!open.length) return false;
            const tried = readTriedIds(DISCOVERY_TRIED_KEY);
            const pick = open.filter(function (d) { return tried.indexOf(d.offerId) < 0; })[0];
            if (!pick) return false;
            const btn = discoveryButton(w.document, pick);
            if (!btn) return false;
            const before = stats && stats.points != null ? Number(stats.points) : null;
            pressNode(btn);
            await new Promise(function (res) { setTimeout(res, 4500); });
            const nextTried = tried.slice();
            if (nextTried.indexOf(pick.offerId) < 0) nextTried.push(pick.offerId);
            writeTriedIds(DISCOVERY_TRIED_KEY, nextTried);
            const up = before != null && stats && stats.points != null && Number(stats.points) > before;
            const claimed = discoveryClaimed(w.document, pick) || up;
            if (claimed) {
                try { flashStatus('Discovery +' + pick.points + ' pts'); } catch (e) { /* optional */ }
                try { noteAct('Discovery', pick.points); } catch (e) { /* optional */ }
                try { if (typeof fetchFlyoutStats === 'function') fetchFlyoutStats(true); } catch (e) { /* optional */ }
            }
            return claimed;
        } catch (e) {
            return false;
        } finally {
            discoveryBusy = false;
        }
    }
    function maybeDiscovery(now) {
        const t = now == null ? Date.now() : now;
        if (discoveryBusy) return;
        if (t - discoveryTriedAt < 45000) return;
        discoveryTriedAt = t;
        try {
            completeDiscovery(typeof window !== 'undefined' ? window : null).catch(function () { /* retried in 45 s */ });
        } catch (e) { /* optional */ }
    }
    // 2.46.0: menu command. Run the Daily set, More activities, punch card
    // steps and claims now, without waiting for the 45 s pass.
    function runDailyNow() {
        // 3.0.9: a suspended account never runs again.
        if (typeof suspendedNow === 'function' && suspendedNow()) { flashStatus('Account suspended — automation stopped'); return false; }
        // 3.0.7: in the app window the button asks the app to run the daily tasks.
        if (APP_VIEWER) { appCommand('daily'); return true; }
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document))) {
            rscTriedAt = 0;
            extrasTriedAt = 0;
            discoveryTriedAt = 0;
            appQuestNextAt = 0;
            writeAppQuestWait(0);
            claimTriedAt = 0;
            claimEdgeAt = 0;
            try { maybeCompleteDailySetRsc(Date.now()); } catch (e) { /* optional */ }
            try { maybeCompleteExtrasRsc(Date.now()); } catch (e) { /* optional */ }
            try { maybeDiscovery(Date.now()); } catch (e) { /* optional */ }
            try { maybeClaim(); } catch (e) { /* optional */ }
            try { maybeClaimEdge(Date.now()); } catch (e) { /* optional */ }
            try { maybeExploreQuiet(Date.now()); } catch (e) { /* optional */ }
            return true;
        }
        state.dailyOnly = true;
        state.dailyOnlyAt = Date.now();
        state.workTabPing = Date.now();
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', state.workTabPing); } catch (e) { /* storage blocked */ }
        save();
        const opened = openWorkTab(true, DAILY_URL);
        if (!opened) {
            state.dailyOnly = false;
            state.dailyOnlyAt = 0;
            state.workTabPing = 0;
            save();
            render();
            return false;
        }
        render();
        return true;
    }

    // The Daily set disclosure starts collapsed in the 2026-09 layout; open it so
    // the card links mount. Returns true when it clicked a collapsed trigger.
    function dailySetExpand(doc) {
        const d = doc || document;
        try {
            const triggers = d.querySelectorAll('section#dailyset button[slot="trigger"], section#dailyset button[aria-expanded="false"], #dailyset button[aria-expanded="false"]');
            for (let i = 0; i < triggers.length && i < 4; i += 1) {
                const node = triggers[i];
                if (node.closest && node.closest('#ra-host')) continue;
                try { node.click(); return true; } catch (e) { /* ignore */ }
            }
        } catch (e) { /* page mid-render */ }
        return false;
    }
    // DOM: every clickable Daily set card on the page, deduplicated by title.
    function dailySetCollect(doc) {
        const out = [];
        const seen = {};
        const structured = dailySetCardsFromLinks(doc);
        for (let s = 0; s < structured.length; s += 1) { seen[structured[s].id] = true; out.push(structured[s]); }
        let nodes = [];
        try { nodes = doc.querySelectorAll('a, button, [role="button"], [role="link"], [role="menuitem"], li, article, [class*="card" i], [class*="Card"]'); } catch (e) { nodes = []; }
        for (let i = 0; i < nodes.length && out.length < 12; i += 1) {
            const node = nodes[i];
            if (node.closest && node.closest('#ra-host')) continue;
            // 2.58.0: Keep earning, Quests, Explore, Level up and Streaks cards
            // are not Daily set cards (on /earn they can share quiz names).
            if (node.closest && node.closest('#moreactivities, #quests, #exploreonbing, #levelup, #streaks, #microsoft')) continue;
            const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
            if (!text || text.length > 140) continue;
            const info = dailySetTitleOf(text);
            if (!info || seen[info.id]) continue;
            const known = /(daily poll|warpspeed quiz|upcoming sporting events|wrapped quiz|test your smarts|holiday movie night|movie night|this or that|conjunto diario|set diario|encuesta diaria)/i.test(text);
            if (!known && !inDailySetBox(node)) continue;
            // Descend to the innermost element of the card: that leaf holds the
            // click, and its closest anchor holds the link.
            let leaf = node;
            try {
                for (let depth = 0; depth < 8; depth += 1) {
                    let next = null;
                    const kids = leaf.querySelectorAll ? leaf.querySelectorAll('*') : [];
                    for (let k = 0; k < kids.length && k < 40; k += 1) {
                        const kidInfo = dailySetTitleOf((kids[k].textContent || '').replace(/\s+/g, ' ').trim());
                        if (kidInfo && kidInfo.id === info.id) { next = kids[k]; break; }
                    }
                    if (!next) break;
                    leaf = next;
                }
            } catch (e) { leaf = node; }
            let href = '';
            try {
                const anchor = leaf.tagName === 'A' ? leaf : (leaf.closest ? leaf.closest('a[href]') : null);
                if (anchor && anchor.getAttribute) href = anchor.getAttribute('href') || '';
            } catch (e) { href = ''; }
            seen[info.id] = true;
            const clean = dailySetCardTitle(leaf, text);
            const title = clean || info.title;
            const id = clean ? dailySetSlug(clean) : info.id;
            if (!id || seen[id]) continue;
            seen[id] = true;
            const done = /(?:^|[^a-z])(?:completed|done)(?:[^a-z]|$)/i.test(text) || /[\u2713\u2714]/.test(text);
            out.push({ id: id, title: title, points: info.points, href: href, done: done, node: leaf });
        }
        return out;
    }
    // 2.28.0: a Daily set card is an activity (poll, quiz, link), not a page to
    // visit and leave. On the activity page pick the next answer control that
    // was not tried yet, press the Submit / Vote / Next button and watch for the
    // page's own success marker; when it shows, the card is done. Pure DOM
    // readers so the whole flow is testable without a browser.
    // 2.32.0: the Bing quiz widget lives on a bing.com/search page. Each option
    // is a link inside .btq_opt whose href carries WQCI / WQSCORE; the right
    // answer has WQSCORE:"1" (wrong ones "0"). After an answer the panel
    // .btq_card.btq_ansP holds the Next button (.btq_nxtQues button) or, on the
    // last question, the "View results" link (href with WQId / WQOskey).
    function bingQuizOptionScore(href) {
        const h = String(href == null ? '' : href);
        let d = h;
        try { d = decodeURIComponent(h); } catch (e) { d = h; }
        let m = /WQSCORE[:=]"?'?(\d+)/i.exec(d);
        if (m) return parseInt(m[1], 10) || 0;
        m = /WQSCORE%3A%22(\d+)%22/i.exec(h);
        return m ? (parseInt(m[1], 10) || 0) : 0;
    }
    function bingQuizOptions(doc) {
        const out = [];
        try {
            const nodes = doc.querySelectorAll('.btq_opt a[href*="WQCI"], .btq_opt a[href*="WQSCORE"], a[href*="WQCI"], a[href*="WQSCORE"]');
            for (let i = 0; i < nodes.length && out.length < 12; i += 1) {
                const n = nodes[i];
                if (n.closest && n.closest('#ra-host')) continue;
                const href = n.getAttribute ? (n.getAttribute('href') || '') : '';
                out.push({ node: n, href: href, score: bingQuizOptionScore(href), text: activityOptionText(n) });
            }
        } catch (e) { /* page mid-render */ }
        return out;
    }
    // The option whose link says WQSCORE:"1", or null when no option is marked.
    function bingQuizBest(doc) {
        const opts = bingQuizOptions(doc);
        let best = null;
        for (let i = 0; i < opts.length; i += 1) {
            if (opts[i].score > 0 && (!best || opts[i].score > best.score)) best = opts[i];
        }
        return best;
    }
    // Answer panel controls: Next question button first, then View results link.
    function bingQuizControl(doc) {
        try {
            const ans = doc.querySelector('.btq_card.btq_ansP') || doc;
            const nb = ans.querySelector ? ans.querySelector('.btq_nxtQues button, .btq_nxtQues a') : null;
            if (nb && !nb.disabled) return { kind: 'next', node: nb };
            const links = ans.querySelectorAll ? ans.querySelectorAll('a[href*="WQId"], a[href*="WQOskey"]') : [];
            for (let i = 0; i < links.length && i < 8; i += 1) {
                const t = String(links[i].textContent || '').replace(/\s+/g, ' ').trim();
                if (/view results|see results|see my (?:score|results)|results|ver resultados/i.test(t)) return { kind: 'results', node: links[i] };
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    // Older rq quiz: Start button, then #rqAnswerOptionN[iscorrectoption="true"].
    function rqQuizStart(doc) {
        try { return doc.querySelector('#rqStartQuiz'); } catch (e) { return null; }
    }
    function rqQuizCorrect(doc) {
        try {
            const nodes = doc.querySelectorAll('[id^="rqAnswerOption"]');
            for (let i = 0; i < nodes.length && i < 12; i += 1) {
                const n = nodes[i];
                const ic = n.getAttribute ? String(n.getAttribute('iscorrectoption') || n.getAttribute('data-correct') || '') : '';
                if (/^(true|1)$/i.test(ic)) return n;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    // 2.33.0: "Puzzle it" daily card is an image puzzle at spotlight/imagepuzzle;
    // research (dwgx/bing-rewards-auto) shows it credits when you click "Skip puzzle".
    function puzzleSkip(doc) {
        try {
            const nodes = doc.querySelectorAll('button, a, [role="button"]');
            for (let i = 0; i < nodes.length && i < 80; i += 1) {
                const n = nodes[i];
                if (n.closest && n.closest('#ra-host')) continue;
                const t = String((n.textContent || '') + ' ' + (n.getAttribute ? (n.getAttribute('aria-label') || '') : '')).replace(/\s+/g, ' ').trim();
                if (/\b(skip(?: this)? puzzle|saltar(?: este)? puzle)\b/i.test(t) || /^skip$/i.test(t)) return n;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    function isPuzzlePage(doc) {
        try { if (/imagepuzzle|\/puzzle\b/i.test(String(location.href || ''))) return true; } catch (e) { /* no location */ }
        try { if (doc.querySelector('[id*="imagepuzzle" i], [class*="imagepuzzle" i], [data-testid*="puzzle" i]')) return true; } catch (e) { /* no doc */ }
        return false;
    }
    function activityOptions(doc) {
        const out = [];
        try {
            const sels = 'input[type="radio"]:not([disabled]), [role="radio"]:not([aria-disabled="true"]), [role="option"]:not([aria-disabled="true"]), .btoption:not([disabled]), a.btoption:not([disabled]), [data-option]:not([disabled]), [id^="btoption"]:not([disabled]), [id^="rqAnswerOption"]:not([disabled]), button[class*="option" i]:not([disabled]), label[class*="option" i]:not([disabled]), label[class*="answer" i]:not([disabled]), label[class*="choice" i]:not([disabled]), [class*="answer" i][role="button"]:not([aria-disabled="true"]), [class*="choice" i][role="button"]:not([aria-disabled="true"]), [class*="quiz" i] button:not([disabled])';
            const nodes = doc.querySelectorAll(sels);
            for (let i = 0; i < nodes.length && out.length < 16; i += 1) {
                const node = nodes[i];
                if (node.closest && node.closest('#ra-host')) continue;
                if (node.disabled) continue;
                out.push(node);
            }
        } catch (e) { /* page mid-render */ }
        return out;
    }
    function activitySubmit(doc) {
        const re = /^(submit|vote|next|next question|check|check answer|answer|send|continue|finish|done|see results|see my score|view results|play again|siguiente|siguiente pregunta|enviar|votar|comprobar|responder|finalizar|ver resultados)$/i;
        try {
            const nodes = doc.querySelectorAll('button, [role="button"], input[type="submit"], input[type="button"]');
            for (let i = 0; i < nodes.length && i < 300; i += 1) {
                const node = nodes[i];
                if (node.closest && node.closest('#ra-host')) continue;
                if (node.disabled || (node.getAttribute && node.getAttribute('aria-disabled') === 'true')) continue;
                const txt = String((node.value || node.textContent || '')).replace(/\s+/g, ' ').trim();
                if (txt && txt.length <= 30 && re.test(txt)) return node;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    function activitySolved(doc) {
        try {
            const txt = String((doc.body && (doc.body.innerText || doc.body.textContent)) || '');
            return /(you earned|you'?ve earned|points earned|points added|reward earned|thanks for (voting|sharing|answering|playing)|correct answer|you got it right|that'?s right|well done|great job|nice work|ya ganaste|has ganado|gracias por votar|respuesta correcta)/i.test(txt);
        } catch (e) { return false; }
    }
    // 2.31.0: quiz answers are looked up, not guessed randomly. The option
    // texts are scored against Bing result snippets for the question; page
    // hints (a marked correct option) win first, then the ranked search order,
    // and only when nothing is found does it fall back to the plain order.
    function activityOptionText(node) {
        try {
            if (!node) return '';
            let txt = '';
            if (node.tagName === 'INPUT') {
                const lab = node.labels && node.labels[0];
                txt = (lab && (lab.innerText || lab.textContent)) || node.value || (node.getAttribute ? node.getAttribute('aria-label') || '' : '');
            } else {
                txt = node.innerText || node.textContent || node.value || (node.getAttribute ? node.getAttribute('aria-label') || '' : '');
            }
            return String(txt).replace(/\s+/g, ' ').trim().slice(0, 200);
        } catch (e) { return ''; }
    }
    function activityWrong(doc) {
        try {
            const txt = String((doc.body && (doc.body.innerText || doc.body.textContent)) || '');
            return /(not quite|that'?s not (right|correct)|incorrect|wrong answer|sorry,? (that'?s|but)|try again|not correct|no es correcto|respuesta incorrecta|int[eé]ntalo de nuevo)/i.test(txt) && !activitySolved(doc);
        } catch (e) { return false; }
    }
    const QUIZ_STOP = { the: 1, and: 1, for: 1, are: 1, was: 1, were: 1, with: 1, from: 1, that: 1, this: 1, which: 1, what: 1, who: 1, when: 1, where: 1, why: 1, how: 1, does: 1, did: 1, has: 1, have: 1, you: 1, your: 1, its: 1, into: 1, about: 1, than: 1, then: 1, they: 1, them: 1, their: 1, there: 1, here: 1, one: 1, two: 1, not: 1, but: 1, can: 1, could: 1, would: 1, should: 1, will: 1, shall: 1, most: 1, more: 1, some: 1, any: 1, all: 1, also: 1, such: 1, only: 1, very: 1, over: 1, under: 1, between: 1, during: 1, before: 1, after: 1, while: 1, each: 1, both: 1, other: 1, another: 1, these: 1, those: 1, been: 1, being: 1, out: 1, off: 1, own: 1, too: 1, use: 1, used: 1, using: 1, true: 1, false: 1, answer: 1, question: 1, quiz: 1, bing: 1, homepage: 1, today: 1 };
    function quizTokens(text) {
        const out = [];
        const m = String(text == null ? '' : text).toLowerCase().match(/[a-z0-9\u00c0-\u024f]{3,}/g) || [];
        for (let i = 0; i < m.length && out.length < 40; i += 1) {
            const w = m[i];
            if (!QUIZ_STOP[w] && out.indexOf(w) < 0) out.push(w);
        }
        return out;
    }
    function rankQuizOptions(question, optionTexts, resultsText) {
        const opts = (optionTexts || []).map(function (x) { return String(x == null ? '' : x); });
        const lower = String(resultsText == null ? '' : resultsText).toLowerCase();
        const scores = opts.map(function (x, i) {
            const toks = quizTokens(x);
            let s = 0;
            if (toks.length) {
                let hits = 0;
                for (let k = 0; k < toks.length; k += 1) if (lower.indexOf(toks[k]) >= 0) hits += 1;
                s = hits / Math.sqrt(toks.length);
            } else {
                s = -1;
            }
            const phrase = x.replace(/\s+/g, ' ').trim().toLowerCase();
            if (phrase.length >= 4 && lower.indexOf(phrase) >= 0) s += 3;
            return { i: i, s: s };
        });
        scores.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
        const any = scores.some(function (x) { return x.s > 0; });
        return { order: any ? scores.map(function (x) { return x.i; }) : opts.map(function (_, i) { return i; }), scores: scores.map(function (x) { return x.s; }), found: any };
    }
    function quizHintIndex(doc, options) {
        try {
            for (let i = 0; i < options.length; i += 1) {
                const n = options[i];
                const cls = n.className && typeof n.className === 'string' ? n.className : '';
                const attrs = n.getAttribute ? (n.getAttribute('data-correct') || '') + ' ' + (n.getAttribute('aria-label') || '') : '';
                const mark = (cls + ' ' + attrs).toLowerCase();
                if (/correct|right-answer|answer-correct|right choice/.test(mark) && !/incorrect/.test(mark)) return i;
                const par = n.closest ? n.closest('[data-correct="true"], [class*="correct" i], [class*="right-answer" i]') : null;
                if (par) return i;
            }
        } catch (e) { /* optional */ }
        return -1;
    }
    function quizSearchText(question, optionTexts) {
        const q = String(question || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        const opts = (optionTexts || []).map(function (x) { return String(x || '').replace(/\s+/g, ' ').trim(); }).filter(Boolean).slice(0, 6).join(' | ');
        const full = (q + ' ' + opts).trim().slice(0, 240);
        return { q: full, url: 'https://www.bing.com/search?q=' + encodeURIComponent((full + ' answer').slice(0, 200)) };
    }
    function quizSnippetText(html) {
        try {
            return String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 6000);
        } catch (e) { return ''; }
    }
    // Looks up the answer with a same-origin Bing search (cookies included).
    // Calls cb(order | null) once; never throws, never blocks longer than 6 s.
    function askQuizAnswer(question, optionTexts, cb) {
        let done = false;
        const finish = function (order) { if (!done) { done = true; try { cb(order); } catch (e) { /* optional */ } } };
        try {
            if (typeof fetch !== 'function' || typeof window === 'undefined' || !window.location) { finish(null); return; }
            const s = quizSearchText(question, optionTexts);
            setTimeout(function () { finish(null); }, 6000);
            fetch(s.url, { credentials: 'include' }).then(function (r) { return r.text(); }).then(function (html) {
                const ranked = rankQuizOptions(question, optionTexts, quizSnippetText(html));
                finish(ranked.found ? ranked.order : null);
            }).catch(function () { finish(null); });
        } catch (e) { finish(null); }
    }
    function activityQuestion(doc) {
        try {
            const node = doc.querySelector('h1, h2, [class*="question" i], [class*="title" i]');
            return node ? String(node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
        } catch (e) { return ''; }
    }
    function isActivityPage(doc) {
        let path = '';
        try { path = String(location.pathname || ''); } catch (e) { path = ''; }
        if (/\/(quiz|poll|events|challenge|earn|activities)\b/i.test(path)) return true;
        try { if (activityOptions(doc).length) return true; } catch (e) { /* no doc */ }
        // 2.32.0: the Daily set quiz and poll are widgets on a bing.com/search page.
        try {
            if (doc.querySelector('.btq_card, .btq_opt, #rqStartQuiz, [id^="rqAnswerOption"], [id^="btoption"]')) return true;
        } catch (e) { /* no doc */ }
        try { if (isPuzzlePage(doc) && puzzleSkip(doc)) return true; } catch (e) { /* no doc */ }
        return false;
    }
    // Works one activity step. Returns true while the page still needs work,
    // false when the page says it was credited or the time budget ran out.
    function solveDailyActivity(doc, cur, now) {
        if (!cur || !doc) return false;
        const q = activityQuestion(doc);
        if (cur.q !== q) { cur.q = q; cur.tried = 0; cur.phase = 'pick'; cur.waitAt = 0; cur.submits = 0; cur.order = null; cur.asked = 0; cur.pending = false; cur.hint = -1; }
        // 2.32.0: Bing quiz widget (bing.com/search with .btq_card): the correct
        // answer is the option whose link carries WQSCORE:"1". Clicking it loads
        // the answer panel; Next question and View results move it on. This runs
        // before the generic solver so a "that's right" line cannot end the quiz.
        // 2.33.0: Puzzle it card — click Skip puzzle once, then let the page credit it.
        try {
            if (isPuzzlePage(doc)) {
                const skip = puzzleSkip(doc);
                if (skip) {
                    if (!cur.pzAt || now - cur.pzAt > 6000) {
                        cur.pzAt = now;
                        cur.pzN = (cur.pzN || 0) + 1;
                        if (cur.pzN <= 6) { try { skip.click(); } catch (e) { /* next tick */ } }
                    }
                    if (cur.pzN <= 6) return true;
                }
            }
        } catch (e) { /* optional */ }
        let bq = [];
        try { bq = bingQuizOptions(doc); } catch (e) { bq = []; }
        if (bq.length) {
            if (cur.bqAt && now - cur.bqAt < 3200) return true; // wait for the answer page
            const best = bingQuizBest(doc) || bq[0];
            cur.bqAt = now;
            cur.bqN = (cur.bqN || 0) + 1;
            if (cur.bqN > 20) return false;
            try { best.node.click(); } catch (e) { try { location.assign(best.href); } catch (e2) { /* next tick */ } }
            return true;
        }
        let bqCtl = null;
        try { bqCtl = bingQuizControl(doc); } catch (e) { bqCtl = null; }
        if (bqCtl && bqCtl.node) {
            if (cur.bqCtlAt && now - cur.bqCtlAt < 2600) return true; // wait for the next page
            cur.bqCtlAt = now;
            cur.bqCtlN = (cur.bqCtlN || 0) + 1;
            if (cur.bqCtlN > 24) return false;
            const href = bqCtl.node.getAttribute ? (bqCtl.node.getAttribute('href') || '') : '';
            try { bqCtl.node.click(); } catch (e) { try { if (href) location.assign(href); } catch (e2) { /* next tick */ } }
            return true;
        }
        // Older rq quiz: Start, then the option marked iscorrectoption="true".
        try {
            const start = rqQuizStart(doc);
            if (start && !cur.rqStart) { cur.rqStart = 1; try { start.click(); } catch (e) { /* next tick */ } return true; }
            const right = rqQuizCorrect(doc);
            if (right) {
                if (cur.rqAt && now - cur.rqAt < 2600) return true;
                cur.rqAt = now;
                cur.rqN = (cur.rqN || 0) + 1;
                if (cur.rqN > 20) return false;
                try { right.click(); } catch (e) { /* next tick */ }
                return true;
            }
        } catch (e) { /* optional */ }
        if (activitySolved(doc)) return false;
        const options = activityOptions(doc);
        const submit = activitySubmit(doc);
        const startedAt = cur.at != null ? Number(cur.at) : now;
        // 2.30.0: a quiz with several questions needs more room than a poll.
        let maxMs = Math.max(48000, (Number(cur.dwellMs) || 3500) * 10);
        try { if (bq.length || cur.bqN || cur.bqCtlN || cur.rqN) maxMs = Math.max(maxMs, 120000); } catch (e) { /* optional */ }
        if (now - startedAt > maxMs) return false;
        const order = cur.order && cur.order.length === options.length ? cur.order : options.map(function (_, i) { return i; });
        if (cur.phase === 'submit' || cur.phase === 'wait') {
            if (cur.phase === 'submit') {
                if (submit && (cur.submits || 0) < 4) {
                    try { submit.click(); } catch (e) { /* optional */ }
                    cur.submits = (cur.submits || 0) + 1;
                }
                cur.phase = 'wait';
                cur.waitAt = now;
                return true;
            }
            // 2.31.0: a wrong answer gets the next ranked option right away
            // instead of retrying the same one or waiting the full pause.
            const wrong = activityWrong(doc);
            if (cur.waitAt && (now - cur.waitAt > 1800 || (wrong && now - cur.waitAt > 700))) {
                if (options.length && (cur.tried || 0) + 1 < options.length && now - startedAt < maxMs - 3000) {
                    cur.tried = (cur.tried || 0) + 1;
                    cur.phase = 'pick';
                } else if (submit && (cur.submits || 0) < 4 && now - cur.waitAt > 2600) {
                    cur.phase = 'submit';
                }
            }
            return true;
        }
        // 2.31.0: before guessing, look the answer up (page hint first, then a
        // Bing search of the question + options). Waiting is bounded to 4 s.
        if (options.length && !cur.order && !cur.asked) {
            const hint = quizHintIndex(doc, options);
            if (hint >= 0) {
                cur.order = [hint].concat(options.map(function (_, i) { return i; }).filter(function (i) { return i !== hint; }));
                cur.hint = hint;
            } else {
                cur.asked = 1;
                cur.pending = true;
                cur.pendingAt = now;
                const texts = options.map(activityOptionText);
                askQuizAnswer(q, texts, function (found) {
                    cur.pending = false;
                    if (found && found.length === options.length) {
                        cur.order = found;
                        cur.tried = 0;
                        cur.phase = 'pick';
                        cur.submits = 0;
                    }
                });
            }
        }
        if (!cur.order && cur.pending && now - (cur.pendingAt || now) < 4000) return true;
        if (options.length) {
            const list = cur.order && cur.order.length === options.length ? cur.order : options.map(function (_, i) { return i; });
            const attempt = Math.max(0, Math.min(Number(cur.tried) || 0, list.length - 1));
            try { options[list[attempt]].click(); } catch (e) { /* optional */ }
            cur.picked = list[attempt];
        }
        cur.phase = 'submit';
        cur.waitAt = now;
        return true;
    }
    function dailySetToday() {
        // 2.54.0: the Daily set belongs to the Bing day (Pacific), not the local day.
        if (!state.dailySet || state.dailySet.date !== dailyDayKey()) {
            state.dailySet = { date: dailyDayKey(), done: [], finished: false, current: null, nextClickAt: 0 };
            state.dailySet.tries = {};
            state.dailySet.startedAt = 0;
            state.dailySet.giveUpAt = 0;
        }
        if (!state.dailySet.tries || typeof state.dailySet.tries !== 'object') state.dailySet.tries = {};
        return state.dailySet;
    }
    // Returns true while the daily set owns this tick (the run works on cards).
    // 2.30.0: a card is done only when the dashboard itself shows the Daily set
    // count went up after the visit. Each card is opened in the worker tab,
    // answered for real, verified on the dashboard; a card that does not credit
    // is retried (max 3 visits) and the set finishes only when the live count
    // reaches the total. A card that opens in a new tab never blocks the worker:
    // the worker navigates itself, and the dashboard reopens a worker that went
    // silent.
    function tickDailySet(now) {
        const ds = dailySetToday();
        // 2.35.0: the payload check runs even when the set is marked finished:
        // a stale finished (one verified card from an older run) must sync to
        // the server truth (3/3 done) instead of hiding it.
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeCompleteDailySetRsc === 'function') maybeCompleteDailySetRsc(now);
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeCompleteExtrasRsc === 'function') maybeCompleteExtrasRsc(now);
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeDiscovery === 'function') maybeDiscovery(now);
        if (ds.finished) return false;
        // 3.0.8: on Edge the rewards page cannot run the script. The API pass
        // above is the only path: never move a Bing tab to the rewards page.
        if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) return false;
        if (ds.giveUpAt && now < ds.giveUpAt) return false;
        if (ds.giveUpAt && now >= ds.giveUpAt) { ds.giveUpAt = 0; ds.tries = {}; try { noteRetry('Daily set: trying again now'); } catch (e) { /* optional */ } } // rest over: fresh round of tries
        const tries = ds.tries && typeof ds.tries === 'object' ? ds.tries : (ds.tries = {});
        if (ds.current) {
            const cur = ds.current;
            const dwell = Number(cur.dwellMs) || 3500;
            const onActivity = isActivityPage(document);
            if (cur.stage === 'verify') {
                if (!onDashboardPage(document)) {
                    try { location.assign(rewardsBase() + '/?ra=work'); } catch (e) { /* next tick retries */ }
                    return true;
                }
                // On the dashboard: give the page a moment, then read the live count.
                if (!cur.verifyAt) { cur.verifyAt = now; try { fetchStatsApi(true); } catch (e) { /* api optional */ } save(); render(); return true; }
                if (now - cur.verifyAt < 6500) { render(); return true; }
                const cnt = dailySetCount(document);
                const before = cur.before != null ? Number(cur.before) : null;
                const id = cur.id;
                const cardsNow = dailySetCollect(document);
                if (cnt && cnt.done >= cnt.max) {
                    if (id && ds.done.indexOf(id) < 0) ds.done.push(id);
                    ds.finished = true;
                    ds.current = null;
                    ds.giveUpAt = 0;
                    try { noteAct('Daily set: ' + (cur.title || 'card'), cur.points); } catch (e) { /* optional */ }
                    try { stats.dailySetDone = ds.done.length; stats.dailySetMax = cnt.max; stats.dailySetLocal = true; } catch (e) { /* optional */ }
                    save();
                    render();
                    return false;
                }
                // 2.32.0: points are the second truth. A credited card adds its
                // points to today / available balance even when the dashboard
                // shows no usable "Daily set x/y" counter.
                const stNow = (typeof stats === 'object' && stats) ? stats : {};
                const ptsUp = (cur.beforePoints != null && stNow.points != null && Number(stNow.points) > Number(cur.beforePoints))
                    || (cur.beforeToday != null && stNow.today != null && Number(stNow.today) > Number(cur.beforeToday));
                let credited = false;
                if (cnt && before != null) credited = cnt.done > before;
                else credited = ptsUp || !!cur.proof || (cnt ? cnt.done > ds.done.length : false);
                if (credited) {
                    if (id && ds.done.indexOf(id) < 0) ds.done.push(id);
                } else {
                    const key = cur.id || '';
                    tries[key] = (tries[key] || 0) + 1;
                    try { noteRetry('Daily set: ' + (cur.title || 'card') + ' did not count, retry #' + tries[key]); } catch (e) { /* optional */ }
                }
                if (credited) { try { noteAct('Daily set: ' + (cur.title || 'card'), cur.points); } catch (e) { /* optional */ } }
                // Every card of today's page is verified done: the set is done
                // even without a dashboard counter.
                try {
                    if (cardsNow.length && cardsNow.every(function (c) { return ds.done.indexOf(c.id) >= 0; })) {
                        ds.finished = true;
                        try { stats.dailySetDone = cardsNow.length; stats.dailySetMax = cardsNow.length; stats.dailySetLocal = true; } catch (e) { /* optional */ }
                    }
                } catch (e) { /* optional */ }
                ds.current = null;
                ds.nextClickAt = 0;
                save();
                render();
                return true;
            }
            if (onActivity) {
                // 2.28.0: answer the poll / quiz instead of only visiting it.
                if (solveDailyActivity(document, cur, now)) { save(); render(); return true; }
                cur.proof = activitySolved(document) === true;
            } else if (now - (Number(cur.at) || now) < dwell) return true;
            cur.stage = 'verify';
            cur.verifyAt = 0;
            cur.at = now;
            save();
            render();
            // Back to the dashboard in the SAME reused tab, even when the activity
            // did not credit anything. An activity that lives on the rewards host
            // (quiz / poll path) returns to the dashboard too.
            if (onActivity || !onRewardsHost()) { try { location.assign(rewardsBase() + '/?ra=work'); } catch (e) { /* next tick retries */ } }
            return true;
        }
        if (!onDashboardPage(document)) {
            // The work tab landed on a Bing start page or a card page: open the dashboard for the cards.
            try { location.assign(rewardsBase() + '/?ra=work'); } catch (e) { /* next tick retries */ }
            return true;
        }
        const cntNow = dailySetCount(document);
        if (cntNow && cntNow.done >= cntNow.max) {
            ds.finished = true;
            ds.nextClickAt = 0;
            ds.current = null;
            ds.done = dailySetCollect(document).map(function (c) { return c.id; });
            save();
            render();
            return false;
        }
        let cards = dailySetCollect(document);
        // 2.51.0: the 2026-11 /earn page has no section#dailyset: fall back to
        // the RSC payload cards that have a matching link on the page.
        if (!cards.length && typeof rscDailyCards === 'function') cards = rscDailyCards(document).filter(function (c) { return !!c.href; });
        if (!cards.length && dailySetExpand(document)) { save(); return true; }
        if (!cards.length) {
            // The dashboard is still painting: wait a little, then rest a few minutes.
            if (!ds.startedAt) ds.startedAt = now;
            if (now - ds.startedAt > 20000) {
                ds.startedAt = 0;
                ds.giveUpAt = now + 5 * 60 * 1000;
                try { noteRetry('Daily set: cards not found, retry in 5 min'); } catch (e) { /* optional */ }
                save();
                render();
                return false;
            }
            render();
            return true;
        }
        // 2.30.0: the first card is only opened once the live count is known
        // (text, ring or the API counters), so the "before" number is real.
        // The wait is bounded: a dashboard without any readable count still runs.
        // 2.32.0: with cards on the page and no readable counter, wait 5 s for
        // one to appear, then go ahead: the points are the verification truth.
        if (!cntNow) {
            if (!ds.startedAt) { ds.startedAt = now; save(); render(); return true; }
            if (now - ds.startedAt < 5000) { render(); return true; }
        }
        const left = cards.filter(function (c) { return ds.done.indexOf(c.id) < 0; });
        const left2 = left.filter(function (c) { return (tries[c.id] || 0) < 3; });
        if (!left2.length) {
            // Nothing left to visit and the live count is short of the total: rest
            // a few minutes instead of claiming a set that is not done.
            ds.startedAt = 0;
            ds.giveUpAt = now + 5 * 60 * 1000;
            ds.nextClickAt = 0;
            try { noteRetry('Daily set: resting 5 min, retry at ' + formatTime(ds.giveUpAt)); } catch (e) { /* optional */ }
            save();
            render();
            return false;
        }
        if (!ds.nextClickAt) {
            ds.nextClickAt = now + randInt(900, 2200);
            save();
            render();
            return true;
        }
        if (now < ds.nextClickAt) { render(); return true; }
        const card = left2[0];
        ds.nextClickAt = 0;
        ds.current = { id: card.id, title: card.title, at: now, dwellMs: randInt(2400, 4400), stage: 'visit', before: cntNow ? cntNow.done : null, proof: false, beforePoints: (typeof stats === 'object' && stats && stats.points != null) ? Number(stats.points) : null, beforeToday: (typeof stats === 'object' && stats && stats.today != null) ? Number(stats.today) : null };
        save();
        try { if (card.node && card.node.scrollIntoView) card.node.scrollIntoView({ block: 'center' }); } catch (e) { /* optional */ }
        try {
            if (card.href) location.assign(withWorkMarker(card.href));
            else card.node.click();
        } catch (e) { /* the visit is verified on the dashboard anyway */ }
        render();
        return true;
    }

    // 2.43.0: on a tab that is not the dashboard (a Bing page or another
    // Rewards page), open the hidden dashboard worker when there are points
    // to claim. The worker runs maybeClaim() on the dashboard and closes itself.
    function maybeClaimWorker(now) {
        if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) return false;
        if (state.workTab || state.running || state.paused) return false;
        if (!state.autoDaily || state.autoPaused) return false;
        if (state.dailyOnly && state.workTabPing && now - state.workTabPing < 90000) return false;
        const claimable = stats.claimable != null ? Number(stats.claimable) : null;
        const needClaim = claimable != null && claimable > 0 && now - (state.claimWorkerAt || 0) > 10 * 60 * 1000;
        const needCheck = claimable == null && !!stats.at && state.claimCheckDay !== todayKey();
        if (!needClaim && !needCheck) return false;
        state.dailyOnlyAt = now;
        state.dailyOnly = true;
        state.workTabPing = now;
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', now); } catch (e) { /* storage blocked */ }
        save();
        const opened = openWorkTab(true, DAILY_URL);
        if (!opened) {
            state.dailyOnly = false;
            state.dailyOnlyAt = 0;
            state.workTabPing = 0;
            save();
            render();
            return false;
        }
        if (needClaim) state.claimWorkerAt = now;
        if (needCheck) state.claimCheckDay = todayKey();
        save();
        render();
        return true;
    }

    // 2.15.0: the Daily set is completed silently even without pressing Start.
    // The dashboard tab opens the SAME hidden work tab in daily-only mode (no
    // focus, no window); the work tab opens each pending card, waits the dwell,
    // returns to the dashboard and closes itself when the cards are done.
    // 2.43.0: a plain Bing tab also opens the hidden dashboard worker.
    // So the Daily set and claims run without visiting the dashboard.
    let dailyCheckAt = 0;
    function maybeDailySet() {
        if ((!onRewardsHost() && !isBingHost()) || state.workTab || state.running || state.paused) return;
        if (!state.autoDaily || state.autoPaused) return;
        const now = Date.now();
        const ds = dailySetToday();
        // 2.58.0: the live numbers say the Daily set is done (3/3) or there is
        // nothing left to claim: mark it finished. A daily-only worker opened
        // before the numbers arrived is closed, so auto is not blocked.
        const liveDsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetMax) >= 2 && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
        const liveDsNone = stats.dailySetPointsLeft != null && Number(stats.dailySetPointsLeft) === 0 && stats.dailySetDone != null;
        if ((liveDsDone || liveDsNone) && !ds.finished) {
            ds.finished = true;
            if (Array.isArray(stats.dailySetCards)) ds.done = stats.dailySetCards.filter(function (c) { return c && c.done; }).map(function (c) { return c.id; });
            save();
        }
        if (ds.finished && state.dailyOnly && !state.running) {
            // 2.61.0: keep the worker open while an Explore card or a Visual
            // Search step runs. Only a worker with nothing left closes.
            let keep = false;
            try {
                const exNow = typeof readExplore === 'function' ? readExplore() : null;
                if (exNow && exNow.current) keep = true;
                if (!keep && typeof readVisual === 'function') {
                    const vNow = readVisual();
                    if (vNow && vNow.stage && !vNow.done && !vNow.tried) keep = true;
                }
                if (!keep && typeof exploreTodo === 'function' && onDashboardPage(document) && exploreTodo(document, now).todo.length) keep = true;
            } catch (e) { keep = false; }
            if (!keep) {
                state.dailyOnly = false;
                state.dailyOnlyAt = 0;
                state.workTabPing = 0;
                closeWorkTab();
                try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', 0); } catch (e) { /* storage blocked */ }
                save();
                render();
            }
        }
        if (now - dailyCheckAt < 5000) return;
        if (state.dailyOnly && state.workTabPing && now - state.workTabPing < 90000) return;
        if (state.dailyOnly && !state.workTabPing) state.dailyOnly = false;
        // 2.58.0: on a Bing page wait for the live numbers before opening a
        // worker. The flyout says the Daily set is done (3/3) and there is
        // nothing to claim: no worker tab, no blocked auto run. The wait does
        // not burn the 5 s check slot: the next tick looks again.
        if (!onDashboardPage(document) && !stats.at && bootAt && now - bootAt < 8000) return;
        dailyCheckAt = now;
        // 2.35.0: sync with the RSC payload before the finished gate (see
        // tickDailySet).
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeCompleteDailySetRsc === 'function') maybeCompleteDailySetRsc(now);
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeCompleteExtrasRsc === 'function') maybeCompleteExtrasRsc(now);
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeDiscovery === 'function') maybeDiscovery(now);
        if (ds.finished) {
            if (typeof maybeExploreCards === 'function') maybeExploreCards(now);
            if (typeof maybeVisualSearch === 'function') maybeVisualSearch(now);
            if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) {
                if (typeof maybeExploreQuiet === 'function') maybeExploreQuiet(now);
                if (typeof maybeClaimEdge === 'function') maybeClaimEdge(now);
            } else if (!onRewardsHost()) maybeClaimWorker(now);
            return;
        }
        if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) {
            // 3.0.8: Edge cannot run the script on the rewards page. The API
            // pass above does the Daily set, More activities, Explore and the
            // claim from this Bing tab; never open a rewards work tab.
            if (typeof maybeExploreQuiet === 'function') maybeExploreQuiet(now);
            if (typeof maybeClaimEdge === 'function') maybeClaimEdge(now);
            return;
        }
        if (ds.giveUpAt && now < ds.giveUpAt) {
            if (typeof maybeExploreCards === 'function') maybeExploreCards(now);
            if (typeof maybeVisualSearch === 'function') maybeVisualSearch(now);
            if (!onRewardsHost()) maybeClaimWorker(now);
            return;
        }
        if (ds.giveUpAt && now >= ds.giveUpAt) { ds.giveUpAt = 0; ds.tries = {}; ds.startedAt = 0; try { noteRetry('Daily set: trying again now'); } catch (e) { /* optional */ } }
        const prog = dailySetCount(document);
        if (prog && prog.done >= prog.max) {
            ds.finished = true;
            ds.done = dailySetCollect(document).map(function (c) { return c.id; });
            save();
            render();
            return;
        }
        let cards = dailySetCollect(document);
        if (!cards.length && dailySetExpand(document)) return;
        // 2.41.0: on a Rewards tab without the cards mounted (Earn, Redeem,
        // About, Refer and Earn, Sweepstakes) open the hidden worker on the
        // dashboard. The Daily set then runs on its own from every Rewards tab.
        // 2.43.0: the same worker opens from any Bing tab.
        const offCardsPage = !onDashboardPage(document);
        if (!cards.length && !offCardsPage) return;
        const tries = ds.tries && typeof ds.tries === 'object' ? ds.tries : (ds.tries = {});
        cards = cards.filter(function (c) { return ds.done.indexOf(c.id) < 0 && (tries[c.id] || 0) < 3; });
        if (!cards.length && !offCardsPage) {
            // Every card was visited and the live count is still short: rest five
            // minutes and try again. Never say finished without the real count.
            ds.giveUpAt = now + 5 * 60 * 1000;
            ds.startedAt = 0;
            try { noteRetry('Daily set: resting 5 min, retry at ' + formatTime(ds.giveUpAt)); } catch (e) { /* optional */ }
            save();
            render();
            return;
        }
        ds.startedAt = now;
        ds.giveUpAt = 0;
        state.dailyOnlyAt = now;
        state.dailyOnly = true;
        state.workTabPing = now;
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', now); } catch (e) { /* storage blocked */ }
        save();
        const opened = openWorkTab();
        if (!opened) {
            state.dailyOnly = false;
            state.dailyOnlyAt = 0;
            state.workTabPing = 0;
            save();
        }
        render();
    }

    // Navigate the work tab to the next search page. The pending search is saved
    // BEFORE the navigation with its own deadline (deadlineAt), so the page that
    // loads after the navigation knows exactly what it is looking at and can
    // credit it, retry it or give up on it without ever depending on a timer
    // that the navigation destroyed.
    function startNextSearch() {
        if (!runningHere()) return;
        pull();
        if (!runningHere()) return;
        const now = Date.now();
        if (state.breakUntil && now < state.breakUntil) {
            state.nextAt = state.breakUntil;
            save();
            return;
        }
        const phase = nextPhase();
        if (!phase) { finishRun(); return; }
        // A pending search that is still fresh: do not stack another one.
        if (state.pending && state.pending.deadlineAt && now < state.pending.deadlineAt) {
            state.nextAt = state.pending.deadlineAt;
            save();
            return;
        }
        state.nextAt = 0;
        // Query first (synchronous fallback), so a stalled suggestion request can
        // never keep the run from starting its next search.
        let query = null;
        try { query = pickQueryNow(); } catch (e) { query = null; }
        if (!query) query = 'weather today';
        state.pending = { query: query, phase: phase, at: now, deadlineAt: now + STEP_TIMEOUT_MS, credited: false, tries: 0 };
        state.pendingSince = now;
        state.nextAt = 0;
        save();
        try {
            if (httpRun) {
                const p = state.pending;
                const pAt = p.at;
                const pQ = p.query;
                httpStep = { at: now, query: query, phase: phase };
                httpSearchStep(query, phase, function (ok) {
                    httpStep = null;
                    if (!httpRun || !state.running || state.paused) return;
                    pull();
                    if (!state.pending || state.pending.credited || state.pending.query !== pQ || state.pending.at !== pAt) return;
                    if (ok) {
                        creditPending(state.pending, 'http');
                    } else {
                        state.failStreak = (state.failStreak || 0) + 1;
                        state.pending = null;
                        state.pendingSince = 0;
                        state.lastRecovered = 'http retry #' + state.failStreak + ' at ' + formatTime(Date.now());
                        const backoff = Math.min(20000, 1000 * Math.pow(2, Math.min(5, state.failStreak - 1)));
                        state.nextAt = Date.now() + backoff;
                        if (state.failStreak === 1 || state.failStreak % 10 === 0) { try { noteRetry('Searches: search did not finish, retry #' + state.failStreak + ' in ' + Math.max(1, Math.round(backoff / 1000)) + 's'); } catch (e) { /* optional */ } }
                        save();
                        render();
                        if (state.failStreak >= 2) fallbackFromHttp();
                    }
                });
            } else if (iframeRun) {
                const f = ensureSearchFrame();
                f.src = buildFrameSearchUrl(query);
            } else if (state.workTab) location.assign(buildSearchUrl(query));
            else { window.location.href = buildSearchUrl(query); }
        } catch (e) { /* navigation blocked: the watchdog will retry */ }
    }

    // Is this tab the one that drives the run right now?
    function runningHere() {
        return !!(state.running && state.workTab && !state.paused);
    }

    function creditPending(p, why) {
        if (!p) return;
        const limit = phaseTotal(p.phase);
        if (!p.credited) {
            state.progress[p.phase] = Math.min(limit, state.progress[p.phase] + 1);
            p.credited = true;
            if (typeof bumpDaySearches === 'function') bumpDaySearches();
        }
        state.pending = null;
        state.pendingSince = 0;
        // 2.42.0: a step the watchdog retried and that now credited is a
        // successful retry; reset the consecutive-failure streak.
        if (state.failStreak > 0) {
            state.recovered = (state.recovered || 0) + 1;
            state.failStreak = 0;
            try { noteRetry('Searches: retry worked'); } catch (e) { /* optional */ }
        }
        state.nextAt = 0;
        // 2.52.0: stop the run when Bing stops counting. Three credited
        // searches in a row with fresh numbers and no move: pause auto for
        // 30 minutes instead of spending the rest of the plan.
        // 2.54.0: only a stats read taken AFTER this search started can tell
        // if it counted. A stale read waits for the next fresh one.
        if (state.running) {
            const base = { points: state.runStartPoints || null, desktop: state.runStartDesktop, today: state.runStartToday };
            const pAt = Number(p.at) || 0;
            // 2.58.0: only a live read (flyout, API, live page text) taken
            // after the search started can tell if the search counted. The
            // RSC copy in the HTML is from page load and never counts.
            const liveAt = Number(stats.liveAt) || 0;
            if (liveAt && liveAt > pAt) {
                const moved = creditMoved(stats, base);
                if (moved === true) {
                    if (stats.points != null) state.runStartPoints = Number(stats.points);
                    if (stats.desktop != null) state.runStartDesktop = Number(stats.desktop);
                    if (stats.today != null) state.runStartToday = Number(stats.today);
                    state.stagnant = 0;
                    state.creditCheck = null;
                } else if (moved === false) {
                    state.stagnant = (Number(state.stagnant) || 0) + 1;
                    state.creditCheck = null;
                }
            } else {
                // 2.58.0: the credit can take a few seconds to show up. The
                // check waits for a live read taken after the grace window.
                state.creditCheck = { at: pAt || Date.now(), base: base, dueAt: (pAt || Date.now()) + CREDIT_GRACE_MS };
                try { if (typeof refreshStats === 'function') refreshStats(true); } catch (e) { /* optional */ }
            }
            if (Number(state.stagnant) >= NO_CREDIT_STOP) { stopNoCredit(); return; }
        }
        planAfterCredit(p.phase);
        save();
        render();
        if (state.running && state.nextAt) simulateActivity(state.nextAt);
    }
    // 2.54.0: evaluate the no-credit check once a stats read newer than the
    // credited search arrives (mergeStats calls this on every fresh read).
    function checkCreditFresh() {
        const cc = state.creditCheck;
        if (!cc || !state.running) return;
        // 2.58.0: only a live read counts (not the RSC copy from page load).
        const liveAt = Number(stats.liveAt) || 0;
        if (!liveAt || liveAt <= (Number(cc.at) || 0)) return;
        // 2.58.0: a read taken too soon after the search is not proof that the
        // search did not count: wait for a later read instead.
        if (liveAt < (Number(cc.dueAt) || 0)) {
            if (!cc.again) {
                cc.again = true;
                try { setTimeout(function () { if (state.creditCheck === cc) refreshStats(true); }, 3500); } catch (e) { /* optional */ }
            }
            return;
        }
        state.creditCheck = null;
        const moved = creditMoved(stats, cc.base);
        if (moved === true) {
            if (stats.points != null) state.runStartPoints = Number(stats.points);
            if (stats.desktop != null) state.runStartDesktop = Number(stats.desktop);
            if (stats.today != null) state.runStartToday = Number(stats.today);
            state.stagnant = 0;
        } else if (moved === false) {
            state.stagnant = (Number(state.stagnant) || 0) + 1;
            if (Number(state.stagnant) >= NO_CREDIT_STOP) { stopNoCredit(); return; }
        }
        save();
        render();
    }
    // 3.0.6: when the mobile pass does not count (three credited mobile
    // searches in a row with no points move), run the rest of the plan as
    // desktop searches instead of stopping the run. Pure: changes st only.
    function fallbackMobilePlan(st) {
        st = st || state;
        if (st.mode !== 'both') return false;
        const dTotal = Number(st.desktopCount) || 0;
        const mTotal = Number(st.mobileCount) || 0;
        const dDone = Number(st.progress && st.progress.desktop) || 0;
        const mDone = Number(st.progress && st.progress.mobile) || 0;
        if (mTotal <= 0 || mDone <= 0) return false;
        if (dDone < dTotal) return false;
        const left = mTotal - mDone;
        if (left <= 0) return false;
        st.desktopCount = dTotal + left;
        st.mobileCount = mDone;
        return true;
    }
    // 2.52.0: Bing stopped counting searches (cap reached, a cooldown or a
    // bot check). Stop the run, keep the day open and let auto try again
    // after 30 minutes instead of spending the rest of the plan.
    function stopNoCredit() {
        // 3.0.6: mobile searches did not count: finish the plan as desktop.
        if (fallbackMobilePlan(state)) {
            state.mobileFallbackDay = dailyDayKey();
            state.stagnant = 0;
            state.creditCheck = null;
            state.pending = null;
            state.pendingSince = 0;
            state.nextAt = Date.now() + 4000;
            state.breakUntil = 0;
            save();
            render();
            try { noteRetry('Mobile searches did not count. Running the rest as desktop searches.'); } catch (e) { /* optional */ }
            return;
        }
        const workerHere = !!state.workTab;
        state.running = false;
        state.workTab = false;
        state.dailyOnly = false;
        state.pending = null;
        state.pendingSince = 0;
        state.nextAt = 0;
        state.breakUntil = 0;
        state.stagnant = 0;
        state.creditCheck = null;
        const noCreditNow = Date.now();
        state.lastNoCreditAt = noCreditNow;
        state.autoCooldownUntil = noCreditNow + NO_CREDIT_COOLDOWN_MS;
        recordRun(totalDone(), totalPlanned(), runExtra());
        closeWorkTab();
        if (workerHere) shutdownWorker(); else save();
        render();
    }

    // 2.51.0: the 2026-11 Bing search page credits a search only when the page
    // reports it: the results page carries IG:"<id>" and the Rewards header
    // script posts it to /rewardsapp/ncheader and /rewardsapp/reportActivity.
    // A real page load usually does this by itself; sending the same two
    // requests with the page's own IG makes the credit reliable in a hidden
    // tab or frame where the header script may not run.
    function searchIgFrom(doc) {
        const d = doc || (typeof document !== 'undefined' ? document : null);
        if (!d) return '';
        try {
            const html = d.documentElement ? d.documentElement.innerHTML : '';
            const m = String(html || '').match(/\bIG\s*:\s*"([^"]{8,64})"/);
            if (m) return m[1];
        } catch (e) { /* no html */ }
        return '';
    }
    let searchCreditAt = 0;
    let searchCreditQ = '';
    function creditSearchReport(doc, query) {
        try {
            if (typeof reportSearchCredit === 'function' && typeof window !== 'undefined') reportSearchCredit(window, doc, query);
        } catch (e) { /* optional */ }
    }
    function reportSearchCredit(win, doc, query) {
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.fetch) return;
        const q = String(query || '');
        const now = Date.now();
        if (!q || (q === searchCreditQ && now - searchCreditAt < 15000)) return;
        const ig = searchIgFrom(doc || (w.document || null));
        if (!ig) return;
        searchCreditQ = q;
        searchCreditAt = now;
        const base = 'https://www.bing.com';
        const headers = { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': '*/*' };
        // 2.52.0: same request shape as the real Bing results page (seen on a
        // live search page): ncheader ver=78994489 IID=SERP.5050 body wb=1,
        // then reportActivity IID=SERP.5060 with ra=work and the search URL.
        try {
            w.fetch(base + '/rewardsapp/ncheader?ver=78994489&IID=SERP.5050&IG=' + encodeURIComponent(ig) + '&ajaxreq=1', {
                method: 'POST', credentials: 'include', headers: headers, body: 'wb=1'
            }).catch(function () { /* optional */ });
            const searchUrl = base + '/search?q=' + encodeURIComponent(q) + '&form=QBLH&ra=work';
            w.fetch(base + '/rewardsapp/reportActivity?IG=' + encodeURIComponent(ig) + '&IID=SERP.5060&q=' + encodeURIComponent(q) + '&form=QBLH&ra=work&ajaxreq=', {
                method: 'POST', credentials: 'include', headers: headers, body: 'url=' + encodeURIComponent(searchUrl)
            }).catch(function () { /* optional */ });
        } catch (e) { /* optional */ }
    }

    // 2.43.0: search loop for the hidden frame. The pending search is
    // credited from the frame document (results or accept timeout). A
    // challenge pauses the run. The next search loads in the same frame.
    function tickFrame(now) {
        pull();
        if (!iframeRun || !state.running || state.paused) {
            if (iframeRun) endFrameRun();
            render();
            return;
        }
        const doc = frameDoc();
        if (doc && isChallenge(doc)) { pauseRun('captcha'); return; }
        if (doc && typeof bingSignInState === 'function' && bingSignInState(doc) === 'out') {
            if (typeof pauseForSignIn === 'function') { pauseForSignIn(); return; }
        }
        const p = state.pending;
        const info = frameInfo();
        if (p && !p.credited && info && frameLoadedAt >= (p.at || 0)) {
            if (info.q === p.query) {
                const ready = hasResults(doc) || now - p.at > SEARCH_ACCEPT_MS;
                if (ready) {
                    if (hasResults(doc)) {
                        creditPending(p, 'results');
                        if (typeof creditSearchReport === 'function') creditSearchReport(doc, p.query);
                    } else {
                        creditPending(p, 'timeout');
                        if (typeof creditSearchReport === 'function') creditSearchReport(doc, p.query);
                    }
                    return;
                }
            } else if (hasResults(doc)) {
                creditPending(p, 'redirect');
                if (typeof creditSearchReport === 'function') creditSearchReport(doc, p.query);
                return;
            }
        }
        if (state.breakUntil && now < state.breakUntil) {
            if (state.nextAt !== state.breakUntil) { state.nextAt = state.breakUntil; save(); }
        } else if (state.nextAt && now >= state.nextAt && (!state.pending || now >= (state.pending.deadlineAt || 0))) {
            startNextSearch();
        } else if (!state.nextAt && !state.pending) {
            state.nextAt = now + 300;
            save();
        }
        render();
    }

    function tick() {
        const now = Date.now();
        // 3.0.7: in the app window the panel only shows the numbers of the
        // hidden run: pull the shared state and paint, never start a task.
        if (typeof APP_VIEWER !== 'undefined' && APP_VIEWER) { pull(); render(); return; }
        if (typeof edgeBlockedNow === 'function' && edgeBlockedNow()) { render(); return; }
        // 3.0.8: a do-now command from the app window (claim now, check in, read now).
        if (typeof runAppCommand === 'function') runAppCommand();
        // 2.36.0: drop yesterday's daily set as soon as the Bing day changes.
        if (typeof maybeDailyRollover === 'function') maybeDailyRollover(now);
        // 3.0.9: a suspended account stops every task at once. A page that
        // says the account is suspended stops it too.
        if (typeof suspendedNow === 'function' && suspendedNow()) {
            if (state.running || state.dailyOnly || state.workTab) stopForSuspended();
            return;
        }
        if (typeof suspendTextHit === 'function' && typeof onRewardsHost === 'function' && onRewardsHost() && suspendTextHit(document.body ? document.body.innerText : '')) { markSuspended('page'); return; }
        if (state.running || (state.workTab && state.dailyOnly)) tickPing();
        if (state.running && !state.workTab) pull();
        // 2.58.0: the HTTP runner searches with no tab and no frame.
        if (httpRun) { tickHttp(now); return; }
        // 2.43.0: the frame runner lives in a normal Bing tab.
        // Its search loop never touches the page you are reading.
        if (iframeRun) { tickFrame(now); return; }
        // 2.46.0: a normal Bing tab watches the header sign-in state: shows the
        // warning when Bing is signed out and clears a sign-in pause after login.
        if (!state.workTab && !onRewardsHost() && isBingHost() && typeof noteBingSignIn === 'function') noteBingSignIn(document);
        if (state.workTab && !state.paused && (state.running || state.dailyOnly)) {
            pull();
            // 2.51.0: Explore on Bing cards and Visual Search run in the hidden
            // worker after the Daily set is done or resting.
            if (state.workTab && !state.running && typeof tickExplore === 'function' && tickExplore(now)) { render(); return; }
            if (state.workTab && !state.running && typeof tickVisual === 'function' && tickVisual(now)) { render(); return; }
            if (state.workTab && tickDailySet(now)) { render(); return; }
            if (state.workTab && state.dailyOnly) {
                // 2.43.0: keep the hidden dashboard worker alive while a claim
                // runs. Give the first claim check a short grace window.
                if (claimBusy || claimTimer) { render(); return; }
                // 2.46.0: stay open while the More activities and punch card pass
                // runs, and until the live API list arrives (15 s cap).
                if (typeof extrasBusy !== 'undefined' && extrasBusy) { render(); return; }
                const apiReady = Array.isArray(stats.bonusOffers) || Array.isArray(stats.punchCards);
                const extrasOpen = (Number(stats.bonusOpen) || 0) > 0 || (Number(stats.punchOpen) || 0) > 0;
                if (!apiReady && Date.now() - (state.dailyOnlyAt || 0) < 15000) { render(); return; }
                if (extrasOpen && typeof dailyDayKey === 'function' && state.bonusDay !== dailyDayKey() && Date.now() - (state.dailyOnlyAt || 0) < 90000) { render(); return; }
                // 2.51.0: stay open while an Explore card or a Visual Search step runs.
                const exNow = typeof readExplore === 'function' ? readExplore() : null;
                const exOpen = !!(exNow && (exNow.current || (dailySetResting(now) && onDashboardPage(document) && exploreTodo(document).todo.length)));
                const vNow = typeof readVisual === 'function' ? readVisual() : null;
                const vOpen = !!(vNow && vNow.stage && !vNow.done && !vNow.tried);
                if (exOpen || vOpen) { render(); return; }
                if (Date.now() - (state.dailyOnlyAt || 0) < 8000) { render(); return; }
                // 2.15.0: daily-only worker finished the cards: close the hidden window.
                // 2.17.0: shutdownWorker clears every timer and closes it for real.
                shutdownWorker();
                render();
                return;
            }
        }
        const info = searchInfo();

        // 2.17.0: a verification page does not always carry the results block
        // (info is null), so check the challenge before anything else: pause and
        // close the hidden worker on any challenge page it lands on.
        if (state.running && state.workTab && isChallenge()) {
            if (state.paused !== 'captcha') pauseRun('captcha');
            render();
            return;
        }
        if (info) {
            // A search page of the work tab: credit it once it has results (or
            // once the accept deadline passed), then wait for the next slot.
            if (state.running && state.workTab) {
                pull();
                if (!runningHere()) { render(); return; }
                if (typeof bingSignInState === 'function' && bingSignInState(document) === 'out') {
                    if (typeof pauseForSignIn === 'function') { pauseForSignIn(); return; }
                }
                const p = state.pending;
                if (p && p.query === info.q && !p.credited) {
                    const ready = hasResults() || now - p.at > SEARCH_ACCEPT_MS;
                    // Not ready yet: the page is still loading. Credit as soon as
                    // results show up; a watchdog (see watchdog()) keeps this
                    // page from waiting forever.
                    if (ready) {
                        if (hasResults()) {
                            creditPending(p, 'results');
                            if (typeof creditSearchReport === 'function') creditSearchReport(document, p.query);
                        } else {
                            // Loaded but no recognised results: count it, the
                            // navigation did happen and Bing served the page.
                            creditPending(p, 'timeout');
                            if (typeof creditSearchReport === 'function') creditSearchReport(document, p.query);
                        }
                        return;
                    }
                }
                // Results for a query that is not the pending one (user typed in
                // the tab, or an old page came back): treat a fresh search page
                // of the work tab as the pending step, so the run never stalls.
                if (p && p.credited && p.query !== info.q) {
                    // stale page after a credit: ignore, keep the schedule.
                }
                if (p && !p.credited && p.query !== info.q) {
                    // The work tab shows a search that is not the pending one:
                    // the page loaded a different query (Bing redirect). Credit
                    // the pending step when the page has results.
                    if (hasResults()) { creditPending(p, 'redirect'); if (typeof creditSearchReport === 'function') creditSearchReport(document, p.query); }
                }
                // 2.5.0: the search page that just got credited stays open until
                // the next slot: the schedule has to keep running HERE, or the
                // run would sit on the results page forever at 1/5.
                // - a break in progress? wait for it.
                // - nextAt reached and no pending search (or its deadline passed)?
                //   navigate to the next search in the SAME tab.
                // - a pending search still in flight and not overdue? wait for it
                //   (the page that loads will be its results page).
                if (state.breakUntil && now < state.breakUntil) {
                    if (state.nextAt !== state.breakUntil) { state.nextAt = state.breakUntil; save(); }
                } else if (state.nextAt && now >= state.nextAt && (!state.pending || now >= (state.pending.deadlineAt || 0))) {
                    startNextSearch();
                } else if (!state.nextAt) {
                    // No schedule (state edited by hand, or a credit happened in
                    // the other tab): give the next search a slot now.
                    state.nextAt = now + 300;
                    save();
                }
            }
            render();
            return;
        }

        if (state.running && !state.paused && state.workTab) {
            // Not on a search page (start page, interstitial...): the next
            // search starts at nextAt, or at once when a pending step is overdue.
            if (state.breakUntil && now < state.breakUntil) {
                if (state.nextAt !== state.breakUntil) { state.nextAt = state.breakUntil; save(); }
            } else {
                if (state.pending && state.pending.deadlineAt && now >= state.pending.deadlineAt) {
                    state.pending = null;
                    state.nextAt = now + 400;
                    save();
                }
                if (!state.nextAt) {
                    state.nextAt = now + 300;
                    save();
                }
                if (state.nextAt && now >= state.nextAt && (!state.pending || now >= (state.pending.deadlineAt || 0))) {
                    startNextSearch();
                }
            }
        }
        render();
    }

    // Watchdog: a step that makes no progress for STEP_TIMEOUT_MS is recovered.
    // This is the piece the run was missing: a navigation that never happens, a
    // page that never loads or a timer destroyed by an earlier navigation used
    // to leave the panel on "Searching 0/5 done" forever. Now, one second after
    // the deadline, the work tab resets the step and tries again, with a short
    // growing backoff and a visible status line.
    function watchdog() {
        if (!state.running || state.paused || !state.workTab) return;
        if (httpRun) { watchdogHttp(); return; }
        if (iframeRun) { watchdogFrame(); return; }
        // 2.9.0: while the Daily set cards are being worked the step clock is
        // owned by tickDailySet (its own dwell and back-off); never let the
        // search watchdog navigate away in the middle of a card.
        if (state.dailySet && state.dailySet.date === dailyDayKey() && !state.dailySet.finished) return;
        const now = Date.now();
        // A break in progress: nothing to watch, only the break clock.
        if (state.breakUntil && now < state.breakUntil) {
            if (!state.nextAt || state.nextAt !== state.breakUntil) { state.nextAt = state.breakUntil; save(); }
            return;
        }
        // An overdue pending search: the navigation or the load did not finish.
        const p = state.pending;
        if (p && !p.credited) {
            const since = p.at || now;
            if (now - since > (p.deadlineAt ? Math.max(STEP_TIMEOUT_MS, p.deadlineAt - since) : STEP_TIMEOUT_MS) + 1500) {
                state.failStreak = (state.failStreak || 0) + 1;
                state.pending = null;
                state.pendingSince = 0;
                state.lastRecovered = 'step retry #' + state.failStreak + ' at ' + formatTime(now);
                // growing backoff 1s, 2s, 4s ... capped at 20s, so a dead network
                // is retried politely and the run never spins.
                const backoff = Math.min(20000, 1000 * Math.pow(2, Math.min(5, state.failStreak - 1)));
                state.nextAt = now + backoff;
                if (state.failStreak === 1 || state.failStreak % 10 === 0) { try { noteRetry('Searches: search did not finish, retry #' + state.failStreak + ' in ' + Math.max(1, Math.round(backoff / 1000)) + 's'); } catch (e) { /* optional */ } }
                save();
                render();
                return;
            }
        }
        // The schedule is due (or missing) and there is no search in flight:
        // move on from whatever page the work tab is on. The tick does this too;
        // the watchdog makes sure it happens even when the tick was skipped
        // during a navigation.
        const info = searchInfo();
        if (!state.pending) {
            if (!state.nextAt) { state.nextAt = now + 250; save(); }
            else if (now >= state.nextAt) startNextSearch();
        } else if (!info && state.pending.deadlineAt && now >= state.pending.deadlineAt) {
            // overdue pending on a non-search page: clear it and let the next
            // line schedule the retry (the tick does the same).
            state.pending = null;
            state.nextAt = now + 400;
            save();
        }
    }

    // 2.43.0: watchdog for the frame runner. A frame that never loads
    // (blocked, offline, slow) is retried with the same growing backoff.
    // After two failed steps it falls back to the background work tab, so
    // the run still finishes.
    function watchdogFrame() {
        const now = Date.now();
        if (state.breakUntil && now < state.breakUntil) {
            if (!state.nextAt || state.nextAt !== state.breakUntil) { state.nextAt = state.breakUntil; save(); }
            return;
        }
        const p = state.pending;
        if (p && !p.credited) {
            const since = p.at || now;
            if (now - since > (p.deadlineAt ? Math.max(STEP_TIMEOUT_MS, p.deadlineAt - since) : STEP_TIMEOUT_MS) + 1500) {
                state.failStreak = (state.failStreak || 0) + 1;
                state.pending = null;
                state.pendingSince = 0;
                state.lastRecovered = 'step retry #' + state.failStreak + ' at ' + formatTime(now);
                const backoff = Math.min(20000, 1000 * Math.pow(2, Math.min(5, state.failStreak - 1)));
                state.nextAt = now + backoff;
                if (state.failStreak === 1 || state.failStreak % 10 === 0) { try { noteRetry('Searches: search did not finish, retry #' + state.failStreak + ' in ' + Math.max(1, Math.round(backoff / 1000)) + 's'); } catch (e) { /* optional */ } }
                save();
                render();
                if (state.failStreak >= 2 && typeof GM_openInTab === 'function') fallbackToWorkTab();
                return;
            }
        }
        if (!state.pending) {
            if (!state.nextAt) { state.nextAt = now + 250; save(); }
            else if (now >= state.nextAt) startNextSearch();
        }
    }

    function startRun() {
        // 3.0.9: a suspended account never runs again. A verification stop
        // clears only when the user presses Start again.
        if (typeof suspendedNow === 'function' && suspendedNow()) { flashStatus('Account suspended — automation stopped'); return; }
        if (typeof daySearchesLeft === 'function' && daySearchesLeft() <= 0) { flashStatus('Safe mode: daily search limit reached. More tomorrow.'); return; }
        state.captchaStop = false;
        if (state.autoPlan) applyAutoPlan(state.autoPlan);
        if (typeof capPlanToDay === 'function') capPlanToDay(state);
        if (totalPlanned() <= 0) {
            flashStatus('Set at least one search first');
            return;
        }
        if (totalDone() >= totalPlanned()) {
            state.progress = { desktop: 0, mobile: 0 };
        }
        state.autoCooldownUntil = Date.now() + 120000;
        state.running = true;
        state.dailyOnly = false;
        state.dailyOnlyAt = 0;
        state.paused = '';
        state.pausedAt = 0;
        state.pending = null;
        state.pendingSince = 0;
        state.breakUntil = 0;
        state.failStreak = 0;
        state.recovered = 0;
        state.nextAt = Date.now() + 600;
        state.runStartedAt = Date.now();
        state.runStartPoints = stats.points != null ? Number(stats.points) : 0;
        state.runStartDesktop = stats.desktop != null ? Number(stats.desktop) : null;
        state.runStartToday = stats.today != null ? Number(stats.today) : null;
        state.stagnant = 0;
        state.creditCheck = null;
        state.autoDailyStarted = dailyDayKey();
        try { if (typeof GM_setValue === 'function') GM_setValue('ra_autostart_v1', dailyDayKey()); } catch (e) { /* ignore */ }
        save();
        // The dashboard tab stays untouched. On a Bing page the loop runs in
        // this tab in the hidden frame (2.43.0: no tab, no window, no page
        // change). Rewards tabs use the background work tab.
        if (!state.workTab) {
            if (canHttpSearch()) {
                startHttpRun();
                startNextSearch();
                render();
                return;
            }
            if (canFrameSearch()) {
                startFrameRun();
                startNextSearch();
                render();
                return;
            }
            state.runner = 'tab';
            const opened = openWorkTab();
            if (!opened) flashStatus('Allow background tabs for Bing to open the hidden search tab.');
            render();
            return;
        }
        startNextSearch();
        render();
    }

    function stopRun() {
        const workerHere = !!state.workTab;
        state.running = false;
        state.workTab = false;
        state.dailyOnly = false;
        state.dailyOnlyAt = 0;
        state.pending = null;
        state.pendingSince = 0;
        state.nextAt = 0;
        state.breakUntil = 0;
        state.paused = '';
        state.pausedAt = 0;
        state.failStreak = 0;
        activityToken += 1;
        recordRun(totalDone(), totalPlanned(), runExtra());
        // 2.17.0: stopping from the dashboard closes the handle; stopping from
        // inside the worker (menu command) shuts the worker itself down.
        closeWorkTab();
        if (workerHere) shutdownWorker(); else save();
        render();
    }

    // 2.41.0: the main button pauses or resumes the automatic mode. There is no
    // manual Start step: auto is on by default and starts on any tab by itself.
    function pauseAuto() {
        if (state.running || state.dailyOnly || state.workTab) stopRun();
        state.autoPaused = true;
        state.paused = '';
        state.pausedAt = 0;
        save();
        render();
    }
    // 2.54.0: another tab is working right now (fresh worker ping in storage).
    function otherWorkerFresh(now) {
        try {
            if (typeof GM_getValue === 'function') {
                const ping = Number(GM_getValue(ROOT_KEY + '_ping', 0)) || 0;
                if (ping && now - ping < 30000) return true;
            }
        } catch (e) { /* storage blocked */ }
        return false;
    }
    function resumeAuto() {
        state.autoPaused = false;
        state.autoDaily = true;
        state.paused = '';
        state.pausedAt = 0;
        state.autoCooldownUntil = 0;
        save();
        const now = Date.now();
        if (autoStartDue(now)) { startRun(); return; }
        // 2.54.0: another tab is already working: never start a second worker.
        if (otherWorkerFresh(now)) { render(); return; }
        // No live plan yet: run the planned searches right away; the auto timer
        // refines the plan as soon as the live counters arrive.
        // 2.49.0: a finished day never starts again from Resume auto.
        // 2.50.0: a finished run with real work left still resumes.
        if (dayDoneToday(stats)) { render(); return; }
        if (totalPlanned() > 0 && totalDone() < totalPlanned()) startRun(); else render();
    }

    // ---- live Rewards stats ------------------------------------------------
    // The Rewards dashboard is a React app, so the numbers are read from the
    // rendered page. Microsoft changes the markup from time to time, so each
    // number has several fallbacks: by label text (works in every language),
    // by the 2025-2026 selectors, then the dashboard API as a last resort.
    const REWARDS_API = 'https://rewards.bing.com/api/getuserinfo?type=1&X-Requested-With=XMLHttpRequest';
    let stats = { points: null, today: null, lifetime: null, desktop: null, desktopMax: null, desktopPoints: null, desktopPointsMax: null, mobile: null, mobileMax: null, offers: null, streak: null, claimable: null, month: null, year: null, dailySetDone: null, dailySetMax: null, dailySetPointsLeft: null, dailySetCards: null, bonusOffers: null, bonusDone: null, bonusMax: null, bonusOpen: null, punchCards: null, punchDone: null, punchMax: null, punchOpen: null, activities: [], goals: [], pointsPerSearch: null, exploreCards: null, exploreReport: null, streaks: null, exploreOffers: null, visualActivation: null, tier: null, tierLevel: null, stamps: null, streakProtection: null, streakBonus: null, checkIn: null, levelProgress: null, signedIn: null, starBonus: null, moreOffers: null, levelTasks: null, monthlyBonuses: null, dapi: null, liveAt: 0, at: 0, source: '', multiplier: null, dailySetTomorrow: null };
    let statsBusy = false;
    let statsFetchedAt = 0;
    let flightBusy = false;
    let flightTriedAt = 0;

    // ---- 2.10.0: account-based goal, point history, claim ---------------------
    // Live sources only: the dashboard API (availablePoints, lifetimePoints,
    // counters, catalog.catalogItems, pointClaimBannerPromotion.claimable_points)
    // and the dashboard DOM ("Ready to claim" card, labels). Nothing is invented:
    // with no signed-in data the panel says so and shows no numbers.
    let goalState = null;
    let catalog = [];
    let catalogAt = 0;
    let catalogTriedAt = 0;
    const CATALOG_TTL_MS = 6 * 3600 * 1000; // 2.54.0: refresh the catalog every 6 hours
    let claimBusy = false;
    let claimTriedAt = 0;
    let claimPasses = 0; // 2.28.0: extra passes while Ready to claim still shows a positive value
    let claimNote = '';
    let claimClickedAt = 0; // 2.19.0: the live API claimable counter wins right after a claim click
    // 2.40.0: called when the Bing day moves, so the new day starts with no
    // claim backoff, no extra-pass count and no note left from yesterday.
    // The saved claim records (ra_claims_v1) are history and stay untouched.
    function resetClaimForNewDay() {
        claimTriedAt = 0;
        claimPasses = 0;
        claimNote = '';
        claimClickedAt = 0;
        if (typeof render === 'function') render();
    }
    let goalSelSig = '';
    let priceDropNote = '';
    let priceDropNoteAt = 0;
    let chartSig = '';
    let todayGoalsSig = '';
    try {
        goalState = readGoal();
        const cached = readJsonKey(CATALOG_KEY, null);
        if (cached && Array.isArray(cached.items)) {
            catalog = cached.items;
            catalogAt = Number(cached.at) || 0;
            // 2.80.0: the catalog source decides which list wins (the flyout and
            // API lists carry dollar titles and ratios; the redeem page cards
            // do not). Old caches without a source are told apart by the titles.
            catalog.source = cached.source || (catalogDollarRate(cached.items) ? 'flyout' : 'redeem');
        }
    } catch (e) { /* storage blocked */ }

    function readJsonKey(key, fallback) {
        let raw = null;
        try { raw = GM_getValue(key, null); } catch (e) { raw = null; }
        if (raw == null || raw === '') return fallback;
        if (typeof raw === 'object') return raw;
        try { const out = JSON.parse(String(raw)); return out == null ? fallback : out; } catch (e) { return fallback; }
    }
    function writeJsonKey(key, value) {
        try { GM_setValue(key, JSON.stringify(value)); } catch (e) { /* storage blocked */ }
    }
    function readGoal() {
        const g = readJsonKey(GOAL_KEY, null);
        if (!g || typeof g !== 'object') return null;
        const title = String(g.title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        const cost = Number(g.points);
        if (!title && !(cost > 0)) return null;
        return { kind: g.kind === 'custom' ? 'custom' : 'reward', id: g.id == null ? '' : String(g.id).slice(0, 120), title: title || 'reward', points: cost > 0 ? Math.round(cost) : null, site: g.site === true, auto: g.auto === true };
    }
    function writeGoal(goal) {
        if (!goal) { try { GM_setValue(GOAL_KEY, ''); } catch (e) { /* storage blocked */ } return; }
        writeJsonKey(GOAL_KEY, goal);
    }
    // 2.17.0: portable panel settings (panel position, UI mode and goal) so a
    // second browser profile starts from the same place. Pure helpers, no GM_*.
    function settingsSnapshot(pos, mode, goal) {
        const out = { v: 1, ui: mode === 'advanced' ? 'advanced' : 'simple', pos: null, goal: null };
        if (pos && Number.isFinite(Number(pos.left)) && Number.isFinite(Number(pos.top))) {
            out.pos = { left: Math.round(Number(pos.left)), top: Math.round(Number(pos.top)) };
        }
        if (goal && typeof goal === 'object') {
            const title = String(goal.title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
            const cost = Number(goal.points);
            if (title || cost > 0) {
                out.goal = { kind: goal.kind === 'custom' ? 'custom' : 'reward', id: goal.id == null ? '' : String(goal.id).slice(0, 120), title: title || 'reward', points: cost > 0 ? Math.round(cost) : null };
            }
        }
        return out;
    }
    function settingsFromJson(text) {
        let raw = null;
        try { raw = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { return null; }
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
        const out = { ui: raw.ui === 'advanced' ? 'advanced' : 'simple', pos: null, goal: null };
        if (raw.pos && typeof raw.pos === 'object' && Number.isFinite(Number(raw.pos.left)) && Number.isFinite(Number(raw.pos.top))) {
            out.pos = { left: Math.round(Number(raw.pos.left)), top: Math.round(Number(raw.pos.top)) };
        }
        if (raw.goal && typeof raw.goal === 'object') {
            const title = String(raw.goal.title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
            const cost = Number(raw.goal.points);
            if (title || cost > 0) {
                out.goal = { kind: raw.goal.kind === 'custom' ? 'custom' : 'reward', id: raw.goal.id == null ? '' : String(raw.goal.id).slice(0, 120), title: title || 'reward', points: cost > 0 ? Math.round(cost) : null };
            }
        }
        return out;
    }

    // Catalog items straight from the dashboard payload (catalog.catalogItems):
    // each has a title and a price in points. Pure so tests feed a fixture.
    function catalogItemsFrom(data) {
        const out = [];
        if (!data || typeof data !== 'object') return out;
        const dash = data.dashboard && typeof data.dashboard === 'object' ? data.dashboard : null;
        const cat = data.catalog && typeof data.catalog === 'object' ? data.catalog : (dash && dash.catalog && typeof dash.catalog === 'object' ? dash.catalog : null);
        const items = cat && Array.isArray(cat.catalogItems) ? cat.catalogItems : (Array.isArray(data.catalogItems) ? data.catalogItems : (dash && Array.isArray(dash.catalogItems) ? dash.catalogItems : []));
        const seen = {};
        for (let i = 0; i < items.length && out.length < 80; i += 1) {
            const it = items[i] || {};
            // 2.57.0: the flyout catalog items carry the name in attributes.title
            // and the SKU in name; the dashboard items carry title and offerId.
            const attrs = it.attributes && typeof it.attributes === 'object' ? it.attributes : {};
            const title = String(attrs.title || attrs.english_title || it.title || it.name || '').replace(/\s+/g, ' ').trim().slice(0, 70);
            const price = Number(it.price != null ? it.price : it.originalPrice);
            if (!title || !(price > 0) || it.disabled === true) continue;
            const flag = function (v) { return v === true || String(v).toLowerCase() === 'true'; };
            if (flag(it.isWinnerItem) || flag(it.isHidden)) continue;
            if (attrs.category && String(attrs.category).toLowerCase() !== 'shop') continue;
            if (/\{0\}/.test(title)) continue;
            const id = String(it.offerId || it.productId || it.sku || it.catalogItemId || it.name || title).slice(0, 120);
            if (seen[id]) continue;
            seen[id] = 1;
            const item = { id: id, title: title, points: Math.round(price) };
            const ratio = Number(attrs.variableItemPointsToCurrencyConversionRatio);
            if (ratio > 0) item.ratio = ratio;
            out.push(item);
        }
        out.sort(function (a, b) { return a.points - b.points || a.title.localeCompare(b.title); });
        return out;
    }
    // Fallback catalog: the cards on rewards.bing.com/redeem (a[href*="/redeem/sku/"]).
    function catalogItemsFromPage(doc) {
        const d = doc || document;
        const out = [];
        try {
            const links = d.querySelectorAll('a[href*="/redeem/sku/"]');
            for (let i = 0; i < links.length && out.length < 80; i += 1) {
                const node = links[i];
                const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
                const m = text.match(/([\d.,]+)\s*(?:pts?|points?|puntos?)\b/i);
                if (!m) continue;
                const points = toInt(m[1]);
                if (!(points > 0)) continue;
                const title = text.replace(m[0], '').trim().slice(0, 60) || 'reward';
                const id = String(node.getAttribute('href') || title).slice(0, 120);
                if (out.some(function (x) { return x.id === id; })) continue;
                out.push({ id: id, title: title, points: points });
            }
        } catch (e) { /* page mid-render */ }
        out.sort(function (a, b) { return a.points - b.points || a.title.localeCompare(b.title); });
        return out;
    }
    // 2.12.0: the Rewards dashboard is a Next.js app. Its numbers live in the
    // flight payload (self.__next_f.push chunks) as well as in the DOM: the
    // real session showed the old REST endpoint and the DOM labels can miss
    // while the payload still carries availablePoints, lifetimeEarn and
    // pointClaim.points. These helpers read that payload; pure, so tests feed
    // a fixture.
    function flightText(html) {
        const out = [];
        const re = /self\.__next_f\.push\(\[1,\s*"((?:[^"\\]|\\.)*)"\]\)/g;
        let m;
        const src = String(html || '');
        while ((m = re.exec(src)) && out.length < 4000) {
            try { out.push(JSON.parse('"' + m[1] + '"')); } catch (e) { out.push(m[1]); }
        }
        return out.join('');
    }
    // 2.85.0: the dashboard page text has no "Lifetime points" label now (it
    // shows badge lines like "1,997 lifetime points"). The page RSC payload
    // still has lifetimeEarn, so lifetime never depends on the flight XHR.
    function lifetimeFromRsc(html) {
        const text = (flightText(html) || String(html == null ? '' : html)).replace(/\\"/g, '"');
        if (!text) return null;
        let m; let v = null;
        const re = /"lifetimeEarn"\s*:\s*"?(\d+)"?(?=\s*[,}])/g;
        while ((m = re.exec(text))) { const n = Number(m[1]); if (Number.isFinite(n)) v = n; }
        return v != null && v >= 0 ? v : null;
    }
    // 2.13.0: the pointClaim object carries a nested entries array
    // ({ points: 423, entries: [{ category, description, points }] }), so a
    // flat regex misses it. Brace-match the object, parse it when it parses
    // and fall back to the first points field. Pure.
    function jsonBlockAt(text, key) {
        const src = String(text || '');
        const at = src.indexOf('"' + key + '"');
        if (at < 0) return null;
        const colon = src.indexOf(':', at + key.length + 2);
        if (colon < 0) return null;
        let i = colon + 1;
        while (i < src.length && /\s/.test(src[i])) i += 1;
        const open = src[i];
        if (open !== '{' && open !== '[') return null;
        const close = open === '{' ? '}' : ']';
        let depth = 0;
        let inStr = false;
        let esc = false;
        for (let j = i; j < src.length && j < i + 200000; j += 1) {
            const ch = src[j];
            if (inStr) {
                if (esc) esc = false;
                else if (ch === '\\') esc = true;
                else if (ch === '"') inStr = false;
                continue;
            }
            if (ch === '"') { inStr = true; continue; }
            if (ch === open) depth += 1;
            else if (ch === close) { depth -= 1; if (depth === 0) return src.slice(i, j + 1); }
        }
        return null;
    }
    function claimableFromText(text) {
        const block = jsonBlockAt(text, 'pointClaim');
        if (!block) return null;
        try {
            const pc = JSON.parse(block);
            if (pc == null) return null;
            const top = Number(pc.points);
            if (Number.isFinite(top) && top >= 0) return Math.round(top);
            if (Array.isArray(pc.entries)) {
                let sum = 0;
                pc.entries.forEach(function (e) { sum += Number(e && e.points) || 0; });
                return sum >= 0 ? sum : null;
            }
        } catch (e) { /* fall through to the flat read */ }
        const m = block.match(/"points"\s*:\s*"?(\d+)"?/);
        return m ? parseInt(m[1], 10) : null;
    }
    function statsFromFlight(html) {
        const out = {};
        const text = (flightText(html) || String(html == null ? '' : html)).replace(/\\"/g, '"');
        if (!text) return out;
        const lastNum = function (re) {
            let m; let v = null;
            while ((m = re.exec(text))) { const n = Number(m[1]); if (Number.isFinite(n)) v = n; }
            return v;
        };
        const avail = lastNum(/"availablePoints"\s*:\s*"?(\d+)"?(?=\s*[,}])/g);
        if (avail != null && avail >= 0) out.points = avail;
        const life = lastNum(/"lifetimeEarn"\s*:\s*"?(\d+)"?(?=\s*[,}])/g);
        if (life != null && life >= 0) out.lifetime = life;
        const today = lastNum(/"todayPoints"\s*:\s*"?(\d+)"?(?=\s*[,}])/g) ?? lastNum(/"pointsEarnedToday"\s*:\s*"?(\d+)"?(?=\s*[,}])/g);
        if (today != null && today >= 0) out.today = today;
        const streak = lastNum(/"dailyStreak"\s*:\s*"?(\d+)"?(?=\s*[,}])/g) ?? lastNum(/"streakCount"\s*:\s*"?(\d+)"?(?=\s*[,}])/g);
        if (streak != null && streak >= 0) out.streak = streak;
        const month = lastNum(/"pointsEarnedThisMonth"\s*:\s*"?(\d+)"?(?=\s*[,}])/g) ?? lastNum(/"monthlyPoints"\s*:\s*"?(\d+)"?(?=\s*[,}])/g);
        if (month != null && month >= 0) out.month = month;
        const year = lastNum(/"pointsEarnedThisYear"\s*:\s*"?(\d+)"?(?=\s*[,}])/g) ?? lastNum(/"yearlyPoints"\s*:\s*"?(\d+)"?(?=\s*[,}])/g);
        if (year != null && year >= 0) out.year = year;
        const claim = claimableFromText(text);
        if (claim != null && claim >= 0) out.claimable = claim;
        // counters block: search progress and daily set come as JSON arrays
        const countersBlock = jsonBlockAt(text, 'counters');
        if (countersBlock) {
            try {
                const c = JSON.parse(countersBlock);
                const sumPc = function (list) {
                    if (!Array.isArray(list) || !list.length) return null;
                    let a = 0; let b = 0;
                    list.forEach(function (x) { a += Number(x.pointProgress) || 0; b += Number(x.pointProgressMax || x.pointMax) || 0; });
                    return b > 0 ? { done: a, max: b } : null;
                };
                const pc = sumPc(c.pcSearch);
                const mob = sumPc(c.mobileSearch);
                if (pc) { out.desktop = pc.done; out.desktopMax = pc.max; }
                if (mob) { out.mobile = mob.done; out.mobileMax = mob.max; }
                const ds = Array.isArray(c.dailySet) ? c.dailySet : null;
                if (ds && ds.length) {
                    let done = 0;
                    ds.forEach(function (x) {
                        if (x && (x.completed === true || x.isCompleted === true || (x.pointProgress != null && Number(x.pointProgress) > 0 && Number(x.pointProgress) >= Number(x.pointProgressMax || x.pointMax || 1)))) done += 1;
                    });
                    out.dailySetDone = done;
                    out.dailySetMax = ds.length;
                }
            } catch (e) { /* counters not parseable */ }
        }
        // pending activities: activity cards that are not completed
        const acts = [];
        try {
            const actRe = /"(?:title|name|activityTitle)"\s*:\s*"([^"]{3,60})"[^{}]{0,400}?"(?:completed|isCompleted)"\s*:\s*false/g;
            let am;
            while ((am = actRe.exec(text)) && acts.length < 5) {
                let title = am[1].trim();
                try { title = JSON.parse('"' + title + '"'); } catch (e) { /* raw */ }
                if (title && acts.indexOf(title) < 0 && /activity|quiz|explore|search|level|points|earn|play/i.test(title)) acts.push(title);
            }
        } catch (e) { /* ignore */ }
        if (acts.length) out.activities = acts;
        // 2.51.0: the 2026-11 RSC payload counters (points) when the old
        // "counters" block is not there.
        try {
            const pc = parsePointsCounters(html);
            if (out.desktop == null && pc.desktop != null && pc.desktopMax != null) { out.desktop = pc.desktop; out.desktopMax = pc.desktopMax; }
            if (out.mobile == null && pc.mobile != null && pc.mobileMax != null) { out.mobile = pc.mobile; out.mobileMax = pc.mobileMax; }
            if (out.points == null && pc.points != null) out.points = pc.points;
            if (out.today == null && pc.today != null) out.today = pc.today;
            if (out.searches == null && pc.searches != null) { out.searches = pc.searches; out.searchesMax = pc.searchesMax; }
            if (pc.pointsPerSearch != null) out.pointsPerSearch = pc.pointsPerSearch;
        } catch (e) { /* optional */ }
        // 2.51.0: More activities and punch cards from the RSC offers when the
        // old API list is gone (the 2026-11 /api/getuserinfo answers 401).
        try {
            const offers = parseOffersRsc(html);
            if (offers.length) {
                const bonus = bonusOffersFromRsc(offers);
                let bmax = 0; let bdone = 0; let bopen = 0;
                bonus.forEach(function (o) {
                    if (!bonusOfferBase(o) || !(Number(o.points) > 0)) return;
                    bmax += 1;
                    if (o.complete) bdone += 1; else bopen += 1;
                });
                if (bmax > 0) { out.bonusOffers = bonus; out.bonusMax = bmax; out.bonusDone = bdone; out.bonusOpen = bopen; }
                // 2.52.0: quest links and ids join the punch card list; the
                // Explore cards and the Visual Search activation offer get
                // their own lists.
                const punch = mergePunchCards(punchCardsFromOffers(offers), questsFromHtml(html));
                let pmax = 0; let pdone = 0; let popen = 0;
                punch.forEach(function (c) {
                    if (!c || !(Number(c.points) > 0) || c.locked) return;
                    pmax += 1;
                    if (c.complete) pdone += 1; else popen += 1;
                });
                if (pmax > 0) { out.punchCards = punch; out.punchMax = pmax; out.punchDone = pdone; out.punchOpen = popen; }
                const explore = exploreOffersFromRsc(offers);
                if (explore.length) out.exploreOffers = explore;
                const activation = visualActivationFromOffers(offers);
                if (activation) out.visualActivation = activation;
            }
        } catch (e) { /* optional */ }
        // 2.52.0: streaks from the RSC payload (search, daily set, visual...).
        try {
            const streaks = parseStreaksRsc(html);
            if (streaks.length) out.streaks = streaks;
        } catch (e) { /* optional */ }
        // 2.55.0: the 2026 tier (Member, Silver, Gold) from the payload.
        try {
            const tier = parseLevelInfo(html);
            if (tier) { out.tier = tier.name; out.tierLevel = tier.level; }
        } catch (e) { /* optional */ }
        return out;
    }
    function catalogFromFlight(html) {
        const raw = flightText(html);
        const scan = function (text) {
            const at = text.indexOf('"catalogItems"');
            if (at < 0) return null;
            const start = text.indexOf('[', at);
            if (start < 0) return null;
            let depth = 0; let end = -1; let inStr = false; let esc = false;
            for (let i = start; i < text.length && i < start + 400000; i += 1) {
                const ch = text[i];
                if (inStr) {
                    if (esc) esc = false;
                    else if (ch === '\\') esc = true;
                    else if (ch === '"') inStr = false;
                    continue;
                }
                if (ch === '"') { inStr = true; continue; }
                if (ch === '[') depth += 1;
                else if (ch === ']') { depth -= 1; if (depth === 0) { end = i + 1; break; } }
            }
            if (end < 0) return null;
            try { return JSON.parse(text.slice(start, end)); } catch (e) { return null; }
        };
        let arr = scan(raw);
        if (!arr) arr = scan(raw.replace(/\\"/g, '"'));
        if (!arr) return [];
        return catalogItemsFrom({ catalog: { catalogItems: arr } });
    }
    // Fetch the dashboard HTML once a minute at most and read the flight
    // payload: the same numbers the page renders, without depending on the
    // old REST endpoint or on a label being on screen.
    function fetchFlightStats() {
        const now = Date.now();
        if (flightBusy || now - flightTriedAt < 60000) return;
        flightBusy = true;
        flightTriedAt = now;
        const done = function (ok, html) {
            flightBusy = false;
            if (!ok || !html) return;
            try { if (typeof noteSuspendedText === 'function') noteSuspendedText(html, 'dashboard'); } catch (e) { /* optional */ }
            const out = statsFromFlight(html);
            const items = catalogFromFlight(html);
            if (items.length && (!catalog.length || (catalogAt && Date.now() - catalogAt > CATALOG_TTL_MS))) {
                noteCatalog(items);
                catalog = items;
                catalogAt = Date.now();
                catalog.source = 'flight';
                writeJsonKey(CATALOG_KEY, { at: catalogAt, items: items, source: 'flight' });
                autoPickGoal();
            }
            if (out.points != null || out.lifetime != null || out.claimable != null || out.month != null || out.year != null || out.streak != null || out.today != null || out.desktop != null || out.searches != null || out.bonusOffers != null || out.punchCards != null || out.streaks != null || out.exploreOffers != null || out.visualActivation != null || out.tier != null) {
                mergeStats(out, 'flight');
                recordPointsSnapshot(stats.points, stats.lifetime, stats.today);
                maybeClaim();
                render();
                fetchSiteGoal(false);
            }
        };
        try {
            // 2.86.0: /dashboard directly. The flyout response clears the
            // Rewards session cookie (rn_S), and then / redirects to /about
            // (no data) and /dashboard redirects to the sign-in page. The
            // flight read runs before the flyout fetch (see refreshStats).
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET', url: rewardsBase() + '/dashboard', timeout: 8000,
                    onload: function (res) { done(res.status >= 200 && res.status < 300, res.responseText); },
                    onerror: function () { done(false, null); },
                    ontimeout: function () { done(false, null); }
                });
            } else if (typeof fetch === 'function') {
                fetch(rewardsBase() + '/dashboard', { credentials: 'include', cache: 'no-store' })
                    .then(function (r) { if (!r.ok) throw new Error('bad'); return r.text(); })
                    .then(function (t) { done(true, t); })
                    .catch(function () { done(false, null); });
            } else { flightBusy = false; }
        } catch (e) { flightBusy = false; }
    }
    function fetchCatalog() {
        const now = Date.now();
        // 2.54.0: refresh the catalog when it is older than 6 hours, not only
        // when it is empty. The 5 minute throttle still applies.
        if (now - catalogTriedAt < 5 * 60000) return;
        if (catalog.length && catalogAt && now - catalogAt < CATALOG_TTL_MS) return;
        catalogTriedAt = now;
        const done = function (ok, html) {
            if (!ok || !html) return;
            let items = [];
            try {
                if (typeof DOMParser === 'function') items = catalogItemsFromPage(new DOMParser().parseFromString(html, 'text/html'));
            } catch (e) { items = []; }
            if (!items.length) items = catalogFromFlight(html);
            if (items.length) {
                // 2.80.0: the redeem page cards carry no dollar titles; never
                // replace the rich flyout/API catalog with them.
                if (catalog.source && catalog.source !== 'redeem') return;
                noteCatalog(items);
                catalog = items;
                catalogAt = Date.now();
                catalog.source = 'redeem';
                writeJsonKey(CATALOG_KEY, { at: catalogAt, items: items, source: 'redeem' });
                autoPickGoal();
                render();
            }
        };
        try {
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET', url: rewardsBase() + '/redeem', timeout: 8000,
                    onload: function (res) { done(res.status >= 200 && res.status < 300, res.responseText); },
                    onerror: function () { done(false, null); },
                    ontimeout: function () { done(false, null); }
                });
            } else if (typeof fetch === 'function') {
                fetch(rewardsBase() + '/redeem', { credentials: 'include', cache: 'no-store' })
                    .then(function (r) { if (!r.ok) throw new Error('bad'); return r.text(); })
                    .then(function (t) { done(true, t); })
                    .catch(function () { done(false, null); });
            }
        } catch (e) { /* ignore */ }
    }
    // Daily point snapshots: one per local day, kept 60 days. Real observations
    // only, so the daily pace and the period totals come from the account itself.
    function readPtsHistory() {
        const h = readJsonKey(PTS_KEY, {});
        return h && typeof h === 'object' && !Array.isArray(h) ? h : {};
    }
    function recordPointsSnapshot(points, lifetime, today) {
        if (points == null && lifetime == null && today == null) return;
        const h = readPtsHistory();
        const key = todayKey();
        const prev = h[key] || {};
        const row = {
            points: points != null ? Math.round(points) : (prev.points != null ? prev.points : null),
            lifetime: lifetime != null ? Math.round(lifetime) : (prev.lifetime != null ? prev.lifetime : null),
            today: today != null ? Math.round(today) : (prev.today != null ? prev.today : null)
        };
        if (prev.points === row.points && prev.lifetime === row.lifetime && prev.today === row.today) return;
        h[key] = row;
        const keys = Object.keys(h).sort();
        if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(function (k) { delete h[k]; });
        writeJsonKey(PTS_KEY, h);
    }
    // Real daily pace in points/day: today's own figure when the page has one
    // (and it is above zero), else the average of the positive day-over-day
    // gains in the stored snapshots (last 14 days). Null when there is no basis.
    function paceOf(history, todayPoints, today) {
        if (todayPoints != null && Number(todayPoints) > 0) return Math.round(Number(todayPoints));
        const keys = Object.keys(history || {}).sort().slice(-15);
        const dayKey = String(today || '');
        let sum = 0; let n = 0;
        for (let i = 1; i < keys.length; i += 1) {
            if (dayKey && keys[i] > dayKey) break;
            const a = history[keys[i - 1]] || {}; const b = history[keys[i]] || {};
            const pa = a.points != null ? Number(a.points) : null;
            const pb = b.points != null ? Number(b.points) : null;
            if (pa == null || pb == null) continue;
            const gain = pb - pa;
            if (gain > 0) { sum += gain; n += 1; }
        }
        return n > 0 ? Math.round(sum / n) : null;
    }
    // Month and year earned on the days this script recorded (real snapshots,
    // partial by nature: they start the first day the script ran). `today` is
    // used when the dashboard gave it, else the lifetime (or balance) gain.
    function periodTotals(history, today) {
        const keys = Object.keys(history || {}).sort();
        const dayKey = String(today || keys[keys.length - 1] || '');
        const ym = dayKey.slice(0, 7); const yr = dayKey.slice(0, 4);
        let month = 0; let year = 0; let mSeen = 0; let ySeen = 0;
        for (let i = 0; i < keys.length; i += 1) {
            const k = keys[i]; const row = history[k] || {};
            let earned = row.today != null ? Number(row.today) : null;
            if (!(earned > 0) && i > 0) {
                const prev = history[keys[i - 1]] || {};
                if (row.lifetime != null && prev.lifetime != null) earned = Math.max(0, Number(row.lifetime) - Number(prev.lifetime));
                else if (row.points != null && prev.points != null) earned = Math.max(0, Number(row.points) - Number(prev.points));
            }
            earned = earned != null && earned > 0 ? earned : 0;
            if (k.slice(0, 4) === yr) { year += earned; ySeen += 1; }
            if (k.slice(0, 7) === ym) { month += earned; mSeen += 1; }
        }
        return { month: mSeen ? month : null, year: ySeen ? year : null, since: keys.length ? keys[0] : '' };
    }
    // 2.80.0: the points earned on one recorded day: the day's own figure when
    // it is above zero, else the lifetime (or balance) gain over the previous
    // recorded day. Same rule as periodTotals and weekPts, so the week strip
    // chip and the week total always agree.
    function dayEarned(history, key) {
        const h = history && typeof history === 'object' ? history : {};
        const keys = Object.keys(h).sort();
        const i = keys.indexOf(String(key));
        if (i < 0) return 0;
        const row = h[keys[i]] || {};
        let earned = row.today != null ? Number(row.today) : null;
        if (!(earned > 0) && i > 0) {
            const prev = h[keys[i - 1]] || {};
            if (row.lifetime != null && prev.lifetime != null) earned = Math.max(0, Number(row.lifetime) - Number(prev.lifetime));
            else if (row.points != null && prev.points != null) earned = Math.max(0, Number(row.points) - Number(prev.points));
        }
        return earned != null && earned > 0 ? earned : 0;
    }
    // 2.78.0: points earned on the last seven local days (today and the six
    // before), from the recorded snapshots. Same earned rule as periodTotals:
    // the day's own figure when it is above zero, else the lifetime (or
    // balance) gain over the previous recorded day. Null when no day in the
    // window was recorded, so a fresh install shows no pill.
    function weekPts(history, today) {
        const h = history && typeof history === 'object' ? history : {};
        const keys = Object.keys(h).sort();
        if (!keys.length) return null;
        const dayKey = String(today || keys[keys.length - 1] || '');
        const base = new Date(dayKey + 'T12:00:00');
        if (isNaN(base.getTime())) return null;
        const from = new Date(base.getTime());
        from.setDate(from.getDate() - 6);
        const fromKey = from.getFullYear() + '-' + String(from.getMonth() + 1).padStart(2, '0') + '-' + String(from.getDate()).padStart(2, '0');
        let pts = 0; let seen = 0;
        for (let i = 0; i < keys.length; i += 1) {
            const k = keys[i];
            if (k < fromKey || k > dayKey) continue;
            pts += dayEarned(h, k);
            seen += 1;
        }
        return seen ? pts : null;
    }
    // 2.90.0: the last n local days of the points history, oldest first. Each
    // row has the day key, the short label (12/23), the points earned that day
    // (same rule as dayEarned) and whether the day was recorded at all.
    function historyDays(history, today, n) {
        const h = history && typeof history === 'object' ? history : {};
        const count = Math.max(1, Math.min(60, Number(n) || 14));
        const dayKey = String(today || todayKey());
        const base = new Date(dayKey + 'T12:00:00');
        if (isNaN(base.getTime())) return [];
        const out = [];
        for (let back = count - 1; back >= 0; back -= 1) {
            const d = new Date(base.getTime());
            d.setDate(d.getDate() - back);
            const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
            const row = h[key];
            out.push({ key: key, label: String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0'), earned: row ? dayEarned(h, key) : 0, recorded: !!row, today: back === 0 });
        }
        return out;
    }
    // 2.90.0: the last n rolling weeks (7 days each, ending today), newest
    // first. A week with no recorded day has days: 0 and pts: 0.
    function historyWeeks(history, today, n) {
        const h = history && typeof history === 'object' ? history : {};
        const count = Math.max(1, Math.min(8, Number(n) || 4));
        const dayKey = String(today || todayKey());
        const base = new Date(dayKey + 'T12:00:00');
        if (isNaN(base.getTime())) return [];
        const labels = ['This week', 'Last week', '2 weeks ago', '3 weeks ago', '4 weeks ago', '5 weeks ago', '6 weeks ago', '7 weeks ago'];
        const out = [];
        for (let w = 0; w < count; w += 1) {
            let pts = 0;
            let days = 0;
            for (let k = 0; k < 7; k += 1) {
                const d = new Date(base.getTime());
                d.setDate(d.getDate() - (w * 7 + k));
                const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                if (!h[key]) continue;
                days += 1;
                pts += dayEarned(h, key);
            }
            out.push({ label: labels[w] || (w + ' weeks ago'), pts: pts, days: days });
        }
        return out;
    }
    // 2.90.0: one summary for the last n days: total, average per recorded day
    // and the best day. Null when no day in the window was recorded.
    function historySummary(history, today, n) {
        const days = historyDays(history, today, n || 14);
        let total = 0;
        let seen = 0;
        let best = null;
        days.forEach(function (d) {
            if (!d.recorded) return;
            seen += 1;
            total += d.earned;
            if (d.earned > 0 && (!best || d.earned > best.earned)) best = { key: d.key, label: d.label, earned: d.earned };
        });
        if (!seen) return null;
        return { total: total, days: seen, avg: Math.round(total / seen), best: best };
    }
    // 2.93.0: the Simple weekly summary: points of the week, best day and the
    // streak in one small card. Null when there is no week data and no streak.
    function weekSummary(history, today, streak) {
        const pts = weekPts(history, today);
        const sum = historySummary(history, today, 7);
        const days = streak && Number(streak.days) > 0 ? Math.floor(Number(streak.days)) : null;
        if (pts == null && days == null) return null;
        return {
            pts: pts,
            best: sum && sum.best ? { key: sum.best.key, label: sum.best.label, earned: sum.best.earned } : null,
            streakDays: days,
            atRisk: !!(streak && streak.atRisk)
        };
    }
    // 3.0.2: the streak calendar for the current month: a grid of weeks
    // (Sunday first). A day is a streak day when it is inside the live streak
    // count (ending today when today is done, else yesterday), a points day
    // when the recorded points are above zero, today, or a future day. Null
    // when the date is bad.
    // 3.0.3: monthOffset shows an earlier month (0 = this month, -1 = last
    // month, down to -6). canPrev and canNext say which arrows make sense.
    function streakCalendar(history, today, streakDays, doneToday, monthOffset) {
        const h = history && typeof history === 'object' ? history : {};
        const dayKey = String(today || todayKey());
        const base = new Date(dayKey + 'T12:00:00');
        if (isNaN(base.getTime())) return null;
        const off = Math.max(-6, Math.min(0, Math.floor(Number(monthOffset) || 0)));
        const first = new Date(base.getFullYear(), base.getMonth() + off, 1, 12);
        const y = first.getFullYear();
        const m = first.getMonth();
        const dim = new Date(y, m + 1, 0).getDate();
        const firstDow = new Date(y, m, 1).getDay();
        const keyOf = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        const streak = Math.max(0, Math.floor(Number(streakDays) || 0));
        const end = new Date(base.getTime());
        if (!doneToday) end.setDate(end.getDate() - 1);
        const start = new Date(end.getTime());
        start.setDate(start.getDate() - Math.max(0, streak - 1));
        const startKey = keyOf(start);
        const endKey = keyOf(end);
        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        const monthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const cells = [];
        let doneCount = 0;
        for (let day = 1; day <= dim; day += 1) {
            const d = new Date(y, m, day, 12);
            const key = keyOf(d);
            const isToday = key === dayKey;
            const future = key > dayKey;
            const inStreak = !future && streak > 0 && key >= startKey && key <= endKey;
            const earned = future ? 0 : dayEarned(h, key);
            const recorded = !future && !!h[key];
            const cls = future ? 'future' : (inStreak ? 'on' : (earned > 0 ? 'hit' : (recorded ? 'rec' : 'off')));
            if (inStreak || earned > 0) doneCount += 1;
            const label = monthShort[m] + ' ' + day;
            let tip = label + ': ';
            if (future) tip += 'later this month';
            else if (inStreak) tip += 'streak day' + (earned > 0 ? ' · +' + fmtPts(earned) + ' pts' : '');
            else if (earned > 0) tip += '+' + fmtPts(earned) + ' pts';
            else if (recorded) tip += 'no points';
            else tip += 'no data';
            if (isToday) tip = label + ': today' + (inStreak ? ' · streak day' : (earned > 0 ? ' · +' + fmtPts(earned) + ' pts' : ' · not done yet'));
            cells.push({ key: key, day: day, cls: cls, today: isToday, future: future, streak: inStreak, earned: earned, title: tip });
        }
        const weeks = [];
        let row = [];
        for (let i = 0; i < firstDow; i += 1) row.push(null);
        cells.forEach(function (c) {
            row.push(c);
            if (row.length === 7) { weeks.push(row); row = []; }
        });
        if (row.length) { while (row.length < 7) row.push(null); weeks.push(row); }
        const firstKey = keyOf(new Date(y, m, 1, 12));
        let hasData = false;
        let earlier = streak > 0 && startKey < firstKey;
        Object.keys(h).forEach(function (k) {
            if (k > dayKey || dayEarned(h, k) <= 0) return;
            hasData = true;
            if (k < firstKey) earlier = true;
        });
        return { year: y, month: m + 1, title: monthNames[m] + ' ' + y, weeks: weeks, cells: cells, doneCount: doneCount, streakDays: streak, todayDone: !!doneToday, offset: off, canPrev: off > -6 && earlier, canNext: off < 0, hasData: hasData };
    }
    // 3.0.2: the Simple streak line: the live streak, the state of today and
    // how many days of this month are done. Null when there is nothing to show.
    function streakLineInfo(history, today, streakDays, doneToday, atRisk) {
        const cal = streakCalendar(history, today, streakDays, doneToday);
        if (!cal) return null;
        const days = cal.streakDays;
        if (!(days > 0) && !(cal.doneCount > 0)) return null;
        const monthBit = cal.doneCount + (cal.doneCount === 1 ? ' day' : ' days') + ' done this month';
        if (!(days > 0)) return { main: monthBit, rest: '', tone: 'idle', text: monthBit, days: 0, doneCount: cal.doneCount, month: cal.title };
        const state = doneToday ? 'kept today' : (atRisk ? 'at risk' : 'not done yet');
        const main = 'streak ' + days + (days === 1 ? ' day' : ' days');
        const rest = state + ' · ' + monthBit;
        return { main: main, rest: rest, tone: doneToday ? 'ok' : (atRisk ? 'warn' : 'idle'), text: main + ' · ' + rest, days: days, doneCount: cal.doneCount, month: cal.title };
    }
    // 2.93.0: the points history as a CSV file: one row per recorded day,
    // oldest first. Columns: date, earned, points, lifetime, today.
    function historyCsv(history) {
        const h = history && typeof history === 'object' ? history : {};
        const keys = Object.keys(h).sort();
        const lines = ['date,earned,points,lifetime,today'];
        const num = function (v) { return v != null && Number.isFinite(Number(v)) ? String(Math.round(Number(v))) : ''; };
        keys.forEach(function (k) {
            const row = h[k] || {};
            lines.push([k, String(dayEarned(h, k)), num(row.points), num(row.lifetime), num(row.today)].join(','));
        });
        return lines.join('\r\n') + '\r\n';
    }
    function historyCsvName(today) {
        return 'rewards-history-' + String(today || todayKey()) + '.csv';
    }
    // 2.94.0: the 14-day points sparkline: one point per day (points earned),
    // placed in a 100 x 100 box (percent positions) so the SVG line and the
    // HTML dots fit any width. The line is a smooth curve; the area fills
    // under it down to the base line. Null when no day was recorded.
    function historySpark(history, today, n) {
        const days = historyDays(history, today, n || 14);
        const seen = days.filter(function (d) { return d.recorded; });
        if (!seen.length) return null;
        const max = days.reduce(function (m, d) { return Math.max(m, d.earned); }, 0) || 1;
        const top = 8; const bottom = 4; const span = 100 - top - bottom;
        const step = days.length > 1 ? (100 - 8) / (days.length - 1) : 0;
        const pts = days.map(function (d, i) {
            const x = Math.round((4 + i * step) * 10) / 10;
            const y = Math.round((100 - bottom - (d.earned / max) * span) * 10) / 10;
            return { key: d.key, label: d.label, earned: d.earned, recorded: d.recorded, today: d.today, x: x, y: y };
        });
        let d = 'M' + pts[0].x + ' ' + pts[0].y;
        for (let i = 1; i < pts.length; i += 1) {
            const a = pts[i - 1]; const b = pts[i];
            const cx = Math.round(((a.x + b.x) / 2) * 10) / 10;
            d += ' C' + cx + ' ' + a.y + ' ' + cx + ' ' + b.y + ' ' + b.x + ' ' + b.y;
        }
        const base = 100 - bottom;
        const area = d + ' L' + pts[pts.length - 1].x + ' ' + base + ' L' + pts[0].x + ' ' + base + ' Z';
        let best = null;
        pts.forEach(function (p) { if (p.earned > 0 && (!best || p.earned > best.earned)) best = p; });
        return { max: max, points: pts, d: d, area: area, base: base, best: best };
    }
    // 2.90.0: the dollar amount of one reward title ("$10 Amazon.com Gift Card"
    // -> 10, "$1.25 XBOX Gift Card" -> 1.25). Null when the title has no dollar
    // amount (sweepstakes, boosts, custom amounts with {0}).
    function rewardDollars(title) {
        const t = String(title == null ? '' : title).replace(/\s+/g, ' ').trim();
        if (!t || /\{0\}/.test(t)) return null;
        const m = t.match(/(\$|£|€)\s*([0-9]+(?:\.[0-9]{1,2})?)/) || t.match(/([0-9]+(?:\.[0-9]{1,2})?)\s*(usd|dollars?|gbp|eur)\b/i);
        if (!m) return null;
        let symbol = '$';
        let dollars = 0;
        if (m.length >= 3 && /^[0-9]/.test(m[1])) {
            dollars = Number(m[1]);
            symbol = /gbp/i.test(m[2]) ? '£' : (/eur/i.test(m[2]) ? '€' : '$');
        } else {
            symbol = m[1];
            dollars = Number(m[2]);
        }
        if (!(dollars > 0)) return null;
        return { dollars: dollars, symbol: symbol };
    }
    // 2.90.0: the rewards with the best value: the fewest points per $1 first.
    // Only rewards with a dollar amount count; one row per brand (the cheapest
    // card of each brand), so the list is not six Xbox cards in a row.
    function bestValueRewards(items, n) {
        const list = Array.isArray(items) ? items : [];
        const byBrand = {};
        for (let i = 0; i < list.length; i += 1) {
            const it = list[i];
            if (!it || !it.title || !(Number(it.points) > 0)) continue;
            const d = rewardDollars(it.title);
            if (!d) continue;
            const perDollar = Number(it.points) / d.dollars;
            if (!(perDollar > 0)) continue;
            const brand = String(it.title).toLowerCase().replace(/\$\s*[0-9]+(?:\.[0-9]{1,2})?/g, ' ').replace(/[^a-z]+/g, ' ').trim() || String(it.title).toLowerCase();
            const row = { id: it.id || brand, title: String(it.title), points: Math.round(Number(it.points)), dollars: d.dollars, symbol: d.symbol, perDollar: Math.round(perDollar) };
            const prev = byBrand[brand];
            if (!prev || row.perDollar < prev.perDollar || (row.perDollar === prev.perDollar && row.points < prev.points)) byBrand[brand] = row;
        }
        const out = Object.keys(byBrand).map(function (k) { return byBrand[k]; });
        out.sort(function (a, b) { return a.perDollar - b.perDollar || a.points - b.points || a.title.localeCompare(b.title); });
        return out.slice(0, n || 3);
    }
    // 2.90.0: one short tip from the live list: the best reward and the next
    // different one, in points per $1.
    function valueTip(rows) {
        const list = Array.isArray(rows) ? rows : [];
        if (!list.length) return '';
        const best = list[0];
        const other = list.find(function (r) { return r.perDollar > best.perDollar; });
        let text = 'Best value: ' + best.title + ' (' + fmtPts(best.perDollar) + ' pts per ' + best.symbol + '1)';
        if (other) text += '. Next: ' + other.title + ' (' + fmtPts(other.perDollar) + ' pts per ' + other.symbol + '1)';
        return text + '.';
    }
    // 2.90.0: the short note under the best value list. Data driven: the best
    // brand and whether the catalog has a Game Pass reward.
    function valueNote(rows, items) {
        const list = Array.isArray(rows) ? rows : [];
        if (!list.length) return '';
        const best = list[0];
        const all = Array.isArray(items) ? items : list;
        let text = /xbox|microsoft/i.test(best.title) ? 'Xbox and Microsoft gift cards give the most value.' : (best.title + ' gives the most value.');
        if (!all.some(function (r) { return r && /game pass/i.test(String(r.title || '')); })) text += ' Game Pass is not a direct reward now: buy a gift card first.';
        return text + ' Sweepstakes have no guaranteed value.';
    }
    // Inline SVG polyline for the last two weeks of recorded balances. Null with
    // fewer than two days, so a fresh install shows no empty box.
    function ptsSeries(history, limit) {
        const h = history && typeof history === 'object' ? history : {};
        const keys = Object.keys(h).filter(function (k) {
            return h[k] && h[k].points != null && Number.isFinite(Number(h[k].points));
        }).sort();
        return keys.slice(-(limit || 14)).map(function (k) { return { key: k, points: Number(h[k].points) }; });
    }
    function ptsChart(history, w, h) {
        const pts = ptsSeries(history, 14);
        const W = w || 180; const H = h || 38;
        if (pts.length < 2) return null;
        let lo = pts[0].points; let hi = pts[0].points;
        pts.forEach(function (p) { if (p.points < lo) lo = p.points; if (p.points > hi) hi = p.points; });
        const span = Math.max(1, hi - lo);
        const list = pts.map(function (p, i) {
            const x = Math.round(((i / (pts.length - 1)) * (W - 4) + 2) * 10) / 10;
            const y = Math.round((H - 5 - ((p.points - lo) / span) * (H - 10)) * 10) / 10;
            return { key: p.key, points: p.points, x: x, y: y };
        });
        return { w: W, h: H, lo: lo, hi: hi, points: list, d: list.map(function (p, i) { return (i ? 'L' : 'M') + p.x + ' ' + p.y; }).join(' ') };
    }
    // Catalog price drop: any reward that costs fewer points than the previous
    // catalog read. Pure so tests feed two item lists.
    function priceDrops(prevItems, nextItems) {
        const prev = {};
        (Array.isArray(prevItems) ? prevItems : []).forEach(function (it) {
            if (it && it.id && Number(it.points) > 0) prev[String(it.id)] = { title: it.title || String(it.id), points: Number(it.points) };
        });
        const out = [];
        (Array.isArray(nextItems) ? nextItems : []).forEach(function (it) {
            if (!it || !it.id || !(Number(it.points) > 0)) return;
            const p = prev[String(it.id)];
            if (p && Number(it.points) < p.points) out.push({ id: String(it.id), title: it.title || p.title, from: p.points, to: Number(it.points), drop: p.points - Number(it.points) });
        });
        return out;
    }
    function priceDropText(d) {
        if (!d) return '';
        return 'price drop · ' + d.title + ' ' + fmtPts(d.from) + ' → ' + fmtPts(d.to) + ' pts';
    }
    // Keep the last seen catalog and its 7-day drop alerts; notify when a reward
    // gets cheaper than the previous read.
    function noteCatalog(items) {
        if (!Array.isArray(items) || !items.length) return;
        const saved = readJsonKey(PRICE_KEY, null) || {};
        const prevItems = Array.isArray(saved.items) && saved.items.length ? saved.items : catalog;
        const drops = priceDrops(prevItems, items);
        const recent = [];
        (Array.isArray(saved.drops) ? saved.drops : []).forEach(function (d) {
            if (d && d.id && Date.now() - (Number(d.at) || 0) < 7 * 24 * 3600 * 1000) recent.push(d);
        });
        drops.forEach(function (d) {
            const hit = recent.find(function (x) { return x.id === d.id && x.to === d.to; });
            if (hit) { hit.at = Date.now(); return; }
            d.at = Date.now();
            recent.push(d);
            notify('Reward price drop', d.title + ' dropped ' + fmtPts(d.from) + ' → ' + fmtPts(d.to) + ' pts');
        });
        recent.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
        if (recent.length) { priceDropNote = priceDropText(recent[0]); priceDropNoteAt = Date.now(); }
        writeJsonKey(PRICE_KEY, { at: Date.now(), items: items.slice(0, 80), drops: recent.slice(0, 10) });
    }
    // Goal arithmetic: have and need in points, pace in points/day. The days
    // estimate is null when there is no real pace yet (the panel says so).
    function goalMath(have, need, pace, coupon) {
        if (have == null || need == null) return null;
        const h = Number(have); const n = Number(need);
        if (!Number.isFinite(h) || !Number.isFinite(n) || !(n > 0)) return null;
        const haveN = Math.max(0, Math.round(h));
        const needN = Math.round(n);
        const missing = Math.max(0, needN - haveN);
        const percent = Math.min(100, Math.round((haveN / needN) * 1000) / 10);
        const p = pace != null && Number(pace) > 0 ? Number(pace) : null;
        const days = missing === 0 ? 0 : (p ? Math.ceil(missing / p) : null);
        // 2.91.0: the 2026 monthly coupon takes points off one reward, so a goal
        // a little out of reach can already be ready with the coupon.
        const c = coupon != null && Number(coupon) > 0 ? Math.round(Number(coupon)) : 0;
        const out = { have: haveN, need: needN, missing: missing, percent: percent, days: days, pace: p, reached: missing === 0 };
        if (c > 0) {
            out.coupon = c;
            out.missingAfterCoupon = Math.max(0, needN - haveN - c);
            out.reachedWithCoupon = missing > 0 && out.missingAfterCoupon === 0;
        }
        return out;
    }
    function fmtPts(n) {
        if (n == null || !Number.isFinite(Number(n))) return '—';
        return String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }
    // One line under the goal bar, in plain words: how many points are still
    // missing, the have-of-need progress, percent and the days at the real pace.
    function goalLine(g, title) {
        if (!g) return '';
        const head = title ? title + ' · ' : '';
        if (g.reached) return head + 'goal reached · ' + fmtPts(g.have) + ' pts';
        const left = g.days == null ? 'days need a daily pace' : '~' + g.days + (g.days === 1 ? ' day' : ' days');
        const pace = g.pace ? ' at ' + fmtPts(g.pace) + '/day' : '';
        const step = left + pace;
        const tail = g.percent < 100 ? g.percent + '% · ' + step : step;
        return head + fmtPts(g.missing) + ' pts to go · ' + fmtPts(g.have) + ' of ' + fmtPts(g.need) + ' pts · ' + tail;
    }
    // 2.44.0: split the goal line into a big first part and a small rest. The
    // panel joins them again with the same text, so the full line never changes.
    function splitGoalLine(text) {
        const s = String(text || '');
        const cut = s.indexOf(' · ');
        if (cut < 0) return { main: s, sep: '', sub: '' };
        return { main: s.slice(0, cut), sep: ' · ', sub: s.slice(cut + 3) };
    }
    // 2.95.0: the simple points forecast: at today's pace, the date the goal is
    // reached and the days left. Null when the goal is reached, the coupon
    // already covers it, or there is no daily pace yet.
    function goalForecast(g, today) {
        if (!g || g.reached || g.reachedWithCoupon) return null;
        const days = Number(g.days);
        if (!Number.isFinite(days) || days <= 0 || !(Number(g.pace) > 0)) return null;
        const base = new Date(String(today || todayKey()) + 'T12:00:00');
        if (isNaN(base.getTime())) return null;
        const d = new Date(base.getTime());
        d.setDate(d.getDate() + days);
        const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const sameYear = d.getFullYear() === base.getFullYear();
        const label = months[d.getMonth()] + ' ' + d.getDate() + (sameYear ? '' : ', ' + d.getFullYear());
        return {
            key: key,
            label: label,
            days: days,
            need: g.need,
            pace: Number(g.pace),
            text: 'at this pace: ' + fmtPts(g.need) + ' pts on ' + label + ' · ' + days + (days === 1 ? ' day' : ' days') + ' to go'
        };
    }
    // 2.51.0: what the points are worth in dollars, from the live catalog. The
    // cheapest dollar-priced reward gives the best rate (for example a $5 gift
    // card at 6,500 pts is 1,300 pts per dollar). Nothing is hardcoded: no
    // dollar reward in the catalog means no worth line.
    function catalogDollarRate(items) {
        const list = Array.isArray(items) ? items : [];
        let best = null;
        for (let i = 0; i < list.length; i += 1) {
            const it = list[i];
            if (!it || !it.title || !(Number(it.points) > 0)) continue;
            const t = String(it.title);
            // 2.57.0: the flyout catalog carries the exact points-per-currency
            // ratio on the variable amount items (Xbox and Microsoft Store
            // gift cards), so the worth line works in every market.
            const ratio = Number(it.ratio);
            if (ratio > 0) {
                const cm = t.match(/([A-Z]{3}|[^\s\d.,{}]{1,3})\s*\d/) || t.match(/\d\s*([A-Z]{3}|[^\s\d.,{}]{1,3})/);
                const sym = cm && cm[1] ? cm[1] : '$';
                if (!best || ratio < best.perDollar) best = { perDollar: ratio, dollars: 0, points: Number(it.points), title: t, symbol: sym };
                continue;
            }
            const m = t.match(/(\$|£|€)\s*([0-9]+(?:\.[0-9]{1,2})?)/) || t.match(/([0-9]+(?:\.[0-9]{1,2})?)\s*(usd|dollars?|gbp|eur)\b/i);
            if (!m) continue;
            let symbol = '$';
            let dollars = 0;
            if (m.length >= 3 && /^[0-9]/.test(m[1])) {
                dollars = Number(m[1]);
                symbol = /gbp/i.test(m[2]) ? '£' : (/eur/i.test(m[2]) ? '€' : '$');
            } else {
                symbol = m[1];
                dollars = Number(m[2]);
            }
            if (!(dollars > 0)) continue;
            const perDollar = Number(it.points) / dollars;
            if (!(perDollar > 0)) continue;
            if (!best || perDollar < best.perDollar) best = { perDollar: perDollar, dollars: dollars, points: Number(it.points), title: t, symbol: symbol };
        }
        return best;
    }
    function worthText(points, rate) {
        if (points == null || !rate || !(rate.perDollar > 0)) return '';
        const v = Number(points) / rate.perDollar;
        if (!Number.isFinite(v) || v < 0) return '';
        const sym = rate.symbol || '$';
        return '\u2248 ' + sym + (/[A-Za-z]$/.test(sym) ? ' ' : '') + v.toFixed(2);
    }
    // 2.82.0: the /redeem page cards use the full href as the id
    // ("/redeem/sku/000800000064?section=shop") while the flyout catalog uses
    // the bare SKU ("000800000064"): match both.
    function catalogSku(id) {
        const s = String(id == null ? '' : id);
        const m = s.match(/\/sku\/([^/?#]+)/i);
        return m ? m[1] : s;
    }
    function catalogHit(id) {
        if (!id) return null;
        const exact = catalog.find(function (it) { return it.id === id; });
        if (exact) return exact;
        const sku = catalogSku(id);
        if (!sku) return null;
        return catalog.find(function (it) { return catalogSku(it.id) === sku; }) || null;
    }
    function goalPointsLive(goal) {
        if (!goal) return null;
        if (goal.kind === 'reward' && goal.id) {
            const hit = catalog.find(function (it) { return it.id === goal.id; });
            if (hit && hit.points > 0) return hit.points;
            const bySku = catalogHit(goal.id);
            if (bySku && bySku.points > 0) return bySku.points;
        }
        return goal.points != null && goal.points > 0 ? goal.points : null;
    }
    // 2.82.0: the site goal title can be shorter than the catalog title
    // ("Amazon.com Gift Card" vs "$10 Amazon.com Gift Card"): show the catalog
    // title when the catalog has the same reward.
    function goalTitleLive(goal) {
        if (!goal) return '';
        if (goal.kind === 'reward' && goal.id) {
            const hit = catalogHit(goal.id);
            if (hit && hit.title && hit.title !== goal.title) return hit.title;
        }
        return goal.title;
    }
    // 2.11.0: with no saved goal, pick one from the live catalog so the panel
    // never sits on "no goal yet" when the catalog is there: the cheapest reward
    // that is not yet affordable, else the cheapest one. Persisted like a pick.
    function autoPickGoal() {
        if (goalState || !catalog.length) return false;
        // 2.81.0: wait for the real balance. A catalog read that lands before
        // the points must not pick the cheapest reward from a zero balance.
        if (stats.points == null) return false;
        const have = Number(stats.points) || 0;
        let pick = null;
        for (let i = 0; i < catalog.length; i += 1) {
            if (catalog[i].points > have) { pick = catalog[i]; break; }
        }
        if (!pick) pick = catalog[catalog.length - 1];
        if (!pick) return false;
        goalState = { kind: 'reward', id: pick.id, title: pick.title, points: pick.points, auto: true };
        writeGoal(goalState);
        return true;
    }
    // ---- 2.57.0: the goal the user set on the Rewards site ------------------
    // The flyout does not carry the site goal (catalogGoal is a placeholder),
    // but the redeem page HTML does: the RedeemGoalCard RSC payload has the
    // SKU link, the reward name, the balance and the price. Pure so tests feed
    // a fixture. Returns { state: 'unknown' } when the card is missing or the
    // page is signed out, { state: 'none' } when no goal is set, or
    // { state: 'goal', sku, title, price, value }.
    function parseSiteGoal(html) {
        const text = String(html || '')
            .replace(/\\u([0-9a-fA-F]{4})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
            .replace(/\\"/g, '"');
        const at = text.indexOf('"name":"RedeemGoalCard"');
        if (at < 0) return { state: 'unknown' };
        if (!/"isSignedIn":true/.test(text.slice(at, at + 300))) return { state: 'unknown' };
        const hrefs = text.slice(Math.max(0, at - 400), at).match(/"href":"[^"]*"/g) || [];
        const href = hrefs.length ? hrefs[hrefs.length - 1].slice(8, -1) : '';
        const sku = /^\/redeem\/sku\/([A-Za-z0-9_-]+)/.exec(href);
        if (!sku) return { state: 'none' };
        let tail = text.slice(at + 20, at + 6000);
        const next = tail.indexOf('"instrument":{');
        if (next > 0) tail = tail.slice(0, next);
        const int = function (re) { const m = re.exec(tail); return m ? Number(m[1]) : 0; };
        const alt = /"alt":"([^"]{1,200})"/.exec(tail);
        return { state: 'goal', sku: sku[1], title: alt ? alt[1] : '', price: int(/"maxValue":(\d+)/), value: int(/"value":(\d+)/) };
    }
    // Apply a parsed site goal. A goal the user picked by hand (or a custom
    // goal) always wins; the site goal fills an empty goal, replaces the
    // auto-picked one and follows a change made on the Rewards site.
    function applySiteGoal(g) {
        if (!g || g.state === 'unknown') return false;
        if (g.state === 'goal') {
            if (!(g.price > 0)) return false;
            const title = String(g.title || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'reward';
            const sku = String(g.sku || '').slice(0, 120);
            const price = Math.round(g.price);
            if (!goalState || goalState.site || goalState.auto) {
                if (!goalState || !goalState.site || String(goalState.id) !== sku || Number(goalState.points) !== price || goalState.title !== title) {
                    goalState = { kind: 'reward', id: sku, title: title, points: price, site: true };
                    writeGoal(goalState);
                    return true;
                }
            }
            return false;
        }
        if (g.state === 'none' && goalState && goalState.site) {
            goalState = null;
            writeGoal(null);
            autoPickGoal();
            return true;
        }
        return false;
    }
    const SITE_GOAL_URL = 'https://rewards.bing.com/redeem';
    const SITE_GOAL_TTL_MS = 30 * 60 * 1000;
    let siteGoalBusy = false;
    let siteGoalTriedAt = 0;
    function siteGoalPageHtml() {
        try {
            if (!onRewardsHost() || !/^\/redeem/i.test(String(location.pathname || ''))) return null;
            const html = document.documentElement ? document.documentElement.innerHTML : '';
            return html && html.indexOf('RedeemGoalCard') >= 0 ? html : null;
        } catch (e) { return null; }
    }
    function fetchSiteGoal(force) {
        const now = Date.now();
        if (siteGoalBusy || (!force && now - siteGoalTriedAt < SITE_GOAL_TTL_MS)) return;
        if (stats.points == null || stats.signedIn === false) return;
        if (!onRewardsHost() && !isBingHost()) return;
        siteGoalBusy = true;
        siteGoalTriedAt = now;
        const done = function (html) {
            siteGoalBusy = false;
            if (!html) return;
            try {
                const g = parseSiteGoal(html);
                if (g.state === 'unknown') return;
                if (g.state === 'goal') {
                    const bal = Number(stats.points);
                    const same = g.value >= g.price ? bal >= g.price - 30 : Math.abs(g.value - bal) <= 30;
                    if (!same || !(g.price > 0)) return;
                }
                if (applySiteGoal(g)) render();
            } catch (e) { /* unexpected shape */ }
        };
        const pageHtml = siteGoalPageHtml();
        if (pageHtml) { done(pageHtml); return; }
        try {
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET', url: SITE_GOAL_URL, timeout: 12000,
                    onload: function (res) { done(res && res.status >= 200 && res.status < 300 ? String(res.responseText || '') : null); },
                    onerror: function () { done(null); },
                    ontimeout: function () { done(null); }
                });
            } else if (typeof fetch === 'function' && onRewardsHost()) {
                fetch(SITE_GOAL_URL, { credentials: 'include', cache: 'no-store' })
                    .then(function (r) { if (!r.ok) throw new Error('bad'); return r.text(); })
                    .then(function (t) { done(t); })
                    .catch(function () { done(null); });
            } else { siteGoalBusy = false; }
        } catch (e) { siteGoalBusy = false; }
    }
    function hasSignInPrompt() {
        try {
            if (document.querySelector('a[href*="login.live.com"], a[href*="login.microsoftonline"], a[href*="/auth/login"], a[href*="signin"], button[data-testid*="signin" i]')) return true;
            const txt = ((document.body && document.body.innerText) || '').slice(0, 3000);
            return /sign in to (start earning|earn|see your points)|inicia sesión para|iniciar sesión para|connectez-vous pour/i.test(txt);
        } catch (e) { return false; }
    }
    // The "Ready to claim" card: the label varies by locale, the points sit in
    // the title1 number and the CTA is the card's bg-rewardsBgAlpha1 button.
    // 2.11.0: the CTA can also live in the side panel that opens after clicking
    // the "Ready to claim" box, so the finder looks for any visible Claim button
    // in the document once the panel is open.
    // 2.13.0: the 2026-06 design overhaul moved the card to a React Aria
    // disclosure: button[data-rac][aria-expanded] with an img[alt="Ready to
    // claim"] (locale text) and the count in p.text-title1.font-semibold.
    // The label finder reads img alt and aria-label first, then visible text.
    function claimLabelNode(doc) {
        const d = doc || document;
        try {
            const alts = d.querySelectorAll('img[alt], [aria-label]');
            for (let i = 0; i < alts.length && i < 1500; i += 1) {
                const node = alts[i];
                const label = String(node.getAttribute('alt') || node.getAttribute('aria-label') || '').trim();
                if (!label || label.length > 60 || !CLAIM_LABEL.test(label)) continue;
                const holder = (node.closest && node.closest('button, [role="button"], [data-rac], [aria-expanded]')) || node;
                return holder;
            }
            const nodes = d.querySelectorAll('p, span, div, h2, h3, button');
            for (let i = 0; i < nodes.length && i < 4000; i += 1) {
                const node = nodes[i];
                if (node.children && node.children.length > 1) continue;
                const text = (node.textContent || '').trim();
                if (text && text.length <= 60 && CLAIM_LABEL.test(text)) return node;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    function claimCtaNode(doc) {
        const d = doc || document;
        try {
            const all = d.querySelectorAll('button, [role="button"], [data-rac], [data-react-aria-pressable="true"], div[class*="bg-rewardsBgAlpha1"], a[class*="bg-rewardsBgAlpha1"]');
            for (let i = 0; i < all.length && i < 4000; i += 1) {
                const node = all[i];
                const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
                const aria = String((node.getAttribute && node.getAttribute('aria-label')) || '').replace(/\s+/g, ' ').trim();
                const okText = text && text.length <= 40 && CLAIM_CTA.test(text);
                const okAria = aria && aria.length <= 40 && CLAIM_CTA.test(aria);
                if (!okText && !okAria) continue;
                if (node.disabled) continue;
                const r = node.getBoundingClientRect ? node.getBoundingClientRect() : null;
                if (r && (r.width === 0 || r.height === 0)) continue;
                return node;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    // Every claim label node on the dashboard: several cards can sit under one
    // "Ready to claim" header, each with its own opener and Claim button.
    function claimCards(doc) {
        const d = doc || document;
        const out = [];
        try {
            const alts = d.querySelectorAll('img[alt], [aria-label]');
            for (let i = 0; i < alts.length && i < 1500; i += 1) {
                const node = alts[i];
                const label = String(node.getAttribute('alt') || node.getAttribute('aria-label') || '').trim();
                if (!label || label.length > 60 || !CLAIM_LABEL.test(label)) continue;
                const holder = (node.closest && node.closest('button, [role="button"], [data-rac], [aria-expanded]')) || node;
                if (out.indexOf(holder) < 0) out.push(holder);
            }
            if (!out.length) {
                const nodes = d.querySelectorAll('p, span, div, h2, h3, button');
                for (let i = 0; i < nodes.length && i < 4000; i += 1) {
                    const node = nodes[i];
                    if (node.children && node.children.length > 1) continue;
                    const text = (node.textContent || '').trim();
                    if (text && text.length <= 60 && CLAIM_LABEL.test(text) && out.indexOf(node) < 0) out.push(node);
                }
            }
        } catch (e) { /* page mid-render */ }
        return out;
    }
    function pendingCards(doc) {
        try { return claimCards(doc).length; } catch (e) { return 0; }
    }
    // Every visible, enabled Claim button on the page (up to 12). 2.15.0: a
    // button that carries aria-expanded is the claim card TRIGGER (clicking it
    // opens the panel) and must never be clicked as the Claim CTA: that was why
    // the panel opened and then closed again with nothing claimed. Nodes inside
    // a claim card trigger, or holding the "Ready to claim" label image, are
    // skipped the same way.
    function claimCtaNodes(doc) {
        const d = doc || document;
        const out = [];
        try {
            const all = d.querySelectorAll('button, [role="button"], [data-rac], [data-react-aria-pressable="true"], div[class*="bg-rewardsBgAlpha1"], a[class*="bg-rewardsBgAlpha1"], input[type="button"], input[type="submit"]');
            for (let i = 0; i < all.length && i < 4000 && out.length < 12; i += 1) {
                const node = all[i];
                if (node.getAttribute && node.getAttribute('aria-expanded') != null) continue;
                if (node.hasAttribute && node.hasAttribute('aria-expanded')) continue;
                let inTrigger = false;
                try {
                    const trg = node.closest ? node.closest('[aria-expanded]') : null;
                    if (trg) {
                        const trgAlt = trg.querySelector ? trg.querySelector('img[alt]') : null;
                        const trgLabel = String((trgAlt && trgAlt.getAttribute && trgAlt.getAttribute('alt')) || '');
                        if ((trgLabel && CLAIM_LABEL.test(trgLabel)) || CLAIM_LABEL.test(trg.textContent || '')) inTrigger = true;
                    }
                } catch (e) { inTrigger = false; }
                if (inTrigger) continue;
                let holdsLabel = false;
                try {
                    const im = node.querySelector ? node.querySelector('img[alt]') : null;
                    const al = String((im && im.getAttribute && im.getAttribute('alt')) || '');
                    if (al && CLAIM_LABEL.test(al)) holdsLabel = true;
                } catch (e) { holdsLabel = false; }
                if (holdsLabel) continue;
                const text = (node.textContent || '').replace(/\s+/g, ' ').trim() || String((node.value || '')).trim();
                const aria = String((node.getAttribute && node.getAttribute('aria-label')) || '').replace(/\s+/g, ' ').trim();
                const okText = text && text.length <= 40 && CLAIM_CTA.test(text);
                const okAria = aria && aria.length <= 40 && CLAIM_CTA.test(aria);
                if (!okText && !okAria) continue;
                if (node.disabled) continue;
                let visible = true;
                try {
                    if (node.getClientRects) visible = node.getClientRects().length > 0;
                    else if (node.getBoundingClientRect) { const r = node.getBoundingClientRect(); visible = !(r.width === 0 || r.height === 0); }
                } catch (e) { visible = true; }
                if (!visible) continue;
                if (out.indexOf(node) < 0) out.push(node);
            }
        } catch (e) { /* page mid-render */ }
        return out;
    }
    // The disclosure trigger(s) of the "Ready to claim" card(s): clicking one
    // opens the Claim panel where the Claim button lives.
    function claimOpeners(doc) {
        const d = doc || document;
        const out = [];
        try {
            const cards = claimCards(d);
            cards.forEach(function (n) {
                let o = n;
                try {
                    o = (n && n.closest && (n.closest('button[data-rac][aria-expanded]') || n.closest('button[aria-expanded]') || n.closest('[role="button"][aria-expanded]') || n.closest('[aria-expanded]') || n.closest('button, [role="button"]'))) || n;
                } catch (e) { o = n; }
                if (o && out.indexOf(o) < 0) out.push(o);
            });
        } catch (e) { /* page mid-render */ }
        return out;
    }
    // Collapse the Claim panel again after claiming so it never stays open on
    // the dashboard. Clicks every open (aria-expanded="true") trigger that
    // belongs to a claim card. Returns how many it collapsed.
    function claimClosePanel(doc) {
        const d = doc || document;
        let closed = 0;
        try {
            const open = d.querySelectorAll('[aria-expanded="true"]');
            for (let i = 0; i < open.length && i < 40; i += 1) {
                const node = open[i];
                if (node.closest && node.closest('#ra-host')) continue;
                const text = String(node.textContent || '');
                let label = '';
                try {
                    const im = node.querySelector ? node.querySelector('img[alt]') : null;
                    label = String((im && im.getAttribute && im.getAttribute('alt')) || '');
                } catch (e) { label = ''; }
                const cls = typeof node.className === 'string' ? node.className : '';
                if (!CLAIM_LABEL.test(text) && !(label && CLAIM_LABEL.test(label)) && !/pointClaim|claim/i.test(cls)) continue;
                try { node.click(); closed += 1; } catch (e) { /* ignore */ }
            }
        } catch (e) { /* page mid-render */ }
        return closed;
    }
    // One click pass: click every visible Claim button not clicked yet this
    // attempt. `clicked` is the list of nodes already clicked (kept by the caller).
    function claimClickStep(doc, clicked) {
        const d = doc || document;
        const out = { clicked: 0, visible: 0 };
        const ctas = claimCtaNodes(d);
        out.visible = ctas.length;
        ctas.forEach(function (cta) {
            if (clicked && clicked.indexOf(cta) >= 0) return;
            try {
                cta.click();
                out.clicked += 1;
                if (clicked) clicked.push(cta);
            } catch (e) { /* ignore */ }
        });
        return out;
    }
    // 2.35.0: the number inside the claim card itself: "Ready to claim0Claim"
    // (2026-12 card text) or "Ready to claim 1,234 Claim". Never an ancestor
    // container: climbing into the page header once read the "10" of the
    // "10,239" balance and the panel said `ready to claim 10` on a page whose
    // card said `Ready to claim 0`.
    function claimOwnNumber(text) {
        const own = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
        const m = own.match(/(?:ready to claim|listo para reclamar|listos para reclamar)[^\d]{0,12}(\d{1,3}(?:,\d{3})+|\d{1,7})/i);
        if (!m) return null;
        const n = parseInt(String(m[1]).replace(/,/g, ''), 10);
        return Number.isFinite(n) && n >= 0 ? n : null;
    }
    function claimCardInfo(doc) {
        const d = doc || document;
        try {
            const label = claimLabelNode(d);
            if (!label) return null;
            let box = label;
            let points = null;
            for (let up = 0; up < 7 && box; up += 1) {
                // 2.54.0: stop at the card. A box that no longer holds the label,
                // or that holds another claim label, is a list of cards, not
                // this card: never read a number there.
                if (up > 0) {
                    if (typeof box.contains === 'function' && !box.contains(label)) break;
                    if (box.querySelectorAll) {
                        let labels = 0;
                        try { labels = box.querySelectorAll('[class*="text-caption1Stronger"], [class*="text-caption1"]').length; } catch (e) { labels = 0; }
                        if (labels > 1) break;
                    }
                }
                // 2.35.0: the claim number uses text-title1 (older cards) or
                // text-pageHeader (2026-12 card: `Ready to claim` 0 Claim).
                const num = box.querySelector && box.querySelector('[class*="text-title1"], [class*="text-pageHeader"]');
                if (num && num !== label) { const n = toInt(num.textContent); if (n != null) { points = n; break; } }
                // Fallback: the label's own box only (never an ancestor).
                if (up === 0 && box.textContent) {
                    const own = claimOwnNumber(box.textContent);
                    if (own != null) { points = own; break; }
                }
                const btn = box.querySelector && box.querySelector('[class*="bg-rewardsBgAlpha1"]');
                if (btn && CLAIM_CTA.test((btn.textContent || '').trim())) return { points: points, button: btn, label: label };
                box = box.parentElement;
            }
            return { points: points, button: claimCtaNode(d), label: label };
        } catch (e) { return null; }
    }
    function readClaimableFromPage() {
        const info = claimCardInfo();
        return info && info.points != null ? info.points : null;
    }
    function readClaims() {
        const list = readJsonKey(CLAIMS_KEY, []);
        return Array.isArray(list) ? list.filter(function (x) { return x && typeof x === 'object' && x.at; }).slice(-20) : [];
    }
    function writeClaims(list) { writeJsonKey(CLAIMS_KEY, list.slice(-20)); }
    // Claim the points the account shows in its "Ready to claim" cards. It
    // clicks the page's own Claim buttons (the same request the dashboard
    // sends), all of them across up to 9 rounds while the panel mounts, at most
    // once a minute, records the points and the balance before, then re-reads
    // the balance to confirm.
    // 2.15.0: the flow never clicks the card header as the CTA (the disclosure
    // trigger carries aria-expanded; clicking it closed the panel again), and
    // always collapses the Claim panel when it finishes so it never stays open
    // over the dashboard.
    // ---- 2.19.0: claim flow that really claims --------------------------------
    // Ezur's 2026-12 capture: "Ready to claim 10" card -> modal "Claim points"
    // (badge Pending, activity "First search of the day - December 2026") ->
    // the panel said "no claim button found" and the 10 points stayed unclaimed.
    // Two bugs in the 2.15 flow: openPanel() ran again on a later tick and
    // TOGGLED the panel closed, and the finder skipped any node under an
    // [aria-expanded] ancestor (the modal can live inside the disclosure) and
    // clicked with .click() only (React Aria pressables want pointer events).
    const PRESSABLE = 'button, [role="button"], [data-rac], [data-react-aria-pressable="true"], div[class*="bg-rewardsBgAlpha1"], a[class*="bg-rewardsBgAlpha1"], input[type="button"], input[type="submit"]';
    function isVisible(node) {
        try {
            if (node.getClientRects) return node.getClientRects().length > 0;
            if (node.getBoundingClientRect) { const r = node.getBoundingClientRect(); return !(r.width === 0 || r.height === 0); }
        } catch (e) { /* assume visible */ }
        return true;
    }
    function claimModalNode(doc) {
        const d = doc || document;
        try {
            const mods = d.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open], .react-aria-ModalOverlay, .react-aria-Popover[data-trigger="DialogTrigger"], div[data-testid="underlay"]');
            for (let i = 0; i < mods.length && i < 30; i += 1) {
                const m = mods[i];
                if (m.closest && m.closest('#ra-host')) continue;
                if (!isVisible(m)) continue;
                // a react-aria overlay/underlay wraps the dialog: return the real dialog if it has one
                if (m.matches && m.matches('.react-aria-ModalOverlay, [data-testid="underlay"]')) {
                    const inner = m.querySelector('[role="dialog"], [aria-modal="true"], section');
                    if (inner && isVisible(inner)) return inner;
                }
                return m;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    // Every visible, enabled real Claim button. The trigger itself (it carries
    // aria-expanded) and any node holding the "Ready to claim" label image are
    // never clicked; a Claim button inside a dialog is ALWAYS a target.
    function claimTargetNodes(doc) {
        const d = doc || document;
        const modal = claimModalNode(d);
        const out = [];
        const seen = [];
        const badText = /\b(claimed|pending|close|cancel|not now|maybe later|terms|learn more|privacy|dismiss)\b/i;
        const modalText = modal ? String(modal.textContent || '') : '';
        try {
            const all = d.querySelectorAll(PRESSABLE);
            for (let i = 0; i < all.length && i < 4000 && out.length < 16; i += 1) {
                let node = all[i];
                if (node.closest && node.closest('#ra-host')) continue;
                const inModal = !!(modal && modal.contains && modal.contains(node));
                if (inModal && node.closest) {
                    // 2.21.0: React Aria can put the press handler on a wrapper
                    // or a child span; always click the button inside the dialog
                    const up = node.closest('button, [role="button"], [data-rac], a');
                    if (up && modal.contains(up)) node = up;
                }
                if (seen.indexOf(node) >= 0) continue;
                if (!inModal) {
                    if (node.getAttribute && node.getAttribute('aria-expanded') != null) continue;
                    if (node.hasAttribute && node.hasAttribute('aria-expanded')) continue;
                }
                let holdsLabel = false;
                try {
                    const im = node.querySelector ? node.querySelector('img[alt]') : null;
                    const al = String((im && im.getAttribute && im.getAttribute('alt')) || '');
                    if (al && CLAIM_LABEL.test(al)) holdsLabel = true;
                } catch (e) { holdsLabel = false; }
                if (holdsLabel && !inModal) continue;
                const text = (node.textContent || '').replace(/\s+/g, ' ').trim() || String(node.value || '').trim();
                const aria = String((node.getAttribute && node.getAttribute('aria-label')) || '').replace(/\s+/g, ' ').trim();
                if (!inModal && CLAIM_LABEL.test(text) && !CLAIM_CTA.test(text)) continue;
                let okText = !!(text && text.length <= 60 && CLAIM_CTA.test(text));
                let okAria = !!(aria && aria.length <= 60 && CLAIM_CTA.test(aria));
                // 2.21.0: inside the open claim dialog any visible pressable whose
                // label mentions claim is a target (e.g. "Claim points (+10)" or
                // "Claim your points"), as long as it is not Pending/Claimed/Close.
                if (inModal && !okText && !okAria && text && text.length <= 80 && /\bclaim\b/i.test(text) && !badText.test(text)) okText = true;
                // 2.22.0: a short numeric or action label inside the claim dialog (e.g. "+10", "Get", "Collect") is the CTA when the dialog itself talks about claiming/pending and the label is not a close/terms word.
                if (inModal && !okText && !okAria && text && text.length <= 40 && !badText.test(text) && !/^[×x✕]$/i.test(text) && /\bclaim|pending|points?|pts\b/i.test(modalText) && (/\d/.test(text) || /^(get|collect|redeem|open|go|start|continue|verify)$/i.test(text))) okText = true;
                if (!okText && !okAria) continue;
                if (node.disabled || (node.getAttribute && node.getAttribute('aria-disabled') === 'true')) continue;
                if (!isVisible(node)) continue;
                if (inModal) out.unshift(node); else out.push(node);
                seen.push(node);
            }
        } catch (e) { /* page mid-render */ }
        return Array.from(new Set(out));
    }
    // Click like a person: pointer + mouse sequence (React Aria pressables), and
    // a plain click() when the node is not a pressable.
    function pressNode(node) {
        if (!node) return false;
        try {
            if (typeof node.click !== 'function') return false;
            const pressable = node.hasAttribute && (node.hasAttribute('data-react-aria-pressable') || node.hasAttribute('data-rac') || node.getAttribute('role') === 'button');
            if (pressable && typeof node.dispatchEvent === 'function' && typeof window !== 'undefined' && typeof window.PointerEvent === 'function') {
                const r = node.getBoundingClientRect ? node.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
                const x = r.left + r.width / 2; const y = r.top + r.height / 2;
                const mk = function (type, Ctor) {
                    try { return new Ctor(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, view: window }); } catch (e) { return null; }
                };
                const pd = mk('pointerdown', window.PointerEvent) || mk('pointerdown', window.MouseEvent);
                const md = mk('mousedown', window.MouseEvent);
                const pu = mk('pointerup', window.PointerEvent) || mk('pointerup', window.MouseEvent);
                const mu = mk('mouseup', window.MouseEvent);
                if (pd) node.dispatchEvent(pd);
                if (md) node.dispatchEvent(md);
                if (pu) node.dispatchEvent(pu);
                if (mu) node.dispatchEvent(mu);
                // a plain click() after the pointer sequence: React Aria pressables
                // take onPress from pointerup, plain buttons listen to click
                node.click();
                return true;
            }
            node.click();
            return true;
        } catch (e) { return false; }
    }
    // 2.20.0: the new React Aria site opens the claim modal as a route modal:
    // /dashboard?modal=pointsclaim. When clicking the card opener does not bring
    // up a dialog, go straight to that URL; after the claim, strip the param so a
    // reload does not reopen an empty modal.
    function claimRouteUrl(href) {
        try {
            const u = new URL(String(href || (typeof location !== 'undefined' ? location.href : '')));
            u.searchParams.set('modal', 'pointsclaim');
            return u.href;
        } catch (e) { return ''; }
    }
    function cleanClaimRoute() {
        try {
            if (typeof history === 'undefined' || !history.replaceState) return false;
            const u = new URL(location.href);
            if (u.searchParams.get('modal') !== 'pointsclaim') return false;
            u.searchParams.delete('modal');
            history.replaceState(history.state, '', u.pathname + (u.search || '') + (u.hash || ''));
            return true;
        } catch (e) { return false; }
    }
    function claimPanelOpen(doc) {
        if (claimModalNode(doc)) return true;
        try {
            const trg = claimOpeners(doc || document);
            for (let i = 0; i < trg.length; i += 1) {
                if (trg[i] && trg[i].getAttribute && trg[i].getAttribute('aria-expanded') === 'true') return true;
            }
        } catch (e) { /* ignore */ }
        return false;
    }
    // 2.27.0: "Pending" on a streak or activity card (Bing Star, Monthly
    // level-up, Explore on Bing) is progress, never a claim in flight. Only the
    // open claim dialog or a Ready to claim card can be pending: a submission
    // phrase or a Pending badge there. A Pending badge anywhere else is ignored
    // and never blocks a real claim.
    function pagePending(doc) {
        const d = doc || document;
        try {
            const modal = claimModalNode(d);
            let scope = modal;
            if (!scope) {
                const cards = claimCards(d);
                scope = cards.length ? cards[0] : null;
            }
            if (!scope) return false;
            const txt = String(scope.innerText || scope.textContent || '');
            return /\bpending\b|\bpendiente\b|claim in progress|request in progress|submitting|processing your/i.test(txt);
        } catch (e) { return false; }
    }
    function readReadyFromPage() {
        try {
            const txt = (document.body && document.body.innerText) ? document.body.innerText : '';
            const p = parseRewardsText(txt);
            if (p.claimable != null) return p.claimable;
        } catch (e) { /* ignore */ }
        const info = claimCardInfo();
        return info && info.points != null ? info.points : null;
    }
    // 2.24.0: what to do about claiming, from the live numbers only.
    // 2.26.0: the page's own "Ready to claim 0" is a known zero too, even when
    // the API did not send claimable: a 0 card with a 0 Claim button is not a
    // claim. Bing Star, Monthly level-up and Default search are streak cards,
    // never claims; only a real Ready to claim / Claim points value above 0 is.
    //   'none'    -> Ready to claim is known to be 0: nothing to claim, stop.
    //   'pending' -> the claim dialog / claim card is still submitting.
    //   'claim'   -> a real positive value is on screen (Ready to claim above 0
    //                or a Claim card value above 0). 2.27.0: an unknown number
    //                is not a claim: wait for the positive number.
    function claimDecision(s) {
        if (!s) return 'idle';
        if (s.claimableKnown && s.claimable != null && Number(s.claimable) === 0) return 'none';
        if (s.readyPage != null && s.readyPage !== '' && Number(s.readyPage) === 0) return 'none';
        if (s.infoPoints != null && s.infoPoints !== '' && Number(s.infoPoints) === 0 && (s.claimable == null || s.claimable === '')) return 'none';
        if (s.pending) return 'pending';
        if ((s.claimable != null && Number(s.claimable) > 0) || (s.readyPage != null && Number(s.readyPage) > 0) || (s.infoPoints != null && Number(s.infoPoints) > 0)) return 'claim';
        return 'idle';
    }
    // 2.24.0: the dashboard's claim is a Next.js server action named
    // reportClaimAllPoints: POST the dashboard URL with the Next-Action header
    // (the id is discovered in the site's JS chunks) and an empty JSON array.
    // Reference: TheNetsky/Microsoft-Rewards-Script (ClaimBonusPoints.ts,
    // ServerActions.ts, ActionMetadata.ts). Clicking the modal button made the
    // site's own request fail with network errors; the direct action, with a
    // fresh id for the current build, is the primary path and the click flow
    // stays as the fallback.
    const CLAIM_ACTION_NAME = 'reportClaimAllPoints';
    const CLAIM_ACTION_KEY = ROOT_KEY + '_claim_action_v1';
    function nextRouterStateTree(seg) {
        const tree = ['', { children: ['(nav)', { children: [seg, { children: ['__PAGE__', {}, null, null, 0] }, null, null, 0] }, null, null, 0] }, null, null, 16];
        return encodeURIComponent(JSON.stringify(tree));
    }
    function parseClaimActionId(jsText) {
        const text = String(jsText || '');
        const HEX = '[a-f0-9]{40,64}';
        const nameRe = new RegExp('\\b' + CLAIM_ACTION_NAME + '\\b');
        const re = new RegExp('(?:create|register)ServerReference\\s*\\)?\\s*\\(\\s*(?:"(' + HEX + ')"|[^,]{1,80},\\s*"(' + HEX + ')")([\\s\\S]{0,800}?)\\)', 'g');
        let m;
        while ((m = re.exec(text))) {
            const id = m[1] || m[2];
            if (id && nameRe.test(m[3] || '')) return id;
        }
        const near = new RegExp('(' + HEX + ')[^\\n]{0,300}' + CLAIM_ACTION_NAME + '|' + CLAIM_ACTION_NAME + '[^\\n]{0,300}?(' + HEX + ')');
        const m2 = text.match(near);
        return m2 ? (m2[1] || m2[2] || '') : '';
    }
    function parseBuildId(html) {
        const t = String(html || '');
        let m = t.match(/"buildId"\s*:\s*"([^"]{4,80})"/);
        if (m) return m[1];
        m = t.match(/\/_next\/static\/([^\/"']+)\/_buildManifest\.js/);
        return m ? m[1] : '';
    }
    // 2.27.0: the server action ack needs a real acknowledgement: RSC `1:true`,
    // `"acknowledged":true` or an `availablePoints` payload. A gateway error
    // page or any random 200 HTML is not a claim.
    function parseServerActionAck(text) {
        const t = String(text || '');
        const bad = /failed to find server action|\bHTTP 4\d\d\b|It's not you, it's us|<html/i.test(t);
        const pts = t.match(/availablePoints\\?"\s*:\s*(\d+)/) || t.match(/availablePoints["']?\s*[:=]\s*(\d+)/);
        const acked = /1:true\b/.test(t) || /"acknowledged"\s*:\s*true/.test(t) || !!pts;
        return { ok: !bad && acked, availablePoints: pts ? parseInt(pts[1], 10) : null };
    }
    let claimActionMem = null;
    async function discoverClaimActionId(force) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return fetch(u, o); };
        if (!claimActionMem || force) {
            try { claimActionMem = readJsonKey(CLAIM_ACTION_KEY, null) || null; } catch (e) { claimActionMem = null; }
        }
        try {
            if (typeof fetch !== 'function' || !(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onRewardsHost())) return null;
            const base = (typeof rewardsBase === 'function') ? rewardsBase() : 'https://rewards.bing.com';
            // 2.54.0: the 2026-11 site moved the dashboard to /earn. Try both
            // routes and remember the one that carried the action.
            const routes = claimActionMem && claimActionMem.route === 'earn' ? ['earn', 'dashboard'] : ['dashboard', 'earn'];
            for (let rt = 0; rt < routes.length; rt += 1) {
                const route = routes[rt];
                const res = await rf(typeof window !== 'undefined' ? window : null, base + '/' + route, { credentials: 'include', headers: { Accept: 'text/html' } });
                if (!res || !res.ok) continue;
                const html = await res.text();
                const build = parseBuildId(html);
                if (!force && claimActionMem && claimActionMem.id && (!build || claimActionMem.build === build)) {
                    if (!claimActionMem.route) claimActionMem.route = route;
                    return claimActionMem.id;
                }
                const paths = [];
                const seen = {};
                const re = /(?:\/_next\/)?(static\/(?:chunks|immutable|media)\/[\w\-./()]+?\.js)/g;
                let m;
                while ((m = re.exec(html)) && paths.length < 80) {
                    const p = '/_next/' + m[1];
                    if (!seen[p]) { seen[p] = true; paths.push(p); }
                }
                for (let i = 0; i < paths.length; i += 1) {
                    try {
                        const r = await rf(typeof window !== 'undefined' ? window : null, base + paths[i], { credentials: 'include' });
                        if (!r || !r.ok) continue;
                        const js = await r.text();
                        const id = parseClaimActionId(js);
                        if (id) {
                            claimActionMem = { id: id, build: build, route: route, at: Date.now() };
                            writeJsonKey(CLAIM_ACTION_KEY, claimActionMem);
                            return id;
                        }
                    } catch (e) { /* next chunk */ }
                }
            }
        } catch (e) { /* offline or blocked */ }
        return null;
    }
    async function postClaimServerAction() {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return fetch(u, o); };
        if (typeof fetch !== 'function' || !(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onRewardsHost())) return { ok: false, reason: 'no-host' };
        for (let attempt = 0; attempt < 2; attempt += 1) {
            const actionId = attempt === 0 ? await discoverClaimActionId(false) : await discoverClaimActionId(true);
            if (!actionId) return { ok: false, reason: 'no-action-id' };
            // 2.54.0: post to the route the action was found on (/dashboard or /earn).
            const route = claimActionMem && claimActionMem.route === 'earn' ? 'earn' : 'dashboard';
            const url = ((typeof rewardsBase === 'function') ? rewardsBase() : 'https://rewards.bing.com') + '/' + route;
            const tree = nextRouterStateTree(route);
            try {
                const r = await rf(typeof window !== 'undefined' ? window : null, url, {
                    method: 'POST',
                    credentials: 'include',
                    headers: {
                        Accept: 'text/x-component',
                        'Content-Type': 'text/plain;charset=UTF-8',
                        'Next-Action': actionId,
                        'Next-Router-State-Tree': tree
                    },
                    body: '[]'
                });
                const text = await r.text();
                const ack = parseServerActionAck(text);
                if (r && r.ok && ack.ok) return { ok: true, status: r.status, availablePoints: ack.availablePoints };
                if (r && r.status >= 400 && r.status < 500 && attempt === 0) continue; // stale action id: rediscover once
                return { ok: false, reason: 'http ' + (r ? r.status : '?') };
            } catch (e) { return { ok: false, reason: 'network' }; }
        }
        return { ok: false, reason: 'http' };
    }
    let claimTimer = null;
    function stopClaimTimer() { try { if (claimTimer) clearTimeout(claimTimer); } catch (e) { /* ignore */ } claimTimer = null; }
    // 2.27.0: nothing left to do today: no searches left and the Daily set is done.
    function noWorkLeft(st) {
        const s = st || stats;
        const left = searchesLeft(s);
        if (left !== 0) return false;
        // 2.46.0: keep the hidden dashboard worker for one More activities and
        // punch card pass per Bing day before it closes.
        const extrasOpen = (s.bonusOpen != null && Number(s.bonusOpen) > 0) || (s.punchOpen != null && Number(s.punchOpen) > 0);
        if (extrasOpen && typeof dailyDayKey === 'function' && state.bonusDay !== dailyDayKey()) return false;
        // 3.0.5: Explore cards and Visual Search are work left too. The hidden
        // worker must stay open while they run: closing it here killed the
        // Explore card in the middle of its calls.
        try {
            if (typeof readExplore === 'function') {
                const ex = readExplore();
                if (ex && ex.current) return false;
                if (typeof exploreTodo === 'function' && exploreTodo(document).todo.length) return false;
            }
            if (typeof readVisual === 'function') {
                const v = readVisual();
                if (v && v.stage && !v.done && !v.tried) return false;
            }
            if (typeof visualSearchPending === 'function' && visualSearchPending(s)) return false;
        } catch (e) { /* optional */ }
        if (s.dailySetDone != null && s.dailySetMax != null) return Number(s.dailySetDone) >= Number(s.dailySetMax);
        return !!(state.dailySet && state.dailySet.date === dailyDayKey() && state.dailySet.finished);
    }
    // 2.27.0: one line "nothing to claim", close the hidden tab and stop. No
    // retry timer, no loop, no second attempt.
    function stopNothingToClaim() {
        const workerHere = !!state.workTab;
        claimNote = 'nothing to claim';
        stopClaimTimer();
        state.running = false;
        state.workTab = false;
        state.dailyOnly = false;
        state.dailyOnlyAt = 0;
        state.pending = null;
        state.pendingSince = 0;
        state.nextAt = 0;
        state.breakUntil = 0;
        state.paused = '';
        state.pausedAt = 0;
        state.failStreak = 0;
        activityToken += 1;
        closeWorkTab();
        if (workerHere) shutdownWorker(); else save();
        render();
    }
    // 2.50.0: a sent claim turns verified when the balance rises later, even
    // after the first confirmation window closed.
    function verifyLastClaim() {
        const list = readClaims();
        const last = list[list.length - 1];
        if (!last || last.verified || last.before == null || stats.points == null) return;
        if (Date.now() - (Number(last.at) || 0) > 30 * 60 * 1000) return;
        const chk = claimBalanceCheck(last.before, stats.points, last.points);
        if (!chk.verified) return;
        last.after = stats.points;
        last.ok = true;
        last.verified = true;
        last.delta = chk.delta;
        last.check = chk.text;
        writeClaims(list);
        try { noteAct('Claim', last.points); } catch (e) { /* optional */ }
        render();
    }
    function maybeClaim() {
        if (claimBusy || !onRewardsHost()) return;
        const info = claimCardInfo();
        const cards = claimCards();
        const claimable = stats.claimable != null ? Number(stats.claimable) : null;
        const readyPage = readReadyFromPage();
        // 2.24.0: with Ready to claim known to be 0, never try to claim and never
        // leave a claim panel / route modal open: say there is nothing to claim.
        const infoPoints = info && info.points != null ? info.points : null;
        const decision = claimDecision({ claimableKnown: claimable != null || readyPage != null, claimable: claimable, readyPage: readyPage, infoPoints: infoPoints, cards: cards.length, info: !!info, modalOpen: claimPanelOpen(document), pending: pagePending(document) });
        if (decision === 'none') {
            claimPasses = 0;
            try { if (claimPanelOpen(document)) claimClosePanel(document); } catch (e) { /* optional */ }
            try { cleanClaimRoute(); } catch (e) { /* optional */ }
            const lastOk = readClaims().slice(-1)[0];
            const justClaimed = !!(lastOk && lastOk.ok && (Date.now() - lastOk.at) < 600000);
            // 2.27.0: nothing to claim and nothing left today (no searches, Daily
            // set done): one line, close the hidden tab, stop. No timer stays on.
            if (!justClaimed && noWorkLeft(stats) && (state.running || state.dailyOnly || state.workTab)) {
                stopNothingToClaim();
                return;
            }
            if (!justClaimed && claimNote !== 'nothing to claim') { claimNote = 'nothing to claim'; render(); }
            return;
        }
        if (decision === 'idle') return;
        const now = Date.now();
        if (now - claimTriedAt < CLAIM_COOLDOWN_MS) return;
        claimTriedAt = now;
        claimBusy = true;
        const before = stats.points != null ? stats.points : null;
        const pts = info && info.points != null ? info.points : (claimable > 0 ? claimable : (readyPage != null && readyPage > 0 ? readyPage : null));
        const rec = { at: now, points: pts, before: before, after: null, ok: false, clicks: 0, cards: cards.length };
        const list = readClaims();
        list.push(rec);
        writeClaims(list);
        claimNote = cards.length > 1 ? 'claiming ' + cards.length + ' cards\u2026' : 'claiming\u2026';
        render();
        const run = { clicks: 0, rounds: 0, lastClickRound: -9, lastOpenRound: -9, opens: 0, done: false };
        const saveClicks = function () {
            const l = readClaims();
            for (let i = l.length - 1; i >= 0; i -= 1) {
                if (l[i].at === rec.at) { l[i].clicks = run.clicks; writeClaims(l); break; }
            }
        };
        const finish = function (clicked) {
            if (run.done) return;
            run.done = true;
            stopClaimTimer();
            const pendingAtFinish = pagePending(document);
            try { if (claimPanelOpen(document)) claimClosePanel(document); } catch (e) { /* optional */ }
            try { cleanClaimRoute(); } catch (e) { /* optional */ }
            saveClicks();
            claimBusy = false;
            claimNote = clicked > 0 ? 'claiming\u2026' : 'no claim button found';
            if (clicked <= 0 && pendingAtFinish) claimNote = 'claim pending\u2026';
            // 2.92.0: a failed claim is noted in today's log and tried again.
            if (clicked <= 0 && pendingAtFinish) { try { noteRetry('Claim: still pending, retry in 1 min'); } catch (e) { /* optional */ } }
            else if (clicked <= 0 && !pendingAtFinish && readReadyFromPage() !== 0) { try { noteRetry('Claim: no button found, retry in 1 min'); } catch (e) { /* optional */ } }
            // 2.26.0: nothing was clicked on a page that says Ready to claim 0:
            // say nothing to claim once and do not try again for 10 minutes.
            if (clicked <= 0 && !pendingAtFinish && readReadyFromPage() === 0) { claimNote = 'nothing to claim'; claimTriedAt = Date.now() + 600000; }
            // 2.27.0: an empty claim round with nothing left today stops here and
            // closes the hidden tab; no 10-minute timer keeps the worker alive.
            if (clicked <= 0 && claimNote === 'nothing to claim' && noWorkLeft(stats) && (state.running || state.dailyOnly || state.workTab)) { stopNothingToClaim(); return; }
            render();
            if (clicked <= 0) return;
            const confirmAt = function (delay, last) {
                setTimeout(function () {
                    fetchStatsApi(true);
                    // the API answer is async: read the numbers once it had time to land
                    setTimeout(function () {
                    const after = stats.points;
                    const dropped = readReadyFromPage();
                    const zero = (stats.claimable === 0) || dropped === 0 || (rec.points != null && rec.points > 0 && dropped != null && dropped < rec.points);
                    const chk = claimBalanceCheck(rec.before, after, rec.points, zero);
                    const grew = chk.verified;
                    // 2.50.0: a claim the page accepted (clicked > 0) is a sent
                    // claim even when the balance takes a minute to update. The
                    // record turns verified as soon as the balance rises.
                    // 2.54.0: a click alone is not a claim. It is a sent claim
                    // (sent: true) that turns ok when the numbers confirm it.
                    const ok = grew || zero;
                    const sent = clicked > 0 && !ok;
                    if (!grew && !zero && !last) { confirmAt(5000, true); return; }
                    const l2 = readClaims();
                    for (let i = l2.length - 1; i >= 0; i -= 1) {
                        if (l2[i].at === rec.at) {
                            l2[i].after = after != null ? after : rec.after;
                            l2[i].ok = ok;
                            l2[i].sent = sent;
                            l2[i].verified = chk.verified === true;
                            l2[i].delta = chk.delta;
                            if (chk.verified) l2[i].check = chk.text;
                            writeClaims(l2);
                            break;
                        }
                    }
                    if (ok) { try { noteAct('Claim', rec.points); } catch (e) { /* optional */ } }
                    else { try { noteRetry('Claim: not confirmed, retry in 1 min'); } catch (e) { /* optional */ } }
                    // 2.28.0: every Ready to claim item: when the claim landed and
                    // the page still shows a positive amount ready (a second card),
                    // run another pass (max 3) instead of leaving it unclaimed.
                    if (ok && claimPasses < 2) {
                        let stillReady = null;
                        try { stillReady = readReadyFromPage(); } catch (e) { stillReady = null; }
                        const live = stats.claimable != null ? Number(stats.claimable) : null;
                        if ((stillReady != null && Number(stillReady) > 0) || (live != null && live > 0)) {
                            claimPasses += 1;
                            claimTriedAt = 0;
                            setTimeout(function () { maybeClaim(); }, 1500);
                        } else claimPasses = 0;
                    } else if (!ok) claimPasses = 0;
                    claimNote = '';
                    render();
                    }, 900);
                }, delay);
            };
            confirmAt(1800, false);
        };
        const step = function () {
            if (run.done) return;
            run.rounds += 1;
            // 2.24.0: the claim is a Next.js server action. It runs first while the
            // claim is being submitted; the modal clicks below stay as fallback.
            if (run.claiming) {
                if (run.rounds >= 44) { finish(0); return; }
                claimTimer = setTimeout(step, 800);
                return;
            }
            if (run.clicks === 0 && !run.routeClaim && onRewardsHost()) {
                run.routeClaim = true;
                run.claiming = true;
                postClaimServerAction().then(function (r) {
                    if (run.done) return;
                    run.claiming = false;
                    if (r && r.ok) {
                        run.clicks = 1;
                        run.lastClickRound = run.rounds;
                        claimClickedAt = Date.now();
                        saveClicks();
                        claimNote = 'claiming\u2026';
                        render();
                        setTimeout(function () {
                            fetchStatsApi(true);
                            setTimeout(function () { fetchStatsApi(true); setTimeout(function () { finish(run.clicks); }, 1600); }, 1200);
                        }, 900);
                    }
                    // failed: the click flow below keeps running on the next tick
                });
            }
            const ctas = claimTargetNodes(document);
            const nowReady = readReadyFromPage();
            const pend = pagePending(document);
            if (run.clicks > 0 && !pend && nowReady === 0) { finish(run.clicks); return; }
            if (run.clicks > 0 && !pend && stats.claimable === 0) { finish(run.clicks); return; }
            if (run.clicks > 0 && rec.before != null && stats.points != null && stats.points > rec.before) { finish(run.clicks); return; }
            // one forced live refresh two ticks after the click, so the balance /
            // claimable counter confirms the claim without waiting the 5 s timer
            if (run.clicks > 0 && !ctas.length && run.rounds - run.lastClickRound === 2) fetchStatsApi(true);
            if (ctas.length && (run.rounds - run.lastClickRound >= 3 || run.clicks === 0) && run.clicks < 6) {
                pressNode(ctas[0]);
                run.clicks += 1;
                run.lastClickRound = run.rounds;
                claimClickedAt = Date.now();
                saveClicks();
                claimNote = 'claiming\u2026';
            } else if (!ctas.length && !claimPanelOpen(document) && run.opens < 3 && run.rounds - run.lastOpenRound >= 6) {
                // open the card panel once; never click the opener while it is open
                run.opens += 1;
                run.lastOpenRound = run.rounds;
                const openers = claimOpeners(document);
                openers.forEach(function (o) { pressNode(o); });
                // second failed opener: the modal is a route modal (?modal=pointsclaim)
                if (run.opens >= 2 && !run.routed && onRewardsHost()) {
                    const target = claimRouteUrl(location.href);
                    if (target && target !== location.href) { run.routed = true; claimNote = 'opening claim modal\u2026'; render(); location.assign(target); return; }
                }
            }
            if (run.rounds >= ((claimPanelOpen(document) || pend) ? 44 : 22)) { finish(run.clicks); return; }
            claimTimer = setTimeout(step, 800);
        };
        claimTimer = setTimeout(step, 300);
    }
    // 3.0.8: Edge claim from the Bing tab. The rewards page cannot run the
    // script there, so the claim is the same server action the dashboard
    // button sends (reportClaimAllPoints), with the fresh action id.
    let claimEdgeAt = 0;
    let claimEdgeBusy = false;
    function maybeClaimEdge(now) {
        const t = now == null ? Date.now() : now;
        if (claimEdgeBusy || !(typeof EDGE_API !== 'undefined' && EDGE_API) || onRewardsHost()) return;
        if (state.running || state.paused) return;
        const claimable = stats.claimable != null ? Number(stats.claimable) : null;
        if (claimable === 0) return;
        if (claimable == null && !stats.at) return;
        if (t - claimEdgeAt < 10 * 60000) return;
        if (claimable == null && state.claimCheckDay === todayKey()) return;
        claimEdgeAt = t;
        claimEdgeBusy = true;
        const before = stats.points != null ? Number(stats.points) : null;
        const pts = claimable != null ? claimable : null;
        postClaimServerAction().then(function (r) {
            claimEdgeBusy = false;
            if (!r || !r.ok) {
                if (claimable == null) state.claimCheckDay = todayKey();
                try { noteRetry('Claim: no claim button found, retry in 10 min'); } catch (e) { /* optional */ }
                save();
                return;
            }
            const rec = { at: Date.now(), points: pts, before: before, after: null, ok: false, sent: true, clicks: 1, cards: 1 };
            const list = readClaims();
            list.push(rec);
            writeClaims(list);
            claimNote = 'claiming\u2026';
            render();
            setTimeout(function () {
                fetchStatsApi(true);
                setTimeout(function () {
                    const after = stats.points;
                    const ok = before != null && after != null && Number(after) > before;
                    const l2 = readClaims();
                    for (let i = l2.length - 1; i >= 0; i -= 1) {
                        if (l2[i].at === rec.at) { l2[i].after = after != null ? after : null; l2[i].ok = ok; l2[i].verified = ok; writeClaims(l2); break; }
                    }
                    if (ok) { try { noteAct('Claim', pts); } catch (e) { /* optional */ } }
                    else { try { noteRetry('Claim: not confirmed, retry in 10 min'); } catch (e) { /* optional */ } }
                    claimNote = '';
                    render();
                }, 1800);
            }, 1200);
        }).catch(function () { claimEdgeBusy = false; });
    }
    function toInt(text) {
        const raw = String(text == null ? '' : text).replace(/[\u00a0\u202f\s]/g, '');
        const m = raw.match(/-?\d[\d.,]*/);
        if (!m) return null;
        let s = m[0];
        const lastComma = s.lastIndexOf(',');
        const lastDot = s.lastIndexOf('.');
        if (lastComma >= 0 && lastDot >= 0) {
            const dec = lastComma > lastDot ? ',' : '.';
            const thou = dec === ',' ? '.' : ',';
            s = s.split(thou).join('').replace(dec, '.');
        } else if (lastComma >= 0) {
            if (/^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.split(',').join('');
            else if (s.indexOf(',') === lastComma) s = s.replace(',', '.');
            else s = s.split(',').join('');
        } else if (lastDot >= 0) {
            if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.split('.').join('');
            else if (s.indexOf('.') !== lastDot) s = s.split('.').join('');
        }
        const n = parseFloat(s);
        return Number.isFinite(n) ? Math.trunc(n) : null;
    }

    // Labels in the languages the dashboard ships: English, Spanish (the user's
    // account), French, German, Portuguese.
    const LBL_AVAILABLE = /(available points|puntos disponibles|points disponibles|verfügbare punkte|pontos disponíveis|available)/i;
    // 2.32.0: no bare "today": the Daily set quiz card says "today's Bing homepage
    // quiz" and its +10 was read as today's points.
    const LBL_TODAY = /(today['\u2019]?s points|today points|points earned today|puntos de hoy|puntos ganados hoy|points du jour|punkte von heute|pontos de hoje)/i;
    const LBL_SEARCH = /(bing search|búsqueda de bing|buscar en bing|recherche bing|bing-suche|pesquisa do bing)/i;

    function readPointsByLabel(labelRe) {
        try {
            const all = document.querySelectorAll('p, p *, a[href*="/redeem"] *, button *, div, span, h2, h3');
            for (let i = 0; i < all.length; i += 1) {
                const node = all[i];
                if (node.children && node.children.length > 2) continue;
                const text = (node.textContent || '').trim();
                if (!text || text.length > 80 || !labelRe.test(text)) continue;
                // the number is in the same node ("Today's points 120") or in a
                // sibling / parent small container
                const inline = toInt(text.replace(labelRe, ''));
                if (inline != null) return inline;
                const parent = node.parentElement;
                if (parent) {
                    const boxes = parent.querySelectorAll('p, span, b, strong, div');
                    for (let j = 0; j < boxes.length; j += 1) {
                        if (boxes[j] === node) continue;
                        const t = (boxes[j].textContent || '').trim();
                        if (t && t.length <= 12 && /\d/.test(t) && !/[a-z]{3,}/i.test(t.replace(/pts?|points?|puntos?/gi, ''))) {
                            const n = toInt(t);
                            if (n != null) return n;
                        }
                    }
                }
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }

    function readSearchCounter() {
        // progress bars and text like "10/200", "10 / 200", "10 of 200"
        // 2.50.0: the 2026 dashboard shows "Desktop 28/30" and "Mobile 0/0".
        // Read those labels first, and never pick a goal card ("Explore on Bing
        // 0/40") as the search counter.
        try {
            const text = document.body ? document.body.innerText || '' : '';
            const dm = text.match(/\bdesktop\b[^\d]{0,12}(\d{1,4})\s*\/\s*(\d{1,4})/i);
            if (dm) return { done: parseInt(dm[1], 10), max: parseInt(dm[2], 10) };
            const bars = document.querySelectorAll('[role="progressbar"]');
            for (let i = 0; i < bars.length; i += 1) {
                const b = bars[i];
                const label = ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('aria-valuetext') || '')).toLowerCase();
                if (!/bing search|searches|search points|búsqueda|buscar|recherche|suche|pesquisa/.test(label)) continue;
                if (/explore|quiz|punch|daily|level|streak|wrapped|smarts|default/.test(label)) continue;
                const max = toInt(b.getAttribute('aria-valuemax'));
                const nowV = toInt(b.getAttribute('aria-valuenow'));
                if (max && max >= 10) return { done: nowV != null ? nowV : 0, max: max };
            }
            const m2 = text.match(/(?:bing search|búsqueda de bing|buscar en bing)[^\d]{0,30}(\d{1,3})\D{1,12}(\d{1,4})/i);
            // 2.58.0: 'Bing Search Streak Day 1 of 7' is a streak, not the search counter.
            if (m2 && !/streak|day|día|jour|tag/i.test(m2[0])) return { done: parseInt(m2[1], 10), max: parseInt(m2[2], 10) };
            const m = text.match(/\b(\d{1,3})\s*\/\s*(\d{1,4})\b/);
            if (m && parseInt(m[2], 10) >= 20 && parseInt(m[2], 10) <= 1000) {
                const around = text.slice(Math.max(0, m.index - 60), m.index + m[0].length + 20).toLowerCase();
                if (!/explore|quiz|daily set|level|punch|wrapped|smarts|default/.test(around)) return { done: parseInt(m[1], 10), max: parseInt(m[2], 10) };
            }
        } catch (e) { /* ignore */ }
        return null;
    }

    function readOffers() {
        try {
            // offer cards: the points badge number inside each card
            const cards = document.querySelectorAll('section#offers [class*="min-h-22"], section#offers .react-aria-Disclosure');
            if (!cards.length) return null;
            let sum = 0; let n = 0;
            for (let i = 0; i < cards.length && i < 40; i += 1) {
                const t = (cards[i].textContent || '');
                // 2.82.0: the 2026 "Your perks" section holds the monthly bonus
                // cards (Bing Star, level bonus, default search bonus) and the
                // sweepstakes card, not offers. The More activities cards are
                // tracked as goals. Skip both.
                if (/earned last month|your perks|bing star bonus|monthly level up bonus|default search bonus|total prize drop|sweepstakes|bonus entries/i.test(t)) continue;
                const m = t.match(/([\d,]{1,7})\s*(?:pts?|points?|puntos?)/i);
                if (m) { const v = toInt(m[1]); if (v != null && v > 0) { sum += v; n += 1; } }
            }
            return n ? sum : null;
        } catch (e) { return null; }
    }

    // ---- 2.22.0: every goal on the page, today's plan, Daily set items ------
    // The dashboard shows goal cards beyond the Daily set: Bing Star, Monthly
    // level-up, Default search, Explore on Bing, Level up activities... Each one
    // is read from the card text: title, progress (x/y or x of y), reward points
    // and status (pending, claim or done). Nothing is hardcoded: a goal that is
    // not on the page is not shown.
    const GOAL_DEFS = [
        { id: 'bing-star', title: 'Bing Star', re: /bing star/i },
        { id: 'monthly-level', title: 'Monthly level-up', re: /monthly level[- ]?up|monthly level|level \d+ (?:perk|bonus|reward)|level up activities/i },
        { id: 'default-search', title: 'Default search', re: /default search|set (?:bing|microsoft) as (?:your )?default|bing as default/i },
        { id: 'daily-set', title: 'Daily set', re: /daily set/i },
        { id: 'explore-bing', title: 'Explore on Bing', re: /explore on bing/i },
        { id: 'level-up', title: 'Level up activities', re: /level up activities/i },
        { id: 'mobile-search', title: 'Mobile search', re: /mobile search/i },
        { id: 'wrapped-quiz', title: 'Wrapped quiz', re: /wrapped quiz/i },
        { id: 'test-your-smarts', title: 'Test your smarts', re: /test your smarts/i },
        { id: 'visual-search', title: 'Visual Search', re: /visual search/i }
    ];
    // 2.77.0: "Unlocks tomorrow" / "Unlocks in 2 days" on a locked card.
    function unlockNoteOf(text) {
        const m = String(text || '').match(/(?:^|[^a-z])unlocks?\s+(tomorrow|in\s+\d+\s+days?)\b/i);
        return m ? 'unlocks ' + m[1].toLowerCase().replace(/\s+/g, ' ') : '';
    }
    function goalStatusOf(text) {
        const t = String(text || '');
        // 2.54.0: negative phrases first: "not completed" is pending, not done.
        if (/\bnot\s+(?:yet\s+)?(?:done|completed|started|finished|earned)\b|\bincomplete\b|\bunfinished\b/i.test(t)) return 'pending';
        // 2.55.0: a card locked by level ("Locked", "Unlock at Silver") is not
        // work for this account today.
        if (/\blocked\b|\bunlocks? (?:at|with|by|when)\b|\bunlocks? (?:tomorrow|in \d+ days?)\b|\brequires? (?:level|silver|gold|member)\b/i.test(t)) return 'locked';
        if (/\bclaim(?:able)?\b|ready to claim/i.test(t)) return 'claim';
        if (/\bcompleted\b|\bdone\b|\bearned\b|\bclaimed\b|✔|✓/i.test(t)) return 'done';
        if (/\bpending\b|\bto do\b|\bavailable\b|\bin progress\b|\bstart(?:ed)?\b/i.test(t)) return 'pending';
        return '';
    }
    function goalFromCardText(text) {
        const raw = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
        if (!raw || raw.length < 4 || raw.length > 320) return null;
        let def = null;
        for (let i = 0; i < GOAL_DEFS.length; i += 1) { if (GOAL_DEFS[i].re.test(raw)) { def = GOAL_DEFS[i]; break; } }
        const ptsM = raw.match(/(?:earn\s+)?\+?\s*(\d{1,6})\s*(?:pts?|points?|puntos?)\b/i);
        const progM = raw.match(/\b(\d{1,4})\s*(?:\/|of|de)\s*(\d{1,4})\b/i);
        const pctM = !progM ? raw.match(/(\d{1,3})\s*%/) : null;
        const status = goalStatusOf(raw);
        if (!def && !status && !ptsM) return null;
        if (!def && !progM && !ptsM) return null;
        const title = def ? def.title : raw.replace(/(?:earn\s+)?\+?\s*\d{1,6}\s*(?:pts?|points?|puntos?)\b/ig, '').replace(/\b\d{1,4}\s*(?:\/|of|de)\s*\d{1,4}\b/ig, '').replace(/\b(pending|completed|done|claim|available|to do|in progress)\b/ig, '').replace(/[|·:]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48);
        if (!title || title.length < 3) return null;
        const id = def ? def.id : title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        if (!id) return null;
        let st = status || 'pending';
        if (progM && parseInt(progM[2], 10) > 0 && parseInt(progM[1], 10) >= parseInt(progM[2], 10) && st !== 'claim') st = 'done';
        // 2.30.0: a goal that reports only a percent ("Default search 93% pending")
        // gets progress done/max 93/100 so the panel shows its live bar.
        if (pctM && parseInt(pctM[1], 10) >= 100 && st !== 'claim') st = 'done';
        return {
            id: id,
            title: title,
            points: ptsM ? parseInt(ptsM[1], 10) : null,
            progress: progM ? { done: parseInt(progM[1], 10), max: parseInt(progM[2], 10) } : (pctM ? { done: Math.min(100, parseInt(pctM[1], 10)), max: 100 } : null),
            status: st
        };
    }
    function parseGoalsFromText(text) {
        const raw = String(text == null ? '' : text).replace(/[\u00a0\u202f]/g, ' ').replace(/[\u2018\u2019]/g, "'");
        const lines = raw.split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
        const out = [];
        const seen = {};
        const stopRe = /^(available points|today'?s points|daily streak|bing search|searches today|this month|this year|lifetime|ready to claim|desktop|mobile(?!\s*search))\b/i;
        const statusRe = /\b(pending|claim|claimable|completed|done|earned|to do|in progress|not started)\b|✔|✓/i;
        const progRe = /\b\d{1,4}\s*(?:\/|of|de)\s*\d{1,4}\b/;
        const titleRe = /^[A-Za-z][A-Za-z '&:+-]{1,40}$/;
        // 2.50.0: read every card, not only the known names. A known card starts
        // at any matching line. An unknown card ("Wrapped quiz 30 pts pending")
        // starts at a title line (no digits, no status word) and needs a status
        // or a progress bar in its context, so plain offer lines stay out.
        for (let i = 0; i < lines.length && i < 800; i += 1) {
            const line = lines[i];
            if (stopRe.test(line)) continue;
            const def = GOAL_DEFS.find(function (d) { return d.re.test(line); }) || null;
            if (!def && (/\d/.test(line) || !titleRe.test(line) || statusRe.test(line))) continue;
            const ctx = [line];
            for (let k = 1; k <= 4 && i + k < lines.length; k += 1) {
                const nx = lines[i + k];
                if (stopRe.test(nx)) break;
                if (GOAL_DEFS.some(function (g) { return g !== def && g.re.test(nx); })) break;
                ctx.push(nx);
            }
            const joined = ctx.join(' ');
            if (!def && !statusRe.test(joined) && !progRe.test(joined)) continue;
            const g = goalFromCardText(joined);
            if (!g || seen[g.id]) continue;
            seen[g.id] = true;
            if (def) { g.title = def.title; if (def.id === 'daily-set') g.points = null; }
            out.push(g);
        }
        return out;
    }
    // 2.58.0: read the goals from the live /earn page sections. Each section
    // (Streaks, Explore on Bing, Level up activities, Quests, Keep earning)
    // has a title, a progress counter and a grid of cards. The cards carry a
    // clean title and a real status, so the panel shows every goal without
    // the junk the plain text parser made.
    const EARN_SECTIONS = [
        { sel: '#streaks', group: 'Streaks' },
        { sel: '#exploreonbing', group: 'Explore on Bing' },
        { sel: '#levelup', group: 'Level up' },
        { sel: '#quests', group: 'Quests' },
        { sel: '#moreactivities', group: 'Keep earning' },
        { sel: '#microsoft', group: 'Microsoft' }
    ];
    function earnCardTitle(card) {
        if (!card || !card.querySelector) return '';
        const sels = ['h3', 'h2', 'p.text-globalBody2Strong', 'p.line-clamp-3', 'p.line-clamp-2', 'img[alt]'];
        for (let i = 0; i < sels.length; i += 1) {
            let n = null;
            try { n = card.querySelector(sels[i]); } catch (e) { n = null; }
            if (!n) continue;
            const alt = n.getAttribute ? n.getAttribute('alt') : '';
            const t = String(alt || n.textContent || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
            if (t && t.length >= 2) return t.slice(0, 80);
        }
        return '';
    }
    function earnCardPoints(card, text) {
        if (card && card.querySelectorAll) {
            let nodes = [];
            try { nodes = card.querySelectorAll('p.text-metadata, [class*="text-metadata"]'); } catch (e) { nodes = []; }
            for (let i = 0; i < nodes.length && i < 8; i += 1) {
                const t = String(nodes[i].textContent || '').replace(/\s+/g, ' ').trim();
                const m = t.match(/^\+?\s*(\d{1,5})\s*(?:pts?|points?)?$/i);
                if (m) return parseInt(m[1], 10);
            }
        }
        const raw = String(text || '');
        let m = raw.match(/\+\s*(\d{1,5})\s*(?:pts?|points?)?\b/i);
        if (m) return parseInt(m[1], 10);
        m = raw.match(/(\d{1,5})\s*(?:pts?|points?)\b/i);
        if (m) return parseInt(m[1], 10);
        return null;
    }
    function earnSectionProgress(sec) {
        if (!sec || !sec.querySelectorAll) return null;
        let nodes = [];
        try { nodes = sec.querySelectorAll('p.text-metadata, [class*="text-metadata"]'); } catch (e) { nodes = []; }
        for (let i = 0; i < nodes.length && i < 6; i += 1) {
            const t = String(nodes[i].textContent || '').replace(/\s+/g, ' ').trim();
            const m = t.match(/^(\d{1,4})\s*\/\s*(\d{1,4})$/);
            if (m) return { done: parseInt(m[1], 10), max: parseInt(m[2], 10) };
        }
        return null;
    }
    // 2.66.0: HVA cards (the wallpaper card, the Star bonus) are one-time
    // action cards, not daily Keep earning cards: the report and the app list
    // do not credit them for points. The card link carries "hva=" in the URL.
    function earnCardHva(card) {
        if (!card) return false;
        const hrefs = [];
        try { if (card.getAttribute) { const h = card.getAttribute('href'); if (h) hrefs.push(h); } } catch (e) { /* no attr */ }
        try { if (card.closest) { const a = card.closest('a[href]'); if (a) hrefs.push(a.getAttribute('href') || ''); } } catch (e) { /* no closest */ }
        try {
            if (card.querySelectorAll) {
                const as = card.querySelectorAll('a[href]');
                for (let i = 0; i < as.length && i < 4; i += 1) hrefs.push(as[i].getAttribute('href') || '');
            }
        } catch (e) { /* no links */ }
        for (let i = 0; i < hrefs.length; i += 1) { if (/[?&]hva=/i.test(String(hrefs[i]))) return true; }
        return false;
    }
    function readEarnGoals(doc) {
        const d = doc || document;
        const out = [];
        const seen = {};
        EARN_SECTIONS.forEach(function (def) {
            let sec = null;
            try { sec = d.querySelector(def.sel); } catch (e) { sec = null; }
            if (!sec) return;
            let cards = [];
            try { cards = sec.querySelectorAll('[class*="group/ctrl"]'); } catch (e) { cards = []; }
            const secProg = earnSectionProgress(sec);
            let added = 0;
            for (let i = 0; i < cards.length && i < 60; i += 1) {
                const card = cards[i];
                if (card.closest && card.closest('#ra-host')) continue;
                if (earnCardHva(card)) continue;
                const raw = String(card.textContent || '').replace(/\s+/g, ' ').trim();
                if (!raw || raw.length < 3) continue;
                let title = earnCardTitle(card);
                if (!title && /stamps?/i.test(raw)) title = 'Stamp bonus';
                if (!title) continue;
                // 2.83.0: the dashboard "Your activity" cards (Bing, Daily Set,
                // Edge, Mobile App) are check-in partners, not goals: they show
                // a day count with no points word. The real streak goals come
                // from the flyout check-in data.
                if (def.sel === '#streaks' && /^(?:bing|daily set|edge|mobile app|outlook|visual search|new tab)$/i.test(title) && !/\b(?:pts?|points?)\b/i.test(raw)) continue;
                const points = earnCardPoints(card, raw);
                const key = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') + (points != null ? '-' + points : '')).slice(0, 48);
                if (!key || seen[key]) continue;
                seen[key] = true;
                let status = 'pending';
                let progress = null;
                // Progress from the card meta ("4/4 tasks", "Day 1/7", "Search: 1/1").
                let metas = [];
                try { metas = card.querySelectorAll('p.text-metadata, [class*="text-metadata"]'); } catch (e) { metas = []; }
                let taskProg = null;
                let dayProg = null;
                let todayProg = null;
                for (let k = 0; k < metas.length && k < 10; k += 1) {
                    const mt = String(metas[k].textContent || '').replace(/\s+/g, ' ').trim();
                    let mm = mt.match(/^(\d{1,4})\s*\/\s*(\d{1,4})\s*(?:tasks?|steps?)$/i);
                    if (mm && !taskProg) taskProg = { done: parseInt(mm[1], 10), max: parseInt(mm[2], 10) };
                    mm = mt.match(/^Day\s+(\d{1,3})\s*\/\s*(\d{1,3})$/i);
                    if (mm && !dayProg) dayProg = { done: parseInt(mm[1], 10), max: parseInt(mm[2], 10) };
                    mm = mt.match(/^(?:Search|Activity|Check-in|Browse|Visual search|Outlook|New tab):\s*(\d{1,3})\s*\/\s*(\d{1,3})$/i);
                    if (mm && !todayProg) todayProg = { done: parseInt(mm[1], 10), max: parseInt(mm[2], 10) };
                }
                const sm = raw.match(/Day\s+(\d{1,3})\s+of\s+(\d{1,3})/i);
                if (sm) dayProg = { done: parseInt(sm[1], 10), max: parseInt(sm[2], 10) };
                progress = taskProg || dayProg || null;
                if (taskProg && taskProg.max > 0 && taskProg.done >= taskProg.max) status = 'done';
                if (/stamps?/i.test(raw) && !points) {
                    let bar = null;
                    try { bar = card.querySelector('[role="progressbar"]'); } catch (e) { bar = null; }
                    if (bar) {
                        const now = parseInt(bar.getAttribute('aria-valuenow') || '0', 10);
                        const max = parseInt(bar.getAttribute('aria-valuemax') || '0', 10);
                        if (max > 0) { progress = { done: now, max: max }; status = now >= max ? 'done' : 'pending'; }
                    }
                }
                // 2.68.0: the card text has no space between the points and
                // the label ("+10Unlocks tomorrow", "10Completed"), so the
                // label starts after any non-letter, not only a word boundary.
                const wb = '(?:^|[^a-z])';
                if (new RegExp(wb + 'completed\\b|' + wb + 'done\\b|' + wb + 'claimed\\b', 'i').test(raw)) status = 'done';
                if (new RegExp(wb + 'claim\\b|' + wb + 'ready to claim\\b', 'i').test(raw)) status = 'claim';
                if (new RegExp(wb + 'in progress\\b|' + wb + 'started\\b', 'i').test(raw)) status = 'pending';
                if (new RegExp(wb + 'unlocks? tomorrow\\b|' + wb + 'blocked\\b|' + wb + 'unlock (?:at|with|by|when)\\b', 'i').test(raw)) status = 'locked';
                // 2.78.0: "Unlocks in 2 days" is a locked card too, not work for today.
                if (new RegExp(wb + 'unlocks? in \\d+ days?\\b', 'i').test(raw)) status = 'locked';
                // Streak cards: today's step ("Search: 1/1", "Check-in: 0/1") is
                // the real status; the "Day X of Y streak completed" line is
                // template text and can say completed with 0 days done.
                if (todayProg) status = todayProg.max > 0 && todayProg.done >= todayProg.max ? 'done' : 'pending';
                else if (dayProg && !taskProg) status = dayProg.done >= 1 ? 'done' : 'pending';
                // 2.60.0: Keep earning promo cards (sweepstakes, bonus entries)
                // carry no points and no progress: they are ads, not goals.
                if (def.sel === '#moreactivities' && points == null && !progress && status === 'pending') continue;
                // 2.75.0: a quest card links to /earn/quest/<id>. Keep the id
                // so the goals list can show a quest that is waiting for its
                // next look (no step open now).
                let offerId = '';
                try {
                    const href = card.getAttribute ? String(card.getAttribute('href') || '') : '';
                    const qm = /\/earn\/quest\/([A-Za-z0-9_%.-]+)/.exec(href);
                    if (qm) { try { offerId = decodeURIComponent(qm[1]); } catch (e) { offerId = qm[1]; } }
                } catch (e) { offerId = ''; }
                const goal = { id: 'earn-' + key, title: title, points: points, progress: progress, status: status, group: def.group };
                if (offerId) goal.offerId = offerId;
                const unlockNote = typeof unlockNoteOf === 'function' ? unlockNoteOf(raw) : '';
                if (unlockNote) goal.unlockNote = unlockNote;
                out.push(goal);
                added += 1;
            }
            if (!added && secProg && secProg.max > 0) {
                const id = 'earn-' + def.sel.replace(/[^a-z0-9]+/gi, '');
                if (!seen[id]) {
                    seen[id] = true;
                    out.push({ id: id, title: def.group, points: null, progress: { done: secProg.done, max: secProg.max }, status: secProg.done >= secProg.max ? 'done' : 'pending', group: def.group });
                }
            }
        });
        return out;
    }
    function readGoalsFromPage(doc) {
        const d = doc || document;
        const out = [];
        const seen = {};
        const add = function (g) { if (!g || !g.id || seen[g.id]) return; seen[g.id] = true; out.push(g); };
        // 2.58.0: the live /earn page sections first: clean titles, real
        // progress and every goal (streaks, Explore, Level up, Quests, Keep
        // earning). When they give goals, the old selectors and the plain text
        // parser are skipped so no junk goal gets in.
        let earn = [];
        try { earn = readEarnGoals(d); } catch (e) { earn = []; }
        if (earn.length) { earn.forEach(add); return out; }
        // 2.83.0: the 2026 dashboard has no goal cards: its "Your activity"
        // cards are check-in partners, not goals. The goals come from the
        // live numbers (goalsForDisplay).
        if (d.querySelector('#streaks') && d.querySelector('#dailyset')) return out;
        const sels = ['section#offers [class*="card" i]', 'section#offers .react-aria-Disclosure', '#moreactivities a[data-rac]', '#moreactivities [class*="card" i]', '[class*="goal" i][class*="card" i]', '[data-testid*="goal" i]', '[class*="earn" i] [class*="card" i]'];
        let nodes = [];
        try { nodes = d.querySelectorAll(sels.join(', ')); } catch (e) { nodes = []; }
        for (let i = 0; i < nodes.length && i < 120; i += 1) {
            const node = nodes[i];
            if (node.closest && node.closest('#ra-host')) continue;
            let nested = null;
            try { nested = node.querySelector && node.querySelector('[class*="card" i], [data-testid*="card" i]'); } catch (e) { nested = null; }
            if (nested) continue;
            add(goalFromCardText(node.textContent || ''));
        }
        try {
            const pageTxt = d.body && d.body.innerText ? d.body.innerText : '';
            parseGoalsFromText(pageTxt).forEach(add);
        } catch (e) { /* page mid-render */ }
        return out;
    }
    // ---- 2.29.0: live totals, new-goal watch, claim balance check ----------
    // Live totals the panel shows: balance, today's points, goals done out of
    // the goals read, ready to claim. Only fields the account really provided.
    function totalsFromStats(st) {
        if (!st) return null;
        const goals = goalsForDisplay(st);
        const num = function (v) { const n = Number(v); return v != null && Number.isFinite(n) ? n : null; };
        return {
            balance: num(st.points),
            today: num(st.today),
            claimable: num(st.claimable),
            goalsDone: goals.filter(function (g) { return g.status === 'done' || g.status === 'claim'; }).length,
            goalsTotal: goals.length,
            at: Number(st.at) || 0
        };
    }
    function totalsLine(st) {
        const t = totalsFromStats(st);
        if (!t) return '';
        const parts = [];
        if (t.balance != null) parts.push('balance ' + fmtPts(t.balance));
        if (t.today != null) parts.push('today ' + fmtPts(t.today));
        if (t.goalsTotal) parts.push('goals ' + t.goalsDone + '/' + t.goalsTotal);
        if (t.claimable != null) parts.push('ready ' + fmtPts(t.claimable));
        return parts.join(' · ');
    }
    // Goal watch: the first time a goal id or Daily set card is seen it is
    // remembered; any id never seen before is reported as new. Goals that
    // vanish from the page stay remembered so they are not "new" twice.
    function goalWatch(seen, goals, now) {
        const prev = seen && typeof seen === 'object' && seen.items && typeof seen.items === 'object' ? seen.items : {};
        const items = {};
        const fresh = [];
        (Array.isArray(goals) ? goals : []).forEach(function (g) {
            if (!g || !g.id) return;
            const id = String(g.id).slice(0, 80);
            const old = prev[id];
            const at = old && Number(old.firstSeen) > 0 ? Number(old.firstSeen) : now;
            items[id] = { title: String(g.title || (old && old.title) || id).slice(0, 80), firstSeen: at, lastSeen: now };
            if (!old) fresh.push({ id: id, title: items[id].title, at: now });
        });
        Object.keys(prev).forEach(function (id) { if (!items[id]) items[id] = prev[id]; });
        const keys = Object.keys(items);
        if (keys.length > 80) {
            keys.sort(function (a, b) { return (Number(items[a].lastSeen) || 0) - (Number(items[b].lastSeen) || 0); });
            keys.slice(0, keys.length - 80).forEach(function (id) { delete items[id]; });
        }
        return { seen: { items: items }, fresh: fresh };
    }
    let goalWatchBusy = false;
    // First sighting is the baseline (no news). After that, every new goal id
    // lands in state.goalNews for today and in the status line.
    function noteGoals(goals, now) {
        if (goalWatchBusy) return [];
        const ts = now || Date.now();
        let prev = null;
        try { prev = readJsonKey(GOALS_SEEN_KEY, null); } catch (e) { prev = null; }
        const res = goalWatch(prev, goals, ts);
        goalWatchBusy = true;
        try {
            if (!prev) { writeJsonKey(GOALS_SEEN_KEY, res.seen); return []; }
            if (!res.fresh.length) return [];
            writeJsonKey(GOALS_SEEN_KEY, res.seen);
            const day = todayKey();
            const freshIds = {};
            res.fresh.forEach(function (f) { freshIds[f.id] = true; });
            const kept = (Array.isArray(state.goalNews) ? state.goalNews : []).filter(function (n) { return n && n.day === day && n.id && !freshIds[n.id]; });
            res.fresh.forEach(function (f) { kept.unshift({ id: f.id, title: f.title, at: f.at, day: day }); });
            state.goalNews = kept.slice(0, 5);
            save();
            const names = res.fresh.map(function (f) { return f.title; }).join(', ');
            try { flashStatus('New goal: ' + names); } catch (e) { /* panel not ready */ }
            try { notify('Rewards Automator', 'New goal detected: ' + names); } catch (e) { /* optional */ }
            return res.fresh;
        } finally {
            goalWatchBusy = false;
        }
    }
    // Claim balance check: a claim counts as verified only when the balance
    // really went up; the delta is compared with the pending points when known.
    function claimBalanceCheck(before, after, pendingPoints, claimableDropped) {
        const b = before != null && Number.isFinite(Number(before)) ? Number(before) : null;
        const a = after != null && Number.isFinite(Number(after)) ? Number(after) : null;
        const exp = pendingPoints != null && Number(pendingPoints) > 0 ? Number(pendingPoints) : null;
        if (b == null || a == null) return { ok: false, verified: false, delta: null, expected: exp, exact: false, text: 'balance not read' };
        const delta = a - b;
        if (delta > 0) {
            const exact = exp != null && delta === exp;
            // 2.54.0: verified only when the rise matches the pending points, or
            // covers them and the claimable counter went down. Any other rise
            // (a search, another activity) is not proof of this claim.
            const covered = exp != null && delta >= exp && claimableDropped === true;
            const verified = exact || covered;
            let text = 'balance +' + fmtPts(delta);
            if (exp == null) text += ' · pending unknown';
            else if (exact) text += ' · matches ' + fmtPts(exp) + ' pending';
            else if (verified) text += ' · covers ' + fmtPts(exp) + ' pending';
            else text += ' · ' + fmtPts(exp) + ' was pending, does not match';
            return { ok: true, verified: verified, delta: delta, expected: exp, exact: exact, text: text };
        }
        return { ok: false, verified: false, delta: delta, expected: exp, exact: false, text: delta === 0 ? 'balance unchanged' : 'balance ' + fmtPts(delta) };
    }
    // Goals shown in the panel: every goal read from the page plus the Daily set
    // progress the counters know, without duplicates. 2.58.0: all the goals,
    // including the streaks, the stamp bonus and the streak bonus.
    function goalsForDisplay(st) {
        const list = Array.isArray(st && st.goals) ? st.goals.map(function (g) { const o = { id: g.id, title: g.title, points: g.points != null ? g.points : null, progress: g.progress ? { done: g.progress.done, max: g.progress.max } : null, status: g.status || 'pending', group: g.group || '' }; if (g.offerId) o.offerId = String(g.offerId); if (g.unlockNote) o.unlockNote = String(g.unlockNote); return o; }) : [];
        const has = function (id) { return list.some(function (g) { return g.id === id; }); };
        const hasTitle = function (title) { const t = String(title || '').toLowerCase(); return list.some(function (g) { return String(g.title || '').toLowerCase() === t; }); };
        const done = st && st.dailySetDone != null ? Number(st.dailySetDone) : (st && st.dailySet != null ? Number(st.dailySet) : null);
        const max = st && st.dailySetMax != null ? Number(st.dailySetMax) : null;
        if (max && max >= 2) {
            const hit = list.find(function (g) { return g.id === 'daily-set'; });
            if (hit) { hit.progress = { done: done || 0, max: max }; if (hit.status !== 'claim') hit.status = (done || 0) >= max ? 'done' : 'pending'; }
            else list.unshift({ id: 'daily-set', title: 'Daily set', points: null, progress: { done: done || 0, max: max }, status: (done || 0) >= max ? 'done' : 'pending', group: '' });
        }
        // 2.46.0: More activities and punch cards from the live API list.
        const bmax = st && st.bonusMax != null ? Number(st.bonusMax) : 0;
        if (bmax >= 1) {
            const bdone = Math.max(0, Math.min(bmax, st.bonusDone != null ? Number(st.bonusDone) : 0));
            const hitB = list.find(function (g) { return g.id === 'more-activities'; });
            const bStatus = bdone >= bmax ? 'done' : 'pending';
            if (hitB) { hitB.progress = { done: bdone, max: bmax }; if (hitB.status !== 'claim') hitB.status = bStatus; }
            else list.push({ id: 'more-activities', title: 'More activities', points: null, progress: { done: bdone, max: bmax }, status: bStatus, group: '' });
        }
        const pmax = st && st.punchMax != null ? Number(st.punchMax) : 0;
        if (pmax >= 1) {
            const pdone = Math.max(0, Math.min(pmax, st.punchDone != null ? Number(st.punchDone) : 0));
            const hitP = list.find(function (g) { return g.id === 'punch-cards'; });
            const pStatus = pdone >= pmax ? 'done' : 'pending';
            if (hitP) { hitP.progress = { done: pdone, max: pmax }; if (hitP.status !== 'claim') hitP.status = pStatus; }
            else list.push({ id: 'punch-cards', title: 'Punch cards', points: null, progress: { done: pdone, max: pmax }, status: pStatus, group: '' });
        }
        // 2.59.0: Explore on Bing cards from the flyout when the page has no
        // goal card for them (Bing pages). The flyout knows the lock state.
        // 2.60.0: the /earn card text does not say "Unlocks tomorrow", so the
        // flyout lock state also fixes a page goal with the same title.
        const exCards = Array.isArray(st && st.exploreCards) && st.exploreCards.length ? st.exploreCards : (st && st.exploreReport && Array.isArray(st.exploreReport.cards) ? st.exploreReport.cards : []);
        exCards.forEach(function (c) {
            if (!c || !c.title) return;
            const t = String(c.title).toLowerCase();
            const hit = list.find(function (g) { return String(g.title || '').toLowerCase() === t; });
            if (hit) {
                if (c.complete) hit.status = 'done';
                else if (c.unlocked === false && hit.status !== 'done') hit.status = 'locked';
                // 2.84.0: the flyout says when the next cards open.
                if (hit.status === 'locked' && c.unlocked === false && !hit.unlockNote && c.unlockNote) hit.unlockNote = String(c.unlockNote);
                return;
            }
            const id = 'explore-' + String(c.offerId || c.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
            if (has(id)) return;
            const status = c.complete ? 'done' : (c.unlocked === false ? 'locked' : 'pending');
            const goal = { id: id, title: c.title, points: Number(c.points) > 0 ? Number(c.points) : null, progress: null, status: status, group: 'Explore on Bing' };
            if (status === 'locked' && c.unlockNote) goal.unlockNote = String(c.unlockNote);
            list.push(goal);
        });
        // 2.62.0: the Keep earning cards from the flyout (Bing pages have no
        // goal cards for them). A page goal with the same title and points
        // wins, so nothing shows twice on /earn.
        const moreOffers = Array.isArray(st && st.moreOffers) ? st.moreOffers : [];
        moreOffers.forEach(function (o) {
            if (!o || !o.offerId || !o.title) return;
            const t = String(o.title).toLowerCase();
            const pts = Number(o.points) || 0;
            const hit = list.find(function (g) { return String(g.title || '').toLowerCase() === t && (g.points == null || Number(g.points) === pts); });
            if (hit) { if (o.complete) hit.status = 'done'; return; }
            const id = 'more-' + String(o.offerId).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
            if (has(id)) return;
            list.push({ id: id, title: o.title, points: pts > 0 ? pts : null, progress: null, status: o.complete ? 'done' : 'pending', group: 'Keep earning' });
        });
        // 2.63.0: the read-to-earn task from the app channel (dapi).
        if (st && st.dapi && st.dapi.read && Number(st.dapi.read.max) > 0 && !has('dapi-read') && !hasTitle('Read to earn')) {
            const rd = Number(st.dapi.read.done) || 0;
            const rm = Number(st.dapi.read.max) || 0;
            list.push({ id: 'dapi-read', title: 'Read to earn', points: rm, progress: { done: rd, max: rm }, status: rd >= rm ? 'done' : 'pending', group: 'Keep earning' });
        }
        // 2.58.0: streak goals from the RSC streaks (or the flyout check-in
        // partners when the page has no streaks payload). A page card with the
        // same title wins, so nothing shows twice.
        const streaks = Array.isArray(st && st.streaks) ? st.streaks : [];
        const streakNames = { bing: 'Bing Search Streak', dailyset: 'Daily Set Streak', daily_set: 'Daily Set Streak', dset: 'Daily Set Streak', bingapp: 'Bing App Streak', app: 'Bing App Streak', sapphire: 'Bing App Streak', edge: 'Edge Browsing Streak', visualsearch: 'Visual Search Streak', visual: 'Visual Search Streak', outlook: 'Outlook Streak', ntp: 'New Tab Streak' };
        const addStreak = function (key, title, doneDays, totalDays, doneToday, enabled, prize) {
            const id = 'streak-' + key;
            if (has(id)) return;
            const maxD = Number(totalDays) || 0;
            const doneD = Math.max(0, Math.min(maxD || 999, Number(doneDays) || 0));
            const status = enabled === false ? 'off' : (doneToday ? 'done' : 'pending');
            const hit = list.find(function (g) { return String(g.title || '').toLowerCase() === String(title || '').toLowerCase(); });
            if (hit) {
                // 2.60.0: a page card with no day count ("How to activate")
                // gets the progress and the prize from the streak data.
                if (!hit.progress && maxD > 0) hit.progress = { done: doneD, max: maxD };
                // 2.67.0: the /earn card shows the next step points (5, 30);
                // the goal prize is the last step (100, 120). The prize wins
                // when it is bigger.
                if (prize > 0 && (hit.points == null || Number(hit.points) < prize)) hit.points = prize;
                // 2.67.0: a streak that is turned off shows as off, not pending.
                if (status === 'off' && hit.status !== 'done') hit.status = 'off';
                if (hit.status === 'pending' && status === 'done') hit.status = 'done';
                return;
            }
            const goal = { id: id, title: title, points: prize > 0 ? prize : null, progress: maxD > 0 ? { done: doneD, max: maxD } : null, status: status, group: 'Streaks' };
            // 2.67.0: keep the Streaks group together on /earn: a new streak
            // goes after the last Streaks goal, not at the end of the list.
            let at = -1;
            for (let i = list.length - 1; i >= 0; i -= 1) { if (list[i].group === 'Streaks') { at = i; break; } }
            if (at >= 0) list.splice(at + 1, 0, goal); else list.push(goal);
        };
        if (streaks.length) {
            streaks.forEach(function (s) {
                if (!s || !s.partner) return;
                const key = String(s.partner).toLowerCase();
                const title = streakNames[key] || (key.charAt(0).toUpperCase() + key.slice(1) + ' Streak');
                const pts = Array.isArray(s.dailyPoints) && s.dailyPoints.length ? Number(s.dailyPoints[s.dailyPoints.length - 1]) : 0;
                addStreak(key, title, s.completedDays, s.totalDays, s.isCurrentDayCompleted === true, s.isEnabled !== false, pts);
            });
        } else if (Array.isArray(st && st.checkIn)) {
            st.checkIn.forEach(function (p) {
                if (!p || !p.key) return;
                // 2.85.0: skip the partners that are not offered for this
                // account (Outlook, Visual Search), like the RSC streaks do.
                if (p.offered === false) return;
                const key = String(p.key).toLowerCase();
                const title = streakNames[key] || String(p.label || key).replace(/\([^)]*\)/g, '').trim() || (key + ' streak');
                const step = Number(p.step) || 0;
                const days = p.done === true ? step : Math.max(0, step - 1);
                addStreak(key, title, days, p.total, p.done === true, p.enabled !== false, Number(p.prize) || 0);
            });
        }
        // 2.84.0: the Daily Set check-in partner can stay 0/3 for a while
        // even when the 3 Daily set cards are done. Say so on the goal row.
        if (done != null && max != null && max >= 2 && done >= max) {
            const dsGoal = list.find(function (g) { return String(g.title || '').toLowerCase() === 'daily set streak'; });
            if (dsGoal && dsGoal.status === 'pending') {
                dsGoal.note = 'cards done';
                dsGoal.noteTitle = 'The Daily set cards are done today. Microsoft marks the Daily Set check-in partner; it can stay 0/3 for a while.';
            }
        }
        if (st && st.stamps && Number(st.stamps.max) > 0 && !has('stamps')) {
            const sd = Number(st.stamps.done) || 0;
            const sm = Number(st.stamps.max) || 0;
            const sp = Number(st.stamps.points) || null;
            const hitS = list.find(function (g) { return String(g.title || '').toLowerCase() === 'stamp bonus'; });
            if (hitS) {
                // 2.67.0: the /earn card has no points; the flyout stamps do.
                if (hitS.points == null && sp) hitS.points = sp;
                if (!hitS.progress) hitS.progress = { done: sd, max: sm };
                if (hitS.status === 'pending' && sd >= sm) hitS.status = 'done';
            } else {
                list.push({ id: 'stamps', title: 'Stamp bonus', points: sp, progress: { done: sd, max: sm }, status: sd >= sm ? 'done' : 'pending', group: 'Streaks' });
            }
        }
        if (st && st.streakBonus && Number(st.streakBonus.total) > 0 && !has('streak-bonus') && !hasTitle('Streak bonus')) {
            const bd = Number(st.streakBonus.done) || 0;
            const bt = Number(st.streakBonus.total) || 0;
            const bonusGoal = { id: 'streak-bonus', title: 'Streak bonus', points: Number(st.streakBonus.points) || null, progress: { done: bd, max: bt }, status: bd >= bt ? 'done' : 'pending', group: 'Streaks' };
            let at = -1;
            for (let i = list.length - 1; i >= 0; i -= 1) { if (list[i].group === 'Streaks') { at = i; break; } }
            if (at >= 0) list.splice(at + 1, 0, bonusGoal); else list.push(bonusGoal);
        }
        // 2.62.0: the Level up tasks from level_info (the hva_* fields). A
        // page goal with the same title gets the progress filled.
        const levelTasks = Array.isArray(st && st.levelTasks) ? st.levelTasks : [];
        levelTasks.forEach(function (t) {
            if (!t || !t.key || !t.title) return;
            const id = 'level-' + String(t.key).toLowerCase().replace(/[^a-z0-9]+/g, '-');
            if (has(id)) return;
            const title = String(t.title).toLowerCase();
            const hit = list.find(function (g) { return String(g.title || '').toLowerCase() === title; });
            if (hit) {
                if (!hit.progress && Number(t.max) > 0) hit.progress = { done: Number(t.done) || 0, max: Number(t.max) };
                if (t.complete && hit.status !== 'done') hit.status = 'done';
                return;
            }
            list.push({ id: id, title: t.title, points: null, progress: Number(t.max) > 0 ? { done: Number(t.done) || 0, max: Number(t.max) } : null, status: t.complete ? 'done' : 'pending', group: 'Level up' });
        });
        // 2.66.0: the monthly bonuses from level_info: the level bonus and the
        // default search engine bonus. A page goal with the same title wins.
        const mb = st && st.monthlyBonuses ? st.monthlyBonuses : null;
        const addBonus = function (id, title, points, done) {
            if (!(points > 0)) return;
            const hit = list.find(function (g) { return String(g.title || '').toLowerCase() === title.toLowerCase(); });
            if (hit) {
                if (hit.points == null) hit.points = points;
                if (done && hit.status !== 'done') hit.status = 'done';
                return;
            }
            if (has(id)) return;
            const goal = { id: id, title: title, points: points, progress: null, status: done ? 'done' : 'pending', group: 'Level up' };
            let at = -1;
            for (let i = list.length - 1; i >= 0; i -= 1) { if (list[i].group === 'Level up') { at = i; break; } }
            if (at >= 0) list.splice(at + 1, 0, goal); else list.push(goal);
        };
        if (mb && mb.level) addBonus('level-bonus', 'Level bonus', Number(mb.level.points) || 0, mb.level.done === true);
        if (mb && mb.dse) addBonus('dse-bonus', 'Default search engine bonus', Number(mb.dse.points) || 0, mb.dse.done === true);
        // 2.60.0: the 2026 Star bonus (monthly, up to 3500 pts for Gold).
        // 2.66.0: fall back to the level_info fields when the flyout card is
        // missing.
        // 2.68.0: the month's Star bonus is final when level_info says
        // COMPLETE (the dashboard shows "Earned last month: 50/3,500"), so
        // the goal is done even when the progress is under the max.
        const starDone = !!(mb && mb.star && mb.star.done === true);
        const star = st && st.starBonus && Number(st.starBonus.max) > 0 ? st.starBonus : (mb && mb.star && Number(mb.star.points) > 0 ? { done: Number(mb.star.progress) || 0, max: Number(mb.star.points) || 0, text: '' } : null);
        if (star && !has('star-bonus') && !hasTitle('Star bonus')) {
            const sd = Number(star.done) || 0;
            const sm = Number(star.max) || 0;
            const starGoal = { id: 'star-bonus', title: 'Star bonus', points: sm, progress: { done: sd, max: sm }, status: (sd >= sm || starDone) ? 'done' : 'pending', group: 'Level up' };
            let at = -1;
            for (let i = list.length - 1; i >= 0; i -= 1) { if (list[i].group === 'Level up') { at = i; break; } }
            if (at >= 0) list.splice(at + 1, 0, starGoal); else list.push(starGoal);
        } else if (starDone) {
            const hitStar = list.find(function (g) { return String(g.title || '').toLowerCase() === 'star bonus'; });
            if (hitStar && hitStar.status !== 'done') hitStar.status = 'done';
        }
        // 2.68.0: the level-up activities done this month, the same count the
        // /earn header shows ("Level up activities 6/2").
        // 2.71.0: it joins the other Level up goals instead of the end of the
        // list, so the panel shows one Level up group (no second header after
        // Keep earning).
        if (mb && mb.actions && Number(mb.actions.need) > 0 && !has('level-actions') && !hasTitle('Level up activities')) {
            const ad = Number(mb.actions.done) || 0;
            const an = Number(mb.actions.need) || 0;
            const actGoal = { id: 'level-actions', title: 'Level up activities', points: null, progress: { done: ad, max: an }, status: ad >= an ? 'done' : 'pending', group: 'Level up' };
            let at = -1;
            for (let i = list.length - 1; i >= 0; i -= 1) { if (list[i].group === 'Level up') { at = i; break; } }
            if (at >= 0) list.splice(at + 1, 0, actGoal); else list.push(actGoal);
        }
        // 2.75.0: a quest that is waiting for its next look (no step open
        // now, the steps unlock 24 hours after the step before) shows as
        // waiting, with the time of the next look. st.punchWait holds only
        // the waits still in the future (punchWaitNow).
        const pw = st && st.punchWait && typeof st.punchWait === 'object' ? st.punchWait : null;
        if (pw) {
            list.forEach(function (g) {
                if (!g.offerId || g.status !== 'pending') return;
                const at = Number(pw[g.offerId]) || 0;
                if (at > 0) { g.status = 'waiting'; g.waitAt = at; }
            });
        }
        // 2.76.0: the next step of each quest, from the last quest page read
        // (st.questSteps = questStepsNow()). The row shows "next: <step>".
        const qs = st && st.questSteps && typeof st.questSteps === 'object' ? st.questSteps : null;
        if (qs) {
            list.forEach(function (g) {
                if (!g.offerId) return;
                const info = qs[g.offerId];
                if (!info) return;
                if (info.next) g.nextStep = String(info.next).slice(0, 80);
                g.stepCounts = { done: Number(info.done) || 0, open: Number(info.open) || 0, locked: Number(info.locked) || 0 };
            });
        }
        // 2.73.0: one group order on every page. The flyout on Bing pages
        // lists Explore on Bing, Keep earning, Streaks and Level up in a
        // different order than the /earn page, so the panel showed the same
        // goals in a different order on each page. The list now always reads
        // Daily set, Streaks, Explore on Bing, Level up, Quests, Keep earning,
        // Microsoft, and any other group last. The sort is stable, so the
        // goals inside a group keep their order.
        const groupOrder = ['', 'Streaks', 'Explore on Bing', 'Level up', 'Quests', 'Keep earning', 'Microsoft'];
        const groupRank = function (g) { const at = groupOrder.indexOf(String((g && g.group) || '')); return at < 0 ? groupOrder.length : at; };
        list.sort(function (a, b) { return groupRank(a) - groupRank(b); });
        return list;
    }
    // Today's plan: what is left today, computed only from live numbers.
    function planActions(st) {
        if (!st) return null;
        const out = { searches: null, dailySet: null, claim: null, pointsLeft: null, steps: [] };
        const left = searchesLeft(st);
        if (left != null && left > 0) out.searches = left;
        // 2.53.0: real search points left today (65 of 200 -> 135 pts left).
        const ptsLeft = searchPointsLeft(st);
        if (ptsLeft != null) out.pointsLeft = ptsLeft;
        const dsd = st.dailySetDone != null ? Number(st.dailySetDone) : (st.dailySet != null ? Number(st.dailySet) : null);
        if (st.dailySetMax != null && dsd != null) out.dailySet = Math.max(0, Number(st.dailySetMax) - dsd);
        if (st.claimable != null && Number(st.claimable) > 0) out.claim = Number(st.claimable);
        if (out.pointsLeft != null && out.pointsLeft > 0) out.steps.push(fmtPts(out.pointsLeft) + ' pts left');
        if (out.searches) out.steps.push(out.searches + (out.searches === 1 ? ' search' : ' searches'));
        if (out.dailySet) out.steps.push(out.dailySet + ' daily set ' + (out.dailySet === 1 ? 'card' : 'cards'));
        const bopen = st.bonusOpen != null ? Number(st.bonusOpen) : 0;
        if (bopen > 0) out.steps.push(bopen + ' more ' + (bopen === 1 ? 'activity' : 'activities'));
        const popen = st.punchOpen != null ? Number(st.punchOpen) : 0;
        if (popen > 0) out.steps.push(popen + ' punch ' + (popen === 1 ? 'card' : 'cards'));
        // 2.60.0: the open Explore on Bing cards are part of today's plan.
        const exOpen = Array.isArray(st.exploreCards) ? st.exploreCards.filter(function (c) { return c && !c.complete && c.unlocked !== false; }).length : 0;
        if (exOpen > 0) out.steps.push(exOpen + ' explore ' + (exOpen === 1 ? 'card' : 'cards'));
        // 2.62.0: the open Keep earning cards are part of today's plan.
        const moreOpen = Array.isArray(st.moreOffers) ? st.moreOffers.filter(function (o) { return o && !o.complete; }).length : 0;
        if (moreOpen > 0) out.steps.push(moreOpen + ' keep earning ' + (moreOpen === 1 ? 'card' : 'cards'));
        if (out.claim) out.steps.push('claim ' + fmtPts(out.claim) + ' pts');
        const pend = goalsForDisplay(st).filter(function (g) { return g.status === 'pending' && g.id !== 'daily-set' && g.id !== 'more-activities' && g.id !== 'punch-cards' && !g.group; });
        if (pend.length) out.steps.push(pend.slice(0, 3).map(function (g) { return g.title; }).join(', '));
        if (st.signedIn === false) out.text = '';
        else if (out.steps.length) out.text = out.steps.join(' · ');
        else if (st.points == null) out.text = 'reading live numbers…';
        else out.text = 'all done for today';
        return out;
    }
    // 2.96.0: how many points each task of the today plan still gives today,
    // from live numbers only. A task with no live points is null.
    function todayPlanPoints(st) {
        const s = st || {};
        const out = { searches: null, dailySet: null, bonus: null, punch: null, explore: null, keep: null, claim: null, read: null };
        const sum = function (list, keepFn) {
            let total = 0;
            let known = false;
            (Array.isArray(list) ? list : []).forEach(function (o) {
                if (!o || !keepFn(o)) return;
                const pts = Number(o.points);
                if (Number.isFinite(pts) && pts > 0) { total += pts; known = true; }
            });
            return known ? Math.round(total) : null;
        };
        const sp = searchPointsLeft(s);
        if (sp != null && Number.isFinite(Number(sp)) && Number(sp) > 0) out.searches = Math.round(Number(sp));
        if (s.dailySetPointsLeft != null && Number.isFinite(Number(s.dailySetPointsLeft))) {
            if (Number(s.dailySetPointsLeft) > 0) out.dailySet = Math.round(Number(s.dailySetPointsLeft));
        } else if (Array.isArray(s.dailySetCards)) {
            out.dailySet = sum(s.dailySetCards, function (c) { return !c.done; });
        }
        out.bonus = sum(s.bonusOffers, function (o) { return !o.complete && (typeof bonusOfferBase !== 'function' || bonusOfferBase(o)); });
        out.punch = sum(s.punchCards, function (c) { return !c.complete && !c.locked; });
        out.explore = sum(s.exploreCards, function (c) { return !c.complete && c.unlocked !== false; });
        out.keep = sum(s.moreOffers, function (o) { return !o.complete; });
        if (s.claimable != null && Number.isFinite(Number(s.claimable)) && Number(s.claimable) > 0) out.claim = Math.round(Number(s.claimable));
        if (s.dapi && s.dapi.read && Number(s.dapi.read.max) > 0) {
            const left = Math.max(0, Number(s.dapi.read.max) - (Number(s.dapi.read.done) || 0));
            if (Number.isFinite(left) && left > 0) out.read = Math.round(left);
        }
        return out;
    }
    // 2.96.0: the today plan reads biggest points first. Tasks with no live
    // points keep their order after the ones with points.
    function planByPoints(items) {
        return (Array.isArray(items) ? items : []).map(function (it, i) { return { it: it, i: i }; }).sort(function (a, b) {
            const pa = a.it && Number(a.it.pts) > 0 ? Number(a.it.pts) : -1;
            const pb = b.it && Number(b.it.pts) > 0 ? Number(b.it.pts) : -1;
            return pb - pa || a.i - b.i;
        }).map(function (x) { return x.it; });
    }
    // 2.92.0: the Simple today plan: what is left to do today and how much is
    // left for the goal. Built from live numbers only. goalInfo is the goal
    // math from paintGoal (missing, days, pace, percent, reached, coupon,
    // reachedWithCoupon) or null when there is no goal.
    // 2.96.0: every task shows how many points it gives (+190 pts) and the
    // list reads biggest points first. Read to earn joins the plan too.
    function todayPlan(st, goalInfo) {
        const s = st || {};
        const out = { items: [], left: 0, goal: null, ready: false, text: '' };
        if (s.signedIn === false) return out;
        out.ready = s.points != null || Number(s.at) > 0;
        const pts = todayPlanPoints(s);
        const add = function (key, text, n) {
            const p = n != null && Number.isFinite(Number(n)) && Number(n) > 0 ? Math.round(Number(n)) : null;
            out.items.push({ key: key, text: text, pts: p, ptsText: p != null ? '+' + fmtPts(p) + ' pts' : '' });
        };
        const left = searchesLeft(s);
        if (left != null && left > 0) add('searches', left + (left === 1 ? ' search' : ' searches'), pts.searches);
        const dsd = s.dailySetDone != null ? Number(s.dailySetDone) : (s.dailySet != null ? Number(s.dailySet) : null);
        if (s.dailySetMax != null && dsd != null) {
            const n = Math.max(0, Number(s.dailySetMax) - dsd);
            if (n > 0) add('dailySet', n + ' daily set ' + (n === 1 ? 'card' : 'cards'), pts.dailySet);
        }
        const bopen = s.bonusOpen != null ? Number(s.bonusOpen) : 0;
        if (bopen > 0) add('bonus', bopen + ' more ' + (bopen === 1 ? 'activity' : 'activities'), pts.bonus);
        const popen = s.punchOpen != null ? Number(s.punchOpen) : 0;
        if (popen > 0) add('punch', popen + ' punch ' + (popen === 1 ? 'card' : 'cards'), pts.punch);
        const exOpen = Array.isArray(s.exploreCards) ? s.exploreCards.filter(function (c) { return c && !c.complete && c.unlocked !== false; }).length : 0;
        if (exOpen > 0) add('explore', exOpen + ' explore ' + (exOpen === 1 ? 'card' : 'cards'), pts.explore);
        const moreOpen = Array.isArray(s.moreOffers) ? s.moreOffers.filter(function (o) { return o && !o.complete; }).length : 0;
        if (moreOpen > 0) add('keep', moreOpen + ' keep earning ' + (moreOpen === 1 ? 'card' : 'cards'), pts.keep);
        if (s.claimable != null && Number(s.claimable) > 0) add('claim', 'claim points', pts.claim);
        if (pts.read != null) add('read', 'read to earn', pts.read);
        const pend = goalsForDisplay(s).filter(function (g) { return g.status === 'pending' && g.id !== 'daily-set' && g.id !== 'more-activities' && g.id !== 'punch-cards' && !g.group; });
        pend.sort(function (a, b) { return (Number(b.points) > 0 ? Number(b.points) : -1) - (Number(a.points) > 0 ? Number(a.points) : -1); });
        pend.slice(0, 4).forEach(function (g) { add('goal-' + g.id, g.title, g.points); });
        out.items = planByPoints(out.items);
        out.left = out.items.length;
        if (goalInfo && goalInfo.name) {
            if (goalInfo.reached) out.goal = { kind: 'reached', text: 'Goal reached', sub: 'you can redeem it now' };
            else if (goalInfo.reachedWithCoupon) out.goal = { kind: 'coupon', text: fmtPts(goalInfo.missing) + ' pts to go', sub: 'ready with your ' + fmtPts(goalInfo.coupon) + ' pts coupon' };
            else {
                const bits = [];
                if (goalInfo.days != null) bits.push('~' + goalInfo.days + (goalInfo.days === 1 ? ' day' : ' days') + (goalInfo.pace ? ' at ' + fmtPts(goalInfo.pace) + '/day' : ''));
                else if (goalInfo.percent != null) bits.push(goalInfo.percent + '%');
                if (goalInfo.coupon > 0) bits.push(fmtPts(goalInfo.coupon) + ' pts coupon');
                out.goal = { kind: 'open', text: fmtPts(goalInfo.missing) + ' pts to go', sub: bits.join(' · ') };
            }
        }
        out.text = out.items.length ? out.items.map(function (it) { return it.text + (it.pts != null ? ' ' + it.ptsText : ''); }).join(' · ') : (out.ready ? 'all done for today' : '');
        return out;
    }
    // 3.0.7: the extra ways to earn points that the Today plan does not list:
    // the streak partners, the level-up tasks, the monthly bonuses, the Bing
    // app check-in, Read to earn and the ready-to-claim points.
    // 3.0.8: the stamp bonus and the streak bonus, a progress bar on the rows
    // that have one, and a do-now button on the rows the script can do right
    // away (claim now, check in, read now, run now).
    const EARN_STREAK_LABELS = { bing: 'Bing search streak', dset: 'Daily set streak', dailyset: 'Daily set streak', daily_set: 'Daily set streak', sapphire: 'Bing app streak', bingapp: 'Bing app streak', app: 'Bing app streak', edge: 'Edge streak', visualsearch: 'Visual search streak', visual: 'Visual search streak', outlook: 'Outlook streak', ntp: 'New tab streak' };
    const EARN_LEVEL_LABELS = { dailyset: 'Daily set 7 days', dailystreaks_bing: 'Bing search 7 days', dailystreaks_mobile: 'Bing app check-in 7 days', dse: 'Bing as default search 14 days', gamepass: 'Xbox Game Pass', mastercard: 'Xbox Mastercard' };
    const EARN_ACT_LABELS = { claim: 'claim now', checkin: 'check in', read: 'read now', run: 'run now', search: 'search now', keep: 'claim now' };
    function earnWays(st) {
        const s = st || {};
        const out = [];
        const add = function (key, label, text, done, pts, hint, pct, act) {
            const p = Number(pts);
            const pc = Number(pct);
            out.push({ key: key, label: label, text: text, done: !!done, pts: Number.isFinite(p) && p > 0 ? Math.round(p) : null, hint: hint || '', pct: pct != null && Number.isFinite(pc) ? Math.max(0, Math.min(100, Math.round(pc))) : null, act: act || '' });
        };
        (Array.isArray(s.checkIn) ? s.checkIn : []).forEach(function (p) {
            if (!p || !p.key || p.offered === false) return;
            const key = String(p.key).toLowerCase();
            const total = Number(p.total) || 0;
            if (!(total > 0)) return;
            const step = Number(p.step) || 0;
            const days = p.done === true ? step : Math.max(0, step - 1);
            const label = EARN_STREAK_LABELS[key] || String(p.label || key).replace(/([^)]*)/g, '').trim() || (key + ' streak');
            add('streak-' + key, label, days + '/' + total + ' days', p.done === true, p.prize, 'Do it every day to keep the streak', days * 100 / total, 'run');
        });
        if (s.stamps && Number(s.stamps.max) > 0) {
            const sd = Number(s.stamps.done) || 0;
            const sm = Number(s.stamps.max) || 0;
            add('stamp', 'Stamp bonus', sd + '/' + sm, sd >= sm, s.stamps.points, 'Search every day to fill the stamp card', sd * 100 / sm, 'run');
        }
        if (s.streakBonus && Number(s.streakBonus.total) > 0) {
            const bd = Number(s.streakBonus.done) || 0;
            const bt = Number(s.streakBonus.total) || 0;
            add('streakbonus', 'Streak bonus', bd + '/' + bt, bd >= bt, s.streakBonus.points, String(s.streakBonus.text || 'Search every day to keep the streak bonus'), bd * 100 / bt, 'run');
        }
        (Array.isArray(s.levelTasks) ? s.levelTasks : []).forEach(function (t) {
            if (!t || !t.key) return;
            const max = Number(t.max) || 0;
            if (!(max > 0)) return;
            const label = EARN_LEVEL_LABELS[String(t.key).toLowerCase()] || String(t.title || t.key);
            add('level-' + t.key, label, (Number(t.done) || 0) + '/' + max, t.complete === true, null, String(t.title || ''), (Number(t.done) || 0) * 100 / max, '');
        });
        const mb = s.monthlyBonuses || null;
        if (mb && mb.level && Number(mb.level.points) > 0) add('month-level', 'Monthly level bonus', mb.level.done ? 'done' : 'open', mb.level.done === true, mb.level.points, 'Earn 750 points in the month', null, '');
        if (mb && mb.dse && Number(mb.dse.points) > 0) add('month-dse', 'Default search bonus', mb.dse.done ? 'done' : 'open', mb.dse.done === true, mb.dse.points, 'Set Bing as your default search engine', null, '');
        if (mb && mb.star && Number(mb.star.points) > 0) {
            const sd = Number(mb.star.progress) || 0;
            const sm = Number(mb.star.points) || 0;
            add('month-star', 'Star bonus', fmtPts(sd) + '/' + fmtPts(sm), mb.star.done === true || sd >= sm, sm, 'Search and earn points all month', sd * 100 / sm, '');
        }
        if (s.dapi && s.dapi.ok) {
            if (s.dapi.checkIn != null) add('app-checkin', 'Bing app check-in', s.dapi.checkIn ? 'done' : 'open', s.dapi.checkIn === true, null, 'Open the Bing app and check in', null, 'checkin');
            if (s.dapi.read && Number(s.dapi.read.max) > 0) {
                const rd = Number(s.dapi.read.done) || 0;
                const rm = Number(s.dapi.read.max) || 0;
                add('read', 'Read to earn', fmtPts(rd) + '/' + fmtPts(rm) + ' pts', rd >= rm, rm - rd > 0 ? rm - rd : null, 'Read articles in the Bing app', rd * 100 / rm, 'read');
            }
        }
        // 3.0.9: the daily searches, Explore on Bing, More activities, punch
        // cards and Keep earning cards join the list, each with its progress
        // and its do-now action.
        const sLeft = (typeof searchesLeft === 'function') ? searchesLeft(s) : null;
        const sPts = (typeof searchPointsLeft === 'function') ? searchPointsLeft(s) : null;
        if (sLeft != null && sPts != null) {
            const dMax = (Number(s.desktopMax) || 0) + (Number(s.mobileMax) || 0);
            const dDone = (Number(s.desktop) || 0) + (Number(s.mobile) || 0);
            add('searches', 'Daily searches', sLeft > 0 ? (sLeft + ' left') : 'done', sLeft === 0, sPts > 0 ? sPts : null, 'Search with Bing to earn points', dMax > 0 ? dDone * 100 / dMax : null, 'search');
        }
        const exList = Array.isArray(s.exploreCards) && s.exploreCards.length ? s.exploreCards : (s.exploreReport && Array.isArray(s.exploreReport.cards) ? s.exploreReport.cards : []);
        if (exList.length) {
            const exOpen = exList.filter(function (c) { return c && !c.complete && c.unlocked !== false; });
            const exPts = exOpen.reduce(function (a, c) { return a + (Number(c.points) || 0); }, 0);
            add('explore', 'Explore on Bing', exOpen.length ? (exOpen.length + ' left') : 'done', exOpen.length === 0, exPts > 0 ? exPts : null, 'Search the card topic on Bing', (exList.length - exOpen.length) * 100 / exList.length, 'run');
        }
        if (Number(s.bonusMax) > 0) {
            const bOpen = s.bonusOpen != null ? Number(s.bonusOpen) : Math.max(0, Number(s.bonusMax) - (Number(s.bonusDone) || 0));
            const bPts = (Array.isArray(s.bonusOffers) ? s.bonusOffers : []).filter(function (o) { return o && !o.complete; }).reduce(function (a, o) { return a + (Number(o.points) || 0); }, 0);
            add('more', 'More activities', bOpen > 0 ? (bOpen + ' left') : 'done', bOpen === 0, bPts > 0 ? bPts : null, 'Open the activity cards on Rewards', (Number(s.bonusDone) || 0) * 100 / Number(s.bonusMax), 'run');
        }
        if (Number(s.punchMax) > 0) {
            const pOpen = s.punchOpen != null ? Number(s.punchOpen) : Math.max(0, Number(s.punchMax) - (Number(s.punchDone) || 0));
            add('punch', 'Punch cards', pOpen > 0 ? (pOpen + ' left') : 'done', pOpen === 0, null, 'Finish the punch card steps', (Number(s.punchDone) || 0) * 100 / Number(s.punchMax), 'run');
        }
        if (Array.isArray(s.moreOffers) && s.moreOffers.length) {
            const kOpen = s.moreOffers.filter(function (o) { return o && !o.complete; });
            const kPts = kOpen.reduce(function (a, o) { return a + (Number(o.points) || 0); }, 0);
            add('keep', 'Keep earning', kOpen.length ? (kOpen.length + ' left') : 'done', kOpen.length === 0, kPts > 0 ? kPts : null, 'Claim the Keep earning cards', (s.moreOffers.length - kOpen.length) * 100 / s.moreOffers.length, 'keep');
        }
        if (s.claimable != null && Number(s.claimable) > 0) add('claim', 'Claim points', 'ready', false, s.claimable, 'Points ready to claim', null, 'claim');
        return out;
    }
    // 3.0.8: the do-now buttons on the More ways to earn card. In the app
    // window the command goes to the app; in the browser it runs right here.
    function earnDoNow(act) {
        const a = String(act || '');
        if (!a) return;
        if (APP_VIEWER) { appCommand(a === 'run' || a === 'search' ? 'start' : (a === 'keep' ? 'claim' : a)); return; }
        if (a === 'claim') { claimTriedAt = 0; try { maybeClaim(); } catch (e) { /* optional */ } return; }
        if (a === 'checkin' || a === 'read') { try { completeDapiOffers(true); } catch (e) { /* optional */ } return; }
        if (a === 'search') { try { if (typeof startRun === 'function') startRun(); } catch (e) { /* optional */ } return; }
        if (a === 'keep') { try { completeDapiOffers(true); } catch (e) { /* optional */ } try { if (typeof completeFlyoutMoreOffers === 'function') completeFlyoutMoreOffers(true); } catch (e) { /* optional */ } return; }
        if (a === 'run') { try { runDailyNow(); } catch (e) { /* optional */ } }
    }
    // 3.0.8: a do-now command from the app window reaches the hidden run
    // through the page store (the app sets ra_run_cmd_v1 with __raStoreSet).
    let runCmdSeen = 0;
    function runAppCommand() {
        if (typeof GM_getValue !== 'function') return;
        let raw = '';
        try { raw = String(GM_getValue('ra_run_cmd_v1', '') || ''); } catch (e) { return; }
        if (!raw) return;
        let o = null;
        try { o = JSON.parse(raw); } catch (e) { return; }
        if (!o || !o.cmd) return;
        const at = Number(o.at) || 0;
        if (at <= runCmdSeen) return;
        const cmd = String(o.cmd);
        if (cmd === 'claim') {
            if (!onRewardsHost()) return;
            runCmdSeen = at;
            claimTriedAt = 0;
            try { maybeClaim(); } catch (e) { /* optional */ }
            return;
        }
        runCmdSeen = at;
        if (cmd === 'checkin' || cmd === 'read') { try { completeDapiOffers(true); } catch (e) { /* optional */ } }
        else if (cmd === 'daily') { try { runDailyNow(); } catch (e) { /* optional */ } }
    }
    // 2.97.0: the Simple report card of the day: what the script did today,
    // the points earned and the time saved. Time saved is a rough estimate:
    // how long each task takes by hand (seconds per task).
    const SAVED_SEC = { searches: 20, dailySet: 45, explore: 30, keep: 30, bonus: 45, punch: 45, claim: 15, read: 30, app: 30, appBonus: 30, discovery: 30, protection: 15, other: 30 };
    function actKind(text) {
        const t = String(text || '');
        if (/^Searches:\s*\d+/i.test(t)) return 'searches';
        if (/^Daily set( done)?:/i.test(t)) return 'dailySet';
        if (/^Explore:/i.test(t)) return 'explore';
        if (/^Keep earning( done)?:/i.test(t)) return 'keep';
        if (/^More activity:/i.test(t)) return 'bonus';
        if (/^(Punch card|Quest|App quest):/i.test(t)) return 'punch';
        if (/^Claim$/i.test(t)) return 'claim';
        if (/^Read to earn$/i.test(t)) return 'read';
        if (/^App check-in$/i.test(t)) return 'app';
        if (/^App bonus done:/i.test(t)) return 'appBonus';
        if (/^Discovery$/i.test(t)) return 'discovery';
        if (/^Streak protection on$/i.test(t)) return 'protection';
        return 'other';
    }
    function savedTimeText(sec) {
        const s = Math.max(0, Math.round(Number(sec) || 0));
        if (s <= 0) return '';
        if (s < 60) return '~' + s + 's';
        const m = Math.round(s / 60);
        if (m < 60) return '~' + m + ' min';
        const h = Math.floor(m / 60);
        const r = m % 60;
        return '~' + h + ' h' + (r ? ' ' + r + ' min' : '');
    }
    // 2.99.0: the plain words for a task count, shared by the report card of
    // the day and the weekly report card.
    function actLabel(key, n) {
        const k = String(key || 'other');
        const c = Math.max(0, Number(n) || 0);
        if (k === 'searches') return c + (c === 1 ? ' search' : ' searches');
        if (k === 'dailySet') return c + (c === 1 ? ' daily set card' : ' daily set cards');
        if (k === 'explore') return c + (c === 1 ? ' explore card' : ' explore cards');
        if (k === 'keep') return c + (c === 1 ? ' keep earning card' : ' keep earning cards');
        if (k === 'bonus') return c + (c === 1 ? ' more activity' : ' more activities');
        if (k === 'punch') return c + (c === 1 ? ' punch card' : ' punch cards');
        if (k === 'claim') return c === 1 ? 'claim' : c + ' claims';
        if (k === 'read') return c === 1 ? 'read to earn' : c + ' read to earn';
        if (k === 'app') return c === 1 ? 'app check-in' : c + ' app check-ins';
        if (k === 'appBonus') return c === 1 ? 'app bonus' : c + ' app bonuses';
        if (k === 'discovery') return c === 1 ? 'discovery' : c + ' discoveries';
        if (k === 'protection') return c === 1 ? 'streak protection on' : c + ' streak protection';
        return c === 1 ? 'other task' : c + ' other tasks';
    }
    function dayReport(st, log, runs, claims, history, today) {
        const s = st || {};
        const out = { ready: false, items: [], actions: 0, pts: null, savedSec: 0, savedText: '', dateLabel: '', text: '' };
        if (s.signedIn === false) return out;
        const day = String(today || todayKey());
        const groups = {};
        const add = function (key, count, pts) {
            const g = groups[key] || (groups[key] = { key: key, count: 0, pts: 0, hasPts: false });
            g.count += Math.max(0, Number(count) || 0);
            const p = Number(pts);
            if (Number.isFinite(p) && p > 0) { g.pts += p; g.hasPts = true; }
        };
        let logPts = 0;
        (Array.isArray(log && log.items) ? log.items : []).forEach(function (it) {
            if (!it || it.kind === 'retry' || !it.text) return;
            const kind = actKind(it.text);
            let count = 1;
            if (kind === 'searches') {
                const m = /^Searches:\s*(\d+)/i.exec(String(it.text));
                count = m ? Math.max(1, Number(m[1])) : 1;
            }
            add(kind, count, it.pts);
            logPts += Number(it.pts) || 0;
        });
        const runToday = runs && runs[day] ? runs[day] : null;
        const runDone = runToday ? Math.max(0, Number(runToday.done) || 0) : 0;
        if (runDone > 0) {
            if (!groups.searches) add('searches', runDone, runToday.earned);
            else if (runDone > groups.searches.count) groups.searches.count = runDone;
        }
        const dsDone = s.dailySetDone != null ? Math.max(0, Number(s.dailySetDone) || 0) : 0;
        if (dsDone > 0) {
            if (!groups.dailySet) add('dailySet', dsDone, null);
            else if (dsDone > groups.dailySet.count) groups.dailySet.count = dsDone;
        }
        const claimToday = (Array.isArray(claims) ? claims : []).filter(function (c) {
            if (!c || c.ok === false || !c.at) return false;
            const d = new Date(Number(c.at));
            if (isNaN(d.getTime())) return false;
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') === day;
        });
        if (claimToday.length) {
            const cpts = claimToday.reduce(function (n, c) { return n + (Number(c.points) || 0); }, 0);
            if (!groups.claim) add('claim', claimToday.length, cpts);
            else if (claimToday.length > groups.claim.count) {
                groups.claim.count = claimToday.length;
                if (!groups.claim.hasPts && cpts > 0) { groups.claim.pts = cpts; groups.claim.hasPts = true; }
            }
        }
        const order = ['searches', 'dailySet', 'explore', 'keep', 'bonus', 'punch', 'claim', 'read', 'app', 'appBonus', 'discovery', 'protection', 'other'];
        let actions = 0;
        let savedSec = 0;
        order.forEach(function (key) {
            const g = groups[key];
            if (!g || g.count <= 0) return;
            const pts = g.hasPts && g.pts > 0 ? Math.round(g.pts) : null;
            out.items.push({ key: key, text: actLabel(key, g.count), count: g.count, pts: pts, ptsText: pts != null ? '+' + fmtPts(pts) + ' pts' : '' });
            actions += g.count;
            savedSec += g.count * (SAVED_SEC[key] || 30);
        });
        out.items = planByPoints(out.items);
        out.actions = actions;
        out.savedSec = savedSec;
        out.savedText = savedTimeText(savedSec);
        const live = s.today != null && Number.isFinite(Number(s.today)) ? Number(s.today) : null;
        if (live != null && live > 0) out.pts = Math.round(live);
        else if (logPts > 0) out.pts = Math.round(logPts);
        else { const hist = dayEarned(history, day); if (hist > 0) out.pts = Math.round(hist); }
        const d = new Date(day + 'T12:00:00');
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        out.dateLabel = isNaN(d.getTime()) ? '' : months[d.getMonth()] + ' ' + d.getDate();
        out.ready = out.items.length > 0 || out.pts != null;
        const bits = [];
        if (out.actions > 0) bits.push(out.actions + (out.actions === 1 ? ' task done' : ' tasks done'));
        if (out.pts != null) bits.push('+' + fmtPts(out.pts) + ' pts earned today');
        if (out.savedText) bits.push(out.savedText + ' saved');
        out.text = bits.join(' · ');
        return out;
    }
    // 2.98.0: the report of the day as plain text for the copy button.
    function reportText(rep) {
        const r = rep || {};
        const lines = ["Today's report" + (r.dateLabel ? ' · ' + r.dateLabel : '')];
        if (r.text) lines.push(r.text);
        const items = Array.isArray(r.items) ? r.items : [];
        const rows = [];
        items.forEach(function (it) {
            if (!it || !it.text) return;
            rows.push(it.ptsText ? it.text + ' ' + it.ptsText : it.text);
        });
        if (rows.length) { lines.push(''); lines.push.apply(lines, rows); }
        return lines.join('\n');
    }
    // 2.99.0: the weekly report card: the last 7 days of tasks and time saved
    // (from the stored day reports) and the points of the week (from the
    // points history). Same look as the report card of the day.
    function readWeekLog() {
        const raw = readJsonKey(WEEK_KEY, null);
        if (!raw || typeof raw !== 'object' || !raw.days || typeof raw.days !== 'object') return { days: {} };
        return { days: raw.days };
    }
    function writeWeekLog(wk, today) {
        const day = String(today || todayKey());
        const base = new Date(day + 'T12:00:00');
        const days = {};
        const src = wk && wk.days && typeof wk.days === 'object' ? wk.days : {};
        if (!isNaN(base.getTime())) {
            const from = new Date(base.getTime());
            from.setDate(from.getDate() - 13);
            const fromKey = from.getFullYear() + '-' + String(from.getMonth() + 1).padStart(2, '0') + '-' + String(from.getDate()).padStart(2, '0');
            Object.keys(src).forEach(function (k) { if (k >= fromKey && k <= day) days[k] = src[k]; });
        } else {
            Object.keys(src).forEach(function (k) { days[k] = src[k]; });
        }
        const out = { days: days };
        writeJsonKey(WEEK_KEY, out);
        return out;
    }
    function noteWeekDay(rep, today) {
        if (!rep || !rep.ready) return;
        const day = String(today || todayKey());
        const entry = {
            actions: Math.max(0, Number(rep.actions) || 0),
            savedSec: Math.max(0, Number(rep.savedSec) || 0),
            items: (Array.isArray(rep.items) ? rep.items : []).map(function (it) { return { key: it.key, count: it.count, pts: it.pts }; })
        };
        const wk = readWeekLog();
        if (wk.days[day] && JSON.stringify(wk.days[day]) === JSON.stringify(entry)) return;
        wk.days[day] = entry;
        writeWeekLog(wk, day);
    }
    function weekReport(wk, history, today, todayRep) {
        const day = String(today || todayKey());
        const base = new Date(day + 'T12:00:00');
        const out = { ready: false, items: [], actions: 0, pts: null, savedSec: 0, savedText: '', dateLabel: '', days: 0, text: '' };
        if (isNaN(base.getTime())) return out;
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const keys = [];
        for (let back = 6; back >= 0; back -= 1) {
            const d = new Date(base.getTime());
            d.setDate(d.getDate() - back);
            keys.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
        }
        const stored = wk && wk.days && typeof wk.days === 'object' ? wk.days : {};
        const groups = {};
        let actions = 0;
        let savedSec = 0;
        let active = 0;
        keys.forEach(function (k) {
            let row = stored[k] || null;
            if (k === day && todayRep && todayRep.ready) row = { actions: todayRep.actions, savedSec: todayRep.savedSec, items: todayRep.items };
            if (!row) return;
            const a = Math.max(0, Number(row.actions) || 0);
            const s = Math.max(0, Number(row.savedSec) || 0);
            if (a > 0) active += 1;
            actions += a;
            savedSec += s;
            (Array.isArray(row.items) ? row.items : []).forEach(function (it) {
                if (!it || !it.key) return;
                const g = groups[it.key] || (groups[it.key] = { key: it.key, count: 0, pts: 0, hasPts: false });
                g.count += Math.max(0, Number(it.count) || 0);
                const p = Number(it.pts);
                if (Number.isFinite(p) && p > 0) { g.pts += p; g.hasPts = true; }
            });
        });
        const order = ['searches', 'dailySet', 'explore', 'keep', 'bonus', 'punch', 'claim', 'read', 'app', 'appBonus', 'discovery', 'protection', 'other'];
        const items = [];
        order.forEach(function (key) {
            const g = groups[key];
            if (!g || g.count <= 0) return;
            const pts = g.hasPts && g.pts > 0 ? Math.round(g.pts) : null;
            items.push({ key: key, text: actLabel(key, g.count), count: g.count, pts: pts, ptsText: pts != null ? '+' + fmtPts(pts) + ' pts' : '' });
        });
        items.sort(function (a, b) { return b.count - a.count || order.indexOf(a.key) - order.indexOf(b.key); });
        out.items = items;
        out.actions = actions;
        out.savedSec = savedSec;
        out.savedText = savedTimeText(savedSec);
        out.days = active;
        const pts = weekPts(history, day);
        out.pts = pts != null ? Math.round(pts) : null;
        const first = new Date(base.getTime());
        first.setDate(first.getDate() - 6);
        out.dateLabel = months[first.getMonth()] + ' ' + first.getDate() + ' – ' + months[base.getMonth()] + ' ' + base.getDate();
        out.ready = actions > 0 || out.pts != null;
        const bits = [];
        if (actions > 0) bits.push(actions + (actions === 1 ? ' task done' : ' tasks done'));
        if (out.pts != null) bits.push('+' + fmtPts(out.pts) + ' pts this week');
        if (out.savedText) bits.push(out.savedText + ' saved');
        out.text = bits.join(' · ');
        return out;
    }
    // 2.49.0: the 2026 Rewards streak is kept by one search or the Daily set
    // each Bing day. Show the streak and warn when the day is close to its end
    // and today has no search yet.
    function streakInfo(st, now, doneToday) {
        const s = st || {};
        const raw = s.streak != null ? Number(s.streak) : NaN;
        const days = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : null;
        if (days == null) return null;
        const t = now == null ? Date.now() : now;
        const resetIn = Math.max(0, dailyDayResetAt(t) - t);
        const done = !!doneToday;
        const atRisk = !done && resetIn <= STREAK_RISK_MS;
        let text = 'streak ' + days + (days === 1 ? ' day' : ' days');
        if (done) text += ' · kept today';
        else if (atRisk) text += ' · at risk';
        return { days: days, atRisk: atRisk, doneToday: done, resetIn: resetIn, text: text };
    }
    // 2.94.0: how many Daily set cards are still open today, from the live
    // numbers first and the flyout card list second. known is false when the
    // page gave no Daily set numbers at all.
    function dailySetLeft(st) {
        const s = st || {};
        if (s.dailySetDone != null && s.dailySetMax != null && Number(s.dailySetMax) > 0) {
            const max = Number(s.dailySetMax) || 0;
            const done = Number(s.dailySetDone) || 0;
            return { known: true, done: done, max: max, left: Math.max(0, max - done) };
        }
        if (Array.isArray(s.dailySetCards) && s.dailySetCards.length) {
            const max = s.dailySetCards.length;
            const done = s.dailySetCards.filter(function (c) { return c && c.done; }).length;
            return { known: true, done: done, max: max, left: Math.max(0, max - done) };
        }
        return { known: false, done: 0, max: 0, left: 0 };
    }
    // 2.94.0: one short line about the streak protection days: how many are
    // left this year, used up, or the toggle is off. Empty when unknown.
    function protectionNote(prot) {
        if (!prot) return '';
        const days = Number(prot.days) || 0;
        if (days > 0) return 'protection: ' + days + (days === 1 ? ' day' : ' days') + ' left';
        if (prot.usedUp === true) return 'protection used up';
        if (prot.on === false) return 'protection is off';
        return '';
    }
    // 2.94.0: the Simple streak guard: one clear warning when the streak is at
    // risk or the Daily set is not done and the Bing day is almost over. Null
    // when there is nothing to warn about.
    function streakGuard(st, now, doneToday, info) {
        const s = st || {};
        const t = now == null ? Date.now() : now;
        const resetIn = Math.max(0, dailyDayResetAt(t) - t);
        const inf = info !== undefined ? info : streakInfo(s, t, doneToday);
        const ds = dailySetLeft(s);
        const prot = protectionNote(s.streakProtection);
        const protWarn = !!(s.streakProtection && (s.streakProtection.on === false || s.streakProtection.usedUp === true));
        const risk = !!(inf && inf.atRisk);
        const dset = ds.known && ds.left > 0 && resetIn <= STREAK_RISK_MS;
        if (!risk && !dset) return null;
        const time = 'resets in ' + fmtResetIn(resetIn);
        const cards = ds.left > 0 ? ds.left + (ds.left === 1 ? ' card' : ' cards') + ' left' : '';
        if (risk) {
            return {
                level: 'risk',
                title: 'streak at risk',
                time: time,
                sub: 'do 1 search or the daily set to keep it',
                cards: cards ? 'daily set: ' + cards : '',
                prot: prot,
                protWarn: protWarn,
                resetIn: resetIn,
                cardsLeft: ds.left
            };
        }
        return {
            level: 'dset',
            title: 'daily set not done',
            time: time,
            sub: 'finish the daily set for the points',
            cards: cards,
            prot: prot,
            protWarn: protWarn,
            resetIn: resetIn,
            cardsLeft: ds.left
        };
    }
    // 2.52.0: one short label per Rewards streak partner.
    function streakLabel(partner) {
        const p = String(partner || '').toLowerCase();
        if (/visual/.test(p)) return 'visual';
        if (/daily.?set|set/.test(p)) return 'daily set';
        if (/edge|browse/.test(p)) return 'edge';
        if (/app|mobile|check.?in/.test(p)) return 'app';
        if (/search|^bing$/.test(p)) return 'search';
        return p.replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 12) || 'streak';
    }
    // 2.56.0: short label for a daily check-in partner key.
    function checkInLabel(key, label) {
        const k = String(key || '').toLowerCase();
        if (k === 'bing') return 'search';
        if (k === 'dset') return 'daily set';
        if (k === 'sapphire' || k === 'app') return 'app';
        if (k === 'edge') return 'edge';
        if (k === 'ntp') return 'new tab';
        if (k === 'outlook') return 'outlook';
        if (/visual/.test(k)) return 'visual';
        const t = String(label || '').replace(/\([^)]*\)/g, '').trim();
        return t ? t.slice(0, 12).toLowerCase() : k.slice(0, 12);
    }
    // 2.52.0: compact streak chips from the RSC streaks: done today, day and
    // stamp progress. 2.56.0: when the payload has no streaks, the daily
    // check-in partners from the flyout fill the same chips. Null when there
    // is nothing.
    function streakSummary(streaks, checkIn) {
        const list = Array.isArray(streaks) ? streaks : [];
        const items = [];
        list.forEach(function (s) {
            if (!s || !s.partner) return;
            if (s.isEnabled === false) return;
            const total = Number(s.totalDays) || 0;
            const done = Number(s.completedDays) || 0;
            const day = Number(s.currentDay) || 0;
            const label = streakLabel(s.partner);
            const doneToday = s.isCurrentDayCompleted === true;
            const text = label + ' ' + (total > 0 ? done + '/' + total : (day > 0 ? 'day ' + day : (doneToday ? 'done' : 'open')));
            // 2.84.0: the streak prize from the RSC dailyPoints (the last step).
            const prize = Array.isArray(s.dailyPoints) && s.dailyPoints.length ? Number(s.dailyPoints[s.dailyPoints.length - 1]) || 0 : 0;
            items.push({ partner: String(s.partner), label: label, text: text, done: doneToday, days: done, total: total, day: day, prize: prize });
        });
        if (!items.length && Array.isArray(checkIn)) {
            checkIn.forEach(function (p) {
                if (!p || !p.key) return;
                // 2.73.0: a partner with the toggle off (Edge, Outlook, Visual
                // Search) is not an open streak. Skip it, like the RSC
                // streaks do on /earn.
                if (p.enabled === false) return;
                const label = checkInLabel(p.key, p.label);
                const total = Number(p.total) || 0;
                const step = Number(p.step) || 0;
                const done = p.done === true;
                // 2.65.0: the step is the day in progress (1-based). Show the
                // days done, like the RSC streaks: step 1 open is 0/7, not 1/7.
                const days = done ? step : Math.max(0, step - 1);
                const text = label + ' ' + (total > 0 ? days + '/' + total : (done ? 'done' : 'open'));
                items.push({ partner: String(p.key), label: label, text: text, done: done, days: days, total: total, day: step, prize: Number(p.prize) || 0 });
            });
        }
        if (!items.length) return null;
        const doneCount = items.filter(function (it) { return it.done; }).length;
        return { items: items, done: doneCount, total: items.length, text: items.map(function (it) { return (it.done ? '\u2713 ' : '\u25cb ') + it.text; }).join(' \u00b7 ') };
    }
    // 2.56.0: stamps, streak bonus and streak protection chips from the flyout.
    function streakExtras(st) {
        const s = st || {};
        const out = [];
        if (s.stamps && Number(s.stamps.max) > 0) {
            const done = Number(s.stamps.done) || 0;
            const max = Number(s.stamps.max) || 0;
            const pts = Number(s.stamps.points) || 0;
            out.push({ key: 'stamps', done: done >= max, text: 'stamps ' + done + '/' + max + (pts > 0 ? ' \u00b7 ' + fmtPts(pts) + ' pts' : ''), title: 'Stamp puzzle: ' + done + ' of ' + max + ' stamps' + (pts > 0 ? ' \u00b7 ' + fmtPts(pts) + ' pts when full' : '') });
        }
        if (s.streakBonus && Number(s.streakBonus.total) > 0) {
            const done = Number(s.streakBonus.done) || 0;
            const total = Number(s.streakBonus.total) || 0;
            const pts = Number(s.streakBonus.points) || 0;
            out.push({ key: 'bonus', done: done >= total, text: 'streak bonus ' + done + '/' + total + (pts > 0 ? ' \u00b7 ' + fmtPts(pts) + ' pts' : ''), title: s.streakBonus.text || ('Streak bonus: ' + done + ' of ' + total + ' days') });
        }
        if (s.starBonus && Number(s.starBonus.max) > 0) {
            const done = Number(s.starBonus.done) || 0;
            const max = Number(s.starBonus.max) || 0;
            // 2.68.0: the month's Star bonus is done when level_info says COMPLETE.
            const starDone = !!(s.monthlyBonuses && s.monthlyBonuses.star && s.monthlyBonuses.star.done === true);
            out.push({ key: 'star', done: done >= max || starDone, text: 'star ' + fmtPts(done) + '/' + fmtPts(max), title: s.starBonus.text || ('Star bonus: ' + fmtPts(done) + ' of ' + fmtPts(max) + ' points this month') });
        }
        if (s.streakProtection && Number(s.streakProtection.days) > 0) {
            const days = Number(s.streakProtection.days) || 0;
            const streak = Number(s.streakProtection.streak) || 0;
            out.push({ key: 'protection', done: false, text: 'protection ' + days + (days === 1 ? ' day' : ' days'), title: 'Streak protection: ' + days + (days === 1 ? ' day' : ' days') + ' left this year' + (streak > 0 ? ' \u00b7 streak ' + streak + ' days' : '') });
        } else if (s.streakProtection && s.streakProtection.usedUp === true) {
            // 2.62.0: all the protection days are used up this year, so the
            // "turn it on" warning would be wrong.
            out.push({ key: 'protection', done: false, text: 'protection used up', title: 'You used up all your streak protection days. It comes back on the first day of next year.' });
        } else if (s.streakProtection && s.streakProtection.on === false) {
            // 2.57.0: the toggle is off, so a missed day would break the streak.
            out.push({ key: 'protection', done: false, warn: true, text: 'protection off', title: 'Streak protection is off. Turn it on in the Rewards app to keep your streak.' });
        }
        // 2.81.0: the search promo doubles the daily search cap today.
        if (Number(s.multiplier) > 1) {
            const mult = Number(s.multiplier);
            const cap = Number(s.desktopMax) || 0;
            out.push({ key: 'multiplier', done: false, text: mult + 'x search cap', title: 'Today Bing counts ' + mult + 'x the search points' + (cap > 0 ? ': up to ' + fmtPts(cap) + ' pts instead of ' + fmtPts(Math.round(cap / mult)) + ' pts' : '') + '. ' + (Number(s.pointsPerSearch) || 5) + ' points per search.' });
        }
        return out;
    }
    // 2.52.0: did the live numbers move since the run started? true = points,
    // search counter or today's points went up; false = fresh numbers and no
    // move; null = not enough numbers to tell.
    function creditMoved(st, base) {
        if (!st || !base) return null;
        const pts = base.points != null && st.points != null && Number(st.points) > Number(base.points);
        const desk = base.desktop != null && st.desktop != null && Number(st.desktop) > Number(base.desktop);
        const today = base.today != null && st.today != null && Number(st.today) > Number(base.today);
        if (pts || desk || today) return true;
        if (st.points == null && st.desktop == null && st.today == null) return null;
        return false;
    }
    // 2.49.0: points still on the table today from live numbers only: search
    // points left, open More activities points and ready-to-claim points.
    function pointsLeftToday(st) {
        const s = st || {};
        let total = 0;
        let known = false;
        if (s.desktop != null && s.desktopMax != null) {
            total += Math.max(0, Number(s.desktopMax) - Number(s.desktop));
            known = true;
        }
        if (s.mobile != null && s.mobileMax != null) {
            total += Math.max(0, Number(s.mobileMax) - Number(s.mobile));
            known = true;
        }
        if (Array.isArray(s.bonusOffers)) {
            known = true;
            s.bonusOffers.forEach(function (o) {
                if (!o || o.complete) return;
                if (typeof bonusOfferBase === 'function' && !bonusOfferBase(o)) return;
                const pts = Number(o.points) || 0;
                if (pts > 0) total += pts;
            });
        }
        if (s.claimable != null) {
            known = true;
            const c = Number(s.claimable);
            if (Number.isFinite(c) && c > 0) total += c;
        }
        // 2.57.0: the Daily set cards still open today, from the flyout.
        if (s.dailySetPointsLeft != null) {
            known = true;
            const d = Number(s.dailySetPointsLeft);
            if (Number.isFinite(d) && d > 0) total += d;
        }
        // 2.59.0: Explore on Bing cards still open today, from the flyout.
        if (Array.isArray(s.exploreCards)) {
            known = true;
            s.exploreCards.forEach(function (c) {
                if (!c || c.complete || c.unlocked === false) return;
                const pts = Number(c.points) || 0;
                if (pts > 0) total += pts;
            });
        }
        // 2.62.0: Keep earning cards still open today, from the flyout.
        if (Array.isArray(s.moreOffers)) {
            known = true;
            s.moreOffers.forEach(function (o) {
                if (!o || o.complete) return;
                const pts = Number(o.points) || 0;
                if (pts > 0) total += pts;
            });
        }
        // 2.63.0: read-to-earn points left today, from the app channel.
        if (s.dapi && s.dapi.read && Number(s.dapi.read.max) > 0) {
            known = true;
            const left = Math.max(0, Number(s.dapi.read.max) - Number(s.dapi.read.done));
            if (left > 0) total += left;
        }
        return known ? Math.round(total) : null;
    }
    // Daily set items: the cards found on the page joined with today's done list.
    function dailySetItems(cards, doneIds) {
        const done = Array.isArray(doneIds) ? doneIds : [];
        const out = [];
        const seen = {};
        (Array.isArray(cards) ? cards : []).forEach(function (c) {
            if (!c || !c.id || seen[c.id] || out.length >= 6) return;
            seen[c.id] = true;
            out.push({ id: c.id, title: c.title || c.id, points: c.points != null ? c.points : null, done: done.indexOf(c.id) >= 0 });
        });
        return out;
    }
    // 2.81.0: which Daily set cards are done. The page cards often carry no
    // done mark (the dashboard puts "Completed" outside the link), so the live
    // flyout cards say which cards are done: match by title, then by order.
    function dailySetDoneIds(cards, live, base) {
        const out = Array.isArray(base) ? base.slice() : [];
        const list = Array.isArray(live) && live.length ? live : null;
        (Array.isArray(cards) ? cards : []).forEach(function (c, i) {
            if (!c || !c.id) return;
            let isDone = c.done === true;
            if (list) {
                const t = String(c.title || '').toLowerCase();
                const hit = list.find(function (x) { return x && x.title && String(x.title).toLowerCase() === t; }) || list[i];
                if (hit && hit.done === true) isDone = true;
            }
            if (isDone && out.indexOf(c.id) < 0) out.push(c.id);
        });
        return out;
    }
    // Saved settings are in force at open: the stored values are copied into the
    // live state (mode, counts, delays, autoDaily, tabTitle) without a Start
    // press; the UI mode and position were already restored from storage.
    function applySavedSettings(st) {
        if (!st) return null;
        const saved = loadState();
        st.mode = saved.mode; st.desktopCount = saved.desktopCount; st.mobileCount = saved.mobileCount;
        st.minMs = saved.minMs; st.maxMs = saved.maxMs; st.autoDaily = saved.autoDaily; st.tabTitle = saved.tabTitle; st.showGoals = saved.showGoals !== false; st.hideDone = saved.hideDone === true;
        st.notify = saved.notify === true; st.panelOpen = saved.panelOpen === true ? true : (saved.panelOpen === false ? false : null);
        return st;
    }
    // The saved auto setting starts the run by itself once a day: on a Bing tab,
    // when autoDaily is on and today has no run yet. Never on the work tab, never
    // after today's run finished, never when there is nothing planned.
    // 2.24.0: live plan from the real counters, so an auto start runs ONLY the
    // searches the account still misses (e.g. Bing search 90/300 -> only the
    // remaining pcSearch/mobileSearch points). null until the live numbers arrive:
    // the panel waits for real data instead of starting a hardcoded plan.
    function livePlanFromStats(st) {
        if (!st || !st.at) return null;
        const left = searchesLeft(st);
        const pps = pointsPerSearchOf(st);
        let desktopLeft = null;
        let mobileLeft = null;
        // 2.51.0: the counters are points: convert to searches (5 pts/search).
        if (st.desktop != null && st.desktopMax != null) desktopLeft = Math.ceil(Math.max(0, Number(st.desktopMax) - Number(st.desktop)) / pps);
        if (st.mobile != null && st.mobileMax != null) mobileLeft = Math.ceil(Math.max(0, Number(st.mobileMax) - Number(st.mobile)) / pps);
        const dsLeft = (st.dailySetDone != null && st.dailySetMax != null) ? Math.max(0, Number(st.dailySetMax) - Number(st.dailySetDone)) : null;
        // 2.30.0: a search-based goal still pending below 100% ("Default search 93%")
        // is real work left even when the daily counters are full.
        // 2.50.0: any pending search goal counts, with or without a progress bar
        // ("Explore on Bing 0/40", "Default search 100/200"), capped at the daily
        // search ceiling so one push stays small.
        let goalSearches = 0;
        try {
            const gs = goalsForDisplay(st);
            const def = gs.find(function (g) { return g.id === 'default-search'; });
            const exp = gs.find(function (g) { return g.id === 'explore-bing'; });
            if (st.points != null && st.signedIn !== false) {
                const needOf = function (g, fallback) {
                    if (!g || g.status !== 'pending') return 0;
                    if (g.progress && g.progress.max > 0) {
                        const rem = Number(g.progress.max) - Number(g.progress.done);
                        return rem > 0 ? Math.min(SOFT_DAILY_CAP, rem) : 0;
                    }
                    return fallback;
                };
                goalSearches = Math.max(needOf(def, 15), needOf(exp, 10));
            }
        } catch (e) { goalSearches = 0; }
        const work = dayWorkLeft(st);
        return { at: Number(st.at) || 0, left: left, desktopLeft: desktopLeft, mobileLeft: mobileLeft, dailyLeft: dsLeft, claimable: st.claimable != null ? Number(st.claimable) : null, goalSearches: goalSearches, workLeft: work.any, signedIn: st.signedIn !== false };
    }
    // Pure decision: may the saved auto setting start a search run right now?
    // Returns the plan to apply (only the missing searches) or null.
    function autoStartPlan(now, host, live, st) {
        st = st || state;
        if (!st.autoDaily || st.autoPaused || st.workTab || st.running || st.paused) return null;
        if (!/(^|\.)(bing\.com|rewards\.microsoft\.com)$/i.test(String(host || location.hostname))) return null;
        // 2.50.0: a finished run only stops auto when nothing is left. Pending
        // searches, Daily set cards, activities, punch cards, goals or claims
        // keep auto going, with a small cap of starts per Bing day.
        if (dailyDoneToday() && !(live && live.workLeft)) return null;
        if (!live || !live.at) return null;                       // wait for live numbers
        if (live.signedIn === false) return null;                 // 2.43.0: signed out, nothing to earn
        if (st.autoCooldownUntil && now < st.autoCooldownUntil) return null;
        // 2.54.0: the caps follow the Bing day (Pacific), not the local day.
        const day = dailyDayKey();
        const runs = st.autoRunsDay === day ? Number(st.autoRuns) || 0 : 0;
        if (runs >= 6) return null;                                // 2.50.0: at most 6 auto starts a day, so a stuck counter never loops
        const left = live.left;
        if (left == null) return null;
        if (Number(left) <= 0) {
            // 2.30.0: counters full but a search goal is still pending (Default
            // search 93%): one bounded push per day, never a loop.
            const need = Number(live.goalSearches) || 0;
            if (need <= 0 || st.goalSearchDay === dailyDayKey()) return null;
            return { searches: need, desktop: need, mobile: 0, goal: true };
        }
        // 2.41.1: the live counters are points, not searches (the Earn sidebar
        // shows "Bing search 0/200" = 0 of 200 points), so the plan is capped
        // at the practical daily search ceiling. Uncapped it planned 200 searches
        // on its own on the Earn page.
        // 2.53.0: plan every search the live counters still miss (65 of 200 pts
        // = 27 searches), not a flat 20. The live max is the real daily cap.
        let desktopLeft = live.desktopLeft != null ? Number(live.desktopLeft) : Number(left);
        let mobileLeft = live.mobileLeft != null ? Number(live.mobileLeft) : 0;
        if (!Number.isFinite(desktopLeft) || desktopLeft < 0) desktopLeft = 0;
        if (!Number.isFinite(mobileLeft) || mobileLeft < 0) mobileLeft = 0;
        let d = Math.min(Math.floor(desktopLeft), 100);
        let m = Math.min(Math.floor(mobileLeft), 100);
        // 3.0.5: the 2026 account shares one daily search cap between PC and
        // mobile (the mobile counter is 0/0). Split the plan so both passes
        // run every day: half desktop, half mobile.
        // 3.0.6: if mobile searches did not count today, plan all desktop.
        if (m <= 0 && d > 0 && st.mobileFallbackDay !== day) {
            m = Math.floor(d / 2);
            d = d - m;
        }
        if (d + m <= 0) return null;
        return { searches: d + m, desktop: d, mobile: m };
    }
    // 2.41.0: full auto without a click. When live counters are not there yet
    // (a non-dashboard Rewards tab, a slow API, a Bing page), after a short
    // grace period the run starts with the plain daily plan once per day.
    let bootAt = 0;
    function autoFallbackPlan(now, host, live, st, boot) {
        st = st || state;
        if (!st.autoDaily || st.autoPaused || st.workTab || st.running || st.paused) return null;
        if (!/(^|\.)(bing\.com|rewards\.microsoft\.com)$/i.test(String(host || location.hostname))) return null;
        if (st.autoCooldownUntil && now < st.autoCooldownUntil) return null;
        if (live && live.at) return null;                      // live numbers exist: autoStartPlan decides
        if (live && live.signedIn === false) return null;      // signed out: no searches
        if (dailyDoneToday()) return null;                     // today's run already finished
        if (!boot || now - boot < AUTO_FALLBACK_DELAY_MS) return null;
        if (st.fallbackDay === dailyDayKey()) return null;     // once per Bing day
        return { searches: AUTO_FALLBACK_SEARCHES, desktop: Math.ceil(AUTO_FALLBACK_SEARCHES / 2), mobile: Math.floor(AUTO_FALLBACK_SEARCHES / 2), fallback: true };
    }
    // 2.41.0: a verification pause never needs a manual click: after 10 minutes
    // the pause clears itself and the normal auto start retries once.
    function autoRetryPaused(now) {
        if (state.captchaStop) return false;
        if (state.paused !== 'captcha' || !state.pausedAt) return false;
        if (now - state.pausedAt < AUTO_CAPTCHA_RETRY_MS) return false;
        state.paused = '';
        state.pausedAt = 0;
        state.running = false;
        state.workTab = false;
        state.dailyOnly = false;
        state.pending = null;
        state.autoCooldownUntil = now + 45000;
        save();
        render();
        return true;
    }
    function autoStartDue(now, host) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return false;
        if (typeof daySearchesLeft === 'function' && daySearchesLeft() <= 0) return false;
        const live = livePlanFromStats(stats);
        let plan = autoStartPlan(now, host, live, state);
        let usedFallback = false;
        if (!plan) {
            plan = autoFallbackPlan(now, host, live, state, bootAt);
            usedFallback = !!plan;
        }
        if (!plan) return false;
        // 2.41.1: one worker for all tabs. The ping check runs BEFORE anything is
        // consumed: when another tab is working (fresh ping) this tab returns
        // without burning the fallback day, so the run still starts later.
        if (otherWorkerFresh(now)) return false;
        state.autoPlan = plan;
        if (plan.goal) state.goalSearchDay = dailyDayKey();
        if (usedFallback) state.fallbackDay = dailyDayKey();
        const day = dailyDayKey();
        state.autoRuns = (state.autoRunsDay === day ? Number(state.autoRuns) || 0 : 0) + 1;
        state.autoRunsDay = day;
        return true;
    }
    // 3.0.5: searches done (or none left) but the day still has work (Explore
    // on Bing cards, Visual Search, Daily set, More activities, claims): auto
    // opens the hidden daily worker by itself instead of waiting for a click.
    function autoDailyDue(now, host) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return false;
        if (!state.autoDaily || state.autoPaused || state.workTab || state.running || state.paused) return false;
        if (!/(^|\.)(bing\.com|rewards\.microsoft\.com)$/i.test(String(host || location.hostname))) return false;
        if (dailyDoneToday()) return false;
        if (state.autoCooldownUntil && now < state.autoCooldownUntil) return false;
        const live = livePlanFromStats(stats);
        if (!live || !live.at) return false;
        if (live.signedIn === false) return false;
        if (!live.workLeft) return false;
        const dLeft = Number(live.desktopLeft) || 0;
        const mLeft = Number(live.mobileLeft) || 0;
        if (dLeft + mLeft > 0) return false;
        if (otherWorkerFresh(now)) return false;
        const day = dailyDayKey();
        const runs = state.autoRunsDay === day ? Number(state.autoRuns) || 0 : 0;
        if (runs >= 6) return false;
        return true;
    }
    function startDailyOnly() {
        if (typeof suspendedNow === 'function' && suspendedNow()) return false;
        if (state.workTab || state.running || state.dailyOnly) return false;
        if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) {
            // 3.0.8: on Edge the Bing tab runs the daily tasks with the API.
            rscTriedAt = 0; extrasTriedAt = 0; discoveryTriedAt = 0; appQuestNextAt = 0;
            try { writeAppQuestWait(0); } catch (e) { /* optional */ }
            claimTriedAt = 0; claimEdgeAt = 0;
            try { maybeCompleteDailySetRsc(Date.now()); } catch (e) { /* optional */ }
            try { maybeCompleteExtrasRsc(Date.now()); } catch (e) { /* optional */ }
            try { maybeDiscovery(Date.now()); } catch (e) { /* optional */ }
            try { maybeClaimEdge(Date.now()); } catch (e) { /* optional */ }
            try { maybeExploreQuiet(Date.now()); } catch (e) { /* optional */ }
            render();
            return true;
        }
        const day = dailyDayKey();
        state.autoRuns = (state.autoRunsDay === day ? Number(state.autoRuns) || 0 : 0) + 1;
        state.autoRunsDay = day;
        state.autoCooldownUntil = Date.now() + 120000;
        state.dailyOnly = true;
        state.dailyOnlyAt = Date.now();
        state.workTabPing = Date.now();
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', state.workTabPing); } catch (e) { /* storage blocked */ }
        save();
        const opened = openWorkTab(true, DAILY_URL);
        if (!opened) {
            state.dailyOnly = false;
            state.dailyOnlyAt = 0;
            state.workTabPing = 0;
            save();
            return false;
        }
        render();
        return true;
    }
    // Put the live plan in force: only the missing searches, from zero progress.
    function applyAutoPlan(plan, st) {
        st = st || state;
        if (!plan || !(Number(plan.searches) > 0)) return false;
        st.mode = 'both';
        st.desktopCount = Math.max(0, Math.min(100, Math.round(Number(plan.desktop) || 0)));
        st.mobileCount = Math.max(0, Math.min(100, Math.round(Number(plan.mobile) || 0)));
        if (st.desktopCount + st.mobileCount <= 0) { st.desktopCount = Number(plan.searches) || 0; st.mobileCount = 0; }
        st.progress = { desktop: 0, mobile: 0 };
        st.autoPlan = null;
        return true;
    }

    // 2.51.0: the 2026-11 /earn page is a Next.js RSC page. Its payload carries
    // the real counters as points:
    //   "pointsCounters":{"pc":{"max":30,"progress":20},"mobile":{"max":0,"progress":0},"dailyOffer":N,"totalPoints":N}
    //   "balance":N  "combinedSearch":{"progress":N,"max":N}
    // Read them when the DOM text has no counters (the page may still be
    // painting, or the labels changed).
    function parsePointsCounters(html) {
        const out = {};
        const raw = (typeof flightText === 'function' ? flightText(html) : '') || String(html == null ? '' : html);
        const text = raw.replace(/\\"/g, '"');
        if (!text) return out;
        const block = (function () {
            const at = text.indexOf('"pointsCounters"');
            if (at < 0) return null;
            const start = text.indexOf('{', at);
            if (start < 0) return null;
            let depth = 0; let inStr = false; let esc = false;
            for (let i = start; i < text.length && i < start + 20000; i += 1) {
                const ch = text[i];
                if (esc) { esc = false; continue; }
                if (inStr && ch === '\\') { esc = true; continue; }
                if (ch === '"') { inStr = !inStr; continue; }
                if (inStr) continue;
                if (ch === '{') depth += 1;
                else if (ch === '}') { depth -= 1; if (depth === 0) { try { return JSON.parse(text.slice(start, i + 1).replace(/"\$undefined"/g, 'null')); } catch (e) { return null; } } }
            }
            return null;
        })();
        if (block && typeof block === 'object') {
            const pc = block.pc && typeof block.pc === 'object' ? block.pc : null;
            const mob = block.mobile && typeof block.mobile === 'object' ? block.mobile : null;
            if (pc && pc.max != null && Number(pc.max) >= 0) { out.desktop = Number(pc.progress) || 0; out.desktopMax = Number(pc.max) || 0; }
            if (mob && mob.max != null && Number(mob.max) >= 0) { out.mobile = Number(mob.progress) || 0; out.mobileMax = Number(mob.max) || 0; }
            if (block.totalPoints != null) out.today = Number(block.totalPoints) || 0;
            if (block.dailyOffer != null) out.dailyOffer = Number(block.dailyOffer) || 0;
        }
        const bal = text.match(/"balance"\s*:\s*"?(\d+)"?(?=\s*[,}])/);
        if (bal) out.points = parseInt(bal[1], 10);
        else if (out.points == null && out.today != null) out.points = out.today;
        const cs = text.match(/"combinedSearch"\s*:\s*\{\s*"progress"\s*:\s*"?(\d+)"?\s*,\s*"max"\s*:\s*"?(\d+)"?/);
        if (cs) { out.searches = parseInt(cs[1], 10); out.searchesMax = parseInt(cs[2], 10); }
        const pps = text.match(/"pointsPerSearch"\s*:\s*"?(\d{1,2})"?/);
        if (pps) { const n = parseInt(pps[1], 10); if (n >= 1 && n <= 20) out.pointsPerSearch = n; }
        return out;
    }
    // 2.55.0: the 2026 Rewards level (Member, Silver, Gold). The payload carries
    // levelInfo.activeLevel (or userStatus.level); the page text says
    // "Silver benefits through ...". The daily search cap is a hint only: the
    // live counters on the page are the real cap.
    const TIER_CAPS = { 1: 25, 2: 50, 3: 100 };
    // 2.91.0: the 2026 redemption discount coupon: Silver 100, Gold 200 points
    // off one reward each month (Member has none).
    const TIER_COUPON = { 1: 0, 2: 100, 3: 200 };
    function tierOf(raw) {
        const s = String(raw == null ? '' : raw).trim();
        if (!s) return null;
        if (/gold|newlevel3|level\s*3|^3$/i.test(s)) return { level: 3, name: 'Gold', cap: TIER_CAPS[3] };
        if (/silver|newlevel2|level\s*2|^2$/i.test(s)) return { level: 2, name: 'Silver', cap: TIER_CAPS[2] };
        if (/member|bronze|newlevel1|level\s*1|^1$/i.test(s)) return { level: 1, name: 'Member', cap: TIER_CAPS[1] };
        return null;
    }
    function parseLevelInfo(html) {
        const raw = (typeof flightText === 'function' ? flightText(html) : '') || String(html == null ? '' : html);
        const text = raw.replace(/\\"/g, '"');
        if (!text) return null;
        let m = text.match(/"levelInfo"\s*:\s*\{[^{}]{0,400}?"activeLevel"\s*:\s*"?([A-Za-z0-9_]+)"?/);
        if (!m) m = text.match(/"activeLevel"\s*:\s*"?([A-Za-z0-9_]+)"?/);
        if (!m) m = text.match(/"userStatus"\s*:\s*\{[^{}]{0,800}?"level"\s*:\s*"?(newLevel[123]|Level[123]|[123])"?/);
        if (!m) m = text.match(/"level"\s*:\s*"?(newLevel[123]|Level[123]|Member|Silver|Gold|Bronze)"?/i);
        return m ? tierOf(m[1]) : null;
    }
    // 2.19.0: pure text parser for the dashboard as it renders today (Ezur's
    // 2026-12 capture): Today's points 125, Daily streak 105, Bing search 100/100
    // (20 of 20), Daily set 3/3, This month 4,736, This year 42,530, Lifetime
    // 97,421, Available points, Ready to claim 10, Explore on Bing / Level up
    // activities pending. Reads live text only; returns only what is present.
    function parseRewardsText(text) {
        const raw = String(text == null ? '' : text).replace(/[\u00a0\u202f]/g, ' ').replace(/[\u2018\u2019]/g, "'");
        const lines = raw.split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
        const out = {};
        const firstNum = function (t) {
            const m = String(t == null ? '' : t).match(/-?\d[\d,.]*/);
            if (!m) return null;
            const n = toInt(m[0]);
            return n != null && Number.isFinite(n) ? n : null;
        };
        const labelNum = function (re) {
            for (let i = 0; i < lines.length && i < 600; i += 1) {
                const line = lines[i];
                const m = re.exec(line);
                if (!m) continue;
                const after = line.slice(m.index + m[0].length).replace(/^[\s:·-]+/, '');
                if (/^\d/.test(after)) { const n = firstNum(after); if (n != null) return n; }
                for (let k = 1; k <= 2 && i + k < lines.length; k += 1) {
                    const nx = lines[i + k];
                    if (/^[\d][\d,.]*\s*(?:days?|días?|pts?|points?|puntos?)?$/i.test(nx)) { const n = firstNum(nx); if (n != null) return n; }
                    if (labelReAny(nx)) break;
                }
            }
            return null;
        };
        const labelReAny = function (t) { return /(available points|today'?s points|daily streak|bing search|daily set|this month|this year|lifetime|ready to claim)/i.test(t); };
        const avail = labelNum(/available points|puntos disponibles|points disponibles|^available\b/i);
        if (avail != null) out.points = avail;
        const today = labelNum(/today'?s points|points earned today|puntos de hoy/i);
        if (today != null) out.today = today;
        const streak = labelNum(/daily streak|racha diaria|day streak/i);
        if (streak != null) out.streak = streak;
        const month = labelNum(/this month|este mes/i);
        if (month != null) out.month = month;
        const year = labelNum(/this year|este año/i);
        if (year != null) out.year = year;
        const life = labelNum(/^lifetime\b|lifetime points|total de por vida/i);
        if (life != null) out.lifetime = life;
        const ready = labelNum(/ready to claim|listo para reclamar/i);
        if (ready != null) out.claimable = ready;
        // Bing search: "Bing search 100/100" then "(20 of 20)" = searches done/max
        const sm = raw.match(/bing search[^\d]{0,20}(\d{1,4})\s*\/\s*(\d{1,4})(?:[\s\S]{0,30}?\(?\s*(\d{1,3})\s*(?:of|de|\/)\s*(\d{1,3})\s*\)?)?/i);
        if (sm) {
            out.desktop = parseInt(sm[1], 10);
            out.desktopMax = parseInt(sm[2], 10);
            out.desktopPoints = parseInt(sm[1], 10);
            out.desktopPointsMax = parseInt(sm[2], 10);
            if (sm[3] != null && sm[4] != null) { out.searches = parseInt(sm[3], 10); out.searchesMax = parseInt(sm[4], 10); }
        }
        const mm = raw.match(/mobile search[^\d]{0,20}(\d{1,4})\s*\/\s*(\d{1,4})(?:[\s\S]{0,30}?\(?\s*(\d{1,3})\s*(?:of|de|\/)\s*(\d{1,3})\s*\)?)?/i);
        if (mm) {
            out.mobile = parseInt(mm[1], 10);
            out.mobileMax = parseInt(mm[2], 10);
            if (mm[3] != null && mm[4] != null) { out.searches = (out.searches || 0) + parseInt(mm[3], 10); out.searchesMax = (out.searchesMax || 0) + parseInt(mm[4], 10); }
        }
        // 2.51.0: "5 points per search" / "5 pts a search" / "5 points/search".
        const pps = raw.match(/(\d{1,2})\s*(?:points?|pts?)\s*(?:per|a|each|\/)\s*search/i);
        if (pps) { const n = parseInt(pps[1], 10); if (n >= 1 && n <= 20) out.pointsPerSearch = n; }
        // 2.55.0: the 2026 tier from the page text ("Silver benefits through ...").
        const tm = raw.match(/\b(Member|Silver|Gold)\b\s+benefits/i) || raw.match(/(?:status|level|tier)\s*:?\s*(Member|Silver|Gold)\b/i);
        if (tm) { const t = tierOf(tm[1]); if (t) { out.tier = t.name; out.tierLevel = t.level; } }
        // Daily set x/y: the label and the ring value, or "Daily set 3/3".
        // 2.81.0: the dashboard "Your activity" card says "Daily Set Activity:
        // 0/3" (the streak card, not the set): skip it.
        const dsRe = /daily set[^\d]{0,30}(\d{1,2})\s*\/\s*(\d{1,2})/ig;
        let ds = null;
        let dm;
        while ((dm = dsRe.exec(raw)) && !ds) {
            if (!/streak|activity/i.test(dm[0])) ds = dm;
        }
        if (ds) { out.dailySet = parseInt(ds[1], 10); out.dailySetMax = parseInt(ds[2], 10); out.dailySetDone = parseInt(ds[1], 10); }
        // 2.50.0: 2026 dashboard shape: "Searches today 28 of 90", "Desktop 28/30", "Mobile 0/0".
        const stm = raw.match(/searches today[^\d]{0,20}(\d{1,4})\s*(?:of|\/|de)\s*(\d{1,4})/i);
        if (stm) { out.searches = parseInt(stm[1], 10); out.searchesMax = parseInt(stm[2], 10); }
        const dkm = raw.match(/\bdesktop\b[^\d]{0,12}(\d{1,4})\s*\/\s*(\d{1,4})/i);
        if (dkm) { out.desktop = parseInt(dkm[1], 10); out.desktopMax = parseInt(dkm[2], 10); }
        // 2.84.0: the dashboard "Your activity" card says "Mobile App
        // Check-in: 1/1" (the app streak, not mobile search): skip it.
        const mbRe = /\bmobile\b[^\d]{0,12}(\d{1,4})\s*\/\s*(\d{1,4})/ig;
        let mbm = null;
        let mbx;
        while ((mbx = mbRe.exec(raw)) && !mbm) {
            if (!/app|check-?in/i.test(mbx[0])) mbm = mbx;
        }
        if (mbm) { out.mobile = parseInt(mbm[1], 10); out.mobileMax = parseInt(mbm[2], 10); }
        // Pending special activities: label present with Pending / not started nearby
        const near = function (re) {
            const m = re.exec(raw);
            if (!m) return false;
            const around = raw.slice(Math.max(0, m.index - 80), m.index + m[0].length + 200);
            return /\bpending\b|\bnot (?:yet )?(?:done|completed|started)\b|\bto do\b|\bin progress\b|\bavailable\b/i.test(around);
        };
        out.explore = near(/explore on bing/i);
        out.levelUp = near(/level up activities|level up/i);
        // 2.19.0: keep the activity names as a list too (for the breakdown line)
        const acts = [];
        const pushAct = function (name, re) {
            for (let i = 0; i < lines.length && i < 600; i += 1) {
                if (!re.test(lines[i])) continue;
                const after = lines[i].slice(lines[i].search(re) + lines[i].match(re)[0].length).replace(/^[\s:\-]+/, '');
                const nx = lines[i + 1] || '';
                if (/^pending|^not started|^earn \d+|^to do|^available/i.test(after) || /^earn \d+|^pending/i.test(nx) || after === '') {
                    if (acts.indexOf(name) < 0) acts.push(name);
                }
                break;
            }
        };
        pushAct('Explore on Bing', /explore on bing/i);
        pushAct('Level up activities', /level up activities/i);
        out.activities = acts;
        return out;
    }
    function readRewardsFromPage() {
        const out = { points: null, today: null, desktop: null, desktopMax: null, mobile: null, mobileMax: null, offers: null, streak: null, claimable: null, goals: null, streaks: null };
        // 2.58.0: keys that come from the RSC data in the HTML. That data is a
        // copy from page load: a live read (flyout, API) always wins over it.
        const rscKeys = {};
        if (!onRewardsHost() && !/(^|\.)bing\.com$/i.test(location.hostname)) return out;
        try {
            const pageTxt = (document.body && document.body.innerText) ? document.body.innerText : '';
            const parsed = parseRewardsText(pageTxt);
            Object.keys(parsed).forEach(function (k) { if (parsed[k] != null && parsed[k] !== false) out[k] = parsed[k]; });
            // available points: the redeem card first, then labels, then the profile button
            const redeem = document.querySelector('a[href*="/redeem"] p.text-title1');
            if (redeem) out.points = toInt(redeem.textContent);
            if (out.points == null) out.points = readPointsByLabel(LBL_AVAILABLE);
            if (out.points == null && parsed.points != null) out.points = parsed.points;
            if (out.points == null) {
                const prof = document.querySelector('button[aria-label*="profile" i] p, button[aria-label*="profil" i] p, button[aria-label*="perfil" i] p');
                if (prof) out.points = toInt(prof.textContent);
            }
            // today's points: the label first, else the value parsed from the text (2.54.0)
            const todayLabel = readPointsByLabel(LBL_TODAY);
            if (todayLabel != null) out.today = todayLabel;
            // 2.58.0: the RSC counters are the real numbers (15/200). The page
            // text can say 'Bing Search Streak Day 1 of 7' and must never win.
            try {
                const rsc0 = parsePointsCounters(document.documentElement ? document.documentElement.innerHTML : '');
                if (rsc0.desktop != null && rsc0.desktopMax != null) { out.desktop = rsc0.desktop; out.desktopMax = rsc0.desktopMax; rscKeys.desktop = true; rscKeys.desktopMax = true; }
                if (rsc0.mobile != null && rsc0.mobileMax != null) { out.mobile = rsc0.mobile; out.mobileMax = rsc0.mobileMax; rscKeys.mobile = true; rscKeys.mobileMax = true; }
                if (rsc0.points != null) { out.points = rsc0.points; rscKeys.points = true; }
                if (rsc0.today != null) { out.today = rsc0.today; rscKeys.today = true; }
                if (rsc0.pointsPerSearch != null) { out.pointsPerSearch = rsc0.pointsPerSearch; rscKeys.pointsPerSearch = true; }
            } catch (e) { /* page mid-render */ }
            // search progress: 10/200, desktop and mobile
            if (out.desktop == null) {
                const ctr = readSearchCounter();
                if (ctr) { out.desktop = ctr.done; out.desktopMax = ctr.max; }
            }
            const txt = (document.body && document.body.innerText) ? document.body.innerText : '';
            // 2.84.0: the dashboard "Your activity" card says "Mobile App
            // Check-in: 1/1" (the app streak, not mobile search): skip it.
            const mobRe = /\bmobile(?:\s+search)?\b[^\d]{0,20}(\d{1,3})\D{1,10}(\d{1,4})/ig;
            let mob = null;
            let mb;
            while ((mb = mobRe.exec(txt)) && !mob) {
                if (!/app|check-?in/i.test(mb[0])) mob = mb;
            }
            if (mob) { out.mobile = parseInt(mob[1], 10); out.mobileMax = parseInt(mob[2], 10); }
            // 2.51.0: RSC counters from the page HTML when the DOM text has none.
            try {
                const html = document.documentElement ? document.documentElement.innerHTML : '';
                const rsc = parsePointsCounters(html);
                if (out.desktop == null && rsc.desktop != null && rsc.desktopMax != null) { out.desktop = rsc.desktop; out.desktopMax = rsc.desktopMax; rscKeys.desktop = true; rscKeys.desktopMax = true; }
                if (out.mobile == null && rsc.mobile != null && rsc.mobileMax != null) { out.mobile = rsc.mobile; out.mobileMax = rsc.mobileMax; rscKeys.mobile = true; rscKeys.mobileMax = true; }
                if (out.points == null && rsc.points != null) { out.points = rsc.points; rscKeys.points = true; }
                if (out.searches == null && rsc.searches != null) { out.searches = rsc.searches; out.searchesMax = rsc.searchesMax; rscKeys.searches = true; rscKeys.searchesMax = true; }
                if (rsc.pointsPerSearch != null) { out.pointsPerSearch = rsc.pointsPerSearch; rscKeys.pointsPerSearch = true; }
                // 2.85.0: lifetime from the page RSC when the page text has no
                // "Lifetime points" label and the flight XHR fails.
                if (out.lifetime == null && typeof lifetimeFromRsc === 'function') {
                    const life = lifetimeFromRsc(html);
                    if (life != null) { out.lifetime = life; rscKeys.lifetime = true; }
                }
                const streaks = parseStreaksRsc(html);
                if (streaks.length) out.streaks = streaks;
                // 2.81.0: the page RSC daily set cards say which cards are done
                // (the dashboard text says "Daily Set Activity: 0/3").
                if (typeof parseDailySetRsc === 'function') {
                    const dsRsc = parseDailySetRsc(html);
                    if (dsRsc.length >= 2) {
                        let dsd = 0;
                        dsRsc.forEach(function (it) { if (it && it.isCompleted) dsd += 1; });
                        out.dailySetDone = dsd; out.dailySetMax = dsRsc.length;
                        rscKeys.dailySetDone = true; rscKeys.dailySetMax = true;
                    }
                }
            } catch (e) { /* page mid-render */ }
            // streak
            // 2.82.0: a whole word only: "Xbox Series X 500 pts" on /redeem is
            // not a streak of 500 days.
            const st = txt.match(/(\d{1,4})\s*(?:day|days|día|días|jour|jours|tag|tage)\s*(?:streak|racha|série|serie)\b/i) || txt.match(/(?:streak|racha|série|serie)\b[^\d]{0,12}(\d{1,4})/i);
            if (st) out.streak = parseInt(st[1], 10);
            out.offers = readOffers();
            try { const gl = readGoalsFromPage(document); if (gl.length) out.goals = gl; } catch (e) { /* page mid-render */ }
            // 2.83.0: an activity name that is already a goal on the page
            // (Explore on Bing, Level up activities) is not pending work.
            if (Array.isArray(out.activities) && out.activities.length && Array.isArray(out.goals) && out.goals.length) {
                const names = [];
                out.goals.forEach(function (g) {
                    if (g && g.title) names.push(String(g.title).toLowerCase().trim());
                    if (g && g.group) names.push(String(g.group).toLowerCase().trim());
                });
                out.activities = out.activities.filter(function (n) {
                    const a = String(n).toLowerCase().trim();
                    return !names.some(function (name) { return name && (a === name || a.indexOf(name + ' ') === 0); });
                });
            }
            const cardClaim = readClaimableFromPage();
            if (cardClaim != null) out.claimable = cardClaim;
            if (out.explore === true || out.levelUp === true) { /* pending activities detected */ }
        } catch (e) { /* page mid-render */ }
        if (Object.keys(rscKeys).length) out.rscKeys = rscKeys;
        return out;
    }

    // 2.19.0: values read from the rendered page win over API/flight values for
    // 15 s, so a cached API answer can never overwrite the live numbers on screen.
    let pageStats = null;
    let pageStatsAt = 0;
    // 2.58.0: when a live read (flyout, API) last set each key. The RSC copy in
    // the HTML is from page load, so it never wins over a live read.
    const liveAt = {};
    function mergeStats(src, from) {
        if (!src) return;
        let changed = false;
        let fresh = false;
        const keys = ['points', 'today', 'lifetime', 'desktop', 'desktopMax', 'desktopPoints', 'desktopPointsMax', 'mobile', 'mobileMax', 'offers', 'streak', 'claimable', 'month', 'year', 'searches', 'searchesMax', 'pointsPerSearch', 'dailySet', 'dailySetMax', 'dailySetDone', 'dailySetPointsLeft', 'dailySetCards', 'bonusOffers', 'bonusDone', 'bonusMax', 'bonusOpen', 'punchCards', 'punchDone', 'punchMax', 'punchOpen', 'activities', 'explore', 'levelUp', 'goals', 'exploreReport', 'exploreCards', 'starBonus', 'streaks', 'exploreOffers', 'visualActivation', 'tier', 'tierLevel', 'stamps', 'streakProtection', 'streakBonus', 'checkIn', 'levelProgress', 'moreOffers', 'levelTasks', 'monthlyBonuses'];
        // 2.81.0: the 2x search cap and tomorrow's Daily set preview.
        if (src.multiplier != null) keys.push('multiplier');
        if (src.dailySetTomorrow != null) keys.push('dailySetTomorrow');
        // 2.91.0: the monthly redemption discount coupon from the flyout.
        if (src.coupon != null) keys.push('coupon');
        // 2.32.0: a Daily set counter of 1 item ("0/1") is a summary, not the
        // cards: it must never replace the real total in the panel.
        const skipDs = src.dailySetMax != null && Number(src.dailySetMax) < 2;
        if (skipDs) { src.dailySetDone = null; src.dailySetMax = null; src.dailySet = null; }
        const rsc = from === 'page' && src.rscKeys ? src.rscKeys : null;
        let liveCredit = false;
        for (const k of keys) {
            if (src[k] == null) continue;
            if (k === 'goals' && Array.isArray(src[k]) && !src[k].length) continue;
            // 2.58.0: an empty list (activities: [], goals: []) is not a live
            // value: it must never mark the stats fresh or hide a real read.
            if (Array.isArray(src[k]) && !src[k].length) continue;
            fresh = true;
            if (from !== 'page' && src[k] !== stats[k] && pageStats && pageStats[k] != null && Date.now() - pageStatsAt < 15000 && !(pageStats.rscKeys && pageStats.rscKeys[k]) && !((k === 'claimable' || k === 'points') && Date.now() - claimClickedAt < 30000)) continue;
            // 2.58.0: the RSC copy is from page load. A live read wins over it.
            if (rsc && rsc[k] && liveAt[k] && src[k] !== stats[k] && !((k === 'claimable' || k === 'points') && Date.now() - claimClickedAt < 30000)) continue;
            const live = from !== 'page' || !(rsc && rsc[k]);
            if (live) liveAt[k] = Date.now();
            if (live && (k === 'points' || k === 'today' || k === 'desktop')) liveCredit = true;
            if (src[k] !== stats[k]) { stats[k] = src[k]; changed = true; }
        }
        // 2.58.0: the last time the counters came from a live read, not from
        // the RSC copy in the HTML. The no-credit check waits for this.
        if (liveCredit) stats.liveAt = Date.now();
        if (stats.points != null) stats.signedIn = true;
        if (src.dailySetMax != null && Number(src.dailySetMax) >= 2) stats.dailySetLocal = false;
        // 2.54.0: a read with live values is fresh even when nothing changed.
        // The no-credit check and the live plan need the read time, not the
        // last time a value changed.
        if (changed || fresh || !stats.at) { stats.at = Date.now(); stats.source = from || stats.source; }
        if (Array.isArray(src.goals) && src.goals.length) { try { noteGoals(src.goals); } catch (e) { /* goal watch failed */ } }
        try { if (typeof checkCreditFresh === 'function') checkCreditFresh(); } catch (e) { /* optional */ }
    }

    // Ask the Rewards API (same origin as the dashboard, so cookies apply). The
    // dashboard itself uses this endpoint; the response carries the same
    // userStatus object the page renders. Only read, never submit.
    function fetchStatsApi(force) {
        const now = Date.now();
        if (statsBusy || (!force && now - statsFetchedAt < 15000)) return;
        statsBusy = true;
        statsFetchedAt = now;
        const done = function (ok, data) {
            statsBusy = false;
            if (!ok || !data) { fetchFlightStats(); return; }
            try {
                const dash = data.dashboard || data;
                const us = dash.userStatus || {};
                const c = us.counters || {};
                const out = {};
                if (us.availablePoints != null) out.points = Number(us.availablePoints);
                if (us.lifetimePoints != null) out.lifetime = Number(us.lifetimePoints);
                if (us.isRewardsUser === false) stats.signedIn = false;
                if (out.points != null) stats.signedIn = true;
                // 2.55.0: the 2026 tier from the API userStatus.
                const lvlRaw = us.levelInfo && us.levelInfo.activeLevel != null ? us.levelInfo.activeLevel : (us.level != null ? us.level : null);
                if (lvlRaw != null) { const t = tierOf(lvlRaw); if (t) { out.tier = t.name; out.tierLevel = t.level; } }
                const sumPc = function (list) {
                    if (!Array.isArray(list) || !list.length) return null;
                    let a = 0; let b = 0;
                    list.forEach(function (x) { a += Number(x.pointProgress) || 0; b += Number(x.pointProgressMax || x.pointMax) || 0; });
                    return b > 0 ? { done: a, max: b } : null;
                };
                const pc = sumPc(c.pcSearch);
                const mob = sumPc(c.mobileSearch);
                if (pc) { out.desktop = pc.done; out.desktopMax = pc.max; }
                if (mob) { out.mobile = mob.done; out.mobileMax = mob.max; }
                // 2.10.0: today's points from the day counters when the page label is missing.
                let daySum = 0; let dayN = 0;
                ['pcSearch', 'mobileSearch', 'activityAndQuiz', 'dailyPoint'].forEach(function (k) {
                    (Array.isArray(c[k]) ? c[k] : []).forEach(function (x) {
                        if (x && x.pointProgress != null) { daySum += Number(x.pointProgress) || 0; dayN += 1; }
                    });
                });
                if (stats.today == null && dayN > 0) out.today = daySum;
                const numOf = function (v) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(n) : null; };
                const mth = numOf(us.pointsEarnedThisMonth != null ? us.pointsEarnedThisMonth : (us.monthlyPoints != null ? us.monthlyPoints : us.pointsEarnedMonth));
                if (mth != null) out.month = mth;
                const yr = numOf(us.pointsEarnedThisYear != null ? us.pointsEarnedThisYear : (us.yearlyPoints != null ? us.yearlyPoints : us.pointsEarnedYear));
                if (yr != null) out.year = yr;
                const sk = numOf(us.dailyStreak != null ? us.dailyStreak : us.streakCount);
                if (sk != null) out.streak = sk;
                const dsList = Array.isArray(c.dailySet) ? c.dailySet : null;
                if (dsList && dsList.length) {
                    let dsd = 0;
                    dsList.forEach(function (x) {
                        if (x && (x.completed === true || x.isCompleted === true || (x.pointProgress != null && Number(x.pointProgress) > 0 && Number(x.pointProgress) >= Number(x.pointProgressMax || x.pointMax || 1)))) dsd += 1;
                    });
                    out.dailySetDone = dsd;
                    out.dailySetMax = dsList.length;
                }
                // 2.10.0: claimable points from the dashboard's claim banner.
                const banner = dash.pointClaimBannerPromotion || dash.promotionalItem || null;
                const bAttrs = banner && banner.attributes ? banner.attributes : null;
                if (bAttrs && bAttrs.claimable_points != null) {
                    const cp = toInt(bAttrs.claimable_points);
                    if (cp != null && cp >= 0) out.claimable = cp;
                }
                // 2.46.0: More activities and punch cards from the same payload.
                // 2.54.0: an empty list is not stored, so the RSC fallback runs.
                const bonus = bonusOffersFromApi(dash);
                if (bonus.length) out.bonusOffers = bonus;
                let bmax = 0; let bdone = 0; let bopen = 0;
                bonus.forEach(function (o) {
                    if (!bonusOfferBase(o) || !(Number(o.points) > 0)) return;
                    bmax += 1;
                    if (o.complete) bdone += 1; else bopen += 1;
                });
                out.bonusMax = bmax; out.bonusDone = bdone; out.bonusOpen = bopen;
                const punch = punchCardsFromApi(dash);
                if (punch.length) out.punchCards = punch;
                let pmax = 0; let pdone = 0; let popen = 0;
                punch.forEach(function (c) {
                    if (!c || !(Number(c.points) > 0) || c.locked) return;
                    pmax += 1;
                    if (c.complete) pdone += 1; else popen += 1;
                });
                out.punchMax = pmax; out.punchDone = pdone; out.punchOpen = popen;
                // 2.10.0: the live redemption catalog from the same payload.
                const items = catalogItemsFrom(data);
                if (items.length) {
                    // 2.86.0: an auto goal picked from the poor redeem page
                    // list is picked again from the rich API list.
                    const fromRedeem = catalog.source === 'redeem';
                    noteCatalog(items);
                    catalog = items;
                    catalogAt = Date.now();
                    catalog.source = 'api';
                    writeJsonKey(CATALOG_KEY, { at: catalogAt, items: items, source: 'api' });
                    if (fromRedeem && typeof goalState !== 'undefined' && goalState && goalState.auto && typeof writeGoal === 'function') { goalState = null; writeGoal(null); }
                    autoPickGoal();
                }
                mergeStats(out, 'api');
                recordPointsSnapshot(stats.points, stats.lifetime, stats.today);
                try { verifyLastClaim(); } catch (e) { /* optional */ }
                maybeClaim();
                render();
                fetchSiteGoal(false);
                if (out.points == null) fetchFlightStats();
            } catch (e) { /* unexpected shape */ }
        };
        try {
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET', url: rewardsApiUrl(), timeout: 8000, headers: { 'Accept': 'application/json' },
                    onload: function (res) { try { done(res.status >= 200 && res.status < 300, JSON.parse(res.responseText)); } catch (e) { done(false, null); } },
                    onerror: function () { done(false, null); },
                    ontimeout: function () { done(false, null); }
                });
            } else if (typeof fetch === 'function') {
                fetch(rewardsApiUrl(), { credentials: 'include', cache: 'no-store' })
                    .then(function (r) { if (!r.ok) throw new Error('bad'); return r.json(); })
                    .then(function (d) { done(true, d); })
                    .catch(function () { done(false, null); });
            } else { statsBusy = false; }
        } catch (e) { statsBusy = false; }
    }

    // ---- 2.56.0: the Bing flyout endpoint -----------------------------------
    // www.bing.com/rewards/panelflyout/getuserinfo is the same-origin endpoint
    // that feeds the Rewards flyout in the Bing header. It returns the live
    // balance, the search progress, the Daily set, today's points, claimable
    // points, the tier, the stamp puzzle, streak protection, the streak bonus,
    // the daily check-in partners and the redemption catalog in one request.
    // Every promotion attribute is a string ("60", "True").
    const FLYOUT_API = '/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards';
    let flyoutBusy = false;
    let flyoutTriedAt = 0;
    function flyoutHostOk() {
        try {
            const h = String(location.hostname || '');
            // 2.58.0: the flyout endpoint answers on rewards.bing.com too
            // (same origin), and the old API is 401: it is the live source.
            return /(^|\.)bing\.com$/i.test(h);
        } catch (e) { return false; }
    }
    // 2.62.0: the flyout Daily set dates follow the Bing day (Pacific), not
    // the local date. In a timezone ahead of Pacific the local date is one
    // day early between midnight and the rollover (2 AM Central).
    function flyoutTodaySlash(now) {
        const t = now == null ? Date.now() : now;
        try {
            const key = dailyDayKey(t);
            const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
            if (m) return m[2] + '/' + m[3] + '/' + m[1];
        } catch (e) { /* fall back to the local date */ }
        const d = new Date(t);
        const pad = function (n) { return String(n).padStart(2, '0'); };
        return pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear();
    }
    function flyoutNum(v) {
        const n = parseFloat(v);
        return Number.isFinite(n) ? n : 0;
    }
    function flyoutTrue(v) {
        return String(v).toLowerCase() === 'true';
    }
    function flyoutPromotions(data) {
        const info = data && data.userInfo && typeof data.userInfo === 'object' ? data.userInfo : {};
        return Array.isArray(info.promotions) ? info.promotions : [];
    }
    function flyoutSearchProgress(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const found = list.filter(function (p) { return p && p.attributes && p.attributes.type === 'search'; });
        if (!found.length) return null;
        const a = found[0].attributes || {};
        const progress = flyoutNum(a.progress);
        const max = flyoutNum(a.max) || flyoutNum(a.originalmax);
        if (!(max > 0)) return null;
        const out = { progress: progress, max: max, complete: flyoutTrue(a.complete) || progress >= max };
        // 2.57.0: a limited-time promo can double the points per search
        // (SearchMultiplier "2"); the plan must use the boosted value.
        const mult = flyoutNum(a.SearchMultiplier || a.searchMultiplier);
        if (mult > 1) out.multiplier = mult;
        return out;
    }
    // 2.84.0: the flyout explore cards say when the next cards open
    // (locked_category_criteria: "tomorrow").
    function exploreUnlockNote(a) {
        const lc = String((a && a.locked_category_criteria) || '').trim().toLowerCase();
        if (!lc) return '';
        if (lc === 'tomorrow') return 'unlocks tomorrow';
        const m = lc.match(/^(?:in\s+)?(\d+)\s+days?$/);
        if (m) return 'unlocks in ' + m[1] + (m[1] === '1' ? ' day' : ' days');
        return '';
    }
    // 2.59.0: the Explore on Bing cards from the flyout: clean title, the real
    // description, the search hint and whether the card is open today
    // (is_unlocked) or already done. The /earn DOM cards carry no lock state.
    function flyoutExploreOffers(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const out = [];
        list.forEach(function (p) {
            if (!p || !p.name || !/exploreonbing_activation/i.test(String(p.name))) return;
            const a = p.attributes || {};
            const id = String(a.offerid || p.name);
            if (!id) return;
            out.push({
                offerId: id,
                title: String(a.title || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80),
                description: String(a.description || '').replace(/\s+/g, ' ').trim().slice(0, 200),
                hint: String(a.searchHintCategory || '').replace(/\s+/g, ' ').trim().slice(0, 60),
                points: flyoutNum(a.max),
                unlocked: flyoutTrue(a.is_unlocked),
                inProgress: flyoutTrue(a.isInProgress),
                complete: flyoutTrue(a.complete),
                unlockNote: flyoutTrue(a.is_unlocked) ? '' : exploreUnlockNote(a),
                destination: String(a.destination || '')
            });
        });
        return out;
    }
    // 2.61.0: the Explore on Bing cards with their report data from the flyout
    // JSON (flyoutResult.exploreOnBingPromotions). Each card has the fresh hash
    // and the activity type the flyout sends to /msrewards/api/v1/reportactivity
    // when the card is clicked. That call starts the card (isInProgress).
    function flyoutExploreReport(data) {
        const fr = data && data.flyoutResult && typeof data.flyoutResult === 'object' ? data.flyoutResult : null;
        const list = fr && Array.isArray(fr.exploreOnBingPromotions) ? fr.exploreOnBingPromotions : [];
        if (!list.length) return null;
        const cards = [];
        list.forEach(function (p) {
            if (!p || !p.name) return;
            const a = p.attributes && typeof p.attributes === 'object' ? p.attributes : {};
            const title = String(a.title || p.title || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
            cards.push({
                offerId: String(p.name),
                title: title,
                description: String(a.description || p.description || '').replace(/\s+/g, ' ').trim().slice(0, 200),
                hint: String(a.searchHintCategory || '').replace(/\s+/g, ' ').trim().slice(0, 60),
                activityType: String(p.activityType || 'bingredirect'),
                hash: String(p.hash || ''),
                isRewardable: p.isRewardable !== false,
                unlocked: flyoutTrue(a.is_unlocked),
                complete: flyoutTrue(a.complete) || p.complete === true,
                inProgress: flyoutTrue(a.isInProgress),
                points: flyoutNum(a.max),
                unlockNote: flyoutTrue(a.is_unlocked) ? '' : exploreUnlockNote(a),
                destination: String(a.destination || '')
            });
        });
        if (!cards.length) return null;
        return {
            channel: String(data.channel || 'BingFlyout'),
            partnerId: String(data.partnerId || 'BingRewards'),
            userId: String(data.userId || ''),
            cards: cards
        };
    }
    // 2.62.0: the Keep earning cards from the flyout: every open urlreward
    // card with points (the same cards the /earn page shows in Keep earning).
    // The Daily set, Explore, Star bonus, punch cards and redeem cards have
    // their own lists and are skipped here.
    function flyoutMoreOffers(promos, morePromos) {
        const list = Array.isArray(promos) ? promos : [];
        // 2.64.0: the flyoutResult.morePromotions list carries the hash of each
        // card; the report endpoint credits the card with it.
        const hashes = {};
        (Array.isArray(morePromos) ? morePromos : []).forEach(function (p) {
            if (!p) return;
            const a = p.attributes && typeof p.attributes === 'object' ? p.attributes : {};
            const id = String(a.offerid || p.name || '');
            const h = String(p.hash || a.hash || '');
            if (id && h) hashes[id] = h;
        });
        const out = [];
        const seen = {};
        list.forEach(function (p) {
            if (!p || !p.attributes) return;
            const a = p.attributes;
            if (String(a.type || '').toLowerCase() !== 'urlreward') return;
            if (flyoutTrue(a.hidden)) return;
            if (a.daily_set_date) return;
            const id = String(a.offerid || p.name || '');
            if (!id || seen[id]) return;
            const pts = flyoutNum(a.max);
            if (!(pts > 0)) return;
            if (/^Gamification_DailySet_/i.test(id)) return;
            if (/exploreonbing|visualsearch/i.test(id)) return;
            // 2.65.0: HVA cards (the wallpaper card, the Star bonus card) are
            // one-time action cards, not daily Keep earning cards: the report
            // and the app list do not credit them, so they never show as
            // pending work or count in the points left today.
            if (/HVA/i.test(id)) return;
            if (/Weekly_Bonus_Flyout|Star.?Bonus/i.test(id)) return;
            if (/pcparent|pcchild|punchcard/i.test(id)) return;
            if (/Install_RewardsApp/i.test(id)) return;
            if (/\/redeem\//i.test(String(a.destination || ''))) return;
            if (/(redeem|claim)/i.test(id)) return;
            if (/search/i.test(id) && /(day|streak|\dx)/i.test(id)) return;
            seen[id] = true;
            out.push({
                offerId: id,
                title: String(a.title || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || id,
                points: pts,
                complete: flyoutTrue(a.complete),
                destination: String(a.destination || ''),
                hash: String(p.hash || a.hash || hashes[id] || '')
            });
        });
        return out;
    }
    // 2.62.0: the Level up tasks from level_info (the hva_* fields): the same
    // six tasks the /earn page shows in the Level up section, with the real
    // progress (days done of the streak, or the one-time action).
    function flyoutLevelTasks(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) { return x && x.name === 'level_info'; });
        if (!p) return null;
        const a = p.attributes || {};
        const defs = [
            { key: 'dailyset', title: 'Complete the Daily Set for 7 days in a row' },
            { key: 'dailystreaks_bing', title: 'Search with Bing for 7 days in a row' },
            { key: 'dailystreaks_mobile', title: 'Check in to Bing app for 7 days in a row' },
            { key: 'dse', title: 'Set Bing as your default search engine for 14 days' },
            { key: 'gamepass', title: 'Get XBOX Game Pass Ultimate' },
            { key: 'mastercard', title: 'Get Gold with Xbox Mastercard' }
        ];
        const out = [];
        defs.forEach(function (d) {
            const pre = 'hva_' + d.key + '_';
            if (a[pre + 'display'] != null && !flyoutTrue(a[pre + 'display'])) return;
            const daysMax = flyoutNum(a[pre + 'days_max']);
            const days = flyoutNum(a[pre + 'days']);
            const doneMax = flyoutNum(a[pre + 'completed_max']);
            const doneAmt = flyoutNum(a[pre + 'completed_amount']);
            const complete = flyoutTrue(a[pre + 'completed']) || (doneMax > 0 && doneAmt >= doneMax);
            let max = 0;
            let done = 0;
            if (daysMax > 0) { max = daysMax; done = Math.max(0, Math.min(daysMax, days)); }
            else if (doneMax > 0) { max = doneMax; done = Math.max(0, Math.min(doneMax, doneAmt)); }
            if (!(max > 0)) return;
            out.push({ key: d.key, title: d.title, done: done, max: max, complete: complete || done >= max });
        });
        return out.length ? out : null;
    }
    // 2.66.0: the monthly bonuses from level_info: the level bonus (700 pts
    // for Gold), the default search engine bonus (350 pts) and the Star bonus
    // (up to 3500 pts), plus the level-up actions done this month.
    function flyoutMonthlyBonuses(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) { return x && x.name === 'level_info'; });
        if (!p) return null;
        const a = p.attributes || {};
        const stateOf = function (v) { return String(v || '').trim().toUpperCase(); };
        const doneOf = function (s) { return /^(COMPLETE|COMPLETED|CLAIMED)$/.test(s); };
        const out = {};
        const lvlMax = flyoutNum(a.program_restructure_monthly_level_bonus_max) || flyoutNum(a.pointclaim_progress_levelbonus);
        if (lvlMax > 0) {
            const state = stateOf(a.program_restructure_monthly_level_bonus_state);
            out.level = { points: lvlMax, done: doneOf(state), state: state };
        }
        const dseMax = flyoutNum(a.program_restructure_monthly_dse_bonus_max);
        if (dseMax > 0) {
            const state = stateOf(a.program_restructure_monthly_dse_bonus_state);
            out.dse = { points: dseMax, done: doneOf(state), state: state };
        }
        const starMax = flyoutNum(a.program_restructure_good_user_bonus_max);
        if (starMax > 0) {
            const state = stateOf(a.program_restructure_good_user_bonus_state);
            out.star = { points: starMax, progress: flyoutNum(a.program_restructure_good_user_bonus_progress), done: doneOf(state), state: state };
        }
        if (a.level_up_actions_progress != null && String(a.level_up_actions_progress).trim() !== '') {
            const m = /complete\s+(\d+)\s+level-up activities/i.exec(String(a.level_tasks || ''));
            out.actions = { done: flyoutNum(a.level_up_actions_progress), need: m ? Number(m[1]) : 0 };
        }
        return Object.keys(out).length ? out : null;
    }
    // 2.91.0: the 2026 redemption discount coupon from the flyout. The coupon
    // is based on the level on the last day of the previous month
    // (last_month_level_estimate) and the amounts live in level_benefits
    // (RedemptionDiscountCoupons: Silver 100, Gold 200). Falls back to the
    // tier table when the benefits list is missing.
    function flyoutCoupon(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const li = list.find(function (x) { return x && x.name === 'level_info'; });
        const la = li && li.attributes ? li.attributes : {};
        const levelKey = String(la.last_month_level_estimate || la.level || '').trim();
        const lb = list.find(function (x) { return x && x.name === 'level_benefits'; });
        let points = 0;
        let tier = '';
        if (lb && lb.attributes && lb.attributes.benefits) {
            try {
                const arr = typeof lb.attributes.benefits === 'string' ? JSON.parse(lb.attributes.benefits) : lb.attributes.benefits;
                const row = Array.isArray(arr) ? arr.find(function (b) { return b && b.key === 'RedemptionDiscountCoupons'; }) : null;
                const map = row && row.supportedLevels && typeof row.supportedLevels === 'object' ? row.supportedLevels : null;
                if (map) {
                    const key = levelKey || String(la.level || '').trim();
                    if (key && map[key] != null) {
                        points = flyoutNum(map[key]);
                        const t = tierOf(key);
                        tier = t ? t.name : '';
                    }
                }
            } catch (e) { points = 0; }
        }
        if (!(points > 0)) {
            const t = tierOf(levelKey || la.level);
            if (t && TIER_COUPON[t.level] > 0) { points = TIER_COUPON[t.level]; tier = t.name; }
        }
        if (!(points > 0)) return null;
        return { points: Math.round(points), level: tier || '' };
    }
    function flyoutDailySet(promos, todaySlash) {
        const list = Array.isArray(promos) ? promos : [];
        const all = list.filter(function (p) { const a = p && p.attributes; return a && a.daily_set_date && !flyoutTrue(a.hidden); });
        if (!all.length) return null;
        const key = function (d) { return String(d).replace(/^(\d+)\/(\d+)\/(\d+)$/, '$3$1$2'); };
        let items = all.filter(function (p) { return p.attributes.daily_set_date === todaySlash; });
        if (!items.length) {
            const first = all.map(function (p) { return key(p.attributes.daily_set_date); }).sort()[0];
            items = all.filter(function (p) { return key(p.attributes.daily_set_date) === first; });
        }
        if (!items.length) return null;
        const done = items.filter(function (p) { return flyoutTrue(p.attributes.complete); }).length;
        // 2.57.0: the points still open today and the card list, so the panel
        // can show the Daily set chips on Bing pages and count the points left.
        let pointsLeft = 0;
        const cards = [];
        items.forEach(function (p, i) {
            const a = p.attributes || {};
            const isDone = flyoutTrue(a.complete);
            if (!isDone) pointsLeft += flyoutNum(a.max);
            const title = String(a.title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
            if (title) cards.push({ id: 'flyout-' + i, title: title, points: flyoutNum(a.max), done: isDone });
        });
        return { done: done, max: items.length, pointsLeft: pointsLeft, cards: cards };
    }
    // 2.81.0: tomorrow's Daily set cards from the flyout (the list carries the
    // next day when the rollover is close): how many cards and how many points.
    function flyoutDailySetNext(promos, todaySlash) {
        const list = Array.isArray(promos) ? promos : [];
        const all = list.filter(function (p) { const a = p && p.attributes; return a && a.daily_set_date && !flyoutTrue(a.hidden); });
        if (!all.length) return null;
        const key = function (d) { return String(d).replace(/^(\d+)\/(\d+)\/(\d+)$/, '$3$1$2'); };
        const cmp = function (a, b) { const ka = key(a); const kb = key(b); return ka < kb ? -1 : (ka > kb ? 1 : 0); };
        let day = todaySlash;
        if (!all.some(function (p) { return p.attributes.daily_set_date === todaySlash; })) {
            day = all.map(function (p) { return p.attributes.daily_set_date; }).sort(cmp)[0];
        }
        const nextDays = all.filter(function (p) { return key(p.attributes.daily_set_date) > key(day); }).map(function (p) { return p.attributes.daily_set_date; }).sort(cmp);
        if (!nextDays.length) return null;
        const nextDay = nextDays[0];
        const cards = all.filter(function (p) { return p.attributes.daily_set_date === nextDay; });
        if (!cards.length) return null;
        let points = 0;
        cards.forEach(function (p) { points += flyoutNum(p.attributes.max); });
        return { date: nextDay, cards: cards.length, points: points };
    }
    function flyoutLevel(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) { return x && x.name === 'level_info'; });
        if (!p) return null;
        const a = p.attributes || {};
        const out = {};
        if (a.todays_points != null) out.today = flyoutNum(a.todays_points);
        const pps = flyoutNum(a.points_per_pc_search || a.points_per_pc_search_new_levels);
        if (pps >= 1 && pps <= 20) out.pointsPerSearch = Math.round(pps);
        const raw = String(a.claimable_points_breakdown || '').trim();
        if (raw.charAt(0) === '{') {
            try { const j = JSON.parse(raw); const n = flyoutNum(j.TotalClaimablePoints); if (n >= 0) out.claimable = n; } catch (e) { /* not json */ }
        }
        const keys = String(a.level_keys || '').split(';');
        const values = String(a.level_values || '').split(';');
        const idx = keys.indexOf(String(a.level || ''));
        const name = idx >= 0 && values[idx] ? values[idx].trim() : '';
        let t = tierOf(a.level);
        if (!t && idx >= 0) t = tierOf(String(idx + 1));
        if (!t && name) t = tierOf(name);
        if (t) { out.tier = t.name; out.tierLevel = t.level; }
        const max = flyoutNum(a.max);
        if (max > 0) out.levelProgress = { progress: flyoutNum(a.progress), max: max, name: name || (t ? t.name : '') };
        // 2.66.0: progress is the points earned this month and
        // current_year_progress the points earned this year: real numbers for
        // the panel on Bing pages (the page itself has no month/year there).
        if (a.progress != null && String(a.progress).trim() !== '' && Number.isFinite(Number(a.progress))) out.month = flyoutNum(a.progress);
        if (a.current_year_progress != null && String(a.current_year_progress).trim() !== '' && Number.isFinite(Number(a.current_year_progress))) out.year = flyoutNum(a.current_year_progress);
        return out;
    }
    function flyoutStamps(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) { return x && x.attributes && x.attributes.type === 'daily_checkin'; });
        if (!p) return null;
        const a = p.attributes || {};
        const max = flyoutNum(a.activity_max);
        if (!(max > 0)) return null;
        return { done: flyoutNum(a.activityProgress), max: max, points: flyoutNum(a.point_max) };
    }
    function flyoutProtection(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) { return x && x.attributes && x.attributes.type === 'StreakProtection'; });
        if (!p) return null;
        const streak = flyoutNum(p.attributes.streakCount);
        const todayDone = flyoutTrue(p.attributes.isTodayStreakComplete);
        // 2.57.0: the promo also says when the protection toggle is off, so the
        // panel can warn about it instead of hiding the card.
        if (!flyoutTrue(p.attributes.streakProtectionStatus)) {
            const out = { days: 0, streak: streak, todayDone: todayDone, on: false };
            // 2.62.0: the flyout adds the used-up card when all the protection
            // days are gone this year: the toggle cannot be turned on.
            const usedUp = list.some(function (x) { return x && /StreakProtectionUsedUp/i.test(String(x.name || '')); });
            if (usedUp) out.usedUp = true;
            // 2.76.0: the account can turn the toggle on (not used up yet):
            // keep the flyout promo hash so the script can turn it on by itself.
            if (!usedUp && flyoutTrue(p.attributes.isStreakProtectionOnEligible) && p.hash) {
                out.eligible = true;
                out.offerId = String(p.name || '');
                out.hash = String(p.hash || '');
                out.activityType = String(p.activityType || 'streakprotection');
            }
            return out;
        }
        const days = flyoutNum(p.attributes.remainingDays);
        if (!(days > 0)) return null;
        return { days: days, streak: streak, todayDone: todayDone };
    }
    // 2.76.0: turn streak protection on by itself when the account can (the
    // flyout says isStreakProtectionOnEligible and the toggle is off). The
    // flyout promo hash goes to the same report endpoint the flyout uses for
    // its cards. Once per Bing day; used-up accounts and accounts with the
    // toggle already on are skipped.
    const PROTECT_TRIED_KEY = 'ra_protect_tried_v1';
    let protectBusy = false;
    function protectEligible(st) {
        const p = st && st.streakProtection;
        return !!(p && p.on === false && p.eligible === true && p.usedUp !== true && p.hash && p.offerId);
    }
    async function maybeEnableStreakProtection() {
        if (protectBusy) return false;
        if (!protectEligible(stats)) return false;
        if (typeof reportFlyoutActivity !== 'function') return false;
        const tried = readTriedIds(PROTECT_TRIED_KEY);
        if (tried.indexOf('protect') >= 0) return false;
        const p = stats.streakProtection;
        protectBusy = true;
        try {
            const ok = await reportFlyoutActivity(window, { offerId: p.offerId, hash: p.hash, activityType: p.activityType || 'streakprotection' }, flyoutCtx);
            if (ok) {
                writeTriedIds(PROTECT_TRIED_KEY, tried.concat(['protect']));
                try { flashStatus('Streak protection is on'); } catch (e) { /* optional */ }
                try { noteAct('Streak protection on', 0); } catch (e) { /* optional */ }
                try { if (typeof fetchFlyoutStats === 'function') fetchFlyoutStats(true); } catch (e) { /* optional */ }
            }
            return ok;
        } finally { protectBusy = false; }
    }
    function flyoutStreakBonus(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const live = list.find(function (p) {
            const a = p && p.attributes;
            if (!a || a.type !== 'streakbonus') return false;
            const total = flyoutNum(a.activity_max);
            return total > 0 && flyoutNum(a.activity_progress) <= total;
        });
        if (!live) return null;
        const a = live.attributes || {};
        const total = flyoutNum(a.activity_max);
        const text = String(a.description || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
        const nums = (text.match(/\d+/g) || []).map(Number);
        const prize = nums.reduce(function (m, n) { return n > m ? n : m; }, 0);
        return { done: flyoutNum(a.activity_progress), total: total, points: prize > total ? prize : 0, text: text };
    }
    // 2.60.0: the 2026 Star bonus card from the flyout: "You're on track for
    // Star bonus points", progress 50 of 3500 this month for Gold.
    function flyoutStarBonus(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) {
            const a = x && x.attributes;
            if (!a) return false;
            const id = String(x.name || a.offerid || '');
            if (!/Weekly_Bonus_Flyout|Star.?Bonus/i.test(id)) return false;
            const max = flyoutNum(a.max);
            return max > 0 && flyoutNum(a.progress) <= max;
        });
        if (!p) return null;
        const a = p.attributes || {};
        const text = String(a.description || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
        return { done: flyoutNum(a.progress), max: flyoutNum(a.max), text: text };
    }
    function flyoutCheckIn(promos, strings) {
        const list = Array.isArray(promos) ? promos : [];
        const promo = list.find(function (p) { return p && p.attributes && p.attributes.type === 'daily_checkin'; });
        if (!promo) return null;
        const a = promo.attributes || {};
        const dict = strings && typeof strings === 'object' ? strings : {};
        const partners = Object.keys(a).map(function (k) { return /^partner_(.+)_totalSteps$/.exec(k); }).filter(Boolean).map(function (m) {
            const k = m[1];
            const tpl = dict[a['partner_' + k + '_title']] || '';
            const label = tpl.replace('{0}', a['partner_' + k + '_titleArg0'] || '0').replace('{1}', a['partner_' + k + '_titleArg1'] || '0') || (k.charAt(0).toUpperCase() + k.slice(1));
            const pts = String(a['partner_' + k + '_points'] || '').match(/\d+/g) || [];
            return {
                key: k,
                label: label,
                done: flyoutTrue(a['partner_' + k + '_completed']),
                step: flyoutNum(a['partner_' + k + '_currentStep']),
                total: flyoutNum(a['partner_' + k + '_totalSteps']),
                prize: pts.length ? flyoutNum(pts[pts.length - 1]) : 0,
                // 2.68.0: a partner whose toggle is deactivated (the Edge
                // streak) is off, like the RSC streak isEnabled false on /earn.
                enabled: String(a['partner_' + k + '_streakEnabled'] || '').toLowerCase() !== 'false' && !/deactivated/i.test(String(a['partner_' + k + '_toggleDescription'] || '')),
                // 2.85.0: streakEnabled false means the partner is not offered
                // for this account (Outlook, Visual Search): not a streak.
                offered: String(a['partner_' + k + '_streakEnabled'] || '').toLowerCase() !== 'false',
                priority: flyoutNum(a['partner_' + k + '_cardPriority']),
                url: String(a['partner_' + k + '_destinationUrl'] || '')
            };
        });
        // 2.57.0: enabled ladders first, then the ones done on Bing itself
        // (search, daily set, app, Edge), then the rest in Bing's order.
        const order = ['bing', 'dset', 'sapphire', 'edge'];
        const rank = function (k) { const i = order.indexOf(k); return i < 0 ? order.length : i; };
        partners.sort(function (x, y) {
            return (Number(y.enabled) - Number(x.enabled)) || (rank(x.key) - rank(y.key)) || (x.priority - y.priority);
        });
        return partners.length ? partners : null;
    }
    function flyoutStatsFrom(data, todaySlash) {
        const out = {};
        if (!data || typeof data !== 'object') return out;
        const info = data.userInfo && typeof data.userInfo === 'object' ? data.userInfo : {};
        if (data.isRewardsUser === false || info.errorCode) { out.signedIn = false; return out; }
        const promos = flyoutPromotions(data);
        if (info.balance != null && Number.isFinite(Number(info.balance))) { out.points = flyoutNum(info.balance); out.signedIn = true; }
        const search = flyoutSearchProgress(promos);
        if (search) { out.desktop = search.progress; out.desktopMax = search.max; }
        // 2.81.0: the search promo doubles the daily cap today (2x searches).
        if (search && search.multiplier > 1) out.multiplier = search.multiplier;
        const ds = flyoutDailySet(promos, todaySlash);
        if (ds) {
            out.dailySetDone = ds.done;
            out.dailySetMax = ds.max;
            if (ds.pointsLeft != null) out.dailySetPointsLeft = ds.pointsLeft;
            if (ds.cards && ds.cards.length) out.dailySetCards = ds.cards;
        }
        // 2.81.0: tomorrow's Daily set cards (the flyout list carries the next
        // day when the rollover is close): count and points for the tooltip.
        if (typeof flyoutDailySetNext === 'function') {
            const next = flyoutDailySetNext(promos, todaySlash);
            if (next) out.dailySetTomorrow = next;
        }
        const lvl = flyoutLevel(promos);
        if (lvl) Object.keys(lvl).forEach(function (k) { out[k] = lvl[k]; });
        // 2.58.0: SearchMultiplier doubles the daily search CAP (max 200 vs
        // originalmax 100), not the points each search pays: the live promo
        // says "5 points per search" and each search adds 5 points.
        if (lvl && lvl.claimable == null) {
            const li = promos.find(function (x) { return x && x.name === 'level_info'; });
            const raw = li && li.attributes ? String(li.attributes.claimable_points_breakdown || '') : '';
            if (/no points claim/i.test(raw)) out.claimable = 0;
        }
        const stamps = flyoutStamps(promos);
        if (stamps) out.stamps = stamps;
        const prot = flyoutProtection(promos);
        if (prot) {
            out.streakProtection = prot;
            // 2.57.0: the protection card carries the real streak in days.
            if (prot.streak > 0) out.streak = prot.streak;
        }
        const bonus = flyoutStreakBonus(promos);
        if (bonus) out.streakBonus = bonus;
        const star = flyoutStarBonus(promos);
        if (star) out.starBonus = star;
        const checkIn = flyoutCheckIn(promos, data.localizedStrings);
        if (checkIn) out.checkIn = checkIn;
        const explore = flyoutExploreOffers(promos);
        if (explore.length) out.exploreCards = explore;
        const rep = flyoutExploreReport(data);
        if (rep) out.exploreReport = rep;
        // 2.62.0: the Keep earning cards and the Level up tasks from the flyout.
        // 2.64.0: the hashes come from flyoutResult.morePromotions.
        const moreList = data.flyoutResult && Array.isArray(data.flyoutResult.morePromotions) ? data.flyoutResult.morePromotions : null;
        const more = flyoutMoreOffers(promos, moreList);
        if (more.length) out.moreOffers = more;
        const tasks = flyoutLevelTasks(promos);
        if (tasks) out.levelTasks = tasks;
        // 2.66.0: the monthly bonuses (level bonus, default search engine
        // bonus, Star bonus) and the level-up actions done this month.
        const monthly = flyoutMonthlyBonuses(promos);
        if (monthly) out.monthlyBonuses = monthly;
        // 2.91.0: the 2026 monthly redemption discount coupon (Silver 100, Gold 200).
        if (typeof flyoutCoupon === 'function') {
            const coupon = flyoutCoupon(promos);
            if (coupon) out.coupon = coupon;
        }
        const items = catalogItemsFrom({ catalog: { catalogItems: info.catalogItems } });
        if (items.length) out.catalogItems = items;
        return out;
    }
    function fetchFlyoutStats(force) {
        const now = Date.now();
        if (flyoutBusy || (!force && now - flyoutTriedAt < 15000)) return;
        if (!flyoutHostOk() || typeof fetch !== 'function') return;
        flyoutBusy = true;
        flyoutTriedAt = now;
        const done = function (ok, data) {
            flyoutBusy = false;
            if (!ok || !data) return;
            try {
                // 2.64.0: the report context (channel, partner, user) for the
                // Keep earning cards the app list does not have.
                if (typeof flyoutReportCtx === 'function') flyoutCtx = flyoutReportCtx(data);
                const out = flyoutStatsFrom(data, flyoutTodaySlash());
                // 2.64.0: the cards credited today stay done even when the
                // flyout list still shows them open.
                try {
                    if (Array.isArray(out.moreOffers) && typeof flyoutDoneToday === 'function') {
                        const doneIds = flyoutDoneToday();
                        if (doneIds.length) out.moreOffers.forEach(function (o) { if (o && doneIds.indexOf(o.offerId) >= 0) o.complete = true; });
                    }
                } catch (e) { /* optional */ }
                if (out.signedIn === false) { stats.signedIn = false; delete out.signedIn; }
                if (out.catalogItems) {
                    const items = out.catalogItems;
                    delete out.catalogItems;
                    // 2.80.0: the flyout list is the rich one (dollar titles and
                    // ratios); it replaces a redeem page list right away.
                    if (items.length && (!catalog.length || catalog.source !== 'flyout' || (catalogAt && Date.now() - catalogAt > CATALOG_TTL_MS))) {
                        // 2.86.0: an auto goal picked from the poor redeem page
                        // list is picked again from the rich flyout list.
                        const fromRedeem = catalog.source === 'redeem';
                        noteCatalog(items);
                        catalog = items;
                        catalogAt = Date.now();
                        catalog.source = 'flyout';
                        writeJsonKey(CATALOG_KEY, { at: catalogAt, items: items, source: 'flyout' });
                        if (fromRedeem && typeof goalState !== 'undefined' && goalState && goalState.auto && typeof writeGoal === 'function') { goalState = null; writeGoal(null); }
                        autoPickGoal();
                    }
                }
                if (Object.keys(out).length) {
                    mergeStats(out, 'flyout');
                    recordPointsSnapshot(stats.points, stats.lifetime, stats.today);
                    maybeClaim();
                    // 2.76.0: turn streak protection on by itself when the
                    // account can (the toggle is off and not used up).
                    try { if (typeof maybeEnableStreakProtection === 'function') maybeEnableStreakProtection(); } catch (e) { /* optional */ }
                    // 2.58.0: the flyout numbers decide the Daily set right
                    // away: no worker tab when the set is done.
                    try { if (typeof maybeDailySet === 'function') maybeDailySet(); } catch (e) { /* optional */ }
                    // 2.64.0: the Keep earning cards the app list does not have.
                    // While the app pass runs it claims the list cards first;
                    // the flyout pass then only tries what is left.
                    try { if (typeof completeFlyoutMoreOffers === 'function' && !(typeof dapiBusy !== 'undefined' && dapiBusy)) completeFlyoutMoreOffers(false); } catch (e) { /* optional */ }
                    render();
                    fetchSiteGoal(false);
                }
            } catch (e) { /* unexpected shape */ }
        };
        try {
            // 2.86.0: the flyout answer on rewards.bing.com clears the Rewards
            // session cookie (rn_S), and then the next click on the Rewards
            // site does a full sign-in redirect. The same answer from
            // www.bing.com does not clear it, so Rewards pages read the
            // flyout from www.bing.com with GM_xmlhttpRequest.
            const rewardsHost = /^rewards\.bing\.com$/i.test(String(location.hostname || ''));
            if (rewardsHost && typeof GM_xmlhttpRequest === 'function') {
                fetchFlyoutJson().then(function (d) { done(!!d, d); });
                return;
            }
            fetch(FLYOUT_API, { credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store' })
                .then(function (r) { if (!r.ok) throw new Error('bad'); return r.json(); })
                .then(function (d) { done(true, d); })
                .catch(function () { done(false, null); });
        } catch (e) { flyoutBusy = false; }
    }

    // ---- 2.63.0: the Bing app channel (dapi) --------------------------------
    // The Bing app can claim the Keep earning cards, the daily check-in and
    // the read-to-earn task. It uses an OAuth token from the Microsoft
    // account (the Bing app client id). The login.live.com cookies redirect
    // the authorize URL straight to the code, so the token is silent: no
    // window, no click. The token stays in GM storage and is never logged.
    const DAPI_KEY = 'ra_dapi_v1';                 // { refresh, access, exp }
    const DAPI_TRIED_KEY = 'ra_dapi_tried_v1';     // { day, ids } cards tried today
    const DAPI_CHECKIN_KEY = 'ra_dapi_checkin_v1'; // Bing day of the last check-in
    const DAPI_CLIENT_ID = '0000000040170455';
    const DAPI_REDIRECT = 'https://login.live.com/oauth20_desktop.srf';
    const DAPI_SCOPE = 'service::prod.rewardsplatform.microsoft.com::MBI_SSL';
    const DAPI_AUTH_URL = 'https://login.live.com/oauth20_authorize.srf?client_id=' + DAPI_CLIENT_ID + '&scope=' + encodeURIComponent(DAPI_SCOPE) + '&response_type=code&redirect_uri=' + encodeURIComponent(DAPI_REDIRECT);
    const DAPI_TOKEN_URL = 'https://login.live.com/oauth20_token.srf';
    const DAPI_ME_URL = 'https://prod.rewardsplatform.microsoft.com/dapi/me?channel=SAAndroid&options=613';
    const DAPI_ACT_URL = 'https://prod.rewardsplatform.microsoft.com/dapi/me/activities';
    const DAPI_APPID = 'SAAndroid/34.3.441014006';
    const DAPI_UA = 'Mozilla/5.0 (Linux; Android 16; MEIZU 20 Build/BQ2A.251110.001-BP2A.250605.031.A3; ) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/150.0.7871.181 Mobile Safari/537.36 BingSapphire/34.3.441014006';
    const DAPI_CHECKIN_ID = 'Gamification_Sapphire_DailyCheckIn';
    const DAPI_READ_ID = 'ENUS_readarticle3_30points';
    const DAPI_READ_MAX = 10;   // 10 calls a day, 3 points each (30 points)
    const DAPI_READ_STEP = 3;
    const DAPI_READ_PER_PASS = 3;
    function dapiCodeFrom(url) {
        const m = /[?&]code=([^&#]+)/.exec(String(url || ''));
        if (!m) return '';
        try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
    }
    function dapiHeaders(token, country) {
        return {
            'user-agent': DAPI_UA,
            'authorization': 'Bearer ' + String(token || ''),
            'x-rewards-appid': DAPI_APPID,
            'x-rewards-ismobile': 'true',
            'x-rewards-country': String(country || 'us').toLowerCase(),
            'x-rewards-language': 'en',
            'x-rewards-partnerid': 'startapp',
            'x-rewards-flights': 'rwgobig',
            'accept': 'application/json',
            'content-type': 'application/json; charset=UTF-8'
        };
    }
    function dapiActivityBody(offerId, type, country, id) {
        return { amount: 1, country: String(country || 'us').toLowerCase(), id: String(id || ''), type: Number(type) || 101, channel: 'SAAndroid', attributes: { offerid: String(offerId || '') } };
    }
    function dapiJson(text) {
        try { const j = JSON.parse(String(text || '')); return j && typeof j === 'object' ? j : null; } catch (e) { return null; }
    }
    function dapiPromos(me) {
        const list = me && me.response && Array.isArray(me.response.promotions) ? me.response.promotions : [];
        const out = [];
        list.forEach(function (p) {
            if (!p || !p.attributes) return;
            const a = p.attributes;
            const id = String(a.offerid || p.name || '');
            if (!id) return;
            const pts = flyoutNum(a.max);
            const prog = flyoutNum(a.progress);
            out.push({
                offerId: id,
                title: String(a.title || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || id,
                points: pts,
                progress: prog,
                complete: String(a.complete).toLowerCase() === 'true' || (pts > 0 && prog >= pts),
                type: String(a.type || '').toLowerCase(),
                destination: String(a.destination || '')
            });
        });
        return out;
    }
    function dapiCountry(me) {
        const a = me && me.response && me.response.profile && me.response.profile.attributes ? me.response.profile.attributes : {};
        const c = String(a.country || '').toLowerCase();
        return /^[a-z]{2}$/.test(c) ? c : 'us';
    }
    // The cards the app channel can claim: open urlreward cards with points
    // (Keep earning cards, old Daily set quizzes) and the one-time Sapphire
    // app bonus offers. Explore cards have their own flow. Today's and future
    // Daily set cards stay for the website flow: the app claim completes the
    // cards but does not mark the Daily Set check-in partner, so the check-in
    // streak would break. The website server action marks it.
    function dapiClaimable(promos, todayYmd) {
        const list = Array.isArray(promos) ? promos : [];
        const today = String(todayYmd || '');
        const out = [];
        list.forEach(function (o) {
            if (!o || !o.offerId) return;
            if (o.type !== 'urlreward' && o.type !== 'sapphire') return;
            if (o.complete) return;
            if (!(Number(o.points) > 0)) return;
            const id = String(o.offerId);
            if (/exploreonbing|visualsearch/i.test(id)) return;
            if (/pcparent|pcchild|punchcard/i.test(id)) return;
            if (/Install_RewardsApp/i.test(id)) return;
            if (/\/redeem\//i.test(o.destination || '')) return;
            if (/(redeem|claim)/i.test(id)) return;
            if (/search/i.test(id) && /(day|streak|\dx)/i.test(id)) return;
            const dm = /^Gamification_DailySet_(\d{8})_/i.exec(id);
            if (dm && (!today || dm[1] >= today)) return;
            out.push(o);
        });
        return out;
    }
    function dapiCheckInDue(promos, lastDay, today) {
        if (!today || lastDay === today) return false;
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) { return x && x.offerId === DAPI_CHECKIN_ID; });
        return !!p && !p.complete;
    }
    // 2.85.0: the read-to-earn offer id changes by market
    // (ENUS_readarticle3_30points, ...msnreadearn...): find it by name.
    function dapiReadOffer(promos) {
        const list = Array.isArray(promos) ? promos : [];
        return list.find(function (x) { return x && x.offerId === DAPI_READ_ID; })
            || list.find(function (x) { return x && /readarticle|msnreadearn/i.test(String(x.offerId || '')); })
            || null;
    }
    function dapiReadLeft(promos) {
        const p = dapiReadOffer(promos);
        if (!p || p.complete) return 0;
        const left = Math.ceil((Number(p.points) - Number(p.progress)) / DAPI_READ_STEP);
        return Math.max(0, Math.min(DAPI_READ_MAX, left));
    }
    function dapiLoad() {
        try {
            if (typeof GM_getValue !== 'function') return null;
            const v = JSON.parse(String(GM_getValue(DAPI_KEY, '') || 'null'));
            if (v && typeof v === 'object' && (v.refresh || v.access)) return v;
        } catch (e) { /* none */ }
        return null;
    }
    function dapiSave(v) {
        try { if (typeof GM_setValue === 'function') GM_setValue(DAPI_KEY, JSON.stringify(v || {})); } catch (e) { /* optional */ }
    }
    function dapiXhr(opts) {
        return new Promise(function (resolve) {
            if (typeof GM_xmlhttpRequest !== 'function') { resolve(null); return; }
            try {
                GM_xmlhttpRequest({
                    method: opts.method || 'GET',
                    url: opts.url,
                    headers: opts.headers || {},
                    data: opts.data,
                    timeout: opts.timeout || 15000,
                    onload: function (res) { resolve(res || null); },
                    onerror: function () { resolve(null); },
                    ontimeout: function () { resolve(null); }
                });
            } catch (e) { resolve(null); }
        });
    }
    async function dapiToken(force) {
        const now = Date.now();
        const cur = dapiLoad();
        if (!force && cur && cur.access && Number(cur.exp) > now + 60000) return cur.access;
        if (cur && cur.refresh) {
            const body = 'client_id=' + DAPI_CLIENT_ID + '&refresh_token=' + encodeURIComponent(cur.refresh) + '&scope=' + encodeURIComponent(DAPI_SCOPE) + '&grant_type=refresh_token';
            const res = await dapiXhr({ method: 'POST', url: DAPI_TOKEN_URL, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data: body });
            const j = dapiJson(res && res.responseText);
            if (j && j.access_token) {
                const next = { refresh: j.refresh_token || cur.refresh, access: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
                dapiSave(next);
                return next.access;
            }
            dapiSave({});
        }
        if (force) return '';
        const auth = await dapiXhr({ method: 'GET', url: DAPI_AUTH_URL, timeout: 20000 });
        const code = dapiCodeFrom(auth && (auth.finalUrl || auth.responseURL || ''));
        if (!code) return '';
        const body = 'client_id=' + DAPI_CLIENT_ID + '&code=' + encodeURIComponent(code) + '&redirect_uri=' + encodeURIComponent(DAPI_REDIRECT) + '&grant_type=authorization_code';
        const tr = await dapiXhr({ method: 'POST', url: DAPI_TOKEN_URL, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data: body });
        const j = dapiJson(tr && tr.responseText);
        if (!j || !j.access_token) return '';
        const next = { refresh: j.refresh_token || '', access: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
        dapiSave(next);
        return next.access;
    }
    async function dapiMe(token) {
        const res = await dapiXhr({ method: 'GET', url: DAPI_ME_URL, headers: dapiHeaders(token, 'us'), timeout: 15000 });
        if (!res || res.status !== 200) return null;
        const j = dapiJson(res.responseText);
        return j && j.response ? j : null;
    }
    async function dapiClaim(token, offerId, type, country) {
        const body = JSON.stringify(dapiActivityBody(offerId, type, country, dapiUuid()));
        const res = await dapiXhr({ method: 'POST', url: DAPI_ACT_URL, headers: dapiHeaders(token, country), data: body, timeout: 15000 });
        if (!res || res.status !== 200) return null;
        const j = dapiJson(res.responseText);
        if (!j || Number(j.code) !== 0) return null;
        const act = j.response && j.response.activity ? j.response.activity : {};
        return { ok: true, p: Number(act.p) || 0, dup: j.response && j.response.isDuplicate === true, balance: j.response && j.response.balance != null ? Number(j.response.balance) : null };
    }
    function dapiUuid() {
        try { if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID(); } catch (e) { /* fallback */ }
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { const r = Math.random() * 16 | 0; const v = c === 'x' ? r : (r & 0x3 | 0x8); return v.toString(16); });
    }
    function dapiSleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
    let dapiBusy = false;
    let dapiTriedAt = 0;
    let dapiOffUntil = 0;
    async function completeDapiOffers(force) {
        // 3.0.9: the Bing app channel is off. It used an Android app token
        // from a desktop browser, which looks like a bot to Microsoft.
        if (typeof DAPI_ENABLED !== 'undefined' && !DAPI_ENABLED) return false;
        const now = Date.now();
        if (dapiBusy) return false;
        if (!force && now - dapiTriedAt < 60000) return false;
        if (now < dapiOffUntil) return false;
        if (typeof GM_xmlhttpRequest !== 'function') return false;
        dapiBusy = true;
        dapiTriedAt = now;
        try {
            const token = await dapiToken(false);
            if (!token) { dapiOffUntil = now + 30 * 60000; try { noteRetry('Bing app: sign-in failed, retry in 30 min'); } catch (e) { /* optional */ } return false; }
            const me = await dapiMe(token);
            if (!me) { dapiOffUntil = now + 5 * 60000; try { noteRetry('Bing app: list failed, retry in 5 min'); } catch (e) { /* optional */ } return false; }
            const promos = dapiPromos(me);
            const country = dapiCountry(me);
            const day = dailyDayKey();
            const todayYmd = day.replace(/-/g, '');
            let gained = 0;
            let did = 0;
            // 1) the daily check-in (keeps the Bing app streak).
            let lastCheck = '';
            try { lastCheck = String(GM_getValue(DAPI_CHECKIN_KEY, '') || ''); } catch (e) { lastCheck = ''; }
            let checkInDone = lastCheck === day;
            if (dapiCheckInDue(promos, lastCheck, day)) {
                const r = await dapiClaim(token, DAPI_CHECKIN_ID, 103, country);
                if (r && r.ok) {
                    checkInDone = true;
                    try { GM_setValue(DAPI_CHECKIN_KEY, day); } catch (e) { /* optional */ }
                    if (r.p > 0) { gained += r.p; did += 1; try { flashStatus('App check-in done +' + r.p + ' pts'); } catch (e) { /* optional */ } try { noteAct('App check-in', r.p); } catch (e) { /* optional */ } }
                }
            }
            // 2) the open cards: Keep earning cards, old Daily set quizzes and
            // the one-time app bonus offers. Today's Daily set cards stay for
            // the website flow (it marks the Daily Set check-in partner).
            const tried = readTriedIds(DAPI_TRIED_KEY);
            const open = dapiClaimable(promos, todayYmd).filter(function (o) { return tried.indexOf(o.offerId) < 0; });
            const nowTried = tried.slice();
            for (let i = 0; i < open.length && i < 16; i += 1) {
                const o = open[i];
                const r = await dapiClaim(token, o.offerId, 101, country);
                if (!r) { try { noteRetry('Bing app: request failed, retry in 1 min'); } catch (e) { /* optional */ } break; }
                if (r.p > 0) {
                    gained += r.p; did += 1;
                    try { if (typeof markFlyoutDone === 'function') markFlyoutDone(o.offerId); } catch (e) { /* optional */ }
                    const label = /^Gamification_DailySet_/i.test(o.offerId) ? 'Daily set done: ' : (o.type === 'sapphire' ? 'App bonus done: ' : 'Keep earning done: ');
                    try { flashStatus(label + o.title + ' +' + r.p + ' pts'); } catch (e) { /* optional */ }
                    try { noteAct(label.replace(/ done: $/, '') + ': ' + o.title, r.p); } catch (e) { /* optional */ }
                }
                if (nowTried.indexOf(o.offerId) < 0) nowTried.push(o.offerId);
                writeTriedIds(DAPI_TRIED_KEY, nowTried);
                if (i < open.length - 1) await dapiSleep(1200);
            }
            // 3) read to earn: 3 points a call, up to 30 points a day. A few
            // calls per pass, so it never bursts.
            const readOffer = dapiReadOffer(promos);
            const readId = readOffer ? readOffer.offerId : DAPI_READ_ID;
            const readLeft = Math.min(DAPI_READ_PER_PASS, dapiReadLeft(promos));
            let readGained = 0;
            for (let i = 0; i < readLeft; i += 1) {
                const r = await dapiClaim(token, readId, 101, country);
                if (!r || !(r.p > 0)) break;
                gained += r.p; did += 1; readGained += r.p;
                if (i < readLeft - 1) await dapiSleep(1500);
            }
            if (readGained > 0) { try { flashStatus('Read to earn +' + readGained + ' pts'); } catch (e) { /* optional */ } }
            if (readGained > 0) { try { noteAct('Read to earn', readGained); } catch (e) { /* optional */ } }
            // 4) the app numbers for the panel.
            const after = await dapiMe(token);
            if (after) {
                const ap = dapiPromos(after);
                const rd = dapiReadOffer(ap);
                stats.dapi = { ok: true, at: Date.now(), balance: after.response && after.response.balance != null ? Number(after.response.balance) : null, read: rd ? { done: Number(rd.progress) || 0, max: Number(rd.points) || 0 } : null, checkIn: checkInDone, gained: gained };
            }
            if (did > 0) {
                save(); render();
                // 2.64.0: refresh the flyout right away so the panel sees the
                // cards done.
                try { if (typeof fetchFlyoutStats === 'function') fetchFlyoutStats(true); } catch (e) { /* optional */ }
            }
            // 2.64.0: the Keep earning cards the app list does not have (the
            // level-locked ones) go through the flyout report with the hash.
            try { if (typeof completeFlyoutMoreOffers === 'function') completeFlyoutMoreOffers(false); } catch (e) { /* optional */ }
            return did > 0;
        } catch (e) { return false; } finally { dapiBusy = false; }
    }

    // ---- 2.64.0: the flyout report for the Keep earning cards ---------------
    // Some Keep earning cards are not in the app list (the level-locked ones:
    // The roots of hip hop, Natural wonders, Complete this puzzle). The flyout
    // report endpoint credits them with the flyout hash, the same call the
    // Explore cards use. The hash comes from flyoutResult.morePromotions.
    const FLYOUT_TRIED_KEY = 'ra_flyout_tried_v1';
    const FLYOUT_DONE_KEY = 'ra_flyout_done_v1';
    let flyoutCtx = null;
    let flyoutMoreBusy = false;
    let flyoutMoreTriedAt = 0;
    let flyoutMoreOffUntil = 0;
    // 2.64.0: the cards credited today. The flyout can take a moment to show
    // them done, so the panel keeps them done right away.
    function flyoutDoneToday() { return readTriedIds(FLYOUT_DONE_KEY); }
    function markFlyoutDone(id) {
        const v = String(id || '');
        if (!v) return;
        const ids = readTriedIds(FLYOUT_DONE_KEY);
        if (ids.indexOf(v) < 0) { ids.push(v); writeTriedIds(FLYOUT_DONE_KEY, ids); }
    }
    function flyoutReportCtx(data) {
        if (!data || typeof data !== 'object') return null;
        return { channel: String(data.channel || 'BingFlyout'), partnerId: String(data.partnerId || 'BingRewards'), userId: String(data.userId || '') };
    }
    function flyoutCardReport(entry, ctx) {
        return new Promise(function (resolve) {
            if (!entry || !entry.hash || !entry.offerId) { resolve(null); return; }
            if (typeof GM_xmlhttpRequest !== 'function') { resolve(null); return; }
            const c = ctx || {};
            const body = JSON.stringify({
                ActivityType: entry.activityType || 'bingredirect',
                ActivitySubType: '',
                OfferId: entry.offerId,
                Channel: c.channel || 'BingFlyout',
                PartnerId: c.partnerId || 'BingRewards',
                UserId: c.userId || '',
                AuthKey: entry.hash,
                ActivityCount: 1
            });
            const done = function (res) {
                if (!res || res.status < 200 || res.status >= 300) { resolve(null); return; }
                let j = null;
                try { j = JSON.parse(String(res.responseText || '')); } catch (e) { j = null; }
                if (!j || !j.ErrorDetail || Number(j.ErrorDetail.ErrorCode) !== 0) { resolve(null); return; }
                resolve({ ok: true, earned: Number(j.EarnedCredits) || 0, complete: j.ActivityComplete === true || j.OfferComplete === true });
            };
            try {
                GM_xmlhttpRequest({
                    method: 'POST',
                    url: 'https://www.bing.com/msrewards/api/v1/reportactivity',
                    timeout: 12000,
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/plain, */*' },
                    data: body,
                    onload: done,
                    onerror: function () { resolve(null); },
                    ontimeout: function () { resolve(null); }
                });
            } catch (e) { resolve(null); }
        });
    }
    async function completeFlyoutMoreOffers(force) {
        const now = Date.now();
        if (flyoutMoreBusy) return false;
        if (!force && now - flyoutMoreTriedAt < 60000) return false;
        if (now < flyoutMoreOffUntil) return false;
        if (typeof GM_xmlhttpRequest !== 'function') return false;
        const ctx = flyoutCtx;
        const offers = Array.isArray(stats.moreOffers) ? stats.moreOffers : [];
        if (!ctx || !offers.length) return false;
        const tried = readTriedIds(FLYOUT_TRIED_KEY);
        const dapiTried = readTriedIds(DAPI_TRIED_KEY);
        const open = offers.filter(function (o) {
            return o && o.offerId && o.hash && !o.complete && tried.indexOf(o.offerId) < 0 && dapiTried.indexOf(o.offerId) < 0;
        });
        if (!open.length) return false;
        flyoutMoreBusy = true;
        flyoutMoreTriedAt = now;
        try {
            let gained = 0;
            let did = 0;
            const nowTried = tried.slice();
            for (let i = 0; i < open.length && i < 8; i += 1) {
                const o = open[i];
                const r = await flyoutCardReport({ offerId: o.offerId, hash: o.hash, activityType: 'bingredirect' }, ctx);
                if (nowTried.indexOf(o.offerId) < 0) nowTried.push(o.offerId);
                writeTriedIds(FLYOUT_TRIED_KEY, nowTried);
                if (!r) { flyoutMoreOffUntil = now + 5 * 60000; try { noteRetry('Keep earning: report failed, retry in 5 min'); } catch (e) { /* optional */ } break; }
                if (r.earned > 0) {
                    gained += r.earned; did += 1;
                    o.complete = true;
                    try { if (typeof markFlyoutDone === 'function') markFlyoutDone(o.offerId); } catch (e) { /* optional */ }
                    try { flashStatus('Keep earning done: ' + o.title + ' +' + r.earned + ' pts'); } catch (e) { /* optional */ }
                    try { noteAct('Keep earning: ' + o.title, r.earned); } catch (e) { /* optional */ }
                } else if (r.complete) {
                    o.complete = true;
                    try { if (typeof markFlyoutDone === 'function') markFlyoutDone(o.offerId); } catch (e) { /* optional */ }
                }
                if (i < open.length - 1) await dapiSleep(1200);
            }
            if (did > 0) {
                save(); render();
                try { if (typeof fetchFlyoutStats === 'function') fetchFlyoutStats(true); } catch (e) { /* optional */ }
            }
            return did > 0;
        } catch (e) { return false; } finally { flyoutMoreBusy = false; }
    }

    function refreshStats(force) {
        const now = Date.now();
        if (!force && now - stats.at < 4000) return;
        const pageData = readRewardsFromPage();
        if (onRewardsHost() && pageData.points == null && stats.points == null && pageData.claimable == null && hasSignInPrompt()) stats.signedIn = false;
        mergeStats(pageData, 'page');
        pageStats = pageData;
        pageStatsAt = Date.now();
        // 2.32.0: when the dashboard shows no usable "Daily set x/y" counter (the
        // API only returns a 0/1 summary), today's verified cards fill the goal
        // row: "Daily set 3/3" instead of "0/0" or "0/1".
        try {
            if (stats.signedIn !== false && onDashboardPage(document)) {
                const cardsNow = dailySetCollect(document);
                const dsT = state.dailySet && state.dailySet.date === dailyDayKey() ? state.dailySet : null;
                const verified = dsT && Array.isArray(dsT.done) ? dsT.done.length : 0;
                const apiMax = stats.dailySetMax != null && Number(stats.dailySetMax) >= 2 ? Number(stats.dailySetMax) : 0;
                const total = Math.max(cardsNow.length, verified, apiMax);
                if (total >= 2 && apiMax === 0 && (cardsNow.length >= 2 || (dsT && dsT.finished))) {
                    stats.dailySetMax = total;
                    stats.dailySetDone = Math.min(Math.max(verified, stats.dailySetDone != null ? Number(stats.dailySetDone) : 0), total);
                    stats.dailySetLocal = true; // derived from the cards + verified list, not a real counter
                }
            }
        } catch (e) { /* page mid-render */ }
        recordPointsSnapshot(stats.points, stats.lifetime, stats.today);
        // On the dashboard tab the API gives the numbers even before the React
        // tree finishes painting; on other pages the same-origin fetch only works
        // on rewards.bing.com, so there the page text is used on bing.com.
        if (onRewardsHost() || isBingHost()) {
            // 2.41.0: live counters on every Bing and Rewards tab, not only the dashboard.
            fetchStatsApi(!!force);
            // 2.86.0: the flyout response clears the Rewards session cookie
            // (rn_S). The flight read must go out first or it lands on /about
            // with no data and the lifetime total is lost on /earn, /redeem
            // and Bing. The dashboard already has lifetime from its own data.
            if (stats.lifetime == null) fetchFlightStats();
            // 2.56.0: on Bing pages the flyout endpoint is same-origin and gives
            // the live numbers, stamps, protection, streak bonus and check-in.
            if (flyoutHostOk()) fetchFlyoutStats(!!force);
            // 2.63.0: the Bing app channel claims the Keep earning cards, the
            // daily check-in and the read-to-earn task (throttled to 60 s).
            if (!(typeof APP_VIEWER !== 'undefined' && APP_VIEWER)) { try { if (typeof completeDapiOffers === 'function') completeDapiOffers(false); } catch (e) { /* optional */ } }
            if (onRewardsHost() && (!catalog.length || (catalogAt && Date.now() - catalogAt > CATALOG_TTL_MS))) fetchCatalog();
        }
        if (!(typeof APP_VIEWER !== 'undefined' && APP_VIEWER)) { maybeClaim(); maybeDailySet(); }
        // 2.29.0: new Daily set cards are watched like goals (once per card id).
        try {
            if (onRewardsHost() || /(^|\.)bing\.com$/i.test(location.hostname)) {
                const cards = dailySetCollect(document);
                if (cards.length) noteGoals(cards.map(function (c) { return { id: 'dset:' + c.id, title: 'Daily set · ' + (c.title || c.id) }; }));
            }
        } catch (e) { /* page mid-render */ }
        if (stats.at) render();
    }

    // 2.51.0: the counters are POINTS, not searches. The 2026 US account earns
    // 5 points per search; the page text can say another number ("5 points per
    // search"). "Desktop 20/30" means 10 points left = 2 searches, not 10.
    const POINTS_PER_SEARCH = 5;
    function pointsPerSearchOf(st) {
        const n = st && st.pointsPerSearch != null ? Number(st.pointsPerSearch) : NaN;
        return Number.isFinite(n) && n >= 1 && n <= 20 ? n : POINTS_PER_SEARCH;
    }
    // 2.16.0: searches the account still has today, from the REAL Bing counters
    // (pcSearch and mobileSearch pointProgress / pointProgressMax). null when
    // the counters have not arrived yet: the panel never invents a number.
    function searchesLeft(st) {
        if (!st) return null;
        let points = 0;
        let known = false;
        if (st.desktop != null && st.desktopMax != null) { points += Math.max(0, Number(st.desktopMax) - Number(st.desktop)); known = true; }
        if (st.mobile != null && st.mobileMax != null) { points += Math.max(0, Number(st.mobileMax) - Number(st.mobile)); known = true; }
        if (!known || !Number.isFinite(points)) return null;
        return Math.ceil(points / pointsPerSearchOf(st));
    }
    // 2.77.0: the plan is bigger than the searches left today. A finished day
    // (0 left) shows no warning: the status line already says it is done.
    function overSearchWarning(total, done, needNow) {
        if (needNow == null || Number(needNow) <= 0) return '';
        if (Number(total) - Number(done) > Number(needNow) + 1) return 'More searches than you need today (' + needNow + ' left). Extra searches may not count.';
        return '';
    }
    // 2.53.0: search points still open today from the live counters (65/200 ->
    // 135). Null when the counters are missing.
    function searchPointsLeft(st) {
        const s = st || {};
        let pts = 0;
        let known = false;
        if (s.desktop != null && s.desktopMax != null) { pts += Math.max(0, Number(s.desktopMax) - Number(s.desktop)); known = true; }
        if (s.mobile != null && s.mobileMax != null) { pts += Math.max(0, Number(s.mobileMax) - Number(s.mobile)); known = true; }
        return known && Number.isFinite(pts) ? pts : null;
    }
    // 2.53.0: the hero ring shows the real daily points when the live numbers
    // are there ("65 of 200 pts"), not the planned searches ("20 of 20"). The
    // planned searches are only the fallback while the counters are missing.
    function heroProgress(st) {
        const st2 = st || {};
        // 2.54.0: use whichever counters exist (desktop, mobile or both).
        const hasDesk = st2.desktop != null && st2.desktopMax != null && Number(st2.desktopMax) > 0;
        const hasMob = st2.mobile != null && st2.mobileMax != null && Number(st2.mobileMax) > 0;
        const hasPts = (hasDesk || hasMob) && st2.signedIn !== false;
        if (hasPts) {
            const donePts = (hasDesk ? Math.max(0, Number(st2.desktop)) : 0) + (hasMob ? Math.max(0, Number(st2.mobile)) : 0);
            const maxPts = (hasDesk ? Math.max(0, Number(st2.desktopMax)) : 0) + (hasMob ? Math.max(0, Number(st2.mobileMax)) : 0);
            const pct = maxPts > 0 ? Math.max(0, Math.min(100, Math.round((donePts / maxPts) * 100))) : 0;
            const leftPts = Math.max(0, maxPts - donePts);
            const leftSearches = Math.ceil(leftPts / pointsPerSearchOf(st2));
            return { kind: 'points', done: donePts, max: maxPts, pct: pct, left: leftPts, leftSearches: leftSearches, num: String(donePts), of: 'of ' + maxPts + ' pts', pctText: pct + '%', label: 'Points today' };
        }
        const planned = Math.max(0, Number(totalPlanned()) || 0);
        const done = Math.max(0, Number(totalDone()) || 0);
        const pct = planned > 0 ? Math.max(0, Math.min(100, Math.round((done / planned) * 100))) : 0;
        return { kind: 'plan', done: done, max: planned, pct: pct, left: Math.max(0, planned - done), leftSearches: Math.max(0, planned - done), num: String(done), of: 'of ' + planned, pctText: pct + '%', label: 'Searches today' };
    }
    // A small pill under the meter: "9,346 pts · today 120 · 1/20 · 19 searches left · offers 110".
    function statsLine(st) {
        const parts = [];
        const fmt = function (n) { return n == null ? null : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
        if (st.points != null) parts.push(fmt(st.points) + ' pts');
        if (st.today != null) parts.push('today ' + fmt(st.today));
        if (st.desktop != null && st.desktopMax != null) parts.push(st.desktop + '/' + st.desktopMax);
        if (st.dailySet != null && st.dailySetMax != null) parts.push('daily set ' + st.dailySet + '/' + st.dailySetMax);
        if (st.streak != null) parts.push('streak ' + st.streak);
        if (st.searches != null && st.searchesMax != null) parts.push(st.searches + ' of ' + st.searchesMax + ' searches');
        if (st.offers != null) parts.push('offers ' + fmt(st.offers));
        const left = searchesLeft(st);
        if (left != null && left > 0) parts.push(left + (left === 1 ? ' search left' : ' searches left'));
        return parts.join(' · ');
    }

    // 2.6.0: seven day chips under the live stats line: filled = searches done
    // that day (brass outline = full plan), hollow = no run, ring = today.
    function paintWeek() {
        if (!refs.week) return;
        const strip = weekStrip(readRuns(), todayKey());
        const hist = readPtsHistory();
        const node = refs.week;
        node.textContent = '';
        strip.forEach(function (day) {
            const dayPts = dayEarned(hist, day.key);
            const chip = el('span', { class: 'wk' + (day.today ? ' today' : '') + (day.done > 0 ? ' hit' : '') + (day.done > 0 && day.done >= day.planned ? ' full' : ''), title: day.key + ': ' + (day.done > 0 ? day.done + '/' + (day.planned || day.done) + ' searches' : 'no run') + (day.today ? ' (today)' : '') + (dayPts > 0 ? ' · +' + fmtPts(dayPts) + ' pts' : '') }, el('b', { text: day.label.slice(0, 1) }), el('i', { text: day.done > 0 ? String(day.done) : '·' }));
            chip.setAttribute('aria-label', day.label + ' ' + day.key + ': ' + (day.done > 0 ? day.done + ' searches' : 'no run') + (dayPts > 0 ? ', +' + fmtPts(dayPts) + ' pts' : ''));
            node.appendChild(chip);
        });
        const streak = streakOf(strip);
        const done = strip.reduce(function (n, d) { return n + (d.done > 0 ? 1 : 0); }, 0);
        const wkPts = weekPts(readPtsHistory(), todayKey());
        node.title = 'Last 7 days: ' + done + ' active, streak ' + streak + (wkPts != null ? ', +' + fmtPts(wkPts) + ' pts' : '');
        node.setAttribute('data-streak', String(streak));
        node.setAttribute('data-active', String(done));
        if (refs.weekNote) {
            const note = refs.weekNote;
            note.textContent = '';
            note.appendChild(el('span', { text: streak > 0 ? 'streak ' + streak + (streak === 1 ? ' day' : ' days') : 'no streak yet' }));
            const best = weekBest(strip);
            if (best) {
                note.appendChild(el('span', { class: 'wkbest', text: 'best ' + best.label + ' ' + best.done, title: best.label + ' ' + best.key + ': ' + best.done + ' searches (best of the last 7 days)' }));
            } else {
                note.appendChild(el('span', { class: 'wkbest none', text: 'no best day yet' }));
            }
            const bestRun = weekBestStreak(strip);
            if (bestRun > 0) {
                note.appendChild(el('span', { class: 'wkstreak', text: 'best streak ' + bestRun + (bestRun === 1 ? ' day' : ' days'), title: 'Longest run of consecutive days with a search in the last 7 days' }));
            }
            if (wkPts != null) {
                note.appendChild(el('span', { class: 'wkpts', text: '+' + fmtPts(wkPts) + ' pts this week', title: 'Points earned on the days this script recorded in the last 7 days' }));
            }
        }
    }

    // 2.93.0: download a text file from the page (no new tab, no window).
    function downloadTextFile(name, text, mime) {
        try {
            if (typeof Blob !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
            const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = name;
            a.style.display = 'none';
            (document.body || document.documentElement).appendChild(a);
            a.click();
            setTimeout(function () { try { a.remove(); } catch (e) { /* gone */ } try { URL.revokeObjectURL(url); } catch (e) { /* gone */ } }, 1500);
            return true;
        } catch (e) { return false; }
    }
    let csvFlashUntil = 0;
    let csvFlashText = '';
    // 2.93.0: the export CSV button: download the points history, or copy it
    // to the clipboard when the browser blocks the download.
    function exportHistoryCsv() {
        const csv = historyCsv(readPtsHistory());
        const name = historyCsvName(todayKey());
        let ok = downloadTextFile(name, '\ufeff' + csv, 'text/csv;charset=utf-8');
        let msg = 'saved';
        if (!ok) {
            try {
                if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                    const p = navigator.clipboard.writeText(csv);
                    if (p && typeof p.catch === 'function') p.catch(function () { csvFlashText = 'failed'; try { render(); } catch (e) { /* optional */ } });
                    ok = true;
                    msg = 'copied';
                }
            } catch (e) { ok = false; }
        }
        csvFlashUntil = Date.now() + 1800;
        csvFlashText = ok ? msg : 'failed';
        try { render(); } catch (e) { /* optional */ }
        return ok;
    }
    function csvButton(extraClass) {
        return el('button', { class: 'csvexport' + (extraClass ? ' ' + extraClass : ''), type: 'button', text: Date.now() < csvFlashUntil ? csvFlashText : 'export CSV', title: 'Download the points history as a CSV file', 'aria-label': 'Export the points history to CSV', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); exportHistoryCsv(); } } });
    }

    // 2.90.0: points history and best value. Simple shows two small lines
    // (this week's points and the best value reward); Advanced shows the
    // 14-day bar chart, the summary, the last 4 weeks and the top 3 rewards.
    function paintHistory() {
        const signedOut = stats.signedIn === false;
        const hist = readPtsHistory();
        const today = todayKey();
        const wk = signedOut ? null : weekPts(hist, today);
        if (refs.weekLine) {
            refs.weekLine.hidden = wk == null;
            if (wk != null) {
                refs.weekLine.textContent = 'this week +' + fmtPts(wk) + ' pts';
                const sum = historySummary(hist, today, 7);
                refs.weekLine.title = 'Points earned on the days this script recorded in the last 7 days' + (sum && sum.best ? ' · best day ' + fmtPts(sum.best.earned) + ' pts on ' + sum.best.label : '');
                // 2.93.0: the week line is a small weekly summary: points of
                // the week, best day and streak, with an export CSV button.
                const dsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
                const doneToday = dailyDoneToday() || searchesLeft(stats) === 0 || dsDone || !!(stats.streakProtection && stats.streakProtection.todayDone);
                const info = signedOut ? null : streakInfo(stats, Date.now(), doneToday);
                const ws = weekSummary(hist, today, info);
                if (ws) {
                    const row = el('div', { class: 'ws-row' });
                    if (ws.best) row.appendChild(el('span', { class: 'ws-best' }, el('b', { text: 'best day ' }), el('span', { class: 'ws-val', text: fmtPts(ws.best.earned) + ' pts · ' + ws.best.label })));
                    if (ws.streakDays != null) row.appendChild(el('span', { class: 'ws-streak', 'data-risk': ws.atRisk ? 'true' : 'false' }, el('b', { text: 'streak ' }), el('span', { class: 'ws-val', text: ws.streakDays + (ws.streakDays === 1 ? ' day' : ' days') })));
                    row.appendChild(csvButton('ws-csv'));
                    refs.weekLine.appendChild(row);
                    refs.weekLine.title = 'Points earned on the days this script recorded in the last 7 days' + (ws.best ? ' · best day ' + fmtPts(ws.best.earned) + ' pts on ' + ws.best.label : '') + (ws.streakDays != null ? ' · streak ' + ws.streakDays + (ws.streakDays === 1 ? ' day' : ' days') : '');
                }
            }
        }
        const rows = signedOut ? [] : bestValueRewards(catalog, 3);
        if (refs.valueLine) {
            refs.valueLine.hidden = !rows.length;
            if (rows.length) {
                const b = rows[0];
                refs.valueLine.textContent = 'best value: ' + b.title + ' · ' + fmtPts(b.perDollar) + ' pts per ' + b.symbol + '1';
                refs.valueLine.title = valueTip(rows) + ' ' + valueNote(rows, catalog);
            }
        }
        if (refs.history) {
            const days = signedOut ? [] : historyDays(hist, today, 14);
            const sum = signedOut ? null : historySummary(hist, today, 14);
            const weeks = signedOut ? [] : historyWeeks(hist, today, 4).filter(function (w) { return w.days > 0; });
            const show = !!(sum && sum.days > 0);
            refs.history.hidden = !show;
            refs.history.textContent = '';
            if (show) {
                const max = days.reduce(function (m, d) { return Math.max(m, d.earned); }, 0) || 1;
                const spark = historySpark(hist, today, 14);
                const chart = el('div', { class: 'hchart', role: 'img', 'aria-label': 'Points earned on the last 14 days' + (sum.best ? ', best ' + fmtPts(sum.best.earned) + ' on ' + sum.best.label : '') });
                // 2.94.0: the sparkline: a smooth line with a soft fill under it,
                // drawn over the 14 day columns. The dots are HTML so they stay
                // round at any width.
                if (spark && typeof document.createElementNS === 'function') {
                    const svg = document.createElementNS(SVG_NS, 'svg');
                    svg.setAttribute('class', 'hspark');
                    svg.setAttribute('viewBox', '0 0 100 100');
                    svg.setAttribute('preserveAspectRatio', 'none');
                    svg.setAttribute('aria-hidden', 'true');
                    const defs = document.createElementNS(SVG_NS, 'defs');
                    const grad = document.createElementNS(SVG_NS, 'linearGradient');
                    grad.setAttribute('id', 'ra-hspark-fill');
                    grad.setAttribute('x1', '0'); grad.setAttribute('y1', '0'); grad.setAttribute('x2', '0'); grad.setAttribute('y2', '1');
                    const st1 = document.createElementNS(SVG_NS, 'stop');
                    st1.setAttribute('offset', '0'); st1.setAttribute('stop-color', 'var(--brass)'); st1.setAttribute('stop-opacity', '0.32');
                    const st2 = document.createElementNS(SVG_NS, 'stop');
                    st2.setAttribute('offset', '1'); st2.setAttribute('stop-color', 'var(--brass)'); st2.setAttribute('stop-opacity', '0');
                    grad.appendChild(st1); grad.appendChild(st2); defs.appendChild(grad); svg.appendChild(defs);
                    const baseLine = document.createElementNS(SVG_NS, 'line');
                    baseLine.setAttribute('class', 'hbase');
                    baseLine.setAttribute('x1', '0'); baseLine.setAttribute('y1', String(spark.base)); baseLine.setAttribute('x2', '100'); baseLine.setAttribute('y2', String(spark.base));
                    svg.appendChild(baseLine);
                    const area = document.createElementNS(SVG_NS, 'path');
                    area.setAttribute('class', 'harea');
                    area.setAttribute('d', spark.area);
                    area.setAttribute('fill', 'url(#ra-hspark-fill)');
                    svg.appendChild(area);
                    const line = document.createElementNS(SVG_NS, 'path');
                    line.setAttribute('class', 'hline');
                    line.setAttribute('d', spark.d);
                    svg.appendChild(line);
                    chart.appendChild(svg);
                }
                days.forEach(function (d) {
                    const bar = el('span', { class: 'hbar' + (d.today ? ' today' : '') + (d.earned > 0 ? ' hit' : ''), title: d.label + ': ' + (d.recorded ? '+' + fmtPts(d.earned) + ' pts' : 'no data') });
                    const fill = el('i', {});
                    fill.style.height = Math.max(4, Math.round(4 + (d.earned / max) * 88)) + '%';
                    bar.appendChild(fill);
                    chart.appendChild(bar);
                });
                if (spark) {
                    spark.points.forEach(function (p) {
                        if (!(p.earned > 0)) return;
                        const dot = el('i', { class: 'hdot' + (p.today ? ' today' : '') + (spark.best && p.key === spark.best.key ? ' best' : '') });
                        dot.style.left = p.x + '%';
                        dot.style.top = p.y + '%';
                        chart.appendChild(dot);
                    });
                }
                refs.history.appendChild(chart);
                refs.history.appendChild(el('div', { class: 'haxis' }, el('span', { text: days[0].label }), el('span', { text: 'today' })));
                refs.history.appendChild(el('div', { class: 'hsum', text: '14 days: +' + fmtPts(sum.total) + ' pts · avg +' + fmtPts(sum.avg) + '/day' + (sum.best ? ' · best ' + fmtPts(sum.best.earned) + ' on ' + sum.best.label : '') }));
                const table = el('div', { class: 'hweeks', role: 'list' });
                weeks.forEach(function (w) {
                    table.appendChild(el('div', { class: 'hweek', role: 'listitem' },
                        el('span', { class: 'hwlabel', text: w.label }),
                        el('span', { class: 'hwpts', text: '+' + fmtPts(w.pts) + ' pts' }),
                        el('span', { class: 'hwdays', text: w.days + (w.days === 1 ? ' day' : ' days') })
                    ));
                });
                refs.history.appendChild(table);
                refs.history.appendChild(csvButton(''));
            }
        }
        if (refs.valueBox) {
            refs.valueBox.hidden = !rows.length;
            refs.valueBox.textContent = '';
            if (rows.length) {
                rows.forEach(function (r) {
                    refs.valueBox.appendChild(el('div', { class: 'vrow', role: 'listitem' },
                        el('div', { class: 'vtop' },
                            el('span', { class: 'vtitle', text: r.title }),
                            el('span', { class: 'vrate', text: fmtPts(r.perDollar) + ' pts per ' + r.symbol + '1' })
                        ),
                        el('span', { class: 'vsub', text: fmtPts(r.points) + ' pts' })
                    ));
                });
                refs.valueBox.appendChild(el('div', { class: 'vtip', text: valueTip(rows) + ' ' + valueNote(rows, catalog) }));
            }
        }
    }

    // 3.0.2: the streak calendar (Advanced) and the streak line (Simple). Both
    // read the live streak count and the recorded points history, so the days
    // marked as done match the streak and the points history.
    let calMonthOffset = 0;              // 3.0.3: 0 = this month, -1 = last month
    let diagOpen = false;                // 3.0.4: the Diagnose box shows after the menu command
    function paintStreakCal() {
        const signedOut = stats.signedIn === false;
        const hist = readPtsHistory();
        const today = todayKey();
        const dsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
        const doneToday = dailyDoneToday() || searchesLeft(stats) === 0 || dsDone || !!(stats.streakProtection && stats.streakProtection.todayDone);
        const info = signedOut ? null : streakInfo(stats, Date.now(), doneToday);
        const days = info ? info.days : 0;
        const atRisk = !!(info && info.atRisk);
        if (refs.streakBar) {
            const line = signedOut ? null : streakLineInfo(hist, today, days, doneToday, atRisk);
            refs.streakBar.hidden = !line;
            refs.streakBar.textContent = '';
            if (line) {
                refs.streakBar.setAttribute('data-tone', line.tone);
                refs.streakBar.appendChild(el('span', { class: 'sb-ico', 'aria-hidden': 'true' }, icon('flame', 12)));
                refs.streakBar.appendChild(el('b', { class: 'sb-main', text: line.main }));
                if (line.rest) refs.streakBar.appendChild(el('span', { class: 'sb-rest', text: ' · ' + line.rest }));
                refs.streakBar.title = 'Daily streak from your Rewards account · ' + line.doneCount + (line.doneCount === 1 ? ' day' : ' days') + ' done in ' + line.month;
            }
        }
        if (refs.streakCal) {
            const cal = signedOut ? null : streakCalendar(hist, today, days, doneToday, calMonthOffset);
            if (cal && cal.offset !== calMonthOffset) calMonthOffset = cal.offset;
            const show = !!(cal && (cal.streakDays > 0 || cal.doneCount > 0 || cal.hasData));
            refs.streakCal.hidden = !show;
            refs.streakCal.textContent = '';
            if (refs.streakCalHead) refs.streakCalHead.hidden = !show;
            if (show) {
                refs.streakCal.setAttribute('data-month', cal.title);
                const sumText = cal.doneCount + (cal.doneCount === 1 ? ' day' : ' days') + ' done';
                const prevBtn = el('button', { class: 'sc-nav sc-prev', type: 'button', 'aria-label': 'Previous month', title: 'Previous month', text: '‹', disabled: !cal.canPrev, on: { click: function () { calMonthOffset = Math.max(-6, calMonthOffset - 1); paintStreakCal(); } } });
                const nextBtn = el('button', { class: 'sc-nav sc-next', type: 'button', 'aria-label': 'Next month', title: 'Next month', text: '›', disabled: !cal.canNext, on: { click: function () { calMonthOffset = Math.min(0, calMonthOffset + 1); paintStreakCal(); } } });
                refs.streakCal.appendChild(el('div', { class: 'sc-top' },
                    el('div', { class: 'sc-navwrap' }, prevBtn, el('b', { class: 'sc-month', text: cal.title }), nextBtn),
                    el('span', { class: 'sc-sum', text: sumText, title: sumText + ' in ' + cal.title + (cal.streakDays > 0 ? ' · streak ' + cal.streakDays + (cal.streakDays === 1 ? ' day' : ' days') : '') })
                ));
                const grid = el('div', { class: 'sc-grid', role: 'grid', 'aria-label': cal.title + ' streak calendar' });
                ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(function (d) { grid.appendChild(el('span', { class: 'sc-dow', 'aria-hidden': 'true', text: d })); });
                cal.weeks.forEach(function (week) {
                    week.forEach(function (c) {
                        if (!c) { grid.appendChild(el('span', { class: 'sc-day blank', 'aria-hidden': 'true' })); return; }
                        grid.appendChild(el('span', { class: 'sc-day ' + c.cls + (c.today ? ' today' : ''), text: String(c.day), title: c.title, 'aria-label': c.title }));
                    });
                });
                refs.streakCal.appendChild(grid);
                refs.streakCal.appendChild(el('div', { class: 'sc-legend' },
                    el('span', { class: 'sc-lg on' }, el('i', { 'aria-hidden': 'true' }), el('span', { text: 'streak day' })),
                    el('span', { class: 'sc-lg hit' }, el('i', { 'aria-hidden': 'true' }), el('span', { text: 'points day' })),
                    el('span', { class: 'sc-lg today' }, el('i', { 'aria-hidden': 'true' }), el('span', { text: 'today' }))
                ));
            }
        }
    }

    // 2.19.0: live numbers exactly as the Rewards dashboard shows them: a head
    // line (points, today, streak, ready to claim) and a breakdown line (search
    // progress, daily set, month, year, lifetime, pending activities). Nothing
    // hardcoded: fields the page did not provide stay out.
    function paintLive() {
        const a = refs.live;
        const b = refs.liveMore;
        if (!a && !b) return;
        if (stats.signedIn === false) {
            if (a) { a.hidden = true; a.textContent = ''; }
            if (b) { b.hidden = true; b.textContent = ''; }
            return;
        }
        const head = [];
        if (stats.points != null) head.push(fmtPts(stats.points) + ' pts');
        if (stats.today != null) head.push('today ' + fmtPts(stats.today));
        if (stats.streak != null) head.push('streak ' + stats.streak + ' days');
        const tot = totalsFromStats(stats);
        if (tot && tot.goalsTotal) head.push('goals ' + tot.goalsDone + '/' + tot.goalsTotal);
        if (stats.claimable != null) head.push('ready to claim ' + fmtPts(stats.claimable));
        if (a) {
            a.hidden = !head.length;
            a.textContent = head.length ? 'live · ' + head.join(' · ') : '';
            a.title = stats.at ? 'Read live from your Rewards page at ' + formatTime(stats.at) : '';
            a.setAttribute('data-source', stats.source || '');
        }
        const more = [];
        if (stats.desktop != null && stats.desktopMax != null) {
            const pts = stats.desktopPoints != null && stats.desktopPointsMax != null ? ' (' + stats.desktopPoints + '/' + stats.desktopPointsMax + ' pts)' : '';
            more.push('Bing search ' + stats.desktop + '/' + stats.desktopMax + pts);
        }
        if (stats.dailySetDone != null && stats.dailySetMax != null) more.push('Daily set ' + stats.dailySetDone + '/' + stats.dailySetMax);
        else if (stats.dailySet != null && stats.dailySetMax != null) more.push('Daily set ' + stats.dailySet + '/' + stats.dailySetMax);
        if (stats.month != null) more.push('this month ' + fmtPts(stats.month));
        if (stats.year != null) more.push('this year ' + fmtPts(stats.year));
        if (stats.lifetime != null) more.push('lifetime ' + fmtPts(stats.lifetime));
        if (stats.tier) more.push('tier ' + stats.tier);
        if (stats.starBonus && Number(stats.starBonus.max) > 0) more.push('star ' + fmtPts(stats.starBonus.done) + '/' + fmtPts(stats.starBonus.max));
        if (Array.isArray(stats.activities) && stats.activities.length) more.push('pending: ' + stats.activities.slice(0, 3).join(', '));
        if (b) {
            b.hidden = !more.length;
            b.textContent = more.join(' · ');
        }
    }

    // 2.22.0: live "today" section: plan computed from the real numbers, the
    // Daily set items (3 cards) and every goal card the page shows.
    // 2.77.0: today's activity log rows (Advanced) and the last action line (Simple).
    let todayActSig = '';
    function paintActLog() {
        const log = readActLog();
        const sum = actLogSummary(log);
        if (refs.actLog) {
            // 2.79.0: the "+N earlier today" row is a button that shows the
            // whole day (up to 40 rows) and back. The open state lives on the
            // node so the small test harness needs no extra global.
            const openAll = refs.actLog._open === true;
            if (!sum.count) refs.actLog._open = false;
            const sig = JSON.stringify(log.items.slice(-8)) + '|' + sum.count + '|' + sum.pts + '|' + (openAll ? 'all' : '8');
            refs.actLog.hidden = !sum.count;
            if (sig !== todayActSig) {
                todayActSig = sig;
                refs.actLog.textContent = '';
                if (sum.count) {
                    refs.actLog.appendChild(el('div', { class: 'actlog-head' },
                        el('span', { text: "Today's log" }),
                        el('span', { class: 'actlog-sum', text: sum.actions + (sum.actions === 1 ? ' action' : ' actions') + (sum.pts > 0 ? ' · +' + fmtPts(sum.pts) + ' pts' : '') + (sum.retries > 0 ? ' · ' + sum.retries + (sum.retries === 1 ? ' retry' : ' retries') : '') })
                    ));
                    const items = (openAll ? log.items : log.items.slice(-8)).reverse();
                    items.forEach(function (it) {
                        const retry = it.kind === 'retry';
                        refs.actLog.appendChild(el('div', { class: 'actrow' + (retry ? ' retry' : ''), role: 'listitem' },
                            el('span', { class: 'actt', text: formatTime(it.at) }),
                            el('span', { class: 'actx', text: it.text, title: it.text }),
                            it.pts > 0 ? el('span', { class: 'actp', text: '+' + fmtPts(it.pts) }) : (retry ? el('span', { class: 'actr', text: 'retry' }) : null)
                        ));
                    });
                    if (sum.count > 8) {
                        const more = el('button', { class: 'actrow more', type: 'button', 'aria-expanded': openAll ? 'true' : 'false' },
                            el('span', { class: 'actx', text: openAll ? 'show less' : '+' + (sum.count - 8) + ' earlier today' })
                        );
                        if (typeof more.addEventListener === 'function') {
                            more.addEventListener('click', function () {
                                refs.actLog._open = refs.actLog._open !== true;
                                todayActSig = '';
                                paintActLog();
                            });
                        }
                        refs.actLog.appendChild(more);
                    }
                }
            }
        }
        if (refs.lastAct) {
            const last = sum.last;
            refs.lastAct.hidden = !last;
            if (last) {
                refs.lastAct.textContent = 'last: ' + last.text + (last.pts > 0 ? ' +' + fmtPts(last.pts) : '') + ' · ' + formatTime(last.at);
                refs.lastAct.title = last.kind === 'retry' ? 'The newest note: a task failed and will try again by itself' : 'The newest action the script did today';
                refs.lastAct.setAttribute('data-kind', last.kind === 'retry' ? 'retry' : '');
            }
        }
    }
    function paintToday() {
        if (!refs.today) return;
        const signedOut = stats.signedIn === false;
        const plan = planActions(stats);
        if (refs.planLine) {
            refs.planLine.textContent = signedOut ? 'Sign in to see today’s plan.' : (plan ? plan.text : '');
        }
        // 2.58.0: the Goals button shows or hides the full goal list.
        if (refs.goalsBtn) {
            const shown = state.showGoals !== false;
            const n = signedOut ? 0 : goalsForDisplay(stats).length;
            refs.goalsBtn.hidden = !n;
            refs.goalsBtn.textContent = shown ? 'hide goals' : 'show goals (' + n + ')';
            refs.goalsBtn.setAttribute('aria-pressed', shown ? 'true' : 'false');
            refs.goalsBtn.setAttribute('aria-label', shown ? 'Hide all the goals' : 'Show all the goals (' + n + ')');
        }
        // 2.80.0: the Done button hides the goals that are already done.
        if (refs.doneBtn) {
            const all = signedOut ? [] : goalsForDisplay(stats);
            const doneN = all.filter(function (g) { return g.status === 'done'; }).length;
            const hideDone = state.hideDone === true;
            refs.doneBtn.hidden = !doneN;
            refs.doneBtn.textContent = (hideDone ? 'show done' : 'hide done') + ' (' + doneN + ')';
            refs.doneBtn.setAttribute('aria-pressed', hideDone ? 'true' : 'false');
            refs.doneBtn.setAttribute('aria-label', hideDone ? 'Show the done goals' : 'Hide the done goals');
        }
        // 2.49.0: streak pill and points left today, from live numbers only.
        if (refs.streakLine) {
            const dsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
            const doneToday = dailyDoneToday() || searchesLeft(stats) === 0 || dsDone || !!(stats.streakProtection && stats.streakProtection.todayDone);
            const info = signedOut ? null : streakInfo(stats, Date.now(), doneToday);
            refs.streakLine.hidden = !info;
            if (info) {
                refs.streakLine.textContent = info.text;
                refs.streakLine.setAttribute('data-risk', info.atRisk ? 'true' : 'false');
                refs.streakLine.title = info.atRisk
                    ? 'The Bing day resets in ' + fmtResetIn(info.resetIn) + '. Do one search or the Daily set to keep the streak.'
                    : 'Daily streak from your Rewards account';
            }
            // 2.87.0: the same warning in Simple, where the streak line is hidden.
            if (refs.riskLine) {
                const showRisk = !!(info && info.atRisk);
                refs.riskLine.hidden = !showRisk;
                if (showRisk) refs.riskLine.textContent = info.text + ' · resets in ' + fmtResetIn(info.resetIn);
            }
            // 2.94.0: the Simple streak guard: one clear card when the streak is
            // at risk or the Daily set is not done and the Bing day is almost
            // over. It takes the place of the small risk pill.
            if (refs.guardLine) {
                const guard = signedOut ? null : streakGuard(stats, Date.now(), doneToday, info);
                refs.guardLine.hidden = !guard;
                refs.guardLine.textContent = '';
                if (guard) {
                    if (refs.riskLine) refs.riskLine.hidden = true;
                    refs.guardLine.setAttribute('data-level', guard.level);
                    refs.guardLine.appendChild(el('div', { class: 'guard-head' },
                        el('span', { class: 'guard-icon', 'aria-hidden': 'true', text: '!' }),
                        el('b', { class: 'guard-title', text: guard.title }),
                        el('span', { class: 'guard-time', text: guard.time })
                    ));
                    refs.guardLine.appendChild(el('div', { class: 'guard-sub', text: guard.sub }));
                    if (guard.cards || guard.prot) {
                        const note = el('div', { class: 'guard-note' });
                        if (guard.cards) note.appendChild(el('span', { class: 'guard-cards', text: guard.cards }));
                        if (guard.prot) note.appendChild(el('span', { class: 'guard-prot' + (guard.protWarn ? ' warn' : ''), text: guard.prot }));
                        refs.guardLine.appendChild(note);
                    }
                }
            }
            // 2.88.0: Simple shows today's points and the streak in one small pill.
            if (refs.simpleStat) {
                const bits = [];
                if (stats.today != null) bits.push(fmtPts(stats.today) + ' pts earned today');
                const showStat = bits.length > 0 && !(info && info.atRisk);
                refs.simpleStat.hidden = !showStat;
                if (showStat) refs.simpleStat.textContent = bits.join(' · ');
            }
            // 2.89.0: Simple shows the points still on the table today.
            if (refs.leftStat) {
                const leftNow = signedOut ? null : pointsLeftToday(stats);
                const showLeft = leftNow != null && leftNow > 0 && !(info && info.atRisk);
                refs.leftStat.hidden = !showLeft;
                if (showLeft) refs.leftStat.textContent = fmtPts(leftNow) + ' pts left today';
            }
            if (refs.pills) refs.pills.hidden = !!(refs.simpleStat && refs.simpleStat.hidden) && !!(refs.leftStat && refs.leftStat.hidden);
        }
        if (refs.todayPts) {
            const left = signedOut ? null : pointsLeftToday(stats);
            refs.todayPts.hidden = left == null || left <= 0;
            if (left != null && left > 0) {
                refs.todayPts.textContent = '~' + fmtPts(left) + ' pts left today';
                refs.todayPts.title = 'Search points left, Daily set cards left, open More activities and ready-to-claim points from your live numbers';
            }
        }
        if (refs.todayMeta) refs.todayMeta.hidden = !!(refs.streakLine && refs.streakLine.hidden) && !!(refs.todayPts && refs.todayPts.hidden);
        // 2.51.0: one short line about the newest run, with a warn line when it
        // earned nothing (searches may not be counting).
        if (refs.lastRun) {
            const info = signedOut ? null : lastRunInfo(readRuns(), todayKey());
            refs.lastRun.hidden = !info;
            if (info) {
                refs.lastRun.textContent = info.text;
                refs.lastRun.setAttribute('data-warn', info.warn ? 'true' : 'false');
            }
        }
        // 2.52.0: streak chips from the RSC streaks (search, daily set, visual).
        // 2.56.0: the flyout check-in partners fill the chips when the payload
        // has no streaks, and stamps, streak bonus and protection add chips.
        if (refs.streakRow) {
            const sum = signedOut ? null : streakSummary(stats.streaks, stats.checkIn);
            const extra = signedOut ? [] : streakExtras(stats);
            refs.streakRow.hidden = !sum && !extra.length;
            refs.streakRow.textContent = '';
            if (sum) {
                sum.items.forEach(function (it) {
                    const chip = el('span', { class: 'st' + (it.done ? ' done' : ''), role: 'listitem', title: it.label + ' streak: ' + (it.done ? 'done today' : 'not done today') + (it.total > 0 ? ' \u00b7 ' + it.days + ' of ' + it.total + ' days' + (it.days < it.total ? ' \u00b7 stamp in ' + (it.total - it.days) + (it.total - it.days === 1 ? ' day' : ' days') : ' \u00b7 stamp earned') : '') + (it.prize > 0 ? ' \u00b7 prize ' + fmtPts(it.prize) + ' pts' : '') },
                        el('b', { text: (it.done ? '\u2713' : '\u25cb') + ' ' }),
                        el('span', { text: it.text })
                    );
                    refs.streakRow.appendChild(chip);
                });
            }
            extra.forEach(function (x) {
                const chip = el('span', { class: 'st' + (x.done ? ' done' : '') + (x.warn ? ' warn' : ''), role: 'listitem', title: x.title },
                    el('b', { text: (x.done ? '\u2713' : '\u2731') + ' ' }),
                    el('span', { text: x.text })
                );
                refs.streakRow.appendChild(chip);
            });
        }
        const dayKey = dailyDayKey();
        if (refs.dailyItems) {
            const ds = state.dailySet && state.dailySet.date === dayKey ? state.dailySet : null;
            let doneIds = ds && Array.isArray(ds.done) ? ds.done.slice() : [];
            let cards = [];
            try { if (typeof document !== 'undefined' && document.querySelectorAll && (onRewardsHost() || /(^|\.)bing\.com$/i.test(location.hostname))) cards = dailySetCollect(document); } catch (e) { cards = []; }
            if (!cards.length && typeof rscDailyCards === 'function') { try { cards = rscDailyCards(document); } catch (e) { cards = []; } }
            // 2.57.0: on Bing pages the flyout Daily set cards fill the chips.
            if (!cards.length && Array.isArray(stats.dailySetCards) && stats.dailySetCards.length) {
                cards = stats.dailySetCards;
                doneIds = cards.filter(function (c) { return c && c.done; }).map(function (c) { return c.id; });
            }
            // 2.81.0: the page cards often carry no done mark (the dashboard
            // puts "Completed" outside the link). The live flyout cards say
            // which cards are done: match by title, then by order.
            if (cards.length) doneIds = dailySetDoneIds(cards, stats.dailySetCards, doneIds);
            const items = dailySetItems(cards, doneIds);
            refs.dailyItems.hidden = !items.length || signedOut;
            refs.dailyItems.textContent = '';
            items.forEach(function (it) {
                const chip = el('span', { class: 'di' + (it.done ? ' done' : ''), role: 'listitem', title: it.title + (it.points != null ? ' · +' + it.points + ' pts' : '') + (it.done ? ' · done' : ' · to do') },
                    el('b', { text: it.done ? '✓' : '○' }),
                    el('span', { text: it.title })
                );
                refs.dailyItems.appendChild(chip);
            });
        }
        if (refs.goalItems) {
            try { stats.punchWait = punchWaitNow(); } catch (e) { /* optional */ }
            try { stats.questSteps = questStepsNow(); } catch (e) { /* optional */ }
            const goals = signedOut ? [] : goalsForDisplay(stats);
            const hideDone = state.hideDone === true;
            const shownGoals = hideDone ? goals.filter(function (g) { return g.status !== 'done'; }) : goals;
            const sig = JSON.stringify(shownGoals) + '|' + (hideDone ? 'h' : 'a');
            refs.goalItems.hidden = !shownGoals.length;
            if (sig !== todayGoalsSig) {
                todayGoalsSig = sig;
                refs.goalItems.textContent = '';
                const freshIds = {};
                (Array.isArray(state.goalNews) ? state.goalNews : []).forEach(function (n) { if (n && n.day === todayKey() && n.id) freshIds[n.id] = true; });
                let lastGroup = '';
                shownGoals.forEach(function (g) {
                    // 2.59.0: a small group label when the goal group changes
                    // (Streaks, Explore on Bing, Quests, Keep earning).
                    if (g.group && g.group !== lastGroup) {
                        lastGroup = g.group;
                        refs.goalItems.appendChild(el('div', { class: 'ggroup', role: 'presentation', text: g.group }));
                    }
                    const meta = [];
                    if (freshIds[g.id]) meta.push('new');
                    let pct = null;
                    if (g.progress && g.progress.max) {
                        // 2.86.0: thousands separators, like the rest of the panel.
                        meta.push(fmtPts(g.progress.done) + '/' + fmtPts(g.progress.max));
                        pct = Math.max(0, Math.min(100, Math.round((Number(g.progress.done) / Number(g.progress.max)) * 100)));
                        meta.push(pct + '%');
                    }
                    if (g.points != null) meta.push(fmtPts(g.points) + ' pts');
                    if (g.status === 'waiting') meta.push('waiting' + (g.waitAt ? ' · next look ' + formatTime(g.waitAt) : ''));
                    else if (g.status === 'locked' && g.unlockNote) meta.push(g.unlockNote);
                    else if (g.status) meta.push(g.status === 'claim' ? 'claim' : g.status);
                    if (g.note) meta.push(g.note);
                    const row = el('div', { class: 'gitem' + (pct != null ? ' has-bar' : '') + (g.nextStep ? ' has-next' : '') + (freshIds[g.id] ? ' fresh' : ''), role: 'listitem', 'data-status': g.status || 'pending', 'data-goal': g.id, 'data-pct': pct != null ? String(pct) : null, title: g.noteTitle || null },
                        el('span', { class: 'gt', text: g.title, title: g.title }),
                        el('span', { class: 'gm', text: meta.join(' · ') || '—' }),
                        g.offerId && g.status !== 'done' ? el('a', { class: 'gopen', href: rewardsBase() + '/earn/quest/' + encodeURIComponent(g.offerId), target: '_blank', rel: 'noreferrer noopener', text: 'open', title: 'Open the quest page to do the steps by hand' }) : null,
                        g.nextStep ? el('span', { class: 'gnext', text: 'next: ' + g.nextStep }) : null,
                        pct != null ? el('span', { class: 'gbar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + pct + '%' })) : null
                    );
                    // 2.88.0: a long title is cut at a word, not in the middle of one.
                    const gt = row.querySelector('.gt');
                    if (gt) gt.textContent = cutTitle(g.title, 59);
                    refs.goalItems.appendChild(row);
                });
            }
        }
        // 2.29.0: the newest goal detected today, with the time it was first seen.
        if (refs.goalNews) {
            const day = todayKey();
            const news = (Array.isArray(state.goalNews) ? state.goalNews : []).filter(function (n) { return n && n.day === day && n.id; });
            refs.goalNews.hidden = !news.length || signedOut;
            refs.goalNews.textContent = news.length ? 'new goal · ' + news[0].title + ' · ' + formatTime(news[0].at) + (news.length > 1 ? ' (+' + (news.length - 1) + ' more)' : '') : '';
        }
        paintActLog();
    }

    // 2.51.0: Advanced only: a small debug line with retries, fail streak, auto
    // starts today and the last run. Simple stays clean.
    function paintDebug() {
        if (!refs.debugLine) return;
        const bits = [];
        bits.push('retries ' + (Number(state.recovered) || 0));
        bits.push('fail streak ' + (Number(state.failStreak) || 0));
        bits.push('auto runs ' + (Number(state.autoRuns) || 0) + '/6');
        const last = lastRunInfo(readRuns(), todayKey());
        if (last) bits.push(last.text.replace(/^last run(?: \([^)]+\))?: /, 'last '));
        if (stats.tier) bits.push('tier ' + stats.tier);
        if (stats.levelProgress) bits.push('level ' + fmtPts(stats.levelProgress.progress) + ' pts');
        if (stats.monthlyBonuses && stats.monthlyBonuses.actions && Number(stats.monthlyBonuses.actions.need) > 0) bits.push('actions ' + (Number(stats.monthlyBonuses.actions.done) || 0) + '/' + Number(stats.monthlyBonuses.actions.need));
        if (stats.dapi && stats.dapi.ok) bits.push('app ' + (stats.dapi.read ? fmtPts(stats.dapi.read.done) + '/' + fmtPts(stats.dapi.read.max) : 'on'));
        if (stats.source) bits.push('stats ' + stats.source);
        refs.debugLine.hidden = false;
        refs.debugLine.textContent = 'debug \u00b7 ' + bits.join(' \u00b7 ');
    }

    // 3.0.4: Diagnose. The Tampermonkey menu item and the Advanced button open
    // the panel and show a small box with the version, the page, the GM
    // functions and a storage test, so a user can see if the script runs.
    function diagLines() {
        const gm = [
            ['getValue', typeof GM_getValue === 'function'],
            ['setValue', typeof GM_setValue === 'function'],
            ['deleteValue', typeof GM_deleteValue === 'function'],
            ['xmlhttpRequest', typeof GM_xmlhttpRequest === 'function'],
            ['openInTab', typeof GM_openInTab === 'function'],
            ['notification', typeof GM_notification === 'function'],
            ['menu', typeof GM_registerMenuCommand === 'function']
        ];
        const have = [];
        const miss = [];
        gm.forEach(function (pair) { if (pair[1]) have.push(pair[0]); else miss.push(pair[0]); });
        let store = 'no GM storage';
        try {
            if (typeof GM_setValue === 'function' && typeof GM_getValue === 'function') {
                const key = 'ra_diag_test';
                GM_setValue(key, 'ok');
                store = GM_getValue(key, '') === 'ok' ? 'ok' : 'read back failed';
                if (typeof GM_deleteValue === 'function') GM_deleteValue(key);
            }
        } catch (e) { store = 'error: ' + (e && e.message ? e.message : String(e)); }
        const lines = [];
        lines.push('Rewards Automator v' + VERSION);
        lines.push('page: ' + location.host + location.pathname);
        lines.push('panel open: ' + (panelOpenNow() ? 'yes' : 'no') + ' \u00b7 ui: ' + uiMode + ' \u00b7 running: ' + (state.running ? 'yes' : 'no'));
        lines.push('GM: ' + (have.length ? have.join(', ') : 'none') + (miss.length ? ' \u00b7 missing: ' + miss.join(', ') : ''));
        lines.push('storage: ' + store);
        return lines;
    }

    function paintDiag() {
        if (!refs.diagBox) return;
        if (!diagOpen) { refs.diagBox.hidden = true; refs.diagBox.textContent = ''; return; }
        refs.diagBox.hidden = false;
        refs.diagBox.textContent = diagLines().join('\n');
    }

    function showDiagnose() {
        diagOpen = true;
        state.panelOpen = true;
        userExpandedOnResults = true;
        save();
        if (host && !document.documentElement.contains(host)) document.documentElement.appendChild(host);
        applyPos();
        render();
        try { console.log('[rewards-automator] diagnose: ' + diagLines().join(' | ')); } catch (e) { /* optional */ }
    }

    function paintStats() {
        if (!refs.statsLine) return;
        const line = statsLine(stats);
        const node = refs.statsLine;
        node.hidden = !line;
        node.textContent = line;
        node.title = stats.at ? 'Live from rewards.bing.com (' + formatTime(stats.at) + ')' : '';
        try {
            if (state.tabTitle && stats.signedIn !== false) {
                const left = searchesLeft(stats);
                const base = String(document.title || '').replace(/^\d+ · /, '');
                if (left != null) { if (left > 0) document.title = left + ' · ' + base; else if (/^\d+ · /.test(document.title)) document.title = base; }
                else if (/^\d+ · /.test(document.title)) document.title = String(document.title).replace(/^\d+ · /, '');
            } else if (state.tabTitle && stats.signedIn === false) {
                document.title = String(document.title || '').replace(/^\d+ · /, '');
            } else if (/^\d+ · /.test(String(document.title || ''))) {
                document.title = String(document.title).replace(/^\d+ · /, '');
            }
        } catch (e) { /* document.title is read-only in some embeds */ }
        if (refs.ptsLine) {
            const totals = periodTotals(readPtsHistory(), todayKey());
            const parts = [];
            if (stats.today != null) parts.push('today ' + fmtPts(stats.today));
            if (stats.month != null) parts.push('month ' + fmtPts(stats.month));
            else if (totals.month != null) parts.push('month ' + fmtPts(totals.month) + ' tracked');
            if (stats.year != null) parts.push('year ' + fmtPts(stats.year));
            else if (totals.year != null) parts.push('year ' + fmtPts(totals.year) + ' tracked');
            if (stats.lifetime != null) parts.push('lifetime ' + fmtPts(stats.lifetime));
            refs.ptsLine.textContent = stats.signedIn === false ? 'Not signed in: no points data.' : parts.join(' · ');
            refs.ptsLine.title = totals.since ? 'Month and year add up the days this script recorded since ' + totals.since : '';
            refs.ptsLine.setAttribute('data-signed', stats.signedIn === false ? 'out' : 'in');
        }
        paintWeekCard();
        paintLive();
        paintReportCard();
    }

    // 2.15.0: inline points-toward-goal chart (last 14 recorded days) inside the
    // goal box. Rebuilt only when the recorded numbers change.
    function paintGoalChart() {
        const wrap = refs.goalChart;
        if (!wrap) return;
        if (typeof document.createElementNS !== 'function') { wrap.hidden = true; return; }
        const ch = ptsChart(readPtsHistory(), 220, 38);
        if (!ch) { wrap.hidden = true; wrap.textContent = ''; chartSig = ''; return; }
        const sig = ch.points.map(function (p) { return p.key + ':' + p.points; }).join('|');
        wrap.hidden = false;
        if (sig === chartSig) return;
        chartSig = sig;
        wrap.textContent = '';
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 ' + ch.w + ' ' + ch.h);
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', 'Points over the last ' + ch.points.length + ' days: ' + fmtPts(ch.lo) + ' to ' + fmtPts(ch.hi) + ' pts');
        const line = document.createElementNS(SVG_NS, 'polyline');
        line.setAttribute('points', ch.points.map(function (p) { return p.x + ',' + p.y; }).join(' '));
        svg.appendChild(line);
        const lastPt = ch.points[ch.points.length - 1];
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', String(lastPt.x));
        dot.setAttribute('cy', String(lastPt.y));
        dot.setAttribute('r', '2.6');
        dot.setAttribute('class', 'goal-dot');
        svg.appendChild(dot);
        wrap.appendChild(svg);
        wrap.title = 'Points recorded the last ' + ch.points.length + ' days: ' + fmtPts(ch.lo) + ' → ' + fmtPts(ch.hi) + ' pts';
    }
    // 2.44.0: paint the goal line as a big first part and a small rest. The
    // hidden separator keeps textContent identical to the full line.
    function setGoalText(text) {
        if (!refs.goalText) return;
        const parts = splitGoalLine(text);
        refs.goalText.textContent = '';
        if (!parts.sep) { refs.goalText.textContent = parts.main; return; }
        refs.goalText.appendChild(el('b', { class: 'goal-main', text: parts.main }));
        refs.goalText.appendChild(el('span', { class: 'gsep', text: parts.sep }));
        refs.goalText.appendChild(el('span', { class: 'goal-sub', text: parts.sub }));
    }
    // 2.10.0: the goal box: live points, the reward picked (or own goal), what is
    // missing, percent, days at the real pace, plus the last claim record.
    function paintGoal() {
        if (!refs.goalBox) return;
        if (!goalState && catalog.length) autoPickGoal();
        const goal = goalState;
        const signedOut = stats.signedIn === false;
        const couponPts = !signedOut && stats.coupon && Number(stats.coupon.points) > 0 ? Number(stats.coupon.points) : 0;
        let reached = null;
        if (goal && !signedOut && stats.points != null) {
            reached = goalMath(stats.points, goalPointsLive(goal), paceOf(readPtsHistory(), stats.today, todayKey()), couponPts);
        }
        refs.goalBox.classList.toggle('reached', !!(reached && reached.reached));
        // 2.58.0: Simple hides the goal box until a goal is set.
        if (refs.card) refs.card.classList.toggle('has-goal', !!goal);
        refs.goalName.textContent = goal ? goalTitleLive(goal) : 'no goal set';
        if (refs.goalName) refs.goalName.title = goal ? refs.goalName.textContent : '';
        refs.goalBtnEdit.textContent = goal ? 'change goal' : 'set goal';
        if (reached) {
            refs.goalRail.hidden = false;
            refs.goalFill.style.width = reached.percent + '%';
            refs.goalRail.setAttribute('aria-valuenow', String(Math.round(reached.percent)));
            setGoalText(goalLine(reached, ''));
        } else {
            refs.goalRail.hidden = true;
            refs.goalFill.style.width = '0%';
            refs.goalRail.setAttribute('aria-valuenow', '0');
            if (signedOut) refs.goalText.textContent = 'Sign in to Microsoft Rewards to see your points and goal.';
            else if (stats.points == null) refs.goalText.textContent = 'reading live points…';
            else {
                const bits = [fmtPts(stats.points) + ' pts available'];
                if (stats.today != null) bits.push('today ' + fmtPts(stats.today));
                if (stats.month != null) bits.push('this month ' + fmtPts(stats.month));
                bits.push('pick a reward to see what is missing');
                setGoalText(bits.join(' · '));
            }
        }
        // 2.51.0: what the balance and the goal are worth in dollars, from the
        // live catalog. Hidden when the catalog has no dollar-priced reward.
        if (refs.goalWorth) {
            const rate = catalogDollarRate(catalog);
            const bits = [];
            if (rate && !signedOut && stats.points != null) bits.push(fmtPts(stats.points) + ' pts ' + worthText(stats.points, rate));
            if (rate && !signedOut && goal) bits.push('goal ' + worthText(goalPointsLive(goal), rate));
            refs.goalWorth.hidden = !bits.length;
            if (bits.length) refs.goalWorth.textContent = bits.join(' \u00b7 ');
        }
        // 2.95.0: the simple points forecast: at this pace, the date the goal
        // is reached and the days left. Hidden when reached, when the coupon
        // already covers it, or when there is no daily pace yet.
        if (refs.goalForecast) {
            const fc = signedOut ? null : goalForecast(reached, todayKey());
            refs.goalForecast.hidden = !fc;
            refs.goalForecast.textContent = '';
            if (fc) {
                refs.goalForecast.appendChild(el('span', { class: 'gf-lead', text: 'at this pace: ' }));
                refs.goalForecast.appendChild(el('b', { class: 'gf-date', text: fmtPts(fc.need) + ' pts on ' + fc.label }));
                refs.goalForecast.appendChild(el('span', { class: 'gf-days', text: ' \u00b7 ' + fc.days + (fc.days === 1 ? ' day' : ' days') + ' to go' }));
                refs.goalForecast.title = 'At ' + fmtPts(fc.pace) + ' pts a day, the goal is reached on ' + fc.label + ' (' + fc.days + (fc.days === 1 ? ' day' : ' days') + ' from today)';
            }
        }
        // 2.78.0: the goal is reached: show the link to the Rewards redeem page.
        if (refs.goalRedeem) {
            const showRedeem = !!(reached && reached.reached && !signedOut);
            refs.goalRedeem.hidden = !showRedeem;
            if (showRedeem) refs.goalRedeem.href = rewardsBase() + '/redeem';
        }
        // 2.91.0: a clear notice when the goal is reached, or when the monthly
        // coupon covers the last points, plus the coupon line and the percent.
        if (refs.goalReady) {
            const readyTxt = reached && reached.reached ? 'you can redeem it now' : (reached && reached.reachedWithCoupon ? 'ready with your ' + fmtPts(reached.coupon) + ' pts coupon' : '');
            refs.goalReady.hidden = !readyTxt;
            if (readyTxt) refs.goalReady.textContent = readyTxt;
            refs.goalReady.setAttribute('data-ready', reached && reached.reached ? 'yes' : (readyTxt ? 'coupon' : ''));
        }
        if (refs.goalRedeemCoupon) {
            const showCouponLink = !!(reached && reached.reachedWithCoupon && !reached.reached && !signedOut);
            refs.goalRedeemCoupon.hidden = !showCouponLink;
            if (showCouponLink) refs.goalRedeemCoupon.href = rewardsBase() + '/redeem';
        }
        if (refs.goalCoupon) {
            const showCoupon = !!(couponPts > 0 && !signedOut);
            refs.goalCoupon.hidden = !showCoupon;
            if (showCoupon) {
                const lvl = stats.coupon && stats.coupon.level ? stats.coupon.level + ' ' : '';
                refs.goalCoupon.textContent = lvl + 'coupon: ' + fmtPts(couponPts) + ' pts off one reward this month';
            }
        }
        if (refs.goalPct) {
            refs.goalPct.hidden = !reached;
            if (reached) refs.goalPct.textContent = Math.round(reached.percent) + '%';
        }
        const last = readClaims().slice(-1)[0];
        const knownZero = (stats.claimable != null && Number(stats.claimable) === 0) || (stats.claimable == null && readReadyFromPage() === 0);
        let claimTxt = '';
        // 2.30.0: "nothing to claim" is about claims only; it never hides a Daily
        // set or searches that are still pending.
        const dsDayN = state.dailySet && state.dailySet.date === dailyDayKey() ? state.dailySet : null;
        const dsPendingN = stats.dailySetDone != null && stats.dailySetMax != null ? Number(stats.dailySetDone) < Number(stats.dailySetMax) : !!(dsDayN && !dsDayN.finished && !(dsDayN.giveUpAt && Date.now() < dsDayN.giveUpAt));
        const workPendingN = (searchesLeft(stats) || 0) > 0 || !!state.dailyOnly || !!(dsDayN && !dsDayN.finished && (dsDayN.startedAt > 0 || (dsDayN.current && dsDayN.current.stage === 'verify')));
        if (claimNote && !(claimNote === 'nothing to claim' && ((stats.claimable != null && Number(stats.claimable) > 0) || workPendingN || dsPendingN))) claimTxt = claimNote;
        else if (last && last.at) {
            // 2.54.0: a click is a sent claim, not a confirmed claim.
            const pts = last.ok === false ? (last.sent ? 'claim sent' : 'claim not confirmed') : (last.points != null ? 'claimed +' + fmtPts(last.points) : 'claim sent');
            const bal = last.before != null && last.after != null && (last.after !== last.before || last.verified) ? ' · balance ' + fmtPts(last.before) + ' → ' + fmtPts(last.after) + (last.verified ? ' (verified +' + fmtPts(last.after - last.before) + ')' : '') : (last.before != null ? ' · balance ' + fmtPts(last.before) : '');
            claimTxt = pts + ' at ' + formatTime(last.at) + bal;
            const when = claimWhen(last.at, todayKey());
            if (when.indexOf('on ') === 0) claimTxt = pts + ' ' + when + bal;
        } else if (knownZero) {
            claimTxt = 'nothing to claim';
        } else if (stats.claimable != null && stats.claimable > 0) {
            claimTxt = fmtPts(stats.claimable) + ' pts ready to claim';
        }
        const pend = pendingCards();
        if (pend > 0 && !claimNote) claimTxt = (claimTxt ? claimTxt + ' \u00b7 ' : '') + 'pending: ' + pend + (pend === 1 ? ' card' : ' cards');
        refs.goalClaim.hidden = !claimTxt;
        if (claimTxt) refs.goalClaim.textContent = claimTxt;
        let claimKind = '';
        if (claimTxt) {
            if (/^claimed/.test(claimTxt)) claimKind = 'ok';
            else if (/^claim sent/.test(claimTxt)) claimKind = 'info';
            else if (/^claim not confirmed/.test(claimTxt)) claimKind = 'warn';
            else if (claimTxt === 'nothing to claim') claimKind = 'none';
            else if (/ready to claim|pending:/.test(claimTxt)) claimKind = 'ready';
            else claimKind = 'info';
        }
        refs.goalClaim.setAttribute('data-claim', claimKind);
        // 2.15.0: retry-claim button, price-drop alert and the points chart.
        const pds = readJsonKey(PRICE_KEY, null);
        // 2.54.0: the in-memory price drop note expires after 7 days too.
        const noteFresh = priceDropNote && priceDropNoteAt && Date.now() - priceDropNoteAt < 7 * 24 * 3600 * 1000;
        const drop = (noteFresh ? priceDropNote : '') || (pds && Array.isArray(pds.drops) && pds.drops[0] && Date.now() - (Number(pds.drops[0].at) || 0) < 7 * 24 * 3600 * 1000 ? priceDropText(pds.drops[0]) : '');
        if (refs.goalDrop) { refs.goalDrop.hidden = !drop; if (drop) refs.goalDrop.textContent = drop; }
        if (refs.goalRetry) {
            // 2.26.0: only offer retry when something is really claimable; a
            // failed claim with Ready to claim 0 shows nothing to claim instead.
            const showRetry = !signedOut && !knownZero && (pend > 0 || (last && last.ok === false && last.at && Date.now() - last.at < 24 * 3600 * 1000) || (stats.claimable != null && Number(stats.claimable) > 0));
            refs.goalRetry.hidden = !showRetry;
        }
        paintGoalChart();
        paintGoalSelect();
        const ballTxt = reached ? (reached.reached ? 'goal reached' : 'goal ' + reached.percent + '%') : '';
        if (refs.ballGoal) { refs.ballGoal.hidden = !ballTxt; refs.ballGoal.textContent = ballTxt; }
        if (refs.ball) {
            const fcBall = reached && goal && !signedOut ? goalForecast(reached, todayKey()) : null;
            refs.ball.title = reached && goal ? 'Open Rewards Automator · ' + goalLine(reached, goal.title) + (fcBall ? ' · on ' + fcBall.label : '') : 'Open Rewards Automator';
        }
        paintTodayPlan(reached, goal);
    }
    // 2.92.0: the Simple today plan: what is left to do today and how much is
    // left for the goal. Advanced hides it (the Today block has the plan line).
    function paintTodayPlan(reached, goal) {
        if (!refs.todayPlan) return;
        const signedOut = stats.signedIn === false;
        const plan = signedOut ? null : todayPlan(stats, reached && goal ? {
            name: goalTitleLive(goal),
            missing: reached.missing,
            days: reached.days,
            pace: reached.pace,
            percent: reached.percent,
            reached: reached.reached,
            coupon: reached.coupon,
            reachedWithCoupon: reached.reachedWithCoupon
        } : null);
        const show = !!plan && !signedOut && (plan.items.length > 0 || !!plan.goal || plan.ready);
        refs.todayPlan.hidden = !show;
        if (!show) return;
        const done = plan.items.length === 0;
        refs.tpSum.textContent = done ? 'all done' : plan.items.length + ' left';
        refs.tpSum.setAttribute('data-done', done ? 'true' : 'false');
        refs.tpList.textContent = '';
        if (done) {
            refs.tpList.appendChild(el('div', { class: 'tp-done', role: 'listitem', text: 'all done for today' }));
        } else {
            plan.items.forEach(function (it) {
                refs.tpList.appendChild(el('span', { class: 'tp-item', role: 'listitem', title: it.pts != null ? it.text + ' · ' + it.ptsText : it.text, 'data-pts': it.pts != null ? String(it.pts) : null },
                    el('i', { class: 'tp-dot', 'aria-hidden': 'true' }),
                    el('span', { text: it.text }),
                    it.pts != null ? ' ' : null,
                    it.pts != null ? el('b', { class: 'tp-pts', text: it.ptsText }) : null
                ));
            });
        }
        if (plan.goal) {
            refs.tpGoal.hidden = false;
            refs.tpGoal.setAttribute('data-kind', plan.goal.kind);
            refs.tpGoalText.textContent = plan.goal.text;
            refs.tpGoalSub.textContent = plan.goal.sub;
        } else {
            refs.tpGoal.hidden = true;
        }
        refs.todayPlan.title = plan.text || '';
    }
    // 3.0.7: the More ways to earn card (Advanced only). It lists the extra
    // ways to earn points with the live progress of each one.
    function paintEarnMore() {
        if (!refs.earnMore) return;
        const show = uiMode === 'advanced' && stats.signedIn !== false;
        const rows = show ? earnWays(stats) : [];
        refs.earnMore.hidden = !show || rows.length === 0;
        if (refs.earnMore.hidden) return;
        const open = rows.filter(function (r) { return !r.done; });
        const pts = open.reduce(function (a, r) { return a + (r.pts || 0); }, 0);
        refs.emSum.textContent = open.length + ' open' + (pts > 0 ? ' · +' + fmtPts(pts) + ' pts' : '');
        refs.emList.textContent = '';
        rows.forEach(function (r) {
            const actLabel = r.act && !r.done ? (EARN_ACT_LABELS[r.act] || 'do now') : '';
            refs.emList.appendChild(el('div', { class: 'em-row', role: 'listitem', 'data-done': r.done ? 'true' : 'false', title: r.hint || r.label },
                el('i', { class: 'em-dot', 'aria-hidden': 'true' }),
                el('span', { class: 'em-label', text: r.label }),
                el('span', { class: 'em-text', text: r.text }),
                r.pts != null && !r.done ? el('b', { class: 'em-pts', text: '+' + fmtPts(r.pts) + ' pts' }) : null,
                actLabel ? el('button', { class: 'em-do', type: 'button', text: actLabel, title: r.hint || actLabel, 'aria-label': actLabel + ': ' + r.label, on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); earnDoNow(r.act); } } }) : null,
                r.pct != null ? el('span', { class: 'em-bar', 'aria-hidden': 'true' }, el('i', { class: 'em-fill', style: 'width:' + r.pct + '%' })) : null
            ));
        });
    }

    // 2.98.0: copy the report of the day to the clipboard. The clipboard API
    // first, then a hidden textarea when the browser blocks it.
    function copyFallback(text) {
        try {
            if (typeof document === 'undefined' || !document.body) return false;
            const prev = document.activeElement;
            const ta = document.createElement('textarea');
            ta.value = String(text == null ? '' : text);
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.left = '-9999px';
            ta.style.top = '0';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            try { ta.focus(); ta.select(); ta.setSelectionRange(0, ta.value.length); } catch (e) { /* optional */ }
            let ok = false;
            try { ok = !!document.execCommand('copy'); } catch (e) { ok = false; }
            try { ta.remove(); } catch (e) { /* gone */ }
            try { if (prev && typeof prev.focus === 'function') prev.focus({ preventScroll: true }); } catch (e) { /* optional */ }
            return ok;
        } catch (e) { return false; }
    }
    // 3.0.7: the panel in the app window asks the app to start, stop or run
    // the daily tasks. The app watches this key and runs the hidden browser.
    function appCommand(cmd) {
        try { GM_setValue('ra_app_cmd_v1', JSON.stringify({ cmd: String(cmd || ''), at: Date.now() })); } catch (e) { /* storage blocked */ }
    }
    function copyText(text) {
        const t = String(text == null ? '' : text);
        return new Promise(function (resolve) {
            let done = false;
            const finish = function (ok) { if (!done) { done = true; resolve(!!ok); } };
            try {
                if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                    const p = navigator.clipboard.writeText(t);
                    if (p && typeof p.then === 'function') {
                        p.then(function () { finish(true); }, function () { finish(copyFallback(t)); });
                        return;
                    }
                }
            } catch (e) { /* fall through */ }
            finish(copyFallback(t));
        });
    }
    let rcCopyFlashUntil = 0;
    let rcCopyFlashText = '';
    let rcCopyTimer = 0;
    function copyReport() {
        const rep = dayReport(stats, readActLog(), readRuns(), readClaims(), readPtsHistory(), todayKey());
        const text = reportText(rep);
        const flash = function (ok) {
            rcCopyFlashUntil = Date.now() + 1800;
            rcCopyFlashText = ok ? 'copied' : 'failed';
            try { paintReportCard(); } catch (e) { /* optional */ }
            if (rcCopyTimer) { try { clearTimeout(rcCopyTimer); } catch (e) { /* optional */ } }
            rcCopyTimer = setTimeout(function () { rcCopyTimer = 0; try { paintReportCard(); } catch (e) { /* optional */ } }, 1900);
        };
        try {
            const p = copyText(text);
            if (p && typeof p.then === 'function') { p.then(flash, function () { flash(false); }); return p; }
        } catch (e) { /* fall through */ }
        flash(false);
        return Promise.resolve(false);
    }
    // 2.99.0: the weekly report card: the last 7 days of tasks and time saved
    // plus the points of the week. Simple only, like the report card of the
    // day. It also stores today's report so the week adds up day by day.
    function paintWeekCard() {
        if (!refs.weekCard) return;
        const signedOut = stats.signedIn === false;
        const today = todayKey();
        const rep = signedOut ? null : dayReport(stats, readActLog(), readRuns(), readClaims(), readPtsHistory(), today);
        if (rep && rep.ready) noteWeekDay(rep, today);
        const wk = signedOut ? null : weekReport(readWeekLog(), readPtsHistory(), today, rep);
        const show = !!wk && wk.ready;
        refs.weekCard.hidden = !show;
        if (!show) return;
        if (wk.pts != null) {
            refs.wrPtsStat.hidden = false;
            refs.wrPts.textContent = '+' + fmtPts(wk.pts) + ' pts';
        } else {
            refs.wrPtsStat.hidden = true;
        }
        refs.wrDoneStat.hidden = wk.actions <= 0;
        refs.wrSavedStat.hidden = wk.actions <= 0;
        refs.wrDone.textContent = String(wk.actions);
        refs.wrSaved.textContent = wk.savedText || '—';
        refs.weekCard.title = wk.text ? wk.text + (wk.dateLabel ? ' · ' + wk.dateLabel : '') : '';
    }
    // 2.97.0: the Simple report card of the day: what was done today, the
    // points earned and the time saved. Advanced hides it (the Today's log
    // has the full list).
    function paintReportCard() {
        if (!refs.reportCard) return;
        const signedOut = stats.signedIn === false;
        const rep = signedOut ? null : dayReport(stats, readActLog(), readRuns(), readClaims(), readPtsHistory(), todayKey());
        const show = !!rep && rep.ready;
        refs.reportCard.hidden = !show;
        if (!show) return;
        refs.rcBadge.textContent = rep.dateLabel || '';
        if (rep.pts != null) {
            refs.rcPtsStat.hidden = false;
            refs.rcPts.textContent = '+' + fmtPts(rep.pts) + ' pts';
        } else {
            refs.rcPtsStat.hidden = true;
        }
        refs.rcDone.textContent = String(rep.actions);
        refs.rcSaved.textContent = rep.savedText || '—';
        refs.rcList.textContent = '';
        rep.items.forEach(function (it) {
            refs.rcList.appendChild(el('span', { class: 'rc-item', role: 'listitem', title: it.pts != null ? it.text + ' · ' + it.ptsText : it.text, 'data-pts': it.pts != null ? String(it.pts) : null },
                el('span', { text: it.text }),
                it.pts != null ? ' ' : null,
                it.pts != null ? el('b', { class: 'rc-pts', text: it.ptsText }) : null
            ));
        });
        refs.reportCard.title = rep.text || '';
        const flashOn = Date.now() < rcCopyFlashUntil;
        if (refs.rcCopy) {
            refs.rcCopy.textContent = flashOn ? rcCopyFlashText : 'copy report';
            refs.rcCopy.setAttribute('data-copied', flashOn ? (rcCopyFlashText === 'copied' ? 'yes' : 'no') : '');
        }
        if (refs.rcSay) refs.rcSay.textContent = flashOn ? (rcCopyFlashText === 'copied' ? 'Report copied' : 'Copy failed') : '';
    }
    // 3.0.0: the what's new note. It shows once per version, with the last
    // rounds in plain words, and stays hidden after the user clicks "got it".
    function whatsNewText() {
        return 'New in ' + VERSION + ': ' + WHATS_NEW.map(function (it) { return it.text; }).join(' · ');
    }
    function whatsNewDismissed() {
        return String(readJsonKey(WHATS_NEW_KEY, '') || '') === VERSION;
    }
    function dismissWhatsNew() {
        writeJsonKey(WHATS_NEW_KEY, VERSION);
        paintWhatsNew();
    }
    function paintWhatsNew() {
        if (!refs.whatsNew) return;
        refs.whatsNew.hidden = whatsNewDismissed();
    }
    // 3.0.1: light or dark theme. The tokens live on .wrap, so the card and the
    // floating chip change together. The choice is remembered in ra_theme_v1.
    function paintTheme() {
        const theme = themeOf(themeMode);
        if (refs.wrap) refs.wrap.setAttribute('data-theme', theme);
        if (refs.card) refs.card.setAttribute('data-theme', theme);
        if (refs.themeTxt) refs.themeTxt.textContent = theme;
        if (refs.themeBtn) {
            const label = theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
            refs.themeBtn.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
            refs.themeBtn.title = label;
            refs.themeBtn.setAttribute('aria-label', label);
        }
    }
    function toggleTheme() {
        themeMode = nextTheme(themeMode);
        try { if (typeof GM_setValue === 'function') GM_setValue(THEME_KEY, themeMode); } catch (e) { /* storage blocked */ }
        render();
    }
    function paintGoalSelect() {
        if (!refs.goalSelect) return;
        const sig = catalog.map(function (it) { return it.id + ':' + it.points; }).join('|') + '#' + (goalState ? goalState.kind + ':' + goalState.id : '');
        if (sig !== goalSelSig) {
            goalSelSig = sig;
            const sel = refs.goalSelect;
            sel.textContent = '';
            const cur = goalState && goalState.kind === 'reward' ? goalState.id : '';
            catalog.forEach(function (it) {
                const opt = el('option', { value: 'r:' + it.id, text: it.title + ' · ' + fmtPts(it.points) + ' pts' });
                if (it.id === cur) opt.selected = true;
                sel.appendChild(opt);
            });
            if (!catalog.length) {
                const none = el('option', { value: '', text: 'catalog not loaded yet (open rewards.bing.com/redeem once)' });
                none.selected = !cur;
                sel.appendChild(none);
            }
            const copt = el('option', { value: 'custom', text: 'custom goal (own name and points)' });
            if (goalState && goalState.kind === 'custom') copt.selected = true;
            sel.appendChild(copt);
            if (refs.goalCustom) refs.goalCustom.hidden = sel.value !== 'custom';
        }
    }

    // ---- icons -------------------------------------------------------------
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const ICONS = {
        trophy: 'M6 3h12v2h3v3c0 2.2-1.8 4-4 4h-.4A6 6 0 0 1 13 15.9V18h3v2H8v-2h3v-2.1A6 6 0 0 1 7.4 12H7c-2.2 0-4-1.8-4-4V5h3V3zm0 4H5v1c0 1.1.9 2 2 2V7zm12 0v3c1.1 0 2-.9 2-2V7h-2z',
        monitor: 'M3 4h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-7v2h3v2H7v-2h3v-2H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v8h16V6H4z',
        phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 2v14h10V4H7zm4 15.2h2v1.3h-2z',
        stack: 'M12 3l9 5-9 5-9-5 9-5zm0 2.3L7.6 8 12 10.7 16.4 8 12 5.3zM3 12l9 5 9-5-1.6-.9L12 15.2 4.6 11.1 3 12zm0 4l9 5 9-5-1.6-.9L12 19.2 4.6 15.1 3 16z',
        hourglass: 'M6 2h12v2h-1v3.5c0 1.5-.7 2.9-1.9 3.8L14.4 12l.7.7A5 5 0 0 1 17 16.5V20h1v2H6v-2h1v-3.5c0-1.5.7-2.9 1.9-3.8l.7-.7-.7-.7A5 5 0 0 1 7 7.5V4H6V2zm3 2v3.5c0 .8.4 1.6 1 2.2l2 2 2-2c.6-.6 1-1.4 1-2.2V4H9zm0 16h6v-3.5c0-.8-.4-1.6-1-2.2l-2-2-2 2c-.6.6-1 1.4-1 2.2V20z',
        flag: 'M5 3h2v18H5V3zm3 1h11l-2.5 4L19 12H8V4z',
        user: 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0-2a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm0 3c-4.4 0-8 2.2-8 5v2h16v-2c0-2.8-3.6-5-8-5zm0 2c3.4 0 6 1.5 6 3H6c0-1.5 2.6-3 6-3z',
        code: 'M8.5 7L3.5 12l5 5 1.4-1.4L6.3 12l3.6-3.6L8.5 7zm7 0l-1.4 1.4 3.6 3.6-3.6 3.6L15.5 17l5-5-5-5z',
        globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2c1.5 0 3.6 2.7 3.9 7H8.1C8.4 6.7 10.5 4 12 4zm-3.9 9h7.8c-.3 4.3-2.4 7-3.9 7s-3.6-2.7-3.9-7zM4.1 11h2c.2-2.2.8-4.2 1.7-5.6A8 8 0 0 0 4.1 11zm2 2h-2a8 8 0 0 0 3.7 5.6A12.7 12.7 0 0 1 6.1 13zm11.8 0a12.7 12.7 0 0 1-1.7 5.6A8 8 0 0 0 19.9 13h-2zm1.9-2h-2c-.2-2.2-.8-4.2-1.7-5.6A8 8 0 0 0 19.9 11z',
        bird: 'M21 6.5c-.7.3-1.4.5-2.2.6.8-.5 1.4-1.2 1.7-2.1-.8.5-1.6.8-2.5 1a3.6 3.6 0 0 0-6.2 3.3A10.2 10.2 0 0 1 4.4 5.3a3.6 3.6 0 0 0 1.1 4.8c-.6 0-1.1-.2-1.6-.4 0 1.7 1.2 3.2 2.9 3.5-.5.2-1 .2-1.6.1.5 1.4 1.8 2.5 3.4 2.5A7.3 7.3 0 0 1 3 17.4 10.3 10.3 0 0 0 8.6 19c6.7 0 10.4-5.6 10.2-10.6.7-.5 1.3-1.1 1.8-1.9z',
        spark: 'M12 2l2.1 7.9L22 12l-7.9 2.1L12 22l-2.1-7.9L2 12l7.9-2.1L12 2zm0 4.6L10.9 10 7.6 12l3.3 2L12 17.4 13.1 14l3.3-2-3.3-2L12 6.6z',
        sun: 'M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zm0 2a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM11 1h2v3.2h-2V1zm0 18.8h2V23h-2v-3.2zM1 11h3.2v2H1v-2zm18.8 0H23v2h-3.2v-2zM4.6 3.2l1.4-1.4 2.3 2.3-1.4 1.4-2.3-2.3zm11.1 13.9l1.4-1.4 2.3 2.3-1.4 1.4-2.3-2.3zm2.3-15.3l1.4 1.4-2.3 2.3-1.4-1.4 2.3-2.3zM5.9 16.9l1.4 1.4-2.3 2.3-1.4-1.4 2.3-2.3z',
        moon: 'M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1z',
        flame: 'M12 2c.6 3 2.9 4.6 4.3 6.6 1 1.4 1.7 3 1.7 4.9A6 6 0 0 1 12 19.5a6 6 0 0 1-6-6c0-1.9.7-3.5 1.7-4.9C9.1 6.6 11.4 5 12 2zm0 2.9c-.9 1.7-2.2 2.9-3.1 4.2-.7 1-1.1 2-1.1 3.2a4.2 4.2 0 0 0 8.4 0c0-1.2-.4-2.2-1.1-3.2-.9-1.3-2.2-2.5-3.1-4.2z'
    };

    function icon(name, size) {
        const s = document.createElementNS(SVG_NS, 'svg');
        s.setAttribute('viewBox', '0 0 24 24');
        s.setAttribute('width', String(size || 18));
        s.setAttribute('height', String(size || 18));
        s.setAttribute('fill', 'currentColor');
        s.setAttribute('aria-hidden', 'true');
        const p = document.createElementNS(SVG_NS, 'path');
        p.setAttribute('d', ICONS[name] || '');
        s.appendChild(p);
        return s;
    }

    // ---- DOM helper --------------------------------------------------------
    function el(tag, props) {
        const node = document.createElement(tag);
        if (props) {
            for (const key of Object.keys(props)) {
                const val = props[key];
                if (key === 'class') node.className = val;
                else if (key === 'text') node.textContent = val;
                else if (key === 'on') {
                    for (const ev of Object.keys(val)) node.addEventListener(ev, val[ev]);
                } else if (val === true) node.setAttribute(key, '');
                else if (val !== false && val != null) node.setAttribute(key, String(val));
            }
        }
        for (let i = 2; i < arguments.length; i += 1) {
            const kid = arguments[i];
            if (kid == null) continue;
            if (Array.isArray(kid)) {
                for (const sub of kid) { if (sub != null) node.appendChild(sub); }
            } else if (typeof kid === 'string') {
                node.appendChild(document.createTextNode(kid));
            } else {
                node.appendChild(kid);
            }
        }
        return node;
    }

    // ---- styles ------------------------------------------------------------
    // "Midnight brass": a deep blue-black ledger card, warm ivory text, one
    // brass accent and a slim progress rail. Flat surfaces, no glass.
    const CSS = [
        ':host{all:initial}',
        '*{box-sizing:border-box;font-family:"Segoe UI Variable Text","Segoe UI Variable","Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif}',
        // 2.50.0: the theme tokens live on .wrap, the one root for the card and
        // the floating chip. Before, .ball had no colors and rendered white.
        '.wrap{--bg:#0f1218;--panel:#181d27;--panel2:#1f2634;--line:#2b3445;--line-soft:rgba(255,255,255,.07);--ink:#f5f1e8;--dim:#9aa4b4;--brass:#e9b04a;--brass-ink:#1a1305;--ok:#67d391;--warn:#f0c55a;--bad:#ef7b6b;position:fixed;z-index:2147483647;pointer-events:none;top:0;left:0;width:100vw;height:100vh;font-variant-numeric:tabular-nums}',
        '.card{position:fixed;pointer-events:auto;top:16px;right:16px;max-width:calc(100vw - 24px);',
        'border-radius:18px;padding:0 0 14px;color:var(--ink);overflow-x:hidden;overflow-y:auto;max-height:calc(100vh - 24px);scrollbar-width:thin;overscroll-behavior:contain;',
        'background:linear-gradient(180deg,#141925 0%,var(--bg) 42%);border:1px solid var(--line);',
        'box-shadow:0 22px 52px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.05);',
        'transition:opacity .18s ease,transform .18s ease}',
        '.card.min{opacity:0;transform:translateY(-8px) scale(.97);pointer-events:none;display:none}',

        // ---- header ---------------------------------------------------------
        '.head{position:relative;display:flex;align-items:center;gap:8px;padding:9px 11px 8px 14px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;border-bottom:1px solid var(--line-soft);background:linear-gradient(180deg,rgba(255,255,255,.035),transparent)}',
        '.head:active{cursor:grabbing}',
        '.mark{width:38px;height:38px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex:0 0 auto;background:linear-gradient(180deg,color-mix(in srgb,var(--brass) 90%,#fff) 0%,var(--brass) 100%);color:var(--brass-ink);box-shadow:0 6px 16px color-mix(in srgb,var(--brass) 26%,transparent),inset 0 1px 0 rgba(255,255,255,.45);transition:background-color .12s linear}',
        '.headtext{min-width:0;flex:1}',
        '.title{font-size:15px;font-weight:800;letter-spacing:-.15px;line-height:1.15;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '.subrow{display:flex;align-items:center;gap:7px;margin-top:4px;min-width:0}',
        '.autopill{flex:0 0 auto;display:inline-flex;align-items:center;gap:5px;font:800 10.5px/1 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.6px;padding:4px 7px;border-radius:999px;border:1px solid color-mix(in srgb,var(--ok) 45%,transparent);color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,transparent);white-space:nowrap;transition:color .18s ease,border-color .18s ease,background .18s ease}',
        '.autopill::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor;box-shadow:0 0 0 3px color-mix(in srgb,currentColor 18%,transparent)}',
        '.autopill[data-auto="on"]::before{animation:ra-pulse 2.2s ease-in-out infinite}',
        '@keyframes ra-pulse{0%,100%{opacity:1}50%{opacity:.4}}',
        '.autopill[data-auto="paused"]{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 45%,transparent);background:color-mix(in srgb,var(--warn) 12%,transparent)}',
        '.autopill[data-auto="off"]{color:var(--dim);border-color:var(--line);background:transparent}',
        '.subtitle{font-size:11.5px;font-weight:600;color:var(--dim);margin:0;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '.minbtn,.uimode,.rgbbtn{flex:0 0 auto;height:30px;border-radius:10px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel) 70%,transparent);color:var(--dim);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform .12s ease,background .12s ease,border-color .12s ease,color .12s ease}',
        '.minbtn{width:30px;font-size:17px;line-height:1}',
        '.uimode,.rgbbtn{padding:0 10px;font-size:11px;font-weight:800;letter-spacing:0}',
        '@media (hover:hover){.minbtn:hover,.uimode:hover,.rgbbtn:hover{background:var(--panel2);border-color:color-mix(in srgb,var(--brass) 55%,var(--line));color:var(--ink);transform:translateY(-1px)}}',
        '.minbtn:active,.uimode:active,.rgbbtn:active{transform:scale(.95)}',
        '.uimode[aria-pressed="true"]{border-color:color-mix(in srgb,var(--brass) 60%,var(--line));color:var(--brass);background:color-mix(in srgb,var(--brass) 10%,var(--panel))}',
        '.rgbbtn[aria-pressed="true"]{border-color:transparent;color:#141005;background:linear-gradient(90deg,#ff6b6b,#f7c948,#67d391,#5aa9f7,#b07cf7);font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,.3)}',

        // ---- hero: today's searches -----------------------------------------
        '.meter{padding:8px 14px 0}',
        '.hero{display:flex;align-items:center;gap:12px;padding:9px;border-radius:18px;background:linear-gradient(155deg,color-mix(in srgb,var(--brass) 10%,var(--panel2)) 0%,var(--panel) 52%,var(--bg) 100%);border:1px solid color-mix(in srgb,var(--brass) 22%,var(--line));box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 10px 24px rgba(0,0,0,.22)}',
        '.ringwrap{position:relative;width:80px;height:80px;flex:0 0 auto}',
        '.ring{display:block;width:80px;height:80px;transform:rotate(-90deg)}',
        '.ring-track{fill:none;stroke:#0b0e14;stroke-width:8}',
        '.ring-fill{fill:none;stroke:var(--brass);stroke-width:8;stroke-linecap:round;stroke-dasharray:100;stroke-dashoffset:100;transition:stroke-dashoffset .6s cubic-bezier(.22,1,.36,1),stroke .12s linear}',
        '.ringcenter{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}',
        '.meter-num{font:800 26px/1 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:-1px;color:var(--ink)}',
        '.meter-of{font-size:11px;font-weight:700;color:var(--dim);margin:0;letter-spacing:.2px}',
        '.hero-main{flex:1;min-width:0}',
        '.meter-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 8px}',
        '.hero-label{font-size:12.5px;font-weight:700;color:var(--ink);letter-spacing:0}',
        '.meter-pct{font:800 12px/1 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--brass);padding:4px 8px;border-radius:99px;background:color-mix(in srgb,var(--brass) 12%,transparent);border:1px solid color-mix(in srgb,var(--brass) 30%,transparent)}',
        '.rail{height:8px;border-radius:99px;background:#0b0e14;border:1px solid var(--line);overflow:hidden}',
        '.fill{height:100%;width:0%;border-radius:99px;background:linear-gradient(90deg,color-mix(in srgb,var(--brass) 76%,#000) 0%,var(--brass) 100%);transition:width .4s cubic-bezier(.22,1,.36,1);position:relative;overflow:hidden}',
        '.card[data-running="true"] .fill::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 20%,rgba(255,255,255,.35) 50%,transparent 80%);transform:translateX(-100%);animation:ra-sheen 1.8s linear infinite}',
        '@keyframes ra-sheen{to{transform:translateX(100%)}}',
        '.card[data-running="true"] .ring-fill{filter:drop-shadow(0 0 4px color-mix(in srgb,var(--brass) 55%,transparent))}',
        '.phases{display:flex;gap:6px;margin-top:8px}',
        '.phase{flex:1;min-width:0;font-size:11px;font-weight:600;color:var(--dim);display:flex;align-items:center;gap:5px;padding:5px 8px;border-radius:9px;background:color-mix(in srgb,var(--bg) 55%,transparent);border:1px solid var(--line)}',
        '.phase b{margin-left:auto;color:var(--ink);font:700 11px ui-monospace,monospace}',
        '.phase.off{opacity:.45}',
        '.phase.done{border-color:color-mix(in srgb,var(--ok) 55%,var(--line));background:color-mix(in srgb,var(--ok) 10%,transparent)}',
        '.phase.done b{color:var(--ok)}',

        // ---- mode picker: one segmented control ------------------------------
        '.modes{display:flex;gap:4px;margin:5px 14px 0;padding:2px;border-radius:14px;background:color-mix(in srgb,var(--bg) 70%,transparent);border:1px solid var(--line)}',
        '.mode{flex:1;display:flex;flex-direction:row;align-items:center;justify-content:center;gap:6px;padding:7px 6px;border-radius:10px;border:1px solid transparent;background:transparent;font-size:12px;font-weight:700;color:var(--dim);cursor:pointer;transition:transform .15s ease,border-color .15s ease,color .15s ease,background .15s ease,box-shadow .15s ease}',
        '.mode svg{flex:0 0 auto;opacity:.85}',
        '@media (hover:hover){.mode:hover{background:color-mix(in srgb,var(--panel2) 80%,transparent);color:var(--ink)}}',
        '.mode:active{transform:scale(.97)}',
        '.mode.active{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));color:var(--ink);background:color-mix(in srgb,var(--brass) 14%,var(--panel));box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 2px 8px rgba(0,0,0,.25)}',
        '.mode.active svg{color:var(--brass);opacity:1}',

        // ---- main button and status line -------------------------------------
        '.cta{width:calc(100% - 28px);margin:7px 14px 0;border:0;border-radius:14px;padding:9px 14px;cursor:pointer;color:var(--brass-ink);',
        'font-size:14.5px;font-weight:800;letter-spacing:0;display:flex;align-items:center;justify-content:center;gap:8px;',
        'background:linear-gradient(180deg,color-mix(in srgb,var(--brass) 88%,#fff) 0%,var(--brass) 100%);',
        'box-shadow:0 10px 24px color-mix(in srgb,var(--brass) 22%,transparent),inset 0 1px 0 rgba(255,255,255,.35),inset 0 -1px 0 rgba(0,0,0,.18);',
        'transition:transform .15s ease,filter .15s ease,box-shadow .15s ease}',
        '@media (hover:hover){.cta:hover{transform:translateY(-1px);filter:brightness(1.05)}}',
        '.cta:active{transform:translateY(0) scale(.985)}',
        '.cta.stop{background:linear-gradient(180deg,#b8483c 0%,#9c372d 100%);color:#fff4ee;box-shadow:0 10px 24px rgba(166,61,50,.26),inset 0 1px 0 rgba(255,255,255,.18)}',
        '.cta.resume{background:linear-gradient(180deg,color-mix(in srgb,var(--brass) 88%,#fff) 0%,var(--brass) 100%);color:var(--brass-ink);box-shadow:0 10px 24px color-mix(in srgb,var(--brass) 22%,transparent),inset 0 1px 0 rgba(255,255,255,.35),inset 0 -1px 0 rgba(0,0,0,.18)}',
        '.status{margin:6px 14px 0;padding:6px 11px 6px 29px;border-radius:12px;background:color-mix(in srgb,var(--panel) 72%,transparent);border:1px solid var(--line-soft);font-size:12.5px;line-height:1.45;color:var(--ink);font-weight:600;position:relative}',
        '.status::before{content:"";position:absolute;left:11px;top:11px;width:8px;height:8px;border-radius:50%;background:var(--dim);box-shadow:0 0 0 3px color-mix(in srgb,var(--dim) 16%,transparent)}',
        '.status[data-tone="run"]::before{background:var(--brass);box-shadow:0 0 0 3px color-mix(in srgb,var(--brass) 18%,transparent);animation:ra-pulse 1.8s ease-in-out infinite}',
        '.status[data-tone="warn"]::before{background:var(--warn);box-shadow:0 0 0 3px color-mix(in srgb,var(--warn) 18%,transparent)}',
        '.status[data-tone="ok"]::before{background:var(--ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 18%,transparent)}',
        '.status .warn{display:inline-block;margin-top:5px;background:color-mix(in srgb,var(--warn) 14%,transparent);border:1px solid color-mix(in srgb,var(--warn) 45%,transparent);color:var(--warn);border-radius:7px;padding:3px 8px;font-size:11px;font-weight:700}',

        // ---- goal card -------------------------------------------------------
        '.goal{margin:8px 14px 0;padding:8px 11px;border-radius:16px;background:linear-gradient(180deg,var(--panel2) 0%,var(--panel) 100%);border:1px solid var(--line);box-shadow:inset 0 1px 0 rgba(255,255,255,.04)}',
        '.goal-head{display:flex;align-items:center;gap:8px;min-width:0;font-size:11px;font-weight:800;letter-spacing:.2px;color:var(--dim);text-transform:none}',
        '.goal-head>svg{width:24px;height:24px;padding:5px;border-radius:8px;background:color-mix(in srgb,var(--brass) 14%,transparent);color:var(--brass);flex:0 0 auto}',
        '.goal-label{font-size:11px;font-weight:800;color:var(--dim);letter-spacing:.2px}',
        '.goal-name-text{flex:1;min-width:0;color:var(--ink);text-transform:none;letter-spacing:0;font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '.goal-edit{margin-left:auto;flex:0 0 auto;border:1px solid var(--line);background:color-mix(in srgb,var(--bg) 40%,transparent);color:var(--dim);border-radius:9px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;text-transform:none;letter-spacing:0;transition:border-color .15s ease,color .15s ease,transform .15s ease,background .15s ease}',
        '@media (hover:hover){.goal-edit:hover{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));color:var(--ink);background:var(--panel2);transform:translateY(-1px)}}',
        '.goal-edit:active{transform:scale(.96)}',
        '.goal-rail{height:8px;border-radius:99px;background:#0b0e14;overflow:hidden;border:1px solid var(--line);margin:7px 0 6px}',
        '.goal-fill{height:100%;width:0%;border-radius:99px;background:var(--brass);transition:width .4s cubic-bezier(.22,1,.36,1)}',
        '.goal-text{font-size:12px;font-weight:600;line-height:1.4;color:var(--dim)}',
        '.goal-worth{margin-top:4px;font-size:11.5px;font-weight:700;color:var(--dim);line-height:1.4}',
        '.goal-worth[hidden]{display:none}',
        '.goal-main{display:block;font-size:16px;font-weight:800;color:var(--ink);letter-spacing:-.2px;line-height:1.25}',
        '.goal-sub{display:block;margin-top:3px;font-size:12px;font-weight:600;color:var(--dim)}',
        '.gsep{display:none}',
        '.goal.reached .goal-main{color:var(--ok)}',
        '.goal.reached .goal-fill{background:var(--ok)}',
        '.goal.reached .goal-text{color:var(--ok)}',
        '.goal-claim{display:inline-flex;align-items:flex-start;gap:6px;margin-top:7px;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:700;line-height:1.35;color:var(--brass);background:color-mix(in srgb,var(--brass) 10%,transparent);border:1px solid color-mix(in srgb,var(--brass) 28%,transparent);width:fit-content;max-width:100%}',
        '.goal-claim[hidden]{display:none}',
        '.goal-claim::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;flex:0 0 auto;margin-top:3px}',
        '.goal-claim[data-claim="ok"]{color:var(--ok);background:color-mix(in srgb,var(--ok) 10%,transparent);border-color:color-mix(in srgb,var(--ok) 30%,transparent)}',
        '.goal-claim[data-claim="none"]{color:var(--dim);background:transparent;border-color:var(--line)}',
        '.goal-claim[data-claim="warn"]{color:var(--warn);background:color-mix(in srgb,var(--warn) 10%,transparent);border-color:color-mix(in srgb,var(--warn) 30%,transparent)}',
        '.goal-claim[data-claim="info"]{color:var(--ink);background:color-mix(in srgb,var(--panel2) 80%,transparent);border-color:var(--line)}',
        '.goal-claim[data-claim="info"]::before{animation:ra-pulse 1.2s ease-in-out infinite}',
        '.goal-claim[data-claim="ready"]{color:var(--brass);background:color-mix(in srgb,var(--brass) 12%,transparent);border-color:color-mix(in srgb,var(--brass) 40%,transparent)}',
        '.goal-retry{margin-top:7px;border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:9px;padding:5px 10px;font-size:11px;font-weight:800;cursor:pointer;transition:border-color .15s ease,color .15s ease,transform .15s ease}',
        '@media (hover:hover){.goal-retry:hover{border-color:var(--brass);transform:translateY(-1px)}}',
        '.goal-retry[hidden]{display:none}',
        '.goal-redeem{display:inline-flex;align-items:center;gap:6px;margin-top:7px;padding:5px 11px;border-radius:999px;font-size:11px;font-weight:800;color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,transparent);border:1px solid color-mix(in srgb,var(--ok) 36%,transparent);text-decoration:none;width:fit-content;transition:filter .15s ease,transform .15s ease}',
        '@media (hover:hover){.goal-redeem:hover{filter:brightness(1.08);transform:translateY(-1px)}}',
        '.goal-redeem[hidden]{display:none}',
        '.goal-drop{margin-top:7px;font-size:11px;font-weight:800;color:var(--warn)}',
        '.goal-drop[hidden]{display:none}',
        '.goal-chart{margin:8px 0 2px;height:38px}',
        '.goal-chart[hidden]{display:none}',
        '.goal-chart svg{display:block;width:100%;height:38px;animation:ra-reveal .18s ease both}',
        '.goal-chart polyline{fill:none;stroke:var(--brass);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;opacity:.95}',
        '.goal-chart .goal-dot{fill:var(--brass)}',
        '.goal-form{margin-top:10px;display:flex;flex-direction:column;gap:8px;animation:ra-reveal .16s ease both}',
        '.goal-form[hidden]{display:none}',
        '.goal-select,.goal-cname,.goal-cpts{width:100%;background:#0b0e14;color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:9px 10px;font-size:12px;font-weight:600;outline:none;min-width:0;transition:border-color .12s ease,box-shadow .12s ease}',
        '.goal-select:focus,.goal-cname:focus,.goal-cpts:focus{border-color:var(--brass);box-shadow:0 0 0 3px color-mix(in srgb,var(--brass) 16%,transparent)}',
        '.goal-custom{display:flex;gap:8px}',
        '.goal-custom[hidden]{display:none}',
        '.goal-actions{display:flex;gap:8px}',
        '.goal-save{flex:1;border:0;border-radius:10px;padding:9px 11px;background:var(--brass);color:var(--brass-ink);font-size:12px;font-weight:800;cursor:pointer;transition:transform .15s ease,filter .15s ease}',
        '@media (hover:hover){.goal-save:hover{transform:translateY(-1px);filter:brightness(1.06)}}',
        '.goal-save:active{transform:scale(.98)}',
        '.goal-clear{border:1px solid var(--line);background:transparent;color:var(--dim);border-radius:10px;padding:9px 11px;font-size:12px;font-weight:700;cursor:pointer;transition:border-color .15s ease,color .15s ease}',
        '@media (hover:hover){.goal-clear:hover{color:var(--ink);border-color:var(--brass)}}',
        '.goal-clear:active{transform:scale(.98)}',
        '.livedata{margin-top:8px;padding-top:8px;border-top:1px dashed var(--line);font:600 11px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink);overflow-wrap:anywhere}',
        '.livedata[hidden],.breakdown[hidden]{display:none}',
        '.breakdown{margin-top:3px;font:600 10.5px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim);overflow-wrap:anywhere}',

        // ---- today: flat ledger rows ----------------------------------------
        '.today{margin:8px 14px 0;padding:6px 0 0;border-top:1px solid var(--line-soft);background:none;border-radius:0;box-shadow:none}',
        '.today-head{display:flex;flex-direction:column;align-items:flex-start;gap:4px}',
        '.today-top{display:flex;align-items:center;justify-content:flex-start;gap:6px;width:100%}',
        '.today-top .goalsbtn{margin-left:auto}',
        '.today-title{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:800;letter-spacing:0;text-transform:none;color:var(--brass)}',
        '.today-title::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--brass)}',
        // 2.58.0: the Goals button shows or hides the full goal list.
        '.goalsbtn{flex:0 0 auto;border:1px solid var(--line);background:color-mix(in srgb,var(--bg) 40%,transparent);color:var(--dim);border-radius:9px;padding:3px 9px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;transition:border-color .15s ease,color .15s ease,background .15s ease,transform .15s ease}',
        '@media (hover:hover){.goalsbtn:hover{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));color:var(--ink);background:var(--panel2);transform:translateY(-1px)}}',
        '.goalsbtn:active{transform:scale(.96)}',
        '.goalsbtn[aria-pressed="true"]{border-color:color-mix(in srgb,var(--brass) 45%,var(--line));color:var(--brass)}',
        '.plan-line{font-size:12.5px;font-weight:600;color:var(--ink);line-height:1.4}',
        '.today-meta{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}',
        '.today-meta[hidden]{display:none}',
        '.streakline,.todaypts{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:99px;padding:4px 9px;font-size:11px;font-weight:700;color:var(--dim);background:var(--panel)}',
        '.streakline[data-risk="true"]{border-color:color-mix(in srgb,var(--warn) 60%,var(--line));color:var(--warn)}',
        '.todaypts{border-color:color-mix(in srgb,var(--brass) 45%,var(--line));color:var(--brass)}',
        '.streakline[hidden],.todaypts[hidden]{display:none}',
        '.lastrun{margin-top:5px;font-size:11.5px;font-weight:700;color:var(--dim);line-height:1.4}',
        '.lastrun[hidden]{display:none}',
        '.lastrun[data-warn="true"]{color:var(--warn)}',
        // 2.52.0: streak chips from the RSC streaks (Advanced only).
        '.streakrow{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}',
        '.streakrow[hidden]{display:none}',
        '.st{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line);border-radius:99px;padding:3px 8px;font-size:11px;font-weight:700;color:var(--dim);background:var(--panel)}',
        '.st b{font-weight:800;color:var(--dim)}',
        '.st.done{border-color:color-mix(in srgb,var(--ok) 45%,var(--line));color:var(--ink)}',
        '.st.done b{color:var(--ok)}',
        // 2.57.0: streak protection off warning chip (Advanced only).
        '.st.warn{border-color:color-mix(in srgb,var(--warn) 55%,var(--line));color:var(--warn)}',
        '.st.warn b{color:var(--warn)}',
        '.daily-items{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}',
        '.daily-items[hidden]{display:none}',
        '.di{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--line);border-radius:99px;padding:4px 9px;font-size:11px;font-weight:700;color:var(--dim);background:var(--panel);transition:transform .16s ease,border-color .16s ease,color .16s ease,background .16s ease}',
        '.di b{font-weight:800;color:var(--dim)}',
        '.di.done{border-color:color-mix(in srgb,var(--ok) 45%,var(--line));background:color-mix(in srgb,var(--ok) 9%,transparent);color:var(--ink)}',
        '.di.done b{color:var(--ok)}',
        '.goals-list{display:flex;flex-direction:column;gap:0;margin-top:4px;border-top:1px solid var(--line-soft)}',
        '.goals-list[hidden]{display:none}',
        '.ggroup{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--dim);padding:7px 2px 2px;border:0;background:transparent}',
        '.gitem{display:flex;align-items:center;gap:8px;font-size:12.5px;line-height:1.35;padding:4px 2px;border:0;border-bottom:1px solid var(--line-soft);border-radius:0;background:transparent;animation:ra-reveal .18s ease both}',
        '.gitem:last-child{border-bottom:0}',
        '.gitem::before{content:"";flex:0 0 auto;width:7px;height:7px;border-radius:50%;background:var(--dim)}',
        '.gitem[data-status="pending"]::before{background:var(--warn)}',
        '.gitem[data-status="claim"]::before{background:var(--brass);box-shadow:0 0 0 3px color-mix(in srgb,var(--brass) 18%,transparent)}',
        '.gitem[data-status="done"]::before{background:var(--ok)}',
        '.gitem.fresh{border-radius:9px;background:color-mix(in srgb,var(--brass) 8%,transparent);box-shadow:inset 2px 0 0 var(--brass);padding-left:9px;padding-right:9px}',
        '.gitem.fresh .gt::after{content:"new";margin-left:6px;padding:1px 6px;border-radius:99px;background:var(--brass);color:#16150f;font-size:9.5px;font-weight:800;letter-spacing:.04em;text-transform:uppercase}',
        '.gitem .gt{flex:1;min-width:0;font-weight:700;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.gitem .gm{font-size:11px;font-weight:700;color:var(--dim);white-space:nowrap}',
        '.gitem[data-status="pending"] .gm{color:var(--warn)}',
        '.gitem[data-status="claim"] .gm{color:var(--brass)}',
        '.gitem[data-status="done"] .gm{color:var(--ok)}',
        '.gitem.has-bar{flex-wrap:wrap;row-gap:5px}',
        '.gitem.has-next{flex-wrap:wrap;row-gap:2px}',
        '.gitem .gnext{flex:1 1 100%;padding-left:15px;font-size:11px;font-weight:600;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        // 2.79.0: small "open" link on quest rows that opens the quest page.
        '.gitem .gopen{flex:0 0 auto;font-size:11px;font-weight:800;color:var(--brass);text-decoration:none;border:1px solid color-mix(in srgb,var(--brass) 36%,transparent);border-radius:99px;padding:1px 7px;line-height:1.5}',
        '.gitem .gopen:hover,.gitem .gopen:focus-visible{background:color-mix(in srgb,var(--brass) 14%,transparent)}',
        '.gitem .gbar{flex:1 1 100%;display:block;height:3px;border-radius:2px;background:var(--line);overflow:hidden}',
        '.gitem .gbar i{display:block;height:100%;background:var(--brass);transition:width .18s ease}',
        '.gitem[data-status="done"] .gbar i{background:var(--ok)}',
        '.goal-news{margin-top:5px;font-size:11px;font-weight:700;color:var(--brass);line-height:1.4;overflow-wrap:anywhere}',
        // 2.77.0: today's activity log (Advanced) and the last action line (Simple).
        '.actlog{margin-top:8px;padding-top:6px;border-top:1px solid var(--line-soft)}',
        '.actlog[hidden]{display:none}',
        '.actlog-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--dim);padding:0 2px 3px}',
        '.actlog-sum{font:700 10.5px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:0;text-transform:none;color:var(--brass)}',
        '.actrow{display:flex;align-items:baseline;gap:7px;font-size:11.5px;line-height:1.4;padding:2px 2px;border:0;background:transparent}',
        '.actrow .actt{flex:0 0 auto;font:700 10.5px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim)}',
        '.actrow .actx{flex:1;min-width:0;font-weight:600;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.actrow .actp{flex:0 0 auto;font:800 11px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ok)}',
        '.actrow.more .actx{color:var(--dim);font-weight:600}',
        '.actrow.more{cursor:pointer;width:100%;text-align:left;font-family:inherit}',
        '.actrow.more:focus-visible .actx{color:var(--brass)}',
        '@media (hover:hover){.actrow.more:hover .actx{color:var(--brass)}}',
        '.lastact{margin:4px 14px 0;font-size:11px;font-weight:600;color:var(--dim);line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.lastact[hidden]{display:none}',
        '.card[data-ui="advanced"] .lastact{display:none}',

        // ---- advanced: stats, week, settings --------------------------------
        '.statsline{margin:12px 14px 0;padding:10px 12px;border-radius:12px;background:var(--panel);border:1px solid var(--line);font:700 11.5px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--brass);white-space:normal;overflow-wrap:anywhere}',
        '.statsline[hidden]{display:none}',
        '.ptsline{margin:8px 14px 0;font:600 11.5px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim)}',
        '.section-label{margin:14px 14px 0;font-size:11px;font-weight:800;color:var(--dim);letter-spacing:.2px}',
        '.weekstrip{display:flex;gap:6px;align-items:center;margin:8px 14px 0;padding:8px;border-radius:14px;background:var(--panel);border:1px solid var(--line)}',
        '.weekstrip .wk{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 0 6px;border-radius:9px;border:1px solid transparent;color:var(--dim);font-size:10px;line-height:1;background:color-mix(in srgb,var(--bg) 50%,transparent)}',
        '.weekstrip .wk b{font-weight:700;font-size:10px;letter-spacing:.3px}',
        '.weekstrip .wk i{font-style:normal;font-weight:800;font-size:13px;color:var(--dim)}',
        '.weekstrip .wk.hit{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));background:color-mix(in srgb,var(--brass) 10%,transparent);color:var(--brass)}',
        '.weekstrip .wk.hit i{color:var(--brass)}',
        '.weekstrip .wk.full{background:var(--brass);color:var(--brass-ink);border-color:var(--brass)}',
        '.weekstrip .wk.full i{color:var(--brass-ink)}',
        '.weekstrip .wk.full b{color:var(--brass-ink)}',
        '.weekstrip .wk.today{border-style:dashed}',
        '.weekstrip .wk.today.full{border-style:solid}',
        '.weekstrip .wk{transition:border-color .16s ease,background .16s ease,color .16s ease}',
        '.weeknote{margin:8px 14px 0;font-size:11px;font-weight:700;color:var(--dim);text-align:right;display:flex;justify-content:flex-end;align-items:center;gap:6px;flex-wrap:wrap}',
        '.wkbest{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;border:1px solid var(--brass);color:var(--brass);background:color-mix(in srgb,var(--brass) 12%,transparent);font-weight:800;animation:ra-best-in .18s ease both}',
        '.wkbest.none{border-color:var(--dim);color:var(--dim);background:none;animation:none;font-weight:700}',
        '@keyframes ra-best-in{from{opacity:0;transform:translateY(3px) scale(.96)}to{opacity:1;transform:none}}',
        '.wkstreak{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;border:1px solid var(--line);color:var(--ink);background:color-mix(in srgb,var(--panel) 70%,transparent);font-weight:700;animation:ra-streak-in .16s ease both}',
        '@keyframes ra-streak-in{from{opacity:0;transform:translateY(2px)}to{opacity:1;transform:none}}',
        '.wkpts{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;border:1px solid color-mix(in srgb,var(--brass) 40%,var(--line));color:var(--brass);background:color-mix(in srgb,var(--brass) 8%,transparent);font-weight:800;font-variant-numeric:tabular-nums}',
        '.dailyline{margin:10px 14px 0;font:600 11.5px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim)}',
        '.resetline{margin:6px 14px 0;font:600 11px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim);font-variant-numeric:tabular-nums}',
        '.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;padding:10px 14px 0}',
        '.field{min-width:0}',
        '.field label{display:flex;align-items:center;gap:5px;font-size:11px;font-weight:700;color:var(--dim);margin:0 0 5px 1px;letter-spacing:.2px}',
        '.field input{width:100%;background:#0b0e14;color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:9px 10px;font:700 13.5px ui-monospace,SFMono-Regular,Consolas,monospace;outline:none;transition:border-color .12s ease,box-shadow .12s ease}',
        '@media (hover:hover){.field input:hover{border-color:color-mix(in srgb,var(--brass) 40%,var(--line))}}',
        '.field input:focus{border-color:var(--brass);box-shadow:0 0 0 3px color-mix(in srgb,var(--brass) 16%,transparent)}',
        '.field input::-webkit-outer-spin-button,.field input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}',
        '.field input[type=number]{-moz-appearance:textfield;appearance:textfield}',
        '.autoday{width:calc(100% - 28px);margin:10px 14px 0;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel) 70%,transparent);color:var(--dim);font-size:12px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:flex-start;gap:8px;transition:border-color .16s ease,color .16s ease,background .16s ease,transform .16s ease}',
        '@media (hover:hover){.autoday:hover{background:var(--panel2);border-color:color-mix(in srgb,var(--brass) 45%,var(--line));color:var(--ink);transform:translateY(-1px)}}',
        '.autoday:active{transform:scale(.99)}',
        '.autoday.on{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));background:color-mix(in srgb,var(--brass) 10%,var(--panel));color:var(--ink)}',
        '.autoday .dot{width:8px;height:8px;border-radius:50%;background:var(--dim);display:inline-block;box-shadow:0 0 0 3px color-mix(in srgb,var(--dim) 16%,transparent)}',
        '.autoday.on .dot{background:var(--ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 18%,transparent)}',
        '.runnow{margin-top:8px}',
        '.runnow .dot{background:var(--brass);box-shadow:0 0 0 3px color-mix(in srgb,var(--brass) 16%,transparent)}',
        '.debugline{margin:8px 14px 0;padding:6px 9px;border-radius:10px;border:1px dashed var(--line);font:600 10.5px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim);overflow-wrap:anywhere}',
        '.debugline[hidden]{display:none}',

        // ---- update card and footer -----------------------------------------
        '.changelog{margin:6px 14px 0;padding:6px 9px;border-radius:14px;background:color-mix(in srgb,var(--brass) 8%,var(--panel));border:1px solid color-mix(in srgb,var(--brass) 30%,var(--line));font-size:12px;line-height:1.45;color:var(--ink);display:flex;flex-wrap:wrap;align-items:baseline;gap:8px;justify-content:space-between}',
        '.changelog[hidden]{display:none}',
        '.changelog a{color:var(--brass);font-weight:700;text-decoration:none}',
        '.changelog a.changelog-link{padding:5px 9px;border-radius:9px;background:var(--brass);color:var(--brass-ink);font-size:11.5px;font-weight:800;text-decoration:none;white-space:nowrap;transition:transform .12s ease,filter .12s ease}',
        '@media (hover:hover){.changelog a.changelog-link:hover{filter:brightness(1.06);transform:translateY(-1px)}}',
        '.changelog a.changelog-link:active{transform:scale(.97)}',
        '.changelog a.changelog-link[data-dl="error"]{background:var(--warn);color:#1a1305}',
        '.changelog a.changelog-link[data-dl="ok"]{background:var(--ok);color:#072011}',
        '.changelog-dl{font-weight:700;color:var(--dim)}',
        '.changelog-dl::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--brass);margin-right:6px;animation:ra-pulse 1.2s ease-in-out infinite}',
        '.changelog-err{flex-basis:100%;font-size:11px;font-weight:700;color:var(--warn)}',
        '.foot{display:flex;align-items:center;justify-content:space-between;margin:6px 14px 0;padding-top:5px;border-top:1px solid var(--line-soft)}',
        '.foot-left{display:flex;align-items:center;gap:8px;min-width:0}',
        '.ver{font:600 11px ui-monospace,monospace;color:var(--dim);white-space:nowrap}',
        '.upd{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel) 70%,transparent);color:var(--ink);border-radius:10px;padding:5px 10px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;transition:transform .12s ease,border-color .12s ease,background .12s ease}',
        '@media (hover:hover){.upd:hover{border-color:var(--brass);transform:translateY(-1px)}}',
        '.upd:active{transform:scale(.97)}',
        '.upd[data-state="newer"]{border-color:var(--brass);color:var(--brass-ink);background:var(--brass);font-weight:800;box-shadow:0 6px 16px color-mix(in srgb,var(--brass) 22%,transparent)}',
        '.upd-dot{width:6px;height:6px;border-radius:50%;background:currentColor;display:inline-block}',
        '.upd[data-state="newer"] .upd-dot{animation:ra-pulse 1.8s ease-in-out infinite}',
        '.upd[hidden]{display:none}',

        // ---- floating chip: dark pill with brass accents ---------------------
        '.ball{position:fixed;pointer-events:auto;right:16px;top:16px;height:46px;padding:0 14px 0 9px;border-radius:99px;',
        'border:1px solid color-mix(in srgb,var(--brass) 55%,var(--line));cursor:pointer;color:var(--ink);display:none;align-items:center;gap:8px;font-weight:800;font-size:12.5px;',
        'background:linear-gradient(180deg,#1e2534 0%,#12161f 100%);box-shadow:0 14px 32px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.07);transition:transform .15s ease,border-color .15s ease,box-shadow .15s ease;touch-action:none}',
        '.ballmark{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:0 0 auto;background:color-mix(in srgb,var(--brass) 18%,transparent);color:var(--brass)}',
        '@media (hover:hover){.ball:hover{transform:translateY(-1px);border-color:var(--brass);box-shadow:0 16px 36px rgba(0,0,0,.55),0 0 0 3px color-mix(in srgb,var(--brass) 16%,transparent)}}',
        '.ball:active{transform:scale(.97)}',
        '.ball.show{display:flex}',
        '.ball.show{animation:ra-ball-in .2s cubic-bezier(.22,1,.36,1) both}',
        '@keyframes ra-ball-in{from{opacity:0;transform:scale(.9)}to{opacity:1;transform:none}}',
        '.ball .badge,.ball .gball{background:color-mix(in srgb,var(--brass) 16%,transparent);color:var(--brass);border:1px solid color-mix(in srgb,var(--brass) 30%,transparent);border-radius:99px;padding:3px 8px;font:800 11px ui-monospace,monospace}',
        '.ball .gball[hidden]{display:none}',

        // ---- sign-in bar and old social row ---------------------------------
        '.signinwarn{display:flex;align-items:center;gap:8px;margin:10px 14px 0;padding:10px 12px;border-radius:12px;background:color-mix(in srgb,var(--warn) 12%,var(--panel));border:1px solid color-mix(in srgb,var(--warn) 45%,transparent);font-size:12px;line-height:1.4;color:var(--ink);font-weight:600}',
        '.signinwarn[hidden]{display:none}',
        '.signintext{flex:1;min-width:0}',
        '.signinbtn{flex:0 0 auto;border:1px solid var(--warn);background:var(--warn);color:#1a1305;font-weight:800;font-size:11.5px;padding:6px 11px;border-radius:9px;cursor:pointer;transition:transform .12s ease,filter .12s ease}',
        '@media (hover:hover){.signinbtn:hover{filter:brightness(1.06);transform:translateY(-1px)}}',
        '.signinbtn:active{transform:scale(.97)}',
        '.socials{display:flex;gap:4px}',
        '.social{width:26px;height:26px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--dim);text-decoration:none;transition:color .12s ease,transform .12s ease}',
        '@media (hover:hover){.social:hover{color:var(--brass);transform:translateY(-1px)}}',

        // ---- simple / advanced visibility and reveal -------------------------
        '.card[data-ui="simple"] .statsline,.card[data-ui="simple"] .ptsline,.card[data-ui="simple"] .weekstrip,.card[data-ui="simple"] .weeknote,.card[data-ui="simple"] .dailyline,',
        '.card[data-ui="simple"] .livedata,.card[data-ui="simple"] .breakdown,.card[data-ui="simple"] .goal-chart,.card[data-ui="simple"] .goal-drop,.card[data-ui="simple"] .goal-retry,.card[data-ui="simple"] .goal-news,',
        '.card[data-ui="simple"] .section-label,.card[data-ui="simple"] .grid,.card[data-ui="simple"] .autoday,.card[data-ui="simple"] .socials,.card[data-ui="simple"] .debugline{display:none}',
        '.card[data-ui="simple"] .streakrow{display:none}',
        // 2.53.0: simpler Simple: no mode picker, no phase chips, no RGB, no
        // streak/points pills, no last run, no goal list, no worth line.
        '.card[data-ui="simple"] .modes,.card[data-ui="simple"] .phases,.card[data-ui="simple"] .rgbbtn,.card[data-ui="simple"] .lastrun,.card[data-ui="simple"] .goals-list,.card[data-ui="simple"] .goal-worth{display:none}',
        '[data-ui="simple"] .today-meta{display:none}',
        '.card[data-ui="simple"] .status{min-height:0}',
        // 2.51.0: Simple stays inside a 1440x900 screen with the new worth and
        // last-run lines: tighter vertical rhythm only in Simple.
        '.card[data-ui="simple"] .modes{margin-top:3px;padding:1px}',
        '.card[data-ui="simple"] .hero{padding:7px}',
        '.card[data-ui="simple"] .cta{margin-top:5px;padding:8px 14px}',
        '.card[data-ui="simple"] .status{margin-top:4px;padding:5px 11px 5px 29px}',
        '.card[data-ui="simple"] .goal{margin-top:6px;padding:7px 11px}',
        '.card[data-ui="simple"] .goal-rail{margin:5px 0 4px}',
        '.card[data-ui="simple"] .goal-worth{margin-top:2px;font-size:11px;line-height:1.3}',
        '[data-ui="simple"] .today{margin-top:6px;padding-top:4px}',
        '[data-ui="simple"] .today-meta{margin-top:4px}',
        '.card[data-ui="simple"] .lastrun{margin-top:3px;font-size:11px;line-height:1.3}',
        '.card[data-ui="simple"] .daily-items{margin-top:4px}',
        '.card[data-ui="simple"] .goals-list{margin-top:2px}',
        // 2.58.0: goals are optional. The Goals button shows or hides the full
        // list in both modes. Simple hides the goal box until a goal is set.
        '.card:not(.show-goals) .goals-list{display:none}',
        '.card.show-goals .goals-list{display:flex}',
        '.card.show-goals[data-ui="simple"] .goals-list{display:flex}',
        '.card[data-ui="simple"]:not(.has-goal) .goal{display:none}',
        // 2.61.0: Simple is only the basics: points today, the goal, the
        // Start/Stop button and the status. No cards, rows or extra numbers.
        '.card[data-ui="simple"] .autopill,.card[data-ui="simple"] .subtitle,.card[data-ui="simple"] .meter-pct,.card[data-ui="simple"] .today,.card[data-ui="simple"] .resetline,.card[data-ui="simple"] .changelog,.card[data-ui="simple"] .goal-sub,.card[data-ui="simple"] .goal-claim,.card[data-ui="simple"] .goal-label,.card[data-ui="simple"] .goal-edit,.card[data-ui="simple"] .goal-head>svg{display:none}',
        '.card[data-ui="simple"] .goal{background:none;border:0;box-shadow:none;padding:2px 0 0}',
        '.card[data-ui="simple"] .goal-name-text{font-size:11.5px;font-weight:700;color:var(--dim)}',
        '.card[data-ui="advanced"] .statsline,.card[data-ui="advanced"] .ptsline,.card[data-ui="advanced"] .weekstrip,.card[data-ui="advanced"] .weeknote,.card[data-ui="advanced"] .dailyline,',
        '.card[data-ui="advanced"] .modes,.card[data-ui="advanced"] .phases,.card[data-ui="advanced"] .grid,.card[data-ui="advanced"] .autoday,.card[data-ui="advanced"] .debugline{animation:ra-reveal .16s ease both}',
        '.card[data-ui="advanced"] .streakrow{animation:ra-reveal .16s ease both}',
        '@keyframes ra-reveal{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}',

        // ---- RGB accent ------------------------------------------------------
        '.card[data-rgb="on"] .mark{box-shadow:0 0 0 2px color-mix(in srgb,var(--brass) 32%,transparent),0 6px 18px color-mix(in srgb,var(--brass) 34%,transparent)}',
        '.card[data-rgb="on"] .rail,.card[data-rgb="on"] .goal-rail{border-color:color-mix(in srgb,var(--brass) 55%,var(--line))}',

        // ---- 2.44.0 Night Pass card: kept as the base of the 2.50.0 refresh --
        '.card{width:400px;border-radius:22px;padding:0 0 14px;color-scheme:dark;',
        'background:radial-gradient(120% 70% at 100% 0%,color-mix(in srgb,var(--brass) 8%,transparent) 0%,transparent 58%),linear-gradient(180deg,#151b28 0%,var(--bg) 46%);',
        'border:1px solid color-mix(in srgb,var(--line) 85%,#fff 6%);',
        'box-shadow:0 24px 60px rgba(0,0,0,.6),0 2px 6px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.06);',
        'transition:opacity .18s ease,transform .18s ease;animation:ra-card-in .24s cubic-bezier(.22,1,.36,1) both}',
        '.card::-webkit-scrollbar{width:8px}',
        '.card::-webkit-scrollbar-thumb{background:var(--line);border-radius:99px;border:2px solid transparent;background-clip:padding-box}',
        '.card::-webkit-scrollbar-track{background:transparent}',
        '@keyframes ra-card-in{from{opacity:0;transform:translateY(-6px) scale(.985)}to{opacity:1;transform:none}}',
        'button:focus-visible,.mode:focus-visible,input:focus-visible,select:focus-visible,a:focus-visible{outline:2px solid var(--brass);outline-offset:2px}',

        // ---- responsive and reduced motion ----------------------------------
        '@media (max-width:460px){.card{right:8px;left:8px;top:8px;width:auto;max-width:none;max-height:calc(100vh - 16px);overflow-y:auto;border-radius:18px}.ball{right:8px;top:8px}}',
        '@media (max-width:460px){.weekstrip{gap:4px;padding:5px 6px}}',
        '@media (max-width:460px){.title{font-size:14px}.minbtn{width:28px;height:28px}.minbtn,.uimode,.rgbbtn{height:28px}.uimode,.rgbbtn{padding:0 8px;font-size:10.5px}.hero{gap:10px;padding:10px}.ringwrap,.ring{width:72px;height:72px}.meter-num{font-size:22px}.mode{font-size:11.5px;padding:7px 4px}.goal-main{font-size:15px}}',
        '@media (max-height:820px){.head{padding:11px 11px 10px 14px}.meter{padding:10px 14px 0}.hero{padding:11px}.goal{margin-top:10px;padding:10px 12px}.today{margin-top:12px;padding-top:10px}.cta{margin-top:9px;padding:11px 14px}.status{margin-top:7px;padding:8px 12px 8px 30px}.changelog{margin-top:8px;padding:8px 10px}.foot{margin-top:10px;padding-top:8px}}',
        '@media (prefers-reduced-motion:reduce){.gitem .gbar i{transition:none}}',
        '@media (prefers-reduced-motion:reduce){.card[data-rgb="on"] .mark{box-shadow:none}}',
        '@media (prefers-reduced-motion:reduce){.di,.gitem{transition:none;animation:none}}',
        '@media (prefers-reduced-motion:reduce){.card,.mode,.cta,.fill,.goal-fill,.goal-edit,.goal-save,.goal-clear,.minbtn,.upd,.social,.ball,.autoday,.weekstrip .wk{transition:none}.wkbest{animation:none}.wkstreak{animation:none}}',
        '@media (prefers-reduced-motion:reduce){.card[data-ui="advanced"] .statsline,.card[data-ui="advanced"] .ptsline,.card[data-ui="advanced"] .weekstrip,.card[data-ui="advanced"] .weeknote,.card[data-ui="advanced"] .dailyline,.card[data-ui="advanced"] .modes,.card[data-ui="advanced"] .phases,.card[data-ui="advanced"] .grid,.card[data-ui="advanced"] .autoday,.goal-form,.goal-chart svg{animation:none}.uimode{transition:none}}',
        '@media (prefers-reduced-motion:reduce){.card,.ball.show{animation:none}.card[data-running="true"] .fill::after{animation:none;display:none}.autopill[data-auto="on"]::before,.status[data-tone="run"]::before{animation:none}.ring-fill{transition:none}}',
        '@media (prefers-reduced-motion:reduce){.goal-claim[data-claim="info"]::before,.changelog-dl::before,.upd[data-state="newer"] .upd-dot{animation:none}}',

        // ---- 2.87.0 UI pass --------------------------------------------------
        // Text wraps clean and long words never push the card wide.
        '.status,.plan-line,.goal-text,.goal-worth,.goal-news,.lastrun,.goal-claim,.signintext{text-wrap:pretty;overflow-wrap:anywhere}',
        '.card button,.card a,.ball{-webkit-tap-highlight-color:transparent}',
        // Simple: the goal name reads as the label it is, and the streak
        // warning shows when the day is close to its end.
        '.card[data-ui="simple"] .goal-name-text{font-size:12.5px;color:var(--ink)}',
        '.riskline{display:flex;width:fit-content;max-width:calc(100% - 28px);align-items:center;margin:6px 14px 0;padding:4px 10px;border-radius:99px;border:1px solid color-mix(in srgb,var(--warn) 60%,var(--line));background:color-mix(in srgb,var(--warn) 10%,var(--panel));font-size:11.5px;font-weight:700;color:var(--warn);line-height:1.35}',
        '.riskline[hidden]{display:none}',
        '.card[data-ui="advanced"] .riskline{display:none}',
        // Every transition and animation stops under reduced motion.
        '@media (prefers-reduced-motion:reduce){.wrap *{transition:none!important;animation:none!important}}',

        // ---- 2.88.0 Simple summary -------------------------------------------
        // Simple shows one small pill under the status: today's points and the
        // streak. When the streak is at risk the warn pill takes its place.
        '.simplestat{display:flex;width:fit-content;max-width:calc(100% - 28px);align-items:center;margin:6px 14px 0;padding:4px 10px;border-radius:99px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel2) 60%,transparent);font-size:11.5px;font-weight:700;color:var(--dim);line-height:1.35;text-wrap:pretty}',
        '.simplestat[hidden]{display:none}',
        '.card[data-ui="advanced"] .simplestat{display:none}',

        // ---- 2.89.0 Simple left today ----------------------------------------
        // Simple shows the points still open today in one more small pill.
        // Advanced hides it (the Today block has the chip), and the warn pill
        // takes its place when the streak is at risk.
        '.leftstat{display:flex;width:fit-content;max-width:calc(100% - 28px);align-items:center;margin:6px 14px 0;padding:4px 10px;border-radius:99px;border:1px solid color-mix(in srgb,var(--brass) 45%,var(--line));background:var(--panel);font-size:11.5px;font-weight:700;color:var(--brass);line-height:1.35;text-wrap:pretty}',
        '.leftstat[hidden]{display:none}',
        '.card[data-ui="advanced"] .leftstat{display:none}',

        // ---- 2.90.0 points history and best value -----------------------------
        // Simple: two small lines under the pills (this week's points and the
        // best value reward). Advanced hides them and shows the full blocks.
        '.weekline,.valueline{display:flex;width:fit-content;max-width:calc(100% - 28px);align-items:center;margin:6px 14px 0;font-size:11px;font-weight:700;color:var(--dim);line-height:1.35;text-wrap:pretty}',
        '.weekline[hidden],.valueline[hidden]{display:none}',
        '.card[data-ui="advanced"] .weekline,.card[data-ui="advanced"] .valueline{display:none}',
        '.card[data-ui="simple"] .history,.card[data-ui="simple"] .valuebox{display:none}',
        '.history{margin:8px 14px 0;padding:10px 12px;border:1px solid var(--line);border-radius:14px;background:color-mix(in srgb,var(--panel2) 55%,transparent)}',
        '.history[hidden],.valuebox[hidden]{display:none}',
        '.hchart{display:flex;align-items:flex-end;gap:3px;height:54px}',
        '.hbar{flex:1 1 0;height:100%;display:flex;align-items:flex-end;border-radius:4px;background:color-mix(in srgb,var(--line) 45%,transparent)}',
        '.hbar i{display:block;width:100%;border-radius:4px;background:color-mix(in srgb,var(--brass) 55%,transparent)}',
        '.hbar.hit i{background:var(--brass)}',
        '.hbar.today{outline:1px solid color-mix(in srgb,var(--brass) 70%,transparent);outline-offset:1px}',
        '.hsum{margin-top:8px;font-size:11.5px;font-weight:700;color:var(--ink);line-height:1.35;text-wrap:pretty}',
        '.hweeks{margin-top:6px;display:flex;flex-direction:column;gap:4px}',
        '.hweek{display:flex;align-items:baseline;gap:8px;font-size:11px;color:var(--dim)}',
        '.hwlabel{flex:1 1 auto;font-weight:700}',
        '.hwpts{font-weight:700;color:var(--ink);font-variant-numeric:tabular-nums}',
        '.hwdays{flex:0 0 auto;font-size:10.5px;color:var(--dim)}',
        '.valuebox{margin:8px 14px 0;padding:10px 12px;border:1px solid var(--line);border-radius:14px;background:color-mix(in srgb,var(--panel2) 55%,transparent);display:flex;flex-direction:column;gap:6px}',
        '.vrow{display:flex;flex-direction:column;gap:1px;font-size:11.5px;line-height:1.3}',
        '.vtop{display:flex;align-items:baseline;gap:8px}',
        '.vtitle{flex:1 1 auto;font-weight:700;color:var(--ink);overflow-wrap:anywhere}',
        '.vrate{flex:0 0 auto;font-weight:700;color:var(--brass);font-variant-numeric:tabular-nums}',
        '.vsub{font-size:10.5px;color:var(--dim);font-variant-numeric:tabular-nums}',
        '.vtip{font-size:11px;color:var(--dim);line-height:1.35;text-wrap:pretty}',

        // ---- 2.91.0 redeem goal: percent, pick button, reached notice, coupon --
        '.goal-pct{flex:0 0 auto;font-size:11px;font-weight:800;color:var(--brass);font-variant-numeric:tabular-nums}',
        '.goal-pick{flex:0 0 auto;border:1px solid var(--line);background:color-mix(in srgb,var(--bg) 40%,transparent);color:var(--dim);border-radius:9px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;transition:border-color .15s ease,color .15s ease,transform .15s ease}',
        '@media (hover:hover){.goal-pick:hover{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));color:var(--ink);background:var(--panel2);transform:translateY(-1px)}}',
        '.goal-pick:active{transform:scale(.96)}',
        '.goal-ready{display:inline-flex;align-items:center;gap:6px;margin-top:7px;margin-right:6px;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:800;line-height:1.35;color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,transparent);border:1px solid color-mix(in srgb,var(--ok) 32%,transparent)}',
        '.goal-ready[hidden]{display:none}',
        '.goal-ready::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;flex:0 0 auto}',
        '.goal-ready[data-ready="coupon"]{color:var(--brass);background:color-mix(in srgb,var(--brass) 12%,transparent);border-color:color-mix(in srgb,var(--brass) 40%,transparent)}',
        '.goal-redeem-coupon{display:inline-flex;align-items:center;gap:6px;margin-top:7px;padding:5px 11px;border-radius:999px;font-size:11px;font-weight:800;color:var(--brass);background:color-mix(in srgb,var(--brass) 12%,transparent);border:1px solid color-mix(in srgb,var(--brass) 40%,transparent);text-decoration:none;cursor:pointer;transition:transform .15s ease,filter .15s ease}',
        '@media (hover:hover){.goal-redeem-coupon:hover{filter:brightness(1.08);transform:translateY(-1px)}}',
        '.goal-redeem-coupon[hidden]{display:none}',
        '.goal-coupon{margin-top:4px;font-size:11px;font-weight:700;color:var(--brass);line-height:1.35}',
        '.goal-coupon[hidden]{display:none}',
        '.card[data-ui="advanced"] .goal-pct,.card[data-ui="advanced"] .goal-pick{display:none}',
        '.card[data-ui="simple"] .goal-coupon{display:none}',
        '.card[data-ui="simple"] .goal-ready{margin-top:5px}',

        // ---- 2.92.0 retry notes and the Simple today plan --------------------
        '.actrow.retry .actx{color:var(--warn)}',
        '.actrow.retry .actt{color:color-mix(in srgb,var(--warn) 70%,var(--dim))}',
        '.actrow .actr{flex:0 0 auto;font:800 9.5px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--warn);border:1px solid color-mix(in srgb,var(--warn) 40%,var(--line));border-radius:6px;padding:0 4px}',
        '.lastact[data-kind="retry"]{color:var(--warn)}',
        '.todayplan{margin:8px 14px 0;padding:9px 11px;border:1px solid var(--line);border-radius:14px;background:color-mix(in srgb,var(--panel2) 55%,transparent);display:flex;flex-direction:column;gap:6px}',
        '.todayplan[hidden]{display:none}',
        '.card[data-ui="advanced"] .todayplan{display:none}',
        '.tp-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}',
        '.tp-title{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--dim)}',
        '.tp-sum{font:700 10.5px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--brass)}',
        '.tp-sum[data-done="true"]{color:var(--ok)}',
        '.tp-list{display:flex;flex-wrap:wrap;gap:4px}',
        '.tp-item{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:99px;border:1px solid var(--line);background:color-mix(in srgb,var(--bg) 40%,transparent);font-size:11px;font-weight:700;color:var(--ink);line-height:1.35}',
        '.tp-dot{width:5px;height:5px;border-radius:50%;background:var(--brass);flex:0 0 auto}',
        '.tp-done{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700;color:var(--ok)}',
        '.tp-done::before{content:"\\2713";font-weight:800}',
        '.tp-goal{display:flex;flex-direction:column;gap:1px;padding-top:6px;border-top:1px solid var(--line-soft)}',
        '.tp-goal[hidden]{display:none}',
        '.tp-goal-text{font-size:12px;font-weight:800;color:var(--ink);line-height:1.3}',
        '.tp-goal-sub{font-size:10.5px;font-weight:700;color:var(--dim);line-height:1.3}',
        '.tp-goal[data-kind="reached"] .tp-goal-text{color:var(--ok)}',
        '.tp-goal[data-kind="coupon"] .tp-goal-text{color:var(--brass)}',
        '.tp-goal[data-kind="coupon"] .tp-goal-sub{color:var(--brass)}',

        // ---- 2.93.0 weekly summary and CSV export ----------------------------
        // Simple: the week line becomes a small card with the points of the
        // week, the best day and the streak, plus an export CSV button.
        '.card[data-ui="simple"] .weekline{display:flex;flex-direction:column;align-items:flex-start;gap:4px;width:auto;max-width:none;margin:8px 14px 0;padding:9px 11px;border:1px solid var(--line);border-radius:14px;background:color-mix(in srgb,var(--panel2) 55%,transparent);font-size:11.5px;font-weight:700;color:var(--ink);line-height:1.35}',
        '.ws-row{display:flex;flex-wrap:wrap;align-items:center;gap:3px 10px;font-size:11px;font-weight:700;color:var(--dim);line-height:1.35}',
        '.ws-best b,.ws-streak b{font-weight:700;color:var(--dim)}',
        '.ws-val{font-weight:800;color:var(--ink);font-variant-numeric:tabular-nums}',
        '.ws-streak[data-risk="true"] .ws-val{color:var(--warn)}',
        '.csvexport{display:inline-flex;align-items:center;gap:5px;margin-top:8px;padding:4px 9px;border-radius:9px;border:1px solid var(--line);background:color-mix(in srgb,var(--bg) 40%,transparent);color:var(--dim);font-size:11px;font-weight:700;cursor:pointer;transition:border-color .15s ease,color .15s ease,transform .15s ease}',
        '@media (hover:hover){.csvexport:hover{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));color:var(--ink);background:var(--panel2);transform:translateY(-1px)}}',
        '.csvexport:active{transform:scale(.96)}',
        '.ws-csv{margin-top:0;padding:2px 8px;font-size:10.5px}',

        // ---- 2.94.0 streak guard and history sparkline ------------------------
        // Simple: a clear warning card when the streak is at risk or the Daily
        // set is not done and the Bing day is almost over. Advanced hides it.
        '.guardline{display:flex;flex-direction:column;gap:3px;margin:8px 14px 0;padding:9px 11px;border-radius:14px;border:1px solid color-mix(in srgb,var(--warn) 55%,var(--line));background:color-mix(in srgb,var(--warn) 10%,var(--panel));font-size:11.5px;font-weight:700;line-height:1.35;text-wrap:pretty}',
        '.guardline[hidden]{display:none}',
        '.card[data-ui="advanced"] .guardline{display:none}',
        '.guardline[data-level="dset"]{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));background:color-mix(in srgb,var(--brass) 10%,var(--panel))}',
        '.guard-head{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px}',
        '.guard-icon{display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:50%;background:var(--warn);color:var(--brass-ink);font-size:10px;font-weight:900;line-height:1;flex:0 0 auto}',
        '.guardline[data-level="dset"] .guard-icon{background:var(--brass)}',
        '.guard-title{font-size:12px;font-weight:800;color:var(--warn);letter-spacing:.01em}',
        '.guardline[data-level="dset"] .guard-title{color:var(--brass)}',
        '.guard-time{margin-left:auto;font:700 10.5px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim);font-variant-numeric:tabular-nums}',
        '.guard-sub{font-size:11.5px;font-weight:700;color:var(--ink)}',
        '.guard-note{display:flex;flex-wrap:wrap;gap:2px 10px;font-size:10.5px;font-weight:700;color:var(--dim)}',
        '.guard-prot.warn{color:var(--warn)}',
        // Advanced: the Points history block gets a sparkline over the 14 day
        // columns, round dots on the days with points, a ring on today and a
        // small axis row.
        '.hchart{position:relative;display:flex;align-items:flex-end;gap:3px;height:58px}',
        '.hspark{position:absolute;inset:0;z-index:2;width:100%;height:100%;overflow:visible;pointer-events:none}',
        '.hspark .hbase{stroke:color-mix(in srgb,var(--line) 80%,transparent);stroke-width:1;stroke-dasharray:2 3;vector-effect:non-scaling-stroke}',
        '.hspark .hline{fill:none;stroke:var(--brass);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}',
        '.hbar{position:relative;z-index:1;flex:1 1 0;height:100%;display:flex;align-items:flex-end;border-radius:4px;background:transparent;transition:background .15s ease}',
        '@media (hover:hover){.hbar:hover{background:color-mix(in srgb,var(--brass) 12%,transparent)}}',
        '.hbar i{display:block;width:100%;border-radius:4px;background:color-mix(in srgb,var(--brass) 22%,transparent)}',
        '.hbar.hit i{background:linear-gradient(180deg,var(--brass),color-mix(in srgb,var(--brass) 35%,transparent))}',
        '.hbar.today{outline:none}',
        '.hbar.today i{box-shadow:0 0 0 1px color-mix(in srgb,var(--brass) 85%,transparent)}',
        '.hdot{position:absolute;z-index:3;width:5px;height:5px;border-radius:50%;background:var(--brass);transform:translate(-50%,-50%);pointer-events:none;box-shadow:0 0 0 2px color-mix(in srgb,var(--panel) 80%,transparent)}',
        '.hdot.best{width:6px;height:6px;background:var(--ink)}',
        '.hdot.today{width:8px;height:8px;background:var(--ink);box-shadow:0 0 0 2px var(--brass)}',
        '.haxis{display:flex;justify-content:space-between;margin-top:3px;font-size:10px;font-weight:700;color:var(--dim);font-variant-numeric:tabular-nums}',

        // ---- 2.95.0 points forecast -------------------------------------------
        // One small line under the goal: at this pace, the date the goal is
        // reached and the days left. The date is brass; the rest is dim.
        '.goal-forecast{margin-top:5px;font-size:11px;font-weight:700;color:var(--dim);line-height:1.35;text-wrap:pretty;overflow-wrap:anywhere}',
        '.goal-forecast[hidden]{display:none}',
        '.goal-forecast .gf-date{font-weight:800;color:var(--brass);font-variant-numeric:tabular-nums}',
        '.goal-forecast .gf-days{color:var(--dim);font-variant-numeric:tabular-nums}',
        '.card[data-ui="simple"] .goal-forecast{margin-top:3px;font-size:10.5px;line-height:1.3}',

        // ---- 2.96.0 today plan points -----------------------------------------
        // Every task shows how many points it gives, biggest points first. The
        // points are brass and the chip border warms up when the points are known.
        '.tp-pts{font:800 10px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--brass);letter-spacing:.01em;font-variant-numeric:tabular-nums}',
        '.tp-item[data-pts]{border-color:color-mix(in srgb,var(--brass) 30%,var(--line))}',

        // ---- 2.97.0 report card -----------------------------------------------
        // Simple: the report card of the day. A soft green tint for the done
        // work, three big numbers (points, tasks, time saved) and the done
        // chips with a check mark. Advanced hides it.
        '.reportcard{margin:8px 14px 0;padding:10px 12px;border:1px solid color-mix(in srgb,var(--ok) 26%,var(--line));border-radius:14px;background:linear-gradient(155deg,color-mix(in srgb,var(--ok) 9%,var(--panel2)) 0%,color-mix(in srgb,var(--panel2) 55%,transparent) 60%);display:flex;flex-direction:column;gap:8px}',
        '.reportcard[hidden]{display:none}',
        '.card[data-ui="advanced"] .reportcard{display:none}',
        '.rc-head{display:flex;align-items:center;gap:8px}',
        '.rc-title{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--dim)}',
        '.rc-badge{margin-left:auto;font:700 10.5px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim)}',
        '.rc-copy{display:inline-flex;align-items:center;padding:2px 7px;border-radius:8px;border:1px solid var(--line);background:color-mix(in srgb,var(--bg) 40%,transparent);color:var(--dim);font-size:10px;font-weight:700;cursor:pointer;transition:border-color .15s ease,color .15s ease,transform .15s ease}',
        '@media (hover:hover){.rc-copy:hover{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));color:var(--ink);background:var(--panel2);transform:translateY(-1px)}}',
        '.rc-copy:active{transform:scale(.96)}',
        '.rc-copy[data-copied="yes"]{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 45%,var(--line))}',
        '.rc-copy[data-copied="no"]{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 45%,var(--line))}',
        '.rc-say{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',

        // ---- 2.99.0 weekly report card ----------------------------------------
        // Simple: the weekly report card (points of the week, tasks, time
        // saved). Same stat boxes as the report card of the day, brass tint,
        // compact so the Simple card still fits a 1440x900 screen.
        '.weekcard{margin:6px 14px 0;padding:8px 12px;border-color:color-mix(in srgb,var(--brass) 26%,var(--line));background:linear-gradient(155deg,color-mix(in srgb,var(--brass) 8%,var(--panel2)) 0%,color-mix(in srgb,var(--panel2) 55%,transparent) 60%)}',
        '.weekcard .rc-stat{padding:4px 8px}',
        '.weekcard .rc-val{font-size:13px}',
        '.weekcard .rc-label{font-size:9px}',
        '.card[data-ui="simple"] .hero{padding:6px}',
        '.card[data-ui="simple"] .cta{margin-top:4px;padding:7px 14px}',
        '.card[data-ui="simple"] .status{margin-top:3px;padding:4px 11px 4px 29px}',
        '.card[data-ui="simple"] .simplestat,.card[data-ui="simple"] .leftstat{margin-top:4px}',
        '.card[data-ui="simple"] .valueline{margin-top:4px}',
        '.card[data-ui="simple"] .lastact{margin-top:3px}',
        '.card[data-ui="simple"] .goal{margin-top:4px}',
        '.card[data-ui="simple"] .todayplan{margin-top:6px}',
        '.card[data-ui="simple"] .foot{margin-top:4px;padding-top:4px}',
        '.rc-stats{display:flex;gap:6px}',
        '.rc-stat{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:1px;padding:6px 8px;border-radius:10px;border:1px solid var(--line-soft);background:color-mix(in srgb,var(--bg) 35%,transparent)}',
        '.rc-stat[hidden]{display:none}',
        '.rc-val{font:800 15px/1.15 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}',
        '.rc-val.pts{color:var(--ok)}',
        '.rc-val.saved{color:var(--brass)}',
        '.rc-label{font-size:9.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--dim);line-height:1.25}',
        '.rc-list{display:flex;flex-wrap:wrap;gap:4px}',
        '.rc-item{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:99px;border:1px solid color-mix(in srgb,var(--ok) 28%,var(--line));background:color-mix(in srgb,var(--ok) 7%,transparent);font-size:11px;font-weight:700;color:var(--ink);line-height:1.35}',
        '.rc-item::before{content:"\\2713";font-weight:800;font-size:10px;color:var(--ok);line-height:1}',
        '.rc-pts{font:800 10px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--brass);letter-spacing:.01em;font-variant-numeric:tabular-nums}',
        // ---- 3.0.0 Aurora refresh ---------------------------------------------
        // A full look pass: a new type scale, softer surfaces with a gradient
        // edge, a warm glow behind the header mark, and short calm motion.
        // These rules override the older blocks above. Simple stays compact
        // enough for a 1440x900 screen with the what's new note.
        '.wrap{--r-card:24px;--r-box:16px;--r-chip:12px;--edge:rgba(255,255,255,.09);--mono:ui-monospace,"Cascadia Mono","Cascadia Code","SF Mono",Consolas,monospace}',
        '.meter-num,.meter-pct,.phase b,.livedata,.breakdown,.actlog-sum,.actrow .actt,.actrow .actp,.actrow .actr,.statsline,.ptsline,.dailyline,.resetline,.field input,.debugline,.ver,.ball .badge,.ball .gball,.tp-sum,.guard-time,.tp-pts,.rc-badge,.rc-val,.rc-pts,.autopill{font-family:var(--mono)}',
        '.card{width:400px;border-radius:24px;padding:0 0 14px;border:1px solid transparent;background:radial-gradient(120% 80% at 100% 0%,color-mix(in srgb,var(--brass) 13%,transparent) 0%,transparent 56%),radial-gradient(90% 60% at 0% 100%,color-mix(in srgb,#5aa9f7 9%,transparent) 0%,transparent 62%),linear-gradient(180deg,#161c2b 0%,#10141d 48%,#0c0f16 100%) padding-box,linear-gradient(160deg,color-mix(in srgb,var(--brass) 52%,#2b3445) 0%,#2b3445 34%,color-mix(in srgb,#5aa9f7 26%,#2b3445) 68%,color-mix(in srgb,var(--ok) 26%,#2b3445) 100%) border-box;box-shadow:0 30px 80px rgba(0,0,0,.62),0 6px 18px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.08);animation:ra-card-in .32s cubic-bezier(.22,1,.36,1) both}',
        '@keyframes ra-card-in{from{opacity:0;transform:translateY(-8px) scale(.98)}to{opacity:1;transform:none}}',
        '@keyframes ra-rise{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}',
        '.head{padding:11px 12px 10px 14px;gap:9px;border-bottom:1px solid var(--edge);background:linear-gradient(180deg,rgba(255,255,255,.05),transparent)}',
        '.mark{width:40px;height:40px;border-radius:13px;background:linear-gradient(160deg,color-mix(in srgb,var(--brass) 80%,#fff) 0%,var(--brass) 52%,color-mix(in srgb,var(--brass) 76%,#6b3f00) 100%);box-shadow:0 8px 20px color-mix(in srgb,var(--brass) 30%,transparent),inset 0 1px 0 rgba(255,255,255,.5),inset 0 -1px 0 rgba(0,0,0,.2);position:relative;overflow:hidden}',
        '.mark::after{content:"";position:absolute;inset:-40% -70%;background:linear-gradient(105deg,transparent 40%,rgba(255,255,255,.45) 50%,transparent 60%);transform:translateX(-130%);animation:ra-mark-sheen 7s ease-in-out infinite}',
        '@keyframes ra-mark-sheen{0%,70%{transform:translateX(-130%)}86%,100%{transform:translateX(130%)}}',
        '.title{font-size:16px;font-weight:800;letter-spacing:-.3px;line-height:1.15}',
        '.subtitle{font-size:11.5px;font-weight:600;letter-spacing:.1px}',
        '.minbtn,.uimode,.rgbbtn{height:30px;border-radius:11px;border-color:var(--edge);background:color-mix(in srgb,var(--panel2) 55%,transparent)}',
        '@media (hover:hover){.minbtn:hover,.uimode:hover,.rgbbtn:hover{background:var(--panel2);border-color:color-mix(in srgb,var(--brass) 60%,var(--line));transform:translateY(-1px)}}',
        '.meter{padding:10px 14px 0}',
        '.hero{padding:10px;gap:13px;border-radius:20px;background:linear-gradient(150deg,color-mix(in srgb,var(--brass) 14%,var(--panel2)) 0%,var(--panel) 48%,color-mix(in srgb,var(--bg) 86%,#000) 100%);border:1px solid color-mix(in srgb,var(--brass) 28%,var(--line));box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 14px 30px rgba(0,0,0,.28)}',
        '.ringwrap,.ring{width:84px;height:84px}',
        '.ring-track{stroke:#0a0d13;stroke-width:7}',
        '.ring-fill{stroke-width:7;filter:drop-shadow(0 0 5px color-mix(in srgb,var(--brass) 45%,transparent))}',
        '.meter-num{font-size:28px;letter-spacing:-1.2px}',
        '.meter-of{font-size:11px;letter-spacing:.3px}',
        '.hero-label{font-size:13px;font-weight:800;letter-spacing:-.1px}',
        '.meter-pct{padding:4px 9px;border-radius:99px}',
        '.rail{height:9px;background:#0a0d13;border-color:var(--edge)}',
        '.fill{background:linear-gradient(90deg,color-mix(in srgb,var(--brass) 68%,#000) 0%,var(--brass) 55%,color-mix(in srgb,var(--brass) 80%,#fff) 100%)}',
        '.phase{padding:5px 9px;border-radius:10px;border-color:var(--edge);background:color-mix(in srgb,var(--bg) 55%,transparent)}',
        '.modes{margin:8px 14px 0;padding:3px;border-radius:15px;border-color:var(--edge);background:color-mix(in srgb,var(--bg) 72%,transparent)}',
        '.mode{padding:8px 6px;border-radius:11px;font-size:12px;font-weight:700}',
        '.mode.active{background:linear-gradient(180deg,color-mix(in srgb,var(--brass) 20%,var(--panel2)) 0%,color-mix(in srgb,var(--brass) 12%,var(--panel)) 100%);border-color:color-mix(in srgb,var(--brass) 60%,var(--line));box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 4px 12px rgba(0,0,0,.3)}',
        '.cta{margin:9px 14px 0;border-radius:15px;padding:10px 14px;font-size:15px;letter-spacing:-.1px;background:linear-gradient(180deg,color-mix(in srgb,var(--brass) 86%,#fff) 0%,var(--brass) 58%,color-mix(in srgb,var(--brass) 86%,#7a4a00) 100%);box-shadow:0 12px 28px color-mix(in srgb,var(--brass) 26%,transparent),inset 0 1px 0 rgba(255,255,255,.4),inset 0 -1px 0 rgba(0,0,0,.2);transition:transform .16s cubic-bezier(.22,1,.36,1),filter .16s ease,box-shadow .16s ease}',
        '@media (hover:hover){.cta:hover{transform:translateY(-1px);filter:brightness(1.06);box-shadow:0 16px 34px color-mix(in srgb,var(--brass) 32%,transparent),inset 0 1px 0 rgba(255,255,255,.45)}}',
        '.cta:active{transform:translateY(0) scale(.985)}',
        '.cta.stop{background:linear-gradient(180deg,#c0503f 0%,#9c372d 100%);color:#fff4ee;box-shadow:0 12px 28px rgba(166,61,50,.3),inset 0 1px 0 rgba(255,255,255,.2)}',
        '.cta.resume{background:linear-gradient(180deg,color-mix(in srgb,var(--brass) 86%,#fff) 0%,var(--brass) 58%,color-mix(in srgb,var(--brass) 86%,#7a4a00) 100%);color:var(--brass-ink)}',
        '.status{margin:7px 14px 0;padding:7px 12px 7px 30px;border-radius:13px;border-color:var(--edge);background:color-mix(in srgb,var(--panel2) 42%,transparent);font-size:12.5px;line-height:1.45}',
        '.status::before{left:12px;top:12px}',
        '.goal{margin:10px 14px 0;padding:10px 12px;border-radius:18px;border-color:var(--edge);background:linear-gradient(180deg,color-mix(in srgb,var(--panel2) 94%,#fff 3%) 0%,var(--panel) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 8px 20px rgba(0,0,0,.16)}',
        '.goal-rail{height:9px;background:#0a0d13;border-color:var(--edge)}',
        '.goal-fill{background:linear-gradient(90deg,color-mix(in srgb,var(--brass) 70%,#000) 0%,var(--brass) 100%)}',
        '.goal-main{font-size:17px;letter-spacing:-.3px}',
        '.goal-name-text{font-size:13.5px}',
        '.goal-head>svg{width:26px;height:26px;padding:6px;border-radius:9px}',
        '.today{margin:10px 14px 0;padding:8px 0 0;border-top-color:var(--edge)}',
        '.today-title{font-size:12px;letter-spacing:.02em}',
        '.gitem{padding:5px 2px}',
        '.gitem.fresh{border-radius:10px}',
        '.reportcard{padding:11px 12px;border-radius:16px;gap:9px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}',
        '.rc-stat{padding:7px 9px;border-radius:11px;border-color:var(--edge);background:color-mix(in srgb,var(--bg) 42%,transparent)}',
        '.rc-val{font-size:16px}',
        '.rc-label{font-size:9.5px;letter-spacing:.06em}',
        '.rc-item{padding:4px 9px;border-radius:99px}',
        '.weekcard{padding:9px 12px;border-radius:16px}',
        '.weekcard .rc-stat{padding:5px 9px}',
        '.weekcard .rc-val{font-size:14px}',
        '.weekcard .rc-label{font-size:9px}',
        '.todayplan{padding:10px 11px;border-radius:16px;border-color:var(--edge);background:color-mix(in srgb,var(--panel2) 48%,transparent)}',
        '.tp-item{padding:4px 9px;border-color:var(--edge);background:color-mix(in srgb,var(--bg) 45%,transparent)}',
        '.tp-title{letter-spacing:.1em}',
        '.card[data-ui="simple"] .weekline{padding:9px 11px;border-radius:16px;border-color:var(--edge);background:color-mix(in srgb,var(--panel2) 48%,transparent)}',
        '.csvexport{border-radius:10px;border-color:var(--edge)}',
        '.statsline{border-radius:14px;border-color:var(--edge);background:color-mix(in srgb,var(--panel2) 55%,transparent)}',
        '.section-label{font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--dim)}',
        '.weekstrip{border-radius:16px;border-color:var(--edge);background:color-mix(in srgb,var(--panel2) 48%,transparent)}',
        '.weekstrip .wk{border-radius:10px}',
        '.history,.valuebox{border-radius:16px;border-color:var(--edge);background:color-mix(in srgb,var(--panel2) 48%,transparent)}',
        '.field input{border-radius:11px;border-color:var(--edge);background:#0a0d13}',
        '.autoday{border-radius:13px;border-color:var(--edge)}',
        '.changelog{border-radius:16px}',
        '.foot{margin:8px 14px 0;padding-top:7px;border-top-color:var(--edge)}',
        '.upd{border-radius:11px;border-color:var(--edge)}',
        '.ball{height:48px;padding:0 15px 0 9px;border-color:color-mix(in srgb,var(--brass) 60%,var(--line));background:linear-gradient(180deg,#202839 0%,#12161f 100%);box-shadow:0 16px 36px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.09),0 0 0 1px rgba(0,0,0,.3);transition:transform .18s cubic-bezier(.22,1,.36,1),border-color .18s ease,box-shadow .18s ease}',
        '@media (hover:hover){.ball:hover{transform:translateY(-1px);border-color:var(--brass);box-shadow:0 18px 40px rgba(0,0,0,.6),0 0 0 4px color-mix(in srgb,var(--brass) 14%,transparent)}}',
        '.ballmark{width:30px;height:30px;background:color-mix(in srgb,var(--brass) 20%,transparent);color:var(--brass)}',
        '.whatsnew{display:flex;align-items:flex-start;gap:7px;margin:8px 14px 0;padding:7px 9px 7px 10px;border-radius:14px;border:1px solid color-mix(in srgb,var(--brass) 34%,var(--line));background:linear-gradient(140deg,color-mix(in srgb,var(--brass) 12%,var(--panel2)) 0%,color-mix(in srgb,var(--panel2) 60%,transparent) 70%);box-shadow:inset 0 1px 0 rgba(255,255,255,.06);animation:ra-rise .3s cubic-bezier(.22,1,.36,1) both}',
        '.whatsnew[hidden]{display:none}',
        '.wn-spark{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:7px;background:color-mix(in srgb,var(--brass) 18%,transparent);color:var(--brass);margin-top:1px}',
        '.wn-text{flex:1;min-width:0;font-size:11px;font-weight:600;line-height:1.4;color:var(--dim);text-wrap:pretty}',
        '.wn-text b{color:var(--ink);font-weight:800}',
        '.wn-close{flex:0 0 auto;border:1px solid color-mix(in srgb,var(--brass) 40%,var(--line));background:color-mix(in srgb,var(--brass) 12%,transparent);color:var(--brass);border-radius:9px;padding:3px 8px;font-size:10.5px;font-weight:800;cursor:pointer;white-space:nowrap;transition:transform .14s ease,background .14s ease,border-color .14s ease}',
        '@media (hover:hover){.wn-close:hover{background:color-mix(in srgb,var(--brass) 20%,transparent);border-color:var(--brass);transform:translateY(-1px)}}',
        '.wn-close:active{transform:scale(.96)}',
        '.goal,.todayplan,.reportcard,.weekcard,.history,.valuebox,.whatsnew{animation:ra-rise .3s cubic-bezier(.22,1,.36,1) both}',
        // Simple stays inside a 1440x900 screen with the what's new note.
        '.card[data-ui="simple"] .head{padding:8px 10px 7px 12px;gap:8px}',
        '.card[data-ui="simple"] .mark{width:36px;height:36px;border-radius:12px}',
        '.card[data-ui="simple"] .meter{padding:7px 14px 0}',
        '.card[data-ui="simple"] .hero{padding:6px;gap:11px;border-radius:18px}',
        '.card[data-ui="simple"] .ringwrap,.card[data-ui="simple"] .ring{width:78px;height:78px}',
        '.card[data-ui="simple"] .meter-num{font-size:25px}',
        '.card[data-ui="simple"] .cta{margin-top:5px;padding:7px 14px;border-radius:13px;font-size:14px}',
        '.card[data-ui="simple"] .status{margin-top:4px;padding:4px 11px 4px 29px;border-radius:12px}',
        '.card[data-ui="simple"] .status::before{left:11px;top:9px}',
        '.card[data-ui="simple"] .simplestat,.card[data-ui="simple"] .leftstat{margin-top:4px;padding:3px 10px}',
        '.card[data-ui="simple"] .weekline{margin-top:6px;padding:7px 10px;gap:3px;border-radius:14px}',
        '.card[data-ui="simple"] .weekline .csvexport{margin-top:4px;padding:2px 8px}',
        '.card[data-ui="simple"] .valueline{margin-top:3px}',
        '.card[data-ui="simple"] .lastact{margin-top:2px}',
        '.card[data-ui="simple"] .goal{margin-top:4px}',
        '.card[data-ui="simple"] .goal-rail{margin:4px 0 3px}',
        '.card[data-ui="simple"] .goal-main{font-size:15px}',
        '.card[data-ui="simple"] .goal-forecast{margin-top:2px}',
        '.card[data-ui="simple"] .todayplan{margin-top:6px;padding:7px 10px;gap:5px;border-radius:14px}',
        '.card[data-ui="simple"] .tp-item{padding:2px 8px}',
        '.card[data-ui="simple"] .tp-goal{padding-top:4px}',
        '.card[data-ui="simple"] .reportcard{margin-top:6px;padding:8px 11px;gap:6px;border-radius:14px}',
        '.card[data-ui="simple"] .rc-stat{padding:5px 8px}',
        '.card[data-ui="simple"] .rc-val{font-size:15px}',
        '.card[data-ui="simple"] .rc-item{padding:2px 8px}',
        '.card[data-ui="simple"] .weekcard{margin-top:5px;padding:6px 11px;border-radius:14px}',
        '.card[data-ui="simple"] .weekcard .rc-stat{padding:3px 8px}',
        '.card[data-ui="simple"] .weekcard .rc-val{font-size:13px}',
        '.card[data-ui="simple"] .foot{margin-top:4px;padding-top:4px}',
        '.card[data-ui="simple"] .whatsnew{margin-top:6px;padding:6px 8px 6px 9px;border-radius:13px}',
        '.card[data-ui="simple"] .wn-spark{width:18px;height:18px}',
        '.card[data-ui="simple"] .wn-text{font-size:10.5px;line-height:1.35}',
        '.card[data-ui="simple"] .wn-close{padding:2px 7px;font-size:10px}',
        '@media (max-width:460px){.card{right:8px;left:8px;top:8px;width:auto;max-width:none;max-height:calc(100vh - 16px);overflow-y:auto;border-radius:20px}.ball{right:8px;top:8px}}',
        '@media (max-width:460px){.title{font-size:15px}.minbtn{width:28px;height:28px}.minbtn,.uimode,.rgbbtn{height:28px}.uimode,.rgbbtn{padding:0 8px;font-size:10.5px}.hero{gap:10px;padding:9px}.ringwrap,.ring{width:72px;height:72px}.meter-num{font-size:22px}.mode{font-size:11.5px;padding:7px 4px}.goal-main{font-size:15px}}',
        // ---- 3.0.1 light theme and theme toggle --------------------------------
        // The tokens live on .wrap, so one data-theme attribute flips the card
        // and the floating chip together. The dark theme stays the default.
        '.wrap[data-theme="light"]{--bg:#f4eee2;--panel:#fffdf8;--panel2:#f8f1e3;--line:#dcd1bc;--line-soft:rgba(29,35,48,.08);--ink:#1c2330;--dim:#5a6474;--brass:#8f580c;--brass-ink:#fff8ea;--ok:#1d7a45;--warn:#8a5200;--bad:#b3261e}',
        '.wrap[data-theme="light"] .card{background:radial-gradient(120% 80% at 100% 0%,color-mix(in srgb,var(--brass) 12%,transparent) 0%,transparent 56%),radial-gradient(90% 60% at 0% 100%,color-mix(in srgb,#5aa9f7 8%,transparent) 0%,transparent 62%),linear-gradient(180deg,#fffdf8 0%,#faf5ea 48%,#f3ecdd 100%) padding-box,linear-gradient(160deg,color-mix(in srgb,var(--brass) 55%,#d9cfbb) 0%,#d9cfbb 34%,color-mix(in srgb,#5aa9f7 26%,#d9cfbb) 68%,color-mix(in srgb,var(--ok) 26%,#d9cfbb) 100%) border-box;box-shadow:0 26px 60px rgba(70,52,20,.22),0 4px 14px rgba(70,52,20,.12),inset 0 1px 0 rgba(255,255,255,.85)}',
        '.wrap[data-theme="light"] .head{background:linear-gradient(180deg,rgba(255,255,255,.7),transparent)}',
        '.wrap[data-theme="light"] .hero{background:linear-gradient(150deg,color-mix(in srgb,var(--brass) 12%,var(--panel2)) 0%,var(--panel) 48%,var(--bg) 100%);border-color:color-mix(in srgb,var(--brass) 30%,var(--line));box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 10px 24px rgba(70,52,20,.12)}',
        '.wrap[data-theme="light"] .ring-track{stroke:#e7dcc6}',
        '.wrap[data-theme="light"] .rail,.wrap[data-theme="light"] .goal-rail{background:#e7dcc6}',
        '.wrap[data-theme="light"] .cta,.wrap[data-theme="light"] .cta.resume{background:linear-gradient(180deg,color-mix(in srgb,var(--brass) 94%,#fff) 0%,var(--brass) 55%,color-mix(in srgb,var(--brass) 86%,#2e1a00) 100%);color:var(--brass-ink);box-shadow:0 10px 24px color-mix(in srgb,var(--brass) 26%,transparent),inset 0 1px 0 rgba(255,255,255,.3),inset 0 -1px 0 rgba(0,0,0,.12)}',
        '.wrap[data-theme="light"] .cta.stop{background:linear-gradient(180deg,#c0503f 0%,#9c372d 100%);color:#fff4ee}',
        '.wrap[data-theme="light"] .ball{background:linear-gradient(180deg,#fffdf8 0%,#f3ecdd 100%);box-shadow:0 14px 32px rgba(70,52,20,.22),inset 0 1px 0 rgba(255,255,255,.9),0 0 0 1px rgba(70,52,20,.06)}',
        '.wrap[data-theme="light"] .ball .badge,.wrap[data-theme="light"] .ball .gball{background:color-mix(in srgb,var(--brass) 10%,transparent)}',
        '.wrap[data-theme="light"] .field input,.wrap[data-theme="light"] .goal-select,.wrap[data-theme="light"] .goal-cname,.wrap[data-theme="light"] .goal-cpts{background:#fffdf8}',
        '.wrap[data-theme="light"] .signinbtn,.wrap[data-theme="light"] .changelog a.changelog-link[data-dl="error"],.wrap[data-theme="light"] .changelog a.changelog-link[data-dl="ok"]{color:#fff8ea}',
        '.wrap[data-theme="light"] .gitem.fresh .gt::after{color:#fff8ea}',
        '.wrap[data-theme="light"] .mark{box-shadow:0 8px 18px color-mix(in srgb,var(--brass) 30%,transparent),inset 0 1px 0 rgba(255,255,255,.45),inset 0 -1px 0 rgba(0,0,0,.18)}',
        '.themebtn{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 7px;border-radius:8px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel) 70%,transparent);color:var(--dim);font-size:10px;font-weight:800;letter-spacing:.02em;cursor:pointer;white-space:nowrap;transition:transform .14s ease,border-color .14s ease,color .14s ease,background .14s ease}',
        '@media (hover:hover){.themebtn:hover{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));color:var(--ink);background:var(--panel2);transform:translateY(-1px)}}',
        '.themebtn:active{transform:scale(.96)}',
        '.themebtn .theme-ico{display:inline-flex;align-items:center;justify-content:center}',
        '.themebtn .theme-ico.sun{display:none}',
        '.wrap[data-theme="light"] .themebtn .theme-ico.sun{display:inline-flex}',
        '.wrap[data-theme="light"] .themebtn .theme-ico.moon{display:none}',
        '.foot{justify-content:flex-start;gap:8px}',
        '.foot .upd{margin-left:auto}',
        // ---- 3.0.2 streak calendar and streak line ------------------------------
        // The calendar and the line use the theme tokens only, so both themes
        // work with no extra rules.
        '.streakbar{display:flex;align-items:center;gap:5px;margin:6px 14px 0;padding:4px 10px;border-radius:12px;border:1px solid color-mix(in srgb,var(--brass) 30%,var(--line));background:color-mix(in srgb,var(--brass) 7%,var(--panel));font-size:11px;font-weight:700;color:var(--dim);line-height:1.35;text-wrap:pretty}',
        '.streakbar[hidden]{display:none}',
        '.card[data-ui="advanced"] .streakbar{display:none}',
        '.streakbar .sb-ico{display:inline-flex;align-items:center;color:var(--brass);flex:0 0 auto}',
        '.streakbar .sb-main{color:var(--brass);font-weight:800}',
        '.streakbar .sb-rest{color:var(--dim)}',
        '.streakbar[data-tone="ok"] .sb-rest{color:var(--ok)}',
        '.streakbar[data-tone="warn"]{border-color:color-mix(in srgb,var(--warn) 55%,var(--line));background:color-mix(in srgb,var(--warn) 8%,var(--panel))}',
        '.streakbar[data-tone="warn"] .sb-ico,.streakbar[data-tone="warn"] .sb-main{color:var(--warn)}',
        '.pills{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 14px 0}',
        '.pills[hidden]{display:none}',
        '.card .pills .simplestat,.card .pills .leftstat{margin:0}',
        '.card[data-ui="advanced"] .pills{display:none}',
        '.card[data-ui="simple"] .pills{margin-top:4px}',
        '.card[data-ui="simple"] .streakbar{margin-top:4px}',
        '.card[data-ui="simple"] .streakcal,.card[data-ui="simple"] .streakcal-head{display:none}',
        '.streakcal{margin:8px 14px 0;padding:10px 10px 9px;border-radius:16px;border:1px solid var(--line);background:var(--panel)}',
        '.streakcal[hidden]{display:none}',
        '.sc-top{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:7px}',
        '.sc-month{font-size:12.5px;font-weight:800;color:var(--ink);letter-spacing:-.1px}',
        '.sc-sum{font-size:10.5px;font-weight:800;color:var(--brass);white-space:nowrap}',
        '.sc-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}',
        '.sc-dow{font-size:9.5px;font-weight:800;letter-spacing:.4px;color:var(--dim);text-align:center;padding-bottom:2px}',
        '.sc-day{display:flex;align-items:center;justify-content:center;height:24px;border-radius:8px;font-size:10.5px;font-weight:700;color:var(--dim);font-variant-numeric:tabular-nums;line-height:1}',
        '.sc-day.blank{visibility:hidden}',
        '.sc-day.off{color:color-mix(in srgb,var(--dim) 60%,transparent)}',
        '.sc-day.future{color:color-mix(in srgb,var(--dim) 38%,transparent)}',
        '.sc-day.rec{color:var(--dim)}',
        '.sc-day.hit{background:color-mix(in srgb,var(--brass) 16%,transparent);color:var(--brass)}',
        '.sc-day.on{background:var(--brass);color:var(--brass-ink);font-weight:800}',
        '.sc-day.today{box-shadow:inset 0 0 0 1.5px var(--brass)}',
        '.sc-day.on.today{box-shadow:inset 0 0 0 1.5px var(--brass-ink),0 0 0 1.5px var(--brass)}',
        '.sc-legend{display:flex;flex-wrap:wrap;gap:9px;margin-top:8px;font-size:9.5px;font-weight:700;color:var(--dim)}',
        '.sc-lg{display:inline-flex;align-items:center;gap:4px}',
        '.sc-lg i{display:inline-block;width:8px;height:8px;border-radius:3px}',
        '.sc-lg.on i{background:var(--brass)}',
        '.sc-lg.hit i{background:color-mix(in srgb,var(--brass) 22%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--brass) 45%,transparent)}',
        '.sc-lg.today i{box-shadow:inset 0 0 0 1.5px var(--brass)}',
        // 3.0.3: month arrows in the calendar, clearer empty days and a tighter
        // calendar on small screens.
        '.sc-navwrap{display:flex;align-items:center;gap:5px;min-width:0}',
        '.sc-nav{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border-radius:7px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel2) 60%,transparent);color:var(--dim);font-family:inherit;font-size:14px;font-weight:800;line-height:1;cursor:pointer;transition:transform .14s ease,border-color .14s ease,color .14s ease,background .14s ease}',
        '@media (hover:hover){.sc-nav:hover:not(:disabled){border-color:color-mix(in srgb,var(--brass) 55%,var(--line));color:var(--brass);background:var(--panel2)}}',
        '.sc-nav:active:not(:disabled){transform:scale(.94)}',
        '.sc-nav:focus-visible{outline:2px solid var(--brass);outline-offset:1px}',
        '.sc-nav:disabled{opacity:.35;cursor:default}',
        '.sc-top{align-items:center}',
        '.sc-day.today{margin:0;padding:0;border-top:0}',
        '.sc-lg.today{margin:0;padding:0;border-top:0}',
        '.sc-day.off{color:var(--dim)}',
        '.sc-day.future{color:color-mix(in srgb,var(--dim) 50%,transparent)}',
        '@media (max-width:460px){.sc-day{height:26px;font-size:11px}.sc-nav{width:26px;height:26px}.sc-legend{gap:7px}}',
        // 3.0.3: install help for every browser (Advanced only, one closed line).
        '.installhelp{margin:8px 14px 0;border-radius:12px;border:1px solid var(--line);background:var(--panel);font-size:10.5px;color:var(--dim)}',
        '.card[data-ui="simple"] .installhelp{display:none}',
        '.installhelp summary{padding:6px 10px;cursor:pointer;font-weight:800;color:var(--dim);list-style:none;display:flex;align-items:center;gap:6px}',
        '.installhelp summary::-webkit-details-marker{display:none}',
        '.installhelp summary::before{content:"+";display:inline-block;width:10px;font-weight:800;color:var(--brass)}',
        '.installhelp[open] summary::before{content:"−"}',
        '.installhelp summary:focus-visible{outline:2px solid var(--brass);outline-offset:1px;border-radius:10px}',
        '.ih-list{padding:0 10px 8px;display:flex;flex-direction:column;gap:3px}',
        '.ih-row{display:flex;gap:6px;align-items:baseline}',
        '.ih-row b{color:var(--ink);font-weight:800;min-width:52px}',
        '.ih-then{margin-top:3px;color:var(--dim)}',
        '.ih-link{color:var(--brass);font-weight:800;text-decoration:underline;text-underline-offset:2px}',
        '.ih-note{color:var(--dim)}',
        // 3.0.3: cross-browser fallbacks. Every current browser supports
        // color-mix (Chrome 111+, Edge 111+, Firefox 113+, Safari 16.2+,
        // Opera 97+); older browsers get solid theme tokens instead, so the
        // card, the main button and the chip stay readable. Firefox also gets
        // the thin scrollbar color next to the WebKit scrollbar rules.
        '.card{scrollbar-color:var(--line) transparent}',
        '@supports not (color: color-mix(in srgb, red 50%, blue)){',
        '.card{background:var(--panel);border-color:var(--line)}',
        '.cta{background:var(--brass)}',
        '.ball{background:var(--panel);border-color:var(--line)}',
        '.streakbar{background:var(--panel);border-color:var(--line)}',
        '.sc-nav{background:var(--panel2)}',
        '.sc-day.hit{background:var(--panel2)}',
        '.wrap[data-theme="light"] .card{background:var(--panel);border-color:var(--line)}',
        '.wrap[data-theme="light"] .cta{background:var(--brass)}',
        '.wrap[data-theme="light"] .ball{background:var(--panel);border-color:var(--line)}',
        '.wrap[data-theme="light"] .streakbar{background:var(--panel);border-color:var(--line)}',
        '.wrap[data-theme="light"] .sc-nav{background:var(--panel2)}',
        '.wrap[data-theme="light"] .sc-day.hit{background:var(--panel2)}',
        '}',
        // 3.0.4: the Diagnose box and button (Advanced only) and the Edge
        // install note. Theme tokens only, so both themes work.
        '.diagbox{margin:8px 14px 0;padding:8px 10px;border-radius:10px;border:1px solid var(--brass);background:color-mix(in srgb,var(--brass) 10%,var(--panel));font:600 10.5px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink);overflow-wrap:anywhere;white-space:pre-wrap}',
        '.diagbox[hidden]{display:none}',
        '.card[data-ui="simple"] .diagbox{display:none}',
        '.diagbtn{display:inline-flex;align-items:center;height:22px;padding:0 7px;border-radius:8px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel) 70%,transparent);color:var(--dim);font-family:inherit;font-size:10px;font-weight:800;letter-spacing:.02em;cursor:pointer;white-space:nowrap;transition:transform .14s ease,border-color .14s ease,color .14s ease,background .14s ease}',
        '@media (hover:hover){.diagbtn:hover{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));color:var(--ink);background:var(--panel2);transform:translateY(-1px)}}',
        '.diagbtn:active{transform:scale(.96)}',
        '.diagbtn:focus-visible{outline:2px solid var(--brass);outline-offset:1px}',
        '.card[data-ui="simple"] .diagbtn{display:none}',
        '.ih-edge,.ih-diag{color:var(--dim)}',
        '.ih-edge{margin-top:3px}',
        // 3.0.7: the More ways to earn card (Advanced only).
        '.earnmore{margin:8px 14px 0;padding:9px 10px 8px;border-radius:14px;border:1px solid var(--line);background:var(--panel)}',
        '.earnmore[hidden]{display:none}',
        '.card[data-ui="simple"] .earnmore{display:none}',
        '.em-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:6px}',
        '.em-title{font-size:10.5px;font-weight:800;letter-spacing:.5px;text-transform:uppercase;color:var(--dim)}',
        '.em-sum{font-size:10.5px;font-weight:700;color:var(--brass);white-space:nowrap}',
        '.em-list{display:flex;flex-direction:column;gap:4px}',
        '.em-row{display:flex;align-items:center;gap:6px;font-size:11.5px;line-height:1.3;min-width:0}',
        '.em-dot{width:6px;height:6px;border-radius:50%;flex:0 0 auto;background:var(--brass)}',
        '.em-row[data-done="true"] .em-dot{background:var(--ok)}',
        '.em-label{font-weight:700;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}',
        '.em-text{color:var(--dim);white-space:nowrap;flex:0 0 auto}',
        '.em-pts{margin-left:auto;color:var(--ok);font-weight:800;white-space:nowrap;flex:0 0 auto}',
        '.em-row[data-done="true"] .em-label,.em-row[data-done="true"] .em-text{color:var(--dim)}',
        // 3.0.8: the do-now buttons and the progress bars of the More ways to earn card.
        '.em-row{flex-wrap:wrap;row-gap:2px}',
        '.em-do{flex:0 0 auto;margin-left:auto;border:1px solid color-mix(in srgb,var(--brass) 45%,var(--line));background:color-mix(in srgb,var(--brass) 10%,var(--panel));color:var(--brass);border-radius:99px;padding:2px 7px;font-size:10px;font-weight:800;line-height:1.3;cursor:pointer;white-space:nowrap;transition:transform .12s ease,background .12s ease}',
        '.em-do:hover{background:color-mix(in srgb,var(--brass) 20%,var(--panel))}',
        '.em-do:active{transform:scale(.95)}',
        '.em-do:focus-visible{outline:2px solid var(--brass);outline-offset:1px}',
        '.em-pts+.em-do{margin-left:6px}',
        '.em-bar{flex:0 0 100%;height:3px;border-radius:99px;background:var(--line);overflow:hidden}',
        '.em-fill{display:block;height:100%;border-radius:99px;background:var(--brass)}',
        '.em-row[data-done="true"] .em-fill{background:var(--ok)}',
        // 3.0.9: the Edge blocked notice and the Edge mode pill. Theme tokens
        // only, so both themes work.
        '.edgecard{position:fixed;pointer-events:auto;top:16px;right:16px;width:360px;max-width:calc(100vw - 24px);border-radius:20px;padding:18px 18px 16px;background:var(--panel);color:var(--ink);border:1px solid var(--line);box-shadow:0 24px 60px rgba(0,0,0,.45)}',
        '.edgecard[hidden]{display:none}',
        '.edgehead{display:flex;align-items:center;gap:10px;margin-bottom:10px}',
        '.edgehead .mark{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;background:var(--brass);color:var(--brass-ink);flex:0 0 auto}',
        '.edgecard .title{font-size:15px;font-weight:700;margin:0;letter-spacing:-.01em}',
        '.edgetext{font-size:14px;line-height:1.45;margin:0 0 6px;font-weight:600}',
        '.edgesub{font-size:12px;line-height:1.45;margin:0 0 12px;color:var(--dim)}',
        '.edgebtn{width:100%;border:0;border-radius:12px;padding:11px 14px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;background:var(--brass);color:var(--brass-ink)}',
        '.edgepill{font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:2px 6px;border-radius:6px;border:1px solid var(--line);color:var(--brass);background:var(--panel2)}',
        '.edgepill[hidden]{display:none}',
        // 3.0.9: the suspended account banner. Theme tokens only.
        '.suspbanner{display:flex;flex-direction:column;gap:4px;margin:10px 14px 0;padding:12px 14px;border-radius:14px;background:color-mix(in srgb,var(--bad) 16%,var(--panel));border:1px solid color-mix(in srgb,var(--bad) 55%,var(--line))}',
        '.suspbanner[hidden]{display:none}',
        '.susp-title{font-size:14px;font-weight:800;letter-spacing:-.01em;color:var(--ink)}',
        '.susp-sub{font-size:12px;line-height:1.45;color:var(--dim)}',
        '.susp-link{font-size:12px;font-weight:700;color:var(--brass);text-decoration:none;width:max-content}',
        '.susp-link:hover{text-decoration:underline}',
        '.ball[data-suspended="true"]{box-shadow:0 0 0 2px var(--bad)}',
        '.cta[hidden]{display:none}',
    ].join('\n');

    // ---- UI construction ---------------------------------------------------
    let host = null;
    let shadow = null;
    let refs = {};
    let userExpandedOnResults = false;
    let dragMoved = false;
    const UPDATE_URL = 'https://api.github.com/repos/ezurinho/rewards-automator/releases/latest';
    const UPDATE_RAW_BASE = 'https://raw.githubusercontent.com/ezurinho/rewards-automator/';
    const UPDATE_RAW = UPDATE_RAW_BASE + 'main/rewards-automator.user.js';
    const UPDATE_TAG = 'https://github.com/ezurinho/rewards-automator/releases/tag/v';
    const UPDATE_ASSET = 'https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js';
    const UPDATE_SUMS = 'https://github.com/ezurinho/rewards-automator/releases/latest/download/SHA256SUMS.txt';
    const GOOD_KEY = 'ra_good_v1';
    const PREV_KEY = 'ra_prev_good_v1';
    let updateState = { state: 'idle', latest: '', url: '', asset: '', sums: '', notes: '', via: '' };
    let updateCheckedAt = 0;
    let updateTimer = null;
    const UPDATE_EVERY_MS = 10 * 60 * 1000; // 2.21.0: automatic check every 10 minutes
    let updateDownload = { state: 'idle', got: 0, total: 0, note: '' };

    function compareVersions(a, b) {
        const pa = String(a || '').replace(/^v/i, '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
        const pb = String(b || '').replace(/^v/i, '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
        for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
            const d = (pa[i] || 0) - (pb[i] || 0);
            if (d !== 0) return d < 0 ? -1 : 1;
        }
        return 0;
    }

    // 2.45.0: every update URL is pinned to the release tag. "latest" can
    // move between the check and the download; a tag cannot.
    function releaseUrl(version, name) {
        const tag = version ? 'v' + version : '';
        return tag
            ? 'https://github.com/ezurinho/rewards-automator/releases/download/' + tag + '/' + name
            : 'https://github.com/ezurinho/rewards-automator/releases/latest/download/' + name;
    }
    function rawTagUrl(version, name) {
        return UPDATE_RAW_BASE + (version ? 'v' + version : 'main') + '/' + name;
    }

    // One short line: the first bullet of the release body, capped.
    function shortNotes(body) {
        const lines = String(body || '').split(/\r?\n/).map(function (l) { return l.trim(); });
        const bullet = lines.find(function (l) { return /^[-*]\s+/.test(l); }) || lines.find(function (l) { return l && !/^#/.test(l); }) || '';
        const text = bullet.replace(/^[-*]\s+/, '').replace(/[`*_]/g, '').replace(/\s+/g, ' ').trim();
        return text.length > 150 ? text.slice(0, 147).replace(/\s+\S*$/, '') + '…' : text;
    }

    // 2.16.0: the release API is the primary source (it sends CORS * and gives
    // the tag, the short body, the asset URL and SHA256SUMS.txt). When it fails
    // (rate limit, offline proxy) the raw main script is the fallback: it sends
    // CORS * too and carries @version. The release asset URL itself NEVER sends
    // Access-Control-Allow-Origin, so it is only a download link, not a check.
    function versionInMeta(text) {
        const m = String(text || '').match(/@version\s+([0-9][0-9.]*)/);
        return m ? m[1] : '';
    }
    function parseShaSums(text, name) {
        const lines = String(text || '').split(/\r?\n/);
        for (let i = 0; i < lines.length; i += 1) {
            const m = lines[i].match(/^([0-9a-fA-F]{64})\s+\*?(.+?)\s*$/);
            if (m && m[2] === name) return m[1].toLowerCase();
        }
        return '';
    }
    function hexOf(buf) {
        const b = new Uint8Array(buf);
        let s = '';
        for (let i = 0; i < b.length; i += 1) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
        return s;
    }
    // 2.45.0: pure-JS SHA-256 fallback for pages where crypto.subtle is not
    // available. Same result as crypto.subtle.digest('SHA-256', buf).
    const SHA256_K = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    function sha256Bytes(bytes) {
        const src = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        const len = src.length;
        const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
        padded.set(src);
        padded[len] = 0x80;
        const dv = new DataView(padded.buffer);
        const bits = len * 8;
        dv.setUint32(padded.length - 8, Math.floor(bits / 4294967296));
        dv.setUint32(padded.length - 4, bits >>> 0);
        const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
        const w = new Uint32Array(64);
        for (let off = 0; off < padded.length; off += 64) {
            for (let i = 0; i < 16; i += 1) w[i] = dv.getUint32(off + i * 4);
            for (let i = 16; i < 64; i += 1) {
                const x = w[i - 15];
                const y = w[i - 2];
                const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
                const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
            }
            let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
            for (let i = 0; i < 64; i += 1) {
                const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
                const ch = (e & f) ^ (~e & g);
                const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
                const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
                const maj = (a & b) ^ (a & c) ^ (b & c);
                const t2 = (S0 + maj) >>> 0;
                h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
            }
            H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
            H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
        }
        let out = '';
        for (let i = 0; i < 8; i += 1) out += ('00000000' + H[i].toString(16)).slice(-8);
        return out;
    }
    function sha256Hex(buf, done) {
        let bytes;
        try { bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf); } catch (e) { done(''); return; }
        const fallback = function () {
            try { done(sha256Bytes(bytes)); } catch (e) { done(''); }
        };
        try {
            if (typeof crypto !== 'undefined' && crypto.subtle && crypto.subtle.digest) {
                crypto.subtle.digest('SHA-256', bytes).then(function (d) { done(hexOf(d)); }, fallback);
                return;
            }
        } catch (e) { /* no subtle */ }
        fallback();
    }
    function bufText(buf) {
        try {
            const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
            if (typeof TextDecoder === 'function') return new TextDecoder('utf-8').decode(bytes);
            let s = '';
            for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
            return s;
        } catch (e) { return ''; }
    }
    function updateFromApi(data) {
        if (!data || !data.tag_name) return null;
        const latest = String(data.tag_name).replace(/^v/i, '');
        const newer = compareVersions(VERSION, latest) < 0;
        let asset = '';
        let sums = '';
        try {
            const list = Array.isArray(data.assets) ? data.assets : [];
            for (let i = 0; i < list.length; i += 1) {
                const a = list[i];
                if (!a || !a.browser_download_url) continue;
                if (a.name === 'rewards-automator.user.js') asset = a.browser_download_url;
                if (a.name === 'SHA256SUMS.txt') sums = a.browser_download_url;
            }
        } catch (e) { asset = ''; }
        // 2.45.0: no asset in the API reply: pin the fallback to the tag.
        if (!asset) asset = releaseUrl(latest, 'rewards-automator.user.js');
        if (!sums) sums = releaseUrl(latest, 'SHA256SUMS.txt');
        return { state: newer ? 'newer' : 'latest', latest: latest, url: data.html_url || 'https://github.com/ezurinho/rewards-automator/releases', asset: asset, sums: sums, notes: newer ? shortNotes(data.body) : '', via: 'api' };
    }
    function updateFromMeta(text) {
        const latest = versionInMeta(text);
        if (!latest) return null;
        const newer = compareVersions(VERSION, latest) < 0;
        return { state: newer ? 'newer' : 'latest', latest: latest, url: UPDATE_TAG + latest, asset: releaseUrl(latest, 'rewards-automator.user.js'), sums: releaseUrl(latest, 'SHA256SUMS.txt'), notes: '', via: 'raw' };
    }
    function checkUpdate(manual) {
        if (!refs.upd) return;
        const now = Date.now();
        if (!manual && updateCheckedAt && now - updateCheckedAt < UPDATE_EVERY_MS) return;
        updateCheckedAt = now;
        // 3.0.9: in the Edge extension the background checks GitHub and keeps
        // the answer in ra_update_v1; the panel shows that answer.
        const ext = extUpdateInfo();
        if (ext) {
            updateState = { state: 'newer', latest: String(ext.latest), url: String(ext.url || 'https://github.com/ezurinho/rewards-automator/releases/latest'), asset: '', sums: '', notes: String(ext.notes || ''), via: 'ext' };
            updateDownload = { state: 'idle', got: 0, total: 0, note: '' };
            paintUpdate();
            return;
        }
        updateState = { state: 'checking', latest: '', url: '', asset: '', sums: '', notes: '', via: '' };
        paintUpdate();
        const apply = function (next) {
            updateState = next || { state: 'error', latest: '', url: '', asset: '', sums: '', notes: '', via: '' };
            updateDownload = { state: 'idle', got: 0, total: 0, note: '' };
            paintUpdate();
        };
        const viaRaw = function () {
            const rawUrl = UPDATE_RAW + '?t=' + Date.now();
            const onRaw = function (ok, text) {
                const st = ok ? updateFromMeta(text) : null;
                // 2.54.0: main can be ahead of the release. Only show the update
                // when the release tag really exists (its SHA256SUMS.txt answers).
                if (st && st.state === 'newer' && st.latest) {
                    fetchTextRetry(rawTagUrl(st.latest, 'SHA256SUMS.txt') + '?t=' + Date.now(), 1, function (okTag) {
                        apply(okTag ? st : { state: 'latest', latest: st.latest, url: st.url, asset: st.asset, sums: st.sums, notes: '', via: 'raw' });
                    });
                    return;
                }
                apply(st);
            };
            try {
                if (typeof GM_xmlhttpRequest === 'function') {
                    GM_xmlhttpRequest({
                        method: 'GET', url: rawUrl, timeout: 8000, headers: { 'Cache-Control': 'no-cache' },
                        onload: function (res) { onRaw(res.status >= 200 && res.status < 300, res.responseText); },
                        onerror: function () { onRaw(false, ''); },
                        ontimeout: function () { onRaw(false, ''); }
                    });
                } else if (typeof fetch === 'function') {
                    fetch(rawUrl, { cache: 'no-store' })
                        .then(function (r) { if (!r.ok) throw new Error('bad status'); return r.text(); })
                        .then(function (t) { onRaw(true, t); })
                        .catch(function () { onRaw(false, ''); });
                } else onRaw(false, '');
            } catch (e) { onRaw(false, ''); }
        };
        const onApi = function (ok, data) {
            const st = ok ? updateFromApi(data) : null;
            if (st) { apply(st); return; }
            viaRaw();
        };
        try {
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET', url: UPDATE_URL, timeout: 8000, headers: { 'Accept': 'application/vnd.github+json' },
                    onload: function (res) {
                        try { onApi(res.status >= 200 && res.status < 300, JSON.parse(res.responseText)); } catch (e) { onApi(false, null); }
                    },
                    onerror: function () { onApi(false, null); },
                    ontimeout: function () { onApi(false, null); }
                });
            } else if (typeof fetch === 'function') {
                fetch(UPDATE_URL, { cache: 'no-store' })
                    .then(function (r) { if (!r.ok) throw new Error('bad status'); return r.json(); })
                    .then(function (d) { onApi(true, d); })
                    .catch(function () { onApi(false, null); });
            } else onApi(false, null);
        } catch (e) { onApi(false, null); }
    }
    // Small text GET with retries (checksum file, meta): 3 tries, 800 ms apart.
    function fetchTextRetry(url, tries, done) {
        let left = tries || 1;
        const one = function () {
            left -= 1;
            const fail = function () { if (left > 0) setTimeout(one, 800); else done(false, ''); };
            try {
                if (typeof GM_xmlhttpRequest === 'function') {
                    GM_xmlhttpRequest({
                        method: 'GET', url: url, timeout: 10000,
                        onload: function (res) { if (res.status >= 200 && res.status < 300 && res.responseText) done(true, res.responseText); else fail(); },
                        onerror: fail, ontimeout: fail
                    });
                } else if (typeof fetch === 'function') {
                    fetch(url, { cache: 'no-store' })
                        .then(function (r) { if (!r.ok) throw new Error('bad status'); return r.text(); })
                        .then(function (t) { if (t) done(true, t); else fail(); })
                        .catch(fail);
                } else fail();
            } catch (e) { fail(); }
        };
        one();
    }
    // Binary GET with retries: 3 tries, 1 s apart. GM_xmlhttpRequest is not
    // bound by CORS, so it can read the release asset that a page fetch cannot.
    function fetchBufferRetry(url, tries, onProgress, done) {
        let left = tries || 1;
        let lastErr = '';
        const one = function () {
            left -= 1;
            const fail = function (why) { lastErr = why || lastErr || 'network error'; if (left > 0) setTimeout(one, 1000); else done(false, null, lastErr); };
            try {
                if (typeof GM_xmlhttpRequest === 'function') {
                    GM_xmlhttpRequest({
                        method: 'GET', url: url, responseType: 'arraybuffer', timeout: 60000,
                        onprogress: function (ev) { if (onProgress && ev && ev.lengthComputable && ev.total) onProgress(ev.loaded, ev.total); },
                        onload: function (res) {
                            const buf = res.response;
                            if (res.status >= 200 && res.status < 300 && buf && buf.byteLength) { done(true, buf, ''); return; }
                            fail('HTTP ' + res.status);
                        },
                        onerror: function () { fail('network error'); },
                        ontimeout: function () { fail('timeout'); }
                    });
                } else if (typeof fetch === 'function') {
                    fetch(url, { cache: 'no-store' })
                        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
                        .then(function (b) { done(true, b, ''); })
                        .catch(function () { fail('network error'); });
                } else fail('no transport');
            } catch (e) { fail('no transport'); }
        };
        one();
    }
    // Download a release, check it against SHA256SUMS.txt, check the @version
    // inside the file, and only then hand it to Tampermonkey (navigating to
    // the .user.js URL opens its install page). A failed or mismatched
    // download stays on the panel with a retry state; the page never navigates
    // on a bad file. 2.45.0: every URL is pinned to the release tag, the
    // checksum comes from the same tag, and an optional target lets the user
    // roll back to the last good version.
    function startUpdateDownload(target) {
        const rollback = !!(target && typeof target === 'object' && target.latest);
        const src = rollback ? target : updateState;
        if (!rollback && !updateShown()) return;
        if (!rollback && typeof window !== 'undefined' && window.__RA_EXT__ && typeof window.__RA_EXT_OPEN_UPDATE__ === 'function') { try { window.__RA_EXT_OPEN_UPDATE__(); return; } catch (e) { /* optional */ } }
        if (updateDownload.state === 'checking' || updateDownload.state === 'downloading' || updateDownload.state === 'ok') return;
        const latest = src.latest ? String(src.latest) : '';
        const asset = src.asset || (latest ? releaseUrl(latest, 'rewards-automator.user.js') : UPDATE_ASSET);
        const sumsUrl = src.sums || (latest ? releaseUrl(latest, 'SHA256SUMS.txt') : UPDATE_SUMS);
        updateDownload = { state: 'checking', got: 0, total: 0, note: '' };
        paintUpdate();
        const finalize = function (buf, want, targetUrl) {
            const fail = function (note) {
                updateDownload = { state: 'error', got: 0, total: 0, note: note };
                paintUpdate();
            };
            // 2.42.0: fail closed. No checksum, no hash, or a mismatch never
            // navigates to the install page.
            if (!want) { fail('checksum unavailable · retry'); return; }
            sha256Hex(buf, function (gotHex) {
                if (!gotHex) { fail('checksum unavailable · retry'); return; }
                if (gotHex !== want) { fail('checksum mismatch · download again'); return; }
                // 2.45.0: the file must carry the exact release version.
                const fileVer = versionInMeta(bufText(buf));
                if (!fileVer || (latest && compareVersions(fileVer, latest) !== 0)) {
                    fail('version mismatch · download again');
                    return;
                }
                updateDownload = { state: 'ok', got: 100, total: 0, note: 'sha256 ' + gotHex.slice(0, 12) + '…' };
                paintUpdate();
                const url = targetUrl || asset;
                try { location.assign(url); } catch (e) { /* install page blocked */ }
            });
        };
        const getSums = function (done) {
            fetchTextRetry(sumsUrl, 3, function (ok, text) {
                if (ok) { done(parseShaSums(text, 'rewards-automator.user.js')); return; }
                // 2.45.0: the release sums asset can fail behind GitHub's
                // redirect; raw.githubusercontent.com carries the same file at
                // the same tag. Never read the mutable main branch here.
                if (!latest) { done(''); return; }
                fetchTextRetry(rawTagUrl(latest, 'SHA256SUMS.txt') + '?t=' + Date.now(), 2, function (ok2, text2) {
                    done(ok2 && text2 ? parseShaSums(text2, 'rewards-automator.user.js') : '');
                });
            });
        };
        getSums(function (want) {
            if (!want) {
                updateDownload = { state: 'error', got: 0, total: 0, note: 'checksum unavailable · retry' };
                paintUpdate();
                return;
            }
            updateDownload = { state: 'downloading', got: 0, total: 0, note: '' };
            paintUpdate();
            const accept = function (ok2, buf, err) {
                if (ok2 && buf) { finalize(buf, want, asset); return; }
                // 2.21.0: "download failed (network error)" on the release asset:
                // fall back to the raw userscript (same code, CORS-open host).
                // 2.42.0: pin the fallback to the release tag, verify it against
                // that tag's SHA256SUMS.txt, and hand the exact verified URL to
                // the installer (main can move between the two requests).
                if (!latest) {
                    updateDownload = { state: 'error', got: 0, total: 0, note: 'download failed (' + (err || 'network') + ') · retry' };
                    paintUpdate();
                    return;
                }
                const rawScript = rawTagUrl(latest, 'rewards-automator.user.js');
                const rawSums = rawTagUrl(latest, 'SHA256SUMS.txt');
                const rawUrl = rawScript + '?t=' + Date.now();
                fetchBufferRetry(rawUrl, 2, function () {}, function (ok3, buf3) {
                    if (!ok3 || !buf3) {
                        updateDownload = { state: 'error', got: 0, total: 0, note: 'download failed (' + (err || 'network') + ') · retry' };
                        paintUpdate();
                        return;
                    }
                    fetchTextRetry(rawSums + '?t=' + Date.now(), 2, function (ok4, text4) {
                        const rawWant = ok4 && text4 ? parseShaSums(text4, 'rewards-automator.user.js') : '';
                        finalize(buf3, rawWant, rawUrl);
                    });
                });
            };
            fetchBufferRetry(asset, 3, function (got, total) {
                updateDownload.got = total ? Math.min(100, Math.round((got / total) * 100)) : updateDownload.got;
                paintUpdate();
            }, accept);
        });
    }

    // 2.45.0: rollback safety net. Remember the last version that booted fine
    // and the one before it. The menu can go back to the previous good tag,
    // checked against that tag's SHA256SUMS.txt like any other update.
    function markVersionGood() {
        try {
            const last = String(GM_getValue(GOOD_KEY, '') || '');
            if (last && last !== VERSION) GM_setValue(PREV_KEY, last);
            GM_setValue(GOOD_KEY, VERSION);
        } catch (e) { /* storage optional */ }
    }
    function prevGoodVersion() {
        try {
            const prev = String(GM_getValue(PREV_KEY, '') || '');
            return prev && compareVersions(prev, VERSION) < 0 ? prev : '';
        } catch (e) { return ''; }
    }
    function startRollback() {
        const prev = prevGoodVersion();
        if (!prev) return;
        if (updateDownload.state === 'checking' || updateDownload.state === 'downloading') return;
        updateDownload = { state: 'idle', got: 0, total: 0, note: '' };
        startUpdateDownload({
            latest: prev,
            asset: releaseUrl(prev, 'rewards-automator.user.js'),
            sums: releaseUrl(prev, 'SHA256SUMS.txt')
        });
    }
    function shortNoteOf(body) {
        const lines = String(body || '').split(String.fromCharCode(10));
        for (let i = 0; i < lines.length; i += 1) {
            let line = lines[i].split(String.fromCharCode(13)).join('');
            line = line.split('[').length > 1 ? line.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') : line;
            line = line.replace(/^[\s\-*+]+/, '').split('*').join('').split('_').join('').split('`').join('').split('>').join('').trim();
            if (line) return line.length > 120 ? line.slice(0, 117).trimEnd() + '...' : line;
        }
        return '';
    }

    // 2.9.0: the update control is HIDDEN unless a real newer release exists.
    // Up to date, checking, idle or a failed check show nothing in the footer.
    // 3.0.9: the Edge extension checks GitHub for a new release and stores it
    // in ra_update_v1 (the shim syncs chrome.storage.local into the store).
    function extUpdateInfo() {
        if (typeof window === 'undefined' || !window.__RA_EXT__) return null;
        try {
            if (typeof GM_getValue !== 'function') return null;
            const raw = GM_getValue('ra_update_v1', '');
            if (!raw) return null;
            const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (o && o.state === 'newer' && o.latest) return o;
        } catch (e) { /* optional */ }
        return null;
    }
    function updateShown() { return updateState.state === 'newer' && !!updateState.url; }
    function paintUpdate() {
        if (!refs.upd) return;
        const s = updateState.state;
        const show = updateShown();
        refs.upd.hidden = !show;
        refs.upd.style.display = show ? '' : 'none';
        refs.upd.setAttribute('data-state', s);
        refs.upd.textContent = show ? ('update v' + updateState.latest) : '';
        refs.upd.title = show ? ('v' + updateState.latest + ' is out: open the release to download and install it') : '';
        if (!refs.changelog) return;
        refs.changelog.hidden = !show;
        refs.changelog.textContent = '';
        if (!show) return;
        const shortNote = shortNoteOf(updateState.notes);
        if (shortNote) refs.changelog.appendChild(el('span', { class: 'changelog-note', text: shortNote }));
        // 3.0.6: in the desktop app the app updates the script by itself on
        // the next start, so the note says that instead of a download link.
        if (typeof window !== 'undefined' && window.__RA_APP__) {
            refs.changelog.appendChild(el('span', { class: 'changelog-note', text: 'restart the app to update' }));
            return;
        }
        // 3.0.8: the Edge extension updates the script by itself.
        if (typeof window !== 'undefined' && window.__RA_EXT__) {
            refs.changelog.appendChild(el('span', { class: 'changelog-note', text: 'the extension updates by itself' }));
            // 3.0.9: the update page of the extension does the update.
            if (typeof window.__RA_EXT_OPEN_UPDATE__ === 'function') {
                refs.changelog.appendChild(el('a', { class: 'changelog-link', href: updateState.url || '#', text: 'open update page →' }));
            }
            return;
        }
        const dl = updateDownload;
        if (dl.state === 'checking') {
            refs.changelog.appendChild(el('span', { class: 'changelog-dl', text: 'checking sha256…' }));
            return;
        }
        const label = dl.state === 'downloading' ? ('downloading…' + (dl.got ? ' ' + dl.got + '%' : ''))
            : dl.state === 'ok' ? ('checksum OK · ' + (dl.note || 'installing…'))
            : dl.state === 'error' ? 'download failed · retry →'
            : 'download & install →';
        refs.changelog.appendChild(el('a', { class: 'changelog-link', href: updateState.asset || updateState.url, 'data-dl': dl.state, target: '_blank', rel: 'noreferrer noopener', download: 'rewards-automator.user.js', text: label }));
        if (dl.state === 'error' && dl.note) refs.changelog.appendChild(el('span', { class: 'changelog-err', text: dl.note }));
    }

    function buildPanel() {
        if (host && document.documentElement.contains(host)) return true;
        host = document.createElement('div');
        host.id = 'ra-host';
        host.style.cssText = 'all:initial;position:fixed;inset:0;width:0;height:0;z-index:2147483647;pointer-events:none';
        shadow = host.attachShadow ? host.attachShadow({ mode: 'open' }) : null;
        if (!shadow) return false;

        const style = document.createElement('style');
        style.textContent = CSS;
        shadow.appendChild(style);

        const wrap = el('div', { class: 'wrap', 'data-theme': themeOf(themeMode) });

        // ---- card ----
        const title = el('h1', { class: 'title', text: 'Rewards Automator' });
        const minBtn = el('button', { class: 'minbtn', type: 'button', title: 'Minimize to the floating button', 'aria-label': 'Minimize panel', text: '–' });
        const uiBtn = el('button', { class: 'uimode', type: 'button', 'aria-pressed': 'false', title: 'Switch between Simple and Advanced', 'aria-label': 'Switch between Simple and Advanced', text: 'advanced' });
        const rgbBtn = el('button', { class: 'rgbbtn', type: 'button', 'aria-pressed': 'false', title: 'Cycle the accent color through the hue wheel (RGB)', 'aria-label': 'Toggle RGB accent cycling', text: 'rgb' });
        const autoPill = el('span', { class: 'autopill', 'data-auto': 'on', text: 'AUTO ON' });
        const edgePill = el('span', { class: 'edgepill', hidden: true, text: 'Edge mode', title: 'Edge blocks the Rewards page. The tasks run from Bing with the site API.' });
        const head = el('div', { class: 'head' },
            el('div', { class: 'mark' }, icon('trophy', 20)),
            el('div', { class: 'headtext' }, title, el('div', { class: 'subrow' }, autoPill, el('span', { class: 'subtitle', text: 'runs by itself' }), edgePill)),
            rgbBtn,
            uiBtn,
            minBtn
        );
        // 2.46.0: Bing can be signed out while Rewards is signed in. Searches
        // then credit nothing. This bar shows only when that happens.
        const signinWarn = el('div', { class: 'signinwarn', hidden: true, role: 'status' },
            el('span', { class: 'signintext', text: 'Bing search is signed out. Searches will not count.' }),
            el('button', { class: 'signinbtn', type: 'button', text: 'Sign in' })
        );
        // 3.0.9: Microsoft suspended the account. The automator stops at once
        // and this banner stays until the account is back.
        const suspBanner = el('div', { class: 'suspbanner', hidden: true, role: 'alert' },
            el('div', { class: 'susp-title', text: 'Account suspended — automation stopped' }),
            el('div', { class: 'susp-sub', text: 'Microsoft suspended this Rewards account. The automator is off and will not retry.' }),
            el('a', { class: 'susp-link', href: 'https://rewards.bing.com/support', target: '_blank', rel: 'noopener', text: 'How to appeal →' })
        );
        // 3.0.0: the what's new note: the last rounds in plain words, shown
        // once per version until the user clicks "got it".
        const wnText = el('span', { class: 'wn-text' }, el('b', { text: 'New in ' + VERSION }), el('span', { text: ': ' + WHATS_NEW.map(function (it) { return it.text; }).join(' · ') }));
        const wnClose = el('button', { class: 'wn-close', type: 'button', title: 'Hide this note', 'aria-label': 'Hide what\'s new', text: 'got it', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); dismissWhatsNew(); } } });
        const whatsNew = el('section', { class: 'whatsnew', hidden: true, 'aria-label': 'What\'s new' },
            el('span', { class: 'wn-spark', 'aria-hidden': 'true' }, icon('spark', 12)),
            wnText,
            wnClose);

        function modeBtn(mode, label, ico) {
            return el('button', { class: 'mode ' + mode, type: 'button', 'data-mode': mode },
                icon(ico, 18),
                el('span', { text: label })
            );
        }
        const modes = el('div', { class: 'modes' },
            modeBtn('desktop', 'Desktop', 'monitor'),
            modeBtn('mobile', 'Mobile', 'phone'),
            modeBtn('both', 'Both', 'stack')
        );

        const meterNum = el('b', { class: 'meter-num', text: '0' });
        const meterOf = el('span', { class: 'meter-of', text: 'of 0' });
        const meterPct = el('span', { class: 'meter-pct', text: '0%' });
        const fill = el('div', { class: 'fill' });
        const rail = el('div', { class: 'rail', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': 'Today progress' }, fill);
        const phaseDesk = el('div', { class: 'phase', 'data-phase': 'desktop' }, icon('monitor', 12), el('span', { text: 'Desktop' }), el('b', { text: '0/0' }));
        const phaseMob = el('div', { class: 'phase', 'data-phase': 'mobile' }, icon('phone', 12), el('span', { text: 'Mobile' }), el('b', { text: '0/0' }));
        const phases = el('div', { class: 'phases' }, phaseDesk, phaseMob);
        // 2.44.0: the ring shows today's searches at a glance. The rail under it
        // keeps the same value as a progressbar for screen readers.
        const ringSvg = document.createElementNS(SVG_NS, 'svg');
        ringSvg.setAttribute('class', 'ring');
        ringSvg.setAttribute('viewBox', '0 0 100 100');
        ringSvg.setAttribute('aria-hidden', 'true');
        const ringTrack = document.createElementNS(SVG_NS, 'circle');
        ringTrack.setAttribute('class', 'ring-track');
        ringTrack.setAttribute('cx', '50'); ringTrack.setAttribute('cy', '50'); ringTrack.setAttribute('r', '42');
        const ringFill = document.createElementNS(SVG_NS, 'circle');
        ringFill.setAttribute('class', 'ring-fill');
        ringFill.setAttribute('cx', '50'); ringFill.setAttribute('cy', '50'); ringFill.setAttribute('r', '42');
        ringFill.setAttribute('pathLength', '100');
        ringFill.setAttribute('stroke-dasharray', '100');
        ringFill.setAttribute('stroke-dashoffset', '100');
        ringSvg.appendChild(ringTrack);
        ringSvg.appendChild(ringFill);
        const ringWrap = el('div', { class: 'ringwrap' }, ringSvg, el('div', { class: 'ringcenter' }, meterNum, meterOf));
        const heroLabel = el('span', { class: 'hero-label', text: 'Searches today' });
        const heroMain = el('div', { class: 'hero-main' },
            el('div', { class: 'meter-head' }, heroLabel, meterPct),
            rail, phases);
        const progress = el('div', { class: 'meter' }, el('div', { class: 'hero' }, ringWrap, heroMain));

        function field(label, ico, inputKey, attrs) {
            const input = el('input', Object.assign({ type: 'number', inputmode: 'numeric', autocomplete: 'off' }, attrs || {}));
            const box = el('div', { class: 'field' },
                el('label', {}, icon(ico, 13), el('span', { text: label })),
                input
            );
            refs[inputKey] = input;
            return box;
        }

        const grid = el('div', { class: 'grid' },
            field('Desktop', 'monitor', 'desktopCount', { min: '0', max: String(MAX_COUNT), step: '1' }),
            field('Mobile', 'phone', 'mobileCount', { min: '0', max: String(MAX_COUNT), step: '1' }),
            field('Min (ms)', 'hourglass', 'minMs', { min: String(MIN_DELAY), max: '120000', step: '500' }),
            field('Max (ms)', 'hourglass', 'maxMs', { min: String(MIN_DELAY), max: '300000', step: '500' })
        );
        const settingsHead = el('div', { class: 'section-label', text: 'Settings' });

        const ctaLabel = el('span', { class: 'ctalabel', text: 'Pause auto' });
        const cta = el('button', { class: 'cta', type: 'button' },
            icon('flag', 15), ctaLabel
        );

        // ---- 2.10.0: goal box (in Simple and Advanced) ----
        const goalName = el('span', { class: 'goal-name-text', text: 'no goal set' });
        const goalBtnEdit = el('button', { class: 'goal-edit', type: 'button', text: 'set goal', title: 'Pick a reward from your live redemption catalog or set your own goal' });
        // 2.91.0: Simple shows the percent and a pick reward button; both modes
        // get the reached notice, the coupon line and the coupon redeem link.
        const goalPct = el('span', { class: 'goal-pct', hidden: true, text: '', title: 'Progress toward the goal' });
        const goalPick = el('button', { class: 'goal-pick', type: 'button', text: 'pick reward', title: 'Pick the reward you want to redeem from your live catalog' });
        const goalFill = el('div', { class: 'goal-fill' });
        const goalRail = el('div', { class: 'goal-rail', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': 'Progress toward the goal', hidden: true }, goalFill);
        const goalText = el('div', { class: 'goal-text', text: 'reading live points…' });
        const goalWorth = el('div', { class: 'goal-worth', hidden: true, text: '' });
        // 2.95.0: the simple points forecast: at this pace, the date the goal
        // is reached and the days left.
        const goalForecast = el('div', { class: 'goal-forecast', hidden: true, text: '' });
        const goalClaim = el('div', { class: 'goal-claim', hidden: true, text: '' });
        const goalRetry = el('button', { class: 'goal-retry', type: 'button', hidden: true, text: 'retry claim', title: 'Try the claim again now' });
        const goalDrop = el('div', { class: 'goal-drop', hidden: true, text: '' });
        // 2.78.0: when the goal is reached, one click opens the Rewards redeem page.
        const goalRedeem = el('a', { class: 'goal-redeem', hidden: true, target: '_blank', rel: 'noreferrer noopener', text: 'open redeem page', title: 'Open the Rewards redeem page to pick this reward' });
        const goalReady = el('span', { class: 'goal-ready', hidden: true, role: 'status', text: '' });
        const goalRedeemCoupon = el('a', { class: 'goal-redeem-coupon', hidden: true, target: '_blank', rel: 'noreferrer noopener', text: 'open redeem page', title: 'Open the Rewards redeem page to pick this reward with your coupon' });
        const goalCoupon = el('div', { class: 'goal-coupon', hidden: true, text: '' });
        const goalChart = el('div', { class: 'goal-chart', hidden: true });
        const goalSelect = el('select', { class: 'goal-select', 'aria-label': 'Reward from your live catalog' });
        const goalCustomName = el('input', { class: 'goal-cname', type: 'text', placeholder: 'custom goal name', maxlength: '40', 'aria-label': 'Custom goal name' });
        const goalCustomPts = el('input', { class: 'goal-cpts', type: 'number', min: '1', step: '50', placeholder: 'points', 'aria-label': 'Custom goal points' });
        const goalCustom = el('div', { class: 'goal-custom', hidden: true }, goalCustomName, goalCustomPts);
        const goalSave = el('button', { class: 'goal-save', type: 'button', text: 'save goal' });
        const goalClear = el('button', { class: 'goal-clear', type: 'button', text: 'clear', title: 'Remove the goal' });
        const goalForm = el('div', { class: 'goal-form', hidden: true }, goalSelect, goalCustom, el('div', { class: 'goal-actions' }, goalSave, goalClear));
        const liveNode = el('div', { class: 'livedata', hidden: true, role: 'status' });
        const liveMoreNode = el('div', { class: 'breakdown', hidden: true });
        const goalBox = el('section', { class: 'goal', 'aria-label': 'Rewards goal' },
            el('div', { class: 'goal-head' }, icon('flag', 13), el('span', { class: 'goal-label', text: 'Goal' }), goalName, goalPct, goalPick, goalBtnEdit),
            goalRail, goalChart, goalText, goalWorth, liveNode, liveMoreNode, goalClaim, goalRetry, goalDrop, goalForm);
        goalBox.insertBefore(goalRedeem, liveNode);
        goalBox.insertBefore(goalReady, goalRedeem);
        goalBox.insertBefore(goalRedeemCoupon, liveNode);
        goalBox.insertBefore(goalCoupon, goalReady);
        goalBox.insertBefore(goalForecast, goalCoupon);

        const todayTitle = el('span', { class: 'today-title', text: 'Today' });
        // 2.58.0: the Goals button shows or hides the full goal list.
        const goalsBtn = el('button', { class: 'goalsbtn', type: 'button', 'aria-pressed': 'true', title: 'Show or hide all the goals', text: 'hide goals' });
        // 2.80.0: the Done button hides the goals that are already done.
        const doneBtn = el('button', { class: 'goalsbtn donebtn', type: 'button', 'aria-pressed': 'false', title: 'Show or hide the goals that are already done', text: 'hide done' });
        const planLine = el('span', { class: 'plan-line', text: '' });
        const streakLine = el('span', { class: 'streakline', hidden: true, text: '' });
        // 3.0.2: Simple shows one streak line: the live streak, the state of
        // today and how many days of this month are done.
        const streakBar = el('div', { class: 'streakbar', hidden: true, text: '' });
        const todayPts = el('span', { class: 'todaypts', hidden: true, text: '' });
        const todayMeta = el('div', { class: 'today-meta', hidden: true }, streakLine, todayPts);
        const lastRun = el('div', { class: 'lastrun', hidden: true, text: '' });
        // 2.52.0: streak chips from the RSC streaks (Advanced only).
        const streakRow = el('div', { class: 'streakrow', hidden: true, role: 'list', 'aria-label': 'Rewards streaks' });
        const dailyItems = el('div', { class: 'daily-items', role: 'list', 'aria-label': 'Daily set items' });
        // 2.77.0: today's activity log (Advanced) and the last action line (Simple).
        const actLog = el('div', { class: 'actlog', hidden: true, role: 'list', 'aria-label': "Today's log" });
        const lastAct = el('div', { class: 'lastact', hidden: true, text: '' });
        const goalItems = el('div', { class: 'goals-list', role: 'list', 'aria-label': 'Rewards goals' });
        const goalNews = el('div', { class: 'goal-news', role: 'status', hidden: true, text: '' });
        const todayBox = el('section', { class: 'today', 'aria-label': 'Today' },
            el('div', { class: 'today-head' }, el('div', { class: 'today-top' }, todayTitle, goalsBtn), planLine), todayMeta, lastRun, streakRow, dailyItems, goalItems, goalNews);
        todayBox.insertBefore(actLog, goalItems);
        goalsBtn.parentNode.insertBefore(doneBtn, goalsBtn.nextSibling);

        const statsLineNode = el('div', { class: 'statsline', hidden: true, role: 'status' });
        const weekHead = el('div', { class: 'section-label', text: 'Last 7 days' });
        const weekNode = el('div', { class: 'weekstrip', role: 'group', 'aria-label': 'Last 7 days' });
        const weekNoteNode = el('div', { class: 'weeknote' });
        // 2.90.0: Advanced shows the points history and the best value rewards.
        const historyHead = el('div', { class: 'section-label', text: 'Points history' });
        const historyNode = el('div', { class: 'history', hidden: true, role: 'group', 'aria-label': 'Points history' });
        // 3.0.2: Advanced shows the streak calendar: the current month with the
        // streak days and the points days marked.
        const streakCalHead = el('div', { class: 'section-label streakcal-head', text: 'Streak calendar' });
        const streakCal = el('section', { class: 'streakcal', hidden: true, 'aria-label': 'Streak calendar' });
        const valueHead = el('div', { class: 'section-label', text: 'Best value' });
        const valueNode = el('div', { class: 'valuebox', hidden: true, role: 'group', 'aria-label': 'Best value rewards' });
        const dailyNode = el('div', { class: 'dailyline', 'data-daily': 'idle' });
        const resetNode = el('div', { class: 'resetline', role: 'timer', 'aria-live': 'off', 'aria-label': 'Next daily set reset', title: 'Bing rolls the daily set over at midnight Pacific time (08:00 UTC in winter)' });
        const ptsLineNode = el('div', { class: 'ptsline', 'data-signed': 'in' });
        const autoDayLabel = el('span', { text: 'auto every day' });
        const autoDay = el('button', { class: 'autoday', type: 'button', 'aria-pressed': 'true', title: 'Next day the run starts again by itself' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), autoDayLabel);
        // 2.17.0: optional title tab counter, advanced only, off by default.
        const tabTitleBtn = el('button', { class: 'autoday tabtitle', type: 'button', 'aria-pressed': 'false', title: 'Show the searches left today in the browser tab title' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', { text: 'searches left in tab title' }));
        // 2.78.0: Advanced only: do the Daily set, the open activities and the
        // claims right now, the same as the Tampermonkey menu item.
        const runNow = el('button', { class: 'autoday runnow', type: 'button', title: 'Do the Daily set, the open activities and the claims now' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', { text: 'run daily tasks now' }));
        // 2.51.0: Advanced only: retries, fail streak, auto starts and the last run.
        const debugLine = el('div', { class: 'debugline', hidden: true, text: '' });
        // 3.0.4: the Diagnose box: version, page, GM functions and a storage
        // test. It shows only after the Diagnose menu command or button.
        const diagBox = el('div', { class: 'diagbox', hidden: true, role: 'status', 'aria-live': 'polite', text: '' });

        const status = el('div', { class: 'status', role: 'status', text: 'Ready.' });
        // 2.87.0: Simple shows the streak warning when the day is close to its end.
        const riskLine = el('div', { class: 'riskline', hidden: true, text: '' });
        // 2.94.0: Simple streak guard: a clear warning when the streak is at
        // risk or the Daily set is not done and the Bing day is almost over.
        const guardLine = el('div', { class: 'guardline', hidden: true, 'data-level': 'risk' });
        // 2.88.0: Simple shows one small pill with today's points and the streak.
        const simpleStat = el('div', { class: 'simplestat', hidden: true, text: '', title: "Today's points from your Rewards account" });
        // 2.89.0: Simple shows the points left today in one more small pill.
        const leftStat = el('div', { class: 'leftstat', hidden: true, text: '', title: 'Points you can still get today: searches, Daily set, Explore on Bing, Keep earning cards, Read to earn and ready-to-claim points' });
        // 2.90.0: Simple shows this week's points and the best value reward in two small lines.
        const weekLine = el('div', { class: 'weekline', hidden: true, text: '', title: 'Points earned on the days this script recorded in the last 7 days' });
        const valueLine = el('div', { class: 'valueline', hidden: true, text: '', title: 'The reward with the fewest points per dollar from your live catalog' });
        // 2.92.0: Simple shows the today plan: what is left to do today and
        // how much is left for the goal. Advanced has the Today block.
        const tpSum = el('span', { class: 'tp-sum', text: '' });
        const tpList = el('div', { class: 'tp-list', role: 'list', 'aria-label': 'What is left today' });
        const tpGoalText = el('span', { class: 'tp-goal-text', text: '' });
        const tpGoalSub = el('span', { class: 'tp-goal-sub', text: '' });
        const tpGoal = el('div', { class: 'tp-goal', hidden: true }, tpGoalText, tpGoalSub);
        const todayPlanNode = el('section', { class: 'todayplan', hidden: true, 'aria-label': 'Today plan' },
            el('div', { class: 'tp-head' }, el('span', { class: 'tp-title', text: 'Today plan' }), tpSum),
            tpList, tpGoal);
        // 3.0.7: the extra ways to earn points (Advanced only).
        const emSum = el('span', { class: 'em-sum', text: '' });
        const emList = el('div', { class: 'em-list', role: 'list', 'aria-label': 'More ways to earn' });
        const earnMoreNode = el('section', { class: 'earnmore', hidden: true, 'aria-label': 'More ways to earn' },
            el('div', { class: 'em-head' }, el('span', { class: 'em-title', text: 'More ways to earn' }), emSum),
            emList);
        // 2.97.0: Simple shows the report card of the day: what was done
        // today, the points earned and the time saved. Advanced hides it.
        const rcBadge = el('span', { class: 'rc-badge', text: '' });
        const rcCopy = el('button', { class: 'rc-copy', type: 'button', text: 'copy report', title: 'Copy the report of the day', 'aria-label': 'Copy the report of the day', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); copyReport(); } } });
        const rcSay = el('span', { class: 'rc-say', role: 'status', 'aria-live': 'polite', text: '' });
        const rcPts = el('b', { class: 'rc-val pts', text: '' });
        const rcPtsStat = el('div', { class: 'rc-stat', hidden: true }, rcPts, el('span', { class: 'rc-label', text: 'earned today' }));
        const rcDone = el('b', { class: 'rc-val done', text: '' });
        const rcSaved = el('b', { class: 'rc-val saved', text: '' });
        const rcList = el('div', { class: 'rc-list', role: 'list', 'aria-label': 'What was done today' });
        const reportCard = el('section', { class: 'reportcard', hidden: true, 'aria-label': "Today's report" },
            el('div', { class: 'rc-head' }, el('span', { class: 'rc-title', text: "Today's report" }), rcBadge, rcCopy, rcSay),
            el('div', { class: 'rc-stats' },
                rcPtsStat,
                el('div', { class: 'rc-stat' }, rcDone, el('span', { class: 'rc-label', text: 'tasks done' })),
                el('div', { class: 'rc-stat', title: 'Rough estimate: how long each task takes by hand' }, rcSaved, el('span', { class: 'rc-label', text: 'time saved' }))
            ),
            rcList);
        // 2.99.0: the weekly report card: the last 7 days of tasks and time
        // saved plus the points of the week. Simple only.
        const wrPts = el('b', { class: 'rc-val pts', text: '' });
        const wrPtsStat = el('div', { class: 'rc-stat', hidden: true }, wrPts, el('span', { class: 'rc-label', text: 'this week' }));
        const wrDone = el('b', { class: 'rc-val done', text: '' });
        const wrDoneStat = el('div', { class: 'rc-stat' }, wrDone, el('span', { class: 'rc-label', text: 'tasks done' }));
        const wrSaved = el('b', { class: 'rc-val saved', text: '' });
        const wrSavedStat = el('div', { class: 'rc-stat', title: 'Rough estimate: how long each task takes by hand' }, wrSaved, el('span', { class: 'rc-label', text: 'time saved' }));
        const weekCard = el('section', { class: 'reportcard weekcard', hidden: true, 'aria-label': 'Weekly report' },
            el('div', { class: 'rc-stats' }, wrPtsStat, wrDoneStat, wrSavedStat));

        const upd = el('button', { class: 'upd', type: 'button', 'data-state': 'idle', hidden: true, text: '' });
        const updDot = el('span', { class: 'upd-dot', 'aria-hidden': 'true' });
        upd.insertBefore(updDot, upd.firstChild);
        const changelog = el('div', { class: 'changelog', hidden: true, role: 'status' });
        // 3.0.1: light or dark theme toggle. It sits in the footer next to the
        // version, shows the theme in use and remembers the choice.
        const themeTxt = el('span', { class: 'theme-txt', text: themeOf(themeMode) });
        const themeBtn = el('button', { class: 'themebtn', type: 'button', 'aria-pressed': 'false', title: 'Switch to light theme', 'aria-label': 'Switch to light theme' },
            el('span', { class: 'theme-ico sun', 'aria-hidden': 'true' }, icon('sun', 12)),
            el('span', { class: 'theme-ico moon', 'aria-hidden': 'true' }, icon('moon', 12)),
            themeTxt);

        // 2.22.0: one clean footer: version and the update pill (only when a newer
        // release exists). No export/import codes, no icon row.
        // 3.0.4: Advanced only: a small diagnose button next to the version.
        const diagBtn = el('button', { class: 'diagbtn', type: 'button', text: 'diagnose', title: 'Show the version, the page and the script state', 'aria-label': 'Show the diagnose box', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); showDiagnose(); } } });
        const foot = el('div', { class: 'foot' },
            el('span', { class: 'ver', text: 'v' + VERSION }),
            upd
        );
        foot.insertBefore(themeBtn, upd);
        foot.insertBefore(diagBtn, themeBtn);
        // 3.0.3: short install help for every browser, Advanced only. Simple
        // stays super simple; the block is one closed line until clicked.
        const installHelp = el('details', { class: 'installhelp' },
            el('summary', { text: 'install in other browsers' }),
            el('div', { class: 'ih-list' },
                el('div', { class: 'ih-row' }, el('b', { text: 'Chrome' }), el('span', { text: 'Tampermonkey or Violentmonkey' })),
                el('div', { class: 'ih-row' }, el('b', { text: 'Edge' }), el('span', { text: 'Tampermonkey or Violentmonkey' })),
                el('div', { class: 'ih-row' }, el('b', { text: 'Firefox' }), el('span', { text: 'Tampermonkey or Violentmonkey' })),
                el('div', { class: 'ih-row' }, el('b', { text: 'Brave' }), el('span', { text: 'Tampermonkey or Violentmonkey' })),
                el('div', { class: 'ih-row' }, el('b', { text: 'Opera' }), el('span', { text: 'Tampermonkey or Violentmonkey' })),
                el('div', { class: 'ih-row' }, el('b', { text: 'Safari' }), el('span', { text: 'Tampermonkey (Mac App Store)' })),
                el('div', { class: 'ih-then' }, el('span', { text: 'Then open the install file: ' }), el('a', { class: 'ih-link', href: UPDATE_ASSET, target: '_blank', rel: 'noreferrer noopener', text: 'rewards-automator.user.js' })),
                el('div', { class: 'ih-edge', text: 'Edge: open edge://extensions, click Details on Tampermonkey, turn on Allow user scripts, then reload the tab.' }),
                el('div', { class: 'ih-diag', text: 'Panel not showing? Click Diagnose in the Tampermonkey menu.' }),
                el('div', { class: 'ih-note', text: 'Updates come by themselves.' })
            )
        );

        // 2.50.0: the main number and the main button come first: hero, mode
        // picker, Pause/Resume, status, goal, Today, then the Advanced extras.
        const card = el('section', { class: 'card', role: 'dialog', 'aria-label': 'Rewards Automator', 'data-ui': uiMode, 'data-theme': themeOf(themeMode) },
            head, suspBanner, signinWarn, progress, modes, cta, status, goalBox, todayBox, resetNode, statsLineNode, ptsLineNode, weekHead, weekNode, weekNoteNode, dailyNode, settingsHead, grid, autoDay, tabTitleBtn, debugLine, changelog, foot);
        card.insertBefore(whatsNew, signinWarn);
        card.insertBefore(lastAct, goalBox);
        card.insertBefore(riskLine, lastAct);
        card.insertBefore(simpleStat, lastAct);
        card.insertBefore(leftStat, lastAct);
        card.insertBefore(weekLine, lastAct);
        card.insertBefore(valueLine, lastAct);
        card.insertBefore(historyHead, dailyNode);
        card.insertBefore(historyNode, dailyNode);
        card.insertBefore(valueHead, settingsHead);
        card.insertBefore(valueNode, settingsHead);
        card.insertBefore(streakCalHead, historyHead);
        card.insertBefore(streakCal, historyHead);
        card.insertBefore(guardLine, riskLine);
        card.insertBefore(streakBar, guardLine);
        const pills = el('div', { class: 'pills' }, simpleStat, leftStat);
        card.insertBefore(pills, weekLine);
        card.insertBefore(runNow, autoDay);
        card.insertBefore(todayPlanNode, todayBox);
        card.insertBefore(earnMoreNode, resetNode);
        card.insertBefore(reportCard, todayBox);
        card.insertBefore(weekCard, todayBox);
        card.insertBefore(installHelp, foot);
        card.insertBefore(diagBox, goalBox);

        // ---- floating ball ----
        const ballBadge = el('span', { class: 'badge', text: '0/0' });
        const ballGoal = el('span', { class: 'gball', hidden: true, text: '' });
        const ball = el('button', { class: 'ball', type: 'button', title: 'Open Rewards Automator', 'aria-label': 'Open Rewards Automator', 'aria-expanded': 'false' },
            el('span', { class: 'ballmark', 'aria-hidden': 'true' }, icon('trophy', 16)), el('span', { text: 'Rewards' }), ballBadge, ballGoal);

        // 3.0.9: Edge blocks every extension on rewards.bing.com. If the script
        // runs there in Edge, show a clear notice instead of the panel.
        const edgeCard = el('div', { class: 'edgecard', hidden: true, role: 'status' },
            el('div', { class: 'edgehead' }, el('div', { class: 'mark' }, icon('trophy', 20)), el('h1', { class: 'title', text: 'Rewards Automator' })),
            el('p', { class: 'edgetext', text: 'Edge blocks this page. Open bing.com to run the tasks.' }),
            el('p', { class: 'edgesub', text: 'The Rewards Automator extension runs on bing.com. Tampermonkey cannot run on rewards.bing.com in Edge.' }),
            el('button', { class: 'edgebtn', type: 'button', text: 'Open bing.com', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); openBingHome(); } } })
        );
        wrap.appendChild(card);
        wrap.appendChild(ball);
        wrap.appendChild(edgeCard);
        shadow.appendChild(wrap);

        refs = Object.assign(refs, { wrap: wrap, card: card, ball: ball, edgeCard: edgeCard, edgePill: edgePill, ballBadge: ballBadge, ballGoal: ballGoal, minBtn: minBtn, uiBtn: uiBtn, rgbBtn: rgbBtn, autoPill: autoPill, signinWarn: signinWarn, suspBanner: suspBanner, head: head, modes: modes, fill: fill, cta: cta, ctaLabel: ctaLabel, status: status, riskLine: riskLine, upd: upd, changelog: changelog, meterNum: meterNum, meterOf: meterOf, meterPct: meterPct, heroLabel: heroLabel, ringFill: ringFill, rail: rail, phaseDesk: phaseDesk, phaseMob: phaseMob, statsLine: statsLineNode, week: weekNode, weekNote: weekNoteNode, dailyLine: dailyNode, resetLine: resetNode, autoDay: autoDay, tabTitleBtn: tabTitleBtn, goalBox: goalBox, goalName: goalName, goalBtnEdit: goalBtnEdit, goalFill: goalFill, goalRail: goalRail, goalText: goalText, goalWorth: goalWorth, goalClaim: goalClaim, goalRetry: goalRetry, live: liveNode, liveMore: liveMoreNode, goalDrop: goalDrop, goalChart: goalChart, goalForm: goalForm, goalSelect: goalSelect, goalCustom: goalCustom, goalCName: goalCustomName, goalCPts: goalCustomPts, goalSave: goalSave, goalClear: goalClear, ptsLine: ptsLineNode, today: todayBox, planLine: planLine, streakLine: streakLine, todayPts: todayPts, todayMeta: todayMeta, lastRun: lastRun, streakRow: streakRow, dailyItems: dailyItems, goalItems: goalItems, goalNews: goalNews, goalsBtn: goalsBtn, debugLine: debugLine });
        refs.actLog = actLog;
        refs.lastAct = lastAct;
        refs.goalRedeem = goalRedeem;
        refs.goalReady = goalReady;
        refs.goalRedeemCoupon = goalRedeemCoupon;
        refs.goalCoupon = goalCoupon;
        refs.goalPct = goalPct;
        refs.goalPick = goalPick;
        refs.goalForecast = goalForecast;
        refs.runNow = runNow;
        refs.diagBox = diagBox;
        refs.diagBtn = diagBtn;
        refs.doneBtn = doneBtn;
        refs.simpleStat = simpleStat;
        refs.leftStat = leftStat;
        refs.weekLine = weekLine;
        refs.valueLine = valueLine;
        refs.history = historyNode;
        refs.valueBox = valueNode;
        refs.guardLine = guardLine;
        refs.todayPlan = todayPlanNode;
        refs.tpSum = tpSum;
        refs.tpList = tpList;
        refs.tpGoal = tpGoal;
        refs.tpGoalText = tpGoalText;
        refs.tpGoalSub = tpGoalSub;
        refs.earnMore = earnMoreNode;
        refs.emSum = emSum;
        refs.emList = emList;
        refs.reportCard = reportCard;
        refs.rcBadge = rcBadge;
        refs.rcPtsStat = rcPtsStat;
        refs.rcPts = rcPts;
        refs.rcDone = rcDone;
        refs.rcSaved = rcSaved;
        refs.rcList = rcList;
        refs.rcCopy = rcCopy;
        refs.rcSay = rcSay;
        refs.weekCard = weekCard;
        refs.wrPtsStat = wrPtsStat;
        refs.wrPts = wrPts;
        refs.wrDoneStat = wrDoneStat;
        refs.wrDone = wrDone;
        refs.wrSavedStat = wrSavedStat;
        refs.wrSaved = wrSaved;
        refs.whatsNew = whatsNew;
        refs.wnText = wnText;
        refs.wnClose = wnClose;
        refs.themeBtn = themeBtn;
        refs.themeTxt = themeTxt;
        refs.streakBar = streakBar;
        refs.streakCal = streakCal;
        refs.streakCalHead = streakCalHead;
        refs.pills = pills;

        // ---- events ----
        modes.addEventListener('click', function (ev) {
            const btn = ev.target && ev.target.closest ? ev.target.closest('.mode') : null;
            if (!btn) return;
            const mode = btn.getAttribute('data-mode');
            if (!['desktop', 'mobile', 'both'].includes(mode)) return;
            state.mode = mode;
            save();
            render();
        });
        // 2.58.0: the Goals button shows or hides the full goal list.
        goalsBtn.addEventListener('click', function () {
            state.showGoals = state.showGoals === false;
            save();
            render();
        });
        // 2.80.0: the Done button hides the goals that are already done.
        doneBtn.addEventListener('click', function () {
            state.hideDone = state.hideDone !== true;
            save();
            render();
        });

        upd.addEventListener('click', function () {
            // Only shown when a newer release exists. The file is downloaded with
            // retries and checked against SHA256SUMS.txt before Tampermonkey
            // installs it; no popup window is ever opened.
            if (updateState.state === 'newer' && updateState.url) {
                startUpdateDownload();
            }
        });
        changelog.addEventListener('click', function (ev) {
            const a = ev.target && ev.target.closest ? ev.target.closest('.changelog-link') : null;
            if (!a || !updateShown()) return;
            // 2.54.0: always verify before install. The link never navigates
            // straight to the asset; the download path checks SHA-256 and version.
            ev.preventDefault();
            startUpdateDownload();
        });
        rgbBtn.addEventListener('click', function () {
            rgbMode = nextRgbMode(rgbMode);
            try { if (typeof GM_setValue === 'function') GM_setValue(RGB_KEY, rgbMode); } catch (e) { /* storage blocked */ }
            startRgbLoop();
            render();
        });
        themeBtn.addEventListener('click', function () { toggleTheme(); });
        uiBtn.addEventListener('click', function () {
            uiMode = uiMode === 'simple' ? 'advanced' : 'simple';
            try { if (typeof GM_setValue === 'function') GM_setValue(UI_MODE_KEY, uiMode); } catch (e) { /* storage blocked */ }
            render();
        });
        Object.keys(refs).forEach(function (key) {
            const input = refs[key];
            if (!(input instanceof HTMLInputElement)) return;
            const handler = function () {
                const v = clampInt(input.value, key === 'minMs' ? MIN_DELAY : 0, key === 'desktopCount' || key === 'mobileCount' ? MAX_COUNT : 300000, state[key]);
                state[key] = v;
                if (state.maxMs < state.minMs) state.maxMs = state.minMs;
                save();
                updateTotalsOnly();
            };
            input.addEventListener('input', handler);
            input.addEventListener('change', function () {
                handler();
                input.value = String(state[key]);
                render();
            });
        });

        goalBtnEdit.addEventListener('click', function () {
            const form = refs.goalForm;
            const wasOpen = !form.hidden;
            form.hidden = wasOpen;
            if (!wasOpen) {
                goalSelSig = '';
                paintGoal();
                if (goalState && goalState.kind === 'custom') {
                    refs.goalCName.value = goalState.title;
                    refs.goalCPts.value = goalState.points != null ? String(goalState.points) : '';
                    refs.goalCName.focus();
                } else if (refs.goalSelect.focus) {
                    try { refs.goalSelect.focus(); } catch (e) { /* ignore */ }
                }
            }
        });
        goalPick.addEventListener('click', function () { goalBtnEdit.click(); });
        goalSelect.addEventListener('change', function () {
            const isCustom = goalSelect.value === 'custom' || !goalSelect.value;
            if (refs.goalCustom) refs.goalCustom.hidden = !isCustom;
            if (isCustom && refs.goalCPts) { try { refs.goalCPts.focus(); } catch (e) { /* ignore */ } }
        });
        goalSave.addEventListener('click', function () {
            const v = goalSelect.value;
            if (v === 'custom' || !v) {
                const title = String(goalCustomName.value || '').trim().slice(0, 40) || 'my goal';
                const pts = clampInt(goalCustomPts.value, 0, 10000000, 0);
                if (!(pts > 0)) { goalText.textContent = 'Enter the goal in points.'; try { goalCustomPts.focus(); } catch (e) { /* ignore */ } return; }
                goalState = { kind: 'custom', id: '', title: title, points: pts };
            } else {
                const id = v.slice(2);
                const hit = catalog.find(function (it) { return it.id === id; });
                goalState = { kind: 'reward', id: id, title: hit ? hit.title : id, points: hit ? hit.points : null };
            }
            writeGoal(goalState);
            goalForm.hidden = true;
            goalSelSig = '';
            render();
        });
        goalClear.addEventListener('click', function () {
            goalState = null;
            writeGoal(null);
            goalForm.hidden = true;
            goalSelSig = '';
            render();
        });
        goalRetry.addEventListener('click', function () {
            claimTriedAt = 0;
            claimNote = '';
            render();
            maybeClaim();
        });

        cta.addEventListener('click', function () {
            // 3.0.7: in the app window the button starts or stops the hidden run.
            if (APP_VIEWER) { appCommand(state.running ? 'stop' : 'start'); return; }
            if (state.autoPaused || !state.autoDaily) resumeAuto(); else pauseAuto();
        });
        signinWarn.addEventListener('click', function (ev) {
            const btn = ev.target && ev.target.closest ? ev.target.closest('.signinbtn') : null;
            if (btn) openBingSignIn();
        });

        autoDay.addEventListener('click', function () {
            state.autoDaily = !state.autoDaily;
            if (!APP_VIEWER && !state.autoDaily && (state.running || state.dailyOnly || state.workTab)) stopRun();
            save();
            render();
        });
        runNow.addEventListener('click', function () {
            const started = runDailyNow();
            try { flashStatus(started ? 'Daily tasks started.' : 'Daily tasks could not start.'); } catch (e) { /* optional */ }
        });
        tabTitleBtn.addEventListener('click', function () {
            state.tabTitle = !state.tabTitle;
            save();
            render();
            if (refs.tabTitleBtn) refs.tabTitleBtn.classList.toggle('on', !!state.tabTitle);
        });

        minBtn.addEventListener('click', function (ev) {
            ev.stopPropagation();
            state.panelOpen = false;
            save();
            render();
        });

        ball.addEventListener('click', function () {
            if (dragMoved) { dragMoved = false; return; }
            state.panelOpen = true;
            userExpandedOnResults = true;
            save();
            render();
        });

        // drag by header (pointer events, 5px threshold, clamp to viewport)
        let drag = null;
        head.addEventListener('pointerdown', function (ev) {
            if (ev.target === minBtn || (ev.target.closest && ev.target.closest('button'))) return;
            const rect = card.getBoundingClientRect();
            if (!card.style.left || card.style.left === 'auto') {
                card.style.left = rect.left + 'px';
                card.style.top = rect.top + 'px';
                card.style.right = 'auto';
            }
            drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, left: rect.left, top: rect.top, moved: false };
            if (head.setPointerCapture) { try { head.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ } }
            ev.preventDefault();
        });
        head.addEventListener('pointermove', function (ev) {
            if (!drag || ev.pointerId !== drag.id) return;
            const dx = ev.clientX - drag.x;
            const dy = ev.clientY - drag.y;
            if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
            if (!drag.moved) return;
            const rect = card.getBoundingClientRect();
            const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
            const maxTop = Math.max(8, window.innerHeight - 60);
            const left = Math.min(Math.max(8, drag.left + dx), maxLeft);
            const top = Math.min(Math.max(8, drag.top + dy), maxTop);
            card.style.left = left + 'px';
            card.style.top = top + 'px';
            card.style.right = 'auto';
        });
        const endDrag = function (ev) {
            if (!drag || ev.pointerId !== drag.id) return;
            const moved = drag.moved;
            drag = null;
            if (moved) {
                const rect = card.getBoundingClientRect();
                state.pos = { left: Math.round(rect.left), top: Math.round(rect.top) };
                save();
            }
        };
        head.addEventListener('pointerup', endDrag);
        head.addEventListener('pointercancel', endDrag);

        // ball drag
        let ballDrag = null;
        ball.addEventListener('pointerdown', function (ev) {
            const rect = ball.getBoundingClientRect();
            ballDrag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, left: rect.left, top: rect.top, moved: false };
            dragMoved = false;
            if (ball.setPointerCapture) { try { ball.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ } }
        });
        ball.addEventListener('pointermove', function (ev) {
            if (!ballDrag || ev.pointerId !== ballDrag.id) return;
            const dx = ev.clientX - ballDrag.x;
            const dy = ev.clientY - ballDrag.y;
            if (Math.abs(dx) + Math.abs(dy) > 5) ballDrag.moved = true;
            if (!ballDrag.moved) return;
            dragMoved = true;
            const rect = ball.getBoundingClientRect();
            const left = Math.min(Math.max(8, ballDrag.left + dx), window.innerWidth - rect.width - 8);
            const top = Math.min(Math.max(8, ballDrag.top + dy), window.innerHeight - rect.height - 8);
            ball.style.left = left + 'px';
            ball.style.top = top + 'px';
            ball.style.right = 'auto';
            state.pos = { left: Math.round(left), top: Math.round(top) };
        });
        const endBallDrag = function (ev) {
            if (!ballDrag || ev.pointerId !== ballDrag.id) return;
            if (ballDrag.moved) {
                save();
                applyPos();
            }
            ballDrag = null;
        };
        ball.addEventListener('pointerup', endBallDrag);
        ball.addEventListener('pointercancel', endBallDrag);

        document.documentElement.appendChild(host);
        applyPos();
        render();
        return true;
    }

    function applyPos() {
        if (!refs.card) return;
        const pos = state.pos;
        if (pos && Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
            const rect = refs.card.getBoundingClientRect();
            const w = rect.width || 392;
            const left = Math.min(Math.max(8, pos.left), Math.max(8, window.innerWidth - w - 8));
            const top = Math.min(Math.max(8, pos.top), Math.max(8, window.innerHeight - 60));
            refs.card.style.left = left + 'px';
            refs.card.style.top = top + 'px';
            refs.card.style.right = 'auto';
            refs.ball.style.left = left + 'px';
            refs.ball.style.top = top + 'px';
            refs.ball.style.right = 'auto';
        }
    }

    function flashStatus(text) {
        if (!refs.status) return;
        refs.status.textContent = text;
    }

    // 2.9.0: Daily set line in the Advanced view.
    function paintDaily() {
        if (!refs.dailyLine) return;
        const ds = state.dailySet && state.dailySet.date === dailyDayKey() ? state.dailySet : null;
        const done = ds && Array.isArray(ds.done) ? ds.done.length : 0;
        let stateName = 'idle';
        let text = 'daily set · not run yet';
        if (ds && ds.finished) { stateName = 'done'; text = 'daily set · finished · ' + done + ' verified today'; }
        else if (ds && ds.current) { stateName = 'active'; text = 'daily set · ' + done + ' verified · ' + ds.current.title + (ds.current.stage === 'verify' ? ' · checking…' : ''); }
        else if (ds && ds.giveUpAt && Date.now() < ds.giveUpAt) { stateName = 'pending'; text = 'daily set · ' + done + ' verified · retry at ' + formatTime(ds.giveUpAt); }
        else if (ds && state.workTab && state.dailyOnly) { stateName = 'active'; text = 'daily set · ' + done + ' verified · working'; }
        else if (ds && ds.startedAt) { stateName = 'active'; text = 'daily set · ' + done + ' verified · opening the hidden tab'; }
        // 2.80.0: the live numbers say the Daily set is already done (done by
        // hand or auto is off): say done, not "not run yet".
        else if (stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetMax) >= 2 && Number(stats.dailySetDone) >= Number(stats.dailySetMax)) {
            stateName = 'done';
            text = 'daily set · done · ' + Number(stats.dailySetDone) + '/' + Number(stats.dailySetMax) + ' today';
        }
        refs.dailyLine.setAttribute('data-daily', stateName);
        refs.dailyLine.textContent = text;
        // 2.81.0: tomorrow's Daily set cards in the tooltip.
        const tm = stats.dailySetTomorrow;
        refs.dailyLine.title = tm && tm.cards ? 'Tomorrow: ' + tm.cards + (tm.cards === 1 ? ' card' : ' cards') + ' \u00b7 ' + (Number(tm.points) || 0) + ' pts' : '';
    }

    // 2.37.0: countdown to the next Bing-day rollover, refreshed every tick.
    function paintReset() {
        if (!refs.resetLine) return;
        const now = Date.now();
        const text = resetCountdownText(now);
        if (refs.resetLine.textContent !== text) refs.resetLine.textContent = text;
        const at = dailyDayResetAt(now);
        refs.resetLine.setAttribute('data-reset-at', String(at));
        // 2.94.0: the Simple streak guard counts down every second too.
        if (refs.guardLine && !refs.guardLine.hidden) {
            const timeNode = refs.guardLine.querySelector('.guard-time');
            if (timeNode) {
                const t = 'resets in ' + fmtResetIn(at - now);
                if (timeNode.textContent !== t) timeNode.textContent = t;
            }
        }
    }

    function statusText() {
        const now = Date.now();
        const done = totalDone();
        const total = totalPlanned();
        if (typeof suspendedNow === 'function' && (suspendedNow() || state.suspended || state.paused === 'suspended')) return 'Account suspended — automation stopped';
        if (!state.running) {
            if (state.paused === 'signin') return 'Paused: Bing is signed out. Sign in on bing.com; auto runs again after that.';
            if (state.paused === 'captcha') return 'Stopped: Bing asked for verification. Solve it in Bing, then press Start.';
            if (state.autoPaused) {
                // 2.54.0: show the real points left when the counters are there.
                const ptsLeftP = searchPointsLeft(stats);
                if (ptsLeftP != null && ptsLeftP > 0) {
                    const leftP = searchesLeft(stats);
                    return 'Auto paused. Press Resume auto: ' + fmtPts(ptsLeftP) + ' pts left' + (leftP != null ? ' (' + leftP + (leftP === 1 ? ' search' : ' searches') + ')' : '') + '.';
                }
                return 'Auto paused. Press Resume auto: ' + done + '/' + total + ' done today.';
            }
            if (state.dailyOnly) return 'Daily set: working in the hidden tab…';
            // 2.52.0: the last run stopped because searches did not count.
            if (state.lastNoCreditAt && state.autoCooldownUntil && now < state.autoCooldownUntil && now - state.lastNoCreditAt < NO_CREDIT_COOLDOWN_MS) {
                return 'Searches are not counting now. Auto tries again at ' + formatTime(state.autoCooldownUntil) + '.';
            }
            const left = searchesLeft(stats);
            const dsLeft = stats.dailySetDone != null && stats.dailySetMax != null ? Math.max(0, Number(stats.dailySetMax) - Number(stats.dailySetDone)) : null;
            const claimable = stats.claimable != null ? Number(stats.claimable) : null;
            const dailyDone = dsLeft === null || dsLeft === 0;
            const work = dayWorkLeft(stats);
            // 2.49.0: a finished day stays finished even when the live counters
            // still show searches left (they lag or the search did not credit).
            // 2.50.0: only when nothing is left. Pending tasks keep auto going.
            if (dayDoneToday(stats)) return 'Done for today. Next run starts after reset.';
            // 2.24.0: Ready to claim 0 with nothing left: never claim, never
            // ask for a click. Just say there is nothing to claim and wait.
            if (left === 0 && dailyDone && claimable === 0 && !work.goals.length && !work.extras) return 'nothing to claim';
            if (left != null && left > 0) {
                // 2.53.0: show the real points left (65 of 200 -> 135 pts left).
                const ptsLeft = searchPointsLeft(stats);
                if (ptsLeft != null && ptsLeft > 0) {
                    const n = fmtPts(ptsLeft) + ' pts left (' + left + (left === 1 ? ' search' : ' searches') + ')';
                    return state.autoDaily ? 'Starting automatically: ' + n + '.' : 'Auto is off. Switch it on: ' + n + '.';
                }
                const n = left === 1 ? '1 search left' : left + ' searches left';
                return state.autoDaily ? 'Starting automatically on this tab: ' + n + '.' : 'Auto is off. Switch it on to run ' + n + '.';
            }
            if (left === 0 && !dailyDone) return 'Searches done. Daily set still to do.';
            const todo = pendingTaskNames(stats);
            if (todo.length) return 'Still to do: ' + todo.slice(0, 3).join(', ') + (todo.length > 3 ? ' (+' + (todo.length - 3) + ' more)' : '') + '.';
            if (total === 0) return 'Set at least one search first.';
            if (done >= total && total > 0) return left === 0 ? 'nothing to claim' : 'Run done (' + done + '/' + total + '). Next run starts by itself after reset.';
            if (done > 0) return 'Stopped at ' + done + '/' + total + '. Auto resumes by itself.';
            if (left === 0) return 'nothing to claim';
            return 'Auto is on. It starts by itself on any Bing or Rewards tab.';
        }
        if (state.paused === 'signin') return 'Paused: Bing is signed out. Sign in on bing.com; auto runs again after that.';
        if (state.paused) return 'Paused: verification page detected. Auto retries by itself.';
        // 2.58.0: only a daily-set worker shows the Daily set line. The HTTP
        // search runner also sets workTab, and it is not a Daily set worker.
        if (state.workTab && state.dailyOnly && state.dailySet && state.dailySet.date === dailyDayKey() && !state.dailySet.finished) {
            const ds = state.dailySet;
            const dn = Array.isArray(ds.done) ? ds.done.length : 0;
            if (ds.current) return 'Daily set: ' + ds.current.title + ' (' + dn + ' done)…';
            return 'Daily set: opening the cards (' + dn + ' done)…';
        }
        if (state.breakUntil && now < state.breakUntil) {
            return 'Break for cooldown: ' + done + '/' + total + ' done. Resumes at ' + formatTime(state.breakUntil) + ' (' + fmtClock(state.breakUntil - now) + ').';
        }
        const ptsLeft = searchPointsLeft(stats);
        const leftTxt = ptsLeft != null && ptsLeft > 0 ? fmtPts(ptsLeft) + ' pts left · ' : '';
        if (state.nextAt && now < state.nextAt) {
            const retry = state.lastRecovered ? ' (' + state.lastRecovered + ')' : '';
            return 'Next search in ' + fmtClock(state.nextAt - now) + ' · ' + leftTxt + done + '/' + total + ' done.' + retry;
        }
        return 'Searching… ' + leftTxt + done + '/' + total + ' done.';
    }

    // 2.61.0: Simple mode says only what matters: searching or not.
    function simpleStatusText() {
        if (typeof suspendedNow === 'function' && (suspendedNow() || state.suspended || state.paused === 'suspended')) return 'Account suspended';
        if (state.paused === 'signin') return 'Paused: sign in to Bing';
        if (state.paused === 'captcha') return 'Paused: check Bing';
        if (state.paused || state.autoPaused) return 'Paused';
        if (state.running) return 'Searching…';
        if (state.dailyOnly) return 'Working…';
        const now = Date.now();
        if (state.lastNoCreditAt && state.autoCooldownUntil && now < state.autoCooldownUntil && now - state.lastNoCreditAt < NO_CREDIT_COOLDOWN_MS) return 'Searches are not counting now.';
        if (dayDoneToday(stats)) return 'Done for today';
        return 'Not searching';
    }

    function render() {
        if (!refs.card) return;
        // 3.0.4: if the page replaced the DOM, put the panel back.
        if (host && !document.documentElement.contains(host)) document.documentElement.appendChild(host);
        // 3.0.9: Edge on the Rewards page: show the notice, not the panel.
        if (typeof edgeBlockedNow === 'function' && edgeBlockedNow()) {
            if (host) host.style.display = '';
            refs.card.style.display = 'none';
            refs.ball.style.display = 'none';
            if (refs.edgeCard) refs.edgeCard.hidden = false;
            return;
        }
        if (refs.edgeCard) refs.edgeCard.hidden = true;
        if (refs.edgePill) refs.edgePill.hidden = !(typeof EDGE_API !== 'undefined' && EDGE_API && !onRewardsHost());
        const info = searchInfo();
        // 2.48.0: the floating chip is always there. The panel opens by itself
        // on Rewards pages, stays closed on Bing pages, and the user can open
        // or close it at any time. On search results while a run is active the
        // panel folds into the chip unless the user opened it there.
        const open = panelOpenNow();
        const collapsed = !open || (!!info && state.running && !userExpandedOnResults);
        if (host) host.style.display = '';
        refs.card.classList.toggle('min', collapsed);
        refs.ball.classList.toggle('show', collapsed);
        refs.card.style.display = collapsed ? 'none' : '';
        refs.ball.style.display = collapsed ? 'flex' : 'none';
        refs.ball.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        // 2.9.0: Simple (default) or Advanced, remembered.
        refs.card.setAttribute('data-ui', uiMode);
        refs.card.setAttribute('data-running', state.running ? 'true' : 'false');
        // 2.58.0: goals are optional. The Goals button toggles the full list.
        refs.card.classList.toggle('show-goals', state.showGoals !== false);
        if (refs.uiBtn) {
            refs.uiBtn.textContent = uiMode === 'simple' ? 'advanced' : 'simple';
            refs.uiBtn.setAttribute('aria-pressed', uiMode === 'advanced' ? 'true' : 'false');
            refs.uiBtn.setAttribute('aria-label', uiMode === 'simple' ? 'Show advanced controls' : 'Show the simple interface');
        }
        // 2.41.0: RGB accent cycle. Off by default; the choice is remembered.
        // paintRgb sets data-rgb and drives the hue of the whole accent set.
        refs.card.setAttribute('data-rgb', rgbModeOf(rgbMode) === 'on' ? 'on' : 'off');
        if (refs.rgbBtn) {
            refs.rgbBtn.setAttribute('aria-pressed', rgbModeOf(rgbMode) === 'on' ? 'true' : 'false');
            refs.rgbBtn.setAttribute('aria-label', rgbModeOf(rgbMode) === 'on' ? 'Stop RGB accent cycling' : 'Cycle the accent color through the hue wheel (RGB)');
        }
        paintRgb(Date.now());
        paintTheme();
        if (refs.autoPill) {
            const autoState = !state.autoDaily ? 'off' : ((state.autoPaused || state.paused) ? 'paused' : 'on');
            refs.autoPill.setAttribute('data-auto', autoState);
            refs.autoPill.textContent = autoState === 'on' ? 'AUTO ON' : (autoState === 'paused' ? 'PAUSED' : 'AUTO OFF');
        }
        if (refs.signinWarn) {
            const needSignIn = state.paused === 'signin' || (typeof bingSignedOut !== 'undefined' && bingSignedOut && stats.signedIn !== false);
            refs.signinWarn.hidden = !needSignIn;
        }
        // 3.0.9: the suspended banner stays until the account is back.
        const suspNow = (typeof suspendedNow === 'function' && !!suspendedNow()) || !!state.suspended || state.paused === 'suspended';
        if (refs.suspBanner) refs.suspBanner.hidden = !suspNow;
        if (refs.cta) refs.cta.hidden = suspNow;
        refs.card.setAttribute('data-suspended', suspNow ? 'true' : 'false');
        if (refs.ball) refs.ball.setAttribute('data-suspended', suspNow ? 'true' : 'false');

        const done = totalDone();
        const total = totalPlanned();
        // 2.54.0: the floating chip shows the real points (65/200) when the live
        // counters are there, not the planned searches.
        const ballHp = heroProgress(stats);
        refs.ballBadge.textContent = ballHp.kind === 'points' ? ballHp.num + '/' + ballHp.max : done + '/' + total;

        // modes
        const modeBtns = refs.modes.querySelectorAll('.mode');
        for (let i = 0; i < modeBtns.length; i += 1) {
            const on = modeBtns[i].getAttribute('data-mode') === state.mode;
            modeBtns[i].classList.toggle('active', on);
            modeBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
        }

        // inputs (skip the one being edited)
        const active = shadow.activeElement;
        ['desktopCount', 'mobileCount', 'minMs', 'maxMs'].forEach(function (key) {
            const input = refs[key];
            if (!input) return;
            if (active !== input) input.value = String(state[key]);
        });

        // progress: 2.53.0 the ring shows the real daily points (65 of 200 pts)
        // when the live numbers are there; planned searches only as a fallback.
        const hp = heroProgress(stats);
        const pct = hp.pct;
        refs.fill.style.width = pct + '%';
        if (refs.ringFill) refs.ringFill.style.strokeDashoffset = String(100 - pct);
        if (refs.meterNum) refs.meterNum.textContent = hp.num;
        if (refs.meterOf) refs.meterOf.textContent = hp.of;
        if (refs.meterPct) refs.meterPct.textContent = hp.pctText;
        if (refs.rail) refs.rail.setAttribute('aria-valuenow', String(pct));
        if (refs.heroLabel) refs.heroLabel.textContent = hp.label;
        const phasesOn = activePhases();
        [[refs.phaseDesk, 'desktop'], [refs.phaseMob, 'mobile']].forEach(function (pair) {
            const node = pair[0], key = pair[1];
            if (!node) return;
            const on = phasesOn.includes(key);
            const lim = phaseTotal(key);
            const liveMax = stats[key + 'Max'] != null ? Number(stats[key + 'Max']) : null;
            const liveGot = stats[key] != null ? Number(stats[key]) : null;
            const hasLive = liveGot != null && liveMax != null && liveMax > 0 && stats.signedIn !== false;
            const got = hasLive ? liveGot : Math.min(state.progress[key], lim);
            const max = hasLive ? liveMax : lim;
            node.classList.toggle('off', !on);
            node.classList.toggle('done', on && max > 0 && got >= max);
            const b = node.querySelector('b');
            if (b) b.textContent = got + '/' + max;
        });
        paintToday();
        paintGoal();
        paintUpdate();
        paintWhatsNew();
        paintStats();
        paintWeek();
        paintHistory();
        paintDaily();
        paintReset();
        paintDebug();
        paintStreakCal();
        paintDiag();
        paintEarnMore();
        if (refs.autoDay) {
            refs.autoDay.setAttribute('aria-pressed', state.autoDaily ? 'true' : 'false');
            refs.autoDay.classList.toggle('on', !!state.autoDaily);
        }
        if (refs.tabTitleBtn) {
            refs.tabTitleBtn.setAttribute('aria-pressed', state.tabTitle ? 'true' : 'false');
            refs.tabTitleBtn.classList.toggle('on', !!state.tabTitle);
        }
        tickPing();

        // cta: the button pauses or resumes the automatic mode (2.41.0).
        // 2.54.0: when auto is off the main button turns it on again.
        const autoOff = !state.autoDaily;
        refs.cta.classList.toggle('stop', !!state.running);
        refs.cta.classList.toggle('resume', !!state.autoPaused || autoOff);
        refs.ctaLabel.textContent = state.autoPaused ? 'Resume auto' : (autoOff ? 'Turn auto on' : 'Pause auto');
        refs.cta.setAttribute('aria-label', state.autoPaused || autoOff ? 'Turn automatic mode on' : 'Pause automatic mode');
        // 3.0.7: in the app window the button starts or stops the hidden run.
        if (APP_VIEWER) {
            refs.cta.classList.toggle('resume', !state.running);
            refs.ctaLabel.textContent = state.running ? 'Stop' : 'Start now';
            refs.cta.setAttribute('aria-label', state.running ? 'Stop the run' : 'Start the tasks now');
        }

        // status
        // 2.61.0: Simple shows only the short status (searching or not) and
        // never the extra warning line; Advanced keeps the full text.
        const simpleUi = uiMode === 'simple';
        let over = '';
        const needNow = searchesLeft(stats);
        if (!simpleUi && needNow != null && total - done > needNow + 1) over = 'More searches than you need today (' + needNow + ' left). Extra searches may not count.';
        if (over) over = overSearchWarning(total, done, needNow);
        const statusEl = refs.status;
        statusEl.textContent = '';
        statusEl.appendChild(document.createTextNode(simpleUi ? simpleStatusText() : statusText()));
        if (over) {
            statusEl.appendChild(document.createElement('br'));
            statusEl.appendChild(el('span', { class: 'warn', text: over }));
        }
        const tone = (state.paused || state.autoPaused) ? 'warn'
            : ((state.running || state.dailyOnly || state.workTab) ? 'run'
            : (/^(nothing to claim|Run done|Done for today)/.test(statusEl.textContent) ? 'ok' : (/^Searches are not counting/.test(statusEl.textContent) ? 'warn' : 'idle')));
        statusEl.setAttribute('data-tone', tone);
    }

    function updateTotalsOnly() {
        if (!refs.fill) return;
        const total = totalPlanned();
        const done = totalDone();
        const hp = heroProgress(stats);
        const pct = hp.pct;
        refs.fill.style.width = pct + '%';
        if (refs.ringFill) refs.ringFill.style.strokeDashoffset = String(100 - pct);
        if (refs.ballBadge) refs.ballBadge.textContent = hp.kind === 'points' ? hp.num + '/' + hp.max : done + '/' + total;
        if (refs.meterNum) refs.meterNum.textContent = hp.num;
        if (refs.meterOf) refs.meterOf.textContent = hp.of;
        if (refs.meterPct) refs.meterPct.textContent = hp.pctText;
        if (refs.heroLabel) refs.heroLabel.textContent = hp.label;
        render();
    }

    // ---- menu commands -----------------------------------------------------
    try {
        if (typeof GM_registerMenuCommand === 'function') {
            GM_registerMenuCommand('Diagnose (show panel + state)', function () { showDiagnose(); });
            GM_registerMenuCommand('Show panel (' + VERSION + ')', function () {
                state.panelOpen = true;
                save();
                applyPos();
                render();
            });
            GM_registerMenuCommand('Hide panel', function () {
                state.panelOpen = false;
                save();
                render();
            });
            GM_registerMenuCommand('Pause or resume auto (' + VERSION + ')', function () {
                if (state.autoPaused) resumeAuto(); else pauseAuto();
            });
            GM_registerMenuCommand('Run daily tasks now', function () { runDailyNow(); });
            GM_registerMenuCommand('Open Bing sign in', function () { openBingSignIn(); });
            GM_registerMenuCommand('Check for updates', function () { checkUpdate(true); });
            GM_registerMenuCommand('Switch theme (light or dark)', function () { toggleTheme(); });
            const prevGood = prevGoodVersion();
            if (prevGood) GM_registerMenuCommand('Roll back to v' + prevGood, function () { startRollback(); });
            GM_registerMenuCommand('Reset panel position', function () {
                state.pos = null;
                save();
                if (refs.card) { refs.card.style.left = ''; refs.card.style.top = ''; refs.card.style.right = ''; }
                if (refs.ball) { refs.ball.style.left = ''; refs.ball.style.top = ''; refs.ball.style.right = ''; }
            });
            GM_registerMenuCommand('Reset today\'s progress', function () {
                stopRun();
                state.progress = { desktop: 0, mobile: 0 };
                state.paused = '';
                save();
                render();
            });
        }
    } catch (e) { /* menu registration is optional */ }

    // ---- boot --------------------------------------------------------------
    // 3.0.8: the Edge extension popup reads the status and sends Start / Stop.
    function installExtHook() {
        if (typeof window === 'undefined' || !window.__RA_EXT__) return;
        window.__RA_EXT_HOOK__ = {
            status: function () {
                return {
                    version: VERSION,
                    running: !!state.running,
                    paused: state.paused || '',
                    autoPaused: !!state.autoPaused,
                    autoDaily: !!state.autoDaily,
                    dailyOnly: !!state.dailyOnly,
                    workTab: !!state.workTab,
                    today: stats.today != null ? Number(stats.today) : null,
                    points: stats.points != null ? Number(stats.points) : null,
                    left: (typeof searchesLeft === 'function' ? searchesLeft(stats) : null),
                    leftPoints: (typeof searchPointsLeft === 'function' ? searchPointsLeft(stats) : null),
                    claimable: stats.claimable != null ? Number(stats.claimable) : null,
                    dailySetDone: stats.dailySetDone != null ? Number(stats.dailySetDone) : null,
                    dailySetMax: stats.dailySetMax != null ? Number(stats.dailySetMax) : null,
                    signedIn: stats.signedIn !== false,
                    edge: !!(typeof EDGE_API !== 'undefined' && EDGE_API),
                    edgeBlocked: (typeof edgeBlockedNow === 'function' ? edgeBlockedNow() : false),
                    suspended: !!(typeof suspendedNow === 'function' && suspendedNow()),
                    status: (typeof statusText === 'function' ? statusText() : ''),
                    at: stats.at || 0
                };
            },
            start: function () {
                if (state.autoPaused || !state.autoDaily) resumeAuto();
                if (!state.running && !state.dailyOnly) startRun();
                return true;
            },
            stop: function () { stopRun(); return true; },
            daily: function () { runDailyNow(); return true; }
        };
    }
    function boot() {
        bootAt = Date.now();
        // 3.0.4: one line in the console so a user can see the script runs.
        try { console.log('[rewards-automator] v' + VERSION + ' running on ' + location.href); } catch (e) { /* optional */ }
        if (isWorkTab()) adoptWorkTab();
        if (!buildPanel()) return;
        if (typeof edgeBlockedNow === 'function' && edgeBlockedNow()) { render(); return; }
        // 2.22.0: saved settings take effect at open, without pressing anything.
        applySavedSettings(state);
        // 3.0.9: a suspended account stops everything at once. The banner stays
        // and nothing runs again.
        if (typeof suspendedNow === 'function') {
            const sus = suspendedNow();
            if (sus) { state.suspended = sus; state.autoPaused = true; state.autoDaily = false; state.running = false; state.dailyOnly = false; state.workTab = false; state.paused = 'suspended'; }
            else if (typeof suspendTextHit === 'function' && suspendTextHit(document.body ? document.body.innerText : '')) { markSuspended('page'); }
            if (state.suspended) { render(); installExtHook(); return; }
        }
        if (!APP_VIEWER) { resumeFrameRun(); resumeHttpRun(); }
        applyPos();
        render();
        installExtHook();
        startRgbLoop();
        try {
            if (typeof window.BroadcastChannel === 'function') {
                const ch = new BroadcastChannel('rewards-automator');
                ch.onmessage = function (ev) {
                    const msg = ev && ev.data;
                    if (!msg) return;
                    if (msg.type === 'ping') {
                        state.workTabPing = Date.now();
                        // 2.61.0: a daily-only worker (Daily set, Explore, Visual
                        // Search) never turns into a search run from a ping.
                        if (state.workTab && !state.dailyOnly) { state.running = true; state.nextAt = Date.now() + 400; save(); }
                        render();
                    } else if (msg.type === 'closed') {
                        // 2.17.0: the worker finished and closed itself; drop the
                        // handle too so no hidden Bing window survives.
                        state.closeRequested = 0;
                        closeWorkTab();
                        pull();
                        render();
                    } else if (msg.type === 'state' && typeof msg.state === 'string') {
                        try { const next = JSON.parse(msg.state); if (next && typeof next === 'object') { state = Object.assign(loadState(), next); render(); } } catch (e) { /* keep */ }
                    }
                };
            }
        } catch (e) { /* no channel */ }
        // On a dashboard tab: when the work tab stops pinging for 46 s while the
        // run is still marked as running, the work tab died or was closed. The
        // dashboard cannot navigate itself, so it re-opens the ONE work tab,
        // which resumes the run from the shared state.
        if (!APP_VIEWER) wdOpenTimer = setInterval(function () {
            // 2.17.0: a worker that could not close itself (background tab opened
            // by the script manager) leaves closeRequested; close its handle now.
            if (!state.workTab) {
                pull();
                if (state.closeRequested) {
                    closeWorkTab();
                    state.closeRequested = 0;
                    save();
                    render();
                }
            }
            // 2.30.0: a Daily set worker that went silent (left Bing, dead tab, stuck
            // page) is reopened; the card they were visiting counts as a failed try.
            if (state.dailyOnly && !state.workTab && !state.running) {
                const dsp = state.workTabPing || 0;
                if (dsp && Date.now() - dsp > 35000) {
                    pull();
                    const dsx = state.dailySet && state.dailySet.date === dailyDayKey() ? state.dailySet : null;
                    if (dsx) {
                        if (dsx.current && dsx.current.id) {
                            dsx.tries = dsx.tries && typeof dsx.tries === 'object' ? dsx.tries : {};
                            dsx.tries[dsx.current.id] = (dsx.tries[dsx.current.id] || 0) + 1;
                            try { noteRetry('Daily set: ' + (dsx.current.title || 'card') + ' went silent, retry #' + dsx.tries[dsx.current.id]); } catch (e) { /* optional */ }
                        }
                        dsx.current = null;
                        dsx.nextClickAt = 0;
                        dsx.startedAt = Date.now();
                    }
                    const claimOnly = !dsx || dsx.finished || (dsx.giveUpAt && Date.now() < dsx.giveUpAt);
                    state.dailyOnlyAt = Date.now();
                    state.workTabPing = Date.now();
                    save();
                    if (claimOnly) openWorkTab(true, DAILY_URL); else openWorkTab();
                    render();
                }
            }
            if (!state.running || state.workTab || state.paused) return;
            const ping = state.workTabPing || 0;
            if (!ping || Date.now() - ping < 46000) return;
            pull();
            if (!state.running || state.workTab) return;
            pull();
            const opened = openWorkTab();
            if (!opened) state.workTabPing = Date.now();
            save();
            render();
        }, 5000);
        // 2.41.0: full auto on every Bing and Rewards tab. The run starts by
        // itself as soon as the numbers arrive, or with the plain daily plan
        // after a 9 s grace period when they do not; a verification pause
        // retries by itself after 10 minutes.
        if (!APP_VIEWER) autoTimer = setInterval(function () {
            autoRetryPaused(Date.now());
            if (autoStartDue(Date.now())) startRun();
            else if (typeof autoDailyDue === 'function' && autoDailyDue(Date.now())) startDailyOnly();
        }, 6000);
        if (!APP_VIEWER) setTimeout(function () {
            autoRetryPaused(Date.now());
            if (autoStartDue(Date.now())) startRun();
            else if (typeof autoDailyDue === 'function' && autoDailyDue(Date.now())) startDailyOnly();
        }, 2500);
        tick();
        if (timer) clearInterval(timer);
        timer = setInterval(function () { tick(); paintReset(); }, 1000);
        // 2.59.0: the Web Worker timer keeps the 1 s beat in a hidden tab.
        startTickWorker();
        if (wdTimer) clearInterval(wdTimer);
        wdTimer = setInterval(watchdog, 1000);
        if (statsTimer) clearInterval(statsTimer);
        statsTimer = setInterval(function () { refreshStats(false); }, 5000);
        setTimeout(function () { refreshStats(true); }, 800);
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden) { tick(); refreshStats(false); checkUpdate(false); }
        });
        window.addEventListener('focus', function () { checkUpdate(false); });
        if (updateTimer) clearInterval(updateTimer);
        updateTimer = setInterval(function () { checkUpdate(false); }, UPDATE_EVERY_MS);
        setTimeout(function () { checkUpdate(false); }, 1500);
        setTimeout(markVersionGood, 5000);
        window.addEventListener('resize', function () { applyPos(); render(); });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }
})();
