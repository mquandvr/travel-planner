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

function countTopLevelParams(paramList) {
    let count = 0;
    let depthParen = 0;
    let depthBrace = 0;
    let depthBracket = 0;
    let depthAngle = 0;
    let hasToken = false;
    for (let i = 0; i < paramList.length; i++) {
        const ch = paramList[i];
        const prev = i > 0 ? paramList[i - 1] : '';
        if (ch === '(') depthParen++;
        else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
        else if (ch === '{') depthBrace++;
        else if (ch === '}') depthBrace = Math.max(0, depthBrace - 1);
        else if (ch === '[') depthBracket++;
        else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);
        else if (ch === '<') depthAngle++;
        else if (ch === '>' && prev !== '=') depthAngle = Math.max(0, depthAngle - 1);
        else if (ch === ',' && depthParen === 0 && depthBrace === 0 && depthBracket === 0 && depthAngle === 0) {
            if (hasToken) count++;
            hasToken = false;
            continue;
        }
        if (!/\s/.test(ch)) hasToken = true;
    }
    if (hasToken) count++;
    return count;
}

function countClassMethods(clean, bodyStart) {
    let depth = 1;
    let parenDepth = 0;
    let i = bodyStart;
    let methodCount = 0;
    let memberPrefix = '';
    while (i < clean.length && depth > 0) {
        const ch = clean[i];
        if (depth === 1) {
            if (ch === '(') parenDepth++;
            else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
            else if (ch === ';') {
                memberPrefix = '';
                i++;
                continue;
            }
        }
        if (ch === '{') {
            if (depth === 1) {
                const trimmed = memberPrefix.trim();
                const isMethodBody = parenDepth === 0
                    && /\)\s*(?::[^=]+)?$/.test(trimmed)
                    && !/:\s*$/.test(trimmed)
                    && !/=\s*$/.test(trimmed);
                if (isMethodBody) {
                    methodCount++;
                    memberPrefix = '';
                }
            }
            depth++;
        } else if (ch === '}') {
            depth--;
            if (depth === 1 && !memberPrefix.trim()) memberPrefix = '';
        } else if (depth === 1) {
            memberPrefix += ch;
        }
        i++;
    }
    return { endIndex: i, methodCount };
}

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
        const paramCount = countTopLevelParams(m[2]);
        if (paramCount > MAX_PARAMS) {
            add('warn', 'clean-max-params', `Function \`${m[1]}\` has ${paramCount} parameters (> ${MAX_PARAMS}); refactor to a Parameter Object.`, m.index);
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
        const bodyStart = cm.index + cm[0].length;
        const { endIndex, methodCount } = countClassMethods(clean, bodyStart);
        const hasCtor = /\bconstructor\s*\(/.test(clean.slice(bodyStart, endIndex));
        const effectiveMethods = hasCtor ? Math.max(0, methodCount - 1) : methodCount;
        if (endIndex > bodyStart && effectiveMethods > 20) {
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
