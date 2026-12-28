import type { PlatformShellAdapter, PlatformShellCapabilities } from '../platform-shell.loader';

export const TABLET_MAX_INLINE_CHIPS = 4;
export const TABLET_MIN_ASIDE_WIDTH_PX = 128;
export const TABLET_MAX_ASIDE_WIDTH_PX = 144;
export const TABLET_SPLIT_MIN_LIST_PX = 290;
export const TABLET_SPLIT_MAX_LIST_PX = 320;
export const TABLET_TOUCH_TARGET_PX = 44;

export const TABLET_SHELL_CAPABILITIES: PlatformShellCapabilities = {
    hasDesktopSidebar: false,
    hasCompactTopFilterBar: true,
    hasMinimalPriceAside: true,
    usesFullscreenMapSheet: false,
    hasCompactTotalBudgetPill: true,
    hasFullWidthBudgetPill: false,
    splitListColumns: 'clamp(290px, 36vw, 320px) minmax(0, 1fr)',
    maxAboveFoldChromeRatio: 0.38,
    minTapTargetPx: TABLET_TOUCH_TARGET_PX
};

export interface TabletLayoutProfile {
    readonly maxInlineChips: number;
    readonly minimalPriceAsideMinPx: number;
    readonly minimalPriceAsideMaxPx: number;
    readonly splitListColumns: string;
    readonly filterDrawerWidth: string;
    readonly minTapTargetPx: number;
    readonly shouldCollapseBudgetLabel: boolean;
    readonly shouldHideLeftSidebar: boolean;
}

export const TABLET_LAYOUT_PROFILE: TabletLayoutProfile = {
    maxInlineChips: TABLET_MAX_INLINE_CHIPS,
    minimalPriceAsideMinPx: TABLET_MIN_ASIDE_WIDTH_PX,
    minimalPriceAsideMaxPx: TABLET_MAX_ASIDE_WIDTH_PX,
    splitListColumns: TABLET_SHELL_CAPABILITIES.splitListColumns,
    filterDrawerWidth: 'min(390px, 86vw)',
    minTapTargetPx: TABLET_TOUCH_TARGET_PX,
    shouldCollapseBudgetLabel: true,
    shouldHideLeftSidebar: true
};

export function syncTabletBudgetPillAria(doc: Document): void {
    doc.querySelectorAll<HTMLButtonElement>('#btn-toggle-budget-rail, .tp-budget-pill-toggle').forEach(btn => {
        const labelText = btn.querySelector<HTMLElement>('[data-bind="budget-label"]')?.textContent?.trim() || '';
        const amountText = btn.querySelector<HTMLElement>('[data-bind="budget-amount"]')?.textContent?.trim() || '';
        const combined = [labelText, amountText].filter(Boolean).join(': ');
        if (combined) btn.setAttribute('aria-label', combined);
    });
}

export function applyTabletChrome(doc: Document): void {
    const root = doc.documentElement;
    if (!root) return;
    root.dataset.platform = 'tablet';
    root.dataset.platformSidebar = 'hidden';
    root.dataset.platformPriceMode = 'minimal';
    root.style?.setProperty?.('--tp-sticky-top', '96px');
    root.style?.setProperty?.('--tp-split-top-offset', '128px');
    root.style?.setProperty?.('--tp-timeline-map-offset', '240px');
    root.style?.setProperty?.('--tp-platform-split-cols', TABLET_LAYOUT_PROFILE.splitListColumns);
    root.style?.setProperty?.('--tp-tablet-aside-width', `clamp(${TABLET_MIN_ASIDE_WIDTH_PX}px, 17vw, ${TABLET_MAX_ASIDE_WIDTH_PX}px)`);
    syncTabletBudgetPillAria(doc);
}

export function teardownTabletChrome(doc: Document): void {
    const root = doc.documentElement;
    if (!root) return;
    delete root.dataset.platformSidebar;
    delete root.dataset.platformPriceMode;
    root.style?.removeProperty?.('--tp-platform-split-cols');
    root.style?.removeProperty?.('--tp-tablet-aside-width');
}

export function describeTabletSurfaceContract(): {
    readonly maxInlineChips: number;
    readonly asideRangePx: readonly [number, number];
    readonly splitListRangePx: readonly [number, number];
    readonly shouldRenderLeftSidebar: boolean;
    readonly shouldRenderCompactTotalBudgetPill: boolean;
} {
    return {
        maxInlineChips: TABLET_MAX_INLINE_CHIPS,
        asideRangePx: [TABLET_MIN_ASIDE_WIDTH_PX, TABLET_MAX_ASIDE_WIDTH_PX],
        splitListRangePx: [TABLET_SPLIT_MIN_LIST_PX, TABLET_SPLIT_MAX_LIST_PX],
        shouldRenderLeftSidebar: TABLET_SHELL_CAPABILITIES.hasDesktopSidebar,
        shouldRenderCompactTotalBudgetPill: TABLET_SHELL_CAPABILITIES.hasCompactTotalBudgetPill
    };
}

export function createTabletShellAdapter(): PlatformShellAdapter {
    return {
        platform: 'tablet',
        stylesheetDevHref: './app/platform/ui-tablet/tablet-shell.css',
        stylesheetProdHref: './platform-tablet.min.css',
        capabilities: TABLET_SHELL_CAPABILITIES,
        applyChrome: applyTabletChrome,
        teardownChrome: teardownTabletChrome
    };
}
