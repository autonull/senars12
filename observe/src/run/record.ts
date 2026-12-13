import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { EventBus } from '@senars/events';
import { Paths, writeAdHocManifest } from '../bundle.js';
import { getLogger } from '../logger.js';
import { createRecorder, Recorder } from '../recorders.js';
import type { Manifest } from '../schema.js';

const logger = getLogger('ObserveRecord');

export async function runCommand(command: string): Promise<{ code: number; output: string }> {
  const { spawn } = await import('node:child_process');
  // Tee through the parent's stdio (TODO17 §1.2): with stdio:'inherit' the
  // console recorder's capture missed the child entirely, so recorded
  // bundles held no transcript of the session they claimed to record.
  // Stdin is ended (EOF, as driveCli does): recording is unattended output
  // capture, and a stdin-reading command otherwise hangs forever on a
  // pipe nobody writes or ends (S70 audit).
  const child = spawn(command, { shell: true, stdio: 'pipe' });
  child.stdin?.end();
  let output = '';
  child.stdout?.on('data', (d: Buffer) => {
    output += d.toString();
    process.stdout.write(d);
  });
  child.stderr?.on('data', (d: Buffer) => {
    output += d.toString();
    process.stderr.write(d);
  });
  const code = await new Promise<number>((resolve, reject) => {
    child.on('exit', (c: number | null) => resolve(c ?? 1));
    child.on('error', reject);
  });
  return { code, output };
}

export async function observeRecord(
  command: string,
  name: string,
  surfaces: ('console' | 'ui')[] = ['console'],
  lane: 'hermetic' | 'live' = 'hermetic',
  uiUrl?: string
): Promise<{ runId: string; bundleDir: string; manifest: Manifest }> {
  const bundleDir = join(Paths.cacheObservations, name);
  await fs.mkdir(bundleDir, { recursive: true });

  logger.info('Starting ad-hoc recording', { runId: name, command });

  const recorder = await createRecorder({
    bundleDir,
    surfaces,
    keyframeMarks: [],
    maxFrames: 100,
    lane,
    eventBus: new EventBus(),
    uiUrl,
  });

  const { code } = await runCommand(command);

  // Finalize before judging exit (TODO17 §1.2 funnel): a failing session's
  // bundle is the reproduction — throwing first used to discard it.
  const { manifest, eventDigest } = await recorder.stop();
  manifest.runId = name;
  manifest.program = {
    name: 'ad-hoc',
    command,
    exitCode: code,
    observe: { surfaces, keyframeMarks: [], maxFrames: 100, lane },
  };
  manifest.seed = 'ad-hoc';
  manifest.fromSeq = 1;
  manifest.toSeq = recorder.getEventSeq();

  await writeAdHocManifest(bundleDir, manifest);
  logger.info('Ad-hoc recording completed', { runId: name, exitCode: code });
  if (code !== 0) throw new Error(`Command exited with code ${code} (bundle: ${bundleDir})`);
  return { runId: name, bundleDir, manifest };
}
