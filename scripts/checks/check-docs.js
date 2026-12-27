#!/usr/bin/env node
'use strict';

/**
 * Living Documentation & Doc-Drift Gate (zero-dependency Node).
 * Checks line ceilings for AGENTS.md (<= 160), docs/*.md (<= 250), and
 * .agents/skills/<name>/SKILL.md (<= 250), plus verifies every referenced
 * concrete path and `npm run <script>` exists on disk / in package.json.
 */

const fs = require('fs');
const path = require('path');
const { ROOT, relPath, parseCliFlags, emitReport } = require('./check-common');

const LIMITS = { agentsMd: 160, docsMd: 250, skillMd: 250 };
const REQUIRED_DOCS = [
    'docs/index.md',
    'docs/architecture.md',
    'docs/shared-catalog.md',
    'docs/domain-flows.md',
    'docs/quality-gates.md',
];
const PATH_REGEX = /(?<![a-zA-Z0-9_./:-])((?:src|scripts|tests|docs|\.agents)\/[A-Za-z0-9_./<>*-]+)/g;
const NPM_RUN_REGEX = /\bnpm run ([a-zA-Z0-9:_-]+)/g;

function countLines(content) {
    if (!content) return 0;
    const lines = content.replace(/\r\n/g, '\n').split('\n');
    if (lines[lines.length - 1] === '') lines.pop();
    return lines.length;
}

function collectSkillFiles() {
    const skillsRoot = path.join(ROOT, '.agents', 'skills');
    if (!fs.existsSync(skillsRoot)) return [];
    return fs.readdirSync(skillsRoot, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => path.join(skillsRoot, e.name, 'SKILL.md'))
        .filter((p) => fs.existsSync(p))
        .sort();
}

function collectDocFiles() {
    const docsRoot = path.join(ROOT, 'docs');
    if (!fs.existsSync(docsRoot)) return [];
    return fs.readdirSync(docsRoot, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith('.md'))
        .map((e) => path.join(docsRoot, e.name))
        .sort();
}

function cleanCandidatePath(raw) {
    return raw.replace(/[.,;:!?)'"`\]}]+$/g, '').replace(/:\d+(?::\d+)?$/, '').replace(/#L?\d.*$/, '');
}

function isPlaceholderOrGlob(candidate) {
    return !candidate || /[*<>{}$]|\.\.\./.test(candidate);
}

function loadPackageScripts() {
    const pkgPath = path.join(ROOT, 'package.json');
    if (!fs.existsSync(pkgPath)) return new Set();
    try {
        return new Set(Object.keys(JSON.parse(fs.readFileSync(pkgPath, 'utf8')).scripts || {}));
    } catch {
        return new Set();
    }
}

function checkLineCeiling(absPath, maxLines, rule, findings) {
    const rel = relPath(absPath);
    if (!fs.existsSync(absPath)) {
        findings.push({ severity: 'error', rule: 'docs-missing', file: rel, line: 1, message: `Required file missing: ${rel}` });
        return null;
    }
    const content = fs.readFileSync(absPath, 'utf8');
    const lineCount = countLines(content);
    if (lineCount > maxLines) {
        findings.push({ severity: 'error', rule, file: rel, line: lineCount, message: `${rel} has ${lineCount} lines (ceiling: <= ${maxLines})` });
    }
    return content;
}

function scanReferences(absPath, content, scripts, findings) {
    const rel = relPath(absPath);
    const fileDir = path.dirname(absPath);
    const lines = content.replace(/\r\n/g, '\n').split('\n');
    const seenMissingPaths = new Set();
    const seenMissingScripts = new Set();

    for (let i = 0; i < lines.length; i++) {
        const lineText = lines[i];
        const lineNum = i + 1;

        PATH_REGEX.lastIndex = 0;
        let match;
        while ((match = PATH_REGEX.exec(lineText)) !== null) {
            if (lineText.slice(Math.max(0, match.index - 16), match.index).includes('/path/to/repo')) continue;
            const candidate = cleanCandidatePath(match[1]).replace(/\/+$/, '');
            if (isPlaceholderOrGlob(candidate) || seenMissingPaths.has(candidate)) continue;
            if (!fs.existsSync(path.join(ROOT, candidate)) && !fs.existsSync(path.join(fileDir, candidate))) {
                seenMissingPaths.add(candidate);
                findings.push({ severity: 'error', rule: 'docs-broken-path', file: rel, line: lineNum, message: `Referenced path does not exist: ${candidate}` });
            }
        }

        NPM_RUN_REGEX.lastIndex = 0;
        while ((match = NPM_RUN_REGEX.exec(lineText)) !== null) {
            const nextChar = lineText[match.index + match[0].length] || '';
            if (nextChar === '{' || nextChar === '<') continue;
            const scriptName = match[1];
            if (!scriptName || scriptName.includes('*') || seenMissingScripts.has(scriptName)) continue;
            if (!scripts.has(scriptName)) {
                seenMissingScripts.add(scriptName);
                findings.push({ severity: 'error', rule: 'docs-missing-script', file: rel, line: lineNum, message: `Referenced npm script does not exist in package.json: npm run ${scriptName}` });
            }
        }
    }
}

function runDocsCheck() {
    const findings = [];
    const scripts = loadPackageScripts();
    const scanTargets = [];

    const agentsAbs = path.join(ROOT, 'AGENTS.md');
    const agentsContent = checkLineCeiling(agentsAbs, LIMITS.agentsMd, 'docs-line-ceiling', findings);
    if (agentsContent !== null) scanTargets.push({ abs: agentsAbs, content: agentsContent });

    const handoverAbs = path.join(ROOT, 'HANDOVER.md');
    if (fs.existsSync(handoverAbs)) scanTargets.push({ abs: handoverAbs, content: fs.readFileSync(handoverAbs, 'utf8') });

    for (const reqDoc of REQUIRED_DOCS) {
        if (!fs.existsSync(path.join(ROOT, reqDoc))) {
            findings.push({ severity: 'error', rule: 'docs-missing', file: reqDoc, line: 1, message: `Required doc missing: ${reqDoc}` });
        }
    }

    const docFiles = collectDocFiles();
    for (const abs of docFiles) {
        const content = checkLineCeiling(abs, LIMITS.docsMd, 'docs-line-ceiling', findings);
        if (content !== null) scanTargets.push({ abs, content });
    }

    const skillFiles = collectSkillFiles();
    for (const abs of skillFiles) {
        const content = checkLineCeiling(abs, LIMITS.skillMd, 'docs-skill-line-ceiling', findings);
        if (content !== null) scanTargets.push({ abs, content });
    }

    for (const target of scanTargets) scanReferences(target.abs, target.content, scripts, findings);
    return { findings, meta: { docsChecked: docFiles.length, skillsChecked: skillFiles.length, scannedFiles: scanTargets.length } };
}

if (require.main === module) {
    const flags = parseCliFlags();
    const { findings, meta } = runDocsCheck();
    const report = emitReport('check-docs', findings, meta, flags);
    process.exit(report.ok ? 0 : 1);
}

module.exports = { runDocsCheck };
