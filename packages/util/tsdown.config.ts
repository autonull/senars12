import { defineConfig } from 'tsdown'
import { globSync } from 'glob'

const entries = globSync('src/**/*.ts', { ignore: ['src/**/*.test.ts', 'src/**/*.spec.ts'] }).reduce((acc, file) => {
  const name = file.replace('src/', '').replace('.ts', '')
  acc[name] = file
  return acc
}, {} as Record<string, string>)

export default defineConfig({
  entry: entries,
  platform: 'node',
  format: 'esm',
  dts: true,
  deps: {
    neverBundle: ['zod', 'ulid'],
    alwaysBundle: ['@senars/*'],
  },
})