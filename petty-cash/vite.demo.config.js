// Test mode: swaps the live backend for an in-memory one so staff can try the
// whole flow safely. Nothing is sent to SharePoint, Notion or email.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const swapBackend = {
  name: 'swap-backend',
  enforce: 'pre',
  resolveId(source, importer) {
    if (importer && /[\\/]backend(\.js)?$/.test(source)) {
      return path.resolve(here, 'src/demo/backend.js');
    }
    return null;
  },
};
export default defineConfig({
  plugins: [swapBackend, react()],
  define: { __DEMO__: 'true' },
  build: { outDir: 'dist-demo', emptyOutDir: true, assetsInlineLimit: 100000000, cssCodeSplit: false },
});
