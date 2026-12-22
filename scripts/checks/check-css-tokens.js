#!/usr/bin/env node
'use strict';

/**
 * CSS Design Tokens & WCAG 2.2 AA Contrast Checker.
 * - Verifies every var(--token) referenced in src/ CSS is defined in tokens/themes/components.
 * - Computes WCAG relative luminance contrast for core Light/Dark surface & ink hex pairs.
 */

const fs = require('fs');
const path = require('path');
const { ROOT, walkFiles, relPath, stripComments, lineNumberAt, parseCliFlags, emitReport } = require('./check-common');

function hexToRgb(hex) {
    let h = hex.replace(/^#/, '').trim();
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    if (h.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(h)) return null;
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance([r, g, b]) {
    const chan = [r, g, b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

function contrastRatio(hexA, hexB) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    if (!a || !b) return null;
    const l1 = relativeLuminance(a);
    const l2 = relativeLuminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function extractScopeHexTokens(cssText, isDark) {
    const map = new Map();
    const clean = stripComments(cssText, true);
    for (const m of clean.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
        const sel = m[1].trim();
        const body = m[2];
        const matchesDark = /data-color-scheme\s*=\s*["']dark["']/.test(sel);
        const matchesRoot = /:root\b/.test(sel) && !matchesDark;
        if ((isDark && matchesDark) || (!isDark && matchesRoot)) {
            for (const d of body.matchAll(/(--[a-zA-Z0-9-_]+)\s*:\s*(#[0-9a-fA-F]{3,6})\s*;/g)) {
                map.set(d[1], d[2].trim());
            }
        }
    }
    return map;
}

function extractCssVarDefs(cssFiles) {
    const defined = new Map();
    for (const abs of cssFiles) {
        const raw = fs.readFileSync(abs, 'utf-8');
        const clean = stripComments(raw, true);
        for (const m of clean.matchAll(/(--[a-zA-Z0-9-_]+)\s*:\s*([^;{}]+);/g)) {
            defined.set(m[1], relPath(abs));
        }
    }
    return { defined };
}

function runCssTokensCheck(targetDir = path.join(ROOT, 'src')) {
    const findings = [];
    const cssFiles = walkFiles(targetDir, ['.css']);
    const tsFiles = walkFiles(targetDir, ['.ts', '.js']);
    const { defined } = extractCssVarDefs(cssFiles);

    // Also collect CSS vars set dynamically via style.setProperty('--...', ...)
    for (const abs of tsFiles) {
        const clean = stripComments(fs.readFileSync(abs, 'utf-8'));
        for (const m of clean.matchAll(/setProperty\s*\(\s*['"](--[a-zA-Z0-9-_]+)['"]/g)) {
            defined.set(m[1], relPath(abs));
        }
    }

    // Check var(--foo) usages without fallback
    let totalRefs = 0;
    for (const abs of cssFiles) {
        const rel = relPath(abs);
        const raw = fs.readFileSync(abs, 'utf-8');
        const clean = stripComments(raw, true);
        for (const m of clean.matchAll(/var\(\s*(--[a-zA-Z0-9-_]+)\s*(,)?/g)) {
            totalRefs++;
            const token = m[1];
            const hasFallback = Boolean(m[2]);
            if (!defined.has(token) && !hasFallback) {
                findings.push({
                    severity: 'warn',
                    rule: 'css-undefined-token',
                    file: rel,
                    line: lineNumberAt(raw, m.index),
                    message: `CSS variable \`${token}\` is used without a fallback and has no declaration in src/.`,
                });
            }
        }
    }

    // WCAG 2.2 AA contrast check per mode (Light :root vs Dark [data-color-scheme="dark"])
    const tokenFiles = cssFiles.filter((f) => f.endsWith('theme-tokens.css'));
    const combinedTokensCss = tokenFiles.map((f) => fs.readFileSync(f, 'utf-8')).join('\n');
    const lightHex = extractScopeHexTokens(combinedTokensCss, false);
    const darkHex = extractScopeHexTokens(combinedTokensCss, true);

    const pairs = [
        ['light', lightHex, '--surface-800', '--bg-canvas', 4.5, 'Light body ink on canvas'],
        ['light', lightHex, '--surface-900', '--white', 4.5, 'Light primary ink on card'],
        ['dark', darkHex, '--surface-800', '--bg-canvas', 4.5, 'Dark body ink on canvas'],
        ['dark', darkHex, '--surface-900', '--white', 4.5, 'Dark primary ink on card'],
    ];
    const contrastChecks = [];
    for (const [mode, hexMap, fg, bg, minRatio, label] of pairs) {
        if (hexMap.has(fg) && hexMap.has(bg)) {
            const ratio = contrastRatio(hexMap.get(fg), hexMap.get(bg));
            if (ratio !== null) {
                const rounded = Number(ratio.toFixed(2));
                contrastChecks.push({ mode, label, fg, bg, ratio: rounded, minRatio });
                if (ratio < minRatio) {
                    findings.push({
                        severity: 'error',
                        rule: 'wcag-contrast-aa',
                        file: 'src/core/ui/styles/theme-tokens.css',
                        line: 0,
                        message: `${label} (${fg} ${hexMap.get(fg)} on ${bg} ${hexMap.get(bg)}) contrast is ${rounded}:1 (< ${minRatio}:1 WCAG AA).`,
                    });
                }
            }
        }
    }

    return {
        findings,
        meta: {
            cssFiles: cssFiles.length,
            definedTokens: defined.size,
            totalRefs,
            contrastChecks,
        },
    };
}

if (require.main === module) {
    const flags = parseCliFlags();
    const target = flags.target ? path.resolve(flags.target) : path.join(ROOT, 'src');
    const started = Date.now();
    const { findings, meta } = runCssTokensCheck(target);
    const report = emitReport('check-css-tokens', findings, { ...meta, durationMs: Date.now() - started }, flags);
    process.exit(report.ok ? 0 : 1);
}

module.exports = { runCssTokensCheck, contrastRatio };
