export const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_JSON_CHARS = 2_000_000;
export const MAX_IMPORT_PLACES = 200;
export const MAX_IMPORT_FLIGHTS = 50;
export const MAX_IMPORT_HOTELS = 50;

const JSON_EXTENSION_RE = /\.json$/i;
const ALLOWED_JSON_MIME_TYPES = new Set([
    '',
    'application/json',
    'text/json',
    'text/plain',
    'application/x-json'
]);

export interface ImportFileCheckResult {
    isValid: boolean;
    errorKey?: string;
    errorMessage?: string;
}

export function validateImportFileMeta(file: { name: string; size: number; type?: string }): ImportFileCheckResult {
    const fileName = String(file.name || '').trim();
    if (!JSON_EXTENSION_RE.test(fileName)) {
        return {
            isValid: false,
            errorKey: 'nb.errInvalidFileType',
            errorMessage: 'Only .json files are supported.'
        };
    }
    const normalizedType = String(file.type || '').trim().toLowerCase().split(';')[0].trim();
    if (!ALLOWED_JSON_MIME_TYPES.has(normalizedType)) {
        return {
            isValid: false,
            errorKey: 'nb.errInvalidFileType',
            errorMessage: 'Only .json files are supported.'
        };
    }
    if (file.size > MAX_IMPORT_FILE_BYTES) {
        return {
            isValid: false,
            errorKey: 'nb.errFileTooLarge',
            errorMessage: 'File exceeds the 2 MB limit.'
        };
    }
    return { isValid: true };
}

export function hasBinaryContent(rawText: string): boolean {
    const sampleLength = Math.min(rawText.length, 8192);
    if (sampleLength === 0) return false;
    let controlCharCount = 0;
    for (let i = 0; i < sampleLength; i++) {
        const code = rawText.charCodeAt(i);
        if (code === 0) return true;
        if (code < 32 && code !== 9 && code !== 10 && code !== 13) {
            controlCharCount++;
        }
    }
    return controlCharCount / sampleLength > 0.05;
}
