'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const CSS_PATH = path.join(ROOT, 'src/features/trip-history/ui/history-import-dialog.css');

let dialogRendererMod;
let i18nMod;

test.before(async () => {
    dialogRendererMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/ui/history-import-dialog.renderer.ts'));
    i18nMod = await loadTsModule(path.join(ROOT, 'src/core/i18n/index.ts'));
});

test.afterEach(() => {
    i18nMod.setLanguage('vi');
});

function makeBaseState(overrides = {}) {
    return {
        activeTab: 'import',
        pasteText: '',
        preview: null,
        errorText: '',
        aiInput: {
            origin: 'TP. Hồ Chí Minh',
            cities: 'Thượng Hải, Tô Châu, Hàng Châu',
            departDate: '2027-02-07',
            returnDate: '2027-02-13',
            guests: 2,
            styleNotes: 'Ưu tiên ẩm thực'
        },
        aiPasteText: '',
        ...overrides
    };
}

function makeSamplePreview(sideCities) {
    return {
        trip: {
            id: 'trip-imp-1',
            headline: 'Thượng Hải – Tô Châu – Hàng Châu (07/02 – 13/02)',
            request: {
                origin: 'TP. Hồ Chí Minh',
                destination: 'Thượng Hải',
                ...(sideCities !== undefined ? { sideCities } : {}),
                departDate: '2027-02-07',
                returnDate: '2027-02-13'
            }
        },
        dayCount: 7,
        blockCount: 42,
        diningCount: 16,
        checklistCount: 10,
        packingCount: 14,
        bookedTotalVnd: 35064035,
        estimatedTotalVnd: 25862021
    };
}

function assertNoDuplicateIds(html, label) {
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    const seen = new Set();
    const dups = [];
    for (const id of ids) {
        if (seen.has(id)) dups.push(id);
        seen.add(id);
    }
    assert.deepEqual(dups, [], `Expected 0 duplicate IDs (${label}), found: ${dups.join(', ')}`);
}

function assertActiveTabContract(html, activeTab) {
    const allTabs = ['import', 'template', 'ai'];
    assert.match(html, new RegExp(`<dialog[^>]*class="[^"]*tp-imp-viewport-lock[^"]*"[^>]*data-viewport-lock="mobile-sheet"[^>]*data-active-tab="${activeTab}"`));
    assert.match(html, new RegExp(`class="tp-imp-dlg-body"[^>]*data-active-tab="${activeTab}"`));
    assert.equal((html.match(/role="tabpanel"/g) || []).length, 1, `Only 1 active tabpanel for ${activeTab}`);
    assert.equal((html.match(/data-imp-panel="/g) || []).length, 1, `Only 1 data-imp-panel for ${activeTab}`);
    assert.match(html, new RegExp(`<section[^>]*role="tabpanel"[^>]*id="tp-imp-panel-${activeTab}"[^>]*aria-labelledby="tp-imp-tab-${activeTab}"[^>]*data-imp-panel="${activeTab}"`));

    for (const tab of allTabs) {
        const isAct = tab === activeTab;
        const tabRe = new RegExp(`id="tp-imp-tab-${tab}"[^>]*class="tp-pill${isAct ? ' is-active' : ''}"[^>]*data-imp-tab="${tab}"[^>]*aria-selected="${isAct ? 'true' : 'false'}"[^>]*aria-controls="tp-imp-panel-${tab}"`);
        assert.match(html, tabRe, `Tab button ${tab} ARIA contract mismatch when activeTab=${activeTab}`);
        if (!isAct) {
            assert.equal(html.includes(`data-imp-panel="${tab}"`), false, `Inactive panel ${tab} must not render`);
        }
    }
    assertNoDuplicateIds(html, `tab=${activeTab}`);
}

test('renderHistoryImportDialogMarkup isolates all 3 tab panels & ARIA contracts in both VI and EN', () => {
    for (const lang of ['vi', 'en']) {
        i18nMod.setLanguage(lang);
        for (const tab of ['import', 'template', 'ai']) {
            const html = dialogRendererMod.renderHistoryImportDialogMarkup(makeBaseState({ activeTab: tab }));
            assertActiveTabContract(html, tab);
            assert.equal(html.includes('has-pinned-footer'), false);
            assert.equal(html.includes('id="tp-imp-dlg-foot"'), false);
            assert.equal(html.includes('id="btn-imp-confirm-save"'), false);
            assert.equal(html.includes('id="tp-imp-preview-box"'), false);
        }
        // Template tab language-specific sheet descriptions
        const tplHtml = dialogRendererMod.renderHistoryImportDialogMarkup(makeBaseState({ activeTab: 'template' }));
        assert.ok(tplHtml.includes('id="btn-imp-dl-xlsx"') && tplHtml.includes('id="btn-imp-dl-csv"'));
        if (lang === 'en') {
            assert.ok(tplHtml.includes('Date/Lunar') && tplHtml.includes('Live FX'));
        } else {
            assert.ok(tplHtml.includes('Ngày/Âm lịch') && tplHtml.includes('Tỷ giá CNY/USD'));
        }
    }
});

test('renderHistoryImportDialogMarkup renders pinned footer, single preview, error alert, and hides footer on template tab', () => {
    // 1. Import tab (VI) with error banner & no preview
    const htmlImportErr = dialogRendererMod.renderHistoryImportDialogMarkup(makeBaseState({
        activeTab: 'import',
        pasteText: '### 1_LichTrinh',
        errorText: 'Không thể đọc tệp Excel cũ'
    }));
    assertActiveTabContract(htmlImportErr, 'import');
    assert.ok(htmlImportErr.includes('role="alert"') && htmlImportErr.includes('Không thể đọc tệp Excel cũ'));
    assert.equal(htmlImportErr.includes('has-pinned-footer'), false);
    assert.equal(htmlImportErr.includes('id="tp-imp-dlg-foot"'), false);

    // 2. Import tab (EN) with preview (including sideCities) — pinned footer & strictly 1 preview + 1 confirm button
    i18nMod.setLanguage('en');
    const htmlImpEn = dialogRendererMod.renderHistoryImportDialogMarkup(makeBaseState({
        activeTab: 'import',
        preview: makeSamplePreview(['Suzhou', 'Hangzhou'])
    }));
    assertActiveTabContract(htmlImpEn, 'import');
    assert.ok(htmlImpEn.includes('class="tp-imp-dlg-shell has-pinned-footer"'));
    assert.match(htmlImpEn, /<footer class="tp-imp-dlg-foot" id="tp-imp-dlg-foot">[\s\S]*id="btn-imp-confirm-save"[\s\S]*<\/footer>/);
    assert.equal((htmlImpEn.match(/id="tp-imp-preview-box"/g) || []).length, 1);
    assert.equal((htmlImpEn.match(/id="btn-imp-confirm-save"/g) || []).length, 1);
    assert.ok(htmlImpEn.includes('7 days') && htmlImpEn.includes('42 stops'));
    assert.ok(htmlImpEn.includes('16 dining spots') && htmlImpEn.includes('14 packing items'));
    assert.ok(htmlImpEn.includes('Suzhou → Hangzhou'));

    // 3. Template tab (EN) with non-null preview must hide preview box AND pinned footer
    const htmlTplEn = dialogRendererMod.renderHistoryImportDialogMarkup(makeBaseState({
        activeTab: 'template',
        preview: makeSamplePreview(['Suzhou', 'Hangzhou'])
    }));
    assertActiveTabContract(htmlTplEn, 'template');
    assert.equal(htmlTplEn.includes('has-pinned-footer'), false);
    assert.equal(htmlTplEn.includes('id="tp-imp-dlg-foot"'), false);
    assert.equal(htmlTplEn.includes('id="btn-imp-confirm-save"'), false);
    assert.equal(htmlTplEn.includes('id="tp-imp-preview-box"'), false);

    // 4. AI Prompt tab (VI) with preview without sideCities — pinned footer & strictly 1 preview + 1 confirm button
    i18nMod.setLanguage('vi');
    const htmlAiVi = dialogRendererMod.renderHistoryImportDialogMarkup(makeBaseState({
        activeTab: 'ai',
        aiPasteText: '```csv\n### 1_LichTrinh\n```',
        preview: makeSamplePreview(undefined)
    }));
    assertActiveTabContract(htmlAiVi, 'ai');
    assert.ok(htmlAiVi.includes('class="tp-imp-dlg-shell has-pinned-footer"'));
    assert.match(htmlAiVi, /<footer class="tp-imp-dlg-foot" id="tp-imp-dlg-foot">[\s\S]*id="btn-imp-confirm-save"[\s\S]*<\/footer>/);
    assert.equal((htmlAiVi.match(/id="tp-imp-preview-box"/g) || []).length, 1);
    assert.equal((htmlAiVi.match(/id="btn-imp-confirm-save"/g) || []).length, 1);
    assert.ok(htmlAiVi.includes('id="tp-ai-prompt-out"') && htmlAiVi.includes('### 1_LichTrinh'));
    assert.ok(htmlAiVi.includes('id="btn-imp-copy-prompt"') && htmlAiVi.includes('id="btn-imp-parse-ai"'));
    assert.ok(htmlAiVi.includes('7 ngày') && htmlAiVi.includes('42 mục'));
    assert.ok(htmlAiVi.includes('16 quán đặc sản') && htmlAiVi.includes('14 mục hành lý'));
});

test('history-import-dialog.css enforces mobile full-viewport lock, safe-area insets, and anti-overflow guards', () => {
    const css = fs.readFileSync(CSS_PATH, 'utf8');
    const mobileIdx = css.indexOf('@media (width <= 768px)');
    assert.ok(mobileIdx > 0, 'Expected @media (width <= 768px) block');
    const mobileCss = css.slice(mobileIdx);

    // Base anti-overflow & touch-scroll contracts
    assert.match(css, /overflow-x:\s*clip/);
    assert.match(css, /overscroll-behavior:\s*none/);
    assert.match(css, /overscroll-behavior-y:\s*contain/);
    assert.match(css, /touch-action:\s*pan-y/);
    assert.match(css, /min-width:\s*0/);
    assert.match(css, /overflow-wrap:\s*anywhere/);

    // Mobile full-viewport sheet lock & safe-area insets
    assert.match(mobileCss, /html:has\(dialog\.tp-hist-import-dialog\[open\]\)/);
    assert.match(mobileCss, /tp-history-page:has\(dialog\.tp-hist-import-dialog\[open\]\)/);
    assert.match(mobileCss, /position:\s*fixed/);
    assert.match(mobileCss, /inset:\s*0/);
    assert.match(mobileCss, /height:\s*100dvh/);
    assert.match(mobileCss, /max-height:\s*100dvh/);
    assert.match(mobileCss, /overflow-x:\s*clip/);
    assert.match(mobileCss, /overscroll-behavior:\s*none/);
    assert.match(mobileCss, /env\(safe-area-inset-top/);
    assert.match(mobileCss, /env\(safe-area-inset-bottom/);
    assert.match(mobileCss, /\.tp-imp-dlg-shell\.has-pinned-footer\s+\.tp-imp-dlg-body/);
});
