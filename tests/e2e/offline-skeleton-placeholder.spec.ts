import { expect, test } from './fixtures/v8-coverage.fixture';
import { createShanghaiTrip, mockExternalNetwork, seedTrips } from './fixtures/trip-fixtures';

const VARIANTS: Array<{ lang: 'vi' | 'en'; scheme: 'light' | 'dark'; expectedNoPhoto: string }> = [
    { lang: 'vi', scheme: 'light', expectedNoPhoto: 'Chưa có ảnh thực tế' },
    { lang: 'vi', scheme: 'dark', expectedNoPhoto: 'Chưa có ảnh thực tế' },
    { lang: 'en', scheme: 'light', expectedNoPhoto: 'No real photo yet' },
    { lang: 'en', scheme: 'dark', expectedNoPhoto: 'No real photo yet' }
];

test.describe('Offline Skeleton Player, Ikonate Placeholders & Zero CloudDB Payload Warning', () => {
    for (const { lang, scheme, expectedNoPhoto } of VARIANTS) {
        test(`renders <trip-skeleton-player> -> Ikonate SVG placeholder offline with 0 CloudDB warnings (${lang}/${scheme})`, async ({ page, context }) => {
            await page.setViewportSize({ width: 375, height: 812 });
            await mockExternalNetwork(page);
            await context.route('**/api/hotels**', route => route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ ok: true, hotels: createShanghaiTrip().hotels })
            }));

            const warnings: string[] = [];
            const errors: string[] = [];
            const pageErrors: string[] = [];
            let isOfflinePhase = false;
            page.on('console', msg => {
                if (msg.type() === 'warning') warnings.push(msg.text());
                if (msg.type() === 'error' && !isOfflinePhase) errors.push(msg.text());
            });
            page.on('pageerror', err => pageErrors.push(err.message));

            await page.goto('/#home');
            await seedTrips(page, [createShanghaiTrip({ stress: false })]);
            await page.evaluate(async ({ l, s }) => {
                localStorage.setItem('tp_lang_v1', l);
                localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({
                    theme: 'default-theme',
                    layout: 'topbar',
                    colorScheme: s,
                    imageQuality: 'balanced',
                    imageTimeoutMs: 3000,
                    importProgressDefault: 'expanded'
                }));
                if ('serviceWorker' in navigator) {
                    const regs = await navigator.serviceWorker.getRegistrations();
                    await Promise.all(regs.map(r => r.unregister()));
                }
            }, { l: lang, s: scheme });
            await page.reload();
            await page.locator('.tp-hist-card').first().waitFor({ state: 'visible' });
            await page.waitForLoadState('networkidle');

            // Fetch offline Lottie skeleton asset locally and verify it is bundled
            const assetCheck = await page.evaluate(async () => {
                const res = await fetch('./assets/skeleton/skeleton-loading.lottie.json');
                const json = res.ok ? await res.json() : null;
                return { ok: res.ok, fr: json?.fr, op: json?.op, registered: Boolean(customElements.get('trip-skeleton-player')) };
            });
            expect(assetCheck.ok, 'Offline Lottie skeleton JSON must be served locally').toBe(true);
            expect(assetCheck.fr).toBe(60);
            expect(assetCheck.registered, '<trip-skeleton-player> custom element must be registered').toBe(true);

            // Switch browser context offline & mount a live <trip-media-gallery> with hanging external image
            isOfflinePhase = true;
            await context.setOffline(true);
            const galleryResult = await page.evaluate(async ({ noPhoto }) => {
                const host = document.createElement('div');
                host.style.cssText = 'position:fixed;left:12px;right:12px;top:72px;z-index:9999;background:var(--bg);padding:8px;border-radius:12px;';
                host.innerHTML = `
                    <trip-media-gallery class="tp-mg is-popup" topic="hotel" aspect="16/9" variant="popup" state="loading"
                        active-index="0" max-thumbs="2" timeout-ms="120"
                        images-json='["https://offline-hang.example.com/hotel-1.jpg"]'
                        no-photo-label="${noPhoto}">
                        <div class="tp-mg-stage tp-map-popup-cover tp-img-skeleton" data-mg-stage="1" aria-busy="true">
                            <trip-skeleton-player class="tp-skel-player is-stage" aspect="16/9" variant="stage" role="presentation" aria-hidden="true"></trip-skeleton-player>
                            <img class="tp-mg-main-img tp-prog-img is-loading" data-mg-main="1" data-no-progressive-img="1" data-topic="hotel" src="https://offline-hang.example.com/hotel-1.jpg" alt="Hotel" width="480" height="270">
                            <div class="tp-mg-fallback-caption" data-mg-fallback-caption="1" hidden>
                                <span class="tp-mg-fallback-text">${noPhoto}</span>
                            </div>
                        </div>
                    </trip-media-gallery>`;
                document.body.appendChild(host);
                const gallery = host.querySelector('trip-media-gallery')!;
                const skel = host.querySelector('trip-skeleton-player')!;
                const stage = host.querySelector<HTMLElement>('[data-mg-stage]')!;
                const beforeRect = stage.getBoundingClientRect();
                const hasSkeletonSvgDuringLoad = Boolean(skel.querySelector('svg.tp-skel-svg'));

                await new Promise(r => setTimeout(r, 240));

                const afterRect = stage.getBoundingClientRect();
                const mainImg = host.querySelector<HTMLImageElement>('[data-mg-main]')!;
                const caption = host.querySelector<HTMLElement>('[data-mg-fallback-caption]')!;
                const out = {
                    hasSkeletonSvgDuringLoad,
                    finalState: gallery.getAttribute('state'),
                    isSkeletonHidden: skel.hidden,
                    isFallbackImg: mainImg.src.startsWith('data:image/svg+xml;charset=utf-8,'),
                    hasIkonateFrame: decodeURIComponent(mainImg.src).includes('M21 21L3 3M21 3L3 21'),
                    captionHidden: caption.hidden,
                    captionText: caption.textContent?.trim() || '',
                    heightDeltaPx: Math.abs(afterRect.height - beforeRect.height)
                };
                host.remove();
                return out;
            }, { noPhoto: expectedNoPhoto });
            await context.setOffline(false);
            isOfflinePhase = false;

            expect(galleryResult.hasSkeletonSvgDuringLoad, 'Must render offline Lottie-driven SVG shimmer while loading').toBe(true);
            expect(galleryResult.finalState).toBe('fallback');
            expect(galleryResult.isSkeletonHidden, 'Skeleton must hide after switching to placeholder').toBe(true);
            expect(galleryResult.isFallbackImg).toBe(true);
            expect(galleryResult.hasIkonateFrame, 'Placeholder SVG must contain Ikonate vector frame').toBe(true);
            expect(galleryResult.captionHidden).toBe(false);
            expect(galleryResult.captionText).toContain(expectedNoPhoto);
            expect(galleryResult.heightDeltaPx, 'Aspect-ratio lock must keep CLS = 0.00').toBeLessThanOrEqual(1);

            const payloadWarnings = warnings.filter(w => w.includes('Large payload warning'));
            expect(payloadWarnings, `Unexpected Large payload warnings: ${payloadWarnings.join(' | ')}`).toEqual([]);
            expect(pageErrors, `Uncaught pageerrors: ${pageErrors.join(' | ')}`).toEqual([]);
            expect(errors, `Unexpected online console errors: ${errors.join(' | ')}`).toEqual([]);
        });
    }
});
