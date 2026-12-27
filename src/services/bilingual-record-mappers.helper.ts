import type {
    BilingualAttractionRecord,
    BilingualDiningRecord,
    BilingualHotelRecord,
    BilingualReviewRecord,
    HotelOption,
    LangCode,
    TripPlace,
    TripPlan
} from '../core';
import { formatLocalizedLocationText, formatLocalizedPlaceName, formatPlaceTitle, tField, tFieldList } from '../core';
import { buildHotelGalleryUrls } from '../features/hotel/domain/hotel-gallery.helper';
import { getPlaceImages } from '../features/itinerary/domain/place-media.helper';

export function mapHotelRecordToOption(
    rec: BilingualHotelRecord,
    lang: LangCode,
    nights: number,
    reviews: BilingualReviewRecord[]
): HotelOption {
    const safeNights = Math.max(1, nights || 1);
    const amenities = tFieldList(rec.amenities, lang);
    return {
        id: rec.id, name: formatPlaceTitle(tField(rec.name, lang)), stars: rec.stars, area: tField(rec.area, lang),
        address: tField(rec.address, lang), addressEn: rec.address.en, addressVi: rec.address.vi,
        rating: `${rec.rating.toFixed(1)}/10`, imageUrl: rec.imageUrl,
        images: buildHotelGalleryUrls({ id: rec.id, name: rec.name.en || rec.name.vi || '', imageUrl: rec.imageUrl, images: rec.images, hasPool: rec.hasPool, nearBeach: rec.nearBeach, stars: rec.stars }),
        propertyType: rec.propertyType, freeCancellation: rec.freeCancellation, breakfastIncluded: rec.breakfastIncluded,
        hasPool: rec.hasPool, nearBeach: rec.nearBeach, hasBidet: rec.hasBidet,
        estimatedNightlyVnd: rec.estimatedNightlyVnd, totalEstimatedVnd: rec.estimatedNightlyVnd * safeNights,
        highlights: amenities.slice(0, 3), amenities,
        reviews: reviews.map(r => ({ author: r.author, travelerType: r.travelerType || (lang === 'en' ? 'Traveler' : 'Du khách'), score: r.rating.toFixed(1), date: r.date, comment: tField(r.comment, lang) })),
        badge: lang === 'en' ? 'Featured' : 'Nổi bật', reason: tField(rec.description, lang),
        bookingUrl: `https://www.google.com/travel/hotels?q=${encodeURIComponent(tField(rec.name, lang))}`,
        lat: rec.lat, lng: rec.lng, verifiedSource: rec.verifiedSource,
        bilingual: { name: rec.name, area: rec.area, address: rec.address, reason: rec.description, amenities: rec.amenities }
    };
}

export function mapDiningRecordToPlace(rec: BilingualDiningRecord, lang: LangCode): TripPlace {
    const tags = tFieldList(rec.tags, lang);
    const name = formatPlaceTitle(tField(rec.name, lang));
    const highlight = tField(rec.description, lang);
    const signatureItems = [tField(rec.specialty, lang), ...tags].filter(Boolean);
    const images = getPlaceImages({ id: rec.id, name, category: 'food', imageUrl: rec.imageUrl, images: rec.images, highlight, signatureItems });
    return {
        id: rec.id, name, category: 'food', address: tField(rec.address, lang), addressEn: rec.address.en, addressVi: rec.address.vi, area: tField(rec.area, lang),
        lat: rec.lat, lng: rec.lng, priceVnd: rec.priceVnd,
        priceNote: rec.priceVnd > 0 ? `${rec.priceVnd.toLocaleString('vi-VN')}đ` : (lang === 'en' ? 'Free' : 'Miễn phí'),
        highlight, openHours: rec.openHours, signatureItems, imageUrl: images[0], images,
        transportHint: rec.transportHint ? tField(rec.transportHint, lang) : (lang === 'en' ? 'Walk / Taxi' : 'Đi bộ / Taxi'),
        durationMin: 60, recommendedPeriod: rec.recommendedPeriod, subCategory: rec.subCategory as TripPlace['subCategory'],
        verifiedSource: rec.verifiedSource, selected: false, day: 1,
        bilingual: {
            name: rec.name, area: rec.area, address: rec.address, highlight: rec.description,
            signatureItems: { vi: [tField(rec.specialty, 'vi'), ...tFieldList(rec.tags, 'vi')].filter(Boolean), en: [tField(rec.specialty, 'en'), ...tFieldList(rec.tags, 'en')].filter(Boolean) },
            transportHint: rec.transportHint
        }
    };
}

export function mapAttractionRecordToPlace(rec: BilingualAttractionRecord, lang: LangCode): TripPlace {
    const tags = tFieldList(rec.tags, lang);
    const name = formatPlaceTitle(tField(rec.name, lang));
    const highlight = tField(rec.description, lang);
    const images = getPlaceImages({ id: rec.id, name, category: 'play', imageUrl: rec.imageUrl, images: rec.images, highlight, signatureItems: tags });
    return {
        id: rec.id,
        name,
        category: 'play',
        address: tField(rec.address, lang),
        addressEn: rec.address.en,
        addressVi: rec.address.vi,
        area: tField(rec.area, lang),
        lat: rec.lat,
        lng: rec.lng,
        priceVnd: rec.priceVnd,
        priceNote: rec.priceVnd > 0 ? `${rec.priceVnd.toLocaleString('vi-VN')}đ` : (lang === 'en' ? 'Free' : 'Miễn phí'),
        highlight,
        openHours: rec.openHours,
        signatureItems: tags,
        imageUrl: images[0],
        images,
        transportHint: rec.transportHint ? tField(rec.transportHint, lang) : (lang === 'en' ? 'Taxi / Motorbike' : 'Taxi / Xe máy'),
        durationMin: rec.durationMin,
        recommendedPeriod: rec.recommendedPeriod,
        subCategory: rec.subCategory as TripPlace['subCategory'],
        verifiedSource: rec.verifiedSource,
        bilingual: {
            name: rec.name, area: rec.area, address: rec.address, highlight: rec.description,
            signatureItems: rec.tags, transportHint: rec.transportHint
        },
        selected: false,
        day: 1
    };
}

export function applyInlineFlightLang<T extends NonNullable<TripPlan['flights']>[number]>(f: T, lang: LangCode): T {
    const bi = f.bilingual;
    return bi
        ? {
            ...f,
            badge: bi.badge ? tField(bi.badge, lang) : f.badge,
            reason: bi.reason ? tField(bi.reason, lang) : f.reason,
            stops: bi.stops ? tField(bi.stops, lang) : f.stops,
            cabin: bi.cabin ? tField(bi.cabin, lang) : f.cabin
        }
        : f;
}

export function mergeLocalizedPlace(p: TripPlace, mapped: TripPlace): TripPlace {
    return {
        ...p,
        ...mapped,
        imageUrl: p.imageUrl || mapped.imageUrl,
        images: p.images?.length ? p.images : mapped.images,
        verifiedSource: p.verifiedSource || mapped.verifiedSource,
        subCategory: p.subCategory || mapped.subCategory,
        bilingual: p.bilingual || mapped.bilingual,
        selected: p.selected,
        day: p.day,
        days: p.days
    };
}

export function buildFallbackBilingual(item: { name?: string; area?: string; address?: string }) {
    return {
        name: { vi: formatLocalizedPlaceName(item.name, 'vi'), en: formatLocalizedPlaceName(item.name, 'en') },
        area: { vi: formatLocalizedLocationText(item.area, 'vi'), en: formatLocalizedLocationText(item.area, 'en') },
        address: { vi: formatLocalizedLocationText(item.address, 'vi'), en: formatLocalizedLocationText(item.address, 'en') }
    };
}
