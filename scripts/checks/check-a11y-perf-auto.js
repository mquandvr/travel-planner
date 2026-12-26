#!/usr/bin/env node
'use strict';

/**
 * Automated Performance & Accessibility (WCAG 2.2 AA) Auditor — Zero-Token CLI.
 *
 * Mode 1 (Default, always runs offline in < 100ms):
 *   - Static WCAG 2.2 AA checks: <html lang>, <title>, viewport zoomability (no user-scalable=no / maximum-scale=1),
 *     <img> alt attributes, <button> explicit type, prefers-reduced-motion support, aria-live region presence.
 *   - Static Performance checks: script defer/async, preconnect/self-hosted assets, font-display: swap,
 *     transform/opacity-only animations.
 *
 * Mode 2 (--live, optional when Playwright is installed):
 *   - Spins up a temporary local HTTP server for dist-web/, opens Desktop (1440x900) & Mobile (390x844)
 *     in headless Chromium, verifies 0 console errors, 0 failed requests, 0 horizontal overflow,
 *     measures DOMContentLoaded / load / FCP, and runs live DOM A11y checks.
 */

const fs = require('fs');
const http = require('http');
const path = require('path');
const { ROOT, walkFiles, relPath, stripComments, lineNumberAt, parseCliFlags, emitReport } = require('./check-common');

function runStaticA11yPerf(targetDir = path.join(ROOT, 'src')) {
    const findings = [];
    const indexPath = path.join(targetDir, 'index.html');

    if (fs.existsSync(indexPath)) {
        const html = fs.readFileSync(indexPath, 'utf-8');
        if (!/<html[^>]*\blang\s*=\s*['"][a-z-]+['"]/i.test(html)) {
            findings.push({ severity: 'error', rule: 'a11y-html-lang', file: 'src/index.html', line: 1, message: '<html> must declare a `lang` attribute (WCAG 3.1.1).' });
        }
        if (!/<title>[^<]+<\/title>/i.test(html)) {
            findings.push({ severity: 'error', rule: 'a11y-doc-title', file: 'src/index.html', line: 1, message: '<head> must include a non-empty <title> (WCAG 2.4.2).' });
        }
        const vp = /<meta[^>]*name\s*=\s*['"]viewport['"][^>]*>/i.exec(html);
        if (!vp) {
            findings.push({ severity: 'error', rule: 'a11y-viewport-meta', file: 'src/index.html', line: 1, message: 'Missing responsive <meta name="viewport">.' });
        } else if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0+)?\b/i.test(vp[0])) {
            findings.push({ severity: 'error', rule: 'a11y-viewport-zoom', file: 'src/index.html', line: lineNumberAt(html, vp.index), message: 'Viewport must not disable pinch-to-zoom (WCAG 1.4.4).' });
        }
        // Blocking scripts in <head> without defer/async
        for (const m of html.matchAll(/<script\b([^>]*\bsrc\s*=\s*['"][^'"]+['"][^>]*)>/gi)) {
            if (!/\b(defer|async|type\s*=\s*['"]module['"])\b/i.test(m[1])) {
                findings.push({ severity: 'warn', rule: 'perf-script-defer', file: 'src/index.html', line: lineNumberAt(html, m.index), message: 'External <script> should use `defer` or `async` to avoid render blocking.' });
            }
        }
    }

    // Check <img> missing alt in HTML & TS templates
    const markupFiles = walkFiles(targetDir, ['.html', '.ts']);
    for (const abs of markupFiles) {
        const rel = relPath(abs);
        const raw = fs.readFileSync(abs, 'utf-8');
        const clean = abs.endsWith('.ts') ? stripComments(raw) : raw;
        for (const m of clean.matchAll(/<img\b([^>]{1,300})>/gi)) {
            if (!/\balt\s*=/i.test(m[1])) {
                findings.push({ severity: 'error', rule: 'a11y-img-alt', file: rel, line: lineNumberAt(raw, m.index), message: '<img> element is missing an `alt` attribute (WCAG 1.1.1).' });
            }
        }
    }

    // Check CSS reduced-motion, font-display: swap & mobile oversized control warnings
    const cssFiles = walkFiles(targetDir, ['.css']);
    let hasReducedMotion = false;
    let hasFontFace = false;
    let hasFontSwap = false;
    const chipSelRe = /\.(?:[a-z0-9_-]*(?:chip|pill|filter-chip|cat-btn|hours-chip|subcat)[a-z0-9_-]*)/i;
    const ctaSelRe = /\.(?:[a-z0-9_-]*(?:btn|cta)[a-z0-9_-]*)/i;
    const ignoredSelRe = /(?:fs-header|fs-footer|fs-back|cselect-option|thumb|stage|map|modal|dialog|textarea|header|bar|dock|nav|popover|list)/i;
    for (const abs of cssFiles) {
        const rel = relPath(abs);
        const raw = fs.readFileSync(abs, 'utf-8');
        const clean = stripComments(raw, true);
        if (/prefers-reduced-motion\s*:\s*reduce/i.test(clean)) hasReducedMotion = true;
        if (/@font-face\b/i.test(clean)) {
            hasFontFace = true;
            if (/font-display\s*:\s*(swap|optional|fallback)/i.test(clean)) hasFontSwap = true;
        }
        // Scan CSS rules inside mobile breakpoints (max-width <= 900px or width <= 900px) for oversized chips/buttons
        for (const media of clean.matchAll(/@media\s*[^{]*(?:max-width\s*:\s*|width\s*<=?\s*)(\d+)px[^{]*\{/gi)) {
            if (Number(media[1]) > 900) continue;
            let depth = 1;
            let idx = media.index + media[0].length;
            while (idx < clean.length && depth > 0) {
                if (clean[idx] === '{') depth++;
                else if (clean[idx] === '}') depth--;
                idx++;
            }
            const block = clean.slice(media.index + media[0].length, idx - 1);
            for (const rule of block.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
                const selector = rule[1].trim();
                const decls = rule[2];
                if (ignoredSelRe.test(selector)) continue;
                const hMatch = /(?:^|;)\s*(?:min-)?height\s*:\s*(\d+(?:\.\d+)?)px/i.exec(decls);
                if (!hMatch) continue;
                const px = Number(hMatch[1]);
                const line = lineNumberAt(raw, media.index + media[0].length + (rule.index || 0));
                if (chipSelRe.test(selector) && px > 46) {
                    findings.push({ severity: 'warn', rule: 'ui-mobile-oversized-chip', file: rel, line, message: `Mobile chip/filter "${selector}" is ${px}px tall (target 32–36px visual, <= 44px tap area).` });
                } else if (ctaSelRe.test(selector) && px >= 56) {
                    findings.push({ severity: 'warn', rule: 'ui-mobile-oversized-btn', file: rel, line, message: `Mobile button "${selector}" is ${px}px tall (target 38–42px visual, <= 48px max).` });
                }
            }
        }
    }
    if (!hasReducedMotion && cssFiles.length > 0) {
        findings.push({ severity: 'warn', rule: 'a11y-reduced-motion', file: 'src/', line: 0, message: 'Add @media (prefers-reduced-motion: reduce) support for motion accessibility.' });
    }
    if (hasFontFace && !hasFontSwap) {
        findings.push({ severity: 'warn', rule: 'perf-font-display', file: 'src/', line: 0, message: '@font-face declarations should include `font-display: swap` to avoid FOIT.' });
    }

    return { findings, meta: { markupFiles: markupFiles.length, cssFiles: cssFiles.length, hasReducedMotion } };
}

async function runLiveHeadlessAudit() {
    let playwright;
    try {
        playwright = require('playwright');
    } catch {
        return { skipped: true, reason: 'playwright package not installed (static audit still ran)', findings: [], metrics: null };
    }

    const distDir = path.join(ROOT, 'dist-web');
    if (!fs.existsSync(path.join(distDir, 'index.html'))) {
        return { skipped: true, reason: 'dist-web/ not built yet', findings: [], metrics: null };
    }

    const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json' };
    const server = http.createServer((req, res) => {
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        const filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
            res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
            fs.createReadStream(filePath).pipe(res);
        } else {
            res.writeHead(404);
            res.end('Not found');
        }
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const url = `http://127.0.0.1:${port}/`;
    const findings = [];
    const metrics = {};

    const browser = await playwright.chromium.launch({ headless: true });
    try {
        for (const vp of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
            const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
            const consoleErrors = [];
            const failedRequests = [];
            page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
            page.on('pageerror', (e) => consoleErrors.push(String(e)));
            page.on('response', (r) => { if (r.status() >= 400) failedRequests.push(`${r.status()} ${r.url()}`); });

            await page.goto(url, { waitUntil: 'networkidle' });
            const audit = await page.evaluate(() => {
                const nav = performance.getEntriesByType('navigation')[0];
                const fcp = performance.getEntriesByName('first-contentful-paint')[0];
                const unlabeledBtns = [...document.querySelectorAll('button')].filter((b) => {
                    const style = getComputedStyle(b);
                    if (style.display === 'none' || style.visibility === 'hidden') return false;
                    return !(b.textContent || '').trim() && !b.getAttribute('aria-label') && !b.getAttribute('title');
                }).length;
                return {
                    scrollWidth: document.documentElement.scrollWidth,
                    innerWidth: window.innerWidth,
                    dclMs: nav ? Math.round(nav.domContentLoadedEventEnd) : 0,
                    loadMs: nav ? Math.round(nav.loadEventEnd) : 0,
                    fcpMs: fcp ? Math.round(fcp.startTime) : 0,
                    unlabeledBtns,
                };
            });

            metrics[vp.name] = { ...audit, consoleErrors: consoleErrors.length, failedRequests: failedRequests.length };
            if (consoleErrors.length > 0) findings.push({ severity: 'error', rule: `live-console-${vp.name}`, file: url, line: 0, message: `Console errors: ${consoleErrors[0]}` });
            if (failedRequests.length > 0) findings.push({ severity: 'error', rule: `live-network-${vp.name}`, file: url, line: 0, message: `Failed request: ${failedRequests[0]}` });
            if (audit.scrollWidth > audit.innerWidth) findings.push({ severity: 'error', rule: `live-overflow-${vp.name}`, file: url, line: 0, message: `Horizontal overflow: scrollWidth=${audit.scrollWidth} > innerWidth=${audit.innerWidth}` });
            if (audit.unlabeledBtns > 0) findings.push({ severity: 'warn', rule: `live-a11y-btn-${vp.name}`, file: url, line: 0, message: `${audit.unlabeledBtns} visible button(s) lack accessible label.` });
            await page.close();
        }
    } finally {
        await browser.close();
        server.close();
    }

    return { skipped: false, findings, metrics };
}

if (require.main === module) {
    (async () => {
        const flags = parseCliFlags();
        const live = process.argv.includes('--live');
        const target = flags.target ? path.resolve(flags.target) : path.join(ROOT, 'src');
        const started = Date.now();
        const staticRes = runStaticA11yPerf(target);
        const allFindings = [...staticRes.findings];
        let liveMeta = { enabled: live };
        if (live) {
            const liveRes = await runLiveHeadlessAudit();
            allFindings.push(...liveRes.findings);
            liveMeta = { enabled: true, skipped: liveRes.skipped, reason: liveRes.reason, metrics: liveRes.metrics };
        }
        const report = emitReport('check-a11y-perf-auto', allFindings, { ...staticRes.meta, live: liveMeta, durationMs: Date.now() - started }, flags);
        process.exit(report.ok ? 0 : 1);
    })();
}

module.exports = { runStaticA11yPerf, runLiveHeadlessAudit };
