import { lsGetJson, lsSetJson } from '../common';
import { ThemeRegistry } from '../core';

export interface IntentState {
    lastPage: 'home' | 'planner' | 'timeline' | 'tools' | 'history';
    lastStep?: 'form' | 'result';
    lastTripId?: string;
    lastDestination?: string;
    lastRoute?: string;
    updatedAt: string;
}

const INTENT_KEY = 'tp_intent_v1';
let _wakeLock: WakeLockSentinel | null = null;
let _isInViewTransition = false;
let _isProgrammaticHashPush = false;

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
    const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isWebKitWithoutChromium = /AppleWebKit/i.test(userAgent) && !/Chrome|Chromium|Edg/i.test(userAgent);
    if (_isInViewTransition || isWebKitWithoutChromium || !doc || typeof doc.startViewTransition !== 'function' || prefersReducedMotion()) {
        updateDom();
        return;
    }
    try {
        _isInViewTransition = true;
        let hasSettled = false;
        const releaseLock = () => {
            if (hasSettled) return;
            hasSettled = true;
            _isInViewTransition = false;
        };
        const safetyTimer = setTimeout(releaseLock, 800);
        const vt = doc.startViewTransition(() => {
            updateDom();
        });
        const finish = () => {
            clearTimeout(safetyTimer);
            releaseLock();
        };
        if (vt?.finished) {
            vt.finished.then(finish, finish);
        } else {
            finish();
        }
        vt?.ready?.catch(() => undefined);
        vt?.updateCallbackDone?.catch(() => undefined);
    } catch {
        _isInViewTransition = false;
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
    return lsGetJson<IntentState | null>(INTENT_KEY, null);
}

export function saveIntentState(partial: Partial<IntentState>): IntentState {
    const prev = loadIntentState();
    const next: IntentState = {
        lastPage: partial.lastPage || prev?.lastPage || 'planner',
        lastStep: 'lastStep' in partial ? partial.lastStep : prev?.lastStep,
        lastTripId: 'lastTripId' in partial ? partial.lastTripId : prev?.lastTripId,
        lastDestination: 'lastDestination' in partial ? partial.lastDestination : prev?.lastDestination,
        lastRoute: 'lastRoute' in partial ? partial.lastRoute : prev?.lastRoute,
        updatedAt: new Date().toISOString()
    };
    lsSetJson(INTENT_KEY, next);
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
        const handleNavigate = (ev: { destination?: { url?: string } }) => {
            if (_isProgrammaticHashPush) return;
            try {
                const url = new URL(ev.destination?.url || window.location.href);
                if (url.origin === window.location.origin) {
                    onRoute(url.hash || '#home');
                }
            } catch {

            }
        };
        nav.addEventListener('navigate', handleNavigate);
        return () => nav.removeEventListener('navigate', handleNavigate);
    }

    const handleHashChange = () => {
        if (_isProgrammaticHashPush) return;
        onRoute(window.location.hash || '#home');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
}

export function pushRouteHash(hash: string): void {
    if (typeof window === 'undefined') return;
    const normalized = hash.startsWith('#') ? hash : `#${hash}`;
    if (window.location.hash === normalized) return;
    _isProgrammaticHashPush = true;
    try {
        window.history.pushState(null, '', normalized);
    } catch {
        window.location.hash = normalized;
    } finally {
        _isProgrammaticHashPush = false;
    }
}

export function listRegisteredThemes(lang: 'vi' | 'en' = 'vi'): Array<{ id: string; label: string }> {
    return ThemeRegistry.list().map(m => ({ id: m.id, label: m.name[lang] || m.name.vi || m.id }));
}
