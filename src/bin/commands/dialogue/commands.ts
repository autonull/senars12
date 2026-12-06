/** Dialogue Flywheel commands barrel. */

import type { BotRuntime } from '../context';
import { adaptationsCommand } from './adaptations';
import { lessonsCommand } from './lessons';
import { parametersCommand } from './parameters';
import { probesCommand } from './probes';
import { reactCommand } from './react';
import { reconsolidateCommand } from './reconsolidate';
import { retrospectCommand } from './retrospect';
import { retrospectivesCommand } from './retrospectives';
import { schemasInduceCommand } from './schemas-induce';
import { turnsCommand } from './turns';

export const dialogueCommandsFor = (rt: BotRuntime) => [
  reactCommand(rt),
  turnsCommand(rt),
  parametersCommand(rt),
  retrospectCommand(rt),
  retrospectivesCommand(rt),
  lessonsCommand(rt),
  reconsolidateCommand(rt),
  probesCommand(rt),
  adaptationsCommand(rt),
  schemasInduceCommand(rt),
];
