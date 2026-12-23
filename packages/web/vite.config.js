import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: { alias: { 'react-compiler-runtime': 'react/compiler-runtime' } },
  build: {
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1000,
    license: { fileName: 'THIRD-PARTY-NOTICES.md' },
  },
});
