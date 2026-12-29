// Rewards Automator 3.47.0 - Edge extension background (MV3 service worker).
// Injects the userscript on Bing pages, runs the GM_xmlhttpRequest calls with
// the browser cookies, opens and closes the hidden work tabs, shows the
// notifications and checks GitHub for a newer release.
'use strict';

const VERSION = chrome.runtime.getManifest().version;
const RELEASE_API = 'https://api.github.com/repos/ezurinho/rewards-automator/releases/latest';
// 3.43.0: the fallback reads the latest release asset, not the moving main branch.
const RAW_SCRIPT = 'https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js';
const UPDATE_KEY = 'ra_update_v1';
const UPDATE_ALARM = 'ra-update-check';
const UA_RULE_ID = 9001;
const BLOCKED_RE = /^https:\/\/(rewards\.bing\.com|rewards\.microsoft\.com)\//i;
const injected = new Map();
const tabHandles = new Map();
const blockedNotified = new Map();
let uaQueue = Promise.resolve();
const SUSPEND_KEY = 'ra_suspended_v1';
const SUSPEND_RE = /account has been suspended|account (?:is|was) suspended|rewards account (?:has been |was )?suspended|suspended for violating/i;
let suspendedFlag = false;
let suspendCheckedAt = 0;
let suspendBusy = false;
const BADGE_ALARM = 'ra-badge';
const BADGE_COLOR = '#e9b04a';
const BADGE_PAUSED_COLOR = '#6f7787';
const BADGE_DONE_COLOR = '#5fd08a';
let updateNewer = false;
let badgeToday = null;
let badgePaused = false;
let badgeDone = false;
const MENU_ITEMS = [
    ['ra-start', 'Start', 'start'],
    ['ra-stop', 'Stop', 'stop'],
    ['ra-daily', 'Daily tasks', 'daily'],
    ['ra-pause-hour', 'Pause 1 hour', 'snooze'],
    ['ra-pause-tomorrow', 'Pause until tomorrow', 'tomorrow']
];
try {
    if (chrome.commands && chrome.commands.onCommand) {
        chrome.commands.onCommand.addListener(function (cmd) {
            const it = MENU_ITEMS.find(function (x) { return x[0] === cmd; });
            if (it) sendCommand(it[2]);
        });
    }
} catch (e) { /* ignore */ }

// 3.16.0: the icon shows today's points. The order is: suspended (!), update
// ready (1), today's points (amber, gray while auto is paused), empty.
function paintBadge() {
    try {
        if (suspendedFlag) {
            chrome.action.setBadgeText({ text: '!' });
            chrome.action.setBadgeBackgroundColor({ color: '#ef7b6b' });
            return;
        }
        if (updateNewer) {
            chrome.action.setBadgeText({ text: '1' });
            chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
            return;
        }
        if (badgeToday != null && badgeToday > 0) {
            chrome.action.setBadgeText({ text: String(Math.min(9999, Math.round(badgeToday))) });
            chrome.action.setBadgeBackgroundColor({ color: badgeDone ? BADGE_DONE_COLOR : (badgePaused ? BADGE_PAUSED_COLOR : BADGE_COLOR) });
            return;
        }
        chrome.action.setBadgeText({ text: '' });
    } catch (e) { /* ignore */ }
}
function setBadgeStatus(st) {
    if (!st || st.today == null) return;
    const n = Math.max(0, Math.floor(Number(st.today) || 0));
    badgeToday = n;
    badgePaused = !!(st.paused || st.autoPaused);
    badgeDone = n > 0 && st.planLeft === 0;
    paintBadge();
    const bits = ['today ' + n + ' pts'];
    if (st.dailySetDone != null && st.dailySetMax != null) bits.push('daily set ' + Number(st.dailySetDone) + '/' + Number(st.dailySetMax));
    if (st.streak != null) bits.push('streak ' + Number(st.streak) + ' days');
    if (badgeDone) bits.push('all done');
    try { chrome.action.setTitle({ title: 'Rewards Automator — ' + bits.join(' · ') }); } catch (e) { /* ignore */ }
}
function bingTabs() {
    return chrome.tabs.query({ url: ['https://www.bing.com/*', 'https://*.bing.com/*'] }).then(function (tabs) {
        return Array.isArray(tabs) ? tabs : [];
    }).catch(function () { return []; });
}
function tabStatus(tabId) {
    return new Promise(function (resolve) {
        try {
            chrome.tabs.sendMessage(tabId, { t: 'ra-status' }, function (res) {
                if (chrome.runtime.lastError) { resolve(null); return; }
                resolve(res && res.ok ? res.status : null);
            });
        } catch (e) { resolve(null); }
    });
}
function refreshBadge() {
    if (suspendedFlag) { paintBadge(); return Promise.resolve(false); }
    return bingTabs().then(function (tabs) {
        return Promise.all(tabs.map(function (t) { return tabStatus(t.id); }));
    }).then(function (all) {
        const st = (all || []).find(function (s) { return s && s.today != null; });
        if (st) setBadgeStatus(st);
        return !!st;
    }).catch(function () { return false; });
}
function sendCommand(cmd) {
    if (suspendedFlag) return Promise.resolve(false);
    return bingTabs().then(function (tabs) {
        return Promise.all(tabs.map(function (t) {
            return new Promise(function (resolve) {
                try { chrome.tabs.sendMessage(t.id, { t: 'ra-cmd', cmd: cmd }, function (res) { const err = chrome.runtime.lastError; resolve(err ? false : !!(res && res.ok)); }); } catch (e) { resolve(false); }
            });
        }));
    }).then(function (got) { return got.some(Boolean); }).catch(function () { return false; });
}
function installMenu() {
    try {
        chrome.contextMenus.removeAll(function () {
            MENU_ITEMS.forEach(function (it) {
                try { chrome.contextMenus.create({ id: it[0], title: it[1], contexts: ['action'] }); } catch (e) { /* ignore */ }
            });
        });
    } catch (e) { /* ignore */ }
}
try {
    if (chrome.contextMenus && chrome.contextMenus.onClicked) {
        chrome.contextMenus.onClicked.addListener(function (info) {
            const it = MENU_ITEMS.find(function (x) { return x[0] === (info && info.menuItemId); });
            if (it) sendCommand(it[2]);
        });
    }
} catch (e) { /* ignore */ }

// 3.0.9: Microsoft can suspend a Rewards account. The dashboard page says so.
// The extension reads that page with the account cookies, stops everything and
// keeps the banner on the popup and the icon.
function loadSuspended() {
    return chrome.storage.local.get([SUSPEND_KEY]).then(function (all) {
        const rec = all && all[SUSPEND_KEY];
        if (rec && rec.at) { suspendedFlag = true; return rec; }
        return null;
    }).catch(function () { return null; });
}
function noteSuspended(where) {
    if (suspendedFlag) return Promise.resolve(true);
    suspendedFlag = true;
    const rec = { at: Date.now(), where: String(where || 'page') };
    return chrome.storage.local.set({ [SUSPEND_KEY]: rec }).then(function () {
        try { chrome.action.setTitle({ title: 'Account suspended — automation stopped' }); } catch (e) { /* ignore */ }
        paintBadge();
        try {
            chrome.notifications.create('ra-suspended', {
                type: 'basic', iconUrl: 'icons/icon128.png',
                title: 'Rewards Automator',
                message: 'Account suspended — automation stopped.',
                priority: 2
            });
        } catch (e) { /* ignore */ }
        return rec;
    }).catch(function () { return rec; });
}
function checkSuspended(force) {
    const now = Date.now();
    if (suspendedFlag) return Promise.resolve(true);
    if (suspendBusy) return Promise.resolve(false);
    if (!force && now - suspendCheckedAt < 10 * 60000) return Promise.resolve(false);
    suspendCheckedAt = now;
    suspendBusy = true;
    return httpFetch({ url: 'https://rewards.bing.com/dashboard', method: 'GET', timeout: 20000 }).then(function (res) {
        suspendBusy = false;
        const text = res && res.responseText ? String(res.responseText) : '';
        if (text && SUSPEND_RE.test(text)) return noteSuspended('dashboard').then(function () { return true; });
        return false;
    }, function () { suspendBusy = false; return false; });
}

// 3.0.9: Edge blocks every extension on rewards.bing.com, so no script can run
// there. When the user opens that page, show a clear notice and say what to do.
function isBlockedUrl(url) { return BLOCKED_RE.test(String(url || '')); }
function noteBlockedTab(tabId, url) {
    if (typeof tabId !== 'number') return;
    if (suspendedFlag) {
        try { chrome.action.setTitle({ tabId: tabId, title: 'Account suspended — automation stopped' }); } catch (e) { /* ignore */ }
        return;
    }
    if (isBlockedUrl(url)) {
        checkSuspended(false);
        try { chrome.action.setTitle({ tabId: tabId, title: 'Edge blocks this page. Open bing.com' }); } catch (e) { /* ignore */ }
        if (blockedNotified.get(tabId) === url) return;
        blockedNotified.set(tabId, url);
        try {
            chrome.notifications.create('ra-blocked-' + Date.now(), {
                type: 'basic', iconUrl: 'icons/icon128.png',
                title: 'Rewards Automator',
                message: 'Edge blocks this page. Open bing.com to run the tasks.',
                silent: true
            });
        } catch (e) { /* ignore */ }
    } else {
        blockedNotified.delete(tabId);
        try { chrome.action.setTitle({ tabId: tabId, title: 'Rewards Automator' }); } catch (e) { /* ignore */ }
    }
}

function log() {
    try { console.log.apply(console, ['[ra]'].concat(Array.prototype.slice.call(arguments))); } catch (e) { /* ignore */ }
}

function compareVersions(a, b) {
    const pa = String(a || '').replace(/^v/i, '').split('.').map(function (x) { return parseInt(x, 10) || 0; });
    const pb = String(b || '').replace(/^v/i, '').split('.').map(function (x) { return parseInt(x, 10) || 0; });
    for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
        const d = (pa[i] || 0) - (pb[i] || 0);
        if (d !== 0) return d > 0 ? 1 : -1;
    }
    return 0;
}

function injectTab(tabId, href) {
    if (injected.get(tabId) === href) return Promise.resolve(false);
    injected.set(tabId, href);
    return chrome.scripting.executeScript({ target: { tabId: tabId, frameIds: [0] }, files: ['shim.js', 'rewards-automator.user.js'] })
        .then(function () { return true; })
        .catch(function (e) { injected.delete(tabId); log('inject failed', tabId, e && e.message); return false; });
}

function b64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(bin);
}

// 3.43.0: GitHub hosts stay open while the account is suspended (updates only).
function isGithubUrl(url) { return /^https:\/\/([a-z0-9-]+\.)?(github\.com|githubusercontent\.com)\//i.test(String(url || '')); }

function httpFetch(m) {
    const headers = Object.assign({}, m.headers || {});
    let ua = '';
    for (const k of Object.keys(headers)) {
        if (String(k).toLowerCase() === 'user-agent') { ua = String(headers[k] || ''); delete headers[k]; }
    }
    const run = function () {
        const ctrl = new AbortController();
        const timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { /* ignore */ } }, Math.max(1000, Number(m.timeout) || 20000));
        const method = String(m.method || 'GET').toUpperCase();
        const init = { method: method, credentials: 'include', redirect: 'follow', headers: headers, signal: ctrl.signal };
        if (m.data != null && method !== 'GET' && method !== 'HEAD') init.body = m.data;
        return fetch(m.url, init).then(function (r) {
            const out = { status: r.status, statusText: r.statusText || '', finalUrl: r.url || m.url, responseHeaders: '' };
            try {
                const hs = [];
                r.headers.forEach(function (v, k) { hs.push(k + ': ' + v); });
                out.responseHeaders = hs.join('\r\n');
            } catch (e) { /* ignore */ }
            if (m.responseType === 'arraybuffer') {
                return r.arrayBuffer().then(function (buf) { out.responseBase64 = b64(buf); return out; });
            }
            return r.text().then(function (t) { out.responseText = t; return out; });
        }).then(function (out) { clearTimeout(timer); return out; }, function (e) { clearTimeout(timer); return { error: String(e && e.message || e) }; });
    };
    if (!ua) return run();
    // A custom user agent (the mobile search pass): one request at a time with
    // a session rule that sets the header for the extension's own requests.
    const job = uaQueue.then(function () {
        return chrome.declarativeNetRequest.updateSessionRules({
            removeRuleIds: [UA_RULE_ID],
            addRules: [{
                id: UA_RULE_ID, priority: 1,
                action: { type: 'modifyHeaders', requestHeaders: [{ header: 'user-agent', operation: 'set', value: ua }] },
                condition: { urlFilter: '||bing.com/', resourceTypes: ['xmlhttprequest', 'other'], tabIds: [-1] }
            }]
        }).then(run).then(function (res) {
            return chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [UA_RULE_ID] }).then(function () { return res; }, function () { return res; });
        }, function () { return run(); });
    });
    uaQueue = job.catch(function () { /* keep the queue alive */ });
    return job;
}

function checkUpdate(manual) {
    const now = Date.now();
    const save = function (out) {
        return chrome.storage.local.set({ [UPDATE_KEY]: out }).then(function () {
            updateNewer = out.state === 'newer';
            paintBadge();
            return out;
        });
    };
    return fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
        .then(function (j) {
            const tag = String(j && j.tag_name || '').replace(/^v/i, '');
            const assets = Array.isArray(j && j.assets) ? j.assets : [];
            const zip = assets.find(function (a) { return /rewards-automator-extension-.*\.zip$/i.test(String(a && a.name || '')); });
            const state = tag && compareVersions(tag, VERSION) > 0 ? 'newer' : 'latest';
            return save({ state: state, latest: tag, url: String(j && j.html_url || ''), zip: zip ? String(zip.browser_download_url || '') : '', notes: String(j && j.body || '').slice(0, 800), at: now, manual: !!manual });
        })
        .catch(function () {
            return fetch(RAW_SCRIPT, { cache: 'no-store' })
                .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.text(); })
                .then(function (t) {
                    const m = t.match(/@version\s+([0-9][0-9.]*)/);
                    const tag = m ? m[1] : '';
                    const state = tag && compareVersions(tag, VERSION) > 0 ? 'newer' : 'latest';
                    return save({ state: state, latest: tag, url: 'https://github.com/ezurinho/rewards-automator/releases', zip: '', notes: '', at: now, manual: !!manual, via: 'raw' });
                })
                .catch(function (e) {
                    return save({ state: 'error', latest: '', url: '', zip: '', notes: '', at: now, manual: !!manual, error: String(e && e.message || e) });
                });
        });
}

chrome.runtime.onMessage.addListener(function (m, sender, send) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'ra-inject') {
        const tabId = sender.tab && sender.tab.id;
        if (typeof tabId !== 'number') { send({ ok: false }); return true; }
        injectTab(tabId, m.href || '').then(function (ok) { send({ ok: ok }); });
        return true;
    }
    if (m.t === 'ra-inject-bridge') {
        const tabId = Number(m.tabId);
        if (!tabId) { send({ ok: false }); return true; }
        chrome.scripting.executeScript({ target: { tabId: tabId, frameIds: [0] }, files: ['bridge.js'] })
            .then(function () { send({ ok: true }); })
            .catch(function (e) { send({ ok: false, error: String(e && e.message || e) }); });
        return true;
    }
    if (m.t === 'ra-http') {
        // 3.43.0: while the account is suspended, only GitHub (updates) may be reached.
        loadSuspended().then(function () {
            if (suspendedFlag && !isGithubUrl(m.url)) { send({ error: 'suspended' }); return; }
            return httpFetch(m).then(function (res) { send(res); });
        });
        return true;
    }
    if (m.t === 'ra-tab-open') {
        if (suspendedFlag && !isGithubUrl(m.url)) { send({ ok: false, error: 'suspended' }); return true; }
        chrome.tabs.create({ url: m.url, active: !!m.active }).then(function (tab) {
            if (tab && typeof tab.id === 'number') tabHandles.set(Number(m.id), tab.id);
            send({ ok: true });
        }).catch(function (e) { send({ ok: false, error: String(e && e.message || e) }); });
        return true;
    }
    if (m.t === 'ra-tab-close') {
        const tabId = tabHandles.get(Number(m.id));
        tabHandles.delete(Number(m.id));
        if (typeof tabId === 'number') {
            chrome.tabs.remove(tabId).then(function () { send({ ok: true }); }, function () { send({ ok: false }); });
        } else send({ ok: false });
        return true;
    }
    if (m.t === 'ra-notify') {
        try {
            chrome.notifications.create('ra-' + Date.now(), {
                type: 'basic', iconUrl: 'icons/icon128.png',
                title: String(m.title || 'Rewards Automator'), message: String(m.text || ''), silent: true
            });
        } catch (e) { /* ignore */ }
        send({ ok: true });
        return true;
    }
    if (m.t === 'ra-update-check') {
        checkUpdate(true).then(function (out) { send(out); });
        return true;
    }
    if (m.t === 'ra-open-update') {
        chrome.tabs.create({ url: chrome.runtime.getURL('update.html') }).then(function () { send({ ok: true }); }, function (e) { send({ ok: false, error: String(e && e.message || e) }); });
        return true;
    }
    if (m.t === 'ra-suspend-check') {
        checkSuspended(!!m.force).then(function (hit) {
            return loadSuspended().then(function (rec) { send({ suspended: !!(hit || rec), rec: rec || null }); });
        });
        return true;
    }
    if (m.t === 'ra-badge') {
        if (m.status && typeof m.status === 'object') setBadgeStatus(m.status);
        send({ ok: true });
        return true;
    }
    if (m.t === 'ra-version') {
        send({ version: VERSION });
        return true;
    }
});

chrome.tabs.onRemoved.addListener(function (tabId) {
    injected.delete(tabId);
    blockedNotified.delete(tabId);
    for (const [k, v] of tabHandles) { if (v === tabId) tabHandles.delete(k); }
});
chrome.tabs.onUpdated.addListener(function (tabId, info, tab) {
    if (info && info.status === 'loading') injected.delete(tabId);
    const url = (tab && tab.url) || (info && info.url) || '';
    if (url) noteBlockedTab(tabId, url);
    if (info && info.status === 'complete' && /^https:\/\/([a-z0-9-]+\.)?bing\.com\//i.test(String(url))) refreshBadge();
});
chrome.tabs.onActivated.addListener(function (activeInfo) {
    if (!activeInfo || typeof activeInfo.tabId !== 'number') return;
    chrome.tabs.get(activeInfo.tabId).then(function (tab) { if (tab && tab.url) noteBlockedTab(activeInfo.tabId, tab.url); }).catch(function () { /* ignore */ });
});

chrome.runtime.onInstalled.addListener(function (details) {
    try { chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: 360 }); } catch (e) { /* ignore */ }
    try { chrome.alarms.create(BADGE_ALARM, { periodInMinutes: 5 }); } catch (e) { /* ignore */ }
    installMenu();
    checkUpdate(false);
    refreshBadge();
    loadSuspended().then(function () { return checkSuspended(false); });
    if (details && details.reason === 'install') {
        try { chrome.tabs.create({ url: 'https://www.bing.com/' }); } catch (e) { /* ignore */ }
    }
});
chrome.runtime.onStartup.addListener(function () {
    try { chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: 360 }); } catch (e) { /* ignore */ }
    try { chrome.alarms.create(BADGE_ALARM, { periodInMinutes: 5 }); } catch (e) { /* ignore */ }
    installMenu();
    checkUpdate(false);
    refreshBadge();
    loadSuspended().then(function () { return checkSuspended(false); });
});
chrome.alarms.onAlarm.addListener(function (alarm) {
    if (alarm && alarm.name === UPDATE_ALARM) { checkUpdate(false); checkSuspended(false); }
    if (alarm && alarm.name === BADGE_ALARM) refreshBadge();
});
