#!/usr/bin/env node
// Build the Windows desktop app: dist/RewardsAutomator.exe.
// It embeds rewards-automator.user.js, desktop/Shim.js and the WebView2 SDK
// (the app's own window for sign in and the panel), so the exe runs the same
// automation without Tampermonkey and without a separate browser window.
// Uses the C# compiler that comes with Windows (.NET Framework 4.x), no other
// tools needed.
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

const sources = ['Cdp.cs', 'BrowserHost.cs', 'GmHost.cs', 'Program.cs', 'Ui.cs', 'WebWindow.cs', 'MainForm.cs'].map((f) => path.join(root, 'desktop', f));
for (const s of sources) {
  if (!fs.existsSync(s)) {
    console.error('build-desktop: missing ' + s);
    process.exit(1);
  }
}
// 3.43.0: build the userscript from src/ first, so the exe embeds the current modules.
execFileSync(process.execPath, [path.join(root, 'tools', 'build-userscript.mjs')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
const script = path.join(root, 'rewards-automator.user.js');
const shim = path.join(root, 'desktop', 'Shim.js');
const manifest = path.join(root, 'desktop', 'app.manifest');
fs.mkdirSync(path.dirname(out), { recursive: true });

// 3.0.7: the WebView2 SDK (managed DLLs + native loader) is embedded in the
// exe. The first build downloads the NuGet package once into desktop/lib.
const WV2_VERSION = '1.0.4402.50';
const libDir = path.join(root, 'desktop', 'lib');
const wv2Files = {
  core: path.join(libDir, 'Microsoft.Web.WebView2.Core.dll'),
  winforms: path.join(libDir, 'Microsoft.Web.WebView2.WinForms.dll'),
  loader: path.join(libDir, 'WebView2Loader.dll')
};
if (!fs.existsSync(wv2Files.core) || !fs.existsSync(wv2Files.winforms) || !fs.existsSync(wv2Files.loader)) {
  fs.mkdirSync(libDir, { recursive: true });
  const nupkg = path.join(libDir, 'wv2.nupkg');
  console.log('build-desktop: downloading WebView2 SDK ' + WV2_VERSION + ' ...');
  execFileSync('curl', ['-sL', '-o', nupkg, 'https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/' + WV2_VERSION], { stdio: 'inherit' });
  const tarExe = process.platform === 'win32' && fs.existsSync('C:/Windows/System32/tar.exe') ? 'C:/Windows/System32/tar.exe' : 'tar';
  execFileSync(tarExe, ['-xf', path.basename(nupkg)], { cwd: libDir, stdio: 'inherit' });
  fs.copyFileSync(path.join(libDir, 'lib', 'net462', 'Microsoft.Web.WebView2.Core.dll'), wv2Files.core);
  fs.copyFileSync(path.join(libDir, 'lib', 'net462', 'Microsoft.Web.WebView2.WinForms.dll'), wv2Files.winforms);
  fs.copyFileSync(path.join(libDir, 'runtimes', 'win-x64', 'native', 'WebView2Loader.dll'), wv2Files.loader);
  fs.rmSync(path.join(libDir, 'lib'), { recursive: true, force: true });
  fs.rmSync(path.join(libDir, 'runtimes'), { recursive: true, force: true });
  fs.rmSync(nupkg, { force: true });
}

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
  '/r:' + wv2Files.core,
  '/r:' + wv2Files.winforms,
  '/resource:' + script + ',RewardsAutomator.user.js',
  '/resource:' + shim + ',RewardsAutomator.shim.js',
  '/resource:' + wv2Files.core + ',RewardsAutomator.WebView2.Core.dll',
  '/resource:' + wv2Files.winforms + ',RewardsAutomator.WebView2.WinForms.dll',
  '/resource:' + wv2Files.loader + ',RewardsAutomator.WebView2Loader.dll'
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
