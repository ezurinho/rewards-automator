(function () {
    if (window.__RA_SHIM__) return;
    window.__RA_SHIM__ = true;
    var store = window.__RA_STORE__ || {};
    window.__RA_STORE__ = store;
    var seq = 0;
    var pending = {};
    function bridge(msg) {
        try {
            // 3.0.7: the app's own WebView2 window talks with postMessage.
            if (window.chrome && window.chrome.webview && typeof window.chrome.webview.postMessage === 'function') {
                window.chrome.webview.postMessage(JSON.stringify(msg));
                return;
            }
            if (typeof window.__raBridge === 'function') window.__raBridge(JSON.stringify(msg));
        } catch (e) { /* bridge off */ }
    }
    window.GM_getValue = function (key, def) {
        return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : def;
    };
    window.GM_setValue = function (key, value) {
        var v = typeof value === 'string' ? value : JSON.stringify(value);
        store[key] = v;
        bridge({ t: 'set', k: String(key), v: v });
    };
    window.GM_deleteValue = function (key) {
        delete store[key];
        bridge({ t: 'del', k: String(key) });
    };
    window.GM_registerMenuCommand = function (name, fn) {
        window.__RA_MENU__ = window.__RA_MENU__ || [];
        window.__RA_MENU__.push({ name: String(name), fn: fn });
        bridge({ t: 'menu', name: String(name) });
    };
    window.GM_notification = function (opts) {
        bridge({ t: 'notify', title: (opts && opts.title) || '', text: (opts && opts.text) || '' });
    };
    window.GM_openInTab = function (url, opts) {
        var id = 'tab' + (++seq);
        bridge({ t: 'open', id: id, url: String(url) });
        return {
            close: function () { bridge({ t: 'close', id: id }); }
        };
    };
    window.GM_xmlhttpRequest = function (details) {
        var d = details || {};
        var id = ++seq;
        pending[id] = d;
        var headers = {};
        var src = d.headers || {};
        for (var k in src) { if (Object.prototype.hasOwnProperty.call(src, k)) headers[k] = String(src[k]); }
        bridge({
            t: 'http',
            id: id,
            method: String(d.method || 'GET').toUpperCase(),
            url: String(d.url || ''),
            headers: headers,
            data: d.data == null ? null : String(d.data),
            timeout: Number(d.timeout) || 20000
        });
        return {
            abort: function () { delete pending[id]; }
        };
    };
    window.__raHttpResult = function (id, res) {
        var d = pending[id];
        if (!d) { bridge({ t: 'log', m: 'http result missing id ' + id }); return; }
        delete pending[id];
        try {
            if (res && res.error) {
                if (typeof d.onerror === 'function') d.onerror(res);
                else if (typeof d.ontimeout === 'function' && res.timeout) d.ontimeout(res);
            } else if (typeof d.onload === 'function') {
                d.onload(res);
            }
        } catch (e) { /* handler error */ }
    };
    window.__raStoreSet = function (key, value) { store[key] = value; };
    window.__raStoreDel = function (key) { delete store[key]; };
    window.__raMenuRun = function (index) {
        var list = window.__RA_MENU__ || [];
        var item = list[index];
        if (item && typeof item.fn === 'function') {
            try { item.fn(); } catch (e) { /* command error */ }
        }
    };
})();
