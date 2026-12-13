'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { runRulesCheck } = require('../../scripts/checks/check-rules');
const { runPatternsCheck } = require('../../scripts/checks/check-patterns');
const { runDepsCheck } = require('../../scripts/checks/check-deps');
const { runI18nCheck } = require('../../scripts/checks/check-i18n');
const { runCssTokensCheck } = require('../../scripts/checks/check-css-tokens');
const { runDeadCodeCheck } = require('../../scripts/checks/check-dead-code');
const { runSecurityCheck } = require('../../scripts/checks/check-security-xss');
const { runDomContractsCheck } = require('../../scripts/checks/check-dom-contracts');
const { runStaticA11yPerf } = require('../../scripts/checks/check-a11y-perf-auto');
const { runPerfCheck } = require('../../scripts/checks/check-perf');

describe('UT: Pre-Flight Static, Dependency, i18n, Performance & A11y Check Scripts', () => {
    it('passes all 10 workspace static checkers with 0 errors', () => {
        const checks = [
            ['rules', runRulesCheck()],
            ['patterns', runPatternsCheck()],
            ['deps', runDepsCheck()],
            ['i18n', runI18nCheck()],
            ['css-tokens', runCssTokensCheck()],
            ['dead-code', runDeadCodeCheck()],
            ['security', runSecurityCheck()],
            ['dom', runDomContractsCheck()],
            ['a11y-perf', runStaticA11yPerf()],
            ['perf', runPerfCheck()],
        ];
        for (const [name, res] of checks) {
            const errors = (res.findings || []).filter((f) => f.severity === 'error');
            assert.deepEqual(errors, [], `${name} reported unexpected errors: ${JSON.stringify(errors)}`);
        }
    });
});
