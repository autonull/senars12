import { describe, expect, it } from 'vitest';
import {
  getObserveProgram,
  listObservePrograms,
  SCENARIO_PROFILES,
} from '../../observe/src/programs.js';

describe('observe programs', () => {
  it('lists all scenario profiles', () => {
    expect(SCENARIO_PROFILES).toContain('contradictory_sensors');
    expect(SCENARIO_PROFILES).toContain('temporal_reasoning');
    expect(SCENARIO_PROFILES).toContain('resource_pressure');
    expect(SCENARIO_PROFILES).toContain('belief_revision');
    expect(SCENARIO_PROFILES).toContain('cross_engine_sync');
    expect(SCENARIO_PROFILES).toContain('multi_engine');
    expect(SCENARIO_PROFILES).toContain('long_run');
    expect(SCENARIO_PROFILES).toContain('lm_integration');
    expect(SCENARIO_PROFILES).toContain('metta_integration');
    expect(SCENARIO_PROFILES).toContain('autonomy_stress');
    expect(SCENARIO_PROFILES).toContain('resource_exhaustion');
    expect(SCENARIO_PROFILES).toContain('concept_drift');
    expect(SCENARIO_PROFILES).toContain('auto');
    expect(SCENARIO_PROFILES).toContain('regression');
    // Performance programs
    expect(SCENARIO_PROFILES).toContain('latency_profile');
    expect(SCENARIO_PROFILES).toContain('throughput_saturation');
    expect(SCENARIO_PROFILES).toContain('memory_profile');
    expect(SCENARIO_PROFILES).toContain('cpu_profile');
    expect(SCENARIO_PROFILES.length).toBe(18);
  });

  it('creates observe program for contradictory_sensors', async () => {
    const program = await getObserveProgram('contradictory_sensors', 'test-seed');
    expect(program.name).toBe('contradictory_sensors');
    expect(program.observe.surfaces).toContain('console');
    expect(program.observe.keyframeMarks).toContain('inject_0');
    expect(program.observe.keyframeMarks).toContain('inject_1');
    expect(program.observe.keyframeMarks).toContain('contradiction_detected_within');
    expect(program.observe.maxFrames).toBe(12);
    expect(program.observe.lane).toBe('hermetic');
    expect(program.metadata.seed).toBe('test-seed');
  });

  it('creates observe program for temporal_reasoning', async () => {
    const program = await getObserveProgram('temporal_reasoning', 'test-seed');
    expect(program.name).toBe('temporal_reasoning');
    expect(program.success_criteria.specific_belief_derived).toBe('event_A ==> event_C');
    expect(program.observe.keyframeMarks).toContain('specific_belief_derived:event_A==>event_C');
  });

  it('creates observe program for resource_pressure', async () => {
    const program = await getObserveProgram('resource_pressure', 'test-seed');
    expect(program.name).toBe('resource_pressure');
    expect(program.success_criteria.response_latency_p95).toBe(50);
  });

  it('creates observe program for belief_revision', async () => {
    const program = await getObserveProgram('belief_revision', 'test-seed');
    expect(program.name).toBe('belief_revision');
    expect(program.success_criteria.contradiction_detected_within).toBe(15);
  });

  it('creates observe program for cross_engine_sync', async () => {
    const program = await getObserveProgram('cross_engine_sync', 'test-seed');
    expect(program.name).toBe('cross_engine_sync');
    expect(program.success_criteria.specific_belief_derived).toBe('nar_fact <-> metta_atom');
  });

  it('creates observe program for multi_engine', async () => {
    const program = await getObserveProgram('multi_engine', 'test-seid');
    expect(program.name).toBe('multi_engine');
    expect(program.success_criteria.specific_belief_derived).toBe('nar_fact <-> metta_atom');
    expect(program.success_criteria.response_latency_p95).toBe(100);
  });

  it('creates observe program for long_run', async () => {
    const program = await getObserveProgram('long_run', 'test-seed');
    expect(program.name).toBe('long_run');
    expect(program.duration_steps).toBe(1200);
    expect(program.success_criteria.min_derivations).toBe(20);
  });

  it('lists all observe programs', async () => {
    const programs = await listObservePrograms();
    expect(programs.length).toBe(18);
    expect(programs.map((p) => p.name)).toEqual([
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
    ]);
  });
});
