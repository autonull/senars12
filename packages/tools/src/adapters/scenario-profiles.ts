/**
 * The single list of scenario profiles. `scenario-execute` keys its templates
 * off it and every scenario tool schema validates against it, so adding a
 * profile is a one-line change here.
 */
export const SCENARIO_PROFILES = [
  'contradictory_sensors',
  'temporal_reasoning',
  'resource_pressure',
  'belief_revision',
  'cross_engine_sync',
  'multi_engine',
  'long_run',
  'lm_integration',
  'metta_integration',
  'autonomy_stress',
  'resource_exhaustion',
  'concept_drift',
  'auto',
  'regression',
  'latency_profile',
  'throughput_saturation',
  'memory_profile',
  'cpu_profile',
] as const;

export type ScenarioProfile = (typeof SCENARIO_PROFILES)[number];

/** Every profile with a template in `generateTemplateScenario` — i.e. all but `auto`. */
export type ScenarioTemplateProfile = Exclude<ScenarioProfile, 'auto'>;
