import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    cli: 'src/cli.ts',
  },
  platform: 'node',
  format: 'esm',
  dts: true,
  banner: '#!/usr/bin/env node',
  deps: {
    neverBundle: ['ws', 'hono', 'zod', '@opentelemetry/api', '@prometheus-io/client', 'bintrees', 'tdigest', '@senars/*'],
    alwaysBundle: ['@senars/contract', '@senars/contract/routes'],
  },
})