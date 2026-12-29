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
        flame: 'M12 2c.6 3 2.9 4.6 4.3 6.6 1 1.4 1.7 3 1.7 4.9A6 6 0 0 1 12 19.5a6 6 0 0 1-6-6c0-1.9.7-3.5 1.7-4.9C9.1 6.6 11.4 5 12 2zm0 2.9c-.9 1.7-2.2 2.9-3.1 4.2-.7 1-1.1 2-1.1 3.2a4.2 4.2 0 0 0 8.4 0c0-1.2-.4-2.2-1.1-3.2-.9-1.3-2.2-2.5-3.1-4.2z',
        leaf: 'M5 21c0-8 5-14 14-16-1 9-6 14-14 16zm2-2c4-1 7-4 9-9-4 1-7 4-9 9z',
        heart: 'M12 21s-7.5-4.6-9.7-9.2C.7 8.4 2.6 5 6 5c2 0 3.4 1 4.5 2.4L12 9l1.5-1.6C14.6 6 16 5 18 5c3.4 0 5.3 3.4 3.7 6.8C19.5 16.4 12 21 12 21z',
        chart: 'M3 13h4v8H3v-8zm7-6h4v14h-4V7zm7-4h4v18h-4V3z'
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
        '.weekline[hidden],.valueline[hidden],.paceline[hidden]{display:none}',
        '.paceline{display:flex;width:fit-content;max-width:calc(100% - 28px);align-items:center;margin:6px 14px 0;font-size:11px;font-weight:700;color:var(--dim);line-height:1.35;text-wrap:pretty}',
        '.card[data-ui="advanced"] .paceline{display:none}',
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
        '.card[data-ui="simple"] .goal{margin-top:2px}',
        '.card[data-ui="simple"] .todayplan{margin-top:6px}',
        '.card[data-ui="simple"] .foot{margin-top:2px;padding-top:2px}',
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
        '.card[data-ui="simple"] .head{padding:7px 10px 6px 12px;gap:8px}',
        '.card[data-ui="simple"] .mark{width:36px;height:36px;border-radius:12px}',
        '.card[data-ui="simple"] .meter{padding:5px 14px 0}',
        '.card[data-ui="simple"] .hero{padding:6px;gap:11px;border-radius:18px}',
        '.card[data-ui="simple"] .ringwrap,.card[data-ui="simple"] .ring{width:78px;height:78px}',
        '.card[data-ui="simple"] .meter-num{font-size:25px}',
        '.card[data-ui="simple"] .cta{margin-top:4px;padding:6px 14px;border-radius:13px;font-size:14px}',
        '.card[data-ui="simple"] .status{margin-top:3px;padding:3px 11px 3px 29px;border-radius:12px}',
        '.card[data-ui="simple"] .status::before{left:11px;top:9px}',
        '.card[data-ui="simple"] .simplestat,.card[data-ui="simple"] .leftstat{margin-top:3px;padding:2px 10px}',
        '.card[data-ui="simple"] .weekline{margin-top:3px;padding:4px 10px;gap:1px;border-radius:14px}',
        '.card[data-ui="simple"] .weekline .csvexport{margin-top:4px;padding:2px 8px}',
        '.card[data-ui="simple"] .valueline{margin-top:3px}',
        '.card[data-ui="simple"] .lastact{margin-top:2px}',
        '.card[data-ui="simple"] .goal{margin-top:2px}',
        '.card[data-ui="simple"] .goal-rail{margin:4px 0 3px}',
        '.card[data-ui="simple"] .goal-main{font-size:15px}',
        '.card[data-ui="simple"] .goal-forecast{margin-top:2px}',
        '.card[data-ui="simple"] .todayplan{margin-top:3px;padding:4px 10px;gap:3px;border-radius:14px}',
        '.card[data-ui="simple"] .tp-item{padding:0 8px}',
        '.card[data-ui="simple"] .tp-goal{padding-top:4px}',
        '.card[data-ui="simple"] .reportcard{margin-top:3px;padding:5px 11px;gap:3px;border-radius:14px}',
        '.card[data-ui="simple"] .rc-stat{padding:3px 8px}',
        '.card[data-ui="simple"] .rc-val{font-size:15px}',
        '.card[data-ui="simple"] .rc-item{padding:1px 8px}',
        '.card[data-ui="simple"] .weekcard{margin-top:5px;padding:6px 11px;border-radius:14px}',
        '.card[data-ui="simple"] .weekcard .rc-stat{padding:3px 8px}',
        '.card[data-ui="simple"] .weekcard .rc-val{font-size:13px}',
        '.card[data-ui="simple"] .foot{margin-top:2px;padding-top:2px}',
        '.card[data-ui="simple"] .whatsnew{margin-top:3px;padding:4px 8px 4px 9px;border-radius:13px}',
        '.card[data-ui="simple"] .wn-spark{width:18px;height:18px}',
        '.card[data-ui="simple"] .wn-text{font-size:10.5px;line-height:1.35}',
        '.card[data-ui="simple"] .wn-close{padding:2px 7px;font-size:10px}',
        // 3.4.0: the forecast card stays compact so Simple still fits 1440x900.
        '.card[data-ui="simple"] .forecastcard{margin-top:3px;padding:4px 10px 3px;border-radius:13px}',
        '.card[data-ui="simple"] .fc-bars{height:16px}',
        '.card[data-ui="simple"] .fc-line{margin-top:2px}',
        // 3.44.0: the projection line and the streak alert stay compact so Simple still fits 1440x900.
        '.card[data-ui="simple"]{padding-bottom:6px}',
        '.card[data-ui="simple"] .fc-head{margin-bottom:3px}',
        '.card[data-ui="simple"] .fc-line{margin-top:1px}',
        '.card[data-ui="simple"] .fc-proj{margin-top:2px;font-size:10px;line-height:1.25}',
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
        // 3.1.0: the AI agent card. Theme tokens only.
        '.agentcard{margin:8px 14px 0;padding:9px 10px 8px;border-radius:14px;border:1px solid color-mix(in srgb,var(--brass) 30%,var(--line));background:linear-gradient(160deg,color-mix(in srgb,var(--brass) 8%,var(--panel)) 0%,var(--panel) 62%)}',
        '.agentcard[hidden]{display:none}',
        '.card[data-ui="simple"] .agentcard{display:none}',
        '.ag-head{display:flex;align-items:center;gap:6px;margin-bottom:5px}',
        '.ag-title{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--brass)}',
        '.ag-round{font:700 10px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim);margin-left:auto}',
        '.ag-run{font-size:10.5px;font-weight:700;color:var(--brass);background:transparent;border:1px solid color-mix(in srgb,var(--brass) 40%,var(--line));border-radius:8px;padding:2px 7px;cursor:pointer}',
        '.ag-run:hover{background:color-mix(in srgb,var(--brass) 14%,transparent)}',
        '.ag-learned{font-size:11.5px;line-height:1.4;color:var(--ink);margin-bottom:5px}',
        '.ag-list{display:flex;flex-direction:column;gap:3px}',
        '.ag-list[hidden]{display:none}',
        '.ag-row{display:flex;align-items:center;gap:6px;font-size:11px;line-height:1.3}',
        '.ag-row-title{flex:1;min-width:0;color:var(--dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.ag-chip{font-size:9.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;padding:1px 5px;border-radius:6px;border:1px solid var(--line);color:var(--dim)}',
        '.ag-row[data-result="entered"] .ag-chip{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 45%,var(--line))}',
        '.ag-row[data-result="learned"] .ag-chip{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 45%,var(--line))}',
        '.ag-result{margin-top:5px;font:700 10.5px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim)}',
        '.ag-insight{font-size:11px;line-height:1.4;color:var(--dim);margin:-2px 0 5px}',
        '.ag-insight[hidden]{display:none}',
        // 3.48.0: the repo agent line: a light paper strip on the dark card.
        '.repoline{margin:8px 14px 0;padding:7px 10px;border-radius:9px;border:1px solid var(--brass);border-left:4px solid var(--brass);background:var(--ink);color:var(--brass-ink);font:700 10.5px/1.35 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.01em;overflow-wrap:anywhere}',
        '.card[data-ui="simple"] .repoline{display:block}',
        '.appealcard{margin:8px 14px 0;padding:11px 12px 10px;border-radius:14px;border:1px solid color-mix(in srgb,var(--brass) 34%,var(--line));background:linear-gradient(160deg,color-mix(in srgb,var(--brass) 9%,var(--panel)) 0%,var(--panel) 60%)}',
        '.appealcard[hidden]{display:none}',
        '.ap-head{display:flex;align-items:center;gap:8px;margin-bottom:6px}',
        '.ap-title{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--brass)}',
        '.ap-copy{font-size:10.5px;font-weight:700;color:var(--brass);background:transparent;border:1px solid color-mix(in srgb,var(--brass) 40%,var(--line));border-radius:8px;padding:2px 8px;cursor:pointer}',
        '.ap-copy:hover{background:color-mix(in srgb,var(--brass) 14%,transparent)}',
        '.ap-say{font-size:10.5px;font-weight:700;color:var(--ok);margin-left:auto}',
        '.ap-steps{margin:0 0 7px;padding-left:18px;display:flex;flex-direction:column;gap:2px}',
        '.ap-steps li{font-size:11.5px;line-height:1.4;color:var(--ink)}',
        '.ap-text{margin:0;padding:8px 9px;border-radius:10px;border:1px solid var(--line);background:color-mix(in srgb,var(--bg) 70%,var(--panel));color:var(--dim);font:500 10.5px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;white-space:pre-wrap;word-break:break-word;max-height:150px;overflow:auto}',
        '.ap-link{display:inline-block;margin-top:7px;font-size:11.5px;font-weight:700;color:var(--brass);text-decoration:none}',
        '.ap-link:hover{text-decoration:underline}',
        '.restorecard{margin:8px 14px 0;padding:10px 12px 9px;border-radius:14px;border:1px solid color-mix(in srgb,var(--warn) 38%,var(--line));background:linear-gradient(160deg,color-mix(in srgb,var(--warn) 9%,var(--panel)) 0%,var(--panel) 62%)}',
        '.restorecard[hidden]{display:none}',
        '.sr-head{display:flex;align-items:center;gap:8px;margin-bottom:5px}',
        '.sr-title{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--warn)}',
        '.sr-close{margin-left:auto;font-size:10.5px;font-weight:700;color:var(--dim);background:transparent;border:1px solid var(--line);border-radius:8px;padding:2px 8px;cursor:pointer}',
        '.sr-close:hover{color:var(--ink);border-color:var(--dim)}',
        '.sr-line{font-size:11.5px;line-height:1.4;color:var(--ink);margin-bottom:6px}',
        '.sr-steps{margin:0 0 6px;padding-left:18px;display:flex;flex-direction:column;gap:2px}',
        '.sr-steps li{font-size:11.5px;line-height:1.4;color:var(--dim)}',
        '.sr-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
        '.sr-copy{font-size:11px;font-weight:700;color:var(--brass);background:transparent;border:1px solid color-mix(in srgb,var(--brass) 45%,var(--line));border-radius:8px;padding:3px 8px;cursor:pointer}',
        '.sr-copy:hover{border-color:var(--brass)}',
        '.sr-say{font-size:10.5px;font-weight:700;color:var(--brass)}',
        '.sr-link{display:inline-block;font-size:11.5px;font-weight:700;color:var(--brass);text-decoration:none}',
        '.sr-link:hover{text-decoration:underline}',
        '.card[data-ui="simple"] .whatsnew{margin-top:4px;padding:3px 8px 3px 9px}',
        '.susp-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
        '.susp-back{font-size:10.5px;font-weight:800;color:var(--brass-ink);background:var(--brass);border:1px solid var(--brass);border-radius:8px;padding:3px 9px;cursor:pointer}',
        '.susp-back:hover{background:color-mix(in srgb,var(--brass) 85%,var(--ink))}',
        '.susp-back:focus-visible,.wu-end:focus-visible{outline:2px solid var(--brass);outline-offset:2px}',
        '.warmupcard{margin:8px 14px 0;padding:9px 10px 8px;border-radius:14px;border:1px solid color-mix(in srgb,var(--ok) 34%,var(--line));background:linear-gradient(160deg,color-mix(in srgb,var(--ok) 9%,var(--panel)) 0%,var(--panel) 62%)}',
        '.warmupcard[hidden]{display:none}',
        '.wu-head{display:flex;align-items:center;gap:6px;margin-bottom:4px}',
        '.wu-ico{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:6px;background:color-mix(in srgb,var(--ok) 18%,transparent);color:var(--ok)}',
        '.wu-title{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--ok)}',
        '.wu-day{font:700 10.5px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink)}',
        '.wu-end{margin-left:auto;font-size:10px;font-weight:700;color:var(--dim);background:transparent;border:1px solid var(--line);border-radius:8px;padding:2px 7px;cursor:pointer}',
        '.wu-end:hover{color:var(--ink);border-color:var(--dim)}',
        '.wu-line{font-size:11px;line-height:1.4;color:var(--dim)}',
        '.wu-rail{height:4px;margin:6px 0 5px;border-radius:999px;background:var(--line);overflow:hidden}',
        '.wu-fill{display:block;height:100%;width:0;border-radius:999px;background:linear-gradient(90deg,color-mix(in srgb,var(--ok) 70%,var(--brass)) 0%,var(--ok) 100%);transition:width .3s ease}',
        '.wu-days{display:flex;gap:5px}',
        '.wu-pip{flex:1;text-align:center;font-size:9.5px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--dim);border:1px solid var(--line);border-radius:7px;padding:2px 0}',
        '.wu-pip.done{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 40%,var(--line))}',
        '.wu-pip.on{color:var(--brass-ink);background:var(--ok);border-color:var(--ok)}',
        '.healthcard{margin:8px 14px 0;padding:9px 10px 8px;border-radius:14px;border:1px solid color-mix(in srgb,var(--brass) 30%,var(--line));background:linear-gradient(160deg,color-mix(in srgb,var(--brass) 8%,var(--panel)) 0%,var(--panel) 62%)}',
        '.healthcard[hidden]{display:none}',
        '.card[data-ui="simple"] .healthcard{display:none}',
        '.hl-head{display:flex;align-items:center;gap:6px;margin-bottom:5px}',
        '.hl-title{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--brass)}',
        '.hl-level{margin-left:auto;font-size:10px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--ok)}',
        '.hl-level[data-level="ok"]{color:var(--brass)}',
        '.hl-level[data-level="warn"]{color:var(--warn)}',
        '.hl-level[data-level="bad"]{color:var(--bad)}',
        '.hl-top{display:flex;align-items:center;gap:9px}',
        '.hl-num{display:inline-flex;align-items:baseline;gap:2px;min-width:62px}',
        '.hl-score{font-size:24px;font-weight:800;line-height:1;color:var(--ink);letter-spacing:-.5px}',
        '.hl-of{font-size:10.5px;font-weight:700;color:var(--dim)}',
        '.hl-bar{flex:1;height:6px;border-radius:999px;background:var(--line);overflow:hidden}',
        '.hl-fill{display:block;height:100%;width:0;border-radius:999px;background:var(--ok);transition:width .3s ease}',
        '.healthcard[data-level="ok"] .hl-fill{background:var(--brass)}',
        '.healthcard[data-level="warn"] .hl-fill{background:var(--warn)}',
        '.healthcard[data-level="bad"] .hl-fill{background:var(--bad)}',
        '.hl-parts{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-top:7px}',
        '.hl-part{display:flex;flex-direction:column;gap:3px;padding:4px 5px;border-radius:8px;border:1px solid var(--line);background:color-mix(in srgb,var(--bg) 45%,transparent)}',
        '.hl-part[data-low="true"]{border-color:color-mix(in srgb,var(--warn) 45%,var(--line))}',
        '.hl-part-k{font-size:9px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--dim)}',
        '.hl-part-bar{height:3px;border-radius:999px;background:var(--line);overflow:hidden}',
        '.hl-part-fill{display:block;height:100%;width:0;border-radius:999px;background:var(--ok)}',
        '.hl-part[data-low="true"] .hl-part-fill{background:var(--warn)}',
        '.hl-part-val{font:700 10.5px/1 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink)}',
        '.hl-warn{margin-top:6px;padding:5px 7px;border-radius:8px;border:1px solid color-mix(in srgb,var(--bad) 45%,var(--line));background:color-mix(in srgb,var(--bad) 12%,transparent);font-size:11px;font-weight:700;line-height:1.35;color:var(--bad)}',
        '.hl-warn[hidden]{display:none}',
        '.hl-tips{margin-top:5px;font-size:10.5px;line-height:1.4;color:var(--dim)}',
        '.forecastcard{margin:8px 14px 0;padding:9px 10px 8px;border-radius:14px;border:1px solid color-mix(in srgb,var(--brass) 26%,var(--line));background:linear-gradient(160deg,color-mix(in srgb,var(--brass) 7%,var(--panel)) 0%,var(--panel) 62%)}',
        '.forecastcard[hidden]{display:none}',
        '.card[data-ui="advanced"] .forecastcard{display:none}',
        '.fc-head{display:flex;align-items:center;gap:6px;margin-bottom:6px}',
        '.fc-ico{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:6px;background:color-mix(in srgb,var(--brass) 18%,transparent);color:var(--brass)}',
        '.fc-title{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--brass)}',
        '.fc-avg{margin-left:auto;font:700 10.5px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink)}',
        '.fc-bars{display:flex;align-items:flex-end;gap:3px;height:34px}',
        '.fc-bar{flex:1;display:flex;align-items:flex-end;height:100%;border-radius:4px;background:color-mix(in srgb,var(--line) 55%,transparent);overflow:hidden}',
        '.fc-bar i{display:block;width:100%;border-radius:4px;background:color-mix(in srgb,var(--brass) 55%,var(--line))}',
        '.fc-bar.hit i{background:var(--brass)}',
        '.fc-bar.now{outline:1px solid color-mix(in srgb,var(--brass) 60%,transparent);outline-offset:1px}',
        '.fc-line{margin-top:6px;font-size:11px;font-weight:700;line-height:1.35;color:var(--dim);text-wrap:pretty;overflow-wrap:anywhere}',
        '.fc-line b{color:var(--ink);font-weight:800}',
        '.fc-line .fc-date{color:var(--brass)}',
        '.fc-line .fc-ready{color:var(--ok);font-weight:800}',
        '.fc-proj{margin-top:4px;font:700 10.5px/1.35 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--brass);text-wrap:pretty;overflow-wrap:anywhere}',
        '.fc-proj[hidden]{display:none}',
        '.quickpill{flex:0 0 auto;display:inline-flex;align-items:center;font:800 10px/1 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.06em;padding:3px 6px;border-radius:999px;border:1px solid color-mix(in srgb,var(--brass) 50%,transparent);color:var(--brass);background:color-mix(in srgb,var(--brass) 12%,transparent)}',
        '.quickpill[hidden]{display:none}',
        '.streakalert{display:flex;width:fit-content;max-width:calc(100% - 28px);align-items:center;margin:6px 14px 0;padding:5px 9px;border-radius:11px;border:1px solid color-mix(in srgb,var(--warn) 45%,var(--line));background:color-mix(in srgb,var(--warn) 9%,var(--panel));font-size:11px;font-weight:700;color:var(--ink);line-height:1.35;text-wrap:pretty}',
        '.streakalert[hidden]{display:none}',
        '.streakalert[data-level="off"]{border-color:color-mix(in srgb,var(--brass) 45%,var(--line));background:color-mix(in srgb,var(--brass) 9%,var(--panel))}',
        '.sourcecard{margin:8px 14px 0;padding:9px 11px 8px;border-radius:16px;border:1px solid color-mix(in srgb,var(--brass) 24%,var(--line));background:linear-gradient(160deg,color-mix(in srgb,var(--brass) 6%,var(--panel2)) 0%,color-mix(in srgb,var(--panel2) 55%,transparent) 62%);display:flex;flex-direction:column;gap:6px}',
        '.sourcecard[hidden]{display:none}',
        '.card[data-ui="simple"] .sourcecard{display:none}',
        '.src-head{display:flex;align-items:center;gap:6px}',
        '.src-ico{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:6px;background:color-mix(in srgb,var(--brass) 18%,transparent);color:var(--brass)}',
        '.src-title{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--brass)}',
        '.src-sum{margin-left:auto;font:700 10.5px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink)}',
        '.src-list{display:flex;flex-direction:column;gap:4px}',
        '.src-row{display:flex;align-items:center;gap:7px;font-size:11px;font-weight:700;color:var(--ink)}',
        '.src-label{flex:0 0 92px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '.src-bar{flex:1 1 auto;height:7px;border-radius:4px;background:color-mix(in srgb,var(--line) 55%,transparent);overflow:hidden}',
        '.src-fill{display:block;height:100%;border-radius:4px;background:var(--brass)}',
        '.src-pts{flex:0 0 auto;font:800 10.5px/1 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--brass);font-variant-numeric:tabular-nums}',
        '.src-foot{font-size:10.5px;font-weight:700;color:var(--dim)}',
        '.src-footrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
        '.src-copy{font-size:11px;font-weight:700;color:var(--brass);background:transparent;border:1px solid color-mix(in srgb,var(--brass) 45%,var(--line));border-radius:8px;padding:3px 8px;cursor:pointer}',
        '.src-copy:hover{border-color:var(--brass)}',
        '.src-say{font-size:10.5px;font-weight:700;color:var(--brass)}',
        '.hforecast{margin-top:6px;padding:5px 7px;border-radius:8px;border:1px solid color-mix(in srgb,var(--brass) 30%,var(--line));background:color-mix(in srgb,var(--brass) 8%,transparent);font-size:11px;font-weight:700;line-height:1.35;color:var(--ink)}',
        '.guard-cta{margin-top:6px;font-size:10.5px;font-weight:800;color:var(--brass-ink);background:var(--brass);border:1px solid var(--brass);border-radius:8px;padding:3px 9px;cursor:pointer}',
        '.guard-cta:hover{background:color-mix(in srgb,var(--brass) 85%,var(--ink))}',
        '.guard-cta:focus-visible{outline:2px solid var(--brass);outline-offset:2px}',
        // ---- 3.5.0 weekly report card -----------------------------------------
        // Simple and Advanced: this week vs last week, the best day, the streak
        // and the goal tracker. The old week line and week card stay in the DOM
        // but Simple hides them (the weekly report card replaces them).
        '.weekrecap{margin:8px 14px 0;padding:9px 11px 8px;border-radius:16px;border:1px solid color-mix(in srgb,var(--brass) 28%,var(--line));background:linear-gradient(160deg,color-mix(in srgb,var(--brass) 8%,var(--panel2)) 0%,color-mix(in srgb,var(--panel2) 55%,transparent) 62%);display:flex;flex-direction:column;gap:6px}',
        '.weekrecap[hidden]{display:none}',
        '.wr-head{display:flex;align-items:center;gap:7px;min-width:0}',
        '.wr-title{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--brass);white-space:nowrap}',
        '.wr-range{font:700 10px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim);white-space:nowrap}',
        '.wr-delta{margin-left:auto;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;border:1px solid var(--line);color:var(--dim);background:color-mix(in srgb,var(--bg) 40%,transparent);white-space:nowrap}',
        '.wr-delta[data-kind="up"]{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 45%,var(--line));background:color-mix(in srgb,var(--ok) 10%,transparent)}',
        '.wr-delta[data-kind="down"]{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 45%,var(--line));background:color-mix(in srgb,var(--warn) 10%,transparent)}',
        '.wr-delta[data-kind="first"]{color:var(--brass);border-color:color-mix(in srgb,var(--brass) 45%,var(--line));background:color-mix(in srgb,var(--brass) 10%,transparent)}',
        '.wr-stats{display:flex;gap:6px}',
        '.wr-stat{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:1px;padding:3px 6px;border-radius:10px;border:1px solid var(--line-soft);background:color-mix(in srgb,var(--bg) 38%,transparent)}',
        '.wr-val{font:800 12.5px/1.15 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}',
        '.wr-val.pts{color:var(--ok)}',
        '.wr-val.prev{color:var(--dim)}',
        '.wr-val.best{color:var(--brass)}',
        '.wr-val.streak[data-risk="true"]{color:var(--warn)}',
        '.wr-label{font-size:8px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;color:var(--dim);line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        // 3.6.0: the points as money: month, week and total in dollars, plus the rate used.
        '.wr-money{display:flex;align-items:center;gap:5px;min-width:0;padding:2px 7px;border-radius:9px;border:1px solid color-mix(in srgb,var(--ok) 22%,var(--line-soft));background:color-mix(in srgb,var(--ok) 6%,transparent)}',
        '.wr-money[hidden]{display:none}',
        '.wr-money-item{display:inline-flex;align-items:baseline;gap:2px;min-width:0;white-space:nowrap}',
        '.wr-money-k{font-size:8.5px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--dim)}',
        '.wr-money-v{font:800 10.5px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ok);font-variant-numeric:tabular-nums}',
        '.wr-money-rate{margin-left:auto;font:700 9px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}',
        '.wr-goal{display:flex;flex-direction:column;gap:2px}',
        '.wr-goal-head{display:flex;align-items:center;gap:6px;min-width:0}',
        '.wr-goal-title{flex:1;min-width:0;font-size:11px;font-weight:800;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '.wr-goal-pct{flex:0 0 auto;font:800 10.5px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--brass)}',
        '.wr-goal[data-kind="reached"] .wr-goal-pct{color:var(--ok)}',
        '.wr-goal-btn{flex:0 0 auto;border:1px solid var(--line);background:color-mix(in srgb,var(--bg) 40%,transparent);color:var(--dim);border-radius:8px;padding:1px 6px;font-size:9.5px;font-weight:700;cursor:pointer;transition:border-color .15s ease,color .15s ease,transform .15s ease}',
        '@media (hover:hover){.wr-goal-btn:hover{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));color:var(--ink);background:var(--panel2);transform:translateY(-1px)}}',
        '.wr-goal-btn:active{transform:scale(.96)}',
        '.wr-goal-btn:focus-visible{outline:2px solid var(--brass);outline-offset:2px}',
        '.wr-goal-bar{height:5px;border-radius:999px;background:var(--line);overflow:hidden}',
        '.wr-goal-fill{display:block;height:100%;width:0;border-radius:999px;background:var(--brass);transition:width .35s ease}',
        '.wr-goal[data-kind="reached"] .wr-goal-fill{background:var(--ok)}',
        '.wr-goal-line{font-size:10px;font-weight:700;line-height:1.3;color:var(--dim);text-wrap:pretty;overflow-wrap:anywhere}',
        '.wr-goal[data-kind="reached"] .wr-goal-line{color:var(--ok)}',
        '.wr-foot{display:flex;align-items:center;gap:8px}',
        '.wr-tasks{flex:1;min-width:0;font-size:10px;font-weight:700;color:var(--dim);line-height:1.3}',
        '.wr-tasks[hidden]{display:none}',
        '.wr-csv{margin-top:0;padding:1px 6px;font-size:9.5px}',
        // 3.7.0: the week/month flip button and the copy report button in the weekly report card.
        '.wr-view{flex:0 0 auto;border:1px solid color-mix(in srgb,var(--brass) 40%,var(--line));background:color-mix(in srgb,var(--brass) 8%,transparent);color:var(--brass);border-radius:8px;padding:1px 6px;font-size:9.5px;font-weight:800;cursor:pointer;transition:border-color .15s ease,color .15s ease,transform .15s ease}',
        '@media (hover:hover){.wr-view:hover{border-color:var(--brass);color:var(--ink);background:color-mix(in srgb,var(--brass) 16%,transparent);transform:translateY(-1px)}}',
        '.wr-view:active{transform:scale(.96)}',
        '.wr-view:focus-visible{outline:2px solid var(--brass);outline-offset:2px}',
        '.wr-save{display:inline-flex;align-items:center;margin-top:0;padding:1px 6px;border-radius:8px;border:1px solid var(--line);background:color-mix(in srgb,var(--bg) 40%,transparent);color:var(--dim);font-size:9.5px;font-weight:700;cursor:pointer}',
        '.wr-save:hover{border-color:var(--brass);color:var(--ink)}',
        '.wr-copy{display:inline-flex;align-items:center;margin-top:0;padding:1px 6px;border-radius:8px;border:1px solid var(--line);background:color-mix(in srgb,var(--bg) 40%,transparent);color:var(--dim);font-size:9.5px;font-weight:700;cursor:pointer;transition:border-color .15s ease,color .15s ease,transform .15s ease}',
        '@media (hover:hover){.wr-copy:hover{border-color:color-mix(in srgb,var(--brass) 55%,var(--line));color:var(--ink);background:var(--panel2);transform:translateY(-1px)}}',
        '.wr-copy:active{transform:scale(.96)}',
        '.wr-copy:focus-visible{outline:2px solid var(--brass);outline-offset:2px}',
        '.wr-copy[data-copied="yes"]{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 45%,var(--line))}',
        '.wr-copy[data-copied="no"]{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 45%,var(--line))}',
        '.wr-say{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
        '.card[data-ui="simple"] .weekline{display:none}',
        '.card[data-ui="simple"] .weekcard{display:none}',
        '.card[data-ui="simple"] .weekrecap{margin-top:3px;padding:4px 10px 3px;border-radius:14px;gap:2px}',
        '.card[data-ui="simple"] .wr-money{padding:0 6px;gap:5px}',
        '.card[data-ui="simple"] .reportcard{padding:3px 11px;gap:1px}',
        '.card[data-ui="simple"] .todayplan{padding:2px 10px;gap:1px}',
        '.card[data-ui="simple"] .goal{padding:5px 11px}',
        '.card[data-ui="simple"] .goal-rail{margin:3px 0 2px}',
        '.card[data-ui="simple"] .whatsnew{padding:3px 8px 3px 9px}',
        '.card[data-ui="simple"] .forecastcard{padding:2px 10px 1px}',
        '.card[data-ui="simple"] .head{padding:5px 10px 4px 12px}',
        '.card[data-ui="simple"] .meter{padding:3px 14px 0}',
        '.card[data-ui="simple"] .cta{margin-top:2px}',
        '.card[data-ui="simple"] .pills{margin-top:2px}',
        '.card[data-ui="simple"] .streakbar{margin-top:2px}',
        '.card[data-ui="simple"] .foot{margin-top:1px}',
        // 3.44.0: the projection line and the streak alert stay compact so Simple still fits 1440x900.
        '.card[data-ui="simple"] .weekrecap{padding:3px 10px 2px;gap:1px}',
        '.card[data-ui="simple"] .whatsnew{margin-top:2px}',
        '.card[data-ui="simple"] .fc-bars{height:10px}',
        '.card[data-ui="simple"] .fc-proj{margin-top:1px}',
        '.card[data-ui="simple"] .streakbar{padding:1px 10px}',
        '.card[data-ui="simple"] .goal{padding:4px 11px}',
        '.card[data-ui="simple"] .foot{padding-top:0}',
        '.card[data-ui="simple"].goal-open .goal{display:block}',
        '@media (prefers-reduced-motion:reduce){.wr-goal-fill,.wr-goal-btn{transition:none}}',
        // 3.9.0: the year in points (Advanced only): 53 weeks of small cells,
        // colored by the points earned that day. Theme tokens only.
        '.yearmap{margin:8px 14px 0;padding:10px 10px 9px;border-radius:16px;border:1px solid var(--line);background:var(--panel)}',
        '.yearmap[hidden]{display:none}',
        '.card[data-ui="simple"] .yearmap,.card[data-ui="simple"] .yearmap-head{display:none}',
        '.ym-top{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:2px 8px;margin-bottom:6px}',
        '.ym-title{font-size:12px;font-weight:800;color:var(--ink);letter-spacing:-.1px}',
        '.ym-sum{font-size:10.5px;font-weight:800;color:var(--brass);white-space:nowrap;margin-left:auto}',
        '.ym-months{display:grid;grid-template-columns:repeat(53,5px);gap:1px;height:11px;margin-bottom:3px}',
        '.ym-m{font-size:8.5px;font-weight:800;letter-spacing:.2px;color:var(--dim);white-space:nowrap;line-height:1}',
        '.ym-grid{display:grid;grid-template-rows:repeat(7,5px);grid-auto-flow:column;grid-auto-columns:5px;gap:1px;width:max-content}',
        '.ym-cell{width:5px;height:5px;border-radius:1.5px;background:color-mix(in srgb,var(--dim) 14%,transparent)}',
        '.ym-cell[data-level="1"]{background:color-mix(in srgb,var(--brass) 26%,transparent)}',
        '.ym-cell[data-level="2"]{background:color-mix(in srgb,var(--brass) 48%,transparent)}',
        '.ym-cell[data-level="3"]{background:color-mix(in srgb,var(--brass) 72%,transparent)}',
        '.ym-cell[data-level="4"]{background:var(--brass)}',
        '.ym-cell.today{box-shadow:0 0 0 1px var(--brass)}',
        '.ym-legend{display:flex;align-items:center;gap:3px;margin-top:7px;font-size:9.5px;font-weight:700;color:var(--dim)}',
        '.ym-legend .ym-cell{width:8px;height:8px;border-radius:2px}',
        '.ym-legend span:first-child{margin-right:2px}',
        '.ym-legend span:last-child{margin-left:2px}',
        // 3.9.0: the goal glow: a soft ring and a small pop on the ready pill
        // the first time the goal is reached.
        '.goal.reached{box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 0 0 1px color-mix(in srgb,var(--ok) 40%,transparent),0 0 18px color-mix(in srgb,var(--ok) 22%,transparent);transition:box-shadow .45s ease}',
        '@keyframes goalPop{0%{transform:scale(1)}35%{transform:scale(1.08)}100%{transform:scale(1)}}',
        '.goal.reached .goal-ready{animation:goalPop .5s ease-out}',
        '@media (prefers-reduced-motion:reduce){.goal.reached{transition:none}.goal.reached .goal-ready{animation:none}}',
        // 3.10.0: daily target, weekend off, pause until tomorrow and the
        // quiet hours presets. The ring and the bar turn green when the
        // daily target is reached.
        '.meter[data-hit="true"] .ring-fill{stroke:var(--ok)}',
        '.meter[data-hit="true"] .fill{background:linear-gradient(90deg,color-mix(in srgb,var(--ok) 70%,transparent) 0%,var(--ok) 100%)}',
        '.grid .field.daily{grid-column:1/-1}',
        '.quietwin{width:calc(100% - 28px);margin:8px 14px 0;padding:9px 12px;border-radius:12px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel) 70%,transparent);color:var(--ink);font-size:12px;font-weight:700;cursor:pointer;outline:none;transition:border-color .16s ease,box-shadow .16s ease}',
        '.quietwin:focus{border-color:var(--brass);box-shadow:0 0 0 3px color-mix(in srgb,var(--brass) 16%,transparent)}',
        '.card[data-ui="simple"] .quietwin{display:none}',
        '.grid .field.weekly{grid-column:1/-1}',
        '.grid .field.gap{grid-column:1/-1}',
        '.gappreset{width:100%;padding:9px 10px;border-radius:10px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel) 70%,transparent);color:var(--ink);font-size:12.5px;font-weight:700;cursor:pointer;outline:none;transition:border-color .16s ease,box-shadow .16s ease}',
        '.gappreset:focus{border-color:var(--brass);box-shadow:0 0 0 3px color-mix(in srgb,var(--brass) 16%,transparent)}',
        '.grid .field.custom{grid-column:1/-1}',
        '.customq{width:100%;padding:9px 10px;border-radius:10px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel) 70%,transparent);color:var(--ink);font-size:12.5px;font-weight:700;outline:none;transition:border-color .16s ease,box-shadow .16s ease}',
        '.customq:focus{border-color:var(--brass);box-shadow:0 0 0 3px color-mix(in srgb,var(--brass) 16%,transparent)}',
        '.customq::placeholder{color:var(--dim);font-weight:600}',
        '.snoozewin{width:calc(100% - 28px);margin:8px 14px 0;padding:9px 12px;border-radius:12px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel) 70%,transparent);color:var(--ink);font-size:12px;font-weight:700;cursor:pointer;outline:none;transition:border-color .16s ease,box-shadow .16s ease}',
        '.snoozewin:focus{border-color:var(--brass);box-shadow:0 0 0 3px color-mix(in srgb,var(--brass) 16%,transparent)}',
        '.card[data-ui="simple"] .snoozewin{display:none}',
        '.autoday.armed{border-color:color-mix(in srgb,var(--warn) 55%,var(--line));background:color-mix(in srgb,var(--warn) 10%,var(--panel));color:var(--ink)}',
        '.autoday.armed .dot{background:var(--warn);box-shadow:0 0 0 3px color-mix(in srgb,var(--warn) 18%,transparent)}',
        '.wr-target{display:flex;flex-direction:column;gap:2px}',
        '.wr-target[hidden]{display:none}',
        '.wr-target-head{display:flex;align-items:center;gap:6px;min-width:0}',
        '.wr-target-title{flex:1;min-width:0;font-size:11px;font-weight:800;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '.wr-target-pct{flex:0 0 auto;font:800 10.5px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--brass)}',
        '.wr-target[data-hit="true"] .wr-target-pct{color:var(--ok)}',
        '.wr-target-bar{height:5px;border-radius:999px;background:var(--line);overflow:hidden}',
        '.wr-target-fill{display:block;height:100%;width:0;border-radius:999px;background:var(--brass);transition:width .35s ease}',
        '.wr-target[data-hit="true"] .wr-target-fill{background:var(--ok)}',
        '.wr-target-line{font-size:10px;font-weight:700;line-height:1.3;color:var(--dim);text-wrap:pretty;overflow-wrap:anywhere}',
        '.wr-target[data-hit="true"] .wr-target-line{color:var(--ok)}',
        '@media (prefers-reduced-motion:reduce){.wr-target-fill{transition:none}}',
        '.customq-count{margin-left:auto;font-size:10px;font-weight:700;color:var(--dim);white-space:nowrap}',
        '.wordpack{width:100%;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel) 70%,transparent);color:var(--ink);font-size:12px;font-weight:700;cursor:pointer;outline:none;transition:border-color .16s ease,box-shadow .16s ease}',
        '.wordpack:focus{border-color:var(--brass);box-shadow:0 0 0 3px color-mix(in srgb,var(--brass) 16%,transparent)}',
        '.tiercard{margin:10px 14px 0;padding:10px 12px;border:1px solid var(--line);border-radius:14px;background:color-mix(in srgb,var(--panel) 70%,transparent)}',
        '.tiercard[hidden]{display:none}',
        '.card[data-ui="simple"] .tiercard{display:none}',
        '.tier-head{display:flex;align-items:center;gap:8px}',
        '.tier-title{flex:1;min-width:0;font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--dim)}',
        '.tier-name{font:800 12px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--brass)}',
        '.tier-line{margin-top:4px;font-size:11px;font-weight:700;line-height:1.35;color:var(--dim);text-wrap:pretty}',
        '.tier-next{margin-top:3px;font-size:11px;font-weight:800;line-height:1.35;color:var(--ink);text-wrap:pretty}',
        '.tier-perks{margin-top:2px;font-size:11px;font-weight:700;line-height:1.35;color:var(--dim);text-wrap:pretty}',
        '.tier-stamps{margin-top:2px;font-size:11px;font-weight:700;line-height:1.35;color:var(--dim);text-wrap:pretty}',
        '.clearwords{margin-left:6px;padding:2px 8px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--dim);font-size:10px;font-weight:800;line-height:1.4;cursor:pointer}',
        '.clearwords:hover{color:var(--ink);border-color:var(--brass)}',
        '.clearwords[hidden]{display:none}',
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
        // 3.44.0: quick tasks only pill in the header.
        const quickPill = el('span', { class: 'quickpill', hidden: true, text: 'QUICK ONLY', title: 'Quick tasks only: Daily set, claims, Read to earn and check-in. No searches.' });
        const edgePill = el('span', { class: 'edgepill', hidden: true, text: 'Edge mode', title: 'Edge blocks the Rewards page. The tasks run from Bing with the site API.' });
        const head = el('div', { class: 'head' },
            el('div', { class: 'mark' }, icon('trophy', 20)),
            el('div', { class: 'headtext' }, title, el('div', { class: 'subrow' }, autoPill, quickPill, el('span', { class: 'subtitle', text: 'runs by itself' }), edgePill)),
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
            el('div', { class: 'susp-actions' },
                el('a', { class: 'susp-link', href: 'https://rewards.bing.com/support', target: '_blank', rel: 'noopener', text: 'How to appeal →' }),
                el('button', { class: 'susp-back', type: 'button', text: "I'm back", title: 'The account is back: start the 3-day warm-up', 'aria-label': 'The account is back: start the 3-day warm-up', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); warmupStart('button'); } } })
            )
        );
        // 3.2.0: the appeal helper: the steps, the ready-to-copy text and the
        // support link. Shown only when the account is suspended.
        const apSay = el('span', { class: 'ap-say', role: 'status', 'aria-live': 'polite', text: '' });
        const apCopy = el('button', { class: 'ap-copy', type: 'button', text: 'copy appeal text', title: 'Copy the appeal text', 'aria-label': 'Copy the appeal text', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); copyAppeal(); } } });
        const apSteps = el('ol', { class: 'ap-steps' }, APPEAL_STEPS.map(function (st) { return el('li', { text: st }); }));
        const appealCard = el('section', { class: 'appealcard', hidden: true, 'aria-label': 'Appeal helper' },
            el('div', { class: 'ap-head' }, el('span', { class: 'ap-title', text: 'Appeal helper' }), apCopy, apSay),
            apSteps,
            el('pre', { class: 'ap-text', text: APPEAL_TEXT }),
            el('a', { class: 'ap-link', href: APPEAL_URL, target: '_blank', rel: 'noopener', text: 'open support page →' })
        );
        // 3.45.0: the streak restore helper: shown when the streak broke after
        // a run of 2 or more days. The steps, the support link and "got it".
        // 3.46.0: a copy button with the ready-to-send restore message.
        const srLine = el('div', { class: 'sr-line', text: '' });
        const srSteps = el('ol', { class: 'sr-steps' }, STREAK_RESTORE_STEPS.map(function (st) { return el('li', { text: st }); }));
        const srClose = el('button', { class: 'sr-close', type: 'button', text: 'got it', title: 'Hide the streak restore note for today', 'aria-label': 'Hide the streak restore note for today', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); dismissStreakRestore(); } } });
        const srSay = el('span', { class: 'sr-say', role: 'status', 'aria-live': 'polite', text: '' });
        const srCopy = el('button', { class: 'sr-copy', type: 'button', text: 'copy restore text', title: 'Copy the restore request text', 'aria-label': 'Copy the restore request text', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); copyRestoreText(); } } });
        const restoreCard = el('section', { class: 'restorecard', hidden: true, 'aria-label': 'Streak restore' },
            el('div', { class: 'sr-head' }, el('span', { class: 'sr-title', text: 'Streak broken?' }), srClose),
            srLine, srSteps,
            el('div', { class: 'sr-actions' }, srCopy, srSay,
                el('a', { class: 'sr-link', href: STREAK_RESTORE_URL, target: '_blank', rel: 'noopener', text: 'open support page →' }))
        );
        // 3.3.0: the warm-up card after a suspension: day 1-3, the cap, the
        // slower gap and the day rail. Shown in Simple and Advanced.
        const wuDay = el('span', { class: 'wu-day', text: 'day 1 of 3' });
        const wuEnd = el('button', { class: 'wu-end', type: 'button', text: 'end warm-up', title: 'End the warm-up and go back to the normal pace', 'aria-label': 'End the warm-up and go back to the normal pace', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); warmupEnd(); } } });
        const wuLine = el('div', { class: 'wu-line', text: '' });
        const wuFill = el('i', { class: 'wu-fill' });
        const wuRail = el('div', { class: 'wu-rail', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': 'Warm-up day progress' }, wuFill);
        const wuDays = el('div', { class: 'wu-days', 'aria-hidden': 'true' }, WARMUP_PLAN.map(function (p) { return el('span', { class: 'wu-pip', 'data-day': String(p.day), text: 'day ' + p.day }); }));
        const warmupCard = el('section', { class: 'warmupcard', hidden: true, 'aria-label': 'Warm-up' },
            el('div', { class: 'wu-head' }, el('span', { class: 'wu-ico', 'aria-hidden': 'true' }, icon('leaf', 12)), el('span', { class: 'wu-title', text: 'Warm-up' }), wuDay, wuEnd),
            wuLine, wuRail, wuDays);
        // 3.3.0: the health score card (Advanced): 0-100, four parts and a
        // warning when the pace is too fast.
        const hlScore = el('b', { class: 'hl-score', text: '100' });
        const hlLevel = el('span', { class: 'hl-level', text: 'good' });
        const hlFill = el('i', { class: 'hl-fill' });
        const hlBar = el('div', { class: 'hl-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '100', 'aria-label': 'Health score' }, hlFill);
        const hlPartNodes = {};
        const hlParts = el('div', { class: 'hl-parts' }, ['gaps', 'fails', 'speed', 'hours'].map(function (k) {
            const val = el('b', { class: 'hl-part-val', text: '25' });
            const fill = el('i', { class: 'hl-part-fill' });
            const row = el('div', { class: 'hl-part', 'data-part': k }, el('span', { class: 'hl-part-k', text: k }), el('span', { class: 'hl-part-bar' }, fill), val);
            hlPartNodes[k] = { row: row, val: val, fill: fill };
            return row;
        }));
        const hlWarn = el('div', { class: 'hl-warn', hidden: true, role: 'status', text: '' });
        const hlTips = el('div', { class: 'hl-tips', text: '' });
        const healthCard = el('section', { class: 'healthcard', hidden: true, 'aria-label': 'Health score' },
            el('div', { class: 'hl-head' }, el('span', { class: 'hl-title', text: 'Health score' }), hlLevel),
            el('div', { class: 'hl-top' }, el('span', { class: 'hl-num' }, hlScore, el('span', { class: 'hl-of', text: '/100' })), hlBar),
            hlParts, hlWarn, hlTips);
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

        // 3.10.0: the daily target: stop searching when today's points reach
        // this number (0 = off). Advanced only, like the rest of the grid.
        const dailyField = field('Daily target (0 = off)', 'flame', 'dailyTarget', { min: '0', max: '1000', step: '10', title: "Stop searching when today's points reach this number (0 = off)" });
        dailyField.classList.add('daily');
        // 3.11.0: the weekly target: stop searching when this week's points
        // reach this number (0 = off). Advanced only, like the daily target.
        const weeklyField = field('Weekly target (0 = off)', 'calendar', 'weeklyTarget', { min: '0', max: '5000', step: '50', title: "Stop searching when this week's points reach this number (0 = off)" });
        weeklyField.classList.add('weekly');
        // 3.11.0: search gap presets: one click sets Min (ms) and Max (ms).
        const gapSel = el('select', { class: 'gappreset', 'aria-label': 'Search gap preset', title: 'Pick a search gap preset: it sets Min (ms) and Max (ms)' },
            el('option', { value: 'custom', text: 'custom' }),
            GAP_PRESETS.map(function (p, i) { return el('option', { value: String(i), text: gapPresetText(p[0], p[1]) }); }));
        const gapField = el('div', { class: 'field gap' }, el('label', {}, icon('hourglass', 13), el('span', { text: 'Gap preset' })), gapSel);
        // 3.12.0: the user's own search words: comma separated, mixed into the
        // searches now and then. Advanced only, like the rest of the grid.
        const customInput = el('input', { class: 'customq', type: 'text', autocomplete: 'off', maxlength: '300', placeholder: 'e.g. recipes, football, python', title: 'Your own search words, comma separated. They mix with the built-in searches.', value: state.customQueries || '' });
        // 3.13.0: the word count and the word packs: one click fills the field.
        const customCount = el('span', { class: 'customq-count', text: '' });
        const clearWordsBtn = el('button', { class: 'clearwords', type: 'button', hidden: true, title: 'Clear My search words' }, el('span', { text: 'clear' }));
        const wordPackSel = el('select', { class: 'wordpack', 'aria-label': 'Word pack', title: 'Fill the field with a pack of search words' },
            el('option', { value: 'custom', text: 'custom' }),
            WORD_PACKS.map(function (p, i) { return el('option', { value: String(i), text: p[1] }); }));
        const customField = el('div', { class: 'field custom' }, el('label', {}, icon('globe', 13), el('span', { text: 'My search words' }), customCount, clearWordsBtn), customInput, wordPackSel);
        const grid = el('div', { class: 'grid' },
            field('Desktop', 'monitor', 'desktopCount', { min: '0', max: String(MAX_COUNT), step: '1' }),
            field('Mobile', 'phone', 'mobileCount', { min: '0', max: String(MAX_COUNT), step: '1' }),
            field('Min (ms)', 'hourglass', 'minMs', { min: String(MIN_DELAY), max: '120000', step: '500' }),
            field('Max (ms)', 'hourglass', 'maxMs', { min: String(MIN_DELAY), max: '300000', step: '500' }),
            dailyField,
            weeklyField,
            gapField,
            customField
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
        // 3.4.0: Simple shows the points history and forecast: the last 14 days
        // as simple bars, the average per day and the date the next gift card
        // is reached at that average.
        const fcAvg = el('span', { class: 'fc-avg', text: '' });
        const fcBars = el('div', { class: 'fc-bars', role: 'img', 'aria-label': 'Points earned on the last 14 days' });
        const fcLine = el('div', { class: 'fc-line', text: '' });
        // 3.44.0: the 7 and 30 day points projection under the 14 day bars.
        const fcProj = el('div', { class: 'fc-proj', hidden: true, text: '' });
        const forecastCard = el('section', { class: 'forecastcard', hidden: true, 'aria-label': 'Points history and forecast' },
            el('div', { class: 'fc-head' }, el('span', { class: 'fc-ico', 'aria-hidden': 'true' }, icon('chart', 12)), el('span', { class: 'fc-title', text: 'Points forecast' }), fcAvg),
            fcBars, fcLine, fcProj);
        // 3.0.2: Advanced shows the streak calendar: the current month with the
        // streak days and the points days marked.
        const streakCalHead = el('div', { class: 'section-label streakcal-head', text: 'Streak calendar' });
        const streakCal = el('section', { class: 'streakcal', hidden: true, 'aria-label': 'Streak calendar' });
        // 3.9.0: Advanced shows the year in points: 53 weeks of small cells
        // colored by the points earned that day.
        const yearMapHead = el('div', { class: 'section-label yearmap-head', text: 'Year in points' });
        const yearMapSum = el('span', { class: 'ym-sum', text: '' });
        const yearMapMonths = el('div', { class: 'ym-months', 'aria-hidden': 'true' });
        const yearMapGrid = el('div', { class: 'ym-grid', role: 'img', 'aria-label': 'Points earned on the last 53 weeks' });
        const yearMapLegend = el('div', { class: 'ym-legend', 'aria-hidden': 'true' },
            el('span', { text: 'less' }),
            el('span', { class: 'ym-cell', 'data-level': '0' }),
            el('span', { class: 'ym-cell', 'data-level': '1' }),
            el('span', { class: 'ym-cell', 'data-level': '2' }),
            el('span', { class: 'ym-cell', 'data-level': '3' }),
            el('span', { class: 'ym-cell', 'data-level': '4' }),
            el('span', { text: 'more' }));
        const yearMap = el('section', { class: 'yearmap', hidden: true, 'aria-label': 'Year in points' },
            el('div', { class: 'ym-top' }, el('span', { class: 'ym-title', text: 'Last 53 weeks' }), yearMapSum),
            yearMapMonths, yearMapGrid, yearMapLegend);
        // 3.13.0: the level card: the 2026 tier, the daily search cap and the
        // monthly coupon. Advanced only; hidden when the tier is unknown.
        const tierName = el('span', { class: 'tier-name', text: '' });
        const tierLine = el('div', { class: 'tier-line', text: '' });
        const tierNextLine = el('div', { class: 'tier-next', text: '' });
        const tierPerksLine = el('div', { class: 'tier-perks', text: '' });
        const tierStampsLine = el('div', { class: 'tier-stamps', text: '' });
        const tierCard = el('section', { class: 'tiercard', hidden: true, 'aria-label': 'Your level' },
            el('div', { class: 'tier-head' }, el('span', { class: 'tier-title', text: 'Your level' }), tierName),
            tierLine, tierNextLine, tierPerksLine, tierStampsLine);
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
        // 3.9.0: Advanced only: quiet hours. Searches wait for the window to
        // end; the daily set and the claims still run.
        const quietLabel = el('span', { text: 'quiet hours 00–07' });
        const quietBtn = el('button', { class: 'autoday quiethours', type: 'button', 'aria-pressed': 'false', title: 'Do not search at night: searches wait until the quiet hours end (the daily set and the claims still run)' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), quietLabel);
        // 3.10.0: Advanced only: the quiet hours window presets.
        const quietWin = el('select', { class: 'quietwin', 'aria-label': 'Quiet hours window', title: 'Quiet hours window: while quiet hours are on, searches wait until this time' },
            QUIET_PRESETS.map(function (p, i) { return el('option', { value: String(i), text: quietWindowText(p[0], p[1]) }); }));
        // 3.10.0: Advanced only: weekend off. No searches on Saturday and
        // Sunday; the daily set and the claims still run.
        const weekendLabel = el('span', { text: 'weekend off' });
        const weekendBtn = el('button', { class: 'autoday weekendoff', type: 'button', 'aria-pressed': 'false', title: 'Do not search on Saturday and Sunday: searches wait for Monday (the daily set and the claims still run)' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), weekendLabel);
        // 3.10.0: Advanced only: pause until tomorrow. Auto comes back by
        // itself after the Bing day reset.
        const pauseUntil = el('button', { class: 'autoday pauseuntil', type: 'button', 'aria-pressed': 'false', title: 'Stop auto for the rest of the Bing day; it turns back on by itself after the reset' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', { text: 'pause until tomorrow' }));
        // 3.11.0: Advanced only: snooze: pause auto for a while.
        // 3.12.0: the length comes from the snooze presets (15 min, 1 hour, 4 hours).
        const snoozeBtn = el('button', { class: 'autoday snooze', type: 'button', 'aria-pressed': 'false', title: 'Stop auto for a while; it turns back on by itself after that' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', { class: 'sn-label', text: 'pause ' + snoozeLabel(state.snoozeMin) }));
        const snoozeWin = el('select', { class: 'snoozewin', 'aria-label': 'Snooze length', title: 'How long the snooze lasts: 15 minutes, 1 hour or 4 hours' },
            SNOOZE_PRESETS.map(function (p, i) { return el('option', { value: String(i), text: p[1] }); }));
        // 3.11.0: Advanced only: copy and paste the settings (backup).
        const copySettingsBtn = el('button', { class: 'autoday copysettings', type: 'button', title: 'Copy the settings as text: paste them on another browser or PC' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', { text: 'copy settings' }));
        const pasteSettingsBtn = el('button', { class: 'autoday pastesettings', type: 'button', title: 'Paste settings text from another browser or PC' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', { text: 'paste settings' }));
        // 3.12.0: Advanced only: reset the settings to the defaults. Two clicks:
        // the first one arms it for 3 seconds.
        const resetSettingsBtn = el('button', { class: 'autoday resetsettings', type: 'button', 'aria-pressed': 'false', title: 'Reset the settings to the defaults: targets, quiet hours, gaps, counts and toggles. The goal and the progress stay.' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', { class: 'rs-label', text: 'reset settings' }));
        // 2.78.0: Advanced only: do the Daily set, the open activities and the
        // claims right now, the same as the Tampermonkey menu item.
        const runNow = el('button', { class: 'autoday runnow', type: 'button', title: 'Do the Daily set, the open activities and the claims now' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', { text: 'run daily tasks now' }));
        // 3.14.0: Advanced only: a test notification.
        const testNotifyBtn = el('button', { class: 'autoday testnotify', type: 'button', title: 'Send a test notification to check the browser allows them' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', { text: 'test notification' }));
        // 3.44.0: quick tasks only: the fast tasks, no searches, no Explore, no punch cards.
        const quickBtn = el('button', { class: 'autoday quickonly', type: 'button', 'aria-pressed': 'false', title: 'Quick tasks only: Daily set, claims, Read to earn, check-in and More activities. No searches, no Explore cards, no punch cards.' },
            el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', { text: 'quick tasks only' }));
        // 2.51.0: Advanced only: retries, fail streak, auto starts and the last run.
        const debugLine = el('div', { class: 'debugline', hidden: true, text: '' });
        // 3.0.4: the Diagnose box: version, page, GM functions and a storage
        // test. It shows only after the Diagnose menu command or button.
        const diagBox = el('div', { class: 'diagbox', hidden: true, role: 'status', 'aria-live': 'polite', text: '' });
        diagBox.title = 'Click to copy';
        diagBox.addEventListener('click', function () {
            if (!diagOpen) return;
            copyText(diagLines().join('\n')).then(function (ok) { flashStatus(ok ? 'Diagnose copied' : 'Copy failed'); });
        });

        const status = el('div', { class: 'status', role: 'status', text: 'Ready.' });
        // 2.87.0: Simple shows the streak warning when the day is close to its end.
        const riskLine = el('div', { class: 'riskline', hidden: true, text: '' });
        // 2.94.0: Simple streak guard: a clear warning when the streak is at
        // risk or the Daily set is not done and the Bing day is almost over.
        const guardLine = el('div', { class: 'guardline', hidden: true, 'data-level': 'risk' });
        // 3.44.0: the streak alert line: late in the day with today not done, or
        // streak protection off. The guard card wins when the streak is at risk.
        const streakAlertLine = el('div', { class: 'streakalert', hidden: true, 'data-level': 'today', text: '' });
        // 2.88.0: Simple shows one small pill with today's points and the streak.
        const simpleStat = el('div', { class: 'simplestat', hidden: true, text: '', title: "Today's points from your Rewards account" });
        // 2.89.0: Simple shows the points left today in one more small pill.
        const leftStat = el('div', { class: 'leftstat', hidden: true, text: '', title: 'Points you can still get today: searches, Daily set, Explore on Bing, Keep earning cards, Read to earn and ready-to-claim points' });
        // 2.90.0: Simple shows this week's points and the best value reward in two small lines.
        const weekLine = el('div', { class: 'weekline', hidden: true, text: '', title: 'Points earned on the days this script recorded in the last 7 days' });
        const valueLine = el('div', { class: 'valueline', hidden: true, text: '', title: 'The reward with the fewest points per dollar from your live catalog' });
        // 3.40.0: Simple shows today's pace: points per minute and the time saved today.
        const paceLine = el('div', { class: 'paceline', hidden: true, text: '', title: 'Points per minute today from the journal, and the time this script saved you today' });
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
        // 3.1.0: the AI agent card (Advanced). What it learned, the last round
        // proposals and the result.
        const agRound = el('span', { class: 'ag-round', text: 'round 0' });
        const agRun = el('button', { class: 'ag-run', type: 'button', text: 'run now', title: 'Run an AI agent round now', 'aria-label': 'Run an AI agent round now', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); agentRunNow(); } } });
        const agLearned = el('div', { class: 'ag-learned', text: '' });
        const agInsight = el('div', { class: 'ag-insight', text: '' });
        const agList = el('div', { class: 'ag-list', role: 'list', 'aria-label': 'AI agent round proposals' });
        const agResult = el('div', { class: 'ag-result', text: '' });
        const agentCard = el('section', { class: 'agentcard', hidden: true, 'aria-label': 'AI agent' },
            el('div', { class: 'ag-head' }, el('span', { class: 'ag-title', text: 'AI agent' }), agRound, agRun),
            agLearned, agInsight, agList, agResult);
        // 3.48.0: the repo agent line (light paper strip). It shows the last
        // decision, the hit rate and the blocked count from the repo agent.
        const repoLine = el('p', { class: 'repoline', id: 'repoAgentLine', text: 'agent: nothing to do · hit rate 0% (0/0) · 0 blocked' });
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
        // 3.5.0: the weekly report card: this week vs last week, the best day,
        // the streak and the goal tracker. Simple and Advanced.
        // 3.7.0: the card flips between the weekly and the monthly report and
        // copies the report as plain text.
        const wrTitle = el('span', { class: 'wr-title', text: 'Weekly report' });
        const wrView = el('button', { class: 'wr-view', type: 'button', text: 'month', title: 'Show the monthly report', 'aria-label': 'Show the monthly report', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); toggleRecapView(); } } });
        const wrRange = el('span', { class: 'wr-range', text: '' });
        const wrDelta = el('span', { class: 'wr-delta', text: '', 'data-kind': 'same' });
        const wrThis = el('b', { class: 'wr-val pts', text: '' });
        const wrThisLabel = el('span', { class: 'wr-label', text: 'this week' });
        const wrPrev = el('b', { class: 'wr-val prev', text: '' });
        const wrPrevLabel = el('span', { class: 'wr-label', text: 'last week' });
        const wrBest = el('b', { class: 'wr-val best', text: '' });
        const wrBestLabel = el('span', { class: 'wr-label', text: 'best day' });
        const wrStreak = el('b', { class: 'wr-val streak', text: '' });
        const wrGoalTitle = el('span', { class: 'wr-goal-title', text: '' });
        const wrGoalPct = el('span', { class: 'wr-goal-pct', text: '' });
        const wrGoalBtn = el('button', { class: 'wr-goal-btn', type: 'button', text: 'set goal', title: 'Pick a reward from your live catalog or set your own goal', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); openGoalPicker(); } } });
        const wrGoalFill = el('span', { class: 'wr-goal-fill' });
        const wrGoalLine = el('div', { class: 'wr-goal-line', text: '' });
        const wrGoal = el('div', { class: 'wr-goal', 'data-kind': 'open' },
            el('div', { class: 'wr-goal-head' }, wrGoalTitle, wrGoalPct, wrGoalBtn),
            el('div', { class: 'wr-goal-bar' }, wrGoalFill),
            wrGoalLine);
        // 3.12.0: the weekly target progress: how many of the target points are in.
        const wrTargetTitle = el('span', { class: 'wr-target-title', text: 'Weekly target' });
        const wrTargetPct = el('span', { class: 'wr-target-pct', text: '' });
        const wrTargetFill = el('span', { class: 'wr-target-fill' });
        const wrTargetLine = el('div', { class: 'wr-target-line', text: '' });
        const wrTarget = el('div', { class: 'wr-target', hidden: true, 'data-hit': 'false' },
            el('div', { class: 'wr-target-head' }, wrTargetTitle, wrTargetPct),
            el('div', { class: 'wr-target-bar' }, wrTargetFill),
            wrTargetLine);
        const wrTasks = el('span', { class: 'wr-tasks', text: '' });
        const wrCopy = el('button', { class: 'wr-copy', type: 'button', text: 'copy week', title: 'Copy the weekly report', 'aria-label': 'Copy the weekly report', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); copyRecap(); } } });
        const wrSave = el('button', { class: 'wr-save', type: 'button', text: 'save image', title: 'Save the summary as a PNG image', 'aria-label': 'Save the summary as a PNG image', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); saveSummaryImage(); } } });
        const wrSay = el('span', { class: 'wr-say', role: 'status', 'aria-live': 'polite', text: '' });
        const wrCsv = el('button', { class: 'csvexport wr-csv', type: 'button', text: 'export CSV', title: 'Download the points history as a CSV file', 'aria-label': 'Export the points history to CSV', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); exportHistoryCsv(); } } });
        // 3.6.0: the points as money: this month, this week and total in
        // dollars, with the rate used (live catalog rate or 1,000 pts = $1).
        const wrMoneyMonth = el('b', { class: 'wr-money-v', text: '—' });
        const wrMoneyWeek = el('b', { class: 'wr-money-v', text: '—' });
        const wrMoneyTotal = el('b', { class: 'wr-money-v', text: '—' });
        const wrMoneyRate = el('span', { class: 'wr-money-rate', text: '' });
        const wrMoney = el('div', { class: 'wr-money', title: '' },
            el('span', { class: 'wr-money-item' }, el('span', { class: 'wr-money-k', text: 'month' }), wrMoneyMonth),
            el('span', { class: 'wr-money-item' }, el('span', { class: 'wr-money-k', text: 'week' }), wrMoneyWeek),
            el('span', { class: 'wr-money-item' }, el('span', { class: 'wr-money-k', text: 'total' }), wrMoneyTotal),
            wrMoneyRate);
        const weekRecapCard = el('section', { class: 'weekrecap', hidden: true, 'aria-label': 'Weekly report' },
            el('div', { class: 'wr-head' }, wrTitle, wrView, wrRange, wrDelta),
            el('div', { class: 'wr-stats' },
                el('div', { class: 'wr-stat' }, wrThis, wrThisLabel),
                el('div', { class: 'wr-stat' }, wrPrev, wrPrevLabel),
                el('div', { class: 'wr-stat' }, wrBest, wrBestLabel),
                el('div', { class: 'wr-stat' }, wrStreak, el('span', { class: 'wr-label', text: 'streak' }))),
            wrMoney,
            wrTarget,
            wrGoal,
            el('div', { class: 'wr-foot' }, wrTasks, wrCopy, wrSave, wrSay, wrCsv));

        // 3.44.0: Advanced only: where the points came from this week.
        const srcSum = el('span', { class: 'src-sum', text: '' });
        const srcList = el('div', { class: 'src-list', role: 'list', 'aria-label': 'Points by source this week' });
        const srcFoot = el('div', { class: 'src-foot', text: '' });
        // 3.47.0: copy the points by source card as plain text.
        const srcSay = el('span', { class: 'src-say', role: 'status', 'aria-live': 'polite', text: '' });
        const srcCopy = el('button', { class: 'src-copy', type: 'button', text: 'copy sources', title: 'Copy the points by source', 'aria-label': 'Copy the points by source', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); copySources(); } } });
        const sourceCard = el('section', { class: 'sourcecard', hidden: true, 'aria-label': 'Points by source' },
            el('div', { class: 'src-head' }, el('span', { class: 'src-ico', 'aria-hidden': 'true' }, icon('chart', 12)), el('span', { class: 'src-title', text: 'Points by source' }), srcSum),
            srcList, el('div', { class: 'src-footrow' }, srcFoot, srcCopy, srcSay));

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
            head, suspBanner, signinWarn, progress, modes, cta, status, goalBox, todayBox, resetNode, statsLineNode, ptsLineNode, weekHead, weekNode, weekNoteNode, dailyNode, settingsHead, grid, autoDay, tabTitleBtn, quietBtn, quietWin, weekendBtn, pauseUntil, snoozeBtn, snoozeWin, copySettingsBtn, pasteSettingsBtn, resetSettingsBtn, debugLine, changelog, foot);
        card.insertBefore(appealCard, signinWarn);
        card.insertBefore(whatsNew, signinWarn);
        card.insertBefore(lastAct, goalBox);
        card.insertBefore(riskLine, lastAct);
        card.insertBefore(simpleStat, lastAct);
        card.insertBefore(leftStat, lastAct);
        card.insertBefore(weekLine, lastAct);
        card.insertBefore(valueLine, lastAct);
        card.insertBefore(paceLine, lastAct);
        card.insertBefore(forecastCard, valueLine);
        card.insertBefore(historyHead, dailyNode);
        card.insertBefore(historyNode, dailyNode);
        card.insertBefore(valueHead, settingsHead);
        card.insertBefore(valueNode, settingsHead);
        card.insertBefore(tierCard, valueHead);
        card.insertBefore(streakCalHead, historyHead);
        card.insertBefore(streakCal, historyHead);
        card.insertBefore(yearMapHead, streakCalHead);
        card.insertBefore(yearMap, streakCalHead);
        card.insertBefore(guardLine, riskLine);
        card.insertBefore(streakAlertLine, riskLine);
        card.insertBefore(restoreCard, riskLine);
        card.insertBefore(streakBar, guardLine);
        const pills = el('div', { class: 'pills' }, simpleStat, leftStat);
        card.insertBefore(pills, weekLine);
        card.insertBefore(runNow, autoDay);
        card.insertBefore(testNotifyBtn, autoDay);
        card.insertBefore(quickBtn, autoDay);
        card.insertBefore(todayPlanNode, todayBox);
        card.insertBefore(earnMoreNode, resetNode);
        card.insertBefore(agentCard, resetNode);
        card.insertBefore(repoLine, resetNode);
        card.insertBefore(healthCard, agentCard);
        card.insertBefore(warmupCard, suspBanner);
        card.insertBefore(reportCard, todayBox);
        card.insertBefore(weekCard, todayBox);
        card.insertBefore(weekRecapCard, todayBox);
        card.insertBefore(sourceCard, todayBox);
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

        refs = Object.assign(refs, { wrap: wrap, card: card, ball: ball, edgeCard: edgeCard, edgePill: edgePill, agentCard: agentCard, repoLine: repoLine, agRound: agRound, agLearned: agLearned, agInsight: agInsight, agList: agList, agResult: agResult, appealCard: appealCard, apSay: apSay, ballBadge: ballBadge, ballGoal: ballGoal, minBtn: minBtn, uiBtn: uiBtn, rgbBtn: rgbBtn, autoPill: autoPill, signinWarn: signinWarn, suspBanner: suspBanner, head: head, modes: modes, fill: fill, cta: cta, ctaLabel: ctaLabel, status: status, riskLine: riskLine, upd: upd, changelog: changelog, meterNum: meterNum, meterOf: meterOf, meterPct: meterPct, heroLabel: heroLabel, ringFill: ringFill, rail: rail, phaseDesk: phaseDesk, phaseMob: phaseMob, statsLine: statsLineNode, week: weekNode, weekNote: weekNoteNode, dailyLine: dailyNode, resetLine: resetNode, autoDay: autoDay, tabTitleBtn: tabTitleBtn, goalBox: goalBox, goalName: goalName, goalBtnEdit: goalBtnEdit, goalFill: goalFill, goalRail: goalRail, goalText: goalText, goalWorth: goalWorth, goalClaim: goalClaim, goalRetry: goalRetry, live: liveNode, liveMore: liveMoreNode, goalDrop: goalDrop, goalChart: goalChart, goalForm: goalForm, goalSelect: goalSelect, goalCustom: goalCustom, goalCName: goalCustomName, goalCPts: goalCustomPts, goalSave: goalSave, goalClear: goalClear, ptsLine: ptsLineNode, today: todayBox, planLine: planLine, streakLine: streakLine, todayPts: todayPts, todayMeta: todayMeta, lastRun: lastRun, streakRow: streakRow, dailyItems: dailyItems, goalItems: goalItems, goalNews: goalNews, goalsBtn: goalsBtn, debugLine: debugLine });
        Object.assign(refs, { warmupCard: warmupCard, wuDay: wuDay, wuLine: wuLine, wuRail: wuRail, wuFill: wuFill, wuDays: wuDays, wuEnd: wuEnd, healthCard: healthCard, hlScore: hlScore, hlLevel: hlLevel, hlBar: hlBar, hlFill: hlFill, hlWarn: hlWarn, hlTips: hlTips, hlParts: hlPartNodes });
        Object.assign(refs, { forecastCard: forecastCard, fcAvg: fcAvg, fcBars: fcBars, fcLine: fcLine, fcProj: fcProj });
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
        refs.testNotify = testNotifyBtn;
        refs.quickBtn = quickBtn;
        refs.quickPill = quickPill;
        refs.diagBox = diagBox;
        refs.diagBtn = diagBtn;
        refs.doneBtn = doneBtn;
        refs.simpleStat = simpleStat;
        refs.leftStat = leftStat;
        refs.weekLine = weekLine;
        refs.valueLine = valueLine;
        refs.paceLine = paceLine;
        refs.history = historyNode;
        refs.valueBox = valueNode;
        refs.guardLine = guardLine;
        refs.streakAlertLine = streakAlertLine;
        refs.restoreCard = restoreCard;
        refs.srLine = srLine;
        refs.sourceCard = sourceCard;
        refs.srcSum = srcSum;
        refs.srcList = srcList;
        refs.srcFoot = srcFoot;
        refs.srcSay = srcSay;
        refs.srcCopy = srcCopy;
        refs.srSay = srSay;
        refs.srCopy = srCopy;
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
        refs.weekRecap = weekRecapCard;
        refs.wrTitle = wrTitle;
        refs.wrView = wrView;
        refs.wrRange = wrRange;
        refs.wrDelta = wrDelta;
        refs.wrThis = wrThis;
        refs.wrThisLabel = wrThisLabel;
        refs.wrPrev = wrPrev;
        refs.wrPrevLabel = wrPrevLabel;
        refs.wrBest = wrBest;
        refs.wrBestLabel = wrBestLabel;
        refs.wrStreak = wrStreak;
        refs.wrGoal = wrGoal;
        refs.wrGoalTitle = wrGoalTitle;
        refs.wrGoalPct = wrGoalPct;
        refs.wrGoalBtn = wrGoalBtn;
        refs.wrGoalFill = wrGoalFill;
        refs.wrGoalLine = wrGoalLine;
        refs.wrTarget = wrTarget;
        refs.wrTargetPct = wrTargetPct;
        refs.wrTargetFill = wrTargetFill;
        refs.wrTargetLine = wrTargetLine;
        refs.wrTasks = wrTasks;
        refs.wrCopy = wrCopy;
        refs.wrSay = wrSay;
        refs.wrCsv = wrCsv;
        refs.wrMoney = wrMoney;
        refs.wrMoneyMonth = wrMoneyMonth;
        refs.wrMoneyWeek = wrMoneyWeek;
        refs.wrMoneyTotal = wrMoneyTotal;
        refs.wrMoneyRate = wrMoneyRate;
        refs.whatsNew = whatsNew;
        refs.wnText = wnText;
        refs.wnClose = wnClose;
        refs.themeBtn = themeBtn;
        refs.themeTxt = themeTxt;
        refs.streakBar = streakBar;
        refs.streakCal = streakCal;
        refs.streakCalHead = streakCalHead;
        refs.quietBtn = quietBtn;
        refs.quietLabel = quietLabel;
        refs.yearMap = yearMap;
        refs.yearMapHead = yearMapHead;
        refs.yearMapSum = yearMapSum;
        refs.yearMapMonths = yearMapMonths;
        refs.yearMapGrid = yearMapGrid;
        refs.pills = pills;
        refs.progress = progress;
        refs.quietWin = quietWin;
        refs.weekendBtn = weekendBtn;
        refs.pauseUntil = pauseUntil;
        refs.snoozeBtn = snoozeBtn;
        refs.snoozeWin = snoozeWin;
        refs.copySettingsBtn = copySettingsBtn;
        refs.pasteSettingsBtn = pasteSettingsBtn;
        refs.resetSettingsBtn = resetSettingsBtn;
        refs.gapPreset = gapSel;
        refs.customQueries = customInput;
        refs.customCount = customCount;
        refs.clearWords = clearWordsBtn;
        refs.wordPack = wordPackSel;
        refs.tierCard = tierCard;
        refs.tierName = tierName;
        refs.tierLine = tierLine;
        refs.tierNext = tierNextLine;
        refs.tierPerks = tierPerksLine;
        refs.tierStamps = tierStampsLine;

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
            // 3.12.0: the search words field is text, not a number: it has its own listener.
            if (input.classList.contains('customq')) return;
            const handler = function () {
                const v = clampInt(input.value, key === 'minMs' ? MIN_DELAY : 0, key === 'desktopCount' || key === 'mobileCount' ? MAX_COUNT : (key === 'dailyTarget' ? 1000 : (key === 'weeklyTarget' ? 5000 : 300000)), state[key]);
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
            if (refs.card) refs.card.classList.toggle('goal-open', !form.hidden);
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
            if (refs.card) refs.card.classList.remove('goal-open');
            goalSelSig = '';
            render();
        });
        goalClear.addEventListener('click', function () {
            goalState = null;
            writeGoal(null);
            goalForm.hidden = true;
            if (refs.card) refs.card.classList.remove('goal-open');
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
        testNotifyBtn.addEventListener('click', function () {
            testNotify();
        });
        quickBtn.addEventListener('click', function () {
            toggleQuickOnly();
        });
        tabTitleBtn.addEventListener('click', function () {
            state.tabTitle = !state.tabTitle;
            save();
            render();
            if (refs.tabTitleBtn) refs.tabTitleBtn.classList.toggle('on', !!state.tabTitle);
        });
        quietBtn.addEventListener('click', function () {
            state.quietHours = !state.quietHours;
            save();
            render();
        });
        quietWin.addEventListener('change', function () {
            if (quietWin.value === 'custom') return;
            const p = QUIET_PRESETS[Number(quietWin.value)] || QUIET_PRESETS[0];
            state.quietFrom = p[0];
            state.quietTo = p[1];
            save();
            render();
        });
        weekendBtn.addEventListener('click', function () {
            state.weekendOff = !state.weekendOff;
            save();
            render();
        });
        pauseUntil.addEventListener('click', function () {
            if (state.autoPaused && state.pausedUntil && Date.now() < state.pausedUntil) {
                resumeAuto();
                return;
            }
            pauseUntilTomorrow();
        });
        snoozeBtn.addEventListener('click', function () {
            if (state.autoPaused && state.pausedKind === 'snooze' && state.pausedUntil && Date.now() < state.pausedUntil) {
                resumeAuto();
                return;
            }
            snoozeAuto();
        });
        copySettingsBtn.addEventListener('click', function () {
            const txt = settingsExport(state, goalState, { theme: themeMode, ui: uiMode, rgb: rgbMode });
            copyText(txt).then(function (ok) { flashStatus(ok ? 'Settings copied' : 'Copy failed'); });
        });
        pasteSettingsBtn.addEventListener('click', function () {
            const apply = function (txt) {
                const r = settingsImport(txt);
                if (!r || !r.ok) { flashStatus((r && r.error) || 'Bad settings text'); return; }
                Object.keys(r.state).forEach(function (k) { state[k] = r.state[k]; });
                if (r.goal) { goalState = r.goal; writeGoal(goalState); }
                if (r.extra && r.extra.theme) { themeMode = themeOf(r.extra.theme); try { GM_setValue(THEME_KEY, themeMode); } catch (e) { /* optional */ } }
                if (r.extra && r.extra.ui) { uiMode = r.extra.ui === 'advanced' ? 'advanced' : 'simple'; try { GM_setValue(UI_MODE_KEY, uiMode); } catch (e) { /* optional */ } }
                if (r.extra && r.extra.rgb) { rgbMode = rgbModeOf(r.extra.rgb); try { GM_setValue(RGB_KEY, rgbMode); } catch (e) { /* optional */ } }
                save();
                render();
                flashStatus('Settings restored');
            };
            try {
                if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
                    navigator.clipboard.readText().then(apply, function () { flashStatus('Clipboard blocked'); });
                    return;
                }
            } catch (e) { /* fall through */ }
            flashStatus('Clipboard blocked');
        });
        gapSel.addEventListener('change', function () {
            if (gapSel.value === 'custom') return;
            const p = GAP_PRESETS[Number(gapSel.value)] || GAP_PRESETS[0];
            state.minMs = p[0];
            state.maxMs = p[1];
            save();
            render();
        });
        snoozeWin.addEventListener('change', function () {
            if (snoozeWin.value === 'custom') return;
            const p = SNOOZE_PRESETS[Number(snoozeWin.value)] || SNOOZE_PRESETS[1];
            state.snoozeMin = p[0];
            save();
            render();
        });
        customInput.addEventListener('input', function () {
            state.customQueries = String(customInput.value || '').slice(0, 300);
            save();
            if (refs.customCount) {
                const cw = parseCustomQueries(state.customQueries).length;
                refs.customCount.textContent = cw === 0 ? 'no words' : (cw + (cw === 1 ? ' word' : ' words'));
                if (refs.clearWords) refs.clearWords.hidden = cw === 0;
            }
            if (refs.wordPack) {
                const wi = wordPackAt(state.customQueries);
                refs.wordPack.value = wi >= 0 ? String(wi) : 'custom';
            }
        });
        wordPackSel.addEventListener('change', function () {
            if (wordPackSel.value === 'custom') return;
            const words = wordPackWords(Number(wordPackSel.value));
            if (!words) return;
            state.customQueries = words;
            save();
            render();
            flashStatus('Word pack added');
        });
        clearWordsBtn.addEventListener('click', function () {
            state.customQueries = '';
            save();
            render();
            flashStatus('Search words cleared');
        });
        resetSettingsBtn.addEventListener('click', function () {
            if (Date.now() < resetArmUntil) {
                resetArmUntil = 0;
                if (resetArmTimer) { clearTimeout(resetArmTimer); resetArmTimer = 0; }
                resetSettings();
                return;
            }
            resetArmUntil = Date.now() + 3000;
            if (resetArmTimer) clearTimeout(resetArmTimer);
            resetArmTimer = setTimeout(function () { resetArmTimer = 0; resetArmUntil = 0; render(); }, 3000);
            render();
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
                // 3.10.0: pause until tomorrow: say when auto comes back.
                // 3.11.0: snooze says how long it is. 3.12.0: the length comes from the snooze presets.
                if (state.pausedUntil && now < state.pausedUntil) return (state.pausedKind === 'snooze' ? 'Paused for ' + snoozeLabel(state.snoozeMin) : 'Paused until tomorrow') + ' · resumes at ' + formatTime(state.pausedUntil) + ' (' + (typeof fmtWait === 'function' ? fmtWait(state.pausedUntil - now) : fmtClock(state.pausedUntil - now)) + ').';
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
            // 3.10.0: weekend off and the daily target: no searches now.
            if (typeof weekendOffNow === 'function') {
                const weekendUntil = weekendOffNow(now, state);
                if (weekendUntil) return 'Weekend off · resumes ' + (typeof formatDayTime === 'function' ? formatDayTime(weekendUntil) : formatTime(weekendUntil)) + ' (' + (typeof fmtWait === 'function' ? fmtWait(weekendUntil - now) : fmtClock(weekendUntil - now)) + ').';
            }
            if (typeof dailyTargetHit === 'function' && dailyTargetHit(stats.today, state.dailyTarget)) return 'Daily target reached · ' + fmtPts(state.dailyTarget) + ' pts · resumes after reset.';
            // 3.11.0: weekly target: searches wait for next Monday.
            if (typeof weeklyTargetHit === 'function' && weeklyTargetHit(weekPts(readPtsHistory(), todayKey()), state.weeklyTarget)) {
                const weekUntil = weekResetAt(now);
                return 'Weekly target reached · ' + fmtPts(state.weeklyTarget) + ' pts · resumes ' + formatDayTime(weekUntil) + ' (' + fmtWait(weekUntil - now) + ').';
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
        // 3.10.0: weekend off: searches wait for Monday.
        if (typeof weekendOffNow === 'function') {
            const weekendUntil = weekendOffNow(now, state);
            if (weekendUntil) return 'Weekend off · resumes ' + (typeof formatDayTime === 'function' ? formatDayTime(weekendUntil) : formatTime(weekendUntil)) + ' (' + (typeof fmtWait === 'function' ? fmtWait(weekendUntil - now) : fmtClock(weekendUntil - now)) + ').';
        }
        // 3.10.0: daily target reached: searches wait for the next Bing day.
        if (typeof dailyTargetHit === 'function' && dailyTargetHit(stats.today, state.dailyTarget)) return 'Daily target reached · ' + fmtPts(state.dailyTarget) + ' pts · resumes after reset.';
        // 3.11.0: weekly target reached: searches wait for next Monday.
        if (typeof weeklyTargetHit === 'function' && weeklyTargetHit(weekPts(readPtsHistory(), todayKey()), state.weeklyTarget)) {
            const weekUntil = weekResetAt(now);
            return 'Weekly target reached · ' + fmtPts(state.weeklyTarget) + ' pts · resumes ' + formatDayTime(weekUntil) + ' (' + fmtWait(weekUntil - now) + ').';
        }
        // 3.9.0: quiet hours: searches wait for the window to end.
        if (typeof quietNow === 'function') {
            const quietUntil = quietNow(now, state);
            if (quietUntil) return 'Quiet hours · resumes at ' + formatTime(quietUntil) + ' (' + fmtClock(quietUntil - now) + ').';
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
        if (state.paused || state.autoPaused) return (state.autoPaused && state.pausedUntil && Date.now() < state.pausedUntil) ? (state.pausedKind === 'snooze' ? 'Paused for ' + snoozeLabel(state.snoozeMin) : 'Paused until tomorrow') : 'Paused';
        if (state.running && typeof weekendOffNow === 'function' && weekendOffNow(Date.now(), state)) return 'Weekend off';
        if (state.running && typeof dailyTargetHit === 'function' && dailyTargetHit(stats.today, state.dailyTarget)) return 'Target reached';
        if (state.running && typeof weeklyTargetHit === 'function' && weeklyTargetHit(weekPts(readPtsHistory(), todayKey()), state.weeklyTarget)) return 'Weekly target reached';
        if (state.running) {
            if (typeof quietNow === 'function' && quietNow(Date.now(), state)) return 'Quiet hours';
            if (state.nextAt && Date.now() < state.nextAt) return 'Next search in ' + fmtClock(state.nextAt - Date.now());
            return 'Searching…';
        }
        if (state.dailyOnly) return 'Working…';
        const now = Date.now();
        if (state.lastNoCreditAt && state.autoCooldownUntil && now < state.autoCooldownUntil && now - state.lastNoCreditAt < NO_CREDIT_COOLDOWN_MS) return 'Searches are not counting now.';
        if (typeof weekendOffNow === 'function' && weekendOffNow(now, state)) return 'Weekend off';
        if (typeof dailyTargetHit === 'function' && dailyTargetHit(stats.today, state.dailyTarget)) return 'Target reached';
        if (typeof weeklyTargetHit === 'function' && weeklyTargetHit(weekPts(readPtsHistory(), todayKey()), state.weeklyTarget)) return 'Weekly target reached';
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
        if (refs.quickPill) refs.quickPill.hidden = !state.quickOnly;
        if (refs.quickBtn) {
            refs.quickBtn.setAttribute('aria-pressed', state.quickOnly ? 'true' : 'false');
            refs.quickBtn.classList.toggle('on', !!state.quickOnly);
        }
        if (refs.card) refs.card.setAttribute('data-quick', state.quickOnly ? 'true' : 'false');
        if (refs.signinWarn) {
            const needSignIn = state.paused === 'signin' || (typeof bingSignedOut !== 'undefined' && bingSignedOut && stats.signedIn !== false);
            refs.signinWarn.hidden = !needSignIn;
        }
        // 3.0.9: the suspended banner stays until the account is back.
        const suspNow = (typeof suspendedNow === 'function' && !!suspendedNow()) || !!state.suspended || state.paused === 'suspended';
        if (refs.suspBanner) refs.suspBanner.hidden = !suspNow;
        if (refs.cta) refs.cta.hidden = suspNow;
        if (refs.appealCard) refs.appealCard.hidden = !suspNow;
        if (refs.warmupCard) refs.warmupCard.hidden = !(typeof warmupNow === 'function' && warmupNow());
        if (suspNow) startBackTimer(); else stopBackTimer();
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
        ['desktopCount', 'mobileCount', 'minMs', 'maxMs', 'dailyTarget', 'weeklyTarget'].forEach(function (key) {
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
        if (refs.progress) refs.progress.setAttribute('data-hit', hp.hit ? 'true' : 'false');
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
        paintYearMap();
        paintDiag();
        paintEarnMore();
        paintAgent();
        paintWarmup();
        paintHealth();
        paintForecast();
        paintSources();
        paintStreakAlert();
        paintStreakRestore();
        paintWeekRecap();
        paintRepoAgent();
        if (refs.autoDay) {
            refs.autoDay.setAttribute('aria-pressed', state.autoDaily ? 'true' : 'false');
            refs.autoDay.classList.toggle('on', !!state.autoDaily);
        }
        if (refs.tabTitleBtn) {
            refs.tabTitleBtn.setAttribute('aria-pressed', state.tabTitle ? 'true' : 'false');
            refs.tabTitleBtn.classList.toggle('on', !!state.tabTitle);
        }
        if (refs.quietBtn) {
            refs.quietBtn.setAttribute('aria-pressed', state.quietHours ? 'true' : 'false');
            refs.quietBtn.classList.toggle('on', !!state.quietHours);
            if (refs.quietLabel) refs.quietLabel.textContent = 'quiet hours ' + String(state.quietFrom).padStart(2, '0') + '–' + String(state.quietTo).padStart(2, '0');
        }
        if (refs.quietWin) {
            const pi = quietPresetAt(state.quietFrom, state.quietTo);
            const custom = refs.quietWin.querySelector('option[value="custom"]');
            if (pi < 0) {
                if (!custom) refs.quietWin.appendChild(el('option', { value: 'custom', text: quietWindowText(state.quietFrom, state.quietTo) }));
                else custom.textContent = quietWindowText(state.quietFrom, state.quietTo);
                refs.quietWin.value = 'custom';
            } else {
                if (custom) custom.remove();
                refs.quietWin.value = String(pi);
            }
        }
        if (refs.weekendBtn) {
            refs.weekendBtn.setAttribute('aria-pressed', state.weekendOff ? 'true' : 'false');
            refs.weekendBtn.classList.toggle('on', !!state.weekendOff);
        }
        if (refs.pauseUntil) {
            const pu = !!(state.autoPaused && state.pausedUntil && Date.now() < state.pausedUntil);
            refs.pauseUntil.setAttribute('aria-pressed', pu ? 'true' : 'false');
            refs.pauseUntil.classList.toggle('on', pu);
        }
        if (refs.snoozeBtn) {
            const sn = !!(state.autoPaused && state.pausedKind === 'snooze' && state.pausedUntil && Date.now() < state.pausedUntil);
            refs.snoozeBtn.setAttribute('aria-pressed', sn ? 'true' : 'false');
            refs.snoozeBtn.classList.toggle('on', sn);
            const sl = refs.snoozeBtn.querySelector('.sn-label');
            if (sl) sl.textContent = 'pause ' + snoozeLabel(state.snoozeMin);
        }
        if (refs.snoozeWin) {
            const si = snoozePresetAt(state.snoozeMin);
            const customOpt = refs.snoozeWin.querySelector('option[value="custom"]');
            if (si < 0) {
                if (!customOpt) refs.snoozeWin.appendChild(el('option', { value: 'custom', text: snoozeLabel(state.snoozeMin) }));
                else customOpt.textContent = snoozeLabel(state.snoozeMin);
                refs.snoozeWin.value = 'custom';
            } else {
                if (customOpt) customOpt.remove();
                refs.snoozeWin.value = String(si);
            }
        }
        if (refs.resetSettingsBtn) {
            const armed = Date.now() < resetArmUntil;
            refs.resetSettingsBtn.classList.toggle('armed', armed);
            refs.resetSettingsBtn.setAttribute('aria-pressed', armed ? 'true' : 'false');
            const rl = refs.resetSettingsBtn.querySelector('.rs-label');
            if (rl) rl.textContent = armed ? 'press again to reset' : 'reset settings';
        }
        if (refs.customQueries && refs.customQueries.value !== (state.customQueries || '')) refs.customQueries.value = state.customQueries || '';
        if (refs.customCount) {
            const cw = parseCustomQueries(state.customQueries).length;
            refs.customCount.textContent = cw === 0 ? 'no words' : (cw + (cw === 1 ? ' word' : ' words'));
            if (refs.clearWords) refs.clearWords.hidden = cw === 0;
        }
        if (refs.wordPack) {
            const wi = wordPackAt(state.customQueries);
            refs.wordPack.value = wi >= 0 ? String(wi) : 'custom';
        }
        if (refs.tierCard) {
            const ti = tierInfo(stats.tier, stats.tierLevel);
            refs.tierCard.hidden = !ti.on;
            if (ti.on) {
                refs.tierName.textContent = ti.name;
                refs.tierLine.textContent = ti.line;
                refs.tierCard.setAttribute('data-level', String(ti.level));
                const tn = tierNext(stats.tier, stats.month, stats.tierLevel);
                if (refs.tierNext) refs.tierNext.textContent = tn.on ? tn.line : '';
                const tp = tierPerks(stats.tier, stats.tierLevel, stats.monthlyBonuses);
                if (refs.tierPerks) refs.tierPerks.textContent = tp.on ? tp.line : '';
                const ts = stampLine(stats.stamps);
                if (refs.tierStamps) refs.tierStamps.textContent = ts.on ? ts.line : '';
            }
        }
        if (refs.gapPreset) {
            const gi = gapPresetAt(state.minMs, state.maxMs);
            refs.gapPreset.value = gi >= 0 ? String(gi) : 'custom';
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
        pushExtBadge();
    }

    // 3.16.0: the extension icon shows today's points. The status goes to the
    // extension background only when the numbers change.
    let extBadgeKey = '';
    function pushExtBadge() {
        if (typeof window === 'undefined' || !window.__RA_EXT__ || typeof window.__RA_EXT_BADGE__ !== 'function') return;
        if (stats.today == null) return;
        const b = {
            today: Number(stats.today) || 0,
            dailySetDone: stats.dailySetDone != null ? Number(stats.dailySetDone) : null,
            dailySetMax: stats.dailySetMax != null ? Number(stats.dailySetMax) : null,
            streak: stats.streak != null ? Number(stats.streak) : null,
            autoPaused: !!state.autoPaused,
            planLeft: (typeof todayPlan === 'function' ? todayPlan(stats, null).left : null)
        };
        const key = [b.today, b.dailySetDone, b.dailySetMax, b.streak, b.autoPaused ? 1 : 0, b.planLeft].join('|');
        if (key === extBadgeKey) return;
        extBadgeKey = key;
        try { window.__RA_EXT_BADGE__(b); } catch (e) { /* optional */ }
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
            GM_registerMenuCommand('Pause until tomorrow', function () { pauseUntilTomorrow(); });
            GM_registerMenuCommand('Pause for 1 hour', function () { snoozeAuto(); });
            GM_registerMenuCommand('Run daily tasks now', function () { runDailyNow(); });
            GM_registerMenuCommand('Run AI agent round now', function () { agentRunNow(); });
            GM_registerMenuCommand('Travel mode: note 1 hour later', function () {
                state.travelShift = (Number(state.travelShift) || 0) + 1;
                if (state.travelShift > 12) state.travelShift = -12;
                try { save(); } catch (e) { /* optional */ }
                flashStatus('Travel mode: ' + (state.travelShift > 0 ? '+' : '') + state.travelShift + ' h');
            });
            GM_registerMenuCommand('Travel mode: off', function () {
                state.travelShift = 0;
                try { save(); } catch (e) { /* optional */ }
                flashStatus('Travel mode: off');
            });
            GM_registerMenuCommand('Turn the done sound on or off', function () {
                state.soundOn = !state.soundOn;
                try { save(); } catch (e) { /* optional */ }
                flashStatus('Done sound: ' + (state.soundOn ? 'on' : 'off'));
            });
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

