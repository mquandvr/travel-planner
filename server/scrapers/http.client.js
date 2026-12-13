'use strict';

class TtlCache {
    constructor(ttlMs = 15 * 60 * 1000, maxEntries = 200) {
        this._ttlMs = ttlMs;
        this._max = maxEntries;
        this._map = new Map();
    }

    get(key) {
        const hit = this._map.get(key);
        if (!hit) return undefined;
        if (Date.now() - hit.ts > this._ttlMs) {
            this._map.delete(key);
            return undefined;
        }
        return hit.val;
    }

    set(key, val) {
        if (this._map.size >= this._max) {
            const oldest = this._map.keys().next().value;
            if (oldest !== undefined) this._map.delete(oldest);
        }
        this._map.set(key, { ts: Date.now(), val });
    }
}

async function fetchJsonSafe(url, options = {}) {
    const timeoutMs = Number(options.timeoutMs || 2600);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            method: options.method || 'GET',
            headers: {
                'User-Agent': 'TravelPlannerScraper/1.0 (+https://localhost)',
                Accept: 'application/json',
                ...(options.headers || {})
            },
            signal: controller.signal
        });
        if (!res.ok) {
            return { ok: false, status: res.status, data: null, error: `HTTP_${res.status}` };
        }
        const data = await res.json();
        return { ok: true, status: res.status, data, error: '' };
    } catch (err) {
        const isTimeout = err && err.name === 'AbortError';
        return { ok: false, status: 0, data: null, error: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR' };
    } finally {
        clearTimeout(timer);
    }
}

async function runWithConcurrency(items, concurrency, worker) {
    const list = Array.isArray(items) ? items : [];
    const limit = Math.max(1, Math.min(concurrency || 4, list.length || 1));
    const results = new Array(list.length);
    let cursor = 0;

    async function next() {
        while (cursor < list.length) {
            const idx = cursor++;
            try {
                results[idx] = await worker(list[idx], idx);
            } catch {
                results[idx] = null;
            }
        }
    }

    await Promise.all(Array.from({ length: limit }, () => next()));
    return results;
}

module.exports = { TtlCache, fetchJsonSafe, runWithConcurrency };
