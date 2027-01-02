import { command, type IntentDescriptor, type IntentPayload } from '../framework/intent';
import { eventBus } from './events';
import { startOfflineDemo, exitOfflineDemo } from './demo';
import { createDemoRunner } from './demo-runner';

export function createDemoCommands(dispatch: (id: string, args?: IntentPayload) => boolean): {
  readonly demoPlay: IntentDescriptor;
  readonly demoStop: IntentDescriptor;
  readonly demoList: IntentDescriptor;
  readonly demoStart: IntentDescriptor;
  readonly demoExit: IntentDescriptor;
} {
  const { playDemo, stopDemo, demoRunning, DEMOS } = createDemoRunner(dispatch);

  const demoPlay = command(
    'demo.play',
    'Play demonstration',
    'Demos',
    (args: IntentPayload) => playDemo(String((args as any).demo ?? '')),
    {
      parse: (args: IntentPayload) => ({ demo: String((args as any).demo ?? '') }),
      available: () => true,
      keywords: 'demo demonstration narrative sequence',
    }
  );

  const demoStop = command('demo.stop', 'Stop demonstration', 'Demos', () => stopDemo(), {
    available: () => demoRunning.get(),
    keywords: 'demo demonstration stop cancel',
  });

  const demoList = command(
    'demo.list',
    'List demonstrations',
    'Demos',
    () => eventBus.emit('overlay:open', { id: 'demo-list', ref: Object.keys(DEMOS).join(', ') }),
    {
      available: () => true,
      keywords: 'demo demonstration list available',
    }
  );

  const demoStart = command('demo.start', 'Start offline demo', 'Demos', () => startOfflineDemo(), {
    available: () => true,
    keywords: 'demo offline guided bird animal proof',
  });

  const demoExit = command('demo.exit', 'Exit offline demo', 'Demos', () => exitOfflineDemo(), {
    available: () => true,
    keywords: 'demo offline exit setup provider',
  });

  return { demoPlay, demoStop, demoList, demoStart, demoExit };
}
