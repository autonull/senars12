import { promises as fs } from 'node:fs';
import { createHash } from 'crypto';

export async function hash(path: string): Promise<string> {
  try {
    const content = await fs.readFile(path);
    return createHash('sha256').update(content).digest('hex');
  } catch {
    return 'missing';
  }
}