'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');
const { buildDemoPlan, buildDemoResearch } = require('../../server/demo-data');

function loadTs(relPath) {
    const abs = path.join(__dirname, '..', '..', relPath);
    const out = esbuild.buildSync({
        entryPoints: [abs],
        bundle: true,
        write: false,
        format: 'cjs',
        platform: 'node'
    });
    const mod = { exports: {} };
    const fn = new Function('exports', 'require', 'module', out.outputFiles[0].text);
    fn(mod.exports, require, mod);
    return mod.exports;
}

const gsheet = loadTs('src/features/itinerary/domain/google-sheet-export.ts');

test('buildGoogleSheetXlsx creates valid 6-sheet OOXML .xlsx with SUM/SUMIF formulas and boolean check cells', () => {
    const input = {
        origin: 'TP. Hồ Chí Minh',
        destination: 'Đà Nẵng',
        departDate: '2026-12-22',
        returnDate: '2026-12-25',
        days: 4,
        adults: 2,
        children: 0,
        flightCabin: 'Phổ thông',
        flightTime: 'morning',
        directOnly: true,
        flightNotes: '',
        hotelStars: '4★',
        hotelArea: 'Biển Mỹ Khê',
        hotelAmenities: '',
        hotelBudget: '',
        tripStyle: 'balanced',
        extraNotes: '',
        notebookNotes: '',
        lang: 'vi'
    };

    const plan = buildDemoPlan(input, buildDemoResearch(input));
    const bytes = gsheet.buildGoogleSheetXlsx(plan, 'vi');
    assert.ok(bytes instanceof Uint8Array && bytes.length > 5000);
    // ZIP local file header signature: PK\x03\x04
    assert.equal(bytes[0], 0x50);
    assert.equal(bytes[1], 0x4b);
    assert.equal(bytes[2], 0x03);
    assert.equal(bytes[3], 0x04);

    // Since stored ZIP keeps XML uncompressed, verify all 6 sheets, formulas, and boolean cells
    const text = new TextDecoder().decode(bytes);
    for (const part of ['xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet6.xml']) {
        assert.ok(text.includes(part), `Missing ${part} in .xlsx`);
    }
    for (const tabName of ['Tổng quan', 'Từng ngày', 'Chi phí dự kiến', 'Ăn uống', 'Vui chơi', 'Khách sạn']) {
        assert.ok(text.includes(tabName), `Missing sheet name: ${tabName}`);
    }
    assert.ok(text.includes('SUMIF('), 'Expected SUMIF formula for selectable rows');
    assert.ok(text.includes('COUNTIF('), 'Expected COUNTIF formula for selected count');
    assert.ok(text.includes('t="b"'), 'Expected boolean cells for Google Sheets checkboxes');

    const enBytes = gsheet.buildGoogleSheetXlsx(plan, 'en');
    const enText = new TextDecoder().decode(enBytes);
    for (const tabName of ['Summary', 'Day-by-Day', 'Budget', 'Dining', 'Activities', 'Hotels']) {
        assert.ok(enText.includes(tabName), `Missing EN sheet name: ${tabName}`);
    }
});
