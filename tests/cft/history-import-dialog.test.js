'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');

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

test('renderHistoryImportDialogMarkup renders import, template, and ai tabs in VI and EN with preview & error states', () => {
    // 1. Import tab (VI) with error banner & no preview
    const htmlImportErr = dialogRendererMod.renderHistoryImportDialogMarkup(makeBaseState({
        activeTab: 'import',
        pasteText: '### 1_LichTrinh',
        errorText: 'Không thể đọc tệp Excel cũ'
    }));
    assert.ok(htmlImportErr.includes('id="tp-hist-import-dialog"'));
    assert.ok(htmlImportErr.includes('role="alert"') && htmlImportErr.includes('Không thể đọc tệp Excel cũ'));
    assert.ok(htmlImportErr.includes('data-imp-tab="import" aria-selected="true"'));
    assert.ok(!htmlImportErr.includes('id="tp-imp-preview-box"'));

    // 2. Import tab (EN) with preview (including sideCities) — strictly 1 preview box in DOM
    i18nMod.setLanguage('en');
    const htmlImpEn = dialogRendererMod.renderHistoryImportDialogMarkup(makeBaseState({
        activeTab: 'import',
        preview: makeSamplePreview(['Suzhou', 'Hangzhou'])
    }));
    assert.equal((htmlImpEn.match(/id="tp-imp-preview-box"/g) || []).length, 1);
    assert.ok(htmlImpEn.includes('7 days') && htmlImpEn.includes('42 stops'));
    assert.ok(htmlImpEn.includes('16 dining spots') && htmlImpEn.includes('14 packing items'));
    assert.ok(htmlImpEn.includes('Suzhou → Hangzhou'));

    // 2b. Template tab (EN) hides preview box cleanly
    const htmlTplEn = dialogRendererMod.renderHistoryImportDialogMarkup(makeBaseState({
        activeTab: 'template',
        preview: makeSamplePreview(['Suzhou', 'Hangzhou'])
    }));
    assert.ok(htmlTplEn.includes('data-imp-tab="template" aria-selected="true"'));
    assert.ok(htmlTplEn.includes('id="btn-imp-dl-xlsx"') && htmlTplEn.includes('id="btn-imp-dl-csv"'));
    assert.ok(!htmlTplEn.includes('id="tp-imp-preview-box"'));

    // 3. AI Prompt tab (VI) with preview without sideCities — strictly 1 preview box in DOM
    i18nMod.setLanguage('vi');
    const htmlAiVi = dialogRendererMod.renderHistoryImportDialogMarkup(makeBaseState({
        activeTab: 'ai',
        aiPasteText: '```csv\n### 1_LichTrinh\n```',
        preview: makeSamplePreview(undefined)
    }));
    assert.equal((htmlAiVi.match(/id="tp-imp-preview-box"/g) || []).length, 1);
    assert.ok(htmlAiVi.includes('data-imp-tab="ai" aria-selected="true"'));
    assert.ok(htmlAiVi.includes('id="tp-ai-prompt-out"') && htmlAiVi.includes('### 1_LichTrinh'));
    assert.ok(htmlAiVi.includes('id="btn-imp-copy-prompt"') && htmlAiVi.includes('id="btn-imp-parse-ai"'));
    assert.ok(htmlAiVi.includes('7 ngày') && htmlAiVi.includes('42 mục'));
    assert.ok(htmlAiVi.includes('16 quán đặc sản') && htmlAiVi.includes('14 mục hành lý'));
});
