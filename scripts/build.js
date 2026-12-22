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

    await esbuild.build({
        entryPoints: [path.join(SRC, 'main.css')],
        outfile: path.join(OUT, 'index.min.css'),
        bundle: true,
        minify: true
    });

    const itineraryCssIn = path.join(SRC, 'features/itinerary/ui/itinerary.bundle.css');
    if (fs.existsSync(itineraryCssIn)) {
        await esbuild.build({
            entryPoints: [itineraryCssIn],
            outfile: path.join(OUT, 'itinerary.min.css'),
            bundle: true,
            minify: true
        });
    }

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
    for (const extraFile of ['manifest.webmanifest', 'sw-register.js', 'ui-preferences-boot.js']) {
        const srcFile = path.join(SRC, extraFile);
        if (fs.existsSync(srcFile)) {
            fs.copyFileSync(srcFile, path.join(OUT, extraFile));
        }
    }

    const version = computeProdVersion(OUT);
    const outHtmlPath = path.join(OUT, 'index.html');
    const preloadScriptTag = `<link rel="modulepreload" href="./bundle.min.js?v=${version}">`;
    const bustedHtml = fs.readFileSync(outHtmlPath, 'utf8')
        .replace('<link rel="stylesheet" href="./index.min.css">', `<link rel="preload" as="style" href="./index.min.css?v=${version}">\n    <link rel="stylesheet" href="./index.min.css?v=${version}">`)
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
