export type AppEnv = 'production' | 'test';
export type CollectionKey = 'trips' | 'hotels' | 'dining' | 'attractions' | 'reviews';

export interface FirebaseAppConfig {
    projectId: string;
    databaseUrl: string;
    apiKey?: string;
    authDomain?: string;
    storageBucket?: string;
    messagingSenderId?: string;
    appId?: string;
}

export interface FirebaseCollections {
    trips: string;
    hotels: string;
    dining: string;
    attractions: string;
    reviews: string;
}

export interface FirestorePersistenceAdapter {
    initializeApp?: (config: FirebaseAppConfig) => unknown;
    initializeFirestore?: (app: unknown, settings: { localCache: unknown }) => unknown;
    persistentLocalCache?: (opts?: { tabManager?: unknown }) => unknown;
    persistentMultipleTabManager?: () => unknown;
    getFirestore?: (app: unknown) => { enablePersistence?: (opts?: { synchronizeTabs?: boolean }) => Promise<void> };
}

export interface FirebaseRuntimeState {
    initialized: boolean;
    env: AppEnv;
    isTestEnv: boolean;
    config: FirebaseAppConfig;
    collections: FirebaseCollections;
    persistenceMode: 'persistentLocalCache' | 'enablePersistence' | 'indexeddb-fallback' | 'none';
    persistenceReady: boolean;
    persistenceError: string;
}

export const PRODUCTION_HOSTNAME = 'mquandvr.github.io';
export const DEFAULT_CLOUD_PROXY_URL = 'https://du-hi-cloud-proxy.mquandvr.workers.dev';

function parseJsonConfig(raw: string | undefined): Partial<FirebaseAppConfig> {
    if (!raw) return {};
    try {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return parsed as Partial<FirebaseAppConfig>;
        }
    } catch {
        // Ignore malformed build-time JSON config
    }
    return {};
}

const BUILD_PROXY_PROD = typeof __TP_CLOUD_PROXY_URL__ !== 'undefined' && String(__TP_CLOUD_PROXY_URL__ || '').trim()
    ? String(__TP_CLOUD_PROXY_URL__).trim()
    : DEFAULT_CLOUD_PROXY_URL;

const BUILD_PROXY_TEST = typeof __TP_CLOUD_PROXY_URL_TEST__ !== 'undefined' && String(__TP_CLOUD_PROXY_URL_TEST__ || '').trim()
    ? String(__TP_CLOUD_PROXY_URL_TEST__).trim()
    : BUILD_PROXY_PROD;

const RAW_PROD_OVERRIDES = typeof __TP_FIREBASE_CONFIG_PROD__ !== 'undefined'
    ? parseJsonConfig(__TP_FIREBASE_CONFIG_PROD__)
    : {};

const RAW_TEST_OVERRIDES = typeof __TP_FIREBASE_CONFIG_TEST__ !== 'undefined'
    ? parseJsonConfig(__TP_FIREBASE_CONFIG_TEST__)
    : {};

export function hasDedicatedTestFirebaseConfig(
    rawTest: Partial<FirebaseAppConfig>,
    prod: FirebaseAppConfig
): boolean {
    const hasProject = Boolean(String(rawTest.projectId || '').trim());
    const hasDbUrl = Boolean(String(rawTest.databaseUrl || '').trim());
    const needsApiKey = Boolean(String(prod.apiKey || '').trim());
    const hasApiKey = !needsApiKey || Boolean(String(rawTest.apiKey || '').trim());
    return hasProject && hasDbUrl && hasApiKey;
}

export const firebaseConfigProd: FirebaseAppConfig = {
    projectId: RAW_PROD_OVERRIDES.projectId || 'du-hi-prod',
    databaseUrl: RAW_PROD_OVERRIDES.databaseUrl || BUILD_PROXY_PROD,
    apiKey: RAW_PROD_OVERRIDES.apiKey,
    authDomain: RAW_PROD_OVERRIDES.authDomain,
    storageBucket: RAW_PROD_OVERRIDES.storageBucket,
    messagingSenderId: RAW_PROD_OVERRIDES.messagingSenderId,
    appId: RAW_PROD_OVERRIDES.appId
};

export const firebaseConfigTest: FirebaseAppConfig = hasDedicatedTestFirebaseConfig(RAW_TEST_OVERRIDES, firebaseConfigProd)
    ? {
        projectId: String(RAW_TEST_OVERRIDES.projectId).trim(),
        databaseUrl: String(RAW_TEST_OVERRIDES.databaseUrl || BUILD_PROXY_TEST).trim(),
        apiKey: RAW_TEST_OVERRIDES.apiKey,
        authDomain: RAW_TEST_OVERRIDES.authDomain,
        storageBucket: RAW_TEST_OVERRIDES.storageBucket,
        messagingSenderId: RAW_TEST_OVERRIDES.messagingSenderId,
        appId: RAW_TEST_OVERRIDES.appId
    }
    : { ...firebaseConfigProd };

export function detectAppEnv(loc?: Pick<Location, 'hostname' | 'search'>): AppEnv {
    const target = loc ?? (typeof window !== 'undefined' ? window.location : undefined);
    const hostname = String(target?.hostname || '').trim().toLowerCase();

    // Production live domain: always production (?env=test is explicitly disabled here).
    if (hostname === PRODUCTION_HOSTNAME) {
        return 'production';
    }

    const search = String(target?.search || '');
    if (search) {
        try {
            const params = new URLSearchParams(search);
            if (params.get('env')?.toLowerCase() === 'test') {
                return 'test';
            }
        } catch {
            // Ignore malformed query string
        }
    }

    // localhost, 127.0.0.1, preview domains, or any non-production host -> test environment
    return 'test';
}

export function isTestEnvironment(loc?: Pick<Location, 'hostname' | 'search'>): boolean {
    return detectAppEnv(loc) === 'test';
}

export function getActiveFirebaseConfig(loc?: Pick<Location, 'hostname' | 'search'>): FirebaseAppConfig {
    return isTestEnvironment(loc) ? firebaseConfigTest : firebaseConfigProd;
}

export function getCollectionName(base: CollectionKey, loc?: Pick<Location, 'hostname' | 'search'>): string {
    return isTestEnvironment(loc) ? `test_${base}` : base;
}

export function getFirebaseCollections(loc?: Pick<Location, 'hostname' | 'search'>): FirebaseCollections {
    return {
        trips: getCollectionName('trips', loc),
        hotels: getCollectionName('hotels', loc),
        dining: getCollectionName('dining', loc),
        attractions: getCollectionName('attractions', loc),
        reviews: getCollectionName('reviews', loc)
    };
}

let _runtimeState: FirebaseRuntimeState | null = null;
let _initPromise: Promise<FirebaseRuntimeState> | null = null;

function resolveGlobalCompatAdapter(): FirestorePersistenceAdapter | null {
    const g = typeof globalThis !== 'undefined'
        ? (globalThis as unknown as {
            firebase?: {
                apps?: unknown[];
                initializeApp?: (cfg: FirebaseAppConfig) => unknown;
                firestore?: () => { enablePersistence?: (opts?: { synchronizeTabs?: boolean }) => Promise<void> };
            };
        })
        : null;
    if (!g?.firebase || typeof g.firebase.initializeApp !== 'function') return null;
    return {
        initializeApp: cfg => (g.firebase?.apps?.length ? g.firebase.apps[0] : g.firebase?.initializeApp?.(cfg)),
        getFirestore: () => g.firebase?.firestore?.() ?? {}
    };
}

export async function initFirebaseApp(
    loc?: Pick<Location, 'hostname' | 'search'>,
    adapter?: FirestorePersistenceAdapter
): Promise<FirebaseRuntimeState> {
    if (_initPromise) return _initPromise;

    _initPromise = (async () => {
        const env = detectAppEnv(loc);
        const isTest = env === 'test';
        const config = getActiveFirebaseConfig(loc);
        const collections = getFirebaseCollections(loc);
        const sdk = adapter ?? resolveGlobalCompatAdapter();

        let persistenceMode: FirebaseRuntimeState['persistenceMode'] = 'none';
        let persistenceReady = false;
        let persistenceError = '';

        // Configure Offline Persistence immediately after Firebase App init and before any Firestore read/write
        try {
            if (sdk?.initializeApp) {
                const app = sdk.initializeApp(config);
                if (typeof sdk.initializeFirestore === 'function' && typeof sdk.persistentLocalCache === 'function') {
                    const tabManager = typeof sdk.persistentMultipleTabManager === 'function'
                        ? sdk.persistentMultipleTabManager()
                        : undefined;
                    const localCache = tabManager
                        ? sdk.persistentLocalCache({ tabManager })
                        : sdk.persistentLocalCache();
                    sdk.initializeFirestore(app, { localCache });
                    persistenceMode = 'persistentLocalCache';
                    persistenceReady = true;
                } else if (typeof sdk.getFirestore === 'function') {
                    const db = sdk.getFirestore(app);
                    if (typeof db?.enablePersistence === 'function') {
                        await db.enablePersistence({ synchronizeTabs: true });
                        persistenceMode = 'enablePersistence';
                        persistenceReady = true;
                    }
                }
            } else if (typeof indexedDB !== 'undefined') {
                persistenceMode = 'indexeddb-fallback';
                persistenceReady = true;
            }
        } catch (err) {
            const errObj = err as { code?: string; message?: string } | null;
            const code = typeof errObj?.code === 'string' && errObj.code ? errObj.code : 'persistence-error';
            const message = err instanceof Error ? err.message : String(err || 'persistence_error');
            persistenceError = message;
            console.error('[Firebase/Firestore] Offline persistence failed:', {
                code,
                message,
                env,
                projectId: config.projectId
            });
        }

        _runtimeState = {
            initialized: true,
            env,
            isTestEnv: isTest,
            config,
            collections,
            persistenceMode,
            persistenceReady,
            persistenceError
        };
        return _runtimeState;
    })();

    return _initPromise;
}

export function getFirebaseRuntimeState(): FirebaseRuntimeState | null {
    return _runtimeState;
}

export function ensureFirebaseInitialized(
    loc?: Pick<Location, 'hostname' | 'search'>,
    adapter?: FirestorePersistenceAdapter
): Promise<FirebaseRuntimeState> {
    return initFirebaseApp(loc, adapter);
}

export function resetFirebaseInitForTests(): void {
    _runtimeState = null;
    _initPromise = null;
}
