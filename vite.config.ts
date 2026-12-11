import { defineConfig } from 'vite';

export default defineConfig({
  base: '/thaw/',
  build: { target: 'es2020', cssCodeSplit: false },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
