'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist-web', 'vendor', 'target', 'gen']);

function walkFiles(dir, exts, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (SKIP_DIRS.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            walkFiles(full, exts, out);
        } else if (!exts || exts.some((ext) => entry.name.endsWith(ext))) {
            out.push(full);
        }
    }
    return out;
}

function relPath(absPath) {
    return path.relative(ROOT, absPath).replace(/\\/g, '/');
}

function listSubdirs(relDir) {
    const abs = path.join(ROOT, relDir);
    if (!fs.existsSync(abs)) return [];
    return fs.readdirSync(abs, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name);
}

/** Strip single-line // and block /* *\/ comments while keeping line count identical. */
function stripComments(source, isCss = false) {
    let out = source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
    if (!isCss) {
        out = out.replace(/(^|[^:\\])\/\/[^\n]*/g, (m, pre) => pre + ' '.repeat(m.length - pre.length));
    }
    return out;
}

function lineNumberAt(text, index) {
    let line = 1;
    for (let i = 0; i < index; i++) {
        if (text.charCodeAt(i) === 10) line++;
    }
    return line;
}

function parseCliFlags(argv = process.argv.slice(2)) {
    return {
        json: argv.includes('--json'),
        strict: argv.includes('--strict'),
        target: argv.find((a) => !a.startsWith('-')) || null,
    };
}

function emitReport(name, findings, meta = {}, flags = {}) {
    const errors = findings.filter((f) => f.severity === 'error');
    const warns = findings.filter((f) => f.severity === 'warn');
    const ok = errors.length === 0 && (!flags.strict || warns.length === 0);

    const payload = {
        checker: name,
        ok,
        errors: errors.length,
        warnings: warns.length,
        meta,
        findings,
    };

    if (flags.json) {
        process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
    } else {
        const icon = ok ? 'PASS' : 'FAIL';
        console.log(`[${icon}] ${name} — ${errors.length} error(s), ${warns.length} warning(s)`);
        for (const f of findings) {
            const loc = f.file ? (f.line ? `${f.file}:${f.line}` : f.file) : '-';
            console.log(`  [${f.severity.toUpperCase()}] ${f.rule} (${loc}): ${f.message}`);
        }
    }
    return payload;
}

module.exports = {
    ROOT,
    walkFiles,
    relPath,
    listSubdirs,
    stripComments,
    lineNumberAt,
    parseCliFlags,
    emitReport,
};
