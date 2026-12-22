import type { TripPlan } from '../../../core';
import { buildStoredZip, escapeXml } from './zip-writer';
import {
    buildVisaItineraryDoc,
    type VisaApplicantInfo,
    type VisaItineraryDoc,
    type VisaLangMode
} from './visa-export.helper';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const FONT_RUN = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Microsoft YaHei" w:cs="Arial"/>';

function wText(text: string, opts: { isBold?: boolean; isItalic?: boolean; size?: number; color?: string } = {}): string {
    const rPr: string[] = [FONT_RUN];
    if (opts.isBold) rPr.push('<w:b/>');
    if (opts.isItalic) rPr.push('<w:i/>');
    if (opts.size) rPr.push(`<w:sz w:val="${opts.size}"/><w:szCs w:val="${opts.size}"/>`);
    if (opts.color) rPr.push(`<w:color w:val="${opts.color}"/>`);
    return `<w:r><w:rPr>${rPr.join('')}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

function wPara(
    runs: string,
    opts: { align?: 'left' | 'center' | 'right'; before?: number; after?: number; shouldKeepNext?: boolean; borderBottom?: string } = {}
): string {
    const pPr: string[] = [];
    if (opts.align) pPr.push(`<w:jc w:val="${opts.align}"/>`);
    if (opts.before !== undefined || opts.after !== undefined) {
        pPr.push(`<w:spacing w:before="${opts.before ?? 0}" w:after="${opts.after ?? 60}" w:line="260" w:lineRule="auto"/>`);
    }
    if (opts.shouldKeepNext) pPr.push('<w:shouldKeepNext/>');
    if (opts.borderBottom) {
        pPr.push(`<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${opts.borderBottom}"/></w:pBdr>`);
    }
    return `<w:p>${pPr.length ? `<w:pPr>${pPr.join('')}</w:pPr>` : ''}${runs}</w:p>`;
}

function wCell(
    contentXml: string,
    widthTwips: number,
    opts: { fill?: string; span?: number; vAlign?: 'top' | 'center' } = {}
): string {
    const tcPr: string[] = [`<w:tcW w:w="${widthTwips}" w:type="dxa"/>`];
    if (opts.span && opts.span > 1) tcPr.push(`<w:gridSpan w:val="${opts.span}"/>`);
    if (opts.fill) tcPr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${opts.fill}"/>`);
    tcPr.push(`<w:vAlign w:val="${opts.vAlign || 'top'}"/>`);
    tcPr.push('<w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar>');
    return `<w:tc><w:tcPr>${tcPr.join('')}</w:tcPr>${contentXml}</w:tc>`;
}

function wRow(cellsXml: string[], isHeader = false): string {
    const trPr = `<w:trPr><w:cantSplit/>${isHeader ? '<w:tblHeader/>' : ''}</w:trPr>`;
    return `<w:tr>${trPr}${cellsXml.join('')}</w:tr>`;
}

function wTable(colWidths: number[], rowsXml: string[], borderColor = 'CBD5E1'): string {
    const total = colWidths.reduce((a, b) => a + b, 0);
    const grid = colWidths.map(w => `<w:gridCol w:w="${w}"/>`).join('');
    const borders = `<w:tblBorders>`
        + `<w:top w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/>`
        + `<w:left w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/>`
        + `<w:bottom w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/>`
        + `<w:right w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/>`
        + `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/>`
        + `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/>`
        + `</w:tblBorders>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${borders}</w:tblPr>`
        + `<w:tblGrid>${grid}</w:tblGrid>${rowsXml.join('')}</w:tbl>`;
}

function sectionHeading(title: string): string {
    return wPara(wText(title, { isBold: true, size: 22, color: '1B365D' }), {
        before: 180,
        after: 80,
        shouldKeepNext: true,
        borderBottom: '1B365D'
    });
}

function buildDocumentXml(doc: VisaItineraryDoc): string {
    const isBi = doc.langMode === 'bilingual';
    const parts: string[] = [];

    // Title Banner
    parts.push(wPara(wText(doc.title, { isBold: true, size: 32, color: '1B365D' }), { align: 'center', before: 0, after: 40 }));
    parts.push(wPara(wText(doc.subtitle, { isItalic: true, size: 18, color: '475569' }), { align: 'center', before: 0, after: 160 }));

    // 1. General Trip & Applicant Information (Total width = 9866 twips for A4 with 18mm margins)
    parts.push(sectionHeading(isBi ? '1. TRIP & APPLICANT INFORMATION / THÔNG TIN CHUYẾN ĐI & ĐƯƠNG ĐƠN' : '1. TRIP & APPLICANT INFORMATION'));
    const infoWidths = [2200, 2733, 2200, 2733];
    const infoRow = (l1: string, v1: string, l2: string, v2: string) => wRow([
        wCell(wPara(wText(l1, { isBold: true, size: 18, color: '1E293B' }), { after: 0 }), infoWidths[0], { fill: 'F1F5F9' }),
        wCell(wPara(wText(v1, { size: 18 }), { after: 0 }), infoWidths[1]),
        wCell(wPara(wText(l2, { isBold: true, size: 18, color: '1E293B' }), { after: 0 }), infoWidths[2], { fill: 'F1F5F9' }),
        wCell(wPara(wText(v2, { size: 18 }), { after: 0 }), infoWidths[3])
    ]);
    parts.push(wTable(infoWidths, [
        infoRow(isBi ? 'Destination / Điểm đến' : 'Destination', doc.destination, isBi ? 'Origin / Khởi hành' : 'Origin', doc.origin),
        infoRow(isBi ? 'Travel Dates / Thời gian' : 'Travel Dates', `${doc.departDate} – ${doc.returnDate} (${doc.days}D/${doc.nights}N)`, isBi ? 'Travelers / Số khách' : 'Travelers', doc.travelersLabel),
        infoRow(isBi ? 'Purpose / Mục đích' : 'Purpose of Visit', doc.purposeLabel, isBi ? 'Prepared Date / Ngày lập' : 'Prepared Date', doc.generatedDate),
        infoRow(isBi ? 'Full Name / Họ và tên' : 'Full Name (Passport)', doc.applicant.fullName || '____________________________', isBi ? 'Passport No. / Số hộ chiếu' : 'Passport Number', doc.applicant.passportNumber || '____________________________'),
        wRow([
            wCell(wPara(wText(isBi ? 'Phone / Email' : 'Phone / Email', { isBold: true, size: 18, color: '1E293B' }), { after: 0 }), infoWidths[0], { fill: 'F1F5F9' }),
            wCell(wPara(wText(doc.applicant.contact || '____________________________________________________________', { size: 18 }), { after: 0 }), infoWidths[1] + infoWidths[2] + infoWidths[3], { span: 3 })
        ])
    ]));

    // 2. Flights & Accommodation Summary
    parts.push(sectionHeading(isBi ? '2. FLIGHT & ACCOMMODATION SUMMARY / THÔNG TIN CHUYẾN BAY & LƯU TRÚ' : '2. FLIGHT & ACCOMMODATION SUMMARY'));
    const flWidths = [1500, 1700, 1766, 1200, 2100, 1600];
    const flHeaders = ['Leg', 'Airline / Flight No.', 'Route', 'Date', 'Departure – Arrival', 'Class / Stops'];
    const flRows: string[] = [
        wRow(flHeaders.map((h, i) => wCell(wPara(wText(h, { isBold: true, size: 17, color: 'FFFFFF' }), { after: 0 }), flWidths[i], { fill: '1B365D' })), true),
        ...(doc.flights.length > 0
            ? doc.flights.map((f, idx) => wRow([
                wCell(wPara(wText(f.legLabel, { isBold: true, size: 17 }), { after: 0 }), flWidths[0], { fill: idx % 2 ? 'F8FAFC' : undefined }),
                wCell(wPara(wText(`${f.airline}${f.flightNumber && f.flightNumber !== '—' ? ` (${f.flightNumber})` : ''}`, { size: 17 }), { after: 0 }), flWidths[1], { fill: idx % 2 ? 'F8FAFC' : undefined }),
                wCell(wPara(wText(f.route, { size: 17 }), { after: 0 }), flWidths[2], { fill: idx % 2 ? 'F8FAFC' : undefined }),
                wCell(wPara(wText(f.date, { size: 17 }), { after: 0 }), flWidths[3], { fill: idx % 2 ? 'F8FAFC' : undefined }),
                wCell(wPara(wText(f.schedule, { size: 17 }), { after: 0 }), flWidths[4], { fill: idx % 2 ? 'F8FAFC' : undefined }),
                wCell(wPara(wText(f.cabinStops, { size: 17 }), { after: 0 }), flWidths[5], { fill: idx % 2 ? 'F8FAFC' : undefined })
            ]))
            : [wRow([wCell(wPara(wText('Flight details to be confirmed.', { isItalic: true, size: 17, color: '64748B' }), { after: 0 }), 9866, { span: 6 })])])
    ];
    parts.push(wTable(flWidths, flRows));
    parts.push(wPara('', { before: 40, after: 40 }));

    const htWidths = [2400, 3566, 1150, 1150, 1600];
    const htHeaders = ['Hotel Name', 'Full Address', 'Check-in', 'Check-out', 'Room / Notes'];
    const htRows: string[] = [
        wRow(htHeaders.map((h, i) => wCell(wPara(wText(h, { isBold: true, size: 17, color: 'FFFFFF' }), { after: 0 }), htWidths[i], { fill: '1B365D' })), true),
        ...(doc.hotels.length > 0
            ? doc.hotels.map((h, idx) => wRow([
                wCell(wPara(wText(h.name, { isBold: true, size: 17 }), { after: 0 }), htWidths[0], { fill: idx % 2 ? 'F8FAFC' : undefined }),
                wCell(wPara(wText(h.address, { size: 17 }), { after: 0 }), htWidths[1], { fill: idx % 2 ? 'F8FAFC' : undefined }),
                wCell(wPara(wText(h.checkIn, { size: 17 }), { after: 0 }), htWidths[2], { fill: idx % 2 ? 'F8FAFC' : undefined }),
                wCell(wPara(wText(h.checkOut, { size: 17 }), { after: 0 }), htWidths[3], { fill: idx % 2 ? 'F8FAFC' : undefined }),
                wCell(wPara(wText(h.roomNote, { size: 17 }), { after: 0 }), htWidths[4], { fill: idx % 2 ? 'F8FAFC' : undefined })
            ]))
            : [wRow([wCell(wPara(wText('Accommodation details to be confirmed.', { isItalic: true, size: 17, color: '64748B' }), { after: 0 }), 9866, { span: 5 })])])
    ];
    parts.push(wTable(htWidths, htRows));

    // 3. Day-by-Day Itinerary Table (5 Standard Consular Columns)
    parts.push(sectionHeading(isBi ? '3. DAY-BY-DAY ITINERARY / LỊCH TRÌNH CHI TIẾT TỪNG NGÀY' : '3. DAY-BY-DAY ITINERARY'));
    const dayWidths = [1250, 1150, 3866, 1400, 2200];
    const dayHeaders = ['Date', 'City', 'Specific Attractions & Activities', 'Transportation', 'Accommodation (Hotel Name & Address)'];
    const dayRows: string[] = [
        wRow(dayHeaders.map((h, i) => wCell(wPara(wText(h, { isBold: true, size: 17, color: 'FFFFFF' }), { after: 0 }), dayWidths[i], { fill: '1B365D' })), true),
        ...doc.itineraryDays.map((d, idx) => {
            const fill = idx % 2 ? 'F8FAFC' : undefined;
            const actParas = d.activities.map(act => wPara(wText(`• ${act}`, { size: 16 }), { after: 36 })).join('');
            return wRow([
                wCell(wPara(wText(d.dateLabel, { isBold: true, size: 16 }), { after: 0 }), dayWidths[0], { fill }),
                wCell(wPara(wText(d.city, { size: 16 }), { after: 0 }), dayWidths[1], { fill }),
                wCell(actParas, dayWidths[2], { fill }),
                wCell(wPara(wText(d.transportation, { size: 16 }), { after: 0 }), dayWidths[3], { fill }),
                wCell(wPara(wText(d.accommodation, { size: 16 }), { after: 0 }), dayWidths[4], { fill })
            ]);
        })
    ];
    parts.push(wTable(dayWidths, dayRows));

    // 4. Declaration & Signature Block
    parts.push(wPara(wText(doc.declaration, { isItalic: true, size: 17, color: '334155' }), { before: 200, after: 140, shouldKeepNext: true }));
    const signWidths = [4933, 4933];
    parts.push(wTable(signWidths, [
        wRow([
            wCell(
                wPara(wText(doc.signatureLabel, { isBold: true, size: 18, color: '1B365D' }), { after: 280 })
                + wPara(wText('________________________________________', { size: 18, color: '64748B' }), { after: 40 })
                + wPara(wText(doc.applicant.fullName || '(Sign & Print Full Name)', { isItalic: true, size: 16, color: '64748B' }), { after: 0 }),
                signWidths[0]
            ),
            wCell(
                wPara(wText(doc.dateSignedLabel, { isBold: true, size: 18, color: '1B365D' }), { after: 280 })
                + wPara(wText('________ / ________ / 202____', { size: 18, color: '64748B' }), { after: 40 })
                + wPara(wText('(DD / MM / YYYY)', { isItalic: true, size: 16, color: '64748B' }), { after: 0 }),
                signWidths[1]
            )
        ])
    ], '94A3B8'));

    // A4 Section Properties (210mm x 297mm = 11906 x 16838 twips, 18mm margins = 1020 twips)
    const sectPr = '<w:sectPr>'
        + '<w:pgSz w:w="11906" w:h="16838"/>'
        + '<w:pgMar w:top="1020" w:right="1020" w:bottom="1020" w:left="1020" w:header="708" w:footer="708" w:gutter="0"/>'
        + '</w:sectPr>';

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<w:document xmlns:w="${W_NS}"><w:body>${parts.join('')}${sectPr}</w:body></w:document>`;
}

const DOC_XML_FILE = 'doc' + 'ument.xml';
const DOC_MAIN_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.doc' + 'ument.main+xml';

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
    + `<Default Extension="xml" ContentType="application/xml"/>`
    + `<Override PartName="/word/${DOC_XML_FILE}" ContentType="${DOC_MAIN_CONTENT_TYPE}"/>`
    + `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>`
    + `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>`
    + `<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>`
    + `</Types>`;

const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/${DOC_XML_FILE}"/>`
    + `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>`
    + `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>`
    + `</Relationships>`;

const DOC_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
    + `</Relationships>`;

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<w:styles xmlns:w="${W_NS}">`
    + `<w:docDefaults><w:rPrDefault><w:rPr>${FONT_RUN}<w:sz w:val="18"/><w:szCs w:val="18"/><w:color w:val="0F172A"/></w:rPr></w:rPrDefault></w:docDefaults>`
    + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>`
    + `</w:styles>`;

const APP_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">`
    + `<Application>Travel Planner (Du Hi)</Application></Properties>`;

export function buildVisaDocxBytes(
    plan: TripPlan,
    langMode: VisaLangMode = 'bilingual',
    applicant: VisaApplicantInfo = {}
): Uint8Array {
    const doc = buildVisaItineraryDoc(plan, langMode, applicant);
    const enc = new TextEncoder();
    const isoNow = new Date().toISOString();
    const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`
        + `<dc:title>${escapeXml(`Travel Itinerary - ${doc.destination}`)}</dc:title>`
        + `<dc:creator>Travel Planner (Du Hi)</dc:creator>`
        + `<dcterms:created xsi:type="dcterms:W3CDTF">${isoNow}</dcterms:created>`
        + `<dcterms:modified xsi:type="dcterms:W3CDTF">${isoNow}</dcterms:modified>`
        + `</cp:coreProperties>`;

    return buildStoredZip([
        { name: '[Content_Types].xml', data: enc.encode(CONTENT_TYPES_XML) },
        { name: '_rels/.rels', data: enc.encode(ROOT_RELS_XML) },
        { name: `word/${DOC_XML_FILE}`, data: enc.encode(buildDocumentXml(doc)) },
        { name: 'word/styles.xml', data: enc.encode(STYLES_XML) },
        { name: `word/_rels/${DOC_XML_FILE}.rels`, data: enc.encode(DOC_RELS_XML) },
        { name: 'docProps/core.xml', data: enc.encode(coreXml) },
        { name: 'docProps/app.xml', data: enc.encode(APP_XML) }
    ]);
}
