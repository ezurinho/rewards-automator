// Rewards Automator 3.25.0 - Edge extension GM_* shim (isolated world).
// Runs right before the userscript in the same tab. GM_getValue is synchronous
// from the store the bridge loaded; GM_setValue saves to chrome.storage.local;
// GM_xmlhttpRequest, GM_openInTab and GM_notification go through the background.
(function () {
    'use strict';
    const store = (typeof globalThis.__RA_STORE__ === 'object' && globalThis.__RA_STORE__) ? globalThis.__RA_STORE__ : (globalThis.__RA_STORE__ = {});
    globalThis.__RA_EXT__ = '3.25.0';
    // 3.16.0: the userscript sends today's points for the icon.
    globalThis.__RA_EXT_BADGE__ = function (st) {
        try { chrome.runtime.sendMessage({ t: 'ra-badge', status: st }).catch(function () { /* ignore */ }); } catch (e) { /* ignore */ }
    };
    // 3.0.9: the panel's update button opens the extension update page.
    globalThis.__RA_EXT_OPEN_UPDATE__ = function () {
        try { chrome.runtime.sendMessage({ t: 'ra-open-update' }).catch(function () { /* ignore */ }); } catch (e) { /* ignore */ }
    };

    function GM_getValue(key, def) {
        if (Object.prototype.hasOwnProperty.call(store, key)) {
            const v = store[key];
            return v === undefined ? def : v;
        }
        return def;
    }
    function GM_setValue(key, value) {
        store[key] = value;
        try { chrome.storage.local.set({ [key]: value }); } catch (e) { /* storage off */ }
    }
    function GM_deleteValue(key) {
        delete store[key];
        try { chrome.storage.local.remove(key); } catch (e) { /* storage off */ }
    }
    try {
        chrome.storage.onChanged.addListener(function (changes, area) {
            if (area !== 'local') return;
            for (const k of Object.keys(changes)) {
                if (changes[k].newValue === undefined) delete store[k];
                else store[k] = changes[k].newValue;
            }
        });
    } catch (e) { /* no storage events */ }

    let httpSeq = 0;
    const httpPending = {};
    function GM_xmlhttpRequest(details) {
        const d = details || {};
        const id = ++httpSeq;
        httpPending[id] = d;
        const done = function (res) {
            const cb = httpPending[id];
            delete httpPending[id];
            if (!cb) return;
            if (!res || res.error) {
                if (typeof cb.onerror === 'function') { try { cb.onerror({ error: (res && res.error) || 'network error' }); } catch (e) { /* ignore */ } }
                return;
            }
            const out = {
                status: res.status,
                statusText: res.statusText || '',
                responseText: res.responseText || '',
                responseHeaders: res.responseHeaders || '',
                finalUrl: res.finalUrl || d.url
            };
            if (d.responseType === 'arraybuffer') {
                try {
                    const bin = atob(res.responseBase64 || '');
                    const buf = new Uint8Array(bin.length);
                    for (let i = 0; i < bin.length; i += 1) buf[i] = bin.charCodeAt(i);
                    out.response = buf.buffer;
                } catch (e) { out.response = new ArrayBuffer(0); }
            }
            if (typeof cb.onload === 'function') { try { cb.onload(out); } catch (e) { /* ignore */ } }
        };
        try {
            chrome.runtime.sendMessage({
                t: 'ra-http', id: id, method: d.method || 'GET', url: d.url,
                headers: d.headers || {}, data: d.data, timeout: d.timeout || 20000,
                responseType: d.responseType || 'text'
            }).then(done).catch(function (e) { done({ error: String(e && e.message || e) }); });
        } catch (e) {
            done({ error: String(e && e.message || e) });
        }
    }

    let tabSeq = 0;
    function GM_openInTab(url, opts) {
        const id = ++tabSeq;
        try {
            chrome.runtime.sendMessage({ t: 'ra-tab-open', id: id, url: String(url || ''), active: !!(opts && opts.active) }).catch(function () { /* ignore */ });
        } catch (e) { /* ignore */ }
        return {
            close: function () {
                try { chrome.runtime.sendMessage({ t: 'ra-tab-close', id: id }).catch(function () { /* ignore */ }); } catch (e) { /* ignore */ }
            }
        };
    }

    function GM_notification(details) {
        const d = details || {};
        try {
            chrome.runtime.sendMessage({ t: 'ra-notify', title: String(d.title || 'Rewards Automator'), text: String(d.text || ''), timeout: Number(d.timeout) || 6000 }).catch(function () { /* ignore */ });
        } catch (e) { /* ignore */ }
    }

    const menu = [];
    const menuFns = {};
    function GM_registerMenuCommand(name, fn) {
        const id = menu.length + 1;
        menu.push({ id: id, name: String(name || '') });
        if (typeof fn === 'function') menuFns[id] = fn;
        globalThis.__RA_MENU__ = menu;
        globalThis.__RA_MENU_FNS__ = menuFns;
    }

    globalThis.GM_getValue = GM_getValue;
    globalThis.GM_setValue = GM_setValue;
    globalThis.GM_deleteValue = GM_deleteValue;
    globalThis.GM_xmlhttpRequest = GM_xmlhttpRequest;
    globalThis.GM_openInTab = GM_openInTab;
    globalThis.GM_notification = GM_notification;
    globalThis.GM_registerMenuCommand = GM_registerMenuCommand;
})();
