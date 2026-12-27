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
    // 3.14.0: a test notification: checks the browser allows them.
    function testNotify() {
        if (typeof GM_notification !== 'function') { flashStatus('Notifications not available'); return false; }
        try {
            GM_notification({ title: 'Rewards Automator', text: 'Test notification: this is how a run note looks.', timeout: 6000, silent: true });
            flashStatus('Test notification sent');
            return true;
        } catch (e) { flashStatus('Notifications not available'); return false; }
    }

