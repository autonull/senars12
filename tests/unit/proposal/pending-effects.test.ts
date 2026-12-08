import { describe, expect, it } from 'vitest';
import { ProposalLifecycle } from '../../../src/proposal/lifecycle';
import type { CognitiveEvent } from '../../../src/schemas/cognitive-events';
import type { ContentProposal } from '../../../src/schemas/proposal';
import { PROPOSAL_SCHEMA_VERSION } from '../../../src/schemas/proposal';

/**
 * PendingEffects at commit (TODO15 §1.2/S3.2, C53): declared egress ports
 * become pending effects on the admitted event for post-commit executors —
 * admission itself does no IO. No egress ⇒ no pendingEffects field.
 */
const content = (overrides: Partial<ContentProposal> = {}): ContentProposal => ({
  proposalId: 'effect-probe',
  schemaVersion: PROPOSAL_SCHEMA_VERSION,
  baseRevision: 0,
  cyclesPerProposal: 1,
  issuedAtCycle: 0,
  kind: 'content',
  references: [],
  payload: { taskType: 'belief', term: '(cat --> animal)' },
  ...overrides,
});

describe('pendingEffects emission', () => {
  it('mints pending effects from declared egress at commit', () => {
    const events: CognitiveEvent[] = [];
    const lifecycle = new ProposalLifecycle(undefined, (e) => events.push(e));
    const verdict = lifecycle.judge(
      content({ effects: { writes: [], egress: ['http.send', 'mcp.call'] } })
    );
    expect(verdict.admitted).toBe(true);
    if (!verdict.admitted) return;
    lifecycle.commit(verdict, 'corr-1');
    const [event] = events;
    if (event?.type !== 'proposal.admitted') throw new Error('expected proposal.admitted');
    expect(event.payload.pendingEffects).toEqual([
      { id: 'corr-1:0', kind: 'http.send' },
      { id: 'corr-1:1', kind: 'mcp.call' },
    ]);
  });

  it('omits pendingEffects when no egress is declared', () => {
    const events: CognitiveEvent[] = [];
    const lifecycle = new ProposalLifecycle(undefined, (e) => events.push(e));
    const verdict = lifecycle.judge(content());
    if (!verdict.admitted) throw new Error('expected admitted');
    lifecycle.commit(verdict, 'corr-2');
    const [event] = events;
    if (event?.type !== 'proposal.admitted') throw new Error('expected proposal.admitted');
    expect(event.payload.pendingEffects).toBeUndefined();
  });
});
