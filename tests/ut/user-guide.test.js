const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

function extractGuideKeys(filePath) {
    const content = fs.readFileSync(filePath, 'utf8');
    const keys = [];
    for (const m of content.matchAll(/'(guide\.[a-zA-Z0-9_]+)'\s*:/g)) {
        keys.push(m[1]);
    }
    return keys.sort();
}

test('Interactive User Guide feature adheres to lazy-load, file-size, 6-screen tour, and header contracts', () => {
    const guideFiles = [
        'src/features/guide/index.ts',
        'src/features/guide/ui/guide.screens.ts',
        'src/features/guide/ui/guide.steps.ts',
        'src/features/guide/ui/guide.renderer.ts',
        'src/features/guide/ui/guide.styles.ts',
        'src/features/guide/ui/user-guide.dialog.ts'
    ];
    for (const rel of guideFiles) {
        const abs = path.join(ROOT, rel);
        assert.ok(fs.existsSync(abs), `Missing ${rel}`);
        const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/).length;
        assert.ok(lines <= 300, `${rel} has ${lines} lines (limit 300)`);
    }

    const hintSrc = fs.readFileSync(path.join(ROOT, 'src/app/guide-hint.ts'), 'utf8');
    assert.match(hintSrc, /du_hi_guide_dismissed/);
    assert.match(hintSrc, /import\(['"]\.\.\/features\/guide['"]\)/);

    const screensSrc = fs.readFileSync(path.join(ROOT, 'src/features/guide/ui/guide.screens.ts'), 'utf8');
    const stepsSrc = fs.readFileSync(path.join(ROOT, 'src/features/guide/ui/guide.steps.ts'), 'utf8');
    for (const screenId of ['history', 'create', 'flights', 'hotels', 'places', 'timeline']) {
        assert.match(screensSrc, new RegExp(`id:\\s*'${screenId}'`), `Missing screen ${screenId}`);
        assert.match(stepsSrc, new RegExp(`\\b${screenId}:\\s*\\[`), `Missing per-screen tour for ${screenId}`);
    }

    const html = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8');
    assert.match(html, /id="btn-guide"/);
    assert.match(html, /data-i18n="guide\.btnLabel"/);
    assert.match(html, /data-i18n-aria="guide\.btnAria"/);
});

test('Interactive User Guide VI and EN locales have 100% key parity across all 6 screens and 6 per-screen tours', () => {
    const viKeys = extractGuideKeys(path.join(ROOT, 'src/core/i18n/locales/vi.ts'));
    const enKeys = extractGuideKeys(path.join(ROOT, 'src/core/i18n/locales/en.ts'));
    assert.deepEqual(viKeys, enKeys);
    for (const required of [
        'guide.btnLabel', 'guide.btnAria', 'guide.tabScreens', 'guide.tabTour', 'guide.tabTips',
        'guide.tourPrefix',
        'guide.scr1Title', 'guide.scr2Title', 'guide.scr3Title',
        'guide.scr4Title', 'guide.scr5Title', 'guide.scr6Title',
        'guide.tourHist1Title', 'guide.tourCreate1Title', 'guide.tourFlight1Title',
        'guide.tourHotel1Title', 'guide.tourPlace1Title', 'guide.tourDetail1Title',
        'guide.tip1Title', 'guide.tip4Title', 'guide.hintStart', 'guide.hintLater'
    ]) {
        assert.ok(viKeys.includes(required), `Missing translation key ${required}`);
    }
});
