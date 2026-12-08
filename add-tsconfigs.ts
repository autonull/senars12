#!/usr/bin/env node
import { writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const PACKAGES_DIR = '/home/me/senars12/packages';
const UI_CONTRACT_DIR = '/home/me/senars12/ui-contract';

const packages = readdirSync(PACKAGES_DIR).filter(d => {
  const pkgPath = join(PACKAGES_DIR, d);
  return statSync(pkgPath).isDirectory() && existsSync(join(pkgPath, 'package.json'));
});

const tsconfigTemplate = `{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "rootDir": "./src",
    "outDir": "./dist",
    "tsBuildInfoFile": "./dist/tsconfig.tsbuildinfo",
    "declaration": true,
    "verbatimModuleSyntax": true,
    "types": ["node", "vitest/globals"],
    "lib": ["ESNext", "esnext.temporal"]
  },
  "include": ["src/**/*.ts"],
  "exclude": ["node_modules", "dist", "**/*.test.ts", "**/*.spec.ts"]
}
`;

for (const pkg of packages) {
  const pkgPath = join(PACKAGES_DIR, pkg);
  const tsconfigPath = join(pkgPath, 'tsconfig.json');
  if (!existsSync(tsconfigPath)) {
    writeFileSync(tsconfigPath, tsconfigTemplate);
    console.log(`Created ${pkg}/tsconfig.json`);
  } else {
    console.log(`${pkg}/tsconfig.json already exists`);
  }
}

// ui-contract
const uiContractTsconfig = join(UI_CONTRACT_DIR, 'tsconfig.json');
if (!existsSync(uiContractTsconfig)) {
  const uiContractTemplate = `{
  "extends": "../tsconfig.base.json",
  "compilerOptions": {
    "rootDir": "./src",
    "outDir": "./dist",
    "tsBuildInfoFile": "./dist/tsconfig.tsbuildinfo",
    "declaration": true,
    "verbatimModuleSyntax": true,
    "types": ["node", "vitest/globals"],
    "lib": ["ESNext", "esnext.temporal", "dom", "dom.iterable"]
  },
  "include": ["src/**/*.ts"],
  "exclude": ["node_modules", "dist", "**/*.test.ts", "**/*.spec.ts"]
}
`;
  writeFileSync(uiContractTsconfig, uiContractTemplate);
  console.log('Created ui-contract/tsconfig.json');
} else {
  console.log('ui-contract/tsconfig.json already exists');
}

console.log('Done!');