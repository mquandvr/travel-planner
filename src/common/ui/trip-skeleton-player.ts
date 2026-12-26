import { BaseElement, defineElement, escapeHtml } from '../../core';

export interface SkeletonKeyframe { t: number; s: number[]; }
export interface LottieSkeletonLayer { nm?: string; ks?: { o?: { a?: number; k?: number | SkeletonKeyframe[] }; p?: { a?: number; k?: number[] | SkeletonKeyframe[] } }; }
export interface LottieSkeletonAsset { fr?: number; ip?: number; op?: number; w?: number; h?: number; layers?: LottieSkeletonLayer[]; }
export interface SkeletonTimingSpec { durationMs: number; aspectW: number; aspectH: number; minOpacity: number; maxOpacity: number; }

export const OFFLINE_SKELETON_LOTTIE_PATH = './assets/skeleton/skeleton-loading.lottie.json';

export const DEFAULT_SKELETON_LOTTIE: LottieSkeletonAsset = {
    fr: 60, ip: 0, op: 84, w: 320, h: 180,
    layers: [{ nm: 'shimmer-sweep', ks: { o: { a: 1, k: [{ t: 0, s: [35] }, { t: 42, s: [80] }, { t: 84, s: [35] }] } } }]
};

export function parseLottieSkeletonTiming(asset?: LottieSkeletonAsset | null): SkeletonTimingSpec {
    const src = asset && typeof asset === 'object' ? asset : DEFAULT_SKELETON_LOTTIE;
    const fr = Number(src.fr) > 0 ? Number(src.fr) : 60;
    const ip = Number.isFinite(Number(src.ip)) ? Number(src.ip) : 0;
    const op = Number(src.op) > ip ? Number(src.op) : ip + 84;
    const durationMs = Math.max(600, Math.min(3200, Math.round(((op - ip) / fr) * 1000)));
    const aspectW = Number(src.w) > 0 ? Number(src.w) : 320;
    const aspectH = Number(src.h) > 0 ? Number(src.h) : 180;
    const sweepLayer = Array.isArray(src.layers) ? src.layers.find(l => l?.nm === 'shimmer-sweep') : undefined;
    const kfs = Array.isArray(sweepLayer?.ks?.o?.k) ? (sweepLayer.ks.o.k as SkeletonKeyframe[]) : [];
    const opacities = kfs.map(kf => Number(kf?.s?.[0])).filter(n => Number.isFinite(n) && n >= 0 && n <= 100);
    const minOpacity = opacities.length > 0 ? Math.min(...opacities) / 100 : 0.35;
    const maxOpacity = opacities.length > 0 ? Math.max(...opacities) / 100 : 0.8;
    return { durationMs, aspectW, aspectH, minOpacity, maxOpacity };
}

export function renderTripSkeletonPlayer(opts: { aspect?: string; variant?: 'stage' | 'thumb'; label?: string; isHidden?: boolean } = {}): string {
    const aspect = opts.aspect || '16/9';
    const variant = opts.variant === 'thumb' ? 'thumb' : 'stage';
    const hiddenAttr = opts.isHidden ? ' hidden' : '';
    return `<trip-skeleton-player class="tp-skel-player is-${variant}" aspect="${escapeHtml(aspect)}" variant="${variant}" role="presentation" aria-hidden="true"${hiddenAttr}></trip-skeleton-player>`;
}

export function setHostSkeletonVisible(host: HTMLElement | null, isVisible: boolean, variant: 'stage' | 'thumb' = 'stage'): void {
    if (!host) return;
    let el = host.querySelector?.<HTMLElement>('trip-skeleton-player') ?? null;
    if (isVisible) {
        if (!el && typeof document !== 'undefined' && typeof document.createElement === 'function') {
            el = document.createElement('trip-skeleton-player');
            el.className = `tp-skel-player is-${variant}`;
            el.setAttribute('variant', variant);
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

export class TripSkeletonPlayerElement extends BaseElement {
    static readonly observedAttributes = ['aspect', 'variant'];

    protected override onMount(): void {
        this.renderSkeleton(parseLottieSkeletonTiming(DEFAULT_SKELETON_LOTTIE));
        void loadOfflineSkeletonTiming().then(spec => {
            if (this.isMounted) this.applyTiming(spec);
        });
    }

    attributeChangedCallback(): void {
        if (this.isMounted) this.renderSkeleton(_cachedSpec || parseLottieSkeletonTiming(DEFAULT_SKELETON_LOTTIE));
    }

    private applyTiming(spec: SkeletonTimingSpec): void {
        this.style?.setProperty?.('--tp-skel-dur', `${spec.durationMs}ms`);
        this.style?.setProperty?.('--tp-skel-op-min', String(spec.minOpacity));
        this.style?.setProperty?.('--tp-skel-op-max', String(spec.maxOpacity));
    }

    private renderSkeleton(spec: SkeletonTimingSpec): void {
        this.applyTiming(spec);
        const variant = this.getAttribute('variant') === 'thumb' ? 'thumb' : 'stage';
        const aspect = this.getAttribute('aspect') || `${spec.aspectW}/${spec.aspectH}`;
        this.style?.setProperty?.('--tp-skel-aspect', aspect);
        this.innerHTML = variant === 'thumb'
            ? '<svg class="tp-skel-svg" viewBox="0 0 84 60" preserveAspectRatio="none" aria-hidden="true"><rect class="tp-skel-base" width="84" height="60" rx="6"/><rect class="tp-skel-sweep" x="-42" y="0" width="42" height="60"/></svg>'
            : `<svg class="tp-skel-svg" viewBox="0 0 ${spec.aspectW} ${spec.aspectH}" preserveAspectRatio="none" aria-hidden="true"><rect class="tp-skel-base" width="${spec.aspectW}" height="${spec.aspectH}" rx="8"/><rect class="tp-skel-sweep" x="-160" y="0" width="160" height="${spec.aspectH}"/><rect class="tp-skel-pill" x="14" y="${spec.aspectH - 28}" width="96" height="14" rx="7"/></svg>`;
    }
}

export function registerTripSkeletonPlayer(): void {
    defineElement('trip-skeleton-player', TripSkeletonPlayerElement);
}
