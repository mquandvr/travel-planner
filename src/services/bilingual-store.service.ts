import type { BilingualBaseRecord, BilingualCollectionKey } from '../core';
import { stripDiacritics } from '../core';
import { ensureFirebaseInitialized, getCollectionName } from './firebase-env';

const ALL_REGIONS: readonly BilingualCollectionKey[] = ['hotels', 'dining', 'attractions', 'reviews'];
const IDB_NAME = 'tp_bilingual_db_v3';
const IDB_VERSION = 1;
const ALL_STORE_NAMES = [
    'hotels', 'dining', 'attractions', 'reviews',
    'test_hotels', 'test_dining', 'test_attractions', 'test_reviews'
];

export function toDestinationKey(destination: string): string {
    const slug = stripDiacritics(destination || 'da-nang')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return slug || 'da-nang';
}

export function getActiveCollectionNames(): Record<BilingualCollectionKey, string> {
    return {
        hotels: getCollectionName('hotels'),
        dining: getCollectionName('dining'),
        attractions: getCollectionName('attractions'),
        reviews: getCollectionName('reviews')
    };
}

function lsKeyFor(storeName: string, destinationKey: string): string {
    return `tp_col_${storeName}_${destinationKey}`;
}

function openRegionsDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise(resolve => {
        try {
            const req = indexedDB.open(IDB_NAME, IDB_VERSION);
            req.onupgradeneeded = () => {
                const db = req.result;
                for (const storeName of ALL_STORE_NAMES) {
                    if (!db.objectStoreNames.contains(storeName)) {
                        const store = db.createObjectStore(storeName, { keyPath: 'id' });
                        store.createIndex('destinationKey', 'destinationKey', { unique: false });
                    }
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
}

function readLsRegion<T extends BilingualBaseRecord>(storeName: string, destinationKey: string): T[] {
    if (typeof localStorage === 'undefined') return [];
    try {
        const raw = localStorage.getItem(lsKeyFor(storeName, destinationKey));
        if (!raw) return [];
        const parsed = JSON.parse(raw) as unknown;
        return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
        return [];
    }
}

function writeLsRegion<T extends BilingualBaseRecord>(storeName: string, destinationKey: string, items: T[]): void {
    if (typeof localStorage === 'undefined') return;
    try {
        localStorage.setItem(lsKeyFor(storeName, destinationKey), JSON.stringify(items));
    } catch {
        // Ignore storage quota errors
    }
}

function mergeById<T extends BilingualBaseRecord>(existing: T[], incoming: T[], destinationKey: string): T[] {
    const map = new Map<string, T>();
    for (const item of existing) {
        const id = String(item?.id || '').trim();
        if (id) map.set(id, item);
    }
    const nowIso = new Date().toISOString();
    for (const item of incoming) {
        const id = String(item?.id || '').trim();
        if (!id) continue;
        const prev = map.get(id);
        map.set(id, {
            ...prev,
            ...item,
            id,
            destinationKey,
            updatedAt: item.updatedAt || nowIso
        });
    }
    return [...map.values()];
}

export async function readCollectionRegion<T extends BilingualBaseRecord>(
    collection: BilingualCollectionKey,
    destinationKey: string
): Promise<T[]> {
    await ensureFirebaseInitialized();
    const storeName = getCollectionName(collection);
    const db = await openRegionsDb();
    if (!db) {
        return readLsRegion<T>(storeName, destinationKey);
    }
    return new Promise(resolve => {
        let settled = false;
        const finish = (val: T[]) => {
            if (settled) return;
            settled = true;
            try { db.close(); } catch { /* ignore */ }
            resolve(val);
        };
        try {
            const tx = db.transaction(storeName, 'readonly');
            const store = tx.objectStore(storeName);
            const idx = store.index('destinationKey');
            const req = idx.getAll(destinationKey);
            req.onsuccess = () => {
                const rows = Array.isArray(req.result) ? (req.result as T[]) : [];
                finish(rows);
            };
            req.onerror = () => finish(readLsRegion<T>(storeName, destinationKey));
            tx.onabort = () => finish(readLsRegion<T>(storeName, destinationKey));
        } catch {
            finish(readLsRegion<T>(storeName, destinationKey));
        }
    });
}

export async function upsertCollectionRegion<T extends BilingualBaseRecord>(
    collection: BilingualCollectionKey,
    destinationKey: string,
    incoming: T[]
): Promise<T[]> {
    await ensureFirebaseInitialized();
    const storeName = getCollectionName(collection);
    const existing = await readCollectionRegion<T>(collection, destinationKey);
    const merged = mergeById(existing, incoming, destinationKey);

    writeLsRegion(storeName, destinationKey, merged);

    const db = await openRegionsDb();
    if (!db) return merged;

    return new Promise(resolve => {
        let settled = false;
        const finish = () => {
            if (settled) return;
            settled = true;
            try { db.close(); } catch { /* ignore */ }
            resolve(merged);
        };
        try {
            const tx = db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            for (const rec of merged) {
                store.put(rec);
            }
            tx.oncomplete = finish;
            tx.onerror = finish;
            tx.onabort = finish;
        } catch {
            finish();
        }
    });
}

export async function clearAllBilingualRegions(): Promise<void> {
    if (typeof localStorage !== 'undefined') {
        try {
            const keys: string[] = [];
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && k.startsWith('tp_col_')) keys.push(k);
            }
            for (const k of keys) localStorage.removeItem(k);
        } catch {
            // Ignore cleanup errors
        }
    }
    const db = await openRegionsDb();
    if (!db) return;
    await Promise.all(
        ALL_STORE_NAMES.map(storeName =>
            new Promise<void>(resolve => {
                try {
                    const tx = db.transaction(storeName, 'readwrite');
                    tx.objectStore(storeName).clear();
                    tx.oncomplete = () => resolve();
                    tx.onerror = () => resolve();
                } catch {
                    resolve();
                }
            })
        )
    );
    db.close();
}

export { ALL_REGIONS };
