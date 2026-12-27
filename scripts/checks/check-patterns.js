#!/usr/bin/env node
'use strict';

/**
 * Code Patterns, iOS/Safari CSS Resilience, Overflow Guards, Memory Leak & i18n Checker.
 * Zero dependencies, fast (~100ms), supports --json and --strict.
 */

const fs = require('fs');
const path = require('path');
const {
    ROOT, walkFiles, relPath,
    stripComments, lineNumberAt, parseCliFlags, emitReport,
} = require('./check-common');

const VIET_DIACRITIC_RE = /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;

function scanPatternContent(rel, raw, findings) {
    const isCss = rel.endsWith('.css');
    const isTs = rel.endsWith('.ts') || rel.endsWith('.js');
    const clean = stripComments(raw, isCss);

    const add = (severity, rule, message, index = -1) => {
        findings.push({
            severity,
            rule,
            file: rel,
            line: index >= 0 ? lineNumberAt(raw, index) : 0,
            message,
        });
    };

    if (isCss) {
        // 1. iOS Safari 15 invalid width: max(100%, min-content)
        for (const m of clean.matchAll(/width\s*:\s*max\([^;]*min-content[^;]*\)/gi)) {
            add('error', 'ios15-no-max-min-content', 'Safari 15 rejects `width: max(..., min-content)`; use `width: fit-content; min-width: 100%;`.', m.index);
        }

        // 2. iOS 15 unsupported bare `100dvh` without preceding `vh` or `%` fallback in the same rule block
        const ruleBlocks = clean.split('}');
        let dvhOffset = 0;
        for (const block of ruleBlocks) {
            const bodyStart = block.indexOf('{');
            if (bodyStart >= 0) {
                const body = block.slice(bodyStart + 1);
                for (const m of body.matchAll(/((?:min-|max-)?height)\s*:\s*[^;]*\d+(?:\.\d+)?dvh\b/gi)) {
                    const prop = m[1].toLowerCase();
                    const before = body.slice(0, m.index);
                    const hasFallback = new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*[^;]*(?:\\d+(?:\\.\\d+)?vh|%)`, 'i').test(before);
                    if (!hasFallback) {
                        add('error', 'ios15-no-bare-dvh', `Bare \`${m[0].trim()}\` without preceding \`${prop}: ...vh/%\` fallback (breaks Safari 15.0-15.3).`, dvhOffset + bodyStart + 1 + m.index);
                    }
                }
            }
            dvhOffset += block.length + 1;
        }

        // 3. backdrop-filter should pair with -webkit-backdrop-filter for Safari
        const blocks = clean.split('}');
        let offset = 0;
        for (const block of blocks) {
            const hasStd = /(?:^|[;\s{])backdrop-filter\s*:\s*(?!none\b)/i.test(block);
            const hasWebkit = /-webkit-backdrop-filter\s*:/i.test(block);
            if (hasStd && !hasWebkit) {
                const idx = block.search(/(?:^|[;\s{])backdrop-filter\s*:/i);
                add('warn', 'safari-webkit-backdrop', 'Add `-webkit-backdrop-filter` alongside `backdrop-filter` for Safari compatibility.', offset + Math.max(0, idx));
            }
            offset += block.length + 1;
        }
        // 3b. Z-index scale discipline (inspired by frontend pre-flight scripts): flag magic > 9999
        for (const m of clean.matchAll(/\bz-index\s*:\s*(\d+)/gi)) {
            const z = parseInt(m[1], 10);
            if (z > 9999) {
                add('warn', 'css-zindex-scale', `Unusually high z-index (${z} > 9999); keep stacking contexts within a predictable scale.`, m.index);
            }
        }
    }

    if (isTs) {
        // 4. Stray console.log in production src/ (allow console.warn / console.error)
        if (!rel.startsWith('src/core/config/')) {
            for (const m of clean.matchAll(/\bconsole\.log\s*\(/g)) {
                add('warn', 'no-console-log', 'Remove stray console.log() or route via LoggerBridge.', m.index);
            }
        }

        // 5. Hardcoded Vietnamese string passed directly to showToast() or confirmDialog()
        for (const m of clean.matchAll(/\b(?:showToast|confirmDialog)\s*\(\s*(['"`])([^'"`]+)\1/g)) {
            if (VIET_DIACRITIC_RE.test(m[2])) {
                add('error', 'i18n-no-hardcoded-toast', `Hardcoded Vietnamese UI string in ${m[0].slice(0, 48)}...; use t('...') for VI/EN parity.`, m.index);
            }
        }

        // 6. Memory leak guard: setInterval without clearInterval in same file
        if (/\bsetInterval\s*\(/.test(clean) && !/\bclearInterval\s*\(/.test(clean)) {
            const m = /\bsetInterval\s*\(/.exec(clean);
            add('warn', 'lifecycle-interval-cleanup', 'File uses setInterval() without clearInterval(); verify lifecycle cleanup.', m.index);
        }

        // 7. Seasonal event plugin must register declaratively via definePlugin() or implement unmount()
        if (/^src\/events\/[^/]+\/index\.ts$/.test(rel)) {
            if (!/\bdefinePlugin\s*\(/.test(clean) && !/\bunmount\s*\(/.test(clean)) {
                add('error', 'plugin-unmount-required', 'Seasonal event plugin must use SeasonalManager.definePlugin() or implement unmount() cleanup.', 0);
            }
        }

        // 8. Fine-grained DOM guard: forbid raw innerHTML assignment on page/tab-level containers
        if (/^src\/features\/(?:itinerary|map|hotel)\/ui\//.test(rel) && !rel.endsWith('.renderer.ts')) {
            for (const m of clean.matchAll(/\bthis\.innerHTML\s*=/g)) {
                add('error', 'no-container-innerhtml', 'Avoid `this.innerHTML =` in itinerary/map/hotel UI components; use `morphElementFromHtml()` or `BaseElement` fine-grained patching.', m.index);
            }
        }
        for (const m of clean.matchAll(/querySelector(?:<[^>]+>)?\(\s*['"`](#app|#tp-tabpanel|\.tp-result-shell|tp-itinerary-view|tp-trip-map|tp-hotel-map)['"`]\s*\)\s*[?.]*\s*innerHTML\s*=/g)) {
            add('error', 'no-container-innerhtml', `Avoid raw innerHTML assignment on container \`${m[1]}\`; use \`morphElementFromHtml()\` or scoped patching.`, m.index);
        }

        // 9. Brand-agnostic naming guard: forbid brand names in custom element tags, class names, or filenames
        const fileName = path.basename(rel).toLowerCase();
        if (/(?:duhi|travel-planner)/.test(fileName)) {
            add('error', 'no-brand-in-identifier', `Filename \`${fileName}\` must be brand-agnostic (use pure domain-functional naming).`, 0);
        }
        for (const m of clean.matchAll(/\bdefineElement\s*\(\s*['"`]([^'"`]+)['"`]/g)) {
            if (/(?:duhi|travel-planner)/i.test(m[1])) {
                add('error', 'no-brand-in-identifier', `Custom element tag \`<${m[1]}>\` must not contain a brand name.`, m.index);
            }
        }
        for (const m of clean.matchAll(/\bclass\s+([A-Za-z0-9_]+)\b/g)) {
            if (/(?:duhi|travelplanner)/i.test(m[1])) {
                add('error', 'no-brand-in-identifier', `Class name \`${m[1]}\` must not contain a brand name.`, m.index);
            }
        }

        // 10. DRY Single Source of Truth guard: forbid inline clipboard writeText or external map URL builders outside src/common/
        if (!rel.startsWith('src/common/')) {
            for (const m of clean.matchAll(/\bnavigator\.clipboard\.writeText\s*\(/g)) {
                add('error', 'dry-no-inline-clipboard', 'Use `copyToClipboard()` / `copyPlaceEnglishAddress()` from `src/common/` instead of raw `navigator.clipboard.writeText()`.', m.index);
            }
            for (const m of clean.matchAll(/https?:\/\/(?:www\.)?(?:google\.com\/maps|(?:uri|ditu)\.amap\.com|maps\.apple\.com)/gi)) {
                add('error', 'dry-no-inline-map-url', 'Use `buildGoogleMapsUrl()` / `buildPlaceMapLinks()` from `src/common/place-address-service.ts` instead of hand-building external map URLs.', m.index);
            }
        }
    }
}

function runContractPatterns(_findings) {
    // Add project-specific CSS/layout contract assertions here
}

function runPatternsCheck(targetDir = path.join(ROOT, 'src')) {
    const findings = [];
    const files = fs.statSync(targetDir).isFile()
        ? [targetDir]
        : walkFiles(targetDir, ['.ts', '.js', '.css']);

    for (const abs of files) {
        const rel = relPath(abs);
        if (rel === 'src/generated_assets.js') continue;
        const raw = fs.readFileSync(abs, 'utf-8');
        scanPatternContent(rel, raw, findings);
    }

    if (path.resolve(targetDir) === path.join(ROOT, 'src')) {
        runContractPatterns(findings);
    }

    return { findings, filesScanned: files.length };
}

if (require.main === module) {
    const flags = parseCliFlags();
    const target = flags.target ? path.resolve(flags.target) : path.join(ROOT, 'src');
    const started = Date.now();
    const { findings, filesScanned } = runPatternsCheck(target);
    const report = emitReport('check-patterns', findings, { filesScanned, durationMs: Date.now() - started }, flags);
    process.exit(report.ok ? 0 : 1);
}

module.exports = { runPatternsCheck, scanPatternContent };
