/**
 * NAR Kernel — Core execution, cycle driving, rewind, rule fires.
 *
 * Extracted from NAR core to reduce file size and improve modularity.
 */

import type { NARConfig } from './config';
import { NARExecution } from './nar-execution';
import { createKernelRewind, type KernelRewind, type RewindReport } from '@senars/state/checkpoint';
import type { DerivationStep, KernelControlState } from '@senars/schemas';

export interface NarKernelDeps {
  execution: NARExecution;
  rewind: KernelRewind;
  config: NARConfig;
}

export class NarKernel {
  readonly execution: NARExecution;
  readonly rewind: KernelRewind;
  readonly config: NARConfig;

  constructor(deps: NarKernelDeps) {
    this.execution = deps.execution;
    this.rewind = deps.rewind;
    this.config = deps.config;
  }

  getControlState(): KernelControlState {
    return this.execution.getControlState();
  }

  async step(signal?: AbortSignal, correlationId?: string): Promise<number> {
    return this.execution.step(signal, correlationId);
  }

  async run(steps = 1, signal?: AbortSignal, correlationId?: string): Promise<number> {
    return this.execution.run(steps, signal, correlationId);
  }

  async *runStream(
    steps = 1,
    signal?: AbortSignal,
    correlationId?: string
  ): AsyncGenerator<{ step: number; cyclesRun: number }> {
    for (let i = 0; i < steps; i++) {
      if (signal?.aborted) break;
      const count = await this.step(signal, correlationId);
      yield { step: i + 1, cyclesRun: count };
    }
  }

  getCycleCount(): number {
    return this.execution.getCycleCount();
  }

  async doRewind(cycles = 1): Promise<RewindReport> {
    return this.rewind.rewind(cycles);
  }



  getCorrelationId(): string | undefined {
    return this.execution.getCorrelationId();
  }

  getExecution(): NARExecution {
    return this.execution;
  }
}