    // ---- 3.6.0: human search behavior --------------------------------------
    // A person does not jump straight to the results page: they type the query
    // in small steps (Bing's search box asks for suggestions as they type),
    // pause to read the results, scroll down now and then and sometimes open a
    // result. The plan helpers are pure so the tests can check them; the
    // runners add small real pauses.
    const HUMAN_TYPE_GAP_MS = 90;      // pause between typed steps
    const HUMAN_READ_MS = 900;         // pause on the results page
    const HUMAN_SCROLL_MS = 700;       // pause between scroll steps
    const HUMAN_RESULT_MS = 1500;      // pause on an opened result
    const HUMAN_SCROLL_CHANCE = 0.45;  // scroll down on some searches
    const HUMAN_OPEN_CHANCE = 0.22;    // open the first result on some searches
    const THINKING_MIN_MS = 200;       // 3.8.0: short pause before the search goes out
    const THINKING_MAX_MS = 600;
    const DISTRACTION_CHANCE = 0.08;   // 3.9.0: now and then a person gets distracted
    const DISTRACTION_MIN_MS = 60000;
    const DISTRACTION_MAX_MS = 180000;
    function typingChunks(query) {
        const q = cleanQuery(query);
        if (!q) return [];
        const words = q.split(' ');
        const out = [];
        const push = function (s) { const t = String(s || '').trim(); if (t && out[out.length - 1] !== t) out.push(t); };
        if (words.length >= 3) {
            const step = Math.max(1, Math.floor(words.length / 3));
            for (let i = step; i < words.length; i += step) push(words.slice(0, i).join(' '));
            push(q);
        } else {
            const n = q.length;
            const cuts = [Math.max(2, Math.round(n * 0.35)), Math.max(3, Math.round(n * 0.7)), n];
            cuts.forEach(function (c) { push(q.slice(0, Math.min(n, c))); });
        }
        return out;
    }
    function typingDelays(count, rnd) {
        const r = typeof rnd === 'function' ? rnd : Math.random;
        const out = [];
        const n = Math.max(0, Math.floor(Number(count) || 0));
        for (let i = 0; i < n; i += 1) out.push(HUMAN_TYPE_GAP_MS + Math.round(r() * 120) + (r() < 0.2 ? 140 : 0));
        return out;
    }
    function resultHost(url) {
        return String(url || '').replace(/^https?:\/\//i, '').split(/[\/?#]/)[0].toLowerCase();
    }
    function pickResultLink(html) {
        const s = String(html || '');
        const re = /<li[^>]*class="[^"]*\bb_algo\b[^"]*"[^>]*>[\s\S]{0,1200}?<h2[^>]*>\s*<a[^>]*href="([^"]+)"/gi;
        let m;
        while ((m = re.exec(s))) {
            const href = String(m[1]).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
            if (!/^https?:\/\//i.test(href)) continue;
            const host = resultHost(href);
            if (!host || /(^|\.)bing\.com$/i.test(host) || /(^|\.)microsoft\.com$/i.test(host)) continue;
            return href;
        }
        return '';
    }
    function shouldScroll(rnd) { const r = typeof rnd === 'function' ? rnd : Math.random; return r() < HUMAN_SCROLL_CHANCE; }
    function shouldOpenResult(rnd) { const r = typeof rnd === 'function' ? rnd : Math.random; return r() < HUMAN_OPEN_CHANCE; }
    function scrollSteps(rnd) {
        const r = typeof rnd === 'function' ? rnd : Math.random;
        const n = r() < 0.5 ? 2 : 3;
        const out = [];
        for (let i = 1; i <= n; i += 1) out.push(Math.round(i / n * 100));
        return out;
    }
    function httpScrollUrl(query) {
        return 'https://www.bing.com/search?q=' + encodeURIComponent(query) + '&first=11&FORM=PERE';
    }
    // 3.7.0: the human plan helpers: a scroll that sometimes goes back up a
    // little, a mouse path to the first result, a read pause that grows with
    // the number of results and a typing plan that sometimes fixes a typo.
    function scrollPlan(rnd) {
        const r = typeof rnd === 'function' ? rnd : Math.random;
        const steps = scrollSteps(r);
        if (r() < 0.3 && steps.length >= 2) {
            const last = steps[steps.length - 1];
            steps.push(Math.max(10, Math.round(last * (0.6 + r() * 0.2))));
        }
        return steps;
    }
    function mousePath(rect, rnd) {
        const r = typeof rnd === 'function' ? rnd : Math.random;
        const x = rect && Number.isFinite(Number(rect.left)) ? Number(rect.left) : 0;
        const y = rect && Number.isFinite(Number(rect.top)) ? Number(rect.top) : 0;
        const w = rect && Number(rect.width) > 0 ? Number(rect.width) : 120;
        const h = rect && Number(rect.height) > 0 ? Number(rect.height) : 20;
        const tx = Math.round(x + w * (0.35 + r() * 0.3));
        const ty = Math.round(y + h * (0.4 + r() * 0.3));
        const sx = Math.round(tx - 60 - r() * 80);
        const sy = Math.round(ty + 30 + r() * 50);
        const n = 3 + Math.floor(r() * 2);
        const out = [];
        for (let i = 1; i <= n; i += 1) {
            const t = i / n;
            const jx = i === n ? 0 : Math.round((r() - 0.5) * 14);
            const jy = i === n ? 0 : Math.round((r() - 0.5) * 10);
            out.push({ x: Math.round(sx + (tx - sx) * t) + jx, y: Math.round(sy + (ty - sy) * t) + jy });
        }
        return out;
    }
    function resultCount(html) {
        const m = String(html || '').match(/class="[^"]*\bb_algo\b[^"]*"/g);
        return m ? m.length : 0;
    }
    function readDelay(html, rnd) {
        const r = typeof rnd === 'function' ? rnd : Math.random;
        const n = Math.min(8, resultCount(html));
        return HUMAN_READ_MS + n * 90 + Math.round(r() * 400);
    }
    function typoOf(chunk) {
        const s = String(chunk || '');
        for (let i = s.length - 1; i >= 0; i -= 1) {
            if (/[a-z]/i.test(s[i])) {
                const code = s.charCodeAt(i);
                const base = code >= 97 ? 97 : 65;
                const next = String.fromCharCode(base + ((code - base + 1) % 26));
                return s.slice(0, i) + next + s.slice(i + 1);
            }
        }
        return '';
    }
    function typingPlan(query, rnd) {
        const r = typeof rnd === 'function' ? rnd : Math.random;
        const chunks = typingChunks(query);
        if (chunks.length < 2 || r() >= 0.25) return chunks;
        const i = Math.min(chunks.length - 1, 1 + Math.floor(r() * (chunks.length - 1)));
        const typo = typoOf(chunks[i]);
        if (!typo || typo === chunks[i]) return chunks;
        const out = chunks.slice(0, i);
        out.push(typo);
        out.push(chunks[i]);
        out.push.apply(out, chunks.slice(i + 1));
        return out;
    }
    // 3.8.0: a person pauses a moment before pressing Enter.
    function thinkingPause(rnd) {
        const r = typeof rnd === 'function' ? rnd : Math.random;
        return THINKING_MIN_MS + Math.round(r() * (THINKING_MAX_MS - THINKING_MIN_MS));
    }
    function humanGet(url, phase, headers, cb) {
        let done = false;
        const finish = function () { if (done) return; done = true; cb(); };
        try {
            GM_xmlhttpRequest({
                method: 'GET', url: url, timeout: 8000, headers: headers,
                onload: finish, onerror: finish, ontimeout: finish
            });
        } catch (e) { finish(); }
    }
    function humanType(query, phase, cb) {
        const chunks = typingPlan(query);
        if (!chunks.length || typeof GM_xmlhttpRequest !== 'function') { cb(); return; }
        const delays = typingDelays(chunks.length);
        const headers = { 'Accept': 'application/json,text/javascript,*/*' };
        if (phase === 'mobile') headers['user-agent'] = MOBILE_SEARCH_UA;
        let i = 0;
        let done = false;
        const finish = function () { if (done) return; done = true; clearTimeout(guard); cb(); };
        const guard = setTimeout(finish, 3200);
        const next = function () {
            if (done) return;
            if (i >= chunks.length) { setTimeout(finish, thinkingPause()); return; }
            const chunk = chunks[i];
            const wait = delays[i] || HUMAN_TYPE_GAP_MS;
            i += 1;
            const after = function () { if (done) return; setTimeout(next, wait); };
            try {
                GM_xmlhttpRequest({
                    method: 'GET', url: suggestUrl(chunk), timeout: 4000, headers: headers,
                    onload: after, onerror: after, ontimeout: after
                });
            } catch (e) { after(); }
        };
        next();
    }
    function humanAfterSearch(query, phase, body, cb) {
        let finished = false;
        const done = function () { if (finished) return; finished = true; clearTimeout(guard); cb(); };
        const guard = setTimeout(done, 7000);
        const headers = { 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' };
        if (phase === 'mobile') headers['user-agent'] = MOBILE_SEARCH_UA;
        if (typeof noteRelated === 'function') noteRelated(body);
        const read = readDelay(body);
        const afterRead = function () {
            const link = pickResultLink(body);
            const steps = [];
            if (shouldScroll()) steps.push(function (next) { humanGet(httpScrollUrl(query), phase, headers, function () { setTimeout(next, HUMAN_SCROLL_MS); }); });
            if (link && shouldOpenResult()) steps.push(function (next) { humanGet(link, phase, headers, function () { setTimeout(next, HUMAN_RESULT_MS + Math.round(Math.random() * 800)); }); });
            let i = 0;
            const next = function () {
                if (finished) return;
                if (i >= steps.length) { done(); return; }
                const step = steps[i];
                i += 1;
                step(next);
            };
            next();
        };
        setTimeout(afterRead, read);
    }
    function httpSearchStep(query, phase, cb) {
        let done = false;
        const finish = function (ok) { if (done) return; done = true; cb(ok); };
        const headers = { 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' };
        if (phase === 'mobile') headers['user-agent'] = MOBILE_SEARCH_UA;
        const run = function () {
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
                        if (typeof humanAfterSearch === 'function') {
                            humanAfterSearch(query, phase, body, function () { httpSearchCredit(query, ig, phase, finish); });
                            return;
                        }
                        httpSearchCredit(query, ig, phase, finish);
                    },
                    onerror: function () { finish(false); },
                    ontimeout: function () { finish(false); }
                });
            } catch (e) { finish(false); }
        };
        if (typeof humanType === 'function') humanType(query, phase, run);
        else run();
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
                try { journalNote('search', false, 0, 'http', 'timeout'); } catch (e) { /* optional */ }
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
    let agentTimer = null;
    let backTimer = null;
    let warmupTimer = null;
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

