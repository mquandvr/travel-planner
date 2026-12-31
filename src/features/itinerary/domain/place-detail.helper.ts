import {
    buildHotelStayContext,
    formatVnd,
    normalizeMediaTopic,
    resolveStayNights,
    type PlaceDetailDrawerLabels,
    type PlaceDetailDrawerModel
} from '../../../common';
import { t, type LangCode, type OptimizedDayRoute, type TripPlan } from '../../../core';
import type { PriceDisplayMode } from '../../transport';
import { buildDetailedBudgetBreakdown } from './budget-detail.helper';
import { findNearbyPlanPlaces } from './nearby-places.helper';
import { enrichPlaceMeta, getPlaceImages, normalizeEntityNameKey, resolveItemDisplayImage } from './place-media.helper';
import { checkOpeningStatus, getDestinationTimeZone } from './timezone-hours.helper';

export type DetailDrawerTarget =
    | { kind: 'hotel'; id: string; surface: 'hotels' }
    | { kind: 'place'; id: string; surface: 'food' | 'play' | 'map' }
    | { kind: 'timeline-block'; dayNum: number; blockIdx: number; surface: 'days' };

function buildDrawerLabels(category: string, priceCaptionKey: string): PlaceDetailDrawerLabels {
    const topic = normalizeMediaTopic(category);
    return {
        closeAria: t('btn.close'),
        backLabel: t('btn.back'),
        viewOnMapLabel: t('drawer.viewOnMap'),
        shareCopyLabel: t('res.copyBtn'),
        nearbyTitle: t('drawer.nearbyTitle'),
        nearbyEmpty: t('drawer.nearbyEmpty'),
        reviewsTitle: t('drawer.reviewsTitle'),
        amenitiesTitle: t('drawer.amenitiesTitle'),
        priceCaption: t(priceCaptionKey),
        noPhotoLabel: t('media.noRealPhoto'),
        loadingPhotoLabel: t('media.loadingPhoto'),
        topicLabel: t(`media.topic.${topic}`),
        prevPhotoLabel: t('map.prevPhoto'),
        nextPhotoLabel: t('map.nextPhoto'),
        openGoogleMapsLabel: t('place.openGoogleMaps'),
        openTripLabel: t('place.openTripCom')
    };
}

export function buildPlaceDetailViewModel(
    target: DetailDrawerTarget | null,
    plan: TripPlan | null,
    routes: OptimizedDayRoute[],
    priceMode: PriceDisplayMode,
    lang: LangCode,
    cacheLookup?: (name: string, destination?: string, category?: string) => string
): PlaceDetailDrawerModel | null {
    if (!target || !plan) return null;
    const destCity = plan.request.destination || '';
    const guests = Math.max(1, Number(plan.request.adults || 1) + Number(plan.request.children || 0));
    const nights = resolveStayNights(plan.request);
    const rooms = Math.max(1, Number(plan.request.hotelRooms || 1));
    const hotelStay = buildHotelStayContext(plan.request);

    if (target.kind === 'hotel') {
        const hotel = (plan.hotels || []).find(h => h.id === target.id);
        if (!hotel) return null;
        const scale = (v: number) => (priceMode === 'perPerson' ? Math.round(v / guests) : v);
        const stayTotal = hotel.estimatedNightlyVnd > 0 ? hotel.estimatedNightlyVnd * nights * rooms : hotel.totalEstimatedVnd;
        const rawImgs = getPlaceImages({ id: hotel.id, name: hotel.name, category: 'hotel', imageUrl: hotel.imageUrl, images: hotel.images });
        const fallbackImg = resolveItemDisplayImage(hotel, plan, cacheLookup);
        const images = rawImgs.length > 0 ? rawImgs : (fallbackImg ? [fallbackImg] : []);
        const placeInput = {
            name: hotel.name, localName: hotel.localName, address: hotel.address, addressEn: hotel.addressEn,
            addressVi: hotel.addressVi, addressLocal: hotel.addressLocal, area: hotel.area,
            destination: hotel.city || destCity, lat: hotel.lat, lng: hotel.lng, googlePlaceId: hotel.googlePlaceId,
            hotelStay, bilingual: hotel.bilingual
        };
        const extLinks: Array<{ label: string; href: string }> = [];
        if (hotel.otaLinks?.googleHotels && /^https?:\/\//i.test(hotel.otaLinks.googleHotels)) {
            extLinks.push({ label: 'Google Hotels', href: hotel.otaLinks.googleHotels });
        }
        if (hotel.otaLinks?.trip && /^https?:\/\//i.test(hotel.otaLinks.trip)) {
            extLinks.push({ label: 'Trip.com', href: hotel.otaLinks.trip });
        }
        const ratingMatch = /([\d.]+)/.exec(String(hotel.rating || ''));
        return {
            id: hotel.id,
            kind: 'hotel',
            surface: 'hotels',
            category: 'hotel',
            categoryLabel: t('map.cat.hotel'),
            lang,
            place: placeInput,
            hotelStay,
            stars: hotel.stars,
            verifiedSource: hotel.verifiedSource,
            ratingScore: ratingMatch ? ratingMatch[1] : undefined,
            ratingScale: '10',
            reviewCountText: hotel.reviewCountLabel,
            images,
            description: hotel.reason,
            amenities: (hotel.amenities && hotel.amenities.length > 0 ? hotel.amenities : hotel.highlights) || [],
            transportHint: hotel.distanceNote,
            signatureItems: [],
            reviews: (hotel.reviews || []).filter(r => r && String(r.comment || '').trim()).map(r => ({
                author: r.author,
                meta: [r.travelerType, r.date].filter(Boolean).join(' · '),
                score: r.score ? `${r.score}/10` : undefined,
                comment: r.comment
            })),
            nearbyPlaces: findNearbyPlanPlaces({ id: hotel.id, name: hotel.name, lat: hotel.lat, lng: hotel.lng }, plan, { lang }),
            pricePrimary: hotel.estimatedNightlyVnd > 0
                ? `${formatVnd(scale(hotel.estimatedNightlyVnd))} ${t(priceMode === 'perPerson' ? 'price.perNightPax' : 'res.perNight')}`
                : t('hotel.checkLivePrice'),
            priceSecondary: stayTotal > 0 ? `${t('res.totalStay')}: ${formatVnd(scale(stayTotal))}` : undefined,
            primaryCta: {
                attrName: 'data-select-hotel-id',
                value: hotel.id,
                label: t(hotel.selected ? 'hotel.btnSelected' : 'hotel.btnSelect'),
                isSelected: Boolean(hotel.selected)
            },
            externalLinks: extLinks,
            canLocateOnMap: typeof hotel.lat === 'number' && typeof hotel.lng === 'number' && Number.isFinite(hotel.lat) && Number.isFinite(hotel.lng),
            locateId: hotel.id,
            labels: buildDrawerLabels('hotel', priceMode === 'perPerson' ? 'price.modePerPerson' : 'price.modeGroup')
        };
    }

    const destTz = getDestinationTimeZone(destCity);

    if (target.kind === 'place') {
        const place = (plan.places || []).find(p => p.id === target.id);
        if (!place) return null;
        const meta = enrichPlaceMeta(place, lang);
        const openSt = checkOpeningStatus(place.openHours, destTz, undefined, lang);
        const statusCls = openSt.code === 'open' || openSt.code === 'open_24h' ? 'is-open'
            : openSt.code === 'closing_soon' ? 'is-closing' : openSt.code === 'closed' ? 'is-closed' : 'is-unknown';
        const placeInput = {
            name: place.name, localName: place.localName, address: place.address, addressEn: place.addressEn,
            addressVi: place.addressVi, addressLocal: place.addressLocal, area: place.area,
            destination: place.city || destCity, lat: place.lat, lng: place.lng, googlePlaceId: place.googlePlaceId,
            hotelStay: place.category === 'hotel' ? hotelStay : undefined, bilingual: place.bilingual
        };
        const rawCost = Math.max(0, Number(place.priceVnd || 0));
        const shownCost = priceMode === 'perPerson' ? rawCost : rawCost * guests;
        const isFoodOrPlay = place.category === 'food' || place.category === 'play';
        const ctaPrefix = place.category === 'food' ? 'food' : 'play';
        return {
            id: place.id,
            kind: 'place',
            surface: target.surface,
            category: place.category,
            categoryLabel: t(`map.cat.${place.category}`),
            lang,
            place: placeInput,
            hotelStay: place.category === 'hotel' ? hotelStay : undefined,
            verifiedSource: place.verifiedSource,
            ratingScore: meta.hasRating ? meta.ratingText : undefined,
            ratingScale: '5',
            reviewCountText: meta.reviewCountText ? `(${meta.reviewCountText})` : undefined,
            openStatusLabel: openSt.code !== 'unknown' ? openSt.label : undefined,
            openStatusClass: statusCls,
            openHours: place.openHours,
            lastEntry: place.lastEntry,
            bookingRule: place.bookingRule,
            crowdTips: place.crowdTips,
            images: meta.images,
            description: place.highlight,
            amenities: meta.amenityTags,
            transportHint: place.transportHint,
            signatureItems: place.signatureItems || [],
            reviews: meta.reviews.map(rv => ({ author: rv.author, comment: rv.text })),
            nearbyPlaces: findNearbyPlanPlaces({ id: place.id, name: place.name, lat: place.lat, lng: place.lng }, plan, { lang }),
            pricePrimary: shownCost > 0 ? formatVnd(shownCost) : (place.priceNote || t('tl.freeLabel')),
            priceSecondary: shownCost > 0 && place.priceNote ? place.priceNote : undefined,
            primaryCta: isFoodOrPlay ? {
                attrName: 'data-place-pick',
                value: place.id,
                label: t(place.selected ? `${ctaPrefix}.btnPicked` : `${ctaPrefix}.btnPick`),
                isSelected: Boolean(place.selected)
            } : undefined,
            externalLinks: [{ label: t('place.openTripCom'), href: meta.tripComUrl }],
            canLocateOnMap: Number.isFinite(place.lat) && Number.isFinite(place.lng),
            locateId: place.id,
            labels: buildDrawerLabels(place.category, priceMode === 'perPerson' ? 'price.modePerPerson' : 'price.modeGroup')
        };
    }

    const day = (plan.itinerary || []).find(d => d.day === target.dayNum);
    const block = day?.blocks?.[target.blockIdx];
    if (!day || !block) return null;
    const places = plan.places || [];
    const linkedPlace = (block.placeId ? places.find(p => p.id === block.placeId) : undefined)
        || places.find(p => normalizeEntityNameKey(p.name) === normalizeEntityNameKey(block.place));
    const linkedHotel = (plan.hotels || []).find(h => h.id === block.placeId || normalizeEntityNameKey(h.name) === normalizeEntityNameKey(block.place));
    const category = linkedPlace?.category || block.category || (linkedHotel ? 'hotel' : 'play');
    const budgetReport = buildDetailedBudgetBreakdown(plan, routes, priceMode, lang);
    const costEntry = budgetReport.daySchedules[day.day]?.blocks?.[target.blockIdx];
    const resolvedLat = block.lat ?? linkedPlace?.lat ?? linkedHotel?.lat;
    const resolvedLng = block.lng ?? linkedPlace?.lng ?? linkedHotel?.lng;
    const locateId = linkedPlace?.id || block.placeId
        || (typeof resolvedLat === 'number' && typeof resolvedLng === 'number' ? `tl-blk-${day.day}-${target.blockIdx}` : '');
    const placeInput = {
        name: block.place, localName: block.localName || linkedPlace?.localName || linkedHotel?.localName,
        address: block.address || linkedPlace?.address || linkedHotel?.address,
        addressEn: block.addressEn || linkedPlace?.addressEn || linkedHotel?.addressEn,
        addressVi: block.addressVi || linkedPlace?.addressVi || linkedHotel?.addressVi,
        addressLocal: block.addressLocal || linkedPlace?.addressLocal || linkedHotel?.addressLocal,
        area: block.area || linkedPlace?.area || linkedHotel?.area,
        destination: block.city || linkedPlace?.city || linkedHotel?.city || destCity, lat: resolvedLat, lng: resolvedLng,
        googlePlaceId: block.googlePlaceId || linkedPlace?.googlePlaceId || linkedHotel?.googlePlaceId,
        bilingual: linkedPlace?.bilingual || linkedHotel?.bilingual
    };
    const imgSet = new Set<string>();
    const leadImg = resolveItemDisplayImage(block, plan, cacheLookup);
    if (leadImg) imgSet.add(leadImg);
    if (linkedPlace) getPlaceImages(linkedPlace).forEach(u => imgSet.add(u));
    if (linkedHotel) getPlaceImages({ id: linkedHotel.id, name: linkedHotel.name, category: 'hotel', imageUrl: linkedHotel.imageUrl, images: linkedHotel.images }).forEach(u => imgSet.add(u));
    const meta = linkedPlace ? enrichPlaceMeta(linkedPlace, lang) : null;
    const inclusionBadge = costEntry?.kind === 'included_hotel'
        ? t('tl.includedInHotel')
        : costEntry?.kind === 'included_transport'
            ? t('tl.includedInTransport')
            : undefined;
    const stopPrice = costEntry?.kind === 'activity' && costEntry.stopCostVnd > 0
        ? formatVnd(costEntry.stopCostVnd)
        : (!inclusionBadge ? t('tl.freeLabel') : undefined);
    const transitSub = costEntry && costEntry.transitCostVnd > 0
        ? `${t('tl.localTransitLabel')}: ${formatVnd(costEntry.transitCostVnd)}`
        : undefined;

    return {
        id: locateId || `tl-${day.day}-${target.blockIdx}`,
        kind: 'timeline-block',
        surface: 'days',
        category,
        categoryLabel: t(`map.cat.${category}`),
        lang,
        place: placeInput,
        stars: linkedHotel?.stars,
        verifiedSource: block.verifiedSource || linkedPlace?.verifiedSource || linkedHotel?.verifiedSource,
        ratingScore: meta?.hasRating ? meta.ratingText : undefined,
        ratingScale: linkedHotel ? '10' : '5',
        reviewCountText: meta?.reviewCountText ? `(${meta.reviewCountText})` : undefined,
        openHours: block.openHours || linkedPlace?.openHours,
        lastEntry: block.lastEntry || linkedPlace?.lastEntry,
        bookingRule: block.bookingRule || linkedPlace?.bookingRule,
        crowdTips: block.crowdTips || linkedPlace?.crowdTips,
        images: [...imgSet].slice(0, 5),
        description: block.detail || block.dishOrActivity || linkedPlace?.highlight || linkedHotel?.reason,
        amenities: meta?.amenityTags || (linkedHotel?.amenities?.slice(0, 6) ?? []),
        transportHint: block.transport || linkedPlace?.transportHint,
        signatureItems: block.signatureItems || linkedPlace?.signatureItems || [],
        reviews: (meta?.reviews || []).map(rv => ({ author: rv.author, comment: rv.text })),
        nearbyPlaces: findNearbyPlanPlaces({ id: locateId, name: block.place, lat: resolvedLat, lng: resolvedLng }, plan, { lang }),
        pricePrimary: stopPrice,
        priceSecondary: transitSub,
        priceInclusionBadge: inclusionBadge,
        canLocateOnMap: Boolean(locateId && typeof resolvedLat === 'number' && typeof resolvedLng === 'number'),
        locateId,
        labels: buildDrawerLabels(category, priceMode === 'perPerson' ? 'price.modePerPerson' : 'price.modeGroup')
    };
}
