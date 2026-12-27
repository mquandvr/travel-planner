export interface ChunkManifestPayload {
    version?: string;
    chunks?: Record<string, string>;
    files?: string[];
}

export type ChunkRecoveryStatus = 'ok' | 'recovered' | 'failed';

export interface ChunkRecoveryOptions<T> {
    manifestUrl?: string;
    validate?: (mod: T) => boolean;
    fetchFn?: (input: string, init?: RequestInit) => Promise<Response>;
    dynamicImport?: (resolvedUrl: string) => Promise<T>;
    onStatus?: (status: ChunkRecoveryStatus, elapsedMs: number) => void;
}

const DEFAULT_MANIFEST_URL = './chunk-manifest.json';

function nowMs(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function isSafeChunkPath(chunkUrl: unknown): chunkUrl is string {
    return typeof chunkUrl === 'string'
        && chunkUrl.startsWith('./chunks/')
        && !chunkUrl.includes('..');
}

function resolveChunkUrl(chunkPath: string): string {
    if (typeof window !== 'undefined' && typeof window.location?.href === 'string') {
        return new URL(chunkPath, window.location.href).href;
    }
    return chunkPath;
}

export async function recoverChunkFromManifest<T>(
    chunkKey: string,
    opts?: ChunkRecoveryOptions<T>
): Promise<T | null> {
    const fetchImpl = opts?.fetchFn ?? (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl || !chunkKey) return null;
    try {
        const manifestUrl = opts?.manifestUrl ?? DEFAULT_MANIFEST_URL;
        const res = await fetchImpl(manifestUrl, { cache: 'no-store' });
        if (!res.ok) return null;
        const manifest = await res.json() as ChunkManifestPayload;
        const chunkUrl = manifest?.chunks?.[chunkKey];
        if (!isSafeChunkPath(chunkUrl)) return null;
        const resolvedUrl = resolveChunkUrl(chunkUrl);
        const importer = opts?.dynamicImport
            ?? ((targetUrl: string) => import(/* @vite-ignore */ targetUrl) as Promise<T>);
        const recovered = await importer(resolvedUrl);
        if (!recovered) return null;
        if (opts?.validate && !opts.validate(recovered)) return null;
        return recovered;
    } catch {
        return null;
    }
}

export async function importWithChunkRecovery<T>(
    chunkKey: string,
    loader: () => Promise<T>,
    opts?: ChunkRecoveryOptions<T>
): Promise<T> {
    const startedAt = nowMs();
    try {
        const mod = await loader();
        opts?.onStatus?.('ok', nowMs() - startedAt);
        return mod;
    } catch (primaryErr) {
        const recovered = await recoverChunkFromManifest<T>(chunkKey, opts);
        if (recovered) {
            opts?.onStatus?.('recovered', nowMs() - startedAt);
            return recovered;
        }
        opts?.onStatus?.('failed', nowMs() - startedAt);
        throw primaryErr;
    }
}
