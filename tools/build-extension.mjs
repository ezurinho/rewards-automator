#!/usr/bin/env node
// Build the Edge extension folder and its release zip.
//   node tools/build-extension.mjs
// 1) copies rewards-automator.user.js into extension/
// 2) writes the version into extension/manifest.json
// 3) draws the icons (16, 32, 48, 128)
// 4) zips extension/ to dist/rewards-automator-extension-<version>.zip
// 5) writes SHA256SUMS.txt and the _rel/ copies
// No dependencies.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ext = path.join(root, 'extension');
const dist = path.join(root, 'dist');
const rel = path.join(root, '_rel');

// 3.43.0: build the userscript from src/ first, so the extension always packs the current modules.
execFileSync(process.execPath, [path.join(root, 'tools', 'build-userscript.mjs')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
const script = fs.readFileSync(path.join(root, 'rewards-automator.user.js'));
const text = script.toString('utf8').replace(/\r\n/g, '\n');
const version = (text.match(/const VERSION = '([0-9][0-9.]*)';/) || [])[1] || '';
if (!version) { console.error('build-extension: VERSION not found'); process.exit(1); }

// 1) userscript copy
fs.writeFileSync(path.join(ext, 'rewards-automator.user.js'), script);

// 2) manifest version
const manifestPath = path.join(ext, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
manifest.version = version;
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

// 3) icons
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function png(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function insideRound(u, v, r) {
  const x = Math.abs(u - 0.5) - (0.5 - r);
  const y = Math.abs(v - 0.5) - (0.5 - r);
  if (x <= 0 || y <= 0) return Math.max(x, y) <= 0;
  return x * x + y * y <= r * r;
}
function trophy(u, v) {
  // cup
  if (v >= 0.21 && v <= 0.50) {
    const t = (v - 0.21) / 0.29;
    const half = 0.205 - 0.095 * t;
    if (Math.abs(u - 0.5) <= half) return true;
  }
  // handles
  for (const cx of [0.255, 0.745]) {
    const dx = u - cx; const dy = v - 0.315;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d <= 0.085 && d >= 0.052 && v <= 0.40) return true;
  }
  // stem
  if (Math.abs(u - 0.5) <= 0.036 && v >= 0.49 && v <= 0.64) return true;
  // base
  if (Math.abs(u - 0.5) <= 0.17 && v >= 0.64 && v <= 0.73) {
    const t = (v - 0.64) / 0.09;
    const half = 0.17 - 0.02 * t;
    if (Math.abs(u - 0.5) <= half) return true;
  }
  return false;
}
function icon(size) {
  const out = Buffer.alloc(size * size * 4);
  const SS = 4;
  const top = [35, 43, 59];
  const bot = [15, 18, 24];
  const brass = [233, 176, 74];
  const brassHi = [246, 205, 122];
  const brassLo = [196, 140, 48];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0; let g = 0; let b = 0; let a = 0;
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const u = (x + (sx + 0.5) / SS) / size;
          const v = (y + (sy + 0.5) / SS) / size;
          if (!insideRound(u, v, 0.22)) continue;
          let c = mix(top, bot, Math.min(1, Math.max(0, (v - 0.05) / 0.9)));
          // border
          if (!insideRound(u, v, 0.22) === false && (!insideRound(u, v, 0.195))) c = mix(c, [43, 52, 69], 0.85);
          if (trophy(u, v)) {
            const shade = 0.5 + 0.5 * Math.sin((u - 0.3) * 9);
            c = mix(brassLo, brass, Math.min(1, Math.max(0, (v - 0.2) / 0.55)));
            if (u < 0.42 && v < 0.46) c = mix(c, brassHi, 0.55);
            c = mix(c, brassHi, 0.12 * shade);
          }
          r += c[0]; g += c[1]; b += c[2]; a += 255;
        }
      }
      const n = SS * SS;
      const i = (y * size + x) * 4;
      out[i] = Math.round(r / n);
      out[i + 1] = Math.round(g / n);
      out[i + 2] = Math.round(b / n);
      out[i + 3] = Math.round(a / n);
    }
  }
  return png(size, size, out);
}
fs.mkdirSync(path.join(ext, 'icons'), { recursive: true });
for (const size of [16, 32, 48, 128]) {
  fs.writeFileSync(path.join(ext, 'icons', 'icon' + size + '.png'), icon(size));
}

// 4) zip
function zip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const crc = crc32(f.data);
    const comp = zlib.deflateRawSync(f.data, { level: 9 });
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, name, comp);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0x21, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(comp.length, 20);
    cd.writeUInt32LE(f.data.length, 24);
    cd.writeUInt16LE(name.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, name);
    offset += local.length + name.length + comp.length;
  }
  const cdBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...chunks, cdBuf, eocd]);
}
function walk(dir, base) {
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) out.push(...walk(full, base));
    else out.push({ name: path.relative(base, full).split(path.sep).join('/'), data: fs.readFileSync(full) });
  }
  return out;
}
const files = walk(ext, ext);
fs.mkdirSync(dist, { recursive: true });
const zipName = 'rewards-automator-extension-' + version + '.zip';
const zipBuf = zip(files);
fs.writeFileSync(path.join(dist, zipName), zipBuf);

// 5) SHA256SUMS.txt and _rel/
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const sums = sha(script) + ' *rewards-automator.user.js\n' + sha(zipBuf) + ' *' + zipName + '\n';
fs.writeFileSync(path.join(root, 'SHA256SUMS.txt'), sums);
fs.mkdirSync(rel, { recursive: true });
fs.writeFileSync(path.join(rel, 'rewards-automator.user.js'), script);
fs.writeFileSync(path.join(rel, 'SHA256SUMS.txt'), sums);
fs.writeFileSync(path.join(rel, zipName), zipBuf);

console.log(JSON.stringify({
  version: version,
  zip: zipName,
  zipBytes: zipBuf.length,
  zipSha256: sha(zipBuf),
  files: files.map((f) => f.name),
  userscriptSha256: sha(script)
}, null, 1));
