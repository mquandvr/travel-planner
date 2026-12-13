'use strict';

const fs = require('fs');
const path = require('path');

function discoverManifests(srcDir, kind) {
    const dir = path.join(srcDir, kind);
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { withFileTypes: true })
        .filter(d => d.isDirectory())
        .map(d => ({ id: d.name, absPath: path.join(dir, d.name, 'manifest.ts') }))
        .filter(item => fs.existsSync(item.absPath))
        .sort((a, b) => a.id.localeCompare(b.id));
}

function createPluginDiscoveryPlugin(srcDir, defaultTheme = 'default-theme') {
    const themes = discoverManifests(srcDir, 'themes')
        .sort((a, b) => (a.id === defaultTheme ? -1 : b.id === defaultTheme ? 1 : a.id.localeCompare(b.id)));
    const events = discoverManifests(srcDir, 'events');

    const map = new Map([
        ['virtual:theme-manifests', themes],
        ['virtual:event-manifests', events]
    ]);

    return {
        name: 'plugin-discovery',
        setup(build) {
            build.onResolve({ filter: /^virtual:(theme|event)-manifests$/ }, args => ({
                path: args.path,
                namespace: 'plugin-discovery'
            }));
            build.onLoad({ filter: /.*/, namespace: 'plugin-discovery' }, args => {
                const list = map.get(args.path) || [];
                const contents = list.map(i => `import ${JSON.stringify(i.absPath.replace(/\\/g, '/'))};`).join('\n') || 'export {};';
                return { contents, loader: 'ts', resolveDir: srcDir };
            });
        }
    };
}

module.exports = { discoverManifests, createPluginDiscoveryPlugin };
