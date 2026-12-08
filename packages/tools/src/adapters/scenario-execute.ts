import { stopwatch } from '@senars/util/async';
import { errMsg } from '@senars/util/error';
import { formatDuration } from '@senars/util/format';
import { createLogger } from '@senars/util/logger';
import { clamp01, flooredRatio, safeRatio } from '@senars/util/numeric';
import type { ILMService } from '@senars/lm/interfaces';
import { NLUnderstandingService } from '@senars/nl/understanding';
import type { ScenarioProfile, ScenarioTemplateProfile } from './scenario-profiles';
import { getProfileDefinition } from './scenario-profiles-data';

export type { ScenarioProfile, ScenarioTemplateProfile } from './scenario-profiles';

import type { ContradictionEvent, NAREventMap } from '@senars/types/events';
import type { TermTruth } from '@senars/terms/truth';

// --- generate_scenarios ---

export const scenarioLogger = createLogger({ scope: 'ScenarioGen' });

export interface ScenarioInjectEvent {
  type: 'belief_stream' | 'question' | 'resource_pressure' | 'goal';
  pattern?: string;
  interval?: number;
  maxDerivationsPerStep?: number;
  narsese?: string;
  truth?: TermTruth;
  priority?: number;
}

export interface ScenarioSuccessCriteria {
  no_crash?: boolean;
  contradiction_detected_within?: number;
  response_latency_p95?: number;
  min_derivations?: number;
  specific_belief_derived?: string;
}

export interface ScenarioSpec {
  name: string;
  description: string;
  duration_steps: number;
  inject: ScenarioInjectEvent[];
  success_criteria: ScenarioSuccessCriteria;
  metadata: {
    seed: string;
    generated_at: string;
    profile: ScenarioProfile;
  };
}

export interface ScenarioResult {
  success: boolean;
  scenario_name: string;
  steps_executed: number;
  duration_ms: number;
  criteria_results: Record<string, boolean | number>;
  cognitive_events: number;
  contradictions_detected: number;
  derived_beliefs: string[];
  error?: string;
}

export interface ScenarioRunnerDeps {
  workspaceRoot?: string;
  nar?: any; // NAR instance
  episodicMemory?: any;
  rlfpLearner?: any;
  /** Accounted LM seam — spec generation is skipped when absent. */
  lmService?: ILMService;
}

interface ScenarioValidator {
  name: string;

  validate(
    result: ScenarioResult,
    spec: ScenarioSpec
  ): { passed: boolean; score: number; details: string };
}

export const validators: ScenarioValidator[] = [
  {
    name: 'no_crash',
    validate(result: ScenarioResult, _spec: ScenarioSpec) {
      return {
        passed: result.success,
        score: result.success ? 1.0 : 0.0,
        details: result.success ? 'No crash' : `Crashed: ${result.error}`,
      };
    },
  },
  {
    name: 'contradiction_detected',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      const threshold = spec.success_criteria.contradiction_detected_within ?? 10;
      const passed = result.contradictions_detected > 0 && result.steps_executed <= threshold;
      return {
        passed,
        score: passed ? 1.0 : 0.5,
        details: passed
          ? `Contradiction detected at step ${result.steps_executed}`
          : `No contradiction within ${threshold} steps`,
      };
    },
  },
  {
    name: 'latency_p95',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      const threshold = spec.success_criteria.response_latency_p95 ?? 100;
      const avgLatency = flooredRatio(result.duration_ms, result.steps_executed);
      const passed = avgLatency <= threshold;
      return {
        passed,
        score: passed ? 1.0 : Math.max(0, 1 - avgLatency / (threshold * 2)),
        details: `Avg latency ${formatDuration(avgLatency)} (threshold: ${threshold}ms)`,
      };
    },
  },
  {
    name: 'min_derivations',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      const threshold = spec.success_criteria.min_derivations ?? 1;
      const passed = result.derived_beliefs.length >= threshold;
      return {
        passed,
        score: passed ? 1.0 : result.derived_beliefs.length / threshold,
        details: `${result.derived_beliefs.length}/${threshold} derivations`,
      };
    },
  },
  {
    name: 'specific_belief',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      const target = spec.success_criteria.specific_belief_derived;
      if (!target) return { passed: true, score: 1.0, details: 'No specific belief required' };
      const passed = result.derived_beliefs.some((b) => b.includes(target));
      return {
        passed,
        score: passed ? 1.0 : 0.0,
        details: passed ? `Derived ${target}` : `Missing ${target}`,
      };
    },
  },
];

export function calculateScenarioReward(result: ScenarioResult, spec: ScenarioSpec): number {
  let totalScore = 0;
  let totalWeight = 0;

  for (const validator of validators) {
    const weight = spec.success_criteria[validator.name as keyof ScenarioSuccessCriteria] ? 1 : 0;
    if (weight === 0) continue;
    const validation = validator.validate(result, spec);
    totalScore += validation.score * weight;
    totalWeight += weight;
  }

  const baseReward = safeRatio(totalScore, totalWeight);
  const stepBonus = clamp01(result.steps_executed / spec.duration_steps) * 0.2;
  const eventBonus = clamp01(result.cognitive_events / 100) * 0.1;

  return clamp01(baseReward + stepBonus + eventBonus);
}

export async function generateScenarioSpec(
  seed: string,
  profile: ScenarioProfile,
  lmService?: ILMService
): Promise<ScenarioSpec> {
  if (!lmService) {
    return generateTemplateScenario(seed, profile);
  }

  try {
    const understanding = new NLUnderstandingService(lmService, undefined, {
      structuredOnly: true,
    });
    const nlInput = `Generate a cognitive test scenario for SeNARS. Profile: ${profile}. Seed: "${seed}". 
    Output a JSON spec with: name, description, duration_steps, inject (array of events with type, pattern, interval), success_criteria.
    Events can be: belief_stream (pattern, interval), question (pattern, interval), resource_pressure (maxDerivationsPerStep), goal (narsese, priority).
    Success criteria: no_crash, contradiction_detected_within, response_latency_p95, min_derivations, specific_belief_derived.`;

    const taskBatch = await understanding.understand(nlInput);
    if (taskBatch && taskBatch.goals.length > 0) {
      const goalContent = taskBatch.goals[0]?.narsese;
      if (!goalContent) return generateTemplateScenario(seed, profile);
      try {
        const parsed = JSON.parse(goalContent.replace(/^!/, '').trim());
        return {
          ...parsed,
          metadata: { seed, generated_at: new Date().toISOString(), profile },
        } as ScenarioSpec;
      } catch {
        scenarioLogger.warn('Failed to parse NL-generated scenario, using template');
      }
    }
  } catch (error: unknown) {
    scenarioLogger.warn('NL scenario generation failed, using template', { error: errMsg(error) });
  }

  return generateTemplateScenario(seed, profile);
}

function generateTemplateScenario(seed: string, profile: ScenarioProfile): ScenarioSpec {
  const profileDef = getProfileDefinition(profile);
  return {
    name: profileDef.name,
    description: profileDef.description,
    duration_steps: profileDef.duration_steps,
    inject: profileDef.inject,
    success_criteria: profileDef.success_criteria,
    metadata: { seed, generated_at: new Date().toISOString(), profile },
  };
}

export async function runScenario(nar: any, spec: ScenarioSpec): Promise<ScenarioResult> {
  const elapsed = stopwatch();
  let cognitiveEvents = 0;
  let contradictionsDetected = 0;
  const derivedBeliefs: string[] = [];

  const eventHandler = (eventType: string, payload: any) => {
    cognitiveEvents++;

    // Track contradiction events (real NAL contradiction detection)
    if (eventType === 'contradiction') {
      const contradiction = payload as ContradictionEvent;
      contradictionsDetected++;
      if (contradiction.term) {
        derivedBeliefs.push(contradiction.term.toString());
      }
    }

    // Track derivation:accepted events (individual rule firings)
    if (eventType === 'derivation:accepted') {
      const derivation = payload as NAREventMap['derivation:accepted'];
      if (derivation.conclusion) {
        derivedBeliefs.push(derivation.conclusion.toString());
      }
    }

    // Track derivation:record events (completed derivation chains)
    if (eventType === 'derivation:record') {
      const record = payload as NAREventMap['derivation:record'];
      if (record.steps) {
        for (const step of record.steps) {
          if (step.conclusion) {
            derivedBeliefs.push(step.conclusion.toString());
          }
        }
      }
    }

    // Track nar:derivation events (high-level NAR derivations)
    if (eventType === 'nar:derivation') {
      const derivation = payload as NAREventMap['nar:derivation'];
      if (derivation.term) {
        derivedBeliefs.push(derivation.term);
      }
    }

    // Track rule applications
    if (eventType === 'rule:applied' && payload?.conclusion) {
      derivedBeliefs.push(payload.conclusion.toString());
    }

    // Track concept creation
    if (eventType === 'concept:created' && payload?.term) {
      derivedBeliefs.push(payload.term.toString());
    }
  };

  if (nar.getSystemEventBus) {
    const bus = nar.getSystemEventBus();
    // Subscribe to specific NAR event types for better performance and type safety
    const handlers = {
      contradiction: (payload: any) => eventHandler('contradiction', payload),
      'derivation:accepted': (payload: any) => eventHandler('derivation:accepted', payload),
      'derivation:record': (payload: any) => eventHandler('derivation:record', payload),
      'nar:derivation': (payload: any) => eventHandler('nar:derivation', payload),
      'rule:applied': (payload: any) => eventHandler('rule:applied', payload),
      'concept:created': (payload: any) => eventHandler('concept:created', payload),
    };
    bus.on('contradiction', handlers.contradiction);
    bus.on('derivation:accepted', handlers['derivation:accepted']);
    bus.on('derivation:record', handlers['derivation:record']);
    bus.on('nar:derivation', handlers['nar:derivation']);
    bus.on('rule:applied', handlers['rule:applied']);
    bus.on('concept:created', handlers['concept:created']);

    // Store handlers for cleanup
    (bus as any).__scenarioHandlers = handlers;
  }

  try {
    // Separate continuous injections from one-time setup
    const beliefStreams = spec.inject.filter(
      (e) => e.type === 'belief_stream' && e.pattern && e.interval
    );
    const questionStreams = spec.inject.filter(
      (e) => e.type === 'question' && e.pattern && e.interval
    );
    const oneTimeInjections = spec.inject.filter(
      (e) =>
        e.type === 'goal' ||
        e.type === 'resource_pressure' ||
        (e.type === 'belief_stream' && (!e.interval || !e.pattern)) ||
        (e.type === 'question' && (!e.interval || !e.pattern))
    );

    // Apply one-time injections immediately
    for (const injectEvent of oneTimeInjections) {
      switch (injectEvent.type) {
        case 'belief_stream':
          if (injectEvent.pattern) await nar.believe(injectEvent.pattern);
          break;
        case 'question':
          if (injectEvent.pattern) await nar.question(injectEvent.pattern);
          break;
        case 'goal':
          if (injectEvent.narsese) {
            await nar.goal(
              injectEvent.narsese,
              injectEvent.priority ? { f: injectEvent.priority, c: 0.9 } : undefined
            );
          }
          break;
        case 'resource_pressure':
          if (injectEvent.maxDerivationsPerStep && nar.setConfig) {
            nar.setConfig({
              inference: {
                ...nar.getConfig().inference,
                maxDerivationsPerStep: injectEvent.maxDerivationsPerStep,
              },
            });
          }
          break;
      }
    }

    // Run step-by-step with periodic injections
    const stepsToRun = spec.duration_steps;
    let stepsExecuted = 0;

    for (let step = 0; step < stepsToRun; step++) {
      await nar.run(1);
      stepsExecuted++;

      // Inject belief streams at their intervals
      for (const bs of beliefStreams) {
        if ((step + 1) % bs.interval! === 0) {
          await nar.believe(bs.pattern!);
        }
      }

      // Inject question streams at their intervals
      for (const qs of questionStreams) {
        if ((step + 1) % qs.interval! === 0) {
          await nar.question(qs.pattern!);
        }
      }
    }

    const duration = elapsed();

    // Compute criteria results by running validators
    const criteriaResults: Record<string, boolean | number> = {};
    for (const validator of validators) {
      const weight = spec.success_criteria[validator.name as keyof ScenarioSuccessCriteria] ? 1 : 0;
      if (weight === 0) continue;
      const validation = validator.validate(
        {
          success: true,
          contradictions_detected: contradictionsDetected,
          steps_executed: stepsExecuted,
          duration_ms: duration,
          derived_beliefs: derivedBeliefs,
        } as ScenarioResult,
        spec
      );
      criteriaResults[validator.name] = validation.passed;
    }

    return {
      success: true,
      scenario_name: spec.name,
      steps_executed: stepsExecuted,
      duration_ms: duration,
      criteria_results: criteriaResults,
      cognitive_events: cognitiveEvents,
      contradictions_detected: contradictionsDetected,
      derived_beliefs: derivedBeliefs,
    };
  } catch (error) {
    const duration = elapsed();
    return {
      success: false,
      scenario_name: spec.name,
      steps_executed: 0,
      duration_ms: duration,
      criteria_results: {},
      cognitive_events: cognitiveEvents,
      contradictions_detected: contradictionsDetected,
      derived_beliefs: derivedBeliefs,
      error: errMsg(error),
    };
  } finally {
    if (nar.getSystemEventBus) {
      const bus = nar.getSystemEventBus();
      const handlers = (bus as any).__scenarioHandlers;
      if (handlers) {
        bus.off('contradiction', handlers.contradiction);
        bus.off('derivation:accepted', handlers['derivation:accepted']);
        bus.off('derivation:record', handlers['derivation:record']);
        bus.off('nar:derivation', handlers['nar:derivation']);
        bus.off('rule:applied', handlers['rule:applied']);
        bus.off('concept:created', handlers['concept:created']);
        delete (bus as any).__scenarioHandlers;
      }
    }
  }
}

/** The scenario tools' one dependency shape — the adapter re-uses the runner's. */
export type ScenarioGenDeps = ScenarioRunnerDeps;
