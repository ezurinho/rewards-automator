#!/usr/bin/env node
// Build the Windows desktop app: dist/RewardsAutomator.exe.
// It embeds rewards-automator.user.js and desktop/Shim.js, so the exe runs
// the same automation without Tampermonkey. Uses the C# compiler that comes
// with Windows (.NET Framework 4.x), no other tools needed.
//
// Usage: node tools/build-desktop.mjs [--out path]

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
let out = path.join(root, 'dist', 'RewardsAutomator.exe');
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out' && i + 1 < args.length) out = path.resolve(args[i + 1]);
}

const cscCandidates = [
  'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe',
  'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe'
];
const csc = cscCandidates.find((p) => fs.existsSync(p));
if (!csc) {
  console.error('build-desktop: csc.exe not found (Windows .NET Framework 4.x is needed)');
  process.exit(1);
}

const sources = ['Cdp.cs', 'BrowserHost.cs', 'GmHost.cs', 'Program.cs', 'MainForm.cs'].map((f) => path.join(root, 'desktop', f));
for (const s of sources) {
  if (!fs.existsSync(s)) {
    console.error('build-desktop: missing ' + s);
    process.exit(1);
  }
}
const script = path.join(root, 'rewards-automator.user.js');
const shim = path.join(root, 'desktop', 'Shim.js');
const manifest = path.join(root, 'desktop', 'app.manifest');
fs.mkdirSync(path.dirname(out), { recursive: true });

// 3.0.6: the exe version follows the userscript version, so the window and
// the log show the same number as the script.
const scriptText = fs.readFileSync(script, 'utf8');
const verMatch = scriptText.match(/@version\s+([0-9][0-9.]*)/);
const version = verMatch ? verMatch[1] : '0.0.0';
const verParts = version.split('.').map((n) => parseInt(n, 10) || 0);
while (verParts.length < 4) verParts.push(0);
const assemblyInfo = path.join(path.dirname(out), 'AssemblyInfo.g.cs');
fs.writeFileSync(assemblyInfo, [
  'using System.Reflection;',
  '[assembly: AssemblyTitle("Rewards Automator")]',
  '[assembly: AssemblyProduct("Rewards Automator")]',
  '[assembly: AssemblyVersion("' + verParts.slice(0, 4).join('.') + '")]',
  '[assembly: AssemblyFileVersion("' + verParts.slice(0, 4).join('.') + '")]',
  ''
].join('\n'), 'utf8');

const cscArgs = [
  '/nologo',
  '/target:winexe',
  '/optimize+',
  '/out:' + out,
  '/win32manifest:' + manifest,
  '/r:System.dll',
  '/r:System.Core.dll',
  '/r:System.Windows.Forms.dll',
  '/r:System.Drawing.dll',
  '/r:System.Net.Http.dll',
  '/r:System.Web.Extensions.dll',
  '/r:System.Management.dll',
  '/resource:' + script + ',RewardsAutomator.user.js',
  '/resource:' + shim + ',RewardsAutomator.shim.js'
].concat(sources).concat([assemblyInfo]);

try {
  execFileSync(csc, cscArgs, { cwd: root, stdio: 'inherit' });
} catch (e) {
  console.error('build-desktop: compile failed');
  process.exit(1);
}

const bytes = fs.readFileSync(out);
const sha = createHash('sha256').update(bytes).digest('hex');
console.log(JSON.stringify({ ok: true, out, bytes: bytes.length, sha256: sha }, null, 2));
