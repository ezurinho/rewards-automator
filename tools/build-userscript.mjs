#!/usr/bin/env node
// 3.43.0: build rewards-automator.user.js from the src/ modules.
//   node tools/build-userscript.mjs          # write the userscript
//   node tools/build-userscript.mjs --check  # fail if the file is stale
// The modules are plain script fragments inside one IIFE: 00-header.js opens
// the IIFE and 99-boot.js closes it. They are joined in name order, so the
// output is the same single file Tampermonkey and the extension load.
// No dependencies.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const outFile = path.join(root, 'rewards-automator.user.js');
const check = process.argv.includes('--check');

const names = fs.readdirSync(srcDir).filter((f) => f.endsWith('.js')).sort();
if (names.length < 2) { console.error('build-userscript: src/ has no modules'); process.exit(1); }
const parts = names.map((name) => ({ name, text: fs.readFileSync(path.join(srcDir, name), 'utf8').replace(/\r\n/g, '\n') }));
if (!parts[0].text.startsWith('// ==UserScript==')) { console.error('build-userscript: ' + parts[0].name + ' must open the userscript header'); process.exit(1); }
if (!parts[parts.length - 1].text.trimEnd().endsWith('})();')) { console.error('build-userscript: ' + parts[parts.length - 1].name + ' must close the IIFE'); process.exit(1); }
for (const p of parts) {
  if (!p.text.endsWith('\n')) { console.error('build-userscript: ' + p.name + ' must end with a newline'); process.exit(1); }
}
const out = parts.map((p) => p.text).join('');
const sha = createHash('sha256').update(out).digest('hex');
const current = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : '';
if (check) {
  if (current !== out) {
    console.error('build-userscript: rewards-automator.user.js is stale: run node tools/build-userscript.mjs');
    process.exit(1);
  }
  console.log(JSON.stringify({ ok: true, stale: false, modules: names.length, bytes: Buffer.byteLength(out), sha256: sha }));
  process.exit(0);
}
if (current !== out) fs.writeFileSync(outFile, out);
console.log(JSON.stringify({ ok: true, modules: names.length, bytes: Buffer.byteLength(out), sha256: sha, changed: current !== out }));
