import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Dev server on 4110, preview on 4111. Relative base, so the build runs from any folder or on GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: { port: 4110, strictPort: true },
  preview: { port: 4111, strictPort: true },
});
