import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: './tests/e2e',
    timeout: 60_000,
    expect: { timeout: 10_000 },
    retries: 0,
    workers: 1,
    reporter: [['list']],
    use: {
        baseURL: 'http://127.0.0.1:3730',
        trace: 'off',
        actionTimeout: 10_000
    },
    webServer: {
        command: 'node server.js',
        url: 'http://127.0.0.1:3730',
        reuseExistingServer: true,
        timeout: 30_000,
        stdout: 'ignore',
        stderr: 'ignore'
    },
    projects: [
        {
            name: 'Desktop',
            use: {
                ...devices['Desktop Chrome'],
                viewport: { width: 1440, height: 900 }
            }
        },
        {
            name: 'iPhone 14 Pro',
            use: {
                ...devices['iPhone 14 Pro'],
                browserName: 'chromium',
                hasTouch: true,
                isMobile: true
            }
        },
        {
            name: 'iPhone 15 Pro',
            use: {
                ...devices['iPhone 15 Pro'],
                browserName: 'chromium',
                hasTouch: true,
                isMobile: true
            }
        }
    ]
});
