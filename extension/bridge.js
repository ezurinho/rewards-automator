// Rewards Automator 3.10.0 - Edge extension content script (isolated world).
// Loads the saved store, asks the background to inject the shim and the
// userscript into this tab, and answers the popup: status, Start / Stop,
// Daily tasks and the menu commands.
(function () {
    'use strict';
    let asked = false;
    function ask() {
        if (asked) return;
        asked = true;
        try {
            chrome.runtime.sendMessage({ t: 'ra-inject', href: location.href }).catch(function () { /* background asleep */ });
        } catch (e) { /* extension reloaded */ }
    }
    try {
        chrome.storage.local.get(null, function (all) {
            globalThis.__RA_STORE__ = (all && typeof all === 'object') ? all : {};
            ask();
        });
    } catch (e) {
        globalThis.__RA_STORE__ = {};
        ask();
    }
    chrome.runtime.onMessage.addListener(function (msg, sender, send) {
        if (!msg || typeof msg !== 'object') return;
        if (msg.t === 'ra-status') {
            let st = null;
            try {
                const hook = globalThis.__RA_EXT_HOOK__;
                if (hook && typeof hook.status === 'function') st = hook.status();
            } catch (e) { st = null; }
            send({ ok: !!st, status: st, injected: !!globalThis.__RA_EXT_HOOK__, href: location.href });
            return true;
        }
        if (msg.t === 'ra-cmd') {
            let ok = false;
            try {
                const hook = globalThis.__RA_EXT_HOOK__;
                if (hook && typeof hook[msg.cmd] === 'function') { hook[msg.cmd](); ok = true; }
            } catch (e) { ok = false; }
            send({ ok: ok });
            return true;
        }
        if (msg.t === 'ra-menu-list') {
            send({ ok: true, list: (globalThis.__RA_MENU__ || []).slice() });
            return true;
        }
        if (msg.t === 'ra-menu-run') {
            let ok = false;
            try {
                const fn = globalThis.__RA_MENU_FNS__ && globalThis.__RA_MENU_FNS__[msg.id];
                if (typeof fn === 'function') { fn(); ok = true; }
            } catch (e) { ok = false; }
            send({ ok: ok });
            return true;
        }
    });
})();
