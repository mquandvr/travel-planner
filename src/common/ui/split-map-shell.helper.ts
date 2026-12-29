import { escapeHtml, formatLocalizedLocationText, type LangCode } from '../../core';
import { CLOSE_ICON_SVG } from './action-cluster';
import { BACK_ARROW_ICON_SVG } from './trip-fullscreen-view';

export type SplitSurfaceId = 'hotels' | 'food' | 'play' | 'map' | 'days';

export interface AreaSourceItem {
    area?: string;
    lat?: number;
    lng?: number;
}

export interface AreaPillItem {
    key: string;
    label: string;
    count: number;
    lat?: number;
    lng?: number;
    isActive: boolean;
}

const CHEVRON_LEFT_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>';
const CHEVRON_RIGHT_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>';
const MAP_PIN_BTN_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';

function normalizeAreaKey(raw: string): string {
    return String(raw || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export function extractQuickAreaPills(
    items: AreaSourceItem[],
    activeAreaKey: string,
    lang: LangCode,
    maxPills = 8
): AreaPillItem[] {
    const buckets = new Map<string, { label: string; count: number; latSum: number; lngSum: number; coordCount: number }>();
    for (const item of items) {
        const rawArea = String(item.area || '').trim();
        if (!rawArea) continue;
        const localized = formatLocalizedLocationText(rawArea, lang).trim() || rawArea;
        const key = normalizeAreaKey(rawArea);
        if (!key) continue;
        const existing = buckets.get(key);
        const hasCoord = typeof item.lat === 'number' && typeof item.lng === 'number'
            && Number.isFinite(item.lat) && Number.isFinite(item.lng);
        if (!existing) {
            buckets.set(key, {
                label: localized,
                count: 1,
                latSum: hasCoord ? item.lat! : 0,
                lngSum: hasCoord ? item.lng! : 0,
                coordCount: hasCoord ? 1 : 0
            });
        } else {
            existing.count += 1;
            if (hasCoord) {
                existing.latSum += item.lat!;
                existing.lngSum += item.lng!;
                existing.coordCount += 1;
            }
        }
    }
    return [...buckets.entries()]
        .sort((a, b) => b[1].count - a[1].count || a[1].label.localeCompare(b[1].label))
        .slice(0, Math.max(1, maxPills))
        .map(([key, bucket]) => ({
            key,
            label: bucket.label,
            count: bucket.count,
            lat: bucket.coordCount > 0 ? Number((bucket.latSum / bucket.coordCount).toFixed(5)) : undefined,
            lng: bucket.coordCount > 0 ? Number((bucket.lngSum / bucket.coordCount).toFixed(5)) : undefined,
            isActive: Boolean(activeAreaKey && activeAreaKey === key)
        }));
}

export function matchesSelectedAreaKey(area: string | undefined, activeAreaKey: string): boolean {
    if (!activeAreaKey) return true;
    return normalizeAreaKey(area || '') === activeAreaKey;
}

export interface MapPreviewCardOptions {
    surface: SplitSurfaceId;
    ctaLabel: string;
    destinationLabel: string;
    countLabel: string;
}

export function renderMapPreviewCard(opts: MapPreviewCardOptions): string {
    return `
    <div class="tp-map-preview-card">
        <div class="tp-map-preview-art" aria-hidden="true">
            <span class="tp-map-preview-grid"></span>
            <span class="tp-map-preview-dot is-a"></span>
            <span class="tp-map-preview-dot is-b"></span>
            <span class="tp-map-preview-dot is-c"></span>
        </div>
        <div class="tp-map-preview-overlay">
            <span class="tp-map-preview-meta">${escapeHtml(opts.destinationLabel)} · <strong class="tp-mono">${escapeHtml(opts.countLabel)}</strong></span>
            <button type="button" class="btn btn-accent btn-sm tp-map-preview-cta" data-enter-split-map="${escapeHtml(opts.surface)}">
                ${MAP_PIN_BTN_SVG}<span>${escapeHtml(opts.ctaLabel)}</span>
            </button>
        </div>
    </div>`;
}

export interface MobileMapChipOptions {
    surface: SplitSurfaceId;
    label: string;
}

export function renderMobileMapChip(opts: MobileMapChipOptions): string {
    return `<button type="button" class="tp-cat-btn tp-mobile-map-chip" data-enter-split-map="${escapeHtml(opts.surface)}">${MAP_PIN_BTN_SVG}<span>${escapeHtml(opts.label)}</span></button>`;
}

export interface SplitMapOverlayOptions {
    surface: SplitSurfaceId;
    closeLabel: string;
    collapseLabel: string;
    expandLabel: string;
    isListCollapsed: boolean;
    hideCollapseBtn?: boolean;
    hideCloseBtn?: boolean;
    areaPills: AreaPillItem[];
    areaAriaLabel: string;
    allAreasLabel: string;
}

export function renderSplitMapOverlayChrome(opts: SplitMapOverlayOptions): string {
    const collapseBtnLabel = opts.isListCollapsed ? opts.expandLabel : opts.collapseLabel;
    const collapseIcon = opts.isListCollapsed ? CHEVRON_RIGHT_SVG : CHEVRON_LEFT_SVG;
    const hasActiveArea = opts.areaPills.some(p => p.isActive);
    const pillsHtml = opts.areaPills.length > 0 ? `
        <div class="tp-map-area-bar" role="region" aria-label="${escapeHtml(opts.areaAriaLabel)}">
            <div class="tp-map-area-pills" role="group" aria-label="${escapeHtml(opts.areaAriaLabel)}">
                ${hasActiveArea ? `<button type="button" class="tp-area-pill is-reset" data-map-area-pill="" data-area-surface="${escapeHtml(opts.surface)}">${escapeHtml(opts.allAreasLabel)}</button>` : ''}
                ${opts.areaPills.map(pill => `
                    <button type="button" class="tp-area-pill${pill.isActive ? ' is-active' : ''}"
                        data-map-area-pill="${escapeHtml(pill.key)}"
                        data-area-surface="${escapeHtml(opts.surface)}"
                        ${typeof pill.lat === 'number' ? `data-area-lat="${pill.lat}"` : ''}
                        ${typeof pill.lng === 'number' ? `data-area-lng="${pill.lng}"` : ''}
                        aria-pressed="${pill.isActive ? 'true' : 'false'}">
                        <span>${escapeHtml(pill.label)}</span>
                        <span class="tp-area-pill-cnt tp-mono">${pill.count}</span>
                    </button>
                `).join('')}
            </div>
        </div>` : '';

    return `
        ${opts.hideCollapseBtn ? '' : `<button type="button" class="tp-split-collapse-btn" data-toggle-split-collapse="${escapeHtml(opts.surface)}"
            aria-label="${escapeHtml(collapseBtnLabel)}" title="${escapeHtml(collapseBtnLabel)}"
            aria-expanded="${opts.isListCollapsed ? 'false' : 'true'}">
            ${collapseIcon}
        </button>`}
        ${opts.hideCloseBtn ? '' : `<button type="button" class="tp-split-close-map-btn" data-exit-split-map="${escapeHtml(opts.surface)}"
            aria-label="${escapeHtml(opts.closeLabel)}" title="${escapeHtml(opts.closeLabel)}">
            ${CLOSE_ICON_SVG}<span>${escapeHtml(opts.closeLabel)}</span>
        </button>`}
        ${pillsHtml}`;
}

export interface MobileMapSheetOptions {
    isOpen: boolean;
    surface: SplitSurfaceId;
    title: string;
    backLabel: string;
    areaPills: AreaPillItem[];
    areaAriaLabel: string;
    allAreasLabel: string;
}

export function renderMobileMapSheetDialog(opts: MobileMapSheetOptions): string {
    if (!opts.isOpen) return '';
    const hasActiveArea = opts.areaPills.some(p => p.isActive);
    return `
    <dialog class="tp-mobile-map-sheet" id="tp-mobile-map-sheet-dialog" data-map-sheet-surface="${escapeHtml(opts.surface)}" aria-labelledby="tp-mobile-map-sheet-title">
        <div class="tp-mobile-map-sheet-shell">
            <header class="tp-mobile-map-sheet-head">
                <button type="button" class="tp-fs-back-btn" id="btn-mobile-map-sheet-close" aria-label="${escapeHtml(opts.backLabel)}">
                    ${BACK_ARROW_ICON_SVG}<span>${escapeHtml(opts.backLabel)}</span>
                </button>
                <h3 class="tp-fs-title" id="tp-mobile-map-sheet-title">${escapeHtml(opts.title)}</h3>
            </header>
            <div class="tp-mobile-map-sheet-body">
                <div class="tp-mobile-map-sheet-stage" id="tp-mobile-map-sheet-stage"></div>
                ${opts.areaPills.length > 0 ? `
                <div class="tp-map-area-bar is-mobile-sheet" role="region" aria-label="${escapeHtml(opts.areaAriaLabel)}">
                    <div class="tp-map-area-pills" role="group" aria-label="${escapeHtml(opts.areaAriaLabel)}">
                        ${hasActiveArea ? `<button type="button" class="tp-area-pill is-reset" data-map-area-pill="" data-area-surface="${escapeHtml(opts.surface)}">${escapeHtml(opts.allAreasLabel)}</button>` : ''}
                        ${opts.areaPills.map(pill => `
                            <button type="button" class="tp-area-pill${pill.isActive ? ' is-active' : ''}"
                                data-map-area-pill="${escapeHtml(pill.key)}"
                                data-area-surface="${escapeHtml(opts.surface)}"
                                ${typeof pill.lat === 'number' ? `data-area-lat="${pill.lat}"` : ''}
                                ${typeof pill.lng === 'number' ? `data-area-lng="${pill.lng}"` : ''}
                                aria-pressed="${pill.isActive ? 'true' : 'false'}">
                                <span>${escapeHtml(pill.label)}</span>
                                <span class="tp-area-pill-cnt tp-mono">${pill.count}</span>
                            </button>
                        `).join('')}
                    </div>
                </div>` : ''}
            </div>
        </div>
    </dialog>`;
}
