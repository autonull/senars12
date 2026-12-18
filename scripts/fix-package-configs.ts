#!/usr/bin/env node --experimental-strip-types

import { readdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';

const ROOT = '/home/me/senars12';
const PACKAGES_DIR = join(ROOT, 'packages');

function getPackages(): string[] {
  return readdirSync(PACKAGES_DIR, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name)
    .filter(name => !name.startsWith('.'));
}

function fixPackageConfig(pkgName: string): void {
  const pkgDir = join(PACKAGES_DIR, pkgName);
  const pkgJsonPath = join(pkgDir, 'package.json');
  
  if (!existsSync(pkgJsonPath)) return;
  
  const content = readFileSync(pkgJsonPath, 'utf-8');
  const pkg = JSON.parse(content);
  
  let changed = false;
  
  // Fix main
  if (pkg.main?.startsWith('./src/')) {
    pkg.main = pkg.main.replace('./src/', './dist/').replace('.ts', '.mjs');
    changed = true;
  }
  
  // Fix types
  if (pkg.types?.startsWith('./src/')) {
    pkg.types = pkg.types.replace('./src/', './dist/').replace('.ts', '.d.mts');
    changed = true;
  }
  
  // Fix exports
  if (pkg.exports) {
    const fixExport = (exp: any): any => {
      if (typeof exp === 'string' && exp.startsWith('./src/')) {
        return exp.replace('./src/', './dist/').replace('.ts', '.mjs');
      }
      if (typeof exp === 'object' && exp !== null) {
        const result: any = {};
        for (const [k, v] of Object.entries(exp)) {
          if (typeof v === 'string' && v.startsWith('./src/')) {
            result[k] = v.replace('./src/', './dist/').replace('.ts', '.mjs');
          } else if (typeof v === 'object' && v !== null) {
            result[k] = fixExport(v);
          } else {
            result[k] = v;
          }
        }
        return result;
      }
      return exp;
    };
    
    const newExports = fixExport(pkg.exports);
    if (JSON.stringify(newExports) !== JSON.stringify(pkg.exports)) {
      pkg.exports = newExports;
      changed = true;
    }
  }
  
  // Add build script if missing
  if (!pkg.scripts?.build) {
    pkg.scripts = pkg.scripts || {};
    pkg.scripts.build = 'tsdown';
    changed = true;
  }
  
  // Add files field
  if (!pkg.files) {
    pkg.files = ['dist'];
    changed = true;
  }
  
  if (changed) {
    writeFileSync(pkgJsonPath, JSON.stringify(pkg, null, 2) + '\n');
    console.log(`Fixed: ${pkgName}`);
  }
}

function createTsdownConfig(pkgName: string): void {
  const pkgDir = join(PACKAGES_DIR, pkgName);
  const tsdownPath = join(pkgDir, 'tsdown.config.ts');
  
  // Skip if already exists
  if (existsSync(tsdownPath)) return;
  
  const srcDir = join(pkgDir, 'src');
  if (!existsSync(srcDir)) return;
  
  // Check if it has a main index.ts
  const hasMainIndex = existsSync(join(srcDir, 'index.ts'));
  
  let config: string;
  
  if (hasMainIndex) {
    config = `import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: 'src/index.ts',
  platform: 'node',
  format: 'esm',
  dts: true,
  deps: {
    neverBundle: ['zod', '@opentelemetry/api'],
  },
});
`;
  } else {
    // Multi-entry for packages like util
    config = `import { defineConfig } from 'tsdown'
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
    neverBundle: ['@senars/errors', 'zod', 'ulid'],
  },
});
`;
  }
  
  writeFileSync(tsdownPath, config);
  console.log(`Created tsdown.config.ts: ${pkgName}`);
}

const packages = getPackages();
console.log(`Processing ${packages.length} packages...`);

for (const pkg of packages) {
  fixPackageConfig(pkg);
  createTsdownConfig(pkg);
}

console.log('Done!');