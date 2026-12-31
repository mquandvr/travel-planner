import tseslint from 'typescript-eslint';
import unicorn from 'eslint-plugin-unicorn';
import html from '@html-eslint/eslint-plugin';

export default [
  {
    ignores: ['node_modules/**', 'dist/**', 'dist-web/**', 'build/**'],
  },
  {
    files: ['**/*.ts'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        projectService: {
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 24,
          allowDefaultProject: [
            'playwright.config.ts',
            'tests/e2e/iphone-touch-and-full-flow.spec.ts',
            'tests/e2e/full-matrix-and-audit.spec.ts',
            'tests/e2e/no-full-rerender.spec.ts',
            'tests/e2e/viewport-budget.spec.ts',
            'tests/e2e/city-combobox.spec.ts',
            'tests/e2e/full-site-audit.spec.ts',
            'tests/e2e/offline-skeleton-placeholder.spec.ts',
            'tests/e2e/random-user-journey.spec.ts',
            'tests/e2e/split-map-drawer-scroll-lock.spec.ts',
            'tests/e2e/long-list-scroll-and-layout.spec.ts',
            'tests/e2e/adaptive-three-platform-shell.spec.ts',
            'tests/e2e/desktop-workspace-shell.spec.ts',
            'tests/e2e/history-import-mobile-lock.spec.ts',
            'tests/e2e/two-mode-list-map-qa.spec.ts',
            'tests/e2e/clean-import-mobile-parity.spec.ts',
            'tests/e2e/fixtures/trip-fixtures.ts',
            'tests/e2e/fixtures/random-journey.helper.ts',
            'tests/e2e/fixtures/place-actions-audit.helper.ts',
            'tests/e2e/fixtures/v8-coverage.fixture.ts',
            'tests/e2e/fixtures/e2e-server.setup.ts',
            'tests/e2e/fixtures/itinerary-price-audit.helper.ts',
          ],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      unicorn,
    },
    rules: {
      'unicorn/filename-case': [
        'error',
        {
          case: 'kebabCase',
        },
      ],
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: 'default',
          format: ['camelCase'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'variable',
          format: ['camelCase'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'variable',
          modifiers: ['const', 'global'],
          types: ['string', 'number'],
          format: ['UPPER_CASE'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'variable',
          modifiers: ['const', 'global'],
          format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'function',
          format: ['camelCase'],
        },
        {
          selector: 'parameter',
          format: ['camelCase'],
          leadingUnderscore: 'allow',
        },
        {
          selector: ['classProperty', 'parameterProperty'],
          format: ['camelCase'],
          leadingUnderscore: 'allow',
        },
        {
          selector: ['objectLiteralProperty', 'typeProperty'],
          format: ['camelCase', 'snake_case'],
          leadingUnderscore: 'allow',
        },
        {
          selector: ['objectLiteralProperty', 'typeProperty'],
          modifiers: ['requiresQuotes'],
          format: null,
        },
        {
          selector: 'variable',
          types: ['boolean'],
          format: ['PascalCase'],
          prefix: ['is', 'has', 'should', 'can'],
          leadingUnderscore: 'allow',
        },
        {
          selector: ['classProperty', 'parameterProperty', 'parameter'],
          types: ['boolean'],
          format: ['PascalCase'],
          prefix: ['is', 'has', 'should', 'can'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'variable',
          modifiers: ['const', 'global'],
          types: ['function'],
          format: ['camelCase'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'variable',
          modifiers: ['const', 'global'],
          types: ['boolean'],
          format: ['UPPER_CASE'],
          prefix: ['IS_', 'HAS_', 'SHOULD_', 'CAN_'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'enumMember',
          format: ['UPPER_CASE'],
        },
        {
          selector: ['class', 'typeAlias', 'typeParameter'],
          format: ['PascalCase'],
        },
        {
          selector: 'interface',
          format: ['PascalCase'],
          custom: {
            regex: '^I[A-Z]',
            match: false,
          },
        },
        {
          selector: 'import',
          format: ['camelCase', 'PascalCase'],
        },
      ],
    },
  },
  {
    files: ['**/*.html'],
    plugins: {
      html,
      unicorn,
    },
    language: 'html/html',
    rules: {
      'unicorn/filename-case': [
        'error',
        {
          case: 'kebabCase',
        },
      ],
      'html/id-naming-convention': ['error', 'kebab-case'],
      'html/no-duplicate-id': 'error',
      'html/no-duplicate-class': 'error',
    },
  },
];
