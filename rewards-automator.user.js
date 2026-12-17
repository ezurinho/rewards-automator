// ==UserScript==
// @name         Rewards Automator
// @namespace    https://github.com/ezurinho/rewards-automator
// @version      2.2.1
// @description  Automated Bing searches for Microsoft Rewards with a clean panel, human pacing and cooldown breaks.
// @author       ezurinho
// @match        https://*.bing.com/*
// @match        https://rewards.bing.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @grant        GM_notification
// @connect      api.bing.com
// @run-at       document-idle
// @noframes
// ==/UserScript==

(function () {
    'use strict';

    // ---- constants ---------------------------------------------------------
    const VERSION = '2.2.1';
    const STORE_KEY = 'ra_state_v1';
    const BREAK_EVERY = 4;          // searches per group before a long pause
    const BREAK_MIN_MS = 3 * 60000;  // 3 minutes
    const BREAK_MAX_MS = 6 * 60000;  // 6 minutes
    const SOFT_DAILY_CAP = 20;       // typical maximum credited searches per day
    const MIN_DELAY = 5000;
    const MAX_COUNT = 100;
    const DWELL_MIN_MS = 6000;
    const DWELL_MAX_MS = 14000;

    const DEFAULTS = {
        running: false,
        mode: 'both',
        desktopCount: 15,
        mobileCount: 5,
        minMs: 15000,
        maxMs: 30000,
        progress: { desktop: 0, mobile: 0 },
        pending: null,      // { query, phase, at, credited }
        nextAt: 0,
        breakUntil: 0,
        paused: '',
        used: { date: '', queries: [] },
        pos: null,
        collapsed: false
    };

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
        out.mode = ['desktop', 'mobile', 'both'].includes(out.mode) ? out.mode : 'both';
        out.desktopCount = clampInt(out.desktopCount, 0, MAX_COUNT, DEFAULTS.desktopCount);
        out.mobileCount = clampInt(out.mobileCount, 0, MAX_COUNT, DEFAULTS.mobileCount);
        out.minMs = clampInt(out.minMs, MIN_DELAY, 120000, DEFAULTS.minMs);
        out.maxMs = clampInt(out.maxMs, out.minMs, 300000, Math.max(DEFAULTS.maxMs, out.minMs));
        return out;
    }

    let state = loadState();

    function save() {
        try { GM_setValue(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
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
    function fmtClock(ms) {
        const total = Math.max(0, Math.ceil(ms / 1000));
        const m = Math.floor(total / 60);
        const s = total % 60;
        return m > 0 ? m + 'm ' + String(s).padStart(2, '0') + 's' : s + 's';
    }
    function formatTime(ts) {
        const d = new Date(ts);
        return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }
    function notify(title, text) {
        try { GM_notification({ title: title, text: text, timeout: 6000 }); } catch (e) { /* not available */ }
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
        const pool = (hour < 8 || hour > 18) ? CORPUS.concat(CATEGORY_HINTS) : CORPUS;
        const fresh = pool.filter(q => !used.has(q.toLowerCase()));
        if (fresh.length > 0) return fresh[randInt(0, fresh.length - 1)];
        const hint = pool[randInt(0, pool.length - 1)];
        const year = new Date().getFullYear();
        return cleanQuery(hint + ' ' + year + ' guide');
    }

    function fetchSuggestions(seed, done) {
        let finished = false;
        const finish = function (list) {
            if (finished) return;
            finished = true;
            done(Array.isArray(list) ? list : null);
        };
        const timer = setTimeout(function () { finish(null); }, 1600);
        try {
            GM_xmlhttpRequest({
                method: 'GET',
                url: 'https://api.bing.com/osjson.aspx?query=' + encodeURIComponent(seed),
                timeout: 1500,
                headers: { 'Accept': 'application/json' },
                onload: function (res) {
                    clearTimeout(timer);
                    try {
                        const data = JSON.parse(res.responseText);
                        const list = data && Array.isArray(data[1]) ? data[1].map(cleanQuery).filter(Boolean) : null;
                        finish(list);
                    } catch (e) { finish(null); }
                },
                onerror: function () { clearTimeout(timer); finish(null); },
                ontimeout: function () { clearTimeout(timer); finish(null); }
            });
        } catch (e) {
            clearTimeout(timer);
            finish(null);
        }
    }

    function pickQuery(callback) {
        const seed = CATEGORY_HINTS.length > 0
            ? CATEGORY_HINTS[randInt(0, CATEGORY_HINTS.length - 1)].replace(/ near me$/, '')
            : 'weather today';
        fetchSuggestions(seed, function (list) {
            let query = null;
            if (list && list.length > 0) {
                rotateUsed();
                const used = new Set(state.used.queries.map(q => q.toLowerCase()));
                const fresh = list.map(cleanQuery).filter(q => q && q.length >= 8 && !used.has(q.toLowerCase()));
                if (fresh.length > 0) query = fresh[randInt(0, fresh.length - 1)];
            }
            if (!query) query = corpusPick();
            rotateUsed();
            state.used.queries.push(query);
            callback(query);
        });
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
    function searchInfo() {
        if (!/(^|\.)bing\.com$/i.test(location.hostname)) return null;
        if (location.pathname !== '/search') return null;
        const q = new URLSearchParams(location.search).get('q');
        if (!q) return null;
        return { q: q };
    }
    function hasResults() {
        return !!(document.querySelector('#b_results .b_algo, #b_results li.b_algo, #b_algo, .b_algo'));
    }
    function isChallenge() {
        if (document.querySelector('#captcha, .captcha, #b_captcha, iframe[src*="captcha"]')) return true;
        const text = (document.body && document.body.innerText) ? document.body.innerText.slice(0, 4000).toLowerCase() : '';
        return /unusual traffic|verify you are human|are you a robot|unusual search activity|unusual amount of traffic/.test(text);
    }

    // ---- engine ------------------------------------------------------------
    let timer = null;
    let activityToken = 0;

    function delayForNext() {
        const span = Math.max(0, state.maxMs - state.minMs);
        return Math.round(state.minMs + Math.random() * span);
    }

    function finishRun() {
        state.running = false;
        state.pending = null;
        state.nextAt = 0;
        state.breakUntil = 0;
        state.paused = '';
        save();
        notify('Rewards Automator', 'Run finished: ' + totalDone() + '/' + totalPlanned() + ' searches.');
    }

    function pauseRun(reason) {
        state.paused = reason || 'paused';
        state.nextAt = 0;
        state.pending = null;
        save();
        notify('Rewards Automator', 'Paused: verification page detected. Open Bing, clear it and press Start.');
    }

    function planAfterCredit(phase) {
        const now = Date.now();
        const done = totalDone();
        const total = totalPlanned();
        if (done >= total) { finishRun(); return; }
        if (done % BREAK_EVERY === 0) {
            state.breakUntil = now + Math.round(rand(BREAK_MIN_MS, BREAK_MAX_MS));
            state.nextAt = state.breakUntil;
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
                const delta = randInt(120, 420);
                const dir = Math.random() < 0.65 ? 1 : -1;
                window.scrollBy({ top: delta * dir, behavior: 'smooth' });
                const x = randInt(60, Math.max(120, window.innerWidth - 60));
                const y = randInt(80, Math.max(120, window.innerHeight - 80));
                const target = document.elementFromPoint(x, y) || document.body;
                if (target) {
                    const mk = function (type) {
                        return new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window });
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
        return 'https://www.bing.com/search?q=' + encodeURIComponent(query) + '&form=QBLH';
    }

    function startNextSearch() {
        if (!state.running || state.paused) return;
        const now = Date.now();
        if (state.breakUntil && now < state.breakUntil) {
            state.nextAt = state.breakUntil;
            save();
            return;
        }
        const phase = nextPhase();
        if (!phase) { finishRun(); return; }
        state.nextAt = 0;
        save();
        pickQuery(function (query) {
            if (!state.running || state.paused) return;
            state.pending = { query: query, phase: phase, at: Date.now(), credited: false };
            state.nextAt = 0;
            save();
            location.assign(buildSearchUrl(query));
        });
    }

    function tick() {
        const now = Date.now();
        const info = searchInfo();

        if (info) {
            if (state.running && isChallenge()) {
                if (state.paused !== 'captcha') pauseRun('captcha');
                render();
                return;
            }
            const p = state.pending;
            if (state.running && p && p.query === info.q && !p.credited) {
                if (hasResults() || now - p.at > 15000) {
                    if (hasResults()) state.progress[p.phase] = Math.min(phaseTotal(p.phase), state.progress[p.phase] + 1);
                    p.credited = true;
                    state.nextAt = 0;
                    planAfterCredit(p.phase);
                    save();
                    render();
                    if (state.running && state.nextAt) simulateActivity(state.nextAt);
                    return;
                }
            }
            if (state.running && state.nextAt && now >= state.nextAt) {
                startNextSearch();
            }
            render();
            return;
        }

        if (state.running && !state.paused) {
            if (state.pending && state.pending.credited === false && state.nextAt === 0) {
                // Left a search page without finishing it: retry a fresh search shortly.
                state.pending = null;
                state.nextAt = now + 1500;
                save();
            }
            if (state.nextAt === 0) {
                state.nextAt = now + 1200;
                save();
            }
            if (state.nextAt && now >= state.nextAt) startNextSearch();
        }
        render();
    }

    function startRun() {
        if (totalPlanned() <= 0) {
            flashStatus('Set at least one search first');
            return;
        }
        if (totalDone() >= totalPlanned()) {
            state.progress = { desktop: 0, mobile: 0 };
        }
        state.running = true;
        state.paused = '';
        state.pending = null;
        state.breakUntil = 0;
        state.nextAt = Date.now() + 900;
        state.collapsed = false;
        save();
        tick();
        render();
    }

    function stopRun() {
        state.running = false;
        state.pending = null;
        state.nextAt = 0;
        state.breakUntil = 0;
        state.paused = '';
        activityToken += 1;
        save();
        render();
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
        bird: 'M21 6.5c-.7.3-1.4.5-2.2.6.8-.5 1.4-1.2 1.7-2.1-.8.5-1.6.8-2.5 1a3.6 3.6 0 0 0-6.2 3.3A10.2 10.2 0 0 1 4.4 5.3a3.6 3.6 0 0 0 1.1 4.8c-.6 0-1.1-.2-1.6-.4 0 1.7 1.2 3.2 2.9 3.5-.5.2-1 .2-1.6.1.5 1.4 1.8 2.5 3.4 2.5A7.3 7.3 0 0 1 3 17.4 10.3 10.3 0 0 0 8.6 19c6.7 0 10.4-5.6 10.2-10.6.7-.5 1.3-1.1 1.8-1.9z'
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
    const CSS = [
        ':host{all:initial}',
        '*{box-sizing:border-box;font-family:"Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif}',
        '.wrap{position:fixed;z-index:2147483647;pointer-events:none;top:0;left:0;width:100vw;height:100vh}',
        '.card{position:fixed;pointer-events:auto;top:18px;right:18px;width:392px;max-width:calc(100vw - 24px);',
        'border-radius:24px;padding:22px 20px 16px;color:#fff;overflow:hidden;',
        'background:linear-gradient(135deg,#5768f5 0%,#7460f7 48%,#8b5cf6 100%);',
        'box-shadow:0 24px 60px rgba(24,20,80,.45),inset 0 1px 0 rgba(255,255,255,.28);',
        'user-select:none;-webkit-user-select:none;transition:opacity .18s ease,transform .18s ease}',
        '.card::before{content:"";position:absolute;inset:-45% -30% auto auto;width:280px;height:280px;border-radius:50%;',
        'background:radial-gradient(circle,rgba(255,255,255,.18),transparent 65%);pointer-events:none}',
        '.card.min{opacity:0;transform:translateY(-10px) scale(.96);pointer-events:none;display:none}',
        '.head{position:relative;text-align:center;padding:2px 0 12px;cursor:grab;touch-action:none}',
        '.head:active{cursor:grabbing}',
        '.trophy{width:52px;height:52px;margin:0 auto 6px;display:flex;align-items:center;justify-content:center;',
        'color:#fff;filter:drop-shadow(0 4px 10px rgba(20,15,70,.35))}',
        '.title{font-size:26px;font-weight:800;letter-spacing:-.4px;line-height:1.1;margin:0}',
        '.subtitle{font-size:12.5px;opacity:.82;margin:5px 0 0;font-weight:500}',
        '.minbtn{position:absolute;top:0;right:0;width:28px;height:28px;border-radius:50%;border:0;cursor:pointer;',
        'background:rgba(255,255,255,.16);color:#fff;font-size:15px;line-height:1;display:flex;align-items:center;justify-content:center}',
        '.minbtn:hover{background:rgba(255,255,255,.28)}',
        '.modes{display:flex;gap:10px;margin:6px 0 14px;position:relative}',
        '.mode{flex:1;border:2px solid transparent;border-radius:16px;padding:12px 6px 10px;color:#fff;cursor:pointer;',
        'display:flex;flex-direction:column;align-items:center;gap:5px;font-size:13px;font-weight:700;',
        'transition:transform .15s ease,box-shadow .15s ease,filter .15s ease;filter:saturate(.72) brightness(.9);',
        'box-shadow:0 6px 14px rgba(20,15,70,.22)}',
        '.mode:hover{transform:translateY(-2px);filter:saturate(.95) brightness(1)}',
        '.mode.active{border-color:rgba(255,255,255,.92);filter:none;transform:translateY(-2px) scale(1.02);',
        'box-shadow:0 10px 24px rgba(20,15,70,.4),0 0 0 3px rgba(255,255,255,.18)}',
        '.mode.desktop{background:linear-gradient(135deg,#2196f3,#1565c0)}',
        '.mode.mobile{background:linear-gradient(135deg,#8e24aa,#6a1b9a)}',
        '.mode.both{background:linear-gradient(135deg,#34b463,#1e7e44)}',
        '.progress{height:8px;border-radius:99px;background:rgba(255,255,255,.28);overflow:hidden;margin:0 2px 16px;position:relative}',
        '.fill{height:100%;width:0%;border-radius:99px;background:linear-gradient(90deg,#fff,#e6e2ff);',
        'transition:width .45s cubic-bezier(.22,1,.36,1);box-shadow:0 0 12px rgba(255,255,255,.55)}',
        '.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px 14px;position:relative}',
        '.field label{display:flex;align-items:center;gap:5px;font-size:12px;font-weight:700;margin:0 0 6px 4px;opacity:.95}',
        '.field input{width:100%;background:#fff;color:#1f2240;border:0;border-radius:12px;padding:12px 13px;',
        'font-size:15px;font-weight:700;outline:none;box-shadow:0 4px 12px rgba(20,15,70,.16);}',
        '.field input:focus{box-shadow:0 0 0 3px rgba(255,255,255,.55),0 4px 12px rgba(20,15,70,.2)}',
        '.field input::-webkit-outer-spin-button,.field input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}',
        '.field input[type=number]{-moz-appearance:textfield;appearance:textfield}',
        '.cta{width:100%;margin:16px 0 0;border:0;border-radius:14px;padding:14px 16px;cursor:pointer;color:#fff;',
        'font-size:14px;font-weight:800;letter-spacing:.4px;display:flex;align-items:center;justify-content:center;gap:8px;',
        'background:linear-gradient(135deg,#ff5146,#e0281e);box-shadow:0 10px 22px rgba(190,30,20,.42);',
        'transition:transform .15s ease,box-shadow .15s ease,filter .15s ease;text-transform:uppercase}',
        '.cta:hover{transform:translateY(-2px);box-shadow:0 14px 28px rgba(190,30,20,.5)}',
        '.cta:active{transform:translateY(0) scale(.99)}',
        '.cta.stop{background:linear-gradient(135deg,#4038b8,#2a238f);box-shadow:0 10px 22px rgba(25,20,90,.45)}',
        '.status{margin:10px 2px 0;font-size:12px;line-height:1.4;min-height:34px;opacity:.92;font-weight:600}',
        '.status .warn{display:inline-block;margin-top:4px;background:rgba(255,214,102,.25);border:1px solid rgba(255,214,102,.55);',
        'color:#ffe9a8;border-radius:8px;padding:2px 7px;font-size:11px;font-weight:700}',
        '.foot{display:flex;align-items:center;justify-content:space-between;margin-top:12px;padding-top:12px;',
        'border-top:1px solid rgba(255,255,255,.2)}',
        '.ver{font-size:12px;opacity:.82;font-weight:600}',
        '.socials{display:flex;gap:8px}',
        '.social{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;',
        'background:rgba(255,255,255,.16);color:#fff;text-decoration:none;transition:background .15s ease,transform .15s ease}',
        '.social:hover{background:rgba(255,255,255,.3);transform:translateY(-1px)}',
        '.ball{position:fixed;pointer-events:auto;right:18px;top:18px;min-width:52px;height:52px;padding:0 14px;border-radius:99px;',
        'border:0;cursor:pointer;color:#fff;display:none;align-items:center;gap:8px;font-weight:800;font-size:13px;',
        'background:linear-gradient(135deg,#5768f5,#8b5cf6);box-shadow:0 10px 26px rgba(30,24,100,.45);',
        'transition:transform .15s ease;touch-action:none}',
        '.ball:hover{transform:translateY(-2px)}',
        '.ball.show{display:flex}',
        '.ball .badge{background:rgba(255,255,255,.22);border-radius:99px;padding:3px 8px;font-size:11px;font-weight:700}',
        '@media (max-width:460px){.card{right:12px;left:12px;top:12px;width:auto;max-width:none;padding:18px 14px 14px}',
        '.title{font-size:23px}.ball{right:12px;top:12px}}'
    ].join('\n');

    // ---- UI construction ---------------------------------------------------
    let host = null;
    let shadow = null;
    let refs = {};
    let userExpandedOnResults = false;
    let dragMoved = false;

    function buildPanel() {
        if (host && document.documentElement.contains(host)) return true;
        host = document.createElement('div');
        host.id = 'ra-host';
        host.style.cssText = 'position:fixed;inset:0;width:0;height:0;z-index:2147483647;pointer-events:none';
        shadow = host.attachShadow ? host.attachShadow({ mode: 'open' }) : null;
        if (!shadow) return false;

        const style = document.createElement('style');
        style.textContent = CSS;
        shadow.appendChild(style);

        const wrap = el('div', { class: 'wrap' });

        // ---- card ----
        const title = el('h1', { class: 'title', text: 'Rewards Automator' });
        const minBtn = el('button', { class: 'minbtn', type: 'button', title: 'Minimize', 'aria-label': 'Minimize', text: '–' });
        const head = el('div', { class: 'head' },
            el('div', { class: 'trophy' }, icon('trophy', 50)),
            title,
            el('p', { class: 'subtitle', text: 'Automated Bing searches for Microsoft Rewards' }),
            minBtn
        );

        function modeBtn(mode, label, ico) {
            return el('button', { class: 'mode ' + mode, type: 'button', 'data-mode': mode },
                icon(ico, 22),
                el('span', { text: label })
            );
        }
        const modes = el('div', { class: 'modes' },
            modeBtn('desktop', 'Desktop', 'monitor'),
            modeBtn('mobile', 'Mobile', 'phone'),
            modeBtn('both', 'Both', 'stack')
        );

        const fill = el('div', { class: 'fill' });
        const progress = el('div', { class: 'progress' }, fill);

        function field(label, ico, inputKey, attrs) {
            const input = el('input', Object.assign({ type: 'number', inputmode: 'numeric', autocomplete: 'off' }, attrs || {}));
            const box = el('div', { class: 'field' },
                el('label', {}, icon(ico, 14), el('span', { text: label })),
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

        const ctaLabel = el('span', { text: 'Start auto' });
        const cta = el('button', { class: 'cta', type: 'button' },
            icon('flag', 15), ctaLabel, el('span', { text: '→' })
        );

        const status = el('div', { class: 'status', text: 'Ready.' });

        const socials = el('div', { class: 'socials' },
            el('a', { class: 'social', href: 'https://github.com/ezurinho', target: '_blank', rel: 'noreferrer noopener', title: 'GitHub' }, icon('user', 15)),
            el('a', { class: 'social', href: 'https://github.com/ezurinho/rewards-automator', target: '_blank', rel: 'noreferrer noopener', title: 'Source' }, icon('code', 15)),
            el('a', { class: 'social', href: 'https://rewards.bing.com/', target: '_blank', rel: 'noreferrer noopener', title: 'Rewards dashboard' }, icon('globe', 15)),
            el('a', { class: 'social', href: 'https://www.bing.com/', target: '_blank', rel: 'noreferrer noopener', title: 'Bing' }, icon('bird', 15))
        );
        const foot = el('div', { class: 'foot' },
            el('span', { class: 'ver', text: 'v' + VERSION }),
            socials
        );

        const card = el('section', { class: 'card', role: 'dialog', 'aria-label': 'Rewards Automator' },
            head, modes, progress, grid, cta, status, foot);

        // ---- floating ball ----
        const ballBadge = el('span', { class: 'badge', text: '0/0' });
        const ball = el('button', { class: 'ball', type: 'button', title: 'Open Rewards Automator', 'aria-label': 'Open Rewards Automator' },
            icon('trophy', 20), el('span', { text: 'Rewards' }), ballBadge);

        wrap.appendChild(card);
        wrap.appendChild(ball);
        shadow.appendChild(wrap);

        refs = Object.assign(refs, { card: card, ball: ball, ballBadge: ballBadge, minBtn: minBtn, head: head, modes: modes, fill: fill, cta: cta, ctaLabel: ctaLabel, status: status });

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

        cta.addEventListener('click', function () {
            if (state.running) stopRun(); else startRun();
        });

        minBtn.addEventListener('click', function (ev) {
            ev.stopPropagation();
            state.collapsed = true;
            save();
            render();
        });

        ball.addEventListener('click', function () {
            if (dragMoved) { dragMoved = false; return; }
            state.collapsed = false;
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

    function statusText() {
        const now = Date.now();
        const done = totalDone();
        const total = totalPlanned();
        if (!state.running) {
            if (total === 0) return 'Set at least one search to start.';
            if (state.paused === 'captcha') return 'Paused: Bing asked for verification. Clear it, then press Start.';
            if (done >= total && total > 0) return 'Done for this run (' + done + '/' + total + '). Press Start to run again.';
            if (done > 0) return 'Stopped at ' + done + '/' + total + '. Press Start to continue.';
            return 'Ready. Press Start and keep this tab open.';
        }
        if (state.paused) return 'Paused: verification page detected. Clear it, then press Start again.';
        if (state.breakUntil && now < state.breakUntil) {
            return 'Break for cooldown: ' + done + '/' + total + ' done. Resumes at ' + formatTime(state.breakUntil) + ' (' + fmtClock(state.breakUntil - now) + ').';
        }
        if (state.nextAt && now < state.nextAt) {
            return 'Next search in ' + fmtClock(state.nextAt - now) + ' · ' + done + '/' + total + ' done.';
        }
        return 'Searching… ' + done + '/' + total + ' done.';
    }

    function render() {
        if (!refs.card) return;
        const info = searchInfo();
        const collapsed = state.collapsed || (!!info && state.running && !userExpandedOnResults);
        refs.card.classList.toggle('min', collapsed);
        refs.ball.classList.toggle('show', collapsed);
        refs.card.style.display = collapsed ? 'none' : '';
        refs.ball.style.display = collapsed ? 'flex' : 'none';

        const done = totalDone();
        const total = totalPlanned();
        refs.ballBadge.textContent = done + '/' + total;

        // modes
        const modeBtns = refs.modes.querySelectorAll('.mode');
        for (let i = 0; i < modeBtns.length; i += 1) {
            modeBtns[i].classList.toggle('active', modeBtns[i].getAttribute('data-mode') === state.mode);
        }

        // inputs (skip the one being edited)
        const active = shadow.activeElement;
        ['desktopCount', 'mobileCount', 'minMs', 'maxMs'].forEach(function (key) {
            const input = refs[key];
            if (!input) return;
            if (active !== input) input.value = String(state[key]);
        });

        // progress
        const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
        refs.fill.style.width = pct + '%';

        // cta
        refs.cta.classList.toggle('stop', !!state.running);
        refs.ctaLabel.textContent = state.running ? 'Stop auto' : 'Start auto';

        // status
        let over = '';
        if (total > SOFT_DAILY_CAP) over = 'Above the usual daily cap (' + SOFT_DAILY_CAP + ' searches). Your account may stop counting.';
        const statusEl = refs.status;
        statusEl.textContent = '';
        statusEl.appendChild(document.createTextNode(statusText()));
        if (over) {
            statusEl.appendChild(document.createElement('br'));
            statusEl.appendChild(el('span', { class: 'warn', text: over }));
        }
    }

    function updateTotalsOnly() {
        if (!refs.fill) return;
        const total = totalPlanned();
        const done = totalDone();
        refs.fill.style.width = (total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0) + '%';
        if (refs.ballBadge) refs.ballBadge.textContent = done + '/' + total;
        render();
    }

    // ---- menu commands -----------------------------------------------------
    try {
        if (typeof GM_registerMenuCommand === 'function') {
            GM_registerMenuCommand(state.running ? 'Stop auto (' + VERSION + ')' : 'Start auto (' + VERSION + ')', function () {
                if (state.running) stopRun(); else startRun();
            });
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
    function boot() {
        if (!buildPanel()) return;
        tick();
        if (timer) clearInterval(timer);
        timer = setInterval(tick, 1000);
        window.addEventListener('resize', function () { applyPos(); render(); });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }
})();
