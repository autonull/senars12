import type { Flags } from '@senars/util/cli';
import { getLogger } from '../logger.js';
import { getObserveProgram, listObservePrograms } from '../programs.js';

const logger = getLogger('CmdList');

async function cmdList(_flags: Flags): Promise<number> {
  const programs = await listObservePrograms();
  console.log('\nAvailable observe programs:');
  for (const program of programs) {
    const criteria = Object.keys(program.success_criteria).filter(
      (k) => program.success_criteria[k as keyof typeof program.success_criteria]
    );
    console.log(`  ${program.name.padEnd(25)} ${program.description}`);
    console.log(`    Success criteria: ${criteria.join(', ')}`);
    console.log(`    Keyframe marks: ${program.observe.keyframeMarks.join(', ')}`);
    console.log('');
  }
  return 0;
}

export const listCommand = {
  name: 'list',
  description: 'List available observe programs',
  usage: 'senars observe list',
  execute: cmdList,
};
