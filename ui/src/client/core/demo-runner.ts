import type { IntentPayload } from '../framework/intent';
import { atom } from '../kernel/state';

export type DemoDispatch = (id: string, args?: IntentPayload) => boolean;

export function createDemoRunner(dispatch: DemoDispatch) {
  const demoRunning = atom<boolean>(false);
  const demoQueue = atom<Array<() => Promise<void>>>([]);

  const DEMOS: Record<string, (() => Promise<void>)[]> = {
    'nars-intro': [
      async () => {
        dispatch('overlay.palette');
      },
      async () => {
        await sleep(500);
        dispatch('graph:layout', 'chronological-flow');
      },
      async () => {
        await sleep(500);
        dispatch('overlay:open', { id: 'toc' });
      },
      async () => {
        await sleep(500);
        dispatch('overlay:open', { id: 'toc' });
      },
      async () => {
        await sleep(500);
        dispatch('reasoning.run');
      },
      async () => {
        await sleep(2000);
        dispatch('reasoning.abort');
      },
    ],
    'graph-tour': [
      async () => {
        dispatch('overlay.palette');
      },
      async () => {
        await sleep(500);
        dispatch('graph:layout', 'chronological-flow');
      },
      async () => {
        await sleep(500);
        dispatch('graph:layout', 'semantic-map');
      },
      async () => {
        await sleep(500);
        dispatch('graph:layout', 'artifact-map');
      },
      async () => {
        await sleep(500);
        dispatch('graph:layout', 'source-view');
      },
      async () => {
        await sleep(500);
        dispatch('graph:layout', 'cycle');
      },
    ],
    'composer-modes': [
      async () => {
        dispatch('overlay.palette');
      },
      async () => {
        await sleep(500);
        dispatch('composer.mode.chat');
      },
      async () => {
        await sleep(500);
        dispatch('composer.mode.code');
      },
      async () => {
        await sleep(500);
        dispatch('composer.mode.nal');
      },
      async () => {
        await sleep(500);
        dispatch('composer.mode.reason');
      },
    ],
  };

  function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function playDemo(name: string): Promise<void> {
    const steps = DEMOS[name];
    if (!steps) {
      console.warn(`[demo] Unknown demo: ${name}`);
      return;
    }
    demoRunning.set(true);
    demoQueue.set([...steps]);
    await runDemoSteps();
  }

  function stopDemo(): void {
    demoRunning.set(false);
    demoQueue.set([]);
  }

  async function runDemoSteps(): Promise<void> {
    while (demoRunning.get() && demoQueue.get().length > 0) {
      const step = demoQueue.get().shift();
      if (step) {
        demoQueue.set([...demoQueue.get()]);
        try {
          await step();
        } catch (e) {
          console.error('[demo] Step failed:', e);
        }
      }
      await sleep(100);
    }
    demoRunning.set(false);
  }

  return { DEMOS, demoRunning, demoQueue, playDemo, stopDemo };
}
