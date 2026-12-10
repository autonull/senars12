/**
 * `senars serve` — Server commands (MCP, HTTP, WebSocket).
 *
 * Light group module (TODO17 S3): subcommand modules are lazy-loaded by
 * the router from the manifest's serve subcommand paths, so importing
 * this index pulls no transport graph. `senars serve <sub>` therefore
 * pays only for the invoked transport (http, ws, or mcp).
 */

import type { CommandModule } from '../../lib/cli';

export const serveModule: CommandModule = {
  main: async () => {
    // This shouldn't be called directly; subcommands handle execution
    console.error('Usage: senars serve <mcp|http|ws>');
    process.exit(1);
  },
  sections: [
    {
      title: 'Usage',
      lines: ['senars serve <mcp|http|ws> [options]'],
    },
    {
      title: 'Subcommands',
      lines: [
        '  mcp    Start MCP server (stdio, SSE, or Streamable HTTP)',
        '  http   Start HTTP server',
        '  ws     Start WebSocket server',
      ],
    },
  ],
  // Populated by the router's lazy subcommand loading (senars.ts).
  subcommands: new Map(),
};
