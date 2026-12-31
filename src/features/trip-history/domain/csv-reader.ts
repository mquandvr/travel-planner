export type SpreadsheetSectionKey = 'itinerary' | 'dining' | 'budget' | 'checklist' | 'packing';

function detectDelimiter(sample: string): string {
    const firstLines = sample.split(/\r?\n/).slice(0, 6).join('\n');
    const countOutsideQuotes = (delim: string): number => {
        let isInQuotes = false;
        let count = 0;
        for (let i = 0; i < firstLines.length; i++) {
            const ch = firstLines[i];
            if (ch === '"') isInQuotes = !isInQuotes;
            else if (!isInQuotes && ch === delim) count++;
        }
        return count;
    };
    const tabs = countOutsideQuotes('\t');
    const semis = countOutsideQuotes(';');
    const commas = countOutsideQuotes(',');
    if (tabs >= 3 && tabs >= commas && tabs >= semis) return '\t';
    if (semis >= 3 && semis > commas) return ';';
    return ',';
}

export function parseCsvRows(rawText: string): string[][] {
    const cleaned = String(rawText || '').replace(/^\uFEFF/, '');
    if (!cleaned.trim()) return [];
    const delimiter = detectDelimiter(cleaned);
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let isInQuotes = false;

    for (let i = 0; i < cleaned.length; i++) {
        const ch = cleaned[i];
        if (isInQuotes) {
            if (ch === '"') {
                if (cleaned[i + 1] === '"') {
                    field += '"';
                    i++;
                } else {
                    isInQuotes = false;
                }
            } else {
                field += ch;
            }
            continue;
        }
        if (ch === '"') {
            isInQuotes = true;
        } else if (ch === delimiter) {
            row.push(field.trim());
            field = '';
        } else if (ch === '\r') {
            if (cleaned[i + 1] === '\n') i++;
            row.push(field.trim());
            rows.push(row);
            row = [];
            field = '';
        } else if (ch === '\n') {
            row.push(field.trim());
            rows.push(row);
            row = [];
            field = '';
        } else {
            field += ch;
        }
    }
    if (field.length > 0 || row.length > 0) {
        row.push(field.trim());
        rows.push(row);
    }
    return rows.filter(r => r.some(c => c.trim().length > 0));
}

function classifySectionMarker(row: string[]): SpreadsheetSectionKey | null {
    const joined = row.join(' ').trim().toLowerCase();
    const first = String(row[0] || '').trim().toLowerCase();
    if (!joined) return null;

    if (/^(?:###?\s*)?(?:1[._\s-]*)?(?:lịch\s*trình|lich\s*trinh|itinerary|day-by-day|schedule)/i.test(first) && row.filter(Boolean).length <= 2) {
        return 'itinerary';
    }
    if (/^(?:###?\s*)?(?:2[._\s-]*)?(?:quán\s*ăn|quan\s*an|gợi ý đặc sản|goi y dac san|ẩm thực|dining|restaurants?)/i.test(first) && row.filter(Boolean).length <= 2) {
        return 'dining';
    }
    if (/^(?:###?\s*)?(?:3[._\s-]*)?(?:chi\s*phí|chi\s*phi|dự trù chi phí|du tru chi phi|ngân sách|budget|costs?)/i.test(first) && row.filter(Boolean).length <= 2) {
        return 'budget';
    }
    if (/^(?:###?\s*)?(?:4[._\s-]*)?(?:checklist|lưu ý|luu y|đặt trước|dat truoc|pre-trip)/i.test(first) && row.filter(Boolean).length <= 2) {
        return 'checklist';
    }
    if (/^(?:###?\s*)?(?:5[._\s-]*)?(?:trang\s*phục|trang\s*phuc|hành\s*lý|hanh\s*ly|packing|luggage)/i.test(first) && row.filter(Boolean).length <= 2) {
        return 'packing';
    }

    // Detect by column header signatures
    if ((/ngày|day|date/.test(joined)) && (/khung giờ|giờ|time/.test(joined)) && (/hoạt động|địa điểm|activity|place/.test(joined))) {
        return 'itinerary';
    }
    if ((/tên quán|restaurant|quán ăn/.test(joined)) && (/tên tiếng trung|local name|địa chỉ|address/.test(joined))) {
        return 'dining';
    }
    if ((/hạng mục|item|category/.test(joined)) && (/số tiền|tối thiểu|min|vnd|trạng thái/.test(joined)) && !/mốc thời gian|timeline/.test(joined)) {
        return 'budget';
    }
    if ((/mốc thời gian|due|deadline|offset/.test(joined)) && (/nội dung|task|hạng mục|kênh/.test(joined))) {
        return 'checklist';
    }
    if ((/nhóm đồ|group/.test(joined)) && (/vật dụng|item|số lượng|qty/.test(joined))) {
        return 'packing';
    }
    return null;
}

export function splitCsvIntoSections(rows: string[][]): Array<{ name: string; sectionKey: SpreadsheetSectionKey; rows: string[][] }> {
    const buckets: Record<SpreadsheetSectionKey, string[][]> = {
        itinerary: [],
        dining: [],
        budget: [],
        checklist: [],
        packing: []
    };
    let active: SpreadsheetSectionKey = 'itinerary';
    for (const row of rows) {
        const detected = classifySectionMarker(row);
        if (detected) active = detected;
        buckets[active].push(row);
    }
    const orderedKeys: SpreadsheetSectionKey[] = ['itinerary', 'dining', 'budget', 'checklist', 'packing'];
    const labels: Record<SpreadsheetSectionKey, string> = {
        itinerary: '1_LichTrinh',
        dining: '2_QuanAn_DiaDiem',
        budget: '3_ChiPhi_TyGia',
        checklist: '4_Checklist',
        packing: '5_HanhLy'
    };
    return orderedKeys
        .filter(k => buckets[k].length > 0)
        .map(k => ({ name: labels[k], sectionKey: k, rows: buckets[k] }));
}
