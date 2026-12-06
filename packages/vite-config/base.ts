import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, mergeConfig, type UserConfig } from 'vite';

const __dirname = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const baseConfig = defineConfig({
  plugins: [tailwindcss()],
  resolve: {
    alias: {
      '@senars/ui-components': resolve(__dirname, 'ui-components/src'),
      '@senars/ui-server': resolve(__dirname, 'ui-server/src'),
    },
  },
  css: {
    transformer: 'lightningcss',
    lightningcss: {
      drafts: {
        customMedia: true,
      },
    },
  },
  build: {
    target: 'es2022',
    minify: 'esbuild',
    cssCodeSplit: true,
    modulePreload: {
      polyfill: false,
    },
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules')) {
            if (id.includes('lit')) return 'lit';
            if (id.includes('three')) return 'three';
            if (id.includes('cytoscape')) return 'cytoscape';
            if (id.includes('gsap')) return 'gsap';
            if (id.includes('chart.js')) return 'chartjs';
            if (id.includes('marked') || id.includes('dompurify') || id.includes('katex'))
              return 'vendor';
            if (
              id.includes('@preact/signals') ||
              id.includes('@tanstack/store') ||
              id.includes('zod')
            )
              return 'state';
            if (id.includes('@lit/')) return 'lit';
            return 'vendor';
          }
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    port: 5173,
    hmr: { port: 5173 },
  },
});

export function createConfig(overrides: UserConfig = {}): UserConfig {
  return mergeConfig(baseConfig, overrides);
}

export default baseConfig;
