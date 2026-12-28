import type { PlatformShellAdapter, PlatformShellCapabilities } from '../platform-shell.loader';

export const MOBILE_MAX_CHROME_RATIO = 0.42;
export const MOBILE_MAX_COLLAPSED_FILTER_PX = 96;
export const MOBILE_MAX_DEFAULT_CHIP_ROWS = 1;
export const MOBILE_MIN_TAP_TARGET_PX = 44;

export const MOBILE_SHELL_CAPABILITIES: PlatformShellCapabilities = {
    hasDesktopSidebar: false,
    hasCompactTopFilterBar: true,
    hasMinimalPriceAside: false,
    usesFullscreenMapSheet: true,
    hasCompactTotalBudgetPill: false,
    hasFullWidthBudgetPill: true,
    splitListColumns: 'minmax(0, 1fr)',
    maxAboveFoldChromeRatio: MOBILE_MAX_CHROME_RATIO,
    minTapTargetPx: MOBILE_MIN_TAP_TARGET_PX
};

export interface MobileLayoutProfile {
    readonly maxChromeRatio: number;
    readonly maxCollapsedFilterPx: number;
    readonly maxDefaultChipRows: number;
    readonly minTapTargetPx: number;
    readonly shouldUseFullscreenSheets: boolean;
    readonly shouldLockOverflowX: boolean;
    readonly shouldSpanFullWidthBudgetPill: boolean;
}

export const MOBILE_LAYOUT_PROFILE: MobileLayoutProfile = {
    maxChromeRatio: MOBILE_MAX_CHROME_RATIO,
    maxCollapsedFilterPx: MOBILE_MAX_COLLAPSED_FILTER_PX,
    maxDefaultChipRows: MOBILE_MAX_DEFAULT_CHIP_ROWS,
    minTapTargetPx: MOBILE_MIN_TAP_TARGET_PX,
    shouldUseFullscreenSheets: true,
    shouldLockOverflowX: true,
    shouldSpanFullWidthBudgetPill: true
};

export function applyMobileChrome(doc: Document): void {
    const root = doc.documentElement;
    if (!root) return;
    root.dataset.platform = 'mobile';
    root.dataset.platformSidebar = 'hidden';
    root.dataset.platformPriceMode = 'stacked';
    root.style?.setProperty?.('--tp-sticky-top', '88px');
    root.style?.setProperty?.('--tp-timeline-map-offset', '230px');
    root.style?.setProperty?.('--tp-platform-split-cols', 'minmax(0, 1fr)');
}

export function teardownMobileChrome(doc: Document): void {
    const root = doc.documentElement;
    if (!root) return;
    delete root.dataset.platformSidebar;
    delete root.dataset.platformPriceMode;
    root.style?.removeProperty?.('--tp-platform-split-cols');
}

export function evaluateMobileChromeBudget(
    chromeHeightPx: number,
    viewportHeightPx: number
): { readonly ratio: number; readonly maxAllowedPx: number; readonly isWithinBudget: boolean } {
    const safeViewport = Math.max(1, Number(viewportHeightPx) || 812);
    const safeChrome = Math.max(0, Number(chromeHeightPx) || 0);
    const ratio = Number((safeChrome / safeViewport).toFixed(4));
    const maxAllowedPx = Math.round(safeViewport * MOBILE_MAX_CHROME_RATIO);
    return {
        ratio,
        maxAllowedPx,
        isWithinBudget: safeChrome <= maxAllowedPx
    };
}

export function describeMobileSurfaceContract(): {
    readonly maxChromeRatio: number;
    readonly maxCollapsedFilterPx: number;
    readonly maxDefaultChipRows: number;
    readonly usesFullscreenMapSheet: boolean;
    readonly hasFullWidthBudgetPill: boolean;
} {
    return {
        maxChromeRatio: MOBILE_MAX_CHROME_RATIO,
        maxCollapsedFilterPx: MOBILE_MAX_COLLAPSED_FILTER_PX,
        maxDefaultChipRows: MOBILE_MAX_DEFAULT_CHIP_ROWS,
        usesFullscreenMapSheet: MOBILE_SHELL_CAPABILITIES.usesFullscreenMapSheet,
        hasFullWidthBudgetPill: MOBILE_SHELL_CAPABILITIES.hasFullWidthBudgetPill
    };
}

export function createMobileShellAdapter(): PlatformShellAdapter {
    return {
        platform: 'mobile',
        stylesheetDevHref: './app/platform/ui-mobile/mobile-shell.css',
        stylesheetProdHref: './platform-mobile.min.css',
        capabilities: MOBILE_SHELL_CAPABILITIES,
        applyChrome: applyMobileChrome,
        teardownChrome: teardownMobileChrome
    };
}
