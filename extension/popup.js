'use strict';

const $ = (id) => document.getElementById(id);
let tab = null;
let status = null;
let injected = false;
let menuLoaded = false;
let updateInfo = null;
let version = '3.0.8';

function fmt(n) {
  if (n == null || !Number.isFinite(Number(n))) return '–';
  return Number(n).toLocaleString('en-US');
}
function isBingUrl(u) {
  try { return /(^|\.)bing\.com$/i.test(new URL(u).hostname); } catch (e) { return false; }
}
function send(tabId, msg) {
  return new Promise(function (resolve) {
    try {
      chrome.tabs.sendMessage(tabId, msg, function (res) {
        if (chrome.runtime.lastError) { resolve(null); return; }
        resolve(res || null);
      });
    } catch (e) { resolve(null); }
  });
}
function bg(msg) {
  return new Promise(function (resolve) {
    try {
      chrome.runtime.sendMessage(msg, function (res) {
        if (chrome.runtime.lastError) { resolve(null); return; }
        resolve(res || null);
      });
    } catch (e) { resolve(null); }
  });
}
function storageGet(keys) {
  return new Promise(function (resolve) {
    try { chrome.storage.local.get(keys, function (all) { resolve(all || {}); }); } catch (e) { resolve({}); }
  });
}

async function findTab() {
  const active = await chrome.tabs.query({ active: true, currentWindow: true });
  if (active && active[0] && isBingUrl(active[0].url || '')) return active[0];
  const all = await chrome.tabs.query({ url: ['https://www.bing.com/*', 'https://*.bing.com/*'] });
  if (all && all.length) return all[0];
  return null;
}

function paint() {
  const st = status;
  let state = 'idle';
  if (!tab) state = 'off';
  else if (!injected) state = 'idle';
  else if (st && st.paused) state = 'paused';
  else if (st && st.running) state = 'running';
  else if (st && st.dailyOnly) state = 'daily';
  $('wrap').setAttribute('data-state', state);
  const pill = $('pill');
  pill.setAttribute('data-state', state);
  pill.textContent = !tab ? 'no bing tab' : !injected ? 'not loaded' : state === 'running' ? 'running' : state === 'daily' ? 'daily tasks' : state === 'paused' ? 'paused' : 'idle';

  $('today').textContent = st && st.today != null ? fmt(st.today) : '–';
  $('left').textContent = st && st.leftPoints != null ? fmt(st.leftPoints) + ' pts' : (st && st.left != null ? st.left + ' left' : '–');
  $('dset').textContent = st && st.dailySetDone != null && st.dailySetMax != null ? st.dailySetDone + '/' + st.dailySetMax : '–';
  $('claim').textContent = st && st.claimable != null ? fmt(st.claimable) + ' pts' : '–';

  const line = $('status');
  let text = '';
  let tone = '';
  if (!tab) text = 'Open bing.com to start. The panel shows on Bing.';
  else if (!injected) text = 'Reload this page to start.';
  else if (st && st.signedIn === false) { text = 'Bing is signed out. Sign in on bing.com.'; tone = 'warn'; }
  else if (st && st.status) { text = st.status; tone = state === 'running' || state === 'daily' ? 'ok' : ''; }
  else text = 'Waiting for the numbers…';
  line.textContent = text;
  line.setAttribute('data-tone', tone);

  const running = !!(st && (st.running || st.dailyOnly));
  $('start').hidden = running;
  $('stop').hidden = !running;
  $('start').textContent = tab && !injected ? 'Reload page' : 'Start';
  $('daily').disabled = !tab || !injected;
  $('daily').style.opacity = (!tab || !injected) ? '.55' : '';

  const upd = $('upd');
  if (updateInfo && updateInfo.state === 'newer' && updateInfo.latest) {
    upd.textContent = 'Update v' + updateInfo.latest + ' ready';
    upd.setAttribute('data-new', 'true');
    upd.title = 'Open the update page';
  } else {
    upd.textContent = 'v' + version + ' · up to date';
    upd.setAttribute('data-new', 'false');
    upd.title = '';
  }
}

async function refresh() {
  tab = await findTab();
  injected = false;
  status = null;
  if (tab) {
    const res = await send(tab.id, { t: 'ra-status' });
    if (res && res.ok) { injected = true; status = res.status || null; }
  }
  paint();
  if (tab && injected && !menuLoaded) loadMenu();
}

async function loadMenu() {
  if (!tab) return;
  const res = await send(tab.id, { t: 'ra-menu-list' });
  const box = $('menu');
  box.textContent = '';
  const list = res && Array.isArray(res.list) ? res.list : [];
  menuLoaded = true;
  if (!list.length) {
    const p = document.createElement('div');
    p.className = 'empty';
    p.textContent = 'No commands yet. Reload the page.';
    box.appendChild(p);
    return;
  }
  list.forEach(function (item) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = item.name;
    b.addEventListener('click', async function () {
      await send(tab.id, { t: 'ra-menu-run', id: item.id });
      setTimeout(refresh, 500);
    });
    box.appendChild(b);
  });
}

async function command(cmd) {
  if (!tab) return;
  if (!injected) {
    try { await chrome.tabs.reload(tab.id); } catch (e) { /* ignore */ }
    window.close();
    return;
  }
  await send(tab.id, { t: 'ra-cmd', cmd: cmd });
  setTimeout(refresh, 700);
}

async function loadUpdate() {
  const all = await storageGet(['ra_update_v1']);
  updateInfo = all.ra_update_v1 || null;
  paint();
}

async function init() {
  const v = await bg({ t: 'ra-version' });
  if (v && v.version) version = v.version;
  $('ver').textContent = 'v' + version;
  await loadUpdate();
  await refresh();
  setInterval(refresh, 1500);
}

$('start').addEventListener('click', function () { command('start'); });
$('stop').addEventListener('click', function () { command('stop'); });
$('daily').addEventListener('click', function () { command('daily'); });
$('open').addEventListener('click', function () { chrome.tabs.create({ url: 'https://www.bing.com/' }); window.close(); });
$('check').addEventListener('click', async function () {
  $('check').textContent = 'checking…';
  await bg({ t: 'ra-update-check' });
  await loadUpdate();
  $('check').textContent = 'Check for updates';
});
$('upd').addEventListener('click', function () {
  if (updateInfo && updateInfo.state === 'newer') chrome.tabs.create({ url: chrome.runtime.getURL('update.html') });
});

init();
