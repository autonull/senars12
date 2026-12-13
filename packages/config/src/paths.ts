import { join } from 'node:path';
import { envStrOr } from './env';

/** Root of the runtime cache/checkpoint tree (state snapshots, ledgers, datasets). */
export const CACHE_DIR = '.cache';

/**
 * The effective cache root: `SENARS_CACHE_DIR` when set, else the repo
 * `.cache`. The override exists for per-run isolation — the observe
 * executor points spawned bot runs at a private cache tree inside the
 * run's bundle so sequential battery items cannot contaminate each
 * other's persisted state (TODO21 Batch 10). Read dynamically: the
 * parent harness keeps the default while children inherit their own.
 */
export const cacheRoot = (): string => envStrOr(CACHE_DIR, 'SENARS_CACHE_DIR');

/** Absolute path to a file or directory inside the cache tree. */
export const cachePath = (...segments: string[]): string => join(cacheRoot(), ...segments);
