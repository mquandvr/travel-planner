#!/usr/bin/env node
'use strict';

/**
 * Performance Budget, 0-Byte Lazy Loading, Asset Bloat & Hot-Path Checker.
 * Zero dependencies, fast (~150ms), supports --json and --strict.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const {
    ROOT, walkFiles, relPath, listSubdirs,
    stripComments, lineNumberAt, parseCliFlags, emitReport,
} = require('./check-common');

const BUDGET = {
    startupRawKB: 550,      // bundle.min.js + index.min.css raw budget
    imageWarnKB: 250,       // single image warn threshold
    imageErrorKB: 600,      // single image error threshold
    fontErrorKB: 250,       // single woff2 font error threshold
};

function fileSizeInfo(abs) {
    const buf = fs.readFileSync(abs);
    const gz = zlib.gzipSync(buf, { level: 6 });
    return {
        rawBytes: buf.length,
        rawKB: Number((buf.length / 1024).toFixed(1)),
        gzipKB: Number((gz.length / 1024).toFixed(1)),
    };
}

function runPerfCheck() {
    const findings = [];
    const metrics = {
        startup: null,
        distPresent: false,
        largestAssets: [],
    };

    const distDir = path.join(ROOT, 'dist-web');
    const bundlePath = path.join(distDir, 'bundle.min.js');
    const cssPath = path.join(distDir, 'index.min.css');
    const htmlPath = path.join(distDir, 'index.html');
    const swPath = path.join(distDir, 'sw.js');

    if (fs.existsSync(bundlePath) && fs.existsSync(cssPath) && fs.existsSync(htmlPath)) {
        metrics.distPresent = true;
        const jsInfo = fileSizeInfo(bundlePath);
        const cssInfo = fileSizeInfo(cssPath);
        const totalRawKB = Number((jsInfo.rawKB + cssInfo.rawKB).toFixed(1));
        const totalGzipKB = Number((jsInfo.gzipKB + cssInfo.gzipKB).toFixed(1));

        metrics.startup = {
            bundleRawKB: jsInfo.rawKB,
            bundleGzipKB: jsInfo.gzipKB,
            cssRawKB: cssInfo.rawKB,
            cssGzipKB: cssInfo.gzipKB,
            totalRawKB,
            totalGzipKB,
            budgetRawKB: BUDGET.startupRawKB,
        };

        if (totalRawKB > BUDGET.startupRawKB) {
            findings.push({
                severity: 'error',
                rule: 'perf-startup-budget',
                file: 'dist-web/',
                line: 0,
                message: `Startup payload ${totalRawKB} KB (${totalGzipKB} KB gzip) exceeds budget ${BUDGET.startupRawKB} KB.`,
            });
        }

        // 0-byte lazy loading contract on dist-web/index.html
        const distHtml = fs.readFileSync(htmlPath, 'utf-8');
        const forbiddenEager = [
            'seasonal-base.css',
            ...listSubdirs('src/events').map((e) => `events/${e}`),
            ...listSubdirs('src/themes').filter((t) => t !== 'default-theme').map((t) => `themes/${t}`),
        ];
        for (const token of forbiddenEager) {
            if (distHtml.includes(token)) {
                findings.push({
                    severity: 'error',
                    rule: 'perf-0byte-lazy',
                    file: 'dist-web/index.html',
                    line: 0,
                    message: `Lazy asset "${token}" must NOT be eagerly referenced in dist-web/index.html.`,
                });
            }
        }

        // Optional PWA checks: enforce sw.js / non-blocking CSS here when enabled
    } else {
        findings.push({
            severity: 'warn',
            rule: 'perf-dist-missing',
            file: 'dist-web/',
            line: 0,
            message: 'dist-web/ not built yet; run `npm run build:web` to verify exact startup payload budget.',
        });
    }

    // Asset size checks (images & fonts in src/)
    const assetFiles = walkFiles(path.join(ROOT, 'src'), ['.jpg', '.jpeg', '.png', '.webp', '.svg', '.woff2']);
    const assetSizes = [];
    for (const abs of assetFiles) {
        const rel = relPath(abs);
        const kb = Number((fs.statSync(abs).size / 1024).toFixed(1));
        assetSizes.push({ file: rel, kb });
        if (/\.(jpg|jpeg|png|webp)$/i.test(rel)) {
            if (kb > BUDGET.imageErrorKB) {
                findings.push({ severity: 'error', rule: 'perf-image-size', file: rel, line: 0, message: `Image is ${kb} KB (> ${BUDGET.imageErrorKB} KB limit). Compress before shipping.` });
            } else if (kb > BUDGET.imageWarnKB) {
                findings.push({ severity: 'warn', rule: 'perf-image-size', file: rel, line: 0, message: `Image is ${kb} KB (> ${BUDGET.imageWarnKB} KB). Consider optimizing.` });
            }
        } else if (rel.endsWith('.woff2') && kb > BUDGET.fontErrorKB) {
            findings.push({ severity: 'error', rule: 'perf-font-size', file: rel, line: 0, message: `Font ${rel} is ${kb} KB (> ${BUDGET.fontErrorKB} KB).` });
        }
    }
    metrics.largestAssets = assetSizes.sort((a, b) => b.kb - a.kb).slice(0, 5);

    // Hot-path layout thrash guard: check input/scroll listeners for unguarded sync layout reads
    const tsFiles = walkFiles(path.join(ROOT, 'src'), ['.ts']);
    for (const abs of tsFiles) {
        const rel = relPath(abs);
        const raw = fs.readFileSync(abs, 'utf-8');
        const clean = stripComments(raw);
        for (const m of clean.matchAll(/addEventListener\s*\(\s*['"](?:input|scroll)['"]\s*,\s*(?:\([^)]*\)|[a-zA-Z0-9_]+)\s*=>\s*\{([\s\S]{0,400}?)\}/g)) {
            const body = m[1];
            const hasReflowRead = /\.(scrollHeight|offsetHeight|getBoundingClientRect)\b/.test(body);
            const hasThrottle = /(requestAnimationFrame|schedule|debounce|setTimeout)/i.test(body);
            if (hasReflowRead && !hasThrottle) {
                findings.push({
                    severity: 'warn',
                    rule: 'perf-hotpath-reflow',
                    file: rel,
                    line: lineNumberAt(raw, m.index),
                    message: 'Sync layout read inside input/scroll listener without rAF/debounce; risk of main-thread jank.',
                });
            }
        }
    }

    return { findings, metrics };
}

if (require.main === module) {
    const flags = parseCliFlags();
    const started = Date.now();
    const { findings, metrics } = runPerfCheck();
    const report = emitReport('check-perf', findings, { ...metrics, durationMs: Date.now() - started }, flags);
    process.exit(report.ok ? 0 : 1);
}

module.exports = { runPerfCheck, BUDGET };
