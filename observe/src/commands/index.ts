import type { Flags } from '@senars/util/cli';
import { batchCommand } from './batch.js';
import { bisectCommand, replayTaskCommand } from './bisect.js';
import { conceptForgeCommand } from './concept-forge.js';
import { diffCommand } from './diff.js';
import { doctorCommand } from './doctor.js';
import { driftCommand } from './drift.js';
import { exportCommand } from './export.js';
import { observeHelp as generateHelp } from './help.js';
import { listCommand } from './list.js';
import { metricsCommand } from './metrics.js';
import { nightlyCommand } from './nightly.js';
import { promoteCommand } from './promote.js';
import { promoteBatchCommand } from './promote-batch.js';
import { recordCommand } from './record.js';
import { repairCommand } from './repair.js';
import { replCommand } from './repl.js';
import { replayCommand } from './replay.js';
import { reviewCommand } from './review.js';
import { runCommand } from './run.js';
import { tourCommand } from './tour.js';
import { verifyCommand } from './verify.js';
import { vgateCommand } from './vgate.js';
import { viewCommand } from './view.js';

export interface CommandHandler {
  execute: (flags: Flags, options: { deps: any }) => Promise<number>;
  usage: string;
  description: string;
}

const commands = new Map<string, CommandHandler>();

function registerCommand(cmd: {
  name: string;
  description: string;
  usage: string;
  execute: (flags: Flags, options: { deps: any }) => Promise<number>;
}): void {
  commands.set(cmd.name, { execute: cmd.execute, description: cmd.description, usage: cmd.usage });
}

registerCommand(listCommand);
registerCommand(runCommand);
registerCommand(batchCommand);
registerCommand(promoteBatchCommand);
registerCommand(recordCommand);
registerCommand(reviewCommand);
registerCommand(verifyCommand);
registerCommand(diffCommand);
registerCommand(bisectCommand);
registerCommand(replayTaskCommand);
registerCommand(promoteCommand);
registerCommand(exportCommand);
registerCommand(replayCommand);
registerCommand(driftCommand);
registerCommand(tourCommand);
registerCommand(repairCommand);
registerCommand(doctorCommand);
registerCommand(viewCommand);
registerCommand(replCommand);
registerCommand(vgateCommand);
registerCommand(metricsCommand);
registerCommand(conceptForgeCommand);
registerCommand(nightlyCommand);

export function getCommands(): Map<string, CommandHandler> {
  return commands;
}

export function observeHelp(): string {
  return generateHelp(commands);
}
