import { ThemeRegistry } from '../plugins/theme.registry';

export type UiLayout = 'sidebar' | 'topbar';
export type UiColorScheme = 'light' | 'dark';

export interface UiPreferences {
    theme: string;
    layout: UiLayout;
    colorScheme: UiColorScheme;
}

const PREFS_KEY = 'tp_ui_prefs_v1';

const DEFAULT_PREFS: UiPreferences = {
    theme: 'default-theme',
    layout: 'topbar',
    colorScheme: 'light'
};

export function loadUiPreferences(storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): UiPreferences {
    if (!storage) return { ...DEFAULT_PREFS };
    try {
        const raw = storage.getItem(PREFS_KEY);
        if (!raw) return { ...DEFAULT_PREFS };
        const parsed = JSON.parse(raw) as Partial<UiPreferences>;
        return {
            theme: typeof parsed.theme === 'string' && parsed.theme ? parsed.theme : DEFAULT_PREFS.theme,
            layout: parsed.layout === 'sidebar' ? 'sidebar' : 'topbar',
            colorScheme: parsed.colorScheme === 'dark' ? 'dark' : 'light'
        };
    } catch {
        return { ...DEFAULT_PREFS };
    }
}

export function saveUiPreferences(prefs: UiPreferences, storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): void {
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

export function applyUiPreferencesToDom(prefs: UiPreferences): void {
    const manifest = ThemeRegistry.get(prefs.theme) ?? ThemeRegistry.list()[0];
    const resolvedTheme = manifest ? manifest.id : prefs.theme;

    document.body.dataset.theme = resolvedTheme;
    document.body.dataset.layout = prefs.layout;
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
