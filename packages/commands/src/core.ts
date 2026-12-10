import { sumBy } from '@senars/util/numeric';
import type { CommandDefinition } from './types';
import { QUIT_SENTINEL } from './types';
import { narOf, requiring } from './utils';

export const coreCommands: CommandDefinition[] = [
  {
    name: '/help',
    aliases: ['.help'],
    description: 'Show help information',
    usage: '/help [command]',
    execute: async () => {
      return 'Commands:\n  (term). add belief\n  (term)? ask question\n  /run [n] run inference steps\n  /stats show statistics\n  /clear clear memory\n  /quit exit\n  /exit exit';
    },
  },
  {
    name: '/run',
    aliases: ['.run'],
    description: 'Run inference steps',
    usage: '/run [n]',
    execute: requiring('NAR', narOf, async (nar, args) => {
      const steps = args[0] ? Number.parseInt(args[0], 10) : 5;
      const derived = await nar.run(steps);
      return `Ran ${steps} step(s), derived ${derived} belief(s)`;
    }),
  },
  {
    name: '/stats',
    aliases: ['.stats'],
    description: 'Show system statistics',
    usage: '/stats [detail]',
    execute: requiring('NAR', narOf, async (nar, args) => {
      const stats = nar.getStatistics();
      let result = `Concepts: ${stats.totalConcepts}, Tasks: ${stats.totalTasks}`;
      if (args[0] === 'detail') {
        const rules = nar.getProcessor().getModelRuleStats();
        const derivs = nar.getMetrics().system.totalDerivations;
        result += `\nRule Executions: ${sumBy(rules, (r) => r.stats.totalCalls)}, Derivations: ${derivs}`;
      }
      return result;
    }),
  },
  {
    name: '/clear',
    aliases: ['.clear'],
    description: 'Clear all memory',
    usage: '/clear',
    execute: requiring('NAR', narOf, async (nar) => {
      nar.clearMemory();
      return 'Memory cleared';
    }),
  },
  {
    name: '/quit',
    aliases: ['.quit', '/exit', '.exit'],
    description: 'Exit the CLI / disconnect',
    usage: '/quit',
    execute: async () => {
      return QUIT_SENTINEL;
    },
  },
];
