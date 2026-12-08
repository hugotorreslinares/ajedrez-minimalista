import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' para que funcione en GitHub Pages (subruta del repo) y en local.
export default defineConfig({
  base: './',
  plugins: [react()],
});
