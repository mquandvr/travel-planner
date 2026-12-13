const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

test('Project has core entry points, PWA files, and accessibility/reduced-motion tokens', () => {
    const tokens = fs.readFileSync(path.join(ROOT, 'src/core/ui/styles/theme-tokens.css'), 'utf8');
    assert.match(tokens, /prefers-reduced-motion:\s*reduce/);
    assert.match(tokens, /--focus-ring:/);
    assert.ok(fs.existsSync(path.join(ROOT, 'src/index.html')));
    assert.ok(fs.existsSync(path.join(ROOT, 'src/main.ts')));
    assert.ok(fs.existsSync(path.join(ROOT, 'src/sw.js')));
    assert.ok(fs.existsSync(path.join(ROOT, 'src/manifest.webmanifest')));
    assert.ok(fs.existsSync(path.join(ROOT, 'scripts/plugin-discovery.js')));
});
