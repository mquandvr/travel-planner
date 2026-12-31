import { isLegacyOle2Xls, isZipMagic, readZipEntries } from './zip-reader';

export interface ParsedSpreadsheetSheet {
    name: string;
    rows: string[][];
}

export interface SpreadsheetReadResult {
    isOk: boolean;
    sheets: ParsedSpreadsheetSheet[];
    errorKey?: string;
}

function decodeXmlEntities(text: string): string {
    return text
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
}

function colLettersToIndex(ref: string): number {
    const letters = /^([A-Z]+)/i.exec(ref)?.[1]?.toUpperCase() || '';
    let idx = 0;
    for (let i = 0; i < letters.length; i++) {
        idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return Math.max(0, idx - 1);
}

function parseSharedStrings(xml: string): string[] {
    const out: string[] = [];
    const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
    let m: RegExpExecArray | null;
    while ((m = siRe.exec(xml)) !== null) {
        const inner = m[1];
        const parts: string[] = [];
        const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tm: RegExpExecArray | null;
        while ((tm = tRe.exec(inner)) !== null) {
            parts.push(decodeXmlEntities(tm[1]));
        }
        out.push(parts.join(''));
    }
    return out;
}

function parseWorkbookSheetDefs(wbXml: string, relsXml: string): Array<{ name: string; target: string }> {
    const relMap = new Map<string, string>();
    const relRe = /<Relationship\b([^>]+?)\/?>/g;
    let rm: RegExpExecArray | null;
    while ((rm = relRe.exec(relsXml)) !== null) {
        const attrs = rm[1];
        const id = /\bId="([^"]+)"/.exec(attrs)?.[1];
        const target = /\bTarget="([^"]+)"/.exec(attrs)?.[1];
        if (id && target) relMap.set(id, target);
    }

    const sheets: Array<{ name: string; target: string }> = [];
    const sheetRe = /<sheet\b([^>]+?)\/?>/g;
    let sm: RegExpExecArray | null;
    while ((sm = sheetRe.exec(wbXml)) !== null) {
        const attrs = sm[1];
        const name = decodeXmlEntities(/\bname="([^"]+)"/.exec(attrs)?.[1] || 'Sheet');
        const rId = /\br:id="([^"]+)"/.exec(attrs)?.[1] || '';
        const rawTarget = relMap.get(rId) || '';
        if (!rawTarget) continue;
        const clean = rawTarget.replace(/^\/+/, '');
        const target = clean.startsWith('xl/') ? clean : `xl/${clean}`;
        sheets.push({ name, target });
    }
    return sheets;
}

function parseWorksheetRows(sheetXml: string, sharedStrings: string[]): string[][] {
    const rows: string[][] = [];
    const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
    let rm: RegExpExecArray | null;
    while ((rm = rowRe.exec(sheetXml)) !== null) {
        const rowBody = rm[1];
        const cells: string[] = [];
        const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
        let cm: RegExpExecArray | null;
        let nextCol = 0;
        while ((cm = cellRe.exec(rowBody)) !== null) {
            const attrs = cm[1];
            const inner = cm[2] || '';
            const ref = /\br="([^"]+)"/.exec(attrs)?.[1] || '';
            const type = /\bt="([^"]+)"/.exec(attrs)?.[1] || '';
            const colIdx = ref ? colLettersToIndex(ref) : nextCol;
            nextCol = colIdx + 1;

            let val = '';
            if (type === 'inlineStr') {
                const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
                let tm: RegExpExecArray | null;
                const chunks: string[] = [];
                while ((tm = tRe.exec(inner)) !== null) chunks.push(decodeXmlEntities(tm[1]));
                val = chunks.join('');
            } else {
                const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
                const rawV = vMatch ? decodeXmlEntities(vMatch[1]) : '';
                if (type === 's') {
                    const idx = Number(rawV);
                    val = Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
                } else if (type === 'b') {
                    val = rawV === '1' ? 'TRUE' : 'FALSE';
                } else {
                    val = rawV;
                }
            }
            while (cells.length < colIdx) cells.push('');
            cells[colIdx] = val.trim();
        }
        if (cells.some(c => c.length > 0)) rows.push(cells);
    }
    return rows;
}

function parseSpreadsheetMlOrHtmlXls(text: string): ParsedSpreadsheetSheet[] {
    const sheets: ParsedSpreadsheetSheet[] = [];
    if (/<Worksheet\b/i.test(text)) {
        const wsRe = /<Worksheet\b[^>]*ss:Name="([^"]+)"[^>]*>([\s\S]*?)<\/Worksheet>/gi;
        let wm: RegExpExecArray | null;
        while ((wm = wsRe.exec(text)) !== null) {
            const rows: string[][] = [];
            const rowRe = /<Row\b[^>]*>([\s\S]*?)<\/Row>/gi;
            let rm: RegExpExecArray | null;
            while ((rm = rowRe.exec(wm[2])) !== null) {
                const cells: string[] = [];
                const cellRe = /<Data\b[^>]*>([\s\S]*?)<\/Data>/gi;
                let cm: RegExpExecArray | null;
                while ((cm = cellRe.exec(rm[1])) !== null) cells.push(decodeXmlEntities(cm[1]).trim());
                if (cells.some(Boolean)) rows.push(cells);
            }
            if (rows.length > 0) sheets.push({ name: decodeXmlEntities(wm[1]), rows });
        }
        return sheets;
    }
    if (/<table\b/i.test(text)) {
        const rows: string[][] = [];
        const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
        let tm: RegExpExecArray | null;
        while ((tm = trRe.exec(text)) !== null) {
            const cells: string[] = [];
            const tdRe = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
            let cm: RegExpExecArray | null;
            while ((cm = tdRe.exec(tm[1])) !== null) {
                cells.push(decodeXmlEntities(cm[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim());
            }
            if (cells.some(Boolean)) rows.push(cells);
        }
        if (rows.length > 0) sheets.push({ name: 'Sheet1', rows });
    }
    return sheets;
}

export async function parseXlsxBuffer(bytes: Uint8Array): Promise<SpreadsheetReadResult> {
    if (isLegacyOle2Xls(bytes)) {
        return { isOk: false, sheets: [], errorKey: 'io.errLegacyXls' };
    }
    const decoder = new TextDecoder('utf-8');
    if (!isZipMagic(bytes)) {
        const text = decoder.decode(bytes);
        const xmlSheets = parseSpreadsheetMlOrHtmlXls(text);
        if (xmlSheets.length > 0) return { isOk: true, sheets: xmlSheets };
        return { isOk: false, sheets: [], errorKey: 'io.errParseSpreadsheet' };
    }

    const entries = await readZipEntries(bytes);
    const wbBytes = entries.get('xl/workbook.xml');
    const relsBytes = entries.get('xl/_rels/workbook.xml.rels');
    if (!wbBytes || !relsBytes) {
        return { isOk: false, sheets: [], errorKey: 'io.errParseSpreadsheet' };
    }
    const ssBytes = entries.get('xl/sharedStrings.xml');
    const sharedStrings = ssBytes ? parseSharedStrings(decoder.decode(ssBytes)) : [];
    const defs = parseWorkbookSheetDefs(decoder.decode(wbBytes), decoder.decode(relsBytes));
    const sheets: ParsedSpreadsheetSheet[] = [];

    for (const def of defs) {
        const sheetBytes = entries.get(def.target);
        if (!sheetBytes) continue;
        const rows = parseWorksheetRows(decoder.decode(sheetBytes), sharedStrings);
        if (rows.length > 0) sheets.push({ name: def.name, rows });
    }
    if (sheets.length === 0) {
        return { isOk: false, sheets: [], errorKey: 'io.errParseSpreadsheet' };
    }
    return { isOk: true, sheets };
}
