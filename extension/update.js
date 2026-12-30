'use strict';

// Rewards Automator 3.52.0 - update page.
// Downloads the new extension zip from the GitHub release, checks its sha256
// against SHA256SUMS.txt, writes the files into the extension folder (picked
// once with the folder picker) and reloads the extension.

const $ = (id) => document.getElementById(id);
const REPO = 'https://github.com/ezurinho/rewards-automator/releases/download/';
const VERSION_RE = /^\d+\.\d+\.\d+$/;
let info = null;
let dirHandle = null;
let version = '3.52.0';

function log(text, cls) {
  const box = $('log');
  const line = document.createElement('div');
  if (cls) line.className = cls;
  line.textContent = text;
  box.appendChild(line);
  box.scrollTop = box.scrollHeight;
}
function setLead(html) { $('lead').innerHTML = html; }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function idb() {
  return new Promise(function (resolve, reject) {
    const r = indexedDB.open('ra-update', 1);
    r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); };
    r.onsuccess = function () { resolve(r.result); };
    r.onerror = function () { reject(r.error); };
  });
}
async function idbGet(key) {
  try {
    const db = await idb();
    return await new Promise(function (res) {
      const rq = db.transaction('kv', 'readonly').objectStore('kv').get(key);
      rq.onsuccess = function () { res(rq.result || null); };
      rq.onerror = function () { res(null); };
    });
  } catch (e) { return null; }
}
async function idbSet(key, val) {
  try {
    const db = await idb();
    await new Promise(function (res) {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(val, key);
      tx.oncomplete = function () { res(true); };
      tx.onerror = function () { res(false); };
    });
  } catch (e) { /* ignore */ }
}

function u16(b, o) { return b[o] | (b[o + 1] << 8); }
function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

async function unzip(buf) {
  const b = new Uint8Array(buf);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i -= 1) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip file');
  const count = u16(b, eocd + 10);
  let off = u32(b, eocd + 16);
  const files = [];
  for (let n = 0; n < count; n += 1) {
    if (u32(b, off) !== 0x02014b50) throw new Error('bad zip directory');
    const method = u16(b, off + 10);
    const compSize = u32(b, off + 20);
    const nameLen = u16(b, off + 28);
    const extraLen = u16(b, off + 30);
    const commentLen = u16(b, off + 32);
    const localOff = u32(b, off + 42);
    const name = new TextDecoder().decode(b.subarray(off + 46, off + 46 + nameLen));
    off += 46 + nameLen + extraLen + commentLen;
    // 3.43.0: no zip entry may leave the extension folder.
    if (!name || name.startsWith('/') || name.includes('\\') || name.includes(':') || name.split('/').includes('..')) throw new Error('bad zip entry: ' + name);
    if (name.endsWith('/')) continue;
    const lNameLen = u16(b, localOff + 26);
    const lExtraLen = u16(b, localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const data = b.subarray(dataStart, dataStart + compSize);
    let out;
    if (method === 0) out = data.slice();
    else if (method === 8) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      out = new Uint8Array(await new Response(stream).arrayBuffer());
    } else throw new Error('zip method ' + method);
    files.push({ name: name, data: out });
  }
  return files;
}

async function sha256Hex(buf) {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(d)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
}

async function writeFiles(dir, files) {
  for (const f of files) {
    const parts = f.name.split('/').filter(Boolean);
    let d = dir;
    for (let i = 0; i < parts.length - 1; i += 1) d = await d.getDirectoryHandle(parts[i], { create: true });
    const fh = await d.getFileHandle(parts[parts.length - 1], { create: true });
    const w = await fh.createWritable();
    await w.write(f.data);
    await w.close();
  }
}

async function showFolder() {
  const el = $('folder');
  if (!dirHandle) { el.textContent = 'No folder picked yet.'; el.setAttribute('data-ok', 'false'); return; }
  let perm = 'prompt';
  try { perm = await dirHandle.queryPermission({ mode: 'readwrite' }); } catch (e) { perm = 'prompt'; }
  el.textContent = 'Folder: ' + dirHandle.name + (perm === 'granted' ? ' (ready)' : ' (click Update now to allow)');
  el.setAttribute('data-ok', perm === 'granted' ? 'true' : 'false');
}

async function pickFolder() {
  if (!window.showDirectoryPicker) {
    log('This browser has no folder picker. Download the zip and replace the folder by hand.', 'bad');
    return null;
  }
  try {
    const h = await window.showDirectoryPicker({ id: 'ra-ext', mode: 'readwrite' });
    dirHandle = h;
    await idbSet('dir', h);
    await showFolder();
    $('go').disabled = !(info && info.state === 'newer');
    return h;
  } catch (e) {
    log('Folder not picked: ' + String(e && e.message || e), 'bad');
    return null;
  }
}

async function ensurePermission() {
  if (!dirHandle) return false;
  try {
    let perm = await dirHandle.queryPermission({ mode: 'readwrite' });
    if (perm === 'granted') return true;
    perm = await dirHandle.requestPermission({ mode: 'readwrite' });
    return perm === 'granted';
  } catch (e) { return false; }
}

async function fetchText(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}

async function runUpdate() {
  if (!info || info.state !== 'newer') { log('Nothing to update.', 'bad'); return; }
  const latest = info.latest;
  if (!VERSION_RE.test(String(latest || ''))) { log('Bad version in the update info. Stopped.', 'bad'); return; }
  const zipName = 'rewards-automator-extension-' + latest + '.zip';
  const zipUrl = info.zip || (REPO + 'v' + latest + '/' + zipName);
  $('go').disabled = true;
  log('Downloading ' + zipName + '…');
  let buf = null;
  try {
    const r = await fetch(zipUrl, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    buf = await r.arrayBuffer();
  } catch (e) {
    log('Download failed: ' + String(e && e.message || e), 'bad');
    $('go').disabled = false;
    return;
  }
  log('Downloaded ' + buf.byteLength + ' bytes. Checking sha256…');
  let sumsText = '';
  try { sumsText = await fetchText(REPO + 'v' + latest + '/SHA256SUMS.txt'); } catch (e) { sumsText = ''; }
  if (!sumsText) {
    try { sumsText = await fetchText('https://raw.githubusercontent.com/ezurinho/rewards-automator/v' + latest + '/SHA256SUMS.txt'); } catch (e) { sumsText = ''; }
  }
  const sumFor = function (name) {
    const line = sumsText.split('\n').map(function (l) { return l.trim(); }).find(function (l) { return l.indexOf(name) >= 0; });
    return line ? line.split(/\s+/)[0].toLowerCase() : '';
  };
  const want = sumFor(zipName);
  if (!want) { log('No checksum for ' + zipName + ' in the release. Stopped.', 'bad'); $('go').disabled = false; return; }
  const got = await sha256Hex(buf);
  if (got !== want) { log('Checksum mismatch. Stopped.', 'bad'); $('go').disabled = false; return; }
  log('sha256 OK (' + got.slice(0, 12) + '…). Unzipping…');
  let files = null;
  try { files = await unzip(buf); } catch (e) { log('Bad zip: ' + String(e && e.message || e), 'bad'); $('go').disabled = false; return; }
  const script = files.find(function (f) { return f.name === 'rewards-automator.user.js'; });
  if (!script) { log('The zip has no userscript. Stopped.', 'bad'); $('go').disabled = false; return; }
  const ver = (new TextDecoder().decode(script.data).match(/@version\s+([0-9][0-9.]*)/) || [])[1] || '';
  if (ver !== latest) { log('The zip carries v' + ver + ', not v' + latest + '. Stopped.', 'bad'); $('go').disabled = false; return; }
  const wantScript = sumFor('rewards-automator.user.js');
  if (!wantScript) { log('No checksum for rewards-automator.user.js in the release. Stopped.', 'bad'); $('go').disabled = false; return; }
  const gotScript = await sha256Hex(script.data);
  if (gotScript !== wantScript) { log('Userscript checksum mismatch. Stopped.', 'bad'); $('go').disabled = false; return; }
  const man = files.find(function (f) { return f.name === 'manifest.json'; });
  if (!man) { log('The zip has no manifest.json. Stopped.', 'bad'); $('go').disabled = false; return; }
  let manVer = '';
  try { manVer = String(JSON.parse(new TextDecoder().decode(man.data)).version || ''); } catch (e) { manVer = ''; }
  if (manVer !== latest) { log('The zip manifest is v' + manVer + ', not v' + latest + '. Stopped.', 'bad'); $('go').disabled = false; return; }
  log('Userscript and manifest match v' + latest + '.');
  log('Writing ' + files.length + ' files into ' + dirHandle.name + '…');
  try {
    await writeFiles(dirHandle, files);
  } catch (e) {
    log('Write failed: ' + String(e && e.message || e), 'bad');
    $('go').disabled = false;
    return;
  }
  log('Done. Reloading the extension…', 'ok');
  setTimeout(function () { chrome.runtime.reload(); }, 600);
}

async function init() {
  try {
    const v = await new Promise(function (res) { chrome.runtime.sendMessage({ t: 'ra-version' }, function (r) { res(r && r.version ? r.version : '3.2.0'); }); });
    version = v;
  } catch (e) { /* keep */ }
  const all = await new Promise(function (res) { chrome.storage.local.get(['ra_update_v1'], function (a) { res(a || {}); }); });
  info = all.ra_update_v1 || null;
  if (!info || info.state !== 'newer' || !info.latest || !VERSION_RE.test(String(info.latest))) {
    setLead('You are up to date. This is <b>v' + esc(version) + '</b>.');
    $('pick').hidden = true;
    $('go').hidden = true;
    log('No update to install.');
    return;
  }
  setLead('New version <b>v' + esc(info.latest) + '</b> is out. This is v' + esc(version) + '.');
  if (info.notes) { $('notes').hidden = false; $('notes').textContent = info.notes; }
  const zipName = 'rewards-automator-extension-' + info.latest + '.zip';
  const zipUrl = info.zip || (REPO + 'v' + info.latest + '/' + zipName);
  $('zip').href = zipUrl;
  $('zip').hidden = false;
  dirHandle = await idbGet('dir');
  await showFolder();
  $('go').disabled = !dirHandle;
  log('Click Update now. The files are written into the folder and the extension reloads.');
}

$('pick').addEventListener('click', function () { pickFolder(); });
$('go').addEventListener('click', async function () {
  if (!dirHandle) {
    const h = await pickFolder();
    if (!h) return;
  }
  const ok = await ensurePermission();
  if (!ok) { log('The folder permission was not granted.', 'bad'); return; }
  await runUpdate();
});

init();
