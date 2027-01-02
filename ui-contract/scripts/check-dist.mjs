import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));

const targets = new Map(Object.entries(pkg.exports ?? {}));

const failures = [];
const specifierFor = (key) => (key === '.' ? pkg.name : `${pkg.name}/${key.slice(2)}`);

for (const [key, entry] of targets) {
  for (const field of ['types', 'import']) {
    const target = entry[field];
    if (!target) {
      failures.push(`${key}: missing ${field} target`);
      continue;
    }
    if (!existsSync(join(pkgDir, target))) failures.push(`${key}: ${field} target ${target} does not exist`);
  }
  if (entry.import) {
    try {
      await import(specifierFor(key));
    } catch (error) {
      failures.push(`${key}: import failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

if (!existsSync(join(pkgDir, pkg.main))) failures.push(`main target ${pkg.main} does not exist`);
if (!existsSync(join(pkgDir, pkg.types))) failures.push(`types target ${pkg.types} does not exist`);

if (failures.length > 0) {
  console.error('ui-contract dist check FAILED:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`ui-contract dist check ok: ${targets.size} export entries resolved`);
