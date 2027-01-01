import {
  type AutonomyConfig,
  type AutonomyTickReport,
  createAutonomyHeartbeat,
  resolveAutonomyConfig,
} from '@senars/autonomy/index';
import { SenarsError } from '@senars/errors/senars-error';
import { injectBootstrapGoals } from '@senars/facade/index';
import { createDerivationTopicState, createGateTopicState, flushDerivationFires, flushDerivationRecords, flushGateEvents, readGateEvents, replayDerivationFires, replayDerivationRecords, replayGateEvents } from '@senars/log/topics';
import { NarEventBus } from '@senars/types';
import { NARBase } from './nar-base';

export abstract class NARLifecycle extends NARBase {
  override async initialize(): Promise<void> {
    await super.initialize();
    this.logger?.info('NAR initialized');
  }

  override async start(): Promise<void> {
    if (!this.isInitialized()) {
      await this.initialize();
    }
    await super.start();
    this.processor.getRecorder().setClock(() => this.config.clock?.() ?? Date.now());
    if (this.config.persistState && !this.topicLogStore) {
      if (!this.config.logStore) {
        throw new SenarsError(
          'persistState requires logStore to be configured',
          'CONFIGURATION_ERROR'
        );
      }
      // Open the logStore before using it
      await this.config.logStore.open();
      this.topicLogStore = this.config.logStore;
      this.gateTopicState = createGateTopicState();
      this.derivationTopicState = createDerivationTopicState();
    }
    if (this.persister) {
      const restored = await this.persister.load();
      if (restored && this.topicLogStore && this.gateTopicState && this.derivationTopicState) {
        await replayGateEvents(this.topicLogStore, this.gates, this.gateTopicState);
        await replayDerivationFires(
          this.topicLogStore,
          this.processor.getRecorder(),
          this.derivationTopicState
        );
        await replayDerivationRecords(this.topicLogStore, this.processor.getRecorder());
        this.systemEventBus.emit('restore:state', {
          cycleCount: restored.cycleCount,
          concepts: restored.conceptsRestored,
          pendingTasks: restored.pendingRestored,
        });
      }
    }
    this.self?.start();
    this.lm.getEnricher()?.start();
    this.autonomy = createAutonomyHeartbeat(this.autonomyHost);
    this.autonomy.start();
    await this.injectBootstrapGoals();
    this.logger?.info('NAR started');
  }

  override async stop(): Promise<void> {
    this.self?.stop();
    this.stopLM();
    this.autonomy?.stop();
    await this.flushLogs();
    if (this.persister) {
      await this.persister.save();
    }
    await super.stop();
    this.logger?.info('NAR stopped');
  }

  override async dispose(): Promise<void> {
    this.self?.shutdown();
    this.stopLM();
    this.autonomy?.stop();
    this.autonomy = null;
    this.gateTopicState = null;
    this.derivationTopicState = null;
    this.topicLogStore = null;
    this.restoreIdSource?.();
    this.restoreIdSource = undefined;
    // Flush any pending batched events (OPT1)
    this.systemEventBus.flushAllBatches();
    await super.dispose();
    this.logger?.info('NAR disposed');
  }

  /**
   * Write the kernel rings — gate decisions and rule fires — to the runtime
   * ledger, if one is configured (CORE.19 C3.3/C4.3). Called every
   * {@link GATE_LOG_FLUSH_CYCLES} cycles and on shutdown; returns how many
   * entries were newly persisted, so a caller can assert it.
   */
  override async flushLogs(): Promise<number> {
    if (!this.topicLogStore || !this.gateTopicState || !this.derivationTopicState) return 0;
    const recorder = this.processor.getRecorder();
    return (
      (await flushGateEvents(this.topicLogStore, this.gates, this.gateTopicState)) +
      (await flushDerivationFires(this.topicLogStore, recorder, this.derivationTopicState)) +
      (await flushDerivationRecords(this.topicLogStore, recorder, this.derivationTopicState))
    );
  }

  /** Persisted gate events from the unified log, when persisting — for a reader (C4's replay input). */
  async readGateEvents(limit?: number) {
    return this.topicLogStore ? readGateEvents(this.topicLogStore, limit) : [];
  }

  /** Get current lifecycle state */
  getState(): string {
    return this.state;
  }

  /** Get the system event bus */
  getSystemEventBus(): NarEventBus {
    return this.systemEventBus;
  }

  /** Start the interval-driven loop — a no-op unless mode is `continuous` (CORE.19 C5.2). */
  startAutonomy(): void {
    this.autonomy?.start();
  }

  stopAutonomy(): void {
    this.autonomy?.stop();
  }

  /** The resolved autonomy configuration, whether or not the loop is running. */
  getAutonomyConfig(): AutonomyConfig {
    return this.autonomy?.config ?? resolveAutonomyConfig(this.config.autonomy);
  }

  /** Whether the autonomy loop is enabled — the honest `capabilities().autonomyLoop` (C5.7). */
  isAutonomyEnabled(): boolean {
    return this.getAutonomyConfig().enabled;
  }

  /** Read-only autonomy snapshot for inspectors: config, running loop, last tick and count. */
  getAutonomyStatus(): {
    config: AutonomyConfig;
    running: boolean;
    lastTick: AutonomyTickReport | null;
    ticks: number;
  } {
    return {
      config: this.getAutonomyConfig(),
      running: this.autonomy?.isRunning() ?? false,
      lastTick: this.autonomy?.getLastReport() ?? null,
      ticks: this.autonomy?.getTickCount() ?? 0,
    };
  }

  private stopLM(): void {
    this.lm.getEnricher()?.stop();
  }

  private async injectBootstrapGoals(): Promise<void> {
    return injectBootstrapGoals(this.facade);
  }
}
