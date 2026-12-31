import { buildStoredZip, escapeXml } from './zip-writer';

export type CellStyleHint = 'plain' | 'header' | 'section' | 'fxInput' | 'total' | 'highlight';

export type CellValue =
    | { type: 'string'; value: string; isBold?: boolean; style?: CellStyleHint }
    | { type: 'number'; value: number; isBold?: boolean; style?: CellStyleHint }
    | { type: 'boolean'; value: boolean }
    | { type: 'formula'; formula: string; value?: number; isBold?: boolean; style?: CellStyleHint };

export interface XlsxSheet {
    name: string;
    colWidths?: number[];
    checkboxRanges?: string[];
    freezeRow?: number;
    rows: CellValue[][];
}

function colLetter(colIdx: number): string {
    let n = colIdx + 1;
    let out = '';
    while (n > 0) {
        const rem = (n - 1) % 26;
        out = String.fromCharCode(65 + rem) + out;
        n = Math.floor((n - 1) / 26);
    }
    return out;
}

function sanitizeSheetName(name: string, fallback: string): string {
    const cleaned = String(name || fallback).replace(/[\\/?*[\]:]/g, ' ').trim();
    return (cleaned || fallback).slice(0, 31);
}

function resolveStyleIndex(isNumeric: boolean, isBold?: boolean, hint?: CellStyleHint): number {
    if (hint === 'header') return 4;
    if (hint === 'section') return 5;
    if (hint === 'fxInput') return isNumeric ? 6 : 7;
    if (hint === 'highlight') return isNumeric ? 2 : 7;
    if (isNumeric) return isBold || hint === 'total' ? 2 : 3;
    return isBold || hint === 'total' ? 1 : 0;
}

function buildWorksheetXml(sheet: XlsxSheet): string {
    const freezeXml = typeof sheet.freezeRow === 'number' && sheet.freezeRow > 0
        ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sheet.freezeRow}" topLeftCell="A${sheet.freezeRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
        : '';
    const colsXml = sheet.colWidths && sheet.colWidths.length > 0
        ? `<cols>${sheet.colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
        : '';

    const rowsXml = sheet.rows.map((row, rIdx) => {
        const rNum = rIdx + 1;
        const cells = row.map((cell, cIdx) => {
            const ref = `${colLetter(cIdx)}${rNum}`;
            if (cell.type === 'boolean') {
                return `<c r="${ref}" t="b"><v>${cell.value ? 1 : 0}</v></c>`;
            }
            if (cell.type === 'number') {
                const styleIdx = resolveStyleIndex(true, cell.isBold, cell.style);
                const num = Number.isFinite(cell.value) ? cell.value : 0;
                return `<c r="${ref}" s="${styleIdx}"><v>${num}</v></c>`;
            }
            if (cell.type === 'formula') {
                const styleIdx = resolveStyleIndex(true, cell.isBold, cell.style);
                const cached = typeof cell.value === 'number' && Number.isFinite(cell.value) ? `<v>${cell.value}</v>` : '';
                return `<c r="${ref}" s="${styleIdx}"><f>${escapeXml(cell.formula)}</f>${cached}</c>`;
            }
            const styleIdx = resolveStyleIndex(false, cell.isBold, cell.style);
            const styleAttr = styleIdx > 0 ? ` s="${styleIdx}"` : '';
            return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${escapeXml(cell.value)}</t></is></c>`;
        }).join('');
        return `<row r="${rNum}">${cells}</row>`;
    }).join('');

    const validationsXml = sheet.checkboxRanges && sheet.checkboxRanges.length > 0
        ? `<dataValidations count="${sheet.checkboxRanges.length}">${sheet.checkboxRanges.map(sqref =>
            `<dataValidation type="list" allowBlank="1" showInputMessage="1" sqref="${escapeXml(sqref)}"><formula1>&quot;TRUE,FALSE&quot;</formula1></dataValidation>`
        ).join('')}</dataValidations>`
        : '';

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
        + freezeXml
        + colsXml
        + `<sheetData>${rowsXml}</sheetData>`
        + validationsXml
        + `</worksheet>`;
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>
  <fonts count="3">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="6">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE6F3F1"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1B365D"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF2C5E8A"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFF3CD"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="8">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
    <xf numFmtId="164" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
    <xf numFmtId="164" fontId="1" fillId="5" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>
    <xf numFmtId="0" fontId="1" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;

export function buildXlsxWorkbook(sheets: XlsxSheet[]): Uint8Array {
    const enc = new TextEncoder();
    const safeSheets = sheets.map((s, i) => ({ ...s, name: sanitizeSheetName(s.name, `Sheet${i + 1}`) }));

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
        + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
        + `<Default Extension="xml" ContentType="application/xml"/>`
        + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`
        + `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`
        + safeSheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
        + `</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
        + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>`
        + `</Relationships>`;

    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
        + `<sheets>`
        + safeSheets.map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')
        + `</sheets></workbook>`;

    const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
        + safeSheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
        + `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
        + `</Relationships>`;

    const files: Array<{ name: string; data: Uint8Array }> = [
        { name: '[Content_Types].xml', data: enc.encode(contentTypesXml) },
        { name: '_rels/.rels', data: enc.encode(rootRelsXml) },
        { name: 'xl/workbook.xml', data: enc.encode(workbookXml) },
        { name: 'xl/_rels/workbook.xml.rels', data: enc.encode(wbRelsXml) },
        { name: 'xl/styles.xml', data: enc.encode(STYLES_XML) },
        ...safeSheets.map((s, i) => ({
            name: `xl/worksheets/sheet${i + 1}.xml`,
            data: enc.encode(buildWorksheetXml(s))
        }))
    ];

    return buildStoredZip(files);
}
