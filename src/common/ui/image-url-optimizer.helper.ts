import type { ImageQualityPreset } from '../../core/ui/ui-preferences.store';

export type ImageDisplaySlot = 'list' | 'detail' | 'gallery';

export interface OptimizeImageUrlOptions {
    quality: ImageQualityPreset;
    slot?: ImageDisplaySlot;
    preferAvif?: boolean;
}

const EXTERNAL_HTTP_RE = /^https?:\/\//i;
const REMOVED_LOCAL_HOTEL_ASSET_RE = /(?:^|\/)assets\/hotels\//i;
const WIKIMEDIA_THUMB_WIDTH_RE = /(\/thumb\/.+\/)(\d+)px-([^/?#]+)/i;
const CLOUDINARY_UPLOAD_RE = /(\/image\/upload\/)(?:([^/]+)\/)?(.+)$/i;

export function isExternalHttpImageUrl(rawUrl: string): boolean {
    return EXTERNAL_HTTP_RE.test(String(rawUrl || '').trim());
}

export function isSameOriginHttpUrl(rawUrl: string, currentOrigin?: string): boolean {
    const clean = String(rawUrl || '').trim();
    if (!/^http:\/\//i.test(clean)) return false;
    const origin = (currentOrigin ?? (typeof location !== 'undefined' ? location.origin : '')).replace(/\/+$/, '');
    if (!origin) return false;
    return clean.toLowerCase().startsWith(`${origin.toLowerCase()}/`) || clean.toLowerCase() === origin.toLowerCase();
}

export function sanitizeCspSafeImageUrl(rawUrl: string, currentOrigin?: string): string {
    const clean = String(rawUrl || '').trim();
    if (!clean || REMOVED_LOCAL_HOTEL_ASSET_RE.test(clean)) return '';
    if (/^(?:data:image\/|blob:|https:\/\/)/i.test(clean)) return clean;
    if (/^(?:\.\/|\/)/.test(clean)) return clean;
    if (/^http:\/\//i.test(clean)) return isSameOriginHttpUrl(clean, currentOrigin) ? clean : '';
    return '';
}

export function resolveImageTargetWidth(quality: ImageQualityPreset, slot: ImageDisplaySlot = 'list'): number {
    if (quality === 'text_only') return 0;
    if (quality === 'saver') return slot === 'list' ? 320 : 400;
    if (quality === 'hd') return slot === 'list' ? 640 : 1024;
    return slot === 'list' ? 320 : 640;
}

export function resolvePreferredWikiThumbWidth(quality: ImageQualityPreset): number {
    if (quality === 'text_only') return 0;
    if (quality === 'saver') return 330;
    if (quality === 'hd') return 960;
    return 500;
}

const WIKIMEDIA_VALID_STEPS = [20, 40, 60, 120, 250, 330, 500, 960, 1280] as const;

function snapWikimediaStepWidth(targetWidth: number): number {
    for (let i = 0; i < WIKIMEDIA_VALID_STEPS.length - 1; i++) {
        if (WIKIMEDIA_VALID_STEPS[i] >= targetWidth) return WIKIMEDIA_VALID_STEPS[i];
    }
    return 1280;
}

function rewriteWikimediaUrl(parsed: URL, targetWidth: number): string {
    if (parsed.hostname.toLowerCase() === 'thumb.wikimedia.org') {
        parsed.hostname = 'upload.wikimedia.org';
    }
    const safeWikiWidth = snapWikimediaStepWidth(targetWidth);
    if (parsed.pathname.includes('/thumb/') && WIKIMEDIA_THUMB_WIDTH_RE.test(parsed.pathname)) {
        // Snap Wikimedia thumbnail widths to official Wikimedia CDN step buckets (250/330/500/960/1280px) to avoid HTTP 400.
        parsed.pathname = parsed.pathname.replace(WIKIMEDIA_THUMB_WIDTH_RE, `$1${safeWikiWidth}px-$3`);
        parsed.search = '';
        return parsed.toString();
    }
    if (parsed.searchParams.has('iiurlwidth')) {
        parsed.searchParams.set('iiurlwidth', String(safeWikiWidth));
    }
    if (parsed.searchParams.has('pithumbsize')) {
        parsed.searchParams.set('pithumbsize', String(safeWikiWidth));
    }
    return parsed.toString();
}

function rewriteCdnProxyUrl(parsed: URL, targetWidth: number, format: 'webp' | 'avif'): string | null {
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;

    if (host.includes('images.unsplash.com') || host.endsWith('.imgix.net')) {
        parsed.searchParams.set('w', String(targetWidth));
        parsed.searchParams.set('fm', format);
        parsed.searchParams.set('q', format === 'avif' ? '65' : '78');
        if (!parsed.searchParams.has('auto')) parsed.searchParams.set('auto', 'format');
        return parsed.toString();
    }

    if (host === 'wsrv.nl' || host === 'images.weserv.nl') {
        parsed.searchParams.set('w', String(targetWidth));
        parsed.searchParams.set('output', format);
        parsed.searchParams.set('q', format === 'avif' ? '68' : '78');
        return parsed.toString();
    }

    if (host === 'res.cloudinary.com' && CLOUDINARY_UPLOAD_RE.test(path)) {
        parsed.pathname = path.replace(CLOUDINARY_UPLOAD_RE, (_m, prefix: string, existing: string | undefined, rest: string) => {
            const hasTransform = Boolean(existing && (existing.includes('_') || existing.includes(',')));
            if (hasTransform && existing) {
                const kept = existing
                    .split(',')
                    .filter(part => !/^f_|^q_|^w_/.test(part.trim()));
                return `${prefix}${[...kept, `f_${format}`, 'q_auto', `w_${targetWidth}`].join(',')}/${rest}`;
            }
            return `${prefix}f_${format},q_auto,w_${targetWidth}/${existing ? `${existing}/` : ''}${rest}`;
        });
        return parsed.toString();
    }

    if (path.includes('/cdn-cgi/image/')) {
        parsed.pathname = path.replace(/(\/cdn-cgi\/image\/)([^/]+)(\/.+)$/i, (_m, pre: string, opts: string, tail: string) => {
            const kept = opts.split(',').filter(part => !/^(width|format|quality)=/.test(part.trim()));
            return `${pre}${[...kept, `width=${targetWidth}`, `format=${format}`, `quality=${format === 'avif' ? 68 : 78}`].join(',')}${tail}`;
        });
        return parsed.toString();
    }

    if (parsed.searchParams.has('iiurlwidth') || parsed.searchParams.has('pithumbsize')) {
        return rewriteWikimediaUrl(parsed, targetWidth);
    }

    return null;
}

export function buildLqipImageUrl(rawUrl: string, width = 56): string | null {
    const clean = String(rawUrl || '').trim();
    if (!clean || !isExternalHttpImageUrl(clean)) return null;
    const safeWidth = Math.max(32, Math.min(80, Math.round(width)));

    let parsed: URL;
    try {
        parsed = new URL(clean);
    } catch {
        return null;
    }

    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;

    if (host.includes('wikimedia.org') || host.includes('wikipedia.org')) {
        if (host === 'thumb.wikimedia.org') parsed.hostname = 'upload.wikimedia.org';
        const lqipWikiWidth = snapWikimediaStepWidth(safeWidth);
        if (path.includes('/thumb/') && WIKIMEDIA_THUMB_WIDTH_RE.test(path)) {
            parsed.pathname = path.replace(WIKIMEDIA_THUMB_WIDTH_RE, `$1${lqipWikiWidth}px-$3`);
            parsed.search = '';
            return parsed.toString();
        }
        if (parsed.searchParams.has('iiurlwidth') || parsed.searchParams.has('pithumbsize')) {
            return rewriteWikimediaUrl(parsed, lqipWikiWidth);
        }
        return null;
    }

    if (host.includes('images.unsplash.com') || host.endsWith('.imgix.net')) {
        parsed.searchParams.set('w', String(safeWidth));
        parsed.searchParams.set('fm', 'webp');
        parsed.searchParams.set('q', '30');
        parsed.searchParams.set('auto', 'format');
        return parsed.toString();
    }

    if (host === 'wsrv.nl' || host === 'images.weserv.nl') {
        parsed.searchParams.set('w', String(safeWidth));
        parsed.searchParams.set('output', 'webp');
        parsed.searchParams.set('q', '30');
        return parsed.toString();
    }

    if (host === 'res.cloudinary.com' && CLOUDINARY_UPLOAD_RE.test(path)) {
        parsed.pathname = path.replace(CLOUDINARY_UPLOAD_RE, (_m, prefix: string, existing: string | undefined, rest: string) => {
            const hasTransform = Boolean(existing && (existing.includes('_') || existing.includes(',')));
            if (hasTransform && existing) {
                const kept = existing.split(',').filter(part => !/^f_|^q_|^w_/.test(part.trim()));
                return `${prefix}${[...kept, 'f_webp', 'q_20', `w_${safeWidth}`].join(',')}/${rest}`;
            }
            return `${prefix}f_webp,q_20,w_${safeWidth}/${existing ? `${existing}/` : ''}${rest}`;
        });
        return parsed.toString();
    }

    if (path.includes('/cdn-cgi/image/')) {
        parsed.pathname = path.replace(/(\/cdn-cgi\/image\/)([^/]+)(\/.+)$/i, (_m, pre: string, opts: string, tail: string) => {
            const kept = opts.split(',').filter(part => !/^(width|format|quality)=/.test(part.trim()));
            return `${pre}${[...kept, `width=${safeWidth}`, 'format=webp', 'quality=30'].join(',')}${tail}`;
        });
        return parsed.toString();
    }

    return null;
}

export function optimizeWebImageUrl(rawUrl: string, opts: OptimizeImageUrlOptions): string {
    const clean = String(rawUrl || '').trim();
    if (!clean) return '';
    if (!isExternalHttpImageUrl(clean)) return clean;
    if (opts.quality === 'text_only') return '';

    const targetWidth = resolveImageTargetWidth(opts.quality, opts.slot ?? 'list');
    const format: 'webp' | 'avif' = opts.preferAvif && opts.quality === 'saver' ? 'avif' : 'webp';

    let parsed: URL;
    try {
        parsed = new URL(clean);
    } catch {
        return clean;
    }

    const host = parsed.hostname.toLowerCase();
    if (host.includes('wikimedia.org') || host.includes('wikipedia.org')) {
        return rewriteWikimediaUrl(parsed, targetWidth);
    }

    const cdnRewritten = rewriteCdnProxyUrl(parsed, targetWidth, format);
    if (cdnRewritten) return cdnRewritten;

    return clean;
}
