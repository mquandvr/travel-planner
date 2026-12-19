'use strict';

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');
const { createPluginDiscoveryPlugin } = require('./plugin-discovery');
const { computeProdVersion, renderServiceWorker } = require('./cache-version');

const ROOT = path.resolve(__dirname, '..');
const SRC  = path.join(ROOT, 'src');
const OUT  = path.join(ROOT, 'dist-web');

async function buildAll() {
    fs.rmSync(OUT, { recursive: true, force: true });
    fs.mkdirSync(OUT, { recursive: true });

    await esbuild.build({
        entryPoints: [path.join(SRC, 'main.ts')],
        outfile: path.join(OUT, 'bundle.min.js'),
        bundle: true,
        minify: true,
        format: 'iife',
        target: 'es2021',
        define: {
            __TP_STATIC_MODE__: 'false',
            __TP_CLOUD_PROXY_URL__: JSON.stringify(process.env.CLOUD_PROXY_URL || ''),
            __TP_CLOUD_SYNC_KEY__: JSON.stringify(process.env.CLOUD_SYNC_KEY || '')
        },
        plugins: [createPluginDiscoveryPlugin(SRC)]
    });

    await esbuild.build({
        entryPoints: [path.join(SRC, 'main.css')],
        outfile: path.join(OUT, 'index.min.css'),
        bundle: true,
        minify: true
    });

    const tokensIn = path.join(SRC, 'core', 'ui', 'styles', 'theme-tokens.css');
    if (fs.existsSync(tokensIn)) {
        const tokensOut = path.join(OUT, 'core', 'ui', 'styles');
        fs.mkdirSync(tokensOut, { recursive: true });
        await esbuild.build({
            entryPoints: [tokensIn],
            outfile: path.join(tokensOut, 'theme-tokens.css'),
            bundle: true,
            minify: true
        });
    }

    let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
    html = html
        .replace(/href="\.?\/?main\.css"/, 'href="./index.min.css"')
        .replace(/src="\.?\/?main\.ts"/, 'src="./bundle.min.js"');
    fs.writeFileSync(path.join(OUT, 'index.html'), html, 'utf8');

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
    if (fs.existsSync(assetsIn)) {
        fs.cpSync(assetsIn, path.join(OUT, 'assets'), { recursive: true });
    }
    for (const extraFile of ['manifest.webmanifest']) {
        const srcFile = path.join(SRC, extraFile);
        if (fs.existsSync(srcFile)) {
            fs.copyFileSync(srcFile, path.join(OUT, extraFile));
        }
    }

    const version = computeProdVersion(OUT);
    const outHtmlPath = path.join(OUT, 'index.html');
    const preloadScriptTag = `<link rel="preload" as="style" href="./index.min.css?v=${version}">\n    <link rel="preload" as="script" href="./bundle.min.js?v=${version}">`;
    const bustedHtml = fs.readFileSync(outHtmlPath, 'utf8')
        .replace('</head>', `    ${preloadScriptTag}\n</head>`)
        .replaceAll('href="./index.min.css"', `href="./index.min.css?v=${version}"`)
        .replaceAll('src="./bundle.min.js"', `src="./bundle.min.js?v=${version}"`)
        .replaceAll('href="./core/ui/styles/theme-tokens.css"', `href="./core/ui/styles/theme-tokens.css?v=${version}"`)
        .replaceAll('href="./themes/default-theme/theme.css"', `href="./themes/default-theme/theme.css?v=${version}"`);
    fs.writeFileSync(outHtmlPath, bustedHtml, 'utf8');

    const swIn = path.join(SRC, 'sw.js');
    if (fs.existsSync(swIn)) {
        const swRendered = renderServiceWorker(fs.readFileSync(swIn, 'utf8'), version, true);
        fs.writeFileSync(path.join(OUT, 'sw.js'), swRendered, 'utf8');
    }

    console.log(`Built ${OUT} (cache: ${version})`);
}

buildAll().catch(err => {
    console.error(err);
    process.exit(1);
});
