import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import type { Flags } from '@senars/util/cli';
import { Paths } from '../bundle.js';
import { getLogger } from '../logger.js';
import { listObservePrograms, SCENARIO_PROFILES } from '../programs.js';
import { fail } from './helpers.js';

const logger = getLogger('ObserveDoctor');

async function cmdDoctor(flags: Flags, { deps }: { deps: any }): Promise<number> {
  const checkMode = flags.str('--check', '');
  const verbose = flags.bool('--verbose');

  console.log('🔍 SeNARS Observation System Doctor\n');

  const checks: Array<{ name: string; status: 'pass' | 'warn' | 'fail'; message: string }> = [];

  // 1. Check observe cache directory
  try {
    await fs.access(Paths.cacheObservations);
    checks.push({
      name: 'Cache directory',
      status: 'pass',
      message: `${Paths.cacheObservations} exists`,
    });
  } catch {
    checks.push({
      name: 'Cache directory',
      status: 'fail',
      message: `${Paths.cacheObservations} missing`,
    });
  }

  // 2. Check programs.json
  const programsPath = join(process.cwd(), 'observe', 'programs.json');
  try {
    const content = await fs.readFile(programsPath, 'utf-8');
    const config = JSON.parse(content);
    const programCount = config.programs?.length ?? 0;
    checks.push({
      name: 'Programs config',
      status: 'pass',
      message: `${programCount} programs defined`,
    });

    // Check each program has required fields
    for (const program of config.programs ?? []) {
      if (!program.name || !program.inject || !program.success_criteria) {
        checks.push({
          name: `Program ${program.name}`,
          status: 'warn',
          message: 'Missing required fields',
        });
      }
    }
  } catch (error) {
    checks.push({ name: 'Programs config', status: 'fail', message: `Failed to read: ${error}` });
  }

  // 3. Check scenario profiles sync
  try {
    const programs = await listObservePrograms();
    const profileNames = programs.map((p) => p.name);
    const missing = SCENARIO_PROFILES.filter((p: string) => !profileNames.includes(p));
    if (missing.length === 0) {
      checks.push({
        name: 'Scenario profiles',
        status: 'pass',
        message: `All ${SCENARIO_PROFILES.length} profiles available`,
      });
    } else {
      checks.push({
        name: 'Scenario profiles',
        status: 'warn',
        message: `Missing: ${missing.join(', ')}`,
      });
    }
  } catch (error) {
    checks.push({ name: 'Scenario profiles', status: 'fail', message: `Failed to load: ${error}` });
  }

  // 4. Check NAR availability
  if (deps.nar) {
    checks.push({ name: 'NAR instance', status: 'pass', message: 'Available' });
    if (typeof deps.nar.getSystemEventBus === 'function') {
      checks.push({ name: 'EventBus', status: 'pass', message: 'getSystemEventBus() available' });
    } else {
      checks.push({
        name: 'EventBus',
        status: 'warn',
        message: 'getSystemEventBus() not available',
      });
    }
  } else {
    checks.push({
      name: 'NAR instance',
      status: 'warn',
      message: 'Not provided (required for runScenario)',
    });
  }

  // 5. Check recent runs
  try {
    const cacheDir = Paths.cacheObservations;
    const entries = await fs.readdir(cacheDir);
    const runDirs = entries.filter((e) => e.startsWith('01') || e.startsWith('02')); // ULID prefix
    checks.push({
      name: 'Recent runs',
      status: runDirs.length > 0 ? 'pass' : 'warn',
      message: `${runDirs.length} runs in cache`,
    });
  } catch {
    checks.push({ name: 'Recent runs', status: 'warn', message: 'No runs found' });
  }

  // 6. Check fixtures directory
  try {
    await fs.access(Paths.fixturesObserve);
    const fixtures = await fs.readdir(Paths.fixturesObserve);
    checks.push({
      name: 'Regression fixtures',
      status: 'pass',
      message: `${fixtures.length} fixtures registered`,
    });
  } catch {
    checks.push({
      name: 'Regression fixtures',
      status: 'warn',
      message: 'Fixtures directory not found',
    });
  }

  // Output results
  let hasFail = false;
  let hasWarn = false;

  for (const check of checks) {
    const icon = check.status === 'pass' ? '✅' : check.status === 'warn' ? '⚠️' : '❌';
    console.log(`  ${icon} ${check.name}: ${check.message}`);
    if (check.status === 'fail') hasFail = true;
    if (check.status === 'warn') hasWarn = true;
  }

  console.log('\n📋 Summary:');
  console.log(`  Pass: ${checks.filter((c) => c.status === 'pass').length}`);
  console.log(`  Warn: ${checks.filter((c) => c.status === 'warn').length}`);
  console.log(`  Fail: ${checks.filter((c) => c.status === 'fail').length}`);

  if (checkMode === 'ci') {
    return hasFail ? 1 : 0;
  }

  return hasFail ? 1 : hasWarn ? 0 : 0;
}

export const doctorCommand = {
  name: 'doctor',
  description: 'Diagnose observation system health',
  usage: 'senars observe doctor [--check ci] [--verbose]',
  execute: cmdDoctor,
};
