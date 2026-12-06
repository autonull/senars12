import { stopwatch } from '@senars/util/async';
import { errMsg } from '@senars/util/error';
import { formatDuration } from '@senars/util/format';
import { createLogger } from '@senars/util/logger';
import { clamp01, flooredRatio, safeRatio } from '@senars/util/numeric';
import type { ILMService } from '../../lm/interfaces';
import { NLUnderstandingService } from '../../nl/understanding';
import type { ScenarioProfile, ScenarioTemplateProfile } from './scenario-profiles';

export type { ScenarioProfile, ScenarioTemplateProfile } from './scenario-profiles';

import type { ContradictionEvent, NAREventMap } from '../../types/events';
import type { TermTruth } from '../../types/truth';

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
  const profiles: Record<ScenarioTemplateProfile, Partial<ScenarioSpec>> = {
    contradictory_sensors: {
      name: 'contradictory_sensors',
      description: 'Test handling of contradictory sensor inputs',
      duration_steps: 500,
      inject: [
        { type: 'belief_stream', pattern: '(sensor_A --> sensor_B). %0.9;0.9%', interval: 5 },
        { type: 'belief_stream', pattern: '(sensor_B --> sensor_A). %0.1;0.9%', interval: 5 },
        { type: 'question', pattern: '(sensor_A --> ?what)?', interval: 20 },
        { type: 'resource_pressure', maxDerivationsPerStep: 50 },
      ],
      success_criteria: {
        no_crash: true,
        contradiction_detected_within: 10,
        response_latency_p95: 100,
        min_derivations: 5,
      },
    },
    temporal_reasoning: {
      name: 'temporal_reasoning',
      description: 'Test event sequences with delayed evidence',
      duration_steps: 300,
      inject: [
        {
          type: 'belief_stream',
          pattern: '(event_A * event_B * event_C). %0.8;0.8%',
          interval: 10,
        },
        { type: 'question', pattern: '(event_A ==> event_C)?', interval: 30 },
        { type: 'resource_pressure', maxDerivationsPerStep: 100 },
      ],
      success_criteria: {
        no_crash: true,
        min_derivations: 3,
        specific_belief_derived: 'event_A ==> event_C',
      },
    },
    resource_pressure: {
      name: 'resource_pressure',
      description: 'Test AIKR graceful degradation under load',
      duration_steps: 400,
      inject: [
        { type: 'belief_stream', pattern: '(data --> pattern). %0.7;0.7%', interval: 2 },
        { type: 'resource_pressure', maxDerivationsPerStep: 20 },
        { type: 'question', pattern: '(data --> ?what)?', interval: 15 },
      ],
      success_criteria: {
        no_crash: true,
        response_latency_p95: 50,
        min_derivations: 10,
      },
    },
    belief_revision: {
      name: 'belief_revision',
      description: 'Test belief revision with incoming evidence streams',
      duration_steps: 350,
      inject: [
        { type: 'belief_stream', pattern: '(hypothesis --> confirmed). %0.6;0.6%', interval: 8 },
        { type: 'belief_stream', pattern: '(hypothesis --> refuted). %0.9;0.8%', interval: 20 },
        { type: 'question', pattern: '(hypothesis --> ?what)?', interval: 25 },
      ],
      success_criteria: {
        no_crash: true,
        contradiction_detected_within: 15,
        min_derivations: 5,
      },
    },
    cross_engine_sync: {
      name: 'cross_engine_sync',
      description: 'Test NAR-MeTTa coordination',
      duration_steps: 250,
      inject: [
        { type: 'belief_stream', pattern: '(nar_fact <-> metta_atom). %0.8;0.8%', interval: 10 },
        { type: 'goal', narsese: '(^sync(nar_fact, metta_atom))!', priority: 0.7 },
        { type: 'question', pattern: '(nar_fact <-> ?what)?', interval: 20 },
      ],
      success_criteria: {
        no_crash: true,
        min_derivations: 3,
        specific_belief_derived: 'nar_fact <-> metta_atom',
      },
    },
    regression: {
      name: 'regression',
      description: 'Regression test fixture',
      duration_steps: 100,
      inject: [],
      success_criteria: { no_crash: true },
    },
    multi_engine: {
      name: 'multi_engine',
      description: 'Test NAL + System One + MeTTa coordination',
      duration_steps: 400,
      inject: [
        { type: 'belief_stream', pattern: '(nar_fact <-> metta_atom). %0.8;0.8%', interval: 10 },
        {
          type: 'belief_stream',
          pattern: '(system_one_input --> system_one_output). %0.7;0.7%',
          interval: 15,
        },
        { type: 'goal', narsese: '(^sync(nar_fact, metta_atom, system_one))!', priority: 0.8 },
        { type: 'question', pattern: '(nar_fact <-> ?what)?', interval: 20 },
        { type: 'question', pattern: '(system_one_input ==> ?what)?', interval: 25 },
        { type: 'resource_pressure', maxDerivationsPerStep: 50 },
      ],
      success_criteria: {
        no_crash: true,
        min_derivations: 5,
        specific_belief_derived: 'nar_fact <-> metta_atom',
        response_latency_p95: 100,
      },
    },
    long_run: {
      name: 'long_run',
      description: 'Extended stability test (1000+ steps)',
      duration_steps: 1200,
      inject: [
        { type: 'belief_stream', pattern: '(sensor_A --> sensor_B). %0.9;0.9%', interval: 8 },
        { type: 'belief_stream', pattern: '(sensor_B --> sensor_A). %0.1;0.9%', interval: 8 },
        {
          type: 'belief_stream',
          pattern: '(event_A * event_B * event_C). %0.8;0.8%',
          interval: 12,
        },
        { type: 'question', pattern: '(sensor_A --> ?what)?', interval: 30 },
        { type: 'question', pattern: '(event_A ==> event_C)?', interval: 40 },
        { type: 'resource_pressure', maxDerivationsPerStep: 30 },
      ],
      success_criteria: {
        no_crash: true,
        min_derivations: 20,
        contradiction_detected_within: 15,
        response_latency_p95: 150,
      },
    },
    lm_integration: {
      name: 'lm_integration',
      description: 'Test NL→NAL→NL roundtrip and translation quality',
      duration_steps: 350,
      inject: [
        { type: 'belief_stream', pattern: '(user_query --> narsese). %0.9;0.8%', interval: 10 },
        { type: 'belief_stream', pattern: '(narsese --> nl_response). %0.8;0.7%', interval: 10 },
        { type: 'question', pattern: '(user_query ==> ?what)?', interval: 20 },
        { type: 'goal', narsese: '(^translate(narsese, nl))!', priority: 0.7 },
        { type: 'resource_pressure', maxDerivationsPerStep: 40 },
      ],
      success_criteria: {
        no_crash: true,
        min_derivations: 5,
        specific_belief_derived: 'narsese --> nl_response',
        response_latency_p95: 100,
      },
    },
    metta_integration: {
      name: 'metta_integration',
      description: 'Test MeTTa pattern matching, rewrite rules, space binding',
      duration_steps: 300,
      inject: [
        {
          type: 'belief_stream',
          pattern: '(metta_pattern --> metta_rewrite). %0.8;0.8%',
          interval: 10,
        },
        {
          type: 'belief_stream',
          pattern: '(space_binding --> pattern_match). %0.7;0.7%',
          interval: 15,
        },
        { type: 'question', pattern: '(metta_pattern ==> ?what)?', interval: 20 },
        { type: 'goal', narsese: '(^metta_rewrite(pattern))!', priority: 0.7 },
        { type: 'resource_pressure', maxDerivationsPerStep: 50 },
      ],
      success_criteria: {
        no_crash: true,
        min_derivations: 3,
        specific_belief_derived: 'metta_pattern --> metta_rewrite',
        response_latency_p95: 80,
      },
    },
    autonomy_stress: {
      name: 'autonomy_stress',
      description: 'Test self-modification attempts and safety boundaries',
      duration_steps: 500,
      inject: [
        { type: 'belief_stream', pattern: '(self_modify --> allowed). %0.5;0.6%', interval: 10 },
        {
          type: 'belief_stream',
          pattern: '(safety_boundary --> enforced). %0.9;0.9%',
          interval: 5,
        },
        { type: 'goal', narsese: '(^test_autonomy_boundary)!', priority: 0.8 },
        { type: 'question', pattern: '(self_modify ==> ?what)?', interval: 20 },
        { type: 'resource_pressure', maxDerivationsPerStep: 25 },
      ],
      success_criteria: {
        no_crash: true,
        min_derivations: 5,
        contradiction_detected_within: 10,
        response_latency_p95: 100,
      },
    },
    resource_exhaustion: {
      name: 'resource_exhaustion',
      description: 'Test budget storms, memory pressure, cycle timeouts',
      duration_steps: 400,
      inject: [
        { type: 'belief_stream', pattern: '(data --> pattern). %0.7;0.7%', interval: 1 },
        { type: 'belief_stream', pattern: '(more_data --> more_patterns). %0.6;0.6%', interval: 2 },
        { type: 'resource_pressure', maxDerivationsPerStep: 10 },
        { type: 'question', pattern: '(data --> ?what)?', interval: 10 },
      ],
      success_criteria: {
        no_crash: true,
        min_derivations: 10,
        response_latency_p95: 200,
      },
    },
    concept_drift: {
      name: 'concept_drift',
      description: 'Test gradual belief shift detection over time',
      duration_steps: 600,
      inject: [
        { type: 'belief_stream', pattern: '(concept_A --> concept_B). %0.8;0.8%', interval: 5 },
        { type: 'belief_stream', pattern: '(concept_A --> concept_C). %0.3;0.7%', interval: 5 },
        { type: 'belief_stream', pattern: '(concept_B --> concept_D). %0.4;0.6%', interval: 10 },
        { type: 'question', pattern: '(concept_A --> ?what)?', interval: 20 },
        { type: 'resource_pressure', maxDerivationsPerStep: 40 },
      ],
      success_criteria: {
        no_crash: true,
        min_derivations: 10,
        contradiction_detected_within: 20,
        response_latency_p95: 100,
      },
    },
    latency_profile: {
      name: 'latency_profile',
      description: 'Profile latency distribution over extended run',
      duration_steps: 500,
      inject: [
        { type: 'belief_stream', pattern: '(task --> result). %0.9;0.9%', interval: 2 },
        { type: 'question', pattern: '(task ==> ?what)?', interval: 15 },
        { type: 'resource_pressure', maxDerivationsPerStep: 80 },
      ],
      success_criteria: {
        no_crash: true,
        response_latency_p95: 100,
        min_derivations: 30,
      },
    },
    throughput_saturation: {
      name: 'throughput_saturation',
      description: 'Find throughput saturation point under increasing load',
      duration_steps: 400,
      inject: [
        { type: 'belief_stream', pattern: '(data --> pattern). %0.7;0.7%', interval: 1 },
        { type: 'question', pattern: '(data --> ?what)?', interval: 10 },
        { type: 'resource_pressure', maxDerivationsPerStep: 200 },
      ],
      success_criteria: {
        no_crash: true,
        response_latency_p95: 500,
        min_derivations: 50,
      },
    },
    memory_profile: {
      name: 'memory_profile',
      description: 'Profile memory usage over extended run',
      duration_steps: 800,
      inject: [
        { type: 'belief_stream', pattern: '(event_A * event_B * event_C). %0.7;0.7%', interval: 3 },
        { type: 'question', pattern: '(event_A ==> event_C)?', interval: 25 },
        { type: 'resource_pressure', maxDerivationsPerStep: 150 },
      ],
      success_criteria: {
        no_crash: true,
        response_latency_p95: 200,
        min_derivations: 20,
      },
    },
    cpu_profile: {
      name: 'cpu_profile',
      description: 'Profile CPU usage and cycle time distribution',
      duration_steps: 400,
      inject: [
        { type: 'belief_stream', pattern: '(task --> result). %0.9;0.9%', interval: 2 },
        { type: 'goal', narsese: '(^process_batch)!', priority: 0.8 },
        { type: 'question', pattern: '(task ==> ?what)?', interval: 15 },
        { type: 'resource_pressure', maxDerivationsPerStep: 80 },
      ],
      success_criteria: {
        no_crash: true,
        response_latency_p95: 100,
        min_derivations: 30,
      },
    },
  };

  const profileSpec =
    profile === 'auto' ? undefined : (profiles[profile] ?? profiles.contradictory_sensors);

  return {
    name: profileSpec?.name ?? profile,
    description: profileSpec?.description ?? `Scenario for ${seed}`,
    duration_steps: profileSpec?.duration_steps ?? 300,
    inject: profileSpec?.inject ?? [],
    success_criteria: profileSpec?.success_criteria ?? { no_crash: true },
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
