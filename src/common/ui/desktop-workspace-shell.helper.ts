import { escapeHtml } from '../../core';
import { CLOSE_ICON_SVG } from './action-cluster';
import type { SplitSurfaceId } from './split-map-shell.helper';

export const DESKTOP_WORKSPACE_CONSTANTS = {
    sidebarWidthPx: 260,
    listGapPx: 20,
    splitColumns: 'minmax(400px, 4fr) minmax(0, 6fr)',
    splitGapPx: 16,
    topBarMinHeightPx: 48,
    splitOffsetPx: 230,
    listMaxSingleColPx: 1120
} as const;

export const DESKTOP_MAP_PIN_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';

export interface DesktopMapToggleOptions {
    surface: SplitSurfaceId;
    isMapOpen: boolean;
    showLabel: string;
    closeLabel: string;
    id?: string;
    extraClass?: string;
}

export function renderDesktopMapToggleBtn(opts: DesktopMapToggleOptions): string {
    const label = opts.isMapOpen ? opts.closeLabel : opts.showLabel;
    const icon = opts.isMapOpen ? CLOSE_ICON_SVG : DESKTOP_MAP_PIN_SVG;
    const actionAttr = opts.isMapOpen
        ? `data-exit-split-map="${escapeHtml(opts.surface)}"`
        : `data-enter-split-map="${escapeHtml(opts.surface)}"`;
    const cls = [
        'btn btn-sm tp-ws-map-toggle tp-btn-toggle-map',
        opts.isMapOpen ? 'tp-btn-gmaps is-map-open' : '',
        opts.extraClass || ''
    ].filter(Boolean).join(' ');
    const idAttr = opts.id ? ` id="${escapeHtml(opts.id)}"` : '';
    return `<button type="button" class="${cls}"${idAttr} ${actionAttr} aria-pressed="${opts.isMapOpen ? 'true' : 'false'}">${icon}<span>${escapeHtml(label)}</span></button>`;
}

export interface DesktopWorkspaceTopBarOptions {
    surface: SplitSurfaceId;
    leftHtml: string;
    rightHtml: string;
    extraClass?: string;
}

export function renderDesktopWorkspaceTopBar(opts: DesktopWorkspaceTopBarOptions): string {
    const cls = ['tp-ws-top-bar', opts.extraClass || ''].filter(Boolean).join(' ');
    return `
        <div class="${cls}" data-ws-top-bar="${escapeHtml(opts.surface)}">
            <div class="tp-ws-top-left">${opts.leftHtml}</div>
            <div class="tp-ws-top-right">${opts.rightHtml}</div>
        </div>`;
}

export interface DesktopFilterStripOptions {
    surface: SplitSurfaceId;
    innerHtml: string;
    isHidden?: boolean;
    extraClass?: string;
}

export function renderDesktopFilterStrip(opts: DesktopFilterStripOptions): string {
    if (opts.isHidden || !opts.innerHtml.trim()) return '';
    const cls = ['tp-ws-filter-strip', opts.extraClass || ''].filter(Boolean).join(' ');
    return `<div class="${cls}" data-ws-filter-strip="${escapeHtml(opts.surface)}">${opts.innerHtml}</div>`;
}

export interface DesktopWorkspaceToolbarShellOptions {
    surface: SplitSurfaceId;
    isSplitMap: boolean;
    topBarHtml: string;
    filterStripHtml?: string;
    extraClass?: string;
}

export function renderDesktopWorkspaceToolbarShell(opts: DesktopWorkspaceToolbarShellOptions): string {
    const cls = [
        'tp-ws-toolbar-shell',
        opts.isSplitMap ? 'tp-split-top-toolbar is-split-toolbar' : 'is-list-toolbar',
        opts.extraClass || ''
    ].filter(Boolean).join(' ');
    return `
        <div class="${cls}" data-ws-surface="${escapeHtml(opts.surface)}">
            ${opts.topBarHtml}
            ${opts.filterStripHtml || ''}
        </div>`;
}
