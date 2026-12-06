/** Distillation dataset status */

import { fileInfo, formatBytes } from '@senars/bin/lib/diagnostics';
import { cmdFactory } from '@senars/cli';
import type { BotRuntime } from '../context';
import { datasetPathOf } from './constants';

export const distillCommand = cmdFactory(
  'distill',
  'Distillation dataset status',
  (rt: BotRuntime) => () => {
    const p = datasetPathOf(rt);
    const info = fileInfo(p);
    const st = info.exists ? formatBytes(info.bytes) : 'absent';
    return `dataset ${p}: ${st}\nRun full teacher→student loop: pnpm run demo:arcade -- --distill`;
  }
);
