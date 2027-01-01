import { execFile, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify, stripVTControlCharacters } from 'node:util';

// MathJax 2 comes from the pinned `mathjax` npm package. app/index.html loads
// it with a classic <script src="js/mathjax/MathJax.js?config=...">, and
// vite.config.mjs serves the package at js/mathjax/ in the dev server and
// copies it to dist/js/mathjax/ in a build. These tests run the real Vite
// build and the real dev server and check that every file MathJax loads for
// the page's configuration is there, byte for byte the package's.

const root = path.resolve(__dirname, '../..');
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
const mathjaxDir = path.join(root, 'node_modules', 'mathjax');
const run = promisify(execFile);

/** The MathJax <script> tag of app/index.html: its src and inline text. */
function mathjaxScriptTag(html) {
  const tags = [
    ...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g),
  ].filter(([, attributes]) => /src="[^"]*MathJax\.js[^"]*"/.test(attributes));
  expect(tags).toHaveLength(1);
  const [, attributes, inlineText] = tags[0];
  const src = /src="([^"]*)"/.exec(attributes)[1];
  return { src, inlineText };
}

const indexHtml = readFileSync(path.join(root, 'app', 'index.html'), 'utf8');
const { src, inlineText } = mathjaxScriptTag(indexHtml);
const [scriptPath, query] = src.split('?');
const configName = new URLSearchParams(query).get('config');

/**
 * The files MathJax fetches, relative to its root, when it starts with the
 * page's configuration: the configuration file, then the jax and extensions
 * that file names, and the TeX web fonts HTML-CSS output uses.
 */
function filesMathJaxLoads() {
  const configFile = `config/${configName}.js`;
  const configText = readFileSync(path.join(mathjaxDir, configFile), 'utf8');
  const list = (key) => {
    const match = new RegExp(String.raw`^\s*${key}:\s*\[([^\]]*)\]`, 'm').exec(
      configText,
    );
    expect(match).not.toBeNull();
    return [...match[1].matchAll(/"([^"]+)"/g)].map(([, name]) => name);
  };
  const jax = list('jax');
  expect(jax).toEqual(['input/TeX', 'output/HTML-CSS']);
  return [
    'MathJax.js',
    configFile,
    ...jax.flatMap((name) => [`jax/${name}/config.js`, `jax/${name}/jax.js`]),
    'jax/element/mml/jax.js',
    ...list('extensions').map((name) => `extensions/${name}`),
    'fonts/HTML-CSS/TeX/woff/MathJax_Main-Regular.woff',
    'fonts/HTML-CSS/TeX/woff/MathJax_Math-Italic.woff',
    'jax/output/HTML-CSS/fonts/TeX/fontdata.js',
  ];
}

describe('app/index.html', () => {
  test('loads MathJax 2 from js/mathjax/ with the default configuration', () => {
    expect(scriptPath).toBe('js/mathjax/MathJax.js');
    expect(configName).toBe('default');
    expect(existsSync(path.join(mathjaxDir, `config/${configName}.js`))).toBe(
      true,
    );
  });

  test('leaves the MathJax script tag empty', () => {
    // MathJax 2 evaluates the text inside its own script tag as configuration,
    // so anything else there (such as another <script> tag) stops it starting.
    expect(inlineText.trim()).toBe('');
  });
});

describe('the mathjax npm package', () => {
  const packageJson = JSON.parse(
    readFileSync(path.join(root, 'package.json'), 'utf8'),
  );
  const lock = JSON.parse(
    readFileSync(path.join(root, 'package-lock.json'), 'utf8'),
  );

  test('is pinned to an exact MathJax 2 release with a locked integrity hash', () => {
    const pinned = packageJson.dependencies.mathjax;
    expect(pinned).toMatch(/^2\.\d+\.\d+$/);
    const locked = lock.packages['node_modules/mathjax'];
    expect(locked.version).toBe(pinned);
    expect(locked.integrity).toMatch(/^sha512-/);
    const installed = JSON.parse(
      readFileSync(path.join(mathjaxDir, 'package.json'), 'utf8'),
    );
    expect(installed.version).toBe(pinned);
  });

  test('has every file the page configuration loads', () => {
    for (const file of filesMathJaxLoads()) {
      expect(existsSync(path.join(mathjaxDir, file))).toBe(true);
    }
  });
});

describe('vite build', () => {
  let outDir;

  beforeAll(async () => {
    outDir = mkdtempSync(path.join(tmpdir(), 'skygraph-dist-'));
    await run(
      process.execPath,
      [
        viteBin,
        'build',
        '--outDir',
        outDir,
        '--emptyOutDir',
        '--logLevel',
        'error',
      ],
      { cwd: root },
    );
  }, 120_000);

  afterAll(() => {
    rmSync(outDir, { recursive: true, force: true });
  });

  test('keeps the MathJax script tag in the built page', () => {
    const built = readFileSync(path.join(outDir, 'index.html'), 'utf8');
    expect(mathjaxScriptTag(built).src).toBe(src);
  });

  test('copies the files MathJax loads, unchanged, to js/mathjax/', () => {
    for (const file of filesMathJaxLoads()) {
      const copied = readFileSync(path.join(outDir, scriptPath, '..', file));
      expect(copied.equals(readFileSync(path.join(mathjaxDir, file)))).toBe(
        true,
      );
    }
  });

  test('ships no package files MathJax does not load at run time', () => {
    const mathjaxOut = path.join(outDir, 'js', 'mathjax');
    for (const name of ['unpacked', 'test', 'package.json', 'latest.js']) {
      expect(existsSync(path.join(mathjaxOut, name))).toBe(false);
    }
    expect(existsSync(path.join(mathjaxOut, 'LICENSE'))).toBe(true);
  });
});

describe('vite dev server', () => {
  let server;
  let baseUrl;

  beforeAll(async () => {
    server = spawn(
      process.execPath,
      [viteBin, '--host', '127.0.0.1', '--port', '0', '--clearScreen', 'false'],
      { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    baseUrl = await new Promise((resolve, reject) => {
      let output = '';
      const onData = (chunk) => {
        output += chunk;
        // Strip colour codes before looking for the address Vite prints.
        const plain = stripVTControlCharacters(output);
        const match = /Local:\s+(http:\/\/127\.0\.0\.1:\d+)\//.exec(plain);
        if (match) resolve(match[1]);
      };
      server.stdout.on('data', onData);
      server.stderr.on('data', onData);
      server.on('exit', (code) =>
        reject(new Error(`vite exited with ${code}: ${output}`)),
      );
    });
  }, 60_000);

  afterAll(() => {
    server.kill();
  });

  test('serves the page MathJax script, with its query, from the package', async () => {
    const response = await fetch(`${baseUrl}/${src}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/javascript/);
    const body = Buffer.from(await response.arrayBuffer());
    expect(body.equals(readFileSync(path.join(mathjaxDir, 'MathJax.js')))).toBe(
      true,
    );
  });

  test('serves every file MathJax loads for the page configuration', async () => {
    for (const file of filesMathJaxLoads()) {
      const response = await fetch(`${baseUrl}/js/mathjax/${file}`);
      expect(response.status).toBe(200);
      const body = Buffer.from(await response.arrayBuffer());
      expect(body.equals(readFileSync(path.join(mathjaxDir, file)))).toBe(true);
    }
  });
});
