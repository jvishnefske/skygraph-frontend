module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/**/*.test.js'],
  setupFiles: ['<rootDir>/test/setup/mathlex.cjs'],

  // Keep Jest from picking up a production build.
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  // The vendored MathLex bundle is already plain ES5; load it untransformed.
  transformIgnorePatterns: ['/node_modules/', '<rootDir>/app/js/mathlex\\.js$'],

  // Every first-party source file counts, whether or not a test imports it,
  // so untested new code lowers the figure instead of hiding from it. The
  // only exclusions are third-party files checked into the tree verbatim
  // (the MathLex bundle, minified Chart.js), which are not ours to test.
  // MathJax is not in the tree: it comes from the mathjax npm package.
  collectCoverageFrom: [
    'app/**/*.js',
    '!app/js/mathlex.js',
    '!app/js/Chart.min.js',
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'json-summary'],

  // Coverage floor: the run fails if coverage drops below these figures.
  // They are the values last measured (lines 158/168, statements 162/172,
  // functions 11/11, branches 157/166); raise them as coverage improves,
  // never lower them.
  coverageThreshold: {
    global: {
      lines: 94,
      statements: 94.1,
      functions: 100,
      branches: 94.5,
    },
  },
};
