import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { resolveAliases } from './vite.aliases';

const __dirname = dirname(fileURLToPath(import.meta.url));
const nodeBuiltinShim = resolve(__dirname, 'src/client/shims/node-builtins.ts');

const nodeBuiltinAliases = [
  { find: /^node:path$/, replacement: nodeBuiltinShim },
  { find: /^node:fs$/, replacement: nodeBuiltinShim },
  { find: /^node:fs\/promises$/, replacement: nodeBuiltinShim },
  { find: /^node:crypto$/, replacement: nodeBuiltinShim },
  { find: /^node:util$/, replacement: nodeBuiltinShim },
];

export default defineConfig({
  root: 'src/client',
  base: '/',
  resolve: {
    alias: [...resolveAliases, ...nodeBuiltinAliases],
  },
  plugins: [
    {
      name: 'resolve-core-imports',
      resolveId(source, importer) {
        // Skip nar package entirely for client build
        if (source === '@senars/nar' || source.startsWith('@senars/nar/')) {
          return { id: source, external: true };
        }
        return null;
      },
    },
  ],
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'src/client/apps/ask/index.html'),
        hud: resolve(__dirname, 'src/client/apps/hud/index.html'),
        spacegraph: resolve(__dirname, 'src/client/spacegraph/index.html'),
        ask: resolve(__dirname, 'src/client/apps/ask/index.html'),
        explore: resolve(__dirname, 'src/client/apps/explore/index.html'),
        notebook: resolve(__dirname, 'src/client/apps/notebook/index.html'),
        goals: resolve(__dirname, 'src/client/apps/goals/index.html'),
        console: resolve(__dirname, 'src/client/apps/console/index.html'),
        lab: resolve(__dirname, 'src/client/apps/lab/index.html'),
        studio: resolve(__dirname, 'src/client/apps/studio/index.html'),
      },
      output: {
        manualChunks: (id) => {
          if (id.includes('cytoscape')) return 'cytoscape';
          if (id.includes('lit')) return 'lit';
          if (id.includes('three')) return 'three';
          if (id.includes('gsap')) return 'gsap';
          if (
            id.includes('marked') ||
            id.includes('marked-highlight') ||
            id.includes('highlight') ||
            id.includes('dompurify')
          )
            return 'vendor';
        },
        // External globals for CDN/UMD fallback (not used in ESM build but kept for compatibility)
        globals: {
          three: 'THREE',
          cytoscape: 'cytoscape',
          gsap: 'gsap',
          lit: 'lit',
          'chart.js': 'Chart',
          katex: 'katex',
          'onnxruntime-web': 'ort',
          'three-mesh-bvh': 'ThreeMeshBVH',
        },
      },
      preserveEntrySignatures: 'strict',
      external: (id) => {
        // Internal packages (already externalized via resolve alias or should be)
        if (id === '@senars/nar' || id.startsWith('@senars/nar/')) return true;
        if (id.startsWith('@senars/core')) return true;
        if (id.startsWith('@senars/errors')) return true;
        if (id.startsWith('@senars/util')) return true;
        if (id.startsWith('@senars/types')) return true;
        if (id.includes('/nar/src/')) return true;

        // Heavy third-party deps — externalize to reduce bundle size
        // These are loaded via CDN or expected as globals in production
        // In ESM build, they become external imports; the host must provide them
        const heavyDeps = [
          'lit',
          'lit/',
          'cytoscape',
          'three',
          'three/',
          'gsap',
          'gsap/',
          'chart.js',
          'katex',
          'onnxruntime-web',
          'onnxruntime-web/',
          'three-mesh-bvh',
          'three-mesh-bvh/',
          '@mlc-ai/web-llm',
          '@mlc-ai/web-llm/',
          '@monaco-editor/loader',
          '@monaco-editor/loader/',
          'onnxruntime-web',
          'marked',
          'marked-highlight',
          'highlight.js',
          'dompurify',
          'mime-types',
          'katex',
        ];
        if (heavyDeps.some(dep => id === dep || id.startsWith(dep))) return true;

        // Native/Node-only modules
        if (id.includes('node-llama-cpp')) return true;
        if (id.includes('@node-llama-cpp')) return true;
        if (id.includes('ora')) return true;
        if (id.includes('cli-cursor')) return true;
        if (id.includes('signal-exit')) return true;
        if (id.includes('cross-spawn')) return true;
        if (id.includes('which')) return true;
        if (id.includes('isexe')) return true;
        if (id.includes('graceful-fs')) return true;
        if (id.includes('fs-extra')) return true;
        if (id.includes('jsonfile')) return true;
        if (id.includes('proper-lockfile')) return true;
        if (id.includes('simple-git')) return true;
        if (id.includes('stdin-discarder')) return true;
        if (id.includes('restore-cursor')) return true;
        if (id.includes('ansi-escapes')) return true;

        return false;
      },
    },
    target: 'es2020',
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: false,
        drop_debugger: true,
      },
    },
  },
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    port: 5173,
    hmr: { port: 5173 },
    proxy: {
      '/ws': { target: 'ws://localhost:3000', ws: true },
      '/test': { target: 'http://localhost:3000' },
    },
  },
});
