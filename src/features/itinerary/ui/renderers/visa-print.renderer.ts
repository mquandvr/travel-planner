import { escapeHtml, t } from '../../../../core';
import type { VisaItineraryDoc } from '../../domain/visa-export.helper';

export function renderVisaSheetMarkup(doc: VisaItineraryDoc): string {
    const isBi = doc.langMode === 'bilingual';

    const flightRowsHtml = doc.flights.length > 0
        ? doc.flights.map(f => `
            <tr>
                <td><strong>${escapeHtml(f.legLabel)}</strong></td>
                <td>${escapeHtml(f.airline)}${f.flightNumber && f.flightNumber !== '—' ? ` <span class="tp-visa-mono">(${escapeHtml(f.flightNumber)})</span>` : ''}</td>
                <td>${escapeHtml(f.route)}</td>
                <td class="tp-visa-mono">${escapeHtml(f.date)}</td>
                <td class="tp-visa-mono">${escapeHtml(f.schedule)}</td>
                <td>${escapeHtml(f.cabinStops)}</td>
            </tr>`).join('')
        : `<tr><td colspan="6" class="tp-visa-muted">Flight details to be confirmed.</td></tr>`;

    const hotelRowsHtml = doc.hotels.length > 0
        ? doc.hotels.map(h => `
            <tr>
                <td><strong>${escapeHtml(h.name)}</strong></td>
                <td>${escapeHtml(h.address)}</td>
                <td class="tp-visa-mono">${escapeHtml(h.checkIn)}</td>
                <td class="tp-visa-mono">${escapeHtml(h.checkOut)}</td>
                <td>${escapeHtml(h.roomNote)}</td>
            </tr>`).join('')
        : `<tr><td colspan="5" class="tp-visa-muted">Accommodation details to be confirmed.</td></tr>`;

    const dayRowsHtml = doc.itineraryDays.map(d => `
        <tr>
            <td class="tp-visa-col-date tp-visa-mono"><strong>${escapeHtml(d.dateLabel)}</strong></td>
            <td class="tp-visa-col-city">${escapeHtml(d.city)}</td>
            <td class="tp-visa-col-act">
                <ul class="tp-visa-act-list">
                    ${d.activities.map(act => `<li>${escapeHtml(act)}</li>`).join('')}
                </ul>
            </td>
            <td class="tp-visa-col-trans">${escapeHtml(d.transportation)}</td>
            <td class="tp-visa-col-hotel">${escapeHtml(d.accommodation)}</td>
        </tr>`).join('');

    return `
    <article class="tp-visa-sheet" lang="${isBi ? 'en' : 'en'}">
        <header class="tp-visa-doc-head">
            <h1>${escapeHtml(doc.title)}</h1>
            <p class="tp-visa-doc-sub">${escapeHtml(doc.subtitle)}</p>
        </header>

        <section class="tp-visa-section">
            <h2>${escapeHtml(isBi ? '1. TRIP & APPLICANT INFORMATION / THÔNG TIN CHUYẾN ĐI & ĐƯƠNG ĐƠN' : '1. TRIP & APPLICANT INFORMATION')}</h2>
            <table class="tp-visa-table tp-visa-info-table">
                <tbody>
                    <tr>
                        <th>${escapeHtml(isBi ? 'Destination / Điểm đến' : 'Destination')}</th>
                        <td><strong>${escapeHtml(doc.destination)}</strong></td>
                        <th>${escapeHtml(isBi ? 'Origin / Khởi hành' : 'Origin')}</th>
                        <td>${escapeHtml(doc.origin)}</td>
                    </tr>
                    <tr>
                        <th>${escapeHtml(isBi ? 'Travel Dates / Thời gian' : 'Travel Dates')}</th>
                        <td class="tp-visa-mono">${escapeHtml(doc.departDate)} – ${escapeHtml(doc.returnDate)} (${doc.days}D/${doc.nights}N)</td>
                        <th>${escapeHtml(isBi ? 'Travelers / Số khách' : 'Travelers')}</th>
                        <td>${escapeHtml(doc.travelersLabel)}</td>
                    </tr>
                    <tr>
                        <th>${escapeHtml(isBi ? 'Purpose / Mục đích' : 'Purpose of Visit')}</th>
                        <td>${escapeHtml(doc.purposeLabel)}</td>
                        <th>${escapeHtml(isBi ? 'Prepared Date / Ngày lập' : 'Prepared Date')}</th>
                        <td class="tp-visa-mono">${escapeHtml(doc.generatedDate)}</td>
                    </tr>
                    <tr>
                        <th><label for="tp-visa-fullname">${escapeHtml(isBi ? 'Full Name / Họ và tên' : 'Full Name (Passport)')}</label></th>
                        <td><input type="text" id="tp-visa-fullname" class="tp-visa-fill-input" data-visa-field="fullName" value="${escapeHtml(doc.applicant.fullName)}" placeholder="NGUYEN VAN A"></td>
                        <th><label for="tp-visa-passport">${escapeHtml(isBi ? 'Passport No. / Số hộ chiếu' : 'Passport Number')}</label></th>
                        <td><input type="text" id="tp-visa-passport" class="tp-visa-fill-input tp-visa-mono" data-visa-field="passportNumber" value="${escapeHtml(doc.applicant.passportNumber)}" placeholder="C1234567"></td>
                    </tr>
                    <tr>
                        <th><label for="tp-visa-contact">Phone / Email</label></th>
                        <td colspan="3"><input type="text" id="tp-visa-contact" class="tp-visa-fill-input" data-visa-field="contact" value="${escapeHtml(doc.applicant.contact)}" placeholder="+84 9xx xxx xxx · email@example.com"></td>
                    </tr>
                </tbody>
            </table>
        </section>

        <section class="tp-visa-section">
            <h2>${escapeHtml(isBi ? '2. FLIGHT & ACCOMMODATION SUMMARY / THÔNG TIN CHUYẾN BAY & LƯU TRÚ' : '2. FLIGHT & ACCOMMODATION SUMMARY')}</h2>
            <table class="tp-visa-table">
                <thead>
                    <tr>
                        <th>Leg</th>
                        <th>Airline / Flight No.</th>
                        <th>Route</th>
                        <th>Date</th>
                        <th>Departure – Arrival</th>
                        <th>Class / Stops</th>
                    </tr>
                </thead>
                <tbody>${flightRowsHtml}</tbody>
            </table>
            <table class="tp-visa-table tp-visa-hotel-table">
                <thead>
                    <tr>
                        <th>Hotel Name</th>
                        <th>Full Address</th>
                        <th>Check-in</th>
                        <th>Check-out</th>
                        <th>Room / Notes</th>
                    </tr>
                </thead>
                <tbody>${hotelRowsHtml}</tbody>
            </table>
        </section>

        <section class="tp-visa-section">
            <h2>${escapeHtml(isBi ? '3. DAY-BY-DAY ITINERARY / LỊCH TRÌNH CHI TIẾT TỪNG NGÀY' : '3. DAY-BY-DAY ITINERARY')}</h2>
            <table class="tp-visa-table tp-visa-day-table">
                <thead>
                    <tr>
                        <th class="tp-visa-col-date">Date</th>
                        <th class="tp-visa-col-city">City</th>
                        <th class="tp-visa-col-act">Specific Attractions &amp; Activities</th>
                        <th class="tp-visa-col-trans">Transportation</th>
                        <th class="tp-visa-col-hotel">Accommodation (Hotel Name &amp; Address)</th>
                    </tr>
                </thead>
                <tbody>${dayRowsHtml}</tbody>
            </table>
        </section>

        <footer class="tp-visa-sign-box">
            <p class="tp-visa-declaration">${escapeHtml(doc.declaration)}</p>
            <div class="tp-visa-sign-grid">
                <div class="tp-visa-sign-cell">
                    <strong>${escapeHtml(doc.signatureLabel)}</strong>
                    <div class="tp-visa-sign-line" aria-hidden="true"></div>
                    <span class="tp-visa-sign-hint" id="tp-visa-sign-name">${escapeHtml(doc.applicant.fullName || '(Sign & Print Full Name)')}</span>
                </div>
                <div class="tp-visa-sign-cell">
                    <strong>${escapeHtml(doc.dateSignedLabel)}</strong>
                    <div class="tp-visa-sign-line" aria-hidden="true"></div>
                    <span class="tp-visa-sign-hint">DD / MM / YYYY</span>
                </div>
            </div>
        </footer>
    </article>`;
}

export function renderVisaPreviewDialogMarkup(doc: VisaItineraryDoc): string {
    return `
    <div class="tp-visa-modal-wrap">
        <div class="tp-visa-toolbar" role="toolbar" aria-label="${escapeHtml(t('visa.previewTitle'))}">
            <div class="tp-visa-toolbar-left">
                <h2 id="tp-visa-dialog-title">${escapeHtml(t('visa.previewTitle'))}</h2>
                <div class="tp-visa-lang-switch" role="group" aria-label="${escapeHtml(t('visa.langGroupAria'))}">
                    <button type="button" class="btn btn-sm${doc.langMode === 'bilingual' ? ' btn-accent' : ''}" data-visa-lang="bilingual">${escapeHtml(t('visa.langBilingual'))}</button>
                    <button type="button" class="btn btn-sm${doc.langMode === 'en' ? ' btn-accent' : ''}" data-visa-lang="en">${escapeHtml(t('visa.langEn'))}</button>
                </div>
            </div>
            <div class="tp-visa-toolbar-actions">
                <button type="button" class="btn btn-sm btn-accent" id="btn-visa-print-now">${escapeHtml(t('visa.btnPrintPdf'))}</button>
                <button type="button" class="btn btn-sm" id="btn-visa-download-docx">${escapeHtml(t('visa.btnDownloadDocx'))}</button>
                <button type="button" class="btn btn-sm" id="btn-visa-close">${escapeHtml(t('visa.btnClose'))}</button>
            </div>
        </div>
        <div class="tp-visa-scroll-area" id="tp-visa-sheet-host">
            ${renderVisaSheetMarkup(doc)}
        </div>
    </div>`;
}
