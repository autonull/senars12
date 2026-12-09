/**
 * Self-tools NAR port — the subset of NAR that SelfToolsDeps needs.
 * Extracted to break context.ts <-> nar.ts cycle.
 */

import type { ApprovalService } from '@senars/agent/ApprovalService';
import type { CognitiveController } from '@senars/cognitive/impls/CognitiveController';
import type { NARExecution } from '@senars/nar/nar-execution';
import type { RLFPLearner } from '@senars/rlfp/RLFPLearner';
import type { RuleProcessor } from '@senars/rules/impls/processor';
import type { ToolManager } from '../../impls/tool-registry';

export interface SelfToolsNAR {
  getExecution(): NARExecution | undefined;
}

export interface SelfToolsDeps {
  workspaceRoot?: string;
  nar?: SelfToolsNAR;
  rlfpLearner?: RLFPLearner;
  cognitiveController?: CognitiveController;
  toolManager?: ToolManager;
  ruleProcessor?: RuleProcessor;
  approval?: ApprovalService;
}
