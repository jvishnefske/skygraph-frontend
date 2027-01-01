import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

// The application entry point (index.html) lives in app/, not the repository
// root, so point Vite there and emit the production bundle to <repo>/dist.
//
// index.html loads MathJax 2 with a classic <script src="js/mathjax/...">.
// MathJax comes from the pinned `mathjax` npm package; this serves its runtime
// files at js/mathjax/ in the dev server and copies them to dist/js/mathjax/
// in a build. Paths are relative to the Vite root (app/).
export default defineConfig({
  root: 'app',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
  plugins: [
    viteStaticCopy({
      targets: [
        {
          src: '../node_modules/mathjax/{MathJax.js,LICENSE,config,extensions,fonts,jax,localization}',
          dest: 'js/mathjax',
          rename: { stripBase: 2 },
        },
      ],
    }),
  ],
});
