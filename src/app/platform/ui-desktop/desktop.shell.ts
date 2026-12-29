import type { PlatformShellAdapter, PlatformShellCapabilities } from '../platform-shell.loader';

export const DESKTOP_SIDEBAR_WIDTH_PX = 260;
export const DESKTOP_DRAWER_MAX_WIDTH_PX = 920;
export const DESKTOP_BUDGET_DRAWER_WIDTH_PX = 460;
export const DESKTOP_SPLIT_MIN_LIST_PX = 400;
export const DESKTOP_TIMELINE_MAP_OFFSET_PX = 230;

export const DESKTOP_SHELL_CAPABILITIES: PlatformShellCapabilities = {
    hasDesktopSidebar: true,
    hasCompactTopFilterBar: false,
    hasMinimalPriceAside: false,
    usesFullscreenMapSheet: false,
    hasCompactTotalBudgetPill: false,
    hasFullWidthBudgetPill: false,
    splitListColumns: 'minmax(400px, 4fr) minmax(0, 6fr)',
    maxAboveFoldChromeRatio: 0.35,
    minTapTargetPx: 36
};

export interface DesktopLayoutProfile {
    readonly sidebarWidthPx: number;
    readonly splitListColumns: string;
    readonly detailDrawerWidth: string;
    readonly budgetDrawerWidth: string;
    readonly stickyTopPx: number;
    readonly splitTopOffsetPx: number;
    readonly timelineMapOffsetPx: number;
    readonly cardZones: readonly ['media', 'details', 'pricing'];
    readonly shouldHideDuplicateChipBar: boolean;
}

export const DESKTOP_LAYOUT_PROFILE: DesktopLayoutProfile = {
    sidebarWidthPx: DESKTOP_SIDEBAR_WIDTH_PX,
    splitListColumns: DESKTOP_SHELL_CAPABILITIES.splitListColumns,
    detailDrawerWidth: `min(${DESKTOP_DRAWER_MAX_WIDTH_PX}px, 78vw)`,
    budgetDrawerWidth: `min(${DESKTOP_BUDGET_DRAWER_WIDTH_PX}px, 90vw)`,
    stickyTopPx: 112,
    splitTopOffsetPx: 230,
    timelineMapOffsetPx: DESKTOP_TIMELINE_MAP_OFFSET_PX,
    cardZones: ['media', 'details', 'pricing'],
    shouldHideDuplicateChipBar: true
};

export function applyDesktopChrome(doc: Document): void {
    const root = doc.documentElement;
    if (!root) return;
    root.dataset.platform = 'desktop';
    root.dataset.platformSidebar = 'visible';
    root.dataset.platformPriceMode = 'full';
    root.style?.setProperty?.('--tp-sticky-top', `${DESKTOP_LAYOUT_PROFILE.stickyTopPx}px`);
    root.style?.setProperty?.('--tp-split-offset', `${DESKTOP_LAYOUT_PROFILE.splitTopOffsetPx}px`);
    root.style?.setProperty?.('--tp-split-top-offset', `${DESKTOP_LAYOUT_PROFILE.splitTopOffsetPx}px`);
    root.style?.setProperty?.('--tp-timeline-map-offset', `${DESKTOP_LAYOUT_PROFILE.timelineMapOffsetPx}px`);
    root.style?.setProperty?.('--tp-platform-split-cols', DESKTOP_LAYOUT_PROFILE.splitListColumns);
}

export function teardownDesktopChrome(doc: Document): void {
    const root = doc.documentElement;
    if (!root) return;
    delete root.dataset.platformSidebar;
    delete root.dataset.platformPriceMode;
    root.style?.removeProperty?.('--tp-platform-split-cols');
    root.style?.removeProperty?.('--tp-split-offset');
}

export function describeDesktopSurfaceContract(): {
    readonly listColumns: string;
    readonly splitColumns: string;
    readonly shouldRenderLeftSidebar: boolean;
    readonly shouldRenderMinimalPriceAside: boolean;
} {
    return {
        listColumns: `${DESKTOP_SIDEBAR_WIDTH_PX}px minmax(0, 1fr)`,
        splitColumns: DESKTOP_LAYOUT_PROFILE.splitListColumns,
        shouldRenderLeftSidebar: DESKTOP_SHELL_CAPABILITIES.hasDesktopSidebar,
        shouldRenderMinimalPriceAside: DESKTOP_SHELL_CAPABILITIES.hasMinimalPriceAside
    };
}

export function createDesktopShellAdapter(): PlatformShellAdapter {
    return {
        platform: 'desktop',
        stylesheetDevHref: './app/platform/ui-desktop/desktop-shell.css',
        stylesheetProdHref: './platform-desktop.min.css',
        capabilities: DESKTOP_SHELL_CAPABILITIES,
        applyChrome: applyDesktopChrome,
        teardownChrome: teardownDesktopChrome
    };
}
