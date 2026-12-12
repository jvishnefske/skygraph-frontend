import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    // Third-party code checked into the tree verbatim (minified bundles and
    // the MathJax distribution) plus generated output. None of it is ours to
    // restyle or fix, so it is not linted. Everything else under the
    // repository root is.
    ignores: [
      'app/js/mathjax/**',
      'app/js/mathlex.js',
      'app/js/Chart.min.js',
      'coverage/**',
      'dist/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['app/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        // Loaded by a <script> tag (app/js/mathlex.js) before our modules.
        MathLex: 'readonly',
      },
    },
  },
  {
    files: ['test/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      // Jest runs the tests in Node (testEnvironment: 'node').
      globals: { ...globals.node, ...globals.jest },
    },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node },
    },
  },
];
