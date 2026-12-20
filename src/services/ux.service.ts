import { ThemeRegistry } from '../core';

export interface IntentState {
    lastPage: 'home' | 'planner' | 'timeline' | 'history';
    lastTripId?: string;
    lastDestination?: string;
    lastRoute?: string;
    updatedAt: string;
}

const INTENT_KEY = 'tp_intent_v1';
let _wakeLock: WakeLockSentinel | null = null;
let _inViewTransition = false;

export function prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function runViewTransition(updateDom: () => void): void {
    const doc = typeof document !== 'undefined'
        ? (document as Document & {
            startViewTransition?: (cb: () => void) => {
                finished?: Promise<void>;
                ready?: Promise<void>;
                updateCallbackDone?: Promise<void>;
            };
        })
        : null;
    if (_inViewTransition || !doc || typeof doc.startViewTransition !== 'function' || prefersReducedMotion()) {
        updateDom();
        return;
    }
    try {
        _inViewTransition = true;
        const vt = doc.startViewTransition(() => {
            try {
                updateDom();
            } finally {
                _inViewTransition = false;
            }
        });
        vt?.finished?.catch(() => undefined).finally(() => { _inViewTransition = false; });
        vt?.ready?.catch(() => undefined);
        vt?.updateCallbackDone?.catch(() => undefined);
    } catch {
        _inViewTransition = false;
        updateDom();
    }
}

export function hapticTap(pattern: number | number[] = 10): void {
    try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(pattern);
        }
    } catch {

    }
}

export function isWakeLockSupported(): boolean {
    return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
}

export function isWakeLockActive(): boolean {
    return Boolean(_wakeLock && !_wakeLock.released);
}

export async function toggleWakeLock(): Promise<boolean> {
    if (!isWakeLockSupported()) return false;
    if (_wakeLock && !_wakeLock.released) {
        try {
            await _wakeLock.release();
        } catch {

        }
        _wakeLock = null;
        return false;
    }
    try {
        _wakeLock = await navigator.wakeLock.request('screen');
        _wakeLock.addEventListener('release', () => {
            _wakeLock = null;
        });
        return true;
    } catch {
        _wakeLock = null;
        return false;
    }
}

export function loadIntentState(): IntentState | null {
    if (typeof localStorage === 'undefined') return null;
    try {
        const raw = localStorage.getItem(INTENT_KEY);
        if (!raw) return null;
        return JSON.parse(raw) as IntentState;
    } catch {
        return null;
    }
}

export function saveIntentState(partial: Partial<IntentState>): IntentState {
    const prev = loadIntentState();
    const next: IntentState = {
        lastPage: partial.lastPage || prev?.lastPage || 'planner',
        lastTripId: partial.lastTripId ?? prev?.lastTripId,
        lastDestination: partial.lastDestination ?? prev?.lastDestination,
        lastRoute: partial.lastRoute ?? prev?.lastRoute,
        updatedAt: new Date().toISOString()
    };
    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.setItem(INTENT_KEY, JSON.stringify(next));
        } catch {

        }
    }
    return next;
}

export function initNavigationSync(onRoute: (hash: string) => void): () => void {
    if (typeof window === 'undefined') return () => {};

    const nav = (window as Window & {
        navigation?: {
            addEventListener: (type: string, fn: (ev: { destination?: { url?: string } }) => void) => void;
            removeEventListener: (type: string, fn: (ev: { destination?: { url?: string } }) => void) => void;
        };
    }).navigation;

    if (nav && typeof nav.addEventListener === 'function') {
        const onNav = (ev: { destination?: { url?: string } }) => {
            try {
                const url = new URL(ev.destination?.url || window.location.href);
                if (url.origin === window.location.origin) {
                    onRoute(url.hash || '#home');
                }
            } catch {

            }
        };
        nav.addEventListener('navigate', onNav);
        return () => nav.removeEventListener('navigate', onNav);
    }

    const onHash = () => onRoute(window.location.hash || '#home');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
}

export function pushRouteHash(hash: string): void {
    if (typeof window === 'undefined') return;
    const normalized = hash.startsWith('#') ? hash : `#${hash}`;
    if (window.location.hash === normalized) return;
    try {
        window.history.pushState(null, '', normalized);
    } catch {
        window.location.hash = normalized;
    }
}

export function listRegisteredThemes(lang: 'vi' | 'en' = 'vi'): Array<{ id: string; label: string }> {
    return ThemeRegistry.list().map(m => ({ id: m.id, label: m.name[lang] || m.name.vi || m.id }));
}
