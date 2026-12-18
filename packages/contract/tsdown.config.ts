import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    routes: 'src/routes.ts',
    schemas: 'src/schemas.ts',
    client: 'src/client.ts',
  },
  platform: 'node',
  format: 'esm',
  dts: true,
})