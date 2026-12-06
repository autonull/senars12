/** System One commands barrel — builds all System One command groups. */

import type { BotRuntime } from '../context';
import { calibrateCommand } from './calibrate';
import { cortexCommand } from './cortex';
import { decideCommand } from './decide';
import { distillCommand } from './distill';
import { driveCommand } from './drive';
import { groundCommand } from './ground';
import { judgeCommand } from './judge';
import { manifoldCommand } from './manifold';
import { metaCommand } from './meta';
import { provisionalCommand } from './provisional';
import { reflexCommand } from './reflex';
import { routeCommand } from './route';
import { routingAutoCommand } from './routing-auto';
import { s1ConfigCommand } from './s1-config';
import { systemoneCommand } from './systemone';
import { traceCommand } from './trace';

export const systemOneCommandsFor = (rt: BotRuntime) => [
  systemoneCommand(rt),
  judgeCommand(rt),
  decideCommand(rt),
  routeCommand(rt),
  cortexCommand(rt),
  manifoldCommand(rt),
  calibrateCommand(rt),
  distillCommand(rt),
  groundCommand(rt),
  traceCommand(rt),
  reflexCommand(rt),
  routingAutoCommand(rt),
  provisionalCommand(rt),
  metaCommand(rt),
  driveCommand(rt),
  s1ConfigCommand(rt),
];
