import type { PromptBuilder } from '@senars/cortex';
import type { PersistableSessionManager } from '@senars/memory';
import type { LMTask } from '@senars/types/llm';
import type { ConnectionConfig } from '@senars/types/transport';
import type { EpisodicMemory } from '@senars/memory/episodic';
import type { LMService } from '@senars/lm/lm-service';
import type { NAR } from '@senars/nar/core';
import type { ThreadScope } from '@senars/kernel/thread-scope';
import type { MettaPort } from './metta-port';

import type { MacroPhase } from './phases';

export interface CreateAgentConfig {
  nar?: NAR;
  lmService?: LMService;
  episodicMemory?: EpisodicMemory;
  /** MeTTa engine seam. Absent ⇒ no `metta` tool, no MeTTa command parsing. */
  metta?: MettaPort;
  persistence?: { path: string };
  sessionId?: string;
  externalTools?: Record<string, unknown>;
  /** Engine enable flags (config-file `backends` block). */
  engines?: { nar?: boolean };
  throttle?: number;
  promptBuilder?: PromptBuilder;
  /** Bot identity — persona injected into the chat system prompt. */
  profile?: {
    name?: string;
    personality?: string;
    narrateTier?: LMTask;
  };
  /** Composable skill package: instructions injected into the system prompt. */
  skills?: Array<{ id: string; description?: string; instructions: string; enabled?: boolean }>;
  /** Conversation compaction thresholds (`bot.conversation` config block). */
  conversation?: { maxHistory?: number; summaryThreshold?: number };
  /** E4 follow-up (a): JSONL path persisting per-cycle trajectories for implicit preference pairing. */
  trajectoryStorePath?: string;
  /** Phase A (REFACTOR.todo2): macro-cycle learning consolidation (`consolidation` config block). */
  consolidation?: { enabled?: boolean; budget?: number };
  sessionManager?: PersistableSessionManager;
  /** Phase A (REFACTOR.todo4): per-correlationId scope for ContrastiveMemory isolation. */
  threadScope?: ThreadScope;
  /** Phase A (REFACTOR.todo1): custom macro-cycle pipeline (e.g., dialogue capture phase). */
  macroPipeline?: readonly MacroPhase[];
  /**
   * Constitution clauses (Narsese) seeded at construction. Absent ⇒ the
   * genome-declared `CONSTITUTION_CLAUSES` (TODO16 §1.9 production source);
   * an explicit empty array disables the standing constitution.
   */
  constitution?: readonly string[];
  /** Transport configuration for multi-agent communication (e.g., WebSocket). */
  transport?: { ws?: { port?: number; host?: string } };
}
