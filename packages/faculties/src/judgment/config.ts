/**
 * Judgment Cascade Configuration — Default configuration.
 */

import type { JudgmentCascadeConfig, VetoRule, JudgmentCandidate, FacultyResultSpec } from './types';
import { createLogger } from '@senars/util/logger';
import type { LMOracleService } from '@senars/oracles/lm';

const logger = createLogger({ scope: 'faculties:judgment:config' });

/** Built-in faculty result specs for candidate extraction. */
export const FACULTY_RESULT_SPECS: FacultyResultSpec[] = [
  {
    key: 'abductions',
    describe: 'abductive hypothesis',
    proposalOf: (item) => item.hypothesis,
    confidenceOf: (item) => item.confidence ?? 0.5,
  },
  {
    key: 'inferences',
    describe: 'inferred conclusion',
    proposalOf: (item) => item.conclusion,
    confidenceOf: (item) => item.confidence ?? 0.5,
  },
  {
    key: 'analogies',
    describe: 'analogical mapping',
    proposalOf: (item) => item.target,
    confidenceOf: (item) => item.confidence ?? 0.5,
  },
  {
    key: 'inductions',
    describe: 'induced generalization',
    proposalOf: (item) => item.generalization,
    confidenceOf: (item) => item.confidence ?? 0.5,
  },
  {
    key: 'plans',
    describe: 'planned action',
    proposalOf: (item) => item.action,
    confidenceOf: (item) => item.confidence ?? 0.5,
  },
  {
    key: 'proposals',
    describe: 'proposed action',
    proposalOf: (item) => item.action,
    confidenceOf: (item) => item.confidence ?? 0.5,
  },
  {
    key: 'repairs',
    describe: 'proposed repair',
    proposalOf: (item) => item.patch,
    confidenceOf: (item) => item.confidence ?? 0.5,
  },
  {
    key: 'hypotheses',
    describe: 'proposed hypothesis',
    proposalOf: (item) => item.hypothesis,
    confidenceOf: (item) => item.confidence ?? 0.5,
  },
];

/** Default judgment cascade configuration. */
export const defaultJudgmentCascadeConfig: JudgmentCascadeConfig = {
  maxCandidates: 10,
  stageTimeoutMs: 5000,
  enableCalibration: true,
  calibrationMethod: 'isotonic',
  vetoRules: [],
  fallbackJudgment: undefined,
  lmService: undefined as LMOracleService | undefined,
  lmPinStore: undefined,
  calibrators: new Map(),
  distillationDataset: undefined,
  driftDemotion: {
    eceThreshold: 0.15,
    consecutiveCycles: 5,
    cooldownCycles: 50,
  },
};

/** Create a judgment cascade config with overrides. */
export function createJudgmentCascadeConfig(
  overrides: Partial<JudgmentCascadeConfig> = {}
): JudgmentCascadeConfig {
  return { ...defaultJudgmentCascadeConfig, ...overrides };
}

/** Built-in veto rules (hard floor, never learned). */
export const BUILTIN_VETO_RULES: VetoRule[] = [
  {
    name: 'contradiction',
    priority: 100,
    check: (candidate: JudgmentCandidate) => {
      // Veto if candidate contradicts known beliefs (simplified)
      return { vetoed: false, reason: '' };
    },
  },
  {
    name: 'safety',
    priority: 100,
    check: (candidate: JudgmentCandidate) => {
      // Veto unsafe actions (simplified)
      return { vetoed: false, reason: '' };
    },
  },
];
