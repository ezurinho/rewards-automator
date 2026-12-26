'use strict';

// 2.45.0 checks (no browser, no network): auto-update hardening.
// 1) the header points Tampermonkey at the latest release asset, not main;
// 2) every update URL is pinned to the release tag (asset, sums, raw fallback);
// 3) SHA-256 works with crypto.subtle and with a pure-JS fallback;
// 4) the download is fail-closed: checksum, version and tag must all match;
// 5) rollback remembers the last good version and verifies the old tag;
// 6) tools/release.mjs --dry-run plans the release with the right files.

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

const sha = (buf) => createHash('sha256').update(Buffer.from(buf)).digest('hex');
const scriptOf = (version) => new Uint8Array(Buffer.from('// ==UserScript==\n// @name Rewards Automator\n// @version      ' + version + '\n// ==/UserScript==\n', 'utf8'));
const sumOf = (hash) => hash + ' *rewards-automator.user.js\n';

const makeUpdate = (opts) => {
  const calls = { assign: [], text: [], buf: [] };
  const asset = 'https://github.com/ezurinho/rewards-automator/releases/download/v9.9.9/rewards-automator.user.js';
  const updateState = {
    state: 'newer', latest: '9.9.9', url: 'https://github.com/ezurinho/rewards-automator/releases/tag/v9.9.9',
    asset: asset, sums: 'https://github.com/ezurinho/rewards-automator/releases/download/v9.9.9/SHA256SUMS.txt',
    notes: '', via: 'api'
  };
  const deps = {
    updateState: updateState,
    updateShown: () => opts.shown !== false,
    paintUpdate: () => {},
    fetchTextRetry: (url, tries, done) => {
      calls.text.push(url);
      const r = opts.text ? opts.text(url, calls.text.length) : null;
      if (r && r.ok) done(true, r.text); else done(false, '');
    },
    fetchBufferRetry: (url, tries, onProgress, done) => {
      calls.buf.push(url);
      const r = opts.buf ? opts.buf(url) : null;
      if (r && r.ok) { if (onProgress) onProgress(1, 2); done(true, r.buf, ''); }
      else done(false, null, (r && r.err) || 'network error');
    },
    sha256Hex: (buf, done) => done(opts.hash ? opts.hash(buf) : sha(buf)),
    location: { assign: (u) => calls.assign.push(u) }
  };
  const factory = new Function('deps', `
    let updateDownload = { state: 'idle', got: 0, total: 0, note: '' };
    const updateState = deps.updateState;
    const UPDATE_ASSET = 'https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js';
    const UPDATE_SUMS = 'https://github.com/ezurinho/rewards-automator/releases/latest/download/SHA256SUMS.txt';
    const UPDATE_RAW_BASE = 'https://raw.githubusercontent.com/ezurinho/rewards-automator/';
    const UPDATE_RAW = UPDATE_RAW_BASE + 'main/rewards-automator.user.js';
    const updateShown = deps.updateShown;
    const paintUpdate = deps.paintUpdate;
    const fetchTextRetry = deps.fetchTextRetry;
    const fetchBufferRetry = deps.fetchBufferRetry;
    const sha256Hex = deps.sha256Hex;
    const location = deps.location;
    ${extractFn('compareVersions')}
    ${extractFn('releaseUrl')}
    ${extractFn('rawTagUrl')}
    ${extractFn('versionInMeta')}
    ${extractFn('bufText')}
    ${extractFn('parseShaSums')}
    ${extractFn('startUpdateDownload')}
    return { start: startUpdateDownload, get: () => updateDownload };
  `);
  const api = factory(deps);
  api.start(opts.target);
  return { dl: api.get(), calls: calls, asset: asset };
};

test('2.45.0: header points Tampermonkey at the latest release asset and keeps the silent grants', () => {
  const header = source.slice(0, source.indexOf('// ==/UserScript=='));
  assert.match(header, /@version\s+3\.12\.0/);
  assert.match(source, /const VERSION = '3.12.0';/);
  assert.match(header, /@updateURL\s+https:\/\/github\.com\/ezurinho\/rewards-automator\/releases\/latest\/download\/rewards-automator\.user\.js/);
  assert.match(header, /@downloadURL\s+https:\/\/github\.com\/ezurinho\/rewards-automator\/releases\/latest\/download\/rewards-automator\.user\.js/);
  assert.doesNotMatch(header, /@updateURL\s+https:\/\/raw\.githubusercontent\.com/);
  assert.doesNotMatch(header, /@downloadURL\s+https:\/\/raw\.githubusercontent\.com/);
  for (const host of ['api.github.com', 'github.com', 'raw.githubusercontent.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']) {
    assert.match(header, new RegExp('@connect\\s+' + host.replace(/\./g, '\\.')), 'connect ' + host);
  }
  for (const grant of ['GM_getValue', 'GM_setValue', 'GM_registerMenuCommand', 'GM_xmlhttpRequest', 'GM_openInTab']) {
    assert.match(header, new RegExp('@grant\\s+' + grant), 'grant ' + grant);
  }
  assert.match(header, /@match\s+https:\/\/www\.bing\.com\/\*/);
  assert.match(header, /@match\s+https:\/\/rewards\.bing\.com\/\*/);
});

test('2.45.0: releaseUrl and rawTagUrl pin every file to the release tag', () => {
  const fns = new Function('UPDATE_RAW_BASE', extractFn('releaseUrl') + '\n' + extractFn('rawTagUrl') + '\nreturn { releaseUrl: releaseUrl, rawTagUrl: rawTagUrl };')(
    'https://raw.githubusercontent.com/ezurinho/rewards-automator/'
  );
  assert.equal(fns.releaseUrl('2.45.0', 'rewards-automator.user.js'), 'https://github.com/ezurinho/rewards-automator/releases/download/v2.45.0/rewards-automator.user.js');
  assert.equal(fns.releaseUrl('2.45.0', 'SHA256SUMS.txt'), 'https://github.com/ezurinho/rewards-automator/releases/download/v2.45.0/SHA256SUMS.txt');
  assert.equal(fns.releaseUrl('', 'SHA256SUMS.txt'), 'https://github.com/ezurinho/rewards-automator/releases/latest/download/SHA256SUMS.txt');
  assert.equal(fns.rawTagUrl('2.45.0', 'SHA256SUMS.txt'), 'https://raw.githubusercontent.com/ezurinho/rewards-automator/v2.45.0/SHA256SUMS.txt');
  assert.equal(fns.rawTagUrl('2.45.0', 'rewards-automator.user.js'), 'https://raw.githubusercontent.com/ezurinho/rewards-automator/v2.45.0/rewards-automator.user.js');
  assert.equal(fns.rawTagUrl('', 'SHA256SUMS.txt'), 'https://raw.githubusercontent.com/ezurinho/rewards-automator/main/SHA256SUMS.txt');
});

test('2.45.0: updateFromApi and updateFromMeta never fall back to a mutable latest or main URL', () => {
  const fns = new Function('VERSION', 'UPDATE_TAG', extractFn('compareVersions') + '\n' + extractFn('shortNotes') + '\n' + extractFn('releaseUrl') + '\n' + extractFn('versionInMeta') + '\n' + extractFn('updateFromApi') + '\n' + extractFn('updateFromMeta') + '\nreturn { updateFromApi: updateFromApi, updateFromMeta: updateFromMeta };')(
    '2.45.0', 'https://github.com/ezurinho/rewards-automator/releases/tag/v'
  );
  const api = fns.updateFromApi({ tag_name: 'v2.46.0', body: '- New thing\n' });
  assert.equal(api.state, 'newer');
  assert.equal(api.asset, 'https://github.com/ezurinho/rewards-automator/releases/download/v2.46.0/rewards-automator.user.js');
  assert.equal(api.sums, 'https://github.com/ezurinho/rewards-automator/releases/download/v2.46.0/SHA256SUMS.txt');
  const meta = fns.updateFromMeta('// ==UserScript==\n// @version 2.46.0\n// ==/UserScript==\n');
  assert.equal(meta.state, 'newer');
  assert.equal(meta.asset, 'https://github.com/ezurinho/rewards-automator/releases/download/v2.46.0/rewards-automator.user.js');
  assert.equal(meta.sums, 'https://github.com/ezurinho/rewards-automator/releases/download/v2.46.0/SHA256SUMS.txt');
  assert.equal(fns.updateFromApi({ tag_name: 'v2.45.0' }).state, 'latest');
  assert.equal(fns.updateFromMeta('// @version 2.45.0').state, 'latest');
});

test('2.45.0: pure-JS SHA-256 matches Node crypto on empty, short, block-edge and long inputs', () => {
  const k = source.match(/const SHA256_K = \[[\s\S]*?\];/);
  assert.ok(k, 'SHA256_K is in the userscript');
  const sha256Bytes = new Function(k[0] + '\n' + extractFn('sha256Bytes') + '\nreturn sha256Bytes;')();
  const inputs = [
    Buffer.alloc(0),
    Buffer.from('abc', 'utf8'),
    Buffer.from('hola ñ 🎉', 'utf8'),
    Buffer.alloc(55, 0x61),
    Buffer.alloc(56, 0x61),
    Buffer.alloc(63, 0x61),
    Buffer.alloc(64, 0x61),
    Buffer.alloc(65, 0x61),
    Buffer.alloc(1000, 0x5a),
    Buffer.from(Array.from({ length: 256 }, (_, i) => i))
  ];
  for (const buf of inputs) {
    assert.equal(sha256Bytes(new Uint8Array(buf)), sha(buf), 'len ' + buf.length);
  }
  assert.equal(sha256Bytes(new Uint8Array(Buffer.from('abc'))), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sha256Bytes(new Uint8Array(0)), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
});

test('2.45.0: sha256Hex uses crypto.subtle when present and falls back to pure JS when it is missing or fails', async () => {
  const k = source.match(/const SHA256_K = \[[\s\S]*?\];/)[0];
  const body = k + '\n' + extractFn('hexOf') + '\n' + extractFn('sha256Bytes') + '\n' + extractFn('sha256Hex') + '\nreturn sha256Hex;';
  const buf = new Uint8Array(Buffer.from('abc', 'utf8'));
  const want = sha(buf);

  const withSubtle = new Function('crypto', body)(globalThis.crypto);
  const gotSubtle = await new Promise((resolve) => withSubtle(buf, resolve));
  assert.equal(gotSubtle, want, 'crypto.subtle path');

  const noSubtle = new Function('crypto', body)(undefined);
  const gotFallback = await new Promise((resolve) => noSubtle(buf, resolve));
  assert.equal(gotFallback, want, 'no crypto.subtle: pure-JS fallback');

  const rejectSubtle = new Function('crypto', body)({ subtle: { digest: () => Promise.reject(new Error('blocked')) } });
  const gotReject = await new Promise((resolve) => rejectSubtle(buf, resolve));
  assert.equal(gotReject, want, 'rejected subtle: pure-JS fallback');

  const throwSubtle = new Function('crypto', body)({ subtle: { digest: () => { throw new Error('blocked'); } } });
  const gotThrow = await new Promise((resolve) => throwSubtle(buf, resolve));
  assert.equal(gotThrow, want, 'throwing subtle: pure-JS fallback');

  const bad = new Function('crypto', body)(undefined);
  const gotBad = await new Promise((resolve) => bad(null, resolve));
  assert.equal(gotBad, sha(Buffer.alloc(0)), 'null buffer hashes as empty');
});

test('2.45.0: bufText reads the userscript header and tolerates bad input', () => {
  const bufText = new Function(extractFn('bufText') + '\nreturn bufText;')();
  assert.equal(bufText(scriptOf('2.45.0')), '// ==UserScript==\n// @name Rewards Automator\n// @version      2.45.0\n// ==/UserScript==\n');
  assert.equal(bufText(new Uint8Array(Buffer.from('hola ñ', 'utf8'))), 'hola ñ');
  assert.equal(bufText(null), '');
  assert.equal(bufText(undefined), '');
});

test('2.45.0: update installs only when checksum and file version both match', () => {
  const buf = scriptOf('9.9.9');
  const ok = makeUpdate({
    text: () => ({ ok: true, text: sumOf(sha(buf)) }),
    buf: () => ({ ok: true, buf: buf })
  });
  assert.equal(ok.dl.state, 'ok');
  assert.match(ok.dl.note, /^sha256 /);
  assert.deepEqual(ok.calls.assign, [ok.asset]);
  assert.deepEqual(ok.calls.buf, [ok.asset]);

  const badHash = makeUpdate({
    text: () => ({ ok: true, text: sumOf('b'.repeat(64)) }),
    buf: () => ({ ok: true, buf: buf })
  });
  assert.equal(badHash.dl.state, 'error');
  assert.equal(badHash.dl.note, 'checksum mismatch · download again');
  assert.deepEqual(badHash.calls.assign, []);

  const oldFile = scriptOf('9.9.8');
  const badVersion = makeUpdate({
    text: () => ({ ok: true, text: sumOf(sha(oldFile)) }),
    buf: () => ({ ok: true, buf: oldFile })
  });
  assert.equal(badVersion.dl.state, 'error');
  assert.equal(badVersion.dl.note, 'version mismatch · download again', 'a file with another version is refused even with a matching checksum');
  assert.deepEqual(badVersion.calls.assign, []);

  const noVersion = new Uint8Array(Buffer.from('// no header here\n', 'utf8'));
  const missing = makeUpdate({
    text: () => ({ ok: true, text: sumOf(sha(noVersion)) }),
    buf: () => ({ ok: true, buf: noVersion })
  });
  assert.equal(missing.dl.state, 'error');
  assert.equal(missing.dl.note, 'version mismatch · download again');
  assert.deepEqual(missing.calls.assign, []);
});

test('2.45.0: checksum fallback stays on the release tag and never reads main', () => {
  const buf = scriptOf('9.9.9');
  const tagSums = 'https://raw.githubusercontent.com/ezurinho/rewards-automator/v9.9.9/SHA256SUMS.txt';
  const ok = makeUpdate({
    text: (url) => (url.indexOf(tagSums + '?t=') === 0 ? { ok: true, text: sumOf(sha(buf)) } : { ok: false }),
    buf: () => ({ ok: true, buf: buf })
  });
  assert.equal(ok.dl.state, 'ok');
  assert.deepEqual(ok.calls.assign, [ok.asset]);
  assert.ok(ok.calls.text.some((u) => u.indexOf(tagSums + '?t=') === 0), 'raw checksum is tag-pinned');
  assert.ok(!ok.calls.text.some((u) => u.indexOf('/main/') >= 0), 'no main URL in the checksum path');

  const none = makeUpdate({
    text: () => ({ ok: false }),
    buf: () => ({ ok: true, buf: buf })
  });
  assert.equal(none.dl.state, 'error');
  assert.equal(none.dl.note, 'checksum unavailable · retry');
  assert.deepEqual(none.calls.buf, [], 'no checksum: the file is not downloaded');
  assert.deepEqual(none.calls.assign, []);
  assert.ok(!none.calls.text.some((u) => u.indexOf('/main/') >= 0), 'no main URL when the tag checksum is missing');
});

test('2.45.0: raw script fallback is tag-pinned, checksummed and version-checked', () => {
  const buf = scriptOf('9.9.9');
  const rawScript = 'https://raw.githubusercontent.com/ezurinho/rewards-automator/v9.9.9/rewards-automator.user.js';
  const rawSums = 'https://raw.githubusercontent.com/ezurinho/rewards-automator/v9.9.9/SHA256SUMS.txt';
  const ok = makeUpdate({
    text: (url) => (url.indexOf(rawSums + '?t=') === 0 ? { ok: true, text: sumOf(sha(buf)) } : { ok: false }),
    buf: (url) => (url.indexOf(rawScript + '?t=') === 0 ? { ok: true, buf: buf } : { ok: false, err: 'HTTP 404' })
  });
  assert.equal(ok.dl.state, 'ok');
  assert.equal(ok.calls.assign.length, 1);
  assert.ok(ok.calls.assign[0].startsWith(rawScript + '?t='), 'installs the exact tag-pinned URL that was verified');
  assert.equal(ok.calls.assign[0], ok.calls.buf[ok.calls.buf.length - 1]);

  const wrong = scriptOf('9.9.8');
  const bad = makeUpdate({
    text: (url) => (url.indexOf(rawSums + '?t=') === 0 ? { ok: true, text: sumOf(sha(wrong)) } : { ok: false }),
    buf: (url) => (url.indexOf(rawScript + '?t=') === 0 ? { ok: true, buf: wrong } : { ok: false, err: 'HTTP 404' })
  });
  assert.equal(bad.dl.state, 'error');
  assert.equal(bad.dl.note, 'version mismatch · download again');
  assert.deepEqual(bad.calls.assign, []);
});

test('2.45.0: rollback target verifies the old tag and installs only that exact version', () => {
  const old = scriptOf('9.9.8');
  const oldAsset = 'https://github.com/ezurinho/rewards-automator/releases/download/v9.9.8/rewards-automator.user.js';
  const oldSums = 'https://github.com/ezurinho/rewards-automator/releases/download/v9.9.8/SHA256SUMS.txt';
  const target = { latest: '9.9.8', asset: oldAsset, sums: oldSums };
  const ok = makeUpdate({
    target: target,
    text: (url) => (url === oldSums ? { ok: true, text: sumOf(sha(old)) } : { ok: false }),
    buf: (url) => (url === oldAsset ? { ok: true, buf: old } : { ok: false })
  });
  assert.equal(ok.dl.state, 'ok');
  assert.deepEqual(ok.calls.assign, [oldAsset]);

  const newer = scriptOf('9.9.9');
  const bad = makeUpdate({
    target: target,
    text: (url) => (url === oldSums ? { ok: true, text: sumOf(sha(newer)) } : { ok: false }),
    buf: (url) => (url === oldAsset ? { ok: true, buf: newer } : { ok: false })
  });
  assert.equal(bad.dl.state, 'error');
  assert.equal(bad.dl.note, 'version mismatch · download again', 'rollback refuses a file that is not the target version');
  assert.deepEqual(bad.calls.assign, []);

  const event = makeUpdate({
    target: { type: 'click' },
    shown: false,
    text: () => ({ ok: true, text: sumOf(sha(old)) }),
    buf: () => ({ ok: true, buf: old })
  });
  assert.equal(event.dl.state, 'idle', 'a non-target object never starts a download');
  assert.deepEqual(event.calls.text, []);
  assert.deepEqual(event.calls.assign, []);
});

test('2.45.0: markVersionGood remembers the previous good version and prevGoodVersion only goes back', () => {
  const store = {};
  const fns = new Function('GM_getValue', 'GM_setValue', 'VERSION', 'GOOD_KEY', 'PREV_KEY', 'compareVersions',
    extractFn('markVersionGood') + '\n' + extractFn('prevGoodVersion') + '\nreturn { markVersionGood: markVersionGood, prevGoodVersion: prevGoodVersion };')(
    (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = v; }, '2.45.0', 'ra_good_v1', 'ra_prev_good_v1',
    new Function(extractFn('compareVersions') + '\nreturn compareVersions;')()
  );
  fns.markVersionGood();
  assert.equal(store.ra_good_v1, '2.45.0');
  assert.equal(store.ra_prev_good_v1, undefined, 'first boot has no previous version');
  assert.equal(fns.prevGoodVersion(), '');

  store.ra_good_v1 = '2.44.0';
  fns.markVersionGood();
  assert.equal(store.ra_good_v1, '2.45.0');
  assert.equal(store.ra_prev_good_v1, '2.44.0');
  assert.equal(fns.prevGoodVersion(), '2.44.0');

  fns.markVersionGood();
  assert.equal(store.ra_prev_good_v1, '2.44.0', 'same version keeps the previous good one');

  store.ra_prev_good_v1 = '2.46.0';
  assert.equal(fns.prevGoodVersion(), '', 'a newer version is not a rollback target');
  store.ra_prev_good_v1 = '2.45.0';
  assert.equal(fns.prevGoodVersion(), '', 'the current version is not a rollback target');
});

test('2.45.0: startRollback builds the old tag target and the menu exposes it', () => {
  const calls = [];
  const store = { ra_prev_good_v1: '2.44.0' };
  const startRollback = new Function('GM_getValue', 'VERSION', 'PREV_KEY', 'compareVersions', 'releaseUrl', 'startUpdateDownload', 'updateDownload',
    extractFn('prevGoodVersion') + '\n' + extractFn('startRollback') + '\nreturn startRollback;')(
    (k, d) => (k in store ? store[k] : d), '2.45.0', 'ra_prev_good_v1',
    new Function(extractFn('compareVersions') + '\nreturn compareVersions;')(),
    new Function(extractFn('releaseUrl') + '\nreturn releaseUrl;')(),
    (target) => calls.push(target), { state: 'ok', got: 0, total: 0, note: '' }
  );
  startRollback();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].latest, '2.44.0');
  assert.equal(calls[0].asset, 'https://github.com/ezurinho/rewards-automator/releases/download/v2.44.0/rewards-automator.user.js');
  assert.equal(calls[0].sums, 'https://github.com/ezurinho/rewards-automator/releases/download/v2.44.0/SHA256SUMS.txt');
  assert.match(source, /GM_registerMenuCommand\('Roll back to v' \+ prevGood, function \(\) \{ startRollback\(\); \}\);/);
  assert.match(source, /setTimeout\(markVersionGood, 5000\);/);
});

test('2.45.0: release files match and tools/release.mjs --dry-run plans the release', () => {
  const script = fs.readFileSync(path.join(root, 'rewards-automator.user.js'));
  const hash = createHash('sha256').update(script).digest('hex');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8').replace(/\r\n/g, '\n');
  const zipName = 'rewards-automator-extension-3.12.0.zip';
  const zipPath = path.join(root, 'dist', zipName);
  const zipRel = path.join(root, '_rel', zipName);
  const zipBuf = fs.readFileSync(fs.existsSync(zipPath) ? zipPath : zipRel);
  const zipHash = createHash('sha256').update(zipBuf).digest('hex');
  assert.equal(sums.trim(), hash + ' *rewards-automator.user.js\n' + zipHash + ' *' + zipName);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), script.toString('utf8'));
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8').replace(/\r\n/g, '\n').trim(), sums.trim());
  assert.ok(fs.readFileSync(zipRel).equals(zipBuf), '_rel carries the same extension zip');

  const out = execFileSync(process.execPath, [path.join(root, 'tools', 'release.mjs'), '--dry-run'], { cwd: root, encoding: 'utf8' });
  const plan = JSON.parse(out);
  assert.equal(plan.version, '3.12.0');
  assert.equal(plan.tag, 'v3.12.0');
  assert.equal(plan.title, 'rewards-automator 3.12.0');
  const hasExe = fs.existsSync(path.join(root, 'dist', 'RewardsAutomator.exe'));
  assert.deepEqual(plan.assets, hasExe ? ['rewards-automator.user.js', zipName, 'SHA256SUMS.txt', 'RewardsAutomator.exe'] : ['rewards-automator.user.js', zipName, 'SHA256SUMS.txt']);
  assert.equal(plan.sha256, hash);
  assert.equal(plan.zipSha256, zipHash);
  assert.match(plan.notes, /^## 3\.12\.0 /);
  assert.equal(plan.dryRun, true);
});
