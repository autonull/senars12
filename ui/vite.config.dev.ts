import { mergeConfig } from 'vite';
import baseConfig from './vite.config';

export default mergeConfig(baseConfig, {
  mode: 'development',
  build: {
    minify: false,
    sourcemap: true,
  },
  server: {
    hmr: { overlay: true },
  },
});
