module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/**/*.test.js'],
  setupFiles: ['<rootDir>/test/setup/mathlex.cjs'],

  // app/js/mathjax holds ~31k files; keep Jest from crawling them.
  modulePathIgnorePatterns: ['<rootDir>/app/js/mathjax/', '<rootDir>/dist/'],
  // The vendored MathLex bundle is already plain ES5; load it untransformed.
  transformIgnorePatterns: ['/node_modules/', '<rootDir>/app/js/mathlex\\.js$'],

  // Every first-party source file counts, whether or not a test imports it,
  // so untested new code lowers the figure instead of hiding from it. The
  // only exclusions are third-party files checked into the tree verbatim
  // (MathJax, the MathLex bundle, minified Chart.js), which are not ours to
  // test.
  collectCoverageFrom: [
    'app/**/*.js',
    '!app/js/mathjax/**',
    '!app/js/mathlex.js',
    '!app/js/Chart.min.js',
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'json-summary'],

  // Coverage floor: the run fails if coverage drops below these figures.
  // They are the values measured when the gate was introduced (lines 144/156,
  // statements 148/160, functions 7/7, branches 144/155); raise them as
  // coverage improves, never lower them.
  coverageThreshold: {
    global: {
      lines: 92.3,
      statements: 92.5,
      functions: 100,
      branches: 92.9,
    },
  },
};
