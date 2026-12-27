import http from 'node:http';
import path from 'node:path';

const HOST = '127.0.0.1';
const PORT = 3730;

function isServerListening(): Promise<boolean> {
    return new Promise(resolve => {
        const req = http.get({ host: HOST, port: PORT, path: '/', timeout: 1000 }, res => {
            res.resume();
            resolve(true);
        });
        req.on('error', () => resolve(false));
        req.on('timeout', () => { req.destroy(); resolve(false); });
    });
}

export default async function globalSetup(): Promise<() => Promise<void>> {
    if (!process.env.CI && await isServerListening()) {
        return async () => {};
    }

    const serverPath = path.resolve(__dirname, '../../../server.js');
    const { server, stopEsbuild } = require(serverPath) as {
        server: http.Server & { closeAllConnections?: () => void };
        stopEsbuild?: () => Promise<void>;
    };

    if (!server.listening) {
        await new Promise<void>((resolve, reject) => {
            server.once('error', reject);
            server.listen(PORT, HOST, () => {
                server.off('error', reject);
                resolve();
            });
        });
    }

    return async () => {
        server.closeAllConnections?.();
        await new Promise<void>(resolve => {
            const timer = setTimeout(resolve, 1500);
            timer.unref?.();
            server.close(() => {
                clearTimeout(timer);
                resolve();
            });
        });
        if (stopEsbuild) await stopEsbuild();
    };
}
