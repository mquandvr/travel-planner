'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');

let csvMod;
let zipMod;
let xlsxMod;
let budgetMod;
let coordsMod;
let mapperMod;
let tplMod;

test.before(async () => {
    csvMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/csv-reader.ts'));
    zipMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/zip-reader.ts'));
    xlsxMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/xlsx-reader.ts'));
    budgetMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/spreadsheet-budget.helper.ts'));
    coordsMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/spreadsheet-coords.helper.ts'));
    mapperMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/spreadsheet-to-trip.mapper.ts'));
    tplMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/trip-template.helper.ts'));
});

function buildRawZip(entries) {
    const enc = new TextEncoder();
    const parts = [];
    const cds = [];
    let offset = 0;
    for (const item of entries) {
        const nameBytes = enc.encode(item.name);
        const rawBytes = enc.encode(item.data);
        const lfh = new Uint8Array(30 + nameBytes.length);
        const lv = new DataView(lfh.buffer);
        lv.setUint32(0, item.badLfh ? 0xdeadbeef : 0x04034b50, true);
        lv.setUint16(8, item.method ?? 0, true);
        lv.setUint32(18, rawBytes.length, true);
        lv.setUint32(22, rawBytes.length, true);
        lv.setUint16(26, nameBytes.length, true);
        lfh.set(nameBytes, 30);
        parts.push(lfh, rawBytes);

        const cd = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(cd.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(10, item.method ?? 0, true);
        cv.setUint32(20, item.compSizeOverride ?? rawBytes.length, true);
        cv.setUint32(24, rawBytes.length, true);
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint32(42, offset, true);
        cd.set(nameBytes, 46);
        cds.push(cd);
        offset += lfh.length + rawBytes.length;
    }
    const cdSize = cds.reduce((s, c) => s + c.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    const out = new Uint8Array(offset + cdSize + eocd.length);
    let pos = 0;
    for (const p of [...parts, ...cds, eocd]) { out.set(p, pos); pos += p.length; }
    return out;
}

test('csv-reader, zip-reader, xlsx-reader, trip-template & spreadsheet-coords edge branches reach 100%', async () => {
    // csv-reader: trailing newline (field===0 && row===0) & blank row in splitCsvIntoSections
    assert.equal(csvMod.parseCsvRows('a,b\n1,2\n').length, 2);
    assert.equal(csvMod.splitCsvIntoSections([[''], ['07/02', 'Shanghai', '09:00', 'Bund']]).length, 1);

    // zip-reader: bad LFH signature on entry 2, oversized compSize > bytes.length, unsupported method=9
    const zEdges = buildRawZip([
        { name: 'ok.txt', data: '1' },
        { name: 'bad-lfh.txt', data: '2', badLfh: true },
        { name: 'overflow.txt', data: '3', compSizeOverride: 99999 },
        { name: 'method9.txt', data: '4', method: 9 }
    ]);
    const entries = await zipMod.readZipEntries(zEdges);
    assert.equal(entries.size, 1);
    assert.ok(entries.has('ok.txt'));

    // xlsx-reader: sheet missing name & r:id, cell with non-letter ref r="123"
    const xEdges = buildRawZip([
        { name: 'xl/workbook.xml', data: '<workbook><sheets><sheet foo="1"/><sheet name="S1" r:id="rId1"/></sheets></workbook>' },
        { name: 'xl/_rels/workbook.xml.rels', data: '<Relationships><Relationship Id="rId1" Target="worksheets/s1.xml"/></Relationships>' },
        { name: 'xl/worksheets/s1.xml', data: '<worksheet><sheetData><row><c r="123"><v>42</v></c></row></sheetData></worksheet>' }
    ]);
    const xr = await xlsxMod.parseXlsxBuffer(xEdges);
    assert.equal(xr.isOk, true);
    assert.equal(xr.sheets[0].rows[0][0], '42');

    // trip-template default args & spreadsheet-coords empty hints
    assert.equal(tplMod.buildTemplateSheets().length, 5);
    assert.ok(tplMod.buildTemplateCsvUtf8Bom().startsWith('\uFEFF'));
    assert.equal(zipMod.isZipMagic(tplMod.buildTemplateXlsxBytes()), true);
    assert.equal(coordsMod.resolveSpreadsheetPlaceCoords('X', '', 1, '').city, 'Đà Nẵng');
});

test('spreadsheet-budget.helper edge branches reach 100%', () => {
    // parseVndAmountFromText: punctuation-only token skipped (`... 100.000`), undefined input
    assert.equal(budgetMod.parseVndAmountFromText('... 100.000'), 100000);
    assert.equal(budgetMod.parseVndAmountFromText(''), 0);

    // parseBudgetSheetRows: missing rate value, empty rows, Part A missing col 2 / col 1, USD mult=0 & unitUsd=0, Part B col2/col1/empty
    const b = budgetMod.parseBudgetSheetRows([
        [],
        ['1 CNY =', '', '1 USD ='],
        ['A. CHI PHÍ ĐÃ ĐẶT'],
        [],
        ['Only Label'],
        ['Fallback Col1', '500.000 đ'],
        ['Zero USD', 'Đã đặt', '100.000 đ', '', '', 'US$0 × 2'],
        ['MultZero USD', 'Đã đặt', '250.000 đ', '', '', 'US$10 × 0'],
        ['B. CHI PHÍ DỰ TRÙ'],
        ['Hotel Col2', '', '1.200.000 đ'],
        ['Hotel Col1', '1.100.000 đ'],
        ['Hotel Empty']
    ]);
    assert.equal(b.bookedCosts.length, 3);
    assert.equal(b.bookedCosts[2].currency, 'USD');
    assert.equal(b.bookedCosts[2].amount, 10);
    assert.equal(b.unbookedHotelTotalVnd, 1100000);

    // parseChecklistSheetRows & parsePackingSheetRows: empty rows, no dueOffsetDays, missing optional cols
    const ck = budgetMod.parseChecklistSheetRows([
        [],
        ['Linh hoạt', 'Mua bảo hiểm', 'Kiểm tra kỹ', 'Cao', 'App', 'Chờ xác nhận'],
        ['Linh hoạt', 'Không cột phụ']
    ]);
    assert.equal(ck.length, 2);
    assert.equal(ck[0].dueOffsetDays, undefined);
    assert.equal(ck[0].status, 'pending');
    assert.equal(ck[1].priority, 'tip');

    const pk = budgetMod.parsePackingSheetRows([
        [],
        ['Áo khoác', 'Áo phao', '1', 'Bắt buộc', 'Ghi chú'],
        ['Khác', 'Bàn chải']
    ]);
    assert.equal(pk[0].group, 'clothing');
    assert.equal(pk[1].qty, '1');

    // parseDiningSheetRows: empty row, CJK-only address, no address / no sigs / no tip / no price
    const dine = budgetMod.parseDiningSheetRows([
        [],
        ['Shanghai', 'Minimal Cafe'],
        ['Shanghai', 'CJK Spot', '中餐馆', '上海市黄浦区1号', '', '', '', 'Great tip']
    ]);
    assert.equal(dine.length, 2);
    assert.match(dine[0].address, /Minimal Cafe/);
    assert.equal(dine[1].addressLocal, '上海市黄浦区1号');
    assert.equal(dine[1].highlight, 'Great tip');
});

test('spreadsheet-to-trip.mapper edge branches reach 100%', () => {
    assert.equal(mapperMod.stripSpreadsheetCodeFence(''), '');
    assert.equal(mapperMod.parseCsvTextToTripPreview('07/02,Shanghai,09:00,Bund\n07/02,Shanghai,12:00,Lunch').isOk, true);

    // Multi-branch EN & VI mapping: unnamed sheet, no date on row 1, late lunarLabel, no time range, reversed time range,
    // empty city fallback, duplicate place dedup, all 4 periods in EN & VI, USD booked cost, no sideCities
    for (const lang of ['en', 'vi']) {
        const res = mapperMod.parseSpreadsheetToTripPreview([
            {
                name: '',
                rows: [
                    ['Note', '', 'No time', 'Skipped Note Row'],
                    ['', '', '08:00-09:30', 'Morning Walk', '', '', '', ''],
                    ['07/02/2027', '', '', 'All Day Spot'],
                    ['07/02/2027\nMùng 2', '', '14:00-13:00', 'Reversed Time Lunch', '', '', '100k', ''],
                    ['2027-02-07\nMùng 2', '', '12:30', 'Morning Walk', '', '', '50k', ''],
                    ['2027-02-07', '', '15:30', 'Afternoon Museum', '', '', '120k', ''],
                    ['2027-02-07', '', '19:30', 'Evening Dining', '', '', '200k', '']
                ]
            },
            {
                name: '3_ChiPhi_TyGia',
                rows: [
                    ['A. BOOKED'],
                    ['Insurance', 'Paid', '776.000 đ', '', '', 'US$14.94 × 2']
                ]
            }
        ], lang);
        assert.equal(res.isOk, true);
        assert.equal(res.preview.trip.request.destination, 'Thượng Hải');
        assert.equal(res.preview.trip.request.sideCities, undefined);
        assert.ok(res.preview.bookedTotalVnd > 700000);
    }

    // Default lang parameter on parseSpreadsheetToTripPreview
    const defRes = mapperMod.parseSpreadsheetToTripPreview([{
        name: '1_LichTrinh',
        rows: [['2027-02-07', 'Shanghai', '09:00', 'The Bund']]
    }]);
    assert.equal(defRes.isOk, true);
});
