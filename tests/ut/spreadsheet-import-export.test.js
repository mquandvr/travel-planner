'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const REAL_XLSX_PATH = 'C:/Users/mquan/.gemini/antigravity/brain/59c8b93c-b310-4fea-b690-63eb2d4464c5/.user_uploaded/media_1798702945716_1a082551.xlsx';

let csvMod;
let zipMod;
let xlsxMod;
let budgetMod;
let coordsMod;
let mapperMod;
let tplMod;
let aiPromptMod;

test.before(async () => {
    csvMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/csv-reader.ts'));
    zipMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/zip-reader.ts'));
    xlsxMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/xlsx-reader.ts'));
    budgetMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/spreadsheet-budget.helper.ts'));
    coordsMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/spreadsheet-coords.helper.ts'));
    mapperMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/spreadsheet-to-trip.mapper.ts'));
    tplMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/trip-template.helper.ts'));
    aiPromptMod = await loadTsModule(path.join(ROOT, 'src/features/trip-history/domain/ai-prompt.helper.ts'));
});

function buildCustomZip(entries) {
    const enc = new TextEncoder();
    const parts = [];
    const cds = [];
    let offset = 0;
    for (const item of entries) {
        const nameBytes = enc.encode(item.name);
        const rawBytes = typeof item.data === 'string' ? enc.encode(item.data) : item.data;
        const method = item.deflate ? 8 : 0;
        const compBytes = item.deflate ? new Uint8Array(zlib.deflateRawSync(rawBytes)) : rawBytes;
        const lfh = new Uint8Array(30 + nameBytes.length);
        const lv = new DataView(lfh.buffer);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);
        lv.setUint16(8, method, true);
        lv.setUint32(18, compBytes.length, true);
        lv.setUint32(22, rawBytes.length, true);
        lv.setUint16(26, nameBytes.length, true);
        lfh.set(nameBytes, 30);
        parts.push(lfh, compBytes);

        const cd = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(cd.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint16(10, method, true);
        cv.setUint32(20, compBytes.length, true);
        cv.setUint32(24, rawBytes.length, true);
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint32(42, offset, true);
        cd.set(nameBytes, 46);
        cds.push(cd);
        offset += lfh.length + compBytes.length;
    }
    const cdSize = cds.reduce((s, c) => s + c.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    const total = offset + cdSize + eocd.length;
    const out = new Uint8Array(total);
    let pos = 0;
    for (const p of [...parts, ...cds, eocd]) { out.set(p, pos); pos += p.length; }
    return out;
}

test('Template XLSX & CSV round-trip 100% in both VI and EN', async () => {
    for (const lang of ['vi', 'en']) {
        const xlsxBytes = tplMod.buildTemplateXlsxBytes(lang);
        assert.equal(zipMod.isZipMagic(xlsxBytes), true);
        const parsedXlsx = await xlsxMod.parseXlsxBuffer(xlsxBytes);
        assert.equal(parsedXlsx.isOk, true);
        assert.equal(parsedXlsx.sheets.length, 5);

        const previewXlsx = mapperMod.parseSpreadsheetToTripPreview(parsedXlsx.sheets, lang, 'template-2027.xlsx');
        assert.equal(previewXlsx.isOk, true);
        assert.equal(previewXlsx.preview.dayCount, 1);
        assert.equal(previewXlsx.preview.blockCount, 3);
        assert.equal(previewXlsx.preview.diningCount, 2);
        assert.equal(previewXlsx.preview.checklistCount, 2);
        assert.equal(previewXlsx.preview.packingCount, 2);
        assert.ok(previewXlsx.preview.bookedTotalVnd > 32000000);
        assert.equal(previewXlsx.preview.trip.hotels.length, 1);

        const csvText = tplMod.buildTemplateCsvUtf8Bom(lang);
        assert.ok(csvText.startsWith('\uFEFF'));
        const fenced = `Here is your plan:\n\`\`\`csv\n${csvText}\n\`\`\``;
        const previewCsv = mapperMod.parseCsvTextToTripPreview(fenced, lang);
        assert.equal(previewCsv.isOk, true);
        assert.equal(previewCsv.preview.dayCount, 1);
        assert.equal(previewCsv.preview.diningCount, 2);
        assert.equal(previewCsv.preview.checklistCount, 2);
        assert.equal(previewCsv.preview.packingCount, 2);
    }
});

test('Real-world deflate XLSX benchmark + programmatic deflate XLSX, HTML XLS, SpreadsheetML XLS & error paths', async () => {
    if (fs.existsSync(REAL_XLSX_PATH)) {
        const realBytes = new Uint8Array(fs.readFileSync(REAL_XLSX_PATH));
        const realRead = await xlsxMod.parseXlsxBuffer(realBytes);
        assert.equal(realRead.isOk, true);
        assert.ok(realRead.sheets.length >= 4);
        const realPreview = mapperMod.parseSpreadsheetToTripPreview(realRead.sheets, 'vi', 'tet-2027.xlsx');
        assert.equal(realPreview.isOk, true);
        assert.ok(realPreview.preview.dayCount >= 6);
        assert.ok(realPreview.preview.bookedTotalVnd > 30000000);
    }

    // Programmatic deflate-compressed XLSX covering sharedStrings, entities, boolean, numeric, inlineStr, sparse cols, dir entry
    const deflateZip = buildCustomZip([
        { name: 'xl/', data: '', deflate: false },
        { name: 'xl/workbook.xml', deflate: true, data: '<workbook><sheets><sheet name="1_LichTrinh &amp; Plan" r:id="rId1"/><sheet name="SkipNoRel" r:id="rId99"/><sheet name="MissingTarget" r:id="rId2"/></sheets></workbook>' },
        { name: 'xl/_rels/workbook.xml.rels', deflate: true, data: '<Relationships><Relationship Id="rId1" Target="/xl/worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/missing.xml"/></Relationships>' },
        { name: 'xl/sharedStrings.xml', deflate: true, data: '<sst><si><t>07/02/2027</t></si><si><t>Hàng Châu &#x2605; &#38; &quot;West&quot; &apos;Lake&apos; &lt;1&gt;</t></si></sst>' },
        { name: 'xl/worksheets/sheet1.xml', deflate: true, data: '<worksheet><sheetData><row><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>09:00-11:00</t></is></c><c r="D1" t="s"><v>1</v></c><c r="F1" t="b"><v>1</v></c><c t="b"><v>0</v></c><c r="H1"><v>250000</v></c><c r="I1" t="s"><v>999</v></c><c r="J1"/></row></sheetData></worksheet>' }
    ]);
    const defRes = await xlsxMod.parseXlsxBuffer(deflateZip);
    assert.equal(defRes.isOk, true);
    assert.equal(defRes.sheets[0].rows[0][5], 'TRUE');
    assert.equal(defRes.sheets[0].rows[0][6], 'FALSE');
    assert.equal(defRes.sheets[0].rows[0][7], '250000');

    // SpreadsheetML .xls
    const mlBytes = new TextEncoder().encode('<Workbook><Worksheet ss:Name="1_LichTrinh"><Table><Row><Cell><Data>2027-02-07</Data></Cell><Cell><Data>Shanghai</Data></Cell><Cell><Data>10:00</Data></Cell><Cell><Data>The Bund</Data></Cell></Row><Row><Cell><Data></Data></Cell></Row></Table></Worksheet><Worksheet ss:Name="Empty"><Table></Table></Worksheet></Workbook>');
    const mlRes = await xlsxMod.parseXlsxBuffer(mlBytes);
    assert.equal(mlRes.isOk, true);
    assert.equal(mlRes.sheets.length, 1);

    // HTML <table> .xls
    const htmlBytes = new TextEncoder().encode('<table><tr><th>Date</th><th>City</th><th>Time</th><th>Activity</th></tr><tr><td>07/02</td><td>Suzhou</td><td>14:00</td><td><b>Pingjiang</b><br/>Road</td></tr><tr><td></td></tr></table>');
    const htmlRes = await xlsxMod.parseXlsxBuffer(htmlBytes);
    assert.equal(htmlRes.isOk, true);
    assert.match(htmlRes.sheets[0].rows[1][3], /Pingjiang/);

    // Legacy OLE2 .xls rejection
    const ole2 = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);
    assert.equal(zipMod.isLegacyOle2Xls(ole2), true);
    assert.equal((await xlsxMod.parseXlsxBuffer(ole2)).errorKey, 'io.errLegacyXls');

    // Invalid buffer, ZIP missing workbook/rels, ZIP with empty sheets, invalid ZIP magic/EOCD/CD/LFH
    assert.equal((await xlsxMod.parseXlsxBuffer(new TextEncoder().encode('plain garbage'))).errorKey, 'io.errParseSpreadsheet');
    assert.equal((await xlsxMod.parseXlsxBuffer(buildCustomZip([{ name: 'foo.txt', data: 'hi' }]))).errorKey, 'io.errParseSpreadsheet');
    const emptySheetZip = buildCustomZip([
        { name: 'xl/workbook.xml', data: '<workbook><sheets><sheet name="S1" r:id="rId1"/></sheets></workbook>' },
        { name: 'xl/_rels/workbook.xml.rels', data: '<Relationships><Relationship Id="rId1" Target="worksheets/s1.xml"/></Relationships>' },
        { name: 'xl/worksheets/s1.xml', data: '<worksheet><sheetData></sheetData></worksheet>' }
    ]);
    assert.equal((await xlsxMod.parseXlsxBuffer(emptySheetZip)).errorKey, 'io.errParseSpreadsheet');
    assert.equal((await zipMod.readZipEntries(new Uint8Array([1, 2, 3, 4]))).size, 0);
    assert.equal((await zipMod.readZipEntries(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]))).size, 0);

    // Corrupt CD signature & LFH signature & missing DecompressionStream error branch
    const badZip = buildCustomZip([{ name: 'a.txt', data: 'hello', deflate: true }]);
    const origDS = globalThis.DecompressionStream;
    globalThis.DecompressionStream = undefined;
    try {
        await assert.rejects(() => zipMod.readZipEntries(badZip), /DecompressionStream/);
    } finally {
        globalThis.DecompressionStream = origDS;
    }
    const badLfh = buildCustomZip([{ name: 'a.txt', data: 'hi' }]);
    const badCd = new Uint8Array(badLfh);
    badCd[badCd.length - 22 - 51] = 0xff; // corrupt CD sig (46 + 'a.txt'.length)
    assert.equal((await zipMod.readZipEntries(badCd)).size, 0);
});

test('csv-reader, spreadsheet-budget, spreadsheet-coords, mapper & ai-prompt cover all delimiters & edge cases', () => {
    // CSV delimiters: tab, semicolon, quotes, \r line ending, empty, column-header auto-detection
    assert.deepEqual(csvMod.parseCsvRows(''), []);
    assert.equal(csvMod.parseCsvRows('a\tb\tc\td\r1\t"x""y"\t3\t4').length, 2);
    assert.equal(csvMod.parseCsvRows('a;b;c;d\n1;2;3;4')[1][2], '3');
    const autoSections = csvMod.splitCsvIntoSections([
        ['Ngày', 'Thành phố', 'Khung giờ', 'Hoạt động'],
        ['07/02', 'Shanghai', '09:00', 'The Bund'],
        ['Tên quán', 'Địa chỉ', 'Món'],
        ['Hạng mục', 'Số tiền (VND)', 'Trạng thái'],
        ['Mốc thời gian', 'Nội dung', 'Kênh'],
        ['Nhóm đồ', 'Vật dụng', 'Số lượng']
    ]);
    assert.equal(autoSections.length, 5);

    // parseVndAmountFromText: free, triệu, k, range, non-numeric
    assert.equal(budgetMod.parseVndAmountFromText('Miễn phí'), 0);
    assert.equal(budgetMod.parseVndAmountFromText('32 triệu'), 32000000);
    assert.equal(budgetMod.parseVndAmountFromText('150k - 250k'), 200000);
    assert.equal(budgetMod.parseVndAmountFromText('abc'), 0);

    // parseBudgetSheetRows: USD conversion, paid/pending/booked, all cover categories, Part B hotel
    const bud = budgetMod.parseBudgetSheetRows([
        ['1 CNY =', '3900', '1 USD =', '26000'],
        ['A. CHI PHÍ ĐÃ ĐẶT'],
        ['Hạng mục', 'Trạng thái', 'Số tiền'],
        ['Bảo hiểm XCover', 'Đã thanh toán', '776.000 đ', '', 'XCover', 'US$14.94 × 2', 'Invoice'],
        ['Vé máy bay + KS + Tàu + Bảo hiểm + Vé tham quan Disney', 'Chờ xuất vé', '35.000.000 đ'],
        ['Zero item', 'Đã đặt', '0'],
        ['B. CHI PHÍ DỰ TRÙ'],
        ['Khách sạn 2 đêm', '3.000.000', '5.000.000', '4.000.000']
    ]);
    assert.equal(bud.exchangeRates.rates.CNY, 3900);
    assert.equal(bud.exchangeRates.rates.USD, 26000);
    assert.equal(bud.bookedCosts[0].currency, 'USD');
    assert.equal(bud.bookedCosts[0].status, 'paid');
    assert.equal(bud.bookedCosts[1].coversCategories.length, 5);
    assert.equal(bud.unbookedHotelTotalVnd, 4000000);

    // Checklist, Packing, Dining & Coords fallbacks
    const ck = budgetMod.parseChecklistSheetRows([
        ['Mốc thời gian', 'Hạng mục'],
        ['Ngay bây giờ', 'Hộ chiếu', 'Kiểm tra hạn', 'Bắt buộc', 'Online', 'Đã hoàn tất'],
        ['Tại chỗ', 'Mua sim', '', 'Mẹo', '', 'Chưa']
    ]);
    assert.equal(ck[0].dueOffsetDays, 30);
    assert.equal(ck[0].done, true);
    assert.equal(ck[1].dueOffsetDays, 0);
    assert.equal(ck[1].priority, 'tip');

    const pk = budgetMod.parsePackingSheetRows([
        ['Vệ sinh cá nhân', 'Kem dưỡng', '', 'Mẹo', 'Để hành lý ký gửi'],
        ['Giấy tờ hộ chiếu', 'Passport', '1', 'Khuyến nghị', 'Để túi đeo'],
        ['Khác', 'Túi vải', '1', 'Khuyến nghị', '']
    ]);
    assert.equal(pk[0].group, 'toiletries');
    assert.equal(pk[0].luggageZone, 'checked');
    assert.equal(pk[1].group, 'documents');
    assert.equal(pk[2].group, 'essentials');

    assert.equal(coordsMod.resolveSpreadsheetPlaceCoords('Unknown Place', 'Tokyo', 2, 'Tokyo').city, 'Tokyo');
    assert.equal(coordsMod.resolveSpreadsheetPlaceCoords('Unknown Place', 'Atlantis', 2, '').city, 'Đà Nẵng');

    // Mapper error paths & single-sheet auto-split with custom title + all categories
    assert.equal(mapperMod.parseCsvTextToTripPreview('only one line').isOk, false);
    assert.equal(mapperMod.parseSpreadsheetToTripPreview([]).isOk, false);
    assert.equal(mapperMod.parseSpreadsheetToTripPreview([{ name: 'S1', rows: [['Header', 'Only']] }]).isOk, false);
    const singleSheet = mapperMod.parseSpreadsheetToTripPreview([{
        name: 'Sheet1',
        rows: [
            ['Custom Title Trip 2027 (3 người lớn)'],
            ['Ngày / Âm lịch', 'Thành phố', 'Khung giờ', 'Hoạt động', 'Di chuyển', 'Giờ', 'Chi phí', 'Mẹo'],
            ['2027-02-07', 'Thượng Hải', '07:00', 'Bay PVG Airport', 'Máy bay', '', '', ''],
            ['', 'Thượng Hải', '12:30-13:30', 'Ăn trưa quán mì', 'Metro', '11:00-20:00', '120k', 'Ngon'],
            ['', 'Thượng Hải', '15:00-17:00', 'Check-in khách sạn', 'Walk', '', '', ''],
            ['', 'Thượng Hải', '19:00-20:00', 'Ga tàu cao tốc', 'HSR', '', '', '']
        ]
    }], 'vi');
    assert.equal(singleSheet.isOk, true);
    assert.equal(singleSheet.preview.trip.request.adults, 3);
    assert.equal(singleSheet.preview.trip.headline, 'Custom Title Trip 2027 (3 người lớn)');

    // AI prompt VI & EN contains all 5 section headers & rules
    for (const lang of ['vi', 'en']) {
        const pDefault = aiPromptMod.buildAiItineraryPrompt({ origin: '', cities: '', departDate: '', returnDate: '', guests: 0, styleNotes: '' }, lang);
        for (const sec of ['### 1_LichTrinh', '### 2_QuanAn_DiaDiem', '### 3_ChiPhi_TyGia', '### 4_Checklist', '### 5_HanhLy']) {
            assert.ok(pDefault.includes(sec), `Missing ${sec} in ${lang}`);
        }
    }
});
