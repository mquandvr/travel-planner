import type {
    BilingualAssertResult,
    BilingualCatalogData,
    BilingualCollectionKey
} from '../core';
import { hasBothLanguages, tField } from '../core';
import { detectAppEnv } from './firebase-env';
import {
    getActiveDestinationKey,
    getCachedBilingualCatalog,
    syncDynamicBilingualCatalog
} from './bilingual-catalog.service';
import { getActiveCollectionNames } from './bilingual-store.service';

const MIN_ITEMS_PER_COLLECTION = 20;

function hasUniqueIds(items: Array<{ id: string }>): boolean {
    const seen = new Set<string>();
    for (const item of items) {
        if (!item.id || seen.has(item.id)) return false;
        seen.add(item.id);
    }
    return true;
}

export function runDynamicBilingualAssertions(
    catalog: BilingualCatalogData | null | undefined,
    prevUpdatedAtById?: Map<string, string>
): BilingualAssertResult {
    const env = detectAppEnv();
    const collectionNames = getActiveCollectionNames();
    const destinationKey = catalog?.destinationKey || getActiveDestinationKey() || 'da-nang';
    const errors: string[] = [];
    const missingBilingual: BilingualAssertResult['missingBilingual'] = [];

    const counts: Record<BilingualCollectionKey, number> = {
        hotels: catalog?.hotels?.length ?? 0,
        dining: catalog?.dining?.length ?? 0,
        attractions: catalog?.attractions?.length ?? 0,
        reviews: catalog?.reviews?.length ?? 0
    };

    let hasUniqueCatalogIds = true;
    let isUpsertUpdatedAtValid = true;

    if (!catalog) {
        errors.push('Dynamic bilingual catalog is null or not synced yet.');
        hasUniqueCatalogIds = false;
        isUpsertUpdatedAtValid = false;
    } else {
        for (const key of ['hotels', 'dining', 'attractions', 'reviews'] as const) {
            if (counts[key] < MIN_ITEMS_PER_COLLECTION) {
                errors.push(`Region "${collectionNames[key]}" has ${counts[key]} items (expected >= ${MIN_ITEMS_PER_COLLECTION}).`);
            }
            if (!hasUniqueIds(catalog[key])) {
                hasUniqueCatalogIds = false;
                errors.push(`Region "${collectionNames[key]}" contains duplicate or empty IDs.`);
            }
        }

        for (const h of catalog.hotels) {
            const fields: string[] = [];
            if (!hasBothLanguages(h.name)) fields.push('name');
            if (!hasBothLanguages(h.area)) fields.push('area');
            if (!hasBothLanguages(h.address)) fields.push('address');
            if (!hasBothLanguages(h.description)) fields.push('description');
            if (!hasBothLanguages(h.amenities)) fields.push('amenities');
            if (!h.updatedAt) fields.push('updatedAt');
            if (fields.length > 0) missingBilingual.push({ collection: 'hotels', id: h.id, fields });
        }

        for (const d of catalog.dining) {
            const fields: string[] = [];
            if (!hasBothLanguages(d.name)) fields.push('name');
            if (!hasBothLanguages(d.area)) fields.push('area');
            if (!hasBothLanguages(d.address)) fields.push('address');
            if (!hasBothLanguages(d.description)) fields.push('description');
            if (!hasBothLanguages(d.specialty)) fields.push('specialty');
            if (!hasBothLanguages(d.tags)) fields.push('tags');
            if (!d.updatedAt) fields.push('updatedAt');
            if (fields.length > 0) missingBilingual.push({ collection: 'dining', id: d.id, fields });
        }

        for (const a of catalog.attractions) {
            const fields: string[] = [];
            if (!hasBothLanguages(a.name)) fields.push('name');
            if (!hasBothLanguages(a.area)) fields.push('area');
            if (!hasBothLanguages(a.address)) fields.push('address');
            if (!hasBothLanguages(a.description)) fields.push('description');
            if (!hasBothLanguages(a.tags)) fields.push('tags');
            if (!a.updatedAt) fields.push('updatedAt');
            if (fields.length > 0) missingBilingual.push({ collection: 'attractions', id: a.id, fields });
        }

        for (const r of catalog.reviews) {
            const fields: string[] = [];
            if (!hasBothLanguages(r.comment)) fields.push('comment');
            if (!r.category || !r.targetId) fields.push('targetRef');
            if (!r.updatedAt) fields.push('updatedAt');
            if (fields.length > 0) missingBilingual.push({ collection: 'reviews', id: r.id, fields });
        }

        if (prevUpdatedAtById && prevUpdatedAtById.size > 0) {
            for (const h of catalog.hotels) {
                const prevTs = prevUpdatedAtById.get(h.id);
                if (prevTs && h.updatedAt <= prevTs) {
                    isUpsertUpdatedAtValid = false;
                    errors.push(`Upsert did not advance updatedAt for hotel "${h.id}".`);
                    break;
                }
            }
        }
    }

    if (missingBilingual.length > 0) {
        errors.push(`Found ${missingBilingual.length} record(s) missing bilingual fields, refs, or updatedAt.`);
    }

    const isViOk = tField({ vi: 'Cầu Rồng', en: 'Dragon Bridge' }, 'vi') === 'Cầu Rồng';
    const isEnOk = tField({ vi: 'Cầu Rồng', en: 'Dragon Bridge' }, 'en') === 'Dragon Bridge';
    const hasViOnlyFallback = tField({ vi: 'Chi co tieng Viet' }, 'en') === 'Chi co tieng Viet';
    const hasEnOnlyFallback = tField({ en: 'English only' }, 'vi') === 'English only';
    const hasEmptyEnFallback = tField({ vi: 'Mac dinh VI', en: '   ' }, 'en') === 'Mac dinh VI';
    const hasRawStringPass = tField('Plain string', 'en') === 'Plain string';
    const isFallbackValid = isViOk && isEnOk && hasViOnlyFallback && hasEnOnlyFallback && hasEmptyEnFallback && hasRawStringPass;

    if (!isFallbackValid) {
        errors.push('tField bilingual switch or fallback check failed.');
    }

    return {
        isOk: errors.length === 0,
        env,
        destinationKey,
        collectionNames,
        counts,
        hasUniqueIds: hasUniqueCatalogIds,
        isUpsertUpdatedAtValid,
        missingBilingual,
        isFallbackValid,
        errors
    };
}

export async function assertDynamicBilingualCatalog(
    destination?: string,
    providedCatalog?: BilingualCatalogData | null
): Promise<BilingualAssertResult> {
    const targetDest = destination || getActiveDestinationKey() || 'Đà Nẵng';
    const catalog = providedCatalog ?? getCachedBilingualCatalog(targetDest) ?? (await syncDynamicBilingualCatalog(targetDest));

    // Verify idempotent upsert refreshes updatedAt without creating duplicate IDs
    const prevTs = new Map(catalog.hotels.map(h => [h.id, h.updatedAt]));
    const parsedTs = Date.parse(catalog.hotels[0]?.updatedAt || '');
    const nextMs = Number.isFinite(parsedTs) ? Math.max(Date.now(), parsedTs + 1000) : Date.now() + 1000;
    const nextIso = new Date(nextMs).toISOString();
    const resynced = await syncDynamicBilingualCatalog(targetDest, nextIso);

    const result = runDynamicBilingualAssertions(resynced, prevTs);
    if (typeof console !== 'undefined') {
        if (result.isOk) {
            console.info(
                `[assertDynamicBilingualCatalog PASS] (${result.env}) dest=${result.destinationKey} ` +
                `${result.collectionNames.hotels}=${result.counts.hotels}, ` +
                `${result.collectionNames.dining}=${result.counts.dining}, ` +
                `${result.collectionNames.attractions}=${result.counts.attractions}, ` +
                `${result.collectionNames.reviews}=${result.counts.reviews}, ` +
                `uniqueIds=${result.hasUniqueIds}, upsert=${result.isUpsertUpdatedAtValid}, fallback=${result.isFallbackValid}`
            );
        } else {
            console.error('[assertDynamicBilingualCatalog FAIL]', result.errors, result.missingBilingual);
        }
    }
    return result;
}

export function attachDynamicBilingualAssertGlobal(): void {
    if (typeof window === 'undefined') return;
    (window as unknown as {
        assertDynamicBilingualCatalog?: (destination?: string, catalog?: BilingualCatalogData | null) => Promise<BilingualAssertResult>;
    }).assertDynamicBilingualCatalog = assertDynamicBilingualCatalog;
}
