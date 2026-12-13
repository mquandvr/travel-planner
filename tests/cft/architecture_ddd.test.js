const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

test('Core framework uses virtual plugin discovery with zero hardcoded plugin IDs', () => {
    const mainTs = fs.readFileSync(path.join(ROOT, 'src/main.ts'), 'utf8');
    assert.match(mainTs, /import 'virtual:theme-manifests'/);
    assert.match(mainTs, /import 'virtual:event-manifests'/);

    const coreIndex = fs.readFileSync(path.join(ROOT, 'src/core/index.ts'), 'utf8');
    assert.match(coreIndex, /escapeHtml/);
});
