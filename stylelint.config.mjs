/** @type {import('stylelint').Config} */
export default {
  extends: ['stylelint-config-standard'],
  ignoreFiles: ['node_modules/**', 'dist/**', 'dist-web/**', 'build/**'],
  rules: {
    'selector-class-pattern': '^[a-z][a-z0-9]*(-[a-z0-9]+)*$',
    'selector-id-pattern': '^[a-z][a-z0-9]*(-[a-z0-9]+)*$',
    'custom-property-pattern': '^[a-z][a-z0-9]*(-[a-z0-9]+)*$',
    'keyframes-name-pattern': '^[a-z][a-z0-9]*(-[a-z0-9]+)*$',
    'declaration-block-single-line-max-declarations': null,
    'no-descending-specificity': null,
    'declaration-property-value-keyword-no-deprecated': null,
  },
};
