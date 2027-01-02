import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createLogger } from '@senars/util/logger';
import { ensureParentDir } from '@senars/util/fs';

const logger = createLogger({ scope: 'metta:rules' });

interface StoredMettaRules {
  readonly version: 1;
  readonly rules: readonly string[];
}

export interface MettaRuleStore {
  load(): Promise<string[]>;
  save(rules: readonly string[]): Promise<void>;
}

const isStoredMettaRules = (value: unknown): value is StoredMettaRules =>
  typeof value === 'object' &&
  value !== null &&
  (value as { version?: unknown }).version === 1 &&
  Array.isArray((value as { rules?: unknown }).rules) &&
  (value as { rules: unknown[] }).rules.every((rule) => typeof rule === 'string');

/** Workspace-relative location for durable MeTTa definitions. */
export const mettaRulesFile = (workspaceRoot: string): string =>
  join(workspaceRoot, 'metta', 'rules.json');

/** Load/save canonical MeTTa definitions under a workspace file. */
export function createFileMettaRuleStore(file: string): MettaRuleStore {
  const quarantine = async (error: unknown): Promise<string[]> => {
    const corrupt = `${file}.corrupt`;
    await rename(file, corrupt).catch(() => undefined);
    const message = error instanceof Error ? error.message : String(error);
    logger.warn(`Corrupt MeTTa rule store ${file} quarantined as ${corrupt}: ${message}`);
    return [];
  };

  return {
    async load() {
      let text: string;
      try {
        text = await readFile(file, 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
        throw error;
      }
      try {
        const parsed: unknown = JSON.parse(text);
        if (!isStoredMettaRules(parsed)) throw new Error('Unexpected MeTTa rule store shape');
        return [...parsed.rules];
      } catch (error) {
        return quarantine(error);
      }
    },

    async save(rules) {
      await ensureParentDir(file);
      const document: StoredMettaRules = { version: 1, rules: [...rules] };
      const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
      await writeFile(tmp, JSON.stringify(document, null, 2), 'utf8');
      await rename(tmp, file);
    },
  };
}
