import { test as base, expect, type Page } from '@playwright/test';

export interface CoverageSummary {
    jsUsedPct: number;
    cssUsedPct: number;
    jsBytesTotal: number;
    cssBytesTotal: number;
    unusedCssEntries: Array<{ url: string; unusedPct: number }>;
}

function summarizeRanges(entries: Array<{ url: string; text?: string; ranges: Array<{ start: number; end: number }> }>): {
    totalBytes: number;
    usedBytes: number;
    unusedByUrl: Array<{ url: string; unusedPct: number }>;
} {
    let totalBytes = 0;
    let usedBytes = 0;
    const unusedByUrl: Array<{ url: string; unusedPct: number }> = [];

    for (const entry of entries) {
        if (!entry.url.includes('127.0.0.1') && !entry.url.includes('localhost')) continue;
        const len = entry.text ? entry.text.length : 0;
        if (len === 0) continue;
        let entryUsed = 0;
        for (const r of entry.ranges) {
            entryUsed += Math.max(0, r.end - r.start);
        }
        totalBytes += len;
        usedBytes += entryUsed;
        const unusedPct = Math.round(((len - entryUsed) / len) * 1000) / 10;
        if (unusedPct > 50) {
            unusedByUrl.push({ url: entry.url, unusedPct });
        }
    }
    return { totalBytes, usedBytes, unusedByUrl };
}

export async function collectV8Coverage(page: Page, action: () => Promise<void>): Promise<CoverageSummary> {
    const canCollect = page.context().browser()?.browserType().name() === 'chromium';
    if (!canCollect) {
        await action();
        return { jsUsedPct: -1, cssUsedPct: -1, jsBytesTotal: 0, cssBytesTotal: 0, unusedCssEntries: [] };
    }

    await Promise.all([
        page.coverage.startJSCoverage({ resetOnNavigation: false }),
        page.coverage.startCSSCoverage({ resetOnNavigation: false })
    ]);
    await action();
    const [jsEntries, cssEntries] = await Promise.all([
        page.coverage.stopJSCoverage(),
        page.coverage.stopCSSCoverage()
    ]);

    const js = summarizeRanges(jsEntries.map(e => ({
        url: e.url,
        text: e.source,
        ranges: e.functions.flatMap(f => f.ranges.filter(r => r.count > 0).map(r => ({ start: r.startOffset, end: r.endOffset })))
    })));
    const css = summarizeRanges(cssEntries.map(e => ({
        url: e.url,
        text: e.text,
        ranges: e.ranges
    })));

    const jsUsedPct = js.totalBytes > 0 ? Math.round((js.usedBytes / js.totalBytes) * 1000) / 10 : 100;
    const cssUsedPct = css.totalBytes > 0 ? Math.round((css.usedBytes / css.totalBytes) * 1000) / 10 : 100;
    return {
        jsUsedPct,
        cssUsedPct,
        jsBytesTotal: js.totalBytes,
        cssBytesTotal: css.totalBytes,
        unusedCssEntries: css.unusedByUrl
    };
}

export const test = base.extend<{ v8Coverage: () => Promise<CoverageSummary | null> }>({
    v8Coverage: async ({ page, browserName }, use, testInfo) => {
        const isChromium = browserName === 'chromium';
        if (isChromium) {
            await Promise.all([
                page.coverage.startJSCoverage({ resetOnNavigation: false }),
                page.coverage.startCSSCoverage({ resetOnNavigation: false })
            ]);
        }
        let cached: CoverageSummary | null = null;
        await use(async () => {
            if (!isChromium) return null;
            if (cached) return cached;
            const [jsEntries, cssEntries] = await Promise.all([
                page.coverage.stopJSCoverage(),
                page.coverage.stopCSSCoverage()
            ]);
            const js = summarizeRanges(jsEntries.map(e => ({
                url: e.url,
                text: e.source,
                ranges: e.functions.flatMap(f => f.ranges.filter(r => r.count > 0).map(r => ({ start: r.startOffset, end: r.endOffset })))
            })));
            const css = summarizeRanges(cssEntries.map(e => ({
                url: e.url,
                text: e.text,
                ranges: e.ranges
            })));
            cached = {
                jsUsedPct: js.totalBytes > 0 ? Math.round((js.usedBytes / js.totalBytes) * 1000) / 10 : 100,
                cssUsedPct: css.totalBytes > 0 ? Math.round((css.usedBytes / css.totalBytes) * 1000) / 10 : 100,
                jsBytesTotal: js.totalBytes,
                cssBytesTotal: css.totalBytes,
                unusedCssEntries: css.unusedByUrl
            };
            testInfo.annotations.push({
                type: 'v8-coverage',
                description: `JS=${cached.jsUsedPct}% (${Math.round(cached.jsBytesTotal / 1024)}KB), CSS=${cached.cssUsedPct}% (${Math.round(cached.cssBytesTotal / 1024)}KB)`
            });
            return cached;
        });
    }
});

export { expect };
