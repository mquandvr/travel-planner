import type { LangCode } from '../types/models';
import { VI_DICT } from './locales/vi';
import { EN_DICT } from './locales/en';

const DICT: Record<LangCode, Record<string, string>> = {
    vi: VI_DICT,
    en: EN_DICT
};

let _lang: LangCode = 'vi';
const _listeners = new Set<(lang: LangCode) => void>();

export function currentLang(): LangCode {
    return _lang;
}

export function onLanguageChange(fn: (lang: LangCode) => void): () => void {
    _listeners.add(fn);
    return () => { _listeners.delete(fn); };
}

export function setLanguage(lang: LangCode): void {
    _lang = lang;
    applyLanguage(lang);
    _listeners.forEach(fn => fn(lang));
}

export function t(key: string): string {
    return DICT[_lang][key] ?? DICT.vi[key] ?? key;
}

export function applyLanguage(lang: LangCode = _lang): void {
    _lang = lang;
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lang;
    document.querySelectorAll<HTMLElement>('[data-i18n]').forEach(el => {
        const key = el.dataset.i18n;
        if (key) el.textContent = t(key);
    });
    document.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach(el => {
        const key = el.dataset.i18nAria;
        if (key) el.setAttribute('aria-label', t(key));
    });
    document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-i18n-placeholder]').forEach(el => {
        const key = el.dataset.i18nPlaceholder;
        if (key) el.placeholder = t(key);
    });
}
