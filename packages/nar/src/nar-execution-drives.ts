import type { DriveManager } from '@senars/drives';

/** Stimulate drives based on events — homeostatic regulation. */
export function stimulateDrives(driveManager: DriveManager | undefined, event: string): void {
  if (!driveManager) return;

  switch (event) {
    case 'test_failed':
      // On test failure → competence decays, triggers repair
      driveManager.stimulate('competence', -0.15);
      driveManager.stimulate('coherence', -0.1);
      break;
    case 'test_passed':
      // On successful test run → competence replenished
      driveManager.stimulate('competence', 0.1);
      driveManager.stimulate('curiosity', 0.05);
      break;
    case 'contradiction_detected':
      // On contradiction detected → coherence decays
      driveManager.stimulate('coherence', -0.2);
      driveManager.stimulate('curiosity', 0.1);
      break;
    case 'low_coverage':
      // On low coverage concept → curiosity stimulated
      driveManager.stimulate('curiosity', 0.15);
      break;
    case 'scenario_passed':
      // On scenario pass → curiosity replenished
      driveManager.stimulate('curiosity', 0.05);
      driveManager.stimulate('competence', 0.05);
      break;
    case 'schema_promoted':
      // Schema promotion replenishes coherence
      driveManager.stimulate('coherence', 0.1);
      break;
    case 'capability_added':
      // New capability added
      driveManager.stimulate('competence', 0.15);
      driveManager.stimulate('curiosity', 0.1);
      break;
    case 'knob_tuned':
      // Knob tuning
      driveManager.stimulate('competence', 0.1);
      break;
  }
}
