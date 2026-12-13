/**
 * Embedded tool-calling protocol (TODO21 Batch 9): the embedded llama.cpp
 * wrapper cannot emit native tool calls (it ignores `options.tools`), so
 * tool mode renders a compact catalogue into the system prompt, parses one
 * strict JSON tool call out of the reply, and renders tool results back
 * into the next step's prompt. Every historical search firing came through
 * the external llama-server; on the embedded default path tools were
 * structurally unreachable (S97 battery: zero tool calls on an explicit
 * "use web search" request).
 */
import { describe, expect, it } from 'vitest';
import {
  embeddedToolCatalog,
  parseEmbeddedToolCall,
  renderEmbeddedToolPrompt,
  type EmbeddedToolSpec,
} from '@senars/lm/providers/embedded-tools';

const SEARCH: EmbeddedToolSpec = {
  type: 'function',
  name: 'search',
  description: 'Search the web',
  inputSchema: {
    type: 'object',
    properties: { query: { type: 'string' }, args: { type: 'array' } },
    required: ['query'],
  },
};
const NAMES = new Set(['search', 'metta']);

describe('embeddedToolCatalog', () => {
  it('lists name, description, and argument names compactly — never full schemas', () => {
    const catalog = embeddedToolCatalog([SEARCH]);
    expect(catalog).toContain('search');
    expect(catalog).toContain('Search the web');
    expect(catalog).toContain('query');
    expect(catalog).toContain('{"tool":');
    expect(catalog.length).toBeLessThan(1200);
  });

  it('spells out the shared positional {"args":[...]} schema of the motor builtins', () => {
    const positional: EmbeddedToolSpec = {
      type: 'function',
      name: 'search',
      description: 'Search the web',
      inputSchema: {
        type: 'object',
        properties: { args: { type: 'array', items: { type: 'string' } } },
      },
    };
    const catalog = embeddedToolCatalog([positional]);
    expect(catalog).toContain('positional');
    expect(catalog).toContain('{"args":[');
  });

  it('ignores provider tools and tolerates missing descriptions/schemas', () => {
    const catalog = embeddedToolCatalog([
      SEARCH,
      // @ts-expect-error provider tool shape has no inputSchema
      { type: 'provider', name: 'x' },
      { type: 'function', name: 'bare' } as EmbeddedToolSpec,
    ]);
    expect(catalog).toContain('bare');
    expect(catalog).not.toContain('provider');
    expect(catalog).not.toContain('"x"');
  });
});

describe('parseEmbeddedToolCall', () => {
  it('parses a bare JSON tool call', () => {
    expect(parseEmbeddedToolCall('{"tool":"search","args":{"query":"capital of Norway"}}', NAMES)).toEqual({
      toolName: 'search',
      args: { query: 'capital of Norway' },
    });
  });

  it('parses a fenced JSON tool call', () => {
    const text = '```json\n{"tool":"metta","args":{"expression":"(+ 1 2)"}}\n```';
    expect(parseEmbeddedToolCall(text, NAMES)).toEqual({
      toolName: 'metta',
      args: { expression: '(+ 1 2)' },
    });
  });

  it('parses a tool call embedded in prose', () => {
    const text = 'I will look that up.\n{"tool":"search","args":{"query":"krone currency"}}\n';
    expect(parseEmbeddedToolCall(text, NAMES)?.toolName).toBe('search');
  });

  it('normalizes a bare positional string array to {"args":[…]}', () => {
    expect(parseEmbeddedToolCall('{"tool":"search","args":["capital of Norway"]}', NAMES)).toEqual({
      toolName: 'search',
      args: { args: ['capital of Norway'] },
    });
    expect(parseEmbeddedToolCall('{"tool":"search","args":[1,2]}', NAMES)).toBeNull();
  });

  it('defaults missing args to an empty object', () => {
    expect(parseEmbeddedToolCall('{"tool":"search"}', NAMES)).toEqual({
      toolName: 'search',
      args: {},
    });
  });

  it('rejects unknown tools, malformed JSON, and plain answers', () => {
    expect(parseEmbeddedToolCall('{"tool":"shell","args":{"command":"ls"}}', NAMES)).toBeNull();
    expect(parseEmbeddedToolCall('{"tool":"search","args":', NAMES)).toBeNull();
    expect(parseEmbeddedToolCall('The capital of Norway is Oslo.', NAMES)).toBeNull();
    expect(parseEmbeddedToolCall('{"answer":"Oslo"}', NAMES)).toBeNull();
    expect(parseEmbeddedToolCall('{"tool":"search","args":"query"}', NAMES)).toBeNull();
    expect(parseEmbeddedToolCall('', NAMES)).toBeNull();
  });
});

describe('renderEmbeddedToolPrompt', () => {
  it('renders user text, prior tool calls, and tool results into one prompt', () => {
    const prompt = renderEmbeddedToolPrompt([
      { role: 'system', content: 'sys' },
      { role: 'user', content: [{ type: 'text', text: 'Use web search for the capital of Norway.' }] },
      {
        role: 'assistant',
        content: [
          {
            type: 'tool-call',
            toolCallId: 'c1',
            toolName: 'search',
            input: '{"query":"capital of Norway"}',
          },
        ],
      },
      {
        role: 'tool',
        content: [
          {
            type: 'tool-result',
            toolCallId: 'c1',
            toolName: 'search',
            output: { type: 'json', value: { results: [{ title: 'Oslo' }] } },
          },
        ],
      },
    ] as never);
    expect(prompt).toContain('capital of Norway');
    expect(prompt).toContain('search');
    expect(prompt).toContain('Oslo');
    expect(prompt).not.toContain('sys');
  });

  it('a plain user turn renders just the user text', () => {
    expect(
      renderEmbeddedToolPrompt([{ role: 'user', content: 'hello there' }] as never)
    ).toBe('hello there');
  });
});
