/**
 * N9 CLI surface pass (TODO19 Card A): bot `.help` is one command per line,
 * and unknown MCP transport errors enumerate the valid values from the same
 * registry the dispatch consults.
 */
import { describe, expect, it } from 'vitest';
import { connectionCommandsFor } from '@senars/bin/commands/connection';
import { getTransportType, MCP_TRANSPORTS } from '@senars/bin/lib/mcp/transports';

describe('bot .help scanability', () => {
  it('puts every command on its own line and keeps the .connect irc needle', async () => {
    const help = connectionCommandsFor({} as Parameters<typeof connectionCommandsFor>[0])
      .find((c) => c.name === 'help')?.execute;
    expect(help).toBeDefined();
    const text = String(await help!());
    expect(text).toContain('.connect irc');
    const lines = text.split('\n');
    // No packed category lines: the longest intended line is `.connect irc ...`.
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThan(100);
    for (const command of ['.stats', '.beliefs', '.lm-config', '.doctor', '.react', '.profile']) {
      expect(lines.some((l) => l.trim() === command || l.trim().startsWith(`${command} `))).toBe(
        true
      );
    }
    // Each command token leads its own line — no `|`-joined packs remain.
    expect(lines.some((l) => /^\s+\.\w+.*\|\s+\./.test(l) && !l.includes('[stdio|'))).toBe(false);
  });
});

describe('MCP transport validation', () => {
  const flagsWith = (transport: string) =>
    ({
      str: (_name: string, fallback?: string) => transport ?? fallback,
    }) as never;

  it('accepts every registered transport', () => {
    for (const transport of MCP_TRANSPORTS) {
      expect(getTransportType(flagsWith(transport))).toBe(transport);
    }
  });

  it('unknown transport error lists the valid values', () => {
    expect(() => getTransportType(flagsWith('carrier-pigeon'))).toThrow(
      `Unknown transport: carrier-pigeon (valid: ${MCP_TRANSPORTS.join('|')})`
    );
  });
});
