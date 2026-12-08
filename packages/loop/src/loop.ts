/**
 * Loop — the one cognitive loop.
 *
 * Orchestrates selection, action, judgment, contracts, repair, and recording
 * into a single coherent iteration.
 */

import type { FacultyRegistry } from '@senars/faculties/specs';
import type { Env } from '@senars/kernel/env';
import type { OracleRegistry } from '@senars/oracles/oracle';
import { createLoopContext, initializeFacultyInvokers } from './context';
import type { ContractRegistry } from './contract';
import { createLoopEventEmitter } from './events';
import { runIteration } from './iteration';
import type { LoopRecorder } from './record';
import type { RepairLoop } from './repair';
import type { SelfModelManager } from './self-model';
import type {
  FacultyInvoker,
  IterationResult,
  LoopConfig,
  LoopContext,
  LoopEvent,
  LoopEventType,
} from './types';
import { defaultLoopConfig } from './types';

/** Main loop class. */
export class CognitiveLoop {
  private config: LoopConfig;
  private context: LoopContext;
  private invokers: Map<string, FacultyInvoker>;
  private running = false;
  private stopped = false;
  private readonly emit: (type: LoopEventType, data: Record<string, unknown>) => void;
  private readonly on: (type: LoopEventType, listener: (event: LoopEvent) => void) => () => void;
  private eventEmitterSetDefaults: (iteration: number, correlationId: string) => void;

  constructor(
    env: Env,
    _economy: unknown,
    _scheduler: unknown,
    faculties: FacultyRegistry,
    oracles: OracleRegistry,
    config: Partial<LoopConfig> = {}
  ) {
    this.config = { ...defaultLoopConfig, ...config };
    this.context = createLoopContext(env, _economy, _scheduler, faculties, oracles, this.config);
    this.invokers = initializeFacultyInvokers(faculties);

    const eventEmitter = createLoopEventEmitter(env.clock, 0, this.context.correlationId);
    this.emit = eventEmitter.emit;
    this.on = eventEmitter.on;
    this.eventEmitterSetDefaults = eventEmitter.setDefaults;
  }

  /** Run the loop for a number of iterations. */
  async run(iterations?: number): Promise<IterationResult[]> {
    const maxIter = iterations ?? this.config.maxIterations ?? 10000;
    const results: IterationResult[] = [];

    this.running = true;
    this.stopped = false;

    this.eventEmitterSetDefaults(0, this.context.correlationId);
    this.emit('iteration_start', { maxIterations: maxIter });

    for (let i = 0; i < maxIter && !this.stopped; i++) {
      this.context.iteration = i + 1;
      this.eventEmitterSetDefaults(this.context.iteration, this.context.correlationId);

      try {
        const result = await runIteration(this.context, this.invokers, this.emit);
        results.push(result);

        if (!result.success) {
          this.emit('iteration_failed', { iteration: this.context.iteration, error: result.error });
        }

        if (this.shouldTerminate(result)) {
          break;
        }
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        const result: IterationResult = {
          iteration: this.context.iteration,
          selectedTask: null,
          selection: {
            selected: null,
            scored: [],
            strategy: 'utility',
            metadata: {
              candidatesConsidered: 0,
              durationMs: 0,
              explored: false,
              explorationParam: 0,
            },
          },
          actions: [],
          judgments: [],
          contracts: [],
          repairs: [],
          durationMs: 0,
          success: false,
          error: errorMsg,
        };
        results.push(result);
        this.emit('iteration_failed', { iteration: this.context.iteration, error: errorMsg });

        if (!this.isRecoverable(error)) {
          break;
        }
      }
    }

    this.running = false;

    if (this.context.iteration >= maxIter) {
      this.emit('max_iterations_reached', { iterations: this.context.iteration });
    }

    return results;
  }

  /** Stop the loop. */
  stop(): void {
    this.stopped = true;
  }

  /** Check if running. */
  isRunning(): boolean {
    return this.running;
  }

  /** Get current iteration. */
  getIteration(): number {
    return this.context.iteration;
  }

  /** Get loop context. */
  getContext(): LoopContext {
    return this.context;
  }

  /** Subscribe to loop events. */
  onEvent(type: LoopEventType, listener: (event: LoopEvent) => void): () => void {
    return this.on(type, listener);
  }

  /** Check if loop should terminate early. */
  private shouldTerminate(result: IterationResult): boolean {
    // Terminate on repeated failures
    // Could implement more sophisticated termination criteria
    return false;
  }

  /** Check if error is recoverable. */
  private isRecoverable(error: unknown): boolean {
    // Most errors are recoverable in the loop
    return true;
  }

  /** Cleanup. */
  async close(): Promise<void> {
    this.stop();
    if (this.context.recorder) {
      await this.context.recorder.close();
    }
  }
}

/** Create a cognitive loop. */
export function createCognitiveLoop(
  env: Env,
  _economy: unknown,
  _scheduler: unknown,
  faculties: FacultyRegistry,
  oracles: OracleRegistry,
  config?: Partial<LoopConfig>
): CognitiveLoop {
  return new CognitiveLoop(env, _economy, _scheduler, faculties, oracles, config);
}
