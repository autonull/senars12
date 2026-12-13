import { periodic } from '@senars/util/async';
import { perPart } from '@senars/util/collections';
import { createLogger } from '@senars/util/logger';
import { SeededRNG, weightedPick } from '@senars/util/random';
import type { MetaGame } from '@senars/game/impls/MetaGame';
import type { SchedulerAdapter } from '@senars/learning/domain-learners';
import type { FocusStepReport } from './Focus';
import type { FocusBag } from './FocusBag';
import type { GameFocus } from './GameFocus';
import { publishFocusStepReport } from './scheduler-reward';
import { DEFAULT_FOCUS_DEADLINE_MS, stepFocusUnderDeadline } from './step';

const logger = createLogger({ scope: 'FocusScheduler' });

export interface FocusSchedulerOptions {
  bag: FocusBag;
  /** Ticks per second when running on an interval (run/stop). */
  hz?: number;
  /** Wall-clock deadline per focus step (AIKR cooperative yield). */
  deadlineMs?: number;
  /** Seed for deterministic weighted sampling. */
  seed?: number;
  /** Step reports feed the existing self-scheduler domain learner for weight tuning. */
  schedulerAdapter?: SchedulerAdapter;
  /** When present, step reports are also observed by the meta-game. */
  metaGame?: MetaGame;
}

export interface SchedulerTickResult {
  focusId: string;
  report: FocusStepReport | null;
  yielded: boolean;
}

/**
 * Production multi-focus drive loop (TODO17 A1): per tick, weighted-sample a
 * GameFocus from the bag, allocate its budget, step it under a wall-clock
 * deadline, and feed the step report to the SchedulerAdapter (and meta-game)
 * so focus weights self-tune.
 */
export class FocusScheduler {
  private readonly bag: FocusBag;
  private readonly hz: number;
  private readonly deadlineMs: number;
  private readonly rng: SeededRNG;
  private readonly schedulerAdapter?: SchedulerAdapter;
  private readonly metaGame?: MetaGame;
  private readonly focuses = new Map<string, GameFocus>();
  private stopInterval: (() => void) | null = null;
  private running = false;
  private ticks = 0;

  constructor(options: FocusSchedulerOptions) {
    this.bag = options.bag;
    this.hz = options.hz ?? 10;
    this.deadlineMs = options.deadlineMs ?? DEFAULT_FOCUS_DEADLINE_MS;
    this.rng = new SeededRNG(options.seed ?? 1);
    this.schedulerAdapter = options.schedulerAdapter;
    this.metaGame = options.metaGame;
  }

  register(focus: GameFocus): void {
    if (!this.focuses.has(focus.focus.id)) this.focuses.set(focus.focus.id, focus);
  }

  unregister(focusId: string): void {
    this.focuses.delete(focusId);
  }

  getTickCount(): number {
    return this.ticks;
  }

  /** Weighted sample: weight-proportional selection; zero-weight is never picked. */
  private sample(): GameFocus | null {
    const entries = [...this.focuses.values()].filter((f) => f.focus.weight > 0);
    return weightedPick(entries, (f) => f.focus.weight, this.rng.next) ?? null;
  }

  async tick(): Promise<SchedulerTickResult | null> {
    const focus = this.sample();
    if (!focus) return null;
    const budget = this.bag.allocateBudget(focus.focus, 100);
    const { report, yielded } = await stepFocusUnderDeadline(
      focus.step(budget).then((r) => r.focusReport as FocusStepReport),
      this.deadlineMs
    );
    if (report)
      publishFocusStepReport(this.metaGame, this.schedulerAdapter, report.focusId, report);
    this.ticks++;
    return { focusId: focus.focus.id, report, yielded };
  }

  run(ticks: number): Promise<SchedulerTickResult[]> {
    const results: SchedulerTickResult[] = [];
    let chain: Promise<void> = Promise.resolve();
    for (let i = 0; i < ticks; i++) {
      chain = chain.then(async () => {
        const result = await this.tick();
        if (result) results.push(result);
      });
    }
    return chain.then(() => results);
  }

  /** Interval-driven mode at `hz` ticks per second. */
  start(): void {
    if (this.running) return;
    this.running = true;
    const period = perPart(1000, this.hz);
    this.stopInterval = periodic(() => {
      // Interval ticks are unattended: catch here or a rejecting focus
      // step escapes as an unhandled rejection and crashes the host.
      // Direct tick()/run() still propagate.
      this.tick().catch((error) =>
        logger.error('focus scheduler tick failed', error instanceof Error ? error : undefined)
      );
    }, period);
  }

  stop(): void {
    this.stopInterval?.();
    this.stopInterval = null;
    this.running = false;
  }

  isRunning(): boolean {
    return this.running;
  }
}

export function createFocusScheduler(options: FocusSchedulerOptions): FocusScheduler {
  return new FocusScheduler(options);
}
