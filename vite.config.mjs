import { defineConfig } from 'vite';

// The application entry point (index.html) lives in app/, not the repository
// root, so point Vite there and emit the production bundle to <repo>/dist.
export default defineConfig({
  root: 'app',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
});
