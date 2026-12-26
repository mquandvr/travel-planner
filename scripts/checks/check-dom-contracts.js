#!/usr/bin/env node
'use strict';

/**
 * DOM Selector Contract Checker (HTML/Templates <-> TypeScript).
 * Cross-checks static document.getElementById('foo') calls against id="foo"
 * declarations across src/index.html and all src/ components/modules.
 */

const fs = require('fs');
const path = require('path');
const { ROOT, walkFiles, relPath, stripComments, lineNumberAt, parseCliFlags, emitReport } = require('./check-common');

function collectDefinedIds(files) {
    const ids = new Set();
    for (const abs of files) {
        const raw = fs.readFileSync(abs, 'utf-8');
        // Static HTML attribute id="foo" or id='foo'
        for (const m of raw.matchAll(/\bid\s*=\s*['"]([a-zA-Z0-9_-]+)['"]/g)) {
            ids.add(m[1]);
        }
        // Programmatic el.id = 'foo'
        for (const m of raw.matchAll(/\.id\s*=\s*['"]([a-zA-Z0-9_-]+)['"]/g)) {
            ids.add(m[1]);
        }
        // Object literal { id: 'foo' } or domIds registries
        for (const m of raw.matchAll(/\bid\s*:\s*['"]([a-zA-Z0-9_-]+)['"]/g)) {
            ids.add(m[1]);
        }
    }
    return ids;
}

function runDomContractsCheck(targetDir = path.join(ROOT, 'src')) {
    const findings = [];
    const files = walkFiles(targetDir, ['.ts', '.js', '.html']);
    const idSources = [...files];
    const buildScriptPath = path.join(ROOT, 'scripts', 'build.js');
    if (path.resolve(targetDir) === path.join(ROOT, 'src') && fs.existsSync(buildScriptPath)) {
        idSources.push(buildScriptPath);
    }
    const definedIds = collectDefinedIds(idSources);

    let totalLookups = 0;
    const seenMissing = new Set();

    for (const abs of files) {
        if (!abs.endsWith('.ts') && !abs.endsWith('.js')) continue;
        const rel = relPath(abs);
        if (rel === 'src/generated_assets.js') continue;
        const raw = fs.readFileSync(abs, 'utf-8');
        const clean = stripComments(raw);

        for (const m of clean.matchAll(/document\.getElementById\(\s*['"]([a-zA-Z0-9_-]+)['"]\s*\)/g)) {
            totalLookups++;
            const id = m[1];
            if (!definedIds.has(id) && !seenMissing.has(`${rel}:${id}`)) {
                seenMissing.add(`${rel}:${id}`);
                findings.push({
                    severity: 'warn',
                    rule: 'dom-missing-id',
                    file: rel,
                    line: lineNumberAt(raw, m.index),
                    message: `getElementById('${id}') has no static id="${id}" declaration in src/ (verify if dynamically generated).`,
                });
            }
        }
    }

    return {
        findings,
        meta: {
            definedIds: definedIds.size,
            totalLookups,
        },
    };
}

if (require.main === module) {
    const flags = parseCliFlags();
    const target = flags.target ? path.resolve(flags.target) : path.join(ROOT, 'src');
    const started = Date.now();
    const { findings, meta } = runDomContractsCheck(target);
    const report = emitReport('check-dom-contracts', findings, { ...meta, durationMs: Date.now() - started }, flags);
    process.exit(report.ok ? 0 : 1);
}

module.exports = { runDomContractsCheck };
