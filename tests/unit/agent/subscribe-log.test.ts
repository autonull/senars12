import { describe, expect, it } from 'vitest';
import { Agent } from '../../../src/agent/Agent';
import { LogStoreEventLog } from '../../../src/log/EventLogAdapter';
import { InMemoryLogStore } from '../../../src/log/store';
import { mintCognitiveEvent, type CognitiveEvent } from '../../../src/schemas/cognitive-events';

/**
 * Log live-tail subscriptions (TODO15 §1.5/S3.2, C55): durable cognitive
 * events stream by replay-then-tail subscription over the agent's log — the
 * one mechanism for durable state. The `Signal` in `on()` stays
 * notification-only (ephemeral, never state).
 */
const admitted = (proposalId: string): CognitiveEvent =>
  mintCognitiveEvent('proposal.admitted', {
    engine: 'proposer',
    correlationId: 'corr-1',
    payload: {
      proposalId,
      kind: 'content',
      schemaVersion: 1,
      baseRevision: 0,
      resultingRevision: 1,
    },
  });

const nextWithTimeout = async (
  iterator: AsyncIterator<CognitiveEvent>
): Promise<IteratorResult<CognitiveEvent>> =>
  Promise.race([
    iterator.next(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('timed out waiting for log event')), 5_000)
    ),
  ]);

const agentWithLog = async (): Promise<Agent> => {
  const store = new InMemoryLogStore();
  await store.open();
  return new Agent({ log: new LogStoreEventLog(store) });
};

describe('Agent.subscribeLog', () => {
  it('streams live durable events to an early subscriber', async () => {
    const agent = await agentWithLog();
    const iterator = agent
      .subscribeLog({ types: ['proposal.admitted'] })
      [Symbol.asyncIterator]();

    agent.emitCognitive(admitted('p1'));
    await agent.flushDurable();

    const first = await nextWithTimeout(iterator);
    expect(first.done).toBe(false);
    expect(first.value?.type).toBe('proposal.admitted');
    await iterator.return?.();
  }, 15_000);

  it('replays events after fromId to a late subscriber', async () => {
    const agent = await agentWithLog();
    agent.emitCognitive(admitted('p1'));
    agent.emitCognitive(admitted('p2'));
    await agent.flushDurable();

    const stored = await agent.log.query({ types: ['proposal.admitted'] });
    expect(stored).toHaveLength(2);

    const iterator = agent
      .subscribeLog({ types: ['proposal.admitted'], fromId: stored[0]!.id })
      [Symbol.asyncIterator]();
    const first = await nextWithTimeout(iterator);
    expect(first.done).toBe(false);
    expect(
      (first.value as Extract<CognitiveEvent, { type: 'proposal.admitted' }>).payload.proposalId
    ).toBe('p2');
    await iterator.return?.();
  }, 15_000);
});
