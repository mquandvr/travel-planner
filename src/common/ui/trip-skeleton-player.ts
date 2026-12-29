import { BaseElement, defineElement, escapeHtml } from '../../core';

export interface SkeletonKeyframe { t: number; s: number[]; }
export interface LottieSkeletonLayer {
    nm?: string;
    ks?: {
        o?: { a?: number; k?: number | SkeletonKeyframe[] };
        p?: { a?: number; k?: number[] | SkeletonKeyframe[] };
        r?: { a?: number; k?: number };
    };
}
export interface LottieSkeletonAsset { fr?: number; ip?: number; op?: number; w?: number; h?: number; layers?: LottieSkeletonLayer[]; }
export interface SkeletonTimingSpec {
    durationMs: number;
    aspectW: number;
    aspectH: number;
    minOpacity: number;
    maxOpacity: number;
    sweepAngleDeg: number;
    emblemMinOpacity: number;
    emblemMaxOpacity: number;
}
export type SkeletonVariant = 'stage' | 'thumb' | 'image' | 'media-thumb';

export const OFFLINE_SKELETON_LOTTIE_PATH = './assets/skeleton/skeleton-loading.lottie.json';

export const DEFAULT_SKELETON_LOTTIE: LottieSkeletonAsset = {
    fr: 60, ip: 0, op: 96, w: 320, h: 200,
    layers: [
        { nm: 'media-emblem', ks: { o: { a: 1, k: [{ t: 0, s: [42] }, { t: 48, s: [78] }, { t: 96, s: [42] }] } } },
        { nm: 'shimmer-sweep', ks: { r: { a: 0, k: 24 }, o: { a: 1, k: [{ t: 0, s: [45] }, { t: 48, s: [92] }, { t: 96, s: [45] }] } } }
    ]
};

function extractOpacityRange(layer: LottieSkeletonLayer | undefined, fallbackMin: number, fallbackMax: number): [number, number] {
    const kfs = Array.isArray(layer?.ks?.o?.k) ? (layer.ks.o.k as SkeletonKeyframe[]) : [];
    const vals = kfs.map(kf => Number(kf?.s?.[0])).filter(n => Number.isFinite(n) && n >= 0 && n <= 100);
    return vals.length > 0 ? [Math.min(...vals) / 100, Math.max(...vals) / 100] : [fallbackMin, fallbackMax];
}

export function parseLottieSkeletonTiming(asset?: LottieSkeletonAsset | null): SkeletonTimingSpec {
    const src = asset && typeof asset === 'object' ? asset : DEFAULT_SKELETON_LOTTIE;
    const fr = Number(src.fr) > 0 ? Number(src.fr) : 60;
    const ip = Number.isFinite(Number(src.ip)) ? Number(src.ip) : 0;
    const op = Number(src.op) > ip ? Number(src.op) : ip + 96;
    const durationMs = Math.max(600, Math.min(3200, Math.round(((op - ip) / fr) * 1000)));
    const aspectW = Number(src.w) > 0 ? Number(src.w) : 320;
    const aspectH = Number(src.h) > 0 ? Number(src.h) : 200;
    const layers = Array.isArray(src.layers) ? src.layers : [];
    const sweepLayer = layers.find(l => l?.nm === 'shimmer-sweep');
    const emblemLayer = layers.find(l => l?.nm === 'media-emblem');
    const [minOpacity, maxOpacity] = extractOpacityRange(sweepLayer, 0.45, 0.92);
    const [emblemMinOpacity, emblemMaxOpacity] = extractOpacityRange(emblemLayer, 0.42, 0.78);
    const rawAngle = Number(sweepLayer?.ks?.r?.k);
    const sweepAngleDeg = Number.isFinite(rawAngle) ? Math.max(-45, Math.min(45, rawAngle)) : 24;
    return { durationMs, aspectW, aspectH, minOpacity, maxOpacity, sweepAngleDeg, emblemMinOpacity, emblemMaxOpacity };
}

function normalizeSkeletonVariant(raw?: string | null): 'stage' | 'thumb' {
    return raw === 'thumb' || raw === 'media-thumb' ? 'thumb' : 'stage';
}

export function renderTripSkeletonPlayer(opts: { aspect?: string; variant?: SkeletonVariant; label?: string; isHidden?: boolean } = {}): string {
    const aspect = opts.aspect || '16/10';
    const variant = normalizeSkeletonVariant(opts.variant);
    const hiddenAttr = opts.isHidden ? ' hidden' : '';
    return `<trip-skeleton-player class="tp-skel-player is-${variant}" aspect="${escapeHtml(aspect)}" variant="${variant}" role="presentation" aria-hidden="true"${hiddenAttr}></trip-skeleton-player>`;
}

export function setHostSkeletonVisible(host: HTMLElement | null, isVisible: boolean, variant: SkeletonVariant = 'stage'): void {
    if (!host) return;
    const normVariant = normalizeSkeletonVariant(variant);
    let el = host.querySelector?.<HTMLElement>('trip-skeleton-player') ?? null;
    if (isVisible) {
        if (!el && typeof document !== 'undefined' && typeof document.createElement === 'function') {
            el = document.createElement('trip-skeleton-player');
            el.className = `tp-skel-player is-${normVariant}`;
            el.setAttribute('variant', normVariant);
            el.setAttribute('role', 'presentation');
            el.setAttribute('aria-hidden', 'true');
            host.appendChild?.(el);
        }
        if (el) el.hidden = false;
    } else if (el) {
        el.hidden = true;
    }
}

let _cachedSpec: SkeletonTimingSpec | null = null;
let _assetLoadPromise: Promise<SkeletonTimingSpec> | null = null;

export async function loadOfflineSkeletonTiming(fetchFn?: typeof fetch): Promise<SkeletonTimingSpec> {
    if (_cachedSpec) return _cachedSpec;
    const fn = fetchFn ?? (typeof fetch === 'function' ? fetch : null);
    if (!fn) {
        _cachedSpec = parseLottieSkeletonTiming(DEFAULT_SKELETON_LOTTIE);
        return _cachedSpec;
    }
    if (!_assetLoadPromise || fetchFn) {
        _assetLoadPromise = fn(OFFLINE_SKELETON_LOTTIE_PATH)
            .then(async res => (res?.ok ? parseLottieSkeletonTiming(await res.json() as LottieSkeletonAsset) : parseLottieSkeletonTiming(DEFAULT_SKELETON_LOTTIE)))
            .catch(() => parseLottieSkeletonTiming(DEFAULT_SKELETON_LOTTIE))
            .then(spec => { _cachedSpec = spec; return spec; });
    }
    return _assetLoadPromise;
}

export function resetSkeletonTimingCache(): void {
    _cachedSpec = null;
    _assetLoadPromise = null;
}

const EMBLEM_SVG_MARKUP = '<svg class="tp-skel-svg" viewBox="0 0 64 64" preserveAspectRatio="xMidYMid meet" aria-hidden="true">'
    + '<g class="tp-skel-emblem" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'
    + '<rect class="tp-skel-frame" x="9" y="13" width="46" height="38" rx="8" stroke-width="2.2"/>'
    + '<circle class="tp-skel-sun" cx="23" cy="26" r="3.8" fill="currentColor" stroke="none"/>'
    + '<path class="tp-skel-mountain" d="M14 45l11.5-13.5a2 2 0 0 1 3.1 0L37 42l5.2-5.8a2 2 0 0 1 3 0L50 45" stroke-width="2.2"/>'
    + '</g></svg>';

export class TripSkeletonPlayerElement extends BaseElement {
    static readonly observedAttributes = ['aspect', 'variant'];
    private _motionQuery: MediaQueryList | null = null;
    private _onMotionChange: ((ev: MediaQueryListEvent) => void) | null = null;

    protected override onMount(): void {
        this.bindReducedMotion();
        this.renderSkeleton(_cachedSpec || parseLottieSkeletonTiming(DEFAULT_SKELETON_LOTTIE));
        void loadOfflineSkeletonTiming().then(spec => {
            if (this.isMounted) this.applyTiming(spec);
        });
    }

    protected override onUnmount(): void {
        if (this._motionQuery && this._onMotionChange) {
            this._motionQuery.removeEventListener?.('change', this._onMotionChange);
        }
        this._motionQuery = null;
        this._onMotionChange = null;
    }

    attributeChangedCallback(): void {
        if (this.isMounted) this.renderSkeleton(_cachedSpec || parseLottieSkeletonTiming(DEFAULT_SKELETON_LOTTIE));
    }

    private bindReducedMotion(): void {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        this._motionQuery = mq;
        this.classList?.toggle?.('is-reduced-motion', Boolean(mq.matches));
        this._onMotionChange = (ev: MediaQueryListEvent) => {
            this.classList?.toggle?.('is-reduced-motion', Boolean(ev.matches));
        };
        mq.addEventListener?.('change', this._onMotionChange);
    }

    private applyTiming(spec: SkeletonTimingSpec): void {
        this.style?.setProperty?.('--tp-skel-dur', `${spec.durationMs}ms`);
        this.style?.setProperty?.('--tp-skel-op-min', String(spec.minOpacity));
        this.style?.setProperty?.('--tp-skel-op-max', String(spec.maxOpacity));
        this.style?.setProperty?.('--tp-skel-angle', `${spec.sweepAngleDeg}deg`);
        this.style?.setProperty?.('--tp-skel-emblem-min', String(spec.emblemMinOpacity));
        this.style?.setProperty?.('--tp-skel-emblem-max', String(spec.emblemMaxOpacity));
    }

    private renderSkeleton(spec: SkeletonTimingSpec): void {
        this.applyTiming(spec);
        const variant = normalizeSkeletonVariant(this.getAttribute('variant'));
        const aspect = this.getAttribute('aspect') || `${spec.aspectW}/${spec.aspectH}`;
        this.style?.setProperty?.('--tp-skel-aspect', aspect);
        this.classList?.toggle?.('is-thumb', variant === 'thumb');
        this.classList?.toggle?.('is-stage', variant !== 'thumb');
        this.innerHTML = `<span class="tp-skel-surface" aria-hidden="true">${EMBLEM_SVG_MARKUP}<span class="tp-skel-sweep" aria-hidden="true"></span></span>`;
    }
}

export function registerTripSkeletonPlayer(): void {
    defineElement('trip-skeleton-player', TripSkeletonPlayerElement);
}
