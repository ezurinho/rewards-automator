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
        if (typeof suspendedNow === 'function' && suspendedNow()) { cb(false); return; }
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
