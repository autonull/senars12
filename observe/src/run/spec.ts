import type { ScenarioSpec } from '@senars/tools/adapters/scenario-execute';
import type { ObserveProgram } from '../programs.js';

export function toScenarioSpec(program: ObserveProgram): ScenarioSpec {
  return {
    name: program.name,
    description: program.description,
    duration_steps: program.duration_steps,
    inject: program.inject,
    success_criteria: program.success_criteria,
    metadata: program.metadata,
  };
}
