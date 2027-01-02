import { ADAPTIVE_MESSAGES } from '@senars/agent/capabilities';
import { classifyRefusal, runWithBackup, type WatchdogTimeouts } from '@senars/lm';
import type { AgentActivityEntry, AgentSpend } from '@senars/protocol/index';
import { callModelWithWatchdog, type AdaptiveModelTurn } from './adaptive-stream';
import type { AdaptiveGenerate, AdaptiveModelRequest } from './adaptive-runtime-support';

export interface AdaptiveResilience {
  readonly backup?: AdaptiveGenerate;
  readonly toolChoice: 'required' | 'auto';
  readonly timeouts: Required<WatchdogTimeouts>;
  readonly backupProvider: string;
  readonly backupModel: string;
}

export interface AdaptiveBackupRecord {
  readonly usedBackup: boolean;
  readonly reason: string;
  readonly at: number;
}

export interface AdaptiveModelCallerDeps {
  readonly generate?: AdaptiveGenerate;
  readonly resilience: AdaptiveResilience;
  readonly provider: string;
  readonly model: string;
  readonly now: () => number;
  readonly record: (
    kind: AgentActivityEntry['kind'],
    message: string,
    runId?: string,
    detail?: Record<string, unknown>
  ) => void;
  readonly notify: () => void;
}

export interface AdaptiveModelCaller {
  call(request: AdaptiveModelRequest, runId: string): Promise<AdaptiveModelTurn>;
  readonly spend: AgentSpend;
  readonly lastBackup?: AdaptiveBackupRecord;
}

export const retryInstruction = (turn: AdaptiveModelTurn): string | undefined => {
  if (turn.finishReason === 'length') return ADAPTIVE_MESSAGES.tokenLimitRetry;
  if (!turn.toolCalls?.length) return ADAPTIVE_MESSAGES.noToolRetry;
  return undefined;
};

export const createAdaptiveModelCaller = (deps: AdaptiveModelCallerDeps): AdaptiveModelCaller => {
  let spend: AgentSpend = {
    calls: 0, tokens: 0, inputTokens: 0, outputTokens: 0,
    latencyMs: 0, backupCalls: 0, failures: 0,
  };
  let lastBackup: AdaptiveBackupRecord | undefined;

  const recordSpend = (turn: AdaptiveModelTurn | undefined, started: number, usedBackup: boolean) => {
    const usage = turn?.usage;
    const inputTokens = usage?.inputTokens ?? 0;
    const outputTokens = usage?.outputTokens ?? 0;
    const latency = Math.max(0, deps.now() - started);
    spend = {
      calls: spend.calls + 1,
      tokens: spend.tokens + (usage?.totalTokens ?? inputTokens + outputTokens),
      inputTokens: spend.inputTokens + inputTokens,
      outputTokens: spend.outputTokens + outputTokens,
      latencyMs: spend.latencyMs + latency,
      lastLatencyMs: latency,
      backupCalls: spend.backupCalls + (usedBackup ? 1 : 0),
      failures: spend.failures + (turn ? 0 : 1),
      provider: usedBackup ? deps.resilience.backupProvider || 'backup' : deps.provider,
      model: usedBackup ? deps.resilience.backupModel || 'backup' : deps.model,
      lastAt: deps.now(),
    };
  };

  const recordBackup = (runId: string, usedBackup: boolean, reason: string) => {
    lastBackup = { usedBackup, reason, at: deps.now() };
    deps.record(
      'status',
      usedBackup ? `Backup model used: ${reason}` : `Backup unavailable: ${reason}`,
      runId
    );
    deps.notify();
  };

  const call = async (request: AdaptiveModelRequest, runId: string): Promise<AdaptiveModelTurn> => {
    const watchdogOptions = { ...deps.resilience.timeouts, signal: request.signal };
    const invoke = (generate: AdaptiveGenerate, usedBackup: boolean) => async () => {
      const started = deps.now();
      try {
        const turn = await callModelWithWatchdog(generate, request, watchdogOptions);
        recordSpend(turn, started, usedBackup);
        return turn;
      } catch (error) {
        recordSpend(undefined, started, usedBackup);
        throw error;
      }
    };
    const backup = deps.resilience.backup;
    if (!backup) {
      const value = await invoke(deps.generate!, false)();
      const reason = classifyRefusal(value);
      if (reason) recordBackup(runId, false, reason);
      return value;
    }
    const result = await runWithBackup(
      invoke(deps.generate!, false),
      invoke(backup, true),
      (value) => classifyRefusal(value)
    );
    recordBackup(runId, result.usedBackup, result.reason ?? 'error');
    return result.value;
  };

  return {
    call,
    get spend() {
      return spend;
    },
    get lastBackup() {
      return lastBackup;
    },
  };
};
