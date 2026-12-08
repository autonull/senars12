import type { CommandDefinition } from './types';
import { driveManagerOf, requiring, rlfpOf } from './utils';

export const rlfpCommands: CommandDefinition[] = [
  {
    name: '/drives',
    aliases: ['.drives'],
    description: 'Show drive states',
    usage: '/drives',
    execute: requiring('DriveManager', driveManagerOf, async (dm) => {
      const drives = dm?.getAllStates?.() ?? [];
      if (drives.length === 0) return 'No drives configured';
      return drives
        .map(
          (d: any) =>
            `${d.name}: urgency=${d.urgency?.toFixed(3)}, satisfaction=${d.satisfaction?.toFixed(3)}`
        )
        .join('\n');
    }),
  },
  {
    name: '/drive',
    aliases: ['.drive'],
    description: 'Show drive details',
    usage: '/drive <name>',
    execute: requiring('DriveManager', driveManagerOf, async (dm, args) => {
      const name = args[0];
      if (!name) return 'Usage: /drive <name>';
      const state = dm?.getState?.(name);
      if (!state) return `Drive not found: ${name}`;
      return JSON.stringify(state, null, 2);
    }),
  },
  {
    name: '/rl-status',
    aliases: ['.rl-status'],
    description: 'Show RLFP status',
    usage: '/rl-status',
    execute: requiring('RLFP', rlfpOf, async (rlfp) =>
      `RLFP State:\nTrajectories: ${rlfp.trajectoryCount}\nPreferences: ${rlfp.preferences.length}`
    ),
  },
];
