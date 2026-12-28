export interface TtlBagEntry {
    ts: number;
}

function defaultStorage(): Storage | null {
    return typeof localStorage !== 'undefined' ? localStorage : null;
}

export function lsGet(key: string, storage: Storage | null = defaultStorage()): string | null {
    if (!storage) return null;
    try {
        return storage.getItem(key);
    } catch {
        return null;
    }
}

export function lsSet(key: string, value: string, storage: Storage | null = defaultStorage()): boolean {
    if (!storage) return false;
    try {
        storage.setItem(key, value);
        return true;
    } catch {
        return false;
    }
}

export function lsRemove(key: string, storage: Storage | null = defaultStorage()): boolean {
    if (!storage) return false;
    try {
        storage.removeItem(key);
        return true;
    } catch {
        return false;
    }
}

export function lsGetJson<T>(key: string, fallback: T, storage: Storage | null = defaultStorage()): T {
    const raw = lsGet(key, storage);
    if (!raw) return fallback;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

export function lsSetJson(key: string, value: unknown, storage: Storage | null = defaultStorage()): boolean {
    try {
        return lsSet(key, JSON.stringify(value), storage);
    } catch {
        return false;
    }
}

export function lsReadTtlBagEntry<T extends TtlBagEntry>(
    bagKey: string,
    entryKey: string,
    ttlMs: number,
    now: number,
    storage: Storage | null = defaultStorage()
): T | null {
    const bag = lsGetJson<Record<string, T> | null>(bagKey, null, storage);
    if (!bag || typeof bag !== 'object') return null;
    const hit = bag[entryKey];
    if (!hit || typeof hit.ts !== 'number' || now - hit.ts >= ttlMs) return null;
    return hit;
}

export function lsWriteTtlBagEntry<T extends TtlBagEntry>(
    bagKey: string,
    entryKey: string,
    entry: T,
    maxEntries: number,
    storage: Storage | null = defaultStorage()
): boolean {
    const raw = lsGetJson<Record<string, T> | null>(bagKey, null, storage);
    const bag: Record<string, T> = raw && typeof raw === 'object' ? { ...raw } : {};
    bag[entryKey] = entry;
    const keys = Object.keys(bag);
    if (maxEntries > 0 && keys.length > maxEntries) {
        keys.sort((a, b) => (bag[a]?.ts || 0) - (bag[b]?.ts || 0));
        for (const old of keys.slice(0, keys.length - maxEntries)) {
            delete bag[old];
        }
    }
    return lsSetJson(bagKey, bag, storage);
}

export function openIndexedDb(
    name: string,
    version: number,
    onUpgrade: (db: IDBDatabase, oldVersion: number) => void
): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise(resolve => {
        try {
            const req = indexedDB.open(name, version);
            req.onupgradeneeded = ev => {
                onUpgrade(req.result, ev?.oldVersion ?? 0);
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
}

function closeDbQuietly(db: IDBDatabase): void {
    try {
        db.close();
    } catch {
        // Ignore close errors on already-closing connections.
    }
}

export function runIndexedDbRead<T>(
    db: IDBDatabase,
    storeName: string,
    op: (store: IDBObjectStore) => IDBRequest,
    fallback: T
): Promise<T> {
    return new Promise(resolve => {
        let isSettled = false;
        const finish = (val: T) => {
            if (isSettled) return;
            isSettled = true;
            closeDbQuietly(db);
            resolve(val);
        };
        try {
            const tx = db.transaction(storeName, 'readonly');
            const req = op(tx.objectStore(storeName));
            req.onsuccess = () => finish(req.result as T);
            req.onerror = () => finish(fallback);
            tx.onabort = () => finish(fallback);
        } catch {
            finish(fallback);
        }
    });
}

export function runIndexedDbCursor(
    db: IDBDatabase,
    storeName: string,
    onRow: (value: unknown) => void
): Promise<void> {
    return new Promise(resolve => {
        let isSettled = false;
        const finish = () => {
            if (isSettled) return;
            isSettled = true;
            closeDbQuietly(db);
            resolve();
        };
        try {
            const tx = db.transaction(storeName, 'readonly');
            const req = tx.objectStore(storeName).openCursor();
            req.onsuccess = () => {
                const cursor = req.result;
                if (!cursor) {
                    finish();
                    return;
                }
                onRow(cursor.value);
                cursor.continue();
            };
            req.onerror = finish;
            tx.onabort = finish;
        } catch {
            finish();
        }
    });
}

export function runIndexedDbWrite(
    db: IDBDatabase,
    storeNames: string | string[],
    op: (tx: IDBTransaction) => void
): Promise<boolean> {
    return new Promise(resolve => {
        let isSettled = false;
        const finish = (isOk: boolean) => {
            if (isSettled) return;
            isSettled = true;
            closeDbQuietly(db);
            resolve(isOk);
        };
        try {
            const tx = db.transaction(storeNames, 'readwrite');
            op(tx);
            tx.oncomplete = () => finish(true);
            tx.onerror = () => finish(false);
            tx.onabort = () => finish(false);
        } catch {
            finish(false);
        }
    });
}
