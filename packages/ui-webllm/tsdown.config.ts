import { defineConfig } from 'tsdown';
export default defineConfig({
  entry: ['src/webllm.ts'],
  platform: 'browser',
  format: ['esm'],
  dts: true,
  tsconfig: 'tsconfig.json',
  external: ['@ai-sdk/provider', '@mlc-ai/web-llm', 'senars'],
  noExternal: [],
  publish: true,
  clean: true,
});
