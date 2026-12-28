export type UiPlatform = 'desktop' | 'tablet' | 'mobile';

export interface PlatformMediaQueryLike {
    readonly matches: boolean;
    addEventListener?: (type: 'change', listener: () => void) => void;
    removeEventListener?: (type: 'change', listener: () => void) => void;
    addListener?: (listener: () => void) => void;
    removeListener?: (listener: () => void) => void;
}

export interface PlatformEnvSnapshot {
    readonly innerWidth?: number;
    readonly innerHeight?: number;
    readonly location?: { readonly search?: string };
    readonly navigator?: {
        readonly userAgent?: string;
        readonly maxTouchPoints?: number;
    };
    readonly matchMedia?: (query: string) => PlatformMediaQueryLike;
    readonly addEventListener?: (type: 'resize', listener: () => void, opts?: AddEventListenerOptions | boolean) => void;
    readonly removeEventListener?: (type: 'resize', listener: () => void) => void;
    readonly setTimeout?: typeof setTimeout;
    readonly clearTimeout?: typeof clearTimeout;
}

export const TABLET_MIN_WIDTH = 744;
export const DESKTOP_MIN_WIDTH = 1200;
export const MOBILE_SHORT_SIDE_MAX = 600;
export const PLATFORM_SWAP_DEBOUNCE_MS = 120;

const PHONE_UA_RE = /iPhone|iPod|Android.*Mobile|Windows Phone|Opera Mini/i;
const IPAD_UA_RE = /iPad/i;
const MAC_UA_RE = /Macintosh/i;
const ANDROID_UA_RE = /Android/i;
const MOBILE_TOKEN_RE = /Mobile/i;

export function isValidUiPlatform(value: unknown): value is UiPlatform {
    return value === 'desktop' || value === 'tablet' || value === 'mobile';
}

export function parsePlatformQueryOverride(search: string): UiPlatform | null {
    const raw = String(search || '').trim();
    if (!raw) return null;
    const params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw);
    const candidate = (params.get('platform') || params.get('ui') || '').trim().toLowerCase();
    return isValidUiPlatform(candidate) ? candidate : null;
}

export function isPhoneHardware(userAgent: string): boolean {
    return PHONE_UA_RE.test(String(userAgent || ''));
}

export function isTabletHardware(userAgent: string, maxTouchPoints = 0): boolean {
    const ua = String(userAgent || '');
    if (IPAD_UA_RE.test(ua)) return true;
    if (MAC_UA_RE.test(ua) && Number(maxTouchPoints || 0) > 1) return true;
    return ANDROID_UA_RE.test(ua) && !MOBILE_TOKEN_RE.test(ua);
}

function queryMatches(win: PlatformEnvSnapshot, query: string): boolean {
    if (typeof win.matchMedia !== 'function') return false;
    try {
        return Boolean(win.matchMedia(query)?.matches);
    } catch {
        return false;
    }
}

export function detectUiPlatform(
    win: PlatformEnvSnapshot | Window | null = typeof window !== 'undefined' ? window : null
): UiPlatform {
    if (!win) return 'desktop';
    const env = win as PlatformEnvSnapshot;
    const override = parsePlatformQueryOverride(env.location?.search || '');
    if (override) return override;

    const ua = String(env.navigator?.userAgent || '');
    const maxTouchPoints = Number(env.navigator?.maxTouchPoints || 0);
    if (isTabletHardware(ua, maxTouchPoints)) return 'tablet';
    if (isPhoneHardware(ua)) return 'mobile';

    const width = Number(env.innerWidth);
    const height = Number(env.innerHeight);
    const safeWidth = Number.isFinite(width) && width > 0 ? width : DESKTOP_MIN_WIDTH;
    const safeHeight = Number.isFinite(height) && height > 0 ? height : 900;

    if (safeWidth < TABLET_MIN_WIDTH) return 'mobile';
    const isCoarsePointer = queryMatches(env, '(pointer: coarse)') && !queryMatches(env, '(pointer: fine)');
    if (isCoarsePointer && Math.min(safeWidth, safeHeight) < MOBILE_SHORT_SIDE_MAX) {
        return 'mobile';
    }
    if (safeWidth < DESKTOP_MIN_WIDTH) return 'tablet';
    return 'desktop';
}

export function getActiveUiPlatform(
    doc: Document | null = typeof document !== 'undefined' ? document : null,
    win: PlatformEnvSnapshot | Window | null = typeof window !== 'undefined' ? window : null
): UiPlatform {
    const attr = doc?.documentElement?.dataset?.platform;
    if (isValidUiPlatform(attr)) return attr;
    return detectUiPlatform(win);
}

export function shouldWatchPlatformResize(
    win: PlatformEnvSnapshot | Window | null = typeof window !== 'undefined' ? window : null
): boolean {
    if (!win) return false;
    const env = win as PlatformEnvSnapshot;
    if (parsePlatformQueryOverride(env.location?.search || '')) return false;
    const ua = String(env.navigator?.userAgent || '');
    const maxTouchPoints = Number(env.navigator?.maxTouchPoints || 0);
    if (isPhoneHardware(ua) || isTabletHardware(ua, maxTouchPoints)) return false;
    return true;
}

export function watchUiPlatformChanges(
    onChange: (next: UiPlatform, prev: UiPlatform) => void,
    win: PlatformEnvSnapshot | Window | null = typeof window !== 'undefined' ? window : null,
    debounceMs = PLATFORM_SWAP_DEBOUNCE_MS
): () => void {
    if (!win || !shouldWatchPlatformResize(win)) return () => undefined;
    const env = win as PlatformEnvSnapshot;
    const scheduleTimer = env.setTimeout ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
    const cancelTimer = env.clearTimeout ?? ((id: ReturnType<typeof setTimeout>) => clearTimeout(id));
    let activePlatform = detectUiPlatform(env);
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const evaluate = () => {
        timerId = null;
        const nextPlatform = detectUiPlatform(env);
        if (nextPlatform === activePlatform) return;
        const prevPlatform = activePlatform;
        activePlatform = nextPlatform;
        onChange(nextPlatform, prevPlatform);
    };

    const scheduleEvaluation = () => {
        if (timerId !== null) cancelTimer(timerId);
        timerId = scheduleTimer(evaluate, Math.max(0, debounceMs));
    };

    const mediaQueries: PlatformMediaQueryLike[] = [];
    if (typeof env.matchMedia === 'function') {
        for (const query of [`(min-width: ${DESKTOP_MIN_WIDTH}px)`, `(max-width: ${TABLET_MIN_WIDTH - 1}px)`]) {
            const mql = env.matchMedia(query);
            if (!mql) continue;
            if (typeof mql.addEventListener === 'function') {
                mql.addEventListener('change', scheduleEvaluation);
            } else if (typeof mql.addListener === 'function') {
                mql.addListener(scheduleEvaluation);
            }
            mediaQueries.push(mql);
        }
    }
    env.addEventListener?.('resize', scheduleEvaluation, { passive: true });

    return () => {
        if (timerId !== null) {
            cancelTimer(timerId);
            timerId = null;
        }
        for (const mql of mediaQueries) {
            if (typeof mql.removeEventListener === 'function') {
                mql.removeEventListener('change', scheduleEvaluation);
            } else if (typeof mql.removeListener === 'function') {
                mql.removeListener(scheduleEvaluation);
            }
        }
        env.removeEventListener?.('resize', scheduleEvaluation);
    };
}
