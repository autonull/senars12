import { periodic } from '@senars/util/async';
import { errMsg } from '@senars/util/error';
import { writeJsonFile } from '@senars/util/fs';
import { SenarsError } from '@senars/errors/senars-error';
import { createLogger } from '@senars/util/logger';
import { ArraySpace } from '../core/space';
import type { MeTTaAtom } from '../types/ast';

const logger = createLogger({ scope: 'metta:extensions:persistent-space' });

export interface PersistedSpaceData {
  id: string;
  atoms: MeTTaAtom[];
  timestamp: number;
}

export interface PersistentSpaceOptions {
  readonly storageDir: string;
  readonly autoSave?: boolean;
  readonly saveInterval?: number;
}

export class PersistentSpace extends ArraySpace {
  private readonly opts: PersistentSpaceOptions &
    Required<Pick<PersistentSpaceOptions, 'saveInterval'>>;
  private stopSaveTimer: (() => void) | undefined;

  constructor(id: string, opts: PersistentSpaceOptions) {
    super(id);
    this.opts = { autoSave: true, saveInterval: 5000, ...opts };
  }

  async load(): Promise<void> {
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const file = path.join(this.opts.storageDir, `${this.id}.metta.json`);

    let data: string;
    try {
      data = await fs.readFile(file, 'utf-8');
    } catch {
      return; // fresh space — no file yet
    }
    // D9: a corrupt file is quarantined, never silently overwritten with
    // an empty in-memory state.
    try {
      const parsed: PersistedSpaceData = JSON.parse(data);
      this._atoms.push(...parsed.atoms);
    } catch (error) {
      await fs.rename(file, `${file}.corrupt`);
      throw new SenarsError(
        `PersistentSpace '${this.id}': corrupt persisted state quarantined as ${file}.corrupt — ${errMsg(error)}`,
        'SERIALIZATION_FAILED',
        { spaceId: this.id, file }
      );
    }
  }

  protected override onAdd(_atom: MeTTaAtom): void {
    if (this.opts.autoSave && !this.stopSaveTimer) {
      // D9: guarded save on an unref'd timer — a persist failure must neither crash
      // the process nor hold the event loop open.
      this.stopSaveTimer = periodic(() => {
        this.persist().catch((error) => {
          logger.error(
            `[metta] PersistentSpace '${this.id}' auto-save failed:`,
            error instanceof Error ? error : undefined
          );
          PersistentSpace.failedSaves++;
        });
      }, this.opts.saveInterval);
    }
  }

  [Symbol.dispose](): void {
    this.stopSaveTimer?.();
    this.stopSaveTimer = undefined;
    // D9: final flush — dispose must not lose up to saveInterval of writes.
    void this.persist().catch((error) => {
      logger.error(
        `[metta] PersistentSpace '${this.id}' final save failed:`,
        error instanceof Error ? error : undefined
      );
      PersistentSpace.failedSaves++;
    });
  }

  /** D9: auto-save failures observed across all spaces. */
  static failedSaves = 0;

  private async persist(): Promise<void> {
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const file = path.join(this.opts.storageDir, `${this.id}.metta.json`);

    const data: PersistedSpaceData = {
      id: this.id,
      atoms: this._atoms,
      timestamp: Date.now(),
    };

    await writeJsonFile(file, data);
  }
}
