import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/knowledge-panel';
import {
  $contextSections,
  $contextTruncations,
  $focusStack,
  $knowledgeAudit,
  $knowledgeClaim,
  $knowledgeContradictions,
  $memoryBudget,
  $memoryContent,
  $memoryFiles,
  $mettaResult,
  $artifacts,
  $artifactContent,
  $artifactExport,
  $shareUrl,
  $workspaceGraph,
  emptyWorkspaceGraph,
} from '../../src/client/core/store';
import { eventBus } from '../../src/client/core/events';
import { frames, startFakeWs, stopFakeWs } from '../framework/utils/fake-ws';

describe('Knowledge panel (P3 review, memory, context)', () => {
  beforeEach(() => {
    startFakeWs();
    $focusStack.reset();
    $knowledgeContradictions.set([
      { term: '(robin --> bird)', claims: ['(robin --> bird)', '(--,(robin --> bird))'], reason: 'Negated claim present' },
    ]);
    $knowledgeClaim.set({
      term: '(robin --> bird)',
      truth: { f: 0.9, c: 0.8 },
      evidenceCount: 2,
      sources: ['input-1'],
      derivations: ['derivation:der-1'],
      related: ['(bird --> animal)'],
      contradictions: ['(--,(robin --> bird))'],
    });
    $memoryFiles.set([{ path: 'notes/goal.md', chars: 12, content: 'Explore' }]);
    $memoryBudget.set({ maxChars: 100, usedChars: 12, overflow: false });
    $memoryContent.set({ path: 'notes/goal.md', content: 'Explore' });
    $contextSections.set([
      { kind: 'memory', label: 'Memory', content: '[MEMORY]', chars: 8 },
      { kind: 'experience', label: 'Experience', content: '{"role":"user"}', chars: 15, truncated: true, reason: 'MAX_EXPERIENCE_CHARS' },
    ]);
    $contextTruncations.set(['context-budget:experience']);
    $knowledgeAudit.set([
      { id: 'cur-1', at: 1, term: '(robin --> bird)', action: 'retract', ok: true, undoable: true, undone: false },
    ]);
  });

  afterEach(() => stopFakeWs());

  it('shows review queue, claim details and syncs shared focus', async () => {
    const el = document.createElement('s-knowledge-panel') as HTMLElement & { toggle(): void };
    document.body.appendChild(el);
    await el.updateComplete;
    el.toggle();
    await el.updateComplete;
    const root = el.shadowRoot!;
    expect(root.querySelector('[data-contradiction="(robin --> bird)"]')).toBeTruthy();
    expect(root.querySelector('[data-action="claim-detail"]')?.textContent).toContain('f=0.90 c=0.80');
    expect(root.querySelector('[data-action="claim-detail"]')?.textContent).toContain('input-1');
    (root.querySelector('[data-action="inspect-claim"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'knowledge.claim', term: '(robin --> bird)' });
    expect($focusStack.current()).toMatchObject({ kind: 'concept', term: '(robin --> bird)' });
    el.remove();
  });

  it('edits memory documents and warns on budget overflow', async () => {
    const el = document.createElement('s-knowledge-panel') as HTMLElement & { toggle(): void };
    document.body.appendChild(el);
    await el.updateComplete;
    el.toggle();
    await el.updateComplete;
    (el.shadowRoot!.querySelector('[data-action="tab-memory"]') as HTMLButtonElement).click();
    await el.updateComplete;
    const root = el.shadowRoot!;
    expect(root.querySelector('[data-memory="notes/goal.md"]')?.textContent).toContain('12 chars');
    (root.querySelector('[data-action="read-memory"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'memory.read', path: 'notes/goal.md' });
    const editor = root.querySelector('[data-action="memory-editor"]') as HTMLTextAreaElement;
    editor.value = 'Updated';
    editor.dispatchEvent(new Event('input'));
    await el.updateComplete;
    (root.querySelector('[data-action="save-memory"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'memory.write', path: 'notes/goal.md', content: 'Updated' });

    $memoryBudget.set({ maxChars: 10, usedChars: 12, overflow: true });
    await el.updateComplete;
    expect(root.querySelector('[data-action="memory-overflow"]')?.textContent).toContain('Budget exceeded');
    el.remove();
  });

  it('renders context sections in prompt order with truncation reasons', async () => {
    const el = document.createElement('s-knowledge-panel') as HTMLElement & { toggle(): void };
    document.body.appendChild(el);
    await el.updateComplete;
    el.toggle();
    await el.updateComplete;
    (el.shadowRoot!.querySelector('[data-action="tab-context"]') as HTMLButtonElement).click();
    await el.updateComplete;
    const root = el.shadowRoot!;
    expect([...root.querySelectorAll('[data-section]')].map((s) => s.getAttribute('data-section'))).toEqual([
      'memory',
      'experience',
    ]);
    expect(root.querySelector('[data-action="context-truncations"]')?.textContent).toContain('context-budget:experience');
    expect(root.querySelector('[data-section="experience"]')?.textContent).toContain('MAX_EXPERIENCE_CHARS');
    el.remove();
  });

  it('offers claim curation actions and undo from the audit log', async () => {
    const el = document.createElement('s-knowledge-panel') as HTMLElement & { toggle(): void };
    document.body.appendChild(el);
    await el.updateComplete;
    el.toggle();
    await el.updateComplete;
    const root = el.shadowRoot!;
    (root.querySelector('[data-action="claim-retract"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'knowledge.act', term: '(robin --> bird)', action: 'retract' });
    (root.querySelector('[data-action="claim-revise"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({
      type: 'knowledge.act', term: '(robin --> bird)', action: 'revise', frequency: 0.9, confidence: 0.9,
    });
    expect(root.querySelector('[data-action="audit-row"]')?.textContent).toContain('retract');
    (root.querySelector('[data-action="audit-undo"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'knowledge.undo', id: 'cur-1' });
    el.remove();
  });

  it('offers redo from the audit log for undone actions', async () => {
    $knowledgeAudit.set([
      { id: 'cur-2', at: 1, term: '(robin --> bird)', action: 'retract', ok: true, undoable: true, undone: true },
    ]);
    const el = document.createElement('s-knowledge-panel') as HTMLElement & { toggle(): void };
    document.body.appendChild(el);
    await el.updateComplete;
    el.toggle();
    await el.updateComplete;
    (el.shadowRoot!.querySelector('[data-action="audit-redo"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'knowledge.redo', id: 'cur-2' });
    el.remove();
  });

  it('browses MeTTa space and evaluates expressions', async () => {
    const el = document.createElement('s-knowledge-panel') as HTMLElement & { toggle(): void };
    document.body.appendChild(el);
    await el.updateComplete;
    el.toggle();
    await el.updateComplete;
    (el.shadowRoot!.querySelector('[data-action="tab-metta"]') as HTMLButtonElement).click();
    await el.updateComplete;
    const root = el.shadowRoot!;
    expect(frames).toContainEqual({ type: 'knowledge.metta.query', query: '' });
    $mettaResult.set({ query: '(+ 2 3)', atoms: ['(robin --> bird)'], result: '5' });
    await el.updateComplete;
    expect(root.querySelector('[data-action="metta-result"]')?.textContent).toBe('5');
    expect(root.querySelector('[data-metta-atom="(robin --> bird)"]')).toBeTruthy();
    const input = root.querySelector('[data-action="metta-input"]') as HTMLInputElement;
    input.value = '(+ 2 3)';
    input.dispatchEvent(new Event('input'));
    (root.querySelector('[data-action="metta-query"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'knowledge.metta.query', query: '(+ 2 3)' });
    el.remove();
  });

  it('browses derivation proofs and traces them into the graph', async () => {
    const previous = $workspaceGraph.get();
    const graph = emptyWorkspaceGraph();
    const record = {
      derivationId: 'der-1',
      taskId: 'task-1',
      goalTerm: '(robin --> bird)',
      timestamp: 1500,
      engine: 'nar',
      totalCycles: 2,
      maxDepthReached: 1,
      finalTruth: { frequency: 0.9, confidence: 0.8 },
      steps: [
        {
          stepId: 's1',
          ruleId: 'deduction',
          ruleCategory: 'syllogism',
          premises: ['(robin --> sparrow)', '(sparrow --> bird)'],
          conclusion: '(robin --> bird)',
          truth: { frequency: 0.9, confidence: 0.8 },
          evidenceLineage: [],
          independence: 'independent',
        },
      ],
    };
    graph.blocks.set('derivation-record:der-1', {
      id: 'derivation-record:der-1',
      kind: 'derivation-record',
      role: 'reasoner',
      title: 'Derivation: (robin --> bird)',
      text: '1 step',
      data: record,
      status: 'complete',
      createdAt: 1500,
      createdBy: 'reasoner',
      eventRefs: [],
      provenanceRefs: [],
    } as never);
    $workspaceGraph.set(graph);
    const el = document.createElement('s-knowledge-panel') as HTMLElement & { toggle(): void };
    document.body.appendChild(el);
    await el.updateComplete;
    el.toggle();
    await el.updateComplete;
    (el.shadowRoot!.querySelector('[data-action="tab-proofs"]') as HTMLButtonElement).click();
    await el.updateComplete;
    const root = el.shadowRoot!;
    expect(root.querySelector('[data-proof="der-1"]')?.textContent).toContain('(robin --> bird)');
    expect(root.querySelector('[data-proof="der-1"]')?.textContent).toContain('f=0.90 c=0.80');
    expect(root.textContent).toContain('deduction');

    const traces: unknown[] = [];
    const listener = (payload: unknown) => traces.push(payload);
    eventBus.on('derivation:trace', listener);
    (root.querySelector('[data-action="proof-trace"]') as HTMLButtonElement).click();
    eventBus.off('derivation:trace', listener);
    expect(traces).toEqual([
      expect.objectContaining({
        goalTerm: '(robin --> bird)',
        finalTruth: { frequency: 0.9, confidence: 0.8 },
      }),
    ]);

    (root.querySelector('[data-action="proof-focus"]') as HTMLButtonElement).click();
    expect($focusStack.current()).toMatchObject({ kind: 'concept', term: '(robin --> bird)' });
    el.remove();
    $workspaceGraph.set(previous);
  });

  it('reads, exports and shares notebook artifacts', async () => {
    const el = document.createElement('s-knowledge-panel') as HTMLElement & { toggle(): void };
    document.body.appendChild(el);
    await el.updateComplete;
    el.toggle();
    await el.updateComplete;
    (el.shadowRoot!.querySelector('[data-action="tab-notebook"]') as HTMLButtonElement).click();
    await el.updateComplete;
    const root = el.shadowRoot!;
    expect(frames).toContainEqual({ type: 'artifacts.list' });
    $artifacts.set([{ id: 'notebook-brief', title: 'Notebook brief', format: 'markdown', size: 42 }]);
    await el.updateComplete;
    (root.querySelector('[data-action="read-artifact"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'artifacts.read', id: 'notebook-brief' });
    (root.querySelector('[data-action="export-narsese"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'artifacts.export', format: 'narsese' });
    (root.querySelector('[data-action="create-share"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'share.create', title: 'Notebook brief' });
    $artifactContent.set({ id: 'notebook-brief', title: 'Notebook brief', format: 'markdown', content: '# Brief' });
    $artifactExport.set({ filename: 'notebook-brief.nal', format: 'narsese', content: '(robin --> bird).' });
    $shareUrl.set('#focus=robin');
    await el.updateComplete;
    expect(root.querySelector('[data-action="artifact-content"]')?.textContent).toBe('# Brief');
    expect(root.querySelector('[data-action="artifact-export"]')?.textContent).toContain('(robin --> bird).');
    expect(root.querySelector('[data-action="share-url"]')?.textContent).toContain('#focus=robin');
    el.remove();
  });
});
