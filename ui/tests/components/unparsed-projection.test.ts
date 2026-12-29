import { WORKSPACE_STATE_STORAGE_KEY } from '../../src/client/core/workspace-state';
import type { ChatMessage } from '@senars/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { payloadOf } from '../../src/client/core/block-payload';
import { clearDocumentEntries } from '../../src/client/core/document';
import { projectWorkspace, unparsedId } from '../../src/client/core/workspace-projection';

const message = (over: Partial<ChatMessage> & Pick<ChatMessage, 'id' | 'role'>): ChatMessage => ({
  content: '',
  timestamp: 0,
  parentId: null,
  threadRootId: '',
  supports: [],
  contradicts: [],
  derivesFrom: [],
  ...over,
});

beforeEach(() => {
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
});

afterEach(() => {
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
});

describe('document projection', () => {
  it('projects an unparsed turn into the shared substrate with reason, template and attempts', () => {
    const graph = projectWorkspace({
      messages: [],
      backends: [],
      documentEntries: [
        {
          kind: 'unparsed',
          id: 'u1',
          text: 'hello there',
          reason: 'No parser matched',
          template: '<hello --> there>.',
          attempts: [{ parserId: 'narsese', status: 'no-match' }],
          createdAt: 1,
        },
      ],
    });
    const id = unparsedId('u1');
    const block = graph.blocks.get(id);
    expect(block).toMatchObject({
      kind: 'unparsed',
      role: 'user',
      status: 'rejected',
      text: 'hello there',
    });
    expect(graph.roots).toContain(id);
    const payload = payloadOf(block?.data, 'unparsed');
    expect(payload).toMatchObject({
      reason: 'No parser matched',
      template: '<hello --> there>.',
      attempts: [{ parserId: 'narsese', status: 'no-match' }],
    });
  });

  it('does not emit unparsed blocks when no document entries exist', () => {
    const graph = projectWorkspace({
      messages: [message({ id: 'u1', role: 'user', content: '<bird --> animal>.' })],
      backends: [],
    });
    expect([...graph.blocks.values()].some((block) => block.kind === 'unparsed')).toBe(false);
  });
});
