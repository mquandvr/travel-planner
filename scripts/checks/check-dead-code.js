#!/usr/bin/env node
'use strict';

/**
 * Lightweight Dead-Code & Orphan File Checker (mini-Knip, zero dependencies).
 * Uses an O(1) in-memory file Set (zero repeated fs.existsSync syscalls, ~15ms).
 */

const fs = require('fs');
const path = require('path');
const { ROOT, walkFiles, relPath, stripComments, parseCliFlags, emitReport } = require('./check-common');

function isEntrypoint(rel) {
    if (['src/main.ts', 'src/main.css', 'src/print.css', 'src/sw.js', 'src/generated_assets.js'].includes(rel)) return true;
    if (rel.startsWith('src/config/')) return true;
    if (rel.endsWith('.d.ts')) return true;
    if (/^src\/(themes|events)\/[^/]+\/(manifest|theme|index)\.ts$/.test(rel)) return true;
    if (/^src\/(themes|events)\/[^/]+\/(theme|styles)\.css$/.test(rel)) return true;
    if (rel === 'src/core/ui/styles/seasonal-base.css') return true;
    if (rel === 'src/core/ui/styles/theme-tokens.css') return true;
    return false;
}

function collectReferencedTargets(allFiles) {
    const existing = new Set(allFiles.map((abs) => relPath(abs)));
    const refs = new Set();

    const addResolved = (fromFile, spec) => {
        if (!spec || spec.startsWith('http') || spec.startsWith('virtual:') || spec.startsWith('data:')) return;
        const baseDir = path.dirname(fromFile);
        const candidates = [
            path.resolve(baseDir, spec),
            path.resolve(baseDir, spec + '.ts'),
            path.resolve(baseDir, spec + '.js'),
            path.resolve(baseDir, spec + '.css'),
            path.resolve(baseDir, spec, 'index.ts'),
            path.resolve(ROOT, 'src', spec),
            path.resolve(ROOT, 'src', spec + '.ts'),
        ];
        for (const c of candidates) {
            const rel = relPath(c);
            if (existing.has(rel)) refs.add(rel);
        }
    };

    for (const abs of allFiles) {
        const raw = fs.readFileSync(abs, 'utf-8');
        const isCss = abs.endsWith('.css');
        const clean = stripComments(raw, isCss);

        for (const m of clean.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]\s*\)?/g)) {
            addResolved(abs, m[1]);
        }
        if (isCss) {
            for (const m of clean.matchAll(/@import\s+(?:url\()?['"]([^'"]+)['"]\)?/g)) {
                addResolved(abs, m[1]);
            }
        }
        for (const m of clean.matchAll(/(?:href|src)\s*=\s*['"]([^'"]+)['"]/g)) {
            addResolved(abs, m[1]);
        }
    }

    for (const buildFile of ['scripts/build.js', 'server.js']) {
        const abs = path.join(ROOT, buildFile);
        if (!fs.existsSync(abs)) continue;
        const text = fs.readFileSync(abs, 'utf-8');
        for (const m of text.matchAll(/['"]([^'"]+\.(?:ts|css|js))['"]/g)) {
            addResolved(path.join(ROOT, 'src', 'main.ts'), m[1]);
        }
    }
    return refs;
}

function runDeadCodeCheck(targetDir = path.join(ROOT, 'src')) {
    const findings = [];
    const allFiles = walkFiles(targetDir, ['.ts', '.js', '.css', '.html']);
    const referenced = collectReferencedTargets(allFiles);

    const checkable = allFiles.filter((abs) => /\.(ts|css)$/.test(abs));
    for (const abs of checkable) {
        const rel = relPath(abs);
        if (isEntrypoint(rel)) continue;
        if (!referenced.has(rel)) {
            findings.push({
                severity: 'warn',
                rule: 'dead-orphan-file',
                file: rel,
                line: 0,
                message: 'Source file is not imported or referenced by any entrypoint/build script.',
            });
        }
    }

    return {
        findings,
        meta: {
            filesScanned: checkable.length,
            referencedCount: referenced.size,
        },
    };
}

if (require.main === module) {
    const flags = parseCliFlags();
    const target = flags.target ? path.resolve(flags.target) : path.join(ROOT, 'src');
    const started = Date.now();
    const { findings, meta } = runDeadCodeCheck(target);
    const report = emitReport('check-dead-code', findings, { ...meta, durationMs: Date.now() - started }, flags);
    process.exit(report.ok ? 0 : 1);
}

module.exports = { runDeadCodeCheck };
