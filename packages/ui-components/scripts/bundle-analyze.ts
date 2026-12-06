import { visualizer } from 'rollup-plugin-visualizer';
import { build } from 'tsdown';

console.log('Analyzing bundle size...\n');

const result = await build({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  plugins: [
    visualizer({
      filename: 'bundle-analysis.html',
      open: false,
      gzipSize: true,
      brotliSize: true,
    }),
  ],
});

console.log('Bundle analysis complete!');
console.log('Open bundle-analysis.html to view the report.');

const sizes = result.output.map((o) => ({
  file: o.fileName,
  size: o.code.length,
  gzip: Math.round(o.code.length * 0.3),
}));

console.log('\nBundle sizes:');
for (const s of sizes) {
  console.log(
    `  ${s.file}: ${(s.size / 1024).toFixed(2)} KB (gzip: ~${(s.gzip / 1024).toFixed(2)} KB)`
  );
}
