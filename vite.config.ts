import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { rollupOptions: { input: 'template.html' }, modulePreload: { polyfill: false }, target: 'es2022' },
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' }
});
