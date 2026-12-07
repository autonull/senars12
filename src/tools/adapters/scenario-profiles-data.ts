/**
 * Scenario profile definitions — extracted from scenario-execute.ts to keep the
 * execution logic focused and the profile data maintainable.
 */

import type { ScenarioInjectEvent, ScenarioSuccessCriteria, ScenarioProfile, ScenarioTemplateProfile } from './scenario-execute';

export interface ScenarioProfileData {
  name: string;
  description: string;
  duration_steps: number;
  inject: ScenarioInjectEvent[];
  success_criteria: ScenarioSuccessCriteria;
}

/** All scenario profile definitions keyed by profile name. */
export const SCENARIO_PROFILE_DEFINITIONS: Record<ScenarioTemplateProfile, ScenarioProfileData> = {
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

/** Get a profile definition by name, with fallback to contradictory_sensors. */
export function getProfileDefinition(profile: ScenarioProfile): ScenarioProfileData {
  if (profile === 'auto') {
    return SCENARIO_PROFILE_DEFINITIONS.contradictory_sensors;
  }
  return SCENARIO_PROFILE_DEFINITIONS[profile as ScenarioTemplateProfile] ?? SCENARIO_PROFILE_DEFINITIONS.contradictory_sensors;
}
