import type { ItineraryBlock, ItineraryDay, LangCode, TripPlace } from '../../../core';
import { tField, tFieldList } from '../../../core';
import type {
    NotebookItineraryBlockRecord,
    NotebookItineraryDayRecord,
    NotebookItineraryStopRecord
} from './notebook-schema.types';

function formatPeriodLabel(period: string, lang: LangCode): string {
    const mapVi: Record<string, string> = {
        morning: 'Buổi sáng',
        lunch: 'Buổi trưa',
        afternoon: 'Buổi chiều',
        dinner: 'Buổi tối',
        evening: 'Buổi tối'
    };
    const mapEn: Record<string, string> = {
        morning: 'Morning',
        lunch: 'Lunch',
        afternoon: 'Afternoon',
        dinner: 'Dinner',
        evening: 'Evening'
    };
    const key = period.trim().toLowerCase();
    return (lang === 'en' ? mapEn[key] : mapVi[key]) || period;
}

export function stopToItineraryBlock(stop: NotebookItineraryStopRecord, lang: LangCode): ItineraryBlock {
    const name = tField(stop.name, lang);
    const sigText = stop.signature ? tField(stop.signature, lang) : '';
    const sigList = tFieldList(stop.signatureItems, lang);
    const detail = tField(stop.description, lang);
    const travelNote = stop.travelNote ? tField(stop.travelNote, lang) : '';
    const transportHint = tField(stop.transportHint, lang);
    const startTime = stop.startTime || '08:00';
    const endTime = stop.endTime || '';
    return {
        period: formatPeriodLabel(stop.period, lang),
        time: startTime,
        startTime,
        endTime: endTime || undefined,
        durationMin: stop.durationMin,
        bufferMin: stop.bufferMin,
        place: name,
        category: stop.category,
        placeId: stop.refItemId || stop.id,
        area: tField(stop.area, lang) || undefined,
        address: tField(stop.address, lang) || undefined,
        openHours: stop.openingHours || undefined,
        signatureItems: sigList.length > 0 ? sigList : undefined,
        imageUrl: stop.imageUrl,
        images: stop.images && stop.images.length > 0 ? stop.images : undefined,
        sourceLink: stop.sourceLink,
        dataOrigin: stop.dataOrigin,
        verifiedSource: stop.verifiedSource,
        travelNote: travelNote || undefined,
        dishOrActivity: sigText || sigList[0] || undefined,
        estimatedCostVnd: stop.priceVnd,
        costNote: stop.priceVnd > 0 ? `${stop.priceVnd.toLocaleString('vi-VN')}đ` : (lang === 'en' ? 'Free' : 'Miễn phí'),
        transport: transportHint || travelNote || undefined,
        lat: stop.lat,
        lng: stop.lng,
        detail: detail || sigText || '',
        tip: travelNote || ''
    };
}

function legacyBlockToItineraryBlock(blk: NotebookItineraryBlockRecord, lang: LangCode): ItineraryBlock {
    const startTime = blk.startTime || blk.time || '08:00';
    const transport = blk.transportHint ? tField(blk.transportHint, lang) : '';
    const travelNote = blk.travelNote ? tField(blk.travelNote, lang) : '';
    const price = blk.estimatedCostVnd || 0;
    return {
        period: formatPeriodLabel(blk.period, lang),
        time: startTime,
        startTime,
        endTime: blk.endTime || undefined,
        durationMin: blk.durationMin,
        bufferMin: blk.bufferMin,
        place: tField(blk.place, lang),
        category: blk.category,
        placeId: blk.placeId,
        imageUrl: blk.imageUrl,
        images: blk.imageUrls && blk.imageUrls.length > 0 ? blk.imageUrls : undefined,
        sourceLink: blk.sourceLink,
        dataOrigin: blk.dataOrigin,
        verifiedSource: blk.verifiedSource,
        travelNote: travelNote || undefined,
        estimatedCostVnd: price,
        costNote: price > 0 ? `${price.toLocaleString('vi-VN')}đ` : '',
        transport: transport || travelNote || undefined,
        detail: blk.detail ? tField(blk.detail, lang) : '',
        tip: travelNote || ''
    };
}

export function buildPlanItineraryFromNotebook(
    notebookDays: NotebookItineraryDayRecord[],
    existingPlaces: TripPlace[],
    lang: LangCode,
    baseDate?: string
): { itinerary: ItineraryDay[]; mergedPlaces: TripPlace[] } {
    const nextPlaces = [...existingPlaces];
    const indexById = new Map(nextPlaces.map((p, i) => [p.id, i]));
    const indexByName = new Map(nextPlaces.map((p, i) => [p.name.trim().toLowerCase(), i]));

    const itinerary: ItineraryDay[] = [];
    for (const d of notebookDays) {
        const dayNum = Math.max(1, d.dayNumber || d.day || itinerary.length + 1);
        const dayTitle = tField(d.dayTitle || d.title, lang) || (lang === 'en' ? `Day ${dayNum}` : `Ngày ${dayNum}`);
        let dateStr = d.date || '';
        if (!dateStr && baseDate) {
            const parts = baseDate.split('-').map(Number);
            if (parts.length === 3 && !parts.some(Number.isNaN)) {
                dateStr = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + (dayNum - 1))).toISOString().slice(0, 10);
            }
        }

        const blocks: ItineraryBlock[] = [];
        let dayCost = 0;

        if (Array.isArray(d.stops) && d.stops.length > 0) {
            for (const stop of d.stops) {
                const block = stopToItineraryBlock(stop, lang);
                blocks.push(block);
                dayCost += stop.priceVnd || 0;

                const matchKeyId = stop.refItemId || stop.id;
                const matchName = block.place.trim().toLowerCase();
                const foundIdx = indexById.get(matchKeyId) ?? indexById.get(stop.id) ?? indexByName.get(matchName);
                if (foundIdx !== undefined) {
                    const prev = nextPlaces[foundIdx];
                    const prevDays = Array.isArray(prev.days) && prev.days.length > 0 ? prev.days : [];
                    const mergedDays = prevDays.includes(dayNum) ? prevDays : [...prevDays, dayNum].sort((a, b) => a - b);
                    nextPlaces[foundIdx] = {
                        ...prev,
                        selected: true,
                        day: mergedDays[0] || dayNum,
                        days: mergedDays,
                        sourceLink: prev.sourceLink || stop.sourceLink,
                        dataOrigin: prev.dataOrigin || stop.dataOrigin,
                        verifiedSource: prev.verifiedSource || stop.verifiedSource,
                        imageUrl: prev.imageUrl || stop.imageUrl,
                        images: (prev.images && prev.images.length > 0) ? prev.images : stop.images
                    };
                } else if (stop.hasValidCoords && stop.lat !== undefined && stop.lng !== undefined) {
                    const placeRecord: TripPlace = {
                        id: matchKeyId,
                        name: block.place,
                        category: stop.category,
                        subCategory: stop.subCategory,
                        address: tField(stop.address, lang),
                        area: tField(stop.area, lang),
                        lat: stop.lat,
                        lng: stop.lng,
                        priceVnd: stop.priceVnd,
                        priceNote: block.costNote || '',
                        highlight: tField(stop.description, lang),
                        openHours: stop.openingHours || undefined,
                        signatureItems: tFieldList(stop.signatureItems, lang),
                        imageUrl: stop.imageUrl,
                        images: stop.images && stop.images.length > 0 ? stop.images : undefined,
                        transportHint: tField(stop.transportHint, lang),
                        durationMin: stop.durationMin,
                        recommendedPeriod: stop.period === 'dinner' ? 'evening' : stop.period,
                        selected: true,
                        day: dayNum,
                        days: [dayNum],
                        rating: stop.rating,
                        sourceLink: stop.sourceLink,
                        dataOrigin: stop.dataOrigin,
                        verifiedSource: stop.verifiedSource,
                        bilingual: {
                            name: stop.name,
                            area: stop.area,
                            address: stop.address,
                            highlight: stop.description,
                            signatureItems: stop.signatureItems,
                            transportHint: stop.transportHint
                        }
                    };
                    indexById.set(placeRecord.id, nextPlaces.length);
                    indexByName.set(matchName, nextPlaces.length);
                    nextPlaces.push(placeRecord);
                }
            }
        } else {
            for (const blk of d.blocks || []) {
                const block = legacyBlockToItineraryBlock(blk, lang);
                blocks.push(block);
                dayCost += blk.estimatedCostVnd || 0;
            }
        }

        itinerary.push({
            day: dayNum,
            date: dateStr,
            title: dayTitle,
            estimatedDayCostVnd: dayCost > 0 ? dayCost : undefined,
            blocks
        });
    }

    return { itinerary, mergedPlaces: nextPlaces };
}
