import { isTestEnvironment } from './firebase-env';

export type TelemetryEventType =
    | 'page:enter'
    | 'tab:switch'
    | 'net:chunk'
    | 'net:api'
    | 'perf:patch'
    | 'err:window'
    | 'err:rejection'
    | 'console:warn'
    | 'console:error';

export interface TelemetryEntry {
    event: TelemetryEventType;
    ts: number;
    durationMs?: number;
    detail: Record<string, unknown>;
}

export interface TelemetrySnapshot {
    isEnabled: boolean;
    entries: TelemetryEntry[];
    warnings: string[];
    errors: string[];
}

const MAX_TELEMETRY_ENTRIES = 200;
const TELEMETRY_PREFIX = '[TEST-TELEMETRY]';

let _isInitialized = false;
let _entries: TelemetryEntry[] = [];
let _warnings: string[] = [];
let _errors: string[] = [];
let _origWarn: typeof console.warn | null = null;
let _origError: typeof console.error | null = null;
let _detachGlobalListeners: (() => void) | null = null;

function roundMs(value: number): number {
    return Math.round(Math.max(0, Number.isFinite(value) ? value : 0) * 100) / 100;
}

function exposeTelemetryDebugHandle(): void {
    if (typeof window === 'undefined') return;
    (window as unknown as { tpTestTelemetry?: TelemetrySnapshot }).tpTestTelemetry = {
        isEnabled: true,
        entries: _entries,
        warnings: _warnings,
        errors: _errors
    };
}

function pushEntry(event: TelemetryEventType, detail: Record<string, unknown>, durationMs?: number): void {
    const entry: TelemetryEntry = {
        event,
        ts: Date.now(),
        ...(durationMs !== undefined ? { durationMs: roundMs(durationMs) } : {}),
        detail
    };
    _entries.push(entry);
    if (_entries.length > MAX_TELEMETRY_ENTRIES) {
        _entries.splice(0, _entries.length - MAX_TELEMETRY_ENTRIES);
    }
    exposeTelemetryDebugHandle();
    if (event !== 'console:warn' && event !== 'console:error' && typeof console.info === 'function') {
        console.info(TELEMETRY_PREFIX, event, entry.durationMs !== undefined ? `${entry.durationMs}ms` : '', detail);
    }
}

export function isTelemetryEnabled(loc?: Pick<Location, 'hostname' | 'search'>): boolean {
    return isTestEnvironment(loc);
}

export function initTestTelemetry(loc?: Pick<Location, 'hostname' | 'search'>): boolean {
    if (!isTelemetryEnabled(loc)) return false;
    if (_isInitialized) return true;
    _isInitialized = true;
    exposeTelemetryDebugHandle();

    if (typeof console !== 'undefined') {
        _origWarn = console.warn.bind(console);
        _origError = console.error.bind(console);

        console.warn = (...args: unknown[]) => {
            const msg = args.map(a => (typeof a === 'string' ? a : String(a))).join(' ');
            _warnings.push(msg);
            if (_warnings.length > MAX_TELEMETRY_ENTRIES) _warnings.shift();
            pushEntry('console:warn', { message: msg.slice(0, 300) });
            _origWarn?.(...args);
        };

        console.error = (...args: unknown[]) => {
            const msg = args.map(a => (typeof a === 'string' ? a : String(a))).join(' ');
            _errors.push(msg);
            if (_errors.length > MAX_TELEMETRY_ENTRIES) _errors.shift();
            pushEntry('console:error', { message: msg.slice(0, 300) });
            _origError?.(...args);
        };
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        const handleWindowError = (ev: ErrorEvent) => {
            const msg = ev.message || (ev.error instanceof Error ? ev.error.message : 'window_error');
            _errors.push(msg);
            if (_errors.length > MAX_TELEMETRY_ENTRIES) _errors.shift();
            pushEntry('err:window', { message: msg.slice(0, 300), source: ev.filename || '', line: ev.lineno || 0 });
        };
        const handleUnhandledRejection = (ev: PromiseRejectionEvent) => {
            const reason = ev.reason instanceof Error ? ev.reason.message : String(ev.reason || 'unhandled_rejection');
            _errors.push(reason);
            if (_errors.length > MAX_TELEMETRY_ENTRIES) _errors.shift();
            pushEntry('err:rejection', { message: reason.slice(0, 300) });
        };
        window.addEventListener('error', handleWindowError);
        window.addEventListener('unhandledrejection', handleUnhandledRejection);
        _detachGlobalListeners = () => {
            window.removeEventListener('error', handleWindowError);
            window.removeEventListener('unhandledrejection', handleUnhandledRejection);
        };
    }
    return true;
}

export function logPageEnter(
    page: string,
    fromPage: string,
    durationMs: number,
    loc?: Pick<Location, 'hostname' | 'search'>
): void {
    if (!isTelemetryEnabled(loc)) return;
    pushEntry('page:enter', { page, fromPage }, durationMs);
}

export function logTabSwitch(
    scope: string,
    tab: string,
    durationMs: number,
    loc?: Pick<Location, 'hostname' | 'search'>
): void {
    if (!isTelemetryEnabled(loc)) return;
    pushEntry('tab:switch', { scope, tab }, durationMs);
}

export function logNetChunk(
    chunkName: string,
    status: 'ok' | 'recovered' | 'fallback' | 'error',
    durationMs: number,
    detail: Record<string, unknown> = {},
    loc?: Pick<Location, 'hostname' | 'search'>
): void {
    if (!isTelemetryEnabled(loc)) return;
    pushEntry('net:chunk', { chunkName, status, ...detail }, durationMs);
}

export function logNetApi(
    endpoint: string,
    status: number | string,
    durationMs: number,
    loc?: Pick<Location, 'hostname' | 'search'>
): void {
    if (!isTelemetryEnabled(loc)) return;
    pushEntry('net:api', { endpoint, status }, durationMs);
}

export function logPerfPatch(
    target: string,
    durationMs: number,
    detail: Record<string, unknown> = {},
    loc?: Pick<Location, 'hostname' | 'search'>
): void {
    if (!isTelemetryEnabled(loc)) return;
    pushEntry('perf:patch', { target, ...detail }, durationMs);
}

export function getTelemetrySnapshot(): TelemetrySnapshot {
    return {
        isEnabled: _isInitialized,
        entries: [..._entries],
        warnings: [..._warnings],
        errors: [..._errors]
    };
}

export function resetTestTelemetry(): void {
    _detachGlobalListeners?.();
    _detachGlobalListeners = null;
    if (_origWarn) {
        console.warn = _origWarn;
        _origWarn = null;
    }
    if (_origError) {
        console.error = _origError;
        _origError = null;
    }
    _isInitialized = false;
    _entries = [];
    _warnings = [];
    _errors = [];
    if (typeof window !== 'undefined') {
        delete (window as unknown as { tpTestTelemetry?: TelemetrySnapshot }).tpTestTelemetry;
    }
}
