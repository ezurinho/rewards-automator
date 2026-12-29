'use strict';

// 3.49.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the userscript is built from modules;
// 3) the README is short and the docs are apart;
// 4) no unsafeWindow and the test hook is gated;
// 5) the suspension guards cover every network path;
// 6) the extension background refuses while suspended;
// 7) the extension update page checks the zip, the userscript and the manifest;
// 8) the desktop updater checks the hashes and fails closed;
// 9) the gates move the version pins;
// 10) the package covers 3.49.0 and the note stays short.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');
const whats = () => new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();

test('3.43.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  const w = whats();
  assert.equal(w.length, 3);
  assert.deepEqual(w.map((x) => x.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(w[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.equal(w[1].text, 'repo agent: observe, decide, act, learn');
  assert.equal(w[2].text, 'goal milestones, copy sources, small fixes');
});

test('3.43.0: the userscript is built from modules', () => {
  const mods = fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.js')).sort();
  assert.equal(mods.length, 18, 'src has 18 modules');
  assert.equal(mods[0], '00-header.js');
  assert.equal(mods[mods.length - 1], '99-boot.js');
  const build = fs.readFileSync(path.join(root, 'tools', 'build-userscript.mjs'), 'utf8');
  assert.match(build, /\/\/ ==UserScript==/);
  assert.match(build, /--check/);
  const out = JSON.parse(execFileSync(process.execPath, [path.join(root, 'tools', 'build-userscript.mjs'), '--check'], { cwd: root, encoding: 'utf8' }));
  assert.equal(out.ok, true);
  assert.equal(out.stale, false);
  assert.equal(out.modules, 18);
  for (const tool of ['build-extension.mjs', 'build-desktop.mjs', 'release.mjs']) {
    const t = fs.readFileSync(path.join(root, 'tools', tool), 'utf8');
    assert.match(t, /build-userscript\.mjs/, tool + ' runs the userscript build');
  }
});

test('3.43.0: the README is short and the docs are apart', () => {
  const size = (f) => fs.statSync(path.join(root, f)).size;
  assert.ok(size('README.md') < 60000, 'README.md is ' + size('README.md') + ' bytes');
  assert.ok(size('CHANGELOG.md') < 20000, 'CHANGELOG.md is ' + size('CHANGELOG.md') + ' bytes');
  assert.ok(size('docs/features.md') > 40000, 'docs/features.md is ' + size('docs/features.md') + ' bytes');
  assert.ok(size('docs/changes.md') > 100000, 'docs/changes.md is ' + size('docs/changes.md') + ' bytes');
  assert.ok(size('docs/changelog-archive.md') > 100000, 'docs/changelog-archive.md is ' + size('docs/changelog-archive.md') + ' bytes');
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.match(readme, /docs\/features\.md/);
  assert.match(readme, /docs\/changes\.md/);
  const features = fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8');
  const changes = fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const audit = fs.readFileSync(path.join(root, 'docs', 'AUDIT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.43.0.md'), 'utf8');
  assert.match(features, /\*\*Audit round\*\* \(3\.43\.0\)/);
  assert.match(changes, /## What 3\.49\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(changelog, /## 3\.49\.0 - 2026-12-29/);
  assert.match(safety, /## The audit round/);
  assert.match(agentDoc, /## The audit round \(3\.43\.0\)/);
  assert.match(audit, /## 1\. The userscript is one 1\.26 MB file — real/);
  assert.match(audit, /## 2\. README 362 KB and CHANGELOG 295 KB — real/);
  assert.match(audit, /## 3\. unsafeWindow privileges and the suspension — half real/);
  assert.match(audit, /## 4\. The updater — mostly real/);
  assert.match(audit, /unsafeWindow: not real/);
  assert.match(research, /# Round 3\.43\.0/);
});

test('3.43.0: no unsafeWindow and the test hook is gated', () => {
  assert.equal(source.indexOf('unsafeWindow'), -1, 'the userscript has no unsafeWindow');
  for (const f of fs.readdirSync(path.join(root, 'src')).filter((x) => x.endsWith('.js'))) {
    assert.equal(fs.readFileSync(path.join(root, 'src', f), 'utf8').indexOf('unsafeWindow'), -1, f + ' has no unsafeWindow');
  }
  assert.match(source, /if \(typeof window !== 'undefined' && window\.__RA_GATE__ === true\) \{\n            window\.__RA_AGENT__ = \{/);
  assert.match(source, /\/\/ 3\.43\.0: the test hook is only exposed when a gate sets window\.__RA_GATE__\./);
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  const popup = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(gate, /window\.__RA_GATE__ = true;/);
  assert.match(popup, /window\.__RA_GATE__ = true;/);
  assert.match(render, /window\.__RA_GATE__ = true;/);
  assert.match(render, /window\.__RA_GATE__=true;/);
  const bg = ext('background.js');
  assert.match(bg, /chrome\.scripting\.executeScript\(\{ target: \{ tabId: tabId, frameIds: \[0\] \}, files: \['shim\.js', 'rewards-automator\.user\.js'\] \}\)/);
  assert.doesNotMatch(bg, /world:\s*'MAIN'/);
});

test('3.43.0: the suspension guards cover every network path', () => {
  const guards = [
    'function agentEarn(key) {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) return false;',
    'function agentGate(proposal, ctx) {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) return { ok: false, why: \'suspended\' };',
    'function agentApply(proposal, ctx) {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) return { ok: false, why: \'suspended\', learned: false };',
    'function agentSecondPass(now) {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) return false;',
    'function httpPost(url, body, cb, extraHeaders) {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) { cb(false); return; }',
    'function gmRequestText(url, opts) {\n        const o = opts || {};\n        return new Promise(function (resolve) {\n            if (typeof suspendedNow === \'function\' && suspendedNow()) { resolve(null); return; }',
    'function maybeDailySet() {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) return;',
    'function fetchFlightStats() {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) return;',
    'function fetchCatalog() {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) return;',
    'function maybeClaim() {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) return;',
    'if (typeof suspendedNow === \'function\' && suspendedNow()) { runCmdSeen = at; return; }',
    'function fetchStatsApi(force) {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) return;',
    'function fetchFlyoutStats(force) {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) return;',
    'async function completeDapiOffers(force) {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) return;',
    'function refreshStats(force) {\n        if (typeof suspendedNow === \'function\' && suspendedNow()) return;'
  ];
  for (const g of guards) assert.ok(source.includes(g), 'guard: ' + g.slice(0, 60));
  const count = source.split("if (typeof suspendedNow === 'function' && suspendedNow())").length - 1;
  assert.ok(count >= 27, 'the userscript has ' + count + ' suspension guards');
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /add\('suspendedBlock',/);
  assert.match(gate, /window\.GM_setValue\('ra_suspended_v1', \{ at: NOW, where: 'gate' \}\);/);
  assert.match(gate, /gmAfter === gmBefore/);
  assert.match(gate, /gmAfter2 === gmAfter \+ 1/);
});

test('3.43.0: the extension background refuses while suspended', () => {
  const bg = ext('background.js');
  assert.match(bg, /const RAW_SCRIPT = 'https:\/\/github\.com\/ezurinho\/rewards-automator\/releases\/latest\/download\/rewards-automator\.user\.js';/);
  assert.doesNotMatch(bg, /raw\.githubusercontent\.com\/ezurinho\/rewards-automator\/main\/rewards-automator\.user\.js/);
  assert.match(bg, /function isGithubUrl\(url\) \{ return \/\^https:\\\/\\\/\(\[a-z0-9-\]\+\\\.\)\?\(github\\\.com\|githubusercontent\\\.com\)\\\/\/i\.test\(String\(url \|\| ''\)\); \}/);
  assert.match(bg, /if \(suspendedFlag && !isGithubUrl\(m\.url\)\) \{ send\(\{ error: 'suspended' \}\); return; \}/);
  assert.match(bg, /if \(suspendedFlag && !isGithubUrl\(m\.url\)\) \{ send\(\{ ok: false, error: 'suspended' \}\); return true; \}/);
  assert.match(bg, /function sendCommand\(cmd\) \{\n    if \(suspendedFlag\) return Promise\.resolve\(false\);/);
  const line = bg.split('\n').find((l) => l.startsWith('function isGithubUrl(url)'));
  const fn = new Function('url', 'return ' + line.replace(/^function isGithubUrl\(url\) \{ return /, '').replace(/; \}$/, '') + ';');
  assert.equal(fn('https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js'), true);
  assert.equal(fn('https://raw.githubusercontent.com/ezurinho/rewards-automator/v3.49.0/SHA256SUMS.txt'), true);
  assert.equal(fn('https://rewards.bing.com/dashboard'), false);
  assert.equal(fn('https://www.bing.com/search?q=x'), false);
  assert.equal(fn('https://evil-github.com/x'), false);
  assert.equal(fn(''), false);
});

test('3.43.0: the extension update page checks the zip, the userscript and the manifest', async () => {
  const js = ext('update.js');
  assert.match(js, /const VERSION_RE = \/\^\\d\+\\\.\\d\+\\\.\\d\+\$\/;/);
  assert.match(js, /if \(!VERSION_RE\.test\(String\(latest \|\| ''\)\)\) \{ log\('Bad version in the update info\. Stopped\.', 'bad'\); return; \}/);
  assert.match(js, /if \(!info \|\| info\.state !== 'newer' \|\| !info\.latest \|\| !VERSION_RE\.test\(String\(info\.latest\)\)\) \{/);
  assert.match(js, /if \(!name \|\| name\.startsWith\('\/'\) \|\| name\.includes\('\\\\'\) \|\| name\.includes\(':'\) \|\| name\.split\('\/'\)\.includes\('\.\.'\)\) throw new Error\('bad zip entry: ' \+ name\);/);
  assert.match(js, /const wantScript = sumFor\('rewards-automator\.user\.js'\);/);
  assert.match(js, /if \(gotScript !== wantScript\) \{ log\('Userscript checksum mismatch\. Stopped\.', 'bad'\); \$\('go'\)\.disabled = false; return; \}/);
  assert.match(js, /const man = files\.find\(function \(f\) \{ return f\.name === 'manifest\.json'; \}\);/);
  assert.match(js, /if \(manVer !== latest\) \{ log\('The zip manifest is v' \+ manVer \+ ', not v' \+ latest \+ '\. Stopped\.', 'bad'\); \$\('go'\)\.disabled = false; return; \}/);
  const zlib = require('node:zlib');
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) { c ^= buf[i]; for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
    return (c ^ 0xffffffff) >>> 0;
  };
  const makeZip = (entries) => {
    const chunks = []; const central = []; let offset = 0;
    for (const e of entries) {
      const name = Buffer.from(e.name, 'utf8');
      const data = Buffer.from(e.data, 'utf8');
      const comp = data;
      const crc = crc32(data);
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(0, 8);
      local.writeUInt32LE(crc, 14); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
      chunks.push(local, name, comp);
      const cd = Buffer.alloc(46);
      cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0x0800, 8); cd.writeUInt16LE(0, 10);
      cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(comp.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(name.length, 28); cd.writeUInt32LE(offset, 42);
      central.push(cd, name);
      offset += local.length + name.length + comp.length;
    }
    const cdBuf = Buffer.concat(central);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10); eocd.writeUInt32LE(cdBuf.length, 12); eocd.writeUInt32LE(offset, 16);
    return Buffer.concat([...chunks, cdBuf, eocd]);
  };
  const unzipSrc = js.match(/function u16\([^\n]*\n/)[0] + js.match(/function u32\([^\n]*\n/)[0] + js.match(/async function unzip\(buf\) \{[\s\S]*?\n\}/)[0];
  const unzip = new Function('DecompressionStream', 'Blob', 'Response', 'TextDecoder', unzipSrc + '\nreturn unzip;')(DecompressionStream, Blob, Response, TextDecoder);
  const run = (entries) => {
    const z = makeZip(entries);
    return unzip(z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength));
  };
  const good = await run([{ name: 'manifest.json', data: '{"version":"3.49.0"}' }, { name: 'icons/icon16.png', data: 'PNGDATA' }]);
  assert.equal(good.length, 2);
  assert.equal(good[0].name, 'manifest.json');
  for (const bad of ['../evil.js', '/abs.js', 'a\\b.js', 'a/../b.js', 'C:evil.js']) {
    await assert.rejects(() => run([{ name: bad, data: 'x' }]), /bad zip entry/, bad + ' is rejected');
  }
});

test('3.43.0: the desktop updater checks the hashes and fails closed', () => {
  const cs = fs.readFileSync(path.join(root, 'desktop', 'Program.cs'), 'utf8');
  assert.match(cs, /public static string SumFor\(string sumsText, string name\)/);
  assert.match(cs, /string want = SumFor\(sums, "rewards-automator\.user\.js"\);/);
  assert.match(cs, /if \(want\.Length == 0\) \{ res\["error"\] = "no checksum for the userscript"; res\["ok"\] = false; res\["version"\] = ScriptVersion\(best\); return res; \}/);
  assert.match(cs, /if \(!string\.Equals\(want, fetchedSha, StringComparison\.OrdinalIgnoreCase\)\) \{ res\["error"\] = "sha256 mismatch"; res\["ok"\] = false; res\["version"\] = ScriptVersion\(best\); return res; \}/);
  assert.match(cs, /"https:\/\/github\.com\/ezurinho\/rewards-automator\/releases\/download\/v" \+ fv \+ "\/SHA256SUMS\.txt"/);
  assert.match(cs, /"https:\/\/raw\.githubusercontent\.com\/ezurinho\/rewards-automator\/v" \+ fv \+ "\/SHA256SUMS\.txt"/);
  assert.match(cs, /byte\[\] raw = await c\.GetByteArrayAsync\(url\)\.ConfigureAwait\(false\);/);
  assert.match(cs, /if \(!digest\.StartsWith\("sha256:", StringComparison\.OrdinalIgnoreCase\)\) \{ res\["error"\] = "no sha256 digest in the release"; return res; \}/);
  assert.match(cs, /if \(!Regex\.IsMatch\(latest, @"\^\[0-9\]\+\(\\\.\[0-9\]\+\)\+\$"\)\) \{ res\["error"\] = "bad version tag"; return res; \}/);
  assert.match(cs, /res\["sha256"\] = fetchedSha;/);
});

test('3.43.0: the gates move the version pins', () => {
  const gate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  assert.match(gate, /A\.version === '3\.49\.0'/);
  assert.match(gate, /wWhats === '3\.49\.0:repo agent: header fix, cooldown, context rates, explore\|3\.48\.0:repo agent: observe, decide, act, learn\|3\.47\.0:goal milestones, copy sources, small fixes'/);
  assert.match(gate, /add\('suspendedBlock',/);
  const popup = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  assert.match(popup, /payload\.version === '3\.49\.0'/);
  assert.match(popup, /payload\.whatsNew\[0\]\.v === '3\.49\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: header fix, cooldown, context rates, explore'/);
});

test('3.43.0: the package covers 3.49.0 and the note stays short', () => {
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.49.0 extension zip');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.42.0.zip')), false, 'the old zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  const note = 'New in 3.49.0: ' + whats().map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes');
});
