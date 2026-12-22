#!/usr/bin/env node
'use strict';

/**
 * Clean Code, SOLID / OOP & Design Patterns Checker.
 * Enforces:
 *   - clean-no-var: no runtime `var` declarations in TypeScript (use `const`/`let`).
 *   - clean-no-any: no `: any` / `as any` escape hatches (strict TypeScript discipline).
 *   - clean-max-params: functions/methods should have <= 6 parameters (use Parameter Object).
 *   - oop-template-method-element: Custom Element classes in features/ must extend base element (not raw HTMLElement).
 *   - oop-no-god-class: warn when a class exceeds 25 methods (SRP / Composition over Inheritance).
 */

const fs = require('fs');
const path = require('path');
const { ROOT, walkFiles, relPath, stripComments, lineNumberAt, parseCliFlags, emitReport } = require('./check-common');

const MAX_PARAMS = 6;

function scanCleanOopContent(rel, raw, findings) {
    if (!rel.endsWith('.ts') || rel.endsWith('.d.ts')) return;
    const clean = stripComments(raw);

    const add = (severity, rule, message, index = -1) => {
        findings.push({
            severity,
            rule,
            file: rel,
            line: index >= 0 ? lineNumberAt(raw, index) : 0,
            message,
        });
    };

    // 1. No runtime `var` declarations (allow ambient `declare var` inside `declare global`)
    if (!rel.endsWith('models.ts')) {
        for (const m of clean.matchAll(/(?:^|[;{\s])var\s+[a-zA-Z_$][a-zA-Z0-9_$]*/gm)) {
            const prefix = clean.slice(Math.max(0, m.index - 12), m.index);
            if (!/\bdeclare\s*$/.test(prefix)) {
                add('error', 'clean-no-var', 'Use `const` or `let` instead of legacy `var`.', m.index);
            }
        }
    }

    // 2. No `: any` or `as any` in TypeScript
    for (const m of clean.matchAll(/(?::\s*any\b|\bas\s+any\b)/g)) {
        add('error', 'clean-no-any', `Avoid \`${m[0].trim()}\`; use strict interfaces or \`unknown\` with type guards.`, m.index);
    }

    // 3. Long parameter list (> 6 positional params -> Parameter Object pattern)
    for (const m of clean.matchAll(/\bfunction\s+([a-zA-Z0-9_$]+)\s*\(([^()]{1,400})\)/g)) {
        const params = m[2].split(',').map((s) => s.trim()).filter(Boolean);
        if (params.length > MAX_PARAMS) {
            add('warn', 'clean-max-params', `Function \`${m[1]}\` has ${params.length} parameters (> ${MAX_PARAMS}); refactor to a Parameter Object.`, m.index);
        }
    }

    // 4. OOP Template Method Pattern & LSP: feature Custom Elements must inherit from framework base element
    if (/^src\/features\/.*\.element\.ts$/.test(rel)) {
        for (const m of clean.matchAll(/\bclass\s+[A-Z][a-zA-Z0-9_]*\s+extends\s+HTMLElement\b/g)) {
            add('error', 'oop-template-method-element', 'Custom Element must extend the core base element (Template Method pattern), not raw HTMLElement.', m.index);
        }
        // LSP: overriding connectedCallback() in an RxElement subclass must call super.connectedCallback()
        if (/\bextends\s+[A-Za-z]+Element\b/.test(clean)) {
            for (const m of clean.matchAll(/\bconnectedCallback\s*\(\s*\)\s*(?::\s*void\s*)?\{([\s\S]{0,400}?)\}/g)) {
                if (!/super\.connectedCallback\s*\(/.test(m[1])) {
                    add('error', 'solid-lsp-super-call', 'Overriding connectedCallback() without super.connectedCallback() violates Liskov Substitution (LSP).', m.index);
                }
            }
        }
    }

    // 5. DIP (Dependency Inversion): domain/ must never call fetch() directly (belongs in infrastructure/)
    if (/^src\/features\/[^/]+\/domain\//.test(rel)) {
        for (const m of clean.matchAll(/\bfetch\s*\(/g)) {
            add('error', 'solid-dip-no-fetch-in-domain', 'Domain layer must not call fetch() directly (DIP: depend on an infrastructure adapter/interface).', m.index);
        }
    }

    // 6. SRP: guard against God Classes (> 20 methods inside a single class body)
    const classMatches = [...clean.matchAll(/\bclass\s+([A-Z][a-zA-Z0-9_]*)[^{]*\{/g)];
    for (const cm of classMatches) {
        let depth = 1;
        let i = cm.index + cm[0].length;
        let methodCount = 0;
        const bodyStart = i;
        while (i < clean.length && depth > 0) {
            const ch = clean[i];
            if (ch === '{') {
                if (depth === 1) methodCount++;
                depth++;
            } else if (ch === '}') {
                depth--;
            }
            i++;
        }
        const hasCtor = /\bconstructor\s*\(/.test(clean.slice(bodyStart, i));
        const effectiveMethods = hasCtor ? Math.max(0, methodCount - 1) : methodCount;
        if (i > bodyStart && effectiveMethods > 20) {
            add('warn', 'solid-srp-god-class', `Class \`${cm[1]}\` has ${effectiveMethods} methods (> 20); split responsibilities (SRP).`, cm.index);
        }
    }
}

function runCleanOopCheck(targetDir = path.join(ROOT, 'src')) {
    const findings = [];
    const tsFiles = fs.statSync(targetDir).isFile()
        ? [targetDir]
        : walkFiles(targetDir, ['.ts']);

    for (const abs of tsFiles) {
        const rel = relPath(abs);
        scanCleanOopContent(rel, fs.readFileSync(abs, 'utf-8'), findings);
    }

    return {
        findings,
        meta: {
            filesScanned: tsFiles.length,
        },
    };
}

if (require.main === module) {
    const flags = parseCliFlags();
    const target = flags.target ? path.resolve(flags.target) : path.join(ROOT, 'src');
    const started = Date.now();
    const { findings, meta } = runCleanOopCheck(target);
    const report = emitReport('check-clean-oop', findings, { ...meta, durationMs: Date.now() - started }, flags);
    process.exit(report.ok ? 0 : 1);
}

module.exports = { runCleanOopCheck, scanCleanOopContent };
