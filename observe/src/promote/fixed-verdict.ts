import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import type { Verdict } from '../schema.js';
import { Paths } from '../bundle.js';

export async function findFixedVerdict(originalRunId: string): Promise<Verdict | null> {
  const observationsDir = Paths.cacheObservations;
  try {
    const entries = await fs.readdir(observationsDir);
    for (const entry of entries) {
      if (!entry.startsWith('verify_')) continue;
      const verifyDir = join(observationsDir, entry);
      const verificationPath = join(verifyDir, 'verification.json');
      try {
        const verification = JSON.parse(await fs.readFile(verificationPath, 'utf-8'));
        if (verification.criteria?.resolve) {
          const baselineRunId = Object.keys(verification.criteria.resolve).find((k) => k.includes(originalRunId));
          if (baselineRunId) {
            return JSON.parse(await fs.readFile(join(verifyDir, 'verdict.json'), 'utf-8'));
          }
        }
      } catch {
        continue;
      }
    }
  } catch {
    return null;
  }
  return null;
}