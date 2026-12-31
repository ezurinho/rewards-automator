#!/usr/bin/env node
// 3.48.0: the repo agent CLI. It imports the same core as the userscript
// (src/35-repo-agent.js) and keeps the memory in .agent/memory.json.
// 3.49.0: the status text shows the per-kind confidence, the recent rate and
// the failure streak; --no-network skips the gh CI lookup.
// 3.50.0: the env reads zip bytes for the extension package check; status
// shows the win streak and the per-scope confidence of each kind.
// 3.51.0: the env reports file size and mtime for the test-count cache; status
// shows how often exploration ran and how often it won.
// 3.53.0: status shows the probe hit rate (retries after a cooldown) and the
// observation cache keeps the previous observation summary. The agent checks
// .gitignore and the changelog archive, adds the observation delta and fades
// old failure streaks.
//
// Usage:
//   node tools/agent-cli.mjs run [--dry-run] [--json] [--no-tests] [--no-network]
//   node tools/agent-cli.mjs status [--json]
//   node tools/agent-cli.mjs reset-memory
//
// Options:
//   --root <dir>     repo folder to work on (default: this repo)
//   --memory <file>  memory file (default: <root>/.agent/memory.json)
//   --dry-run        observe, decide and report without acting or learning
//   --json           print the full result as JSON
//   --no-tests       do not run the test suite or ask for a test run
//   --no-network     skip the gh CI lookup (fast, offline)
//
// Every command is headless: child processes run with windowsHide: true.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(here, '..');
const { createRepoAgent } = require('../src/35-repo-agent.js');

function makeEnv(options) {
    const opts = options || {};
    const root = path.resolve(opts.root || defaultRoot);
    const memoryPath = opts.memory ? path.resolve(opts.memory) : path.join(root, '.agent', 'memory.json');
    const at = (rel) => path.resolve(root, rel);
    return {
        mode: 'node',
        root: root,
        memory_path: memoryPath,
        noTests: !!opts.noTests,
        noNetwork: !!opts.noNetwork,
        now: () => Date.now(),
        read(rel) {
            try { return fs.readFileSync(at(rel), 'utf8').replace(/\r\n/g, '\n'); } catch (e) { return null; }
        },
        write(rel, text) {
            try {
                const full = at(rel);
                fs.mkdirSync(path.dirname(full), { recursive: true });
                let cur = null;
                try { cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); } catch (e) { cur = null; }
                if (cur === text) return { ok: true, changed: false };
                fs.writeFileSync(full, text);
                return { ok: true, changed: true };
            } catch (e) {
                return { ok: false, changed: false, detail: String(e && e.message || e).slice(0, 160) };
            }
        },
        exists(rel) {
            try { return fs.existsSync(at(rel)); } catch (e) { return false; }
        },
        list(rel) {
            try { return fs.readdirSync(at(rel)); } catch (e) { return []; }
        },
        sha256(rel) {
            try { return createHash('sha256').update(fs.readFileSync(at(rel))).digest('hex'); } catch (e) { return null; }
        },
        stat(rel) {
            try { const st = fs.statSync(at(rel)); return { size: st.size, mtimeMs: st.mtimeMs }; } catch (e) { return null; }
        },
        readBytes(rel) {
            try { return fs.readFileSync(at(rel)); } catch (e) { return null; }
        },
        run(cmd, args, runOpts) {
            const real = cmd === 'node' ? process.execPath : cmd;
            const res = spawnSync(real, args || [], {
                cwd: root,
                encoding: 'utf8',
                windowsHide: true,
                timeout: (runOpts && runOpts.timeout) || 120000,
                maxBuffer: 32 * 1024 * 1024
            });
            return {
                ok: !res.error && res.status === 0,
                code: typeof res.status === 'number' ? res.status : -1,
                out: String(res.stdout || ''),
                err: String(res.stderr || (res.error ? res.error.message : ''))
            };
        },
        readMemoryRaw() {
            try { return fs.existsSync(memoryPath) ? fs.readFileSync(memoryPath, 'utf8') : null; } catch (e) { return null; }
        },
        writeMemoryRaw(text) {
            try {
                fs.mkdirSync(path.dirname(memoryPath), { recursive: true });
                const tmp = memoryPath + '.tmp-' + process.pid;
                fs.writeFileSync(tmp, text);
                fs.renameSync(tmp, memoryPath);
                return true;
            } catch (e) { return false; }
        },
        writeArchive(name, text) {
            try {
                const dir = path.dirname(memoryPath);
                fs.mkdirSync(dir, { recursive: true });
                fs.writeFileSync(path.join(dir, name), text);
                return true;
            } catch (e) { return false; }
        }
    };
}

export function createAgent(options) {
    return createRepoAgent(makeEnv(options));
}

export const agent = createAgent();
export const observe = (options) => agent.observe(options);
export const decide = (observation) => agent.decide(observation);
export const act = (candidate, options) => agent.act(candidate, options);
export const learn = (candidate, result) => agent.learn(candidate, result);
export const run_cycle = (options) => agent.run_cycle(options);
export const status = () => agent.status();

function parseArgs(argv) {
    const out = { command: '', dryRun: false, json: false, noTests: false, noNetwork: false, root: '', memory: '', help: false };
    const rest = [];
    for (let i = 0; i < argv.length; i += 1) {
        const a = argv[i];
        if (a === '--dry-run') out.dryRun = true;
        else if (a === '--json') out.json = true;
        else if (a === '--no-tests') out.noTests = true;
        else if (a === '--no-network') out.noNetwork = true;
        else if (a === '--help' || a === '-h') out.help = true;
        else if (a === '--root' && i + 1 < argv.length) { out.root = argv[++i]; }
        else if (a === '--memory' && i + 1 < argv.length) { out.memory = argv[++i]; }
        else if (a.startsWith('--root=')) out.root = a.slice(7);
        else if (a.startsWith('--memory=')) out.memory = a.slice(9);
        else rest.push(a);
    }
    out.command = rest[0] || '';
    return out;
}

function usage() {
    return [
        'repo agent CLI',
        '  node tools/agent-cli.mjs run [--dry-run] [--json] [--no-tests] [--no-network]',
        '  node tools/agent-cli.mjs status [--json]',
        '  node tools/agent-cli.mjs reset-memory',
        '  options: --root <dir>  --memory <file>  --no-network'
    ].join('\n');
}

function statusText(st, line, memoryPath) {
    const lines = [line];
    lines.push('wins ' + st.wins + ' · tries ' + st.tries + ' · hit rate ' + Math.round(st.hit_rate * 100) + '% · confidence ' + Math.round((st.confidence || 0) * 100) + '%');
    const kinds = Object.keys(st.per_kind || {});
    if (kinds.length) {
        lines.push('kinds: ' + kinds.map((k) => {
            const p = st.per_kind[k];
            const extra = 'conf ' + Math.round((p.confidence || 0) * 100) + '%' + (p.recent_rate != null ? ' · recent ' + Math.round(p.recent_rate * 100) + '%' : '') + (p.streak ? ' · streak ' + p.streak : '') + (p.win_streak ? ' · wins ' + p.win_streak : '');
            const ctx = p.contexts_detail ? Object.keys(p.contexts_detail).map((c) => {
                const d = p.contexts_detail[c];
                return c + ' ' + d.wins + '/' + d.tries + ' (conf ' + Math.round((d.confidence || 0) * 100) + '%)';
            }) : [];
            return k + ' ' + p.wins + '/' + p.tries + ' (' + Math.round(p.rate * 100) + '% · ' + extra + ')' + (ctx.length ? ' [' + ctx.join(' · ') + ']' : '');
        }).join(' · '));
    } else {
        lines.push('kinds: none yet');
    }
    lines.push('explored: ' + (st.explored && st.explored.tries ? st.explored.wins + '/' + st.explored.tries + ' (' + Math.round((st.explored.hit_rate || 0) * 100) + '%)' : 'none yet'));
    lines.push('probes: ' + (st.probes && st.probes.tries ? st.probes.wins + '/' + st.probes.tries + ' (' + Math.round((st.probes.hit_rate || 0) * 100) + '%)' : 'none yet'));
    lines.push('blocked: ' + (st.blocked && st.blocked.length ? st.blocked.map((b) => b.kind + ':' + b.context + ' (' + b.failures + ' fails' + (b.until ? ' until ' + b.until : ' since ' + b.since) + ')').join(' · ') : 'none'));
    lines.push('last: ' + (st.last ? st.last.ts + ' ' + st.last.kind + (st.last.ok ? ' ok' : ' failed') + ' — ' + st.last.detail : 'none yet'));
    lines.push('memory: ' + memoryPath);
    return lines.join('\n');
}

function main() {
    const args = parseArgs(process.argv.slice(2));
    if (args.help || !args.command) {
        console.log(usage());
        process.exitCode = args.command || args.help ? 0 : 2;
        return;
    }
    const instance = createAgent({ root: args.root || defaultRoot, memory: args.memory, noTests: args.noTests, noNetwork: args.noNetwork });
    if (args.command === 'run') {
        const report = instance.run_cycle({ dryRun: args.dryRun });
        if (args.json) console.log(JSON.stringify(report, null, 2));
        else console.log(report.report_line);
        if (!args.dryRun && report.chosen && report.result && report.result.ok === false) process.exitCode = 1;
        return;
    }
    if (args.command === 'status') {
        const st = instance.status();
        const line = instance.line();
        if (args.json) console.log(JSON.stringify({ line: line, memory_file: instance.memory_file, ...st }, null, 2));
        else console.log(statusText(st, line, args.root || args.memory ? path.resolve(args.memory || path.join(args.root || defaultRoot, '.agent', 'memory.json')) : path.join(defaultRoot, '.agent', 'memory.json')));
        return;
    }
    if (args.command === 'reset-memory') {
        const res = instance.reset_memory();
        if (args.json) console.log(JSON.stringify(res, null, 2));
        else console.log('memory reset' + (res.archived ? ' · archived to ' + res.archived : ''));
        return;
    }
    console.error('agent-cli: unknown command "' + args.command + '"\n' + usage());
    process.exitCode = 2;
}

const invoked = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invoked && invoked.toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
    main();
}
