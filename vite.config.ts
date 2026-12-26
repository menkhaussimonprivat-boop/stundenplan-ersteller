import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build`         → dist/        (normaler Vite-Build für einen Webserver)
// `npm run build:single`  → dist-single/ (eine einzige HTML-Datei, läuft per Doppelklick offline)
export default defineConfig(({ mode }) => ({
  // Relative Pfade, weil GitHub Pages die App unter /<Repository>/ ausliefert.
  base: './',
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  worker: { format: 'iife' },
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
}));
