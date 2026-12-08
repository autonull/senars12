#!/usr/bin/env node
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const PACKAGES_DIR = '/home/me/senars12/packages';
const ROOT_PACKAGE = '/home/me/senars12/package.json';

// Packages that should be updated to be publishable
const PUBLISHABLE_PACKAGES = [
  'errors',
  'util',
  'events',
  'config',
  'budget',
  'types',
  'schemas',
  'generated',
  'terms',
  'kernel',
  'surface',
  'admit',
  'genome',
  'mining',
  'worlds',
  'ui-contract',
];

function updatePackage(pkgName: string) {
  const pkgPath = join(PACKAGES_DIR, pkgName, 'package.json');
  try {
    const content = readFileSync(pkgPath, 'utf-8');
    const pkg = JSON.parse(content);

    // Skip if already updated (has version 0.1.0)
    if (pkg.version === '0.1.0') {
      console.log(`${pkgName}: already updated`);
      return;
    }

    // Update package.json
    pkg.version = '0.1.0';
    delete pkg.private;
    pkg.main = './dist/index.js';
    pkg.types = './dist/index.d.ts';
    pkg.files = ['dist'];
    
    // Update exports
    if (pkg.exports) {
      const newExports: Record<string, any> = {};
      for (const [key, value] of Object.entries(pkg.exports)) {
        if (typeof value === 'string') {
          if (value.endsWith('/src/index.ts')) {
            newExports[key] = {
              types: value.replace('/src/index.ts', '/dist/index.d.ts'),
              import: value.replace('/src/index.ts', '/dist/index.js'),
            };
          } else if (value.endsWith('/src/*.ts')) {
            newExports[key] = {
              types: value.replace('/src/*.ts', '/dist/*.d.ts'),
              import: value.replace('/src/*.ts', '/dist/*.js'),
            };
          } else {
            newExports[key] = value;
          }
        } else if (typeof value === 'object' && value !== null) {
          // Handle object exports like { ".": "./src/index.ts" }
          const newObj: Record<string, any> = {};
          for (const [k, v] of Object.entries(value)) {
            if (typeof v === 'string' && v.endsWith('/src/index.ts')) {
              newObj[k] = {
                types: v.replace('/src/index.ts', '/dist/index.d.ts'),
                import: v.replace('/src/index.ts', '/dist/index.js'),
              };
            } else if (typeof v === 'string' && v.endsWith('/src/*.ts')) {
              newObj[k] = {
                types: v.replace('/src/*.ts', '/dist/*.d.ts'),
                import: v.replace('/src/*.ts', '/dist/*.js'),
              };
            } else {
              newObj[k] = v;
            }
          }
          newExports[key] = newObj;
        } else {
          newExports[key] = value;
        }
      }
      pkg.exports = newExports;
    }

    // Add build script
    pkg.scripts = pkg.scripts || {};
    pkg.scripts.build = 'tsdown';
    if (!pkg.scripts.check) {
      pkg.scripts.check = 'tsc --noEmit';
    }

    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
    console.log(`${pkgName}: updated`);
  } catch (e) {
    console.error(`${pkgName}: ERROR - ${e}`);
  }
}

// Update all packages
for (const pkgName of PUBLISHABLE_PACKAGES) {
  updatePackage(pkgName);
}

// Also update root package
const rootContent = readFileSync(ROOT_PACKAGE, 'utf-8');
const rootPkg = JSON.parse(rootContent);
rootPkg.version = '0.1.0';
rootPkg.main = './dist/bin/senars.js';
writeFileSync(ROOT_PACKAGE, JSON.stringify(rootPkg, null, 2) + '\n');
console.log('root: updated');

console.log('Done!');