import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/server/index.ts'],
  outDir: 'dist/server',
  format: 'esm',
  target: 'es2022',
  clean: true,
  // Server bundle ships no .d.ts (staged types point at src, ADR 0010);
  // dts emit would also trip TS2883 on inferred `tool()` types in deps.
  dts: false,
  // Vite 8 imports its optional devtools config dynamically. The server build
  // bundles Vite, but not the devtools; leave the optional import to runtime.
  // Native bindings stay external: bundled copies break their
  // package-relative .node paths (onnxruntime binding loader).
  external: ['@vitejs/devtools/config', 'onnxruntime-node', 'node-llama-cpp', 'sharp'],
});
