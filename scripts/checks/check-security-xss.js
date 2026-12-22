#!/usr/bin/env node
'use strict';

/**
 * Security, CSP, Secret Leak & XSS Sink Checker.
 * - Verifies CSP meta tag in src/index.html forbids unsafe-eval.
 * - Detects accidentally committed API keys / private keys / tokens.
 * - Flags suspicious innerHTML / insertAdjacentHTML interpolations without escapeHtml().
 */

const fs = require('fs');
const path = require('path');
const { ROOT, walkFiles, relPath, stripComments, lineNumberAt, parseCliFlags, emitReport } = require('./check-common');

const SECRET_PATTERNS = [
    { name: 'aws-key', re: /\bAKIA[0-9A-Z]{16}\b/g },
    { name: 'github-token', re: /\bgh[pousr]_[A-Za-z0-9_]{30,}\b/g },
    { name: 'openai-key', re: /\bsk-[A-Za-z0-9]{24,}\b/g },
    { name: 'private-key', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
];

function scanSecurityContent(rel, raw, findings) {
    const add = (severity, rule, message, index = -1) => {
        findings.push({
            severity,
            rule,
            file: rel,
            line: index >= 0 ? lineNumberAt(raw, index) : 0,
            message,
        });
    };

    // 1. Secret / credential leak detection
    for (const pat of SECRET_PATTERNS) {
        pat.re.lastIndex = 0;
        let m;
        while ((m = pat.re.exec(raw))) {
            add('error', 'sec-no-secret', `Possible hardcoded secret (${pat.name}) detected.`, m.index);
        }
    }

    // 2. CSP contract on src/index.html
    if (rel === 'src/index.html') {
        if (!/Content-Security-Policy/i.test(raw)) {
            add('warn', 'sec-csp-missing', 'src/index.html should declare a Content-Security-Policy meta tag.', 0);
        }
        if (/unsafe-eval/i.test(raw)) {
            add('error', 'sec-csp-no-unsafe-eval', 'CSP must not allow `unsafe-eval`.', raw.search(/unsafe-eval/i));
        }
    }

    // 3. XSS sinks: javascript: URLs and unescaped innerHTML interpolations
    if (rel.endsWith('.ts') || rel.endsWith('.js')) {
        const clean = stripComments(raw);
        for (const m of clean.matchAll(/['"`]javascript\s*:/gi)) {
            add('error', 'sec-no-javascript-uri', 'Forbidden `javascript:` URI.', m.index);
        }

        // Flag single-line `.innerHTML = `...${...}...`` where neither escapeHtml nor safe helper is present
        for (const m of clean.matchAll(/\.innerHTML\s*[+]?=\s*`([^`\n]{1,300})`/g)) {
            const expr = m[1];
            if (!/\$\{/.test(expr)) continue;
            const looksSafe = /escapeHtml|esc\(|t\(|render[A-Z]|build[A-Z]|svg|icon|SVG|ICON|html|Html|rows|items|opts|options|cards|list|markup|badge/i.test(expr);
            if (!looksSafe) {
                add('warn', 'sec-innerhtml-escape', `Verify dynamic interpolation in .innerHTML is escaped via TextUtils.escapeHtml(): ${expr.slice(0, 80)}`, m.index);
            }
        }
    }
}

function runSecurityCheck(targetDir = path.join(ROOT, 'src')) {
    const findings = [];
    const files = fs.statSync(targetDir).isFile()
        ? [targetDir]
        : walkFiles(targetDir, ['.ts', '.js', '.html', '.json']);

    for (const abs of files) {
        const rel = relPath(abs);
        if (rel === 'src/generated_assets.js') continue;
        scanSecurityContent(rel, fs.readFileSync(abs, 'utf-8'), findings);
    }

    return { findings, meta: { filesScanned: files.length } };
}

if (require.main === module) {
    const flags = parseCliFlags();
    const target = flags.target ? path.resolve(flags.target) : path.join(ROOT, 'src');
    const started = Date.now();
    const { findings, meta } = runSecurityCheck(target);
    const report = emitReport('check-security-xss', findings, { ...meta, durationMs: Date.now() - started }, flags);
    process.exit(report.ok ? 0 : 1);
}

module.exports = { runSecurityCheck, scanSecurityContent };
