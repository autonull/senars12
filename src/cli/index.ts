/**
 * CLI command utilities and types.
 */

export type { ChatTier } from './commands';
export {
  attempted,
  buildCommands,
  type CLICommand,
  cmd,
  cmdFactory,
  type LMHandle,
  QUIT_SENTINEL,
  REPL_HELP,
} from './commands';
export { type AttachedGame, type ReflexView, reflexesOf } from './conversation-game';
export {
  formatAgentStatus,
  formatAttention,
  formatBeliefs,
  formatCombinedStats,
  formatConcepts,
} from './stats-format';
