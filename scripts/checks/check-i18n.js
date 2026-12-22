#!/usr/bin/env node
'use strict';

/**
 * Static i18n Key Coverage Checker (inspired by GitHub frontend pre-flight scripts).
 * Cross-checks every static `t('key')` and `data-i18n*="key"` reference in src/
 * against keys declared in `src/core/i18n/` (locales/*.ts or index.ts).
 */

const fs = require('fs');
const path = require('path');
const { ROOT, walkFiles, relPath, stripComments, lineNumberAt, parseCliFlags, emitReport } = require('./check-common');

function collectDefinedI18nKeys(i18nDir) {
    const keys = new Set();
    const files = walkFiles(i18nDir, ['.ts', '.js', '.json']);
    for (const abs of files) {
        const raw = fs.readFileSync(abs, 'utf-8');
        const clean = abs.endsWith('.json') ? raw : stripComments(raw);
        // Match object keys like `key_name: '...'` or `'key.name': "..."`
        for (const m of clean.matchAll(/(?:^|[,\n{]\s*)(?:['"]([a-zA-Z0-9_.-]+)['"]|([a-zA-Z_][a-zA-Z0-9_]*))\s*:\s*(?:['"`]|(?:\{))/gm)) {
            const k = m[1] || m[2];
            if (k && k !== 'vi' && k !== 'en') keys.add(k);
        }
    }
    return keys;
}

function runI18nCheck(targetDir = path.join(ROOT, 'src')) {
    const findings = [];
    const i18nDir = path.join(targetDir, 'core', 'i18n');
    if (!fs.existsSync(i18nDir)) {
        return { findings, meta: { skipped: true, definedKeys: 0, checkedRefs: 0 } };
    }

    const definedKeys = collectDefinedI18nKeys(i18nDir);
    // Also collect keys registered dynamically via registerTranslations(...)
    const allFiles = walkFiles(targetDir, ['.ts', '.js', '.html']);
    for (const abs of allFiles) {
        const raw = fs.readFileSync(abs, 'utf-8');
        if (raw.includes('registerTranslations')) {
            const clean = stripComments(raw);
            for (const m of clean.matchAll(/(?:^|[,\n{]\s*)(?:['"]([a-zA-Z0-9_.-]+)['"]|([a-zA-Z_][a-zA-Z0-9_]*))\s*:\s*['"`]/gm)) {
                const k = m[1] || m[2];
                if (k) definedKeys.add(k);
            }
        }
    }

    let checkedRefs = 0;
    const seenMissing = new Set();

    for (const abs of allFiles) {
        const rel = relPath(abs);
        if (rel === 'src/generated_assets.js' || rel.startsWith('src/core/i18n/')) continue;
        const raw = fs.readFileSync(abs, 'utf-8');
        const clean = abs.endsWith('.html') ? raw : stripComments(raw);

        // 1. Static t('key') or t("key", ...) calls (skip dynamic prefix concatenations like t('unit.' + x))
        for (const m of clean.matchAll(/(?:^|[^a-zA-Z0-9_.$])t\(\s*['"]([a-zA-Z0-9_.-]+)['"]\s*[,)]/g)) {
            checkedRefs++;
            const key = m[1];
            if (!definedKeys.has(key) && !seenMissing.has(`${rel}:${key}`)) {
                seenMissing.add(`${rel}:${key}`);
                findings.push({
                    severity: 'error',
                    rule: 'i18n-missing-key',
                    file: rel,
                    line: lineNumberAt(raw, m.index),
                    message: `Translation key \`${key}\` referenced in t('${key}') is not defined in src/core/i18n/.`,
                });
            }
        }

        // 2. Static data-i18n="key", data-i18n-placeholder="key", data-i18n-title="key", data-i18n-aria="key"
        for (const m of clean.matchAll(/\bdata-i18n(?:-[a-z]+)?\s*=\s*['"]([a-zA-Z0-9_.-]+)['"]/g)) {
            checkedRefs++;
            const key = m[1];
            if (!definedKeys.has(key) && !seenMissing.has(`${rel}:${key}`)) {
                seenMissing.add(`${rel}:${key}`);
                findings.push({
                    severity: 'error',
                    rule: 'i18n-missing-key',
                    file: rel,
                    line: lineNumberAt(raw, m.index),
                    message: `Translation key \`${key}\` in data-i18n attribute is not defined in src/core/i18n/.`,
                });
            }
        }
    }

    return {
        findings,
        meta: {
            definedKeys: definedKeys.size,
            checkedRefs,
        },
    };
}

if (require.main === module) {
    const flags = parseCliFlags();
    const target = flags.target ? path.resolve(flags.target) : path.join(ROOT, 'src');
    const started = Date.now();
    const { findings, meta } = runI18nCheck(target);
    const report = emitReport('check-i18n', findings, { ...meta, durationMs: Date.now() - started }, flags);
    process.exit(report.ok ? 0 : 1);
}

module.exports = { runI18nCheck };
