import { registry } from '../src/core/registry.js';
import { registerBuiltins } from '../src/register.js';

registerBuiltins();

console.log('Validating component registry...\n');

const report = registry.validate();

console.log('=== Validation Report ===\n');
console.log(`Valid: ${report.valid}`);
console.log(`Components: ${report.stats.components}`);
console.log(`Capabilities: ${report.stats.capabilities}`);
console.log(`Presets: ${report.stats.presets}`);
console.log(`Plugins: ${report.stats.plugins}`);
console.log(`Exports: ${report.stats.exports}`);
console.log(`Stories: ${report.stats.stories}`);
console.log(`Docs: ${report.stats.docs}\n`);

if (report.errors.length > 0) {
  console.log('Errors:');
  for (const error of report.errors) {
    console.log(
      `  [${error.severity.toUpperCase()}] ${error.code}: ${error.message} (${error.path})`
    );
  }
  console.log('');
}

if (report.warnings.length > 0) {
  console.log('Warnings:');
  for (const warning of report.warnings) {
    console.log(`  [WARNING] ${warning.code}: ${warning.message} (${warning.path})`);
  }
  console.log('');
}

if (!report.valid) {
  console.log('Validation FAILED');
  process.exit(1);
} else {
  console.log('Validation PASSED');
  process.exit(0);
}
