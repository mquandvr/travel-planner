import { ThemeRegistry } from '../plugins/theme.registry';

export type UiLayout = 'sidebar' | 'topbar';
export type UiColorScheme = 'light' | 'dark';
export type ImageQualityPreset = 'balanced' | 'saver' | 'hd' | 'text_only';
export type ImageTimeoutMs = 3000 | 5000 | 8000;
export type ImportProgressDefaultMode = 'expanded' | 'auto_minimize';

export interface UiPreferences {
    theme: string;
    layout: UiLayout;
    colorScheme: UiColorScheme;
    imageQuality: ImageQualityPreset;
    imageTimeoutMs: ImageTimeoutMs;
    importProgressDefault: ImportProgressDefaultMode;
}

const PREFS_KEY = 'tp_ui_prefs_v1';

const DEFAULT_PREFS: UiPreferences = {
    theme: 'default-theme',
    layout: 'topbar',
    colorScheme: 'light',
    imageQuality: 'balanced',
    imageTimeoutMs: 5000,
    importProgressDefault: 'expanded'
};

function sanitizeImageQuality(val: unknown): ImageQualityPreset {
    if (val === 'saver' || val === 'hd' || val === 'text_only' || val === 'balanced') return val;
    return DEFAULT_PREFS.imageQuality;
}

function sanitizeImageTimeout(val: unknown): ImageTimeoutMs {
    const num = Number(val);
    if (num === 3000 || num === 5000 || num === 8000) return num;
    return DEFAULT_PREFS.imageTimeoutMs;
}

function sanitizeImportProgressDefault(val: unknown): ImportProgressDefaultMode {
    return val === 'auto_minimize' ? 'auto_minimize' : DEFAULT_PREFS.importProgressDefault;
}

export function loadUiPreferences(storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): UiPreferences {
    if (!storage) return { ...DEFAULT_PREFS };
    try {
        const raw = storage.getItem(PREFS_KEY);
        if (!raw) return { ...DEFAULT_PREFS };
        const parsed = JSON.parse(raw) as Partial<UiPreferences>;
        return {
            theme: typeof parsed.theme === 'string' && parsed.theme ? parsed.theme : DEFAULT_PREFS.theme,
            layout: parsed.layout === 'sidebar' ? 'sidebar' : 'topbar',
            colorScheme: parsed.colorScheme === 'dark' ? 'dark' : 'light',
            imageQuality: sanitizeImageQuality(parsed.imageQuality),
            imageTimeoutMs: sanitizeImageTimeout(parsed.imageTimeoutMs),
            importProgressDefault: sanitizeImportProgressDefault(parsed.importProgressDefault)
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

    document.documentElement.dataset.theme = prefs.colorScheme;
    document.documentElement.dataset.colorScheme = prefs.colorScheme;
    document.documentElement.dataset.layout = prefs.layout;
    document.body.dataset.theme = resolvedTheme;
    document.body.dataset.layout = prefs.layout;
    document.body.dataset.colorScheme = prefs.colorScheme;
    document.body.dataset.imageQuality = prefs.imageQuality;

    const linkEl = document.getElementById('tp-theme-stylesheet') as HTMLLinkElement | null;
    if (linkEl && manifest?.css) {
        const nextHref = normalizeThemeCssPath(manifest.css);
        const curHref = (linkEl.getAttribute('href') || '').split('?')[0];
        if (linkEl.dataset.defaultInlined === '1' && resolvedTheme === 'default-theme') {
            if (linkEl.hasAttribute('href')) linkEl.removeAttribute('href');
            return;
        }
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
