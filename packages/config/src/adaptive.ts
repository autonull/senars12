import { z } from 'zod';
import { positiveInt, unitInterval } from './boundary';

/** Upstream-aligned behavioral defaults; see TODO.iter.1.md §5.8–§5.9. */
export const adaptiveDefaults = {
  enabled: false,
  preset: 'default' as const,
  components: {
    enabled: true,
    dirs: ['tools', 'channels', 'transformations'],
    maxTools: 30,
    maxDescriptionChars: 500,
    maxTransformations: 30,
  },
  memory: { dir: 'memory', maxChars: 3000 },
  experience: {
    maxChars: 1_000_000,
    maxSize: 100,
    retainSize: 30,
    maxFastSteps: 20,
    keepReasoning: true,
    returnValuePreserve: 100_100,
    returnValuePreserveMessages: 10,
    imagePreserveMessages: 10,
  },
  execution: { timeoutMs: 180_000, memoryMiB: 128, maxOutputChars: 100_000 },
  channels: { enabled: true, slowStepDelayMs: 1000 },
  timing: { initWaitMs: 10_000, defaultDelayMs: 0, errorRecoveryMs: 1000 },
  /** P7 exceedance — all independently disableable and off by default. */
  learning: { enabled: false, maxProposals: 20, minConfidence: 0.6 },
  delegation: { enabled: false, maxChildren: 4, maxDepth: 2, maxStepsPerChild: 3 },
  cognition: { enabled: false, mettaTool: false, nalTransformation: false, maxChars: 2000 },
  governance: { enabled: false, maxTokensPerRun: 100_000, maxStepsPerRun: 30 },
};

const dirsSchema = z.array(z.string()).default([...adaptiveDefaults.components.dirs]);

export const adaptiveSchema = z
  .object({
    enabled: z.boolean().default(adaptiveDefaults.enabled),
    preset: z.enum(['default', 'conservative', 'autonomous']).default(adaptiveDefaults.preset),
    workspaceRoot: z.string().optional(),
    components: z
      .object({
        enabled: z.boolean().default(adaptiveDefaults.components.enabled),
        dirs: dirsSchema,
        maxTools: positiveInt.default(adaptiveDefaults.components.maxTools),
        maxDescriptionChars: positiveInt.default(adaptiveDefaults.components.maxDescriptionChars),
        maxTransformations: positiveInt.default(adaptiveDefaults.components.maxTransformations),
      })
      .default({ ...adaptiveDefaults.components, dirs: [...adaptiveDefaults.components.dirs] }),
    memory: z
      .object({
        dir: z.string().default(adaptiveDefaults.memory.dir),
        maxChars: positiveInt.default(adaptiveDefaults.memory.maxChars),
      })
      .default({ ...adaptiveDefaults.memory }),
    experience: z
      .object({
        maxChars: positiveInt.default(adaptiveDefaults.experience.maxChars),
        maxSize: positiveInt.default(adaptiveDefaults.experience.maxSize),
        retainSize: positiveInt.default(adaptiveDefaults.experience.retainSize),
        maxFastSteps: positiveInt.default(adaptiveDefaults.experience.maxFastSteps),
        keepReasoning: z.boolean().default(adaptiveDefaults.experience.keepReasoning),
        returnValuePreserve: positiveInt.default(adaptiveDefaults.experience.returnValuePreserve),
        returnValuePreserveMessages: positiveInt.default(
          adaptiveDefaults.experience.returnValuePreserveMessages
        ),
        imagePreserveMessages: positiveInt.default(adaptiveDefaults.experience.imagePreserveMessages),
      })
      .default({ ...adaptiveDefaults.experience }),
    execution: z
      .object({
        timeoutMs: positiveInt.default(adaptiveDefaults.execution.timeoutMs),
        memoryMiB: positiveInt.default(adaptiveDefaults.execution.memoryMiB),
        maxOutputChars: positiveInt.default(adaptiveDefaults.execution.maxOutputChars),
      })
      .default({ ...adaptiveDefaults.execution }),
    channels: z
      .object({
        enabled: z.boolean().default(adaptiveDefaults.channels.enabled),
        slowStepDelayMs: positiveInt.default(adaptiveDefaults.channels.slowStepDelayMs),
      })
      .default({ ...adaptiveDefaults.channels }),
    timing: z
      .object({
        initWaitMs: positiveInt.default(adaptiveDefaults.timing.initWaitMs),
        defaultDelayMs: z.number().min(0).default(adaptiveDefaults.timing.defaultDelayMs),
        errorRecoveryMs: positiveInt.default(adaptiveDefaults.timing.errorRecoveryMs),
      })
      .default({ ...adaptiveDefaults.timing }),
    learning: z
      .object({
        enabled: z.boolean().default(adaptiveDefaults.learning.enabled),
        maxProposals: positiveInt.default(adaptiveDefaults.learning.maxProposals),
        minConfidence: unitInterval.default(adaptiveDefaults.learning.minConfidence),
      })
      .default({ ...adaptiveDefaults.learning }),
    delegation: z
      .object({
        enabled: z.boolean().default(adaptiveDefaults.delegation.enabled),
        maxChildren: positiveInt.default(adaptiveDefaults.delegation.maxChildren),
        maxDepth: positiveInt.default(adaptiveDefaults.delegation.maxDepth),
        maxStepsPerChild: positiveInt.default(adaptiveDefaults.delegation.maxStepsPerChild),
      })
      .default({ ...adaptiveDefaults.delegation }),
    cognition: z
      .object({
        enabled: z.boolean().default(adaptiveDefaults.cognition.enabled),
        mettaTool: z.boolean().default(adaptiveDefaults.cognition.mettaTool),
        nalTransformation: z.boolean().default(adaptiveDefaults.cognition.nalTransformation),
        maxChars: positiveInt.default(adaptiveDefaults.cognition.maxChars),
      })
      .default({ ...adaptiveDefaults.cognition }),
    governance: z
      .object({
        enabled: z.boolean().default(adaptiveDefaults.governance.enabled),
        maxTokensPerRun: positiveInt.default(adaptiveDefaults.governance.maxTokensPerRun),
        maxStepsPerRun: positiveInt.default(adaptiveDefaults.governance.maxStepsPerRun),
      })
      .default({ ...adaptiveDefaults.governance }),
  })
  .default(adaptiveDefaults);

export type AdaptiveConfig = z.infer<typeof adaptiveSchema>;
export type AdaptivePreset = AdaptiveConfig['preset'];

/** Preset capability flags and budgets; applied under `adaptiveSchema` defaults. */
export const adaptivePresets: Record<AdaptivePreset, Partial<AdaptiveConfig>> = {
  conservative: {
    components: { ...adaptiveDefaults.components, enabled: false },
    channels: { ...adaptiveDefaults.channels, enabled: false },
    memory: { ...adaptiveDefaults.memory, maxChars: 1500 },
    experience: { ...adaptiveDefaults.experience, maxFastSteps: 5 },
    execution: { ...adaptiveDefaults.execution, timeoutMs: 60_000 },
  },
  default: {},
  autonomous: {
    components: { ...adaptiveDefaults.components, enabled: true },
    channels: { ...adaptiveDefaults.channels, enabled: true },
    memory: { ...adaptiveDefaults.memory, maxChars: 3000 },
    experience: { ...adaptiveDefaults.experience, maxFastSteps: 30 },
    execution: { ...adaptiveDefaults.execution, timeoutMs: 180_000 },
  },
};

/** Resolve a preset with explicit overrides through the single validated schema. */
export const resolveAdaptivePreset = (
  preset: AdaptivePreset,
  overrides: Partial<AdaptiveConfig> = {}
): AdaptiveConfig => adaptiveSchema.parse({ ...adaptivePresets[preset], ...overrides, preset });
