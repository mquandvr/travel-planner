export const MAX_CANDIDATE_ITEMS = 100;

export interface FifoCapOptions<T> {
    maxItems?: number;
    getId: (item: T) => string;
    isPinned: (item: T) => boolean;
    prependNew?: boolean;
}

export function enforceFifoCap<T>(
    existing: readonly T[],
    incoming: readonly T[],
    opts: FifoCapOptions<T>
): T[] {
    const maxItems = Math.max(1, opts.maxItems ?? MAX_CANDIDATE_ITEMS);
    const result: T[] = [];
    const indexById = new Map<string, number>();

    for (const item of existing) {
        const id = String(opts.getId(item) || '').trim();
        if (!id) continue;
        const prevIdx = indexById.get(id);
        if (prevIdx !== undefined) {
            result[prevIdx] = item;
        } else {
            indexById.set(id, result.length);
            result.push(item);
        }
    }

    const brandNew: T[] = [];
    for (const item of incoming) {
        const id = String(opts.getId(item) || '').trim();
        if (!id) continue;
        const prevIdx = indexById.get(id);
        if (prevIdx !== undefined) {
            result[prevIdx] = item;
        } else {
            indexById.set(id, -1);
            brandNew.push(item);
        }
    }

    if (opts.prependNew) {
        result.unshift(...brandNew);
    } else {
        result.push(...brandNew);
    }

    while (result.length > maxItems) {
        let evictIdx = -1;
        if (opts.prependNew) {
            for (let i = result.length - 1; i >= 0; i--) {
                if (!opts.isPinned(result[i])) {
                    evictIdx = i;
                    break;
                }
            }
        } else {
            for (let i = 0; i < result.length; i++) {
                if (!opts.isPinned(result[i])) {
                    evictIdx = i;
                    break;
                }
            }
        }
        if (evictIdx < 0) break;
        result.splice(evictIdx, 1);
    }

    return result;
}

export interface CategoryFifoItem {
    id: string;
    category: string;
    selected?: boolean;
    days?: number[];
}

export function enforceCategoryFifoCap<T extends CategoryFifoItem>(
    allPlaces: readonly T[],
    incoming: readonly T[],
    category: 'food' | 'play',
    maxPerCategory = MAX_CANDIDATE_ITEMS,
    isPrependNew = false
): T[] {
    const others: T[] = [];
    const sameCat: T[] = [];
    for (const p of allPlaces) {
        if (p.category === category) sameCat.push(p);
        else others.push(p);
    }
    const incomingSameCat = incoming.filter(p => p.category === category);
    const capped = enforceFifoCap(sameCat, incomingSameCat, {
        maxItems: maxPerCategory,
        getId: p => p.id,
        isPinned: p => Boolean(p.selected) || (Array.isArray(p.days) && p.days.length > 0),
        prependNew: isPrependNew
    });
    return isPrependNew ? [...capped, ...others] : [...others, ...capped];
}
