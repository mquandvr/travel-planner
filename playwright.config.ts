import { defineConfig, devices } from '@playwright/test';

const iPadTabletDevice = {
    ...devices['iPad Mini'],
    browserName: 'webkit' as const,
    viewport: { width: 834, height: 1194 },
    isMobile: true,
    hasTouch: true
};

export default defineConfig({
    testDir: './tests/e2e',
    fullyParallel: true,
    timeout: 60_000,
    globalTimeout: process.env.CI ? 10 * 60_000 : 12 * 60_000,
    expect: { timeout: 10_000 },
    retries: 0,
    workers: process.env.CI ? 2 : 4,
    reporter: [['list']],
    use: {
        baseURL: 'http://127.0.0.1:3730',
        trace: 'off',
        actionTimeout: 10_000,
        navigationTimeout: 15_000
    },
    globalSetup: './tests/e2e/fixtures/e2e-server.setup.ts',
    projects: [
        {
            name: 'desktop',
            use: {
                ...devices['Desktop Chrome'],
                viewport: { width: 1440, height: 900 }
            }
        },
        {
            name: 'tablet',
            use: iPadTabletDevice
        },
        {
            name: 'mobile',
            use: {
                ...devices['iPhone 14'],
                browserName: 'webkit',
                viewport: { width: 375, height: 812 },
                isMobile: true,
                hasTouch: true
            }
        }
    ]
});
