import { PriorityBag } from '@senars/bag';
import { SenarsError } from '@senars/errors/senars-error';
import type { SafeSelfAction } from '@senars/game/Game';
import type { SelfMetaGameImpl } from '@senars/game/impls/SelfMetaGame';
import { atom } from '@senars/terms';
import { META_FOCUS_DEFAULTS } from '@senars/util/constants';
import { Focus, type FocusOptions, type FocusStepReport } from './Focus';
import { focusTask } from './task';

/** Unauthorized tool categories that MetaFocus must reject. */
const UNAUTHORIZED_TOOL_CATEGORIES = [
  'codemod',
  'shadow',
  'code-modification',
  'file-system',
  'process',
  'network',
] as const;

/** Tool names that are explicitly forbidden for MetaFocus. */
const FORBIDDEN_TOOL_NAMES = new Set([
  'apply_fix',
  'run_tests_shadow',
  'run_scenario_shadow',
  'scaffold_capability',
  'register_rule',
  'register_tool',
]);

/** Allowed tool names for MetaFocus (safe self-modification only). */
const ALLOWED_TOOL_NAMES = new Set(['tune_knob', 'switch_strategy']);

export interface MetaFocusOptions extends FocusOptions {
  selfMetaGame: SelfMetaGameImpl;
}

export class MetaFocus extends Focus {
  private readonly selfMetaGame: SelfMetaGameImpl;
  private metaCycle = 0;

  constructor(options: MetaFocusOptions) {
    super({
      id: options.id,
      taskCapacity: options.taskCapacity ?? META_FOCUS_DEFAULTS.taskCapacity,
      conceptCapacity: options.conceptCapacity ?? META_FOCUS_DEFAULTS.conceptCapacity,
      weight: options.weight ?? 0.1,
      taskDecayRate: options.taskDecayRate ?? 0.005,
      conceptDecayRate: options.conceptDecayRate ?? 0.002,
      gateRegistry: options.gateRegistry,
    });
    this.selfMetaGame = options.selfMetaGame;
  }

  override async step(budget: number): Promise<FocusStepReport> {
    this.metaCycle++;
    const report = await super.step(budget);

    for (const [focusId, focusReport] of this.selfMetaGame['focusReports']) {
      if (focusReport) {
        this.tasks.add(
          focusTask({
            id: `meta-report-${focusId}-${this.metaCycle}`,
            priority: 0.5,
            term: atom(`focus_report_${focusId}_${focusReport.derivations}`),
            type: 'belief',
            f: 0.8,
            c: 0.7,
            stamp: `meta-${this.metaCycle}`,
          })
        );
      }
    }

    return {
      ...report,
      focusId: this.id,
      cycle: this.metaCycle,
    };
  }

  getSelfMetaGame(): SelfMetaGameImpl {
    return this.selfMetaGame;
  }

  /** Governance human-review queue depth (TODO17b D20 follow-up). */
  getGovernanceQueues(): { validation: number; approval: number } {
    return this.selfMetaGame.getGovernanceQueues();
  }

  /**
   * Runtime guard: reject any attempt to execute unauthorized tools.
   * Only safe self-modification tools (tune_knob, switch_strategy) are allowed.
   */
  assertToolAllowed(toolName: string): void {
    if (FORBIDDEN_TOOL_NAMES.has(toolName)) {
      throw new SenarsError(
        `MetaFocus: tool '${toolName}' is forbidden (requires governance proposal)`,
        'GATE_DENIED',
        { toolName, allowed: Array.from(ALLOWED_TOOL_NAMES) }
      );
    }
    if (!ALLOWED_TOOL_NAMES.has(toolName)) {
      // Unknown tool - deny by default
      throw new SenarsError(`MetaFocus: tool '${toolName}' is not in allowlist`, 'GATE_DENIED', {
        toolName,
        allowed: Array.from(ALLOWED_TOOL_NAMES),
      });
    }
  }

  /** Execute a safe self-modification action through the SelfMetaGame. */
  async executeSafeAction(action: {
    type: 'focus-weight' | 'knob' | 'knobs';
    focusId?: string;
    weight?: number;
    knob?: string;
    value?: number;
    knobs?: Record<string, number>;
  }): Promise<{ applied: boolean; reason: string }> {
    // TypeScript union narrowing requires explicit check; we trust the caller
    // since this is internal and only called with validated actions.
    return this.selfMetaGame.applySafeAction(action as SafeSelfAction);
  }
}

export function createMetaFocus(options: MetaFocusOptions): MetaFocus {
  return new MetaFocus(options);
}
