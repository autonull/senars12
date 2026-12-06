import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  platform: 'node',
  format: ['esm'],
  dts: true,
  tsconfig: 'tsconfig.build.json',
  external: [
    'senars',
    '@ai-sdk/provider-utils',
    'node-pty',
    'sharp',
    'canvas',
    'playwright-core',
    '@prometheus-io/client',
    'execa',
    'gif-encoder-2',
    'ulid',
    'zod',
    'node-llama-cpp',
  ],
  noExternal: [],
  publish: true,
  clean: true,
});