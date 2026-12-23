const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..', '..');

function loadOptimizerModule() {
    const abs = path.join(ROOT, 'src/common/ui/image-url-optimizer.helper.ts');
    const out = esbuild.buildSync({
        entryPoints: [abs],
        bundle: true,
        platform: 'node',
        format: 'cjs',
        write: false
    });
    const mod = { exports: {} };
    const fn = new Function('require', 'module', 'exports', out.outputFiles[0].text);
    fn(require, mod, mod.exports);
    return mod.exports;
}

test('resolveImageTargetWidth & resolvePreferredWikiThumbWidth match presets', () => {
    const opt = loadOptimizerModule();
    assert.equal(opt.resolveImageTargetWidth('text_only', 'list'), 0);
    assert.equal(opt.resolveImageTargetWidth('saver', 'list'), 320);
    assert.equal(opt.resolveImageTargetWidth('saver', 'detail'), 400);
    assert.equal(opt.resolveImageTargetWidth('balanced', 'list'), 320);
    assert.equal(opt.resolveImageTargetWidth('balanced', 'detail'), 640);
    assert.equal(opt.resolveImageTargetWidth('hd', 'list'), 640);
    assert.equal(opt.resolveImageTargetWidth('hd', 'detail'), 1024);

    assert.equal(opt.resolvePreferredWikiThumbWidth('text_only'), 0);
    assert.equal(opt.resolvePreferredWikiThumbWidth('saver'), 320);
    assert.equal(opt.resolvePreferredWikiThumbWidth('balanced'), 640);
    assert.equal(opt.resolvePreferredWikiThumbWidth('hd'), 1024);
});

test('optimizeWebImageUrl preserves local assets/data URIs and blocks external in text_only mode', () => {
    const opt = loadOptimizerModule();
    assert.equal(opt.optimizeWebImageUrl('./assets/logo.svg', { quality: 'text_only' }), './assets/logo.svg');
    assert.equal(opt.optimizeWebImageUrl('data:image/svg+xml;charset=utf-8,<svg/>', { quality: 'text_only' }), 'data:image/svg+xml;charset=utf-8,<svg/>');
    assert.equal(opt.optimizeWebImageUrl('blob:https://example.com/123', { quality: 'text_only' }), 'blob:https://example.com/123');
    assert.equal(opt.optimizeWebImageUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/Photo.jpg', { quality: 'text_only' }), '');
});

test('optimizeWebImageUrl safely rewrites Wikimedia thumbnail widths without appending invalid .webp', () => {
    const opt = loadOptimizerModule();
    const wikiThumb = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Dragon_Bridge.jpg/1280px-Dragon_Bridge.jpg';
    const saver = opt.optimizeWebImageUrl(wikiThumb, { quality: 'saver', slot: 'list', preferAvif: true });
    assert.equal(saver, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Dragon_Bridge.jpg/320px-Dragon_Bridge.jpg');
    assert.equal(saver.endsWith('.jpg'), true);

    const balancedDetail = opt.optimizeWebImageUrl(wikiThumb, { quality: 'balanced', slot: 'detail' });
    assert.equal(balancedDetail, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Dragon_Bridge.jpg/640px-Dragon_Bridge.jpg');

    const hdGallery = opt.optimizeWebImageUrl(wikiThumb, { quality: 'hd', slot: 'gallery' });
    assert.equal(hdGallery, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Dragon_Bridge.jpg/1024px-Dragon_Bridge.jpg');

    const apiUrl = 'https://commons.wikimedia.org/w/api.php?action=query&iiurlwidth=1200';
    assert.match(opt.optimizeWebImageUrl(apiUrl, { quality: 'saver', slot: 'list' }), /iiurlwidth=320/);
});

test('optimizeWebImageUrl upgrades CDN/proxy URLs to WebP/AVIF and target width', () => {
    const opt = loadOptimizerModule();
    const unsplash = 'https://images.unsplash.com/photo-12345?w=2000';
    const avifSaver = opt.optimizeWebImageUrl(unsplash, { quality: 'saver', slot: 'list', preferAvif: true });
    assert.match(avifSaver, /w=320/);
    assert.match(avifSaver, /fm=avif/);

    const webpBalanced = opt.optimizeWebImageUrl(unsplash, { quality: 'balanced', slot: 'detail' });
    assert.match(webpBalanced, /w=640/);
    assert.match(webpBalanced, /fm=webp/);

    const weserv = 'https://wsrv.nl/?url=example.com/a.jpg';
    const weservOut = opt.optimizeWebImageUrl(weserv, { quality: 'hd', slot: 'detail' });
    assert.match(weservOut, /w=1024/);
    assert.match(weservOut, /output=webp/);

    const cloudinary = 'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg';
    const cloudOut = opt.optimizeWebImageUrl(cloudinary, { quality: 'balanced', slot: 'list' });
    assert.match(cloudOut, /\/upload\/f_webp,q_auto,w_320\//);
});

test('buildLqipImageUrl builds tiny WebP preview URLs for resizable hosts and returns null for static URLs', () => {
    const opt = loadOptimizerModule();
    const wikiThumb = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bridge.jpg/640px-Bridge.jpg';
    assert.equal(opt.buildLqipImageUrl(wikiThumb, 56), 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bridge.jpg/56px-Bridge.jpg');

    const unsplash = 'https://images.unsplash.com/photo-abc?w=1200';
    const unsplashLqip = opt.buildLqipImageUrl(unsplash, 48);
    assert.match(unsplashLqip, /w=48/);
    assert.match(unsplashLqip, /fm=webp/);
    assert.match(unsplashLqip, /q=30/);

    const weserv = 'https://wsrv.nl/?url=example.com/a.jpg';
    const weservLqip = opt.buildLqipImageUrl(weserv, 64);
    assert.match(weservLqip, /w=64/);
    assert.match(weservLqip, /output=webp/);

    const cloud = 'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg';
    assert.match(opt.buildLqipImageUrl(cloud, 56), /f_webp,q_20,w_56/);

    const cf = 'https://example.com/cdn-cgi/image/width=800,format=auto/photo.jpg';
    assert.match(opt.buildLqipImageUrl(cf, 56), /width=56,format=webp,quality=30/);

    assert.equal(opt.buildLqipImageUrl('https://static.example.com/raw-photo.jpg'), null);
    assert.equal(opt.buildLqipImageUrl('./assets/logo.svg'), null);
});

test('sanitizeCspSafeImageUrl blocks cross-origin http:// and removed assets/hotels/ paths', () => {
    const opt = loadOptimizerModule();
    assert.equal(opt.sanitizeCspSafeImageUrl('http://127.0.0.1:3730/assets/logo.svg', 'http://127.0.0.1:3741'), '');
    assert.equal(opt.sanitizeCspSafeImageUrl('http://127.0.0.1:3730/assets/logo.svg', 'http://127.0.0.1:3730'), 'http://127.0.0.1:3730/assets/logo.svg');
    assert.equal(opt.sanitizeCspSafeImageUrl('http://example.com/photo.jpg', 'https://mquandvr.github.io'), '');
    assert.equal(opt.sanitizeCspSafeImageUrl('https://upload.wikimedia.org/a.jpg', 'http://127.0.0.1:3741'), 'https://upload.wikimedia.org/a.jpg');
    assert.equal(opt.sanitizeCspSafeImageUrl('./assets/hotels/old.webp', 'http://127.0.0.1:3741'), '');
    assert.equal(opt.sanitizeCspSafeImageUrl('./assets/logo.svg', 'http://127.0.0.1:3741'), './assets/logo.svg');
});
