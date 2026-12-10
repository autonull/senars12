import baseConfig from '../packages/vite-config/base.ts';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { resolveAliases } from './vite.aliases.ts';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { mergeConfig } from 'vite';

const __dirname = dirname(fileURLToPath(import.meta.url));
const nodeBuiltinShim = resolve(__dirname, 'src/client/shims/node-builtins.ts');

const nodeBuiltinAliases = [
  { find: /^node:path$/, replacement: nodeBuiltinShim },
  { find: /^node:fs$/, replacement: nodeBuiltinShim },
  { find: /^node:fs\/promises$/, replacement: nodeBuiltinShim },
  { find: /^node:crypto$/, replacement: nodeBuiltinShim },
  { find: /^node:util$/, replacement: nodeBuiltinShim },
];

export default mergeConfig(baseConfig, {
  root: 'src/client',
  base: '/',
  plugins: [
    tailwindcss(),
    {
      name: 'resolve-core-imports',
      resolveId(source, importer) {
        if (source === '@senars/nar' || source.startsWith('@senars/nar/')) {
          return { id: source, external: true };
        }
        return null;
      },
    },
  ],
  resolve: {
    alias: [
      { find: '@senars/terms/reduce-task', replacement: resolve(__dirname, '../packages/terms/src/reduce-task.ts') },
      { find: '@senars/core/verify-derivation', replacement: resolve(__dirname, '../packages/verification/src/verify-derivation.ts') },
      { find: '@senars/core/lens-schema', replacement: resolve(__dirname, '../packages/protocol/src/lens-schema.ts') },
      { find: '@senars/core/protocol', replacement: resolve(__dirname, '../packages/protocol/src/index.ts') },
      { find: '@senars/core/schemas', replacement: resolve(__dirname, '../packages/schemas/src/index.ts') },
      { find: '@senars/util/event-sink', replacement: resolve(__dirname, '../packages/util/src/event-sink.ts') },
      { find: '@senars/events/event-bus', replacement: resolve(__dirname, '../packages/events/src/event-bus.ts') },
      { find: '@senars/bag/registration', replacement: resolve(__dirname, '../packages/bag/src/registration.ts') },
      { find: '@senars/errors/error', replacement: resolve(__dirname, '../packages/errors/src/error.ts') },
      { find: '@senars/errors/senars-error', replacement: resolve(__dirname, '../packages/errors/src/senars-error.ts') },
      { find: '@senars/config/bound-table', replacement: resolve(__dirname, '../packages/config/src/bound-table.ts') },
      { find: '@senars/util/collections/iteration', replacement: resolve(__dirname, '../packages/util/src/collections/iteration.ts') },
      { find: '@senars/util/collections/set-map', replacement: resolve(__dirname, '../packages/util/src/collections/set-map.ts') },
      { find: '@senars/util/primitives', replacement: resolve(__dirname, '../packages/util/src/primitives.ts') },
      ...resolveAliases.filter(
        (a) => typeof a.find !== 'string' && (String(a.replacement).includes('$') || existsSync(a.replacement as string))
      ),
      ...resolveAliases
        .filter((a) => typeof a.find === 'string' && existsSync(a.replacement as string))
        .sort((a, b) => (b.find as string).length - (a.find as string).length),
      ...nodeBuiltinAliases,
      {
        find: '@senars/ui-server',
        replacement: resolve(__dirname, '../../packages/ui-server/src'),
      },
    ],
  },
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'src/client/index.html'),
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
      preserveEntrySignatures: 'strict',
      external: (id) => {
        if (id === '@senars/nar' || id.startsWith('@senars/nar/')) return true;
        if (id.startsWith('@senars/core')) return true;
        if (id.startsWith('@senars/errors')) return true;
        if (id.startsWith('@senars/util')) return true;
        if (id.startsWith('@senars/types')) return true;
        if (id.startsWith('@senars/ui-contract')) return true;
        if (id.includes('/nar/src/')) return true;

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
          'marked',
          'marked-highlight',
          'highlight.js',
          'dompurify',
          'mime-types',
          '@spacegraphjs/turn-map',
          '@spacegraphjs/svg-renderer',
          '@spacegraphjs/shared',
          'spacegraphjs',
          'spacegraphjs/',
        ];
        if (heavyDeps.some((dep) => id === dep || id.startsWith(dep))) return true;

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
    target: 'es2022',
    minify: 'esbuild',
  },
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    port: 5173,
    hmr: { port: 5173 },
    proxy: {
      '/ws': { target: 'ws://localhost:3000', ws: true },
      '/test': { target: 'http://localhost:3000' },
      '/api': { target: 'http://localhost:3000' },
      '/projection': { target: 'http://localhost:3000' },
      '/health': { target: 'http://localhost:3000' },
    },
  },
});
