import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts', 'src/core/index.ts', 'src/framework/index.ts', 'src/modulation/index.ts'],
  platform: 'neutral',
  format: ['esm'],
  dts: true,
  clean: true,
});
