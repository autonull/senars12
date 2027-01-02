import type { ApprovalManager } from '@senars/agent/ApprovalService';
import { appendChannelEvent, type LoopState } from '@senars/agent/capabilities';
import type {
  AgentActivityEntry,
  AgentApprovalOps,
  AgentRun,
  AgentRunControlAction,
} from '@senars/protocol/index';
import { serialized } from './adaptive-runtime-support';

type RecordActivity = (
  kind: AgentActivityEntry['kind'],
  message: string,
  runId?: string,
  detail?: Record<string, unknown>
) => void;

export interface AdaptiveApprovalDeps {
  readonly approvalManager: ApprovalManager;
  readonly approvalRuns: Map<string, string>;
  readonly runs: ReadonlyMap<string, AgentRun>;
  readonly now: () => number;
  readonly persistRun: (run: AgentRun) => Promise<void>;
  readonly record: RecordActivity;
  readonly notify: () => void;
}

export function createAdaptiveApprovalOps(deps: AdaptiveApprovalDeps): AgentApprovalOps {
  return {
    list: async () =>
      deps.approvalManager.getPending().map((request) => ({
        id: request.id,
        runId: deps.approvalRuns.get(request.id),
        action: typeof request.metadata.action === 'string' ? request.metadata.action : request.request,
        payload: serialized(request.metadata.payload ?? request.request),
        risk: typeof request.metadata.risk === 'string' ? request.metadata.risk : undefined,
        createdAt: request.createdAt,
      })),
    resolve: async (id, approved, reason) => {
      const resolved = deps.approvalManager.resolveApproval(id, approved, reason);
      if (resolved) {
        const runId = deps.approvalRuns.get(id);
        if (runId) {
          const run = deps.runs.get(runId);
          if (run && run.status === 'needs_approval') {
            run.status = approved ? 'waiting' : 'aborted';
            run.updatedAt = deps.now();
            await deps.persistRun(run);
          }
        }
        deps.approvalRuns.delete(id);
        deps.record('approval', `${approved ? 'Approved' : 'Denied'} ${id}`, runId);
        deps.notify();
      }
      return resolved;
    },
  };
}

export interface AdaptiveApprovalRequestDeps extends AdaptiveApprovalDeps {
  readonly refreshStatus: () => void;
}

export function handleAdaptiveApprovalRequest(
  deps: AdaptiveApprovalRequestDeps,
  id: string,
  request: string,
  metadata: Record<string, unknown>
): void {
  const runId = typeof metadata.runId === 'string' ? metadata.runId : undefined;
  if (runId) {
    deps.approvalRuns.set(id, runId);
    const run = deps.runs.get(runId);
    if (run) {
      run.status = 'needs_approval';
      run.updatedAt = deps.now();
      void deps.persistRun(run);
    }
  }
  deps.record('approval', `Approval required: ${request.slice(0, 120)}`, runId);
  deps.refreshStatus();
  deps.notify();
}

export interface AdaptiveRunControlDeps {
  readonly findRun: (id?: string) => AgentRun | undefined;
  readonly now: () => number;
  readonly state: () => LoopState;
  readonly setState: (state: LoopState) => void;
  readonly controllers: ReadonlyMap<string, AbortController>;
  readonly persistState: () => Promise<void>;
  readonly persistRun: (run: AgentRun) => Promise<void>;
  readonly interruptWait: (id: string) => void;
  readonly scheduleWake: (run: AgentRun, delay?: number) => void;
  readonly record: RecordActivity;
  readonly updateStatus: () => Promise<void>;
}

export async function applyAdaptiveRunControl(
  deps: AdaptiveRunControlDeps,
  id: string | undefined,
  action: AgentRunControlAction,
  input?: string
): Promise<void> {
  const run = deps.findRun(id);
  if (!run) return;
  switch (action) {
    case 'pause':
      run.paused = true;
      if (run.status === 'running') run.status = 'waiting';
      deps.interruptWait(run.id);
      deps.record('run', `Paused ${run.title}`, run.id);
      break;
    case 'steer': {
      if (!input) break;
      run.pendingInput = [...(run.pendingInput ?? []), input];
      const state = deps.state();
      deps.setState({
        ...appendChannelEvent(state, { message: { role: 'user', content: input }, user_task: true }),
        pendingInput: [...(state.pendingInput ?? []), input],
      });
      await Promise.all([deps.persistState(), deps.persistRun(run)]);
      deps.interruptWait(run.id);
      deps.record('run', `Steered ${run.title}`, run.id);
      break;
    }
    case 'abort':
      deps.controllers.get(run.id)?.abort();
      deps.interruptWait(run.id);
      run.status = 'aborted';
      run.paused = false;
      run.uncertain = true;
      run.updatedAt = deps.now();
      await deps.persistRun(run);
      deps.record('run', `Aborted ${run.title}`, run.id);
      break;
    case 'resume':
      run.paused = false;
      run.status = 'running';
      run.updatedAt = deps.now();
      await deps.persistRun(run);
      deps.record('run', `Resumed ${run.title}`, run.id);
      deps.interruptWait(run.id);
      deps.controllers.get(run.id)?.abort();
      deps.scheduleWake(run, 0);
      break;
  }
  await deps.updateStatus();
}
