import { describe, expect, it } from 'vitest';
import { applyServerMessage } from '../../src/client/core/store-bindings';
import { frames, startFakeWs, stopFakeWs } from '../framework/utils/fake-ws';
import {
  $agentActivity,
  $agentApprovals,
  $agentBackends,
  $agentCheckpoints,
  $agentReplay,
  $agentPending,
  $agentRuns,
  $agentStatus,
} from '../../src/client/core/store';
import { PROTOCOL_SPECS } from '../../src/client/core/protocol-defs';
import '../../src/client/components/unified-drawer';
import '../../src/client/components/work-status';
import { createServerProtocolCatalog } from '../../src/server/protocol-server';

describe('P4 adaptive runs surface', () => {
  it('registers control and approval frames with matching directions and handlers', () => {
    const catalog = createServerProtocolCatalog();
    for (const [type, direction] of [
      ['agent.run.control', 'toServer'],
      ['approvals.list', 'toServer'],
      ['approvals.resolve', 'toServer'],
      ['approvals.listed', 'toClient'],
      ['approvals.resolved', 'toClient'],
    ] as const) {
      expect(PROTOCOL_SPECS[type]?.direction).toBe(direction);
      expect(catalog.get(type as never)).toBeDefined();
    }
    expect(catalog.get('agent.run.control' as never)?.handleServer).toBeTypeOf('function');
    expect(catalog.get('approvals.resolve' as never)?.handleServer).toBeTypeOf('function');
  });

  it('updates client atoms from agent and approval frames', () => {
    applyServerMessage({ type: 'agent.status', status: {
      id: 'adaptive', name: 'Adaptive', engine: 'adaptive',
      capabilities: { engine: 'adaptive', supports: { chat: true, beliefs: false, drives: false, skills: false, ltm: false, rlfp: false, selfReasoning: false, autonomyLoop: true } },
      state: 'waiting', pendingInput: ['steer'],
    } });
    applyServerMessage({ type: 'agent.runs', runs: [{
      id: 'run-1', title: 'Mission', status: 'waiting', createdAt: 1, updatedAt: 2,
      steps: 3, pendingInput: ['steer'], uncertain: true,
    }] });
    applyServerMessage({ type: 'agent.pending', pending: ['steer'] });
    applyServerMessage({ type: 'agent.activity', entries: [{ id: 'act-1', at: 1, kind: 'channel', message: 'Woke on tick' }] });
    applyServerMessage({ type: 'approvals.listed', approvals: [{ id: 'ap-1', action: 'exec', payload: 'node -e', risk: 'high', createdAt: 1 }] });

    expect($agentStatus.get()?.state).toBe('waiting');
    expect($agentRuns.get()[0]).toMatchObject({ status: 'waiting', uncertain: true });
    expect($agentPending.get()).toEqual(['steer']);
    expect($agentActivity.get()[0]?.message).toBe('Woke on tick');
    expect($agentApprovals.get()).toHaveLength(1);

    applyServerMessage({ type: 'approvals.resolved', id: 'ap-1', approved: true });
    expect($agentApprovals.get()).toHaveLength(0);
  });

  it('renders runs, pending input, approvals and controls in the runs panel', async () => {
    $agentRuns.set([{
      id: 'run-1', title: 'Mission', status: 'waiting', createdAt: 1, updatedAt: 2,
      steps: 3, pendingInput: ['steer'], uncertain: true,
    }]);
    $agentApprovals.set([{ id: 'ap-1', action: 'exec', payload: 'node -e', risk: 'high', createdAt: 1 }]);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const drawer = document.createElement('s-unified-drawer');
    host.appendChild(drawer);
    await (drawer as unknown as { updateComplete: Promise<boolean> }).updateComplete;
    (drawer as unknown as { open(section: 'agent', tab: 'runs'): void }).open('agent', 'runs');
    await (drawer as unknown as { updateComplete: Promise<boolean> }).updateComplete;
    const panel = drawer.shadowRoot?.querySelector('s-runs-panel') as
      | { show(tab: 'runs' | 'approvals' | 'activity'): void; updateComplete: Promise<boolean> }
      | null;
    expect(panel).toBeTruthy();
    await panel!.updateComplete;
    const shadow = panel as unknown as HTMLElement;
    const text = shadow.shadowRoot?.textContent ?? '';
    expect(text).toContain('Mission');
    expect(text).toContain('pending: steer');
    expect(text).toContain('uncertain side effects');
    expect(shadow.shadowRoot?.querySelector('[data-action="run-steer"]')).toBeTruthy();
    expect(shadow.shadowRoot?.querySelector('[data-action="run-abort"]')).toBeTruthy();

    panel!.show('approvals');
    await panel!.updateComplete;
    expect(shadow.shadowRoot?.textContent).toContain('exec');
    expect(shadow.shadowRoot?.querySelector('[data-action="approval-allow"]')).toBeTruthy();
    host.remove();
  });

  it('shows backup status from agent status and registers lm resilience fields', async () => {
    const { LM_RESILIENCE_CONFIG_FIELDS } = await import('../../src/client/core/config-catalog');
    expect(LM_RESILIENCE_CONFIG_FIELDS.map((f) => f.id)).toEqual([
      'lm.backupProvider', 'lm.backupModel', 'lm.toolChoice',
      'lm.timeouts.firstTokenMs', 'lm.timeouts.stallMs', 'lm.timeouts.totalMs',
    ]);
    $agentStatus.set({
      id: 'adaptive', name: 'Adaptive', engine: 'adaptive', state: 'idle', pendingInput: [],
      capabilities: { engine: 'adaptive', supports: { chat: true, beliefs: false, drives: false, skills: false, ltm: false, rlfp: false, selfReasoning: false, autonomyLoop: true } },
      resilience: { backupConfigured: true, usedBackup: true, lastBackupReason: 'refusal' },
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const el = document.createElement('s-work-status');
    host.appendChild(el);
    await (el as unknown as { updateComplete: Promise<boolean> }).updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="backup-used"]')?.textContent).toContain('Backup used: refusal');
    host.remove();
  });

  it('offers an agent backend selector when multiple backends are registered', async () => {
    startFakeWs();
    $agentBackends.set([
      { id: 'nar', name: 'SeNARS NAR', engine: 'nar' },
      { id: 'adaptive', name: 'Adaptive', engine: 'adaptive' },
    ]);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const el = document.createElement('s-work-status');
    host.appendChild(el);
    await (el as unknown as { updateComplete: Promise<boolean> }).updateComplete;
    const select = el.shadowRoot?.querySelector('[data-action="agent-select"]') as HTMLSelectElement | null;
    expect(select?.options).toHaveLength(2);
    if (select) {
      select.value = 'adaptive';
      select.dispatchEvent(new Event('change'));
    }
    expect(frames).toContainEqual({ type: 'agent.select', id: 'adaptive' });
    host.remove();
    stopFakeWs();
  });

  it('renders checkpoints, replay diff and restore controls', async () => {
    startFakeWs();
    $agentCheckpoints.set([{
      id: 'cp-1', at: 1, reason: 'state persisted', mode: 'task',
      steps: 0, experienceCount: 1, memoryFiles: ['topic.md'],
    }]);
    $agentReplay.set({
      checkpoint: $agentCheckpoints.get()[0],
      current: { id: 'cp-2', at: 2, reason: 'current', mode: 'task', steps: 1, experienceCount: 3, memoryFiles: ['topic.md'] },
      diff: [{ path: 'experienceCount', before: 1, after: 3 }],
      timeline: [{ id: 'act-1', at: 1, kind: 'run', message: 'Adaptive task received' }],
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const panel = document.createElement('s-runs-panel') as HTMLElement & {
      show(tab: 'replay'): void; updateComplete: Promise<boolean>;
    };
    host.appendChild(panel);
    await panel.updateComplete;
    panel.show('replay');
    await panel.updateComplete;
    const root = panel.shadowRoot!;
    expect(frames).toContainEqual({ type: 'agent.checkpoints' });
    expect(root.querySelector('[data-checkpoint-id="cp-1"]')?.textContent).toContain('state persisted');
    (root.querySelector('[data-action="checkpoint-replay"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'agent.replay', checkpointId: 'cp-1' });
    (root.querySelector('[data-action="checkpoint-restore"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'agent.checkpoint.restore', checkpointId: 'cp-1' });
    expect(root.querySelector('[data-action="replay-result"]')?.textContent).toContain('experienceCount');
    expect(root.querySelector('[data-action="replay-result"]')?.textContent).toContain('Adaptive task received');
    host.remove();
    stopFakeWs();
  });

  it('registers P7 frames and renders learning, delegation, budget and cognition surfaces', async () => {
    startFakeWs();
    const types = [
      'learning.feedback', 'learning.proposals', 'learning.decide',
      'delegation.roles', 'delegation.list', 'delegation.dispatch',
      'cognition.metta.eval', 'cognition.nal.transform',
      'governance.budget', 'governance.decisions',
    ] as const;
    const catalog = createServerProtocolCatalog();
    for (const type of types) {
      expect(PROTOCOL_SPECS[type]?.direction, type).toBe('toServer');
      expect(catalog.get(type as never)?.handleServer, type).toBeTypeOf('function');
    }
    const { $agentBudget, $agentCognition, $agentDelegations, $agentLearning } = await import('../../src/client/core/store');
    $agentLearning.set({
      proposals: [{
        id: 'prop-1', at: 1, kind: 'config', title: 'Improve config', rationale: 'timeout',
        confidence: 0.8, status: 'proposed', evidence: ['fb-1'],
      }],
      stats: { feedback: 1, proposed: 1, applied: 0, rejected: 0 },
    });
    $agentDelegations.set([{
      plan: {
        parentId: 'r1', childId: 'r2', role: 'researcher', task: 'collect evidence',
        depth: 0, maxSteps: 3, instruction: '[RESEARCHER DELEGATION] collect evidence',
      },
      status: 'complete',
    }]);
    $agentBudget.set({
      runId: 'r1',
      budget: { maxSteps: 10, maxTokens: 100, usedSteps: 2, usedTokens: 20, pressure: 0.2 },
      decisions: [{ at: 1, runId: 'r1', kind: 'budget.allow', reason: 'nominal' }],
    });
    $agentCognition.set({
      metta: { query: '(+ 2 3)', result: '5' },
      nal: { rule: 'deduce', derived: '<bird-->living>', truth: { f: 0.72, c: 0.72 }, evidence: [] },
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const panel = document.createElement('s-runs-panel') as HTMLElement & {
      show(tab: 'exceed'): void; updateComplete: Promise<boolean>;
    };
    host.appendChild(panel);
    await panel.updateComplete;
    panel.show('exceed');
    await panel.updateComplete;
    const root = panel.shadowRoot!;
    expect(root.querySelector('[data-action="proposal-row"]')?.textContent).toContain('Improve config');
    expect(root.querySelector('[data-action="delegation-row"]')?.textContent).toContain('collect evidence');
    expect(root.querySelector('[data-action="budget-row"]')?.textContent).toContain('2/10 steps');
    expect(root.querySelectorAll('[data-action="cognition-result"]')[1]?.textContent).toContain('<bird-->living>');
    (root.querySelector('[data-action="proposal-reject"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'learning.decide', id: 'prop-1', decision: 'reject' });
    expect(frames).toContainEqual({ type: 'learning.proposals' });
    expect(frames).toContainEqual({ type: 'delegation.list' });
    expect(frames).toContainEqual({ type: 'governance.budget' });
    host.remove();
    stopFakeWs();
  });
});
