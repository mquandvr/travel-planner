#!/usr/bin/env node
'use strict';

/**
 * Dependency Graph, Circular Runtime Import & DDD Layer Checker (inspired by dependency-cruiser).
 * - Detects runtime circular dependencies (ignores `import type` pure type cycles).
 * - Enforces DDD layer direction: domain -> (never ui/application), core -> (never features/themes/events).
 * Zero dependencies, O(V + E) DFS (~25ms).
 */

const fs = require('fs');
const path = require('path');
const { ROOT, walkFiles, relPath, stripComments, lineNumberAt, parseCliFlags, emitReport } = require('./check-common');

function resolveLocalImport(fromAbs, spec, existingSet) {
    if (!spec || !spec.startsWith('.')) return null;
    const baseDir = path.dirname(fromAbs);
    const candidates = [
        path.resolve(baseDir, spec),
        path.resolve(baseDir, spec + '.ts'),
        path.resolve(baseDir, spec + '.js'),
        path.resolve(baseDir, spec, 'index.ts'),
        path.resolve(baseDir, spec, 'index.js'),
    ];
    for (const c of candidates) {
        const rel = relPath(c);
        if (existingSet.has(rel)) return rel;
    }
    return null;
}

function runDepsCheck(targetDir = path.join(ROOT, 'src')) {
    const findings = [];
    const tsFiles = walkFiles(targetDir, ['.ts', '.js']).filter((f) => !f.endsWith('.d.ts') && !f.endsWith('template_data.js'));
    const existingSet = new Set(tsFiles.map((f) => relPath(f)));
    const graph = new Map();

    for (const abs of tsFiles) {
        const rel = relPath(abs);
        const raw = fs.readFileSync(abs, 'utf-8');
        const clean = stripComments(raw);
        const edges = [];

        // Match ES imports / re-exports, skipping `import type` and `export type`
        for (const m of clean.matchAll(/^[ \t]*(import|export)\s+(type\s+)?([\s\S]*?)from\s+['"]([^'"]+)['"]/gm)) {
            const isTypeOnly = Boolean(m[2]);
            const spec = m[4];
            const target = resolveLocalImport(abs, spec, existingSet);
            if (!target) continue;

            // Layer rules apply to both runtime and type imports where appropriate
            const line = lineNumberAt(raw, m.index);

            if (rel.startsWith('src/core/') && /^src\/(features|themes|events|common)\//.test(target)) {
                findings.push({
                    severity: 'error',
                    rule: 'dep-core-boundary',
                    file: rel,
                    line,
                    message: `Core module must not import outside src/core/: ${target}`,
                });
            }

            if (rel.startsWith('src/common/') && /^src\/(features|services|app|themes|events)\//.test(target)) {
                findings.push({
                    severity: 'error',
                    rule: 'dep-common-boundary',
                    file: rel,
                    line,
                    message: `Common module must only import from src/core/ or src/common/: ${target}`,
                });
            }

            if (/^src\/features\/[^/]+\/domain\//.test(rel) && /^src\/features\/[^/]+\/(ui|application)\//.test(target)) {
                findings.push({
                    severity: 'error',
                    rule: 'dep-domain-layer',
                    file: rel,
                    line,
                    message: `Domain layer must not depend on ui/application layer: ${target}`,
                });
            }

            if (!isTypeOnly) {
                edges.push({ target, line });
            }
        }
        graph.set(rel, edges);
    }

    // DFS cycle detection for runtime circular dependencies
    const state = new Map(); // 0/undef = unvisited, 1 = visiting, 2 = visited
    const stack = [];
    const reportedCycles = new Set();

    function dfs(node) {
        state.set(node, 1);
        stack.push(node);
        for (const { target, line } of graph.get(node) || []) {
            const st = state.get(target) || 0;
            if (st === 1) {
                const idx = stack.indexOf(target);
                const cycle = [...stack.slice(idx), target];
                const sig = [...cycle].slice(0, -1).sort().join('|');
                if (!reportedCycles.has(sig)) {
                    reportedCycles.add(sig);
                    findings.push({
                        severity: 'error',
                        rule: 'dep-no-circular',
                        file: node,
                        line,
                        message: `Runtime circular dependency: ${cycle.join(' -> ')}`,
                    });
                }
            } else if (st === 0) {
                dfs(target);
            }
        }
        stack.pop();
        state.set(node, 2);
    }

    for (const node of graph.keys()) {
        if (!state.get(node)) dfs(node);
    }

    return {
        findings,
        meta: {
            modulesScanned: graph.size,
            cyclesFound: reportedCycles.size,
        },
    };
}

if (require.main === module) {
    const flags = parseCliFlags();
    const target = flags.target ? path.resolve(flags.target) : path.join(ROOT, 'src');
    const started = Date.now();
    const { findings, meta } = runDepsCheck(target);
    const report = emitReport('check-deps', findings, { ...meta, durationMs: Date.now() - started }, flags);
    process.exit(report.ok ? 0 : 1);
}

module.exports = { runDepsCheck };
