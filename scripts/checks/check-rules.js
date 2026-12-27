#!/usr/bin/env node
'use strict';

/**
 * Static Rule, DDD Architecture, Local-First Security & Accessibility Checker.
 * Zero dependencies, fast (~100ms), supports --json and --strict.
 */

const fs = require('fs');
const path = require('path');
const {
    ROOT, walkFiles, relPath, listSubdirs,
    stripComments, lineNumberAt, parseCliFlags, emitReport,
} = require('./check-common');

const ALLOWED_EXTERNAL_HOSTS = ['overpass-api.de', 'nominatim.openstreetmap.org'];
const SRP_WARN_LINES = 270;
const SRP_MAX_LINES = 300;

function scanSourceContent(rel, raw, findings) {
    const isCss = rel.endsWith('.css');
    const isHtml = rel.endsWith('.html');
    const isTs = rel.endsWith('.ts') || rel.endsWith('.js');
    const clean = isHtml ? raw.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' ')) : stripComments(raw, isCss);

    const add = (severity, rule, message, index = -1) => {
        findings.push({
            severity,
            rule,
            file: rel,
            line: index >= 0 ? lineNumberAt(raw, index) : 0,
            message,
        });
    };

    if (isTs) {
        const lines = raw.split(/\r?\n/).length;
        const isPureLocaleOrData = rel.endsWith('template_data.js') || rel.startsWith('src/core/i18n/locales/') || rel.endsWith('.data.ts');
        if (!isPureLocaleOrData) {
            if (lines > SRP_MAX_LINES) {
                add('error', 'srp-file-size-max', `File has ${lines} lines (> ${SRP_MAX_LINES}); split by SRP to stay within the hard ceiling.`);
            } else if (lines > SRP_WARN_LINES) {
                add('warn', 'srp-file-size', `File has ${lines} lines (> ${SRP_WARN_LINES}); consider splitting by SRP.`);
            }
        }

        // 1. Forbidden browser dialogs
        for (const m of clean.matchAll(/\bwindow\.(confirm|alert|prompt)\s*\(/g)) {
            add('error', 'no-native-dialog', `Use confirmDialog()/showToast() instead of window.${m[1]}().`, m.index);
        }

        // 2. Dangerous dynamic execution / XSS sinks
        for (const m of clean.matchAll(/\b(eval|Function)\s*\(|document\.write\s*\(/g)) {
            if (m[0].startsWith('Function') && !/new\s+Function/.test(clean.slice(Math.max(0, m.index - 6), m.index + 12))) {
                continue;
            }
            add('error', 'no-unsafe-eval', `Forbidden dynamic execution sink: ${m[0].trim()}`, m.index);
        }

        // 3. Local-First Security: disallow unexpected external network calls
        for (const m of clean.matchAll(/\bfetch\s*\(\s*(['"`])(https?:\/\/[^'"`\s]+)\1/g)) {
            const url = m[2];
            let host = '';
            try {
                host = new URL(url.replace(/\$\{[^}]+\}/g, 'x')).hostname.toLowerCase();
            } catch {
                host = '';
            }
            const allowed = host !== '' && ALLOWED_EXTERNAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
            if (!allowed) {
                add('error', 'local-first-network', `Unexpected external fetch URL: ${url}`, m.index);
            }
        }

        // 4. DDD Boundary: src/core/** must never import from src/features/**
        if (rel.startsWith('src/core/')) {
            for (const m of clean.matchAll(/from\s+['"]([^'"]*features\/[^'"]+)['"]/g)) {
                add('error', 'ddd-core-isolation', `src/core must not import feature module: ${m[1]}`, m.index);
            }
        }

        // 5. DDD Boundary: pure domain models (excluding *.store.ts) must not touch DOM/window
        if (/^src\/features\/[^/]+\/domain\/(?!.*\.store\.ts$).+\.ts$/.test(rel)) {
            const noStrings = clean.replace(/(?:'(?:\\.|[^'\\\r\n])*'|"(?:\\.|[^"\\\r\n])*"|`(?:\\.|[^`\\])*`)/g, (m) => m.replace(/[^\r\n]/g, ' '));
            for (const m of noStrings.matchAll(/\b(document|window)\.[a-zA-Z_]/g)) {
                add('error', 'ddd-pure-domain', `Pure domain file must not access ${m[0]}`, m.index);
            }
        }

        // 6. A11y: no inline onclick on non-interactive <div> or <span> in template strings
        for (const m of clean.matchAll(/<(div|span)\b[^>]*\bonclick\s*=/gi)) {
            add('error', 'a11y-no-div-onclick', `Do not attach onclick directly to <${m[1]}>; use <button type="button">.`, m.index);
        }
    }

    if (isHtml) {
        for (const m of clean.matchAll(/<(div|span)\b[^>]*\bonclick\s*=/gi)) {
            add('error', 'a11y-no-div-onclick', `Do not attach onclick directly to <${m[1]}>; use <button type="button">.`, m.index);
        }
        for (const m of clean.matchAll(/https?:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)/gi)) {
            add('error', 'no-external-cdn', `External CDN forbidden (app must be 100% offline/self-hosted): ${m[0]}`, m.index);
        }
    }

    if (isCss) {
        // High Contrast / forced-colors: disallow bare `outline: none` or `outline: 0`
        for (const m of clean.matchAll(/\boutline\s*:\s*(none|0)\s*(?:!important)?\s*;/gi)) {
            add('error', 'a11y-no-outline-none', 'Use `outline: 2px solid transparent; outline-offset: 2px;` instead of `outline: none` to preserve Windows High Contrast focus.', m.index);
        }
        // Core & feature CSS must not hardcode [data-theme=...]
        if (rel.startsWith('src/core/ui/styles/') || rel.startsWith('src/features/')) {
            for (const m of clean.matchAll(/data-theme\s*=/g)) {
                add('error', 'ddd-no-theme-in-core-css', 'Core/feature CSS must not hardcode data-theme= selectors.', m.index);
            }
        }
        for (const m of clean.matchAll(/@import\s+url\(['"]?https?:\/\//gi)) {
            add('error', 'no-external-cdn', 'External CSS @import forbidden (must be self-hosted).', m.index);
        }
    }
}

function runRulesCheck(targetDir = path.join(ROOT, 'src')) {
    const findings = [];
    const files = fs.statSync(targetDir).isFile()
        ? [targetDir]
        : walkFiles(targetDir, ['.ts', '.js', '.css', '.html']);

    for (const abs of files) {
        const rel = relPath(abs);
        if (rel === 'src/generated_assets.js') continue;
        const raw = fs.readFileSync(abs, 'utf-8');
        scanSourceContent(rel, raw, findings);
    }

    // Plugin auto-discovery isolation checks (only when scanning workspace src/)
    if (path.resolve(targetDir) === path.join(ROOT, 'src')) {
        const allThemes = listSubdirs('src/themes');
        const optionalThemes = allThemes.filter((id) => id !== 'default-theme');
        const installedEvents = listSubdirs('src/events');

        for (const id of allThemes) {
            if (!fs.existsSync(path.join(ROOT, `src/themes/${id}/manifest.ts`))) {
                findings.push({ severity: 'error', rule: 'plugin-manifest-required', file: `src/themes/${id}`, line: 0, message: 'Theme plugin missing manifest.ts' });
            }
        }
        for (const ev of installedEvents) {
            if (!fs.existsSync(path.join(ROOT, `src/events/${ev}/manifest.ts`))) {
                findings.push({ severity: 'error', rule: 'plugin-manifest-required', file: `src/events/${ev}`, line: 0, message: 'Event plugin missing manifest.ts' });
            }
        }
        if (fs.existsSync(path.join(ROOT, 'src/themes/manifest.ts'))) {
            findings.push({ severity: 'error', rule: 'no-central-manifest', file: 'src/themes/manifest.ts', line: 0, message: 'Central themes/manifest.ts is forbidden.' });
        }
        if (fs.existsSync(path.join(ROOT, 'src/events/manifest.ts'))) {
            findings.push({ severity: 'error', rule: 'no-central-manifest', file: 'src/events/manifest.ts', line: 0, message: 'Central events/manifest.ts is forbidden.' });
        }

        const guardedFiles = [
            'src/main.ts',
            'src/features/preferences/domain/preferences.store.ts',
            'src/core/plugins/theme.registry.ts',
            'src/core/plugins/seasonal.engine.ts',
        ];
        if (installedEvents.length > 0) {
            const evRe = new RegExp(`\\b(${installedEvents.map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i');
            for (const rel of guardedFiles) {
                const abs = path.join(ROOT, rel);
                if (!fs.existsSync(abs)) continue;
                const clean = stripComments(fs.readFileSync(abs, 'utf-8'));
                const m = evRe.exec(clean);
                if (m) {
                    findings.push({ severity: 'error', rule: 'ddd-no-hardcoded-event', file: rel, line: lineNumberAt(clean, m.index), message: `Must not hardcode event name "${m[1]}".` });
                }
            }
        }
        if (optionalThemes.length > 0) {
            const thRe = new RegExp(`\\b(${optionalThemes.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i');
            for (const rel of ['src/main.ts', 'src/core/plugins/theme.registry.ts']) {
                const abs = path.join(ROOT, rel);
                if (!fs.existsSync(abs)) continue;
                const clean = stripComments(fs.readFileSync(abs, 'utf-8'));
                const m = thRe.exec(clean);
                if (m) {
                    findings.push({ severity: 'error', rule: 'ddd-no-hardcoded-theme', file: rel, line: lineNumberAt(clean, m.index), message: `Must not hardcode optional theme "${m[1]}".` });
                }
            }
        }
    }

    return { findings, filesScanned: files.length };
}

if (require.main === module) {
    const flags = parseCliFlags();
    const target = flags.target ? path.resolve(flags.target) : path.join(ROOT, 'src');
    const started = Date.now();
    const { findings, filesScanned } = runRulesCheck(target);
    const report = emitReport('check-rules', findings, { filesScanned, durationMs: Date.now() - started }, flags);
    process.exit(report.ok ? 0 : 1);
}

module.exports = { runRulesCheck, scanSourceContent };
