import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { EventBus } from '@senars/events/event-bus';
import { Paths, writeAdHocManifest } from '../bundle.js';
import { getLogger } from '../logger.js';
import { createRecorder, Recorder } from '../recorders.js';
import type { Manifest } from '../schema.js';

const logger = getLogger('ObserveRecord');

export async function runCommand(command: string): Promise<void> {
  const { spawn } = await import('node:child_process');
  const child = spawn(command, { shell: true, stdio: 'inherit' });
  await new Promise<void>((resolve, reject) => {
    child.on('exit', (code: number | null) =>
      code === 0 ? resolve() : reject(new Error(`Command exited with code ${code}`))
    );
    child.on('error', reject);
  });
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

  await runCommand(command);

  const { manifest, eventDigest } = await recorder.stop();
  manifest.runId = name;
  manifest.program = {
    name: 'ad-hoc',
    observe: { surfaces, keyframeMarks: [], maxFrames: 100, lane },
  };
  manifest.seed = 'ad-hoc';
  manifest.fromSeq = 1;
  manifest.toSeq = recorder.getEventSeq();

  await writeAdHocManifest(bundleDir, manifest);
  logger.info('Ad-hoc recording completed', { runId: name });
  return { runId: name, bundleDir, manifest };
}
