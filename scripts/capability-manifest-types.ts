/**
 * Capability Manifest Types
 *
 * Type definitions for the capability manifest system.
 */

import { createHash } from 'node:crypto';
import type { FacultySpec } from '@senars/faculties/specs';
import type { OracleOperation } from '@senars/oracles/oracle';

/** Capability categories aligned with faculty categories. */
export const CAPABILITY_CATEGORIES = [
  'perception',
  'inference',
  'learning',
  'reasoning',
  'planning',
  'evaluation',
  'communication',
  'governance',
  'memory',
  'coordination',
  'games',
  'rl',
  'analysis',
  'self-mod',
  'focus',
  'nl',
  'schema',
  'transport',
  'mining',
] as const;

export type CapabilityCategory = (typeof CAPABILITY_CATEGORIES)[number];

/** A behavioral test reference. */
export interface BehavioralTest {
  /** Test file path relative to repo root. */
  path: string;
  /** Test suite name (describe block). */
  suite: string;
  /** Test case name (it block). */
  case: string;
  /** What behavior this test verifies. */
  verifies: string;
}

/** Capability manifest entry. */
export interface CapabilityManifestEntry {
  /** Unique capability ID. */
  id: string;
  /** Human-readable name. */
  name: string;
  /** Category. */
  category: CapabilityCategory;
  /** Owner (team/individual). */
  owner: string;
  /** Description of the user-facing behavior. */
  behavior: string;
  /** Behavioral tests that verify this capability. */
  tests: BehavioralTest[];
  /** Source module(s) implementing this capability. */
  sources: string[];
  /** Dependencies on other capabilities. */
  dependsOn: string[];
  /** Since when this capability exists (version/tag). */
  since: string;
  /** Whether this capability is active. */
  active: boolean;
  /** Generated proof refs (TODO17 §1.5): `spawned:<test>`, `program:<name>`,
   * `gate:<name>`, or `journey` — every ref must resolve (capability:gate). */
  proof: string[];
  /** Content hash for integrity. */
  hash: string;
}

/** The capability manifest. */
export interface CapabilityManifest {
  /** Manifest version. */
  version: number;
  /** Generation timestamp. */
  generatedAt: string;
  /** All capabilities. */
  capabilities: CapabilityManifestEntry[];
  /** Capability index by ID. */
  byId: Record<string, CapabilityManifestEntry>;
}

/** Preservation gate result. */
export interface PreservationGateResult {
  /** Whether the gate passes. */
  pass: boolean;
  /** Missing capabilities (had a home, now lost). */
  missing: CapabilityManifestEntry[];
  /** New capabilities (not in previous manifest). */
  added: CapabilityManifestEntry[];
  /** Modified capabilities (hash changed). */
  modified: { previous: CapabilityManifestEntry; current: CapabilityManifestEntry }[];
  /** Disposition for missing capabilities. */
  dispositions: Record<string, 'archived' | 'moved' | 'consolidated' | 'unknown'>;
}

/** Real source file per oracle provider. */
export const ORACLE_SOURCE_BY_PROVIDER: Record<string, string> = {
  lm: 'packages/oracles/src/lm.ts',
  retrieval: 'packages/oracles/src/retrieval.ts',
  z3: 'packages/oracles/src/engines/z3.ts',
  clingo: 'packages/oracles/src/engines/clingo.ts',
  minisat: 'packages/oracles/src/engines/minisat.ts',
  'tau-prolog': 'packages/oracles/src/engines/tau-prolog.ts',
  metta: 'packages/oracles/src/engines/metta.ts',
  custom: 'packages/oracles/src/OracleSpec.ts',
  formalization: 'packages/oracles/src/formalization.ts',
  embedding: 'packages/oracles/src/embedding.ts',
  distillation: 'packages/oracles/src/distillation.ts',
  gbnf: 'packages/oracles/src/gbnf.ts',
  learnedHead: 'packages/oracles/src/learned-head.ts',
  cascade: 'packages/oracles/src/cascade-gates.ts',
  creditAssignment: 'packages/oracles/src/credit-assignment.ts',
  imagination: 'packages/oracles/src/imagination.ts',
};

/** Self-modification operation sources. */
export const SELF_MOD_OP_SOURCE: Record<string, string> = {
  tuneKnob: 'tune-knob',
  switchStrategy: 'switch-strategy',
  shadowRun: 'shadow-run',
  scaffoldCapability: 'scaffold-capability',
  registerTool: 'register-tool',
  registerRule: 'register-rule',
  applyFix: 'apply-fix',
};

/** Real transport homes. */
export const TRANSPORT_SOURCE: Record<string, string> = {
  cli: 'packages/surface/src/cli/repl.ts',
  http: 'packages/bin/src/commands/serve/http.ts',
  ws: 'packages/bin/src/commands/serve/ws.ts',
  irc: 'packages/bin/src/bot/connections.ts',
  mcp: 'packages/surface/src/mcp/server.ts',
  stdio: 'packages/bin/src/lib/mcp/transports.ts',
};

/** Game implementation source files. */
export const GAME_IMPL_SOURCE: Record<string, string> = {
  arithmetic: 'packages/game/impls/ArithmeticGame.ts',
  bandit: 'packages/game/impls/BanditGame.ts',
  catch: 'packages/game/impls/CatchGame.ts',
  conversation: 'packages/game/impls/ConversationGame.ts',
  game2048: 'packages/game/impls/Game2048.ts',
  gridworld: 'packages/game/impls/GridWorldGame.ts',
  metagame: 'packages/game/impls/MetaGame.ts',
  reasoning: 'packages/game/impls/ReasoningGame.ts',
  rps: 'packages/game/impls/RPSGame.ts',
  selfmetagame: 'packages/game/impls/SelfMetaGame.ts',
  snake: 'packages/game/impls/SnakeGame.ts',
  tetris: 'packages/game/impls/TetrisGame.ts',
  tictactoe: 'packages/game/impls/TicTacToe.ts',
};

/** Game class names (for capability source references). */
export const GAME_CLASS_NAME: Record<string, string> = {
  snake: 'SnakeGame',
  tetris: 'TetrisGame',
  '2048': 'Game2048',
  tictactoe: 'TicTacToe',
  gridworld: 'GridWorldGame',
  bandit: 'BanditGame',
  catch: 'CatchGame',
  arithmetic: 'ArithmeticGame',
  rps: 'RPSGame',
  conversation: 'ConversationGame',
  metagame: 'MetaGame',
};

/** Generate content hash for an entry. */
export function hashEntry(entry: Omit<CapabilityManifestEntry, 'hash'>): string {
  return createHash('sha256').update(JSON.stringify(entry)).digest('hex').slice(0, 16);
}