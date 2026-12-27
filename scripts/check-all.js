#!/usr/bin/env node
'use strict';

/**
 * Unified Parallel Pre-Flight Gate Orchestrator (Hybrid Rust oxlint + Node Static/Perf/A11y + Test Gate).
 * Runs external checks (oxlint, unslop detect.js, typecheck, unit/cft tests) in parallel to minimize wall-clock time.
 *
 * Usage:
 *   node scripts/check-all.js          # Full gate (static + Rust oxlint + perf + a11y + tsc + test)
 *   node scripts/check-all.js --fast   # Static + Rust oxlint + perf only (~0.25s, skips tsc & node --test)
 *   node scripts/check-all.js --live   # Also run headless Playwright Perf/A11y audit if Playwright is installed
 *   node scripts/check-all.js --json   # Compact machine-readable JSON summary (minimal tokens)
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { ROOT } = require('./checks/check-common');
const { runRulesCheck } = require('./checks/check-rules');
const { runDocsCheck } = require('./checks/check-docs');
const { runPatternsCheck } = require('./checks/check-patterns');
const { runCleanOopCheck } = require('./checks/check-clean-oop');
const { runDepsCheck } = require('./checks/check-deps');
const { runI18nCheck } = require('./checks/check-i18n');
const { runCssTokensCheck } = require('./checks/check-css-tokens');
const { runDeadCodeCheck } = require('./checks/check-dead-code');
const { runSecurityCheck } = require('./checks/check-security-xss');
const { runDomContractsCheck } = require('./checks/check-dom-contracts');
const { runStaticA11yPerf, runLiveHeadlessAudit } = require('./checks/check-a11y-perf-auto');
const { runPerfCheck } = require('./checks/check-perf');

function findUnslopDetectJs() {
    const candidates = [
        path.join(ROOT, '.agents/skills/unslop-anything/scripts/detect.js'),
        path.join(os.homedir(), '.agents/skills/unslop-anything/scripts/detect.js'),
    ];
    return candidates.find((p) => fs.existsSync(p)) || null;
}

function findOxlintBin() {
    const binName = process.platform === 'win32' ? 'oxlint.cmd' : 'oxlint';
    const local = path.join(ROOT, 'node_modules', '.bin', binName);
    return fs.existsSync(local) ? local : null;
}

function spawnAsync(cmd, args, opts = {}) {
    return new Promise((resolve) => {
        const started = Date.now();
        const useShell = Boolean(opts.shell);
        const child = useShell
            ? spawn(`${cmd} ${args.join(' ')}`, { cwd: ROOT, shell: true, stdio: ['ignore', 'pipe', 'pipe'] })
            : spawn(cmd, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });

        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (d) => { stdout += d; });
        child.stderr.on('data', (d) => { stderr += d; });

        const timer = setTimeout(() => {
            if (process.platform === 'win32' && child.pid) {
                try { spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
            }
            try { child.kill('SIGKILL'); } catch { /* ignore */ }
            resolve({ status: 1, stdout, stderr: stderr + '\nTimed out', durationMs: Date.now() - started });
        }, opts.timeout || 90000);
        timer.unref?.();

        child.on('close', (code) => {
            clearTimeout(timer);
            resolve({ status: code ?? 1, stdout, stderr, durationMs: Date.now() - started });
        });
        child.on('error', (err) => {
            clearTimeout(timer);
            resolve({ status: 1, stdout, stderr: String(err), durationMs: Date.now() - started });
        });
    });
}

async function runCommandStep(name, cmd, args) {
    const isWinCmd = process.platform === 'win32' && (cmd === 'npm' || cmd.endsWith('.cmd'));
    const res = await spawnAsync(cmd, args, { shell: isWinCmd });
    const ok = res.status === 0;
    const output = (res.stdout + '\n' + res.stderr).trim();
    return {
        name,
        ok,
        errors: ok ? 0 : 1,
        warnings: 0,
        durationMs: res.durationMs,
        output: ok ? '' : output.split(/\r?\n/).slice(-25).join('\n'),
    };
}

async function runOxlintStep() {
    const bin = findOxlintBin();
    if (!bin) {
        return { name: 'oxlint-rust', ok: true, skipped: true, errors: 0, warnings: 0, durationMs: 0, findings: [] };
    }
    const isWin = process.platform === 'win32';
    const cmd = isWin ? `"${bin}"` : bin;
    const res = await spawnAsync(cmd, ['--format', 'json', 'src'], { shell: isWin, timeout: 60000 });
    let diagnostics = [];
    try {
        const parsed = JSON.parse(res.stdout || '{}');
        diagnostics = Array.isArray(parsed.diagnostics) ? parsed.diagnostics : [];
    } catch {
        // Fallback if non-JSON output
    }
    const errors = diagnostics.filter((d) => d.severity === 'error');
    const warnings = diagnostics.filter((d) => d.severity !== 'error');
    const ok = res.status === 0 && errors.length === 0;
    return {
        name: 'oxlint-rust',
        ok,
        errors: ok ? 0 : Math.max(errors.length, 1),
        warnings: warnings.length,
        durationMs: res.durationMs,
        findings: errors.slice(0, 10).map((d) => ({
            severity: 'error',
            rule: d.code || 'oxlint',
            file: d.filename || 'src',
            line: d.labels?.[0]?.span?.line || 0,
            message: d.message || 'oxlint error',
        })),
        output: !ok && errors.length === 0 ? (res.stderr || res.stdout).trim().slice(0, 400) : '',
    };
}

async function runDetectStep() {
    const detectPath = findUnslopDetectJs();
    if (!detectPath) {
        return { name: 'unslop-detect', ok: true, skipped: true, errors: 0, warnings: 0, durationMs: 0, findings: [] };
    }
    const res = await spawnAsync(process.execPath, [
        detectPath,
        'src/index.html', 'src/main.css', 'src/core/ui/styles/', 'src/features/',
        '--platform', 'web', '--json',
    ], { timeout: 60000 });

    let findings = [];
    try {
        const parsed = JSON.parse(res.stdout || '{}');
        findings = Array.isArray(parsed.findings) ? parsed.findings : [];
    } catch {
        findings = res.status === 0 ? [] : [{ severity: 'error', rule: 'detect-parse', message: (res.stderr || res.stdout || '').slice(0, 200) }];
    }
    const ok = res.status === 0 && findings.length === 0;
    return { name: 'unslop-detect', ok, errors: findings.length, warnings: 0, durationMs: res.durationMs, findings };
}

function wrapStaticStep(name, fn) {
    const t0 = Date.now();
    const res = fn();
    const findings = res.findings || [];
    const errors = findings.filter((f) => f.severity === 'error');
    const warnings = findings.filter((f) => f.severity === 'warn');
    return {
        name,
        ok: errors.length === 0,
        errors: errors.length,
        warnings: warnings.length,
        durationMs: Date.now() - t0,
        startup: res.metrics ? res.metrics.startup : undefined,
        findings: errors,
    };
}

async function runAll(argv = process.argv.slice(2)) {
    const fast = argv.includes('--fast');
    const live = argv.includes('--live');
    const json = argv.includes('--json');
    const startedAll = Date.now();

    // Launch external subprocesses in parallel while Node static checks run synchronously
    const asyncTasks = [
        runOxlintStep(),
        runDetectStep(),
    ];
    if (live) {
        asyncTasks.push((async () => {
            const t0 = Date.now();
            const liveRes = await runLiveHeadlessAudit();
            const errors = (liveRes.findings || []).filter((f) => f.severity === 'error');
            const warnings = (liveRes.findings || []).filter((f) => f.severity === 'warn');
            return {
                name: 'live-a11y-perf',
                ok: errors.length === 0,
                skipped: liveRes.skipped,
                errors: errors.length,
                warnings: warnings.length,
                durationMs: Date.now() - t0,
                findings: errors,
            };
        })());
    }
    if (!fast) {
        asyncTasks.push(runCommandStep('typecheck', 'npm', ['run', 'typecheck']));
        asyncTasks.push(runCommandStep('unit-cft-tests', 'npm', ['test']));
    }

    const staticSteps = [
        wrapStaticStep('check-rules', () => runRulesCheck()),
        wrapStaticStep('check-docs', () => runDocsCheck()),
        wrapStaticStep('check-patterns', () => runPatternsCheck()),
        wrapStaticStep('check-clean-oop', () => runCleanOopCheck()),
        wrapStaticStep('check-deps', () => runDepsCheck()),
        wrapStaticStep('check-i18n', () => runI18nCheck()),
        wrapStaticStep('check-css-tokens', () => runCssTokensCheck()),
        wrapStaticStep('check-dead-code', () => runDeadCodeCheck()),
        wrapStaticStep('check-security', () => runSecurityCheck()),
        wrapStaticStep('check-dom', () => runDomContractsCheck()),
        wrapStaticStep('check-a11y-perf', () => runStaticA11yPerf()),
        wrapStaticStep('check-perf', () => runPerfCheck()),
    ];

    const asyncSteps = await Promise.all(asyncTasks);
    const steps = [...staticSteps, ...asyncSteps];

    const ok = steps.every((s) => s.ok);
    const totalErrors = steps.reduce((sum, s) => sum + s.errors, 0);
    const totalWarnings = steps.reduce((sum, s) => sum + s.warnings, 0);
    const durationMs = Date.now() - startedAll;

    const summary = {
        ok,
        readyForAgentTest: ok,
        mode: fast ? 'fast' : (live ? 'full+live' : 'full'),
        totalErrors,
        totalWarnings,
        durationMs,
        steps,
    };

    if (json) {
        process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
    } else {
        console.log(`\n=== Travel Planner Pre-Flight Gate (${summary.mode}) ===`);
        for (const s of steps) {
            const tag = s.skipped ? 'SKIP' : (s.ok ? 'PASS' : 'FAIL');
            const extra = s.startup ? ` [startup: ${s.startup.totalRawKB} KB raw / ${s.startup.totalGzipKB} KB gz <= ${s.startup.budgetRawKB} KB]` : '';
            console.log(`  [${tag}] ${s.name.padEnd(17)} ${String(s.errors).padStart(2)} err, ${String(s.warnings).padStart(2)} warn  (${s.durationMs}ms)${extra}`);
            if (Array.isArray(s.findings) && s.findings.length > 0) {
                for (const f of s.findings.slice(0, 10)) {
                    const loc = f.file ? `${f.file}:${f.line || 0}` : '-';
                    console.log(`         -> ${f.rule || f.id || 'issue'} (${loc}): ${f.message || f.title || ''}`);
                }
            }
            if (s.output) {
                console.log('         --- output tail ---');
                for (const line of s.output.split('\n')) console.log('         ' + line);
            }
        }
        console.log('------------------------------------------------');
        if (ok) {
            console.log(`PASS (${durationMs}ms wall-clock, ${totalWarnings} warning(s)) — Ready for Agent Test (browser QA / review).`);
        } else {
            console.log(`FAIL (${totalErrors} error(s), ${durationMs}ms) — Fix static/test errors BEFORE invoking Agent Test!`);
        }
    }

    return summary;
}

if (require.main === module) {
    runAll().then((summary) => process.exit(summary.ok ? 0 : 1));
}

module.exports = { runAll };
