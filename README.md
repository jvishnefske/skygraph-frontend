# Skygraph Frontend

Client-side numerical analysis and mathematical visualization in the browser. Parse mathematical expressions, render them with MathJax, and compute results without server-side processing.

[![CI](https://github.com/jvishnefske/skygraph-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/jvishnefske/skygraph-frontend/actions/workflows/ci.yml)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](https://opensource.org/licenses/ISC)
[![Vue.js](https://img.shields.io/badge/Vue.js-3.x-4FC08D?logo=vue.js&logoColor=white)](https://vuejs.org/)
[![Vite](https://img.shields.io/badge/Vite-8.x-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)

## Quick Start

Requires the Node.js release named in `.nvmrc`.

```bash
npm ci
npm run dev
npm test
```

## Features

- Real-time mathematical expression parsing via MathLex
- LaTeX rendering with MathJax
- Interactive graphing with Chart.js
- Client-side numerical integration demonstrations
- Vue 3 + Vite modern build toolchain

## Status

The move from the jQuery/Grunt page to ES modules is in progress. The expression-to-JavaScript translator lives in `app/utils/mathParser.js` and is covered by tests, but `app/index.html` still loads the old classic scripts (`app/scripts/*.js`, now empty), so the page does not call it yet and `make build` bundles only the HTML and CSS, plus MathJax (below).

## Development

```bash
make install      # Install the locked dependencies (npm ci)
make test         # Run test suite
make coverage     # Run tests and enforce the coverage floor
make lint         # Run ESLint; warnings are errors
make format-check # Check formatting with Prettier
make format       # Format sources with Prettier
make build        # Build for production
make clean        # Clean build artifacts
```

`make all` runs everything CI runs.

## Quality gates

Every push to `main` and every pull request runs four jobs (`.github/workflows/ci.yml`); all of them must pass before a merge:

| Job        | Command             | Fails when                                                |
| ---------- | ------------------- | --------------------------------------------------------- |
| `test`     | `make test`         | a test fails                                              |
| `coverage` | `make coverage`     | coverage is below the floor in `jest.config.cjs`          |
| `format`   | `make format-check` | a file differs from Prettier's output                     |
| `lint`     | `make lint`         | ESLint reports an error or a warning (`--max-warnings 0`) |

Tool versions are pinned: Node by `.nvmrc`, everything else by `package-lock.json`. The coverage floor is the level measured when the gate was introduced; raise it when coverage goes up, never lower it. Third-party code vendored under `app/js` (MathLex, Chart.js) is the only code left out of linting, formatting and coverage.

### MathJax

MathJax 2 comes from the `mathjax` npm package, pinned to an exact version in
`package.json` (a runtime dependency) and locked with its integrity hash in
`package-lock.json`. `app/index.html` loads it the way MathJax 2 expects, with
`<script src="js/mathjax/MathJax.js?config=default"></script>`; keep that tag
empty, because MathJax 2 runs any text inside it as configuration.
`vite.config.mjs` (`vite-plugin-static-copy`) serves the package's run-time
files (`MathJax.js`, `config`, `extensions`, `fonts`, `jax`, `localization`,
`LICENSE`) at `js/mathjax/` in `npm run dev` and copies them to
`dist/js/mathjax/` in `npm run build`. `test/spec/mathjax.test.js` runs both and
checks every file the page configuration loads.

The npm package has no PNG image fonts (`fonts/HTML-CSS/TeX/png`); MathJax
only falls back to those in browsers without web-font support.

The MathJax 2.3 copy this replaced had a local fix to `\textcolor` (restore the
previous colour after it); MathJax 2.7.9 still has the original behaviour.

## Architecture

The application follows a "Functional Core, Imperative Shell" pattern:

- Pure mathematical functions for parsing and computation
- UI layer handles I/O and user interactions
- State managed immutably through Vue's reactivity system

## License

ISC
