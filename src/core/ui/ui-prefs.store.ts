import { ThemeRegistry } from '../plugins/theme.registry';

export type UiLayout = 'sidebar' | 'topbar';
export type UiDensity = 'comfortable' | 'compact';
export type UiColorScheme = 'light' | 'dark';

export interface UiPrefs {
    theme: string;
    layout: UiLayout;
    density: UiDensity;
    colorScheme: UiColorScheme;
}

const PREFS_KEY = 'tp_ui_prefs_v1';

const DEFAULT_PREFS: UiPrefs = {
    theme: 'default-theme',
    layout: 'sidebar',
    density: 'comfortable',
    colorScheme: 'light'
};

export function loadUiPrefs(storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): UiPrefs {
    if (!storage) return { ...DEFAULT_PREFS };
    try {
        const raw = storage.getItem(PREFS_KEY);
        if (!raw) return { ...DEFAULT_PREFS };
        const parsed = JSON.parse(raw) as Partial<UiPrefs>;
        return {
            theme: typeof parsed.theme === 'string' && parsed.theme ? parsed.theme : DEFAULT_PREFS.theme,
            layout: parsed.layout === 'topbar' ? 'topbar' : 'sidebar',
            density: parsed.density === 'compact' ? 'compact' : 'comfortable',
            colorScheme: parsed.colorScheme === 'dark' ? 'dark' : 'light'
        };
    } catch {
        return { ...DEFAULT_PREFS };
    }
}

export function saveUiPrefs(prefs: UiPrefs, storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): void {
    if (!storage) return;
    try {
        storage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {

    }
}

const DEFAULT_THEME_CSS = './themes/default-theme/theme.css';

function normalizeThemeCssPath(rawCss: string): string {
    const clean = String(rawCss || '').trim().replace(/^https?:\/\/[^/]+/i, '');
    if (!clean) return DEFAULT_THEME_CSS;
    if (clean.startsWith('./') || clean.startsWith('../')) return clean;
    return `./${clean.replace(/^\/+/, '')}`;
}

export function applyUiPrefsToDom(prefs: UiPrefs): void {
    const manifest = ThemeRegistry.get(prefs.theme) ?? ThemeRegistry.list()[0];
    const resolvedTheme = manifest ? manifest.id : prefs.theme;

    document.body.dataset.theme = resolvedTheme;
    document.body.dataset.layout = prefs.layout;
    document.body.dataset.density = prefs.density;
    document.body.dataset.colorScheme = prefs.colorScheme;

    const linkEl = document.getElementById('tp-theme-stylesheet') as HTMLLinkElement | null;
    if (linkEl && manifest?.css) {
        const nextHref = normalizeThemeCssPath(manifest.css);
        const curHref = (linkEl.getAttribute('href') || '').split('?')[0];
        linkEl.onerror = () => {
            if ((linkEl.getAttribute('href') || '').split('?')[0] !== DEFAULT_THEME_CSS) {
                linkEl.setAttribute('href', DEFAULT_THEME_CSS);
                document.body.dataset.theme = 'default-theme';
            }
        };
        if (curHref !== nextHref) {
            linkEl.setAttribute('href', nextHref);
        }
    }
}
