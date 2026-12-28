import { importWithChunkRecovery } from '../../common';
import {
    detectUiPlatform,
    watchUiPlatformChanges,
    type UiPlatform
} from '../../core';

export const PLATFORM_CHANGE_EVENT = 'tp:platform-changed';

export interface PlatformShellCapabilities {
    readonly hasDesktopSidebar: boolean;
    readonly hasCompactTopFilterBar: boolean;
    readonly hasMinimalPriceAside: boolean;
    readonly usesFullscreenMapSheet: boolean;
    readonly hasCompactTotalBudgetPill: boolean;
    readonly hasFullWidthBudgetPill: boolean;
    readonly splitListColumns: string;
    readonly maxAboveFoldChromeRatio: number;
    readonly minTapTargetPx: number;
}

export interface PlatformShellAdapter {
    readonly platform: UiPlatform;
    readonly stylesheetDevHref: string;
    readonly stylesheetProdHref: string;
    readonly capabilities: PlatformShellCapabilities;
    applyChrome: (doc: Document) => void;
    teardownChrome: (doc: Document) => void;
}

export interface PlatformChangedEventDetail {
    readonly platform: UiPlatform;
    readonly prev: UiPlatform | null;
    readonly capabilities: PlatformShellCapabilities;
}

const SHELL_CACHE = new Map<UiPlatform, PlatformShellAdapter>();
const INFLIGHT_SHELLS = new Map<UiPlatform, Promise<PlatformShellAdapter>>();
let _activeShell: PlatformShellAdapter | null = null;
let _swapSeq = 0;

function isProdBuild(): boolean {
    return typeof __TP_PROD_BUILD__ !== 'undefined' && Boolean(__TP_PROD_BUILD__);
}

function getCacheQuery(doc: Document | null): string {
    if (!doc) return '';
    const mainLink = doc.querySelector<HTMLLinkElement>('link[href*="index.min.css"], link[href*="bundle.min.js"]');
    const href = mainLink?.getAttribute('href') || '';
    const idx = href.indexOf('?');
    return idx >= 0 ? href.slice(idx) : '';
}

export function getPlatformStylesheetHref(
    platform: UiPlatform,
    isProd = isProdBuild(),
    cacheQuery = ''
): string {
    if (isProd) return `./platform-${platform}.min.css${cacheQuery}`;
    return `./app/platform/ui-${platform}/${platform}-shell.css`;
}

export function getLoadedPlatformShell(platform?: UiPlatform): PlatformShellAdapter | null {
    if (platform) return SHELL_CACHE.get(platform) ?? null;
    return _activeShell;
}

export function loadPlatformShellChunk(platform: UiPlatform): Promise<PlatformShellAdapter> {
    const cached = SHELL_CACHE.get(platform);
    if (cached) return Promise.resolve(cached);
    const pending = INFLIGHT_SHELLS.get(platform);
    if (pending) return pending;

    const loader = (async () => {
        let adapter: PlatformShellAdapter;
        if (platform === 'tablet') {
            const mod = await importWithChunkRecovery('tablet.shell', () => import('./ui-tablet/tablet.shell'));
            adapter = mod.createTabletShellAdapter();
        } else if (platform === 'mobile') {
            const mod = await importWithChunkRecovery('mobile.shell', () => import('./ui-mobile/mobile.shell'));
            adapter = mod.createMobileShellAdapter();
        } else {
            const mod = await importWithChunkRecovery('desktop.shell', () => import('./ui-desktop/desktop.shell'));
            adapter = mod.createDesktopShellAdapter();
        }
        SHELL_CACHE.set(platform, adapter);
        return adapter;
    })().finally(() => {
        INFLIGHT_SHELLS.delete(platform);
    });

    INFLIGHT_SHELLS.set(platform, loader);
    return loader;
}

export function ensurePlatformStylesheet(
    platform: UiPlatform,
    doc: Document | null = typeof document !== 'undefined' ? document : null
): Promise<void> {
    if (!doc || !doc.head) return Promise.resolve();
    const allLinks = doc.querySelectorAll<HTMLLinkElement>('link[data-platform-css]');
    let targetLink: HTMLLinkElement | null = null;
    allLinks.forEach(linkEl => {
        const isMatch = linkEl.dataset.platformCss === platform;
        linkEl.disabled = !isMatch;
        if (isMatch) targetLink = linkEl;
    });
    if (targetLink) return Promise.resolve();

    const href = getPlatformStylesheetHref(platform, isProdBuild(), getCacheQuery(doc));
    return new Promise<void>(resolve => {
        const linkEl = doc.createElement('link');
        linkEl.id = `tp-platform-css-${platform}`;
        linkEl.rel = 'stylesheet';
        linkEl.dataset.platformCss = platform;
        linkEl.href = href;
        const finish = () => resolve();
        linkEl.onload = finish;
        linkEl.onerror = finish;
        doc.head.appendChild(linkEl);
        if (typeof window === 'undefined' || !('onload' in linkEl)) resolve();
    });
}

export async function activateUiPlatform(
    platform: UiPlatform,
    doc: Document | null = typeof document !== 'undefined' ? document : null,
    win: Window | null = typeof window !== 'undefined' ? window : null
): Promise<PlatformShellAdapter> {
    const seq = ++_swapSeq;
    const prevPlatform = _activeShell?.platform ?? null;
    if (doc?.documentElement) {
        doc.documentElement.dataset.platform = platform;
    }

    const [adapter] = await Promise.all([
        loadPlatformShellChunk(platform),
        ensurePlatformStylesheet(platform, doc)
    ]);

    if (seq !== _swapSeq) return adapter;
    if (_activeShell && _activeShell.platform !== platform && doc) {
        _activeShell.teardownChrome(doc);
    }
    _activeShell = adapter;
    if (doc) adapter.applyChrome(doc);

    if (prevPlatform !== null && prevPlatform !== platform && win && typeof win.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
        const detail: PlatformChangedEventDetail = {
            platform,
            prev: prevPlatform,
            capabilities: adapter.capabilities
        };
        win.dispatchEvent(new CustomEvent<PlatformChangedEventDetail>(PLATFORM_CHANGE_EVENT, { detail }));
    }
    return adapter;
}

export function startPlatformRuntime(
    doc: Document | null = typeof document !== 'undefined' ? document : null,
    win: Window | null = typeof window !== 'undefined' ? window : null
): { platform: UiPlatform; ready: Promise<PlatformShellAdapter>; dispose: () => void } {
    const initialPlatform = detectUiPlatform(win);
    if (doc?.documentElement) {
        doc.documentElement.dataset.platform = initialPlatform;
    }
    const ready = activateUiPlatform(initialPlatform, doc, win);
    const dispose = watchUiPlatformChanges(nextPlatform => {
        void activateUiPlatform(nextPlatform, doc, win);
    }, win);
    return { platform: initialPlatform, ready, dispose };
}

export function resetPlatformLoaderState(): void {
    SHELL_CACHE.clear();
    INFLIGHT_SHELLS.clear();
    _activeShell = null;
    _swapSeq = 0;
}
