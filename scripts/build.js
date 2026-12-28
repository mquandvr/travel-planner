'use strict';

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');
const { createPluginDiscoveryPlugin } = require('./plugin-discovery');
const { computeProdVersion, renderServiceWorker } = require('./cache-version');

function compactHtmlTemplatesInTs(source) {
    let out = '';
    let i = 0;
    const n = source.length;
    const braceStack = [];
    let inTemplate = false;
    while (i < n) {
        const ch = source[i];
        const next = source[i + 1];
        if (!inTemplate) {
            if (ch === '/' && next === '/') {
                const end = source.indexOf('\n', i);
                out += end === -1 ? source.slice(i) : source.slice(i, end + 1);
                i = end === -1 ? n : end + 1;
                continue;
            }
            if (ch === '/' && next === '*') {
                const end = source.indexOf('*/', i + 2);
                out += end === -1 ? source.slice(i) : source.slice(i, end + 2);
                i = end === -1 ? n : end + 2;
                continue;
            }
            if (ch === '/' && next !== '/' && next !== '*') {
                const prevNonWs = out.trimEnd().slice(-1);
                const canStartRegex = !prevNonWs || '(=,[!&|?:;{}\n+-*%^~<>'.includes(prevNonWs);
                if (canStartRegex) {
                    let j = i + 1;
                    let inClass = false;
                    while (j < n) {
                        const rc = source[j];
                        if (rc === '\\') { j += 2; continue; }
                        if (rc === '[') inClass = true;
                        else if (rc === ']') inClass = false;
                        else if (rc === '/' && !inClass) break;
                        else if (rc === '\n') { j = -1; break; }
                        j++;
                    }
                    if (j > i && j < n && source[j] === '/') {
                        j++;
                        while (j < n && /[a-z]/i.test(source[j])) j++;
                        out += source.slice(i, j);
                        i = j;
                        continue;
                    }
                }
            }
            if (ch === '\'' || ch === '"') {
                const quote = ch;
                let j = i + 1;
                while (j < n && source[j] !== quote) {
                    if (source[j] === '\\') j++;
                    j++;
                }
                out += source.slice(i, Math.min(n, j + 1));
                i = j + 1;
                continue;
            }
            if (ch === '`') {
                inTemplate = true;
                out += ch;
                i++;
                continue;
            }
            if (braceStack.length > 0) {
                if (ch === '{') braceStack[braceStack.length - 1]++;
                else if (ch === '}') {
                    braceStack[braceStack.length - 1]--;
                    if (braceStack[braceStack.length - 1] === 0) {
                        braceStack.pop();
                        inTemplate = true;
                        out += ch;
                        i++;
                        continue;
                    }
                }
            }
            out += ch;
            i++;
        } else {
            let chunk = '';
            while (i < n) {
                const c = source[i];
                if (c === '\\' && i + 1 < n) {
                    chunk += c + source[i + 1];
                    i += 2;
                    continue;
                }
                if (c === '`') {
                    out += chunk
                        .replace(/\r?\n[ \t]*/g, ' ')
                        .replace(/>\s+</g, '><')
                        .replace(/^\s+</, '<')
                        .replace(/>\s+$/, '>');
                    out += c;
                    inTemplate = false;
                    i++;
                    break;
                }
                if (c === '$' && source[i + 1] === '{') {
                    out += chunk
                        .replace(/\r?\n[ \t]*/g, ' ')
                        .replace(/>\s+</g, '><')
                        .replace(/^\s+</, '<');
                    out += '${';
                    braceStack.push(1);
                    inTemplate = false;
                    i += 2;
                    break;
                }
                chunk += c;
                i++;
            }
            if (i >= n && inTemplate) {
                out += chunk;
            }
        }
    }
    return out;
}

function createTemplateWhitespacePlugin(srcDir) {
    const normalizedSrc = srcDir.replace(/\\/g, '/');
    return {
        name: 'template-whitespace-minify',
        setup(build) {
            build.onLoad({ filter: /\.ts$/ }, (args) => {
                const norm = args.path.replace(/\\/g, '/');
                if (!norm.startsWith(normalizedSrc)) return null;
                const isUi = (norm.includes('/features/') && norm.includes('/ui/'))
                    || norm.includes('/components/')
                    || norm.includes('/common/')
                    || norm.includes('/app/')
                    || norm.endsWith('.renderer.ts')
                    || norm.endsWith('/flight-transport.strategy.ts')
                    || norm.endsWith('/xlsx-writer.ts');
                if (!isUi) return null;
                const source = fs.readFileSync(args.path, 'utf8');
                return { contents: compactHtmlTemplatesInTs(source), loader: 'ts' };
            });
        }
    };
}

const ROOT = path.resolve(__dirname, '..');
const SRC  = path.join(ROOT, 'src');
const OUT  = path.join(ROOT, 'dist-web');

async function buildAll() {
    fs.rmSync(OUT, { recursive: true, force: true });
    fs.mkdirSync(OUT, { recursive: true });

    await esbuild.build({
        entryPoints: { 'bundle.min': path.join(SRC, 'main.ts') },
        outdir: OUT,
        entryNames: '[name]',
        chunkNames: 'chunks/[name]-[hash]',
        bundle: true,
        splitting: true,
        minify: true,
        charset: 'utf8',
        format: 'esm',
        target: 'es2021',
        define: {
            __TP_STATIC_MODE__: 'false',
            __TP_PROD_BUILD__: 'true',
            __TP_CLOUD_PROXY_URL__: JSON.stringify(process.env.CLOUD_PROXY_URL || ''),
            __TP_CLOUD_PROXY_URL_TEST__: JSON.stringify(process.env.CLOUD_PROXY_URL_TEST || ''),
            __TP_CLOUD_SYNC_KEY__: JSON.stringify(process.env.CLOUD_SYNC_KEY || ''),
            __TP_FIREBASE_CONFIG_PROD__: JSON.stringify(process.env.FIREBASE_CONFIG_PROD || ''),
            __TP_FIREBASE_CONFIG_TEST__: JSON.stringify(process.env.FIREBASE_CONFIG_TEST || ''),
            __TP_MAPILLARY_TOKEN__: JSON.stringify(process.env.VITE_MAPILLARY_TOKEN || '')
        },
        plugins: [createPluginDiscoveryPlugin(SRC), createTemplateWhitespacePlugin(SRC)]
    });

    await esbuild.build({ entryPoints: [path.join(SRC, 'main.css')], outfile: path.join(OUT, 'index.min.css'), bundle: true, minify: true });
    await esbuild.build({ stdin: { contents: ['@import "./features/notifications/toast.css";', '@import "./common/ui/action-cluster.css";', '@import "./common/ui/image-progressive-loader.css";', '@import "./common/ui/motion-scroll.css";', '@import "./features/trip-form/ui/trip-form.css";'].join('\n'), resolveDir: SRC, loader: 'css' }, outfile: path.join(OUT, 'trip-form.min.css'), bundle: true, minify: true });
    const homeMainCssSrc = fs.readFileSync(path.join(SRC, 'main.css'), 'utf8')
        .replace(/^\s*@import\s+url\(["']\.\/(?:features\/trip-form\/ui\/trip-form|features\/notifications\/toast|common\/ui\/action-cluster|common\/ui\/image-progressive-loader|common\/ui\/motion-scroll)\.css["']\);\s*\r?\n?/gm, '');
    const homeMainCssRes = await esbuild.build({ stdin: { contents: homeMainCssSrc, resolveDir: SRC, loader: 'css' }, bundle: true, minify: true, write: false });
    const homeMainCss = homeMainCssRes.outputFiles[0].text;

    const itineraryCssIn = path.join(SRC, 'features/itinerary/ui/itinerary.bundle.css');
    if (fs.existsSync(itineraryCssIn)) {
        await esbuild.build({ entryPoints: [itineraryCssIn], outfile: path.join(OUT, 'itinerary.min.css'), bundle: true, minify: true });
    }

    const platformCssEntries = [
        ['desktop', 'app/platform/ui-desktop/desktop-shell.css'],
        ['tablet', 'app/platform/ui-tablet/tablet-shell.css'],
        ['mobile', 'app/platform/ui-mobile/mobile-shell.css']
    ];
    for (const [platformName, relCss] of platformCssEntries) {
        const platformCssIn = path.join(SRC, relCss);
        if (fs.existsSync(platformCssIn)) {
            await esbuild.build({
                entryPoints: [platformCssIn],
                outfile: path.join(OUT, `platform-${platformName}.min.css`),
                bundle: true,
                minify: true
            });
        }
    }

    const tokensIn = path.join(SRC, 'core', 'ui', 'styles', 'theme-tokens.css');
    if (fs.existsSync(tokensIn)) {
        const tokensOut = path.join(OUT, 'core', 'ui', 'styles');
        fs.mkdirSync(tokensOut, { recursive: true });
        await esbuild.build({ entryPoints: [tokensIn], outfile: path.join(tokensOut, 'theme-tokens.css'), bundle: true, minify: true });
    }

    const baseHtml = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8')
        .replace(/href="\.?\/?main\.css"/, 'href="./index.min.css"')
        .replace(/src="\.?\/?main\.ts"/, 'src="./bundle.min.js"');
    fs.writeFileSync(path.join(OUT, 'index.html'), baseHtml, 'utf8');

    const themesDir = path.join(SRC, 'themes');
    if (fs.existsSync(themesDir)) {
        for (const d of fs.readdirSync(themesDir, { withFileTypes: true })) {
            if (!d.isDirectory()) continue;
            const cssIn = path.join(themesDir, d.name, 'theme.css');
            if (fs.existsSync(cssIn)) {
                const outDir = path.join(OUT, 'themes', d.name);
                fs.mkdirSync(outDir, { recursive: true });
                await esbuild.build({ entryPoints: [cssIn], outfile: path.join(outDir, 'theme.css'), bundle: true, minify: true });
            }
        }
    }

    const assetsIn = path.join(SRC, 'assets');
    if (fs.existsSync(assetsIn)) fs.cpSync(assetsIn, path.join(OUT, 'assets'), { recursive: true });
    for (const extraFile of ['manifest.webmanifest', 'sw-register.js']) {
        const srcFile = path.join(SRC, extraFile);
        if (fs.existsSync(srcFile)) fs.copyFileSync(srcFile, path.join(OUT, extraFile));
    }

    const chunksDir = path.join(OUT, 'chunks');
    const chunkManifest = {};
    const chunkFiles = [];
    if (fs.existsSync(chunksDir)) {
        for (const name of fs.readdirSync(chunksDir).sort()) {
            if (!name.endsWith('.js')) continue;
            const relChunk = `./chunks/${name}`;
            chunkFiles.push(relChunk);
            const prefixMatch = name.match(/^([a-z0-9._-]+)-[A-Z0-9]{6,12}\.js$/i);
            if (prefixMatch) {
                chunkManifest[prefixMatch[1]] = relChunk;
            }
        }
    }

    const swIn = path.join(SRC, 'sw.js');
    const swTemplate = fs.existsSync(swIn) ? fs.readFileSync(swIn, 'utf8') : '';
    const version = computeProdVersion(OUT, swTemplate);
    fs.writeFileSync(
        path.join(OUT, 'chunk-manifest.json'),
        JSON.stringify({ version, chunks: chunkManifest, files: chunkFiles }, null, 2),
        'utf8'
    );
    const outHtmlPath = path.join(OUT, 'index.html');
    const tokensCss = fs.existsSync(path.join(OUT, 'core/ui/styles/theme-tokens.css')) ? fs.readFileSync(path.join(OUT, 'core/ui/styles/theme-tokens.css'), 'utf8') : '';
    const defaultThemeCss = fs.existsSync(path.join(OUT, 'themes/default-theme/theme.css')) ? fs.readFileSync(path.join(OUT, 'themes/default-theme/theme.css'), 'utf8') : '';
    const inlineCssBlock = `<style id="tp-tokens-inline">${tokensCss}</style><style id="tp-default-theme-inline">${defaultThemeCss}</style><style id="tp-main-inline">${homeMainCss}</style><link id="tp-theme-stylesheet" rel="stylesheet" data-default-inlined="1">`;
    const bundleJsContent = fs.existsSync(path.join(OUT, 'bundle.min.js')) ? fs.readFileSync(path.join(OUT, 'bundle.min.js'), 'utf8') : '';
    const staticChunkPaths = [...new Set(Array.from(bundleJsContent.matchAll(/from\s*["'](\.\/chunks\/[^"']+\.js)["']/g), m => m[1]))];
    const preloadScriptTag = [`<link rel="modulepreload" fetchpriority="low" href="./bundle.min.js?v=${version}">`, ...staticChunkPaths.map(p => `<link rel="modulepreload" fetchpriority="low" href="${p}">`)].join('\n    ');
    const initialShellHtml = '<section class="tp-hist-shell" aria-labelledby="tp-hist-heading">'
        + '<header class="tp-hist-head"><div><span class="tp-eyebrow">Lưu trữ ngoại tuyến &amp; Đồng bộ</span>'
        + '<h2 id="tp-hist-heading">Chuyến đi của tôi</h2>'
        + '<p class="tp-lead">Quản lý các kế hoạch đã lưu, mở lại xem nhanh lịch trình hoặc sao lưu/đồng bộ dữ liệu.</p>'
        + '</div><button type="button" class="btn btn-accent" id="btn-hist-new">+ Lập chuyến mới</button></header>'
        + '<div class="tp-empty-card"><h3>Chưa có chuyến đi nào được lưu</h3>'
        + '<p class="tp-muted">Lập chuyến đi đầu tiên hoặc mở nhanh một hành trình mẫu để trải nghiệm ngay.</p>'
        + '<div class="tp-demo-section"><p class="tp-demo-heading">Hành trình mẫu dùng thử nhanh</p>'
        + '<div class="tp-demo-grid"><article class="tp-demo-card">'
        + '<div class="tp-hist-cover is-cover-shanghai" aria-hidden="true"></div>'
        + '<div class="tp-demo-card-body"><strong>TP. Hồ Chí Minh → Thượng Hải</strong>'
        + '<span class="tp-muted tp-mono">5 ngày · 2 khách</span>'
        + '<button type="button" class="btn btn-sm" data-demo-dest="shanghai">Mở xem thử</button>'
        + '</div></article></div></div></div></section>';
    const bustedHtml = fs.readFileSync(outHtmlPath, 'utf8')
        .replace(/^\s*<link rel="preload" as="style" href="\.\/core\/ui\/styles\/theme-tokens\.css">\r?\n/m, '')
        .replace(/^\s*<link rel="preload" as="style" href="\.\/themes\/default-theme\/theme\.css">\r?\n/m, '')
        .replace(/^\s*<link rel="stylesheet" href="\.\/core\/ui\/styles\/theme-tokens\.css">\r?\n/m, '')
        .replace(/^\s*<link id="tp-theme-stylesheet" rel="stylesheet" href="\.\/themes\/default-theme\/theme\.css">\r?\n/m, '')
        .replace('<link rel="stylesheet" href="./index.min.css">', inlineCssBlock)
        .replace('<tp-history-page id="el-history"></tp-history-page>', `<tp-history-page id="el-history" data-ssr-hydrate="1">${initialShellHtml}</tp-history-page>`)
        .replace('</head>', `    ${preloadScriptTag}\n</head>`)
        .replaceAll('src="./bundle.min.js"', `src="./bundle.min.js?v=${version}"`);
    fs.writeFileSync(outHtmlPath, bustedHtml, 'utf8');

    if (swTemplate) {
        const swRendered = renderServiceWorker(swTemplate, version, true, chunkManifest);
        if (swRendered.includes('__TP_CACHE_VERSION__')) {
            throw new Error('Rendered dist-web/sw.js still contains unresolved __TP_CACHE_VERSION__ token');
        }
        const coreMatch = swRendered.match(/const\s+CORE_ASSETS\s*=\s*\[([\s\S]*?)\];/);
        if (coreMatch) {
            const coreEntries = [...coreMatch[1].matchAll(/'(\.\/[^']+)'/g)].map(m => m[1]);
            for (const entry of coreEntries) {
                if (entry === './') continue;
                const fullAsset = path.join(OUT, entry.slice(2));
                if (!fs.existsSync(fullAsset)) {
                    throw new Error(`CORE_ASSETS entry missing from dist-web: ${entry}`);
                }
            }
        }
        fs.writeFileSync(path.join(OUT, 'sw.js'), swRendered, 'utf8');
    }

    console.log(`Built ${OUT} (cache: ${version})`);
}

buildAll().catch(err => {
    console.error(err);
    process.exit(1);
});
