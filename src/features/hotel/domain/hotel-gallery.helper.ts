import { isSameOriginHttpUrl } from '../../../common';
import type { HotelOption } from '../../../core/types/models';

export interface HotelGalleryPhoto {
    url: string;
    captionKey: string;
    thumbKey: string;
}

export type HotelGalleryInput = Pick<
    HotelOption,
    'id' | 'name' | 'imageUrl' | 'images' | 'hasPool' | 'nearBeach' | 'stars'
>;

export function normalizeHotelAssetUrl(url: string): string {
    return String(url || '').trim();
}

export function isRealHotelImageUrl(url: string): boolean {
    const clean = String(url || '').trim();
    if (!clean || /(?:^|\/)assets\/hotels\//i.test(clean)) return false;
    if (/^(https:\/\/|blob:).+/i.test(clean)) return true;
    return isSameOriginHttpUrl(clean);
}

export function buildHotelGalleryPhotos(hotel: Partial<HotelGalleryInput>): HotelGalleryPhoto[] {
    const seen = new Set<string>();
    const photos: HotelGalleryPhoto[] = [];

    const push = (raw?: string) => {
        const clean = normalizeHotelAssetUrl(raw || '');
        if (!isRealHotelImageUrl(clean) || seen.has(clean)) return;
        seen.add(clean);
        photos.push({
            url: clean,
            captionKey: 'hotel.realPhotoCaption',
            thumbKey: 'hotel.realPhotoThumb'
        });
    };

    push(hotel.imageUrl);
    if (Array.isArray(hotel.images)) {
        for (const img of hotel.images) {
            push(img);
        }
    }

    return photos;
}

export function buildHotelGalleryUrls(hotel: Partial<HotelGalleryInput>): string[] {
    return buildHotelGalleryPhotos(hotel).map(p => p.url);
}
