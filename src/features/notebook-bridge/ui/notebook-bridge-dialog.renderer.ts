import { renderAdaptiveDialogCloseButton } from '../../../common';
import { escapeHtml, t } from '../../../core';
import { buildBilingualJsonPrompt, buildResearchPrompt, buildSampleJsonSchema } from '../domain/notebook-prompt.helper';
import type { NotebookDetailLevel, NotebookModalViewState, NotebookScope, NotebookValidationReport } from '../domain/notebook-schema.types';

const BOOK_ICON_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;
const COPY_ICON_SVG = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const UPLOAD_ICON_SVG = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`;

export function renderNotebookTriggerButton(scope: NotebookScope, label?: string): string {
    const text = label || t('nb.triggerBtn');
    return `<button type="button" class="btn btn-sm tp-nb-trigger-btn" data-open-notebook="${escapeHtml(scope)}" title="${escapeHtml(t('nb.modalTitle'))}" aria-label="${escapeHtml(t('nb.modalTitle'))}">${BOOK_ICON_SVG}<span>${escapeHtml(text)}</span></button>`;
}

export function renderNotebookValidationMarkup(report: NotebookValidationReport | null, rawText: string): string {
    if (!rawText.trim() && !report) {
        return `<p class="tp-nb-val-empty tp-muted">${escapeHtml(t('nb.importEmptyHint'))}</p>`;
    }
    if (!report) return '';
    if (!report.isValid) {
        return `
        <div class="tp-nb-val-box is-error" role="alert">
            <strong>${escapeHtml(t('nb.valErrorTitle'))}</strong>
            <ul>${report.errors.map(err => `<li>${escapeHtml(err)}</li>`).join('')}</ul>
        </div>`;
    }
    const { counts } = report;
    const totalFlights = counts.flights + counts.returnFlights;
    const totalTrains = (counts.trains || 0) + (counts.returnTrains || 0);
    const trainsPart = totalTrains > 0 ? ` · ${totalTrains} ${escapeHtml(t('nb.unitTrains'))}` : '';
    const daysPart = (counts.itineraryDays || 0) > 0 ? ` · ${counts.itineraryDays} ${escapeHtml(t('nb.unitItineraryDays'))}` : '';
    const skippedText = counts.skippedCount > 0 ? ` · ${counts.skippedCount} ${escapeHtml(t('nb.unitSkipped'))}` : '';
    return `
    <div class="tp-nb-val-box is-ok" role="status">
        <div class="tp-nb-val-summary">
            <strong>✓ ${escapeHtml(t('nb.valValidTitle'))}</strong>
            <span class="tp-mono">${totalFlights} ${escapeHtml(t('nb.unitFlights'))}${trainsPart} · ${counts.hotels} ${escapeHtml(t('nb.unitHotels'))} · ${counts.foods} ${escapeHtml(t('nb.unitFoods'))} · ${counts.activities} ${escapeHtml(t('nb.unitActivities'))}${daysPart}${skippedText}</span>
        </div>
        ${report.hasStrippedFence ? `<p class="tp-nb-val-note">${escapeHtml(t('nb.valFenceStripped'))}</p>` : ''}
        ${report.warnings.length > 0 ? `<ul class="tp-nb-val-warns">${report.warnings.slice(0, 4).map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ul>` : ''}
    </div>`;
}

export function renderNotebookBridgeDialog(state: NotebookModalViewState): string {
    if (!state.isOpen) return '';
    const scopes: Array<{ key: NotebookScope; label: string }> = [
        { key: 'all', label: t('nb.scopeAll') },
        { key: 'auto_itinerary', label: t('nb.scopeAutoItinerary') },
        { key: 'food_play', label: t('nb.scopeFoodPlay') },
        { key: 'flights', label: t('nb.scopeFlights') },
        { key: 'hotels', label: t('nb.scopeHotels') },
        { key: 'foods', label: t('nb.scopeFoods') },
        { key: 'activities', label: t('nb.scopeActivities') }
    ];
    const details: Array<{ key: NotebookDetailLevel; label: string }> = [
        { key: 'lite', label: t('nb.detailLite') },
        { key: 'full', label: t('nb.detailFull') },
        { key: 'budget', label: t('nb.detailBudget') }
    ];
    const promptCtx = { ...state.context, scope: state.scope, detailLevel: state.detailLevel };
    const prompt1 = buildResearchPrompt(promptCtx);
    const prompt2 = buildBilingualJsonPrompt(promptCtx);
    const sampleJson = buildSampleJsonSchema(state.scope);
    const totalGuests = Math.max(1, state.context.adults + state.context.children);
    const canApply = Boolean(state.validation?.isValid) && !state.isHydrating;

    return `
    <dialog class="tp-nb-dialog" id="tp-notebook-bridge-dialog" aria-labelledby="tp-nb-dialog-title">
        <trip-fullscreen-view class="tp-nb-shell" mode="dialog" title="${escapeHtml(t('nb.modalTitle'))}" back-label="${escapeHtml(t('btn.back'))}">
            <header class="tp-nb-head">
                <div class="tp-nb-head-info">
                    <h3 id="tp-nb-dialog-title">${BOOK_ICON_SVG}<span>${escapeHtml(t('nb.modalTitle'))}</span></h3>
                    <p class="tp-nb-ctx-line tp-mono">${escapeHtml(state.context.origin)} → ${escapeHtml(state.context.destination)} · ${escapeHtml(state.context.departDate)} → ${escapeHtml(state.context.returnDate)} · ${totalGuests} ${escapeHtml(t('res.metaGuests'))}</p>
                </div>
                ${renderAdaptiveDialogCloseButton({ id: 'btn-nb-close', closeAriaLabel: t('btn.close'), backLabel: t('btn.back'), className: 'tp-nb-close-btn' })}
            </header>

            <div class="tp-nb-scope-bar" role="group" aria-label="${escapeHtml(t('nb.scopeAria'))}">
                <span class="tp-nb-scope-lbl">${escapeHtml(t('nb.scopeLabel'))}</span>
                <div class="tp-nb-scope-pills">
                    ${scopes.map(sc => `<button type="button" class="tp-cat-btn${state.scope === sc.key ? ' is-active' : ''}" data-nb-scope="${sc.key}" aria-pressed="${state.scope === sc.key ? 'true' : 'false'}">${escapeHtml(sc.label)}</button>`).join('')}
                </div>
            </div>
            <div class="tp-nb-scope-bar tp-nb-detail-bar" role="group" aria-label="${escapeHtml(t('nb.detailAria'))}">
                <span class="tp-nb-scope-lbl">${escapeHtml(t('nb.detailLabel'))}</span>
                <div class="tp-nb-scope-pills tp-nb-detail-pills">
                    ${details.map(dt => `<button type="button" class="tp-cat-btn${state.detailLevel === dt.key ? ' is-active' : ''}" data-nb-detail="${dt.key}" aria-pressed="${state.detailLevel === dt.key ? 'true' : 'false'}">${escapeHtml(dt.label)}</button>`).join('')}
                </div>
            </div>

            <div class="tp-nb-tabs" role="tablist" aria-label="${escapeHtml(t('nb.modalTitle'))}">
                <button type="button" role="tab" class="tp-nb-tab${state.activeTab === 'research' ? ' is-active' : ''}" data-nb-tab="research" aria-selected="${state.activeTab === 'research' ? 'true' : 'false'}">${escapeHtml(t('nb.tabResearch'))}</button>
                <button type="button" role="tab" class="tp-nb-tab${state.activeTab === 'schema' ? ' is-active' : ''}" data-nb-tab="schema" aria-selected="${state.activeTab === 'schema' ? 'true' : 'false'}">${escapeHtml(t('nb.tabSchema'))}</button>
                <button type="button" role="tab" class="tp-nb-tab${state.activeTab === 'import' ? ' is-active' : ''}" data-nb-tab="import" aria-selected="${state.activeTab === 'import' ? 'true' : 'false'}">${escapeHtml(t('nb.tabImport'))}</button>
            </div>

            <div class="tp-nb-body">
                ${state.activeTab === 'research' ? `
                <section class="tp-nb-pane">
                    <p class="tp-nb-desc">${escapeHtml(t('nb.researchDesc'))}</p>
                    <ul class="tp-nb-checklist">
                        <li>${escapeHtml(t('nb.apiBulletOsm'))}</li>
                        <li>${escapeHtml(t('nb.apiBulletNominatim'))}</li>
                        <li>${escapeHtml(t('nb.apiBulletWiki'))}</li>
                    </ul>
                    <div class="tp-nb-actions">
                        <button type="button" class="btn btn-accent btn-sm tp-nb-copy-btn" id="btn-nb-copy-p1">${COPY_ICON_SVG}<span class="tp-nb-copy-lbl">${escapeHtml(t('nb.btnCopyP1'))}</span></button>
                        <button type="button" class="btn btn-sm" data-nb-tab="schema">${escapeHtml(t('nb.btnGoStep2'))}</button>
                    </div>
                    <textarea class="tp-nb-preview tp-mono" id="tp-nb-prompt1-preview" readonly rows="10" aria-label="${escapeHtml(t('nb.tabResearch'))}">${escapeHtml(prompt1)}</textarea>
                </section>` : state.activeTab === 'schema' ? `
                <section class="tp-nb-pane">
                    <p class="tp-nb-desc">${escapeHtml(t('nb.schemaDesc'))}</p>
                    <div class="tp-nb-actions">
                        <button type="button" class="btn btn-accent btn-sm tp-nb-copy-btn" id="btn-nb-copy-p2">${COPY_ICON_SVG}<span class="tp-nb-copy-lbl">${escapeHtml(t('nb.btnCopyP2'))}</span></button>
                        <button type="button" class="btn btn-sm tp-nb-copy-btn" id="btn-nb-copy-schema">${COPY_ICON_SVG}<span class="tp-nb-copy-lbl">${escapeHtml(t('nb.btnCopySchema'))}</span></button>
                        <button type="button" class="btn btn-sm" id="btn-nb-toggle-sample" aria-expanded="${state.isSampleVisible ? 'true' : 'false'}">${escapeHtml(t(state.isSampleVisible ? 'nb.btnHideSample' : 'nb.btnShowSample'))}</button>
                        <button type="button" class="btn btn-sm" data-nb-tab="import">${escapeHtml(t('nb.btnGoImport'))}</button>
                    </div>
                    ${state.isSampleVisible ? `<pre class="tp-nb-sample tp-mono">${escapeHtml(sampleJson)}</pre>` : ''}
                    <textarea class="tp-nb-preview tp-mono" id="tp-nb-prompt2-preview" readonly rows="10" aria-label="${escapeHtml(t('nb.tabSchema'))}">${escapeHtml(prompt2)}</textarea>
                </section>` : `
                <section class="tp-nb-pane">
                    <div class="tp-nb-dropzone" id="tp-nb-dropzone">
                        <label class="tp-nb-upload-label" for="tp-nb-file-input">${UPLOAD_ICON_SVG}<span>${escapeHtml(t('nb.dropzoneHint'))}</span></label>
                        <input type="file" id="tp-nb-file-input" accept=".json,application/json" class="tp-nb-file-input">
                        <div class="tp-nb-dropzone-btns">
                            <button type="button" class="btn btn-sm" id="btn-nb-paste-clipboard">${escapeHtml(t('nb.btnPasteClipboard'))}</button>
                            <button type="button" class="btn btn-sm" id="btn-nb-clear-json">${escapeHtml(t('nb.btnClearJson'))}</button>
                        </div>
                    </div>
                    <textarea class="tp-nb-json-input tp-mono" id="tp-nb-json-input" rows="8" placeholder="${escapeHtml(t('nb.jsonPlaceholder'))}" aria-label="${escapeHtml(t('nb.tabImport'))}">${escapeHtml(state.rawJsonText)}</textarea>
                    <div id="tp-nb-validation-box">${renderNotebookValidationMarkup(state.validation, state.rawJsonText)}</div>
                    <fieldset class="tp-nb-mode-group">
                        <legend>${escapeHtml(t('nb.modeLegend'))}</legend>
                        <label class="tp-nb-mode-opt"><input type="radio" name="nb-import-mode" value="merge"${state.importMode === 'merge' ? ' checked' : ''}><span>${escapeHtml(t('nb.modeMerge'))}</span></label>
                        <label class="tp-nb-mode-opt"><input type="radio" name="nb-import-mode" value="fill_missing"${state.importMode === 'fill_missing' ? ' checked' : ''}><span>${escapeHtml(t('nb.modeFillMissing'))}</span></label>
                        <label class="tp-nb-mode-opt"><input type="radio" name="nb-import-mode" value="replace"${state.importMode === 'replace' ? ' checked' : ''}><span>${escapeHtml(t('nb.modeReplace'))}</span></label>
                    </fieldset>
                    <fieldset class="tp-nb-mode-group">
                        <legend>${escapeHtml(t('nb.progModeLabel'))}</legend>
                        <label class="tp-nb-mode-opt"><input type="radio" name="nb-prog-mode" value="expanded"${state.progressDefault === 'expanded' ? ' checked' : ''}><span>${escapeHtml(t('nb.progModeExpanded'))}</span></label>
                        <label class="tp-nb-mode-opt"><input type="radio" name="nb-prog-mode" value="auto_minimize"${state.progressDefault === 'auto_minimize' ? ' checked' : ''}><span>${escapeHtml(t('nb.progModeAutoMin'))}</span></label>
                    </fieldset>
                    <footer class="tp-nb-import-foot">
                        <button type="button" class="btn btn-sm" id="btn-nb-cancel">${escapeHtml(t('btn.close'))}</button>
                        <button type="button" class="btn btn-accent" id="btn-nb-import-apply"${canApply ? '' : ' disabled'}>${escapeHtml(t(state.isHydrating ? 'nb.hydratingTitle' : 'nb.btnApplyImport'))}</button>
                    </footer>
                </section>`}
            </div>
            <span class="tp-nb-live-status" id="tp-nb-copy-status" role="status" aria-live="polite"></span>
        </trip-fullscreen-view>
    </dialog>`;
}
