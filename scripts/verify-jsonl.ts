#!/usr/bin/env tsx

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const dir = '.reports/arcade-runs';
const files = await readdir(dir);
const jsonlFiles = files.filter(f => f.endsWith('.jsonl'));

let totalRecords = 0;
let validFiles = 0;

for (const file of jsonlFiles) {
  const content = await readFile(join(dir, file), 'utf-8');
  const lines = content.trim().split('\n').filter(l => l);
  let fileValid = true;
  for (const line of lines) {
    try {
      const record = JSON.parse(line);
      // Check required fields
      if (!record.arm || !record.game || !record.stateId || !record.action || 
          typeof record.predicted !== 'number' || typeof record.observed !== 'number' ||
          typeof record.reward !== 'number' || typeof record.latencyMs !== 'number' ||
          typeof record.handover !== 'boolean') {
        fileValid = false;
        break;
      }
      totalRecords++;
    } catch {
      fileValid = false;
      break;
    }
  }
  if (fileValid) validFiles++;
  
  // Compute digest
  const hash = createHash('sha256').update(content).digest('hex');
  console.log(`${file}: ${lines.length} records, sha256: ${hash.slice(0,16)}...`);
}

console.log(`\nTotal files: ${jsonlFiles.length}`);
console.log(`Valid files: ${validFiles}`);
console.log(`Total records: ${totalRecords}`);