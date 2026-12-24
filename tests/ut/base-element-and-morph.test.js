const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

test('brand-agnostic custom elements exist and follow <= 300 line ceiling', () => {
    const files = [
        'src/core/ui/base-element.ts',
        'src/core/ui/app-shell.ts',
        'src/features/itinerary/ui/elements/live-clock.ts',
        'src/features/itinerary/ui/elements/budget-summary.ts',
        'src/features/itinerary/ui/elements/map-panel.ts',
        'src/features/itinerary/ui/elements/filter-bar.ts',
        'src/features/itinerary/ui/elements/place-card.ts',
        'src/features/itinerary/ui/elements/trip-header-bar.ts',
        'src/features/itinerary/ui/elements/step-nav-bar.ts',
        'src/features/itinerary/ui/elements/selection-summary-strip.ts',
        'src/common/ui/dom-morph.helper.ts'
    ];
    for (const rel of files) {
        const full = path.join(ROOT, rel);
        assert.equal(fs.existsSync(full), true, `Missing ${rel}`);
        const content = fs.readFileSync(full, 'utf8');
        const lineCount = content.split(/\r?\n/).length;
        assert.equal(lineCount <= 300, true, `${rel} exceeds 300 lines (${lineCount})`);
        assert.equal(/(?:duhi|travel-planner)/i.test(path.basename(rel)), false, `${rel} contains brand name`);
    }
});

test('BaseElement exposes lifecycle and fine-grained DOM helpers', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/core/ui/base-element.ts'), 'utf8');
    assert.match(src, /class BaseElement extends BaseHtmlElement/);
    assert.match(src, /protected isMounted = false;/);
    assert.match(src, /disconnectedCallback\(\): void/);
    assert.match(src, /protected patchText\(/);
    assert.match(src, /protected toggleAttr\(/);
    assert.match(src, /protected reconcileKeyedList</);
    assert.match(src, /protected subscribeSlice\(/);
});

test('check-patterns blocks raw container innerHTML and brand identifiers', () => {
    const { scanPatternContent } = require('../../scripts/checks/check-patterns.js');
    const innerHtmlFindings = [];
    scanPatternContent('src/features/itinerary/ui/controllers/sample.controller.ts', 'this.innerHTML = "<div/>";', innerHtmlFindings);
    assert.equal(innerHtmlFindings.some(f => f.rule === 'no-container-innerhtml'), true);

    const brandFindings = [];
    scanPatternContent('src/core/ui/duhi-sample.ts', 'export class DuhiSampleElement {}', brandFindings);
    assert.equal(brandFindings.filter(f => f.rule === 'no-brand-in-identifier').length >= 2, true);
});
