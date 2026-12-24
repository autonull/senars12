import { envBool } from '@senars/config';
import type { Clock } from '@senars/util/clock';
import { ensureDirSync } from '@senars/util/fs';
import { createLedger, type Ledger } from '@senars/util/ledger';
import {
  GameTraceEntrySchema,
  type GameTraceInput,
  type GameTraceLedgerEntry,
} from './game-focus-types';

/** Optional game trace ledger controlled by `SENARS_GAME_TRACE`. */
export class GameTraceLog {
  private enabled: boolean;
  private ledger: Ledger<GameTraceLedgerEntry> | null = null;

  constructor(private readonly clock: Clock) {
    this.enabled = envBool('SENARS_GAME_TRACE');
  }

  init(): void {
    if (!this.enabled) return;
    try {
      const logDir = 'logs';
      ensureDirSync(logDir);
      this.ledger = createLedger<GameTraceLedgerEntry>(logDir, GameTraceEntrySchema);
    } catch {
      this.enabled = false;
    }
  }

  log(entry: GameTraceInput): void {
    if (!this.enabled) return;
    if (this.ledger) {
      this.ledger.append({ ...entry, at: this.clock() } as GameTraceLedgerEntry);
    }
  }
}
