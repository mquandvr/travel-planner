import { formatVnd, renderAdaptiveDialogCloseButton } from '../../../common';
import { currentLang, escapeHtml, t } from '../../../core';
import { buildAiItineraryPrompt, type AiItineraryPromptInput } from '../domain/ai-prompt.helper';
import type { SpreadsheetImportPreview } from '../domain/spreadsheet-to-trip.mapper';

export type HistoryImportTab = 'import' | 'template' | 'ai';

export interface HistoryImportDialogState {
    activeTab: HistoryImportTab;
    pasteText: string;
    preview: SpreadsheetImportPreview | null;
    errorText: string;
    aiInput: AiItineraryPromptInput;
    aiPasteText: string;
}

function renderPreviewBox(preview: SpreadsheetImportPreview | null, isEn: boolean): string {
    if (!preview) return '';
    const { trip } = preview;
    const cities = [trip.request.destination, ...(trip.request.sideCities || [])].join(' → ');
    const grand = preview.bookedTotalVnd + preview.estimatedTotalVnd;
    return `
    <div class="tp-imp-preview" id="tp-imp-preview-box" role="region" aria-label="${escapeHtml(t('io.previewTitle'))}">
        <div class="tp-imp-preview-head">
            <strong>${escapeHtml(trip.headline)}</strong>
            <span class="tp-imp-badge">${preview.dayCount} ${escapeHtml(isEn ? 'days' : 'ngày')} · ${preview.blockCount} ${escapeHtml(isEn ? 'stops' : 'mục')}</span>
        </div>
        <p class="tp-muted">${escapeHtml(trip.request.origin)} → ${escapeHtml(cities)} (${escapeHtml(trip.request.departDate)} → ${escapeHtml(trip.request.returnDate)})</p>
        <div class="tp-imp-preview-stats tp-mono">
            <div><span>${escapeHtml(isEn ? 'Booked' : 'Đã đặt')}</span><strong>${escapeHtml(formatVnd(preview.bookedTotalVnd))}</strong></div>
            <div><span>${escapeHtml(isEn ? 'Est. remaining' : 'Dự trù thêm')}</span><strong>${escapeHtml(formatVnd(preview.estimatedTotalVnd))}</strong></div>
            <div><span>${escapeHtml(isEn ? 'Total' : 'Tổng cộng')}</span><strong>${escapeHtml(formatVnd(grand))}</strong></div>
        </div>
        <p class="tp-muted tp-imp-preview-meta">
            ${preview.diningCount} ${escapeHtml(isEn ? 'dining spots' : 'quán đặc sản')} · ${preview.checklistCount} checklist · ${preview.packingCount} ${escapeHtml(isEn ? 'packing items' : 'mục hành lý')}
        </p>
        <button type="button" class="btn btn-accent" id="btn-imp-confirm-save">${escapeHtml(t('io.confirmSaveBtn'))}</button>
    </div>`;
}

export function renderHistoryImportDialogMarkup(state: HistoryImportDialogState): string {
    const lang = currentLang();
    const isEn = lang === 'en';
    const promptText = buildAiItineraryPrompt(state.aiInput, lang);
    const errHtml = state.errorText ? `<div class="tp-imp-error" role="alert">${escapeHtml(state.errorText)}</div>` : '';

    return `
    <dialog class="tp-hist-import-dialog" id="tp-hist-import-dialog" aria-labelledby="tp-imp-dlg-title">
        <div class="tp-imp-dlg-shell">
            <header class="tp-imp-dlg-head">
                <h3 id="tp-imp-dlg-title">${escapeHtml(t('io.dialogTitle'))}</h3>
                ${renderAdaptiveDialogCloseButton({ id: 'btn-imp-dlg-close', closeAriaLabel: t('btn.close'), backLabel: t('btn.back') })}
            </header>

            <div class="tp-imp-tabs" role="tablist" aria-label="${escapeHtml(t('io.dialogTitle'))}">
                <button type="button" role="tab" class="tp-pill${state.activeTab === 'import' ? ' is-active' : ''}" data-imp-tab="import" aria-selected="${state.activeTab === 'import' ? 'true' : 'false'}">${escapeHtml(t('io.tabImport'))}</button>
                <button type="button" role="tab" class="tp-pill${state.activeTab === 'template' ? ' is-active' : ''}" data-imp-tab="template" aria-selected="${state.activeTab === 'template' ? 'true' : 'false'}">${escapeHtml(t('io.tabTemplate'))}</button>
                <button type="button" role="tab" class="tp-pill${state.activeTab === 'ai' ? ' is-active' : ''}" data-imp-tab="ai" aria-selected="${state.activeTab === 'ai' ? 'true' : 'false'}">${escapeHtml(t('io.tabAiPrompt'))}</button>
            </div>

            <div class="tp-imp-dlg-body">
                ${errHtml}

                <section data-imp-panel="import"${state.activeTab !== 'import' ? ' hidden' : ''}>
                    <div class="tp-imp-file-box">
                        <p class="tp-muted">${escapeHtml(t('io.dropHint'))}</p>
                        <button type="button" class="btn btn-accent" id="btn-imp-pick-file">${escapeHtml(t('io.chooseFileBtn'))}</button>
                        <input type="file" id="tp-imp-spreadsheet-file" accept=".xlsx,.xls,.csv,.tsv,.json,application/json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>
                    </div>
                    <label class="tp-imp-field">
                        <span>${escapeHtml(t('io.pasteLabel'))}</span>
                        <textarea id="tp-imp-paste-text" rows="5" placeholder="${escapeHtml(t('io.pastePh'))}">${escapeHtml(state.pasteText)}</textarea>
                    </label>
                    <div class="tp-imp-actions">
                        <button type="button" class="btn" id="btn-imp-parse-paste">${escapeHtml(t('io.parsePreviewBtn'))}</button>
                    </div>
                    ${state.activeTab === 'import' ? renderPreviewBox(state.preview, isEn) : ''}
                </section>

                <section data-imp-panel="template"${state.activeTab !== 'template' ? ' hidden' : ''}>
                    <p class="tp-imp-desc">${escapeHtml(t('io.tplDesc'))}</p>
                    <div class="tp-imp-tpl-actions">
                        <button type="button" class="btn btn-accent" id="btn-imp-dl-xlsx">${escapeHtml(t('io.tplBtnXlsx'))}</button>
                        <button type="button" class="btn" id="btn-imp-dl-csv">${escapeHtml(t('io.tplBtnCsv'))}</button>
                    </div>
                    <ul class="tp-imp-tpl-list">
                        <li><strong>1_LichTrinh:</strong> ${escapeHtml(isEn ? 'Date/Lunar, City, Time Slot, Activity, Transit, Open Hours, Cost, Tips' : 'Ngày/Âm lịch, Thành phố, Khung giờ, Hoạt động, Di chuyển, Giờ mở cửa, Chi phí, Mẹo')}</li>
                        <li><strong>2_QuanAn_DiaDiem:</strong> ${escapeHtml(isEn ? 'Area, Name, Native CJK Name, Bilingual Address (Amap/DiDi), Dishes, Hours, VND' : 'Khu vực, Tên quán, Tên tiếng Trung, Địa chỉ Anh–Trung (Amap/DiDi), Món ngon, Giờ, VND')}</li>
                        <li><strong>3_ChiPhi_TyGia:</strong> ${escapeHtml(isEn ? 'Live FX (CNY/USD -> VND), Part A Booked vs Part B Estimated Min/Max/Avg' : 'Tỷ giá CNY/USD → VND, Phần A Đã đặt/Combo/Tàu vs Phần B Dự trù Min/Max/TB')}</li>
                        <li><strong>4_Checklist:</strong> ${escapeHtml(isEn ? 'Countdown milestones (T-15, T-7), priority, booking channel, status' : 'Mốc đếm ngược (T-15, T-7), ưu tiên, kênh đặt vé thực danh, trạng thái')}</li>
                        <li><strong>5_HanhLy:</strong> ${escapeHtml(isEn ? 'Weather-aware clothing & Airline (23kg) vs HSR (<=20kg) luggage constraints' : 'Trang phục theo nhiệt độ & giới hạn ký gửi Máy bay (23kg) vs Tàu cao tốc (≤20kg)')}</li>
                    </ul>
                </section>

                <section data-imp-panel="ai"${state.activeTab !== 'ai' ? ' hidden' : ''}>
                    <div class="tp-imp-ai-grid">
                        <label class="tp-imp-field">
                            <span>${escapeHtml(t('io.aiOrigin'))}</span>
                            <input type="text" id="tp-ai-origin" value="${escapeHtml(state.aiInput.origin)}">
                        </label>
                        <label class="tp-imp-field">
                            <span>${escapeHtml(t('io.aiCities'))}</span>
                            <input type="text" id="tp-ai-cities" value="${escapeHtml(state.aiInput.cities)}">
                        </label>
                        <label class="tp-imp-field">
                            <span>${escapeHtml(t('io.aiDepart'))}</span>
                            <input type="date" id="tp-ai-depart" value="${escapeHtml(state.aiInput.departDate)}">
                        </label>
                        <label class="tp-imp-field">
                            <span>${escapeHtml(t('io.aiReturn'))}</span>
                            <input type="date" id="tp-ai-return" value="${escapeHtml(state.aiInput.returnDate)}">
                        </label>
                        <label class="tp-imp-field">
                            <span>${escapeHtml(t('io.aiGuests'))}</span>
                            <input type="number" id="tp-ai-guests" min="1" max="12" value="${escapeHtml(String(state.aiInput.guests))}">
                        </label>
                        <label class="tp-imp-field is-full">
                            <span>${escapeHtml(t('io.aiStyle'))}</span>
                            <input type="text" id="tp-ai-style" value="${escapeHtml(state.aiInput.styleNotes)}" placeholder="${escapeHtml(t('io.aiStylePh'))}">
                        </label>
                    </div>
                    <label class="tp-imp-field">
                        <span>Prompt</span>
                        <textarea id="tp-ai-prompt-out" rows="6" readonly>${escapeHtml(promptText)}</textarea>
                    </label>
                    <div class="tp-imp-actions">
                        <button type="button" class="btn btn-accent" id="btn-imp-copy-prompt">${escapeHtml(t('io.aiCopyPromptBtn'))}</button>
                    </div>
                    <label class="tp-imp-field">
                        <span>${escapeHtml(t('io.aiPasteResultLabel'))}</span>
                        <textarea id="tp-ai-paste-result" rows="4" placeholder="${escapeHtml(t('io.pastePh'))}">${escapeHtml(state.aiPasteText)}</textarea>
                    </label>
                    <div class="tp-imp-actions">
                        <button type="button" class="btn" id="btn-imp-parse-ai">${escapeHtml(t('io.aiImportPasteBtn'))}</button>
                    </div>
                    ${state.activeTab === 'ai' ? renderPreviewBox(state.preview, isEn) : ''}
                </section>
            </div>
        </div>
    </dialog>`;
}
