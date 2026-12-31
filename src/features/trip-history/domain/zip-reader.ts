const SIG_EOCD = 0x06054b50;
const SIG_CD = 0x02014b50;
const SIG_LFH = 0x04034b50;

export function isZipMagic(bytes: Uint8Array): boolean {
    return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

export function isLegacyOle2Xls(bytes: Uint8Array): boolean {
    return bytes.length >= 8
        && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0
        && bytes[4] === 0xa1 && bytes[5] === 0xb1 && bytes[6] === 0x1a && bytes[7] === 0xe1;
}

function readU16(view: DataView, offset: number): number {
    return view.getUint16(offset, true);
}

function readU32(view: DataView, offset: number): number {
    return view.getUint32(offset, true);
}

function findEocdOffset(bytes: Uint8Array, view: DataView): number {
    const minOff = Math.max(0, bytes.length - 65557);
    for (let pos = bytes.length - 22; pos >= minOff; pos--) {
        if (readU32(view, pos) === SIG_EOCD) return pos;
    }
    return -1;
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
    if (typeof DecompressionStream === 'undefined') {
        throw new Error('DecompressionStream is unavailable in this runtime.');
    }
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(compressed.byteLength);
    copy.set(compressed);
    const writeDone = writer.write(copy).then(() => writer.close());
    const reader = ds.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
        const res = await reader.read();
        if (res.done) break;
        if (res.value) {
            chunks.push(res.value);
            total += res.value.byteLength;
        }
    }
    await writeDone;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return out;
}

export async function readZipEntries(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
    const entries = new Map<string, Uint8Array>();
    if (!isZipMagic(bytes)) return entries;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const eocdOff = findEocdOffset(bytes, view);
    if (eocdOff < 0) return entries;

    const totalEntries = readU16(view, eocdOff + 10);
    const cdOffset = readU32(view, eocdOff + 16);
    const decoder = new TextDecoder('utf-8');
    let cursor = cdOffset;

    for (let i = 0; i < totalEntries && cursor + 46 <= bytes.length; i++) {
        if (readU32(view, cursor) !== SIG_CD) break;
        const method = readU16(view, cursor + 10);
        const compSize = readU32(view, cursor + 20);
        const nameLen = readU16(view, cursor + 28);
        const extraLen = readU16(view, cursor + 30);
        const commentLen = readU16(view, cursor + 32);
        const lfhOffset = readU32(view, cursor + 42);
        const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
        cursor += 46 + nameLen + extraLen + commentLen;

        if (!name || name.endsWith('/') || lfhOffset + 30 > bytes.length) continue;
        if (readU32(view, lfhOffset) !== SIG_LFH) continue;
        const lfhNameLen = readU16(view, lfhOffset + 26);
        const lfhExtraLen = readU16(view, lfhOffset + 28);
        const dataStart = lfhOffset + 30 + lfhNameLen + lfhExtraLen;
        const dataEnd = dataStart + compSize;
        if (dataEnd > bytes.length) continue;

        const slice = bytes.subarray(dataStart, dataEnd);
        if (method === 0) {
            entries.set(name, slice);
        } else if (method === 8) {
            const inflated = await inflateRawBytes(slice);
            entries.set(name, inflated);
        }
    }
    return entries;
}
