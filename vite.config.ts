import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * The built studio runs only its own scripts: no inline script, no eval, nothing from elsewhere. Built only,
 * because the dev server injects inline scripts for hot reload. Images may be data: and blob: URLs, which the
 * PNG and SVG export and the QR code use.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const contentSecurityPolicy = (): Plugin => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
});

// Dev server on 4110, preview on 4111. Relative base, so the build runs from any folder or on GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), contentSecurityPolicy()],
  server: { port: 4110, strictPort: true },
  preview: { port: 4111, strictPort: true },
});
